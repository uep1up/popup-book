/** 台本の部品: 時刻から決まるカメラの道すじ */
import { type V3, DEG, clamp } from '../../core/index.ts';
import type { ViewState } from '../../view/bookView.ts';
import type { CameraPose } from '../../view/camera.ts';
import { orbitPose } from '../framing.ts';
import { smoother } from '../nav.ts';
import type { Weights } from '../storybook.ts';

/** 時刻 [s] から、本の姿勢・光・カメラを決める関数 */
export type Script = (time: number) => { view: ViewState; lights: Weights; pose: CameraPose };
/** つなぎ目なしにくり返す台本 */
export interface Reel { seconds: number; at: Script }
export interface Key { t: number; az: number; el: number; dist: number; target: V3; focus: V3; fstop: number }

/** 周期つきの Catmull–Rom（時間間隔の違いを考慮した接線） */
export const cameraPath = (KEYS: readonly Key[], DURATION: number) => (t: number): CameraPose => {
  const n = KEYS.length;
  let i = KEYS.findIndex((_, k) => (KEYS[k + 1]?.t ?? DURATION) > t);
  if (i < 0) i = n - 1;
  const at = (k: number): { t: number; v: number[] } => {
    const m = ((k % n) + n) % n, q = KEYS[m]!;
    return { t: q.t + Math.floor(k / n) * DURATION, v: [q.az, q.el, Math.log(q.dist), ...q.target, ...q.focus, Math.log(q.fstop)] };
  };
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const L = c.t - b.t, u = clamp((t - b.t) / L, 0, 1), u2 = u * u, u3 = u2 * u;
  const v = b.v.map((p1, k) => {
    const p2 = c.v[k]!;
    const m1 = ((p2 - a.v[k]!) / (c.t - a.t)) * L, m2 = ((d.v[k]! - p1) / (d.t - b.t)) * L;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  });
  return orbitPose({ az: v[0]! * DEG, el: v[1]! * DEG, dist: Math.exp(v[2]!), target: [v[3]!, v[4]!, v[5]!], focus: [v[6]!, v[7]!, v[8]!], fstop: Math.exp(v[9]!), lens: 40 });
};

export const ramp = (t: number, a: number, b: number): number => smoother((t - a) / (b - a));
