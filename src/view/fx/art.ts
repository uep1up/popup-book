/** 演出で使う絵。魔法陣（RGB に3つの輪を分けて入れ、別々に回す）・ルーン文字・飛び出す文字 */
import * as THREE from 'three';
import { rune } from '../../scenes/grimoire/draw.ts';
import type { V2 } from '../../core/vec.ts';

const TAU = Math.PI * 2;
export const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  return [c, g];
};
export const mask = (c: HTMLCanvasElement): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
};
const lcg = (s: number) => (): number => ((s = (s * 16807) % 2147483647) / 2147483647);

/** R=外の輪とルーン, G=星形, B=内の輪。points 6 は六芒星、7 は七芒星 */
export function circleTexture(points: 6 | 7, seed: number): THREE.CanvasTexture {
  const N = 1024, [c, g] = canvas(N, N), r = lcg(seed);
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2); g.scale(N / 2, -N / 2);
  g.globalCompositeOperation = 'lighter';
  const pen = (col: string, w: number) => (p: V2[]): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const ring = (col: string, R: number, w: number, x = 0, y = 0): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke(); };
  const at = (a: number, R: number): V2 => [Math.cos(a) * R, Math.sin(a) * R];
  // 外
  ring('#f00', 0.965, 0.012); ring('#f00', 0.93, 0.005); ring('#f00', 0.775, 0.008);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; rune(g, r, ...at(a, 0.853), 0.105, a - Math.PI / 2, pen('#f00', 0.0085)); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.strokeStyle = '#f00'; g.lineWidth = 0.02; g.beginPath(); g.arc(0, 0, 0.985, a, a + 0.5); g.stroke(); }
  // 星
  const star = Array.from({ length: points }, (_, i) => at(Math.PI / 2 + (i / points) * TAU, 0.77));
  const loops = points === 6 ? [[0, 2, 4, 0], [1, 3, 5, 1]] : [Array.from({ length: 8 }, (_, i) => (i * 3) % 7)];
  for (const l of loops) { pen('#0f0', 0.011)(l.map((i) => star[i]!)); pen('#0f0', 0.004)(l.map((i): V2 => [star[i]![0] * 0.93, star[i]![1] * 0.93])); }
  for (const p of star) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#f0f'; g.beginPath(); g.arc(...p, 0.082, 0, TAU); g.fill(); g.restore(); ring('#0f0', 0.085, 0.008, ...p); rune(g, r, ...p, 0.1, 0, pen('#0f0', 0.009)); }
  // 内
  ring('#00f', 0.41, 0.009); ring('#00f', 0.365, 0.004); ring('#00f', 0.12, 0.007);
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; pen('#00f', 0.005)([at(a, 0.41), at(a, i % 5 ? 0.435 : 0.47)]); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; rune(g, r, ...at(a, 0.31), 0.07, a - Math.PI / 2, pen('#00f', 0.0065)); }
  for (let k = 0; k < 2; k++) pen('#00f', 0.007)(Array.from({ length: 5 }, (_, i) => at((i / 4) * TAU + (k * TAU) / 8, 0.25)));
  return mask(c);
}

/** 横に8文字並んだルーン */
export function runeTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 8; i++) {
    const s = lcg(17 + i * 101); s();
    rune(g, s, i * 128 + 64, 64, 84, Math.PI, (p) => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
  }
  return mask(c);
}

export interface Label { tex: THREE.CanvasTexture; aspect: number }
/** 飛び出す文字。R=文字, G=文字＋縁取り */
export function labelTexture(text: string): Label {
  const size = 150, pad = 34, font = `italic 900 ${size}px "Obi", "Hiragino Mincho ProN", serif`;
  const probe = canvas(4, 4)[1];
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width + pad * 2 + size * 0.12), h = size + pad * 2, [c, g] = canvas(w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.font = font; g.textBaseline = 'middle';
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = g.fillStyle = '#0f0'; g.lineWidth = 34; g.strokeText(text, pad, h * 0.52); g.fillText(text, pad, h * 0.52);
  g.fillStyle = g.strokeStyle = '#f00'; g.lineWidth = 7; g.strokeText(text, pad, h * 0.52); g.fillText(text, pad, h * 0.52);
  return { tex: mask(c), aspect: w / h };
}
