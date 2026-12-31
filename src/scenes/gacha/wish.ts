/** 見開き2「星を呼ぶ」— タブを引くと、しずかな星見台に星が落ちて、だれかが立っている */
import { clipped, grain, pick, range, rect, rgrad, rng, text } from '../../art/brush.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { BulbSpec, SpreadSpec, VFoldSpec } from '../../core/types.ts';
import type { SceneBuilder } from '../builder.ts';
import { FX, flipBorder, flipPage } from '../flip.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { meteor } from './cover.ts';
import { GOLD, GOLD_D, GOLD_H, MIN, TAU, type P, alpha, astrolabe, at, board, both, cel, circle, cloudBank, column, compass, crag, disc, hill, menhir, nameplate, ring, star, starfield, stoneRing, stroke, twinkle, unit, vgrad, windTree } from './land.ts';
import { ROSTER, type UnitId } from './roster.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const EDGE = { base: '#1d2a58', dots: [GOLD, '#7f93d0'] as [string, string] };
const NIGHTCLOUD = { a: '#7f8fd0', d: '#5f6db4', i: '#34418a', h: '#c0ccf6' }, FAR = { a: '#5a68b0', d: '#46539a', i: '#2c3878', h: '#8f9ee0' };

/** 夕暮れの湖と、石だたみ */
function lake(g: Ctx, s: Sheet): void {
  const r = rng(701);
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#41639a'], [0.5, '#6d7fb4'], [1, '#d79a9c']));
  for (let i = 0; i < 260; i++) { const x = range(r, -W, W), y = range(r, 0, H), w = range(r, 8, 36); stroke(g, [[x - w, y], [x - w * 0.3, y + 0.8], [x + w * 0.4, y - 0.6], [x + w, y]], alpha(pick(r, ['#ffffff', '#ffd9b8', '#33508c', '#9fb4e0']), 0.34), range(r, 0.6, 1.6)); }
  // 星見台の床
  disc(g, 0, 138, 104, '#4a4a74'); disc(g, 0, 138, 101, '#a7a4c4');
  clipped(g, () => circle(g, 0, 138, 101), () => {
    for (let k = 1; k < 7; k++) { ring(g, 0, 138, k * 16, 1, '#74729c'); for (let i = 0; i < 6 + k * 3; i++) { const a = (i / (6 + k * 3)) * TAU + k * 1.7; stroke(g, [[Math.cos(a) * k * 16, 138 + Math.sin(a) * k * 16], [Math.cos(a) * (k + 1) * 16, 138 + Math.sin(a) * (k + 1) * 16]], '#74729c', 1); } }
    for (let i = 0; i < 60; i++) { const a = r() * TAU, q = range(r, 20, 100); disc(g, Math.cos(a) * q, 138 + Math.sin(a) * q, range(r, 5, 14), alpha(pick(r, ['#c9b6c8', '#8a88b0', '#6f9a94']), 0.35), range(r, 3, 9)); }
  });
  for (const [q, w] of [[96, 1.6], [92, 0.6], [58, 1.2]] as const) ring(g, 0, 138, q, w, GOLD);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; star(g, Math.cos(a) * 75, 138 + Math.sin(a) * 75, i % 3 ? 3 : 5.4, GOLD_H, { n: 4, k: 0.36, ink: GOLD_D, w: 0.5 }); }
  compass(g, 0, 138, 54, GOLD_H, GOLD, GOLD_D, 0.8);
  // 星の落ちる先: タブへ続く流れ星の道
  for (const [t, y] of [['ねがいを ひとつ、うかべてください。', 39], ['タブを引くと、星が 応えます。', 25]] as const) text(g, t, -150, y, { size: 7.2, color: '#fff6de', font: MIN, weight: 800, align: 'left', track: 0.03, outline: [alpha('#2c4478', 0.85), 0.8] });
  meteor(g, 176, 58, 78, 2.2, '#ffe0a0', 2.6);
  flipBorder(g, EDGE); grain(s, 0.08);
}
/** 星図になった床 */
function chart(g: Ctx, s: Sheet): void {
  const r = rng(702);
  rect(g, -W, 0, 2 * W, H, '#17204a');
  for (let i = 0; i < 60; i++) { const x = range(r, -W, W), y = range(r, 0, H), q = range(r, 20, 60); disc(g, x, y, q, rgrad(g, x, y, q, [0, alpha(pick(r, ['#3f5cb0', '#5a45a0', '#2a6fa0']), 0.3)], [1, alpha('#17204a', 0)])); }
  starfield(g, r, 420, -W, 0, W, H, 0.9);
  for (const [q, w] of [[112, 1.4], [108, 0.5], [78, 0.8], [44, 1.2], [41, 0.4]] as const) ring(g, 0, 138, q, w, alpha(GOLD, 0.9));
  for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 ? 2 : 5; stroke(g, [[Math.cos(a) * 108, 138 + Math.sin(a) * 108], [Math.cos(a) * (108 - l), 138 + Math.sin(a) * (108 - l)]], GOLD, 0.5); }
  // 輪のまわりに、9つの星座
  ROSTER.forEach((u, i) => {
    const a = Math.PI / 2 + (i / 9) * TAU, x = Math.cos(a) * 92, y = 138 + Math.sin(a) * 92, k = 13, p = u.stars.map(([p0, p1]): P => [x + p0 * k, y + p1 * k]);
    for (const [m, n] of u.links) stroke(g, [p[m]!, p[n]!], alpha('#bfd4ff', 0.75), 0.5);
    for (const q of p) twinkle(g, q[0], q[1], 1.9, '#ffffff');
  });
  text(g, '星が ひとつ、おりてきました。', -150, 30, { size: 7.2, color: '#ffeec0', font: MIN, weight: 800, align: 'left', track: 0.03, outline: ['#17204a', 0.9] });
  flipBorder(g, EDGE, 1); grain(s, 0.07);
}

// ── 引く前 ─────────────────────────────────────────────────────────────

function shrine(g: Ctx, s: Sheet): void {
  crag(g, 711, -124, 40, 70, 'dusk'); crag(g, 712, 126, 38, 62, 'dusk');
  windTree(g, 713, -122, 71, 46, 1, ['#8ea8a8', '#5f8088', '#b9c8b8', '#2f4456'], '#5a4a62');
  windTree(g, 714, 126, 63, 40, -1, ['#8ea8a8', '#5f8088', '#b9c8b8', '#2f4456'], '#5a4a62');
  // 階段と、星見盤をいだく石の輪
  for (const [w, y, h] of [[98, 0, 9], [82, 9, 8], [66, 17, 8]] as const) cel(g, [[-w, y, 1], [w, y, 1], [w - 2, y + h, 1], [-w + 2, y + h, 1]], '#a5a3c6', { ink: '#3b3b62', w: 0.9, inside: () => { rect(g, -w, y, 2 * w, h * 0.55, '#7f7da8'); for (let x = -w + 12; x < w; x += 17) stroke(g, [[x, y], [x, y + h * 0.6]], '#5d5b88', 0.7); } });
  for (const k of [-1, 1]) { column(g, k * 74, 9, 12, 92, 'dusk', false); disc(g, k * 74, 112, 7.4, '#3b3b62'); disc(g, k * 74, 112, 6.6, '#ffd98a'); disc(g, k * 74 - 1.6, 114, 2.4, '#fffbe6'); }
  stoneRing(g, 0, 88, 62, 48, 'dusk', 715);
  astrolabe(g, 0, 88, 47);
  disc(g, 0, 150, 7.4, GOLD_D); disc(g, 0, 150, 6.6, GOLD); star(g, 0, 150, 5, '#fffbe0', { n: 4, k: 0.36 });
  cloudBank(g, 716, -152, 152, (x) => 6 + 20 * Math.max(0, (Math.abs(x) - 96) / 50), { a: '#d8b4c4', d: '#b08fb4', i: '#7a6494', h: '#ffe2d0' });
  grain(s, 0.07);
}
function stones(g: Ctx, s: Sheet): void {
  menhir(g, -116, 4, 24, 62, 'dusk', '灯', 0.05); menhir(g, -80, 4, 19, 48, 'dusk', '葉', -0.05); menhir(g, 117, 4, 24, 58, 'dusk', '鋼', -0.05); menhir(g, 82, 4, 19, 50, 'dusk', '泡', 0.06);
  hill(g, 721, -152, 152, (x) => 3.4 + 7 * Math.min(1, Math.abs(x) / 70) + 1.4 * Math.sin(x * 0.1), 'dusk', { flowers: 26 });
  const r = rng(722);
  for (const k of [-1, 1]) for (let i = 0; i < 12; i++) { const x = k * range(r, 134, 150), h = range(r, 16, 34); stroke(g, [[x, 6], [x + k * 1.4, h]], '#40656f', 0.9); cel(g, [[x + k * 1.4 - 1.2, h - 6], [x + k * 1.4, h + 1], [x + k * 1.4 + 1.2, h - 6], [x + k * 1.4, h - 8]], '#d9b48c', { ink: '#6a4c42', w: 0.5 }); }
  grain(s, 0.07);
}
function pilgrims(g: Ctx, s: Sheet): void {
  const sign = (t: string, sub: string, size: number) => (q: Ctx): void => { text(q, t, 0, 3, { size, color: '#4a3320', font: MIN, weight: 800 }); text(q, sub, 0, -4.8, { size: size * 0.66, color: '#8a5a34', font: MIN, weight: 800 }); };
  board(g, -116, 13, 46, 20, sign('なんどでも 無料', '石も いりません', 5.4), 0.05);
  board(g, 116, 14, 44, 20, sign('星を呼ぶ', 'タブは この下', 7), -0.04);
  hill(g, 731, -152, 152, (x) => 3.6 + 1.6 * Math.sin(x * 0.08), 'dusk', { flowers: 22 });
  unit(g, 'villager', -66, 4, 0.36); unit(g, 'stone', 64, 4, 0.28); unit(g, 'shiitake', 28, 4, 0.24, -1);
  // 物欲をはかる石像。だいぶ反応している
  at(g, -30, 4, 0.9, () => {
    cel(g, [[-9, 0, 1], [9, 0, 1], [8, 4, 1], [6.4, 5, 1], [7, 20], [0, 27], [-7, 20], [-6.4, 5, 1], [-8, 4, 1]], '#a7a4c4', { ink: '#3b3b62', inside: () => cel(g, [[2, 30, 1], [12, 30, 1], [12, -1, 1], [3, -1, 1]], '#7f7da8') });
    for (const k of [-1, 1]) { disc(g, k * 3, 18, 1.8, '#3b3b62'); disc(g, k * 3, 18, 1.1, '#ff7a6a'); }
    cel(g, both([[0, 11.6, 1], [3.4, 13], [0, 14.4, 1]]), '#3b3b62');
    for (const a of [0.7, 1.57, 2.44]) stroke(g, [[Math.cos(a) * 12, 18 + Math.sin(a) * 13], [Math.cos(a) * 16, 18 + Math.sin(a) * 17]], '#ff8a6a', 1.4);
  });
  text(g, '物欲', -30, 10.4, { size: 3, color: '#fff', font: MIN, weight: 800 });
  grain(s, 0.07);
}

// ── 引いた後 ───────────────────────────────────────────────────────────

/** 夜空をうつす大きな円窓 */
function heaven(g: Ctx, s: Sheet): void {
  const cx = 0, cy = 86, R = 82, r = rng(741);
  crag(g, 742, -118, 34, 52, 'dusk'); crag(g, 743, 120, 36, 60, 'dusk');
  column(g, -124, 53, 8, 30, 'dusk'); column(g, -106, 50, 7, 18, 'dusk'); windTree(g, 744, 120, 61, 38, -1, ['#7f9cc0', '#56709c', '#b0c8e0', '#2a3a6a'], '#4a4268');
  clipped(g, () => circle(g, cx, cy, R), () => {
    rect(g, cx - R, cy - R, 2 * R, 2 * R, vgrad(g, cy - R, cy + R, [0, '#c98fb8'], [0.22, '#6a68b8'], [0.55, '#2d458c'], [1, '#131b44']));
    for (let i = 0; i < 26; i++) { const u = i / 25, x = cx - R + u * 2 * R, y = cy - 34 + u * 92 + range(r, -9, 9), q = range(r, 12, 26); disc(g, x, y, q, rgrad(g, x, y, q, [0, alpha(pick(r, ['#8fd0ff', '#c6a4ff', '#ffc2e0']), 0.4)], [1, alpha('#8fd0ff', 0)])); }
    starfield(g, r, 260, cx - R, cy - R + 30, cx + R, cy + R, 0.9);
    for (const [x, y, l, w] of [[-52, 132, 40, 1.1], [40, 150, 34, 0.9], [58, 108, 30, 0.8]] as const) meteor(g, x, y, l, w, '#dce8ff', 0.8);
  });
  ring(g, cx, cy, R, 5, GOLD_D); ring(g, cx, cy, R, 3.8, GOLD); ring(g, cx, cy, R + 1.2, 0.7, GOLD_H); ring(g, cx, cy, R - 5, 0.8, GOLD);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + Math.PI / 12; star(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 3.4, GOLD_H, { n: 4, k: 0.4, ink: GOLD_D, w: 0.5 }); }
  star(g, 0, cy + R + 1, 9, GOLD_H, { n: 8, k: 0.46, ink: GOLD_D, w: 0.8 }); disc(g, 0, cy + R + 1, 3, '#bff4ff');
  cloudBank(g, 745, -152, 152, (x) => 20 + 24 * Math.min(1, Math.abs(x) / 120) + 4 * Math.sin(x * 0.12), FAR);
  grain(s, 0.06);
}
function seaFront(g: Ctx, s: Sheet): void {
  for (const k of [-1, 1]) { menhir(g, k * 124, 4, 20, 50, 'dusk', k < 0 ? '夢' : '刻', -k * 0.05); }
  cloudBank(g, 751, -152, 152, (x) => 8 + 22 * Math.min(1, Math.max(0, (Math.abs(x) - 50) / 70)) + 2 * Math.sin(x * 0.2), NIGHTCLOUD);
  for (const [x, y, q] of [[-96, 30, 4], [-70, 20, 2.6], [88, 28, 3.6], [112, 34, 2.6]] as const) star(g, x, y, q, '#fff6cc', { n: 4, k: 0.34, ink: '#6f7cc0', w: 0.6 });
  grain(s, 0.06);
}
/** 呼ばれて出てくる1人。足もとの台に名札 */
const summoned = (id: UnitId) => (g: Ctx, s: Sheet): void => {
  cloudBank(g, 760, -76, 76, (x) => 13 + 13 * (1 - Math.abs(x) / 84), NIGHTCLOUD);
  cel(g, [[-34, 0, 1], [34, 0, 1], [30, 25, 1], [-30, 25, 1]], '#a5a3c6', { ink: '#3b3b62', w: 0.8 });
  // 閉じたときに本の小口から出ない大きさにする（セコンドは光輪が高い）
  unit(g, id, id === 'villager' ? -2 : 0, 25.4, id === 'second' ? 1.08 : id === 'akane' ? 1.14 : 1.18);
  nameplate(g, id, 0, 1.4, 118, 25);
  grain(s, 0.05);
};

export function buildWish(b: SceneBuilder): SpreadSpec {
  const before = { on: 'flip.before', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;
  const after = { on: 'flip.after', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;
  const { ground, flip } = flipPage(b, {
    ground: 'g2', before: lake, after: chart,
    tab: { label: '呼ぶ', size: 9.4, track: 0.06, font: MIN, color: '#24468c', ink: '#fff1be', line: '#e8bf62', strap: '#d9cba8' },
  });
  const units = ROSTER.map((u): VFoldSpec => ({ ...b.facade({ id: `u_${u.id}`, ...after, y: 158, rect: [-98, 0, 98, 168], draw: summoned(u.id), margin: 1.2, round: 1, ppmm: 8 }), variant: u.id }));
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -12], color, power });
  return {
    id: 'wish', title: '星を呼ぶ', ground, gapDeg: 3.4, light: 'sunset', lightPulled: 'night',
    mechanisms: [
      flip,
      b.facade({ id: 'shrine', ...before, y: 222, rect: [-154, 0, 154, 160], draw: shrine, margin: 1.2, round: 1, ppmm: 8 }),
      b.facade({ id: 'stones', ...before, y: 152, rect: [-154, 0, 154, 74], draw: stones, margin: 1.2, round: 0.9, ppmm: 8 }),
      b.facade({ id: 'pilgrims', ...before, y: 86, rect: [-152, 0, 152, 50], draw: pilgrims, margin: 1.1, round: 0.8, ppmm: 10 }),
      b.facade({ id: 'heaven', ...after, y: 226, rect: [-154, 0, 154, 182], draw: heaven, margin: 1.2, round: 1, ppmm: 7 }),
      ...units,
      b.facade({ id: 'seaFront', ...after, y: 92, rect: [-154, 0, 154, 62], draw: seaFront, margin: 1.1, round: 0.9, ppmm: 8 }),
    ],
    bulbs: [
      bulb('l1', 'shrine.A', -74, 112, '#ffb860', 0.5), bulb('l2', 'shrine.B', 74, 112, '#ffb860', 0.5),
      bulb('h1', 'heaven.A', -44, 104, '#9fc0ff', 0.7), bulb('h2', 'heaven.B', 44, 104, '#c6a8ff', 0.7), bulb('h3', 'heaven.B', 8, 40, '#ffc8e0', 0.6),
      bulb('s1', 'seaFront.A', -96, 20, '#8fb0ff', 0.5), bulb('s2', 'seaFront.B', 96, 20, '#b89cff', 0.5),
    ],
  };
}
