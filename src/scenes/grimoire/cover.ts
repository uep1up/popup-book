/** 表紙: 黒革に金箔の魔法陣。四隅の金具と、貸し出し禁止の札 */
import { MIN, type Rng, alpha, clipped, darker, disc, grain, lighter, line, poly, polyPath, range, rect, rgrad, rng, text, vgrad } from '../../art/brush.ts';
import type { Ctx } from '../../art/sheet.ts';
import type { V2 } from '../../core/vec.ts';
import type { SceneBuilder } from '../builder.ts';
import { GOLD, GOLD_HI, MAGENTA, gem, magicCircle } from './draw.ts';

/** 革のしぼ */
function leather(g: Ctx, r: Rng, w: number, h: number, base: string): void {
  rect(g, 0, 0, w, h, base);
  for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * h, s = range(r, 0.5, 1.5); disc(g, x, y, s, alpha(r() < 0.5 ? darker(base, 0.5) : lighter(base, 0.22), 0.16), s * range(r, 0.4, 0.9), r() * 3); }
  for (let i = 0; i < 500; i++) { const x = r() * w, y = r() * h, a = r() * 6.3, l = range(r, 1.5, 6); line(g, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], alpha(darker(base, 0.6), 0.3), 0.25); }
}
const metal = (g: Ctx, y0: number, y1: number): CanvasGradient => vgrad(g, y0, y1, [0, '#8a6227'], [0.35, GOLD], [0.6, GOLD_HI], [1, '#b98836']);

export function drawCover(b: SceneBuilder): void {
  const { pageWidth, pageHeight, overhang, coverColor: base } = b.book;
  const w = pageWidth + overhang - 5, h = pageHeight + 2 * overhang;
  b.print('cover_front', [0, 0, w, h], (g, s) => {
    const r = rng(7);
    leather(g, r, w, h, base);
    // のど側の押し溝
    for (const x of [7, 10]) { rect(g, x, 0, 1.4, h, alpha('#000000', 0.4)); rect(g, x + 1.4, 0, 0.5, h, alpha('#ffffff', 0.1)); }
    const x0 = 17, x1 = w - 7, y0 = 8, y1 = h - 8, cx = (x0 + x1) / 2, cy = 124;
    for (const [d, q] of [[0, 1.1], [3.4, 0.4]] as const) { g.strokeStyle = GOLD; g.lineWidth = q; g.strokeRect(x0 + d, y0 + d, x1 - x0 - 2 * d, y1 - y0 - 2 * d); }
    disc(g, cx, cy, 86, rgrad(g, cx, cy, 86, [0, alpha('#6a3fb0', 0.55)], [1, alpha('#6a3fb0', 0)]));
    magicCircle(g, cx, cy, 72, { color: GOLD, accent: GOLD_HI, flat: true, seed: 5, w: 1.15, points: 7 });
    // 中央の宝石
    disc(g, cx, cy, 19, metal(g, cy - 19, cy + 19)); disc(g, cx, cy, 15.6, '#2a1230');
    disc(g, cx, cy, 14.6, rgrad(g, cx - 4, cy + 5, 20, [0, '#ffc2e2'], [0.35, MAGENTA], [1, '#5a0f4e']));
    disc(g, cx - 5, cy + 6.4, 4.2, alpha('#ffffff', 0.75), 2.4, 0.6);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; disc(g, cx + Math.cos(a) * 17.3, cy + Math.sin(a) * 17.3, 1.1, GOLD_HI); }
    // 題
    text(g, '飛びだす', cx, 236.5, { size: 16, color: GOLD_HI, font: MIN, weight: 800, track: 0.34 });
    text(g, '魔導書', cx, 213, { size: 28, color: GOLD_HI, font: MIN, weight: 800, track: 0.16 });
    for (const k of [-1, 1]) { line(g, [[cx + k * 46, 236.5], [cx + k * 66, 236.5]], GOLD, 0.6); gem(g, cx + k * 70, 236.4, 2, GOLD); }
    // 札
    g.save(); g.translate(cx + 47, 34); g.rotate(-0.1);
    rect(g, -21, -8, 42, 16, '#c3283a', 1); g.strokeStyle = '#ffe9dc'; g.lineWidth = 0.6; g.strokeRect(-19.4, -6.4, 38.8, 12.8);
    text(g, '禁帯出', 0, 0, { size: 9.4, color: '#fff3e6', font: MIN, weight: 800, track: 0.12 });
    g.restore();
    // 角の金具
    for (const [ax, ay, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]] as const) {
      if (ax === 0) continue;
      const p = ([[0, 0], [36, 0], [30, 6], [22, 8], [15, 15], [8, 22], [6, 30], [0, 36]] as V2[]).map(([x, y]): V2 => [ax + sx * x, ay + sy * y]);
      poly(g, p, metal(g, ay, ay + sy * 36), '#6d4a1c', 0.5);
      clipped(g, polyPath(g, p), () => { for (let i = 0; i < 3; i++) line(g, [[ax + sx * (32 - i * 6), ay], [ax, ay + sy * (32 - i * 6)]], alpha('#6d4a1c', 0.55), 0.6); });
      disc(g, ax + sx * 8, ay + sy * 8, 2.6, '#7c5722'); disc(g, ax + sx * 7.6, ay + sy * 8.4, 2, GOLD_HI);
    }
    rect(g, 0, 0, w, h, vgrad(g, 0, h, [0, 'rgba(0,0,0,0.22)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(255,255,255,0.05)']));
    grain(s, 0.07);
  }, 7);
  b.print('cover_back', [0, 0, w, h], (g, s) => { leather(g, rng(8), w, h, base); grain(s, 0.07); }, 4);
}
