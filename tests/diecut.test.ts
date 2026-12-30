import { describe, expect, it } from 'vitest';
import { type Mask, dieCut, polygonArea } from '../src/art/diecut.ts';

const mask = (f: (x: number, y: number) => boolean, rect: [number, number, number, number], res = 3): Mask => {
  const w = Math.round((rect[2] - rect[0]) * res), h = Math.round((rect[3] - rect[1]) * res);
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = f(rect[0] + (i + 0.5) / res, rect[3] - (j + 0.5) / res) ? 1 : 0;
  return { data, w, h, res, rect };
};

describe('dieCut', () => {
  it('円を margin ぶん膨らませた輪郭になる（反時計回り）', () => {
    const [s] = dieCut(mask((x, y) => Math.hypot(x, y - 20) < 10, [-20, 0, 20, 40]), { margin: 2, round: 1 });
    // 2値マスクは縁が画素境界に乗るので最大 0.5px ≒ 0.17mm 内側に寄る（実際の絵はアンチエイリアスで解消）
    expect(Math.sqrt(s!.area / Math.PI)).toBeGreaterThan(12 - 0.2);
    expect(Math.sqrt(s!.area / Math.PI)).toBeLessThan(12.05);
    expect(polygonArea(s!.outline)).toBeGreaterThan(0);
    for (const [x, y] of s!.outline) expect(Math.abs(Math.hypot(x, y - 20) - 12)).toBeLessThan(0.35);
  });
  it('折り目 x=0 と底辺でまっすぐ切れ、左右に分かれる', () => {
    const m = mask((x, y) => Math.abs(x) < 12 && y < 15, [-20, -3, 20, 25]);
    const A = dieCut(m, { side: 'A', base: () => 0 }), B = dieCut(m, { side: 'B', base: () => 0 });
    expect(Math.max(...A[0]!.outline.map((p) => p[0]))).toBeCloseTo(0, 2);
    expect(Math.min(...B[0]!.outline.map((p) => p[0]))).toBeCloseTo(0, 2);
    expect(Math.min(...B[0]!.outline.map((p) => p[1]))).toBeCloseTo(0, 2);
  });
  it('大きい穴は残し、フチで埋まる小さい隙間は塞ぐ', () => {
    const m = mask((x, y) => Math.hypot(x, y - 25) < 22 && !(Math.hypot(x + 8, y - 25) < 6) && !(Math.hypot(x - 10, y - 25) < 1.2), [-30, -5, 30, 55]);
    const [s] = dieCut(m, { margin: 1.5, round: 1 });
    expect(s!.holes.length).toBe(1);
    expect(-polygonArea(s!.holes[0]!)).toBeCloseTo(Math.PI * 4.5 ** 2, -1);
  });
});
