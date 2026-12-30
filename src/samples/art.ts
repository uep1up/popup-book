/** 内蔵サンプルの絵の枠組みと、3枚で共用する描き方。1枚は横 300 × 縦 225 の絵で、5つの透過レイヤーからできている。 */
import type { V2 } from '../core/vec.ts';
import type { LightName } from '../core/types.ts';
import { type Ctx, type Sheet, createSheet, newCanvas } from '../art/sheet.ts';
import { type Rng, alpha, clipped, curvePath, disc, grain, line, pick, puffs, range } from '../art/brush.ts';

export const FRAME = { w: 300, h: 225 };

export interface SampleLayer {
  name: string;
  /** 絵の下端から足もとまで */
  foot: number;
  /** 足もとが y=0、中央が x=0 */
  draw: (g: Ctx, s: Sheet) => void;
  /** 裏の豆電球。draw と同じ座標 */
  lamps?: { x: number; y: number; color?: string; power?: number }[];
}
export interface SampleArt {
  id: string;
  title: string;
  coverColor: string;
  light: LightName;
  /** 手前 → 奥 */
  layers: SampleLayer[];
  /** 見開きの地面（420×270mm、のどが x=0、手前の端が y=0） */
  ground: (g: Ctx, s: Sheet) => void;
}

export interface RenderedSample { layers: HTMLCanvasElement[]; picture: HTMLCanvasElement; ground: HTMLCanvasElement }

export function renderSample(a: SampleArt, ppu = 5): RenderedSample {
  const layers = a.layers.map((l, i) => {
    const s = createSheet(`${a.id}${i}`, [-FRAME.w / 2, 0, FRAME.w / 2, FRAME.h], ppu);
    s.ctx.save();
    s.ctx.translate(0, l.foot);
    l.draw(s.ctx, s);
    s.ctx.restore();
    grain(s, 0.12);
    return s.canvas;
  });
  const picture = newCanvas(FRAME.w * ppu, FRAME.h * ppu), g = picture.getContext('2d')!;
  // 1枚の絵として見るときは、層と層の間の地面を、奥の層の下端を延ばして埋める
  [...layers].reverse().forEach((c, i) => {
    const y = Math.round((FRAME.h - a.layers[layers.length - 1 - i]!.foot) * ppu) - 3;
    g.drawImage(c, 0, 0);
    if (y < picture.height - 4) {
      const strip = newCanvas(7, 1), q = strip.getContext('2d')!;
      q.imageSmoothingQuality = 'high';
      q.drawImage(c, 0, y - 6, c.width, 5, 0, 0, 7, 1);
      g.drawImage(strip, 0.5, 0, 6, 1, 0, y, c.width, picture.height - y);
    }
  });
  const s = createSheet(`${a.id}_ground`, [-210, 0, 210, 270], 5);
  a.ground(s.ctx, s);
  grain(s, 0.12);
  return { layers, picture, ground: s.canvas };
}

/** 上端が曲線の帯（丘・雪・水面）。下は足もとより少し先まで塗る */
export function band(g: Ctx, top: (x: number) => number, fill: string | CanvasGradient, x0 = -152, x1 = 152, bottom = -4): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x0, bottom);
  for (let x = x0; x <= x1; x += 1) g.lineTo(x, top(x));
  g.lineTo(x1, bottom);
  g.fill();
}
export const blob = (g: Ctx, p: readonly V2[], fill: string | CanvasGradient): void => { curvePath(g, p); g.fillStyle = fill; g.fill(); };
/** 形の中だけに描く */
export const inside = (g: Ctx, p: readonly V2[], draw: () => void): void => clipped(g, () => curvePath(g, p), draw);
export const flip = (p: readonly V2[]): V2[] => p.map(([x, y]): V2 => [-x, y]);
export const shift = (p: readonly V2[], dx: number, dy: number, s = 1): V2[] => p.map(([x, y]): V2 => [x * s + dx, y * s + dy]);

/** 羊毛や雲のような、やわらかい巻き毛のかたまり */
export function fluff(g: Ctx, r: Rng, x: number, y: number, rx: number, ry: number, o: { base: string; shade: string; light: string; curl: string; size?: number }): void {
  const z = o.size ?? Math.min(rx, ry) * 0.3, n = Math.round(9 + (rx + ry) / z);
  const rim = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return { x: x + Math.cos(a) * (rx - z * 0.75), y: y + Math.sin(a) * (ry - z * 0.75), r: z * range(r, 0.92, 1.18) }; });
  const all = [...rim, ...puffs(r, x, y, rx * 0.8, ry * 0.8, n, [z * 0.8, z * 1.15])];
  const path = (): void => { g.beginPath(); g.ellipse(x, y, rx - z * 0.6, ry - z * 0.6, 0, 0, 7); for (const p of all) { g.moveTo(p.x + p.r, p.y); g.arc(p.x, p.y, p.r, 0, 7); } };
  path(); g.fillStyle = o.base; g.fill();
  clipped(g, path, () => {
    disc(g, x + rx * 0.12, y - ry * 0.92, rx * 1.15, alpha(o.shade, 0.62), ry * 0.72);
    disc(g, x - rx * 0.24, y + ry * 0.42, rx * 0.7, alpha(o.light, 0.75), ry * 0.52);
    for (const p of [...all].sort((a, b) => b.y - a.y)) {
      disc(g, p.x + p.r * 0.1, p.y - p.r * 0.2, p.r * 0.94, alpha(o.shade, 0.16));
      disc(g, p.x - p.r * 0.1, p.y + p.r * 0.16, p.r * 0.78, alpha(o.light, 0.5));
      // くるんとした巻き目
      g.strokeStyle = alpha(o.curl, 0.55); g.lineWidth = Math.max(0.35, z * 0.085);
      const a = range(r, -0.6, 0.8);
      g.beginPath(); g.arc(p.x, p.y, p.r * 0.56, a, a + 3.9); g.stroke();
    }
  });
}

/** 草むら */
export function grass(g: Ctx, r: Rng, x0: number, x1: number, y: (x: number) => number, h: [number, number], colors: readonly string[], per = 1.6): void {
  for (let i = 0; i < (x1 - x0) * per; i++) {
    const x = range(r, x0, x1), t = range(r, ...h), lean = range(r, -0.45, 0.45) * t, b = y(x) - 1.6, w = range(r, 0.5, 0.95);
    g.fillStyle = pick(r, colors);
    g.beginPath(); g.moveTo(x - w, b); g.quadraticCurveTo(x - w * 0.4 + lean * 0.3, b + t * 0.6, x + lean, b + t); g.quadraticCurveTo(x + w * 0.6 + lean * 0.3, b + t * 0.55, x + w, b); g.fill();
  }
}
/** 針葉樹。snow を渡すと枝に雪が積もる */
export function fir(g: Ctx, r: Rng, x: number, y: number, h: number, c: string, light: string, snow?: string): void {
  const w = h * 0.3, n = 5;
  g.fillStyle = c;
  g.fillRect(x - h * 0.022, y - 2, h * 0.044, h * 0.2);
  for (let i = 0; i < n; i++) {
    const t = i / n, b = y + h * (0.1 + 0.74 * t), q = w * (1 - t * 0.78), top = b + h * 0.34 * (1 - t * 0.35);
    const pts: V2[] = [[x, top], [x + q * 0.42, b + h * 0.12], [x + q, b - h * 0.01 + r() * h * 0.012], [x + q * 0.45, b + h * 0.028], [x, b], [x - q * 0.45, b + h * 0.028], [x - q, b - h * 0.01 + r() * h * 0.012], [x - q * 0.42, b + h * 0.12]];
    g.fillStyle = c; g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(...(p as [number, number])) : g.moveTo(...(p as [number, number])))); g.closePath(); g.fill();
    g.fillStyle = alpha(light, 0.5); g.beginPath(); g.moveTo(x, top); g.lineTo(x - q * 0.42, b + h * 0.12); g.lineTo(x - q, b); g.lineTo(x - q * 0.36, b + h * 0.06); g.closePath(); g.fill();
    if (snow) { g.fillStyle = snow; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + q * 0.2, b + h * 0.16, x + q * 0.7, b + h * 0.045); g.quadraticCurveTo(x + q * 0.3, b + h * 0.09, x, b + h * 0.13); g.quadraticCurveTo(x - q * 0.35, b + h * 0.07, x - q * 0.78, b + h * 0.035); g.quadraticCurveTo(x - q * 0.25, b + h * 0.16, x, top); g.fill(); }
  }
}
export { line };
