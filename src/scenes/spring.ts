/** 見開き1「さくらの えき」— V折りの桜並木・アーチ橋 + 平行折りの駅舎 + 紙の電車 */
import {
  MARU, type Puff, alpha, clipped, curvePath, darker, disc, flower, foliage, grain, lighter, line, masonry, pick, poly, polyPath, puffs, range, rect, rng,
  scales, text, trunk, vgrad, windowPane,
} from '../art/brush.ts';
import type { Ctx, Sheet } from '../art/sheet.ts';
import type { SpreadSpec } from '../core/types.ts';
import type { V2 } from '../core/vec.ts';
import type { SceneBuilder } from './builder.ts';
import { ALPHA, BETA, BOOK } from './layout.ts';

const PINK = ['#d9718f', '#f0a0b6', '#f9c9d5', '#fff0f1'] as const;
const PINK_FAR = ['#dd94ab', '#f1b8c8', '#f9d6de', '#fff4f3'] as const;
const LEAF = ['#4f7f4a', '#7ba35c', '#a8c477', '#d5e09c'] as const;
const GRASS = '#a9c47c';

const W = BOOK.pageWidth, H = BOOK.pageHeight;

function ground(g: Ctx, s: Sheet): void {
  const r = rng(5);
  rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#b9cf86'], [0.5, GRASS], [1, '#94b872']));
  // 川
  const river: V2[] = [[-150, 280], [-128, 232], [-112, 190], [-104, 150], [-92, 110], [-84, 70], [-96, 30], [-110, -10], [-58, -10], [-50, 32], [-40, 72], [-52, 112], [-66, 152], [-72, 192], [-86, 234], [-104, 280]];
  curvePath(g, river);
  g.fillStyle = '#e8dcb4';
  g.lineWidth = 7;
  g.strokeStyle = '#e8dcb4';
  g.stroke();
  g.fillStyle = vgrad(g, 0, H, [0, '#7cc0d4'], [0.5, '#8ccbda'], [1, '#6fb2cc']);
  g.fill();
  clipped(g, () => curvePath(g, river), () => {
    for (let i = 0; i < 90; i++) {
      const y = r() * H, x = -110 + Math.sin(y / 38) * 14 + range(r, -34, 60);
      line(g, [[x, y], [x + range(r, 4, 13), y + range(r, -0.6, 0.6)]], alpha('#ffffff', range(r, 0.25, 0.65)), range(r, 0.35, 0.9));
    }
    for (let i = 0; i < 60; i++) disc(g, range(r, -140, -40), r() * H, range(r, 0.9, 1.7), pick(r, PINK), 0.9, r() * 3);
  });
  // 駅前広場と道
  const path: V2[] = [[-62, 176], [62, 176], [58, 156], [34, 138], [24, 112], [27, 78], [44, 40], [60, -8], [14, -8], [2, 40], [-20, 78], [-23, 112], [-34, 138], [-58, 156]];
  curvePath(g, path);
  g.fillStyle = '#f0e0bd';
  g.fill();
  clipped(g, () => curvePath(g, path), () => {
    for (let i = 0; i < 700; i++) {
      const c = pick(r, ['#e3cfa3', '#f7ecd2', '#dcc596', '#eed9b0']);
      disc(g, range(r, -64, 64), range(r, -6, 178), range(r, 1.1, 2.8), alpha(c, 0.7), range(r, 0.8, 1.6), r() * 3);
    }
  });
  g.lineWidth = 1;
  // 草と花
  for (let i = 0; i < 1500; i++) {
    const x = range(r, -W, W), y = r() * H;
    if (Math.abs(x + 80 + Math.sin(y / 38) * 8) < 36 || (Math.abs(x) < 40 && y < 180)) continue;
    const c = pick(r, LEAF);
    line(g, [[x, y], [x + range(r, -0.8, 0.8), y + range(r, 1.4, 3.6)]], alpha(c, 0.55), 0.45);
  }
  for (let i = 0; i < 130; i++) {
    const x = range(r, -W + 6, W - 6), y = r() * H;
    if (Math.abs(x + 78) < 44 || (Math.abs(x) < 44 && y < 186)) continue;
    flower(g, x, y, range(r, 1.3, 2.3), pick(r, ['#fffaf0', '#fbe27a', '#f6b7c6', '#fffaf0']), '#e9a93c', 5, r() * 6);
  }
  // 散った花びら
  for (let i = 0; i < 620; i++) {
    const a = r() < 0.5 ? -1 : 1;
    disc(g, a * (112 + (r() + r() - 1) * 92), 150 + (r() + r() - 1) * 130, range(r, 0.8, 1.5), alpha(pick(r, PINK), 0.9), 0.75, r() * 3);
  }
  // 木の根元の影
  for (const x of [-112, 112]) disc(g, x, 166, 46, alpha('#3e6a44', 0.2), 20);
  // ことば
  text(g, 'さくらの えきに、', 142, 26, { size: 8.4, color: '#4c5a34', font: MARU, track: 0.04 });
  text(g, 'でんしゃが やってきた。', 142, 14, { size: 8.4, color: '#4c5a34', font: MARU, track: 0.04 });
  grain(s, 0.1);
}

function flowers(g: Ctx, s: Sheet): void {
  const r = rng(21);
  // 草むら
  for (let i = 0; i < 520; i++) {
    const x = range(r, -148, 148);
    const h = 5 + 7 * r() + 4 * Math.sin(x / 17) ** 2;
    poly(g, [[x - 0.9, 0], [x + 0.9, 0], [x + range(r, -2.4, 2.4), h]], pick(r, ['#5f9150', '#7bab5c', '#93bd6b', '#4d7f49']));
  }
  rect(g, -149, 0, 298, 4.6, '#6d9d55', 1);
  // 菜の花
  const nano = (x: number, h: number): void => {
    line(g, [[x, 2], [x + range(r, -1, 1), h]], '#6ea052', 0.9);
    for (let i = 0; i < 3; i++) disc(g, x + range(r, -2.6, 2.6), h * range(r, 0.35, 0.7), 2.2, '#86b660', 0.9, range(r, -0.8, 0.8));
    for (let i = 0; i < 22; i++) disc(g, x + range(r, -3.2, 3.2), h + range(r, -2.6, 3), range(r, 0.8, 1.35), pick(r, ['#f7d23e', '#fbe066', '#f0be2a', '#fdeb93']));
  };
  for (let i = 0; i < 62; i++) {
    const x = -146 + (i / 61) * 292 + range(r, -2, 2);
    if (Math.abs(x) < 26 || (x > 60 && x < 104)) continue;
    nano(x, range(r, 14, 25));
  }
  // チューリップ
  const tulip = (x: number, h: number, c: string): void => {
    line(g, [[x, 1], [x, h]], '#5d934c', 1);
    poly(g, [[x, 2], [x - 4, h * 0.62], [x - 0.8, h * 0.4]], '#74a857');
    poly(g, [[x, 2], [x + 3.8, h * 0.7], [x + 0.8, h * 0.4]], '#68a050');
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - 3, h + 5.5);
    g.quadraticCurveTo(x - 3.6, h - 1.2, x, h - 1.4);
    g.quadraticCurveTo(x + 3.6, h - 1.2, x + 3, h + 5.5);
    g.lineTo(x + 1.3, h + 3.4);
    g.lineTo(x, h + 6.2);
    g.lineTo(x - 1.3, h + 3.4);
    g.fill();
    poly(g, [[x, h - 1], [x + 1.4, h + 3], [x, h + 6], [x - 1.4, h + 3]], lighter(c, 0.25));
  };
  [-22, -15.5, -8.5, 7.5, 14.5, 21, 64, 71, 78.5, 85.5, 92.5, 99].forEach((x, i) => tulip(x, 12 + ((i * 7) % 5) * 1.4, ['#e2574c', '#f2a0b4', '#f6efe0', '#ec7d4d'][i % 4]!));
  // 立て札
  rect(g, -51.2, 0, 2.6, 24, '#8d6242');
  poly(g, [[-66, 17], [-38, 17], [-33, 22.5], [-38, 28], [-66, 28]], '#f3e3c2', '#8d6242', 0.9);
  text(g, 'えき', -51, 22.4, { size: 7.6, color: '#6b4630' });
  // ねこ
  const cx = 40;
  g.fillStyle = '#f3efe6';
  curvePath(g, [[cx - 6, 3], [cx - 6.6, 9], [cx - 4, 14], [cx - 5.2, 19.5], [cx - 4.6, 24.6], [cx - 2, 21.8], [cx + 2, 21.8], [cx + 4.6, 24.6], [cx + 5.2, 19.5], [cx + 3.6, 14], [cx + 6.4, 8], [cx + 6, 3]]);
  g.fill();
  disc(g, cx - 2.6, 20, 2.6, '#e8a35c', 2.2);
  disc(g, cx + 5, 7, 2.4, '#e8a35c', 3);
  disc(g, cx - 2, 18, 0.62, '#3c3230');
  disc(g, cx + 2, 18, 0.62, '#3c3230');
  disc(g, cx, 16.6, 0.5, '#e98f8f');
  line(g, [[cx + 6, 4], [cx + 11, 6], [cx + 11.6, 11], [cx + 9.6, 13]], '#f3efe6', 2);
  grain(s, 0.12);
}

const ARCHES = [-118, -59, 0, 59, 118];
function viaduct(g: Ctx, s: Sheet): void {
  const r = rng(8);
  const X = 177, deck = 43, top = 50;
  clipped(g, polyPath(g, [[-X, 0], [X, 0], [X, deck], [-X, deck]]), () => masonry(g, r, -X, 0, 2 * X, deck, '#c98468', 7.6, 3.3, 0.16));
  g.fillStyle = vgrad(g, 0, deck, [0, 'rgba(90,40,40,0.34)'], [0.5, 'rgba(90,40,40,0.08)'], [1, 'rgba(255,230,200,0.12)']);
  g.fillRect(-X, 0, 2 * X, deck);
  // 迫石
  for (const cx of ARCHES) {
    const n = 15;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI, a1 = ((i + 0.92) / n) * Math.PI;
      const P = (a: number, q: number): V2 => [cx + Math.cos(a) * q, 15.5 + Math.sin(a) * q];
      poly(g, [P(a0, 22), P(a1, 22), P(a1, 27), P(a0, 27)], i % 2 ? '#f1e2c6' : '#e6d2b0');
    }
    for (const sx of [-1, 1]) {
      rect(g, cx + sx * 24.5 - 2.5, 0, 5, 15, '#ead8b8');
      rect(g, cx + sx * 24.5 - 3.4, 13.4, 6.8, 2.6, '#f4e8d0', 0.4);
    }
  }
  // 笠木と欄干
  rect(g, -X, deck - 1, 2 * X, 3, '#f3e6cb');
  rect(g, -X, deck - 1.8, 2 * X, 0.9, '#b88a68');
  rect(g, -X, deck + 2, 2 * X, top - deck - 2, '#dfc7a0');
  for (let x = -X + 3; x < X; x += 7.4) rect(g, x, deck + 2.7, 4.6, top - deck - 4.2, '#f6ecd6', 0.7);
  rect(g, -X, top - 1.4, 2 * X, 1.4, '#6e5a52');
  // ツタと花びら
  for (const [x, h] of [[-88, 30], [30, 26], [147, 38], [-150, 34]] as const) {
    for (let i = 0; i < 90; i++) disc(g, x + (r() - 0.5) * 13 * (1 - i / 160), (i / 90) * h, range(r, 0.8, 1.7), pick(r, LEAF), 0.95, r() * 3);
  }
  for (let i = 0; i < 90; i++) disc(g, range(r, -X, X), range(r, 1, top), 0.95, alpha(pick(r, PINK), 0.95), 0.6, r() * 3);
  // アーチを抜く
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (const cx of ARCHES) {
    g.beginPath();
    g.moveTo(cx - 22, -2);
    g.lineTo(cx - 22, 15.5);
    g.arc(cx, 15.5, 22, Math.PI, 0, true);
    g.lineTo(cx + 22, -2);
    g.fill();
  }
  g.restore();
  grain(s, 0.12);
}

function sakuraFront(g: Ctx, s: Sheet): void {
  const r = rng(31);
  for (const sx of [-1, 1]) {
    trunk(g, sx * 112, 62, 7.4, '#7a5145', [[-sx * 27, 20, 0.62], [sx * 30, 24, 0.55], [sx * 12, 26, 0.8]]);
    const ps: Puff[] = [
      ...puffs(r, sx * 112, 80, 50, 27, 26, [10, 17]),
      ...puffs(r, sx * 146, 62, 24, 17, 9, [8, 13]),
      ...puffs(r, sx * 80, 62, 18, 14, 7, [7, 11]),
    ].filter((p) => p.y + p.r < 111 && Math.abs(p.x) + p.r < 171 && Math.abs(p.x) - p.r > 60);
    foliage(g, r, ps, PINK, 1.5);
    // 枝をすこし手前に見せる
    for (const [dx, dy] of [[-16, 14], [18, 17]] as const) line(g, [[sx * 112 + dx * 0.25, 56], [sx * 112 + dx, 56 + dy]], alpha('#7a5145', 0.75), 1.7);
  }
  // 低い植え込みで中央をつなぐ
  for (let i = 0; i < 74; i++) {
    const x = -172 + (i / 73) * 344;
    if (Math.abs(Math.abs(x) - 112) < 8) continue;
    disc(g, x, 4.4 + r() * 1.6, range(r, 3.8, 5.4), pick(r, ['#5e8f52', '#709f5a', '#84b067']));
  }
  rect(g, -174, 0, 348, 4.5, '#5e8f52');
  for (let i = 0; i < 620; i++) disc(g, range(r, -173, 173), range(r, 1, 10), range(r, 0.7, 1.3), pick(r, ['#8dba6c', '#a9cd80', '#f6b7c8', '#fff1f2', '#4f8248']), 0.75, r() * 3);
  // 街灯
  for (const x of [-52, 52]) {
    rect(g, x - 0.8, 0, 1.6, 27, '#3f5a58');
    rect(g, x - 2.6, 0, 5.2, 3, '#3f5a58', 0.8);
    disc(g, x, 30, 3.6, '#fff3cf');
    disc(g, x, 30, 2.4, '#ffe39a');
    poly(g, [[x - 4.2, 32.4], [x + 4.2, 32.4], [x, 36]], '#3f5a58');
  }
  grain(s, 0.11);
}

function stationFront(g: Ctx, s: Sheet): void {
  const r = rng(12);
  const wall = '#f7eedb', red = '#c8503d', trim = '#8c5a3f';
  // 両翼
  rect(g, -65, 0, 130, 46, vgrad(g, 0, 46, [0, '#e9d9ba'], [0.4, wall], [1, '#fbf5e8']));
  for (let y = 4; y < 46; y += 4.6) line(g, [[-65, y], [65, y]], alpha('#c9b189', 0.4), 0.3);
  // 大きな三角屋根の妻面
  poly(g, [[-64, 47], [64, 47], [0, 100]], vgrad(g, 46, 100, [0, '#f5e9d1'], [1, '#fdf8ee']));
  clipped(g, polyPath(g, [[-64, 47], [64, 47], [0, 100]]), () => { for (let x = -60; x < 62; x += 5.4) line(g, [[x, 46], [x, 100]], alpha('#d8c29a', 0.45), 0.35); });
  for (const sx of [-1, 1]) {
    const band: V2[] = [[sx * 68, 43], [sx * 60, 43], [0, 93.5], [0, 105]];
    clipped(g, polyPath(g, band), () => scales(g, -70, 40, 140, 68, red, 4.4, r));
    poly(g, [[sx * 60, 43], [sx * 58, 43], [0, 91.5], [0, 93.5]], '#fbf3e2');
  }
  disc(g, 0, 105, 2.5, '#e0a83a');
  rect(g, -0.6, 105, 1.2, 7, '#e0a83a');
  // 半円窓
  g.fillStyle = trim;
  g.beginPath(); g.arc(0, 52, 19.5, 0, Math.PI); g.fill();
  g.fillStyle = vgrad(g, 52, 71, [0, '#a9d3dc'], [1, '#6fa9bd']);
  g.beginPath(); g.arc(0, 53, 17, 0, Math.PI); g.fill();
  for (let i = 1; i < 6; i++) line(g, [[0, 53], [Math.cos((i / 6) * Math.PI) * 17, 53 + Math.sin((i / 6) * Math.PI) * 17]], '#fdf6e6', 1);
  line(g, Array.from({ length: 21 }, (_, i): V2 => [Math.cos((i / 20) * Math.PI) * 9, 53 + Math.sin((i / 20) * Math.PI) * 9]), '#fdf6e6', 1);
  // 時計
  disc(g, 0, 81, 6.6, trim);
  disc(g, 0, 81, 5.5, '#fffaf0');
  for (let i = 0; i < 12; i++) disc(g, Math.sin((i / 6) * Math.PI) * 4.5, 81 + Math.cos((i / 6) * Math.PI) * 4.5, 0.35, '#5a4636');
  line(g, [[0, 81], [0, 84.4]], '#3f3230', 0.7);
  line(g, [[0, 81], [2.4, 79.6]], '#3f3230', 0.8);
  // 駅名
  rect(g, -27, 41.4, 54, 9.4, '#2f5d54', 1.2);
  rect(g, -26, 42.4, 52, 7.4, '#3a6e63', 0.8);
  text(g, 'さくら駅', 0, 46, { size: 6.8, color: '#fff7e4', track: 0.22 });
  // 庇
  poly(g, [[-46, 34], [46, 34], [42, 39.5], [-42, 39.5]], red);
  rect(g, -46.5, 32.6, 93, 1.9, '#fdf4e0');
  // 入口
  rect(g, -20, 0, 40, 32.6, trim);
  rect(g, -18, 0, 36, 31, vgrad(g, 0, 31, [0, '#e9b061'], [0.5, '#ffdf9c'], [1, '#c98a48']));
  for (const x of [-9, 0, 9]) rect(g, x - 0.6, 0, 1.2, 31, trim);
  rect(g, -18, 21, 36, 1, trim);
  for (const x of [-13.5, -4.5, 4.5, 13.5]) rect(g, x - 2.4, 0, 4.8, 8, '#5d7f86', 0.6);
  // 駅員さん
  rect(g, 26.6, 1, 6, 11, '#31456b', 1.2);
  disc(g, 29.6, 15, 2.9, '#f3cfae');
  rect(g, 26.2, 16.4, 6.8, 2, '#31456b', 0.6);
  rect(g, 26.8, 18, 5.6, 1.7, '#31456b', 0.6);
  rect(g, 32.6, 6, 1, 7, '#31456b');
  poly(g, [[33.6, 13], [38, 14.4], [33.6, 16.4]], '#e2574c');
  // 左右の窓と掲示板
  for (const x of [-57, -40]) windowPane(g, x, 13, 11, 15, { frame: trim, glass: '#8fc2cf', bars: [2, 3], sill: '#d8bd90' });
  windowPane(g, 46, 13, 11, 15, { frame: trim, glass: '#8fc2cf', bars: [2, 3], sill: '#d8bd90' });
  // 花の鉢
  for (const x of [-26, 23, 41, -61, 61]) {
    poly(g, [[x - 2.6, 5], [x + 2.6, 5], [x + 2, 0], [x - 2, 0]], '#b96a48');
    for (let i = 0; i < 16; i++) disc(g, x + range(r, -3, 3), 5.4 + r() * 4, range(r, 0.7, 1.3), pick(r, ['#f2a0b4', '#e2574c', '#fbe27a', '#7ba35c', '#5f9150']));
  }
  rect(g, -65, 0, 130, 1.8, '#b99c78');
  grain(s, 0.09);
}

function sakuraBack(g: Ctx, s: Sheet): void {
  const r = rng(47);
  for (const sx of [-1, 1]) {
    trunk(g, sx * 100, 98, 6, '#8d665a', [[sx * 30, 26, 0.5], [sx * 14, 30, 0.78]]);
    trunk(g, sx * 152, 62, 4.6, '#8d665a', []);
  }
  const ps: Puff[] = [];
  for (let i = 0; i <= 46; i++) {
    const a = Math.PI * (i / 46);
    const cx = Math.cos(a) * 118, cy = 74 + Math.sin(a) * 58;
    for (let k = 0; k < 4; k++) ps.push({ x: cx + range(r, -20, 20), y: cy + range(r, -13, 13), r: range(r, 9, 15) });
  }
  for (const sx of [-1, 1]) ps.push(...puffs(r, sx * 148, 66, 23, 24, 14, [8, 13]));
  // 左右の枝を中央でつなぐ。V折りは折り目で1枚につながっていないと立たない
  for (let x = -34; x <= 34; x += 8.5) ps.push({ x, y: 131 + range(r, -1.5, 1.5), r: range(r, 11.5, 13.5) });
  // 駅舎が畳まれるときに通る中央（|x|<74, y<112）は紙を残さない
  const ok = ps.filter((p) => p.y + p.r < 148 && Math.abs(p.x) + p.r < 171 && (Math.abs(p.x) - p.r > 77 || p.y - p.r > 115));
  foliage(g, r, ok, PINK_FAR, 1.6);
  for (let i = 0; i < 240; i++) disc(g, range(r, 80, 171) * (r() < 0.5 ? -1 : 1), range(r, 0, 6), range(r, 1.6, 3), pick(r, ['#86ad72', '#9cbf82', '#b8d197']));
  for (const sx of [-1, 1]) rect(g, sx > 0 ? 79 : -172, 0, 93, 3.4, '#86ad72');
  grain(s, 0.1);
}

function car(kind: 'head' | 'mid' | 'tail') {
  return (g: Ctx, s: Sheet): void => {
    const body = '#d5553d', cream = '#fbf0d8', roof = '#6d8f93';
    rect(g, -13, 0.2, 7, 2.4, '#4a4648', 0.8);
    rect(g, 6, 0.2, 7, 2.4, '#4a4648', 0.8);
    for (const x of [-11.6, -7.6, 7.6, 11.6]) disc(g, x, 1.2, 1.25, '#2f2d30');
    g.fillStyle = cream;
    g.beginPath();
    g.roundRect(-16, 2, 32, 14.6, kind === 'mid' ? 1.2 : [1.2, 1.2, 1.2, 1.2]);
    g.fill();
    clipped(g, () => { g.beginPath(); g.roundRect(-16, 2, 32, 14.6, 1.2); }, () => {
      rect(g, -16, 2, 32, 5.8, body);
      rect(g, -16, 7.8, 32, 0.7, '#f2c14e');
      rect(g, -16, 2, 32, 1.1, darker(body, 0.3));
    });
    rect(g, -15.4, 16, 30.8, 2, roof, 0.9);
    const front = kind === 'head' ? 11.2 : 13.6, back = kind === 'tail' ? -11.2 : -13.6;
    for (let x = back; x < front - 3; x += 5) rect(g, x, 9.4, 3.9, 5, '#8cc4d3', 0.6);
    for (let x = back; x < front - 3; x += 5) poly(g, [[x + 0.4, 14], [x + 2, 14], [x + 0.9, 9.8], [x + 0.4, 9.8]], 'rgba(255,255,255,0.55)');
    rect(g, -2.4, 2.8, 4.6, 12.2, darker(cream, 0.08), 0.5);
    rect(g, -1.6, 9, 3, 5, '#8cc4d3', 0.4);
    line(g, [[-0.1, 3], [-0.1, 15]], alpha('#8a6a50', 0.7), 0.3);
    if (kind === 'head') { rect(g, 12.4, 9, 3.2, 5.6, '#7db7c8', 0.6); disc(g, 15, 5.6, 1, '#fff2b8'); }
    if (kind === 'tail') { rect(g, -15.6, 9, 3.2, 5.6, '#7db7c8', 0.6); disc(g, -15, 5.6, 0.9, '#ff8a70'); }
    grain(s, 0.07);
  };
}

export function buildSpring(b: SceneBuilder): SpreadSpec {
  const V = { on: 'gutter', alpha: ALPHA, beta: BETA } as const;
  const groundId = b.print('g1', [-W, 0, W, H], ground, 7);
  const tile = '#c65342';
  return {
    id: 'spring',
    title: 'さくらの えき',
    ground: groundId,
    gapDeg: 1.9,
    light: 'morning',
    mechanisms: [
      b.facade({ id: 'flowers', ...V, y: 40, rect: [-152, 0, 152, 33], draw: flowers, margin: 1.3 }),
      b.facade({ id: 'viaduct', ...V, level: true, y: 92, rect: [-180, 0, 180, 54], draw: viaduct, margin: 1.3, round: 0.8 }),
      b.facade({ id: 'sakuraFront', ...V, y: 132, rect: [-176, 0, 176, 116], draw: sakuraFront }),
      b.facade({ id: 'station', ...V, y: 164, rect: [-71, 0, 71, 116], draw: stationFront, margin: 1.5, ppmm: 8 }),
      b.platform({
        id: 'hall', on: 'gutter', y0: 196, y1: 254, d: 58, h: 50,
        wall: (g, s) => {
          rect(g, -29, 0, 58, 50, '#f3e7cf');
          for (let y = 4; y < 50; y += 4.6) line(g, [[-29, y], [29, y]], alpha('#c9b189', 0.4), 0.3);
          for (const x of [-22, -5.5, 11]) windowPane(g, x, 15, 11, 18, { frame: '#8c5a3f', glass: '#8fc2cf', bars: [2, 3], sill: '#d8bd90' });
          rect(g, -29, 0, 58, 4, '#b99c78');
          grain(s, 0.08);
        },
        top: (g) => rect(g, -58, -29, 116, 58, '#efe6d2'),
      }),
      b.gable({
        id: 'roof', on: 'hall.top', y0: 196, y1: 254, a: 58, c: 74, eave: 7, over: 4,
        draw: (g, s) => {
          const [x0, y0, x1, y1] = s.rect;
          scales(g, x0, y0, x1 - x0, y1 - y0, tile, 6, rng(3));
          rect(g, x0, y1 - 3, x1 - x0, 3, lighter(tile, 0.12));
          rect(g, x0, y0, x1 - x0, 1.6, '#fbf0dc');
          grain(s, 0.1);
        },
      }),
      b.facade({ id: 'sakuraBack', ...V, y: 224, rect: [-176, 0, 176, 152], draw: sakuraBack }),
    ],
    train: {
      on: 'viaduct', y: 52.25, from: -66, to: 166,
      cars: [
        { base: 22, gap: 11.8, part: b.piece('car_head', [-18, -1, 18, 20], car('head')) },
        { base: 22, gap: 11.8, part: b.piece('car_mid', [-18, -1, 18, 20], car('mid')) },
        { base: 22, gap: 11.8, part: b.piece('car_tail', [-18, -1, 18, 20], car('tail')) },
      ],
    },
    confetti: { count: 260, colors: ['#f9c9d5', '#f0a0b6', '#fff0f1', '#f6b7c6'], size: 5.2, seed: 4 },
  };
}

