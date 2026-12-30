/** モードB: 層の束（絵そのもの）→ 閉じても本からはみ出さない PopUpScene。サンプルも写真も同じ道を通る。 */
import { MARU, alpha, darker, grain, lighter, rect, rng, text } from '../art/brush.ts';
import { maskFromCanvas, signedDistance } from '../art/diecut.ts';
import { type Ctx, PAPER, type Sheet, newCanvas } from '../art/sheet.ts';
import type { BookSpec, BulbSpec, LightName, StrutSpec, VFoldSpec } from '../core/types.ts';
import { closedStack } from '../core/validate.ts';
import type { V2 } from '../core/vec.ts';
import { type BuiltScene, SceneBuilder } from '../scenes/builder.ts';
import { cloth } from '../scenes/cover.ts';
import { BOOK } from '../scenes/layout.ts';
import { LAYER_ALPHA, PLAN, type Plan, type Profile, planLayers, strutOutline } from './plan.ts';

export interface LampAt { x: number; y: number; color?: string; power?: number }
export interface CutLayer {
  name: string;
  /** 絵と同じ大きさの透過画像 */
  image: HTMLCanvasElement;
  /** 紙の足もとの行 [px] */
  foot: number;
  /** 裏に置く豆電球 [px]。省略すると、紙の広い所を選んで置く */
  lamps?: LampAt[];
}
export interface Cutout {
  id: string;
  title: string;
  w: number;
  h: number;
  /** 手前 → 奥。最後は背景 */
  layers: CutLayer[];
  /** 1枚の絵としての見た目（表紙・一覧用） */
  picture: HTMLCanvasElement;
  ground: (g: Ctx, s: Sheet, at: GroundMap) => void;
  coverColor: string;
  light: LightName;
}
/** ページ上の位置と、絵の行との対応 */
export interface GroundMap {
  plan: Plan;
  /** ページの y [mm] → 絵の行 [px] と、その行での倍率 [mm/px] */
  row(y: number): { row: number; scale: number };
}
export interface AssembleOptions {
  /** 奥行きの広げ方 0–1 */
  spread: number;
  onStep?: (done: number, total: number) => Promise<void> | void;
}
export interface MadeScene extends BuiltScene { plan: Plan; warnings: string[] }

const ALPHA_CUT = 110;

/** 列ごとの最高点（足もとから）と、底からすき間なく続く高さ */
function measure(l: CutLayer, w: number, h: number): { profile: Profile; solid: (ax: number) => number } {
  const step = Math.max(1, Math.round(w / 260)), cw = Math.round(w / step), ch = Math.round(h / step), c = newCanvas(cw, ch), g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(l.image, 0, 0, cw, ch);
  const px = g.getImageData(0, 0, cw, ch).data, foot = Math.min(ch, Math.round(l.foot / step)), profile: [number, number][] = [], run = new Float32Array(cw);
  for (let x = 0; x < cw; x++) {
    let top = 0, on = true;
    for (let y = foot - 1; y >= 0; y--) {
      const a = px[(y * cw + x) * 4 + 3]! > ALPHA_CUT;
      if (a) { top = foot - y; if (on) run[x] = top * step; } else if (y < foot - 2) on = false;
    }
    if (top) profile.push([Math.abs((x + 0.5) * step - w / 2) + step / 2, top * step]);
  }
  const at = (x: number): number => run[Math.max(0, Math.min(cw - 1, Math.floor(x / step)))]!;
  return { profile, solid: (ax) => Math.min(at(w / 2 - ax), at(w / 2 + ax)) };
}

/** 紙の広い所の中心へ、互いに離して豆電球を置く。座標は足もと基準の mm */
function autoLamps(mask: ReturnType<typeof maskFromCanvas>, want: number, floor: number): [number, number][] {
  const d = signedDistance(mask.data, mask.w, mask.h), out: [number, number][] = [], { w, h, res, rect: r } = mask;
  for (let n = 0; n < want; n++) {
    let best = 9, at: [number, number] | null = null;
    for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
      const x = r[0] + (i + 0.5) / res, y = r[3] - (j + 0.5) / res;
      if (Math.abs(x) < 13 || y < floor) continue;
      const inside = Math.min(-d[j * w + i]! / res, r[3] - y, x - r[0], r[2] - x), near = Math.min(...out.map(([a, b]) => Math.hypot(a - x, b - y)), 999);
      if (near < 42) continue;
      const v = Math.min(inside, 24) + Math.min(near, 90) * 0.06 - Math.abs(x) * 0.03;
      if (inside > 7 && v > best) { best = v; at = [x, y]; }
    }
    if (!at) break;
    out.push(at);
  }
  return out;
}

export async function assemble(cut: Cutout, o: AssembleOptions): Promise<MadeScene> {
  const { w, h, layers } = cut, n = layers.length, total = n + 3, tell = async (i: number): Promise<void> => { await o.onStep?.(i, total); };
  const book: BookSpec = { ...BOOK, coverColor: cut.coverColor };
  const b = new SceneBuilder(cut.id, cut.title, book);
  const shapes = layers.map((l) => measure(l, w, h));
  // 絵の中で足もとが低い（＝手前に写っている）層ほど、ページの手前に立てる。順番だけの情報も半分混ぜる
  const f0 = layers[0]!.foot, fb = layers[n - 1]!.foot, span = Math.max(h * 0.06, f0 - fb);
  const plan = planLayers(shapes.map((s) => s.profile), layers.map((l, k) => 0.5 * Math.min(1, (l.foot - fb) / span) + 0.5 * (1 - k / Math.max(1, n - 1))), { spread: o.spread });
  await tell(1);

  coverArt(b, cut);
  const at: GroundMap = {
    plan,
    row(y) {
      const L = plan.layers;
      if (L.length < 2) return { row: layers[0]!.foot, scale: Math.max(0.05, L[0]!.scale) };
      let k = 0;
      while (k < n - 2 && y > L[k + 1]!.y) k++;
      const t = (y - L[k]!.y) / Math.max(1e-6, L[k + 1]!.y - L[k]!.y);
      return { row: layers[k]!.foot + (layers[k + 1]!.foot - layers[k]!.foot) * t, scale: Math.max(0.05, L[k]!.scale + (L[k + 1]!.scale - L[k]!.scale) * t) };
    },
  };
  b.print('ground', [-book.pageWidth, 0, book.pageWidth, book.pageHeight], (g, s) => cut.ground(g, s, at), 6);
  await tell(2);

  const folds: VFoldSpec[] = [], bulbs: BulbSpec[] = [];
  for (let k = 0; k < n; k++) {
    const l = layers[k]!, { y, scale: q } = plan.layers[k]!, X = (w / 2) * q, T = Math.max(1, ...shapes[k]!.profile.map(([, t]) => t)) * q, back = k === n - 1;
    const id = `layer${k + 1}`, m = PLAN.margin;
    const f = b.facade({
      id, on: 'gutter', y, alpha: LAYER_ALPHA, beta: 90, rect: [-X - m - 1, 0, X + m + 1, T + m + 1], margin: m - 0.1, round: back ? 3 : 1.4, ppmm: 7,
      draw: (g) => { g.save(); g.scale(1, -1); g.imageSmoothingQuality = 'high'; g.drawImage(l.image, -X, -l.foot * q, 2 * X, h * q); g.restore(); },
    });
    folds.push(f);
    const spots = l.lamps
      ? l.lamps.map((p) => ({ x: (p.x - w / 2) * q, y: (l.foot - p.y) * q, color: p.color, power: p.power }))
      : k === 0 ? [] : autoLamps(maskFromCanvas(b.canvases.get(id)!, [-X - m - 1, 0, X + m + 1, T + m + 1], 0.5), 2, 18).map(([x, v]) => ({ x, y: v, color: undefined, power: undefined }));
    for (const p of spots) bulbs.push({ id: `lamp${bulbs.length}`, panel: `${id}.${p.x < 0 ? 'A' : 'B'}`, pos: [r3(p.x), r3(Math.max(15, p.y)), -12], color: p.color ?? '#ffc07a', power: p.power ?? 1 });
    await tell(3 + k);
  }

  // となりの層どうしを、ページと平行な支えの紙でつなぐ。地面の続きが刷ってある
  const struts: StrutSpec[] = [];
  for (let k = 0; k + 1 < n; k++) {
    const p = plan.layers[k]!, q = plan.layers[k + 1]!, [x0, x1] = [27, 41]; // のど際は、畳んだときのすき間が糊しろの厚みより狭い
    const low = Math.min(...[x0, (x0 + x1) / 2, x1].map((x) => Math.min(shapes[k]!.solid(x / p.scale) * p.scale, shapes[k + 1]!.solid(x / q.scale) * q.scale)));
    const z = r3(Math.min(8, low * 0.62));
    if (z < 4 || q.y - p.y > 60) continue; // 長い紙はたわむので、離れた層は糊しろだけで立てる
    const tex = b.alias(`ground_s${k + 1}`, 'ground', [-book.pageWidth, -p.y, book.pageWidth, book.pageHeight - p.y]);
    struts.push({ type: 'strut', id: `strut${k + 1}`, on: 'gutter', front: folds[k]!.id, back: folds[k + 1]!.id, h: z, parts: (['A', 'B'] as const).map((side) => ({ id: side, panel: side, outline: strutOutline(side, x0, x1, q.y - p.y), front: tex, role: 'support' as const })) });
    // 端は下へ折って、それぞれの層の裏に貼る
    for (const [f, tag] of [[folds[k]!, 'a'], [folds[k + 1]!, 'b']] as const) for (const side of ['A', 'B'] as const) {
      const s = side === 'B' ? 1 : -1, r: V2[] = [[s * x0, z - 3.6], [s * x1, z - 3.6], [s * x1, z], [s * x0, z]];
      f.parts.push({ id: `lug${tag}${side}`, panel: side, outline: s > 0 ? r : r.reverse(), color: PAPER, lift: -book.paperThickness, role: 'tab' });
    }
  }
  b.add({ id: 'page', title: cut.title, ground: 'ground', mechanisms: [...folds, ...struts], bulbs, light: cut.light });
  // 畳んだ紙の束が収まるだけのすき間を、背に持たせる
  const s = b.scene.spreads[0]!;
  s.gapDeg = Math.round(Math.max(1.8, closedStack(s, book).needDeg + 0.25) * 100) / 100;
  await tell(total);
  return { ...b.build(), plan, warnings: b.warnings };
}
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** 布張りの表紙に、元の絵を1枚貼る */
function coverArt(b: SceneBuilder, cut: Cutout): void {
  const w = BOOK.pageWidth + BOOK.overhang - 5, h = BOOK.pageHeight + 2 * BOOK.overhang, cx = w / 2 + 3, c = cut.coverColor;
  b.print('cover_front', [0, 0, w, h], (g, s) => {
    cloth(g, w, h, 1, c);
    const gold = '#dcb873', k = Math.min(156 / cut.w, 150 / cut.h), pw = cut.w * k, ph = cut.h * k, cy = 158;
    g.strokeStyle = gold;
    g.lineWidth = 0.8;
    g.beginPath(); g.roundRect(14, 12, w - 24, h - 24, 7); g.stroke();
    rect(g, cx - pw / 2 - 5.4, cy - ph / 2 - 6, pw + 10.8, ph + 10.8, alpha(darker(c, 0.6), 0.45), 1.4);
    rect(g, cx - pw / 2 - 5, cy - ph / 2 - 5, pw + 10, ph + 10, '#fbf7ee', 1.2);
    g.save(); g.translate(cx - pw / 2, cy + ph / 2); g.scale(1, -1); g.imageSmoothingQuality = 'high'; g.drawImage(cut.picture, 0, 0, pw, ph); g.restore();
    const size = Math.min(15, 150 / Math.max(6, [...cut.title].length));
    text(g, cut.title, cx, 46, { size, color: gold, font: MARU, weight: 700, track: 0.08 });
    grain(s, 0.06);
  }, 6);
  b.print('cover_back', [0, 0, w, h], (g, s) => { cloth(g, w, h, 2, c); grain(s, 0.08); }, 4);
}

/**
 * 写真の地面の色でページに筆あとを置き、外周を紙の白へ溶かす。写真を引き伸ばして貼ると、
 * 縞や物の写り込みが目立つので、色だけを借りて描き直す。
 */
export function floorPainter(floor: { rgba: Uint8ClampedArray; w: number; h: number }): Cutout['ground'] {
  return (g, s, at) => {
    const { w, h } = floor, W = BOOK.pageWidth, H = BOOK.pageHeight, r = rng(9), k = s.ppmm;
    const full = newCanvas(w, h);
    full.getContext('2d')!.putImageData(new ImageData(floor.rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
    const pixels = (cw: number): { d: Uint8ClampedArray; cw: number; ch: number } => { const c = newCanvas(cw, Math.max(8, (cw * h) / w)), q = c.getContext('2d', { willReadFrequently: true })!; q.imageSmoothingQuality = 'high'; q.drawImage(full, 0, 0, c.width, c.height); return { d: q.getImageData(0, 0, c.width, c.height).data, cw: c.width, ch: c.height }; };
    const fine = pixels(260), soft = pixels(18), back = at.plan.layers[at.plan.layers.length - 1]!.y, top = at.row(back).row;
    const mirror = (v: number): number => { const m = ((v % 2) + 2) % 2; return m < 1 ? m : 2 - m; };
    // 行ごとの平均色。横の色むらが、そのまま縦の帯になってページに伸びるのを防ぐ
    const mean = Array.from({ length: fine.ch }, (_, j) => [0, 1, 2].map((e) => { let v = 0; for (let i = 0; i < fine.cw; i++) v += fine.d[(j * fine.cw + i) * 4 + e]!; return v / fine.cw; }));
    /** ページ上の点の色。手前の端が絵の下端、背景の足もとが地平線に対応する。keep はその場の色を残す割合 */
    const pick = (p: typeof fine, x: number, y: number, keep: number): [number, number, number] => {
      const u = mirror(0.5 + x / at.row(y).scale / w), v = Math.min(1, Math.max(top, h - (y / back) * (h - top)) / h), i = (Math.min(p.ch - 1, Math.floor(v * p.ch)) * p.cw + Math.min(p.cw - 1, Math.floor(u * p.cw))) * 4, a = mean[Math.min(fine.ch - 1, Math.floor(v * fine.ch))]!;
      return [0, 1, 2].map((e) => a[e]! + (p.d[i + e]! - a[e]!) * keep) as [number, number, number];
    };
    const c = newCanvas(s.canvas.width, s.canvas.height), q = c.getContext('2d')!;
    // 下地: ごく粗い色をにじませる
    const under = newCanvas(42, 27), ug = under.getContext('2d')!;
    for (let j = 0; j < 27; j++) for (let i = 0; i < 42; i++) { ug.fillStyle = `rgb(${pick(soft, (i + 0.5) * 10 - W, H - (j + 0.5) * 10, 0.45).join()})`; ug.fillRect(i, j, 1, 1); }
    q.imageSmoothingQuality = 'high';
    q.filter = `blur(${5 * k}px)`;
    q.drawImage(under, -4 * k, -4 * k, c.width + 8 * k, c.height + 8 * k);
    q.filter = 'none';
    // 筆あと: 奥から手前へ、だんだん大きく。色は少し離れた所からも拾って混ぜる
    for (const [n, a0, len] of [[2600, 0.36, 2.1], [5200, 0.5, 1]] as const) for (let i = 0; i < n; i++) {
      const y = H * (1 - (i + r()) / n), x = (r() * 2 - 1) * W, far = (r() - 0.5) * (r() < 0.4 ? 190 : 34), col = pick(fine, x + far, Math.max(0, y + (r() - 0.5) * 22), 0.72), lift = 1 + (r() - 0.5) * 0.14, size = (1.3 - 0.5 * (y / H)) * len;
      q.fillStyle = `rgba(${col.map((v) => Math.min(255, v * lift + 4) | 0).join()},${a0 * (0.6 + 0.6 * r())})`;
      q.beginPath(); q.ellipse((x + W) * k, (H - y) * k, size * (1.6 + 2.6 * r()) * k, size * (0.55 + 0.6 * r()) * k, (r() - 0.5) * 0.7, 0, 7); q.fill();
    }
    // 外周: 角を丸めた枠を細かくゆらし、縁だけ絵の具がたまったように濃くする
    const res = 2.5, nx = Math.round(2 * W * res), ny = Math.round(H * res), m = newCanvas(nx, ny), mg = m.getContext('2d')!, im = mg.createImageData(nx, ny);
    const waves = Array.from({ length: 10 }, (_, i) => { const a = r() * 6.28, f = 0.028 * (i + 1) * (0.7 + 0.6 * r()); return [f * Math.cos(a), f * Math.sin(a), r() * 6.28, 1.7 / (1 + i * 0.8)] as const; });
    const R = 30;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) / res - W, y = (j + 0.5) / res, qx = Math.abs(x) - (W - 11 - R), qy = Math.abs(y - H / 2) - (H / 2 - 10 - R);
      const e = R - Math.hypot(Math.max(0, qx), Math.max(0, qy)) - Math.min(0, Math.max(qx, qy)) - 2 + waves.reduce((v, [u, t, p, a]) => v + a * Math.sin(u * x + t * y + p), 0), a = Math.min(1, Math.max(0, e / 3));
      im.data[(j * nx + i) * 4 + 3] = a * a * (3 - 2 * a) * 255;
    }
    mg.putImageData(im, 0, 0);
    q.globalCompositeOperation = 'destination-in';
    q.drawImage(m, 0, 0, c.width, c.height);
    rect(g, -W, 0, 2 * W, H, lighter(PAPER, 0.2));
    g.save(); g.translate(-W, H); g.scale(1, -1); g.drawImage(c, 0, 0, 2 * W, H); g.restore();
    for (let i = 0; i < 46; i++) { const e = r() * 6.28, x = Math.cos(e) * (W - 8 + 5 * r()), y = H / 2 + Math.sin(e) * (H / 2 - 7 + 4 * r()), z = pick(fine, x, Math.max(0, y), 0.7); g.fillStyle = `rgba(${z.join()},0.75)`; g.beginPath(); g.arc(Math.max(-W + 3, Math.min(W - 3, x)), Math.max(3, Math.min(H - 3, y)), 0.4 + 1.1 * r(), 0, 7); g.fill(); }
    grain(s, 0.1);
  };
}
