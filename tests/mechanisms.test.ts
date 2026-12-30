import { describe, expect, it } from 'vitest';
import {
  DEG, type Fold, type ParallelParams, type V3, bisector, dist, dot, flapAngleFromPull, gutterFold, hostA, intersectCones, len, lin,
  makeFold, pullStroke, rearBogie, railPoint, solveParallel, solveParallel2D, solvePlatform, solvePullFlip, solveTrain, solveVFold,
  toWorld, vfoldClosedPoint, betaForUpright, type VFoldParams,
} from '../src/core/index.ts';

const THETAS = [0, 0.001, 0.5, 2, 5, 20, 45, 65, 90, 120, 150, 175, 179.9, 180];
const at = (deg: number): Fold => gutterFold(deg * DEG);
const EPS = 1e-9;

describe('Fold', () => {
  it('左右ページは θ をなし、二等分線は 180° でも退化しない', () => {
    for (const t of THETAS) {
      const f = at(t);
      expect(Math.acos(Math.min(1, Math.max(-1, dot(hostA(f), f.b))))).toBeCloseTo(t * DEG, 6);
      expect(len(bisector(f))).toBeCloseTo(1, 12);
    }
    expect(bisector(at(180))[2]).toBeCloseTo(1, 12);
  });
});

describe('平行折り（4節リンク）', () => {
  const cases: Record<string, ParallelParams> = {
    '対称テント（屋根）': { a: 50, b: 50, c: 62, d: 62 },
    '非対称テント': { a: 60, b: 30, c: 120, d: 150 },
    '平行四辺形（Step Fold）': { a: 40, b: 70, c: 70, d: 40 },
  };
  for (const [name, p] of Object.entries(cases)) {
    it(`${name}: 全ての θ で辺長が保存される`, () => {
      for (const t of THETAS) {
        const { PA, PB, R, locked } = solveParallel2D(p, t * DEG);
        expect(locked).toBe(false);
        expect(Math.hypot(PA[0], PA[1])).toBeCloseTo(p.a, 9);
        expect(Math.hypot(PB[0], PB[1])).toBeCloseTo(p.b, 9);
        expect(Math.hypot(R[0] - PA[0], R[1] - PA[1])).toBeCloseTo(p.c, 7);
        expect(Math.hypot(R[0] - PB[0], R[1] - PB[1])).toBeCloseTo(p.d, 7);
      }
    });
    it(`${name}: 稜線は常に左右ページの間にあり、閉じるとページ面に乗る`, () => {
      for (const t of THETAS.slice(1)) {
        const { R } = solveParallel2D(p, t * DEG);
        const ang = Math.atan2(R[1], R[0]);
        expect(ang).toBeGreaterThanOrEqual(-1e-9);
        expect(ang).toBeLessThanOrEqual(t * DEG + 1e-9);
      }
      const closed = solveParallel2D(p, 0);
      expect(closed.R[1]).toBeCloseTo(0, 9);
      expect(closed.R[0]).toBeCloseTo(p.a + p.c, 9);
    });
  }
  it('Step Fold は R = a·eA + b·eB（90° で箱になる）', () => {
    const f = at(90);
    const s = solveParallel(f, 0, { a: 40, b: 70, c: 70, d: 40 });
    expect(dist(s.ridge, [70, 0, 40])).toBeLessThan(EPS);
  });
  it('3-4-5 の非対称テントは 180° で手前パネルがちょうど垂直に立つ', () => {
    const s = solveParallel(at(180), 0, { a: 60, b: 30, c: 120, d: 150 });
    expect(dist(s.ridge, [-60, 0, 120])).toBeLessThan(1e-7);
  });
  it('開き切れない寸法（cd < ab）は locked になる', () => {
    expect(solveParallel2D({ a: 60, b: 60, c: 40, d: 40 }, Math.PI).locked).toBe(true);
  });
});

describe('浮き段（多段平行折り）', () => {
  it('壁と天面の継ぎ目が一致し、3段重ねても剛体のまま', () => {
    for (const t of THETAS) {
      let f = at(t);
      let height = 0;
      for (const [d, h] of [[100, 48], [66, 44], [40, 40]] as const) {
        const s = solvePlatform(f, 100, { dA: d, dB: d, h });
        for (const y of [-30, 30]) {
          expect(dist(toWorld(s.panels.wallA, [-y, h]), toWorld(s.panels.topA, [-d, y]))).toBeLessThan(EPS);
          expect(dist(toWorld(s.panels.wallB, [y, h]), toWorld(s.panels.topB, [d, y]))).toBeLessThan(EPS);
          expect(dist(toWorld(s.panels.topA, [0, y]), toWorld(s.panels.post, [y, h]))).toBeLessThan(EPS);
        }
        expect(s.folds.top.angle).toBeCloseTo(t * DEG, 12); // 天面は同じ角度で開く「浮いた本」
        f = { ...s.folds.top, o: lin(s.folds.top.o, [-100, s.folds.top.k]) };
        height += h;
      }
      expect(len(f.o)).toBeCloseTo(height, 9); // どの角度でも最上段は 132mm 離れたまま（伸び縮みしない）
    }
  });
  it('閉じると外端は d + h', () => {
    const s = solvePlatform(at(0), 0, { dA: 100, dB: 100, h: 48 });
    const tip = toWorld(s.panels.wallB, [0, 48]);
    expect(tip[0]).toBeCloseTo(148, 9);
    expect(tip[2]).toBeCloseTo(0, 9);
  });
});

describe('V折り（球面4節リンク）', () => {
  const sym = (alpha: number, beta: number, dir: 1 | -1 = 1): VFoldParams => ({
    alphaA: alpha * DEG, alphaB: alpha * DEG, betaA: beta * DEG, betaB: beta * DEG, dir,
  });
  const cases: Record<string, VFoldParams> = {
    '対称 α=76 β=90': sym(76, 90),
    '対称 α=60 β=95': sym(60, 95),
    '奥に倒れる α=70 β=90': sym(70, 90, -1),
    '非対称 αA=65 αB=75': { alphaA: 65 * DEG, betaA: 95 * DEG, alphaB: 75 * DEG, betaB: 85 * DEG, dir: 1 },
  };
  for (const [name, p] of Object.entries(cases)) {
    it(`${name}: 折り目は両方の円錐に乗る（糊付け線との角 β が不変）`, () => {
      for (const t of THETAS.filter((x) => name.startsWith('非対称') ? x !== 0.001 : true)) {
        const s = solveVFold(at(t), 100, p);
        expect(s.locked).toBe(false);
        expect(len(s.crease)).toBeCloseTo(1, 6);
        expect(dot(s.crease, s.glueA)).toBeCloseTo(Math.cos(p.betaA), 6);
        expect(dot(s.crease, s.glueB)).toBeCloseTo(Math.cos(p.betaB), 6);
        for (const L of [50, 200]) {
          expect(dist(toWorld(s.panels.A, [0, L]), toWorld(s.panels.B, [0, L]))).toBeLessThan(EPS);
        }
      }
    });
  }
  it('閉形式と2円錐の交線が一致する', () => {
    const p = sym(76, 88);
    for (const t of [3, 30, 90, 150, 179]) {
      const s = solveVFold(at(t), 0, p);
      const { c } = intersectCones(s.glueA, p.betaA, s.glueB, p.betaB, bisector(at(t)));
      expect(dist(c, s.crease)).toBeLessThan(1e-9);
    }
  });
  it('α が左右同じで β だけ違う設計は平坦に畳めない（条件式の確認）', () => {
    const bad: VFoldParams = { alphaA: 70 * DEG, alphaB: 70 * DEG, betaA: 90 * DEG, betaB: 80 * DEG, dir: 1 };
    expect(intersectCones(...coneArgs(at(1), bad)).locked).toBe(true);
  });
  it('θ→0 で全頂点がページ面に落ち、予測した位置に畳まれる', () => {
    for (const p of Object.values(cases)) {
      const s = solveVFold(at(0), 120, p);
      for (const q of [[0, 90], [80, 90], [80, 0], [30, 45]] as const) {
        const w = toWorld(s.panels.B, q);
        const [x, y] = vfoldClosedPoint(p, 120, 'B', q);
        expect(Math.abs(w[2])).toBeLessThan(EPS);
        expect(w[0]).toBeCloseTo(x, 9);
        expect(w[1]).toBeCloseTo(y, 9);
      }
    }
  });
  it('dir=+1 は手前へ、dir=−1 は奥へ倒れる', () => {
    expect(solveVFold(at(2), 0, sym(76, 90, 1)).crease[1]).toBeLessThan(-0.9);
    expect(solveVFold(at(2), 0, sym(76, 90, -1)).crease[1]).toBeGreaterThan(0.9);
  });
  it('betaForUpright で指定した角度のとき折り目がページに垂直になる', () => {
    const beta = betaForUpright(76 * DEG, 177.7 * DEG);
    const s = solveVFold(at(177.7), 0, { ...sym(76, 0), betaA: beta, betaB: beta });
    expect(s.crease[1]).toBeCloseTo(0, 9);
  });
});

const coneArgs = (f: Fold, p: VFoldParams): [V3, number, V3, number, V3] => {
  const s = solveVFold(f, 0, { ...p, betaA: 1.5, betaB: 1.5 });
  return [s.glueA, p.betaA, s.glueB, p.betaB, bisector(f)];
};

describe('プルタブ反転リンク', () => {
  const p = { q: 22, r: 22, strapY: 30 };
  it('引き量 0→1 でフラップが右ページから左ページへ裏返る', () => {
    const f = at(180);
    expect(solvePullFlip(f, p, 0).chi / DEG).toBeCloseTo(180, 5);
    expect(solvePullFlip(f, p, 1).chi / DEG).toBeCloseTo(0, 5);
    expect(pullStroke(p)).toBe(44);
  });
  it('ひもは伸びない: 直線距離 ≤ 剛体長、張っている間は一致', () => {
    for (const t of THETAS) {
      for (const pull of [0, 0.1, 0.4, 0.7, 1]) {
        const s = solvePullFlip(at(t), p, pull);
        expect(s.strapSpan).toBeLessThanOrEqual(s.strapFree + 1e-7);
        if (s.chi < t * DEG - 1e-9) expect(s.strapSpan).toBeCloseTo(s.strapFree, 6);
      }
    }
  });
  it('どんな (θ, t) でもフラップは左右ページの間にあり、θ→0 で必ず閉じる', () => {
    for (const t of THETAS) {
      for (let k = 0; k <= 10; k++) {
        const s = solvePullFlip(at(t), p, k / 10);
        expect(s.chi).toBeGreaterThanOrEqual(0);
        expect(s.chi).toBeLessThanOrEqual(t * DEG + 1e-12);
        expect(s.folds.before.angle + s.folds.after.angle).toBeCloseTo(t * DEG, 9);
      }
    }
  });
  it('q ≠ r でも余弦定理どおり', () => {
    const w = { q: 18, r: 30 };
    for (const slide of [0, 9, 18, 27, 36]) {
      const chi = flapAngleFromPull(w, slide);
      expect(Math.sqrt(w.q ** 2 + w.r ** 2 - 2 * w.q * w.r * Math.cos(chi))).toBeCloseTo(w.q + w.r - slide, 6);
    }
  });
});

describe('電車', () => {
  const p: VFoldParams = { alphaA: 76 * DEG, alphaB: 76 * DEG, betaA: 88 * DEG, betaB: 88 * DEG, dir: 1 };
  it('折り目をまたいでも、本を畳んでも台車間隔が一定', () => {
    for (const t of [0, 10, 65, 120, 177, 180]) {
      const v = solveVFold(at(t), 90, p);
      for (let s = -60; s <= 90; s += 5) {
        const r = rearBogie(v, s, 30, 50);
        expect(dist(railPoint(v, s, 50), railPoint(v, r, 50))).toBeCloseTo(30, 6);
        const [f] = solveTrain(v, s, 50, [{ base: 30, gap: 4 }]);
        expect(dot(f!.x, f!.y)).toBeCloseTo(0, 9);
      }
    }
  });
});

describe('任意の姿勢の谷折り', () => {
  it('傾いた土台の上でも同じ機構が成立する（座標系に依存しない）', () => {
    const k: V3 = [0.6, 0.8, 0];
    const b: V3 = [0.8, -0.6, 0];
    const f = makeFold([12, -7, 30], k, b, 100 * DEG);
    const s = solveVFold(f, 15, { alphaA: 70 * DEG, alphaB: 70 * DEG, betaA: 90 * DEG, betaB: 90 * DEG, dir: 1 });
    expect(dot(s.crease, s.glueA)).toBeCloseTo(0, 9);
    expect(dot(s.crease, s.glueB)).toBeCloseTo(0, 9);
  });
});
