/** 1枚絵ジェネレーターの、DOM に依存しない部分（寸法計画・画像処理・層分け） */
import { describe, expect, it } from 'vitest';
import { type SpreadSpec, type StrutSpec, type VFoldSpec, DEG, checkClosedFit, findCollisions, gutterFold, hingeError, pagePenetration, solveSpread } from '../src/core/index.ts';
import type { BookSpec } from '../src/core/types.ts';
import { type Plane, boxBlur, components, fitGround, guidedFilter, jenks, plane, pushPull, resize } from '../src/maker/imageOps.ts';
import { LAYER_ALPHA, PLAN, type Profile, planLayers, strutOutline } from '../src/maker/plan.ts';
import { normalizeDepth, splitLayers } from '../src/maker/split.ts';

const rnd = (seed: number) => (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const book: BookSpec = { pageWidth: 210, pageHeight: 270, paperThickness: 0.32, boardThickness: 2.8, overhang: 4, gapDeg: 3, leafDeg: 0.3, coverColor: '#29545a' };

describe('寸法計画', () => {
  /** 計画どおりのV折り＋支えを組み、エンジンの検査にかける */
  const assemble = (shapes: Profile[], plan: ReturnType<typeof planLayers>): SpreadSpec => {
    const m = PLAN.margin;
    const folds = shapes.map((p, k): VFoldSpec => {
      const { y, scale: q } = plan.layers[k]!;
      const X = q * Math.max(...p.map(([ax]) => ax)) + m;
      const up = [...p].sort((a, b) => a[0] - b[0]).map(([ax, t]): [number, number] => [Math.min(X, q * ax), q * t + m]);
      const right: [number, number][] = [[0, 0], [X, 0], ...up.reverse(), [0, up[up.length - 1]![1]]];
      return { type: 'vfold', id: `l${k}`, on: 'gutter', y, alpha: LAYER_ALPHA, beta: 90, dir: 1, parts: [{ id: 'B', panel: 'B', outline: right }, { id: 'A', panel: 'A', outline: right.map(([x, v]): [number, number] => [-x, v]).reverse() }] };
    });
    const struts = folds.slice(1).map((f, k): StrutSpec => {
      return { type: 'strut', id: `s${k}`, on: 'gutter', front: `l${k}`, back: `l${k + 1}`, h: 11, parts: (['A', 'B'] as const).map((side) => ({ id: side, panel: side, outline: strutOutline(side, 8, 20, f.y - folds[k]!.y) })) };
    });
    return { id: 't', title: 't', ground: '', mechanisms: [...folds, ...struts] };
  };
  it.each(Array.from({ length: 24 }, (_, i) => i))('でたらめな層の束でも、本に収まり、貫通しない (%i)', (seed) => {
    const r = rnd(seed * 977 + 5), n = 3 + Math.floor(r() * 3), w = 900 + r() * 700, h = 700 + r() * 1100;
    const shapes = Array.from({ length: n }, (_, k): Profile => {
      if (k === n - 1) return [[0, h * (0.5 + 0.5 * r())], [w / 2, h * 0.5]];
      const top = h * (0.1 + 0.9 * r());
      return Array.from({ length: 9 }, (_, i) => [(w / 2) * (i / 8), top * (0.15 + 0.85 * r())] as const);
    });
    const plan = planLayers(shapes, shapes.map((_, k) => 1 - k / (n - 1)), { spread: r() });
    plan.layers.forEach((l, k) => { if (k) expect(l.y - plan.layers[k - 1]!.y).toBeGreaterThanOrEqual(PLAN.gap - 1e-6); });
    expect(Math.min(...plan.layers.map((l) => l.scale / plan.scale))).toBeGreaterThan(0.45);
    const s = assemble(shapes, plan), fit = checkClosedFit(s, book);
    expect(fit.flatness).toBeLessThan(1e-9);
    expect(fit.margin, fit.worst).toBeGreaterThan(1.5);
    for (const deg of [4, 20, 45, 80, 120, 160, 180]) {
      const g = gutterFold(deg * DEG), v = solveSpread(s, g, { pull: 0, train: 0 });
      expect(v.locked).toEqual([]);
      expect(hingeError(s, v).error, `θ=${deg}`).toBeLessThan(1e-9);
      expect(pagePenetration(s, v, g).depth).toBeLessThan(1e-6);
      expect(findCollisions(s, v), `θ=${deg}`).toEqual([]);
    }
  });
});

describe('画像処理', () => {
  it('ぼかしは平均を保ち、一様な絵を変えない', () => {
    const p = plane(17, 11, new Float32Array(17 * 11).fill(0.37));
    for (const v of boxBlur(p, 3).data) expect(v).toBeCloseTo(0.37, 6);
  });
  it('拡大・縮小で、なめらかな傾きが保たれる', () => {
    const p = plane(64, 48);
    for (let i = 0; i < p.data.length; i++) p.data[i] = ((i % 64) + 0.5) / 64;
    const up = resize(resize(p, 32, 24), 64, 48);
    for (let x = 4; x < 60; x++) expect(up.data[20 * 64 + x]!).toBeCloseTo((x + 0.5) / 64, 2);
  });
  it('push-pull は、見えている色を変えず、穴をまわりの色で埋める', () => {
    const w = 40, h = 30, c = new Float32Array(w * h * 3), a = new Float32Array(w * h).fill(1);
    for (let i = 0; i < w * h; i++) { const x = i % w; c[i * 3] = x < 20 ? 0.8 : 0.2; if (x > 12 && x < 18 && i / w > 8 && i / w < 20) { a[i] = 0; c[i * 3] = 9; } }
    const f = pushPull(c, a, w, h);
    for (let i = 0; i < w * h; i++) if (a[i]) expect(f[i * 3]).toBeCloseTo(c[i * 3]!, 5);
    expect(f[(14 * w + 15) * 3]!).toBeGreaterThan(0.6);
    expect(f[(14 * w + 15) * 3]!).toBeLessThanOrEqual(0.81);
  });
  it('連結成分と、1次元の最適な区切り', () => {
    const cc = components(Uint8Array.from([1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1]), 4, 3);
    expect([...cc.area].sort()).toEqual([1, 2, 4]);
    const h = new Float32Array(30);
    for (const [c, k] of [[3, 9], [15, 5], [26, 7]] as const) { h[c] = k; h[c + 1] = k / 2; }
    const cut = jenks(h, 3);
    expect(cut[0]).toBe(0);
    expect(cut[1]!).toBeGreaterThan(4); expect(cut[1]!).toBeLessThanOrEqual(15);
    expect(cut[2]!).toBeGreaterThan(16); expect(cut[2]!).toBeLessThanOrEqual(26);
  });
  it('guided filter は、ぼけた奥行きの段差を色の境目に寄せる', () => {
    const w = 80, h = 40, col = plane(w, h), d = plane(w, h);
    for (let i = 0; i < w * h; i++) { const x = i % w; col.data[i] = x < 40 ? 0.1 : 0.9; d.data[i] = Math.min(1, Math.max(0, (x - 34) / 12)); }
    const q = guidedFilter([col, col, col], d, 8, 1e-4);
    expect(q.data[20 * w + 38]!).toBeLessThan(0.35);
    expect(q.data[20 * w + 41]!).toBeGreaterThan(0.65);
  });
});

/** 地面に立つ2つの箱と空。視差は手前ほど大きい */
function toyPhoto(w: number, h: number): { rgba: Uint8ClampedArray; depth: Plane } {
  const rgba = new Uint8ClampedArray(w * h * 4), depth = plane(w, h), hz = 0.45;
  const boxes = [{ x0: 0.12, x1: 0.32, top: 0.3, foot: 0.62, c: [40, 90, 200] }, { x0: 0.52, x1: 0.78, top: 0.22, foot: 0.86, c: [210, 60, 40] }];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i / w, y = j / h, p = j * w + i;
    let c = y < hz ? [170, 210, 240] : [90, 150, 80], d = y < hz ? 0 : (y - hz) / (1 - hz);
    for (const b of boxes) if (x > b.x0 && x < b.x1 && y > b.top && y < b.foot) { c = b.c; d = (b.foot - hz) / (1 - hz); }
    rgba.set([...c, 255], p * 4);
    depth.data[p] = d;
  }
  return { rgba, depth };
}

describe('層分け', () => {
  const w = 320, h = 240, { rgba, depth } = toyPhoto(w, h);
  it('地面の傾きを見つける', () => {
    const g = fitGround(normalizeDepth(depth), rnd(3))!;
    expect(g).not.toBeNull();
    expect(g.a).toBeCloseTo(1 / 0.55, 1);
  });
  it('物体は途中で切れず、丸ごと1つの層に入る', () => {
    const { layers, ground } = splitLayers({ rgba, w, h, depth, layers: 4 });
    expect(ground).toBe(true);
    const at = (k: number, x: number, y: number): number => layers[k]!.rgba[(Math.round(y * h) * w + Math.round(x * w)) * 4 + 3]!;
    // 箱それぞれの中心と四隅の近くが、同じ層で不透明
    for (const pts of [[[0.22, 0.45], [0.15, 0.34], [0.29, 0.34], [0.15, 0.58], [0.29, 0.58]], [[0.65, 0.5], [0.55, 0.26], [0.75, 0.26], [0.55, 0.8], [0.75, 0.8]]] as const) {
      const owner = layers.findIndex((_, k) => at(k, ...(pts[0] as [number, number])) > 200);
      expect(owner).toBeGreaterThanOrEqual(0);
      expect(owner).toBeLessThan(layers.length - 1);
      for (const [x, y] of pts) expect(at(owner, x, y), `${x},${y}`).toBeGreaterThan(200);
    }
    // 空は背景だけ
    expect(layers.findIndex((_, k) => at(k, 0.45, 0.1) > 200)).toBe(layers.length - 1);
  });
  it('どの層も底でひとつながりで、奥の層ほど足もとが高い', () => {
    const { layers } = splitLayers({ rgba, w, h, depth, layers: 5 });
    layers.slice(0, -1).forEach((l, k) => {
      if (k) expect(l.foot).toBeLessThanOrEqual(layers[k - 1]!.foot);
      const mask = Uint8Array.from({ length: w * h }, (_, i) => (l.rgba[i * 4 + 3]! > 128 ? 1 : 0)), cc = components(mask, w, h);
      const base = cc.label[(l.foot - 2) * w + Math.round(w / 2)]!;
      expect(base).toBeGreaterThanOrEqual(0);
      expect(cc.area[base]! / cc.area.reduce((a, b) => a + b, 0)).toBeGreaterThan(0.97);
    });
  });
  it('箱に隠れていた空は、空の色で埋まる（箱の色が残らない）', () => {
    const { layers } = splitLayers({ rgba, w, h, depth, layers: 4 }), back = layers[layers.length - 1]!.rgba;
    const i = (Math.round(0.3 * h) * w + Math.round(0.65 * w)) * 4;
    expect(back[i]!).toBeLessThan(200);
    expect(back[i + 2]!).toBeGreaterThan(150);
  });
});
