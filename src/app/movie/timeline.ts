/**
 * 撮影モードの台本（24秒・つなぎ目なしのループ）。
 * 時刻 t だけから、本の姿勢・タブ・電車・光・カメラがすべて決まる。画面での再生と書き出しは同じ関数を通る。
 */
import { type V3, DEG, clamp, openAt, turning } from '../../core/index.ts';
import type { ViewState } from '../../view/bookView.ts';
import type { CameraPose } from '../../view/camera.ts';
import { orbitPose } from '../framing.ts';
import { smoother } from '../nav.ts';
import { type Weights, lightWeights, mixWeights } from '../storybook.ts';

export const DURATION = 24;

/** 時刻 [s] から、本の姿勢・光・カメラを決める関数 */
export type Script = (time: number) => { view: ViewState; lights: Weights; pose: CameraPose };

interface Key { t: number; az: number; el: number; dist: number; target: V3; focus: V3; fstop: number }
// 見せ場ごとの構図: 閉じた本 → 春（電車を低く追う）→ めくり → 昼の街 → タブに寄る → 夜の屋台に寄る → めくり → 城を見上げる → 閉じる
const KEYS: Key[] = [
  { t: 0.0, az: 20, el: 41, dist: 650, target: [104, 132, 6], focus: [104, 128, 14], fstop: 5.6 },
  { t: 1.5, az: 24, el: 35, dist: 640, target: [92, 132, 18], focus: [96, 116, 20], fstop: 5.6 },
  { t: 2.3, az: 21, el: 30, dist: 850, target: [50, 132, 66], focus: [40, 110, 44], fstop: 7 },
  { t: 3.4, az: 10, el: 24, dist: 730, target: [10, 130, 52], focus: [6, 104, 50], fstop: 7 },
  { t: 5.1, az: -10, el: 16, dist: 545, target: [0, 122, 50], focus: [0, 90, 52], fstop: 5 },
  { t: 6.9, az: -20, el: 21, dist: 665, target: [0, 126, 48], focus: [0, 100, 52], fstop: 5.6 },
  { t: 8.2, az: 2, el: 28, dist: 835, target: [0, 132, 60], focus: [0, 110, 50], fstop: 8 },
  { t: 9.6, az: 14, el: 23, dist: 650, target: [6, 126, 42], focus: [0, 110, 45], fstop: 6 },
  { t: 10.9, az: 20, el: 30, dist: 455, target: [92, 78, 16], focus: [178, 18, 6], fstop: 4.2 },
  { t: 11.9, az: 17, el: 26, dist: 740, target: [16, 120, 66], focus: [40, 90, 50], fstop: 6 },
  { t: 12.9, az: 9, el: 22, dist: 690, target: [6, 126, 46], focus: [0, 110, 48], fstop: 6 },
  { t: 14.5, az: -9, el: 12.5, dist: 500, target: [0, 130, 54], focus: [0, 104, 56], fstop: 3.6 },
  { t: 15.8, az: -15, el: 18, dist: 640, target: [0, 132, 56], focus: [0, 108, 56], fstop: 5 },
  { t: 17.2, az: 0, el: 25, dist: 890, target: [0, 134, 80], focus: [0, 112, 70], fstop: 8 },
  { t: 19.0, az: 12, el: 11, dist: 770, target: [0, 134, 106], focus: [0, 108, 90], fstop: 5.6 },
  { t: 21.0, az: -5, el: 19, dist: 830, target: [0, 134, 98], focus: [0, 110, 90], fstop: 6.3 },
  { t: 22.6, az: 17, el: 31, dist: 870, target: [62, 134, 58], focus: [50, 114, 40], fstop: 7 },
];

/** 周期つきの Catmull–Rom（時間間隔の違いを考慮した接線） */
function camera(t: number): CameraPose {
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
}

const ramp = (t: number, a: number, b: number): number => smoother((t - a) / (b - a));

export const movieAt: Script = (time) => {
  const t = ((time % DURATION) + DURATION) % DURATION;
  const open = ramp(t, 0.9, 3.7), turn1 = ramp(t, 7.0, 9.3), turn2 = ramp(t, 15.6, 18.0), shut = ramp(t, 21.3, 23.7);
  // 引いたタブは、ページをめくったあと（夜の街が閉じてから）戻す。最後のコマが最初のコマにつながる
  const pull = ramp(t, 10.9, 13.2) * (1 - ramp(t, 18.2, 19.6));
  const book = t < 7.0 ? openAt(3, 0, open) : t < 9.3 ? turning(3, 0, turn1) : t < 15.6 ? openAt(3, 1, 1) : t < 18.0 ? turning(3, 1, turn2) : openAt(3, 2, 1 - shut);
  const train = clamp((t - 3.1) / 3.7, 0, 1);
  const night = lightWeights('morning', 'night', pull);
  // 城を閉じ終えると夕方から朝へ戻り、最初のコマにつながる
  const lights = t < 15.6 ? night : t < 21.3 ? mixWeights(night, { sunset: 1 }, turn2) : mixWeights({ sunset: 1 }, { morning: 1 }, ramp(t, 21.9, 23.9));
  return {
    view: { book, spread: [0, 1, 2].map(() => ({ pull, train: train * train * (3 - 2 * train) })), time: t, confetti: smoother((open - 0.72) / 0.28) * (1 - ramp(t, 7.0, 8.5)) },
    lights,
    pose: camera(t),
  };
};
