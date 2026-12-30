/** 見開き2「ひるの まち、よるの まち」— タブを引くとフラップが裏返り、昼の商店街が夜の屋台街に入れ替わる */
import {
  MARU, alpha, awning, clipped, cloud, curvePath, darker, disc, foliage, grain, lighter, line, pick, poly, polyPath, puffs, range,
  rect, rgrad, rng, scales, text, vgrad, windowPane,
} from '../art/brush.ts';
import { bicycle, dog, lantern, mailbox, neon, neonLine, noren, person, roundPoly, stars } from '../art/props.ts';
import type { Ctx, Sheet } from '../art/sheet.ts';
import type { BulbSpec, PartSpec, SpreadSpec } from '../core/types.ts';
import type { V2 } from '../core/vec.ts';
import type { SceneBuilder } from './builder.ts';
import { ALPHA, BETA, BOOK } from './layout.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
/** フラップの外形。右下はタブのために切り欠く */
const FX = 188, FY0 = 5, FY1 = 265, NX = 156, NY = 31;
const STRAP = { q: 24, r: 24, y: 14, w: 14 };
const CREAM = '#f4ead3';

/**
 * 昼でも夜でも見える外周の額縁。両ページ・両面で同じ絵にして、切り替わりの継ぎ目を隠す。
 * inset: 夜の絵を内側へ縮める量。畳んだフラップは紙束の厚みで少し浮くので、縁から紺色がのぞかないようにする
 */
function border(g: Ctx, inset = 0): void {
  // フラップの下からはみ出す部分だけを額縁にする
  g.save();
  g.beginPath();
  g.rect(-W, 0, 2 * W, H);
  const fx = FX - inset, nx = NX - inset, ny = NY + inset, y0 = FY0 + inset, y1 = FY1 - inset;
  const hole = roundPoly([[-fx, ny], [-nx, ny], [-nx, y0], [nx, y0], [nx, ny], [fx, ny], [fx, y1], [-fx, y1]], 3);
  hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.clip('evenodd');
  rect(g, -W, 0, 2 * W, H, CREAM);
  for (let y = 9; y < H; y += 9) for (const x of [-199, 199]) { disc(g, x, y, 1.5, '#e9b8a0'); disc(g, x, y + 4.5, 0.8, '#8fb9b2'); }
  g.restore();
}

function paving(g: Ctx, seed: number, tones: string[], joint: string): void {
  const r = rng(seed);
  rect(g, -W, 0, 2 * W, H, joint);
  for (let j = 0; j * 9 < H; j++) {
    for (let i = -1; i < 36; i++) {
      const x = -W + i * 12.4 + (j % 2 ? 6.2 : 0);
      rect(g, x + 0.3, j * 9 + 0.3, 11.8, 8.4, pick(r, tones), 0.7);
    }
  }
}
const ROAD: V2[] = [[-62, -2], [-50, 80], [-42, 150], [-36, 272], [36, 272], [42, 150], [50, 80], [62, -2]];

function dayGround(g: Ctx, s: Sheet): void {
  const r = rng(61);
  paving(g, 3, ['#f0dcb6', '#ecd5ab', '#f4e4c4', '#e8cfa2'], '#d9bf92');
  poly(g, ROAD, '#c3ccc8');
  clipped(g, polyPath(g, ROAD), () => {
    for (let i = 0; i < 900; i++) disc(g, range(r, -62, 62), range(r, 0, H), range(r, 0.3, 0.9), alpha(pick(r, ['#aab5b2', '#d8dfdb', '#b8c2be']), 0.7));
    for (let i = -4; i <= 4; i++) rect(g, i * 11.4 - 3.6, 96, 7.2, 26, '#f8f4e8', 0.6);
  });
  for (const sx of [-1, 1]) line(g, ROAD.filter(([x]) => Math.sign(x) === sx).map(([x, y]): V2 => [x + sx * 1.4, y]), '#fbf6ea', 2.2);
  // けんけんぱ
  const chalk = (x: number, y: number, c: string): void => { g.strokeStyle = alpha(c, 0.85); g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); };
  chalk(34, 40, '#e98a9c'); chalk(36, 52, '#5aa5b8'); chalk(30, 63.5, '#e2a83d'); chalk(41.5, 63.5, '#e2a83d');
  // 植え込みの影・木漏れ日
  for (const sx of [-1, 1]) for (let i = 0; i < 50; i++) disc(g, sx * range(r, 70, 180), range(r, 176, 262), range(r, 2, 7), alpha('#fff6da', 0.3));
  for (let i = 0; i < 80; i++) disc(g, range(r, -186, 186), range(r, 8, 262), 1.2, alpha(pick(r, ['#8bb06a', '#e2a83d', '#c9d79a']), 0.8), 0.6, r() * 3);
  text(g, 'ひるの しょうてんがい。', -104, 47, { size: 8.4, color: '#5b4a33', font: MARU, track: 0.03 });
  text(g, 'みぎの タブを ひくと……', -104, 34.5, { size: 8.4, color: '#5b4a33', font: MARU, track: 0.03 });
  // タブへの矢印
  const c = '#d9553f';
  g.setLineDash([3.2, 3]);
  line(g, [[96, 44], [116, 47], [136, 42], [150, 33]], c, 1.5);
  g.setLineDash([]);
  poly(g, [[156, 28], [152.6, 37], [146.6, 30.6]], c);
  // ひもの通るスリット
  rect(g, -STRAP.q - 0.5, STRAP.y - STRAP.w / 2 - 1, 1, STRAP.w + 2, '#8f7a58', 0.4);
  border(g);
  grain(s, 0.1);
}

function nightGround(g: Ctx, s: Sheet): void {
  const r = rng(62);
  paving(g, 4, ['#3b3d6b', '#343762', '#41426f', '#2f325b'], '#262849');
  poly(g, ROAD, '#2b2e55');
  clipped(g, polyPath(g, ROAD), () => {
    for (let i = 0; i < 700; i++) disc(g, range(r, -62, 62), range(r, 0, H), range(r, 0.3, 0.9), alpha(pick(r, ['#1f2145', '#3d4170', '#343868']), 0.8));
    // 濡れた路面のネオンの映り込み
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const x = range(r, -46, 46), y = range(r, 6, 200), h = range(r, 10, 34);
      const c = pick(r, ['#ff5f9e', '#3fd6e0', '#ffb347', '#8f7bff', '#ffd76a']);
      rect(g, x, y, range(r, 0.8, 2.6), h, vgrad(g, y, y + h, [0, alpha(c, 0)], [0.5, alpha(c, 0.34)], [1, alpha(c, 0)]), 0.6);
    }
  });
  for (const sx of [-1, 1]) line(g, ROAD.filter(([x]) => Math.sign(x) === sx).map(([x, y]): V2 => [x + sx * 1.4, y]), '#6a6c9e', 2);
  // 屋台からこぼれる明かり
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const [x, y, rad, c] of [[-66, 142, 52, '#ff9a45'], [-128, 156, 48, '#ff8a3a'], [66, 142, 52, '#ff9a45'], [128, 156, 48, '#ffb050'], [0, 90, 60, '#c0559a'], [-100, 60, 60, '#5b4bb0'], [100, 60, 60, '#5b4bb0']] as const) {
    disc(g, x, y, rad, rgrad(g, x, y, rad, [0, alpha(c, 0.7)], [0.5, alpha(c, 0.26)], [1, alpha(c, 0)]));
  }
  g.restore();
  for (let i = 0; i < 90; i++) disc(g, range(r, -186, 186), range(r, 8, 262), 1, alpha(pick(r, ['#ffcf7a', '#ff8fb0', '#7fd8e6']), 0.55), 0.6, r() * 3);
  text(g, '……ネオンの よるに', -104, 47, { size: 8.4, color: '#ffe9bf', font: MARU, track: 0.03 });
  text(g, 'はやがわり！', -104, 34.5, { size: 8.4, color: '#ffe9bf', font: MARU, track: 0.03 });
  border(g, 6);
  grain(s, 0.09);
}

// ── 昼 ─────────────────────────────────────────────────────────────────

/** 店の並び。昼と夜で同じ骨組みを使う: 看板アーチ */
function archShape(): V2[] {
  const p: V2[] = [];
  for (let i = 0; i <= 20; i++) { const u = i / 20; p.push([-48 + 96 * u, 70 + 4.2 * Math.sin(Math.PI * u)]); }
  for (let i = 20; i >= 0; i--) { const u = i / 20; p.push([-48 + 96 * u, 82.6 + 5.6 * Math.sin(Math.PI * u)]); }
  return p;
}

function dayBack(g: Ctx, s: Sheet): void {
  const r = rng(71);
  // 雲（煙突の湯けむりにつながる）
  cloud(g, 92, 116, 66, '#fdfeff', '#c4dbe6', 4);
  cloud(g, 52, 126, 40, '#fdfeff', '#c4dbe6', 9);
  // 山
  const hill = (x: number, w: number, h: number, c: string): void => {
    g.fillStyle = vgrad(g, 0, h, [0, darker(c, 0.16)], [1, lighter(c, 0.16)]);
    g.beginPath(); g.moveTo(x - w, 0); g.bezierCurveTo(x - w * 0.5, h * 0.1, x - w * 0.4, h, x, h); g.bezierCurveTo(x + w * 0.4, h, x + w * 0.5, h * 0.1, x + w, 0); g.fill();
  };
  clipped(g, () => { g.beginPath(); g.rect(-148, 0, 296, 150); }, () => {
    hill(-118, 74, 92, '#8fb89a'); hill(124, 80, 84, '#8fb89a'); hill(-60, 80, 70, '#a5c69a'); hill(70, 90, 66, '#a5c69a'); hill(0, 90, 62, '#b6d1a0');
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 520; i++) disc(g, range(r, -148, 148), range(r, 20, 92), range(r, 0.8, 1.6), alpha(pick(r, ['#7da67f', '#c4dba9', '#9cc08e']), 0.5), 0.8, r() * 3);
  });
  // 銭湯の煙突
  poly(g, [[58, 30], [72, 30], [70, 112], [60, 112]], vgrad(g, 30, 112, [0, '#d9b79a'], [1, '#f0dcc4']));
  rect(g, 59.2, 104, 11.6, 8, '#c8503d'); rect(g, 59.4, 92, 11.2, 4, '#c8503d');
  text(g, 'ゆ', 65, 78, { size: 9.4, color: '#b9402f', weight: 800 });
  for (const [x, y, q] of [[65, 115, 5], [67, 120, 6.4]] as const) disc(g, x, y, q, '#fdfeff');
  // 百貨店とアドバルーン
  rect(g, -72, 0, 46, 66, vgrad(g, 0, 66, [0, '#e6d3ae'], [1, '#f6ebd0']));
  rect(g, -74, 64, 50, 4, '#b98f5c');
  rect(g, -67, 68, 36, 8, '#3f7f7a', 1);
  text(g, 'ひかり百貨店', -49, 72, { size: 5.1, color: '#fff6e0' });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) windowPane(g, -68.5 + i * 8.4, 12 + j * 13, 5.4, 8, { frame: '#a8875c', glass: '#8fc6d2', bars: [2, 2] });
  line(g, [[-49, 76], [-49, 118]], '#8a6a4a', 0.7);
  rect(g, -53.4, 82, 8.8, 31, '#d24b3b', 0.6);
  text(g, '大売出し', -49, 97.6, { size: 6.6, color: '#fff6e0', vertical: true, weight: 800 });
  disc(g, -49, 131, 12.6, rgrad(g, -53, 136, 20, [0, '#fff3d6'], [0.35, '#f2b53c'], [1, '#d58d22']));
  clipped(g, () => { g.beginPath(); g.arc(-49, 131, 12.6, 0, 7); }, () => { rect(g, -62, 127.6, 26, 6.6, '#d24b3b'); });
  poly(g, [[-51.6, 119], [-46.4, 119], [-49, 116]], '#8a6a4a');
  // 家並み
  const roofs = ['#c8644a', '#4f7f86', '#9b6a4c', '#6f8f5c', '#b95647', '#58748f'];
  for (let i = 0; i < 13; i++) {
    const x = -146 + i * 23.4 + range(r, -2, 2), w = range(r, 19, 25), h = range(r, 27, 42);
    if (x > -76 && x < -24) continue;
    const c = pick(r, ['#f3e3c6', '#ecd9c2', '#f6ecd8', '#e2d8c4']);
    const x1 = Math.min(x + w, 147);
    rect(g, x, 0, x1 - x, h, c);
    poly(g, [[Math.max(-148, x - 2), h], [Math.min(148, x1 + 2), h], [x1 - 5, h + 10], [x + 5, h + 10]], roofs[i % roofs.length]!);
    windowPane(g, x + 5, h - 15, 5, 7, { frame: '#8c6a4a', glass: '#90c3cf' });
    windowPane(g, x1 - 10, h - 15, 5, 7, { frame: '#8c6a4a', glass: '#90c3cf' });
  }
  const ps = [...puffs(r, -128, 60, 18, 20, 11, [7, 11]), ...puffs(r, 126, 56, 19, 19, 11, [7, 11])].filter((p) => Math.abs(p.x) + p.r < 147);
  foliage(g, r, ps, ['#4c7c50', '#6f9f5e', '#9cc06f', '#d3e09a'], 1.4);
  rect(g, -148, 0, 296, 8, '#d9c69c');
  grain(s, 0.1);
}

interface Shop { x: number; w: number; h: number; wall: string; roof: string; sign: string; signColor: string; awn: [string, string]; kind: 'veg' | 'meat' | 'bread' | 'book' }
const SHOPS: Shop[] = [
  { x: -156, w: 59, h: 66, wall: '#f5e6c4', roof: '#7d8f5a', sign: 'やおや', signColor: '#4f7f46', awn: ['#5f9a57', '#f7f1df'], kind: 'veg' },
  { x: -95, w: 57, h: 70, wall: '#f3cdb8', roof: '#b4533f', sign: 'コロッケ', signColor: '#c8503d', awn: ['#d65a45', '#fbf1de'], kind: 'meat' },
  { x: 38, w: 57, h: 70, wall: '#f8dca0', roof: '#a8683d', sign: 'パン', signColor: '#a8683d', awn: ['#e8963c', '#fdf2dc'], kind: 'bread' },
  { x: 97, w: 59, h: 66, wall: '#bcd8d2', roof: '#3f6f79', sign: 'ほんや', signColor: '#2f5f6b', awn: ['#3f7f8c', '#f4f1e3'], kind: 'book' },
];

function dayShops(g: Ctx, s: Sheet): void {
  const r = rng(72);
  for (const q of SHOPS) {
    const { x, w, h } = q, cx = x + w / 2;
    // 屋根
    const roof: V2[] = [[x - 1, h - 1], [x + w + 1, h - 1], [x + w - 8, h + 17], [x + 8, h + 17]];
    clipped(g, polyPath(g, roof), () => scales(g, x - 2, h - 2, w + 4, 20, q.roof, 4.6, r));
    rect(g, x + 7, h + 16, w - 14, 2.4, darker(q.roof, 0.2), 0.8);
    // 壁
    rect(g, x, 0, w, h, vgrad(g, 0, h, [0, darker(q.wall, 0.08)], [1, lighter(q.wall, 0.12)]));
    for (let y = h - 26; y < h - 2; y += 3.4) line(g, [[x + 0.5, y], [x + w - 0.5, y]], alpha(darker(q.wall, 0.4), 0.18), 0.3);
    // 2階
    for (const wx of [cx - 21, cx - 6.5, cx + 8]) windowPane(g, wx, h - 20, 13, 13.4, { frame: '#8c5a3f', glass: '#8fc6d2', bars: [2, 2], sill: '#e5cfa6' });
    if (q.kind === 'veg') {
      line(g, [[cx - 25, h - 22.5], [cx + 25, h - 22.5]], '#8c6a4a', 0.8);
      ['#f6f1e4', '#6fa7c4', '#e8a0a8', '#f2c95e', '#f6f1e4', '#8bb58a'].forEach((c, i) => rect(g, cx - 23 + i * 7.6, h - 29.6, 5.8, 7, c, 0.6));
    }
    if (q.kind === 'bread') { rect(g, x + w - 15, h + 6, 6, 15, '#b9684a'); rect(g, x + w - 16, h + 19.6, 8, 2, '#8d4a35'); }
    // 店先
    rect(g, x + 2.5, 0, w - 5, 28, '#6d4a36');
    rect(g, x + 4, 1.6, w - 8, 26, vgrad(g, 0, 28, [0, '#e9b86c'], [0.6, '#ffe2a6'], [1, '#d69a55']));
    goods(g, r, q.kind, x + 4, w - 8);
    // 日よけと看板
    awning(g, x + 0.8, 27, w - 1.6, 9, q.awn[0], q.awn[1], 8);
    rect(g, x + 5, 38, w - 10, 9.6, darker(q.signColor, 0.25), 1);
    rect(g, x + 5.8, 38.8, w - 11.6, 8, q.signColor, 0.7);
    text(g, q.sign, cx, 42.9, { size: 7, color: '#fff7e4', track: 0.18, weight: 700 });
  }
  // 中央: 花壇と猫
  rect(g, -40, 0, 80, 4.6, '#c9a878');
  for (let i = 0; i < 46; i++) disc(g, range(r, -36, 36), 5 + r() * 3.2, range(r, 2, 3.4), pick(r, ['#5f9150', '#7bab5c', '#4d7f49']));
  for (let i = 0; i < 60; i++) disc(g, range(r, -36, 36), 5 + r() * 6.2, range(r, 0.8, 1.6), pick(r, ['#e2574c', '#f7d23e', '#f2a0b4', '#fffaf0']));
  // 看板アーチ
  const a = archShape();
  poly(g, a, '#d14b3a', '#a83528', 0.8);
  clipped(g, polyPath(g, a), () => { for (let i = -5; i <= 5; i++) poly(g, [[i * 10, 60], [i * 10 + 4, 60], [i * 7 + 3, 96], [i * 7, 96]], alpha('#e8745c', 0.35)); });
  line(g, a.slice(0, 21).map(([x, y]): V2 => [x, y + 1.2]), '#f6d27a', 0.8);
  line(g, a.slice(21).map(([x, y]): V2 => [x, y - 1.2]), '#f6d27a', 0.8);
  [...'ひかり商店街'].forEach((c, i) => text(g, c, (i - 2.5) * 13.2, 78.4 + 4.4 * Math.sin((Math.PI * (i + 0.5 + 0.7)) / 7.4), { size: 11, color: '#fff7e4', weight: 800, font: MARU }));
  grain(s, 0.1);
}

function goods(g: Ctx, r: () => number, kind: Shop['kind'], x: number, w: number): void {
  const n = Math.floor(w / 9.5), step = w / n;
  if (kind === 'veg') {
    const colors = [['#e2574c', '#c93f36'], ['#f29b38', '#e08426'], ['#7bab5c', '#5f9150'], ['#8a5aa0', '#6f4585'], ['#f4e6c0', '#e6d5a2'], ['#f2c93e', '#e0b026']];
    for (let i = 0; i < n; i++) {
      const bx = x + i * step;
      for (let k = 0; k < 14; k++) disc(g, bx + 1.4 + r() * (step - 2.8), 9 + r() * 3.6, 1.7, pick(r, colors[i % 6]!));
      poly(g, [[bx + 0.6, 2], [bx + step - 0.6, 2], [bx + step - 0.2, 9.4], [bx + 0.2, 9.4]], '#b98552');
      line(g, [[bx + 0.6, 5.6], [bx + step - 0.6, 5.6]], '#8f6238', 0.5);
      rect(g, bx + step / 2 - 2, 12.6, 4, 3, '#fffaf0', 0.3);
      line(g, [[bx + step / 2 - 1.2, 14.2], [bx + step / 2 + 1.2, 14.2]], '#c8503d', 0.5);
    }
  } else if (kind === 'meat') {
    rect(g, x + 1, 1.6, w - 2, 11, '#f7f1e2', 0.6);
    rect(g, x + 2, 5.4, w - 4, 6.4, '#bfe0e2', 0.4);
    for (let i = 0; i < 12; i++) disc(g, x + 5 + i * ((w - 10) / 11), 7.4, 1.8, pick(r, ['#c98a3e', '#b87630', '#d89c4c']), 1.3);
    person(g, { x: x + w * 0.3, h: 23, top: '#fffaf0', bottom: '#8fa9b8', hair: '#3a2c2a', hairStyle: 'cap', capColor: '#ffffff', hands: [[-4, 13], [5, 14]] });
    rect(g, x + 1, 1.6, w - 2, 4, '#e2574c', 0.6);
    rect(g, x + w * 0.56, 14, 15, 10, '#fffaf0', 0.5);
    text(g, '一個30円', x + w * 0.56 + 7.5, 19, { size: 3.4, color: '#c8503d' });
  } else if (kind === 'bread') {
    for (const y of [2.4, 10.4, 18]) {
      rect(g, x + 1, y - 0.6, w - 2, 1.2, '#9a6a40');
      for (let i = 0; i < 9; i++) {
        const bx = x + 4 + i * ((w - 8) / 8);
        disc(g, bx, y + 2.6, 2.4, pick(r, ['#d99a4e', '#c9853a', '#e8b36a']), 1.9);
        line(g, [[bx - 1, y + 3.2], [bx + 0.8, y + 3.8]], '#f6d59a', 0.5);
      }
    }
  } else {
    for (const y of [2, 10, 18]) {
      rect(g, x + 1, y - 0.8, w - 2, 1, '#7a5236');
      let bx = x + 1.6;
      while (bx < x + w - 3.4) { const bw = range(r, 1.3, 2.4), bh = range(r, 5, 6.8); rect(g, bx, y + 0.2, bw, bh, pick(r, ['#c8503d', '#3f6f79', '#e8b44c', '#6f8f5c', '#f3e6cc', '#8a5a7c', '#3c4a6b']), 0.2); bx += bw + 0.25; }
    }
  }
}

function dayFront(g: Ctx, s: Sheet): void {
  const r = rng(73);
  rect(g, -148, 0, 296, 3.4, '#cdb58a');
  for (let x = -146; x < 146; x += 9) rect(g, x, 0.4, 8.2, 2.6, pick(r, ['#dcc79e', '#d3bb8f', '#e4d2ac']), 0.4);
  mailbox(g, -132, 27);
  // 街路樹の植木鉢
  for (const x of [-112, 26, 92]) {
    poly(g, [[x - 5, 11], [x + 5, 11], [x + 3.8, 2], [x - 3.8, 2]], '#b96a48');
    foliage(g, r, puffs(r, x, 19, 7.6, 8, 7, [3.4, 5]), ['#4c7c50', '#6f9f5e', '#9cc06f', '#dbe6a4'], 1);
    for (let i = 0; i < 9; i++) disc(g, x + range(r, -6, 6), 14 + r() * 11, 1.1, pick(r, ['#e2574c', '#fffaf0', '#f7d23e']));
  }
  person(g, { x: -86, h: 30, top: '#8a6f9c', bottom: '#5c5470', hair: '#d9d6d2', hairStyle: 'bun', skirt: true, hands: [[-3, 13], [8, 14]], face: 1 });
  // 買い物かご
  rect(g, -80, 5, 9, 8, '#c99a5e', 1); line(g, [[-79, 13], [-78, 16], [-73, 16], [-72, 13]], '#9a6a3a', 0.8);
  for (const c of [[-78, 14, '#7bab5c'], [-75.4, 14.6, '#e2574c'], [-73, 14, '#f29b38']] as const) disc(g, c[0], c[1], 1.8, c[2]);
  dog(g, -56, 10, '#e2b27a', 1);
  person(g, { x: -34, h: 24, top: '#e8963c', bottom: '#3f6f8c', hair: '#3a2c2a', hairStyle: 'cap', capColor: '#c8503d', hands: [[-7, 12], [7, 17]], stride: 0.15, face: 1 });
  person(g, { x: -12, h: 23, top: '#f2a0b4', bottom: '#d65a70', hair: '#5a3a2c', hairStyle: 'tails', skirt: true, hands: [[-5, 9], [4, 18]], stride: 0.1, face: 1 });
  line(g, [[-8, 18], [-5, 28]], '#8a6a5a', 0.5);
  disc(g, -4.4, 33, 5.2, rgrad(g, -6, 35, 8, [0, '#ffd9d0'], [0.4, '#e8604c'], [1, '#c8402f']), 5.9);
  bicycle(g, 58, 7, '#3f7f8c');
  person(g, { x: 74, h: 32, top: '#3f6f8c', bottom: '#4a4a5c', hair: '#33262c', hands: [[-8, 17], [5, 12]], face: -1 });
  person(g, { x: 114, h: 31, top: '#f2c95e', bottom: '#5f8f7a', hair: '#4a3028', hairStyle: 'bob', skirt: true, hands: [[-6, 12], [7, 12]], face: -1 });
  person(g, { x: 128, h: 20, top: '#6fa7c4', bottom: '#d9d0bc', hair: '#33262c', hands: [[-6, 11], [5, 8]], face: -1 });
  disc(g, 141, 4.4, 3, '#e2574c');
  grain(s, 0.09);
}

// ── 夜 ─────────────────────────────────────────────────────────────────

function nightBack(g: Ctx, s: Sheet): void {
  const r = rng(81);
  const sky: V2[] = [[-147, 0], [-147, 96], [-136, 112], [-118, 118], [-108, 134], [-84, 146], [-58, 141], [-40, 132], [-18, 138], [8, 146], [36, 140], [54, 130], [78, 137], [104, 132], [120, 116], [140, 108], [147, 90], [147, 0]];
  const path = (): void => { curvePath(g, sky); };
  path();
  g.fillStyle = vgrad(g, 0, 148, [0, '#8a4a86'], [0.3, '#5a3f8c'], [0.62, '#33347c'], [1, '#232a66']);
  g.fill();
  clipped(g, path, () => {
    stars(g, r, 120, -146, 60, 146, 146);
    // 月
    disc(g, -88, 112, 40, rgrad(g, -88, 112, 40, [0, alpha('#ffe9a8', 0.5)], [1, alpha('#ffe9a8', 0)]));
    disc(g, -88, 112, 16, '#fff0b8');
    disc(g, -92, 116, 3.4, alpha('#e8cf86', 0.7)); disc(g, -83, 106, 2.4, alpha('#e8cf86', 0.7)); disc(g, -85, 118, 1.6, alpha('#e8cf86', 0.7));
    g.globalAlpha = 0.5;
    cloud(g, -62, 104, 56, '#8f7cc4', '#6a5aa6', 3); cloud(g, 104, 104, 62, '#8f7cc4', '#6a5aa6', 6);
    g.globalAlpha = 1;
    // 町の影
    for (let i = 0; i < 17; i++) {
      const x = -150 + i * 18 + range(r, -2, 2), w = range(r, 15, 21), h = range(r, 34, 66);
      rect(g, x, 0, w, h, pick(r, ['#2a2557', '#231f4b', '#312a62']));
      for (let wy = 10; wy < h - 6; wy += 8) for (let wx = x + 2.4; wx < x + w - 4; wx += 5) if (r() < 0.52) rect(g, wx, wy, 3, 4.6, pick(r, ['#ffd98a', '#ffc766', '#ffe9b8', '#9fe0ea']), 0.3);
    }
    // 煙突
    poly(g, [[58, 30], [72, 30], [70, 108], [60, 108]], '#3a2f68');
    neon(g, 'ゆ', 65, 84, 11, '#ff5f7e');
    disc(g, 65, 114, 5, alpha('#cfc3ee', 0.75)); disc(g, 69, 120, 6, alpha('#cfc3ee', 0.65)); disc(g, 75, 125, 6.6, alpha('#cfc3ee', 0.5));
    // 縦のネオン看板
    const sign = (x: number, y: number, w: number, h: number, t: string, c: string, e: string): void => {
      rect(g, x - w / 2, y - h / 2, w, h, '#1c1a3c', 1.4);
      neonLine(g, [[x - w / 2 + 1.4, y - h / 2 + 1.4], [x + w / 2 - 1.4, y - h / 2 + 1.4], [x + w / 2 - 1.4, y + h / 2 - 1.4], [x - w / 2 + 1.4, y + h / 2 - 1.4], [x - w / 2 + 1.4, y - h / 2 + 1.4]], e, 0.8);
      neon(g, t, x, y, Math.min(w * 0.62, (h * 0.86) / [...t].length), c, { vertical: true });
    };
    sign(-118, 72, 15, 44, '喫茶店', '#3fd6e0', '#ff5f9e');
    sign(-40, 84, 17, 56, 'シネマ', '#ff5f9e', '#ffd76a');
    sign(24, 74, 14, 44, '中華', '#ffd76a', '#ff6a4a');
    sign(112, 74, 16, 52, 'ゲーム', '#8dff9a', '#3fd6e0');
  });
  grain(s, 0.08);
}

interface Stall { x: number; w: number; label: string; color: string; roof: [string, string]; lamp: string; kind: 'ramen' | 'tako' | 'yaki' | 'fish' }
const STALLS: Stall[] = [
  { x: -156, w: 59, label: 'きんぎょ', color: '#2f7fa8', roof: ['#3f93b8', '#e9f3ee'], lamp: '#f08a3c', kind: 'fish' },
  { x: -95, w: 57, label: 'ラーメン', color: '#c8382c', roof: ['#d64a38', '#fbeccf'], lamp: '#e8503a', kind: 'ramen' },
  { x: 38, w: 57, label: 'たこやき', color: '#c8382c', roof: ['#e8963c', '#fff0d0'], lamp: '#e8503a', kind: 'tako' },
  { x: 97, w: 59, label: 'やきとり', color: '#4a3a86', roof: ['#6a4fa8', '#f3e4e8'], lamp: '#f0a03c', kind: 'yaki' },
];

function nightStalls(g: Ctx, s: Sheet): void {
  const r = rng(82);
  // 奥の暗がり
  rect(g, -40, 0, 80, 6, '#2a2752');
  for (let i = 0; i < 30; i++) disc(g, range(r, -34, 34), 6 + r() * 4, range(r, 2, 4), pick(r, ['#2f3f5c', '#38506a', '#2a3552']));
  for (const x of [-26, -9, 9, 26]) lantern(g, x, 11.6, 3.4, '#f0a03c');
  for (const q of STALLS) {
    const { x, w } = q, cx = x + w / 2;
    // 屋根（張り布）
    const n = 8, sw = (w - 2) / n;
    for (let i = 0; i < n; i++) {
      const a = x + 1 + i * sw;
      const top = (u: number): number => cx + (u - cx) * 0.62;
      poly(g, [[a, 62], [a + sw, 62], [top(a + sw), 82], [top(a), 82]], vgrad(g, 62, 82, [0, q.roof[i % 2]!], [1, darker(q.roof[i % 2]!, 0.22)]));
      disc(g, a + sw / 2, 62, sw / 2, q.roof[i % 2]!, 2.8);
    }
    rect(g, cx - w * 0.31, 81, w * 0.62, 2.4, '#5b3f34', 0.8);
    // 柱と内側の明かり
    rect(g, x + 2, 0, w - 4, 61, '#4a3140');
    rect(g, x + 4.4, 16, w - 8.8, 44, rgrad(g, cx, 40, 34, [0, '#fff6cf'], [0.55, '#ffd98a'], [1, '#f3a64c']));
    for (const px of [x + 2, x + w - 5]) rect(g, px, 0, 3, 62, '#6b4636');
    // 主人
    if (q.kind !== 'fish') person2(g, cx + (q.kind === 'ramen' ? -8 : 8), 17, q.color);
    if (q.kind === 'ramen') for (const bx of [cx - 18, cx + 6, cx + 17]) bowl(g, bx, 19);
    if (q.kind === 'tako') for (let i = 0; i < 9; i++) { disc(g, cx - 20 + i * 5, 19.6, 2, '#c98238'); disc(g, cx - 20 + i * 5, 20.6, 1.2, '#7a3a1c', 0.7); }
    if (q.kind === 'yaki') for (let i = 0; i < 8; i++) { const bx = cx - 22 + i * 5.4; line(g, [[bx, 17], [bx, 26]], '#e8cf9a', 0.5); for (const by of [20, 22.4, 24.8]) disc(g, bx, by, 1.4, pick(r, ['#a8552a', '#c06a34', '#8f4522']), 1.1); }
    if (q.kind === 'fish') {
      rect(g, x + 6, 17, w - 12, 15, '#bfe9ee', 1);
      for (let i = 0; i < 13; i++) { const fx = range(r, x + 9, x + w - 9), fy = range(r, 19.4, 29.6), d = r() < 0.5 ? -1 : 1; disc(g, fx, fy, 1.7, '#ee5a3a', 0.95); poly(g, [[fx - d * 1.4, fy], [fx - d * 3.2, fy + 1.2], [fx - d * 3.2, fy - 1.2]], '#ee5a3a'); }
    }
    // カウンター
    rect(g, x + 1, 13.6, w - 2, 3, '#c08a54', 0.6);
    rect(g, x + 2, 0, w - 4, 13.8, vgrad(g, 0, 14, [0, darker(q.color, 0.42)], [1, darker(q.color, 0.1)]));
    for (let i = 1; i < 9; i++) line(g, [[x + 2 + (i * (w - 4)) / 9, 0.6], [x + 2 + (i * (w - 4)) / 9, 13]], alpha('#1b1420', 0.28), 0.4);
    noren(g, x + 4.6, 44, w - 9.2, 15, q.color, q.label, 4);
    // 提灯
    lantern(g, x + 5.6, 36, 5, q.lamp);
    lantern(g, x + w - 5.6, 36, 5, q.lamp);
  }
  rect(g, -157, 0, 314, 1.6, '#2a2348');
  grain(s, 0.08);
}
/** 屋台の主人（胸から上） */
function person2(g: Ctx, x: number, y: number, c: string): void {
  poly(g, roundPoly([[x - 8, y], [x + 8, y], [x + 6, y + 13], [x - 6, y + 13]], 3), '#4a4668');
  poly(g, [[x - 2, y + 13], [x + 2, y + 13], [x, y + 7]], '#fff6e0');
  disc(g, x, y + 18, 5, '#eec096');
  rect(g, x - 5.4, y + 19.4, 10.8, 2.6, '#fff6e0', 0.8);
  disc(g, x + 5.6, y + 20.6, 1.5, '#fff6e0');
  g.fillStyle = '#33262c';
  g.beginPath(); g.ellipse(x, y + 21.6, 4.9, 2.4, 0, 0, Math.PI); g.fill();
  for (const s of [-1, 1]) disc(g, x + s * 1.8, y + 17.8, 0.5, '#33262c');
  line(g, [[x - 1.6, y + 15.6], [x, y + 14.9], [x + 1.6, y + 15.6]], '#a34a3a', 0.6);
  void c;
}
function bowl(g: Ctx, x: number, y: number): void {
  poly(g, [[x - 5, y + 3.6], [x + 5, y + 3.6], [x + 2.8, y - 1.6], [x - 2.8, y - 1.6]], '#d6402f');
  rect(g, x - 5.2, y + 3, 10.4, 1, '#fff2d8', 0.4);
  for (const d of [-2, 0.4, 2.6]) { g.strokeStyle = alpha('#ffffff', 0.8); g.lineWidth = 0.7; g.beginPath(); g.moveTo(x + d, y + 5.4); g.bezierCurveTo(x + d + 1.6, y + 8, x + d - 1.6, y + 10, x + d + 0.6, y + 13); g.stroke(); }
}

function nightArch(g: Ctx, s: Sheet): void {
  const dark = '#241f4a';
  for (const sx of [-1, 1]) {
    const cx = sx * 133;
    rect(g, cx - 6, 0, 12, 92, vgrad(g, 0, 92, [0, '#3a3270'], [1, '#4c3f8c']), 1);
    rect(g, cx - 9, 0, 18, 6, '#2b2658', 1);
    rect(g, cx - 8, 88, 16, 7.6, '#ffcf6a', 1.4);
    // 柱のちょうちん
    lantern(g, cx - 9.6, 62, 5, '#e8503a', '', { tall: 1.3 });
    lantern(g, cx + 9.6, 62, 5, '#e8503a', '', { tall: 1.3 });
    line(g, [[cx - 9.6, 70], [cx + 9.6, 70]], '#6b4636', 1.4);
    neon(g, '夜店', cx, 40, 9.6, '#ffd76a', { vertical: true });
  }
  // 梁と看板
  rect(g, -138, 84, 276, 5.6, '#4c3f8c', 1);
  const board: V2[] = [];
  for (let i = 0; i <= 24; i++) board.push([-62 + (124 * i) / 24, 72]);
  for (let i = 24; i >= 0; i--) board.push([-62 + (124 * i) / 24, 89 + 7.2 * Math.sin((Math.PI * i) / 24)]);
  poly(g, board, dark, '#ff7fb0', 1);
  // 電球の縁どり
  for (let i = 0; i <= 26; i++) { const x = -59.6 + (119.2 * i) / 26; disc(g, x, 74, 0.95, i % 2 ? '#fff2b8' : '#ffb347'); disc(g, x, 87 + 7 * Math.sin((Math.PI * i) / 26), 0.95, i % 2 ? '#ffb347' : '#fff2b8'); }
  [...'ひかり商店街'].forEach((c, i) => neon(g, c, (i - 2.5) * 17.4, 82.4 + 1.4 * Math.sin((Math.PI * (i + 0.5)) / 6), 13.4, i < 3 ? '#ff5f9e' : '#3fd6e0'));
  // 梁に下がる提灯
  for (const sx of [-1, 1]) for (const [i, x] of [74, 88, 102, 116].entries()) lantern(g, sx * x, 76.4, 4.4, i % 2 ? '#f0a03c' : '#e8503a', '', { tall: 1.25 });
  grain(s, 0.07);
}

function nightFront(g: Ctx, s: Sheet): void {
  const r = rng(83);
  rect(g, -148, 0, 296, 3.6, '#2f2b5c');
  for (let x = -146; x < 146; x += 9) rect(g, x, 0.4, 8.2, 2.7, pick(r, ['#3b3870', '#353267', '#433f7a']), 0.4);
  // 立て提灯
  for (const [x, t] of [[-134, 'まつり'], [134, 'まつり']] as const) {
    rect(g, x - 0.9, 0, 1.8, 14, '#6b4636');
    rect(g, x - 6.6, 12.6, 13.2, 28, '#4a2f38', 1);
    rect(g, x - 5.4, 13.8, 10.8, 25.6, rgrad(g, x, 26, 17, [0, '#fff6d6'], [0.6, '#ffdc94'], [1, '#f7b65c']), 0.6);
    text(g, t, x, 26.6, { size: 7.6, color: '#b9332a', vertical: true, weight: 800 });
    poly(g, [[x - 8.4, 40.4], [x + 8.4, 40.4], [x, 45.6]], '#6b3a3a');
  }
  person(g, { x: -104, h: 32, top: '#4f6fb8', bottom: '#4f6fb8', hair: '#2b2028', hands: [[-7, 12], [6, 18]], face: 1 });
  yukata(g, -104, 32, '#4f6fb8', '#e8c35a');
  person(g, { x: -88, h: 30, top: '#d8628a', bottom: '#d8628a', hair: '#3a2630', hairStyle: 'bun', skirt: true, hands: [[-5, 18], [6, 12]], face: -1 });
  yukata(g, -88, 30, '#d8628a', '#fff0c8');
  fishBag(g, -81, 10);
  dog(g, -60, 10, '#c89a78', 1);
  person(g, { x: -34, h: 24, top: '#6fc0b0', bottom: '#3a4a86', hair: '#2b2028', hairStyle: 'cap', capColor: '#e8503a', hands: [[-6, 12], [7, 17]], stride: 0.15, face: 1 });
  // りんごあめ
  line(g, [[-27, 16], [-25.6, 22]], '#f3dcae', 0.6); disc(g, -25.2, 24.4, 2.9, '#e8382c'); disc(g, -26.2, 25.4, 0.8, '#ffc6b8');
  person(g, { x: -12, h: 23, top: '#f2a0b4', bottom: '#d65a90', hair: '#4a2f38', hairStyle: 'tails', skirt: true, hands: [[-5, 9], [4, 18]], stride: 0.1, face: 1 });
  // わたあめ
  line(g, [[-8, 17], [-6.6, 24]], '#f3dcae', 0.6);
  for (const [dx, dy, q] of [[0, 0, 3.6], [-2.4, 1.6, 2.8], [2.4, 1.4, 2.8], [0, 3.2, 2.8]] as const) disc(g, -5.8 + dx, 28 + dy, q, '#ffd6e6');
  bicycle(g, 58, 7, '#6fc0b0');
  person(g, { x: 78, h: 32, top: '#5a4a96', bottom: '#5a4a96', hair: '#2b2028', hands: [[-7, 13], [6, 13]], face: -1 });
  yukata(g, 78, 32, '#5a4a96', '#6fd0c8');
  person(g, { x: 106, h: 31, top: '#e89a4c', bottom: '#e89a4c', hair: '#3a2630', hairStyle: 'bun', skirt: true, hands: [[-6, 12], [7, 17]], face: -1 });
  yukata(g, 106, 31, '#e89a4c', '#c8382c');
  fishBag(g, 99, 10);
  // うちわ
  disc(g, 115, 21, 4, '#fff4d8'); disc(g, 115, 21, 2.2, '#e8503a'); line(g, [[113.4, 17.6], [112.4, 14.6]], '#c08a54', 0.7);
  grain(s, 0.08);
}
function yukata(g: Ctx, x: number, h: number, c: string, obi: string): void {
  poly(g, roundPoly([[x - h * 0.11, h * 0.7], [x + h * 0.11, h * 0.7], [x + h * 0.15, h * 0.08], [x - h * 0.15, h * 0.08]], h * 0.03), c);
  rect(g, x - h * 0.122, h * 0.44, h * 0.244, h * 0.09, obi, h * 0.01);
  line(g, [[x - h * 0.05, h * 0.7], [x + h * 0.01, h * 0.58], [x + h * 0.05, h * 0.7]], '#fff6e0', h * 0.02);
  line(g, [[x + h * 0.01, h * 0.44], [x + h * 0.03, h * 0.09]], darker(c, 0.3), h * 0.014);
  const r = rng(Math.round(x) + 500);
  for (let i = 0; i < 10; i++) disc(g, x + range(r, -0.1, 0.1) * h, h * range(r, 0.12, 0.42), h * 0.017, lighter(c, 0.55));
}
function fishBag(g: Ctx, x: number, y: number): void {
  line(g, [[x, y + 4], [x, y + 7]], '#fff4d8', 0.5);
  disc(g, x, y, 4, alpha('#bfe9ee', 1));
  disc(g, x + 0.4, y - 0.4, 1.7, '#ee5a3a', 0.9);
  poly(g, [[x - 1, y - 0.4], [x - 2.6, y + 0.8], [x - 2.6, y - 1.6]], '#ee5a3a');
}

// ── 組み立て ────────────────────────────────────────────────────────────

export function buildStreet(b: SceneBuilder): SpreadSpec {
  const before = { on: 'flip.before', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;
  const after = { on: 'flip.after', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;

  const groundId = b.print('g2', [-W, 0, W, H], (g, s) => {
    clipped(g, () => { g.beginPath(); g.rect(-W, 0, W, H); }, () => dayGround(g, { ...s, ctx: g }));
    // 粒子は1回で足りるので、右半分は別紙に描いて重ねる
    const n = document.createElement('canvas');
    n.width = s.canvas.width; n.height = s.canvas.height;
    const ng = n.getContext('2d', { willReadFrequently: true })!;
    ng.setTransform(g.getTransform());
    ng.lineCap = ng.lineJoin = 'round';
    nightGround(ng, { ...s, canvas: n, ctx: ng });
    g.save();
    g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(n, 0, 0);
    g.restore();
  }, 7);
  const flapDay = b.print('flap_day', [0, FY0, FX, FY1], dayGround, 7);
  const flapNight = b.print('flap_night', [-FX, FY0, 0, FY1], nightGround, 7);
  const strapFront = b.print('strap', [-STRAP.q, STRAP.y - STRAP.w / 2, STRAP.r, STRAP.y + STRAP.w / 2], dayGround, 7);

  // タブ: 右ページの切り欠きから見えていて、引くと外へ滑り出る
  const tabY0 = STRAP.y - 9.6, tabY1 = STRAP.y + 9.6, neck = STRAP.w / 2;
  const tabTex = b.print('pull_tab', [96, tabY0, 210, tabY1], (g, s) => {
    rect(g, 96, tabY0, 114, tabY1 - tabY0, '#d9553f');
    rect(g, 96, tabY0, 68, tabY1 - tabY0, '#efe0c2');
    g.strokeStyle = '#ffe9c4'; g.lineWidth = 0.7;
    g.beginPath(); g.roundRect(165.4, tabY0 + 1.7, 42.6, tabY1 - tabY0 - 3.4, 3); g.stroke();
    text(g, '引っぱる', 180.6, STRAP.y, { size: 6.5, color: '#fff7e4', weight: 800, track: 0.02 });
    line(g, [[196, STRAP.y], [203.4, STRAP.y]], '#fff7e4', 1.7);
    poly(g, [[206.4, STRAP.y], [201.4, STRAP.y + 3.6], [201.4, STRAP.y - 3.6]], '#fff7e4');
    grain(s, 0.06);
  }, 10);
  // 裏: ページをめくったあとも本の外に残るので、タブと分かる色にしておく（x は左右反転した座標）
  const tabBack = b.print('pull_tab_back', [-210, tabY0, -96, tabY1], (g, s) => {
    rect(g, -210, tabY0, 46, tabY1 - tabY0, '#d9553f');
    rect(g, -164, tabY0, 68, tabY1 - tabY0, '#efe0c2');
    g.strokeStyle = '#ffe9c4'; g.lineWidth = 0.7;
    g.beginPath(); g.roundRect(-208, tabY0 + 1.7, 42.6, tabY1 - tabY0 - 3.4, 3); g.stroke();
    grain(s, 0.06);
  }, 6);
  const head = roundPoly([[163.4, tabY0], [209.4, tabY0], [209.4, tabY1], [163.4, tabY1]], 3.4);
  // 首（紙ひもの続き）と頭を1枚の外形にする
  const k = head.findIndex(([x, y]) => x < 163.6 && y > STRAP.y);
  const headLoop = [...head.slice(k + 1), ...head.slice(0, k + 1)];
  const tab: PartSpec = {
    id: 'tab', panel: 'tab', role: 'pull', front: tabTex, back: tabBack, lift: 0.36, thickness: 0.4,
    outline: [[163.4, STRAP.y - neck], ...headLoop.filter(([x]) => x > 163.5), [163.4, STRAP.y + neck], [98, STRAP.y + neck], [98, STRAP.y - neck]],
  };
  // ポケット: タブの首を隠す上紙。右端に指を入れる切り欠き
  const pocketTex = b.print('pocket', [92, 0, 210, 32], nightGround, 7);
  const notch: V2[] = [];
  for (let i = 0; i <= 14; i++) { const a = Math.PI / 2 + (Math.PI * i) / 14; notch.push([171 + Math.cos(a) * 11.6 * 0.9, STRAP.y + Math.sin(a) * 11.6]); }
  const pocket: PartSpec = {
    id: 'pocket', panel: 'hostB', role: 'support', front: pocketTex, lift: 0.86,
    outline: [[93, 1], [209.4, 1], [209.4, STRAP.y - 11.6], ...notch.reverse(), [209.4, STRAP.y + 11.6], [209.4, 29.6], [93, 29.6]].map(([x, y]): V2 => [Math.round(x! * 1000) / 1000, Math.round(y! * 1000) / 1000]),
  };

  const flapOutline: V2[] = [[0, FY0], ...roundPoly([[NX, FY0], [NX, NY], [FX, NY], [FX, FY1], [0.001, FY1], [0.001, FY0]], 3).filter(([x]) => x > 6), [0, FY1]];

  /** 紙の裏へ 12mm 離して吊った豆電球 */
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -12], color, power });
  return {
    id: 'street',
    title: 'ひるの まち、よるの まち',
    ground: groundId,
    gapDeg: 2.9,
    light: 'morning',
    lightPulled: 'night',
    mechanisms: [
      { type: 'pullflip', id: 'flip', on: 'gutter', q: STRAP.q, r: STRAP.r, strapY: STRAP.y, strapWidth: STRAP.w, gapDeg: 1.5, strapFront, parts: [
        { id: 'flap', panel: 'flap', outline: flapOutline, front: flapDay, back: flapNight, role: 'art', thickness: 0.42, translucency: 0.35 }, tab, pocket,
      ] },
      b.facade({ id: 'dBack', ...before, y: 222, rect: [-152, 0, 152, 152], draw: dayBack, margin: 1.3 }),
      b.facade({ id: 'dShops', ...before, y: 150, rect: [-160, 0, 160, 96], draw: dayShops, margin: 1.3, ppmm: 8 }),
      b.facade({ id: 'dFront', ...before, y: 78, rect: [-152, 0, 152, 46], draw: dayFront, margin: 1.2, round: 1, ppmm: 9 }),
      b.facade({ id: 'nBack', ...after, y: 222, rect: [-152, 0, 152, 152], draw: nightBack, margin: 1.3 }),
      b.facade({ id: 'nStalls', ...after, y: 152, rect: [-160, 0, 160, 98], draw: nightStalls, margin: 1.3, ppmm: 8 }),
      b.facade({ id: 'nArch', ...after, y: 106, rect: [-152, 0, 152, 100], draw: nightArch, margin: 1.2, round: 1, ppmm: 8 }),
      b.facade({ id: 'nFront', ...after, y: 62, rect: [-152, 0, 152, 50], draw: nightFront, margin: 1.2, round: 1, ppmm: 9 }),
    ],
    bulbs: [
      bulb('s1', 'nStalls.A', -126.5, 46, '#ffb45e', 0.8),
      bulb('s2', 'nStalls.A', -66.5, 46, '#ffa850', 0.9),
      bulb('s3', 'nStalls.B', 66.5, 46, '#ffa850', 0.9),
      bulb('s4', 'nStalls.B', 126.5, 46, '#ffb45e', 0.8),
      bulb('a1', 'nArch.A', -34, 83, '#ff9ab8', 0.62),
      bulb('a2', 'nArch.B', 34, 83, '#9fe6ff', 0.62),
      bulb('b1', 'nBack.A', -88, 114, '#ffe2a0', 0.5),
      bulb('b2', 'nBack.A', -40, 84, '#ff9ab8', 0.6),
      bulb('b3', 'nBack.B', 30, 78, '#ffc07a', 0.6),
      bulb('b4', 'nBack.B', 112, 78, '#b8ffcf', 0.6),
    ],
  };
}
