/** 依存なしの最小ベクトル演算。座標は右手系・単位はすべて mm。 */
export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: V3, b: V3): number => len(sub(a, b));
export const norm = (a: V3): V3 => {
  const l = len(a);
  if (l < 1e-300) throw new Error('norm: 長さ0のベクトル');
  return mul(a, 1 / l);
};
/** p + u·x + v·y のような線形結合 */
export const lin = (o: V3, ...terms: ReadonlyArray<readonly [number, V3]>): V3 => {
  let [x, y, z] = o;
  for (const [s, v] of terms) {
    x += s * v[0];
    y += s * v[1];
    z += s * v[2];
  }
  return [x, y, z];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const DEG = Math.PI / 180;

/** 剛体パネルの姿勢。x・y は紙面内、z は「おもて面」の法線（x × y = z）。 */
export interface Frame {
  readonly o: V3;
  readonly x: V3;
  readonly y: V3;
  readonly z: V3;
}
export const frame = (o: V3, x: V3, y: V3): Frame => ({ o, x, y, z: cross(x, y) });
export const toWorld = (f: Frame, p: readonly [number, number, number?]): V3 =>
  lin(f.o, [p[0], f.x], [p[1], f.y], [p[2] ?? 0, f.z]);
