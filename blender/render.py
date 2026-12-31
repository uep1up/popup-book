"""PopUpScene を Cycles で実写寄りにレンダリングする。

  BLENDER=/Applications/Blender.app/Contents/MacOS/Blender

  # 確認用の静止画（θ = 5°, 65°, 175°）
  $BLENDER -b --factory-startup -P blender/render.py -- --spread castle --angles 5,65,175

  # シームレスループ（16秒 30fps 1080p → out/blender/castle_loop.mp4）
  $BLENDER -b --factory-startup -P blender/render.py -- --spread castle --loop

  # 動いている途中で止めても、同じ指定でもう一度実行すれば続きから描く

  # モードBで書き出した zip の中身（展開したフォルダ）
  $BLENDER -b --factory-startup -P blender/render.py -- --scene ~/Downloads/popup/scene.json --angles 5,65,175
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build as B  # noqa: E402
import camera as C  # noqa: E402
import kinematics as K  # noqa: E402

ROOT = HERE.parent
FFMPEG = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'


# 既定のサンプル数（静止画, ループ）。昼のループは 48 と 96 の差が PSNR 50dB で見分けがつかない。
# 夜は、紙を透けてくる豆電球の光がざらつきやすいので増やす
SAMPLES = {'night': (512, 128)}
SAMPLES_DAY = (160, 48)


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser(prog='render.py')
    p.add_argument('--scene', default=str(ROOT / 'public/scenes/storybook/scene.json'))
    p.add_argument('--spread', default='', help='見開きの id か番号（既定: 最後の見開き）')
    p.add_argument('--angles', default='5,65,175', help='静止画の開き角 [度]')
    p.add_argument('--loop', action='store_true', help='開いて閉じるループ動画を書き出す')
    p.add_argument('--seconds', type=float, default=16)
    p.add_argument('--fps', type=int, default=30)
    p.add_argument('--res', default='1920x1080')
    p.add_argument('--samples', type=int, default=0, help='0 なら自動（SAMPLES の値）')
    p.add_argument('--light', default='', choices=['', *B.LIGHTS])
    p.add_argument('--pull', type=float, default=0.0)
    p.add_argument('--train', type=float, default=0.5)
    p.add_argument('--fstop', type=float, default=2.8)
    p.add_argument('--camera', default='', help='CameraPose の JSON（Web と同じ構図で撮る。fstop があれば --fstop より優先）')
    p.add_argument('--frames', default='', help='ループの一部だけ: 開始-終了')
    p.add_argument('--out', default=str(ROOT / 'out/blender'))
    p.add_argument('--name', default='')
    p.add_argument('--save-blend', default='', help='組み立てたシーンを .blend で保存する')
    p.add_argument('--no-render', action='store_true', help='描かずに、動きの記録（_track.json）と .blend だけを書き出す')
    return p.parse_args(argv)


def fingerprint(a, path, scene):
    """絵に影響するものすべて（シーン・絵・設定・コード）の指紋。変わっていたら、前に描いたコマは使い回さない"""
    h = hashlib.sha256()
    textures = sorted({t['src'] for t in scene['textures'].values() if not t['src'].startswith('data:')})
    for f in [path, *(path.parent / t for t in textures), *(HERE / n for n in ('kinematics.py', 'camera.py', 'build.py', 'render.py'))]:
        h.update(f.read_bytes())
    h.update(json.dumps([a.spread, a.seconds, a.fps, a.res, a.samples, a.light, a.pull, a.fstop, a.camera]).encode())
    return h.hexdigest()


def frame_folder(folder, sig):
    folder.mkdir(exist_ok=True)
    stamp = folder / 'fingerprint.txt'
    if not stamp.exists() or stamp.read_text() != sig:
        old = list(folder.glob('f_*.png'))
        if old:
            print('シーンか設定が変わったので、前に描いた %d コマを捨てて最初から描きます' % len(old))
        for p in old:
            p.unlink(missing_ok=True)
        stamp.write_text(sig)
    return folder


def setup_render(a, samples):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    device = 'CPU'
    for kind in ('METAL', 'OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == kind]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == kind
            device = 'GPU'
            print('GPU:', kind, [d.name for d in gpus])
            break
    c = s.cycles
    c.device = device
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.012
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.denoising_prefilter = 'ACCURATE'
    c.denoising_use_gpu = device == 'GPU'
    c.max_bounces = 10
    c.diffuse_bounces = 5
    c.glossy_bounces = 3
    c.transmission_bounces = 4
    c.sample_clamp_indirect = 6.0
    c.sample_clamp_direct = 0.0
    c.blur_glossy = 1.0
    s.render.use_persistent_data = True
    w, h = (int(v) for v in a.res.split('x'))
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_depth = '8'
    s.render.fps = a.fps
    return s


def lens_glow(scene, strength):
    """レンズの滲み（明るい所だけ）。トーンマッピング前の線形値に対してかける"""
    t = bpy.data.node_groups.new('post', 'CompositorNodeTree')
    t.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    src = t.nodes.new('CompositorNodeRLayers')
    glare = t.nodes.new('CompositorNodeGlare')
    for k, v in {'Type': 'Bloom', 'Quality': 'High', 'Threshold': 1.0, 'Smoothness': 0.5, 'Strength': strength, 'Size': 0.6}.items():
        glare.inputs[k].default_value = v
    out = t.nodes.new('NodeGroupOutput')
    t.links.new(src.outputs['Image'], glare.inputs['Image'])
    t.links.new(glare.outputs['Image'], out.inputs[0])
    scene.compositing_node_group = t
    scene.render.use_compositing = True


def camera_object(coll, fstop):
    cam = bpy.data.cameras.new('camera')
    cam.sensor_width = 36
    cam.clip_start, cam.clip_end = 0.02, 40
    cam.dof.use_dof = True
    cam.dof.aperture_fstop = fstop
    cam.dof.aperture_blades = 9
    ob = B.link(bpy.data.objects.new('camera', cam), coll)
    ob.rotation_mode = 'QUATERNION'
    bpy.context.scene.camera = ob
    return ob


class CameraTrack:
    def __init__(self, ob):
        self.ob = ob
        self.obj_keys = {'location': {0: [], 1: [], 2: []}, 'rotation_quaternion': {0: [], 1: [], 2: [], 3: []}}
        self.data_keys = {'dof.focus_distance': {0: []}, 'lens': {0: []}}
        self.last = None

    def add(self, pose):
        eye, target = Vector(pose['eye']) * B.MM, Vector(pose['target']) * B.MM
        fwd = (target - eye).normalized()
        q = fwd.to_track_quat('-Z', 'Y')
        if self.last is not None and q.dot(self.last) < 0:
            q.negate()
        self.last = q
        for i in range(3):
            self.obj_keys['location'][i].append(eye[i])
        for i in range(4):
            self.obj_keys['rotation_quaternion'][i].append(q[i])
        focus = Vector(pose.get('focus') or pose['target']) * B.MM
        self.data_keys['dof.focus_distance'][0].append(max(0.05, (focus - eye).dot(fwd)))
        self.data_keys['lens'][0].append(pose['lens'])

    def bake(self, frames):
        B.bake(self.ob, self.obj_keys, frames)
        B.bake(self.ob.data, self.data_keys, frames)


def main():
    a = parse()
    t0 = time.time()
    path = Path(a.scene).expanduser().resolve()
    scene = json.loads(path.read_text())
    assert scene.get('format') == 'popup-scene' and scene.get('version') == 1, 'PopUpScene v1 の JSON ではありません'
    # 差し替えのある見開きは、最初の1組だけを組み立てる
    spreads = scene['spreads'] = [K.pick_variant(s) for s in scene['spreads']]
    ids = [s['id'] for s in spreads]
    j = len(ids) - 1 if a.spread == '' else ids.index(a.spread) if a.spread in ids else int(a.spread)
    spec, book, n = spreads[j], scene['book'], len(spreads)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    coll = bpy.context.scene.collection
    light = a.light or (spec.get('lightPulled') if a.pull > 0.5 else None) or spec.get('light') or 'morning'
    samples = a.samples or SAMPLES.get(light, SAMPLES_DAY)[a.loop]
    s = setup_render(a, samples)
    L = B.lighting(light, coll)
    s.view_settings.exposure = L['exposure']
    lens_glow(s, 0.05 + 0.33 * L['bulbs'] ** 2)
    B.desk(coll)
    pop = B.PopUpBook(scene, path.parent, coll, j)
    fixed = json.loads(a.camera) if a.camera else None
    cam = CameraTrack(camera_object(coll, (fixed or {}).get('fstop', a.fstop)))
    out = Path(a.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    height = max(p[2] for p in C.Outline(scene, j).at(1.0)[0])
    aspect = s.render.resolution_x / s.render.resolution_y
    name = a.name or spec['id']
    rest = K.solve_book(book, spreads, K.open_at(n, j, 1.0)).gutters[j].angle
    print('見開き %s: 高さ %.0fmm, 全開 %.1f°, 光 %s, %d samples' % (spec['id'], height, math.degrees(rest), light, samples))

    if a.loop:
        N = round(a.seconds * a.fps)
        frames = list(range(1, N + 1))
        cams = [fixed] * N if fixed else C.camera_path(scene, j, aspect, N, a.pull)
        track = []
        for i in range(N):
            t = i / a.fps
            x = C.loop_open(t / a.seconds)
            # 花びらは周期 = ループ長になるよう、開いている間だけ舞わせる
            state = {'open': x, 'pull': a.pull, 'train': K.clamp((t / a.seconds - 0.2) / 0.55, 0, 1), 'time': t, 'confetti': C.smoother((x - 0.75) / 0.25)}
            pop.pose(K.open_at(n, j, x), bulb=L['bulbs'], **{k: v for k, v in state.items() if k != 'open'})
            cam.add(cams[i])
            track.append({**state, 'camera': {'fstop': a.fstop, **cams[i]}})
        # 同じ動きを Web 版でも撮るための記録（tools/compare.mjs --loop が読む）
        (out / ('%s_track.json' % name)).write_text(json.dumps({'fps': a.fps, 'spread': j, 'light': light, 'frames': track}))
        s.frame_start, s.frame_end = 1, N
        s.render.use_motion_blur = True
        s.render.motion_blur_shutter = 0.5
    else:
        angles = [float(v) for v in a.angles.split(',')]
        frames = list(range(1, len(angles) + 1))
        cams = [fixed] * 480 if fixed else C.camera_path(scene, j, aspect, 480, a.pull)
        for deg in angles:
            x = K.open_for_angle(book, spreads, j, math.radians(deg))
            th = pop.pose(K.open_at(n, j, x), pull=a.pull, train=a.train, time=3.0, bulb=L['bulbs'], confetti=C.smoother((x - 0.75) / 0.25))
            if abs(math.degrees(th) - deg) > 0.05:
                print('  θ=%g° は %.1f° に丸めました（閉じた見開きの厚みがあるため）' % (deg, math.degrees(th)))
            cam.add(cams[round(C.still_u(x) * len(cams))])
        s.frame_start, s.frame_end = 1, len(angles)
    pop.bake(frames)
    cam.bake(frames)
    print('シーン構築 %.1fs / %d 物体' % (time.time() - t0, len(bpy.data.objects)))
    if a.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(a.save_blend).resolve()), compress=True)
    if a.no_render:
        return

    if not a.loop:
        for f, deg in zip(frames, angles):
            s.frame_set(f)
            p = out / ('%s_theta%03d.png' % (name, round(deg)))
            s.render.filepath = str(p)
            t1 = time.time()
            bpy.ops.render.render(write_still=True)
            print('→ %s (%.1fs)' % (p, time.time() - t1))
        return

    seq = frame_folder(out / ('%s_frames' % name), fingerprint(a, path, scene))
    if a.frames:
        s.frame_start, s.frame_end = (int(v) for v in a.frames.split('-'))
    s.render.filepath = str(seq / 'f_####')
    s.render.use_overwrite = False  # 途中で止めても続きから再開できる
    s.render.use_placeholder = False
    bpy.ops.render.render(animation=True)
    if a.frames:
        return
    mp4 = out / ('%s_loop.mp4' % name)
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-framerate', str(a.fps), '-start_number', '1', '-i', str(seq / 'f_%04d.png'),
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-movflags', '+faststart', str(mp4)], check=True)
    print('→ %s (%.0fs)' % (mp4, time.time() - t0))


main()
