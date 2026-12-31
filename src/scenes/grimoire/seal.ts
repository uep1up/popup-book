/** 見開き2「封印」— 「引くな」と書かれたタブを引くと、封印の扉が開いて、奥から何かがこちらを見る */
import { KAKU, MIN, alpha, clipped, curvePath, darker, disc, grain, lighter, line, masonry, pick, poly, polyPath, range, rect, rgrad, rng, scales, text, vgrad } from '../../art/brush.ts';
import { neonLine } from '../../art/props.ts';
import type { Ctx, Sheet } from '../../art/sheet.ts';
import type { BulbSpec, SpreadSpec } from '../../core/types.ts';
import type { V2 } from '../../core/vec.ts';
import type { SceneBuilder } from '../builder.ts';
import { FX, STRAP, flipBorder, flipPage } from '../flip.ts';
import { ALPHA, BETA, BOOK } from '../layout.ts';
import { BLOOD, CYAN, GOLD, INK, MAGENTA, VIOLET, board, cat, crystals, ghost, glow, mage, magicCircle, mimic, rune, shape, skull, slabs, slime, sym } from './draw.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
const FRAME = { base: '#241a38', dots: [GOLD, '#7a68b0'] as [string, string] };
const ROCK = '#8d84a4', ROCK_N = '#4c4175', MOSS = ['#4c6a4c', '#6c8d5c', '#94ae72', '#c3cf90'] as const;

// ── 地面 ───────────────────────────────────────────────────────────────

/** 床のひび。引く前は影、引いた後は光になる */
function cracks(g: Ctx, seed: number, draw: (p: V2[], w: number) => void): void {
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * Math.PI * 2 + r() * 0.5, x = Math.cos(a) * 34, y = 186 + Math.sin(a) * 20;
    const p: V2[] = [[x, y]];
    for (let k = 0; k < 9; k++) { a += range(r, -0.55, 0.55); const l = range(r, 9, 20); x += Math.cos(a) * l; y += Math.sin(a) * l; p.push([x, y]); if (k % 3 === 1) { const b = a + range(r, -1, 1); draw([[x, y], [x + Math.cos(b) * 13, y + Math.sin(b) * 13]], 0.7); } }
    draw(p, 1.3);
  }
}

function sealedGround(g: Ctx, s: Sheet): void {
  const r = rng(301);
  slabs(g, 302, W, H, ['#a99fbb', '#9d93b0', '#b5acc4', '#958ba8'], '#6d6482');
  magicCircle(g, 0, 128, 92, { color: '#b8384a', flat: true, seed: 31, w: 1.7, points: 7 });
  cracks(g, 303, (p, w) => line(g, p, alpha('#4a4160', 0.75), w));
  for (let i = 0; i < 420; i++) { const x = range(r, -186, 186), y = range(r, 6, 264); if (Math.abs(x) < 120 && y < 200 && r() < 0.75) continue; line(g, [[x, y], [x + range(r, -1.2, 1.2), y + range(r, 2, 4.6)]], alpha(pick(r, MOSS), 0.85), 0.7); }
  for (let i = 0; i < 40; i++) disc(g, range(r, -184, 184), range(r, 8, 262), range(r, 1.2, 2.4), alpha(pick(r, ['#d98a4a', '#c4603f', '#e2b35a']), 0.9), 0.9, r() * 3);
  text(g, 'この封印、', -118, 47, { size: 9, color: '#2f2245', font: MIN, weight: 800, track: 0.02 });
  text(g, 'けっして引いてはならぬ。', -96, 33.5, { size: 9, color: '#2f2245', font: MIN, weight: 800, track: 0.02 });
  // タブへ向かう矢印に、大きなバツ
  const c = '#c3283a';
  g.setLineDash([3.2, 3]);
  line(g, [[84, 44], [108, 48], [132, 43], [148, 33]], c, 1.5);
  g.setLineDash([]);
  poly(g, [[154.4, 28], [151, 37], [145, 30.6]], c);
  line(g, [[108, 37], [126, 57]], c, 2.6); line(g, [[126, 37], [108, 57]], c, 2.6);
  rect(g, -STRAP.q - 0.5, STRAP.y - STRAP.w / 2 - 1, 1, STRAP.w + 2, '#554b6c', 0.4);
  flipBorder(g, FRAME);
  grain(s, 0.1);
}

function openedGround(g: Ctx, s: Sheet): void {
  const r = rng(304);
  slabs(g, 302, W, H, ['#3b315f', '#342b56', '#423769', '#2e264d'], '#1d1733');
  disc(g, 0, 170, 150, rgrad(g, 0, 170, 150, [0, alpha(BLOOD, 0.55)], [0.5, alpha('#a1256e', 0.3)], [1, alpha('#a1256e', 0)]));
  magicCircle(g, 0, 128, 92, { color: BLOOD, accent: '#ff9a4a', seed: 31, w: 1.5, points: 7 });
  cracks(g, 303, (p, w) => neonLine(g, p, '#ff7a3c', w));
  for (let i = 0; i < 200; i++) disc(g, range(r, -184, 184), range(r, 8, 262), range(r, 0.4, 1.1), alpha(pick(r, ['#ffb35c', BLOOD, MAGENTA]), range(r, 0.5, 1)));
  text(g, '……引いたな？', -112, 38, { size: 13, color: '#ffd9c4', font: MIN, weight: 800, track: 0.02 });
  flipBorder(g, FRAME, 6);
  grain(s, 0.1);
}

// ── 扉 ─────────────────────────────────────────────────────────────────

/** 楕円の輪と横向きの輪を交互に並べた鎖 */
function chain(g: Ctx, p: readonly V2[], w: number, c = '#c9c3d8'): void {
  let odd = false;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i]!, p[i + 1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(L / (w * 1.25)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      odd = !odd;
      if (odd) { for (const [col, lw] of [[darker(c, 0.55), 0.46], [c, 0.3]] as const) { g.strokeStyle = col; g.lineWidth = w * lw; g.beginPath(); g.ellipse(x, y, w * 0.78, w * 0.46, rot, 0, 7); g.stroke(); } }
      else line(g, [[x - Math.cos(rot) * w * 0.62, y - Math.sin(rot) * w * 0.62], [x + Math.cos(rot) * w * 0.62, y + Math.sin(rot) * w * 0.62]], darker(c, 0.18), w * 0.42);
    }
  }
}
function talisman(g: Ctx, x: number, y: number, s: number, rot: number, burnt = false): void {
  g.save(); g.translate(x, y); g.rotate(rot);
  const p: V2[] = burnt ? [[-s * 0.32, s * 0.5], [s * 0.32, s * 0.5], [s * 0.32, -s * 0.2], [s * 0.14, -s * 0.42], [s * 0.02, -s * 0.18], [-s * 0.16, -s * 0.5], [-s * 0.32, -s * 0.24]] : [[-s * 0.32, s * 0.5], [s * 0.32, s * 0.5], [s * 0.32, -s * 0.5], [-s * 0.32, -s * 0.5]];
  poly(g, p, burnt ? vgrad(g, -s * 0.5, s * 0.5, [0, '#2b1a1a'], [0.35, '#d98a4a'], [0.6, '#f0dca6']) : '#f4e6b6', '#b8384a', s * 0.03);
  text(g, '封', 0, s * 0.14, { size: s * 0.46, color: '#b8202f', font: MIN, weight: 800 });
  if (!burnt) for (const k of [-0.12, 0.12]) line(g, [[k * s, -s * 0.14], [k * s, -s * 0.4]], '#b8202f', s * 0.05);
  g.restore();
}
const CLIFF: V2[] = [[56, 0], [152, 0], [152, 34], [146, 58], [136, 52], [128, 78], [116, 70], [106, 98], [94, 88], [84, 112], [70, 104], [56, 118]];
function cliff(g: Ctx, seed: number, night: boolean): void {
  const r = rng(seed), base = night ? '#3a315c' : '#7d7494';
  sym(g, (k) => {
    poly(g, CLIFF, base);
    clipped(g, polyPath(g, CLIFF), () => {
      for (let i = 0; i < 26; i++) { const x = range(r, 54, 152), y = range(r, 0, 112), w = range(r, 6, 20), h = range(r, 8, 30); poly(g, [[x, y], [x + w * 0.4, y + h], [x + w, y + h * 0.3]], alpha(r() < 0.5 ? lighter(base, 0.25) : darker(base, 0.3), 0.5)); }
      if (night) glow(g, 56, 60, 70, k > 0 ? MAGENTA : VIOLET, 0.5);
      else for (let i = 0; i < 150; i++) disc(g, range(r, 56, 152), range(r, 0, 30) * r(), range(r, 0.8, 2), pick(r, MOSS), 0.8, r() * 3);
    });
  });
}
/** 門の石組み。中央（|x|<40, y<112）は抜いてあり、先に描いたものが見える */
function gateway(g: Ctx, seed: number, night: boolean): void {
  const r = rng(seed), base = night ? ROCK_N : ROCK, trim = night ? '#6f60a6' : '#b3aac6';
  sym(g, (k) => {
    clipped(g, () => { g.beginPath(); g.rect(39, 0, 25, 118); }, () => { masonry(g, r, 39, 0, 25, 118, base, 13, 9, 0.16); rect(g, 57, 0, 7, 118, alpha(INK, 0.22)); });
    rect(g, 36, 0, 31, 7, trim, 0.6); rect(g, 36.4, 112, 30, 6, trim, 0.6);
    for (const y of [22, 44, 66, 88]) rune(g, rng(seed + y), 51 * 1, y, 13, 0, (p) => (night ? neonLine(g, p, k > 0 ? BLOOD : MAGENTA, 1.3) : line(g, p, alpha('#4c4364', 0.9), 1.3)));
  });
  const arch: V2[] = [[-70, 116], [70, 116], [66, 128], [42, 136], [20, 146], [0, 150], [-20, 146], [-42, 136], [-66, 128]];
  poly(g, arch, base);
  clipped(g, polyPath(g, arch), () => { masonry(g, r, -72, 116, 144, 36, base, 14, 7, 0.16); });
  line(g, [[-70, 117], [70, 117]], trim, 3);
  // 角のある頭骨のかざり
  sym(g, () => shape(g, [[6, 137], [15, 138.6], [22, 145], [24, 154], [17, 147.4], [8, 144]], '#e9dfc8'));
  skull(g, 0, 124, 19);
  if (night) for (const x of [-3.8, 3.8]) { disc(g, x, 134.6, 2.2, BLOOD); glow(g, x, 134.6, 8, BLOOD, 0.9); }
}

function gateShut(g: Ctx, s: Sheet): void {
  const r = rng(311);
  cliff(g, 312, false);
  // 扉
  sym(g, () => {
    rect(g, 0, 0, 41, 118, vgrad(g, 0, 118, [0, '#3a4a5c'], [1, '#55697c']));
    for (const x of [1.4, 14, 27]) rect(g, x, 2, 11.4, 112, alpha('#26333f', 0.5), 0.6);
    for (const y of [10, 54, 98]) { rect(g, 0, y, 41, 7, '#8d7a4c'); rect(g, 0, y + 5, 41, 1.6, '#c4ab6c'); for (let x = 5; x < 40; x += 9) disc(g, x, y + 3.4, 1.7, '#e0ca8c'); }
    rect(g, 0, 0, 1, 118, INK);
  });
  gateway(g, 313, false);
  // 鎖でぐるぐる巻き。札だらけ
  const ch: V2[][] = [[[-62, 108], [62, 22]], [[62, 108], [-62, 22]], [[-64, 66], [64, 66]], [[-60, 40], [60, 88]], [[60, 40], [-60, 88]]];
  for (const p of ch) chain(g, p, 5.2);
  disc(g, 0, 65, 21, '#efe3c0'); disc(g, 0, 65, 19.6, '#c3283a'); disc(g, 0, 65, 17.8, '#f4e9cb');
  text(g, '封', 0, 64.6, { size: 25, color: '#b8202f', font: MIN, weight: 800 });
  for (const [x, y, q, a] of [[-34, 88, 21, 0.18], [33, 90, 20, -0.14], [-41, 52, 20, -0.12], [40, 47, 21, 0.16], [-19, 33, 18, 0.1], [20, 31, 18, -0.16], [0, 101, 18, 0.05], [-57, 70, 17, 0.08], [57, 72, 17, -0.1]] as const) talisman(g, x, y - q * 0.3, q, a);
  for (let i = 0; i < 90; i++) { const x = range(r, -66, 66); disc(g, x, range(r, 0, 7), range(r, 1, 2.2), pick(r, MOSS), 1, r() * 3); }
  grain(s, 0.09);
}

/** 竜の目。瞳は折り目の真上 */
function eye(g: Ctx, y: number, w: number, h: number): void {
  const lid: V2[] = [[-w, y - h * 0.1], [-w * 0.55, y + h * 0.62], [0, y + h], [w * 0.55, y + h * 0.62], [w, y - h * 0.1], [w * 0.55, y - h * 0.72], [0, y - h * 0.92], [-w * 0.55, y - h * 0.72]];
  shape(g, lid.map(([x, q]): V2 => [x * 1.16, y + (q - y) * 1.24]), '#170c24');
  shape(g, lid, '#fff2a8');
  clipped(g, () => curvePath(g, lid), () => {
    disc(g, 0, y, h * 1.12, rgrad(g, 0, y, h * 1.12, [0, '#fff6b8'], [0.35, '#ffc52e'], [0.7, '#ff6a2a'], [1, '#8a1030']));
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; line(g, [[Math.cos(a) * h * 0.32, y + Math.sin(a) * h * 0.4], [Math.cos(a) * h * 1.05, y + Math.sin(a) * h * 1.05]], alpha(i % 2 ? '#b3202e' : '#fff0a0', 0.5), 0.8); }
    shape(g, [[0, y + h * 0.95], [h * 0.17, y + h * 0.3], [h * 0.17, y - h * 0.3], [0, y - h * 0.9], [-h * 0.17, y - h * 0.3], [-h * 0.17, y + h * 0.3]], '#14060f');
    disc(g, -h * 0.42, y + h * 0.4, h * 0.17, '#ffffff', h * 0.12, 0.5); disc(g, h * 0.36, y - h * 0.34, h * 0.08, alpha('#ffffff', 0.9));
    shape(g, [[-w * 1.1, y + h * 1.3], [-w * 1.1, y + h * 0.2], [-w * 0.5, y + h * 0.72], [0, y + h * 0.92], [w * 0.5, y + h * 0.72], [w * 1.1, y + h * 0.2], [w * 1.1, y + h * 1.3]], alpha('#3a0d2a', 0.6));
  });
}

function gateOpen(g: Ctx, s: Sheet): void {
  const r = rng(321);
  cliff(g, 312, true);
  clipped(g, () => { g.beginPath(); g.rect(-41, 0, 82, 119); }, () => {
    scales(g, -44, -4, 88, 126, '#4a2c82', 9, r);
    disc(g, 0, 62, 62, rgrad(g, 0, 62, 62, [0, alpha('#ff7a3c', 0.55)], [0.6, alpha('#c22a7a', 0.25)], [1, alpha('#c22a7a', 0)]));
    rect(g, -41, 0, 82, 119, vgrad(g, 0, 119, [0, alpha('#0c0616', 0.75)], [0.35, alpha('#0c0616', 0)], [0.75, alpha('#0c0616', 0)], [1, alpha('#0c0616', 0.8)]));
    eye(g, 62, 37, 30);
  });
  // 内側へ開いた扉
  sym(g, () => { poly(g, [[41, 0], [33, 6], [33, 108], [41, 118]], '#22303f'); for (const y of [16, 56, 94]) poly(g, [[41, y - 2], [33, y + 1], [33, y + 6], [41, y + 5]], '#8d7a4c'); });
  gateway(g, 313, true);
  // 内側から門をつかむ指
  sym(g, () => {
    for (const [y, l] of [[84, 25], [66, 28], [48, 25]] as const) {
      const f: V2[] = [[33, y - 6], [44, y - 8], [33 + l * 0.8, y - 7], [35 + l, y - 1], [33 + l * 0.8, y + 7], [44, y + 8], [33, y + 6]];
      curvePath(g, f); g.fillStyle = '#6b48bd'; g.fill();
      clipped(g, () => curvePath(g, f), () => { scales(g, 30, y - 10, 40, 20, '#7a55cf', 5, r); poly(g, [[30, y - 10], [70, y - 10], [70, y - 3], [30, y - 4]], alpha(INK, 0.4)); });
      shape(g, [[30 + l, y + 5], [36 + l, y + 4.4], [43 + l, y - 3], [45 + l, y - 13], [37 + l, y - 7], [31 + l, y - 5]], '#f8ecd0');
    }
  });
  // ちぎれた鎖と、燃え残りの札
  chain(g, [[-62, 110], [-50, 102], [-46, 94]], 5.2, '#b9b0d6'); chain(g, [[62, 110], [50, 104], [47, 95]], 5.2, '#b9b0d6'); chain(g, [[-64, 34], [-52, 26], [-48, 10]], 5.2, '#b9b0d6'); chain(g, [[64, 34], [52, 26], [48, 12]], 5.2, '#b9b0d6');
  for (const [x, y, q, a] of [[-57, 104, 17, 0.5], [57, 102, 17, -0.4], [-54, 24, 17, -0.3], [55, 25, 17, 0.4]] as const) talisman(g, x, y - q * 0.3, q, a, true);
  grain(s, 0.08);
}

// ── 中ほど ─────────────────────────────────────────────────────────────

function column(g: Ctx, seed: number, x: number, w: number, h: number, night: boolean, broken = false): void {
  const r = rng(seed), base = night ? '#5b4f8c' : '#b0a7c2';
  rect(g, x - w * 0.68, 0, w * 1.36, 6, darker(base, 0.12), 0.6); rect(g, x - w * 0.6, 5, w * 1.2, 3.6, lighter(base, 0.2), 0.8);
  const top: V2[] = broken ? [[x + w / 2, h - 9], [x + w * 0.2, h - 3], [x + w * 0.06, h - 8], [x - w * 0.22, h], [x - w / 2, h - 5]] : [[x + w / 2, h], [x - w / 2, h]];
  const p: V2[] = [[x - w / 2, 8], [x + w / 2, 8], ...top];
  poly(g, p, base);
  clipped(g, polyPath(g, p), () => {
    for (let i = 0; i < 5; i++) rect(g, x - w / 2 + (i + 0.62) * (w / 5), 8, w * 0.07, h, alpha(darker(base, 0.5), 0.45));
    rect(g, x + w * 0.24, 8, w * 0.3, h, alpha(INK, 0.2));
    for (let i = 0; i < 4; i++) { const y = range(r, 14, h - 10), q = range(r, -w * 0.4, w * 0.2); line(g, [[x + q, y], [x + q + 3, y + 4], [x + q + 1.6, y + 8]], alpha(darker(base, 0.6), 0.6), 0.5); }
  });
  if (!broken) { rect(g, x - w * 0.62, h - 1, w * 1.24, 4, lighter(base, 0.2), 0.8); rect(g, x - w * 0.74, h + 2.4, w * 1.48, 4.4, darker(base, 0.06), 0.6); }
}

function tape(g: Ctx, s: Sheet): void {
  const r = rng(331);
  rect(g, -156, 0, 98, 3, '#6d6482'); rect(g, 58, 0, 98, 3, '#6d6482');
  for (const [x, w, h, b] of [[-142, 17, 58, true], [-104, 18, 82, false], [-70, 16, 64, true], [70, 16, 72, true], [104, 18, 84, false], [142, 17, 50, true]] as const) column(g, 332 + x, x, w, h, false, b);
  for (const x of [-124, -88, 87, 124]) for (let i = 0; i < 26; i++) disc(g, x + range(r, -10, 10), range(r, 1, 11) * Math.sqrt(r()), range(r, 1.4, 2.8), pick(r, MOSS), 1.3, r() * 3);
  // 立入禁止のテープ。左右の柱から中央へ渡す
  for (const [ya, yb, off] of [[40, 27, 0], [20, 33, 4]] as const) for (const k of [-1, 1]) {
    const y0 = k < 0 ? ya : (ya + yb) / 2, y1 = k < 0 ? (ya + yb) / 2 : yb, x0 = k < 0 ? -76 : 0, x1 = k < 0 ? 0 : 76;
    poly(g, [[x0, y0 - 4.4], [x1, y1 - 4.4], [x1, y1 + 4.4], [x0, y0 + 4.4]], '#f6cf35');
    for (let x = x0; x < x1; x += 4) for (const e of [-3.7, 3.7]) { const q = y0 + ((x - x0) / (x1 - x0)) * (y1 - y0) + e; poly(g, [[x, q - 0.7], [x + 2, q - 0.7], [x + 2.8, q + 0.7], [x + 0.8, q + 0.7]], '#221a14'); }
    text(g, '立入禁止', (x0 + x1) / 2 + off * k, (y0 + y1) / 2, { size: 5.6, color: '#221a14', font: KAKU, weight: 800, track: 0.5, rot: Math.atan2(y1 - y0, x1 - x0) });
  }
  grain(s, 0.09);
}

function ruins(g: Ctx, s: Sheet): void {
  const r = rng(341);
  rect(g, -156, 0, 98, 3, '#1d1733'); rect(g, 58, 0, 98, 3, '#1d1733');
  for (const [x, w, h] of [[-142, 17, 46], [-70, 16, 30], [70, 16, 26], [142, 17, 40]] as const) column(g, 332 + x, x, w, h, true, true);
  // 柱の上のかがり火
  sym(g, (k) => {
    column(g, 345, 104, 18, 48, true);
    poly(g, [[90, 54], [118, 54], [113, 64], [95, 64]], '#2a2140'); rect(g, 88, 62, 32, 3.4, GOLD, 1);
    const [c, d] = k > 0 ? [MAGENTA, '#ffc2e6'] : [VIOLET, '#e4d2ff'];
    for (const [x, h, w] of [[96, 17, 5], [112, 19, 5.4], [104, 29, 8]] as const) { shape(g, [[x - w, 64], [x - w * 0.9, 64 + h * 0.36], [x - w * 0.2, 64 + h * 0.64], [x + w * 0.1, 64 + h], [x + w * 0.62, 64 + h * 0.56], [x + w, 64 + h * 0.28], [x + w * 0.8, 64]], c); shape(g, [[x - w * 0.5, 64], [x - w * 0.4, 64 + h * 0.26], [x, 64 + h * 0.58], [x + w * 0.44, 64 + h * 0.24], [x + w * 0.4, 64]], d); }
  });
  crystals(g, r, -124, 1, 15, [MAGENTA, VIOLET]); crystals(g, r, 124, 1, 16, [BLOOD, MAGENTA]);
  grain(s, 0.08);
}

/** 吹き出す瘴気。左右だけにして、目を隠さない */
function smoke(g: Ctx, s: Sheet): void {
  const r = rng(351);
  rect(g, -150, 0, 300, 2.6, '#2a1c4a');
  sym(g, (k) => {
    const c = k > 0 ? '#a02f8a' : '#5a3bb0';
    for (const [x, h, w, q] of [[138, 40, 11, 0], [116, 56, 13, 1], [92, 30, 10, 2]] as const) {
      const col = q === 1 ? c : darker(c, 0.2);
      const p: V2[] = [[x - w, 0], [x - w * 0.9, h * 0.3], [x - w * 1.2, h * 0.52], [x - w * 0.42, h * 0.72], [x - w * 0.6, h * 0.92], [x + w * 0.3, h], [x + w * 0.2, h * 0.84], [x + w * 0.9, h * 0.66], [x + w * 0.62, h * 0.42], [x + w * 1.15, h * 0.24], [x + w, 0]];
      shape(g, p, vgrad(g, 0, h, [0, lighter(col, 0.35)], [0.5, col], [1, darker(col, 0.25)]));
      clipped(g, () => curvePath(g, p), () => { g.strokeStyle = alpha(lighter(c, 0.6), 0.75); g.lineWidth = 1.5; for (const [cy, qr] of [[h * 0.5, w * 0.5], [h * 0.78, w * 0.34], [h * 0.22, w * 0.42]] as const) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i * 0.24, d = qr * (1 - i / 46); g.lineTo(x + Math.cos(a) * d, cy + Math.sin(a) * d); } g.stroke(); } });
    }
    for (let i = 0; i < 12; i++) disc(g, range(r, 86, 148), range(r, 4, 26), range(r, 0.7, 1.5), '#ffd9a0');
  });
  for (let x = -60; x <= 60; x += 10) { const h = range(r, 5, 12); shape(g, [[x - 4, 0], [x - 3, h * 0.5], [x, h], [x + 3, h * 0.45], [x + 4, 0]], '#ff7a3c'); shape(g, [[x - 2, 0], [x - 1.4, h * 0.36], [x, h * 0.66], [x + 1.4, h * 0.34], [x + 2, 0]], '#ffd98a'); }
  grain(s, 0.08);
}

// ── 手前 ───────────────────────────────────────────────────────────────

function sign(g: Ctx, x: number, y: number, w: number, h: number, t: string, size: number, tilt: number, sub?: string): void {
  board(g, x, y, w, h, 0, tilt);
  g.save(); g.translate(x, y + h / 2); g.rotate(tilt);
  text(g, t, 0, sub ? h * 0.17 : 0, { size, color: '#3a2417', font: MIN, weight: 800, track: 0.02 });
  if (sub) text(g, sub, 0, -h * 0.24, { size: size * 0.64, color: '#7a3a24', font: MIN, weight: 800 });
  g.restore();
}
function grass(g: Ctx, seed: number, x0: number, x1: number, c: readonly string[]): void {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 0.9) line(g, [[x, 0], [x + range(r, -1.6, 1.6), range(r, 2, 6.4)]], pick(r, c), 0.9);
}

function visitors(g: Ctx, s: Sheet): void {
  rect(g, -150, 0, 300, 2.6, '#6d6482');
  grass(g, 361, -150, 150, MOSS);
  sign(g, -116, 17, 42, 17, 'この先 ボス部屋', 4.9, 0.06, 'たぶん');
  sign(g, 84, 14, 36, 17, 'セーブした？', 5.2, -0.07);
  sign(g, 132, 18, 30, 18, '引くな', 8.4, 0.05);
  mage(g, { x: -48, y: 1.4, h: 40, mood: 'smug' });
  cat(g, -80, 1.4, 19, 1);
  slime(g, 22, 1.4, 6.6); ghost(g, 40, 1.4, 6.6); mimic(g, 60, 1.4, 6.4);
  grain(s, 0.08);
}

function panic(g: Ctx, s: Sheet): void {
  rect(g, -150, 0, 300, 2.6, '#1d1733');
  grass(g, 362, -150, 150, ['#3b2f68', '#54418c', '#7a3f86', '#2e2450']);
  sign(g, -120, 15, 40, 17, 'だから言ったのに', 4.5, -0.16);
  mage(g, { x: -48, y: 1.4, h: 42, mood: 'panic' });
  cat(g, -84, 1.4, 20, -1, 'shock');
  slime(g, 26, 1.4, 6.4); mimic(g, 48, 1.4, 6.6);
  // 荷物をまとめて逃げるおばけ
  ghost(g, 92, 1.4, 7.4); line(g, [[99, 12], [109, 17]], '#6d4c37', 1.2); disc(g, 110, 18, 4.4, '#d0485a'); poly(g, [[106.4, 20], [104, 25], [109, 22]], '#d0485a');
  for (const y of [6, 9.6, 13]) line(g, [[118, y], [130 - y * 0.4, y]], alpha(CYAN, 0.9), 0.9);
  rect(g, 117, 0, 14, 14, alpha('#1d1733', 0));
  grain(s, 0.08);
}

export function buildSeal(b: SceneBuilder): SpreadSpec {
  const before = { on: 'flip.before', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;
  const after = { on: 'flip.after', alpha: ALPHA, beta: BETA, hostLimit: FX - 3 } as const;
  const { ground, flip } = flipPage(b, {
    ground: 'g2', before: sealedGround, after: openedGround,
    tab: { label: '引くな', size: 8, track: 0.06, font: MIN, color: '#c3283a', ink: '#fff3e0', line: '#ffd9b8', strap: '#d9cba8' },
  });
  const bulb = (id: string, panel: string, x: number, y: number, color: string, power: number): BulbSpec => ({ id, panel, pos: [x, y, -12], color, power });
  return {
    id: 'seal',
    title: '封印',
    ground,
    gapDeg: 2.9,
    light: 'sunset',
    lightPulled: 'night',
    mechanisms: [
      flip,
      b.facade({ id: 'gateShut', ...before, y: 222, rect: [-154, 0, 154, 154], draw: gateShut, margin: 1.2, round: 1, ppmm: 8 }),
      b.facade({ id: 'tape', ...before, y: 150, rect: [-160, 0, 160, 94], draw: tape, margin: 1.2, round: 0.9, ppmm: 8 }),
      b.facade({ id: 'visitors', ...before, y: 84, rect: [-152, 0, 152, 62], draw: visitors, margin: 1.1, round: 0.8, ppmm: 10 }),
      b.facade({ id: 'gateOpen', ...after, y: 222, rect: [-154, 0, 154, 154], draw: gateOpen, margin: 1.2, round: 1, ppmm: 8 }),
      b.facade({ id: 'ruins', ...after, y: 154, rect: [-160, 0, 160, 98], draw: ruins, margin: 1.2, round: 0.9, ppmm: 8 }),
      b.facade({ id: 'smoke', ...after, y: 108, rect: [-154, 0, 154, 88], draw: smoke, margin: 1.1, round: 0.9, ppmm: 8 }),
      b.facade({ id: 'panic', ...after, y: 64, rect: [-152, 0, 152, 66], draw: panic, margin: 1.1, round: 0.8, ppmm: 10 }),
    ],
    bulbs: [
      bulb('e1', 'gateOpen.A', -18, 62, '#ff9a3c', 0.95), bulb('e2', 'gateOpen.B', 18, 62, '#ff9a3c', 0.95),
      bulb('g1', 'gateOpen.A', -90, 48, '#b06bff', 0.6), bulb('g2', 'gateOpen.B', 90, 48, '#ff5fa8', 0.6),
      bulb('c1', 'ruins.A', -104, 72, '#a77bff', 0.6), bulb('c2', 'ruins.B', 104, 72, '#ff5fb0', 0.6),
      bulb('s1', 'smoke.A', -116, 26, '#8f6bff', 0.45), bulb('s2', 'smoke.B', 116, 26, '#ff5fb0', 0.4),
      bulb('f1', 'panic.A', -14, 8, '#ffb070', 0.22),
    ],
  };
}
