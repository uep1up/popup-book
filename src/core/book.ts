/**
 * 本全体の姿勢。
 *
 * のど（全ページ共通の軸）は机から表紙1枚ぶんの高さに固定する。台紙と「閉じた見開き」は
 * それぞれ薄いくさび角を占めるので、閉じた本は小口側が少し厚い、実物の仕掛け絵本の形になる。
 *
 *   葉 0 = 前表紙, 1..n-1 = 台紙, n = 後ろ表紙。見開き j (0始まり) は葉 j と葉 j+1 の間。
 */
import { type Fold, gutterFold } from './fold.ts';
import type { BookSpec, SpreadSpec } from './types.ts';
import { DEG, clamp, type V3 } from './vec.ts';

export interface BookState {
  /** 葉 i (0..n-1) のめくり量。0=右に寝ている, 1=左に寝ている。必ず turn[i] ≥ turn[i+1] */
  turn: number[];
}

export interface LeafPose {
  /** 右向き水平を 0 とした、下面・上面の角度 [rad]（右に寝ているとき upper が見える） */
  lower: number;
  upper: number;
}

export interface BookPose {
  origin: V3;
  leaves: LeafPose[];
  /** 見開き j の のど（谷折り） */
  gutters: Fold[];
}

/** 見開き j が閉じたときに占めるくさび角 [rad] */
export const spreadGap = (book: BookSpec, s: Pick<SpreadSpec, 'gapDeg'>): number => (s.gapDeg ?? book.gapDeg) * DEG;

export function solveBook(book: BookSpec, spreads: readonly Pick<SpreadSpec, 'gapDeg'>[], state: BookState): BookPose {
  const n = spreads.length;
  const gaps = spreads.map((s) => spreadGap(book, s));
  const sum = (from: number, to: number): number => gaps.slice(from, to).reduce((a, b) => a + b, 0);
  const w = book.leafDeg * DEG;
  const origin: V3 = [0, 0, book.boardThickness];
  const leaves: LeafPose[] = [];
  for (let i = 0; i <= n; i++) {
    const isCover = i === 0 || i === n;
    const wedge = isCover ? 0 : w;
    const t = i === n ? 0 : clamp(state.turn[i] ?? 0, 0, 1);
    // 右に寝たとき: 自分より下に (n−i) 個の閉じた見開きと (n−1−i) 枚の台紙
    const right = i === n ? 0 : sum(i, n) + Math.max(0, n - 1 - i) * w;
    // 左に寝たとき: 自分より下に i 個の閉じた見開きと (i−1) 枚の台紙
    const left = Math.PI - (sum(0, i) + Math.max(0, i - 1) * w);
    const lower = right + (left - wedge - right) * t;
    leaves.push({ lower, upper: lower + wedge });
  }
  const gutters: Fold[] = [];
  for (let j = 0; j < n; j++) {
    const rho = leaves[j + 1]!.upper;
    gutters.push(gutterFold(Math.max(0, leaves[j]!.lower - rho), rho, origin));
  }
  return { origin, leaves, gutters };
}

/** 見開き j を開き量 x (0–1) で開いた状態。左側の束は一体で動く */
export const openAt = (spreadCount: number, j: number, x: number): BookState => ({
  turn: Array.from({ length: spreadCount }, (_, i) => (i <= j ? x : 0)),
});
/** 見開き j → j+1 へページをめくる途中 */
export const turning = (spreadCount: number, j: number, t: number): BookState => ({
  turn: Array.from({ length: spreadCount }, (_, i) => (i <= j ? 1 : i === j + 1 ? t : 0)),
});
