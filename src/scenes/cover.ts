/** 表紙: 布張りの地に紙ラベル */
import { MARU, alpha, darker, disc, grain, lighter, line, poly, rect, rng, text, vgrad } from '../art/brush.ts';
import type { Ctx } from '../art/sheet.ts';
import type { SceneBuilder } from './builder.ts';
import { BOOK } from './layout.ts';

export function cloth(g: Ctx, w: number, h: number, seed: number, base = BOOK.coverColor): void {
  const r = rng(seed), dark = base === BOOK.coverColor ? '#173b40' : darker(base, 0.42), light = base === BOOK.coverColor ? '#4c7e82' : lighter(base, 0.24);
  rect(g, 0, 0, w, h, base);
  for (let y = 0; y < h; y += 0.55) line(g, [[0, y], [w, y]], alpha(r() < 0.5 ? dark : light, 0.1 + 0.16 * r()), 0.24);
  for (let x = 0; x < w; x += 0.55) line(g, [[x, 0], [x, h]], alpha(r() < 0.5 ? dark : light, 0.1 + 0.14 * r()), 0.24);
}

export function drawCover(b: SceneBuilder): void {
  const w = BOOK.pageWidth + BOOK.overhang - 5, h = BOOK.pageHeight + 2 * BOOK.overhang;
  b.print('cover_front', [0, 0, w, h], (g, s) => {
    cloth(g, w, h, 1);
    const cx = w / 2 + 3;
    // 箔押し風の枠
    g.strokeStyle = '#d9b26a';
    g.lineWidth = 0.9;
    g.beginPath(); g.roundRect(14, 12, w - 24, h - 24, 7); g.stroke();
    g.lineWidth = 0.35;
    g.beginPath(); g.roundRect(17, 15, w - 30, h - 30, 5.5); g.stroke();
    // 町の影絵
    const gold = '#e2bd77';
    const y0 = 58;
    rect(g, cx - 66, y0, 132, 1, gold);
    poly(g, [[cx - 58, y0], [cx - 58, y0 + 22], [cx - 44, y0 + 34], [cx - 30, y0 + 22], [cx - 30, y0]], gold);
    rect(g, cx - 26, y0, 16, 34, gold);
    rect(g, cx - 9, y0, 18, 52, gold);
    poly(g, [[cx - 11, y0 + 52], [cx + 11, y0 + 52], [cx, y0 + 78]], gold);
    rect(g, cx + 11, y0, 18, 28, gold);
    poly(g, [[cx + 32, y0], [cx + 32, y0 + 24], [cx + 44, y0 + 38], [cx + 56, y0 + 24], [cx + 56, y0]], gold);
    line(g, [[cx, y0 + 78], [cx, y0 + 88]], gold, 0.7);
    poly(g, [[cx, y0 + 88], [cx + 8, y0 + 85.5], [cx, y0 + 83]], gold);
    for (const [x, y, ww, hh] of [[-48, 8, 6, 8], [-22, 22, 3.4, 5], [-16, 22, 3.4, 5], [-22, 12, 3.4, 5], [-16, 12, 3.4, 5], [-3, 34, 6, 9], [16, 14, 8, 6], [41, 8, 6, 9]] as const) rect(g, cx + x, y0 + y, ww, hh, BOOK.coverColor, 0.5);
    disc(g, cx, y0 + 24, 5, BOOK.coverColor);
    line(g, [[cx, y0 + 24], [cx, y0 + 27.4]], gold, 0.6);
    line(g, [[cx, y0 + 24], [cx + 2.4, y0 + 23]], gold, 0.6);
    for (let i = 0; i < 26; i++) { const r = rng(i + 90); disc(g, cx + (r() - 0.5) * 140, y0 + 46 + r() * 58, 0.5 + r() * 0.6, gold); }
    // 題
    rect(g, cx - 62, 178, 124, 58, '#f6eedd', 3);
    g.strokeStyle = '#b98f4a';
    g.lineWidth = 0.6;
    g.beginPath(); g.roundRect(cx - 59, 181, 118, 52, 2); g.stroke();
    text(g, 'とびだす', cx, 219, { size: 13.5, color: '#29545a', font: MARU, track: 0.12 });
    text(g, 'まちの えほん', cx, 199, { size: 16, color: '#c24a38', font: MARU, track: 0.06 });
    rect(g, 0, 0, w, h, vgrad(g, 0, h, [0, 'rgba(0,0,0,0.14)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(255,255,255,0.05)']));
    grain(s, 0.08);
  }, 6);
  b.print('cover_back', [0, 0, w, h], (g, s) => { cloth(g, w, h, 2); grain(s, 0.08); }, 4);
}
