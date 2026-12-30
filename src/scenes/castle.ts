/** 見開き3「そらまで とどく おしろ」— 浮き段を3つ重ねた塔 + 各段の正面V折り + 段の外側の谷に付く翼 */
import {
  MARU, type Rng, alpha, clipped, curvePath, darker, disc, flower, foliage, grain, lighter, line, pick, poly, polyPath, puffs, range, rect, rng,
  scales, text, vgrad,
} from '../art/brush.ts';
import { flag, person } from '../art/props.ts';
import type { Ctx, Sheet } from '../art/sheet.ts';
import type { SpreadSpec, VFoldSpec } from '../core/types.ts';
import { DEG, type V2 } from '../core/vec.ts';
import { betaForUpright } from '../core/vfold.ts';
import type { SceneBuilder } from './builder.ts';
import { ALPHA, BETA, BOOK, REST_DEG } from './layout.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const STONE = '#f3e4cb', SHADE = '#d8bf9d', TRIM = '#fbf3e1', ROOF = '#2f7f86', ROOF2 = '#d9604a', GOLD = '#e3ad45', LEAF = ['#3f7050', '#5f9260', '#8db873', '#cfe09c'] as const;

/** 城の壁: 石積みの目地はところどころにだけ入れる */
function stone(g: Ctx, r: Rng, x: number, y: number, w: number, h: number, base = STONE): void {
  rect(g, x, y, w, h, vgrad(g, y, y + h, [0, darker(base, 0.1)], [0.35, base], [1, lighter(base, 0.25)]));
  clipped(g, () => { g.beginPath(); g.rect(x, y, w, h); }, () => {
    const bh = 4.2, bw = 8.6;
    for (let j = 0; j * bh < h; j++) {
      for (let i = -1; i * bw < w; i++) {
        const q = r();
        if (q > 0.34) continue;
        const bx = x + i * bw + (j % 2 ? bw / 2 : 0), by = y + j * bh;
        const c = q < 0.12 ? lighter(base, 0.4) : darker(base, 0.07 + r() * 0.07);
        rect(g, bx + 0.4, by + 0.4, bw - 0.8, bh - 0.8, alpha(c, 0.75), 0.7);
      }
    }
  });
}
/** 狭間 */
function battlement(g: Ctx, x0: number, x1: number, y: number, h = 5.4, step = 9): void {
  const n = Math.max(1, Math.round((x1 - x0) / step)), s = (x1 - x0) / n;
  rect(g, x0 - 0.8, y - 2.4, x1 - x0 + 1.6, 2.8, TRIM, 0.4);
  rect(g, x0 - 0.8, y - 3, x1 - x0 + 1.6, 0.8, SHADE);
  for (let i = 0; i < n; i++) {
    rect(g, x0 + i * s + s * 0.16, y, s * 0.68, h, TRIM, 0.5);
    rect(g, x0 + i * s + s * 0.16, y, s * 0.68, h * 0.35, alpha(SHADE, 0.7));
  }
}
function archWindow(g: Ctx, cx: number, y: number, w: number, h: number, lit = true): void {
  const shape = (d: number): void => { g.beginPath(); g.moveTo(cx - w / 2 - d, y - d); g.lineTo(cx + w / 2 + d, y - d); g.lineTo(cx + w / 2 + d, y + h - w / 2); g.arc(cx, y + h - w / 2, w / 2 + d, 0, Math.PI); g.closePath(); };
  shape(w * 0.2); g.fillStyle = TRIM; g.fill();
  shape(0);
  g.fillStyle = lit ? vgrad(g, y, y + h, [0, '#f2a04a'], [0.6, '#ffd98a'], [1, '#fff0bf']) : vgrad(g, y, y + h, [0, '#5d8f9c'], [1, '#a9d0d4']);
  g.fill();
  line(g, [[cx, y], [cx, y + h]], '#7a5a44', w * 0.1);
  line(g, [[cx - w / 2, y + h * 0.42], [cx + w / 2, y + h * 0.42]], '#7a5a44', w * 0.1);
  rect(g, cx - w * 0.8, y - w * 0.34, w * 1.6, w * 0.22, SHADE, 0.3);
}
/** とんがり屋根 */
function cone(g: Ctx, r: Rng, cx: number, y: number, w: number, h: number, color = ROOF): void {
  const p: V2[] = [[cx - w / 2 - 1.8, y - 1], [cx + w / 2 + 1.8, y - 1], [cx + w * 0.2, y + h * 0.5], [cx, y + h], [cx - w * 0.2, y + h * 0.5]];
  clipped(g, polyPath(g, p), () => {
    scales(g, cx - w, y - 2, w * 2, h + 4, color, Math.max(2.6, w * 0.16), r);
    poly(g, [[cx + w * 0.08, y - 2], [cx + w, y - 2], [cx + w, y + h], [cx, y + h]], alpha('#16313a', 0.22));
    poly(g, [[cx - w * 0.5, y - 2], [cx - w * 0.3, y - 2], [cx, y + h]], alpha('#ffffff', 0.12));
  });
  rect(g, cx - w / 2 - 2.2, y - 2.2, w + 4.4, 2, GOLD, 0.6);
}
function tower(g: Ctx, r: Rng, cx: number, w: number, h: number, roof: number, o: { color?: string; flag?: 1 | -1; windows?: number[]; ww?: number; lit?: boolean } = {}): void {
  stone(g, r, cx - w / 2, 0, w, h);
  rect(g, cx + w * 0.22, 0, w * 0.28, h, alpha(SHADE, 0.35));
  rect(g, cx - w / 2 - 1.4, h - 6.4, w + 2.8, 6, TRIM, 0.6);
  for (let x = cx - w / 2; x < cx + w / 2 - 1; x += 3.4) rect(g, x, h - 9, 1.9, 2.8, SHADE, 0.6);
  for (const y of o.windows ?? []) archWindow(g, cx, y, o.ww ?? w * 0.3, (o.ww ?? w * 0.3) * 2, o.lit ?? true);
  cone(g, r, cx, h, w, roof, o.color ?? ROOF);
  disc(g, cx, h + roof, 1.5, GOLD);
  if (o.flag) flag(g, cx, h + roof - 1, h + roof + 8, 9, 5, o.color === ROOF2 ? GOLD : ROOF2, o.flag);
}
function banner(g: Ctx, cx: number, y1: number, w: number, h: number, c: string): void {
  poly(g, [[cx - w / 2, y1], [cx + w / 2, y1], [cx + w / 2, y1 - h], [cx, y1 - h + w * 0.42], [cx - w / 2, y1 - h]], c);
  rect(g, cx - w / 2 - 0.8, y1 - 0.5, w + 1.6, 1.2, GOLD, 0.4);
  const s = w * 0.24;
  poly(g, Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? s * 0.45 : s; return [cx + Math.cos(a) * q, y1 - h * 0.42 + Math.sin(a) * q]; }), '#fff2c4');
}
function hedge(g: Ctx, r: Rng, x0: number, x1: number, h: number): void {
  for (let x = x0; x <= x1; x += 3.4) disc(g, x, h * 0.55 + r() * h * 0.2, h * range(r, 0.4, 0.52), pick(r, LEAF.slice(0, 3)));
  rect(g, x0 - 1, 0, x1 - x0 + 2, h * 0.6, LEAF[1]);
  for (let i = 0; i < (x1 - x0) * 3; i++) disc(g, range(r, x0, x1), range(r, 0.5, h * 1.05), range(r, 0.6, 1.2), alpha(pick(r, LEAF), 0.85), 0.6, r() * 3);
}

// ── 地面 ───────────────────────────────────────────────────────────────

function ground(g: Ctx, s: Sheet): void {
  const r = rng(91);
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#a9c987'], [0.5, '#9bc07c'], [1, '#88b276']));
  for (let i = 0; i < 2200; i++) {
    const x = range(r, -W, W), y = r() * H;
    line(g, [[x, y], [x + range(r, -0.8, 0.8), y + range(r, 1.4, 3.4)]], alpha(pick(r, LEAF), 0.45), 0.45);
  }
  // 堀
  const moat: V2[] = [[-206, 92], [-196, 58], [-150, 44], [-90, 38], [0, 34], [90, 38], [150, 44], [196, 58], [206, 92], [204, 180], [196, 250], [150, 268], [0, 272], [-150, 268], [-196, 250], [-204, 180]];
  curvePath(g, moat); g.strokeStyle = '#efe0b8'; g.lineWidth = 7; g.stroke();
  g.fillStyle = vgrad(g, 30, H, [0, '#6fb7cc'], [0.6, '#5aa3bd'], [1, '#4d93b0']); g.fill();
  clipped(g, () => curvePath(g, moat), () => {
    for (let i = 0; i < 260; i++) { const x = range(r, -206, 206), y = range(r, 34, 270); line(g, [[x, y], [x + range(r, 4, 12), y + range(r, -0.4, 0.4)]], alpha('#ffffff', range(r, 0.25, 0.6)), range(r, 0.35, 0.8)); }
  });
  // 城の島
  const isle: V2[] = [[-176, 100], [-168, 76], [-120, 64], [-60, 58], [0, 54], [60, 58], [120, 64], [168, 76], [176, 100], [178, 170], [172, 236], [140, 252], [0, 256], [-140, 252], [-172, 236], [-178, 170]];
  curvePath(g, isle); g.strokeStyle = '#d9c59a'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#e9d8b0'; g.fill();
  clipped(g, () => curvePath(g, isle), () => {
    for (let j = 0; j < 34; j++) for (let i = -1; i < 34; i++) rect(g, -186 + i * 11.4 + (j % 2 ? 5.7 : 0), 50 + j * 6.4, 10.6, 5.7, pick(r, ['#ecdcb8', '#e2cfa4', '#f1e4c6', '#dcc798']), 1.6);
    for (const sx of [-1, 1]) for (const [x, y, q] of [[140, 200, 20], [150, 150, 14], [128, 232, 13]] as const) { disc(g, sx * x, y, q, '#8fb873'); for (let i = 0; i < 26; i++) flower(g, sx * x + range(r, -q, q) * 0.72, y + range(r, -q, q) * 0.72, 1.7, pick(r, ['#fffaf0', '#f2a0b4', '#fbe27a', '#e2574c']), '#e9a93c', 5, r() * 6); }
  });
  // 橋と道
  poly(g, [[-15, -4], [15, -4], [14, 62], [-14, 62]], '#c79a62');
  for (let y = -2; y < 62; y += 4.4) rect(g, -14.4, y, 28.8, 3.7, pick(r, ['#c9a06a', '#bd915a', '#d4ad78']), 0.5);
  for (const sx of [-1, 1]) line(g, [[sx * 15.4, -2], [sx * 14.4, 62]], '#8d6238', 1.8);
  // 花畑と文字
  for (let i = 0; i < 230; i++) {
    const x = range(r, -W + 6, W - 6), y = range(r, 3, 42);
    if (Math.abs(x) < 24 || y > 34 - Math.abs(Math.abs(x) - 100) * 0.05) continue;
    if (x < -52 && x > -170 && y > 3 && y < 32) continue;
    flower(g, x, y, range(r, 1.3, 2.4), pick(r, ['#fffaf0', '#fbe27a', '#f6b7c6', '#e98a7a']), '#e9a93c', 5, r() * 6);
  }
  text(g, 'さいごの ページは、', -110, 24.5, { size: 8.4, color: '#3f5a34', font: MARU, track: 0.03 });
  text(g, 'そらまで とどく おしろ。', -110, 12.5, { size: 8.4, color: '#3f5a34', font: MARU, track: 0.03 });
  grain(s, 0.1);
}

// ── 正面のV折り（手前から） ──────────────────────────────────────────────

function moatFront(g: Ctx, s: Sheet): void {
  const r = rng(92);
  hedge(g, r, -146, 146, 7);
  for (let i = 0; i < 130; i++) { const x = range(r, -146, 146); if (Math.abs(x) < 20) continue; flower(g, x, range(r, 4, 9), range(r, 1.3, 2), pick(r, ['#fffaf0', '#fbe27a', '#f2a0b4', '#e2574c']), '#e9a93c', 5, r() * 6); }
  for (const sx of [-1, 1]) {
    // 橋の親柱
    rect(g, sx * 21 - 4, 0, 8, 17, STONE, 0.5); rect(g, sx * 21 - 5, 16, 10, 2.6, TRIM, 0.6); disc(g, sx * 21, 21.6, 3, GOLD);
    // 刈り込み
    for (const x of [52, 98, 138]) {
      rect(g, sx * x - 1, 4, 2, 9, '#7a5a3a');
      foliage(g, r, [{ x: sx * x, y: 15, r: 6 }, { x: sx * x, y: 23, r: 4.4 }], LEAF, 1);
    }
  }
  person(g, { x: 38, h: 23, top: '#d9604a', bottom: '#5a4a6a', hair: '#5a3a2c', hairStyle: 'tails', skirt: true, hands: [[-6, 17], [5, 9]], face: -1 });
  person(g, { x: 72, h: 26, top: '#3f7f86', bottom: '#4a4a5c', hair: '#33262c', hands: [[-7, 18], [5, 10]], face: -1 });
  // 白鳥
  for (const [x, d] of [[-72, 1], [-120, 1], [118, -1]] as const) {
    disc(g, x, 11.4, 7, '#ffffff', 3.8);
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + d * 5, 12); g.bezierCurveTo(x + d * 10, 14, x + d * 5, 19, x + d * 8.4, 21); g.stroke();
    disc(g, x + d * 8.8, 21.2, 1.9, '#ffffff'); poly(g, [[x + d * 10.4, 21.8], [x + d * 13.2, 20.8], [x + d * 10.4, 20.2]], '#ee9a3c'); disc(g, x + d * 9.2, 21.7, 0.36, '#33262c');
    disc(g, x - d * 2, 12.6, 4.6, '#e8eef0', 2, -d * 0.2);
  }
  grain(s, 0.1);
}

function gateWall(g: Ctx, s: Sheet): void {
  const r = rng(93);
  // 1段目(46mm)の空洞が見えないよう、壁の上端は段より高くする
  stone(g, r, -164, 0, 328, 42);
  battlement(g, -128, -24, 42, 5.6, 9.4); battlement(g, 24, 128, 42, 5.6, 9.4);
  for (const sx of [-1, 1]) {
    for (const x of [44, 66, 88, 110]) archWindow(g, sx * x, 19, 5.4, 12, false);
    for (const x of [55, 99]) banner(g, sx * x, 35, 8.6, 21, x === 55 ? ROOF2 : ROOF);
    // 隅の塔
    tower(g, r, sx * 145, 27, 51, 22, { windows: [13, 30], ww: 6 });
    foliage(g, r, puffs(r, sx * 34, 5, 7, 5, 6, [3, 4.6]), LEAF, 1);
    foliage(g, r, puffs(r, sx * 118, 5, 9, 5, 7, [3, 4.8]), LEAF, 1);
  }
  // 門
  stone(g, r, -25, 0, 50, 54);
  rect(g, -26, 50, 52, 3.4, TRIM, 0.5);
  battlement(g, -25, 25, 55, 6, 8.4);
  const gate = (d: number, c: string | CanvasGradient): void => { g.beginPath(); g.moveTo(-12 - d, 0); g.lineTo(-12 - d, 18); g.arc(0, 18, 12 + d, Math.PI, 0, true); g.lineTo(12 + d, 0); g.closePath(); g.fillStyle = c; g.fill(); };
  gate(3, TRIM); gate(1.2, SHADE); gate(0, '#5b3d2e');
  for (const x of [-8, -4, 0, 4, 8]) line(g, [[x, 0], [x, 18 + Math.sqrt(Math.max(0, 144 - x * x))]], '#7a553c', 1);
  for (const y of [6, 14, 22]) rect(g, -12, y, 24, 1.4, '#3f2c26');
  disc(g, 3, 11, 1.1, GOLD); disc(g, -3, 11, 1.1, GOLD);
  for (const sx of [-1, 1]) archWindow(g, sx * 18.6, 30, 4.4, 10);
  poly(g, [[-6.4, 48], [6.4, 48], [6.4, 39.4], [0, 35.4], [-6.4, 39.4]], ROOF); text(g, '★', 0, 42.8, { size: 6.4, color: '#fff2c4' });
  grain(s, 0.09);
}

function midFront(g: Ctx, s: Sheet): void {
  const r = rng(94);
  stone(g, r, -88, 0, 176, 44);
  battlement(g, -60, 60, 44, 5, 8.4);
  for (const x of [-46, -31, 31, 46]) archWindow(g, x, 16, 7.4, 17);
  for (const sx of [-1, 1]) {
    tower(g, r, sx * 74.6, 25, 56, 21, { windows: [14, 33], ww: 6.4 });
    disc(g, sx * 74.6, 80, 1.8, GOLD);
    banner(g, sx * 20.6, 38, 8.4, 25, ROOF2);
    foliage(g, r, puffs(r, sx * 57, 5, 6, 5, 5, [3, 4.4]), LEAF, 1);
  }
  // 大階段と扉
  for (let i = 0; i < 5; i++) rect(g, -15 + i * 1.5, i * 2.2, 30 - i * 3, 2.4, i % 2 ? '#eadbbd' : TRIM, 0.3);
  g.beginPath(); g.moveTo(-8, 11); g.lineTo(-8, 24); g.arc(0, 24, 8, Math.PI, 0, true); g.lineTo(8, 11); g.closePath(); g.fillStyle = GOLD; g.fill();
  g.beginPath(); g.moveTo(-6.4, 11); g.lineTo(-6.4, 24); g.arc(0, 24, 6.4, Math.PI, 0, true); g.lineTo(6.4, 11); g.closePath(); g.fillStyle = '#2f5f6b'; g.fill();
  line(g, [[0, 11], [0, 30]], GOLD, 0.7);
  disc(g, 0, 38.4, 4.6, GOLD); disc(g, 0, 38.4, 3.4, '#2f5f6b'); text(g, '★', 0, 38.4, { size: 5, color: '#fff2c4' });
  grain(s, 0.09);
}

function highFront(g: Ctx, s: Sheet): void {
  const r = rng(95);
  stone(g, r, -54, 0, 108, 41);
  battlement(g, -33, 33, 41, 4.8, 7.6);
  for (const sx of [-1, 1]) {
    tower(g, r, sx * 43.6, 21, 55, 27, { windows: [12, 32], ww: 5.6, color: ROOF });
    disc(g, sx * 43.6, 83, 1.8, GOLD); line(g, [[sx * 43.6, 82], [sx * 43.6, 88.6]], GOLD, 1);
    archWindow(g, sx * 24, 13, 7, 18);
    foliage(g, r, puffs(r, sx * 33, 3.8, 4, 4, 4, [2.6, 3.6]), LEAF, 1);
  }
  // バラ窓
  disc(g, 0, 23, 12.4, TRIM); disc(g, 0, 23, 10.8, '#7a5a44');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    poly(g, [[Math.cos(a - 0.21) * 9.8, 23 + Math.sin(a - 0.21) * 9.8], [Math.cos(a + 0.21) * 9.8, 23 + Math.sin(a + 0.21) * 9.8], [Math.cos(a) * 3.2, 23 + Math.sin(a) * 3.2]], ['#e2574c', '#f2b53c', '#4fa3b4'][i % 3]!);
  }
  disc(g, 0, 23, 2.6, '#fff0bf');
  grain(s, 0.09);
}

function keep(g: Ctx, s: Sheet): void {
  const r = rng(96);
  // 左右の小塔
  for (const sx of [-1, 1]) { tower(g, r, sx * 21.4, 12, 48, 22, { windows: [14, 30], ww: 4 }); line(g, [[sx * 21.4, 69], [sx * 21.4, 75]], GOLD, 0.9); disc(g, sx * 21.4, 75.6, 1.2, GOLD); }
  // 時計塔
  stone(g, r, -15, 0, 30, 62);
  rect(g, 6, 0, 9, 62, alpha(SHADE, 0.3));
  rect(g, -17, 57, 34, 6, TRIM, 0.6);
  for (let x = -15; x < 14; x += 4) rect(g, x, 53.6, 2.2, 3.4, SHADE, 0.6);
  for (const x of [-6.4, 6.4]) archWindow(g, x, 9, 5.4, 13);
  disc(g, 0, 40, 11.4, GOLD); disc(g, 0, 40, 9.8, '#fffaf0');
  for (let i = 0; i < 12; i++) { const a = (i / 6) * Math.PI; line(g, [[Math.sin(a) * 7.4, 40 + Math.cos(a) * 7.4], [Math.sin(a) * 8.8, 40 + Math.cos(a) * 8.8]], '#4a3a3a', i % 3 ? 0.5 : 1); }
  line(g, [[0, 40], [-3.2, 43.6]], '#33262c', 1.2); line(g, [[0, 40], [2.4, 46.6]], '#33262c', 0.9); disc(g, 0, 40, 1, ROOF2);
  cone(g, r, 0, 63, 30, 42, ROOF);
  // 屋根窓
  poly(g, [[-5, 68], [5, 68], [5, 76], [0, 81], [-5, 76]], TRIM); archWindow(g, 0, 69, 4.6, 8.6);
  disc(g, 0, 105.4, 2.2, GOLD);
  flag(g, 0, 105, 118, 15, 7.6, ROOF2, 1);
  grain(s, 0.08);
}

// ── 段の壁と床 ──────────────────────────────────────────────────────────

function wall(seed: number, D: number, h: number, windows: number[]): (g: Ctx, s: Sheet) => void {
  return (g, s) => {
    const r = rng(seed);
    stone(g, r, -D, 0, 2 * D, h);
    rect(g, -D, h - 4, 2 * D, 4, TRIM);
    for (let x = -D + 2; x < D - 2; x += 5) rect(g, x, h - 7, 2.6, 3, SHADE, 0.7);
    for (const x of windows) archWindow(g, x, h * 0.34, 7, h * 0.4);
    hedge(g, r, -D + 1, D - 1, 4);
    grain(s, 0.09);
  };
}
function court(seed: number, d: number, D: number): (g: Ctx, s: Sheet) => void {
  return (g, s) => {
    const r = rng(seed);
    rect(g, -d, -D, 2 * d, 2 * D, '#d9c79c');
    for (let j = 0; j * 6 < 2 * D; j++) for (let i = -1; i * 9.4 < 2 * d; i++) rect(g, -d + i * 9.4 + (j % 2 ? 4.7 : 0) + 0.3, -D + j * 6 + 0.3, 8.8, 5.4, pick(r, ['#ecdcb8', '#e4d3aa', '#f0e4c8']), 0.8);
    for (const sx of [-1, 1]) {
      rect(g, sx > 0 ? d - 7 : -d, -D, 7, 2 * D, '#a8c78a');
      for (let i = 0; i < D * 1.6; i++) flower(g, sx * (d - 3.5 + range(r, -2.6, 2.6)), range(r, -D, D), 1.4, pick(r, ['#fffaf0', '#f2a0b4', '#fbe27a']), '#e9a93c', 5, r() * 6);
      rect(g, sx > 0 ? d - 1.6 : -d, -D, 1.6, 2 * D, TRIM);
    }
    grain(s, 0.09);
  };
}

/** 段の外側の谷に付く翼。座標は糊付け線基準（x=壁から外へ, y=上） */
function wing(g: Ctx, s: Sheet, sx: 1 | -1): void {
  const r = rng(97);
  g.save();
  g.scale(sx, 1);
  // 低い城壁
  poly(g, [[0, 0], [78, 0], [78, 21], [38, 30], [38, 0]], STONE);
  stone(g, r, 38, 0, 40, 20);
  battlement(g, 39, 77.6, 20, 5, 8);
  for (const x of [51, 66]) archWindow(g, x, 6, 4.6, 9.4, false);
  // 塔
  stone(g, r, 14, 0, 25, 46);
  rect(g, 30, 0, 9, 46, alpha(SHADE, 0.35));
  rect(g, 13.6, 40.6, 25.8, 5.4, TRIM, 0.6);
  archWindow(g, 26.5, 12, 6.4, 13); archWindow(g, 26.5, 30, 4.8, 8);
  cone(g, r, 26.5, 46, 23, 22, ROOF2);
  disc(g, 26.5, 68.4, 1.4, GOLD);
  hedge(g, r, 2, 76, 4.4);
  g.restore();
  grain(s, 0.09);
}

export function buildCastle(b: SceneBuilder): SpreadSpec {
  const V = { alpha: ALPHA, beta: BETA } as const;
  const groundId = b.print('g3', [-W, 0, W, H], ground, 7);
  const wingAlpha = 80;
  const wingBeta = betaForUpright(wingAlpha * DEG, (REST_DEG / 2) * DEG) / DEG;
  const t = Math.tan(wingBeta * DEG);

  const mkWing = (id: string, side: 'A' | 'B'): VFoldSpec => {
    const sx = side === 'B' ? 1 : -1;
    const rectW: [number, number, number, number] = sx > 0 ? [-2, 0, 80, 72] : [-80, 0, 2, 72];
    const front = b.print(id, rectW, (g, s) => wing(g, s, sx), 8);
    const flip = (p: V2[]): V2[] => (sx > 0 ? p : p.map(([x, y]): V2 => [-x, y]).reverse());
    const r3 = (p: V2[]): V2[] => p.map(([x, y]): V2 => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
    // 塔の輪郭に沿わせる。壁ぎわは折り目（45°）に沿って切る
    const page: V2[] = [[0, 0], [77.8, 0], [77.8, 25.4], [40.4, 25.4], [40.4, 44.4], [41, 46], [33.4, 57], [27.6, 70], [25.4, 70], [19.6, 57], [12, 46], [12, 12 * t]];
    return {
      type: 'vfold', id, on: `t1.outer${side}`, y: 126, alpha: wingAlpha, beta: Math.round(wingBeta * 1000) / 1000, dir: 1, parts: [
        { id: 'page', panel: side === 'B' ? 'Bg' : 'Ag', outline: r3(flip(page)), front, role: 'art' },
        { id: 'wall', panel: side === 'B' ? 'Ag' : 'Bg', outline: r3(flip([[0, 0], [38, 0], [38, 32], [32, 38 * t - 2]].map(([x, y]): V2 => [x!, y!])).map(([x, y]): V2 => [-x, y]).reverse()), color: STONE, role: 'support' },
      ],
    };
  };

  return {
    id: 'castle',
    title: 'そらまで とどく おしろ',
    ground: groundId,
    gapDeg: 2.4,
    light: 'sunset',
    mechanisms: [
      b.facade({ id: 'moat', on: 'gutter', ...V, y: 34, rect: [-152, 0, 152, 34], draw: moatFront, margin: 1.2, ppmm: 8 }),
      b.facade({ id: 'gate', on: 'gutter', ...V, y: 66, rect: [-168, 0, 168, 82], draw: gateWall, margin: 1.2, round: 0.7, ppmm: 8 }),
      b.platform({ id: 't1', on: 'gutter', y0: 104, y1: 240, d: 104, h: 46, wall: wall(101, 68, 46, [-52, -26, 0, 26, 52]), top: court(102, 104, 68) }),
      b.facade({ id: 'mid', on: 't1.top', ...V, y: 124, rect: [-92, 0, 92, 92], draw: midFront, margin: 1.2, round: 0.7, ppmm: 8, hostLimit: 101, tabFrom: 14 }),
      b.platform({ id: 't2', on: 't1.top', y0: 148, y1: 228, d: 66, h: 42, wall: wall(103, 40, 42, [-26, 0, 26]), top: court(104, 66, 40), ppmm: 7 }),
      b.facade({ id: 'high', on: 't2.top', ...V, y: 155, rect: [-60, 0, 60, 96], draw: highFront, margin: 1.2, round: 0.7, ppmm: 9, hostLimit: 64, tabFrom: 14 }),
      b.platform({ id: 't3', on: 't2.top', y0: 172, y1: 214, d: 38, h: 40, wall: wall(105, 21, 40, [-9, 9]), top: court(106, 38, 21), ppmm: 8 }),
      b.facade({ id: 'keep', on: 't3.top', ...V, y: 186, rect: [-34, 0, 34, 126], draw: keep, margin: 1.1, round: 0.7, ppmm: 10, hostLimit: 36, tabFrom: 10 }),
      mkWing('wingB', 'B'),
      mkWing('wingA', 'A'),
    ],
    bulbs: [
      { id: 'c1', panel: 'keep.A', pos: [-5, 18, -11], color: '#ffc070', power: 0.7 },
      { id: 'c2', panel: 'high.A', pos: [-24, 22, -9], color: '#ffc070', power: 0.6 },
      { id: 'c3', panel: 'high.B', pos: [24, 22, -9], color: '#ffc070', power: 0.6 },
      { id: 'c4', panel: 'mid.A', pos: [-39, 24, -14], color: '#ffb866', power: 0.8 },
      { id: 'c5', panel: 'mid.B', pos: [39, 24, -14], color: '#ffb866', power: 0.8 },
    ],
  };
}
