/** 「星呼びの書」の時刻表。だれが来るかと時刻から、何がいつ見えるかを決める。画面・撮影・検査が同じものを使う */
import { type Rarity, type UnitId, unitOf } from '../../scenes/gacha/roster.ts';
import type { Faces } from '../bookView.ts';
import type { Cue } from './cues.ts';

const ramp = (t: number, a: number, b: number): number => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

export const starOf = (id: UnitId): Rarity => unitOf(id).star;

/** 落ちた星がほどけて、だれだか分かるまで [s]。★5 は星座が結ばれるのを待つ */
export const REVEAL: Record<Rarity, number> = { 3: 0.5, 4: 0.95, 5: 1.7 };

/**
 * 引いている途中の、星の色。青から始まり、途中で格が上がることがある。落ちるときの色は、必ず本当の★と同じ。
 * at は [その色になる引き具合, ★]
 */
export function omen(star: Rarity, n: number): readonly (readonly [number, Rarity])[] {
  if (star === 3) return [[0, 3]];
  if (star === 4) return n % 3 ? [[0, 3], [0.46, 4]] : [[0, 4]];
  return ([[[0, 3], [0.4, 4], [0.68, 5]], [[0, 3], [0.6, 5]], [[0, 4], [0.56, 5]]] as const)[n % 3]!;
}

/** 十の星: 降り始め・1つごとの間・落ちるまで */
export const FALL = { from: 0.45, step: 0.13, time: 0.6 } as const;
/** ★5 の札をめくる前の、ひと呼吸 [s] */
export const HUSH = 1.25;
/** 札ごとの、めくれる時刻 [s]。★5 は最後にとっておく */
export function flips(got: readonly UnitId[]): number[] {
  const out: number[] = [];
  let t = FALL.from + FALL.step * got.length + FALL.time + 0.35;
  got.forEach((id, i) => { if (starOf(id) < 5) { out[i] = t; t += starOf(id) === 4 ? 0.34 : 0.2; } });
  got.forEach((id, i) => { if (starOf(id) === 5) { t += HUSH; out[i] = t; t += 0.55; } });
  return out;
}
/** 全部めくれて、落ち着くまで [s] */
export const showerSeconds = (got: readonly UnitId[]): number => Math.max(...flips(got)) + 1.4;

/** 引き直したとき、前の札を裏返す時刻 [s] */
const RESET = 0.14;
/** 札を光で包み隠す量 0–1。絵が替わる瞬間は、必ず包まれている。turn: めくれる時刻, redraw: 前の札があるか */
export const wrap = (t: number, turn: number, redraw: boolean): number => {
  const cover = (a: number, b: number, c: number, d: number): number => ramp(t, a, b) * (1 - ramp(t, c, d));
  return Math.max(cover(turn - 0.18, turn - 0.03, turn + 0.05, turn + 0.42), redraw ? cover(0, RESET - 0.04, RESET + 0.04, RESET + 0.26) : 0);
};

const last = (cues: readonly Cue[], kind: Cue['kind'], time: number): Cue | undefined => cues.filter((c) => c.kind === kind && c.at <= time).at(-1);

/** いま表に出ている人と札 */
export function facesAt(time: number, cues: readonly Cue[]): Faces {
  const wish = last(cues, 'wish', time), land = last(cues, 'land', time), rain = last(cues, 'shower', time), who = wish?.got?.[0];
  const done = land && wish && land.at >= wish.at ? ramp(time - land.at, REVEAL[starOf(who!)] - 0.04, REVEAL[starOf(who!)] + 0.2) : 0;
  const at = rain?.got && flips(rain.got);
  return {
    ...(who ? { variant: who } : {}),
    // だれだか分かるまでは影絵にしておく
    shade: 1 - done,
    cards: Array.from({ length: 10 }, (_, i) => {
      const id = rain && (time - rain.at < RESET ? rain.was?.[i] : time - rain.at >= at![i]! ? rain.got![i] : undefined);
      return id ? `card_${id}` : 'card_back';
    }),
  };
}
