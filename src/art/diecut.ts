/**
 * ダイカット: 絵のアルファ → 白フチつきの切り抜き線（mm ポリゴン）
 *
 *   アルファ → 距離場 → margin+round だけ膨張 → round だけ収縮（細い隙間が埋まり角が丸くなる）
 *           → 折り目・底辺の半平面と交差 → マーチングスクエア → 線の間引き
 *
 * モードC の作画も、モードB の写真の切り抜きも、同じ関数を通る。
 */
import type { V2 } from '../core/vec.ts';
import type { Rect } from './sheet.ts';

export interface Shape {
  outline: V2[];
  holes: V2[][];
  area: number;
}

export interface DieCutOptions {
  /** 白フチの幅 [mm] */
  margin?: number;
  /** 角の丸め・隙間埋めの半径 [mm] */
  round?: number;
  /** これより小さい穴は塞ぐ [mm²] */
  minHole?: number;
  /** これより小さい島は捨てる [mm²] */
  minIsland?: number;
  /** 使う側。A: x ≤ 0, B: x ≥ 0 */
  side?: 'A' | 'B' | 'whole';
  /** 底辺: y ≥ base(|x|) だけ残す */
  base?: (ax: number) => number;
  /** 間引きの許容誤差 [mm] */
  tolerance?: number;
}

/** 走査用の低解像度マスク（1px = 1/res mm、行は上から下） */
export interface Mask {
  data: Float32Array;
  w: number;
  h: number;
  res: number;
  rect: Rect;
}

export function maskFromCanvas(canvas: HTMLCanvasElement, rect: Rect, res = 3): Mask {
  const w = Math.max(2, Math.round((rect[2] - rect[0]) * res));
  const h = Math.max(2, Math.round((rect[3] - rect[1]) * res));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const data = new Float32Array(w * h);
  // 0.2 未満は「何もない」、0.8 以上は「絵がある」とみなす。薄く残ったアルファを紙として残さないため
  for (let i = 0; i < data.length; i++) data[i] = Math.min(1, Math.max(0, (px[i * 4 + 3]! / 255 - 0.2) / 0.6));
  return { data, w, h, res, rect };
}

const INF = 1e20;

/** Felzenszwalb–Huttenlocher の1次元2乗距離変換 */
function edt1d(grid: Float64Array, offset: number, stride: number, n: number, f: Float64Array, v: Uint32Array, z: Float64Array): void {
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  f[0] = grid[offset]!;
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    f[q] = grid[offset + q * stride]!;
    const q2 = q * q;
    do {
      const r = v[k]!;
      s = (f[q]! - f[r]! + q2 - r * r) / (q - r) / 2;
    } while (s <= z[k]! && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const r = v[k]!;
    const d = q - r;
    grid[offset + q * stride] = f[r]! + d * d;
  }
}
function edt(g: Float64Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint32Array(n);
  for (let x = 0; x < w; x++) edt1d(g, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(g, y * w, 1, w, f, v, z);
}

/** 被覆率 (0–1) から符号付き距離 [px]（外側が正）。灰色の画素で縁のサブピクセル位置を保つ */
export function signedDistance(cov: Float32Array, w: number, h: number): Float32Array {
  const outer = new Float64Array(w * h), inner = new Float64Array(w * h);
  for (let i = 0; i < cov.length; i++) {
    const a = cov[i]!;
    if (a >= 0.999) { outer[i] = 0; inner[i] = INF; }
    else if (a <= 0.001) { outer[i] = INF; inner[i] = 0; }
    else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  edt(outer, w, h);
  edt(inner, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(Math.min(outer[i]!, INF)) - Math.sqrt(Math.min(inner[i]!, INF));
  return out;
}

/** 場 F>0 の領域の輪郭。左手側が内側（y上向きで反時計回り＝外形、時計回り＝穴） */
function marchingSquares(F: Float32Array, w: number, h: number): V2[][] {
  // 端で必ず閉じるように1マス分の負の枠を付けた添字で扱う
  const W = w + 2, H = h + 2;
  const at = (i: number, j: number): number => (i <= 0 || j <= 0 || i >= W - 1 || j >= H - 1 ? -1 : F[(j - 1) * w + (i - 1)]!);
  const next = new Map<number, number>();
  const pts = new Map<number, V2>();
  const edgeH = (i: number, j: number): number => 2 * (j * W + i);
  const edgeV = (i: number, j: number): number => 2 * (j * W + i) + 1;
  const put = (id: number, x0: number, y0: number, x1: number, y1: number, a: number, b: number): void => {
    if (pts.has(id)) return;
    const t = a / (a - b);
    pts.set(id, [x0 + (x1 - x0) * t - 1, y0 + (y1 - y0) * t - 1]);
  };
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      const k = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
      if (k === 0 || k === 15) continue;
      const T = edgeH(i, j), R = edgeV(i + 1, j), B = edgeH(i, j + 1), L = edgeV(i, j);
      if (a > 0 !== b > 0) put(T, i, j, i + 1, j, a, b);
      if (b > 0 !== c > 0) put(R, i + 1, j, i + 1, j + 1, b, c);
      if (d > 0 !== c > 0) put(B, i, j + 1, i + 1, j + 1, d, c);
      if (a > 0 !== d > 0) put(L, i, j, i, j + 1, a, d);
      // 表は内側を右手に見る向きで書いてあるので、左手側（反時計回り）にするため逆向きにつなぐ
      const seg = (q: number, p: number): void => void next.set(p, q);
      switch (k) {
        case 1: seg(T, L); break;
        case 2: seg(R, T); break;
        case 3: seg(R, L); break;
        case 4: seg(B, R); break;
        case 5: if (a + b + c + d > 0) { seg(T, R); seg(B, L); } else { seg(T, L); seg(B, R); } break;
        case 6: seg(B, T); break;
        case 7: seg(B, L); break;
        case 8: seg(L, B); break;
        case 9: seg(T, B); break;
        case 10: if (a + b + c + d > 0) { seg(L, T); seg(R, B); } else { seg(R, T); seg(L, B); } break;
        case 11: seg(R, B); break;
        case 12: seg(L, R); break;
        case 13: seg(T, R); break;
        case 14: seg(L, T); break;
      }
    }
  }
  const loops: V2[][] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: V2[] = [];
    let cur = start;
    for (;;) {
      loop.push(pts.get(cur)!);
      const n = next.get(cur);
      next.delete(cur);
      if (n === undefined || n === start) break;
      cur = n;
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

export const polygonArea = (p: readonly V2[]): number => {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j]![0] * p[i]![1] - p[i]![0] * p[j]![1];
  return s / 2;
};
export const pointInPolygon = (p: V2, poly: readonly V2[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

/** 閉じた折れ線の Douglas–Peucker */
export function simplifyLoop(p: V2[], tol: number): V2[] {
  if (p.length < 8) return p;
  // 最も離れた2点で分割
  let far = 0;
  for (let i = 1; i < p.length; i++) if (Math.hypot(p[i]![0] - p[0]![0], p[i]![1] - p[0]![1]) > Math.hypot(p[far]![0] - p[0]![0], p[far]![1] - p[0]![1])) far = i;
  const run = (q: V2[]): V2[] => {
    const keep = new Uint8Array(q.length);
    keep[0] = keep[q.length - 1] = 1;
    const st: [number, number][] = [[0, q.length - 1]];
    while (st.length) {
      const [a, b] = st.pop()!;
      const A = q[a]!, B = q[b]!;
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const L = Math.hypot(dx, dy) || 1e-9;
      let best = tol, idx = -1;
      for (let i = a + 1; i < b; i++) {
        const e = Math.abs((q[i]![0] - A[0]) * dy - (q[i]![1] - A[1]) * dx) / L;
        if (e > best) { best = e; idx = i; }
      }
      if (idx > 0) { keep[idx] = 1; st.push([a, idx], [idx, b]); }
    }
    return q.filter((_, i) => keep[i]);
  };
  const a = run(p.slice(0, far + 1));
  const b = run([...p.slice(far), p[0]!]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

export function dieCut(mask: Mask, opt: DieCutOptions = {}): Shape[] {
  const { margin = 1.6, round = 1.6, minHole = 14, minIsland = 10, side = 'whole', base, tolerance = 0.07 } = opt;
  const { w, h, res, rect } = mask;
  const grow = (margin + round) * res;
  const sd1 = signedDistance(mask.data, w, h);
  let F: Float32Array;
  if (round > 0) {
    const cov = new Float32Array(w * h);
    for (let i = 0; i < cov.length; i++) cov[i] = Math.min(1, Math.max(0, 0.5 + grow - sd1[i]!));
    const sd2 = signedDistance(cov, w, h);
    F = sd2;
    for (let i = 0; i < F.length; i++) F[i] = -round * res - F[i]!;
  } else {
    F = sd1;
    for (let i = 0; i < F.length; i++) F[i] = grow - F[i]!;
  }
  for (let j = 0; j < h; j++) {
    const y = rect[3] - (j + 0.5) / res;
    for (let i = 0; i < w; i++) {
      const x = rect[0] + (i + 0.5) / res;
      let v = F[j * w + i]!;
      if (side === 'A') v = Math.min(v, -x * res);
      else if (side === 'B') v = Math.min(v, x * res);
      if (base) v = Math.min(v, (y - base(Math.abs(x))) * res);
      F[j * w + i] = v;
    }
  }
  const loops = marchingSquares(F, w, h).map((l) =>
    l.map(([px, py]): V2 => [rect[0] + (px + 0.5) / res, rect[3] - (py + 0.5) / res]),
  );
  const outers: Shape[] = [];
  const holes: V2[][] = [];
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  for (const raw of loops) {
    const a = polygonArea(raw);
    if (a > 0 ? a < minIsland : -a < minHole) continue;
    const l = simplifyLoop(raw, tolerance).map(([x, y]): V2 => [r3(x), r3(y)]);
    if (l.length < 3) continue;
    if (a > 0) outers.push({ outline: l, holes: [], area: a });
    else holes.push(l);
  }
  outers.sort((p, q) => p.area - q.area);
  for (const hole of holes) {
    const s = outers.find((o) => pointInPolygon(hole[0]!, o.outline));
    if (s) { s.holes.push(hole); s.area += polygonArea(hole); }
  }
  return outers.sort((p, q) => q.area - p.area);
}
