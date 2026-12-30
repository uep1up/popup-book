/**
 * V折り（V-Fold）— 球面4節リンク
 *
 * 折り線上の頂点 O から、両ページに角 α で斜めの糊付け線 fA, fB を引く。2枚のパネルは
 * 中央の折り目 c を共有し、c は糊付け線と常に角 β をなす。よって c は
 *     「fA まわり・半頂角 βA の円錐」と「fB まわり・半頂角 βB の円錐」の交線
 * であり、O を中心とする単位球面上の四角形リンクとして一意に決まる。
 *
 *   平坦に畳める条件:  αA + βA = αB + βB
 *   180°まで開く条件:  |cosβ| ≤ cosα        （対称形）
 *
 * 対称形（αA=αB, βA=βB）では c が二等分面に乗るので閉形式になる:
 *   c = cosγ·k + sinγ·m
 *   s·cosα·cosγ + sinα·cos(θ/2)·sinγ = cosβ
 *   γ = δ ± acos(cosβ / R),  R = √(cos²α + sin²α·cos²(θ/2)),  δ = atan2(sinα·cos(θ/2), s·cosα)
 *
 * dir=+1: 糊付け線は奥へ逃げ、頂点が手前を向く。閉じると手前（−k）に倒れる。
 * dir=−1: 糊付け線が手前に開き、閉じると奥（+k）に倒れる。
 */
import { type Fold, alongCrease, bisector, dirAt, hostA } from './fold.ts';
import { type Frame, type V3, clamp, cross, dot, frame, lin, neg } from './vec.ts';

export interface VFoldParams {
  /** 折り線と糊付け線の角 [rad] */
  alphaA: number;
  alphaB: number;
  /** 糊付け線と中央の折り目の角 [rad] */
  betaA: number;
  betaB: number;
  dir: 1 | -1;
}

export interface VFoldSolution {
  /**
   * A: hostA 側（左）, B: hostB 側（右）。1枚の絵を左右で共有する「正面座標」:
   * x=0 が中央の折り目、右が +x、折り目に沿って上が +y。左パネルは x ≤ 0 の部分を使う。
   */
  panels: { A: Frame; B: Frame };
  crease: V3;
  apex: V3;
  /** 糊付け線の向き（単位ベクトル） */
  glueA: V3;
  glueB: V3;
  locked: boolean;
}

/** 単位ベクトル fA, fB を軸とする2つの円錐の交線のうち up 側を返す */
export function intersectCones(fA: V3, betaA: number, fB: V3, betaB: number, up: V3): { c: V3; locked: boolean } {
  const g = dot(fA, fB);
  const cA = Math.cos(betaA);
  const cB = Math.cos(betaB);
  const w = 1 - g * g;
  const x = (cA - g * cB) / w;
  const y = (cB - g * cA) / w;
  const axis = cross(fA, fB);
  const z2 = (1 - x * x - y * y - 2 * x * y * g) / w;
  const z = Math.sqrt(Math.max(0, z2)) * (dot(axis, up) >= 0 ? 1 : -1);
  return { c: lin([0, 0, 0], [x, fA], [y, fB], [z, axis]), locked: z2 < -1e-9 };
}

export function solveVFold(f: Fold, y: number, p: VFoldParams): VFoldSolution {
  const O = alongCrease(f, y);
  const a = hostA(f);
  const glue = (alpha: number, side: V3): V3 => lin([0, 0, 0], [p.dir * Math.cos(alpha), f.k], [Math.sin(alpha), side]);
  const glueA = glue(p.alphaA, a);
  const glueB = glue(p.alphaB, f.b);

  let c: V3;
  let locked = false;
  const symmetric = p.alphaA === p.alphaB && p.betaA === p.betaB;
  if (symmetric) {
    const P = p.dir * Math.cos(p.alphaA);
    const Q = Math.sin(p.alphaA) * Math.cos(f.angle / 2);
    const r = Math.cos(p.betaA) / Math.hypot(P, Q);
    locked = Math.abs(r) > 1 + 1e-12;
    const gamma = Math.atan2(Q, P) + p.dir * Math.acos(clamp(r, -1, 1));
    c = lin([0, 0, 0], [Math.cos(gamma), f.k], [Math.sin(gamma), bisector(f)]);
  } else if (f.angle < 1e-7) {
    // 完全に閉じた極限: 折り目はページ面内で折り線から α+β の向き
    const g = p.alphaB + p.betaB;
    c = lin([0, 0, 0], [p.dir * Math.cos(g), f.k], [Math.sin(g), f.b]);
  } else {
    ({ c, locked } = intersectCones(glueA, p.betaA, glueB, p.betaB, dirAt(f, f.angle / 2)));
  }

  // 正面座標の x 軸: パネル面内で c に垂直、糊付け線側
  const xAxis = (g: V3, beta: number): V3 => lin([0, 0, 0], [1 / Math.sin(beta), g], [-Math.cos(beta) / Math.sin(beta), c]);
  return {
    panels: { A: frame(O, neg(xAxis(glueA, p.betaA)), c), B: frame(O, xAxis(glueB, p.betaB), c) },
    crease: c,
    apex: O,
    glueA,
    glueB,
    locked,
  };
}

/** 閉じたとき、正面座標の点 (x ≥ 0, y) がページ上のどこに来るか → [のどからの距離, 折り線方向の位置] */
export function vfoldClosedPoint(p: VFoldParams, y0: number, side: 'A' | 'B', q: readonly [number, number]): [number, number] {
  const [alpha, beta] = side === 'A' ? [p.alphaA, p.betaA] : [p.alphaB, p.betaB];
  const g = alpha + beta; // 折り目の向き（折り線から測る）
  // 正面座標 x 軸は折り目から糊付け線側へ −90° 回した向き
  const gx = g - Math.PI / 2;
  const s = p.dir;
  const ax = Math.abs(q[0]);
  return [q[1] * Math.sin(g) + ax * Math.sin(gx), y0 + s * (q[1] * Math.cos(g) + ax * Math.cos(gx))];
}

/** 開き角 restAngle のとき折り目がページに対して垂直に立つ β を求める（全開時に真っ直ぐ立たせる設計用） */
export const betaForUpright = (alpha: number, restAngle: number): number =>
  Math.acos(Math.sin(alpha) * Math.cos(restAngle / 2));
