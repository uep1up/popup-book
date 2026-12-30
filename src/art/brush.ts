/** 絵を描くための筆。座標は mm・上が +y。 */
import type { V2 } from '../core/vec.ts';
import type { Ctx, Sheet } from './sheet.ts';
import { newCanvas } from './sheet.ts';

export type Rng = () => number;
export const rng = (seed: number): Rng => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length]!;
export const range = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r();

const hex = (c: string): [number, number, number] => {
  const s = c.slice(1);
  const f = s.length === 3 ? [...s].map((x) => x + x).join('') : s;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
};
export const mixHex = (a: string, b: string, t: number): string => {
  const p = hex(a), q = hex(b);
  return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
export const alpha = (c: string, a: number): string => {
  const [r, g, b] = hex(c);
  return `rgba(${r},${g},${b},${a})`;
};
export const darker = (c: string, t: number): string => mixHex(c, '#1b1420', t);
export const lighter = (c: string, t: number): string => mixHex(c, '#fffaf0', t);

export function poly(g: Ctx, pts: readonly V2[], fill?: string | CanvasGradient, stroke?: string, w = 0.4): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); }
}
export function rect(g: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, r = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  if (r > 0) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
  g.fill();
}
export function disc(g: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, ry = r, rot = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, r, ry, rot, 0, Math.PI * 2);
  g.fill();
}
export function line(g: Ctx, pts: readonly V2[], color: string, w: number): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
/** Catmull–Rom のなめらかな曲線 */
export function curvePath(g: Ctx, p: readonly V2[], closed = true): void {
  const n = p.length;
  const at = (i: number): V2 => (closed ? p[((i % n) + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!);
  g.beginPath();
  g.moveTo(...(at(0) as [number, number]));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (closed) g.closePath();
}
export const vgrad = (g: Ctx, y0: number, y1: number, ...stops: [number, string][]): CanvasGradient => {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  return gr;
};
export const hgrad = (g: Ctx, x0: number, x1: number, ...stops: [number, string][]): CanvasGradient => {
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  return gr;
};
export const rgrad = (g: Ctx, x: number, y: number, r: number, ...stops: [number, string][]): CanvasGradient => {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  return gr;
};

export const MARU = '"Hiragino Maru Gothic ProN", "Zen Maru Gothic", "M PLUS Rounded 1c", sans-serif';
export const MIN = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
export const KAKU = '"Hiragino Sans", "Noto Sans JP", sans-serif';

export interface TextOpt {
  size: number;
  color: string;
  font?: string;
  weight?: number | string;
  align?: CanvasTextAlign;
  /** 字間 [em] */
  track?: number;
  vertical?: boolean;
  outline?: [string, number];
  rot?: number;
}
export function text(g: Ctx, s: string, x: number, y: number, o: TextOpt): void {
  g.save();
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  g.scale(1, -1);
  // 極小フォントは丸められるので 100px で組んで縮める
  const k = o.size / 100;
  g.scale(k, k);
  g.font = `${o.weight ?? 600} 100px ${o.font ?? MARU}`;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const chars = [...s];
  const track = (o.track ?? 0) * 100;
  const widths = chars.map((c) => g.measureText(c).width + track);
  const total = o.vertical ? chars.length * (100 + track) : widths.reduce((a, b) => a + b, 0) - track;
  let px = o.vertical ? 0 : o.align === 'left' ? 0 : o.align === 'right' ? -total : -total / 2;
  let py = o.vertical ? -total / 2 + 50 : 0;
  chars.forEach((c, i) => {
    const w = widths[i]! - track;
    const cx = o.vertical ? 0 : px + w / 2;
    const vert = o.vertical && 'ー—〜'.includes(c);
    g.save();
    g.translate(cx, py);
    if (vert) g.rotate(Math.PI / 2);
    if (o.outline) {
      g.strokeStyle = o.outline[0];
      g.lineWidth = (o.outline[1] / k) * 2;
      g.strokeText(c, 0, 0);
    }
    g.fillStyle = o.color;
    g.fillText(c, 0, 0);
    g.restore();
    px += widths[i]!;
    if (o.vertical) py += 100 + track;
  });
  g.restore();
}

// ── 質感 ────────────────────────────────────────────────────────────────

let noiseTile: HTMLCanvasElement | null = null;
function getNoise(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const n = 512;
  const c = newCanvas(n, n);
  const g = c.getContext('2d')!;
  const im = g.createImageData(n, n);
  const r = rng(42);
  for (let i = 0; i < n * n; i++) {
    const v = 128 + (r() + r() + r() - 1.5) * 95;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return (noiseTile = c);
}
/** ガッシュのざらつき。描いてあるところにだけ乗る */
export function grain(s: Sheet, amount = 0.13, scale = 1.5): void {
  const g = s.ctx;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  // overlay 相当を source-atop で行うため、灰色を明暗2回に分けて重ねる
  const layer = newCanvas(s.canvas.width, s.canvas.height);
  const lg = layer.getContext('2d')!;
  lg.fillStyle = lg.createPattern(getNoise(), 'repeat')!;
  for (const [k, a] of [[scale, 1], [scale * 5, 0.6]] as const) {
    lg.save();
    lg.globalAlpha = a;
    lg.scale(k, k);
    lg.fillRect(0, 0, layer.width / k, layer.height / k);
    lg.restore();
  }
  const base = g.getImageData(0, 0, layer.width, layer.height);
  const nz = lg.getImageData(0, 0, layer.width, layer.height).data;
  const d = base.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const m = 1 + ((nz[i]! - 128) / 128) * amount;
    d[i] = Math.min(255, d[i]! * m);
    d[i + 1] = Math.min(255, d[i + 1]! * m);
    d[i + 2] = Math.min(255, d[i + 2]! * m);
  }
  g.putImageData(base, 0, 0);
  g.restore();
}

// ── 部品 ────────────────────────────────────────────────────────────────

/** もこもこの塊（木・雲・茂み）の円の集まり */
export interface Puff { x: number; y: number; r: number }
export function puffs(r: Rng, x: number, y: number, rx: number, ry: number, n: number, size: [number, number]): Puff[] {
  const out: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const s = range(r, ...size);
    out.push({ x: x + Math.cos(a) * d * (rx - s * 0.7), y: y + Math.sin(a) * d * (ry - s * 0.7), r: s });
  }
  return out;
}
/** 葉むら: 塊 → 明暗 → 花びら/葉の点描 */
export function foliage(g: Ctx, r: Rng, ps: Puff[], tones: readonly [string, string, string, string], dab: number, density = 1): void {
  const [dark, mid, light, hi] = tones;
  g.fillStyle = mid;
  for (const p of ps) disc(g, p.x, p.y, p.r, mid);
  g.save();
  g.globalCompositeOperation = 'source-atop';
  // 各塊の下側に影、上側に光
  for (const p of [...ps].sort((a, b) => b.y - a.y)) {
    disc(g, p.x + p.r * 0.12, p.y - p.r * 0.35, p.r * 0.92, alpha(dark, 0.22));
    disc(g, p.x - p.r * 0.14, p.y + p.r * 0.18, p.r * 0.78, alpha(light, 0.4));
    disc(g, p.x - p.r * 0.24, p.y + p.r * 0.36, p.r * 0.46, alpha(hi, 0.42));
  }
  g.restore();
  for (const p of ps) {
    const n = Math.round(p.r * p.r * 0.75 * density / Math.max(0.4, dab));
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * p.r * 1.02;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      const up = (dy / p.r) * 0.6 - (dx / p.r) * 0.25 + (r() - 0.5) * 0.9;
      const c = up > 0.42 ? hi : up > 0.05 ? light : up > -0.4 ? mid : dark;
      const s = dab * range(r, 0.6, 1.25);
      disc(g, p.x + dx, p.y + dy, s, alpha(c, 0.86), s * 0.62, r() * Math.PI);
    }
  }
}
export function trunk(g: Ctx, x: number, h: number, w: number, color: string, branches: readonly [number, number, number][] = []): void {
  const d = darker(color, 0.35), l = lighter(color, 0.18);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w * 1.0, 0);
  g.quadraticCurveTo(x - w * 0.42, h * 0.2, x - w * 0.36, h);
  g.lineTo(x + w * 0.36, h);
  g.quadraticCurveTo(x + w * 0.42, h * 0.2, x + w * 1.0, 0);
  g.fill();
  for (const [dx, dy, t] of branches) {
    g.strokeStyle = color;
    g.lineWidth = w * 0.42;
    g.beginPath();
    g.moveTo(x, h * t);
    g.quadraticCurveTo(x + dx * 0.35, h * t + dy * 0.7, x + dx, h * t + dy);
    g.stroke();
  }
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = alpha(d, 0.4);
  g.beginPath();
  g.moveTo(x + w * 0.1, 0); g.lineTo(x + w * 0.05, h); g.lineTo(x + w * 0.5, h); g.lineTo(x + w * 1.1, 0);
  g.fill();
  for (let i = 0; i < h / 5; i++) line(g, [[x - w * 0.3, 3 + i * 5], [x + w * 0.08, 3.6 + i * 5]], alpha(l, 0.5), 0.35);
  g.restore();
}
export function cloud(g: Ctx, x: number, y: number, w: number, fill: string, shade: string, seed = 1): void {
  const r = rng(seed);
  const n = 7;
  const ps: Puff[] = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: x + (t - 0.5) * w * 0.82, y: y + Math.sin(t * Math.PI) * w * 0.12 + r() * w * 0.03, r: w * (0.09 + 0.1 * Math.sin(t * Math.PI)) * range(r, 0.85, 1.15) };
  });
  rect(g, x - w * 0.45, y - w * 0.085, w * 0.9, w * 0.13, fill, w * 0.065);
  for (const p of ps) disc(g, p.x, p.y, p.r, fill);
  g.save();
  g.globalCompositeOperation = 'source-atop';
  rect(g, x - w * 0.43, y - w * 0.085, w * 0.86, w * 0.045, alpha(shade, 0.55), w * 0.02);
  g.restore();
}
/** 石・レンガ積み。はみ出しは呼び出し側で clip する */
export function masonry(g: Ctx, r: Rng, x: number, y: number, w: number, h: number, base: string, bw: number, bh: number, vary = 0.12, joint = 0.35): void {
  const j = darker(base, 0.16);
  rect(g, x, y, w, h, j);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let i = -1; i * bw - off < w; i++) {
      const c = r() < 0.5 ? lighter(base, r() * vary) : darker(base, r() * vary * 0.6);
      const bx = x + i * bw + off, by = y + row * bh;
      const x0 = Math.max(x, bx + joint / 2), x1 = Math.min(x + w, bx + bw - joint / 2);
      const y1 = Math.min(y + h, by + bh - joint / 2);
      if (x1 > x0 && y1 > by) rect(g, x0, by + joint / 2, x1 - x0, y1 - by - joint / 2, c, 0.25);
    }
  }
}
export function windowPane(g: Ctx, x: number, y: number, w: number, h: number, o: { frame: string; glass: string; arch?: boolean; bars?: [number, number]; glow?: string; sill?: string }): void {
  const f = Math.min(w, h) * 0.11;
  const shape = (d: number): void => {
    g.beginPath();
    if (o.arch) {
      g.moveTo(x - d, y - d);
      g.lineTo(x + w + d, y - d);
      g.lineTo(x + w + d, y + h - w / 2);
      g.arc(x + w / 2, y + h - w / 2, w / 2 + d, 0, Math.PI);
      g.closePath();
    } else g.rect(x - d, y - d, w + 2 * d, h + 2 * d);
  };
  shape(f);
  g.fillStyle = o.frame;
  g.fill();
  shape(0);
  const gr = g.createLinearGradient(x, y + h, x + w * 0.6, y);
  gr.addColorStop(0, o.glow ? lighter(o.glow, 0.35) : lighter(o.glass, 0.38));
  gr.addColorStop(0.55, o.glow ?? o.glass);
  gr.addColorStop(1, o.glow ? mixHex(o.glow, '#e07b2a', 0.35) : darker(o.glass, 0.12));
  g.fillStyle = gr;
  g.fill();
  const [nx, ny] = o.bars ?? [2, 2];
  g.save();
  shape(0);
  g.clip();
  for (let i = 1; i < nx; i++) line(g, [[x + (w * i) / nx, y], [x + (w * i) / nx, y + h]], o.frame, f * 0.7);
  for (let i = 1; i < ny; i++) line(g, [[x, y + (h * i) / ny], [x + w, y + (h * i) / ny]], o.frame, f * 0.7);
  g.restore();
  if (o.sill) rect(g, x - f * 1.8, y - f * 2.2, w + f * 3.6, f * 1.5, o.sill, f * 0.4);
}
export function awning(g: Ctx, x: number, y: number, w: number, h: number, a: string, b: string, n: number): void {
  const s = w / n;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? b : a;
    poly(g, [[x + s * i + (n / 2 - i) * 0.25, y + h], [x + s * (i + 1) + (n / 2 - i - 1) * 0.25, y + h], [x + s * (i + 1), y], [x + s * i, y]], c);
    disc(g, x + s * (i + 0.5), y, s / 2, c, s * 0.42);
  }
  g.save();
  g.globalCompositeOperation = 'source-atop';
  rect(g, x, y + h * 0.72, w, h * 0.28, 'rgba(255,255,255,0.22)');
  rect(g, x, y - s * 0.4, w, s * 0.4 + h * 0.12, 'rgba(40,20,30,0.16)');
  g.restore();
}
/** 瓦・スレートのうろこ */
export function scales(g: Ctx, x: number, y: number, w: number, h: number, base: string, sz: number, r: Rng): void {
  rect(g, x, y, w, h, darker(base, 0.25));
  for (let row = Math.ceil(h / (sz * 0.62)); row >= 0; row--) {
    const oy = y + row * sz * 0.62;
    for (let i = -1; i <= w / sz + 1; i++) {
      const cx = x + (i + (row % 2 ? 0.5 : 0)) * sz;
      const c = r() < 0.5 ? lighter(base, r() * 0.18) : darker(base, r() * 0.14);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(cx - sz * 0.47, oy + sz * 0.8);
      g.lineTo(cx - sz * 0.47, oy + sz * 0.3);
      g.quadraticCurveTo(cx, oy - sz * 0.22, cx + sz * 0.47, oy + sz * 0.3);
      g.lineTo(cx + sz * 0.47, oy + sz * 0.8);
      g.fill();
    }
  }
}
/** clip しながら描く */
export function clipped(g: Ctx, path: () => void, draw: () => void): void {
  g.save();
  path();
  g.clip();
  draw();
  g.restore();
}
export const polyPath = (g: Ctx, pts: readonly V2[]) => (): void => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};
export function flower(g: Ctx, x: number, y: number, r: number, petal: string, core: string, n = 5, rot = 0): void {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    disc(g, x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.52, petal, r * 0.4, a);
  }
  disc(g, x, y, r * 0.26, core);
}
