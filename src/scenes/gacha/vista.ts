/** 見開き1「旅立ちの丘」— 草原と遺跡の見晴らし。大きな石の輪の向こうに、知らない空がひろがる */
import { clipped, grain, pick, range, rect, rgrad, rng, text } from '../../art/brush.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { BulbSpec, SpreadSpec } from '../../core/types.ts';
import type { SceneBuilder } from '../builder.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { GOLD, MIN, TAU, type P, alpha, at, blade, board, campfire, cel, circle, cloudBank, column, compass, crag, disc, hill, menhir, ring, star, starRow, stoneRing, stroke, trace, turf, unit, vgrad, wildflower, windTree } from './land.ts';
import { PITY, RATES } from './roster.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const DAYCLOUD = { a: '#ffffff', d: '#cfe2ee', i: '#8fb0c8', h: '#ffffff' };

function ground(g: Ctx, s: Sheet): void {
  const r = rng(601), G = ['#86bb66', '#98cb72', '#79af62', '#a8d67e'];
  rect(g, -W, 0, 2 * W, H, '#8bc06a');
  for (let i = 0; i < 260; i++) disc(g, range(r, -W, W), range(r, 0, H), range(r, 8, 26), alpha(pick(r, G), 0.35), range(r, 4, 12), range(r, -0.4, 0.4));
  // 丘をのぼる小道と、遺跡の床
  const road: P[] = [[-30, -6], [-10, 26], [18, 54], [8, 86], [0, 110]];
  for (const [w, c] of [[30, '#6f9d58'], [27, '#ead9ae'], [15, '#f3e8c8']] as const) { trace(g, road, false); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  for (let i = 0; i < 60; i++) disc(g, range(r, -24, 26), range(r, 0, 96), range(r, 0.6, 1.8), alpha('#c9b283', 0.7), 0.9);
  disc(g, 0, 150, 66, '#5f8f55'); disc(g, 0, 150, 64, '#d9d8cc');
  clipped(g, () => circle(g, 0, 150, 64), () => {
    for (let k = 1; k < 5; k++) { ring(g, 0, 150, k * 15, 0.8, '#a9aca8'); for (let i = 0; i < 6 + k * 4; i++) { const a = (i / (6 + k * 4)) * TAU + k; stroke(g, [[Math.cos(a) * k * 15, 150 + Math.sin(a) * k * 15], [Math.cos(a) * (k + 1) * 15, 150 + Math.sin(a) * (k + 1) * 15]], '#a9aca8', 0.8); } }
    for (let i = 0; i < 40; i++) { const a = r() * TAU, q = range(r, 20, 64); disc(g, Math.cos(a) * q, 150 + Math.sin(a) * q, range(r, 2, 6), alpha('#9cc47a', 0.6), range(r, 1.4, 4)); }
  });
  ring(g, 0, 150, 46, 2, GOLD); ring(g, 0, 150, 42.6, 0.7, GOLD);
  compass(g, 0, 150, 40, '#f7e6b0', GOLD, '#94702c', 0.7);
  // 草と花
  for (let i = 0; i < 1500; i++) { const x = range(r, -W, W), y = range(r, 0, H); if (Math.hypot(x, y - 150) < 66 || (y < 100 && Math.abs(x - 2) < 20)) continue; blade(g, r, x, y, range(r, 2.4, 5), pick(r, ['#b9e08a', '#6aa257', '#9bd077', '#5c9550'])); }
  for (let i = 0; i < 90; i++) { const x = range(r, -W + 6, W - 6), y = range(r, 6, H - 6); if (Math.hypot(x, y - 150) < 68 || (y < 100 && Math.abs(x - 2) < 24) || (x < -52 && x > -196 && y > 14 && y < 46)) continue; wildflower(g, x, y, range(r, 1.8, 3.2), pick(r, ['#ffffff', '#8fc6ff', '#ffd2ec', '#fff0a0'])); }
  for (const [t, y] of [['風のむくほうへ 歩いてきました。', 38], ['この先は、星が 教えてくれるそうです。', 25]] as const) text(g, t, -192, y, { size: 7.4, color: '#234a34', font: MIN, weight: 800, align: 'left', track: 0.03, outline: [alpha('#e4f4c4', 0.8), 0.7] });
  grain(s, 0.09);
}

/** 輪の向こうの景色 */
function world(g: Ctx, x: number, y: number, R: number): void {
  const r = rng(611);
  rect(g, x - R, y - R, 2 * R, 2 * R, vgrad(g, y - R, y + R, [0, '#fff3cf'], [0.36, '#bfe9ee'], [0.7, '#6cc0e4'], [1, '#2f86c6']));
  disc(g, x + 24, y + 4, 40, rgrad(g, x + 24, y + 4, 40, [0, alpha('#fffbe0', 1)], [0.3, alpha('#fff3b8', 0.7)], [1, alpha('#fff3b8', 0)]));
  for (const [cx, cy, w] of [[-30, 36, 20], [34, 44, 16], [2, 52, 12], [-48, 14, 14]] as const) for (const [dx, dy, q] of [[-0.5, 0, 0.36], [0, 0.18, 0.5], [0.5, 0, 0.34], [0.9, -0.08, 0.2], [-0.9, -0.08, 0.2]] as const) disc(g, x + cx + dx * w, y + cy + dy * w, q * w, alpha('#ffffff', 0.92), q * w * 0.62);
  // 遠い山なみ
  for (const [c, h, q] of [['#a9c8dc', 22, 0.05], ['#86aecb', 14, 0.08], ['#6f9fb8', 6, 0.11]] as const) { const p: P[] = []; for (let i = 0; i <= 18; i++) { const px = x - R + (2 * R * i) / 18; p.push([px, y - 14 + h * (0.5 + 0.5 * Math.sin(px * q + h) * Math.cos(px * q * 0.7)) + (i % 2 ? h * 0.35 : 0), 1]); } cel(g, [...p, [x + R, y - R, 1], [x - R, y - R, 1]], c); }
  // 空にうかぶ島と滝
  for (const [ix, iy, k] of [[-26, 14, 1], [36, 24, 0.6], [6, 32, 0.4]] as const) at(g, x + ix, y + iy, k, () => {
    cel(g, [[-15, 0, 1], [15, 0, 1], [9, -8, 1], [4, -10, 1], [1, -20, 1], [-4, -12, 1], [-9, -8, 1]], '#a79fb0', { ink: '#5f6a86', w: 0.6, inside: () => cel(g, [[2, 0, 1], [16, 0, 1], [2, -22, 1]], '#7f7d98') });
    rect(g, 6, -26, 2.4, 26, alpha('#ffffff', 0.85));
    turf(g, 612 + ix, -16, 16, 0, 3.4, 'day');
    column(g, -6, 2, 3, 10, 'day', false); column(g, 2, 2, 3, 7, 'day'); rect(g, -8, 13, 8, 2, '#eef0e6');
  });
  // 海と、手前の丘
  rect(g, x - R, y - R, 2 * R, R - 12, vgrad(g, y - R, y - 12, [0, '#3f9fc4'], [1, '#9fe0e4']));
  for (let i = 0; i < 40; i++) { const px = x + range(r, -R, R), py = y - range(r, 13, 40); rect(g, px, py, range(r, 2, 9), 0.6, alpha('#ffffff', 0.7)); }
  g.save(); g.translate(0, y - R); hill(g, 613, x - R, x + R, (q) => 26 + 9 * Math.sin((q - x) * 0.05 + 2), 'day', { flowers: 10 }); g.restore();
}

function vista(g: Ctx, s: Sheet): void {
  // 左右の岩の柱
  crag(g, 621, -120, 42, 96, 'day'); crag(g, 622, 122, 44, 80, 'day'); crag(g, 623, -84, 22, 54, 'day'); crag(g, 624, 88, 20, 46, 'day');
  column(g, -130, 97, 8, 30, 'day', false); column(g, -110, 97, 8, 22, 'day'); rect(g, -136, 129, 13, 3, '#eef0e6', 0.6);
  windTree(g, 625, 120, 82, 56, -1, ['#a8dc8c', '#6db07c', '#cdf0a4', '#3f6e58']);
  // 石の輪と、その中の空
  clipped(g, () => circle(g, 0, 92, 68), () => world(g, 0, 92, 68));
  stoneRing(g, 0, 92, 82, 66, 'day', 626);
  for (const [a, sz] of [[2.5, 1], [0.5, 0.8], [4, 0.7], [5.6, 0.9]] as const) { const x = Math.cos(a) * 77, y = 92 + Math.sin(a) * 77; for (let i = 0; i < 7; i++) disc(g, x + Math.cos(i * 2.4) * 4 * sz, y + Math.sin(i * 2.4) * 3 * sz, 2.6 * sz, i % 2 ? '#7fb562' : '#a4d47c', 2 * sz); }
  // 輪の上の紋
  disc(g, 0, 174, 9.4, '#8f7030'); disc(g, 0, 174, 8.6, GOLD); disc(g, 0, 174, 6.8, '#2f6f8c'); star(g, 0, 174, 5.4, '#e6fbff', { n: 4, k: 0.36 });
  cloudBank(g, 627, -154, 154, (x) => 12 + 20 * Math.min(1, Math.abs(x) / 110), DAYCLOUD);
  grain(s, 0.07);
}

function hills(g: Ctx, s: Sheet): void {
  const top = (x: number): number => 5 + 21 * Math.min(1, Math.max(0, (Math.abs(x) - 34) / 34)) ** 0.8 - 5 * Math.max(0, (Math.abs(x) - 110) / 40);
  menhir(g, -44, 5, 13, 34, 'day', '夢', 0.09); menhir(g, 45, 5, 13, 32, 'day', '刻', -0.1);
  column(g, -138, 14, 9, 34, 'day'); column(g, 139, 14, 9, 28, 'day');
  hill(g, 631, -152, 152, top, 'day', { flowers: 34 });
  unit(g, 'nemuri', -92, 25, 0.8); unit(g, 'second', 94, 24, 0.8);
  grain(s, 0.07);
}

function ace(g: Ctx, s: Sheet): void {
  // せり出した岩
  cel(g, [[-60, 0, 1], [60, 0, 1], [54, 9, 1], [48, 11, 1], [44, 18, 1], [-42, 18, 1], [-47, 12, 1], [-55, 9, 1]], '#b9b2a4', { ink: '#5c5f70', inside: () => { cel(g, [[8, 20, 1], [64, 20, 1], [64, -2, 1], [-4, -2, 1], [14, 8, 1]], '#8a8894'); for (const x of [-40, -22, 0, 26, 40]) stroke(g, [[x, 16, 1], [x + 3, 9, 1], [x - 1, 2, 1]], alpha('#5c5f70', 0.5), 0.8); } });
  turf(g, 651, -56, 56, 16, 7, 'day');
  unit(g, 'akane', 0, 20, 0.98);
  for (const [x, c] of [[-44, '#ffffff'], [-36, '#8fc6ff'], [38, '#ffd2ec'], [46, '#ffffff']] as const) wildflower(g, x, 21, 3, c);
  grain(s, 0.07);
}

function camp(g: Ctx, s: Sheet): void {
  const line1 = (y: number, n: 3 | 4 | 5, c: string) => (q: Ctx): void => { starRow(q, -9, y, n, 2); text(q, `${RATES[n]}%`, 17, y, { size: 6.4, color: c, font: MIN, weight: 800 }); };
  board(g, -113, 16, 58, 35, (q) => { text(q, '星のめぐり', 0, 12.2, { size: 5, color: '#5e3f22', font: MIN, weight: 800, track: 0.1 }); line1(4.4, 5, '#a8661a')(q); line1(-3.6, 4, '#6b3fa8')(q); line1(-11.6, 3, '#2f66a4')(q); }, 0.03);
  board(g, 113, 15, 56, 30, (q) => { text(q, `${PITY}回目までに`, 0, 7.6, { size: 5.6, color: '#5e3f22', font: MIN, weight: 800 }); text(q, '★5が かならず', 0, -0.8, { size: 6.4, color: '#a8661a', font: MIN, weight: 800 }); text(q, '（星に 話は通してあります）', 0, -9, { size: 3.6, color: '#7a5634', font: MIN, weight: 800 }); }, -0.04);
  hill(g, 661, -152, 152, (x) => 4 + 1.6 * Math.sin(x * 0.07), 'day', { flowers: 20 });
  unit(g, 'shiitake', -62, 5, 0.27); unit(g, 'stone', 66, 5, 0.26); unit(g, 'villager', 38, 5, 0.34, -1);
  campfire(g, -30, 5, 11);
  grain(s, 0.07);
}

export function buildVista(b: SceneBuilder): SpreadSpec {
  const f = { on: 'gutter', alpha: ALPHA, beta: BETA } as const;
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -12], color, power });
  return {
    id: 'vista', title: '旅立ちの丘', light: 'morning',
    ground: b.print('g1', [-W, 0, W, H], ground, 7),
    gapDeg: 2,
    mechanisms: [
      b.facade({ id: 'vista', ...f, y: 230, rect: [-156, 0, 156, 188], draw: vista, margin: 1.3, round: 1.2, ppmm: 7 }),
      b.facade({ id: 'hills', ...f, y: 184, rect: [-156, 0, 156, 128], draw: hills, margin: 1.2, round: 1, ppmm: 8 }),
      b.facade({ id: 'ace', ...f, y: 134, rect: [-90, 0, 90, 138], draw: ace, margin: 1.2, round: 1, ppmm: 9 }),
      b.facade({ id: 'camp', ...f, y: 72, rect: [-152, 0, 152, 60], draw: camp, margin: 1.1, round: 0.8, ppmm: 9 }),
    ],
    bulbs: [bulb('w1', 'vista.A', -26, 104, '#fff0c0', 0.8), bulb('w2', 'vista.B', 30, 104, '#ffe6b0', 0.9), bulb('c1', 'camp.A', -30, 12, '#ff9a4a', 0.5), bulb('m1', 'hills.A', -44, 24, '#b79bff', 0.3), bulb('m2', 'hills.B', 45, 24, '#5fe0d0', 0.3)],
    confetti: { count: 110, colors: ['#ffffff', '#fdf3d0', '#cfeaff', '#ffe0ee', '#d8f0b8'], size: 5.2, seed: 7 },
  };
}
