/** 撮影・書き出し用の窓口（tools/*.mjs が使う）。?dev または ?source=code のときだけ読み込む。 */
import * as THREE from 'three';
import { DEG, openAt, solveBook } from '../core/index.ts';
import type { LightName, PopUpScene } from '../core/types.ts';
import { exportScene } from '../scenes/export.ts';
import type { BuiltScene } from '../scenes/builder.ts';
import { BookView, texturesFromScene } from '../view/bookView.ts';
import type { CameraPose } from '../view/camera.ts';
import type { V3 } from '../core/vec.ts';
import { type RecordOptions, recordMovie, renderFrame } from './movie/record.ts';
import type { Script } from './movie/timeline.ts';
import { Framing, orbitPose, spreadHeight } from './framing.ts';
import type { Viewport } from './viewport.ts';

export interface Shot { w: number; h: number; spread: number; open: number; pull?: number; train?: number; light?: LightName; cam: CameraPose; samples?: number; time?: number; confetti?: number }
/** render.py --loop が書き出す、1コマごとの動きの記録 */
export interface Track { fps: number; spread: number; light: LightName; frames: { open: number; pull: number; train: number; time: number; confetti: number; camera: CameraPose }[] }

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** 記録を台本にする。コマの間は直線でつなぐ（Blender のモーションブラーと同じ扱い） */
const scriptOf = (k: Track, spreads: number): Script => (time) => {
  const n = k.frames.length, f = time * k.fps, i = Math.floor(f), t = f - i;
  const a = k.frames[((i % n) + n) % n]!, b = k.frames[(((i + 1) % n) + n) % n]!;
  const m = (key: 'open' | 'pull' | 'train' | 'confetti'): number => mix(a[key], b[key], t);
  const A = a.camera, B = b.camera;
  return {
    view: { book: openAt(spreads, k.spread, m('open')), spread: Array.from({ length: spreads }, () => ({ pull: m('pull'), train: m('train') })), time: a.time + t / k.fps, confetti: m('confetti') },
    lights: { [k.light]: 1 },
    pose: { eye: mix3(A.eye, B.eye, t), target: mix3(A.target, B.target, t), focus: mix3(A.focus ?? A.target, B.focus ?? B.target, t), lens: mix(A.lens, B.lens, t), ...(A.fstop ? { fstop: A.fstop } : {}) },
  };
};

const base64 = (d: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return btoa(s);
};

export function installDev(vp: Viewport, page: () => BookView, built: (BuiltScene & { warnings: string[] }) | null, hold: (on: boolean) => void): void {
  /** openScene で読み込んだ別の本。あれば画面の本の代わりに撮る */
  let other: BookView | null = null;
  const view = (): BookView => other ?? page();
  const png = (): string => vp.canvas.toDataURL('image/png').split(',')[1]!;
  const shoot = async (s: Shot): Promise<string> => {
    hold(true);
    const v = view(), n = v.scene.spreads.length;
    vp.setFixedSize({ w: s.w, h: s.h });
    vp.pose(v, { book: openAt(n, s.spread, s.open), spread: v.scene.spreads.map(() => ({ pull: s.pull ?? 0, train: s.train ?? 0.5 })), time: s.time ?? 3, confetti: s.confetti ?? 1 }, { [s.light ?? 'morning']: 1 });
    await vp.bake(v, s.samples ?? 32, 0, () => s.cam);
    return png();
  };
  Object.assign(window, {
    shoot,
    /** 別の scene.json を開く（絵は data URL にして渡す）。以後の撮影はこの本を写す */
    async openScene(scene: PopUpScene): Promise<void> {
      hold(true);
      const v = new BookView(scene, await texturesFromScene(scene, ''));
      vp.stage.scene.remove(view().root);
      vp.stage.scene.add(v.root);
      vp.warm(other = v);
    },
    /** 開き具合 open のときの開き角 [度] と、画面いっぱいに収まる自動の構図 */
    framing(spread: number, open: number, aspect: number): { angle: number; cam: CameraPose } {
      const { book, spreads } = view().scene;
      const theta = solveBook(book, spreads, openAt(spreads.length, spread, open)).gutters[spread]!.angle;
      return { angle: theta / DEG, cam: orbitPose(new Framing(book, spreadHeight(spreads[spread]!)).at(theta, aspect, { x: 0.12, top: 0.12, bottom: 0.12 })) };
    },
    async exportTrack(k: Track, o: Pick<RecordOptions, 'width' | 'height' | 'samples'>): Promise<string> {
      hold(true);
      const r = await recordMovie(vp, view(), { ...o, fps: k.fps, format: 'mp4', to: k.frames.length / k.fps, script: scriptOf(k, view().scene.spreads.length) }, () => {}, new AbortController().signal);
      return base64(r!.data);
    },
    async movieFrame(o: { w: number; h: number; t: number; samples?: number }): Promise<string> {
      hold(true);
      vp.setFixedSize({ w: o.w, h: o.h });
      await renderFrame(vp, view(), o.t, 30, o.samples ?? 20, 0);
      return png();
    },
    async exportMovie(o: RecordOptions): Promise<{ name: string; b64: string } | null> {
      hold(true);
      const r = await recordMovie(vp, view(), o, () => {}, new AbortController().signal);
      return r && { name: r.name, b64: base64(r.data) };
    },
    async exportStorybook(): Promise<{ files: { path: string; b64: string }[]; warnings: string[] }> {
      if (!built) throw new Error('?source=code で開いてください');
      return { files: (await exportScene(built)).map((f) => ({ path: f.path, b64: base64(f.data) })), warnings: built.warnings };
    },
    async pick(s: Shot, x: number, y: number): Promise<{ d: number; name: string; p: number[] }[]> {
      await shoot({ ...s, samples: 1 });
      const rc = new THREE.Raycaster(), v = view();
      rc.setFromCamera(new THREE.Vector2((x / s.w) * 2 - 1, 1 - (y / s.h) * 2), vp.camera);
      return rc.intersectObject(v.root, true).slice(0, 8).map((q) => {
        const part = v.spreads.flatMap((n) => n.parts).find((p) => p.mesh === q.object);
        return { d: q.distance, name: `${part?.frame ?? ''} ${q.object.name}`, p: v.root.worldToLocal(q.point.clone()).toArray() };
      });
    },
    release: () => { vp.setFixedSize(null); hold(false); },
  });
}
