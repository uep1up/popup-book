/** 「キツネの あかり」— 満月の森。ランプ・窓・きのこ・月の裏に豆電球を置く、夜がいちばんきれいな絵 */
import { MARU, alpha, darker, disc, flower, foliage, hgrad, lighter, line, pick, poly, puffs, range, rect, rgrad, rng, text, vgrad } from '../art/brush.ts';
import { stars } from '../art/props.ts';
import type { Ctx } from '../art/sheet.ts';
import type { V2 } from '../core/vec.ts';
import { type SampleArt, band, blob, fir, grass, inside } from './art.ts';

const FUR = '#e8843a', CREAM = '#fff1da', SOCK = '#5b3a33', INK = '#2c2230', GLOW = '#ffd98a';
const LEAF = ['#1d4a4d', '#2d6660', '#4b8a72', '#8dbb8a'] as const;
const MOSS = ['#2f5a4a', '#47785a', '#6f9c62', '#a9c47a'] as const;

function fox(g: Ctx, y: number): void {
  const r = rng(5);
  // しっぽ
  const tail: V2[] = [[8, y + 3], [24, y - 1], [40, y + 5], [47, y + 19], [43, y + 34], [34, y + 43], [31, y + 34], [30, y + 24], [24, y + 16], [12, y + 13]];
  blob(g, tail, hgrad(g, 8, 48, [0, darker(FUR, 0.12)], [1, FUR]));
  inside(g, tail, () => {
    blob(g, [[27, y + 30], [32, y + 33.5], [36, y + 30], [40, y + 35], [46, y + 31], [50, y + 48], [28, y + 48]], CREAM);
    for (let i = 0; i < 44; i++) { const x = range(r, 12, 46), v = range(r, y + 1, y + 40); line(g, [[x, v], [x + range(r, 0.6, 2.4), v + range(r, 2, 4)]], alpha(r() < 0.5 ? '#c2602a' : '#ffb26b', 0.6), 0.5); }
  });
  // からだ
  const body: V2[] = [[-19, y], [-20, y + 12], [-15, y + 28], [-10, y + 42], [10, y + 42], [15, y + 28], [20, y + 12], [19, y]];
  blob(g, body, vgrad(g, y, y + 42, [0, darker(FUR, 0.1)], [1, FUR]));
  for (const s of [-1, 1]) { blob(g, [[s * 9, y], [s * 20, y - 0.6], [s * 24, y + 5], [s * 20, y + 13], [s * 11, y + 12]], darker(FUR, 0.07)); disc(g, s * 17.5, y + 1.6, 7, SOCK, 2.8); }
  blob(g, [[0, y + 6], [7, y + 14], [10.5, y + 28], [9, y + 40], [0, y + 42], [-9, y + 40], [-10.5, y + 28], [-7, y + 14]], CREAM);
  for (let i = 0; i < 30; i++) { const x = range(r, -8, 8), v = range(r, y + 13, y + 36); line(g, [[x, v], [x * 0.92, v - range(r, 2, 4)]], alpha('#dcb98f', 0.8), 0.5); }
  for (const s of [-1, 1]) {
    blob(g, [[s * 1.4, y - 0.8], [s * 9, y - 0.8], [s * 9.4, y + 12], [s * 8.2, y + 26], [s * 3, y + 26], [s * 1.6, y + 12]], FUR);
    blob(g, [[s * 1.2, y - 1], [s * 9.6, y - 1], [s * 9.3, y + 9], [s * 5.4, y + 12.4], [s * 1.8, y + 9]], SOCK);
    for (const q of [3.6, 6]) line(g, [[s * q, y - 0.6], [s * q, y + 1.8]], alpha('#2c1a18', 0.7), 0.5);
  }
  // 頭
  for (const s of [-1, 1]) {
    blob(g, [[s * 5, y + 62], [s * 11.5, y + 80], [s * 16.5, y + 86], [s * 20.5, y + 76], [s * 21, y + 61]], FUR);
    blob(g, [[s * 9.5, y + 64], [s * 13.6, y + 76.6], [s * 16.2, y + 80.6], [s * 18, y + 73], [s * 17.8, y + 63]], '#4b2f2e');
    blob(g, [[s * 9.8, y + 62], [s * 12.4, y + 71], [s * 15, y + 72.6], [s * 15.6, y + 64]], CREAM);
  }
  const head: V2[] = [[0, y + 38], [8, y + 41.6], [19, y + 48], [28, y + 51], [24, y + 59], [18.6, y + 66], [8, y + 70], [0, y + 70.6], [-8, y + 70], [-18.6, y + 66], [-24, y + 59], [-28, y + 51], [-19, y + 48], [-8, y + 41.6]];
  blob(g, head, vgrad(g, y + 38, y + 71, [0, FUR], [1, lighter(FUR, 0.1)]));
  inside(g, head, () => {
    for (const s of [-1, 1]) blob(g, [[0, y + 36], [0, y + 49.5], [s * 4.4, y + 53], [s * 12, y + 54.6], [s * 22, y + 56.4], [s * 32, y + 54], [s * 24, y + 40]], CREAM);
    blob(g, [[0, y + 48], [3.4, y + 54], [2.6, y + 63], [0, y + 66], [-2.6, y + 63], [-3.4, y + 54]], FUR);
    for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1, x = s * range(r, 3, 20), v = range(r, y + 58, y + 68); line(g, [[x, v], [x + s * 0.8, v + range(r, 1.6, 2.8)]], alpha('#c2602a', 0.55), 0.45); }
  });
  for (const s of [-1, 1]) {
    disc(g, s * 9.6, y + 55.6, 2.7, INK, 3.4); disc(g, s * 9.6 - 0.8, y + 57, 0.95, '#ffffff'); disc(g, s * 9.6 + 0.9, y + 54.3, 0.45, alpha('#ffffff', 0.8));
    disc(g, s * 16.4, y + 49.8, 3, alpha('#f0826b', 0.5), 1.9);
  }
  blob(g, [[0, y + 42.2], [3, y + 45], [2, y + 46.8], [-2, y + 46.8], [-3, y + 45]], INK); disc(g, -0.8, y + 45.7, 0.6, alpha('#ffffff', 0.7), 0.35);
  g.strokeStyle = INK; g.lineWidth = 0.7;
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 1.9, y + 42.2, 1.9, Math.PI * 1.02, Math.PI * 1.95); g.stroke(); }
  // えりまき
  g.strokeStyle = '#3a7f86'; g.lineWidth = 6; g.beginPath(); g.moveTo(-12.4, y + 41); g.quadraticCurveTo(0, y + 33.4, 12.4, y + 41); g.stroke();
  g.strokeStyle = '#5fa5a6'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-12, y + 40.6); g.quadraticCurveTo(0, y + 33, 12, y + 40.6); g.stroke();
  poly(g, [[6, y + 38], [11.6, y + 39.6], [14.2, y + 23], [8, y + 22]], '#3a7f86'); poly(g, [[8, y + 24.4], [13.9, y + 25.3], [14.2, y + 23], [8, y + 22]], '#f3e4c4');
}
function lamp(g: Ctx, x: number, y: number, k: number): void {
  g.save(); g.translate(x, y); g.scale(k, k);
  const m = '#4a3530';
  g.strokeStyle = m; g.lineWidth = 1.1; g.beginPath(); g.arc(0, 25.5, 5.6, 0.1, Math.PI - 0.1); g.stroke();
  poly(g, [[-6, 21], [6, 21], [3.4, 26], [-3.4, 26]], m); disc(g, 0, 26.4, 2, m, 1.4);
  poly(g, [[-6.4, 3], [6.4, 3], [5.4, 21], [-5.4, 21]], rgrad(g, 0, 11, 11, [0, '#fff8dc'], [0.5, '#ffdf8f'], [1, '#f6a945']));
  blob(g, [[0, 5.4], [2.4, 8.4], [1.6, 12], [0, 15.6], [-1.6, 12], [-2.4, 8.4]], '#fffdf2');
  for (const s of [-1, 0, 1]) line(g, [[s * 6.2, 3], [s * 5.3, 21]], m, s ? 1.2 : 0.7);
  rect(g, -7.4, -1, 14.8, 4.4, m, 1);
  g.restore();
}
function hedgehog(g: Ctx, x: number, y: number, k: number): void {
  const r = rng(77);
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = '#5a4038'; g.beginPath(); g.ellipse(-2, 1.4, 10.4, 10, 0, 0, Math.PI); g.fill();
  for (let i = 0; i < 170; i++) { const a = range(r, 0.06, 3.02), q = range(r, 5.4, 12.8); line(g, [[-2 + Math.cos(a) * (q - 4.4), 2 + Math.sin(a) * (q - 4.4)], [-2 + Math.cos(a) * q, 2 + Math.sin(a) * q]], pick(r, ['#5a4038', '#76564a', '#94705c', '#3f2d2a']), 1.1); }
  blob(g, [[4, -0.6], [4, 9], [8.6, 9], [14.6, 4.4], [15.6, 3], [13, 0], [8, -1]], '#ecc79c'); blob(g, [[-10, -1], [-8, 3.4], [2, 4.6], [6, 2], [5, -1]], '#ecc79c');
  disc(g, 15.6, 3.6, 1.2, INK); disc(g, 9.4, 5.6, 0.85, INK, 1.1); disc(g, 6.2, 8.2, 1.8, '#c99770'); disc(g, 8.4, 3, 1.5, alpha('#f0826b', 0.6), 1);
  for (const q of [-7, 7]) disc(g, q, -0.8, 1.9, '#a57a5c', 1.1);
  g.restore();
}
function mushroom(g: Ctx, x: number, h: number, w: number, c: string, dot: string, tilt = 0): void {
  g.save(); g.translate(x, 0); g.rotate(tilt);
  blob(g, [[-w * 0.17, -3], [-w * 0.13, h * 0.3], [-w * 0.11, h * 0.68], [w * 0.11, h * 0.68], [w * 0.13, h * 0.3], [w * 0.17, -3]], hgrad(g, -w * 0.18, w * 0.18, [0, '#fff3dc'], [1, '#d9bf9c']));
  blob(g, [[-w * 0.2, h * 0.5], [-w * 0.1, h * 0.44], [w * 0.1, h * 0.44], [w * 0.2, h * 0.5], [w * 0.1, h * 0.56], [-w * 0.1, h * 0.56]], '#f4e2c4');
  const cap: V2[] = [[-w * 0.5, h * 0.62], [-w * 0.42, h * 0.82], [-w * 0.2, h * 0.97], [0, h], [w * 0.2, h * 0.97], [w * 0.42, h * 0.82], [w * 0.5, h * 0.62], [w * 0.24, h * 0.585], [0, h * 0.575], [-w * 0.24, h * 0.585]];
  blob(g, cap, vgrad(g, h * 0.56, h, [0, darker(c, 0.18)], [0.4, c], [1, lighter(c, 0.24)]));
  inside(g, cap, () => { for (const [a, b, q] of [[-0.3, 0.76, 0.05], [-0.1, 0.89, 0.07], [0.15, 0.78, 0.065], [0.34, 0.7, 0.042], [0.28, 0.9, 0.04], [-0.42, 0.67, 0.035], [-0.02, 0.68, 0.04]] as const) disc(g, a * w, b * h, q * w, dot, q * w * 0.8); });
  g.restore();
}
function fern(g: Ctx, x: number, h: number, d: 1 | -1, c: string): void {
  for (const [lean, t] of [[0.5, 1], [0.95, 0.8], [-0.25, 0.84]] as const) {
    let p: V2 = [x, -1];
    for (let i = 0; i < 15; i++) {
      const u = i / 14, q: V2 = [x + d * lean * h * u * u * 0.9, h * t * (u - 0.22 * u * u * Math.abs(lean))], s = h * 0.17 * Math.sin(Math.PI * (0.16 + 0.84 * u)) + 0.6;
      line(g, [p, q], darker(c, 0.2), 0.9);
      if (i > 1) for (const e of [-1, 1]) { g.save(); g.translate(...(q as [number, number])); g.rotate(d * (0.35 - u * 0.75 * lean) + (e > 0 ? 0.35 : Math.PI - 0.35)); blob(g, [[0, 0], [s * 0.5, s * 0.19], [s, 0], [s * 0.5, -s * 0.19]], e > 0 ? c : lighter(c, 0.14)); g.restore(); }
      p = q;
    }
  }
}
function owl(g: Ctx, x: number, y: number, k: number): void {
  g.save(); g.translate(x, y); g.scale(k, k);
  for (const s of [-1, 1]) poly(g, [[s * 3, 17], [s * 7.6, 22], [s * 8, 15]], '#8a6750');
  blob(g, [[0, 0], [7, 2], [9, 10], [8, 18], [0, 20.4], [-8, 18], [-9, 10], [-7, 2]], '#8a6750');
  blob(g, [[0, 1.4], [4.6, 3], [5.4, 8], [0, 11], [-5.4, 8], [-4.6, 3]], '#e9d3b0');
  for (let j = 0; j < 3; j++) for (let i = -1; i <= 1; i++) line(g, [[i * 2.8 - 0.8, 8.4 - j * 2.5], [i * 2.8, 7.6 - j * 2.5], [i * 2.8 + 0.8, 8.4 - j * 2.5]], '#a07b58', 0.5);
  for (const s of [-1, 1]) { blob(g, [[s * 7, 4], [s * 9.8, 9], [s * 8.6, 14], [s * 6.2, 9]], '#6d4f3f'); disc(g, s * 3.5, 14.4, 3.9, '#f6e7c8'); disc(g, s * 3.4, 14.4, 2.1, '#ffc94f'); disc(g, s * 3.4, 14.4, 1.25, INK); disc(g, s * 3.4 - 0.5, 15, 0.4, '#fff'); disc(g, s * 2.4, -0.2, 1.2, '#e0a23c', 0.8); }
  poly(g, [[-1.1, 13], [1.1, 13], [0, 10.6]], '#e0a23c');
  g.restore();
}
/** 奥行きのある大木。枝葉は絵の端まで広がり、幹で地面につながる */
function giant(g: Ctx, x: number, d: 1 | -1, seed: number, hole: number): void {
  const r = rng(seed), bark = '#5a4448', hi = '#80646a';
  g.fillStyle = hgrad(g, x - 16, x + 16, [0, d > 0 ? darker(bark, 0.2) : hi], [0.55, bark], [1, d > 0 ? hi : darker(bark, 0.2)]);
  g.beginPath(); g.moveTo(x - 25, -4); g.quadraticCurveTo(x - 12, 12, x - 11, 44); g.lineTo(x - 10, 128); g.lineTo(x + 10, 128); g.lineTo(x + 11, 44); g.quadraticCurveTo(x + 12, 12, x + 25, -4); g.fill();
  for (const [y0, dx, dy, w] of [[70, 34, 22, 6.4], [92, 26, 22, 5.4], [84, -20, 20, 5.2]] as const) { g.strokeStyle = bark; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + d * dx * 0.45, y0 + dy * 0.35, x + d * dx, y0 + dy); g.stroke(); }
  for (let i = 0; i < 34; i++) { const a = x + range(r, -9, 9), b = range(r, 2, 108); line(g, [[a, b], [a + range(r, -0.7, 0.7), b + range(r, 4, 12)]], alpha(i % 2 ? '#3b2c33' : '#9a7c7e', 0.55), range(r, 0.4, 0.9)); }
  if (hole) { disc(g, x, hole, 7.6, '#3d2c30', 9.4); disc(g, x, hole, 6, rgrad(g, x, hole - 1, 9, [0, '#fff4c8'], [0.6, GLOW], [1, '#ee9a3c']), 7.8); disc(g, x + 0.6, hole - 4.2, 2.8, '#7a5140', 3.2); for (const s of [-1, 1]) { disc(g, x + 0.6 + s * 1.7, hole - 0.8, 0.9, '#7a5140', 1.7, -s * 0.2); disc(g, x + 0.6 + s, hole - 3.6, 0.42, INK); } }
  foliage(g, r, [...puffs(r, x - d * 8, 134, 44, 22, 22, [9, 14]), ...puffs(r, x + d * 30, 112, 25, 13, 12, [7, 10]), ...puffs(r, x - d * 24, 108, 22, 14, 10, [7, 10])], LEAF, 1.5, 0.9);
}
function cottage(g: Ctx, x: number, k: number): void {
  g.save(); g.translate(x, 0); g.scale(k, k);
  rect(g, -14, -3, 28, 21, '#8d7462'); rect(g, 7, 26, 5, 16, '#6d5650'); rect(g, 6, 40, 7, 2.4, '#54423f');
  poly(g, [[-19, 16], [19, 16], [0, 38]], '#4d3b50'); poly(g, [[-19, 16], [0, 38], [2.4, 36], [-14, 16]], '#6d5470');
  for (const a of [-8.4, 8.4]) { rect(g, a - 4, 5, 8, 8.4, '#4d3b3b', 0.6); rect(g, a - 3.2, 5.8, 6.4, 6.8, GLOW); line(g, [[a, 5.8], [a, 12.6]], '#4d3b3b', 0.7); line(g, [[a - 3.2, 9.2], [a + 3.2, 9.2]], '#4d3b3b', 0.7); }
  disc(g, 0, 24.6, 3.4, '#4d3b3b'); disc(g, 0, 24.6, 2.6, GLOW); rect(g, -3, -3, 6, 13, '#4d3b3b', 1.4); disc(g, 1.6, 4, 0.6, GLOW);
  g.restore();
}

export const foxArt: SampleArt = {
  id: 'fox', title: 'キツネの あかり', coverColor: '#27385f', light: 'night',
  layers: [
    {
      name: 'きのこの しげみ', foot: 0, lamps: [{ x: -103, y: 30, color: '#ffb488', power: 0.8 }, { x: 101, y: 25, color: '#9fe6ff', power: 0.8 }],
      draw(g) {
        const r = rng(61), top = (x: number): number => 9 + 6 * (x / 150) ** 2 + 1.4 * Math.sin(x * 0.09);
        fern(g, -136, 44, 1, '#3d7a5c'); fern(g, 138, 40, -1, '#3d7a5c'); fern(g, -56, 22, -1, '#4f8d63'); fern(g, 62, 21, 1, '#4f8d63');
        grass(g, r, -150, 150, top, [5, 13], MOSS);
        mushroom(g, -103, 48, 46, '#d64a3a', '#fff3e0', 0.03); mushroom(g, -75, 29, 27, '#e0624a', '#fff3e0', -0.09); mushroom(g, -126, 25, 22, '#d64a3a', '#fff3e0', 0.12);
        mushroom(g, 101, 41, 40, '#5fb7cf', '#eafcff', -0.03); mushroom(g, 124, 27, 25, '#7cc7d6', '#eafcff', -0.12); mushroom(g, 77, 23, 21, '#6fbfd2', '#eafcff', 0.1);
        band(g, top, vgrad(g, 0, 16, [0, '#29503f'], [1, '#4d7f57']));
        grass(g, r, -150, 150, (x) => top(x) - 5, [3, 7], MOSS.slice(1), 1.4);
        for (let i = 0; i < 44; i++) { const x = range(r, -146, 146); flower(g, x, top(x) - range(r, 1, 7), range(r, 1.2, 2.1), pick(r, ['#fffaf0', '#cfe4ff', '#ffd6e2']), '#f2c14e', 5, r() * 6); }
      },
    },
    {
      name: 'キツネと ランプ', foot: 26, lamps: [{ x: 58, y: 26, power: 1.3 }, { x: -14, y: 34, power: 0.4 }],
      draw(g) {
        const r = rng(62), top = (x: number): number => 11 + 5 * Math.exp(-((x / 52) ** 2)) + 2 * (x / 150) ** 2 + Math.sin(x * 0.07 + 1);
        grass(g, r, -150, 150, top, [3, 8], MOSS);
        fox(g, 13);
        // 切り株とランプ
        rect(g, 45, 6, 26, 12, '#7b5c50', 1.4); for (let i = 0; i < 12; i++) line(g, [[46.6 + i * 2.1, 7], [46.2 + i * 2.15, 16]], alpha(i % 2 ? '#543d38' : '#a08070', 0.7), 0.6);
        disc(g, 58, 18, 13.4, '#d9b98c', 3.4); disc(g, 58, 18, 9, '#c9a474', 2.2); disc(g, 58, 18, 4.6, '#d9b98c', 1.1);
        lamp(g, 58, 18.6, 1.12);
        hedgehog(g, -58, 13.6, 1.24);
        band(g, (x) => top(x) - 2, vgrad(g, 0, 16, [0, '#2a5243'], [1, '#4a7d5b']));
        grass(g, r, -150, 150, (x) => top(x) - 5, [2.4, 6], MOSS.slice(1), 1.5);
        for (let i = 0; i < 26; i++) { const x = range(r, -146, 146); disc(g, x, top(x) - range(r, 3, 8), range(r, 0.8, 1.5), pick(r, ['#d8703a', '#e8a53c', '#b9502f']), 0.8, r() * 3); }
      },
    },
    {
      name: '森の 大木', foot: 50, lamps: [{ x: -117, y: 57, power: 0.9 }],
      draw(g) {
        const r = rng(63), top = (x: number): number => 11 + 8 * (x / 150) ** 2 + 1.5 * Math.sin(x * 0.06);
        giant(g, -117, 1, 17, 57); giant(g, 121, -1, 18, 0);
        owl(g, 90, 91, 1.12);
        for (const [x, a, b] of [[-58, 26, 12], [52, 24, 11], [-14, 20, 9], [22, 17, 8]] as const) foliage(g, r, puffs(r, x, 11, a, b, 11, [4.6, 7]), LEAF, 1.1, 1);
        band(g, top, vgrad(g, 0, 18, [0, '#1f4545'], [1, '#356a5e']));
        grass(g, r, -150, 150, (x) => top(x) - 2, [3, 7], LEAF.slice(1), 1.3);
      },
    },
    {
      name: '小屋と 森の影', foot: 70, lamps: [{ x: -40, y: 21, power: 1 }],
      draw(g) {
        const r = rng(64);
        for (const [c, l, y, h0, h1, n] of [['#3f6d8c', '#6f9ab4', 14, 34, 62, 26], ['#2b546e', '#4f7f98', 6, 26, 50, 24]] as const) for (let i = 0; i < n; i++) { const x = -150 + (i / (n - 1)) * 300 + range(r, -4, 4), v = Math.abs(x) / 150; if (c === '#2b546e' && Math.abs(x + 40) < 34) continue; fir(g, r, x, y - 4, range(r, h0, h1) * (0.68 + 0.5 * v), c, l); }
        band(g, (x) => 13 + 2.4 * Math.sin(x * 0.04 + 1), vgrad(g, 0, 16, [0, '#1e4356'], [1, '#346277']));
        g.save(); g.translate(0, 9); cottage(g, -40, 1.16); g.restore();
        band(g, (x) => 9 + 1.6 * Math.sin(x * 0.06 + 2), vgrad(g, -2, 11, [0, '#1b3d4f'], [1, '#2e5a6d']));
      },
    },
    {
      name: '満月の 夜空', foot: 86, lamps: [{ x: 36, y: 100, color: '#ffe2a0', power: 1.5 }, { x: 58, y: 84, color: '#ffe2a0', power: 1 }],
      draw(g) {
        const r = rng(65);
        rect(g, -152, -4, 304, 145, vgrad(g, 0, 139, [0, '#6fa0b5'], [0.28, '#3f6f98'], [0.66, '#2b467e'], [1, '#1d2656']));
        disc(g, 46, 92, 96, rgrad(g, 46, 92, 96, [0, 'rgba(255,240,196,0.75)'], [0.32, 'rgba(214,226,220,0.34)'], [1, 'rgba(120,160,200,0)']));
        stars(g, r, 130, -148, 30, 148, 135);
        disc(g, 46, 92, 29, rgrad(g, 38, 100, 46, [0, '#fffbe6'], [0.6, '#ffefb8'], [1, '#f2d488']));
        for (const [x, y, q] of [[36, 98, 5.4], [54, 101, 3.6], [51, 84, 6.4], [36, 81, 3.4], [62, 91, 3], [44, 110, 2.8]] as const) disc(g, x, y, q, alpha('#dfba6c', 0.42), q * 0.88);
        line(g, [[-104, 118], [-70, 104]], alpha('#fffbe0', 0.9), 0.7); disc(g, -70, 104, 1.5, '#fffbe0'); line(g, [[-96, 116], [-74, 106.4]], alpha('#fffbe0', 0.5), 1.6);
        for (const [x, y, w] of [[78, 78, 62], [-96, 82, 70], [10, 72, 44], [-30, 118, 40], [120, 112, 46]] as const) { for (const [dx, dy, k] of [[0, 0, 1], [w * 0.14, 4.4, 0.6], [-w * 0.16, -3.6, 0.6]] as const) rect(g, x + dx - (w * k) / 2, y + dy - 2.6, w * k, 5.2, alpha('#a9c4dc', 0.62), 2.6); }
      },
    },
  ],
  ground(g) {
    const r = rng(66), W = 210, H = 270;
    rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#4f8059'], [0.5, '#3b6b55'], [1, '#2c5550']));
    for (let i = 0; i < 90; i++) disc(g, range(r, -W, W), range(r, 0, H), range(r, 14, 46), alpha(pick(r, ['#5f9462', '#2e5a4c', '#6fa26a', '#355f52']), 0.22), range(r, 5, 16));
    // 月あかりの小道
    g.fillStyle = alpha('#d9d8a4', 0.4); g.beginPath(); g.moveTo(24, 0); g.bezierCurveTo(40, 60, -46, 110, -30, 180); g.bezierCurveTo(-24, 210, -40, 240, -44, 270); g.lineTo(-24, 270); g.bezierCurveTo(-14, 236, -2, 210, -4, 180); g.bezierCurveTo(-8, 120, 92, 70, 78, 0); g.fill();
    for (let i = 0; i < 150; i++) { const t = r(), x = 48 - 74 * t + 14 * Math.sin(t * 7) + range(r, -18, 18), y = t * H; disc(g, x, y, range(r, 0.8, 2.6), alpha(pick(r, ['#e9e3bb', '#b9c08c', '#9fae7e']), 0.75), range(r, 0.6, 1.5)); }
    for (let i = 0; i < 2100; i++) { const x = range(r, -W, W), y = range(r, 0, H); line(g, [[x, y], [x + range(r, -0.9, 0.9), y + range(r, 1.4, 3.8)]], alpha(pick(r, MOSS), 0.6), 0.5); }
    for (let i = 0; i < 120; i++) flower(g, range(r, -W, W), range(r, 0, H), range(r, 1.1, 2.2), pick(r, ['#fffaf0', '#cfe4ff', '#ffd6e2']), '#f2c14e', 5, r() * 6);
    for (let i = 0; i < 90; i++) disc(g, range(r, -W, W), range(r, 0, H), range(r, 1.2, 2.4), pick(r, ['#d8703a', '#e8a53c', '#b9502f']), 1.1, r() * 3);
    text(g, 'まんげつの よる、', -92, 34, { size: 9.4, color: '#fff6dc', font: MARU, weight: 700, track: 0.04, outline: ['#2f5a4a', 0.8] });
    text(g, 'キツネは あかりを ともしました。', -92, 20, { size: 8.2, color: '#fff6dc', font: MARU, weight: 700, track: 0.02, outline: ['#2f5a4a', 0.8] });
  },
};
