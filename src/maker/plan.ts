/**
 * 層の束を「閉じたときに本からはみ出さない」寸法でページに並べる。DOM に依存しない。
 *
 * どの層も α=76°・β=90° のV折り（180° で垂直に立ち、面どうしが平行のまま動く）。閉じると、
 * 正面座標 (|x|, z) の点は、ページの上で
 *      のどからの距離 = sinα·|x| + cosα·z
 *      折り線方向     = y0 + cosα·|x| − sinα·z
 * へ移る。これが 0..pageWidth × 0..pageHeight に入ることが、そのまま立てる位置 y0 と倍率の条件になる。
 */
import type { BookSpec } from '../core/types.ts';
import { DEG, type V2 } from '../core/vec.ts';

export const LAYER_ALPHA = 76;
const S = Math.sin(LAYER_ALPHA * DEG), C = Math.cos(LAYER_ALPHA * DEG);

/** 層の外形。絵の px 単位で、折り目からの距離 ax と足もとからの高さ top の組 */
export type Profile = readonly (readonly [ax: number, top: number])[];

export interface LayerPlan {
  /** 折り目の足もとの位置 [mm] */
  y: number;
  /** 絵の 1px が何 mm か */
  scale: number;
}
export interface Plan {
  /** 手前 → 奥 */
  layers: LayerPlan[];
  /** 背景の倍率 [mm/px] */
  scale: number;
}
export interface PlanOptions {
  book: Pick<BookSpec, 'pageWidth' | 'pageHeight'>;
  /** 0–1。手前の層をどれだけ前へ出すか */
  spread: number;
  /** 隣り合う層の最小の間隔 [mm]（豆電球の腕 12mm が収まること） */
  gap: number;
  /** 隣り合う層の最大の間隔 [mm]。spread が 0 のときと 1 のときの値 */
  apart: readonly [number, number];
  /** 白フチの幅 [mm] */
  margin: number;
  /** 背景の最大幅・最大の高さ [mm] */
  maxWidth: number;
  maxHeight: number;
}
export const PLAN: PlanOptions = { book: { pageWidth: 210, pageHeight: 270 }, spread: 0.85, gap: 18, apart: [24, 64], margin: 1.6, maxWidth: 336, maxHeight: 205 };

/** 本の縁に残す余裕 [mm] */
const EDGE = 2.4;

/** この倍率のとき、閉じても手前にはみ出さない最小の y0 */
export const lowest = (p: Profile, q: number, m: number): number => p.reduce((v, [ax, top]) => Math.max(v, EDGE + S * (q * top + m) - C * Math.max(0, q * ax - m)), EDGE + 4);
/** 奥（天）にはみ出さない最大の y0 */
export const highest = (p: Profile, q: number, m: number, H: number): number => H - EDGE - C * (q * Math.max(...p.map(([ax]) => ax)) + m);
/** 小口にはみ出さない最大の倍率 */
export const widest = (p: Profile, m: number, W: number): number => p.reduce((v, [ax, top]) => Math.min(v, (W - EDGE - (S + C) * m) / Math.max(1e-6, S * ax + C * top)), Infinity);

/** f(q) が増加関数のとき f(q) ≤ lim となる最大の q */
function shrink(f: (q: number) => number, q: number, lim: number): number {
  if (f(q) <= lim) return q;
  let lo = 0, hi = q;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) <= lim) lo = m; else hi = m; }
  return lo;
}

/**
 * @param shapes 手前 → 奥。最後が背景
 * @param want   各層をどこに置きたいか（0=背景の位置, 1=いちばん手前）
 */
export function planLayers(shapes: readonly Profile[], want: readonly number[], options: Partial<PlanOptions> = {}): Plan {
  const o = { ...PLAN, ...options }, { pageWidth: W, pageHeight: H } = o.book, n = shapes.length, m = o.margin, back = shapes[n - 1]!;
  const wide = 2 * Math.max(...back.map(([ax]) => ax)), tall = Math.max(...back.map(([, t]) => t));
  let scale = Math.min(widest(back, m, W), o.maxWidth / wide, o.maxHeight / tall);
  // 背景を、天に届くぎりぎりの奥に立てても、閉じたときに地へはみ出さない大きさにする
  scale = shrink((q) => lowest(back, q, m) - highest(back, q, m, H), scale, 0);
  const yBack = highest(back, scale, m, H);
  const front = Math.max(EDGE + 14, yBack - Math.max(o.gap * (n - 1), 0) - (yBack - o.gap * (n - 1) - 30) * o.spread);

  const goal = want.map((u) => yBack - (yBack - front) * Math.min(1, Math.max(0, u)));
  // 手前の紙ほど見る人に近く、大きく見える。その分だけ小さく刷っておくと、正面から見たとき元の絵に重なる
  const VIEW = 640;
  const q = goal.map((y, k) => (k === n - 1 ? scale : Math.min(widest(shapes[k]!, m, W), scale * (1 - (0.8 * (yBack - y)) / VIEW))));
  const lo = new Array<number>(n), hi = new Array<number>(n);
  for (let pass = 0; pass < 4 * n; pass++) {
    for (let k = 0; k < n; k++) lo[k] = Math.max(lowest(shapes[k]!, q[k]!, m), k ? lo[k - 1]! + o.gap : -Infinity);
    for (let k = n - 1; k >= 0; k--) hi[k] = Math.min(highest(shapes[k]!, q[k]!, m, H), k < n - 1 ? hi[k + 1]! - o.gap : Infinity);
    let bad = -1, over = 1e-9;
    for (let k = 0; k < n; k++) if (lo[k]! - hi[k]! > over) { over = lo[k]! - hi[k]!; bad = k; }
    if (bad < 0) break;
    // lo[bad] を決めている層を探して、収まるまで縮める
    let j = bad;
    while (j > 0 && lo[j]! - (lo[j - 1]! + o.gap) < 1e-9 && lowest(shapes[j]!, q[j]!, m) < lo[j]! - 1e-9) j--;
    q[j] = shrink((v) => lowest(shapes[j]!, v, m), q[j]!, hi[bad]! - (bad - j) * o.gap);
  }
  const y = goal.map((v, k) => Math.min(hi[k]!, Math.max(lo[k]!, v)));
  for (let k = 1; k < n; k++) y[k] = Math.max(y[k]!, y[k - 1]! + o.gap);
  // 離れすぎると1枚だけ取り残されて見えるので、奥の層について行かせる（奥へ動かすぶんには、はみ出さない）
  const apart = o.apart[0] + (o.apart[1] - o.apart[0]) * o.spread;
  for (let k = n - 2; k >= 0; k--) y[k] = Math.min(hi[k]!, y[k + 1]! - o.gap, Math.max(y[k]!, y[k + 1]! - apart));
  return { layers: y.map((v, k) => ({ y: v, scale: q[k]! })), scale };
}

/** 隣り合う2層をつなぐ支えの紙。層の面は外側ほど |x|·cotα だけ奥へ下がるので、平行四辺形になる */
export function strutOutline(side: 'A' | 'B', x0: number, x1: number, depth: number): V2[] {
  const r3 = (v: number): number => Math.round(v * 1000) / 1000, at = (x: number, y: number): V2 => [r3(side === 'B' ? x : -x), r3(x * (C / S) + y)];
  const q = [at(x0, 0), at(x1, 0), at(x1, depth), at(x0, depth)];
  return side === 'B' ? q : q.reverse();
}
