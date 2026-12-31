/** 絵の入手先: 内蔵サンプル（透過レイヤーつき）と、手持ちの写真・イラスト（奥行きから自動で切り分ける） */
import { newCanvas } from '../../art/sheet.ts';
import type { LightName } from '../../core/types.ts';
import { type CutLayer, type Cutout, type LampAt, floorPainter } from '../../maker/assemble.ts';
import type { Reply, Request } from '../../maker/worker.ts';

export const SAMPLE_LIST = [['sheep', 'ひつじの はつひので'], ['fox', 'キツネの あかり'], ['whale', 'くじらと ちいさな ふね']] as const;
const BASE = './samples/';

const loadImage = async (src: string): Promise<HTMLImageElement> => { const im = new Image(); im.src = src; await im.decode(); return im; };
const toCanvas = (im: CanvasImageSource, w: number, h: number): HTMLCanvasElement => { const c = newCanvas(w, h), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return c; };

export async function loadSample(id: string): Promise<Cutout> {
  const dir = `${BASE}${id}/`, r = await fetch(`${dir}sample.json`);
  if (!r.ok) throw new Error('サンプルの絵（public/samples）がありません。npm run samples で書き出してください');
  const m = (await r.json()) as { id: string; title: string; coverColor: string; light: LightName; w: number; h: number; layers: { name: string; src: string; foot: number; lamps: LampAt[] }[] };
  const [picture, ground, ...layers] = await Promise.all(['picture.jpg', 'ground.jpg', ...m.layers.map((l) => l.src)].map((f) => loadImage(dir + f)));
  return {
    id: m.id, title: m.title, w: m.w, h: m.h, coverColor: m.coverColor, light: m.light,
    layers: m.layers.map((l, i): CutLayer => ({ name: l.name, image: toCanvas(layers[i]!, m.w, m.h), foot: l.foot, lamps: l.lamps })),
    picture: toCanvas(picture!, m.w, m.h),
    ground: (g) => { g.save(); g.translate(-210, 270); g.scale(1, -1); g.imageSmoothingQuality = 'high'; g.drawImage(ground!, 0, 0, 420, 270); g.restore(); },
  };
}

// ── 写真 ───────────────────────────────────────────────────────────────

export interface Photo { w: number; h: number; rgba: Uint8ClampedArray; picture: HTMLCanvasElement; coverColor: string }
const LONG = 1440;

/** 読み込んで向きをそろえ、本に収まる縦横比（1:2〜2.1:1）に中央で切りそろえる */
export async function readPhoto(file: Blob): Promise<Photo> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error('この画像は読み込めませんでした。PNG か JPG を選んでください'); }
  if (Math.min(bmp.width, bmp.height) < 64) throw new Error('画像が小さすぎます（短い辺が 64px 以上のものを選んでください）');
  const r = Math.min(2.1, Math.max(0.5, bmp.width / bmp.height)), sw = Math.min(bmp.width, bmp.height * r), sh = Math.min(bmp.height, bmp.width / r), k = Math.min(1, LONG / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
  const c = newCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, w, h);
  bmp.close();
  const raw = g.getImageData(0, 0, w, h).data;
  // 背景が透明なイラストには、やわらかい空の色を敷く（どこが透明だったかはアルファに残す）
  let clear = 0;
  for (let i = 3; i < raw.length; i += 4) if (raw[i]! < 128) clear++;
  if (clear > w * h * 0.02) {
    g.globalCompositeOperation = 'destination-over';
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [t, col] of [[0, '#bcdcea'], [0.6, '#f4ead6'], [1, '#dfe3bd']] as const) sky.addColorStop(t, col);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const solid = g.getImageData(0, 0, w, h).data;
    for (let i = 0; i < raw.length; i += 4) { raw[i] = solid[i]!; raw[i + 1] = solid[i + 1]!; raw[i + 2] = solid[i + 2]!; }
  }
  return { w, h, rgba: raw, picture: c, coverColor: clothFor(raw) };
}

/** 絵の色味に合う、布の色 */
function clothFor(px: Uint8ClampedArray): string {
  const cloths: [number, string][] = [[8, '#9c3b2c'], [38, '#a9762c'], [95, '#4f6b3c'], [168, '#29545a'], [214, '#2c4a72'], [280, '#58406e'], [335, '#8a3a54']];
  let x = 0, y = 0;
  for (let i = 0; i < px.length; i += 4 * 97) {
    const r = px[i]! / 255, g = px[i + 1]! / 255, b = px[i + 2]! / 255;
    x += r - (g + b) / 2; y += (Math.sqrt(3) / 2) * (g - b);
  }
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, gap = (a: number): number => Math.min(Math.abs(a - hue), 360 - Math.abs(a - hue));
  return Math.hypot(x, y) < (px.length / 4 / 97) * 0.02 ? '#29545a' : [...cloths].sort((a, b) => gap(a[0]) - gap(b[0]))[0]![1];
}

type Of<T extends Reply['type']> = Extract<Reply, { type: T }>;
export type DepthInfo = Of<'depth'>;
type Ask<T> = T extends { id: number } ? Omit<T, 'id'> : never;

/** 計算用スレッドとの窓口 */
export class PhotoLab {
  private worker: Worker | null = null;
  private warmed = false;
  private seq = 0;
  private readonly wait = new Map<number, { ok: (r: Reply) => void; ng: (e: Error) => void; tell?: (text: string, ratio: number) => void }>();

  private ask<T extends 'warm' | 'depth' | 'split'>(m: Ask<Request> & { type: T }, move: Transferable[] = [], tell?: (text: string, ratio: number) => void): Promise<Of<T>> {
    if (!this.worker) {
      this.worker = new Worker(new URL('../../maker/worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<Reply>) => {
        const r = e.data, w = this.wait.get(r.id);
        if (!w) return;
        if (r.type === 'progress') { w.tell?.(r.text, r.ratio); return; }
        this.wait.delete(r.id);
        if (r.type === 'error') w.ng(new Error(r.text)); else w.ok(r);
      };
      this.worker.onerror = (e) => { for (const w of this.wait.values()) w.ng(new Error(e.message || '計算用のスレッドを動かせませんでした')); this.wait.clear(); this.worker = null; };
    }
    const id = ++this.seq;
    return new Promise((ok, ng) => {
      this.wait.set(id, { ok: ok as (r: Reply) => void, ng, ...(tell ? { tell } : {}) });
      this.worker!.postMessage({ ...m, id }, move);
    });
  }

  warm(): Promise<boolean> {
    if (this.warmed) return Promise.resolve(true);
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return Promise.resolve(false);
    this.warmed = true;
    return this.ask({ type: 'warm' }).then((r) => { if (!r.ok) this.warmed = false; return r.ok; }, () => { this.warmed = false; return false; });
  }

  depth(p: Photo, ai: boolean, tell: (text: string, ratio: number) => void): Promise<DepthInfo> {
    const rgba = p.rgba.slice();
    return this.ask({ type: 'depth', rgba, w: p.w, h: p.h, ai }, [rgba.buffer], tell);
  }

  /** 直前に求めた奥行きで切り分ける */
  async cut(p: Photo, layers: number, title: string): Promise<Cutout> {
    const rgba = p.rgba.slice(), r = await this.ask({ type: 'split', rgba, w: p.w, h: p.h, layers }, [rgba.buffer]), n = r.layers.length;
    const names = n >= 5 ? ['手前', '主役', '中景', '遠景', '背景'] : n === 4 ? ['手前', '主役', '中景', '背景'] : n === 3 ? ['手前', '主役', '背景'] : ['主役', '背景'];
    return {
      id: 'photo', title, w: p.w, h: p.h, picture: p.picture, coverColor: p.coverColor, light: 'morning',
      ground: floorPainter({ rgba: r.floor, w: p.w, h: p.h }),
      layers: r.layers.map((l, i): CutLayer => {
        const c = newCanvas(p.w, p.h);
        c.getContext('2d')!.putImageData(new ImageData(l.rgba, p.w, p.h), 0, 0);
        return { name: names[i] ?? `${i + 1}層目`, image: c, foot: l.foot };
      }),
    };
  }
}
