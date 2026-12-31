/** 演出のきっかけ。時刻と一緒に渡せば、いつの絵でも同じものが描ける */
import type { V3 } from '../../core/vec.ts';
import type { UnitId } from '../../scenes/gacha/roster.ts';

/**
 * 魔導書: summon・unseal・battle（各見開きの見せ場）。星呼びの書: greet（見開き1を開いた）・wish（タブを引き始め、だれが来るか決まった）・
 * land（引き切って、星が落ちた）・shower（十の星）。cast はどちらの本でも、紙を押したとき
 */
export type CueKind = 'summon' | 'unseal' | 'battle' | 'cast' | 'greet' | 'wish' | 'land' | 'shower';
export interface Cue {
  kind: CueKind;
  /** 起きた時刻 [s] */
  at: number;
  /** cast: 押した場所。n は通し番号（wish・shower では、演出の変化のつけ方に使う） */
  pos?: V3;
  n?: number;
  /** wish・land・shower: 来る人と、初めて会うかどうか */
  got?: readonly UnitId[];
  fresh?: readonly boolean[];
  /** shower: 直前まで表を向いていた札 */
  was?: readonly UnitId[];
  /** cast: そこにいる人 */
  who?: UnitId | null;
}
/** それぞれの長さ [s]。cast 以外は、過ぎたあとも余韻が続く。wish はタブの引き具合で進む。shower は出たものによる（stars.ts） */
export const CUE_SECONDS: Record<CueKind, number> = { summon: 5.6, unseal: 6, battle: 11.4, cast: 2, greet: 4, wish: 0, land: 6, shower: 12 };
export interface FxInput {
  time: number;
  cues: readonly Cue[];
  /** 閉じた表紙の光の強さ 0〜1。省略すると 1。撮影では両端で 0 にして、ループのつなぎ目を消す */
  cover?: number;
}
