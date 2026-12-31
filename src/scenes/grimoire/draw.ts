/** 魔導書の絵の部品: 魔法陣・ルーン・ろうそく・水晶・宝の山・主人公と使い魔たち */
import { MIN, type Rng, alpha, clipped, curvePath, darker, disc, lighter, line, pick, poly, polyPath, range, rect, rgrad, rng, vgrad } from '../../art/brush.ts';
import { neonLine } from '../../art/props.ts';
import type { Ctx } from '../../art/sheet.ts';
import type { V2 } from '../../core/vec.ts';

export { MIN };
export const INK = '#15101f', GOLD = '#e0b256', GOLD_HI = '#fbe7a6', CYAN = '#5fe9ff', MAGENTA = '#ff5fb4', VIOLET = '#a77bff', BLOOD = '#ff4a5e';
export const STONE = ['#453d6c', '#3c355f', '#4f4679', '#373059'] as const;
const TAU = Math.PI * 2;

/** 左右対称に2回描く（s=1 が右） */
export const sym = (g: Ctx, f: (s: 1 | -1) => void): void => {
  for (const s of [1, -1] as const) { g.save(); g.scale(s, 1); f(s); g.restore(); }
};
/** 描いてあるところにだけ乗る光 */
export function glow(g: Ctx, x: number, y: number, r: number, c: string, a = 0.6, everywhere = false): void {
  g.save();
  if (!everywhere) g.globalCompositeOperation = 'source-atop';
  disc(g, x, y, r, rgrad(g, x, y, r, [0, alpha(c, a)], [0.45, alpha(c, a * 0.4)], [1, alpha(c, 0)]));
  g.restore();
}
/** 尖った閉曲線（Catmull–Rom）を塗る */
export function shape(g: Ctx, p: readonly V2[], fill: string | CanvasGradient, stroke?: string, w = 0.6): void {
  curvePath(g, p);
  g.fillStyle = fill;
  g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); }
}
const ringPts = (cx: number, cy: number, r: number, n = 96, a0 = 0): V2[] => Array.from({ length: n + 1 }, (_, i): V2 => [cx + Math.cos(a0 + (i / n) * TAU) * r, cy + Math.sin(a0 + (i / n) * TAU) * r]);

// ── 魔法陣 ─────────────────────────────────────────────────────────────

/** 1文字のルーン: 縦の幹と、折れた枝 */
export function rune(g: Ctx, r: Rng, x: number, y: number, size: number, rot: number, stroke: (p: V2[]) => void): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (u: number, v: number): V2 => [x + (u * c - v * s) * size, y + (u * s + v * c) * size];
  const k = Math.floor(r() * 6);
  stroke([P(-0.12, -0.5), P(-0.12, 0.5)]);
  if (k === 0) stroke([P(-0.12, 0.5), P(0.26, 0.2), P(-0.12, -0.05)]);
  if (k === 1) { stroke([P(-0.12, 0.46), P(0.28, 0.16)]); stroke([P(-0.12, 0.1), P(0.28, -0.2)]); }
  if (k === 2) { stroke([P(0.28, -0.5), P(0.28, 0.5)]); stroke([P(-0.12, 0.22), P(0.28, -0.22)]); }
  if (k === 3) stroke([P(-0.12, 0.1), P(0.28, 0.5), P(0.28, -0.1)]);
  if (k === 4) { stroke([P(-0.34, 0.2), P(0.1, -0.2)]); stroke([P(-0.34, -0.1), P(0.1, 0.36)]); }
  if (k === 5) stroke([P(-0.12, 0.42), P(0.26, 0.3), P(-0.02, 0), P(0.28, -0.46)]);
}

export interface CircleOpt {
  color: string;
  /** 2色目（星と小円） */
  accent?: string;
  seed?: number;
  /** 切り抜き用: 線の下に敷く紙の色。あれば線と線の間は抜ける */
  base?: string;
  w?: number;
  rot?: number;
  /** 光らせない（箔押し・チョーク） */
  flat?: boolean;
  points?: 5 | 6 | 7;
}
export function magicCircle(g: Ctx, cx: number, cy: number, R: number, o: CircleOpt): void {
  const w = o.w ?? R * 0.016, rot = o.rot ?? 0, acc = o.accent ?? o.color, r = rng(o.seed ?? 1), n = o.points ?? 6;
  const pen = (p: readonly V2[], c: string, k = 1): void => (o.flat ? line(g, p, c, w * k) : neonLine(g, p, c, w * k));
  const star = Array.from({ length: n }, (_, i): V2 => { const a = rot + Math.PI / 2 + (i / n) * TAU; return [cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8]; });
  const skip = n === 6 ? 2 : n === 7 ? 3 : 2;
  const loops = n === 6 ? [[0, 2, 4, 0], [1, 3, 5, 1]] : [Array.from({ length: n + 1 }, (_, i) => (i * skip) % n)];
  if (o.base) {
    const bk = R * 0.058;
    for (const [q, k] of [[0.9, 0.24], [0.4, 0.11]] as const) { g.strokeStyle = o.base; g.lineWidth = R * k; g.beginPath(); g.arc(cx, cy, R * q, 0, TAU); g.stroke(); }
    for (const l of loops) line(g, l.map((i) => star[i]!), o.base, bk * 1.5);
    for (const p of star) disc(g, ...p, R * 0.15, o.base);
    disc(g, cx, cy, R * 0.2, o.base);
  }
  pen(ringPts(cx, cy, R), o.color, 1.3);
  pen(ringPts(cx, cy, R * 0.965), o.color, 0.6);
  pen(ringPts(cx, cy, R * 0.8), o.color);
  pen(ringPts(cx, cy, R * 0.42), acc, 0.8);
  pen(ringPts(cx, cy, R * 0.37), acc, 0.5);
  for (const l of loops) pen(l.map((i) => star[i]!), acc);
  for (const [i, p] of star.entries()) {
    disc(g, ...p, R * 0.088, o.base ?? alpha(INK, o.flat ? 0 : 0.55));
    pen(ringPts(...p, R * 0.095, 28), o.color, 0.8);
    rune(g, r, ...p, R * 0.1, rot + (i / n) * TAU, (q) => pen(q, o.color, 0.6));
  }
  const m = Math.floor((TAU * 0.88) / 0.15);
  for (let i = 0; i < m; i++) { const a = rot + (i / m) * TAU; rune(g, r, cx + Math.cos(a) * R * 0.884, cy + Math.sin(a) * R * 0.884, R * 0.1, a - Math.PI / 2, (q) => pen(q, o.color, 0.55)); }
  // 中央の目
  pen([[cx - R * 0.15, cy], [cx - R * 0.07, cy + R * 0.075], [cx + R * 0.07, cy + R * 0.075], [cx + R * 0.15, cy], [cx + R * 0.07, cy - R * 0.075], [cx - R * 0.07, cy - R * 0.075], [cx - R * 0.15, cy]], o.color, 0.8);
  disc(g, cx, cy, R * 0.042, lighter(o.color, 0.5));
}

// ── 小物 ───────────────────────────────────────────────────────────────

export function flame(g: Ctx, x: number, y: number, h: number, c = '#ff9a3c'): void {
  const f = (k: number, col: string): void => shape(g, [[x, y + h * k], [x + h * 0.2 * k, y + h * 0.42 * k], [x + h * 0.24 * k, y + h * 0.18 * k], [x, y], [x - h * 0.24 * k, y + h * 0.18 * k], [x - h * 0.16 * k, y + h * 0.46 * k]], col);
  f(1, c); f(0.72, lighter(c, 0.45)); f(0.42, '#fffbe6');
}
export function candle(g: Ctx, x: number, y: number, w: number, h: number, o: { wax?: string; flame?: string } = {}): void {
  const c = o.wax ?? '#efe3c8';
  rect(g, x - w / 2, y, w, h, c, w * 0.16);
  rect(g, x + w * 0.16, y, w * 0.34, h, alpha(darker(c, 0.4), 0.35), w * 0.12);
  for (const [dx, l] of [[-0.36, 0.4], [-0.04, 0.24], [0.32, 0.52]] as const) rect(g, x + dx * w - w * 0.13, y + h * (1 - l), w * 0.26, h * l, lighter(c, 0.4), w * 0.13);
  disc(g, x, y + h, w * 0.5, '#fff3cf', w * 0.15);
  line(g, [[x, y + h], [x, y + h + w * 0.34]], '#4a3a3a', w * 0.09);
  flame(g, x, y + h + w * 0.2, w * 1.5, o.flame);
}
export function crystal(g: Ctx, x: number, y: number, w: number, h: number, c: string, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const p: V2[] = [[-w * 0.36, 0], [w * 0.36, 0], [w * 0.5, h * 0.72], [w * 0.06, h], [-w * 0.5, h * 0.66]];
  poly(g, p, vgrad(g, 0, h, [0, darker(c, 0.45)], [0.5, c], [1, lighter(c, 0.55)]));
  poly(g, [[-w * 0.36, 0], [-w * 0.1, 0], [-w * 0.12, h * 0.62], [-w * 0.5, h * 0.66]], alpha('#ffffff', 0.32));
  poly(g, [[w * 0.12, 0], [w * 0.36, 0], [w * 0.5, h * 0.72], [w * 0.2, h * 0.64]], alpha(INK, 0.26));
  poly(g, [[-w * 0.12, h * 0.62], [w * 0.2, h * 0.64], [w * 0.06, h]], alpha('#ffffff', 0.45));
  g.restore();
}
export function crystals(g: Ctx, r: Rng, x: number, y: number, s: number, cs: readonly string[]): void {
  for (const [dx, h, a] of [[-0.62, 0.7, 0.5], [0.66, 0.62, -0.52], [-0.3, 1.05, 0.2], [0.34, 0.92, -0.22], [0, 1.35, -0.02]] as const) crystal(g, x + dx * s * 0.6, y - 0.4, s * 0.42, s * h * range(r, 0.92, 1.1), pick(r, cs), a);
}
export function skull(g: Ctx, x: number, y: number, s: number): void {
  const c = '#ece2cd';
  rect(g, x - s * 0.3, y, s * 0.6, s * 0.4, c, s * 0.1);
  disc(g, x, y + s * 0.62, s * 0.5, c, s * 0.44);
  for (const k of [-1, 1]) { disc(g, x + k * s * 0.2, y + s * 0.56, s * 0.14, INK, s * 0.16); disc(g, x + k * s * 0.2, y + s * 0.55, s * 0.05, CYAN); }
  poly(g, [[x, y + s * 0.42], [x + s * 0.06, y + s * 0.3], [x - s * 0.06, y + s * 0.3]], INK);
  for (const k of [-0.15, 0, 0.15]) line(g, [[x + k * s, y + s * 0.02], [x + k * s, y + s * 0.18]], INK, s * 0.035);
}
export function book(g: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  rect(g, x - w / 2, y, w, h, c, h * 0.16);
  rect(g, x - w / 2 + h * 0.2, y + h * 0.18, w - h * 0.2, h * 0.64, '#f0e4c6');
  rect(g, x - w / 2, y, h * 0.42, h, c, h * 0.16);
  for (const k of [0.24, 0.72]) rect(g, x - w / 2, y + h * k, h * 0.42, h * 0.08, GOLD);
}
export function potion(g: Ctx, x: number, y: number, s: number, c: string): void {
  disc(g, x, y + s * 0.42, s * 0.42, '#cfe3ea');
  clipped(g, () => { g.beginPath(); g.arc(x, y + s * 0.42, s * 0.36, 0, TAU); }, () => { rect(g, x - s, y, s * 2, s * 0.52, vgrad(g, y, y + s * 0.6, [0, darker(c, 0.2)], [1, lighter(c, 0.4)])); });
  rect(g, x - s * 0.13, y + s * 0.76, s * 0.26, s * 0.34, '#cfe3ea', s * 0.04);
  rect(g, x - s * 0.17, y + s * 1.04, s * 0.34, s * 0.16, '#9a6a42', s * 0.04);
  disc(g, x - s * 0.16, y + s * 0.52, s * 0.07, '#ffffff', s * 0.12, 0.4);
}
/** 金貨の山。中に宝石と小物が混ざる */
export function hoard(g: Ctx, r: Rng, x: number, w: number, h: number): void {
  const top = (u: number): number => h * Math.pow(Math.max(0, 1 - u * u), 0.7);
  const p: V2[] = [[x - w / 2, 0], ...Array.from({ length: 25 }, (_, i): V2 => { const u = (i / 24) * 2 - 1; return [x + (u * w) / 2, top(u) * 0.94]; }), [x + w / 2, 0]];
  poly(g, p, '#b9802c');
  const n = Math.round(w * h * 0.16);
  const coins = Array.from({ length: n }, () => { const u = range(r, -0.98, 0.98); return [x + (u * w) / 2, r() * top(u), range(r, 1.5, 2.3)] as const; }).sort((a, b) => b[1] - a[1]);
  for (const [cx, cy, s] of coins) {
    const c = pick(r, ['#e2ac45', '#f0c662', '#cf9434', '#f7d983']), ry = s * range(r, 0.45, 0.85), a = range(r, -0.5, 0.5);
    disc(g, cx, cy - s * 0.22, s, darker(c, 0.38), ry, a);
    disc(g, cx, cy, s, c, ry, a);
    disc(g, cx, cy, s * 0.62, lighter(c, 0.4), ry * 0.6, a);
  }
  for (let i = 0; i < w / 9; i++) { const u = range(r, -0.8, 0.8), s = range(r, 1.5, 2.6), gx = x + (u * w) / 2, gy = top(u) * range(r, 0.45, 0.95); gem(g, gx, gy, s, pick(r, [MAGENTA, CYAN, '#7dff9e', VIOLET])); }
}
export function gem(g: Ctx, x: number, y: number, s: number, c: string): void {
  poly(g, [[x, y - s], [x + s, y + s * 0.2], [x + s * 0.55, y + s * 0.8], [x - s * 0.55, y + s * 0.8], [x - s, y + s * 0.2]], c);
  poly(g, [[x, y - s], [x + s * 0.4, y + s * 0.2], [x - s * 0.4, y + s * 0.2]], lighter(c, 0.45));
  poly(g, [[x - s, y + s * 0.2], [x - s * 0.55, y + s * 0.8], [x - s * 0.2, y + s * 0.8], [x - s * 0.4, y + s * 0.2]], alpha('#ffffff', 0.65));
}
/** 看板 */
export function board(g: Ctx, x: number, y: number, w: number, h: number, pole: number, tilt = 0): void {
  g.save();
  g.translate(x, 0);
  rect(g, -1.4, 0, 2.8, y + h, '#6d4c37', 0.5);
  g.translate(0, y + h / 2);
  g.rotate(tilt);
  rect(g, -w / 2, -h / 2, w, h, '#a57a4e', 1);
  rect(g, -w / 2 + 0.8, -h / 2 + 0.8, w - 1.6, h - 1.6, '#c79a66', 0.7);
  for (const k of [-0.28, 0.02, 0.3]) line(g, [[-w / 2 + 1.4, h * k], [w / 2 - 1.4, h * k + 0.3]], alpha('#8a5f3a', 0.5), 0.35);
  g.restore();
  void pole;
}
/** とがったアーチ窓。色ガラス入り */
export function lancet(g: Ctx, r: Rng, cx: number, y: number, w: number, h: number, glass: readonly string[], frame = '#6f6399'): void {
  const path = (d: number): void => {
    const s = y + h * 0.62;
    g.beginPath();
    g.moveTo(cx - w / 2 - d, y - d); g.lineTo(cx + w / 2 + d, y - d); g.lineTo(cx + w / 2 + d, s);
    g.quadraticCurveTo(cx + w / 2 + d, y + h * 0.86 + d, cx, y + h + d * 1.6);
    g.quadraticCurveTo(cx - w / 2 - d, y + h * 0.86 + d, cx - w / 2 - d, s);
    g.closePath();
  };
  path(w * 0.14); g.fillStyle = frame; g.fill();
  path(w * 0.05); g.fillStyle = INK; g.fill();
  clipped(g, () => path(0), () => {
    const q = w / 3;
    for (let j = 0; j * q < h; j++) for (let i = -1; i < 4; i++) {
      const x0 = cx - w / 2 + i * q + (j % 2 ? q / 2 : 0), y0 = y + j * q;
      const c = pick(r, glass);
      poly(g, [[x0 + q / 2, y0 - q * 0.42], [x0 + q - 0.25, y0 + q / 2], [x0 + q / 2, y0 + q * 1.42 - 0.3], [x0 + 0.25, y0 + q / 2]], lighter(c, r() * 0.35));
    }
    rect(g, cx - w * 0.03, y, w * 0.06, h, INK);
    glow(g, cx, y + h * 0.4, h * 0.6, '#fff6dc', 0.5, true);
  });
}
export function bat(g: Ctx, x: number, y: number, s: number, c = '#241a3d', eye = MAGENTA): void {
  sym2(g, x, () => shape(g, [[0, y + s * 0.1], [s * 0.5, y + s * 0.62], [s * 1.25, y + s * 0.4], [s * 1.02, y + s * 0.12], [s * 0.86, y - s * 0.12], [s * 0.6, y + s * 0.04], [s * 0.4, y - s * 0.2], [s * 0.16, y - s * 0.1]], c));
  disc(g, x, y, s * 0.26, c, s * 0.32);
  sym2(g, x, () => { poly(g, [[s * 0.04, y + s * 0.2], [s * 0.24, y + s * 0.16], [s * 0.2, y + s * 0.52]], c); disc(g, s * 0.1, y + s * 0.08, s * 0.05, eye); });
}
const sym2 = (g: Ctx, x: number, f: () => void): void => { g.save(); g.translate(x, 0); sym(g, f); g.restore(); };

// ── ちいさいの ─────────────────────────────────────────────────────────

const face = (g: Ctx, x: number, y: number, s: number, c = INK): void => {
  for (const k of [-1, 1]) { disc(g, x + k * s * 0.42, y, s * 0.15, c, s * 0.21); disc(g, x + k * s * 0.42 - s * 0.05, y + s * 0.08, s * 0.055, '#ffffff'); disc(g, x + k * s * 0.72, y - s * 0.22, s * 0.14, alpha('#ff7aa0', 0.7), s * 0.09); }
  g.strokeStyle = c; g.lineWidth = s * 0.075; g.beginPath(); g.arc(x, y - s * 0.12, s * 0.16, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
};
export function slime(g: Ctx, x: number, y: number, s: number, c = '#58d8c9'): void {
  shape(g, [[x - s * 0.9, y], [x - s * 1.08, y + s * 0.36], [x - s * 0.86, y + s * 0.86], [x - s * 0.36, y + s * 1.18], [x + s * 0.06, y + s * 1.62], [x + s * 0.34, y + s * 1.2], [x + s * 0.86, y + s * 0.86], [x + s * 1.08, y + s * 0.36], [x + s * 0.9, y]], vgrad(g, y, y + s * 1.6, [0, darker(c, 0.22)], [0.45, c], [1, lighter(c, 0.5)]));
  disc(g, x - s * 0.46, y + s * 0.92, s * 0.13, '#ffffff', s * 0.22, -0.6);
  face(g, x, y + s * 0.54, s);
}
export function ghost(g: Ctx, x: number, y: number, s: number): void {
  const p: V2[] = [[x - s * 0.8, y + s * 0.2], [x - s * 0.78, y + s * 1.1], [x - s * 0.4, y + s * 1.72], [x + s * 0.4, y + s * 1.72], [x + s * 0.78, y + s * 1.1], [x + s * 0.8, y + s * 0.2], [x + s * 0.52, y], [x + s * 0.26, y + s * 0.2], [x, y], [x - s * 0.26, y + s * 0.2], [x - s * 0.52, y]];
  shape(g, p, '#f3efff');
  g.save(); g.globalCompositeOperation = 'source-atop'; rect(g, x + s * 0.34, y, s * 0.5, s * 1.8, alpha('#b7a8e8', 0.35)); g.restore();
  face(g, x, y + s * 1.08, s * 0.82);
  // かぶとの代わりの鍋
  rect(g, x - s * 0.62, y + s * 1.46, s * 1.24, s * 0.5, '#7d86a8', s * 0.14); rect(g, x + s * 0.55, y + s * 1.62, s * 0.62, s * 0.14, '#5b6386', s * 0.05); rect(g, x - s * 0.76, y + s * 1.42, s * 1.52, s * 0.14, '#5b6386', s * 0.06);
}
export function mimic(g: Ctx, x: number, y: number, s: number): void {
  const wood = '#9a5a35';
  rect(g, x - s, y, s * 2, s * 0.86, wood, s * 0.08);
  rect(g, x - s * 0.9, y + s * 0.62, s * 1.8, s * 0.62, '#3a1426');
  // 舌
  shape(g, [[x - s * 0.3, y + s * 0.86], [x + s * 0.34, y + s * 0.88], [x + s * 0.5, y + s * 0.4], [x + s * 0.26, y + s * 0.14], [x + s * 0.06, y + s * 0.42]], '#f0708f');
  const lid: V2[] = [[x - s, y + s * 1.16], ...Array.from({ length: 13 }, (_, i): V2 => { const a = Math.PI - (i / 12) * Math.PI; return [x + Math.cos(a) * s, y + s * 1.3 + Math.sin(a) * s * 0.62]; }), [x + s, y + s * 1.16]];
  poly(g, lid, lighter(wood, 0.08));
  clipped(g, polyPath(g, lid), () => {
    for (const k of [-0.42, 0.42]) line(g, [[x - s, y + s * (1.56 + k * 0.4)], [x + s, y + s * (1.56 + k * 0.4)]], alpha(INK, 0.25), s * 0.04);
    for (const k of [-1, 0.76]) rect(g, x + k * s, y + s, s * 0.24, s, GOLD);
  });
  rect(g, x - s * 1.04, y + s * 1.08, s * 2.08, s * 0.16, GOLD, s * 0.05); rect(g, x - s * 1.04, y + s * 0.72, s * 2.08, s * 0.16, GOLD, s * 0.05);
  for (let i = 0; i < 6; i++) { const tx = x - s * 0.8 + i * s * 0.32; poly(g, [[tx - s * 0.13, y + s * 1.1], [tx + s * 0.13, y + s * 1.1], [tx, y + s * 0.82]], '#fffaf0'); if (i !== 3 && i !== 2) poly(g, [[tx - s * 0.11, y + s * 0.86], [tx + s * 0.11, y + s * 0.86], [tx, y + s * 1.04]], '#fff4dc'); }
  for (const k of [-1, 1]) { disc(g, x + k * s * 0.4, y + s * 1.5, s * 0.22, INK, s * 0.17); disc(g, x + k * s * 0.38, y + s * 1.5, s * 0.1, '#ffdf6a', s * 0.12); }
  for (const k of [-1, 0.76]) rect(g, x + k * s, y, s * 0.24, s * 0.74, GOLD);
}
export function cat(g: Ctx, x: number, y: number, h: number, dir: 1 | -1, mood: 'calm' | 'shock' = 'calm'): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  const c = '#2b2142', d = '#3d3060';
  const tail: V2[] = mood === 'shock' ? [[-h * 0.24, h * 0.1], [-h * 0.42, h * 0.4], [-h * 0.36, h * 0.86], [-h * 0.5, h * 1.02]] : [[-h * 0.2, h * 0.08], [-h * 0.5, h * 0.12], [-h * 0.56, h * 0.44], [-h * 0.38, h * 0.52]];
  curvePath(g, tail, false); g.strokeStyle = c; g.lineWidth = h * (mood === 'shock' ? 0.17 : 0.1); g.stroke();
  shape(g, [[-h * 0.3, 0], [-h * 0.3, h * 0.3], [-h * 0.12, h * 0.56], [h * 0.14, h * 0.56], [h * 0.26, h * 0.26], [h * 0.26, 0]], c);
  shape(g, [[-h * 0.24, h * 0.3], [-h * 0.52, h * 0.62], [-h * 0.42, h * 0.36], [-h * 0.5, h * 0.3], [-h * 0.3, h * 0.2]], d);
  rect(g, h * 0.04, 0, h * 0.12, h * 0.24, d, h * 0.05);
  disc(g, h * 0.04, h * 0.7, h * 0.29, c, h * 0.25);
  poly(g, [[-h * 0.24, h * 0.76], [-h * 0.02, h * 0.9], [-h * 0.2, h * 1.08]], c); poly(g, [[h * 0.32, h * 0.76], [h * 0.1, h * 0.9], [h * 0.28, h * 1.08]], c);
  poly(g, [[-h * 0.18, h * 0.84], [-h * 0.07, h * 0.91], [-h * 0.17, h * 1.0]], '#b06a9c'); poly(g, [[h * 0.26, h * 0.84], [h * 0.15, h * 0.91], [h * 0.25, h * 1.0]], '#b06a9c');
  for (const k of [-0.07, 0.17]) { disc(g, h * k, h * 0.7, h * 0.075, '#ffe27a', h * (mood === 'shock' ? 0.095 : 0.075)); disc(g, h * k, h * 0.7, h * (mood === 'shock' ? 0.02 : 0.032), INK, h * (mood === 'shock' ? 0.03 : 0.065)); }
  poly(g, [[h * 0.03, h * 0.61], [h * 0.07, h * 0.61], [h * 0.05, h * 0.58]], '#ff9ac0');
  rect(g, -h * 0.1, h * 0.46, h * 0.3, h * 0.05, MAGENTA, h * 0.02); disc(g, h * 0.08, h * 0.44, h * 0.045, GOLD);
  g.restore();
}

// ── 主人公: 見習い召喚士 ───────────────────────────────────────────────

export interface MageOpt { x: number; y: number; /** 帽子を除いた背 */ h: number; dir?: 1 | -1; mood: 'cast' | 'smug' | 'panic' | 'joy' }
const HAIR = '#e9e6f7', HAIR_D = '#b9b1df', SKIN = '#ffe3cf', CLOAK = '#3b2a6b', CLOAK_D = '#261a49';

export function mage(g: Ctx, o: MageOpt): void {
  const { mood } = o;
  g.save();
  g.translate(o.x, o.y);
  g.scale((o.h / 100) * (o.dir ?? 1), o.h / 100);
  // 以下は背丈 100 の座標。右向き
  const up = mood === 'panic' || mood === 'joy';
  const hy = 68; // 顔の中心
  // うしろ髪（ツインテール）
  for (const s of [-1, 1]) {
    const k = mood === 'panic' ? 1.25 : 1;
    shape(g, [[s * 20, hy + 10], [s * 36, hy + 8 * k], [s * 42, hy - 14], [s * 36 * k, hy - 36], [s * 41 * k, hy - 50 + (k - 1) * 60], [s * 27, hy - 40], [s * 23, hy - 18]], HAIR_D);
    shape(g, [[s * 21, hy + 8], [s * 32, hy + 5], [s * 36, hy - 14], [s * 31, hy - 32], [s * 27, hy - 18]], HAIR);
  }
  // 杖（体のうしろ）
  const staff = mood !== 'panic';
  const sx = mood === 'joy' ? 35 : 33, lean = mood === 'cast' ? 0.12 : 0.03;
  if (staff) {
    g.save(); g.translate(sx, 0); g.rotate(-lean);
    rect(g, -1.5, 0, 3, 104, '#8a5a34', 1); rect(g, -1.5, 0, 1.1, 104, '#b8824e', 0.5);
    for (const y of [18, 74, 98]) rect(g, -2.4, y, 4.8, 2.6, GOLD, 0.8);
    g.strokeStyle = GOLD; g.lineWidth = 3.6; g.beginPath(); g.arc(0, 115, 11, Math.PI * 0.72, Math.PI * 2.28); g.stroke();
    crystal(g, 0, 107, 9, 17, CYAN);
    glow(g, 0, 115, 15, CYAN, 0.55);
    g.restore();
  }
  // マント
  shape(g, up ? [[-12, 48], [-34, 30], [-40, 8], [-26, 11], [-14, 5], [0, 9], [14, 5], [26, 11], [40, 8], [34, 30], [12, 48]] : [[-13, 48], [-27, 26], [-33, 5], [-20, 8], [-8, 3], [8, 7], [20, 3], [30, 7], [26, 26], [13, 48]], CLOAK_D);
  shape(g, [[-11, 46], [-22, 26], [-27, 9], [-12, 9], [0, 8], [12, 9], [24, 9], [20, 26], [11, 46]], '#8e3f78');
  // 足
  for (const s of [-1, 1]) {
    const dx = mood === 'panic' ? 8 : 5;
    line(g, [[s * 4.6, 20], [s * dx, 6]], '#2a2140', 6.4);
    shape(g, [[s * dx - 4.6, 0], [s * dx - 4.4, 7.4], [s * dx + 3.8, 7.6], [s * dx + 5 + 2 * s, 1]], '#5b3a2a');
    rect(g, s * dx - 4.8, 6.4, 9.2, 2.2, GOLD, 0.8);
  }
  // 服
  shape(g, [[-9, 44], [-12, 30], [-21, 17], [-10, 14.6], [0, 13.4], [10, 14.6], [21, 17], [12, 30], [9, 44]], CLOAK);
  clipped(g, () => curvePath(g, [[-9, 44], [-12, 30], [-21, 17], [-10, 14.6], [0, 13.4], [10, 14.6], [21, 17], [12, 30], [9, 44]]), () => {
    poly(g, [[-5, 46], [5, 46], [7, 12], [-7, 12]], '#f4ecff');
    curvePath(g, [[-23, 19.4], [-10, 17.4], [0, 16.2], [10, 17.4], [23, 19.4]], false); g.strokeStyle = GOLD; g.lineWidth = 1.7; g.stroke();
    rect(g, -13, 29, 26, 3.6, '#22173f'); rect(g, -3, 28.4, 6, 4.8, GOLD, 1); rect(g, -1.4, 29.8, 2.8, 2, '#22173f');
  });
  poly(g, [[0, 42], [-8, 46.4], [-8, 38.6]], MAGENTA); poly(g, [[0, 42], [8, 46.4], [8, 38.6]], MAGENTA); disc(g, 0, 42.4, 2, GOLD);
  // 腕
  const arm = (p: readonly V2[]): void => {
    const [a, b] = [p[p.length - 2]!, p[p.length - 1]!];
    curvePath(g, p, false); g.strokeStyle = CLOAK; g.lineWidth = 7.4; g.stroke();
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    line(g, [[b[0] - u[0] * 1.6, b[1] - u[1] * 1.6], b], GOLD, 9);
    disc(g, b[0] + u[0] * 3, b[1] + u[1] * 3, 3.7, SKIN);
  };
  if (mood === 'cast') { arm([[9, 41], [20, 38], [29, 43]]); arm([[-9, 41], [-20, 42], [-30, 50]]); }
  if (mood === 'smug') { arm([[9, 41], [20, 34], [28, 37]]); arm([[-9, 41], [-19, 34], [-12, 27]]); }
  if (mood === 'panic') { arm([[9, 42], [24, 48], [31, 62]]); arm([[-9, 42], [-24, 48], [-31, 62]]); }
  if (mood === 'joy') { arm([[9, 41], [22, 42], [31, 50]]); arm([[-9, 42], [-24, 48], [-30, 64]]); }
  // 頭
  disc(g, 0, hy + 3, 24.5, HAIR_D, 23.5);
  disc(g, 0, hy - 1, 21, SKIN, 19.5);
  for (const s of [-1, 1]) disc(g, s * 13.4, hy - 9.6, 3.9, alpha('#ff7f94', 0.55), 2.3);
  // 目
  const wide = mood === 'panic';
  for (const s of [-1, 1]) {
    const ex = s * 9 + 1, ey = hy - 3;
    if (mood === 'joy') {
      g.strokeStyle = '#3a2350'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey - 2.6, 4.6, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke();
      continue;
    }
    disc(g, ex, ey, wide ? 5.6 : 4.9, '#ffffff', wide ? 7 : 6.4);
    const iris = wide ? 2.5 : 4.3;
    disc(g, ex + 0.3, ey - (wide ? 0 : 0.5), iris, vgrad(g, ey - 6, ey + 6, [0, '#7ff4ff'], [0.55, '#2f8fd0'], [1, '#27306f']), wide ? 3 : 5.8);
    disc(g, ex + 0.3, ey, iris * 0.42, '#1a1438', iris * 0.62);
    disc(g, ex - 1.2, ey + (wide ? 1.2 : 2.6), wide ? 0.8 : 1.6, '#ffffff'); disc(g, ex + 1.9, ey - (wide ? 1 : 2.8), wide ? 0.4 : 0.8, '#ffffff');
    curvePath(g, [[ex - s * 4.7, ey + 3.2], [ex - s * 2, ey + 6.5], [ex + s * 2.4, ey + 6.7], [ex + s * 5.2, ey + 3.4], [ex + s * 6.8, ey + 3.2]], false);
    g.strokeStyle = '#33204a'; g.lineWidth = wide ? 1.5 : 2.1; g.lineCap = 'round'; g.stroke();
  }
  // 口
  const my = hy - 13.4;
  if (mood === 'cast') shape(g, [[-2.6, my + 1.6], [1, my + 2.2], [4.4, my + 1.6], [2.6, my - 2.6], [-1, my - 2.6]], '#b1405a');
  if (mood === 'smug') { curvePath(g, [[-3, my], [0.6, my - 1.2], [5.6, my + 1.6]], false); g.strokeStyle = '#a03c58'; g.lineWidth = 1.2; g.stroke(); }
  if (mood === 'panic') { shape(g, [[-5.4, my + 1.8], [-1.6, my + 2.8], [1.8, my + 1.6], [6.4, my + 2.4], [5.4, my - 3], [1, my - 2], [-4, my - 3.4]], '#b1405a'); shape(g, [[-1, my - 1.4], [3, my - 0.8], [3, my - 2.4], [0, my - 2.6]], '#ff90a5'); }
  if (mood === 'joy') { shape(g, [[-4.6, my + 2.4], [1, my + 2.8], [6.6, my + 2.4], [3.8, my - 3.4], [-1.8, my - 3.4]], '#b1405a'); disc(g, 1, my - 2, 2.2, '#ff90a5', 1.2); }
  if (mood === 'panic') for (const [x, y] of [[-22, hy + 2], [24, hy - 3]] as const) shape(g, [[x, y + 4.6], [x + 1.7, y], [x, y - 1.7], [x - 1.7, y]], '#8fe6ff');
  // 前髪
  shape(g, [[-23, hy + 6], [-24, hy - 8], [-21.6, hy - 17], [-18.6, hy - 6], [-16, hy + 2]], HAIR); shape(g, [[23, hy + 6], [24, hy - 8], [21.6, hy - 17], [18.6, hy - 6], [16, hy + 2]], HAIR);
  poly(g, [[-23.5, hy + 4], [-19.4, hy + 1.6], [-15.8, hy + 7], [-10.8, hy + 4.4], [-6.6, hy + 9.4], [-0.6, hy + 1.6], [3.2, hy + 9.4], [10.4, hy + 4.8], [13.4, hy + 8], [19.8, hy + 1.8], [23.5, hy + 4], [20, hy + 19], [0, hy + 25], [-20, hy + 19]], HAIR);
  for (const [a, b] of [[-15.8, -9], [-6.6, -3], [3.2, 2], [13.4, 8]] as const) line(g, [[a, hy + 8], [b, hy + 16]], alpha(HAIR_D, 0.9), 1);
  // 眉は前髪に透けて見える
  for (const s of [-1, 1]) {
    const bx = s * 9 + 1, by = hy + (wide ? 9.6 : 7.4), [i, u] = { cast: [0, 0.8], smug: [-1.2, s > 0 ? 2.2 : 0.4], panic: [2.2, -1.6], joy: [1, 0.6] }[mood] as [number, number];
    curvePath(g, [[bx - s * 4.2, by + i], [bx, by + 1.2], [bx + s * 4.6, by + u - 0.6]], false); g.strokeStyle = '#8073b8'; g.lineWidth = 1.2; g.stroke();
  }
  // 帽子
  const jump = mood === 'panic' ? 9 : 0;
  g.save(); g.translate(0, hy + 14 + jump); g.rotate(mood === 'panic' ? 0.14 : 0.07);
  shape(g, [[-19, 3], [-13, 20], [-6, 34], [-14, 47], [4, 41], [12, 24], [19, 3]], CLOAK);
  g.save(); g.globalCompositeOperation = 'source-atop'; shape(g, [[6, 3], [6, 24], [0, 40], [12, 26], [20, 3]], alpha(INK, 0.28)); g.restore();
  poly(g, [[-20, 2], [20, 2], [17.4, 9.6], [-17.4, 9.6]], GOLD); poly(g, [[-20, 2], [20, 2], [19.3, 4], [-19.3, 4]], darker(GOLD, 0.25));
  disc(g, 0, 1, 34, CLOAK_D, 6.4); disc(g, 0, 2.4, 32.6, CLOAK, 5.2);
  poly(g, Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * TAU + Math.PI / 2, q = i % 2 ? 2.4 : 5.4; return [9 + Math.cos(a) * q, 8.6 + Math.sin(a) * q]; }), GOLD_HI);
  disc(g, -14, 47, 3, GOLD);
  g.restore();
  g.restore();
}

/** 石の床。敷石の目地と、ところどころの光の粒 */
export function slabs(g: Ctx, seed: number, W: number, H: number, tones: readonly string[], joint: string): void {
  const r = rng(seed);
  rect(g, -W, 0, 2 * W, H, joint);
  for (let j = 0; j * 15 < H; j++) for (let i = -1; i < 18; i++) {
    const x = -W + i * 25 + (j % 2 ? 12.5 : 0), y = j * 15;
    rect(g, x + 0.5, y + 0.5, 24, 14, pick(r, tones), 1.4);
    if (r() < 0.3) { const a = x + range(r, 3, 20); line(g, [[a, y + range(r, 1, 6)], [a + range(r, -3, 3), y + range(r, 6, 10)], [a + range(r, -5, 5), y + 13]], alpha(joint, 0.7), 0.5); }
  }
}
export { clipped, polyPath };
