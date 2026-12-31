/** 見開き1「しょうかん」— 召喚の間。立ち上がる魔法陣の前で呪文を唱えたら、ちいさいのが来た */
import { MIN, alpha, clipped, disc, grain, lighter, line, masonry, pick, poly, polyPath, range, rect, rng, text, vgrad } from '../../art/brush.ts';
import { stars } from '../../art/props.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { BulbSpec, SpreadSpec } from '../../core/types.ts';
import type { V2 } from '../../core/vec.ts';
import type { SceneBuilder } from '../builder.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { CYAN, GOLD, INK, MAGENTA, STONE, VIOLET, bat, book, candle, cat, crystals, ghost, glow, lancet, mage, magicCircle, mimic, potion, shape, skull, slabs, slime, sym } from './draw.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const WALL = '#5a5088', WALL_D = '#463d70', TRIM = '#8478b8';
const GLASS = [CYAN, VIOLET, MAGENTA, '#4d7dff', '#ffd76a'] as const;

function ground(g: Ctx, s: Sheet): void {
  const r = rng(201);
  slabs(g, 202, W, H, STONE, '#251f40');
  disc(g, 0, 128, 150, alpha('#2a7fd0', 0.22)); disc(g, 0, 128, 112, alpha('#4fd8ff', 0.16));
  magicCircle(g, 0, 128, 104, { color: CYAN, accent: MAGENTA, seed: 9, w: 1.5 });
  for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = range(r, 30, 160); disc(g, Math.cos(a) * d, 128 + Math.sin(a) * d * 0.9, range(r, 0.4, 1.1), alpha(pick(r, [CYAN, '#ffffff', MAGENTA]), range(r, 0.4, 0.9))); }
  // 床に散らばった失敗作
  for (const [x, y, a] of [[160, 26, 0.3], [130, 12, -0.4], [182, 58, 0.8], [-186, 70, -0.6]] as const) {
    g.save(); g.translate(x, y); g.rotate(a); rect(g, -10, -7, 20, 14, '#e8dcc0', 0.6); magicCircle(g, 0, 0, 5.2, { color: '#8a6a52', flat: true, w: 0.35, seed: x }); line(g, [[-7, -5], [7, 5]], '#c9364a', 0.9); line(g, [[-7, 5], [7, -5]], '#c9364a', 0.9); g.restore();
  }
  text(g, '「我が声に応えよ！」', -112, 24, { size: 9, color: '#f2e6ff', font: MIN, weight: 700, track: 0.02 });
  text(g, '……ちいさいのが来た。', -108, 11, { size: 9, color: '#f2e6ff', font: MIN, weight: 700, track: 0.02 });
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, alpha(INK, 0)], [0.7, alpha(INK, 0.1)], [1, alpha(INK, 0.4)]));
  grain(s, 0.1);
}

/** いちばん手前: ろうそくと本と小物 */
function clutter(g: Ctx, s: Sheet): void {
  const r = rng(203);
  rect(g, -150, 0, 300, 3, '#3a3160');
  for (const [x, h, w] of [[-143, 24, 7], [-134, 16, 8], [-68, 19, 7], [-20, 13, 7], [22, 17, 7], [74, 23, 7], [82, 13, 7.6], [143, 21, 7.4]] as const) candle(g, x, 1, w, h);
  let y = 1;
  for (const [w, h, c] of [[30, 6, '#7c2f4f'], [26, 5, '#2f5f7c'], [28, 6.4, '#5b7c3a']] as const) { book(g, -110, y, w, h, c); y += h; }
  skull(g, -109, y - 0.4, 13);
  book(g, 112, 1, 30, 6.6, '#3f3a8a'); book(g, 113, 7.4, 25, 5.4, '#8a4a2f');
  cat(g, 113, 12.4, 23, -1);
  potion(g, -50, 1, 10, MAGENTA); potion(g, -38, 1, 8, '#7dff9e'); potion(g, 50, 1, 9.4, CYAN);
  crystals(g, r, -88, 1, 12, [VIOLET, MAGENTA]); crystals(g, r, 132, 1, 10, [CYAN, VIOLET]); crystals(g, r, 62, 1, 7, [VIOLET, CYAN]);
  grain(s, 0.08);
}

/** 行列の通る段。上端は平ら */
function ledge(g: Ctx, s: Sheet): void {
  const r = rng(204);
  clipped(g, () => { g.beginPath(); g.rect(-140, 0, 280, 12); }, () => masonry(g, r, -140, 0, 280, 12, WALL_D, 14, 6, 0.14));
  rect(g, -141, 10.4, 282, 2.6, TRIM, 0.4);
  for (let x = -132; x < 136; x += 12) { line(g, [[x, 2.4], [x + 4, 6], [x + 8, 2.4]], alpha(CYAN, 0.8), 0.7); }
  grain(s, 0.08);
}

/** 祭壇。左に見習い、右に浮かぶ本 */
function altar(g: Ctx, s: Sheet): void {
  const r = rng(205);
  for (const [w, y, h] of [[92, 0, 9], [80, 8, 8]] as const) { clipped(g, () => { g.beginPath(); g.rect(-w, y, 2 * w, h); }, () => masonry(g, r, -w, y, 2 * w, h, WALL_D, 16, 5, 0.12)); rect(g, -w - 1, y + h - 2, 2 * w + 2, 2.4, TRIM, 0.4); }
  mage(g, { x: -37, y: 16, h: 66, dir: 1, mood: 'cast' });
  // 書見台と、ひとりでにめくれる本
  poly(g, [[30, 16], [62, 16], [56, 21], [50, 24], [50, 42], [60, 47], [32, 47], [42, 42], [42, 24], [36, 21]], vgrad(g, 16, 47, [0, '#4d2f2a'], [1, '#8a5a3f']));
  rect(g, 30, 45.6, 32, 3, GOLD, 0.8);
  for (const k of [-1, 1]) {
    shape(g, [[46, 52], [46 + k * 10, 57], [46 + k * 23, 54], [46 + k * 23, 74], [46 + k * 10, 78], [46, 73]], '#7c2f4f');
    shape(g, [[46, 54], [46 + k * 10, 59], [46 + k * 21.4, 56.4], [46 + k * 21.4, 73], [46 + k * 10, 76.4], [46, 72]], vgrad(g, 54, 76, [0, '#ffe9b0'], [1, '#fffdf0']));
    for (let i = 0; i < 4; i++) line(g, [[46 + k * 5, 60.4 + i * 3.4], [46 + k * 18, 60.8 + i * 3.4 - 1.4]], '#b08a5a', 0.6);
  }
  rect(g, 43, 47, 6, 7, '#7c2f4f');
  glow(g, 46, 66, 26, '#fff2b0', 0.7);
  for (const [x, a] of [[34, 0.3], [58, -0.24]] as const) { line(g, [[46, 74], [x, 92]], alpha(CYAN, 0.9), 1.6); g.save(); g.translate(x, 92); g.rotate(a); rect(g, -5, -6.4, 10, 12.8, '#f7edd0', 0.6); magicCircle(g, 0, 0, 3.9, { color: MAGENTA, flat: true, w: 0.35, seed: x }); g.restore(); }
  grain(s, 0.08);
}

/** 立ち上がった魔法陣。線のあいだは切り抜き */
function ring(g: Ctx, s: Sheet): void {
  const r = rng(206);
  magicCircle(g, 0, 72, 58, { color: CYAN, accent: MAGENTA, base: '#2a1f56', seed: 21, w: 1.15, rot: 0 });
  rect(g, -34, 0, 68, 17, '#2a1f56', 3);
  for (const x of [-24, -8, 8, 24]) line(g, [[x - 5, 4], [x, 12], [x + 5, 4]], CYAN, 1);
  rect(g, -152, 0, 304, 4, '#2a1f56');
  for (const [x, h] of [[-138, 30], [-104, 40], [-72, 27], [72, 28], [104, 42], [138, 32]] as const) crystals(g, r, x, 2, h * 0.86, Math.abs(x) > 90 ? [VIOLET, '#6f8bff', VIOLET] : [CYAN, VIOLET, MAGENTA]);
  grain(s, 0.07);
}

/** 奥の壁: 大きな月の窓と、とがった窓 */
function nave(g: Ctx, s: Sheet): void {
  const r = rng(207);
  const wall: V2[] = [[-160, 0], [160, 0], [160, 78], [150, 86], [142, 78], [112, 78], [112, 100], [104, 110], [96, 100], [96, 92], [64, 92], [64, 118], [0, 152], [-64, 118], [-64, 92], [-96, 92], [-96, 100], [-104, 110], [-112, 100], [-112, 78], [-142, 78], [-150, 86], [-160, 78]];
  clipped(g, polyPath(g, wall), () => {
    masonry(g, r, -162, 0, 324, 156, WALL, 15, 6.4, 0.13);
    rect(g, -162, 0, 324, 156, vgrad(g, 0, 156, [0, alpha(INK, 0.35)], [0.5, alpha(INK, 0)]));
    rect(g, -162, 0, 324, 7, WALL_D);
  });
  line(g, [[-64, 118], [0, 152], [64, 118]], TRIM, 3.4);
  for (const x of [-151, -104, 104, 151]) { rect(g, x - 9, 0, 18, Math.abs(x) > 120 ? 78 : 99, lighter(WALL, 0.08)); rect(g, x + 3, 0, 6, Math.abs(x) > 120 ? 78 : 99, alpha(INK, 0.22)); const y = Math.abs(x) > 120 ? 77 : 98; poly(g, [[x - 11, y], [x + 11, y], [x, y + 24]], '#3b2f70'); rect(g, x - 11.4, y - 2, 22.8, 3, TRIM, 0.5); disc(g, x, y + 24.6, 2, GOLD); }
  for (const x of [-64, 64]) { rect(g, x - 6, 0, 12, 116, lighter(WALL, 0.1)); rect(g, x - 7, 113, 14, 4, TRIM, 0.5); poly(g, [[x - 7.6, 117], [x + 7.6, 117], [x, 137]], '#3b2f70'); disc(g, x, 137.6, 1.8, GOLD); }
  for (const x of [-127, 127]) lancet(g, r, x, 22, 17, 46, GLASS);
  for (const x of [-84, 84]) lancet(g, r, x, 22, 18, 60, GLASS);
  // 月の窓
  disc(g, 0, 82, 47, TRIM); disc(g, 0, 82, 43.4, INK);
  clipped(g, () => { g.beginPath(); g.arc(0, 82, 42, 0, 7); }, () => {
    rect(g, -44, 38, 88, 88, vgrad(g, 40, 124, [0, '#5a3fb0'], [0.5, '#2f3f9c'], [1, '#1c2466']));
    stars(g, r, 40, -42, 42, 42, 122);
    disc(g, 0, 88, 27, alpha('#fff2c0', 0.25)); disc(g, 0, 88, 22, '#fff3c4'); disc(g, -6, 94, 4, alpha('#e2c98a', 0.6)); disc(g, 8, 84, 5.4, alpha('#e2c98a', 0.5)); disc(g, 2, 98, 2.6, alpha('#e2c98a', 0.5));
  });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; line(g, [[Math.cos(a) * 24, 82 + Math.sin(a) * 24], [Math.cos(a) * 43, 82 + Math.sin(a) * 43]], TRIM, 2); }
  g.strokeStyle = TRIM; g.lineWidth = 2; g.beginPath(); g.arc(0, 82, 24, 0, 7); g.stroke();
  sym(g, () => bat(g, 26, 128, 8)); bat(g, 0, 140, 7);
  grain(s, 0.08);
}

const minion = (kind: 'slime' | 'ghost' | 'mimic') => (g: Ctx, s: Sheet): void => {
  rect(g, -9, 0, 18, 1.6, '#3a3160', 0.5);
  if (kind === 'slime') slime(g, 0, 1, 9.4);
  if (kind === 'ghost') ghost(g, 0, 1, 9.4);
  if (kind === 'mimic') mimic(g, 0, 1, 9);
  grain(s, 0.06);
};

export function buildSummon(b: SceneBuilder): SpreadSpec {
  const V = { on: 'gutter', alpha: ALPHA, beta: BETA } as const;
  const groundId = b.print('g1', [-W, 0, W, H], ground, 7);
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -12], color, power });
  return {
    id: 'summon',
    title: '召喚',
    ground: groundId,
    gapDeg: 2.2,
    light: 'night',
    mechanisms: [
      b.facade({ id: 'clutter', ...V, y: 34, rect: [-152, 0, 152, 42], draw: clutter, margin: 1.1, round: 0.8, ppmm: 9 }),
      b.facade({ id: 'ledge', ...V, level: true, y: 68, rect: [-144, 0, 144, 15], draw: ledge, margin: 0.9, round: 0.5, ppmm: 9 }),
      b.facade({ id: 'altar', ...V, y: 100, rect: [-96, 0, 96, 108], draw: altar, margin: 1.2, round: 0.8, ppmm: 10 }),
      b.facade({ id: 'ring', ...V, y: 146, rect: [-156, 0, 156, 134], draw: ring, margin: 0.9, round: 0.5, ppmm: 8 }),
      b.facade({ id: 'nave', ...V, y: 226, rect: [-166, 0, 166, 156], draw: nave, margin: 1.3, ppmm: 7 }),
    ],
    train: {
      on: 'ledge', y: 15.2, from: -92, to: 128,
      cars: (['slime', 'ghost', 'mimic'] as const).map((k) => ({ base: 12, gap: 14, part: b.piece(`pet_${k}`, [-15, -1, 15, 20], minion(k), { ppmm: 12 }) })),
    },
    confetti: { count: 240, colors: ['#5fe9ff', '#c9a6ff', '#ff8fd0', '#fff2b0'], size: 3.6, seed: 12 },
    bulbs: [
      bulb('k1', 'clutter.A', -139, 26, '#ffb45e', 0.4), bulb('k2', 'clutter.B', 78, 25, '#ffb45e', 0.4), bulb('k3', 'clutter.A', -44, 20, '#ffb45e', 0.35),
      bulb('r1', 'ring.A', -30, 74, '#4fc8ff', 0.7), bulb('r2', 'ring.B', 30, 74, '#9f7bff', 0.7),
      bulb('r3', 'ring.A', -104, 24, '#a77bff', 0.6), bulb('r4', 'ring.B', 104, 24, '#a77bff', 0.6),
      bulb('n1', 'nave.A', -20, 88, '#ffe9b0', 0.9), bulb('n2', 'nave.A', -100, 46, '#7fb0ff', 0.6), bulb('n3', 'nave.B', 100, 46, '#ff8fd8', 0.6),
    ],
  };
}
