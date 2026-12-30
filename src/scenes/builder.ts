/** 寸法と絵から PopUpScene を組み立てる。モードC の見開きとモードB の生成器が共用する。 */
import { type Shape, dieCut, maskFromCanvas } from '../art/diecut.ts';
import { type Ctx, PAPER, type Rect, type Sheet, createSheet, onPaper } from '../art/sheet.ts';
import type { BookSpec, ParallelSpec, PartSpec, PlatformSpec, PopUpScene, SpreadSpec, VFoldSpec } from '../core/types.ts';
import { DEG, type V2 } from '../core/vec.ts';

export interface BuiltScene {
  scene: PopUpScene;
  canvases: Map<string, HTMLCanvasElement>;
}

export interface FacadeOptions {
  id: string;
  on: string;
  y: number;
  alpha: number;
  beta: number;
  dir?: 1 | -1;
  rect: Rect;
  draw: (g: Ctx, s: Sheet) => void;
  margin?: number;
  round?: number;
  ppmm?: number;
  /** 糊しろを貼れる土台の範囲（のどからの距離）。浮き段の上では天面の幅 */
  hostLimit?: number;
  translucency?: number;
  /** true なら絵の水平線を折り目に垂直のまま使う（電車のレールなど） */
  level?: boolean;
  /** 糊しろをのどから離す距離。のど際は畳んだときのすき間が紙の厚みより狭い */
  tabFrom?: number;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export class SceneBuilder {
  readonly canvases = new Map<string, HTMLCanvasElement>();
  readonly warnings: string[] = [];
  readonly scene: PopUpScene;

  constructor(id: string, title: string, readonly book: BookSpec) {
    this.scene = { format: 'popup-scene', version: 1, id, title, unit: 'mm', book, textures: {}, spreads: [] };
  }

  addCanvas(id: string, canvas: HTMLCanvasElement, rect: Rect): string {
    this.canvases.set(id, canvas);
    this.scene.textures[id] = { src: `textures/${id}.webp`, rect: rect.map(r3) as Rect };
    return id;
  }

  /** すでにある絵を、別の座標系のパネルに同じ位置で刷る */
  alias(id: string, of: string, rect: Rect): string {
    this.canvases.set(id, this.canvases.get(of)!);
    this.scene.textures[id] = { src: this.scene.textures[of]!.src, rect: rect.map(r3) as Rect };
    return id;
  }

  /** 断ち切り（フチなし）の印刷面 */
  print(id: string, rect: Rect, draw: (g: Ctx, s: Sheet) => void, ppmm = 6): string {
    const s = createSheet(id, rect, ppmm);
    draw(s.ctx, s);
    return this.addCanvas(id, onPaper(s), rect);
  }

  /** 絵を白フチつきで切り抜き、折り目で左右に分けたV折り */
  facade(o: FacadeOptions): VFoldSpec {
    const dir = o.dir ?? 1;
    const cot = 1 / Math.tan(o.beta * DEG);
    const flat = createSheet(o.id, o.rect, o.ppmm ?? 7);
    o.draw(flat.ctx, flat);
    // 糊付け線は外側ほど |x|·cotβ だけ上がる。絵の地面 y=0 がそこに重なるよう、左右それぞれ縦にずらす
    const s = o.level ? flat : followBase(flat, cot);
    const tex = this.addCanvas(o.id, onPaper(s), o.rect);
    const mask = maskFromCanvas(s.canvas, o.rect);
    const base = (ax: number): number => ax * cot;
    const parts: PartSpec[] = [];
    for (const side of ['A', 'B'] as const) {
      const shapes = dieCut(mask, { margin: o.margin ?? 1.5, round: o.round ?? 1.4, side, base });
      shapes.forEach((sh, i) => {
        const contact = baseContact(sh, base);
        const crease = sh.outline.some(([x]) => Math.abs(x) < 0.02);
        if (!contact.length && !crease) {
          // どこにもつながらない島は紙工作として成立しないので落とす
          if (sh.area > 60) this.warnings.push(`${o.id}.${side}${i}: 宙に浮いた島 ${sh.area.toFixed(0)}mm² を削除`);
          return;
        }
        parts.push({ id: `${side}${i}`, panel: side, outline: sh.outline, ...(sh.holes.length ? { holes: sh.holes } : {}), front: tex, role: 'art', ...(o.translucency !== undefined ? { translucency: o.translucency } : {}) });
        contact.forEach(([x0, x1], k) => {
          const tab = glueTab(side, Math.max(x0, o.tabFrom ?? 26), x1, o.y, o.alpha, o.beta, dir, o.hostLimit ?? this.book.pageWidth - 3, this.book.pageHeight - 1.5);
          if (tab) parts.push({ id: `tab${side}${i}${k}`, panel: `host${side}`, outline: tab, color: PAPER, lift: this.book.paperThickness * 0.55, thickness: this.book.paperThickness, role: 'tab' });
        });
      });
    }
    return { type: 'vfold', id: o.id, on: o.on, y: o.y, alpha: o.alpha, beta: r3(o.beta), dir, parts };
  }

  /** 浮き段。壁は折り返しより上まで切り残せる（狭間など）: wallTop(x) が壁の上端 */
  platform(o: {
    id: string; on: string; y0: number; y1: number; d: number; h: number;
    wall: (g: Ctx, s: Sheet, side: 'A' | 'B') => void; wallTop?: V2[]; wallExtra?: number;
    top: (g: Ctx, s: Sheet) => void; ppmm?: number;
  }): PlatformSpec {
    const D = (o.y1 - o.y0) / 2;
    const H = o.h + (o.wallExtra ?? 0);
    const parts: PartSpec[] = [];
    const sheet = this.book.paperThickness;
    for (const side of ['A', 'B'] as const) {
      const tex = this.print(`${o.id}_wall${side}`, [-D, 0, D, H], (g, s) => o.wall(g, s, side), o.ppmm);
      const outline: V2[] = o.wallTop ? [[-D, 0], [D, 0], ...o.wallTop] : [[-D, 0], [D, 0], [D, o.h], [-D, o.h]];
      parts.push({ id: `wall${side}`, panel: `wall${side}`, outline: outline.map(([x, y]): V2 => [r3(x), r3(y)]), front: tex, role: 'art' });
    }
    const top = this.print(`${o.id}_top`, [-o.d, -D, o.d, D], o.top, o.ppmm);
    parts.push({ id: 'topA', panel: 'topA', outline: [[-o.d, -D], [0, -D], [0, D], [-o.d, D]], front: top, role: 'art' });
    parts.push({ id: 'topB', panel: 'topB', outline: [[0, -D], [o.d, -D], [o.d, D], [0, D]], front: top, role: 'art' });
    // 中央の支柱: 左右2枚合わせなので倍の厚み
    parts.push({ id: 'post', panel: 'post', outline: [[-D + 3, 0], [D - 3, 0], [D - 3, o.h], [-D + 3, o.h]], color: PAPER, thickness: sheet * 2, role: 'support' });
    return { type: 'platform', id: o.id, on: o.on, y: (o.y0 + o.y1) / 2, depth: 2 * D, dA: o.d, dB: o.d, h: o.h, parts };
  }

  /** 対称テント（切妻屋根）。軒は糊付け線より eave だけ外へ伸ばす */
  gable(o: { id: string; on: string; y0: number; y1: number; a: number; c: number; eave: number; over: number; draw: (g: Ctx, s: Sheet, side: 'A' | 'B') => void; ppmm?: number }): ParallelSpec {
    const D = (o.y1 - o.y0) / 2;
    const parts: PartSpec[] = (['A', 'B'] as const).map((side) => {
      const front = side === 'A' ? 1 : -1; // 局所 x の、手前側の符号
      const xf = front * (D + o.over), xb = -front * D;
      const [x0, x1] = [Math.min(xf, xb), Math.max(xf, xb)];
      const tex = this.print(`${o.id}_${side}`, [x0, -o.eave, x1, o.c], (g, s) => o.draw(g, s, side), o.ppmm);
      return { id: side, panel: side, outline: [[x0, -o.eave], [x1, -o.eave], [x1, o.c], [x0, o.c]] as V2[], front: tex, role: 'art' as const };
    });
    return { type: 'parallel', id: o.id, on: o.on, y: (o.y0 + o.y1) / 2, depth: 2 * D, a: o.a, b: o.a, c: o.c, d: o.c, parts };
  }

  /** 切り抜いた紙片1枚（電車の車両など） */
  piece(id: string, rect: Rect, draw: (g: Ctx, s: Sheet) => void, o: { margin?: number; round?: number; ppmm?: number; back?: (g: Ctx, s: Sheet) => void } = {}): PartSpec {
    const s = createSheet(id, rect, o.ppmm ?? 10);
    draw(s.ctx, s);
    const tex = this.addCanvas(id, onPaper(s), rect);
    const [sh] = dieCut(maskFromCanvas(s.canvas, rect, 5), { margin: o.margin ?? 0.9, round: o.round ?? 0.6 });
    if (!sh) throw new Error(`${id}: 絵が空です`);
    return { id, panel: '', outline: sh.outline, ...(sh.holes.length ? { holes: sh.holes } : {}), front: tex, role: 'art' };
  }

  add(spread: SpreadSpec): void {
    this.scene.spreads.push(spread);
  }

  build(): BuiltScene {
    return { scene: this.scene, canvases: this.canvases };
  }
}

function followBase(src: Sheet, cot: number): Sheet {
  const s = createSheet(src.id, src.rect, src.ppmm);
  const g = s.ctx, [x0, y0, x1, y1] = src.rect, k = src.ppmm;
  for (const side of [-1, 1] as const) {
    const [a, b] = side < 0 ? [x0, Math.min(0, x1)] : [Math.max(0, x0), x1];
    if (b <= a) continue;
    g.save();
    g.beginPath();
    g.rect(a, y0 - 50, b - a, y1 - y0 + 100);
    g.clip();
    // 画素座標: y下向きなので、上へずらす = 負の方向
    g.setTransform(1, -side * cot, 0, 1, 0, -side * cot * x0 * k);
    g.drawImage(src.canvas, 0, 0);
    g.restore();
  }
  return s;
}

/** 輪郭が底辺に接している区間（|x| の範囲） */
export function baseContact(sh: Shape, base: (ax: number) => number): [number, number][] {
  const on = (p: V2): boolean => Math.abs(p[1] - base(Math.abs(p[0]))) < 0.12;
  const seg: [number, number][] = [];
  const o = sh.outline;
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!, b = o[(i + 1) % o.length]!;
    if (on(a) && on(b)) {
      const [p, q] = [Math.abs(a[0]), Math.abs(b[0])].sort((m, n) => m - n) as [number, number];
      if (q - p > 0.3) seg.push([p, q]);
    }
  }
  seg.sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  for (const s of seg) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1] + 1.2) last[1] = Math.max(last[1], s[1]);
    else out.push([...s]);
  }
  return out.filter(([p, q]) => q - p > 3);
}

/** 台形の糊しろ（絵の裏側＝奥に貼る）。土台座標 [右, 奥] */
function glueTab(side: 'A' | 'B', x0: number, x1: number, y0: number, alphaDeg: number, betaDeg: number, dir: 1 | -1, limit: number, yMax: number): V2[] | null {
  const a = alphaDeg * DEG, sb = Math.sin(betaDeg * DEG);
  const [ux, uy] = [Math.sin(a), dir * Math.cos(a)];
  const [vx, vy] = [-dir * Math.cos(a), Math.sin(a)];
  let l0 = x0 / sb + 0.8, l1 = Math.min(x1 / sb - 0.8, (limit - 1) / ux);
  const w = 6.5;
  // 天からはみ出さない
  if (uy > 0) l1 = Math.min(l1, (yMax - y0 - w * vy) / uy);
  if (l1 - l0 < 5) return null;
  const cut = Math.min(3, (l1 - l0) / 4);
  // のど側はページの継ぎ目を越えないよう少し逃がす
  l0 = Math.max(l0, 1.5 + (w * Math.cos(a)) / Math.sin(a));
  if (l1 - l0 < 5) return null;
  const P = (l: number, v: number): V2 => {
    const x = l * ux + v * vx, y = y0 + l * uy + v * vy;
    return [r3(side === 'B' ? x : -x), r3(y)];
  };
  const q = [P(l0, 0), P(l1, 0), P(l1 - cut, w), P(l0 + cut, w)];
  return side === 'B' ? q : q.reverse();
}
