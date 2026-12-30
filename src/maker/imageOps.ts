/** 画像処理の部品。DOM に依存しない（型付き配列だけ）。行は上から下、値は 0–1。 */

export interface Plane {
  data: Float32Array;
  w: number;
  h: number;
}
export const plane = (w: number, h: number, data = new Float32Array(w * h)): Plane => ({ data, w, h });

/** 半径 r の平均（端は内側だけで平均） */
export function boxBlur(p: Plane, r: number): Plane {
  const { w, h } = p, tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const pass = (src: Float32Array, dst: Float32Array, n: number, m: number, step: number, line: number): void => {
    for (let j = 0; j < m; j++) {
      const o = j * line;
      let sum = 0, cnt = 0;
      for (let i = 0; i < Math.min(r, n); i++) { sum += src[o + i * step]!; cnt++; }
      for (let i = 0; i < n; i++) {
        if (i + r < n) { sum += src[o + (i + r) * step]!; cnt++; }
        if (i - r - 1 >= 0) { sum -= src[o + (i - r - 1) * step]!; cnt--; }
        dst[o + i * step] = sum / cnt;
      }
    }
  };
  pass(p.data, tmp, w, h, 1, w);
  pass(tmp, out, h, w, w, 1);
  return plane(w, h, out);
}

export function resize(p: Plane, w: number, h: number): Plane {
  const out = plane(w, h);
  if (w < p.w || h < p.h) {
    // 縮小は面積平均
    for (let y = 0; y < h; y++) {
      const y0 = Math.floor((y * p.h) / h), y1 = Math.max(y0 + 1, Math.ceil(((y + 1) * p.h) / h));
      for (let x = 0; x < w; x++) {
        const x0 = Math.floor((x * p.w) / w), x1 = Math.max(x0 + 1, Math.ceil(((x + 1) * p.w) / w));
        let s = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += p.data[j * p.w + i]!;
        out.data[y * w + x] = s / ((y1 - y0) * (x1 - x0));
      }
    }
    return out;
  }
  for (let y = 0; y < h; y++) {
    const v = Math.min(p.h - 1, Math.max(0, ((y + 0.5) * p.h) / h - 0.5)), j = Math.min(p.h - 2, Math.floor(v)), fy = v - j;
    for (let x = 0; x < w; x++) {
      const u = Math.min(p.w - 1, Math.max(0, ((x + 0.5) * p.w) / w - 0.5)), i = Math.min(p.w - 2, Math.floor(u)), fx = u - i, k = j * p.w + i;
      out.data[y * w + x] = (p.data[k]! * (1 - fx) + p.data[k + 1]! * fx) * (1 - fy) + (p.data[k + p.w]! * (1 - fx) + p.data[k + p.w + 1]! * fx) * fy;
    }
  }
  return out;
}

/** 色を手がかりに src の境目を実際の輪郭へ合わせる（color guided filter, He et al.） */
export function guidedFilter(rgb: readonly [Plane, Plane, Plane], src: Plane, r: number, eps: number): Plane {
  const { w, h } = src, n = w * h;
  const mul = (a: Plane, b: Plane): Plane => { const o = plane(w, h); for (let i = 0; i < n; i++) o.data[i] = a.data[i]! * b.data[i]!; return o; };
  const B = (p: Plane): Float32Array => boxBlur(p, r).data;
  const [R, G, U] = rgb;
  const mR = B(R), mG = B(G), mU = B(U), mP = B(src);
  const cRp = B(mul(R, src)), cGp = B(mul(G, src)), cUp = B(mul(U, src));
  const rr = B(mul(R, R)), rg = B(mul(R, G)), rb = B(mul(R, U)), gg = B(mul(G, G)), gb = B(mul(G, U)), bb = B(mul(U, U));
  const aR = plane(w, h), aG = plane(w, h), aU = plane(w, h), b = plane(w, h);
  for (let i = 0; i < n; i++) {
    const a = mR[i]!, c = mG[i]!, d = mU[i]!, p = mP[i]!;
    const s11 = rr[i]! - a * a + eps, s12 = rg[i]! - a * c, s13 = rb[i]! - a * d, s22 = gg[i]! - c * c + eps, s23 = gb[i]! - c * d, s33 = bb[i]! - d * d + eps;
    const v1 = cRp[i]! - a * p, v2 = cGp[i]! - c * p, v3 = cUp[i]! - d * p;
    const i11 = s22 * s33 - s23 * s23, i12 = s13 * s23 - s12 * s33, i13 = s12 * s23 - s13 * s22, i22 = s11 * s33 - s13 * s13, i23 = s12 * s13 - s11 * s23, i33 = s11 * s22 - s12 * s12;
    const det = s11 * i11 + s12 * i12 + s13 * i13;
    const x = (i11 * v1 + i12 * v2 + i13 * v3) / det, y = (i12 * v1 + i22 * v2 + i23 * v3) / det, z = (i13 * v1 + i23 * v2 + i33 * v3) / det;
    aR.data[i] = x; aG.data[i] = y; aU.data[i] = z;
    b.data[i] = p - x * a - y * c - z * d;
  }
  const A = B(aR), C = B(aG), D = B(aU), E = B(b), out = plane(w, h);
  for (let i = 0; i < n; i++) out.data[i] = Math.min(1, Math.max(0, A[i]! * R.data[i]! + C[i]! * G.data[i]! + D[i]! * U.data[i]! + E[i]!));
  return out;
}

/** push-pull: weight=0 の画素を、まわりの色をにじませて埋める。rgb は w*h*3 */
export function pushPull(rgb: Float32Array, weight: Float32Array, w: number, h: number): Float32Array {
  const levels: { w: number; h: number; c: Float32Array; a: Float32Array }[] = [];
  const c0 = new Float32Array(w * h * 3), a0 = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = weight[i]!;
    a0[i] = a;
    for (let k = 0; k < 3; k++) c0[i * 3 + k] = rgb[i * 3 + k]! * a;
  }
  levels.push({ w, h, c: c0, a: a0 });
  for (let L = levels[0]!; L.w > 1 || L.h > 1; L = levels[levels.length - 1]!) {
    const W = Math.max(1, (L.w + 1) >> 1), H = Math.max(1, (L.h + 1) >> 1);
    const c = new Float32Array(W * H * 3), a = new Float32Array(W * H);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const s = y * L.w + x, d = (y >> 1) * W + (x >> 1);
      a[d]! += L.a[s]!;
      for (let k = 0; k < 3; k++) c[d * 3 + k]! += L.c[s * 3 + k]!;
    }
    // 重みは 1 で頭打ちにして、近くの色を優先する
    for (let i = 0; i < W * H; i++) if (a[i]! > 1) { const m = 1 / a[i]!; a[i] = 1; for (let k = 0; k < 3; k++) c[i * 3 + k]! *= m; }
    levels.push({ w: W, h: H, c, a });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const L = levels[l]!, P = levels[l + 1]!;
    for (let y = 0; y < L.h; y++) {
      const v = Math.min(P.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5)), j = Math.min(Math.max(0, P.h - 2), Math.floor(v)), fy = v - j, j1 = Math.min(P.h - 1, j + 1);
      for (let x = 0; x < L.w; x++) {
        const s = y * L.w + x, a = L.a[s]!;
        if (a >= 0.999) continue;
        const u = Math.min(P.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), i = Math.min(Math.max(0, P.w - 2), Math.floor(u)), fx = u - i, i1 = Math.min(P.w - 1, i + 1);
        for (let k = 0; k < 3; k++) {
          const q = (P.c[(j * P.w + i) * 3 + k]! * (1 - fx) + P.c[(j * P.w + i1) * 3 + k]! * fx) * (1 - fy) + (P.c[(j1 * P.w + i) * 3 + k]! * (1 - fx) + P.c[(j1 * P.w + i1) * 3 + k]! * fx) * fy;
          L.c[s * 3 + k] = L.c[s * 3 + k]! + q * (1 - a);
        }
        L.a[s] = 1;
      }
    }
  }
  return levels[0]!.c;
}

export interface Components { label: Int32Array; area: number[] }
/** 4近傍の連結成分。mask=0 は −1 */
export function components(mask: Uint8Array, w: number, h: number): Components {
  const label = new Int32Array(w * h).fill(-1), area: number[] = [], st = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]! >= 0) continue;
    const id = area.length;
    let top = 0, n = 0;
    st[top++] = s;
    label[s] = id;
    while (top) {
      const p = st[--top]!, x = p % w;
      n++;
      const go = (q: number): void => { if (mask[q] && label[q]! < 0) { label[q] = id; st[top++] = q; } };
      if (x > 0) go(p - 1);
      if (x < w - 1) go(p + 1);
      if (p >= w) go(p - w);
      if (p < w * (h - 1)) go(p + w);
    }
    area.push(n);
  }
  return { label, area };
}

/** ヒストグラムを K 個の区間に分ける（Fisher–Jenks, 厳密解）。各区間の開始ビンを返す */
export function jenks(hist: ArrayLike<number>, K: number): number[] {
  const n = hist.length, S0 = new Float64Array(n + 1), S1 = new Float64Array(n + 1), S2 = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const m = hist[i]!; S0[i + 1] = S0[i]! + m; S1[i + 1] = S1[i]! + m * i; S2[i + 1] = S2[i]! + m * i * i; }
  const cost = (a: number, b: number): number => { const m = S0[b]! - S0[a]!, s = S1[b]! - S1[a]!; return m > 0 ? S2[b]! - S2[a]! - (s * s) / m : 0; };
  const D = Array.from({ length: K + 1 }, () => new Float64Array(n + 1).fill(Infinity)), P = Array.from({ length: K + 1 }, () => new Int32Array(n + 1));
  D[0]![0] = 0;
  for (let k = 1; k <= K; k++) for (let b = k; b <= n; b++) for (let a = k - 1; a < b; a++) {
    const v = D[k - 1]![a]! + cost(a, b);
    if (v < D[k]![b]!) { D[k]![b] = v; P[k]![b] = a; }
  }
  const out: number[] = [];
  for (let k = K, b = n; k > 0; k--) { b = P[k]![b]!; out.unshift(b); }
  return out;
}

/** 半径 r の窓で最も多いラベルに置き換える */
export function majority(label: Uint8Array, w: number, h: number, K: number, r: number): Uint8Array {
  const best = new Float32Array(w * h).fill(-1), out = new Uint8Array(w * h);
  for (let k = 0; k < K; k++) {
    const p = plane(w, h);
    for (let i = 0; i < w * h; i++) p.data[i] = label[i] === k ? 1 : 0;
    const b = boxBlur(boxBlur(p, r), r).data;
    for (let i = 0; i < w * h; i++) if (b[i]! > best[i]!) { best[i] = b[i]!; out[i] = k; }
  }
  return out;
}

export interface GroundPlane { a: number; b: number; c: number; ratio: number }
/** 視差は平らな地面の上で画面座標の1次式になる: d = a·y + b·x + c（x, y は 0–1）。RANSAC → 最小二乗 */
export function fitGround(d: Plane, rnd: () => number, tol = 0.035): GroundPlane | null {
  const { w, h } = d, y0 = Math.floor(h * 0.3), pts: [number, number, number][] = [];
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 9000)));
  for (let y = y0; y < h; y += step) for (let x = 0; x < w; x += step) pts.push([x / w, y / h, d.data[y * w + x]!]);
  let best: GroundPlane | null = null, score = 0;
  const count = (a: number, b: number, c: number): number => { let n = 0; for (const [x, y, v] of pts) if (Math.abs(a * y + b * x + c - v) < tol) n += y; return n; };
  for (let t = 0; t < 420; t++) {
    const [p, q, r] = [0, 1, 2].map(() => pts[Math.floor(rnd() * pts.length)]!) as [[number, number, number], [number, number, number], [number, number, number]];
    const x1 = q[0] - p[0], y1 = q[1] - p[1], z1 = q[2] - p[2], x2 = r[0] - p[0], y2 = r[1] - p[1], z2 = r[2] - p[2];
    const D = x1 * y2 - x2 * y1;
    if (Math.abs(D) < 0.01) continue;
    const b = (z1 * y2 - z2 * y1) / D, a = (x1 * z2 - x2 * z1) / D, c = p[2] - a * p[1] - b * p[0];
    if (a < 0.45 || Math.abs(b) > a * 0.45) continue;
    const s = count(a, b, c);
    if (s > score) { score = s; best = { a, b, c, ratio: 0 }; }
  }
  if (!best) return null;
  for (let it = 0; it < 3; it++) {
    const M = [0, 0, 0, 0, 0, 0], V = [0, 0, 0];
    let n = 0;
    for (const [x, y, v] of pts) {
      if (Math.abs(best.a * y + best.b * x + best.c - v) >= tol) continue;
      M[0]! += y * y; M[1]! += y * x; M[2]! += y; M[3]! += x * x; M[4]! += x; M[5]! += 1;
      V[0]! += y * v; V[1]! += x * v; V[2]! += v;
      n++;
    }
    const [m0, m1, m2, m3, m4, m5] = M as [number, number, number, number, number, number];
    const det = m0 * (m3 * m5 - m4 * m4) - m1 * (m1 * m5 - m4 * m2) + m2 * (m1 * m4 - m3 * m2);
    if (Math.abs(det) < 1e-9) break;
    const [v0, v1, v2] = V as [number, number, number];
    best = {
      a: (v0 * (m3 * m5 - m4 * m4) - m1 * (v1 * m5 - m4 * v2) + m2 * (v1 * m4 - m3 * v2)) / det,
      b: (m0 * (v1 * m5 - m4 * v2) - v0 * (m1 * m5 - m4 * m2) + m2 * (m1 * v2 - v1 * m2)) / det,
      c: (m0 * (m3 * v2 - v1 * m4) - m1 * (m1 * v2 - v1 * m2) + v0 * (m1 * m4 - m3 * m2)) / det,
      ratio: n / pts.length,
    };
  }
  return best.ratio > 0.1 && best.a > 0.35 ? best : null;
}
