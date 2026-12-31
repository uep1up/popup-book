"""PopUpScene(JSON) → Blender シーン。

- 実寸（1 Blender unit = 1m）。book 座標 (x右, y奥, z上, mm) をそのまま 1/1000 して使う
- 紙パーツは平らな1枚のメッシュ + Solidify（表 / 裏 / 白い断面 で材質を分ける）
- 動きは kinematics.py が返す剛体姿勢を1コマずつキーにする。拡大縮小・変形は一切しない
"""
from __future__ import annotations

import base64
import math
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kinematics as K  # noqa: E402

ROOT = HERE.parent
ASSETS = ROOT / 'blender/assets/polyhaven'
MM = 0.001
HINGE = 5.0  # 表紙板がのどから離れて始まる位置（src/view/bookBody.ts と同じ）
PAPER = '#f6f2e9'

# ── 色・ノードの小道具 ───────────────────────────────────────────────────


def linear(hex_color):
    v = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v)


class Nodes:
    """ノードを1行で足すための薄い包み"""

    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def add(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            sock = n.inputs[k]
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, sock)
            else:
                sock.default_value = v
        return n

    def link(self, a, b):
        self.t.links.new(a, b)


def new_material(name):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:  # 5.x では最初からノードを持つ
        m.use_nodes = True
    return m, Nodes(m.node_tree)


def rgba(c):
    return (*c, 1.0)


# ── 紙 ──────────────────────────────────────────────────────────────────


class Paper:
    """画用紙の材質。色（絵 or 無地）と透けやすさだけが部品ごとに違う"""

    def __init__(self, textures, base_dir):
        self.images = {}
        self.textures = textures
        self.dir = Path(base_dir)
        self.cache = {}

    def image(self, tex_id):
        if tex_id not in self.images:
            src = self.textures[tex_id]['src']
            if src.startswith('data:'):
                header, b64 = src.split(',', 1)
                ext = '.png' if 'png' in header else '.webp' if 'webp' in header else '.jpg'
                with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
                    tmp.write(base64.b64decode(b64))
                    tmp_path = Path(tmp.name)
                try:
                    im = bpy.data.images.load(str(tmp_path), check_existing=False)
                    im.name = tex_id
                    im.pack()
                finally:
                    tmp_path.unlink(missing_ok=True)
                self.images[tex_id] = im
            else:
                self.images[tex_id] = bpy.data.images.load(str(self.dir / src), check_existing=True)
        return self.images[tex_id]

    def get(self, tex=None, color=PAPER, translucency=1.0, uv='UV', edge=False):
        key = (tex, color, round(translucency, 3), uv, edge)
        if key in self.cache:
            return self.cache[key]
        m, n = new_material('paper_' + (tex or color) + ('_edge' if edge else ''))
        info = n.add('ShaderNodeObjectInfo')
        co = n.add('ShaderNodeTexCoord')
        # 部品ごとに紙の目をずらす
        shift = n.add('ShaderNodeVectorMath', {0: co.outputs['Object'], 1: n.add('ShaderNodeCombineXYZ', {'X': info.outputs['Random'], 'Y': info.outputs['Random']}).outputs[0]}, operation='ADD')
        p = shift.outputs[0]

        # 地合い（厚みのムラ）と繊維。寸法は実寸: 0.35mm の粒 + 1.2mm×0.12mm の繊維
        cloudy = n.add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 380.0, 'Detail': 4.0, 'Roughness': 0.6})
        grain = n.add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 2600.0, 'Detail': 3.0, 'Roughness': 0.65})
        fibers = []
        for ang, sc in ((0.5, 1.0), (1.9, 1.15), (2.8, 0.9)):
            mp = n.add('ShaderNodeMapping', {'Vector': p, 'Rotation': (0, 0, ang), 'Scale': (700 * sc, 5200 * sc, 1.0)})
            tx = n.add('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': 1.0, 'Detail': 2.0, 'Distortion': 0.7})
            fibers.append(tx.outputs['Fac'] if 'Fac' in tx.outputs else tx.outputs[0])
        f = n.add('ShaderNodeMath', {0: fibers[0], 1: fibers[1]}, operation='MAXIMUM')
        f = n.add('ShaderNodeMath', {0: f.outputs[0], 1: fibers[2]}, operation='MAXIMUM')
        height = n.add('ShaderNodeMath', {0: f.outputs[0], 1: 0.7, 2: grain.outputs[0]}, operation='MULTIPLY_ADD')

        if tex:
            uvn = n.add('ShaderNodeUVMap', uv_map=uv)
            img = n.add('ShaderNodeTexImage', {'Vector': uvn.outputs[0]}, image=self.image(tex), interpolation='Cubic', extension='EXTEND')
            # 印刷インクの乗り: 紙に刷った色は画面の色より締まって見える
            base = n.add('ShaderNodeHueSaturation', {'Saturation': 1.12, 'Value': 0.97, 'Color': img.outputs['Color']}).outputs[0]
        else:
            base = n.add('ShaderNodeRGB').outputs[0]
            base.default_value = rgba(linear(color))
        # 地の白さのムラ（ごく弱く）
        vary = n.add('ShaderNodeMapRange', {'Value': cloudy.outputs[0], 'From Min': 0.3, 'From Max': 0.7, 'To Min': 0.955, 'To Max': 1.02})
        col = n.add('ShaderNodeVectorMath', {0: base, 1: vary.outputs[0]}, operation='MULTIPLY')

        rough = n.add('ShaderNodeMapRange', {'Value': grain.outputs[0], 'From Min': 0.3, 'From Max': 0.7, 'To Min': 0.78, 'To Max': 0.96})
        bump = n.add('ShaderNodeBump', {'Height': height.outputs[0], 'Strength': 0.55 if not edge else 0.9, 'Distance': 0.000045})
        # 紙のわずかなうねり（陰影だけ）
        wave = n.add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 22.0, 'Detail': 1.0})
        bump2 = n.add('ShaderNodeBump', {'Height': wave.outputs[0], 'Strength': 0.35, 'Distance': 0.0006, 'Normal': bump.outputs[0]})

        # 透過光は Subsurface（ランダムウォーク）。平均自由行程を紙厚 0.32mm の 1/3〜1/2 にすると
        # 通り抜ける光が1〜2割になり、日なたでは白い画用紙、裏に豆電球があるとにじんで透けて見える
        sss = n.add('ShaderNodeMapRange', {'Value': cloudy.outputs[0], 'From Min': 0.3, 'From Max': 0.7, 'To Min': 0.000105 * translucency, 'To Max': 0.000185 * translucency})
        bsdf = n.add('ShaderNodeBsdfPrincipled', {
            'Base Color': col.outputs[0], 'Roughness': rough.outputs[0], 'Specular IOR Level': 0.28, 'Diffuse Roughness': 0.6,
            'Subsurface Weight': 1.0 if translucency > 0 else 0.0, 'Subsurface Radius': (1.0, 0.72, 0.46), 'Subsurface Scale': sss.outputs[0],
            'Normal': bump2.outputs[0],
        }, subsurface_method='RANDOM_WALK')
        out = n.add('ShaderNodeOutputMaterial', {'Surface': bsdf.outputs[0]})
        del out
        self.cache[key] = m
        return m


def flat_mesh(name, part, rect):
    """外形と穴 → 三角形の平面メッシュ。UV は絵の rect、UVb は裏面の絵用（x を反転）"""
    loops = [part['outline']] + list(part.get('holes') or [])
    lift = (part.get('lift') or 0.0) * MM
    verts = [Vector((x * MM, y * MM, lift)) for l in loops for x, y in l]
    tris = tessellate_polygon([[Vector((x, y, 0)) for x, y in l] for l in loops])
    me = bpy.data.meshes.new(name)

    def ccw(t):
        a, b, c = (verts[i] for i in t)
        return t if (b - a).cross(c - a).z > 0 else (t[0], t[2], t[1])

    me.from_pydata(verts, [], [ccw(t) for t in tris])
    x0, y0, x1, y1 = rect or (0, 0, 1, 1)
    flat = [q for l in loops for q in l]
    for uv_name, mirror in (('UV', False), ('UVb', True)):
        layer = me.uv_layers.new(name=uv_name)
        for lp in me.loops:
            x, y = flat[lp.vertex_index]
            u = (x - x0) / (x1 - x0)
            layer.data[lp.index].uv = (1 - u if mirror else u, (y - y0) / (y1 - y0))
    me.validate()
    return me


# ── 本体・机・光 ─────────────────────────────────────────────────────────


def link(obj, coll):
    coll.objects.link(obj)
    return obj


def box(name, x0, x1, y0, y1, z0, z1, bevel, coll, mats):
    v = [(x * MM, y * MM, z * MM) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    layer = me.uv_layers.new(name='UV')
    for lp in me.loops:
        co = me.vertices[lp.vertex_index].co / MM
        layer.data[lp.index].uv = ((co.x - x0) / (x1 - x0), (co.y - y0) / (y1 - y0))
    for m in mats:
        me.materials.append(m)
    ob = link(bpy.data.objects.new(name, me), coll)
    b = ob.modifiers.new('bevel', 'BEVEL')
    b.width = bevel * MM
    b.segments = 3
    return ob


def cloth_material(name, image, color):
    m, n = new_material(name)
    if image:
        base = n.add('ShaderNodeTexImage', {'Vector': n.add('ShaderNodeUVMap', uv_map='UV').outputs[0]}, image=image, interpolation='Cubic').outputs[0]
    else:
        base = n.add('ShaderNodeRGB').outputs[0]
        base.default_value = rgba(linear(color))
    co = n.add('ShaderNodeTexCoord').outputs['Object']
    hs = []
    for i, rot in enumerate((0.0, math.pi / 2)):
        mp = n.add('ShaderNodeMapping', {'Vector': co, 'Rotation': (0, 0, rot)})
        hs.append(n.add('ShaderNodeTexWave', {'Vector': mp.outputs[0], 'Scale': 560.0, 'Distortion': 1.4, 'Detail': 2.0, 'Detail Scale': 2.0}).outputs[0])
    h = n.add('ShaderNodeMath', {0: hs[0], 1: hs[1]}, operation='MAXIMUM')
    bump = n.add('ShaderNodeBump', {'Height': h.outputs[0], 'Strength': 0.5, 'Distance': 0.00012})
    bsdf = n.add('ShaderNodeBsdfPrincipled', {'Base Color': base, 'Roughness': 0.82, 'Specular IOR Level': 0.25, 'Sheen Weight': 0.12, 'Sheen Roughness': 0.5, 'Normal': bump.outputs[0]})
    n.add('ShaderNodeOutputMaterial', {'Surface': bsdf.outputs[0]})
    return m


def page_mesh(name, W, H, side, thick):
    """台紙。のど側は厚み0、小口側で thick になるくさび"""
    s = 1 if side == 'B' else -1
    X = s * W
    v = [(0, 0, 0), (X, 0, 0), (X, H, 0), (0, H, 0), (X, 0, -thick), (X, H, -thick)]
    top = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
    faces = [top, (1, 4, 5, 2) if s > 0 else (2, 5, 4, 1), (0, 4, 1) if s > 0 else (1, 4, 0), (3, 2, 5) if s > 0 else (5, 2, 3), (0, 3, 5, 4) if s > 0 else (4, 5, 3, 0)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x * MM, y * MM, z * MM) for x, y, z in v], [], faces)
    layer = me.uv_layers.new(name='UV')
    for poly in me.polygons:
        poly.material_index = 0 if poly.index == 0 else 1
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co / MM
            layer.data[li].uv = ((co.x + W) / (2 * W), co.y / H)
    return me


def desk(coll):
    m, n = new_material('desk')
    co = n.add('ShaderNodeTexCoord').outputs['Object']
    # 木目を左右方向に。画像1枚 = 1.25m
    mp = n.add('ShaderNodeMapping', {'Vector': co, 'Rotation': (0, 0, math.pi / 2), 'Scale': (0.8, 0.8, 0.8), 'Location': (0.31, 0.13, 0)}).outputs[0]
    img = lambda f, srgb: n.add('ShaderNodeTexImage', {'Vector': mp}, image=_asset(f, srgb), interpolation='Cubic').outputs[0]
    nrm = n.add('ShaderNodeNormalMap', {'Color': img('desk_nor.jpg', False), 'Strength': 0.6})
    bsdf = n.add('ShaderNodeBsdfPrincipled', {'Base Color': img('desk_diff.jpg', True), 'Roughness': n.add('ShaderNodeMath', {0: img('desk_rough.jpg', False), 1: 0.82}, operation='MULTIPLY').outputs[0],
                                              'Specular IOR Level': 0.45, 'Coat Weight': 0.12, 'Coat Roughness': 0.35, 'Normal': nrm.outputs[0]})
    n.add('ShaderNodeOutputMaterial', {'Surface': bsdf.outputs[0]})
    return box('desk', -1100, 1100, -620, 980, -32, 0, 3, coll, [m])


def _asset(name, srgb=True):
    im = bpy.data.images.load(str(ASSETS / name), check_existing=True)
    if not srgb:
        im.colorspace_settings.name = 'Non-Color'
    return im


# 照明プリセット。向きと色は src/view/stage.ts の LIGHTS にそろえ、強さは Cycles の実写寄りに合わせ直してある
LIGHTS = {
    'morning': dict(sun_dir=(-0.66, -0.30, 0.62), sun_color='#fff1dc', sun=6.6, room=0.27, background=1.0, window=2.3, window_color='#dfeaff', bulbs=0.0, exposure=-0.05),
    'sunset': dict(sun_dir=(-0.86, -0.34, 0.44), sun_color='#ffd0a0', sun=6.4, room=0.15, background=0.65, window=1.3, window_color='#c3c4f0', bulbs=0.35, exposure=0.06),
    'night': dict(sun_dir=(0.55, 0.30, 0.78), sun_color='#8ea6e8', sun=0.26, room=0.030, background=0.07, window=0.42, window_color='#6f86d8', bulbs=1.0, exposure=0.6),
}
ROOM_YAW = -0.34
ROOM_TINT = (1.16, 1.0, 0.82)
BULB_WATT = 0.055


def lighting(name, coll):
    L = LIGHTS[name]
    center = Vector((0, 0.135, 0.06))
    d = Vector(L['sun_dir']).normalized()

    # 部屋（HDRI）
    w = bpy.data.worlds.new('room')
    bpy.context.scene.world = w
    if w.node_tree is None:
        w.use_nodes = True
    n = Nodes(w.node_tree)
    co = n.add('ShaderNodeTexCoord').outputs['Generated']
    # Web 版で本の奥に見える向きに合わせる
    mp = n.add('ShaderNodeMapping', {'Vector': co, 'Rotation': (0, 0, math.pi - ROOM_YAW)}, vector_type='POINT').outputs[0]
    env = n.add('ShaderNodeTexEnvironment', {'Vector': mp}, image=_asset('room.hdr'))
    env.image.colorspace_settings.name = 'Linear Rec.709'
    tint = n.add('ShaderNodeVectorMath', {0: env.outputs[0], 1: ROOM_TINT}, operation='MULTIPLY')
    # 写り込む背景の明るさは、照明としての強さと別に決める（部屋の奥は机の上より明るく写したい）
    seen = n.add('ShaderNodeMapRange', {'Value': n.add('ShaderNodeLightPath').outputs['Is Camera Ray'], 'To Min': L['room'], 'To Max': L['background']})
    bg = n.add('ShaderNodeBackground', {'Color': tint.outputs[0], 'Strength': seen.outputs[0]})
    n.add('ShaderNodeOutputWorld', {'Surface': bg.outputs[0]})

    # 太陽
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = L['sun']
    sun.color = linear(L['sun_color'])
    sun.angle = math.radians(1.1)
    so = link(bpy.data.objects.new('sun', sun), coll)
    so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()

    # 窓枠: 太陽と本の間に置いた実物の桟。カメラには映さず、影だけを落とす
    right = Vector((0, 0, 1)).cross(d).normalized()
    up = d.cross(right)
    black, nb = new_material('mullion')
    nb.add('ShaderNodeOutputMaterial', {'Surface': nb.add('ShaderNodeBsdfDiffuse', {'Color': (0, 0, 0, 1)}).outputs[0]})
    M = Matrix((right, up, d)).transposed().to_4x4()
    M.translation = center + d * 0.95
    for i, (x0, x1, y0, y1) in enumerate(((-420, -386, -1600, 1600), (444, 478, -1600, 1600), (-1700, 1700, -450, -418), (-1700, 1700, 456, 486))):
        b = box('mullion%d' % i, x0, x1, y0, y1, -8, 8, 1, coll, [black])
        b.matrix_world = M
        b.visible_camera = b.visible_diffuse = b.visible_glossy = b.visible_transmission = False

    # 窓からの空の光（やわらかい面光源）
    area = bpy.data.lights.new('window', 'AREA')
    area.shape = 'RECTANGLE'
    area.size, area.size_y = 1.5, 1.1
    area.energy = L['window']
    area.color = linear(L['window_color'])
    ao = link(bpy.data.objects.new('window', area), coll)
    wd = Vector((d.x * 1.0, d.y - 0.45, max(d.z, 0.55))).normalized()
    ao.location = center + wd * 1.55
    ao.rotation_euler = wd.to_track_quat('Z', 'Y').to_euler()
    ao.visible_camera = False
    return L


# ── 動き ────────────────────────────────────────────────────────────────


def to_matrix(f):
    return Matrix(((f.x[0], f.y[0], f.z[0], f.o[0] * MM), (f.x[1], f.y[1], f.z[1], f.o[1] * MM), (f.x[2], f.y[2], f.z[2], f.o[2] * MM), (0, 0, 0, 1)))


def rot_y(angle, origin):
    """x軸を (cos,0,sin) へ向ける、のど軸まわりの姿勢"""
    c, s = math.cos(angle), math.sin(angle)
    return K.Frame(origin, (c, 0.0, s), (0.0, 1.0, 0.0), (-s, 0.0, c))


class Track:
    """1コマずつの姿勢を貯めて、最後にまとめてキーにする"""

    def __init__(self, obj):
        self.obj = obj
        obj.rotation_mode = 'QUATERNION'
        self.keys = {}  # data_path → {index: [値…]}
        self.last_q = None

    def pose(self, f):
        m = to_matrix(f)
        q = m.to_quaternion()
        if self.last_q is not None and q.dot(self.last_q) < 0:
            q.negate()
        self.last_q = q
        self.put('location', m.translation)
        self.put('rotation_quaternion', q)

    def put(self, path, values):
        k = self.keys.setdefault(path, {})
        for i, v in enumerate(values if hasattr(values, '__len__') else [values]):
            k.setdefault(i, []).append(float(v))


def bake(datablock, keys, frames):
    """fcurve を直接作る（keyframe_insert の数十倍速い）。値が動かないものは定数として代入する"""
    moving = {p: k for p, k in keys.items() if any(max(v) - min(v) > 1e-9 for v in k.values())}
    for p, k in keys.items():
        if p not in moving:
            _assign(datablock, p, {i: v[0] for i, v in k.items()})
    if not moving or len(frames) < 2:
        return
    act = bpy.data.actions.new(datablock.name)
    slot = act.slots.new(id_type=datablock.id_type, name=datablock.name)
    strip = act.layers.new('base').strips.new(type='KEYFRAME')
    bag = strip.channelbag(slot, ensure=True)
    for p, k in moving.items():
        for i in sorted(k):
            single = len(k) == 1 and p in SCALAR
            fc = bag.fcurves.new(p) if single else bag.fcurves.new(p, index=i)
            fc.keyframe_points.add(len(frames))
            fc.keyframe_points.foreach_set('co', [c for fr, v in zip(frames, k[i]) for c in (fr, v)])
            mode = 0 if p == 'hide_render' else 1  # 0=CONSTANT, 1=LINEAR
            fc.keyframe_points.foreach_set('interpolation', [mode] * len(frames))
            fc.update()
    ad = datablock.animation_data_create()
    ad.action = act
    ad.action_slot = slot


SCALAR = {'hide_render', 'energy', 'dof.focus_distance', 'lens'}


def _assign(db, path, vals):
    parent, _, last = path.rpartition('.')
    owner = db.path_resolve(parent) if parent else db
    cur = getattr(owner, last)
    if hasattr(cur, '__len__'):
        for i, v in vals.items():
            cur[i] = v
    else:
        setattr(owner, last, type(cur)(vals[0]))


# ── 組み立て ────────────────────────────────────────────────────────────


class PopUpBook:
    """本1冊。pose(turn, pull, train, time) を1コマずつ呼び、bake() で確定する"""

    def __init__(self, scene, base_dir, coll, active):
        self.scene, self.book, self.spreads = scene, scene['book'], scene['spreads']
        self.coll = coll
        self.active = active  # 立体を作る見開き
        self.paper = Paper(scene['textures'], base_dir)
        self.tracks = {}
        self.data_tracks = []
        self._body()
        self.parts = []
        self.petals = None
        self.strap = None
        self.bulbs = []
        self._spread(self.spreads[active])

    def track(self, obj):
        t = self.tracks[obj.name] = Track(obj)
        return t

    def _body(self):
        b = self.book
        W, H, o, t = b['pageWidth'], b['pageHeight'], b['overhang'], b['boardThickness']
        leaf = max(0.5, W * math.tan(b['leafDeg'] * K.DEG * 0.5))
        cover = lambda key: self.paper.image(b[key]) if b.get(key) else None
        self.front = self.track(box('cover_front', HINGE, W + o, -o, H + o, 0.1, t, 0.7, self.coll, [cloth_material('cloth_front', cover('coverFront'), b['coverColor'])]))
        self.back = self.track(box('cover_back', HINGE, W + o, -o, H + o, -t, -0.1, 0.7, self.coll, [cloth_material('cloth_back', cover('coverBack'), b['coverColor'])]))
        white = self.paper.get(color='#f3ede0', translucency=0.0)
        self.pages = []
        for j, s in enumerate(self.spreads):
            pair = []
            for side in 'AB':
                me = page_mesh('page_%d%s' % (j, side), W, H, side, leaf)
                me.materials.append(self.paper.get(tex=s['ground'], translucency=0.0))
                me.materials.append(white)
                pair.append(self.track(link(bpy.data.objects.new(me.name, me), self.coll)))
            self.pages.append(pair)
        # 背: 断面を2点ベジエにした布の帯。局所 (X,Y,Z) = 本の (x, z, −y)
        cu = bpy.data.curves.new('spine', 'CURVE')
        cu.dimensions = '2D'
        cu.fill_mode = 'NONE'
        cu.resolution_u = 24
        cu.extrude = (H / 2 + o) * MM
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(1)
        for p in sp.bezier_points:
            p.handle_left_type = p.handle_right_type = 'FREE'
        cu.materials.append(cloth_material('cloth_spine', None, b['coverColor']))
        ob = link(bpy.data.objects.new('spine', cu), self.coll)
        ob.matrix_world = Matrix(((1, 0, 0, 0), (0, 0, -1, H / 2 * MM), (0, 1, 0, 0), (0, 0, 0, 1)))
        so = ob.modifiers.new('solid', 'SOLIDIFY')
        so.thickness = 0.5 * MM
        so.offset = 0
        self.spine_curve = cu
        self.spine_keys = {}

    def _spread(self, spec):
        th = self.book['paperThickness']

        def add(p, frame_key, name):
            t = p.get('thickness') or th
            tex, back = p.get('front'), p.get('back')
            me = flat_mesh(name, p, self.scene['textures'][tex]['rect'] if tex else None)
            trans = p.get('translucency', 0.4 if t > 0.5 else 1.0)
            color = p.get('color', PAPER)
            me.materials.append(self.paper.get(tex=tex, color=color, translucency=trans))
            me.materials.append(self.paper.get(tex=back, color=PAPER if not back else color, translucency=trans, uv='UVb'))
            me.materials.append(self.paper.get(color='#fffdf8', translucency=trans, edge=True))
            ob = link(bpy.data.objects.new(name, me), self.coll)
            s = ob.modifiers.new('thickness', 'SOLIDIFY')
            s.thickness = t * MM
            s.offset = 0.0
            s.use_rim = True
            s.material_offset = 1
            s.material_offset_rim = 2
            self.parts.append((self.track(ob), frame_key))

        for m in spec['mechanisms']:
            for p in m['parts']:
                add(p, '%s.%s' % (m['id'], p['panel']), '%s/%s' % (m['id'], p['id']))
            if m['type'] == 'pullflip':
                self._strap(m)
        for i, car in enumerate((spec.get('train') or {}).get('cars', [])):
            add(car['part'], 'train.%d' % i, 'train/%d' % i)

        # 豆電球: 小さなガラス球 + 点光源（大きさを持たせてノイズを抑える）
        def solid(name, make):
            me, bm = bpy.data.meshes.new(name), bmesh.new()
            make(bm)
            for f in bm.faces:
                f.smooth = True
            bm.to_mesh(me)
            bm.free()
            return me

        me = solid('bulb', lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=K.BULB_RADIUS * MM))
        wire, nw = new_material('wire')
        nw.add('ShaderNodeOutputMaterial', {'Surface': nw.add('ShaderNodeBsdfPrincipled', {'Base Color': (0.72, 0.38, 0.20, 1), 'Metallic': 1.0, 'Roughness': 0.38}).outputs[0]})
        for b in spec.get('bulbs') or []:
            col = linear(b['color'])
            m, n = new_material('bulb_' + b['id'])
            em = n.add('ShaderNodeEmission', {'Color': rgba(col), 'Strength': 0.0})
            n.add('ShaderNodeOutputMaterial', {'Surface': em.outputs[0]})
            mesh = me.copy()
            mesh.materials.append(m)
            ob = link(bpy.data.objects.new('bulb_' + b['id'], mesh), self.coll)
            ob.visible_shadow = False
            la = bpy.data.lights.new('lamp_' + b['id'], 'POINT')
            la.color = col
            la.shadow_soft_size = 1.6 * MM
            lo = link(bpy.data.objects.new('lamp_' + b['id'], la), self.coll)
            # 腕: パネル裏の蝶番から球まで、長さ一定の針金。局所 y 軸が針金の向き
            L = abs(b['pos'][2]) * MM
            arm = solid('arm', lambda bm: bmesh.ops.create_cone(bm, segments=10, radius1=0.26 * MM, radius2=0.26 * MM, depth=L, cap_ends=True, matrix=Matrix.Translation((0, L / 2, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')))
            arm.materials.append(wire)
            at = self.track(link(bpy.data.objects.new('arm_' + b['id'], arm), self.coll))
            self.bulbs.append((b, ob, lo, em, {'loc': [], 'hide': [], 'energy': [], 'arm': at}))

        if spec.get('confetti'):
            self._petals(spec['confetti'])

    def _strap(self, m):
        """のどをまたぐ紙ひも。長さ一定の折れ線（3点）に幅を持たせた帯"""
        cu = bpy.data.curves.new('strap', 'CURVE')
        cu.dimensions = '3D'
        cu.extrude = m['strapWidth'] / 2 * MM
        sp = cu.splines.new('POLY')
        sp.points.add(2)
        mat, slide = self._strap_paper(m)
        cu.materials.append(mat)
        ob = link(bpy.data.objects.new('strap', cu), self.coll)
        ob.matrix_world = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        self.strap = (cu, m, {}, slide)

    def _strap_paper(self, m):
        """引く前に地面とつながって見える絵を刷る。絵の位置は attach から測った紙の長さで決まるので、引くと絵ごと滑る"""
        tex = m.get('strapFront')
        if not tex:
            return self.paper.get(), None
        mat = self.paper.get(tex, uv='')
        img = next(n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE')
        x0, _, x1, _ = self.paper.textures[tex]['rect']
        # 曲線の UV は U が attach→slot で 0→1、V が幅。U に、いま上に出ている紙の長さを掛けて絵の x に直す
        at = mat.node_tree.nodes.new('ShaderNodeMapping')
        at.name = 'slide'
        at.inputs['Location'].default_value = ((m['r'] - x0) / (x1 - x0), 0, 0)
        co = mat.node_tree.nodes.new('ShaderNodeTexCoord')
        mat.node_tree.links.new(co.outputs['UV'], at.inputs['Vector'])
        mat.node_tree.links.new(at.outputs[0], img.inputs['Vector'])
        return mat, (mat.node_tree, x1 - x0, [])

    def _petals(self, c):
        me = bpy.data.meshes.new('petal')
        a = c['size'] / 2
        pts = [(0, -a), (0.42 * a, -0.62 * a), (0.62 * a, -0.05 * a), (0.52 * a, 0.55 * a), (0.22 * a, a), (0, 0.72 * a), (-0.22 * a, a), (-0.52 * a, 0.55 * a), (-0.62 * a, -0.05 * a), (-0.42 * a, -0.62 * a)]
        z = lambda x, y: abs(x) * 0.35 + (y / a) ** 2 * c['size'] * 0.05
        v = [(x * MM, y * MM, z(x, y) * MM) for x, y in pts]
        me.from_pydata(v, [], [(0, 1, 2, 3, 4, 5), (0, 5, 6, 7, 8, 9)])
        self.petals = []
        for i in range(c['count']):
            data = me if i == 0 else me.copy()
            data.materials.clear()
            data.materials.append(self.paper.get(color=c['colors'][i % len(c['colors'])]))
            ob = link(bpy.data.objects.new('petal_%03d' % i, data), self.coll)
            s = ob.modifiers.new('thickness', 'SOLIDIFY')
            s.thickness = 0.12 * MM
            ob.rotation_mode = 'XYZ'
            self.petals.append((ob, {'location': {0: [], 1: [], 2: []}, 'rotation_euler': {0: [], 1: [], 2: []}, 'hide_render': {0: []}}))
        self.petal_spec = c

    def pose(self, turn, pull=0.0, train=0.0, time=0.0, bulb=0.0, confetti=1.0):
        """1コマぶんの姿勢を追加し、有効な見開きの開き角 [rad] を返す"""
        b = self.book
        p = K.solve_book(b, self.spreads, turn)
        o = p.origin
        self.front.pose(rot_y(p.leaves[0][0], o))
        self.back.pose(rot_y(0.0, o))
        for j, g in enumerate(p.gutters):
            A, B = self.pages[j]
            A.pose(rot_y(p.leaves[j][0] - math.pi, o))
            B.pose(rot_y(p.leaves[j + 1][1], o))
        self._spine(p)
        j = self.active
        g = p.gutters[j]
        s = K.solve_spread(self.spreads[j], g, pull, train)
        for t, key in self.parts:
            t.pose(s.frames[key])
        for (spec, _, _, _, k), (pos, foot, op, shown) in zip(self.bulbs, s.bulbs):
            y = K.norm(K.sub(pos, foot))
            x = K.norm(K.cross(y, s.frames[spec['panel']].z if op < 0.7 else s.frames[spec['panel']].y))
            k['arm'].pose(K.Frame(foot, x, y, K.cross(x, y)))
            flick = 1 + 0.035 * math.sin(time * 7.1 + len(spec['id']) * 2.3) + 0.02 * math.sin(time * 17.3)
            k['arm'].put('hide_render', not shown)
            k['hide'].append(float(not shown))
            k['loc'].append(tuple(v * MM for v in pos))
            k['energy'].append(bulb * spec['power'] * flick * op * op * BULB_WATT)
        if self.strap and s.pull:
            _, _, k, slide = self.strap
            pl = s.pull
            if slide:
                slide[2].append(-pl.strapFree / slide[1])
            for i, q in enumerate((pl.attach, pl.strapMid, pl.slot)):
                w = K.lin(q, (0.3, g.n))
                for c, v in enumerate((w[0] * MM, w[2] * MM, -w[1] * MM)):
                    k.setdefault((i, c), []).append(v)
        if self.petals:
            count = round(len(self.petals) * K.clamp(confetti, 0, 1))
            for i, (_, k) in enumerate(self.petals):
                q, r = K.petal_pose(self.petal_spec, i, time)
                for c in range(3):
                    k['location'][c].append(q[c] * MM)
                    k['rotation_euler'][c].append(r[c])
                k['hide_render'][0].append(0.0 if i < count else 1.0)
        return g.angle

    def _spine(self, p):
        """前後の表紙の外側の縁を、長さ一定の3次ベジエでつなぐ（src/view/bookBody.ts と同じ式）"""
        t = self.book['boardThickness']
        ox, oz = p.origin[0], p.origin[2]
        phi = p.leaves[0][0]
        lift = 0.15

        def at(ang, x, out):
            return (ox + x * math.cos(ang) - out * math.sin(ang), oz + x * math.sin(ang) + out * math.cos(ang))

        P, Q = at(phi, HINGE + 1.5, t - lift), at(0.0, HINGE + 1.5, -(t - lift))
        dp, dq = (-math.cos(phi), -math.sin(phi)), (-1.0, 0.0)
        want = 2 * (HINGE + 1.5) + 1.2

        def ctrl(h):
            return (P[0] + dp[0] * h, P[1] + dp[1] * h), (Q[0] + dq[0] * h, max(lift, Q[1] + dq[1] * h))

        def size(h):
            A, B = ctrl(h)
            total, prev = 0.0, P
            for i in range(1, 25):
                u = i / 24
                v = 1 - u
                c = tuple(v ** 3 * P[a] + 3 * v * v * u * A[a] + 3 * v * u * u * B[a] + u ** 3 * Q[a] for a in (0, 1))
                total += math.hypot(c[0] - prev[0], c[1] - prev[1])
                prev = c
            return total

        lo, hi = 0.0, 16.0
        for _ in range(18):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if size(mid) < want else (lo, mid)
        A, B = ctrl((lo + hi) / 2)
        for key, v in (((0, 'co'), P), ((0, 'handle_right'), A), ((0, 'handle_left'), P), ((1, 'handle_left'), B), ((1, 'co'), Q), ((1, 'handle_right'), Q)):
            for c in (0, 1):
                self.spine_keys.setdefault((key, c), []).append(v[c] * MM)

    def bake(self, frames):
        for t in self.tracks.values():
            bake(t.obj, t.keys, frames)
        curve = {}
        for ((i, attr), c), v in self.spine_keys.items():
            curve.setdefault('splines[0].bezier_points[%d].%s' % (i, attr), {})[c] = v
        bake(self.spine_curve, curve, frames)
        if self.strap:
            cu, _, keys, slide = self.strap
            k = {}
            for (i, c), v in keys.items():
                k.setdefault('splines[0].points[%d].co' % i, {})[c] = v
            for i in range(3):
                cu.splines[0].points[i].co[3] = 1.0
            bake(cu, k, frames)
            if slide:
                bake(slide[0], {'nodes["slide"].inputs[3].default_value': {0: slide[2]}}, frames)
        for spec, ob, lo, em, k in self.bulbs:
            loc = {i: [p[i] for p in k['loc']] for i in range(3)}
            bake(ob, {'location': loc, 'hide_render': {0: k['hide']}}, frames)
            bake(lo, {'location': loc}, frames)
            bake(lo.data, {'energy': {0: k['energy']}}, frames)
            peak = max(k['energy'])
            em.inputs['Strength'].default_value = 400 * peak / BULB_WATT if peak > 0 else 0.0
        for ob, k in self.petals or []:
            bake(ob, k, frames)
