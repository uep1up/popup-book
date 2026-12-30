/**
 * 谷折り（Fold）: ポップアップ機構の唯一の入力であり出力。
 *
 *            a (hostA の向き)         m = 二等分線
 *             \                     /
 *              \   angle          /
 *               o ───────────── b (hostB の向き)      k は紙面の奥へ（折り線の向き）
 *
 * - 折り線は点 o を通り k 方向に伸びる。
 * - hostB は b 方向、hostA は b を −k 軸まわりに angle だけ回した a 方向に広がる半平面。
 * - n = b × k は hostB の「谷側」の法線。a = cosθ·b + sinθ·n。
 *   a や二等分線 m を「a と b から」求めると θ=180° で退化するので、必ず b, n, angle から作る。
 *
 * どの機構も Fold を受け取って剛体パネル（Frame）と新しい Fold を返す。本ののど（gutter）も、
 * 段の上面も、引っ張りタブで裏返る小ページも同じ Fold なので、機構は何段でも入れ子にできる。
 */
import { type V3, add, cross, lin, mul } from './vec.ts';

export interface Fold {
  readonly o: V3;
  readonly k: V3;
  readonly b: V3;
  readonly n: V3;
  /** 谷の開き角 [rad]。0 = 閉、π = 全開 */
  readonly angle: number;
}

export const makeFold = (o: V3, k: V3, b: V3, angle: number): Fold => ({ o, k, b, n: cross(b, k), angle });

/** hostB から数えて角 t の方向（t=0 で b、t=angle で a、t=angle/2 で二等分線） */
export const dirAt = (f: Fold, t: number): V3 => lin([0, 0, 0], [Math.cos(t), f.b], [Math.sin(t), f.n]);
export const hostA = (f: Fold): V3 => dirAt(f, f.angle);
export const bisector = (f: Fold): V3 => dirAt(f, f.angle / 2);
/** 左右の紙面の、谷の内側を向いた法線 */
export const innerNormals = (f: Fold): { a: V3; b: V3 } => ({ a: dirAt(f, f.angle - Math.PI / 2), b: f.n });

/** 折り線に沿って y だけ進んだ点 */
export const alongCrease = (f: Fold, y: number): V3 => add(f.o, mul(f.k, y));

/**
 * 本ののど。book 座標: x=右, y=奥（背表紙に沿う）, z=上。
 * @param theta 左右ページのなす角 [rad]
 * @param rho   右ページが机となす角 [rad]（綴じ込まれたページの厚みで少し持ち上がる分）
 */
export const gutterFold = (theta: number, rho = 0, origin: V3 = [0, 0, 0]): Fold =>
  makeFold(origin, [0, 1, 0], [Math.cos(rho), 0, Math.sin(rho)], theta);
