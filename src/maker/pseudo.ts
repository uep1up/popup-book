/**
 * AI が使えないときの奥行き。色のまとまりに分け、「足もとが低い所にある物ほど手前」「絵の上端に広く接する物は空」
 * とみなす。写真の奥行きそのものではないが、紙を何枚に分けて立てるかを決めるには足りる。
 */
import { type Plane, boxBlur, components, majority, plane, resize } from './imageOps.ts';

export function pseudoDepth(rgba: Uint8ClampedArray, w: number, h: number): Plane {
  const s = Math.min(1, 220 / Math.max(w, h)), W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s)), n = W * H;
  const ch = [0, 1, 2].map((c) => { const p = plane(w, h); for (let i = 0; i < w * h; i++) p.data[i] = rgba[i * 4 + c]! / 255; return boxBlur(resize(p, W, H), 1).data; });
  // 明るさを弱めた色空間 + ゆるい位置の重み
  const D = 5, f = new Float32Array(n * D);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [ch[0]![i]!, ch[1]![i]!, ch[2]![i]!];
    f.set([(r + g + b) * 0.42, (r - g) * 1.5, ((r + g) / 2 - b) * 1.5, ((i % W) / W) * 0.24, (Math.floor(i / W) / H) * 0.42], i * D);
  }
  const K = 10, cen = new Float32Array(K * D), label = new Uint8Array(n);
  // 初期値は、すでに選んだ中心から最も遠い点（決定的）
  const far = new Float32Array(n).fill(Infinity);
  let seed = Math.floor(H * 0.08) * W + Math.floor(W / 2);
  for (let k = 0; k < K; k++) {
    cen.set(f.subarray(seed * D, seed * D + D), k * D);
    let best = -1;
    for (let i = 0; i < n; i++) { let e = 0; for (let d = 0; d < D; d++) e += (f[i * D + d]! - cen[k * D + d]!) ** 2; far[i] = Math.min(far[i]!, e); if (far[i]! > best) { best = far[i]!; seed = i; } }
  }
  for (let it = 0; it < 12; it++) {
    const sum = new Float64Array(K * D), cnt = new Float64Array(K);
    for (let i = 0; i < n; i++) {
      let b = Infinity, q = 0;
      for (let k = 0; k < K; k++) { let e = 0; for (let d = 0; d < D; d++) e += (f[i * D + d]! - cen[k * D + d]!) ** 2; if (e < b) { b = e; q = k; } }
      label[i] = q; cnt[q]!++;
      for (let d = 0; d < D; d++) sum[q * D + d]! += f[i * D + d]!;
    }
    for (let k = 0; k < K; k++) if (cnt[k]) for (let d = 0; d < D; d++) cen[k * D + d] = sum[k * D + d]! / cnt[k]!;
  }
  const lab = majority(label, W, H, K, 1), out = plane(W, H), sky = new Uint8Array(n);
  const regions: { px: number[]; k: number; top: number; foot: number; area: number; side: number }[] = [];
  for (let k = 0; k < K; k++) {
    const cc = components(lab.map((v) => (v === k ? 1 : 0)), W, H), px: number[][] = cc.area.map(() => []);
    for (let i = 0; i < n; i++) if (cc.label[i]! >= 0) px[cc.label[i]!]!.push(i);
    for (const p of px) {
      const rows = p.map((i) => Math.floor(i / W)).sort((a, b) => a - b);
      regions.push({ px: p, k, area: p.length, top: p.filter((i) => i < W).length / W, foot: rows[Math.floor(rows.length * 0.97)]! / (H - 1), side: p.filter((i) => i % W === 0 || i % W === W - 1).length / (2 * H) });
    }
  }
  for (const r of regions) if (r.top > 0.12 && r.foot < 0.86) for (const i of r.px) sky[i] = 1;
  // 地平線: 空でない画素が行の過半になる最初の行
  let hz = 0.5;
  for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W; x++) c += sky[y * W + x]!; if (c < W * 0.45) { hz = Math.max(0.15, Math.min(0.7, y / H)); break; } }
  const ramp = (y: number): number => 0.12 + 0.88 * Math.max(0, (y - hz) / (1 - hz));
  for (const r of regions) {
    const ground = r.foot > 0.94 && r.area > n * 0.1 && r.side > 0.12;
    for (const i of r.px) out.data[i] = sky[i] ? 0 : ground ? ramp(Math.floor(i / W) / H) : ramp(r.foot);
  }
  const main = subject(ch, W, H);
  if (main) for (let i = 0; i < n; i++) if (main.mask[i]) out.data[i] = ramp(main.foot);
  return out;
}

/**
 * 主役の切り抜き。絵の縁から主役へ行くには、どこかで大きな色の変化を越えなければならない。
 * 縁からの「途中の明暗の振れ幅の最小値」（minimum barrier distance）が大きい所を、ひとまとまりの物とみなす。
 */
function subject(ch: Float32Array[], w: number, h: number): { mask: Uint8Array; foot: number } | null {
  const n = w * h, sum = new Float32Array(n);
  for (const I of ch) {
    const d = new Float32Array(n).fill(9), hi = Float32Array.from(I), lo = Float32Array.from(I);
    // 下の縁は、主役が足をつけていることが多いので種にしない
    for (let x = 0; x < w; x++) d[x] = 0;
    for (let y = 0; y < h; y++) d[y * w] = d[y * w + w - 1] = 0;
    const relax = (i: number, j: number): void => {
      const a = Math.max(hi[j]!, I[i]!), b = Math.min(lo[j]!, I[i]!);
      if (d[j]! < 9 && a - b < d[i]!) { d[i] = a - b; hi[i] = a; lo[i] = b; }
    };
    for (let pass = 0; pass < 4; pass++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) relax(i, i - 1); if (y) relax(i, i - w); }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) relax(i, i + 1); if (y < h - 1) relax(i, i + w); }
    }
    for (let i = 0; i < n; i++) sum[i]! += Math.min(1, d[i]!);
  }
  const soft = boxBlur(plane(w, h, sum), 2).data, top = Float32Array.from(soft).sort()[Math.floor(n * 0.98)]!;
  if (top < 0.35) return null;
  const cc = components(Uint8Array.from(soft, (v) => (v > top * 0.45 ? 1 : 0)), w, h), score = cc.area.map(() => 0);
  for (let i = 0; i < n; i++) { const l = cc.label[i]!; if (l >= 0) score[l]! += Math.exp(-((((i % w) / w - 0.5) / 0.3) ** 2)); }
  const best = score.indexOf(Math.max(...score)), area = cc.area[best] ?? 0;
  if (area < n * 0.03 || area > n * 0.55) return null;
  // 輪郭の内側の穴を埋める
  const hole = components(Uint8Array.from(cc.label, (l) => (l === best ? 0 : 1)), w, h), open = new Set<number>(), mask = new Uint8Array(n), rows: number[] = [];
  for (let i = 0; i < n; i++) { const x = i % w; if ((x === 0 || x === w - 1 || i < w || i >= n - w) && hole.label[i]! >= 0) open.add(hole.label[i]!); }
  for (let i = 0; i < n; i++) if (cc.label[i] === best || (hole.label[i]! >= 0 && !open.has(hole.label[i]!))) { mask[i] = 1; rows.push(Math.floor(i / w)); }
  return { mask, foot: rows[Math.floor(rows.length * 0.98)]! / (h - 1) };
}
