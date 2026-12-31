/** 「星呼びの書」の図柄。星盤（RGB に3つの輪を分けて入れ、別々に回す）と、星のしるし */
import type * as THREE from 'three';
import { canvas, mask } from './art.ts';

const TAU = Math.PI * 2;

/** 星盤。R=外の目盛り, G=羅針の星, B=内の軌道。moon は、外に月の満ち欠けが並ぶもう1枚 */
export function astroTexture(moon: boolean): THREE.CanvasTexture {
  const N = 1024, [c, g] = canvas(N, N);
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2); g.scale(N / 2, -N / 2);
  g.globalCompositeOperation = 'lighter';
  const ring = (col: string, R: number, w: number, x = 0, y = 0): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke(); };
  const line = (col: string, w: number, ...p: (readonly [number, number])[]): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const at = (a: number, R: number): [number, number] => [Math.cos(a) * R, Math.sin(a) * R];
  const spark = (col: string, x: number, y: number, R: number, n: number, k: number, rot = 0): void => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, q = i % 2 ? R * k : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  // 外
  ring('#f00', 0.965, 0.01); ring('#f00', 0.8, 0.006);
  if (moon) {
    ring('#f00', 0.94, 0.004);
    for (let i = 0; i < 12; i++) {
      const [x, y] = at((i / 12) * TAU, 0.87), k = Math.cos((i / 12) * TAU), R = 0.044;
      ring('#f00', R, 0.006, x, y);
      g.fillStyle = '#f00'; g.beginPath(); g.arc(x, y, R, -Math.PI / 2, Math.PI / 2); g.ellipse(x, y, R * Math.abs(k), R, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill();
    }
  } else {
    for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU; line('#f00', i % 10 ? 0.004 : 0.009, at(a, 0.965), at(a, i % 10 ? 0.935 : 0.9)); }
    for (let i = 0; i < 12; i++) spark('#f00', ...at(((i + 0.5) / 12) * TAU, 0.86), 0.042, 4, 0.28, ((i + 0.5) / 12) * TAU);
  }
  // 羅針の星
  ring('#0f0', 0.7, 0.005);
  for (const [R, k, off, w] of [[0.76, 0.2, 0, 0.011], [0.52, 0.28, Math.PI / 4, 0.008]] as const) {
    const p = Array.from({ length: 9 }, (_, i) => at(Math.PI / 2 + off + (i / 8) * TAU, i % 2 ? R * k : R));
    line('#0f0', w, ...p, p[1]!);
    for (let i = 0; i < 8; i += 2) line('#0f0', 0.005, [0, 0], p[i]!);
  }
  // 軌道
  ring('#00f', 0.42, 0.007); ring('#00f', 0.13, 0.008);
  for (let i = 0; i < 3; i++) {
    g.save(); g.rotate((i / 3) * Math.PI); g.strokeStyle = '#00f'; g.lineWidth = 0.006; g.beginPath(); g.ellipse(0, 0, 0.6, 0.22, 0, 0, TAU); g.stroke(); g.restore();
    const a = (i / 3) * Math.PI; g.fillStyle = '#00f'; g.beginPath(); g.arc(...at(a, 0.6), 0.024, 0, TAU); g.fill();
  }
  return mask(c);
}

/** 横に8つ並んだ、星・月・しずくのしるし */
export function signTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 8;
  const burst = (x: number, R: number, n: number, k: number): void => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i / (n * 2)) * TAU, q = i % 2 ? R * k : R; g.lineTo(x + Math.cos(a) * q, 64 + Math.sin(a) * q); } g.closePath(); };
  const x = (i: number): number => i * 128 + 64;
  burst(x(0), 50, 4, 0.24); g.fill();
  burst(x(1), 46, 5, 0.46); g.fill();
  burst(x(2), 48, 8, 0.5); g.stroke();
  g.beginPath(); g.arc(x(3), 64, 42, 0.5, TAU - 0.5); g.arc(x(3) + 20, 64, 32, TAU - 0.75, 0.75, true); g.closePath(); g.fill();
  g.beginPath(); g.arc(x(4), 64, 38, 0, TAU); g.stroke(); burst(x(4), 20, 4, 0.3); g.fill();
  burst(x(5), 46, 2, 0.5); g.stroke();
  burst(x(6), 48, 6, 0.32); g.fill();
  burst(x(7), 34, 4, 0.4); g.stroke();
  return mask(c);
}
