/**
 * 1枚の絵 + 奥行き → 紙工作として立つ層の束。
 *
 *   1. 地面（視差が画面座標の1次式になる面）と、その上に立つ物体を分ける
 *   2. 物体は奥行きの段差で区切ったひとまとまりのまま、地面は帯に分けて、K 層に割り当てる
 *   3. 手前から順に「底までつながっているか」を調べ、宙に浮く島は1つ奥の層へ送る
 *   4. 手前の紙に隠れて写っていない部分は、その層自身の色をにじませて埋める
 *   5. 色を手がかりに輪郭を整え、縁の混ざった画素を捨てる
 */
import { type Plane, boxBlur, components, fitGround, guidedFilter, jenks, majority, plane, pushPull, resize } from './imageOps.ts';

export interface SplitInput {
  rgba: Uint8ClampedArray;
  w: number;
  h: number;
  /** 手前ほど大きい視差。大きさは自由 */
  depth: Plane;
  /** 層の数（背景を含む） */
  layers: number;
  /** 見開きの中央に来る x [px]。省略時は絵の中央 */
  center?: number;
}
export interface SplitLayer {
  /** w×h の RGBA。形はアルファ、隠れていた部分も色が入っている */
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** 紙の足もと（この行がページに接する）[px] */
  foot: number;
  /** 0=奥, 1=手前 */
  near: number;
  /** 元の絵で見えている面積の割合 */
  share: number;
}
export interface SplitResult {
  layers: SplitLayer[];
  /** 物を取り除いて、地面だけをつないだ絵（w×h の RGBA）。ページに敷く */
  floor: Uint8ClampedArray<ArrayBuffer>;
  /** 地面が見つかったか */
  ground: boolean;
}

const seeded = (s: number) => (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 奥行きを 0–1 に正規化（外れ値に強いよう 1%–99% 点を使う） */
export function normalizeDepth(d: Plane): Plane {
  const s = Float32Array.from(d.data).sort(), lo = s[Math.floor(s.length * 0.01)]!, hi = s[Math.floor(s.length * 0.99)]!;
  const k = 1 / Math.max(1e-6, hi - lo);
  return plane(d.w, d.h, d.data.map((v) => Math.min(1, Math.max(0, (v - lo) * k))));
}

interface Regions {
  /** 画素ごとの、紙に割り当てるときの奥行き。物体の中では一定 */
  val: Float32Array;
  weight: Float32Array;
  /** 地面と判定した画素 */
  flat: Uint8Array;
  ground: boolean;
}

/** 地面と物体を見分け、物体ごとに1つの奥行きを与える */
export function findRegions(depth: Plane): Regions {
  const { w, h } = depth, n = w * h, d = depth.data;
  const G = fitGround(depth, seeded(7));
  const flat = new Uint8Array(n);
  if (G) {
    for (let i = 0; i < n; i++) flat[i] = Math.abs(G.a * (Math.floor(i / w) / h) + G.b * ((i % w) / w) + G.c - d[i]!) < 0.05 ? 1 : 0;
    // 絵の下端までつながっている所だけを地面とみなす
    const cc = components(flat, w, h), keep = new Set<number>();
    for (let x = 0; x < w; x++) { const l = cc.label[(h - 1) * w + x]!; if (l >= 0 && cc.area[l]! > n * 0.01) keep.add(l); }
    for (let i = 0; i < n; i++) flat[i] = keep.has(cc.label[i]!) ? 1 : 0;
  }
  // 物体: 奥行きの段差で囲まれたまとまり
  const solid = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (flat[i]) continue;
    const gx = Math.abs(d[y * w + Math.min(w - 1, x + 1)]! - d[y * w + Math.max(0, x - 1)]!), gy = Math.abs(d[Math.min(h - 1, y + 1) * w + x]! - d[Math.max(0, y - 1) * w + x]!);
    solid[i] = Math.max(gx, gy) < 0.035 ? 1 : 0;
  }
  const cc = components(solid, w, h), bins = 96;
  const hists = cc.area.map((a) => (a > n * 0.0015 ? new Float32Array(bins) : null));
  const bin = (v: number): number => Math.min(bins - 1, Math.floor(v * bins));
  for (let i = 0; i < n; i++) { const l = cc.label[i]!, q = l >= 0 ? hists[l] : null; if (q) q[bin(d[i]!)]! += 1; }
  const quant = (q: Float32Array, area: number, f: number): number => { let s = 0; for (let b = 0; b < bins; b++) { s += q[b]!; if (s >= area * f) return (b + 0.5) / bins; } return 1; };
  // 奥行きの幅が広い面（奥へ続く壁など）は、まとまりとせず地面と同じように帯に分ける
  const unit = hists.map((q, l) => {
    if (!q) return null;
    const a = cc.area[l]!;
    return quant(q, a, 0.92) - quant(q, a, 0.08) < 0.42 ? quant(q, a, 0.5) : null;
  });
  const val = new Float32Array(n), w8 = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = cc.label[i]!, u = l >= 0 ? unit[l]! : null; val[i] = u ?? d[i]!; w8[i] = u !== null && l >= 0 ? 1 : flat[i] ? 0.35 : hists[l] ? 0.5 : 0; }
  // 段差の画素や細い部分は、奥行きが最も近い隣のまとまりから順に塗り広げる（種つきの分水嶺）。
  // 先に似ているものから埋めるので、塔の先のような細い形も、背景ではなく本体につながる
  const Q: number[][] = Array.from({ length: 129 }, () => []);
  const offer = (q: number): void => {
    const x = q % w;
    for (const i of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (i >= 0 && i < n && w8[i] === 0) Q[Math.min(128, Math.round(Math.abs(val[q]! - d[i]!) * 128))]!.push(i, q);
  };
  for (let i = 0; i < n; i++) if (w8[i]! > 0) offer(i);
  for (let c = 0; c <= 128;) {
    const b = Q[c]!;
    if (!b.length) { c++; continue; }
    const q = b.pop()!, i = b.pop()!;
    if (w8[i]! > 0) continue;
    val[i] = val[q]!;
    w8[i] = 0.01;
    offer(i);
    // 新しく見つかった近い組があれば、そこまで戻る
    for (let k = 0; k < c; k++) if (Q[k]!.length) { c = k; break; }
  }
  return { val, weight: w8, flat, ground: G !== null };
}

/** 奥行きを K 層に区切る。0=最も手前, K−1=背景 */
export function labelLayers(R: Regions, w: number, h: number, K: number): { label: Uint8Array; near: number[] } {
  const { val, weight } = R, n = w * h, bins = 96, bin = (v: number): number => Math.min(bins - 1, Math.floor(v * bins));
  const hist = new Float32Array(bins);
  for (let i = 0; i < n; i++) hist[bin(val[i]!)]! += weight[i]!;
  const cut = jenks(hist, K);
  const label = new Uint8Array(n), sum = new Float64Array(K), cnt = new Float64Array(K);
  for (let i = 0; i < n; i++) {
    const b = bin(val[i]!);
    let k = K - 1;
    while (k > 0 && b < cut[k]!) k--;
    label[i] = K - 1 - k;
    sum[K - 1 - k]! += val[i]!;
    cnt[K - 1 - k]!++;
  }
  return { label: majority(label, w, h, K, 2), near: [...sum].map((s, k) => (cnt[k]! > 0 ? s / cnt[k]! : 0)) };
}

interface Shape { mask: Uint8Array; foot: number }

/** 層 k の紙の形。手前の層に隠れて見えない所は、支えのために自由に足してよい */
export function supportShape(label: Uint8Array, w: number, h: number, k: number, maxFoot: number, center: number): { shape: Shape | null; loose: number[] } {
  const own = new Uint8Array(w * h), low: number[] = [], sky = new Int32Array(w).fill(-1);
  let x0 = w, x1 = -1, area = 0;
  for (let x = 0; x < w; x++) {
    let bottom = -1;
    for (let y = 0; y < h; y++) if (label[y * w + x] === k) { own[y * w + x] = 1; area++; if (sky[x]! < 0) sky[x] = y; bottom = y; }
    if (bottom >= 0) { low.push(bottom); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  }
  if (area < w * h * 0.004) return { shape: null, loose: [...own.keys()].filter((i) => own[i]) };
  low.sort((a, b) => a - b);
  const foot = Math.min(maxFoot, low[Math.floor(low.length * 0.9)]! + 1);
  // 見えていない列の高さは、両隣の見えている高さをつないで決める
  for (let x = x0, last = x0; x <= x1; x++) if (sky[x]! >= 0) { for (let q = last + 1; q < x; q++) sky[q] = Math.round(sky[last]! + ((sky[x]! - sky[last]!) * (q - last)) / (x - last)); last = x; }
  // 隠れている所に紙を足す。足しすぎると斜めから見えてしまうので、まずは「自分の絵の真下に続く所」だけを、
  // 奥の景色との境目から離して足す。それで宙に浮く部分が出るときだけ、隠れている所すべてに足す
  const r = Math.max(2, Math.round(w * 0.022)), seenBehind = boxBlur(plane(w, h, Float32Array.from(label, (v) => (v > k ? 1 : 0))), r).data;
  const has = new Uint8Array(w);
  for (let i = 0; i < own.length; i++) if (own[i]) has[i % w] = 1;
  const tuck = (all: boolean): Uint8Array => {
    const m = Uint8Array.from(own);
    for (let x = x0; x <= x1; x++) for (let y = Math.max(0, sky[x]!), on = !has[x]; y < foot; y++) {
      const i = y * w + x, l = label[i]!;
      if (l === k) on = true;
      else if (l > k) on = false;
      else if (all || (on && seenBehind[i]! < 1e-4)) m[i] = 1;
    }
    return m;
  };
  // 底の帯: 左右の紙が中央の折り目でつながり、両側に糊しろが取れるようにする
  const reach = Math.round(w * 0.2), b0 = Math.max(0, Math.min(x0, center - reach)), b1 = Math.min(w - 1, Math.max(x1, center + reach));
  const stand = (mask: Uint8Array): { mask: Uint8Array; loose: number[] } => {
    for (let x = b0; x <= b1; x++) {
      const t = Math.round(h * (0.05 + 0.006 * Math.sin(x * 0.037 + k * 1.7) + 0.003 * Math.sin(x * 0.09 + k)));
      for (let y = Math.max(0, foot - t); y < foot; y++) mask[y * w + x] = 1;
    }
    for (let y = foot; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = 0;
    // 帯につながらない島は、この層では立たない
    const cc = components(mask, w, h), base = cc.label[(foot - 1) * w + Math.round((b0 + b1) / 2)]!, loose: number[] = [];
    for (let i = 0; i < mask.length; i++) if (mask[i] && cc.label[i] !== base) { mask[i] = 0; if (own[i]) loose.push(i); }
    for (let i = foot * w; i < own.length; i++) if (own[i]) loose.push(i);
    return { mask, loose };
  };
  let { mask, loose } = stand(tuck(false));
  const full = stand(tuck(true));
  if (loose.length - full.loose.length > Math.max(w * h * 0.004, area * 0.04)) ({ mask, loose } = full);
  // 見えている絵がわずかで、ほとんどが想像で足した紙になる層は作らない
  let seen = 0, size = 0;
  for (let i = 0; i < Math.max(0, foot - Math.round(h * 0.06)) * w; i++) if (mask[i]) { size++; if (own[i]) seen++; }
  if (area - loose.length < w * h * 0.012 || seen < size * 0.3) return { shape: null, loose: [...own.keys()].filter((i) => own[i]) };
  return { shape: { mask, foot }, loose };
}

/** 各画素から最も近い know=1 の画素（8近傍の距離伝播）。無ければ −1 */
function nearestKnown(know: Float32Array, w: number, h: number): Int32Array {
  const at = new Int32Array(w * h).fill(-1);
  for (let i = 0; i < at.length; i++) if (know[i]) at[i] = i;
  const better = (i: number, x: number, y: number, j: number): void => {
    const c = at[j]!;
    if (c < 0) return;
    const e = (c % w - x) ** 2 + (Math.floor(c / w) - y) ** 2, o = at[i]!;
    if (o < 0 || e < (o % w - x) ** 2 + (Math.floor(o / w) - y) ** 2) at[i] = c;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) { const i = y * w + x; if (know[i]) continue; if (x) better(i, x, y, i - 1); if (y) { better(i, x, y, i - w); if (x) better(i, x, y, i - w - 1); if (x < w - 1) better(i, x, y, i - w + 1); } }
    for (let x = w - 2; x >= 0; x--) { const i = y * w + x; if (!know[i]) better(i, x, y, i + 1); }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (know[i]) continue; if (x < w - 1) better(i, x, y, i + 1); if (y < h - 1) { better(i, x, y, i + w); if (x) better(i, x, y, i + w - 1); if (x < w - 1) better(i, x, y, i + w + 1); } }
    for (let x = 1; x < w; x++) { const i = y * w + x; if (!know[i]) better(i, x, y, i - 1); }
  }
  return at;
}

/** 見えていない所を埋める。境目の近くは模様を鏡のように折り返し、離れるにつれて、にじませた色へ移る */
function inpaint(rgb: Float32Array, know: Float32Array, w: number, h: number): Float32Array {
  const out = pushPull(rgb, know, w, h), near = nearestKnown(know, w, h), reach = Math.max(w, h) * 0.045;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = near[i]!;
    if (know[i] || c < 0) continue;
    const cx = c % w, cy = Math.floor(c / w), dist = Math.hypot(cx - x, cy - y), a = Math.exp(-((dist / reach) ** 2)) * 0.92;
    if (a < 0.02) continue;
    let q = -1;
    for (const f of [1, 0.6, 0.3]) { const u = Math.round(cx + (cx - x) * f), v = Math.round(cy + (cy - y) * f); if (u >= 0 && v >= 0 && u < w && v < h && know[v * w + u]) { q = v * w + u; break; } }
    if (q < 0) q = c;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = out[i * 3 + k]! * (1 - a) + rgb[q * 3 + k]! * a;
  }
  return out;
}

export function splitLayers(input: SplitInput): SplitResult {
  const { rgba, w, h } = input, n = w * h;
  const s = Math.min(1, 512 / Math.max(w, h)), lw = Math.max(16, Math.round(w * s)), lh = Math.max(16, Math.round(h * s));
  const rgb = [plane(w, h), plane(w, h), plane(w, h)] as [Plane, Plane, Plane], lin = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) lin[i * 3 + c] = rgb[c]!.data[i] = rgba[i * 4 + c]! / 255;
  const small = rgb.map((p) => resize(p, lw, lh)) as [Plane, Plane, Plane];
  const depth = normalizeDepth(guidedFilter(small, normalizeDepth(resize(input.depth, lw, lh)), 4, 1e-4));
  const regions = findRegions(depth), { flat, ground } = regions, center = Math.round((input.center ?? w / 2) * s);
  const carve = (K: number): { K: number; label: Uint8Array; near: number[]; shapes: (Shape | null)[]; maxFoot: number; made: number } => {
    const { label, near } = labelLayers(regions, lw, lh, K), shapes: (Shape | null)[] = [];
    let maxFoot = lh;
    for (let k = 0; k < K - 1; k++) {
      const { shape, loose } = supportShape(label, lw, lh, k, maxFoot, center);
      for (const i of loose) label[i] = k + 1;
      if (!shape) for (let i = 0; i < label.length; i++) if (label[i] === k) label[i] = k + 1;
      shapes.push(shape);
      if (shape) maxFoot = shape.foot;
    }
    return { K, label, near, shapes, maxFoot, made: shapes.filter(Boolean).length + 1 };
  };
  let best = carve(input.layers);
  for (let extra = 1; extra <= 4 && best.made < input.layers; extra++) {
    const next = carve(input.layers + extra);
    if (next.made > best.made && next.made <= input.layers) best = next;
  }
  const { K, label, near, shapes, maxFoot } = best;
  // 背景は1枚の大きな紙。足もとは、見えている部分の下端（地平線のあたり）
  const lows: number[] = [];
  for (let x = 0; x < lw; x++) for (let y = lh - 1; y >= 0; y--) if (label[y * lw + x] === K - 1) { lows.push(y); break; }
  lows.sort((a, b) => a - b);
  const back = Math.max(Math.round(lh * 0.35), Math.min(maxFoot, Math.round((lows[Math.floor(lows.length * 0.8)] ?? lh * 0.6) + lh * 0.03)));
  shapes.push({ mask: new Uint8Array(lw * lh).fill(1), foot: back });

  // 高解像度の輪郭
  const r = Math.max(3, Math.round(4 / s)), cum: Plane[] = [];
  for (let k = 0; k < K - 1; k++) {
    const m = plane(lw, lh);
    for (let i = 0; i < m.data.length; i++) m.data[i] = label[i]! <= k ? 1 : 0;
    cum.push(guidedFilter(rgb, resize(m, w, h), r, 4e-4));
  }
  const layers: SplitLayer[] = [];
  shapes.forEach((shape, k) => {
    if (!shape) return;
    const mine = new Float32Array(n);
    let share = 0;
    for (let i = 0; i < n; i++) { mine[i] = Math.max(0, (k < K - 1 ? cum[k]!.data[i]! : 1) - (k > 0 ? cum[k - 1]!.data[i]! : 0)); share += mine[i]!; }
    // 縁の混ざった色を捨て、確かに自分の色だけを広げて塗る
    // （背景は広いので、軒先の飾りのような細かい写り残しごと、広めに捨てる）
    const sure = boxBlur(plane(w, h, mine), Math.max(1, Math.round((k === K - 1 ? 5 : 1.2) / s))).data, know = new Float32Array(n);
    let any = 0;
    for (let i = 0; i < n; i++) any += know[i] = sure[i]! > 0.93 ? 1 : 0;
    if (any < 40) for (let i = 0; i < n; i++) know[i] = mine[i]! > 0.6 ? 1 : 0;
    const fill = inpaint(lin, know, w, h);
    const support = plane(lw, lh);
    for (let i = 0; i < support.data.length; i++) support.data[i] = shape.mask[i]!;
    const sup = resize(boxBlur(support, 1), w, h).data, foot = Math.round((shape.foot / lh) * h), out = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const y = Math.floor(i / w), a = k === K - 1 ? 1 : Math.max(Math.min(mine[i]!, sup[i]! * 1.6), k > 0 ? Math.min(sup[i]!, cum[k - 1]!.data[i]! + mine[i]!) : sup[i]! * mine[i]!);
      const strip = k < K - 1 && y >= foot - h * 0.075 ? sup[i]! : 0;
      for (let c = 0; c < 3; c++) out[i * 4 + c] = fill[i * 3 + c]! * 255;
      out[i * 4 + 3] = y < foot ? smooth(0.36, 0.64, Math.max(a, strip)) * 255 : 0;
    }
    layers.push({ rgba: out, foot, near: near[k]!, share: share / n });
  });
  return { layers, floor: floorImage(lin, w, h, flat, label, K, shapes, lw, lh), ground };
}

/** 地面と判定した画素（無ければ背景の下端、それも無ければ各層の足もとの帯）の色だけを残し、ほかは、まわりの地面の色で埋める */
function floorImage(lin: Float32Array, w: number, h: number, flat: Uint8Array, label: Uint8Array, K: number, shapes: (Shape | null)[], lw: number, lh: number): Uint8ClampedArray<ArrayBuffer> {
  const n = w * h, m = plane(lw, lh), low = Math.floor(lh * 0.8) * lw;
  let area = 0, behind = 0;
  for (const v of flat) area += v;
  for (let i = low; i < label.length; i++) if (label[i] === K - 1) behind++;
  if (area > lw * lh * 0.05) for (let i = 0; i < m.data.length; i++) m.data[i] = flat[i]!;
  else if (behind > (label.length - low) * 0.2) for (let i = low; i < label.length; i++) m.data[i] = label[i] === K - 1 ? 1 : 0;
  else for (const s of shapes) if (s) for (let y = Math.max(0, s.foot - Math.round(lh * 0.05)); y < s.foot; y++) for (let x = 0; x < lw; x++) m.data[y * lw + x] = 1;
  // 物の縁の色が混ざらないよう、地面の範囲を少し内側に縮める
  const soft = resize(boxBlur(m, 2), w, h).data, know = new Float32Array(n);
  for (let i = 0; i < n; i++) know[i] = soft[i]! > 0.92 ? 1 : 0;
  const c = pushPull(lin, know, w, h), out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = c[i * 3 + k]! * 255; out[i * 4 + 3] = 255; }
  return out;
}
