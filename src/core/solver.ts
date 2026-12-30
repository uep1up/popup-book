/** 見開き1つぶんの機構を親から順に解き、全パネルの剛体姿勢を返す。 */
import { type Fold, hostA } from './fold.ts';
import { solveParallel, solvePlatform } from './parallel.ts';
import { type PullFlipSolution, solvePullFlip } from './pullflip.ts';
import { solveTrain } from './rail.ts';
import type { MechanismSpec, SpreadSpec, VFoldSpec } from './types.ts';
import { DEG, type Frame, type V3, clamp, cross, dot, frame, lin, norm, sub, toWorld } from './vec.ts';
import { type VFoldParams, type VFoldSolution, solveVFold } from './vfold.ts';

export interface SpreadState {
  /** プルタブ 0–1 */
  pull: number;
  /** 電車 0–1（TrainSpec.from → to） */
  train: number;
}

/** 豆電球の半径 [mm] */
export const BULB_RADIUS = 1.15;
/** 球が紙に触れない高さ [mm]: 半径 + 紙の厚みの半分 + わずかな余裕 */
const BULB_CLEAR = BULB_RADIUS + 0.2;

export interface SolvedSpread {
  /** 豆電球。p=球の中心, foot=腕の付け根（パネル裏の蝶番）。|p−foot| は常に一定。open=支えている谷の開き具合 0–1 */
  /** shown=false は、腕が倒れて球が紙に触れる角度。畳まれた谷の中なので描かない */
  bulbs: { p: V3; foot: V3; open: number; shown: boolean }[];
  folds: Map<string, Fold>;
  /** '<機構id>.<パネル名>' → 姿勢。'page.A' / 'page.B' と 'train.<n>' も含む */
  frames: Map<string, Frame>;
  pull: PullFlipSolution | null;
  /** 開き切れずに突っ張った機構の id */
  locked: string[];
}

const pair = (v: number | [number, number]): [number, number] => (typeof v === 'number' ? [v, v] : v);

export const vfoldParams = (m: VFoldSpec): VFoldParams => {
  const [aA, aB] = pair(m.alpha);
  const [bA, bB] = pair(m.beta);
  return { alphaA: aA * DEG, alphaB: aB * DEG, betaA: bA * DEG, betaB: bB * DEG, dir: m.dir };
};

/**
 * 折り目をまたいだ車両があると本は閉じられない。そこで、見開きが 150°→105° と閉じる間に
 * 近い側の端（全車両が片方のパネルに乗る位置）まで走り切る。
 */
export function trainPosition(u: number, angle: number): number {
  const x = clamp((angle / DEG - 105) / 45, 0, 1);
  const run = x * x * (3 - 2 * x);
  const park = u < 0.5 ? 0 : 1;
  return park + (u - park) * run;
}

export function solveSpread(spread: SpreadSpec, gutter: Fold, state: SpreadState): SolvedSpread {
  const folds = new Map<string, Fold>([['gutter', gutter]]);
  const frames = new Map<string, Frame>();
  const vfolds = new Map<string, VFoldSolution>();
  const locked: string[] = [];
  let pull: PullFlipSolution | null = null;

  frames.set('page.B', frame(gutter.o, gutter.b, gutter.k));
  frames.set('page.A', frame(gutter.o, lin([0, 0, 0], [-1, hostA(gutter)]), gutter.k));

  const put = (id: string, ps: Record<string, Frame>, fs: Record<string, Fold> = {}): void => {
    for (const [k, v] of Object.entries(ps)) frames.set(`${id}.${k}`, v);
    for (const [k, v] of Object.entries(fs)) folds.set(`${id}.${k}`, v);
  };
  const foldOf = (m: MechanismSpec): Fold => {
    const f = folds.get(m.on);
    if (!f) throw new Error(`${m.id}: 谷折り '${m.on}' が見つかりません（親機構を先に並べてください）`);
    return f;
  };
  /** 土台の2面。糊しろを貼るための座標系（x は右、y は奥） */
  const hosts = (f: Fold): Record<string, Frame> => ({
    hostB: frame(f.o, f.b, f.k),
    hostA: frame(f.o, lin([0, 0, 0], [-1, hostA(f)]), f.k),
  });

  for (const m of spread.mechanisms) {
    switch (m.type) {
      case 'parallel': {
        const f = foldOf(m);
        const s = solveParallel(f, m.y, m);
        put(m.id, { ...s.panels, ...hosts(f) }, { ...s.folds });
        if (s.locked) locked.push(m.id);
        break;
      }
      case 'platform': {
        const f = foldOf(m);
        const s = solvePlatform(f, m.y, m);
        // 子の機構が見開き共通の y 座標を使えるよう、谷折りの原点は親と同じ y=0 に戻す
        const back = (g: Fold): Fold => ({ ...g, o: lin(g.o, [-m.y, g.k]) });
        put(m.id, { ...s.panels, ...hosts(f) }, { top: back(s.folds.top), outerA: back(s.folds.outerA), outerB: back(s.folds.outerB) });
        break;
      }
      case 'vfold': {
        const f = foldOf(m);
        const s = solveVFold(f, m.y, vfoldParams(m));
        vfolds.set(m.id, s);
        // Ag / Bg: 同じ剛体を「糊付け線が水平」の座標で見たもの（x=糊付け線に沿って右, y=上）。
        // 段の外側の谷に付ける翼のように、折り目より底辺を基準に描きたい絵で使う。
        const byGlue = (g: V3, sign: 1 | -1): Frame => {
          const x = lin([0, 0, 0], [sign, g]);
          return frame(s.apex, x, norm(lin(s.crease, [-dot(s.crease, g), g])));
        };
        put(m.id, { ...s.panels, Ag: byGlue(s.glueA, -1), Bg: byGlue(s.glueB, 1), ...hosts(f) });
        if (s.locked) locked.push(m.id);
        break;
      }
      case 'pullflip': {
        const f = foldOf(m);
        const s = solvePullFlip(f, { ...m, gap: m.gapDeg * DEG }, state.pull);
        pull = s;
        put(m.id, { ...s.panels, ...hosts(f) }, { ...s.folds });
        break;
      }
      case 'strut': {
        const p = vfolds.get(m.front);
        const q = vfolds.get(m.back);
        if (!p || !q) throw new Error(`${m.id}: strut の front/back は先に定義したV折りの id にしてください`);
        const step = sub(q.apex, p.apex);
        // 糊付け線 g と奥行き k が張る面。どちらもページ内の固定方向なので形は不変
        const mk = (g: V3): Frame => {
          const y = norm(step);
          const x = norm(cross(cross(y, g), y));
          return frame(lin(p.apex, [m.h, p.crease]), x, y);
        };
        put(m.id, { A: mk(lin([0, 0, 0], [-1, p.glueA])), B: mk(p.glueB) });
        break;
      }
    }
  }

  if (spread.train) {
    const t = spread.train;
    const v = vfolds.get(t.on);
    if (!v) throw new Error(`train: V折り '${t.on}' が見つかりません`);
    solveTrain(v, t.from + (t.to - t.from) * trainPosition(state.train, gutter.angle), t.y, t.cars).forEach((f, i) => frames.set(`train.${i}`, f));
  }
  // 豆電球は紙の裏に付けた小さな平行折りの腕で支えてあり、谷が閉じるにつれて sin(θ/2) で紙に寄る
  const bulbs = (spread.bulbs ?? []).map((b) => {
    const host = spread.mechanisms.find((m) => m.id === b.panel.split('.')[0]);
    const f = folds.get(host?.on ?? 'gutter') ?? gutter;
    // 腕は長さ |z| の剛体。パネル裏の蝶番 (x, y) で、折り目の開き角の半分だけ起き上がる
    const open = Math.sin(Math.min(f.angle, Math.PI) / 2);
    const lean = Math.cos(Math.min(f.angle, Math.PI) / 2) * Math.abs(b.pos[2]);
    const fr = frames.get(b.panel)!;
    return { p: toWorld(fr, [b.pos[0], b.pos[1] - lean, b.pos[2] * open]), foot: toWorld(fr, [b.pos[0], b.pos[1], 0]), open, shown: Math.abs(b.pos[2]) * open >= BULB_CLEAR };
  });
  return { folds, frames, pull, locked, bulbs };
}
