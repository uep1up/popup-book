/** 「ひつじの はつひので」— 2027年（未年）の年賀状。富士のてっぺんから日が昇る */
import { MARU, MIN, alpha, clipped, darker, disc, flower, foliage, hgrad, lighter, line, pick, poly, polyPath, puffs, range, rect, rgrad, rng, scales, text, trunk, vgrad } from '../art/brush.ts';
import type { Ctx } from '../art/sheet.ts';
import type { V2 } from '../core/vec.ts';
import { type SampleArt, band, blob, fluff } from './art.ts';

const RED = '#d8452f', GOLD = '#d9a441', SNOW = '#f7f6f2', SHADE = '#c3d0e0', INK = '#3a2c2c';
const PINE = ['#2f5b4a', '#437a5c', '#6a9c6e', '#a9c58b'] as const;

/** 霞（すやり霞）: 丸い帯を少しずつずらして重ねる */
function haze(g: Ctx, x: number, y: number, w: number, c: string, edge: string): void {
  const bars: [number, number, number][] = [[0, 0, 1], [w * 0.16, 7.2, 0.62], [-w * 0.14, -7.2, 0.7]];
  for (const [dx, dy, k] of bars) { rect(g, x + dx - (w * k) / 2 - 0.7, y + dy - 4.4, w * k + 1.4, 8.8, edge, 4.4); }
  for (const [dx, dy, k] of bars) rect(g, x + dx - (w * k) / 2, y + dy - 3.7, w * k, 7.4, c, 3.7);
}
function crane(g: Ctx, x: number, y: number, s: number, d: 1 | -1): void {
  g.save(); g.translate(x, y); g.scale(s * d, s);
  const w = '#fffdf6';
  poly(g, [[-2, 1], [-9, 13], [-20, 17], [-13, 9], [-6, 0]], w);
  poly(g, [[-9, 13], [-20, 17], [-14.5, 10.5]], INK);
  poly(g, [[1, 1], [2, 14], [12, 23], [9, 11], [6, 1]], '#efe9dc');
  poly(g, [[2, 14], [12, 23], [10, 15]], INK);
  blob(g, [[-9, -0.6], [0, -2.6], [8, 0], [9, 1.4], [0, 2.4]], w);
  line(g, [[8, 0.6], [14, 3.4], [19, 3]], w, 1.7);
  disc(g, 19.6, 3.1, 1.5, w); disc(g, 19.7, 4.2, 0.9, RED);
  line(g, [[20.6, 3], [24.4, 2.4]], '#8a6a3a', 0.6);
  line(g, [[-8, -0.6], [-19, -3.2]], INK, 0.7);
  g.restore();
}
function pine(g: Ctx, seed: number, x: number, h: number, d: 1 | -1): void {
  const r = rng(seed);
  g.save(); g.translate(x, 0);
  trunk(g, 0, h * 0.86, h * 0.085, '#7b5540', [[d * h * 0.3, h * 0.16, 0.34], [-d * h * 0.26, h * 0.14, 0.52], [d * h * 0.18, h * 0.12, 0.66]]);
  for (const [px, py, w] of [[d * 0.32, 0.5, 0.3], [-d * 0.28, 0.66, 0.28], [d * 0.2, 0.8, 0.24], [0, 0.96, 0.24], [-d * 0.12, 0.4, 0.18]] as const) {
    foliage(g, r, puffs(r, px * h, py * h, w * h, w * h * 0.36, 9, [h * 0.065, h * 0.09]), PINE, h * 0.013, 0.9);
    g.save(); g.fillStyle = SNOW; g.beginPath(); g.ellipse(px * h, py * h + h * 0.075, w * h * 0.72, h * 0.034, 0, 0, 7); g.fill(); g.restore();
  }
  g.restore();
}
function torii(g: Ctx, x: number, h: number): void {
  const w = h * 0.86, c = RED, d = darker(RED, 0.25);
  for (const s of [-1, 1]) { poly(g, [[x + s * w * 0.4 - h * 0.05, -2], [x + s * w * 0.4 + h * 0.05, -2], [x + s * w * 0.35 + h * 0.04, h * 0.9], [x + s * w * 0.35 - h * 0.04, h * 0.9]], c); rect(g, x + s * w * 0.4 - h * 0.062, -2, h * 0.124, h * 0.1, INK); rect(g, x + s * w * 0.385 + h * 0.01, h * 0.08, h * 0.03, h * 0.74, alpha(d, 0.5)); }
  rect(g, x - w * 0.5, h * 0.66, w, h * 0.075, c, 0.6);
  rect(g, x - h * 0.05, h * 0.7, h * 0.1, h * 0.17, '#3a2c2c'); rect(g, x - h * 0.034, h * 0.715, h * 0.068, h * 0.14, GOLD);
  poly(g, [[x - w * 0.62, h * 0.93], [x - w * 0.55, h * 0.85], [x + w * 0.55, h * 0.85], [x + w * 0.62, h * 0.93], [x, h * 0.9]], d);
  g.fillStyle = INK; g.beginPath(); g.moveTo(x - w * 0.7, h * 1.05); g.quadraticCurveTo(x, h * 0.92, x + w * 0.7, h * 1.05); g.lineTo(x + w * 0.64, h * 0.93); g.quadraticCurveTo(x, h * 0.86, x - w * 0.64, h * 0.93); g.fill();
  g.fillStyle = SNOW; g.beginPath(); g.moveTo(x - w * 0.7, h * 1.05); g.quadraticCurveTo(x, h * 0.92, x + w * 0.7, h * 1.05); g.quadraticCurveTo(x, h * 0.99, x - w * 0.7, h * 1.05); g.fill();
}
function hut(g: Ctx, x: number, w: number): void {
  const h = w * 0.42;
  rect(g, x - w * 0.42, -2, w * 0.84, h + 2, '#b98d62');
  for (let i = 0; i <= 4; i++) rect(g, x - w * 0.42 + (i * w * 0.84) / 4 - 0.8, -2, 1.6, h + 2, '#7a5540');
  for (const s of [-1, 1]) { rect(g, x + s * w * 0.21 - w * 0.085, h * 0.22, w * 0.17, h * 0.5, '#ffdf96'); line(g, [[x + s * w * 0.21, h * 0.22], [x + s * w * 0.21, h * 0.72]], '#8a5f43', 0.7); line(g, [[x + s * w * 0.21 - w * 0.085, h * 0.47], [x + s * w * 0.21 + w * 0.085, h * 0.47]], '#8a5f43', 0.7); }
  const roof: V2[] = [[x - w * 0.62, h * 0.82], [x + w * 0.62, h * 0.82], [x + w * 0.24, h * 2.35], [x - w * 0.24, h * 2.35]];
  clipped(g, polyPath(g, roof), () => { scales(g, x - w, h * 0.7, 2 * w, h * 2, '#8b6a4a', 4, rng(5)); });
  blob(g, [[x - w * 0.58, h * 1.0], [x - w * 0.3, h * 1.22], [x, h * 1.12], [x + w * 0.3, h * 1.24], [x + w * 0.58, h * 1.0], [x + w * 0.3, h * 2.2], [x + w * 0.2, h * 2.62], [x - w * 0.2, h * 2.62], [x - w * 0.3, h * 2.2]], SNOW);
  blob(g, [[x + w * 0.1, h * 1.3], [x + w * 0.4, h * 1.22], [x + w * 0.52, h * 1.08], [x + w * 0.28, h * 2.1], [x + w * 0.16, h * 2.5]], alpha(SHADE, 0.7));
}

// ── ひつじ ─────────────────────────────────────────────────────────────

const WOOL = { base: '#fdf6ea', shade: '#d6c3ae', light: '#ffffff', curl: '#cbb39a' };
/** 正面を向いた親ひつじ。折り目がちょうど鼻すじを通る */
function ram(g: Ctx, y: number): void {
  const r = rng(12), face = '#f4d5b4', leg = '#6b4f45';
  for (const s of [-1, 1]) { rect(g, s * 14 - 4, y - 2, 8, 20, leg, 2.5); rect(g, s * 14 - 4.4, y - 2, 8.8, 5, darker(leg, 0.4), 1.6); }
  fluff(g, r, 0, y + 34, 32, 25, { ...WOOL, size: 7.6 });
  // しめ縄と鈴
  g.strokeStyle = '#e4c878'; g.lineWidth = 4.6; g.beginPath(); g.ellipse(0, y + 40, 16.5, 12.5, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  for (let i = 0; i < 13; i++) { const a = Math.PI * (1.1 + (i / 12) * 0.8), px = 16.5 * Math.cos(a), py = y + 40 + 12.5 * Math.sin(a); line(g, [[px - 1.2, py + 1.9], [px + 1.2, py - 1.9]], '#b8924a', 0.7); }
  for (const s of [-1, 1]) poly(g, [[s * 8.5, y + 28.4], [s * 12, y + 29.6], [s * 11, y + 25], [s * 13.4, y + 25.6], [s * 11.4, y + 19.8], [s * 8.9, y + 20.6], [s * 9.4, y + 24.4], [s * 7.4, y + 24]], '#ffffff', '#d9cdbb', 0.35);
  disc(g, 0, y + 25.6, 4.4, rgrad(g, -1.2, y + 27, 6, [0, '#ffe9a6'], [1, '#d0922f'])); line(g, [[-4.2, y + 25.4], [4.2, y + 25.4]], '#8c5a1c', 0.8); disc(g, 0, y + 23.6, 0.9, '#6b4214'); line(g, [[0, y + 23.4], [0, y + 21.6]], '#6b4214', 0.6);
  // 角・耳・顔
  for (const s of [-1, 1]) {
    blob(g, [[s * 11, y + 53], [s * 22, y + 53.5], [s * 25, y + 50], [s * 20, y + 46.5], [s * 11, y + 48]], '#eec19a');
    blob(g, [[s * 13, y + 51.6], [s * 21, y + 51.6], [s * 22.6, y + 50], [s * 19, y + 48.2], [s * 13, y + 49.4]], '#f0a693');
  }
  blob(g, [[0, y + 32.5], [8.5, y + 35.5], [12.8, y + 46], [12, y + 57], [0, y + 62], [-12, y + 57], [-12.8, y + 46], [-8.5, y + 35.5]], vgrad(g, y + 32, y + 62, [0, lighter(face, 0.4)], [0.5, face], [1, darker(face, 0.08)]));
  for (const s of [-1, 1]) {
    const c: V2[] = Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = 1.75 - t * 6.6, q = 10.6 * (1 - t * 0.78); return [s * (17.4 - Math.cos(a) * -q * 0.98), y + 56 + Math.sin(a) * q]; });
    for (let i = 0; i < 25; i++) line(g, [c[i]!, c[i + 1]!], i % 3 === 0 ? '#a97a45' : '#c99b5e', 6.6 * (1 - (i / 25) * 0.68));
  }
  fluff(g, r, 0, y + 61, 13.5, 7.4, { ...WOOL, size: 4.4 });
  for (const s of [-1, 1]) {
    g.strokeStyle = INK; g.lineWidth = 1.25; g.beginPath(); g.arc(s * 5.8, y + 47.2, 2.5, 0.16 * Math.PI, 0.84 * Math.PI); g.stroke();
    disc(g, s * 8.4, y + 42.4, 2.6, alpha('#ef8674', 0.6), 1.8);
  }
  blob(g, [[0, y + 38], [2.6, y + 40.4], [1.8, y + 42], [-1.8, y + 42], [-2.6, y + 40.4]], '#b7705f');
  g.strokeStyle = '#9a5a4c'; g.lineWidth = 0.8;
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 1.7, y + 37, 1.7, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); }
  // みかん
  disc(g, 0, y + 72.6, 8, rgrad(g, -2.4, y + 75.4, 10, [0, '#ffc25e'], [0.6, '#f59a2c'], [1, '#d9741a']), 6.8);
  for (let i = 0; i < 26; i++) disc(g, range(r, -5.6, 5.6), y + 72.4 + range(r, -4, 4.4), 0.32, alpha('#c9641a', 0.5));
  blob(g, [[0, y + 78.4], [5, y + 83], [11, y + 82.4], [7, y + 78.6]], '#4f8a4c'); line(g, [[0, y + 78.6], [8.8, y + 81.4]], '#2f5f36', 0.5); disc(g, 0, y + 78.6, 1.3, '#6b7a3a');
}
/** 横向きの子ひつじ */
function lamb(g: Ctx, x: number, y: number, k: number, d: 1 | -1, seed: number, scarf: string): void {
  const r = rng(seed);
  g.save(); g.translate(x, y); g.scale(k * d, k);
  for (const lx of [-12, -7, 7, 12]) { rect(g, lx - 2, -2, 4, 15, Math.abs(lx) > 10 ? '#7a5b4e' : '#5d443c', 1.6); }
  disc(g, -21, 22, 5, WOOL.base, 4.4);
  fluff(g, r, 0, 23, 21.5, 14, { ...WOOL, size: 5.4 });
  g.strokeStyle = scarf; g.lineWidth = 5; g.beginPath(); g.moveTo(9, 25); g.quadraticCurveTo(16, 18.6, 23, 24); g.stroke();
  poly(g, [[11, 24], [15.6, 21.4], [12.4, 10.6], [6.6, 12.4]], scarf); poly(g, [[6.9, 13.4], [12.7, 11.6], [12.3, 10.4], [6.5, 12.2]], '#fff6e4');
  blob(g, [[14, 26], [15, 37], [21, 41], [28, 37], [33.6, 30.4], [32, 25.6], [25, 23.4], [18, 23]], '#f4d5b4');
  blob(g, [[16.4, 34], [10, 36], [5.6, 32.6], [9, 30], [16, 31.4]], '#eec19a');
  fluff(g, r, 19.4, 40.4, 8, 4.8, { ...WOOL, size: 3.2 });
  disc(g, 25.4, 33.4, 1.15, INK, 1.5); disc(g, 25.8, 34, 0.36, '#ffffff'); disc(g, 23, 29.2, 2.1, alpha('#ef8674', 0.6), 1.5);
  disc(g, 32.6, 29.6, 1.1, '#a9665a', 0.9); line(g, [[31.8, 26.8], [29.4, 26.4], [28.2, 27.4]], '#9a5a4c', 0.6);
  g.restore();
}

// ── 前景 ───────────────────────────────────────────────────────────────

function kadomatsu(g: Ctx, x: number, h: number): void {
  const r = rng(Math.round(x) + 300), w = h * 0.17;
  for (const [dx, t] of [[-w * 1.02, 0.8], [w * 1.02, 0.7], [0, 1]] as const) {
    const top = h * t;
    rect(g, x + dx - w / 2, 0, w, top - w * 0.5, hgrad(g, x + dx - w / 2, x + dx + w / 2, [0, '#5f9a56'], [0.35, '#9cc67a'], [1, '#4b8148']));
    poly(g, [[x + dx - w / 2, top - w * 1.3], [x + dx + w / 2, top - w * 0.2], [x + dx + w / 2, top - w * 1.4], [x + dx - w / 2, top - w * 1.4]], '#7fb068');
    g.save(); g.translate(x + dx, top - w * 0.72); g.rotate(0.78); disc(g, 0, 0, w * 0.72, '#f4e7b6', w * 0.42); disc(g, 0, 0, w * 0.42, '#d9c787', w * 0.22); g.restore();
    for (const q of [0.3, 0.56]) rect(g, x + dx - w / 2 - 0.3, top * q, w + 0.6, 1.1, '#3f7040');
  }
  foliage(g, r, puffs(r, x, h * 0.34, h * 0.33, h * 0.13, 12, [h * 0.05, h * 0.075]), PINE, 0.7, 1.1);
  for (let i = 0; i < 46; i++) { const a = range(r, 0.2, 2.94), q = range(r, h * 0.12, h * 0.33), cx = x + range(r, -h * 0.2, h * 0.2); line(g, [[cx, h * 0.34], [cx + Math.cos(a) * q, h * 0.34 + Math.sin(a) * q * 0.62]], pick(r, PINE.slice(0, 3)), 0.55); }
  rect(g, x - h * 0.27, -2, h * 0.54, h * 0.28, '#d9b469', 1);
  for (let i = 0; i < 30; i++) { const q = x - h * 0.265 + (i / 29) * h * 0.53; line(g, [[q, -2], [q, h * 0.25]], alpha(i % 2 ? '#b38a45' : '#f0d490', 0.8), 0.5); }
  for (const y of [0.05, 0.14, 0.22]) rect(g, x - h * 0.28, h * y, h * 0.56, 1.5, '#a87b3c', 0.6);
  for (const [dx, dy, q] of [[-0.18, 0.34, 0.062], [0.17, 0.3, 0.068], [0.02, 0.41, 0.055]] as const) flower(g, x + dx * h, dy * h, q * h * 1.25, dx < 0 ? '#e25a66' : '#fff4ee', GOLD, 5, dx * 9);
  poly(g, [[x - 3, h * 0.2], [x + 3, h * 0.2], [x + 3.8, h * 0.06], [x - 3.8, h * 0.06]], RED); disc(g, x, h * 0.2, 2.6, RED, 1.9); disc(g, x, h * 0.2, 1.1, GOLD);
}
function nandina(g: Ctx, x: number, h: number, d: 1 | -1, seed: number): void {
  const r = rng(seed);
  for (const [dx, t] of [[0, 1], [d * 9, 0.74], [-d * 7, 0.62]] as const) {
    line(g, [[x + dx * 0.4, 0], [x + dx * 0.8, h * t * 0.6], [x + dx, h * t]], '#6b4a34', 0.9);
    for (let i = 0; i < 8; i++) { const y = h * t * (0.36 + 0.08 * i), s = i % 2 ? 1 : -1, q = range(r, 4.6, 7); g.save(); g.translate(x + dx * 0.8 + s * 1.4, y); g.rotate(s > 0 ? 0.35 : Math.PI - 0.35); blob(g, [[0, 0], [q * 0.5, 1.6], [q, 0], [q * 0.5, -1.6]], pick(r, ['#3f7a4c', '#5d9658', '#a8543a'])); g.restore(); }
    for (let i = 0; i < 17; i++) { const px = x + dx + range(r, -4, 4), py = h * t + range(r, -3.6, 4.4); disc(g, px, py, 1.75, pick(r, ['#d63a2c', '#c22f26', '#e6523c'])); disc(g, px - 0.5, py + 0.6, 0.45, '#ffd9cc'); }
  }
}
function snowRabbit(g: Ctx, x: number, k: number): void {
  g.save(); g.translate(x, 5.2); g.scale(k, k);
  g.fillStyle = vgrad(g, 0, 11, [0, '#a9bfd8'], [0.55, '#e6edf5'], [1, '#ffffff']); g.beginPath(); g.ellipse(0, 1, 12.5, 10, 0, 0, Math.PI); g.lineTo(-12.5, -3); g.lineTo(12.5, -3); g.fill();
  for (const s of [0, 1]) { g.save(); g.translate(-4 + s * 3.4, 9.4); g.rotate(2.35 - s * 0.25); blob(g, [[0, -1.5], [6, -2], [10, 0], [6, 2], [0, 1.5]], s ? '#3f7a4c' : '#5d9658'); g.restore(); }
  disc(g, -8.4, 5.8, 1.25, '#d63a2c'); disc(g, -4.6, 5.2, 1.25, '#d63a2c');
  g.restore();
}

const bank = (a: number, b: number, k: number, p: number) => (x: number): number => a + b * (x / 150) ** 2 + 1.5 * Math.sin(x * k + p);

export const sheep: SampleArt = {
  id: 'sheep', title: 'ひつじの はつひので', coverColor: '#9c3527', light: 'morning',
  layers: [
    {
      name: '門松と 雪うさぎ', foot: 0,
      draw(g) {
        const top = bank(9.5, 5, 0.06, 1);
        band(g, top, vgrad(g, 0, 16, [0, '#dbe4ee'], [1, '#ffffff']));
        for (const x of [-116, 116]) kadomatsu(g, x, 52);
        nandina(g, -78, 27, -1, 4); nandina(g, 80, 25, 1, 6);
        snowRabbit(g, -44, 1); snowRabbit(g, -26, 0.62);
        band(g, (x) => top(x) - 4.4 + 0.9 * Math.sin(x * 0.17), vgrad(g, -2, 9, [0, '#cfdae7'], [1, '#f4f7fa']));
      },
    },
    {
      name: 'ひつじ', foot: 27, lamps: [{ x: -15, y: 36, power: 0.55 }, { x: 15, y: 36, power: 0.55 }],
      draw(g) {
        const top = bank(12, 3, 0.045, 0.4);
        band(g, top, vgrad(g, 0, 16, [0, '#d3deea'], [1, '#fdfdfc']));
        lamb(g, -66, 10, 1.02, 1, 21, RED); lamb(g, 70, 10.4, 0.92, -1, 33, '#3f7a86');
        ram(g, 9);
        band(g, (x) => 6.4 + 1.3 * Math.sin(x * 0.12 + 1), vgrad(g, -2, 8, [0, '#cbd8e6'], [1, '#f1f5f9']));
      },
    },
    {
      name: '鳥居と 松', foot: 54, lamps: [{ x: 71, y: 17, power: 0.9 }, { x: -50, y: 20, power: 0.45 }],
      draw(g) {
        band(g, bank(12, 9, 0.05, 2), vgrad(g, 0, 22, [0, '#c9d6e6'], [1, '#f6f8fa']));
        pine(g, 8, -119, 86, 1); pine(g, 9, 125, 78, -1);
        g.save(); g.translate(0, 11); torii(g, -58, 54); hut(g, 71, 47); g.restore();
        for (const [x, h] of [[-22, 14], [28, 13], [-90, 13], [104, 15]] as const) blob(g, [[x - h, 2], [x - h * 0.7, h], [x, h * 1.35], [x + h * 0.7, h], [x + h, 2]], vgrad(g, 0, h * 1.4, [0, '#c6d4e4'], [1, '#ffffff']));
        band(g, (x) => 8 + 1.6 * Math.sin(x * 0.08 + 2), vgrad(g, -2, 10, [0, '#c3d1e1'], [1, '#eef3f8']));
      },
    },
    {
      name: '富士山', foot: 78,
      draw(g) {
        const r = rng(44);
        const slope = (s: 1 | -1): void => { g.bezierCurveTo(s * 34, 58, s * 64, 24, s * 151, 9); };
        const path = (): void => { g.beginPath(); g.moveTo(-14, 84); g.quadraticCurveTo(-9, 81, -5, 84.4); g.quadraticCurveTo(0, 81.4, 5, 84.6); g.quadraticCurveTo(9, 81.4, 14, 84); slope(1); g.lineTo(151, -4); g.lineTo(-151, -4); g.lineTo(-151, 9); g.bezierCurveTo(-64, 24, -34, 58, -14, 84); g.closePath(); };
        path(); g.fillStyle = vgrad(g, 0, 84, [0, '#8fb0cc'], [0.35, '#5c80b0'], [1, '#48659c']); g.fill();
        clipped(g, path, () => {
          poly(g, [[4, 90], [20, 90], [160, 14], [160, -4], [46, -4], [30, 34]], alpha('#33497c', 0.28));
          // 雪: 山頂から谷すじに沿って垂れる
          g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-30, 92); g.lineTo(30, 92);
          const jag: V2[] = [[37, 47], [31, 52], [28, 39], [22, 53], [17, 33], [11, 52], [6, 41], [1, 54], [-5, 31], [-11, 51], [-16, 40], [-21, 53], [-27, 36], [-31, 51], [-38, 46]];
          for (const [x, y] of jag) g.lineTo(x, y);
          g.closePath(); g.fill();
          poly(g, [[3, 92], [30, 92], [38, 46], [31, 52], [28, 39], [22, 53], [17, 33], [11, 52], [6, 41]], alpha('#f0a99c', 0.5));
          for (let i = 0; i < 80; i++) { const x = range(r, -130, 130), y = range(r, 3, 26); line(g, [[x, y], [x + Math.sign(x) * range(r, 5, 13), y - range(r, 1, 3)]], alpha('#ffffff', range(r, 0.12, 0.4)), range(r, 0.4, 1)); }
        });
        for (const [x, y, w] of [[-104, 21, 78], [98, 24, 92], [8, 13, 74]] as const) haze(g, x, y, w, '#fdf3e4', '#e8c98f');
        band(g, (x) => 6.6 + 1.6 * Math.sin(x * 0.07) + 1.6 * Math.sin(x * 0.023 + 1), vgrad(g, -2, 10, [0, '#e4ecf3'], [1, '#fff9ef']));
      },
    },
    {
      name: '初日の出', foot: 88, lamps: [{ x: -14, y: 90, color: '#ff9a5c', power: 1.5 }, { x: 14, y: 90, color: '#ff9a5c', power: 1.5 }],
      draw(g) {
        const r = rng(9);
        rect(g, -152, -4, 304, 145, vgrad(g, 0, 137, [0, '#ffd9a0'], [0.35, '#fde2b8'], [0.68, '#f3dfd2'], [1, '#a9c9d8']));
        disc(g, 0, 86, 120, rgrad(g, 0, 86, 120, [0, 'rgba(255,214,130,0.95)'], [0.4, 'rgba(255,206,140,0.55)'], [1, 'rgba(255,214,160,0)']));
        for (const [q, a] of [[62, 0.2], [52, 0.28], [43, 0.4]] as const) { g.strokeStyle = alpha('#e8a24a', a); g.lineWidth = 0.7; g.beginPath(); g.arc(0, 86, q, 0, 7); g.stroke(); }
        disc(g, 0, 86, 33, vgrad(g, 53, 119, [0, '#f9893c'], [0.4, '#ee5a35'], [1, '#d93c2c']));
        for (const [x, y, w] of [[-104, 112, 66], [106, 118, 60], [-46, 122, 40], [66, 66, 44], [-86, 62, 50]] as const) haze(g, x, y, w, alpha('#fffaf0', 0.94), '#e3b65f');
        crane(g, -78, 86, 1.05, 1); crane(g, -112, 78, 0.72, 1); crane(g, 88, 88, 0.86, -1);
        for (let i = 0; i < 80; i++) { const x = range(r, -148, 148), y = range(r, 20, 134); rect(g, x, y, range(r, 0.6, 1.6), range(r, 0.6, 1.6), alpha('#d9a441', range(r, 0.35, 0.8))); }
      },
    },
  ],
  ground(g) {
    const r = rng(70), W = 210, H = 270;
    rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#f4f4f1'], [0.5, '#e6edf4'], [1, '#d6e2ee']));
    for (let i = 0; i < 46; i++) { const x = range(r, -W, W), y = range(r, 14, H); disc(g, x, y, range(r, 22, 60), alpha(pick(r, ['#c9d8e8', '#ffffff', '#fbe3d0', '#ffffff']), 0.22), range(r, 5, 13)); }
    for (let i = 0; i < 700; i++) disc(g, range(r, -W, W), range(r, 0, H), range(r, 0.2, 0.55), alpha(i % 3 ? '#ffffff' : '#b9cadd', 0.9));
    // ひつじの足あと
    for (let i = 0; i < 30; i++) { const t = i / 29, x = 150 - 128 * t + 18 * Math.sin(t * 5), y = 6 + 112 * t, s = i % 2 ? 2.7 : -2.7; for (const q of [-0.85, 0.85]) disc(g, x + s + q, y + (i % 2) * 2, 0.8, '#a9bdd3', 1.9, q * 0.24); }
    text(g, 'あけまして おめでとう', -74, 33, { size: 11.4, color: RED, font: MARU, weight: 700, track: 0.05 });
    text(g, '2027　ひつじどし', -74, 17.5, { size: 7, color: '#6a5548', font: MIN, track: 0.12 });
    for (const [x, y, q] of [[-154, 25, 3.6], [5, 25, 3.6], [-160, 17, 2.4], [11, 16, 2.4]] as const) flower(g, x, y, q, '#e25a66', GOLD, 5, x);
  },
};
