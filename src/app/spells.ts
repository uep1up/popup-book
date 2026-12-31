/** 演出つきの本の進行役。本の動きを見て、いつ何が起きたか（Cue）を記録する。絵は view/fx が時刻から描く */
import type { V3 } from '../core/index.ts';
import type { Faces } from '../view/bookView.ts';
import { CUE_SECONDS, type Cue, type CueKind } from '../view/fx/cues.ts';

/** 演出つきの本の進行役 */
export interface Caster {
  readonly cues: readonly Cue[];
  /** id: 主に見えている見開き, open: その開き具合 0–1, pull: タブの引き具合 */
  update(time: number, id: string, open: number, pull: number): void;
  /** 立っている紙を押した。frame: '<機構>.<面>', x: その面の中での横の位置 [mm] */
  cast(time: number, pos: V3, frame: string, x: number): void;
  /** いま出す案内。無ければ空 */
  hint(time: number): string;
  /** 差し替えの紙の顔ぶれ */
  faces?(time: number): Faces;
  /** 帯に添える記録 */
  readonly tally?: string;
  /** タブの文言 [引く前, 引いたあと] */
  readonly words?: readonly [string, string];
  /** 引いたあとのタブを押すと、戻して、続けてもう1度引く */
  readonly again?: boolean;
  /** 押して引くときの長さ [s] */
  readonly pullSeconds?: number;
}

export class Spells implements Caster {
  cues: Cue[] = [];
  private opened = '';
  private torn = false;
  private shots = 0;

  /** 自動の演出が終わっていて、まだ1度も魔法をかけていなければ、案内を出す */
  hint(time: number): string {
    return this.shots === 0 && !!this.opened && this.cues.every((c) => time - c.at > CUE_SECONDS[c.kind]) ? '立っている紙を押すと、魔法が出ます' : '';
  }

  update(time: number, id: string, open: number, pull: number): void {
    this.cues = this.cues.filter((c) => c.kind !== 'cast' || time - c.at < CUE_SECONDS.cast);
    if (open < 0.5 || (this.opened && this.opened !== id)) this.opened = '';
    if (open > 0.97 && !this.opened) {
      this.opened = id;
      if (id === 'summon') this.start('summon', time);
      if (id === 'dragon') this.start('battle', time);
    }
    if (pull < 0.5 && this.torn) { this.torn = false; this.cues = this.cues.filter((c) => c.kind !== 'unseal'); }
    if (pull > 0.93 && !this.torn && id === 'seal') { this.torn = true; this.start('unseal', time); }
  }
  private start(kind: CueKind, at: number): void {
    this.cues = [...this.cues.filter((c) => c.kind !== kind), { kind, at }];
  }
  /** 紙の上の点に魔法をかける */
  cast(time: number, pos: V3): void {
    this.cues = [...this.cues.filter((c) => c.kind !== 'cast').concat(this.cues.filter((c) => c.kind === 'cast').slice(-2)), { kind: 'cast', at: time, pos, n: this.shots++ }];
  }
}
