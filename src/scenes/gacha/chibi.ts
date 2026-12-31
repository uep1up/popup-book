/**
 * ガチャの顔ぶれを描く筆。輪郭線とセル塗り（影・光をぼかさず色の面で置く）で、ちびキャラを組み立てる。
 * 座標は背丈およそ100。足もとが y=0、体の中心が x=0。頭の中心は (0, 66)
 */
import { alpha, darker, disc, lighter, vgrad } from '../../art/brush.ts';
import type { Ctx } from '../../art/sheet.ts';
import type { V2 } from '../../core/vec.ts';

/** 3つ目が 1 の点は尖らせる。それ以外はなめらかにつなぐ */
export type P = readonly [number, number, 1?];
export type Fill = string | CanvasGradient;
export const LINE = 0.95;

export function trace(g: Ctx, p: readonly P[], closed = true): void {
  const n = p.length, at = (i: number): P => (closed ? p[((i % n) + n) % n]! : p[Math.min(n - 1, Math.max(0, i))]!);
  g.beginPath();
  g.moveTo(at(0)[0], at(0)[1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const b = at(i), c = at(i + 1), a = b[2] ? b : at(i - 1), d = c[2] ? c : at(i + 2), ka = b[2] ? 3 : 6, kd = c[2] ? 3 : 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / ka, b[1] + (c[1] - a[1]) / ka, c[0] - (d[0] - b[0]) / kd, c[1] - (d[1] - b[1]) / kd, c[0], c[1]);
  }
  if (closed) g.closePath();
}
export const flip = (p: readonly P[]): P[] => p.map(([x, y, k]): P => (k ? [-x, y, k] : [-x, y])).reverse();
/** 右半分（上から下へ）を渡すと、左右対称の輪にする */
export const both = (p: readonly P[]): P[] => {
  const q = flip(p); // 中心線の上の点は1つにまとめる（重なると、そこだけ小さく尖る）
  return [...p, ...q.slice(p.at(-1)![0] === 0 ? 1 : 0, p[0]![0] === 0 ? -1 : undefined)];
};

export interface CelOpt { ink?: string; w?: number; /** 形の内側だけに描く（影・柄・光） */ inside?: () => void }
/** 塗って、内側を描き込んで、輪郭線で締める */
export function cel(g: Ctx, p: readonly P[], fill: Fill, o: CelOpt = {}): void {
  trace(g, p);
  g.fillStyle = fill;
  g.fill();
  if (o.inside) { g.save(); trace(g, p); g.clip(); o.inside(); g.restore(); }
  if (o.ink) { trace(g, p); g.strokeStyle = o.ink; g.lineWidth = o.w ?? LINE; g.stroke(); }
}
export function stroke(g: Ctx, p: readonly P[], c: string, w = LINE): void {
  trace(g, p, false);
  g.strokeStyle = c; g.lineWidth = w; g.stroke();
}
const spline = (p: readonly P[], seg = 9): V2[] => {
  const n = p.length, at = (i: number): P => p[Math.min(n - 1, Math.max(0, i))]!, out: V2[] = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg + (i === n - 2 ? 1 : 0); k++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], u = k / seg, f = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3);
    out.push([f(0), f(1)]);
  }
  return out;
};
/** 芯の線に太さをつけた形（腕・脚・髪の束・しっぽ）。w は根もと 0 → 先 1 の半分の太さ */
export function tube(p: readonly P[], w: (u: number) => number): P[] {
  const c = spline(p), n = c.length, side = (s: 1 | -1): P[] => c.map(([x, y], i): P => {
    const a = c[Math.max(0, i - 1)]!, b = c[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = s * w(i / (n - 1));
    return [x - ((b[1] - a[1]) / l) * k, y + ((b[0] - a[0]) / l) * k];
  });
  return [...side(1), ...side(-1).reverse()];
}

/** 腕と脚。太さの円を芯に沿って重ねるので、ひじで折れても輪郭がきれいにつながる */
export function limb(g: Ctx, p: readonly P[], w: (u: number) => number, fill: Fill, o: CelOpt = {}): void {
  const c = spline(p, 14), path = (d: number): void => { g.beginPath(); c.forEach(([x, y], i) => { const r = Math.max(0.05, w(i / (c.length - 1)) + d); g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }); };
  const k = (o.w ?? LINE) / 2;
  if (o.ink) { path(k); g.fillStyle = o.ink; g.fill(); }
  path(-k); g.fillStyle = fill; g.fill();
  if (o.inside) { g.save(); path(-k); g.clip(); o.inside(); g.restore(); }
}

// ── 色 ─────────────────────────────────────────────────────────────────

export interface Hair { base: string; dark: string; hi: string; ink: string; /** 毛先の色 */ tip?: string }
export const SKIN = { base: '#ffe6d3', dark: '#f4b9a0', ink: '#a34f45', blush: '#ff8f86' } as const;
export const hairFill = (g: Ctx, h: Hair, y0: number, y1: number): Fill => (h.tip ? vgrad(g, y0, y1, [0, h.tip], [0.45, h.base], [1, h.base]) : h.base);

/** 髪の束。影の筋と、頭にかかる光の帯を入れる */
export function locks(g: Ctx, p: readonly P[], h: Hair, o: { y0?: number; y1?: number; ring?: number; strands?: readonly (readonly P[])[]; shade?: readonly (readonly P[])[] } = {}): void {
  cel(g, p, hairFill(g, h, o.y0 ?? 40, o.y1 ?? 90), { ink: h.ink, inside: () => {
    for (const s of o.shade ?? []) cel(g, s, h.dark);
    if (o.ring) {
      // 天使の輪: ぎざぎざの光の帯
      const y = o.ring, pts: P[] = [];
      for (let i = 0; i <= 14; i++) { const x = -23 + (46 * i) / 14; pts.push([x, y - 0.0085 * x * x + (i % 2 ? 1.9 : 0.4), 1]); }
      for (let i = 14; i >= 0; i--) { const x = -23 + (46 * i) / 14; pts.push([x, y - 0.0085 * x * x - (i % 2 ? 1.2 : 3), 1]); }
      cel(g, pts, h.hi);
    }
    for (const s of o.strands ?? []) stroke(g, s, h.dark, 0.7);
  } });
}

// ── 顔 ─────────────────────────────────────────────────────────────────

export type Mood = 'grin' | 'smile' | 'calm' | 'sleepy' | 'joy' | 'smug' | 'wink';
export interface FaceOpt {
  /** 瞳の色: 上・中・下 */
  iris: readonly [string, string, string];
  lash: string;
  mood: Mood;
  skin?: { base: string; dark: string; ink: string; blush: string };
  /** 瞳の中の模様 */
  mark?: 'star' | 'slit' | 'clock';
}
const FACE = both([[0, 88], [12, 86], [19.4, 77], [21, 67], [19.4, 57], [13.4, 49.6], [6, 45.9], [0, 44.8]]);

function eye(g: Ctx, s: 1 | -1, o: FaceOpt, shut: boolean): void {
  const skin = o.skin ?? SKIN;
  g.save();
  g.translate(s * 9.9, 60.6);
  if (shut) {
    g.scale(s, 1);
    cel(g, [[-5.8, -1.4, 1], [-3, 1.7], [0.6, 2.6], [4.2, 1.4], [7.2, -2.4, 1], [4.2, 0], [0.6, 0.9], [-2.8, 0.1]], o.lash);
    stroke(g, [[5, 0.6], [7.6, 0.6]], o.lash, 0.6);
    g.restore();
    return;
  }
  const lid: P[] = [[-5.4, -1.2], [-4.3, 4.2], [0.2, 6.9], [4.6, 5], [6.3, 0.4]], low: P[] = [[4.9, -4.6], [0.4, -6.9], [-3.9, -5.3]];
  const half = o.mood === 'sleepy' ? 3.4 : o.mood === 'smug' ? 1.7 : 0;
  g.save();
  g.scale(s, 1);
  cel(g, [...lid, ...low], '#fffdf9', { inside: () => {
    // 瞳。左右とも同じ向きに光るように、描くときだけ反転を戻す
    g.scale(s, 1);
    const x = -s * 0.5;
    disc(g, x, -0.4, 4.75, darker(o.iris[0], 0.35), 6.5);
    disc(g, x, -0.5, 4.15, vgrad(g, -6.5, 5.5, [0, o.iris[2]], [0.42, o.iris[1]], [0.8, o.iris[0]], [1, darker(o.iris[0], 0.3)]), 5.95);
    disc(g, x, -4.1, 2.9, alpha(lighter(o.iris[2], 0.55), 0.85), 1.7);
    if (o.mark === 'slit') disc(g, x, -0.1, 1.05, darker(o.iris[0], 0.72), 3.9);
    else if (o.mark === 'star') star(g, x, -0.4, 2.7, lighter(o.iris[2], 0.7));
    else if (o.mark === 'clock') { disc(g, x, -0.3, 2.5, darker(o.iris[0], 0.6), 3.1); stroke(g, [[x, 1.8], [x, -0.3], [x + 1.4, -1.1]], lighter(o.iris[2], 0.6), 0.6); }
    else disc(g, x, 0, 1.95, darker(o.iris[0], 0.68), 2.8);
    g.scale(s, 1);
    // まぶたの影
    cel(g, [[-7, 9, 1], [8, 9, 1], [8, 3, 1], [4.6, 3.4], [0.2, 5], [-4.4, 2.4], [-7, -1, 1]], alpha('#7d6aa8', 0.38));
    if (half) { cel(g, [[-8, 10, 1], [9, 10, 1], [9, 4.6 - half, 1], [0.4, 5.4 - half], [-8, 4 - half, 1]], skin.base); }
  } });
  if (half) {
    cel(g, [[-6.2, 3 - half, 1], [-3, 5.6 - half], [0.6, 6.3 - half], [4.8, 5.4 - half], [8.4, 3.4 - half, 1], [5, 3.7 - half], [0.6, 4.4 - half], [-3, 3.9 - half]], o.lash);
    stroke(g, [[-3.4, 7.7 - half * 0.5], [0.8, 8.5 - half * 0.5], [5, 7.3 - half * 0.5]], alpha(skin.ink, 0.75), 0.5);
  } else {
    cel(g, [[-6, -0.6, 1], [-4.6, 4.9], [0.2, 8.1], [5, 6.2], [6.7, 3.2], [8.8, 3.9, 1], [7.9, 0.6], [6.5, -1.6, 1], [5.6, 2.4], [3.9, 4.4], [0.2, 5.8], [-3.6, 3.5]], o.lash);
    stroke(g, [[-2.8, 9.7], [1, 10.3], [5, 9]], alpha(skin.ink, 0.7), 0.5);
  }
  stroke(g, [[5.9, -3.2], [3.4, -6], [0.6, -7]], alpha(o.lash, 0.85), 0.6);
  g.restore();
  // 光は左右とも左上に
  if (o.mark !== 'star') disc(g, -s * 0.5 - 1.7, 2.5 - half * 0.75, 1.65, '#ffffff', 2, 0.25);
  disc(g, -s * 0.5 + 1.8, -3, 0.85, '#ffffff');
  g.restore();
}

export function star(g: Ctx, x: number, y: number, r: number, c: Fill, o: { ink?: string; w?: number; n?: number; k?: number; rot?: number } = {}): void {
  const n = o.n ?? 5, p: P[] = Array.from({ length: n * 2 }, (_, i): P => { const a = Math.PI / 2 + (o.rot ?? 0) + (i * Math.PI) / n, q = i % 2 ? r * (o.k ?? 0.46) : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q, 1]; });
  cel(g, p, c, { ...(o.ink ? { ink: o.ink } : {}), ...(o.w ? { w: o.w } : {}) });
}

/** 頭（髪は別）。髪の影は shade の形で落とす */
export function face(g: Ctx, o: FaceOpt, shade?: readonly P[]): void {
  const skin = o.skin ?? SKIN;
  for (const s of [-1, 1]) { disc(g, s * 20.6, 60.4, 3.1, skin.ink, 4.3); disc(g, s * 20.4, 60.4, 2.2, skin.base, 3.4); disc(g, s * 20.7, 60.2, 1.1, skin.dark, 2); }
  cel(g, FACE, skin.base, { ink: skin.ink, inside: () => {
    if (shade) cel(g, shade, skin.dark);
    for (const s of [-1, 1]) {
      disc(g, s * 14.2, 53.6, 3.6, alpha(skin.blush, 0.55), 2);
      for (const k of [-1.4, 0, 1.4]) stroke(g, [[s * 14.2 + k - 0.4, 52.9], [s * 14.2 + k + 0.4, 54.3]], alpha(skin.ink, 0.5), 0.4);
    }
  } });
  disc(g, 0.2, 55.4, 0.5, skin.ink, 0.35);
  for (const s of [-1, 1] as const) eye(g, s, o, o.mood === 'joy' || (o.mood === 'wink' && s === 1));
  const lip = '#8e2f3c';
  if (o.mood === 'grin' || o.mood === 'joy' || o.mood === 'wink') {
    cel(g, [[-4.4, 52.2, 1], [0, 51.5], [4.4, 52.2, 1], [3, 48.9], [0, 47.5], [-3, 48.9]], '#b23a4d', { ink: lip, w: 0.7, inside: () => { disc(g, 0, 47.6, 2.7, '#ff8f8f', 1.7); if (o.mood === 'grin') cel(g, [[1.5, 53, 1], [3.6, 53, 1], [2.7, 50, 1]], '#ffffff'); } });
  } else if (o.mood === 'sleepy') disc(g, 0.3, 50.6, 1.4, lip, 1.7);
  else if (o.mood === 'smug') { stroke(g, [[-3.6, 51.2], [-1.6, 50.1], [0, 51], [1.6, 50.1], [4.2, 51.8]], lip, 0.8); }
  else if (o.mood === 'calm') stroke(g, [[-2.2, 50.8], [0, 50.4], [2.2, 50.8]], lip, 0.75);
  else stroke(g, [[-3.2, 51.4], [0, 49.8], [3.2, 51.4]], lip, 0.8);
}
/** 眉。髪の上に描く */
export function brows(g: Ctx, c: string, tilt = 0, y = 72.6): void {
  for (const s of [-1, 1]) cel(g, [[s * 5.4, y - tilt, 1], [s * 9.6, y + 1.5], [s * 14.4, y - 0.2 + tilt * 0.6, 1], [s * 9.6, y + 0.3]], alpha(c, 0.9));
}
export function hand(g: Ctx, x: number, y: number, r = 2.9, skin: { base: string; ink: string } = SKIN): void {
  disc(g, x, y, r + LINE / 2, skin.ink);
  disc(g, x, y, r - LINE / 2, skin.base);
}
/** きらっと光る十字星 */
export function twinkle(g: Ctx, x: number, y: number, r: number, c = '#ffffff'): void {
  star(g, x, y, r, c, { n: 4, k: 0.2 });
}
export { alpha, darker, disc, lighter, vgrad };
