/** 見開き3「十の星」— 10の星が、10枚の札に降る。札の絵だけが、呼ぶたびに替わる */
import { grain, pick, range, rect, rgrad, rng, text } from '../../art/brush.ts';
import type { Ctx, Rect, Sheet } from '../../art/sheet.ts';
import type { BulbSpec, PartSpec, SpreadSpec, VFoldSpec } from '../../core/types.ts';
import { DEG, type V2 } from '../../core/vec.ts';
import { roundPoly } from '../../art/props.ts';
import type { SceneBuilder } from '../builder.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { CARD, GOLD, GOLD_D, GOLD_H, MIN, TAU, type P, alpha, board, cardBack, cardFront, cloudBank, column, compass, crag, disc, menhir, ring, star, starfield, stroke, unit, vgrad } from './land.ts';
import { ROSTER } from './roster.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight, STEP = 57;
const FAR = { a: '#5f6fb8', d: '#4a589e', i: '#2c3878', h: '#98a8e6' }, NEAR = { a: '#8f9edb', d: '#6f7cc0', i: '#3c4a92', h: '#d2dcff' };
/** 札の下の端の高さ */
const BACK_Y = 72, FRONT_Y = 9;

function ground(g: Ctx, s: Sheet): void {
  const r = rng(801);
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#22316e'], [0.6, '#1b2558'], [1, '#141b44']));
  // 足もとを流れる星の川
  for (let i = 0; i < 90; i++) { const u = r(), x = -W + u * 2 * W, y = 70 + 40 * Math.sin(u * 5) + range(r, -34, 34), q = range(r, 14, 40); disc(g, x, y, q, rgrad(g, x, y, q, [0, alpha(pick(r, ['#5a8fe0', '#8a70d8', '#4fb8d0']), 0.3)], [1, alpha('#22316e', 0)])); }
  starfield(g, r, 640, -W, 0, W, H, 1);
  for (const [q, w] of [[96, 1.4], [92, 0.5], [60, 0.9]] as const) ring(g, 0, 140, q, w, GOLD);
  compass(g, 0, 140, 56, GOLD_H, GOLD, GOLD_D, 0.8);
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * TAU; star(g, Math.cos(a) * 76, 140 + Math.sin(a) * 76, 6, GOLD_H, { ink: GOLD_D, w: 0.6 }); }
  for (const [t, y] of [['いちどに 十の星。', 38], ['どれかひとつは、きっと まぶしい。', 25]] as const) text(g, t, -192, y, { size: 7.4, color: '#ffeec0', font: MIN, weight: 800, align: 'left', track: 0.03, outline: ['#1b2558', 0.9] });
  grain(s, 0.07);
}

const slots = [-2, -1, 0, 1, 2].map((i) => i * STEP);
/** 札をはめる枠 */
function holder(g: Ctx, x: number, y: number): void {
  for (const [d, c] of [[3.4, '#6d4a18'], [2.8, GOLD], [1.2, '#6d4a18'], [0.6, '#1a2450']] as const) rect(g, x - 26 - d, y - d, 52 + 2 * d, 80 + 2 * d, c, 4);
  star(g, x, y + 83.6, 4.4, GOLD_H, { n: 4, k: 0.42, ink: GOLD_D, w: 0.6 });
}
function upper(g: Ctx, s: Sheet): void {
  for (const k of [-1, 1]) { crag(g, 811 + k, k * 122, 48, 58, 'dusk'); column(g, k * 144, 58, 7, 40, 'dusk'); }
  cloudBank(g, 813, -152, 152, (x) => 66 + 8 * Math.cos(x * 0.055), FAR);
  for (const x of slots) { stroke(g, [[x, 10], [x, 72]] as P[], '#6d4a18', 7); stroke(g, [[x, 10], [x, 72]] as P[], GOLD, 5); }
  for (const x of slots) holder(g, x, BACK_Y);
  cloudBank(g, 814, -152, 152, (x) => 34 + 6 * Math.sin(x * 0.07 + 1), NEAR);
  grain(s, 0.06);
}
function lower(g: Ctx, s: Sheet): void {
  for (const x of slots) holder(g, x, FRONT_Y);
  cloudBank(g, 821, -152, 152, (x) => 8 + 2.4 * Math.sin(x * 0.11), NEAR);
  grain(s, 0.06);
}
function crowd(g: Ctx, s: Sheet): void {
  board(g, 0, 7, 84, 16, (q) => { text(q, '札を押すと、もう十の星', 0, 0, { size: 6.2, color: '#4a3320', font: MIN, weight: 800 }); }, 0);
  for (const k of [-1, 1]) menhir(g, k * 140, 3, 14, 32, 'dusk', k < 0 ? '灯' : '泡', -k * 0.05);
  unit(g, 'villager', -66, 4, 0.3); unit(g, 'shiitake', -98, 4, 0.24); unit(g, 'stone', 72, 4, 0.28); unit(g, 'nut', 108, 4, 0.3, -1);
  cloudBank(g, 831, -152, 152, (x) => 7 + 2 * Math.sin(x * 0.13 + 2), { a: '#b4c0ee', d: '#8f9edb', i: '#4a589e', h: '#ffffff' });
  grain(s, 0.06);
}

/** 枠の上に貼る札（薄手の紙）。折り目をまたぐ真ん中の1枚は、左右に分けて貼る */
function cards(b: SceneBuilder, host: VFoldSpec, first: number, y: number): VFoldSpec {
  const cot = 1 / Math.tan(BETA * DEG), out: PartSpec[] = [];
  const [x0, y0, x1, y1] = CARD, shape = roundPoly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 3.4);
  slots.forEach((x, i) => {
    const n = first + i, dy = y + Math.abs(x) * cot, front = b.alias(`card_${n}`, 'card_back', [x0 + x, y0 + dy, x1 + x, y1 + dy] as Rect);
    const put = (side: 'A' | 'B', pts: readonly V2[]): void => { out.push({ id: `card${n}${side}`, panel: side, outline: pts.map(([px, py]): V2 => [Math.round((px + x) * 1e3) / 1e3, Math.round((py + dy) * 1e3) / 1e3]), front, role: 'art', lift: 0.36, thickness: 0.2, slot: n }); };
    if (x) put(x < 0 ? 'A' : 'B', shape);
    else {
      const left = shape.filter(([px]) => px < -0.2), half = (y0 + y1) / 2;
      put('A', [[-0.15, y0], [-0.15, y1], ...left.filter(([, py]) => py > half), ...left.filter(([, py]) => py <= half)]);
      put('B', [[0.15, y1], [0.15, y0], ...shape.filter(([px]) => px > 0.2)]);
    }
  });
  return { ...host, parts: [...host.parts, ...out] };
}

export function buildShower(b: SceneBuilder): SpreadSpec {
  const f = { on: 'gutter', alpha: ALPHA, beta: BETA } as const;
  b.print('card_back', CARD as unknown as Rect, cardBack, 9);
  const deck = ROSTER.map((u) => b.print(`card_${u.id}`, CARD as unknown as Rect, (g) => cardFront(g, u.id), 9));
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -14], color, power });
  return {
    id: 'shower', title: '十の星', light: 'night', gapDeg: 2.6,
    ground: b.print('g3', [-W, 0, W, H], ground, 7),
    deck: ['card_back', ...deck],
    mechanisms: [
      cards(b, b.facade({ id: 'upper', ...f, y: 206, rect: [-154, 0, 154, 164], draw: upper, margin: 1.2, round: 1, ppmm: 7 }), 0, BACK_Y),
      cards(b, b.facade({ id: 'lower', ...f, y: 128, rect: [-154, 0, 154, 98], draw: lower, margin: 1.2, round: 1, ppmm: 7 }), 5, FRONT_Y),
      b.facade({ id: 'crowd', ...f, y: 66, rect: [-152, 0, 152, 40], draw: crowd, margin: 1.1, round: 0.8, ppmm: 10 }),
    ],
    bulbs: [bulb('b1', 'lower.A', -86, 84, '#a8c4ff', 0.6), bulb('b2', 'lower.B', 86, 84, '#c0b0ff', 0.6), bulb('b3', 'crowd.A', -50, 24, '#ffd9a0', 0.45), bulb('b4', 'crowd.B', 50, 24, '#ffd9a0', 0.45), bulb('b5', 'crowd.B', 122, 20, '#9fd0ff', 0.4), bulb('b6', 'crowd.A', -122, 20, '#9fd0ff', 0.4)],
  };
}
