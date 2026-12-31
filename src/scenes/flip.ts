/** タブを引くと裏返るページ（見開き2の仕掛け）。フラップ・紙ひも・タブ・ポケットの寸法と外形をここで決める */
import { clipped, disc, grain, line, poly, rect, text } from '../art/brush.ts';
import { roundPoly } from '../art/props.ts';
import type { Ctx, Sheet } from '../art/sheet.ts';
import type { PartSpec, PullFlipSpec } from '../core/types.ts';
import type { V2 } from '../core/vec.ts';
import type { SceneBuilder } from './builder.ts';
import { BOOK } from './layout.ts';

const W = BOOK.pageWidth, H = BOOK.pageHeight;
/** フラップの外形。右下はタブのために切り欠く */
export const FX = 188, FY0 = 5, FY1 = 265, NX = 156, NY = 31;
export const STRAP = { q: 24, r: 24, y: 14, w: 14 };

/**
 * 引く前でも後でも見える外周の額縁。両ページ・両面で同じ絵にして、切り替わりの継ぎ目を隠す。
 * inset: 引いた後の絵を内側へ縮める量。畳んだフラップは紙束の厚みで少し浮くので、縁から下の色がのぞかないようにする
 */
export function flipBorder(g: Ctx, c: { base: string; dots: [string, string] }, inset = 0): void {
  // フラップの下からはみ出す部分だけを額縁にする
  g.save();
  g.beginPath();
  g.rect(-W, 0, 2 * W, H);
  const fx = FX - inset, nx = NX - inset, ny = NY + inset, y0 = FY0 + inset, y1 = FY1 - inset;
  const hole = roundPoly([[-fx, ny], [-nx, ny], [-nx, y0], [nx, y0], [nx, ny], [fx, ny], [fx, y1], [-fx, y1]], 3);
  hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.clip('evenodd');
  rect(g, -W, 0, 2 * W, H, c.base);
  for (let y = 9; y < H; y += 9) for (const x of [-199, 199]) { disc(g, x, y, 1.5, c.dots[0]); disc(g, x, y + 4.5, 0.8, c.dots[1]); }
  g.restore();
}

type Draw = (g: Ctx, s: Sheet) => void;
export interface FlipOptions {
  /** 見開きの地面の絵の ID */
  ground: string;
  /** 引く前・引いた後の地面。どちらも見開き全体（−W..W）を描く */
  before: Draw;
  after: Draw;
  tab: { label: string; size: number; track: number; font: string; color: string; ink: string; line: string; strap: string };
}

export function flipPage(b: SceneBuilder, o: FlipOptions): { ground: string; flip: PullFlipSpec } {
  const groundId = b.print(o.ground, [-W, 0, W, H], (g, s) => {
    clipped(g, () => { g.beginPath(); g.rect(-W, 0, W, H); }, () => o.before(g, { ...s, ctx: g }));
    // 粒子は1回で足りるので、右半分は別紙に描いて重ねる
    const n = document.createElement('canvas');
    n.width = s.canvas.width; n.height = s.canvas.height;
    const ng = n.getContext('2d', { willReadFrequently: true })!;
    ng.setTransform(g.getTransform());
    ng.lineCap = ng.lineJoin = 'round';
    o.after(ng, { ...s, canvas: n, ctx: ng });
    g.save();
    g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(n, 0, 0);
    g.restore();
  }, 7);
  const flapDay = b.print('flap_day', [0, FY0, FX, FY1], o.before, 7);
  const flapNight = b.print('flap_night', [-FX, FY0, 0, FY1], o.after, 7);
  const strapFront = b.print('strap', [-STRAP.q, STRAP.y - STRAP.w / 2, STRAP.r, STRAP.y + STRAP.w / 2], o.before, 7);

  // タブ: 右ページの切り欠きから見えていて、引くと外へ滑り出る
  const tabY0 = STRAP.y - 9.6, tabY1 = STRAP.y + 9.6, neck = STRAP.w / 2;
  const tabTex = b.print('pull_tab', [96, tabY0, 210, tabY1], (g, s) => {
    rect(g, 96, tabY0, 114, tabY1 - tabY0, o.tab.color);
    rect(g, 96, tabY0, 68, tabY1 - tabY0, o.tab.strap);
    g.strokeStyle = o.tab.line; g.lineWidth = 0.7;
    g.beginPath(); g.roundRect(165.4, tabY0 + 1.7, 42.6, tabY1 - tabY0 - 3.4, 3); g.stroke();
    text(g, o.tab.label, 180.6, STRAP.y, { size: o.tab.size, color: o.tab.ink, font: o.tab.font, weight: 800, track: o.tab.track });
    line(g, [[196, STRAP.y], [203.4, STRAP.y]], o.tab.ink, 1.7);
    poly(g, [[206.4, STRAP.y], [201.4, STRAP.y + 3.6], [201.4, STRAP.y - 3.6]], o.tab.ink);
    grain(s, 0.06);
  }, 10);
  // 裏: ページをめくったあとも本の外に残るので、タブと分かる色にしておく（x は左右反転した座標）
  const tabBack = b.print('pull_tab_back', [-210, tabY0, -96, tabY1], (g, s) => {
    rect(g, -210, tabY0, 46, tabY1 - tabY0, o.tab.color);
    rect(g, -164, tabY0, 68, tabY1 - tabY0, o.tab.strap);
    g.strokeStyle = o.tab.line; g.lineWidth = 0.7;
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
  const pocketTex = b.print('pocket', [92, 0, 210, 32], o.after, 7);
  const notch: V2[] = [];
  for (let i = 0; i <= 14; i++) { const a = Math.PI / 2 + (Math.PI * i) / 14; notch.push([171 + Math.cos(a) * 11.6 * 0.9, STRAP.y + Math.sin(a) * 11.6]); }
  const pocket: PartSpec = {
    id: 'pocket', panel: 'hostB', role: 'support', front: pocketTex, lift: 0.86,
    outline: [[93, 1], [209.4, 1], [209.4, STRAP.y - 11.6], ...notch.reverse(), [209.4, STRAP.y + 11.6], [209.4, 29.6], [93, 29.6]].map(([x, y]): V2 => [Math.round(x! * 1000) / 1000, Math.round(y! * 1000) / 1000]),
  };

  const flapOutline: V2[] = [[0, FY0], ...roundPoly([[NX, FY0], [NX, NY], [FX, NY], [FX, FY1], [0.001, FY1], [0.001, FY0]], 3).filter(([x]) => x > 6), [0, FY1]];


  return {
    ground: groundId,
    flip: { type: 'pullflip', id: 'flip', on: 'gutter', q: STRAP.q, r: STRAP.r, strapY: STRAP.y, strapWidth: STRAP.w, gapDeg: 1.5, strapFront, parts: [
      { id: 'flap', panel: 'flap', outline: flapOutline, front: flapDay, back: flapNight, role: 'art', thickness: 0.42, translucency: 0.35 }, tab, pocket,
    ] },
  };
}
