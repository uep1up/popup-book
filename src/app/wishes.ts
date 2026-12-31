/** 「星呼びの書」の進行役。だれが来るかを決め、図鑑につけ、いつ何が起きたか（Cue）を記録する */
import type { V3 } from '../core/index.ts';
import { PITY, RATES, ROSTER, type UnitId, whoAt } from '../scenes/gacha/roster.ts';
import type { Faces } from '../view/bookView.ts';
import { CUE_SECONDS, type Cue, type CueKind } from '../view/fx/cues.ts';
import { REVEAL, facesAt, showerSeconds, starOf } from '../view/fx/stars.ts';
import type { Caster } from './spells.ts';

/** 1回ぶんの抽選。dry: ★5 が出ていない回数。見開き1の立て札（RATES・PITY）のとおりに引く */
export function draw(dry: number, random: () => number = Math.random): UnitId {
  const r = random() * 100, star = dry >= PITY - 1 || r < RATES[5] ? 5 : r < RATES[5] + RATES[4] ? 4 : 3, pool = ROSTER.filter((u) => u.star === star);
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!.id;
}

/** これまでの記録 */
export interface Diary { count: number; dry: number; met: Partial<Record<UnitId, number>> }
const KEY = 'popup-book.stars';
/** 保存できない環境（プライベートウィンドウなど）では、開いている間だけ覚えておく */
export const browserDiary = {
  read(): Diary {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? '') as Diary, n = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
      return { count: n(d.count), dry: Math.min(n(d.dry), PITY - 1), met: Object.fromEntries(ROSTER.flatMap((u) => (n(d.met?.[u.id]) ? [[u.id, n(d.met[u.id])]] : []))) };
    } catch {
      return { count: 0, dry: 0, met: {} };
    }
  },
  write(d: Diary): void {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 覚えておけないだけで、遊べる */ }
  },
};

export class Wishes implements Caster {
  cues: Cue[] = [];
  readonly words = ['呼ぶ →', 'もう1回'] as const;
  readonly again = true;
  readonly pullSeconds = 2.9;
  /** 帯に出す記録。結果が見えるまでは、書きかえない */
  tally = '';
  private readonly diary: Diary;
  private opened = '';
  private landed = false;
  private shots = 0;
  private n = 0;
  private readonly known = new Set<string>();

  constructor(private readonly store: { read(): Diary; write(d: Diary): void } = browserDiary, private readonly random: () => number = Math.random) {
    this.diary = store.read();
    this.note();
  }

  private note(): void {
    const { count, dry, met } = this.diary;
    this.tally = count ? `図鑑 ${Object.keys(met).length}/${ROSTER.length}　${count}回　★5まで あと${PITY - dry}回以内` : `図鑑 0/${ROSTER.length}　まだ 呼んでいません`;
  }
  private newest(kind: CueKind): Cue | undefined {
    return this.cues.filter((c) => c.kind === kind).at(-1);
  }
  private put(c: Cue): void {
    this.cues = [...this.cues.filter((x) => x.kind !== c.kind), c];
  }
  /** 図鑑につける。初めて会ったかどうかを返す */
  private meet(got: readonly UnitId[]): boolean[] {
    const { diary } = this, fresh = got.map((id) => {
      diary.count++;
      diary.dry = starOf(id) === 5 ? 0 : diary.dry + 1;
      return (diary.met[id] = (diary.met[id] ?? 0) + 1) === 1;
    });
    this.store.write(diary);
    return fresh;
  }

  update(time: number, id: string, open: number, pull: number): void {
    this.cues = this.cues.filter((c) => c.kind !== 'cast' || time - c.at < CUE_SECONDS.cast);
    if (open < 0.5 || (this.opened && this.opened !== id)) this.opened = '';
    if (open > 0.97 && !this.opened) {
      this.opened = id;
      if (id === 'vista') this.put({ kind: 'greet', at: time });
      if (id === 'shower') this.rain(time);
    }
    // タブを引き始めたときに、だれが来るかを決める。途中で戻しても、引き直しにはならない
    if (this.landed && pull <= 0.02) { this.landed = false; this.cues = this.cues.filter((c) => c.kind !== 'wish' && c.kind !== 'land'); }
    if (id === 'wish' && !this.landed && pull > 0 && !this.newest('wish')) this.put({ kind: 'wish', at: time, n: this.n++, got: [draw(this.diary.dry, this.random)] });
    const wish = this.newest('wish');
    if (id === 'wish' && wish && !this.landed && pull > 0.93) { this.landed = true; this.put({ kind: 'land', at: time, got: wish.got!, fresh: this.meet(wish.got!) }); }
    if (!this.busy(time)) this.note();
  }
  /** 結果がまだ見えていない */
  private busy(time: number): boolean {
    const land = this.newest('land'), rain = this.newest('shower');
    return (!!land && time - land.at < REVEAL[starOf(land.got![0]!)] + 0.3) || (!!rain && time - rain.at < showerSeconds(rain.got!) - 1);
  }
  private rain(time: number): void {
    const was = this.newest('shower')?.got, got: UnitId[] = [];
    for (let dry = this.diary.dry, i = 0; i < 10; i++) { const id = draw(dry, this.random); dry = starOf(id) === 5 ? 0 : dry + 1; got.push(id); }
    this.put({ kind: 'shower', at: time, n: this.n++, got, fresh: this.meet(got), ...(was ? { was } : {}) });
  }

  /** 札を押すと、もう十の星（降っている途中なら、結果まで飛ばす）。ほかの紙は、そこにいる人がしゃべる */
  cast(time: number, pos: V3, frame: string, x: number): void {
    const [mech = ''] = frame.split('.'), rain = this.newest('shower');
    if (this.opened === 'shower' && mech !== 'crowd') {
      this.known.add('rain');
      if (rain && time - rain.at < showerSeconds(rain.got!) - 1.2) this.put({ ...rain, at: time - showerSeconds(rain.got!) + 1.2 });
      else this.rain(time);
      return;
    }
    if (this.opened === 'wish' && this.landed && this.busy(time)) return; // まだ影絵のうちは、しゃべらない
    this.known.add('talk');
    this.cues = [...this.cues.filter((c) => c.kind !== 'cast'), { kind: 'cast', at: time, pos, n: this.shots++, who: whoAt(mech, x) }];
  }

  faces(time: number): Faces {
    return facesAt(time, this.cues);
  }

  hint(time: number): string {
    const greet = this.newest('greet'), land = this.newest('land');
    if (this.opened === 'vista') return greet && time - greet.at > CUE_SECONDS.greet && !this.known.has('talk') ? '立っている紙を押すと、しゃべります' : '';
    if (this.opened === 'wish') return land ? (time - land.at > 5 && this.diary.count < 4 ? '「もう1回」で、また呼べます' : '') : this.newest('wish') ? '' : '「呼ぶ」を右へ引くと、星が降ります';
    if (this.opened === 'shower') return !this.busy(time) && !this.known.has('rain') ? '札を押すと、もう十の星' : '';
    return '';
  }
}
