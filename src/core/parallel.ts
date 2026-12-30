/**
 * 平行折り（Parallel / Step Fold）— 平面4節リンク
 *
 * 折り線から a, b の位置に糊付けした2枚のパネル（長さ c, d）が稜線 R で出会う。
 *
 *   平坦に畳める条件:  a + c = b + d          （閉じると R は折り線から a+c の位置で重なる）
 *   180°まで開く条件:  c·d ≥ a·b              （三角不等式 c+d ≥ a+b と同値）
 *   はみ出さない条件:  a + c ≤ pageWidth
 *
 * 円の交点をそのまま解くと θ→0 で 0/0 になるため、a+c=b+d を使って桁落ちしない形に整理する:
 *   D² = |PB−PA|² = (a−b)² + 4ab·sin²(θ/2)
 *   h  = 2·sin(θ/2)·√( ab·(cd − ab·sin²(θ/2)) ) / D      … PA–PB を底辺とする R の高さ
 *
 * c=b, d=a なら平行四辺形（Step Fold）になり R = a·eA + b·eB。
 */
import { type Fold, alongCrease, dirAt, hostA, makeFold } from './fold.ts';
import { type Frame, type V2, type V3, frame, lin, mul, neg } from './vec.ts';

export interface ParallelParams {
  /** 折り線から hostA の糊付け線までの距離 */
  a: number;
  b: number;
  /** hostA 側パネルの長さ（糊付け線→稜線） */
  c: number;
  d: number;
}

export interface Parallel2D {
  PA: V2;
  PB: V2;
  R: V2;
  /** 180°まで開き切れず途中で突っ張ったら true */
  locked: boolean;
}

/** 折り線に垂直な断面で解く。座標は (b方向, n方向)。 */
export function solveParallel2D(p: ParallelParams, angle: number): Parallel2D {
  const { a, b, c, d } = p;
  const s = Math.sin(angle / 2);
  const PA: V2 = [a * Math.cos(angle), a * Math.sin(angle)];
  const PB: V2 = [b, 0];
  const D = Math.sqrt((a - b) ** 2 + 4 * a * b * s * s);

  // 対称（a=b）で完全に閉じた極限。PA と PB が重なり底辺の向きが消えるので二等分線をそのまま使う。
  if (D < 1e-9) return { PA, PB, R: [(a + c) * Math.cos(angle / 2), (a + c) * Math.sin(angle / 2)], locked: false };

  const rad = c * d - a * b * s * s;
  const h = (2 * s * Math.sqrt(a * b * Math.max(0, rad))) / D;
  const lambda = 0.5 + ((c - d) * (c + d)) / (2 * D * D);
  const u: V2 = [(PB[0] - PA[0]) / D, (PB[1] - PA[1]) / D];
  // u を +90° 回した向きが常に「のどから遠い側」になる
  const R: V2 = [PA[0] + lambda * D * u[0] - h * u[1], PA[1] + lambda * D * u[1] + h * u[0]];
  return { PA, PB, R, locked: rad < 0 };
}

/** 稜線の高さなど設計用: 開き角 angle での R の、のどからの距離 */
export const ridgeDistance = (p: ParallelParams, angle: number): number => Math.hypot(...solveParallel2D(p, angle).R);

export interface ParallelSolution {
  /** A: hostA 側パネル, B: hostB 側パネル。局所座標 x=折り線方向（外から見て右）, y=糊付け線→稜線 */
  panels: { A: Frame; B: Frame };
  folds: { outerA: Fold; outerB: Fold };
  ridge: V3;
  locked: boolean;
}

export function solveParallel(f: Fold, y: number, p: ParallelParams): ParallelSolution {
  const o = alongCrease(f, y);
  const { PA, PB, R, locked } = solveParallel2D(p, f.angle);
  const at = (q: V2): V3 => lin(o, [q[0], f.b], [q[1], f.n]);
  const unit = (p0: V2, l: number): V3 => lin([0, 0, 0], [(R[0] - p0[0]) / l, f.b], [(R[1] - p0[1]) / l, f.n]);
  const upA = unit(PA, p.c);
  const upB = unit(PB, p.d);
  const wPA = at(PA);
  const wPB = at(PB);
  return {
    panels: { A: frame(wPA, neg(f.k), upA), B: frame(wPB, f.k, upB) },
    folds: {
      // hostA の外側とパネルA の間にできる谷（右側の面がパネルA）
      outerA: makeFold(wPA, f.k, upA, angleBetween(upA, hostA(f))),
      outerB: makeFold(wPB, f.k, f.b, angleBetween(f.b, upB)),
    },
    ridge: at(R),
    locked,
  };
}

const angleBetween = (u: V3, v: V3): number => {
  const c = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  return Math.atan2(s, c);
};

/**
 * 浮き段（多段平行折り）— 中央の支柱を共有する2つの平行四辺形
 *
 *        topA        topB          支柱 O→T は長さ h・向きは二等分線 m。
 *      ┌──────T──────┐            左: O–(dA·a)–(dA·a + h·m)–T が平行四辺形
 *      │wallA │ wallB│            右: O–(dB·b)–(dB·b + h·m)–T が平行四辺形
 *   ───┴──────O──────┴───         → 壁は常に支柱と平行、天面は常にページと平行。
 *
 * 天面どうしのなす角は親と同じ θ のまま。つまり天面は「高さ h に浮いた、もう一冊の本」であり、
 * folds.top に同じ機構を重ねれば多段の塔になる。閉じると外端は h + d（= のどからの距離 + 高さ）。
 */
export interface PlatformParams {
  dA: number;
  dB: number;
  h: number;
}
export interface PlatformSolution {
  panels: { wallA: Frame; wallB: Frame; topA: Frame; topB: Frame; post: Frame };
  folds: { top: Fold; outerA: Fold; outerB: Fold };
}

export function solvePlatform(f: Fold, y: number, p: PlatformParams): PlatformSolution {
  const o = alongCrease(f, y);
  const a = hostA(f);
  const m = dirAt(f, f.angle / 2);
  const T = lin(o, [p.h, m]);
  const footA = lin(o, [p.dA, a]);
  const footB = lin(o, [p.dB, f.b]);
  return {
    panels: {
      wallA: frame(footA, neg(f.k), m),
      wallB: frame(footB, f.k, m),
      // 天面は左右とも「右=+x, 奥=+y」で、1枚の絵を左右で共有できるようにする
      topA: frame(T, mul(a, -1), f.k),
      topB: frame(T, f.b, f.k),
      post: frame(o, f.k, m),
    },
    folds: {
      top: { o: T, k: f.k, b: f.b, n: f.n, angle: f.angle },
      outerA: makeFold(footA, f.k, m, f.angle / 2),
      outerB: makeFold(footB, f.k, f.b, f.angle / 2),
    },
  };
}
