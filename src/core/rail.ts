/**
 * V折りの上端を走る紙の電車。
 *
 * レールは正面座標で y=一定の折れ線（左パネル→折り目→右パネル）。各車両は剛体の紙片で、
 * 前後の台車がどちらもレール上に乗る（弦の長さ＝台車間隔で一定）。V折りの上向き c は左右
 * パネルに共通で、弦は必ず c に垂直なので、車両の姿勢は弦と c だけで決まる。
 * 本を閉じると折れ線ごと畳まれ、車両も面内に収まる。
 */
import type { VFoldSolution } from './vfold.ts';
import { type Frame, type V3, dist, frame, lerp3, norm, sub, toWorld } from './vec.ts';

/** レール上の弧長 s（折り目が 0、右が正）の位置 */
export const railPoint = (v: VFoldSolution, s: number, y: number): V3 =>
  toWorld(s < 0 ? v.panels.A : v.panels.B, [s, y]);

/** 前台車を s に置いたとき、弦長が base になる後台車の弧長を求める（s より後ろ側） */
export function rearBogie(v: VFoldSolution, s: number, base: number, y: number): number {
  if (s <= 0 || s - base >= 0) return s - base;
  const P = railPoint(v, s, y);
  // 折り目をまたぐ区間: 弦長は s' について単峰なので、十分後ろから二分法で一意に決まる
  let lo = -(s + base) - 1; // 弦長 ≥ base が保証される側
  let hi = 0;
  const f = (x: number): number => dist(P, railPoint(v, x, y)) - base;
  // hi 側（折り目）で弦長が base 未満になるまでは下げなくてよい: |P| = s < base
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface CarSpec {
  /** 台車間隔 [mm] */
  base: number;
  /** 次の車両の前台車までの距離 */
  gap: number;
}

/** 先頭車の前台車が head にある編成の、各車両フレーム（原点=弦の中点, x=進行方向右, y=上） */
export function solveTrain(v: VFoldSolution, head: number, y: number, cars: readonly CarSpec[]): Frame[] {
  const out: Frame[] = [];
  let s = head;
  for (const car of cars) {
    const r = rearBogie(v, s, car.base, y);
    const P = railPoint(v, s, y);
    const Q = railPoint(v, r, y);
    out.push(frame(lerp3(P, Q, 0.5), norm(sub(P, Q)), v.crease));
    s = r - car.gap;
  }
  return out;
}
