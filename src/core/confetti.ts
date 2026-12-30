/** 紙吹雪の舞い方。時刻だけの関数なので、書き出し・逆再生・Blender（blender/kinematics.py の petal_pose）でも同じになる。 */
import type { ConfettiSpec } from './types.ts';

const TAU = Math.PI * 2;
/** 整数 → 0–1 の決定的な乱数（Python 側と一致させるため 32bit 整数演算のみ） */
export const hash01 = (n: number): number => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export interface PetalPose {
  p: [number, number, number];
  /** XYZ オイラー角 */
  r: [number, number, number];
}

/** 舞う範囲: 左右 ±230, 奥 −30..300, 高さ 0..FALL */
const FALL = 330;
export function petalPose(c: ConfettiSpec, i: number, t: number): PetalPose {
  const h = (k: number): number => hash01(c.seed * 1000003 + i * 16 + k);
  const speed = 34 + 26 * h(0); // mm/s
  const period = FALL / speed;
  const u = (t / period + h(1)) % 1;
  const z = FALL * (1 - u);
  const sway = 16 + 22 * h(2);
  const w = TAU * (0.35 + 0.35 * h(3));
  const ph = TAU * h(4);
  return {
    p: [-230 + 460 * h(5) + sway * Math.sin(w * t + ph) + 26 * u, -30 + 330 * h(6) + sway * 0.7 * Math.cos(w * 0.83 * t + ph * 1.7), z + 3],
    r: [ph + t * (1.2 + 2.2 * h(7)), t * (0.8 + 1.6 * h(8)) + TAU * h(9), ph * 2 + t * 0.7],
  };
}
