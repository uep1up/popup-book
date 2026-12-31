/** 「星呼びの書」の風景: 遺跡の輪・岩の柱・草原・雲海・星見盤・立て札・しるし・札 */
import { MIN, type Rng, clipped, pick, range, rect, rgrad, rng, text } from '../../art/brush.ts';
import type { Ctx } from '../../art/sheet.ts';
import { type P, alpha, both, cel, darker, disc, lighter, star, stroke, trace, twinkle, vgrad } from './chibi.ts';
import { LIGHTS, ROSTER, SIGNS, type Rarity, type Sign, type UnitId } from './roster.ts';
import { UNITS } from './units.ts';

export { MIN };
export const TAU = Math.PI * 2;
export const GOLD = '#e8bf62', GOLD_D = '#a8752c', GOLD_H = '#fff1be', IVORY = '#fbf3de', INK = '#2a3350', NIGHT = '#1b2750';
const STONE = { base: '#cfd3cf', dark: '#98a4ad', hi: '#eef0e6', ink: '#5a6678' }, DUSK = { base: '#8f8fb4', dark: '#66668f', hi: '#c4bfd8', ink: '#3b3b62' };
export type Tone = 'day' | 'dusk';
const stoneOf = (t: Tone): typeof STONE => (t === 'day' ? STONE : DUSK);

export const at = (g: Ctx, x: number, y: number, k: number, f: () => void, rot = 0): void => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); f(); g.restore(); };
export const unit = (g: Ctx, id: UnitId, x: number, y: number, k: number, face: 1 | -1 = 1): void => { g.save(); g.translate(x, y); g.scale(k * face, k); UNITS[id](g); g.restore(); };
const arcPts = (x: number, y: number, r: number, a0: number, a1: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i): P => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
export const circle = (g: Ctx, x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
export function ring(g: Ctx, x: number, y: number, r: number, w: number, c: string): void { g.lineWidth = w; g.strokeStyle = c; circle(g, x, y, r); g.stroke(); }

// ── しるし・星 ─────────────────────────────────────────────────────────

/** ガラス玉に入ったしるし。形はこの本だけのもの */
export function emblem(g: Ctx, x: number, y: number, r: number, s: Sign): void {
  const c = SIGNS[s], w = '#ffffff';
  disc(g, x, y, r, GOLD_D); disc(g, x, y, r * 0.95, GOLD); disc(g, x, y, r * 0.8, darker(c, 0.45));
  disc(g, x, y, r * 0.74, vgrad(g, y - r * 0.74, y + r * 0.74, [0, lighter(c, 0.35)], [0.5, c], [1, darker(c, 0.25)]));
  at(g, x, y, r * 0.5, () => {
    if (s === '灯') { cel(g, [[0, 1.05, 1], [-0.7, 0.1], [-0.42, -0.8], [0.42, -0.8], [0.7, 0.1]], w); cel(g, [[0, 0.36, 1], [-0.3, -0.24], [0, -0.66], [0.3, -0.24]], c); }
    if (s === '夢') { cel(g, [[0.42, 0.94, 1], [-0.72, 0.46], [-0.72, -0.5], [0.42, -0.94, 1], [-0.18, -0.4], [-0.18, 0.4]], w); star(g, 0.5, 0, 0.36, w, { n: 4, k: 0.34 }); }
    if (s === '刻') { cel(g, [[-0.66, 0.9, 1], [0.66, 0.9, 1], [0.1, 0, 1], [0.66, -0.9, 1], [-0.66, -0.9, 1], [-0.1, 0, 1]], w); disc(g, 0, -0.54, 0.2, c); }
    if (s === '葉') { cel(g, [[0, 1.02, 1], [-0.74, 0.1], [-0.3, -0.7], [0, -0.6, 1], [0.3, -0.7], [0.74, 0.1]], w); stroke(g, [[0, 0.6], [0, -1]], c, 0.15); stroke(g, [[-0.36, 0.2], [0, -0.14]], c, 0.12); stroke(g, [[0.36, 0.2], [0, -0.14]], c, 0.12); }
    if (s === '鋼') { cel(g, Array.from({ length: 6 }, (_, i): P => [Math.cos((i / 6) * TAU) * 0.94, Math.sin((i / 6) * TAU) * 0.94, 1]), w); disc(g, 0, 0, 0.44, c); }
    if (s === '泡') { disc(g, -0.22, -0.18, 0.62, w); disc(g, -0.22, -0.18, 0.4, c); disc(g, 0.54, 0.46, 0.36, w); disc(g, 0.54, 0.46, 0.18, c); disc(g, 0.62, -0.5, 0.16, w); }
    if (s === '野') { stroke(g, [[0, -0.9], [0, 0]], w, 0.2); cel(g, [[0, -0.1, 1], [-0.84, 0.1], [-0.8, 0.76, 1], [-0.14, 0.5]], w); cel(g, [[0, 0.1, 1], [0.84, 0.24], [0.84, 0.9, 1], [0.16, 0.7]], w); }
  });
  disc(g, x - r * 0.26, y + r * 0.42, r * 0.26, alpha('#ffffff', 0.55), r * 0.13, 0.5);
}
export function starRow(g: Ctx, x: number, y: number, n: number, r: number): void {
  for (let i = 0; i < n; i++) star(g, x + (i - (n - 1) / 2) * r * 2.15, y, r, '#ffcf4d', { ink: '#8a5514', w: r * 0.24 });
}
/** 星を散らす */
export function starfield(g: Ctx, r: Rng, n: number, x0: number, y0: number, x1: number, y1: number, max = 0.9): void {
  for (let i = 0; i < n; i++) { const x = range(r, x0, x1), y = range(r, y0, y1), q = range(r, 0.16, max) * (r() < 0.12 ? 1.5 : 1); if (q > max * 0.92) twinkle(g, x, y, q * 3, '#ffffff'); else disc(g, x, y, q, pick(r, ['#ffffff', '#cfe4ff', '#ffeebc'])); }
}
/** 8方位の星。遺跡の中心にある印 */
export function compass(g: Ctx, x: number, y: number, r: number, a: string, b: string, ink: string, w = 0.6): void {
  for (const [rot, k] of [[Math.PI / 4, 0.62], [0, 1]] as const) for (let i = 0; i < 4; i++) {
    const t = rot + (i / 4) * TAU, c = Math.cos(t), s = Math.sin(t), q = (l: number, v: number): P => [x + (c * l - s * v) * r * k, y + (s * l + c * v) * r * k, 1];
    cel(g, [q(1, 0), q(0.2, 0.2), q(0, 0)], a, { ink, w }); cel(g, [q(1, 0), q(0.2, -0.2), q(0, 0)], b, { ink, w });
  }
}

// ── 遺跡 ───────────────────────────────────────────────────────────────

/** 石を積んだ大きな輪。gone: 崩れて無くなったところ（0–1 の角度の区間） */
export function stoneRing(g: Ctx, x: number, y: number, R: number, r: number, t: Tone, seed: number, gone: readonly (readonly [number, number])[] = []): void {
  const c = stoneOf(t), q = rng(seed), n = 30;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    if (gone.some(([a, b]) => u > a && u < b)) { q(); q(); continue; }
    const a0 = (i / n) * TAU + 0.008, a1 = ((i + 1) / n) * TAU - 0.008, Q = R + range(q, -1.2, 1.6), tone = pick(q, [c.base, lighter(c.base, 0.14), darker(c.base, 0.07)]);
    cel(g, [...arcPts(x, y, Q, a0, a1, 2).map(([px, py]): P => [px, py, 1]), ...arcPts(x, y, r, a1, a0, 2).map(([px, py]): P => [px, py, 1])], tone, { ink: c.ink, w: 0.7, inside: () => { g.lineWidth = (Q - r) * 0.34; g.strokeStyle = alpha(c.dark, 0.75); g.beginPath(); g.arc(x, y, r + (Q - r) * 0.14, a0, a1); g.stroke(); g.lineWidth = 1; g.strokeStyle = c.hi; g.beginPath(); g.arc(x, y, Q - 1, a0, a1); g.stroke(); } });
    // 刻まれた文様: ひとつおきに、星と山形
    const m = (a0 + a1) / 2, d = (Q + r) / 2;
    if (i % 3 === 0) star(g, x + Math.cos(m) * d, y + Math.sin(m) * d, (Q - r) * 0.26, t === 'day' ? '#7fb8c8' : '#7fe0e8', { n: 4, k: 0.4 });
    else stroke(g, [[x + Math.cos(m - 0.05) * d, y + Math.sin(m - 0.05) * d, 1], [x + Math.cos(m) * (d + 1.8), y + Math.sin(m) * (d + 1.8), 1], [x + Math.cos(m + 0.05) * d, y + Math.sin(m + 0.05) * d, 1]], alpha(c.ink, 0.5), 0.7);
  }
}
/** 星見盤: 何本もの金の輪と、8方位の星 */
export function astrolabe(g: Ctx, x: number, y: number, R: number): void {
  disc(g, x, y, R, NIGHT);
  clipped(g, () => circle(g, x, y, R), () => { disc(g, x, y, R, rgrad(g, x, y, R, [0, '#4a6fb8'], [0.5, '#2f4688'], [1, NIGHT])); starfield(g, rng(77), 70, x - R, y - R, x + R, y + R, 0.7); });
  for (const [q, w] of [[1, 3], [0.8, 1.2], [0.52, 1.8]] as const) { ring(g, x, y, R * q, w + 0.9, GOLD_D); ring(g, x, y, R * q, w, GOLD); }
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 0.045 : 0.1; stroke(g, [[x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95], [x + Math.cos(a) * R * (0.95 - l), y + Math.sin(a) * R * (0.95 - l)]], GOLD, i % 6 ? 0.4 : 0.9); }
  // 傾いた輪と、めぐる星
  for (const [rot, k] of [[0.5, 0.34], [-0.6, 0.5]] as const) { g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, k); ring(g, 0, 0, R * 0.72, 2, GOLD_D); ring(g, 0, 0, R * 0.72, 1.2, GOLD_H); g.restore(); }
  for (const [a, d, c] of [[0.5, 0.72, '#ffb45a'], [2.7, 0.62, '#8fe0ff'], [4.2, 0.8, '#d9a8ff']] as const) { disc(g, x + Math.cos(a) * R * d, y + Math.sin(a) * R * d, R * 0.058, GOLD_D); disc(g, x + Math.cos(a) * R * d, y + Math.sin(a) * R * d, R * 0.044, c); }
  compass(g, x, y, R * 0.46, GOLD_H, GOLD, GOLD_D);
  disc(g, x, y, R * 0.09, GOLD_D); disc(g, x, y, R * 0.07, '#bff4ff');
}
/** 折れた柱 */
export function column(g: Ctx, x: number, y: number, w: number, h: number, t: Tone, broken = true): void {
  const c = stoneOf(t);
  cel(g, [[x - w * 0.5, y, 1], [x + w * 0.5, y, 1], [x + w * 0.44, y + h, 1], ...(broken ? [[x + w * 0.2, y + h - w * 0.26, 1], [x, y + h + w * 0.16, 1], [x - w * 0.24, y + h - w * 0.2, 1]] as P[] : []), [x - w * 0.44, y + h - (broken ? w * 0.05 : 0), 1]], c.base, { ink: c.ink, w: 0.7, inside: () => { rect(g, x + w * 0.12, y, w * 0.5, h + w, alpha(c.dark, 0.85)); for (const k of [-0.24, 0.02, 0.27]) stroke(g, [[x + k * w, y + w * 0.4], [x + k * w, y + h - w * 0.4]], alpha(c.ink, 0.4), 0.6); } });
  cel(g, [[x - w * 0.68, y, 1], [x + w * 0.68, y, 1], [x + w * 0.62, y + w * 0.34, 1], [x - w * 0.62, y + w * 0.34, 1]], c.hi, { ink: c.ink, w: 0.7 });
  if (!broken) cel(g, [[x - w * 0.6, y + h, 1], [x + w * 0.6, y + h, 1], [x + w * 0.74, y + h + w * 0.36, 1], [x - w * 0.74, y + h + w * 0.36, 1]], c.hi, { ink: c.ink, w: 0.7 });
}
/** しるしの刻まれた立石 */
export function menhir(g: Ctx, x: number, y: number, w: number, h: number, t: Tone, sign: Sign, tilt = 0): void {
  const c = stoneOf(t);
  at(g, x, y, 1, () => {
    cel(g, [[-w * 0.5, 0, 1], [w * 0.5, 0, 1], [w * 0.46, h * 0.6], [w * 0.3, h * 0.92], [-w * 0.06, h, 1], [-w * 0.38, h * 0.86], [-w * 0.52, h * 0.5]], c.base, { ink: c.ink, w: 0.8, inside: () => { cel(g, [[w * 0.14, h * 1.1, 1], [w, h, 1], [w, 0, 1], [w * 0.24, 0, 1], [w * 0.1, h * 0.5]], c.dark); cel(g, [[-w, h * 0.12], [0, h * 0.16], [w, h * 0.08], [w, -2, 1], [-w, -2, 1]], alpha('#7ba36a', 0.8)); stroke(g, [[-w * 0.4, h * 0.3], [-w * 0.1, h * 0.36], [w * 0.06, h * 0.28]], alpha(c.ink, 0.5), 0.6); } });
    disc(g, -w * 0.03, h * 0.62, w * 0.29, alpha(c.ink, 0.5)); emblem(g, -w * 0.03, h * 0.62, w * 0.26, sign);
  }, tilt);
}

// ── 自然 ───────────────────────────────────────────────────────────────

/** 切り立った岩の柱。上は草地 */
export function crag(g: Ctx, seed: number, x: number, w: number, h: number, t: Tone): void {
  const r = rng(seed), c = t === 'day' ? { a: '#b9b2a4', d: '#8a8894', i: '#5c5f70' } : { a: '#7d7aa4', d: '#5a587f', i: '#39385c' };
  const L: P[] = [], R: P[] = [];
  for (let i = 0; i <= 6; i++) { const u = i / 6, k = 0.5 * w * (1.06 - 0.34 * Math.sin(u * 2.4) + 0.06 * u); L.push([x - k + range(r, -1.6, 1.6), h * u, 1]); R.push([x + k + range(r, -1.6, 1.6), h * u, 1]); }
  cel(g, [...L, ...R.reverse()], c.a, { ink: c.i, w: 0.8, inside: () => {
    cel(g, [[x + w * 0.1, h + 4, 1], [x + w, h + 4, 1], [x + w, -2, 1], [x + w * 0.02, -2, 1], [x + w * 0.16, h * 0.4, 1], [x - w * 0.02, h * 0.66, 1]], c.d);
    for (let i = 0; i < 9; i++) { const px = x + range(r, -0.5, 0.4) * w, py = range(r, 0.05, 0.9) * h; stroke(g, [[px, py, 1], [px + range(r, 1, 4), py - range(r, 5, 14), 1], [px + range(r, -1, 3), py - range(r, 15, 24), 1]], alpha(c.i, 0.4), 0.7); }
  } });
  turf(g, seed + 1, x - w * 0.62, x + w * 0.62, h - 2, 6, t);
}
const GREENS = { day: { a: '#8fc46a', d: '#5d9a58', h: '#cbe588', i: '#3f6e48' }, dusk: { a: '#5f8a86', d: '#40656f', h: '#93b99a', i: '#2a4552' } };
/** 草のふち。岩や丘の上にかぶせる */
export function turf(g: Ctx, seed: number, x0: number, x1: number, y: number, h: number, t: Tone): void {
  const r = rng(seed), c = GREENS[t], n = Math.max(3, Math.round((x1 - x0) / 5)), top: P[] = [], low: P[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, x = x0 + (x1 - x0) * u, e = Math.sin(Math.PI * u) ** 0.5; top.push([x, y + h * 0.75 * e + range(r, -0.4, 0.8)]); low.push([x + range(r, -1, 1), y - range(r, 0.6, h * 0.8) * (0.4 + e), 1]); }
  cel(g, [...top, ...low.reverse()], c.a, { ink: c.i, w: 0.8, inside: () => { cel(g, [...top.map(([x, q]): P => [x, q - h * 0.55]), [x1, y - h * 2, 1], [x0, y - h * 2, 1]], c.d); } });
  for (let i = 0; i < (x1 - x0) / 5; i++) { const u = r(), x = x0 + (x1 - x0) * u, b = y + h * 0.62 * Math.sin(Math.PI * u) ** 0.5; blade(g, r, x, b, range(r, 2, 5), pick(r, [c.a, c.h, c.d])); }
}
export function blade(g: Ctx, r: Rng, x: number, y: number, h: number, c: string): void {
  const s = range(r, -0.5, 0.7) * h;
  cel(g, [[x - h * 0.1, y, 1], [x + s * 0.3, y + h * 0.6], [x + s, y + h, 1], [x + s * 0.4 + h * 0.1, y + h * 0.5], [x + h * 0.12, y, 1]], c);
}
/** 5弁の青い野花 */
export function wildflower(g: Ctx, x: number, y: number, s: number, c: string): void {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; disc(g, x + Math.cos(a) * s * 0.56, y + Math.sin(a) * s * 0.56, s * 0.5, c, s * 0.34, a); }
  disc(g, x, y, s * 0.26, '#fff2a8');
}
/** 丘。top(x) が稜線の高さ */
export function hill(g: Ctx, seed: number, x0: number, x1: number, top: (x: number) => number, t: Tone, o: { flowers?: number; tint?: string } = {}): void {
  const r = rng(seed), c = GREENS[t], pts: P[] = [], a = o.tint ?? c.a;
  for (let i = 0; i <= 24; i++) { const x = x0 + ((x1 - x0) * i) / 24; pts.push([x, top(x)]); }
  const max = Math.max(...pts.map((p) => p[1]));
  cel(g, [...pts, [x1, 0, 1], [x0, 0, 1]], vgrad(g, 0, max, [0, c.d], [0.55, a], [1, lighter(a, 0.25)]), { ink: c.i, w: 0.8, inside: () => {
    for (let i = 0; i < 7; i++) { const y = range(r, 0.1, 0.7) * max, x = range(r, x0, x1), w = range(r, 16, 40); cel(g, [[x - w, y], [x, y + 3], [x + w, y - 1], [x, y - 2]], alpha(i % 2 ? c.h : c.d, 0.45)); }
    for (let i = 0; i < (x1 - x0) * 0.5; i++) { const x = range(r, x0, x1), y = r() * top(x) * 0.95; blade(g, r, x, y, range(r, 1.6, 3.6), alpha(pick(r, [c.h, c.d]), 0.75)); }
    for (let i = 0; i < (o.flowers ?? 0); i++) { const x = range(r, x0 + 4, x1 - 4); wildflower(g, x, range(r, 0.15, 0.9) * top(x), range(r, 1.4, 2.4), pick(r, ['#ffffff', '#9fd0ff', '#ffd9ef', '#fff0a8'])); }
  } });
  for (let x = x0 + 1; x < x1; x += range(r, 1.2, 3)) blade(g, r, x, top(x) - 0.6, range(r, 2.4, 5.6), pick(r, [a, c.h, c.d]));
}
/** 風になびく大きな木 */
export function windTree(g: Ctx, seed: number, x: number, y: number, h: number, dir: 1 | -1, tones: readonly [string, string, string, string], trunk = '#8a6a5a'): void {
  g.save(); g.translate(x, y); g.scale(dir * h / 60, h / 60);
  cel(g, [[-4.6, 0, 1], [-2.4, 9], [-1.6, 20], [2, 32], [8, 40, 1], [6, 30], [9, 33, 1], [4.6, 24], [2.8, 14], [3.4, 6], [6, 0, 1]], trunk, { ink: tones[3], w: 0.9, inside: () => cel(g, [[2, 0, 1], [1, 14], [4, 30], [12, 40, 1], [12, 0, 1]], alpha('#3f2f48', 0.35)) });
  const r = rng(seed), lobes = [[-12, 34, 9], [-6, 44, 11], [6, 50, 12.5], [20, 46, 11.5], [32, 40, 8.5], [18, 35, 9.5], [4, 36, 10], [40, 36, 4.6]] as const;
  const puff = (d: number, c: string, dx = 0, dy = 0): void => { g.fillStyle = c; g.beginPath(); for (const [a, b, q] of lobes) { g.moveTo(a + dx + q + d, b + dy); g.ellipse(a + dx, b + dy, Math.max(0.1, q + d), Math.max(0.1, (q + d) * 0.72), 0, 0, TAU); } g.fill(); };
  puff(0.9, tones[3]); puff(0, tones[1]);
  g.save(); g.beginPath(); for (const [a, b, q] of lobes) { g.moveTo(a + q, b); g.ellipse(a, b, q, q * 0.72, 0, 0, TAU); } g.clip();
  puff(-1.6, tones[0], -1, 3);
  for (let i = 0; i < 46; i++) { const l = lobes[Math.floor(r() * 7)]!; cel(g, [[l[0] + range(r, -1, 1) * l[2] - 2.4, l[1] + range(r, -0.5, 0.8) * l[2] * 0.7, 1]].flatMap(([a, b]): P[] => [[a!, b!, 1], [a! + 2.2, b! + 1.3], [a! + 5, b! + 0.2, 1], [a! + 2.2, b! - 0.5]]), i % 3 ? tones[2] : tones[1]); }
  g.restore(); g.restore();
}
/** 湧きあがる雲。下は平らで、台紙に貼れる */
export function cloudBank(g: Ctx, seed: number, x0: number, x1: number, top: (x: number) => number, c: { a: string; d: string; i: string; h?: string }): void {
  const r = rng(seed), lobes: [number, number, number][] = [];
  for (let x = x0 + 4; x < x1 - 2; x += range(r, 7, 13)) { const q = range(r, 7, 12); lobes.push([x, Math.max(0, top(x) - q), q]); }
  const path = (d: number, dy = 0): void => { g.beginPath(); for (const [x, y, q] of lobes) { g.moveTo(x + q + d, y + dy); g.arc(x, y + dy, Math.max(0.1, q + d), 0, TAU); g.rect(x - q * 0.9 - d, -0.1, q * 1.8 + 2 * d, Math.max(0, y + dy) + 0.1); } };
  g.save(); g.beginPath(); g.rect(x0 - 20, 0, x1 - x0 + 40, 400); g.clip();
  path(0.45); g.fillStyle = c.i; g.fill();
  path(-0.35); g.fillStyle = c.a; g.fill(); g.clip();
  for (const [x, y, q] of lobes) { disc(g, x + q * 0.24, y - q * 0.5, q * 0.95, c.d); disc(g, x - q * 0.1, y + q * 0.06, q * 0.82, c.a); if (c.h) disc(g, x - q * 0.3, y + q * 0.44, q * 0.34, c.h, q * 0.2, 0.5); }
  g.restore();
}

// ── 人のつくったもの ───────────────────────────────────────────────────

/** 木の立て札 */
export function board(g: Ctx, x: number, y: number, w: number, h: number, draw: (g: Ctx) => void, tilt = 0): void {
  for (const s of [-0.3, 0.3]) rect(g, x + s * w - 1.7, 0, 3.4, y + 6, '#7a5634', 0.8);
  at(g, x, y + h / 2, 1, () => {
    cel(g, [[-w / 2, -h / 2 + 1, 1], [-w / 2 + 2, 0, 1], [-w / 2 - 0.6, h / 2, 1], [0, h / 2 + 0.8], [w / 2 + 0.6, h / 2 - 0.6, 1], [w / 2 - 1.4, 1, 1], [w / 2, -h / 2, 1], [0, -h / 2 - 0.6]], '#e9cf9f', { ink: '#5e3f22', w: 0.9, inside: () => { for (const k of [-0.22, 0.14]) stroke(g, [[-w / 2, h * k], [0, h * k + 0.8], [w / 2, h * k]], alpha('#b98d58', 0.6), 0.6); rect(g, -w, -h / 2 - 1, 2 * w, 2.4, alpha('#b98d58', 0.55)); } });
    for (const s of [-1, 1]) disc(g, s * (w / 2 - 3), h / 2 - 2.6, 0.8, '#6b5a4a');
    draw(g);
  }, tilt);
}
export function campfire(g: Ctx, x: number, y: number, s: number): void {
  at(g, x, y, s / 10, () => {
    for (const a of [0.42, -0.42]) { g.save(); g.translate(0, 2); g.rotate(a); cel(g, [[-8, -1.4, 1], [8, -1.4, 1], [8, 1.4, 1], [-8, 1.4, 1]], '#8a5c38', { ink: '#472c18' }); disc(g, 8, 0, 1.4, '#d9b080'); g.restore(); }
    for (const [k, c] of [[1, '#ff7a34'], [0.72, '#ffb13c'], [0.42, '#fff3b4']] as const) cel(g, [[-5.6 * k, 3], [-6 * k, 8 * k + 2], [-2.6 * k, 9 * k + 2.4, 1], [-2.6 * k, 14 * k + 2], [1.2 * k, 19 * k + 2, 1], [3 * k, 12 * k + 2], [6 * k, 11 * k + 2, 1], [6 * k, 5.6 * k + 1], [4 * k, 2]], c, k === 1 ? { ink: '#b63a18', w: 0.8 } : {});
    for (const [sx, r] of [[-9, 2.6], [-4.6, 2.2], [0, 2.4], [4.8, 2.3], [9, 2.7]] as const) { disc(g, sx, 0.6, r + 0.4, '#4c5566', (r + 0.4) * 0.72); disc(g, sx, 0.7, r - 0.3, '#a9b2bd', (r - 0.3) * 0.72); }
  });
}
/** つる草と星の角飾りがついた、金の額縁。R は外形 */
export function frame(g: Ctx, [x0, y0, x1, y1]: readonly [number, number, number, number], c: { a: string; d: string; h: string }, w: number, k: number): void {
  const box = (d: number, r: number): void => { g.beginPath(); g.roundRect(x0 + d, y0 + d, x1 - x0 - 2 * d, y1 - y0 - 2 * d, Math.max(0.1, r)); };
  for (const [d, lw, col] of [[w / 2, w + 0.8, c.d], [w / 2, w, c.a], [w * 0.36, w * 0.24, c.h], [w * 1.7, 0.5, c.a]] as const) { box(d, k); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); }
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
    g.save(); g.translate(x + sx * w * 0.6, y + sy * w * 0.6); g.scale(sx * k, sy * k);
    cel(g, [[-0.1, -0.1, 1], [2.2, 0.1], [2.8, 0.7, 1], [1.7, 0.7], [1.1, 1.1], [0.7, 1.7], [0.7, 2.8, 1], [0.1, 2.2]], c.a, { ink: c.d, w: 0.6 / k });
    g.restore();
    star(g, x + sx * (w * 0.6 + k * 0.62), y + sy * (w * 0.6 + k * 0.62), k * 0.55, c.h, { n: 4, k: 0.4, ink: c.d, w: 0.4 });
  }
}
/** 名札: しるし・★・名前 */
export function nameplate(g: Ctx, id: UnitId, x: number, y: number, w: number, h: number): void {
  const u = ROSTER.find((q) => q.id === id)!, l = LIGHTS[u.star];
  g.save(); g.translate(x, y);
  // 裏の飾り帯
  for (const s of [-1, 1]) cel(g, [[s * (w / 2 - 8), h * 0.74, 1], [s * (w / 2 + 9), h * 0.7, 1], [s * (w / 2 + 4.6), h * 0.42, 1], [s * (w / 2 + 9), h * 0.1, 1], [s * (w / 2 - 8), h * 0.06, 1]], l, { ink: darker(l, 0.6), w: 0.8 });
  cel(g, both([[0, h], [w * 0.3, h], [w / 2, h, 1], [w / 2 - 2.2, h * 0.5], [w / 2, 0, 1], [0, 0, 1]]), IVORY, { ink: '#6a4c22', w: 0.9, inside: () => { rect(g, -w, 0, 2 * w, h * 0.16, '#ead9b0'); } });
  for (const q of [1.8, 2.8]) { g.beginPath(); g.roundRect(-w / 2 + q + 1.4, q, w - 2 * q - 2.8, h - 2 * q, 1.6); g.lineWidth = q < 2 ? 0.7 : 0.3; g.strokeStyle = GOLD_D; g.stroke(); }
  emblem(g, -w / 2 + h * 0.54, h * 0.5, h * 0.33, u.sign);
  starRow(g, h * 0.3, h * 0.77, u.star, h * 0.1);
  const n = `${u.title} ${u.name}`, size = Math.min(h * 0.33, (w - h * 1.25) / [...n].length);
  text(g, n, h * 0.3, h * 0.38, { size, color: INK, font: MIN, weight: 800 });
  g.restore();
}

// ── 札 ─────────────────────────────────────────────────────────────────

export const CARD = [-26, 0, 26, 80] as const;
const FRAMES: Record<Rarity, { a: string; d: string; h: string; sky: [string, string, string] }> = {
  5: { a: '#f0bf55', d: '#8f5a18', h: '#fff6cc', sky: ['#fff0b8', '#f2b04a', '#a85a2c'] },
  4: { a: '#b993f2', d: '#54388c', h: '#f4e6ff', sky: ['#f0dcff', '#a77de0', '#4f3a96'] },
  3: { a: '#8fbce8', d: '#355c8c', h: '#eaf6ff', sky: ['#e2f3ff', '#7fb2e2', '#34588f'] },
};
/** 札の中での立ち位置: 倍率・x・y */
const POSE: Partial<Record<UnitId, readonly [number, number, number]>> = { akane: [0.62, 1, 5], nemuri: [0.6, 1, 7], second: [0.6, 0, 5], koyomi: [0.62, 0, 5], nut: [0.62, 0, 6], ramune: [0.6, 0, 5], villager: [0.6, 1, 8], stone: [0.56, 0, 14], shiitake: [0.54, 0, 11] };
export function cardFront(g: Ctx, id: UnitId): void {
  const u = ROSTER.find((q) => q.id === id)!, f = FRAMES[u.star], [k, x, y] = POSE[id]!;
  rect(g, -26, 0, 52, 80, f.sky[2]);
  clipped(g, () => { g.beginPath(); g.roundRect(-25, 1, 50, 78, 3); }, () => {
    rect(g, -26, 0, 52, 80, vgrad(g, 0, 80, [0, f.sky[2]], [0.45, f.sky[1]], [1, darker(f.sky[2], 0.3)]));
    disc(g, 0, 44, 42, rgrad(g, 0, 44, 42, [0, alpha(f.sky[0], 0.95)], [0.4, alpha(f.sky[0], 0.4)], [1, alpha(f.sky[0], 0)]));
    // 放射する光と、その人の星座
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; cel(g, [[0, 44, 1], [Math.cos(a) * 60, 44 + Math.sin(a) * 60, 1], [Math.cos(a + 0.13) * 60, 44 + Math.sin(a + 0.13) * 60, 1]], alpha(f.sky[0], 0.2)); }
    starfield(g, rng(40 + u.name.length * 7), 40, -26, 20, 26, 80, 0.55);
    const s = u.stars.map(([a, b]): P => [a * 20, 58 + b * 17]);
    for (const [a, b] of u.links) stroke(g, [s[a]!, s[b]!], alpha('#ffffff', 0.6), 0.4);
    for (const p of s) twinkle(g, p[0], p[1], 1.9);
    unit(g, id, x, y, k);
    rect(g, -26, 0, 52, 17, vgrad(g, 0, 17, [0, alpha(darker(f.sky[2], 0.55), 0.95)], [0.72, alpha(darker(f.sky[2], 0.55), 0.8)], [1, alpha(darker(f.sky[2], 0.55), 0)]));
  });
  frame(g, [0.2 - 26, 0.2, 25.8, 79.8], f, 1.9, 3.4);
  text(g, u.name, 0, 6.6, { size: Math.min(6, 38 / [...u.name].length), color: '#ffffff', font: MIN, weight: 800, outline: [darker(f.sky[2], 0.6), 0.5] });
  starRow(g, 0, 12.6, u.star, 2);
  emblem(g, -18.6, 71.6, 4.6, u.sign);
}
export function cardBack(g: Ctx): void {
  rect(g, -26, 0, 52, 80, '#22336a');
  rect(g, -26, 0, 52, 80, vgrad(g, 0, 80, [0, '#1a2450'], [0.5, '#31508f'], [1, '#1a2450']));
  starfield(g, rng(9), 60, -24, 2, 24, 78, 0.5);
  for (const r of [21, 16.6]) ring(g, 0, 40, r, r > 20 ? 0.9 : 0.45, GOLD);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; stroke(g, [[Math.cos(a) * 17.6, 40 + Math.sin(a) * 17.6], [Math.cos(a) * (i % 3 ? 18.8 : 20.4), 40 + Math.sin(a) * (i % 3 ? 18.8 : 20.4)]], GOLD, 0.5); }
  compass(g, 0, 40, 15.5, GOLD_H, GOLD, GOLD_D, 0.4);
  disc(g, 0, 40, 2.6, GOLD_D); disc(g, 0, 40, 2, '#bff4ff');
  for (const y of [11, 69]) { star(g, 0, y, 2.6, GOLD_H, { n: 4, k: 0.34 }); for (const s of [-1, 1]) { stroke(g, [[s * 4, y], [s * 14, y]], GOLD, 0.5); disc(g, s * 15.4, y, 0.8, GOLD); } }
  frame(g, [-25.8, 0.2, 25.8, 79.8], { a: GOLD, d: '#6d4a18', h: GOLD_H }, 1.9, 3.4);
}
export { both, cel, darker, disc, lighter, alpha, star, stroke, trace, twinkle, vgrad, rgrad, type P };
