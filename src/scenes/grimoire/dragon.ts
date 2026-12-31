/** 見開き3「でっかいの」— 浮き段を3つ重ねた胴に、前足・胸・首・頭のV折りを載せ、いちばん奥で翼を広げる */
import { MIN, alpha, clipped, curvePath, darker, disc, grain, lighter, line, pick, poly, range, rect, rgrad, rng, scales, text, vgrad } from '../../art/brush.ts';
import { neonLine } from '../../art/props.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { SpreadSpec } from '../../core/types.ts';
import type { V2 } from '../../core/vec.ts';
import type { SceneBuilder } from '../builder.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { CYAN, GOLD, INK, MAGENTA, VIOLET, cat, crystals, gem, ghost, glow, hoard, mage, magicCircle, mimic, shape, slime, sym } from './draw.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const SKIN = '#6a48c0', SKIN_D = '#432c86', SKIN_L = '#9a7be8', BELLY = '#f3cf86', BELLY_D = '#c98f4a', HORN = '#f6e8c8', FIN = '#f0567f', FIN_D = '#a82763';

// ── 竜の部品 ───────────────────────────────────────────────────────────

/** うろこの面。path の内側だけに、うろこ・縁の陰・光を乗せる */
function hide(g: Ctx, seed: number, path: () => void, box: [number, number, number, number], sz: number, c = SKIN): void {
  const r = rng(seed);
  path(); g.fillStyle = c; g.fill();
  clipped(g, path, () => {
    scales(g, box[0], box[1], box[2] - box[0], box[3] - box[1], c, sz, r);
    path(); g.strokeStyle = alpha(INK, 0.22); g.lineWidth = sz * 1.1; g.stroke();
  });
}
const area = (g: Ctx, p: readonly V2[]) => (): void => curvePath(g, p);
/** 腹の板。上に行くほど細くなる */
function plates(g: Ctx, y0: number, y1: number, w0: number, w1: number, n: number): void {
  for (let i = n - 1; i >= 0; i--) {
    const a = i / n, b = (i + 1) / n, ya = y0 + (y1 - y0) * a, yb = y0 + (y1 - y0) * b, wa = w0 + (w1 - w0) * a, wb = w0 + (w1 - w0) * b;
    shape(g, [[-wa, ya + 1.4], [-wa * 0.5, ya - 1.2], [0, ya - 2], [wa * 0.5, ya - 1.2], [wa, ya + 1.4], [wb, yb + 1], [0, yb], [-wb, yb + 1]], vgrad(g, ya - 2, yb + 1, [0, BELLY_D], [0.32, BELLY], [1, lighter(BELLY, 0.4)]));
    g.strokeStyle = alpha('#8a5426', 0.7); g.lineWidth = 0.6; g.beginPath(); g.moveTo(-wa, ya + 1.4); g.quadraticCurveTo(0, ya - 4.4, wa, ya + 1.4); g.stroke();
  }
}
const spike = (g: Ctx, x: number, y: number, dx: number, dy: number, w: number, c = HORN): void => {
  const L = Math.hypot(dx, dy), nx = (-dy / L) * w, ny = (dx / L) * w;
  poly(g, [[x - nx, y - ny], [x + nx, y + ny], [x + dx, y + dy]], c);
  poly(g, [[x, y], [x + nx, y + ny], [x + dx, y + dy]], alpha(darker(c, 0.35), 0.45));
};
function claw(g: Ctx, x: number, y: number, s: number): void {
  disc(g, x, y + s * 0.9, s, SKIN_L, s * 1.08); disc(g, x, y + s * 1.1, s * 0.7, lighter(SKIN_L, 0.2), s * 0.6);
  shape(g, [[x - s * 0.55, y + s * 0.72], [x - s * 0.6, y + s * 0.1], [x, y - s * 0.1], [x + s * 0.6, y + s * 0.1], [x + s * 0.55, y + s * 0.72], [x, y + s * 1.05]], HORN);
}

// ── 地面 ───────────────────────────────────────────────────────────────

function ground(g: Ctx, s: Sheet): void {
  const r = rng(401);
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#51447a'], [0.5, '#473b6e'], [1, '#3a2f5e']));
  for (let i = 0; i < 520; i++) { const x = range(r, -W, W), y = r() * H, w = range(r, 5, 17), a = r() * 3; const c = pick(r, ['#5f5190', '#443868', '#6a5a9c', '#3b3060']); poly(g, [[x, y], [x + Math.cos(a) * w, y + Math.sin(a) * w * 0.7], [x + Math.cos(a + 1.3) * w * 0.8, y + Math.sin(a + 1.3) * w * 0.7]], alpha(c, 0.55)); }
  disc(g, 0, 140, 170, rgrad(g, 0, 140, 170, [0, alpha('#ff8a3c', 0.5)], [0.55, alpha('#e0457b', 0.26)], [1, alpha('#e0457b', 0)]));
  // 溶岩の割れ目
  for (let i = 0; i < 15; i++) { let a = (i / 15) * 6.28 + r() * 0.3, x = Math.cos(a) * 120, y = 140 + Math.sin(a) * 96; const p: V2[] = [[x, y]]; for (let k = 0; k < 7; k++) { a += range(r, -0.6, 0.6); x += Math.cos(a) * 13; y += Math.sin(a) * 13; p.push([x, y]); } line(g, p, '#8a2440', 3.4); neonLine(g, p, '#ff8a3c', 1.4); }
  magicCircle(g, 0, 140, 124, { color: '#ffb35c', accent: MAGENTA, seed: 41, w: 1.4 });
  // こぼれた金貨
  for (let i = 0; i < 330; i++) { const x = range(r, -W + 6, W - 6), y = 8 + r() * r() * 130; if (x < -34 && x > -190 && y < 33) continue; const q = range(r, 1.5, 2.3), c = pick(r, ['#e2ac45', '#f0c662', '#cf9434', '#f7d983']); disc(g, x + 0.4, y - 0.6, q, darker(c, 0.5), q * 0.8); disc(g, x, y, q, c, q * 0.8); disc(g, x, y, q * 0.55, lighter(c, 0.4), q * 0.42); }
  for (let i = 0; i < 30; i++) gem(g, range(r, 20, 196), range(r, 8, 40), range(r, 1.6, 2.6), pick(r, [MAGENTA, CYAN, '#7dff9e', VIOLET]));
  text(g, '……でっかいの、', -122, 26, { size: 10, color: '#fff0d6', font: MIN, weight: 800, track: 0.02 });
  text(g, '来ちゃった。', -110, 12, { size: 10, color: '#fff0d6', font: MIN, weight: 800, track: 0.02 });
  grain(s, 0.1);
}

// ── 手前から順に ───────────────────────────────────────────────────────

function party(g: Ctx, s: Sheet): void {
  const r = rng(402);
  rect(g, -150, 0, 300, 3, '#b9802c');
  hoard(g, r, -112, 70, 17); hoard(g, r, 104, 86, 21); hoard(g, r, 16, 48, 8); hoard(g, r, -52, 50, 7);
  // 剣と王冠と旗
  for (const [x, a] of [[84, 0.3], [130, -0.24], [-132, 0.2]] as const) { g.save(); g.translate(x, 10); g.rotate(a); rect(g, -1.2, 0, 2.4, 22, '#dfe6f2'); rect(g, 0, 0, 1.2, 22, '#a9b4c9'); rect(g, -5, 21, 10, 2, GOLD, 0.6); rect(g, -1, 22, 2, 6, '#7c2f4f'); disc(g, 0, 29, 1.7, GOLD); g.restore(); }
  poly(g, [[-124, 15], [-104, 15], [-101, 26], [-108, 20], [-114, 28], [-120, 20], [-127, 26]], GOLD); for (const x of [-120, -114, -108]) gem(g, x, 17.6, 1.5, MAGENTA);
  mage(g, { x: -46, y: 4, h: 39, mood: 'joy' });
  cat(g, 14, 7, 19, -1);
  slime(g, 106, 20, 7.4); ghost(g, 68, 11, 7); mimic(g, 142, 5, 7.4);
  crystals(g, r, -146, 1, 12, [CYAN, VIOLET]);
  grain(s, 0.08);
}

/** 前足と、体を巻く尾 */
function forelegs(g: Ctx, s: Sheet): void {
  // 尾: 左の奥から手前へ回りこみ、先が立ち上がる
  const tail: V2[] = [[-60, 4], [-118, 2], [-156, 8], [-164, 30], [-150, 52], [-154, 66], [-143, 60], [-133, 44], [-142, 30], [-134, 24], [-110, 30], [-60, 46]];
  hide(g, 411, area(g, tail), [-168, -2, -50, 74], 7);
  shape(g, [[-152, 58], [-166, 66], [-158, 72], [-160, 86], [-147, 76], [-136, 82], [-139, 69], [-133, 62], [-145, 62]], FIN); line(g, [[-148, 60], [-158, 82]], FIN_D, 1); line(g, [[-146, 62], [-140, 78]], FIN_D, 1);
  for (const [x, y, dx, dy] of [[-160, 40, -9, 5], [-162, 24, -10, 0], [-152, 9, -8, -4], [-112, 30, 3, 11], [-92, 36, 3, 11], [-74, 41, 3, 11]] as const) spike(g, x, y, dx, dy, 3.4);
  // 右の尾の続き（体の反対側）
  const hip: V2[] = [[60, 0], [150, 0], [160, 16], [148, 38], [120, 52], [60, 54]];
  hide(g, 412, area(g, hip), [56, -2, 164, 58], 7);
  for (const [x, y, dx, dy] of [[154, 28, 10, 6], [140, 43, 7, 10], [122, 50, 4, 11]] as const) spike(g, x, y, dx, dy, 3.4);
  // 胴。奥の箱を隠す
  const body: V2[] = [[-108, 0], [108, 0], [110, 30], [92, 54], [40, 60], [0, 61], [-40, 60], [-92, 54], [-110, 30]];
  hide(g, 413, area(g, body), [-114, -2, 114, 64], 7.4, SKIN);
  plates(g, 2, 60, 40, 34, 6);
  glow(g, 0, 34, 54, '#ffb35c', 0.45);
  sym(g, () => {
    const leg: V2[] = [[40, 6], [38, 22], [44, 44], [52, 62], [70, 72], [92, 62], [98, 40], [92, 20], [94, 4], [66, 0]];
    hide(g, 414, area(g, leg), [34, -2, 102, 76], 6.4, lighter(SKIN, 0.1));
    for (const [x, q] of [[44, 7], [57.4, 8], [71.6, 8.2], [85, 7.4]] as const) claw(g, x, 1.4, q);
    spike(g, 95, 38, 13, 5, 3.6); spike(g, 96, 52, 12, 10, 3.6);
    g.strokeStyle = alpha(SKIN_L, 0.9); g.lineWidth = 1.6; g.beginPath(); g.moveTo(48, 50); g.quadraticCurveTo(66, 68, 88, 58); g.stroke();
  });
  grain(s, 0.08);
}

function chest(g: Ctx, s: Sheet): void {
  const torso: V2[] = [[-74, 0], [74, 0], [80, 20], [72, 40], [50, 52], [36, 60], [33, 66], [-33, 66], [-36, 60], [-50, 52], [-72, 40], [-80, 20]];
  hide(g, 421, area(g, torso), [-84, -2, 84, 70], 7);
  plates(g, 1, 66, 34, 25, 6);
  glow(g, 0, 40, 46, '#ffb35c', 0.5);
  sym(g, () => {
    // 肩の甲と、胸もとの小さな手
    const pad: V2[] = [[44, 36], [54, 56], [72, 62], [86, 50], [88, 32], [78, 22], [58, 24]];
    hide(g, 422, area(g, pad), [40, 18, 92, 66], 6, lighter(SKIN, 0.14));
    spike(g, 72, 60, 8, 17, 4.2); spike(g, 83, 50, 13, 11, 4); spike(g, 58, 57, 2, 15, 3.8);
    const arm: V2[] = [[50, 34], [38, 22], [26, 20], [22, 27], [34, 34], [46, 44]];
    hide(g, 423, area(g, arm), [18, 14, 56, 48], 4.6, lighter(SKIN, 0.2));
    for (const [x, y] of [[23, 26], [21, 21.6], [24.6, 17.4]] as const) spike(g, x, y, -8, -3, 2);
  });
  // 胸の核
  disc(g, 0, 42, 11, GOLD); gem(g, 0, 41, 8.6, MAGENTA); glow(g, 0, 42, 20, '#ff9ad0', 0.6);
  grain(s, 0.08);
}

function neck(g: Ctx, s: Sheet): void {
  const n: V2[] = [[-46, 0], [46, 0], [42, 14], [33, 28], [30, 48], [-30, 48], [-33, 28], [-42, 14]];
  sym(g, () => {
    // 首のひれ
    for (const [y, l] of [[6, 20], [24, 21]] as const) { shape(g, [[36 - y * 0.2, y], [36 - y * 0.2 + l * 0.7, y + 4], [36 - y * 0.2 + l, y + 17], [30 - y * 0.12, y + 21]], FIN); line(g, [[34 - y * 0.2, y + 5], [35 - y * 0.2 + l * 0.9, y + 15]], FIN_D, 1.1); }
  });
  hide(g, 431, area(g, n), [-50, -2, 50, 52], 6);
  plates(g, 1, 48, 24, 20, 5);
  glow(g, 0, 30, 30, '#ffb35c', 0.45);
  grain(s, 0.08);
}

/** 頭。鼻すじが折り目に来るので、開くと顔が手前へ突き出す */
function head(g: Ctx, s: Sheet): void {
  g.save();
  g.translate(0, 2);
  g.scale(1.2, 1.2);
  // 角
  sym(g, () => {
    const horn: V2[] = [[15, 58], [28, 65], [36, 80], [33, 97], [37, 112], [45, 96], [47, 76], [36, 54], [22, 46]];
    shape(g, horn, HORN);
    clipped(g, area(g, horn), () => { for (let i = 0; i < 11; i++) { g.strokeStyle = alpha('#a9854f', 0.75); g.lineWidth = 1.1; g.beginPath(); g.arc(16 + i * 2.2, 50 + i * 5.8, 15, -0.6, 0.9); g.stroke(); } poly(g, [[38, 50], [60, 60], [60, 116], [38, 112], [43, 82]], alpha('#8a5f3a', 0.3)); });
    spike(g, 27, 46, 19, 9, 4.4); spike(g, 29, 36, 17, 1, 3.8);
    // 耳のひれ
    shape(g, [[24, 40], [44, 44], [53, 36], [43, 32], [49, 22], [36, 24], [36, 14], [24, 24]], FIN); for (const [x, y] of [[50, 36], [46, 23], [36, 16]] as const) line(g, [[25, 34], [x, y]], FIN_D, 1.2);
  });
  // 下あごと口の中
  shape(g, [[-22, 24], [-19, 8], [-9, 0], [0, -1.4], [9, 0], [19, 8], [22, 24]], SKIN_D);
  shape(g, [[-18, 24], [-15, 10], [0, 4], [15, 10], [18, 24]], '#8a1838');
  disc(g, 0, 12, 15, rgrad(g, 0, 13, 15, [0, '#fff3b0'], [0.45, '#ff9a3c'], [1, alpha('#d0304a', 0)]));
  shape(g, [[-7, 7], [0, 4.6], [7, 7], [5, 13], [0, 14.6], [-5, 13]], '#ff8fa8');
  sym(g, () => { for (const [x, y, h] of [[4, 4, 5], [9, 5.6, 6], [14, 9, 6.6]] as const) poly(g, [[x - 2, y], [x + 2, y + 0.8], [x, y + h]], '#fffaf0'); });
  // 顔
  const f: V2[] = [[0, 70], [14, 66], [25, 54], [30, 38], [26, 27], [21, 20], [14, 17], [7, 15], [0, 14], [-7, 15], [-14, 17], [-21, 20], [-26, 27], [-30, 38], [-25, 54], [-14, 66]];
  hide(g, 441, area(g, f), [-34, 10, 34, 74], 5, SKIN);
  sym(g, () => {
    for (const [x, y, h] of [[5, 15.4, 5], [10.4, 16.6, 7.6], [16.4, 19, 6]] as const) poly(g, [[x - 2.2, y + 1.4], [x + 2.2, y + 1.8], [x + 0.2, y - h]], '#fffaf0');
    // ほお・鼻
    shape(g, [[2, 38], [12, 34], [21, 26], [15, 19], [6, 17.4], [2, 20]], lighter(SKIN, 0.18));
    disc(g, 6.6, 25.4, 2.7, INK, 1.7, 0.5); glow(g, 6.6, 25, 5, '#ff8a3c', 0.7);
    // 目
    const e: V2[] = [[8, 41], [16, 49], [27, 52], [26, 44], [17, 39]];
    shape(g, e.map(([x, y]): V2 => [17 + (x - 17) * 1.26, 45 + (y - 45) * 1.36]), INK);
    shape(g, e, '#fff2a8');
    clipped(g, area(g, e), () => { disc(g, 18, 45.6, 6, rgrad(g, 18, 45.6, 6, [0, '#fff6b8'], [0.5, '#ffc52e'], [1, '#ff6a2a'])); disc(g, 17.6, 45.4, 1.3, INK, 5); });
    glow(g, 18, 46, 14, '#ffd24a', 0.6);
    // 眉の甲
    shape(g, [[2, 46], [12, 53], [28, 60], [33, 58], [27, 53], [15, 47.6], [4, 41]], SKIN_L);
    spike(g, 28, 57, 10, 8, 3.2);
    line(g, [[4, 58], [13, 61]], alpha(SKIN_L, 0.8), 1.4);
  });
  // 鼻すじと額の宝石
  poly(g, [[0, 26], [3.4, 34], [4.4, 50], [0, 66], [-4.4, 50], [-3.4, 34]], SKIN_L);
  sym(g, () => spike(g, 5, 66, 5, 14, 3)); spike(g, 0, 67, 0, 20, 3.6);
  disc(g, 0, 58, 6, GOLD); gem(g, 0, 57.4, 4.8, CYAN); glow(g, 0, 58, 12, CYAN, 0.6);
  g.restore();
  grain(s, 0.07);
}

/** 翼。箱の後ろのV折りは閉じる途中で前へ倒れるので、箱の幅（|x|<ROOT）には何も置かず、左右別々に立てる */
const ROOT = 67;
function wings(g: Ctx, s: Sheet): void {
  sym(g, () => {
    const root: V2 = [ROOT + 6, 40], elbow: V2 = [83, 112], wrist: V2 = [112, 194];
    const tips: V2[] = [[163, 156], [173, 108], [160, 64], [134, 32]];
    // 膜: 指先のあいだをえぐる
    g.beginPath();
    g.moveTo(...(root as [number, number])); g.lineTo(...(elbow as [number, number])); g.lineTo(...(wrist as [number, number]));
    let last = wrist;
    for (const [i, t] of tips.entries()) { const c: V2 = i ? [(last[0] + t[0]) / 2 - 13, (last[1] + t[1]) / 2 + 3] : [(last[0] + t[0]) / 2 + 3, (last[1] + t[1]) / 2 + 8]; g.quadraticCurveTo(c[0], c[1], t[0], t[1]); last = t; }
    g.lineTo(122, 0); g.lineTo(ROOT + 2, 0);
    g.closePath();
    g.fillStyle = rgrad(g, 96, 84, 118, [0, '#ffc06a'], [0.5, FIN], [1, FIN_D]);
    g.fill();
    g.save(); g.globalCompositeOperation = 'source-atop';
    const r = rng(451);
    for (let i = 0; i < 70; i++) { const t = pick(r, tips), k = range(r, 0.2, 0.95), x = wrist[0] + (t[0] - wrist[0]) * k, y = wrist[1] + (t[1] - wrist[1]) * k; line(g, [[x, y], [x + range(r, -13, 13), y + range(r, -14, 2)]], alpha('#ffe2b8', 0.3), 0.7); }
    g.restore();
    // 骨と腕
    for (const t of tips) { curvePath(g, [wrist, [(wrist[0] + t[0]) / 2 + 3, (wrist[1] + t[1]) / 2 + 5], t], false); g.strokeStyle = SKIN_D; g.lineWidth = 4.4; g.stroke(); g.strokeStyle = SKIN_L; g.lineWidth = 1.8; g.stroke(); }
    for (const [c, w] of [[SKIN_D, 12.6], [SKIN, 9.4], [SKIN_L, 2.6]] as const) { curvePath(g, [root, elbow, wrist], false); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
    spike(g, wrist[0], wrist[1], 1, 17, 4.2); spike(g, wrist[0] - 3, wrist[1], -10, 9, 3.2); disc(g, ...wrist, 6.4, SKIN); disc(g, ...elbow, 6.8, SKIN);
    // 地面に貼る足もと
    const base: V2[] = [[ROOT + 1, 0], [128, 0], [126, 18], [112, 34], [90, 46], [ROOT + 4, 48]];
    poly(g, base, SKIN_D);
    clipped(g, () => { g.beginPath(); base.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }, () => scales(g, ROOT, 0, 64, 50, SKIN_D, 7, r));
  });
  grain(s, 0.08);
}

// ── 段の壁と床 ──────────────────────────────────────────────────────────

const side = (seed: number, D: number, h: number) => (g: Ctx, s: Sheet): void => {
  scales(g, -D, 0, 2 * D, h + 2, SKIN, 7.6, rng(seed));
  rect(g, -D, 0, 2 * D, h, vgrad(g, 0, h, [0, alpha(INK, 0.4)], [0.7, alpha(INK, 0)]));
  grain(s, 0.08);
};
const back = (seed: number, d: number, D: number) => (g: Ctx, s: Sheet): void => {
  scales(g, -d, -D, 2 * d, 2 * D, darker(SKIN, 0.08), 8, rng(seed));
  // 背びれ
  for (let y = -D + 44; y < D - 6; y += 13) poly(g, [[-5, y], [5, y], [0, y + 11]], FIN);
  grain(s, 0.08);
};

export function buildDragon(b: SceneBuilder): SpreadSpec {
  const V = { alpha: ALPHA, beta: BETA } as const;
  const groundId = b.print('g3', [-W, 0, W, H], ground, 7);
  return {
    id: 'dragon',
    title: 'でっかいの',
    ground: groundId,
    gapDeg: 2.4,
    light: 'sunset',
    mechanisms: [
      b.facade({ id: 'party', on: 'gutter', ...V, y: 50, rect: [-154, 0, 154, 62], draw: party, margin: 1.1, round: 0.8, ppmm: 9 }),
      b.facade({ id: 'forelegs', on: 'gutter', ...V, y: 76, rect: [-172, 0, 172, 92], draw: forelegs, margin: 1.2, round: 0.8, ppmm: 8 }),
      b.platform({ id: 't1', on: 'gutter', y0: 104, y1: 226, d: 64, h: 46, wall: side(461, 61, 46), top: back(462, 64, 61) }),
      b.facade({ id: 'chest', on: 't1.top', ...V, y: 122, rect: [-100, 0, 100, 84], draw: chest, margin: 1.2, round: 0.8, ppmm: 8, hostLimit: 62, tabFrom: 14 }),
      b.platform({ id: 't2', on: 't1.top', y0: 144, y1: 214, d: 47, h: 40, wall: side(463, 35, 40), top: back(464, 47, 35), ppmm: 7 }),
      b.facade({ id: 'neck', on: 't2.top', ...V, y: 152, rect: [-62, 0, 62, 56], draw: neck, margin: 1.2, round: 0.8, ppmm: 9, hostLimit: 45, tabFrom: 12 }),
      b.platform({ id: 't3', on: 't2.top', y0: 170, y1: 208, d: 32, h: 36, wall: side(465, 19, 36), top: back(466, 32, 19), ppmm: 8 }),
      b.facade({ id: 'head', on: 't3.top', ...V, y: 178, rect: [-70, 0, 70, 142], draw: head, margin: 1.1, round: 0.8, ppmm: 10, hostLimit: 30, tabFrom: 8 }),
      b.facade({ id: 'wings', on: 'gutter', ...V, y: 238, rect: [-180, 0, 180, 216], draw: wings, margin: 1.2, round: 0.9, ppmm: 7 }),
    ],
    bulbs: [
      { id: 'd1', panel: 'head.A', pos: [-21.6, 56, -10], color: '#ffd24a', power: 0.7 }, { id: 'd2', panel: 'head.B', pos: [21.6, 56, -10], color: '#ffd24a', power: 0.7 },
      { id: 'd3', panel: 'head.A', pos: [-5, 16, -8], color: '#ff9a3c', power: 0.6 },
      { id: 'd4', panel: 'chest.A', pos: [-20, 26, -12], color: '#ff9a6a', power: 0.55 }, { id: 'd5', panel: 'chest.B', pos: [20, 26, -12], color: '#ff9a6a', power: 0.55 },
      { id: 'w1', panel: 'wings.A', pos: [-118, 104, -14], color: '#ff9a5a', power: 1 }, { id: 'w2', panel: 'wings.B', pos: [118, 104, -14], color: '#ff9a5a', power: 1 },
      { id: 'd6', panel: 'forelegs.A', pos: [-20, 30, -14], color: '#ffa04a', power: 0.7 }, { id: 'd7', panel: 'forelegs.B', pos: [20, 30, -14], color: '#ffa04a', power: 0.7 },
    ],
  };
}
