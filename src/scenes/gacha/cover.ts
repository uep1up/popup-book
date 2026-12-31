/** 表紙: 流れ星のふる夜空と、眠る遺跡。金の箔押し */
import { grain, rect, rgrad, rng, text } from '../../art/brush.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { SceneBuilder } from '../builder.ts';
import { BOOK } from '../layout.ts';
import { GOLD, GOLD_D, GOLD_H, IVORY, MIN, TAU, type P, alpha, cel, cloudBank, compass, crag, disc, frame, hill, ring, star, starfield, stoneRing, stroke, twinkle, unit, vgrad, windTree } from './land.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight, O = BOOK.overhang;
const X0 = -2, X1 = W + O, Y0 = -O, Y1 = H + O, CX = (X0 + X1) / 2;
const CLOUD = { a: '#5f74b4', d: '#46589a', i: '#26346a', h: '#90a4dc' };

/** 流れ星: 頭が (x, y)、尾は右上へ */
export function meteor(g: Ctx, x: number, y: number, len: number, w: number, c: string, rot = 0.72): void {
  g.save(); g.translate(x, y); g.rotate(rot);
  const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.16, alpha(c, 0.95)); gr.addColorStop(1, alpha(c, 0));
  cel(g, [[-w * 0.5, 0], [0, w], [len, 0, 1], [0, -w]], gr);
  g.restore();
  star(g, x, y, w * 3.4, '#ffffff', { n: 4, k: 0.26, rot: 0.2 }); star(g, x, y, w * 2, GOLD_H, { n: 8, k: 0.4 });
}

function front(g: Ctx, s: Sheet): void {
  const r = rng(501);
  rect(g, X0 - 6, Y0 - 6, X1 - X0 + 12, Y1 - Y0 + 12, vgrad(g, Y0, Y1, [0, '#e9a98f'], [0.16, '#8f7cc0'], [0.42, '#3a5196'], [1, '#141d44']));
  // 天の川
  for (let i = 0; i < 9; i++) { const u = i / 8; disc(g, 30 + u * 150, 250 - u * 110, 44, rgrad(g, 30 + u * 150, 250 - u * 110, 44, [0, alpha(i % 2 ? '#7fb8f0' : '#a58be8', 0.26)], [1, alpha('#7fb8f0', 0)])); }
  starfield(g, r, 240, X0, 90, X1, Y1, 0.9);
  meteor(g, 40, 112, 170, 4.4, '#ffd27a', 0.86); meteor(g, 172, 206, 46, 1.2, '#cfe4ff', 0.86); meteor(g, 34, 188, 34, 0.9, '#d9c2ff', 0.86);
  // 星をめぐる大きな輪
  for (const [q, w, a] of [[66, 0.8, 0.9], [62.6, 0.3, 0.8], [48, 0.5, 0.75]] as const) ring(g, CX, 158, q, w, alpha(GOLD, a));
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 1.6 : 3.4; stroke(g, [[CX + Math.cos(a) * 62.6, 158 + Math.sin(a) * 62.6], [CX + Math.cos(a) * (62.6 - l), 158 + Math.sin(a) * (62.6 - l)]], GOLD, 0.45); }
  compass(g, CX, 158, 46, GOLD_H, GOLD, GOLD_D, 0.5);
  disc(g, CX, 158, 17, GOLD_D); disc(g, CX, 158, 16, '#22336a'); star(g, CX, 158, 12, GOLD_H, { n: 5, k: 0.5 });
  // 遺跡と、夜明け前の丘
  cloudBank(g, 511, X0 - 8, X1 + 8, (x) => 58 + 14 * Math.cos((x - CX) * 0.05), { ...CLOUD, a: '#7f86c4', d: '#6470b2', i: '#5562a4' });
  g.save(); g.translate(0, 14); crag(g, 512, 26, 28, 66, 'dusk'); crag(g, 513, 190, 30, 58, 'dusk'); g.restore();
  g.save(); g.translate(188, 74); windTree(g, 514, 0, 0, 34, -1, ['#8ec0b0', '#5f9490', '#b8dcc0', '#2a4552'], '#5a4a62'); g.restore();
  stoneRing(g, 27, 97, 17, 12.4, 'dusk', 515, [[0.08, 0.2]]);
  cloudBank(g, 516, X0 - 8, X1 + 8, (x) => 34 + 9 * Math.sin(x * 0.06), CLOUD);
  g.save(); g.translate(0, Y0); hill(g, 517, X0 - 6, X1 + 6, (x) => 32 + 6 * Math.sin((x - 20) * 0.028), 'dusk', { flowers: 26 }); g.restore();
  // 丘の上で空を見あげる3人
  unit(g, 'nemuri', 66, 33, 0.42); unit(g, 'akane', 106, 33, 0.5); unit(g, 'second', 146, 31, 0.42);
  // 題
  text(g, '星呼びの書', CX, 242, { size: 27, color: GOLD_H, font: MIN, weight: 800, track: 0.05, outline: ['#1a2450', 1.7] });
  text(g, '飛びだすガチャ絵本', CX, 222.6, { size: 7.4, color: IVORY, font: MIN, weight: 800, track: 0.24, outline: ['#1a2450', 0.8] });
  for (const k of [-1, 1]) { twinkle(g, CX + k * 56, 222.6, 3, GOLD_H); stroke(g, [[CX + k * 61, 222.6], [CX + k * 82, 222.6]] as P[], GOLD, 0.6); }
  frame(g, [X0 + 5, Y0 + 5, X1 - 5, Y1 - 5], { a: GOLD, d: '#6d4a18', h: GOLD_H }, 2.6, 7);
  grain(s, 0.07);
}
function back(g: Ctx, s: Sheet): void {
  const r = rng(521);
  rect(g, -X1 - 6, Y0 - 6, X1 - X0 + 12, Y1 - Y0 + 12, vgrad(g, Y0, Y1, [0, '#5c63a8'], [0.4, '#2f4588'], [1, '#141d44']));
  starfield(g, r, 200, -X1, Y0, -X0, Y1, 0.8);
  compass(g, -CX, 140, 34, GOLD_H, GOLD, GOLD_D, 0.5); ring(g, -CX, 140, 42, 0.7, GOLD); ring(g, -CX, 140, 39.6, 0.3, GOLD);
  text(g, '願いは 軽めに。', -CX, 78, { size: 7, color: IVORY, font: MIN, weight: 800, track: 0.1 });
  for (let i = 0; i < 5; i++) star(g, -CX + (i - 2) * 9, 62, 3, GOLD, { ink: GOLD_D, w: 0.4 });
  frame(g, [-X1 + 5, Y0 + 5, -X0 - 5, Y1 - 5], { a: GOLD, d: '#6d4a18', h: GOLD_H }, 2.6, 7);
  grain(s, 0.07);
}
export function drawCover(b: SceneBuilder): void {
  b.print('cover_front', [X0, Y0, X1, Y1], front, 7);
  b.print('cover_back', [-X1, Y0, -X0, Y1], back, 6);
}
