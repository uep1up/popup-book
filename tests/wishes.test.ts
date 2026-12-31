/** 「星呼びの書」の抽選と記録。立て札に書いてある割合・約束のとおりか、結果が見える前にもれないか */
import { describe, expect, it } from 'vitest';
import { type Diary, Wishes, draw } from '../src/app/wishes.ts';
import { PITY, RATES, ROSTER, type UnitId, whoAt } from '../src/scenes/gacha/roster.ts';
import type { Cue } from '../src/view/fx/cues.ts';
import { REVEAL, facesAt, flips, omen, showerSeconds, starOf, wrap } from '../src/view/fx/stars.ts';

/** 決まった乱数 */
const dice = (seed: number) => (): number => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const memory = (d: Diary = { count: 0, dry: 0, met: {} }): { read(): Diary; write(x: Diary): void; now: Diary } => ({ now: d, read() { return structuredClone(this.now); }, write(x) { this.now = structuredClone(x); } });

describe('抽選', () => {
  it('立て札の割合どおりに出る（★の中では等しく）', () => {
    const r = dice(20261231), N = 200_000, n: Partial<Record<UnitId, number>> = {};
    for (let i = 0; i < N; i++) { const id = draw(0, r); n[id] = (n[id] ?? 0) + 1; }
    expect(RATES[5] + RATES[4] + RATES[3]).toBe(100);
    for (const u of ROSTER) expect((n[u.id]! / N) * 100, u.name).toBeCloseTo(RATES[u.star] / ROSTER.filter((x) => x.star === u.star).length, 0);
  });
  it('10回目までに、必ず★5が出る', () => {
    const r = dice(7);
    let dry = 0, worst = 0;
    for (let i = 0; i < 50_000; i++) { const s = starOf(draw(dry, r)); dry = s === 5 ? 0 : dry + 1; worst = Math.max(worst, dry); }
    expect(worst).toBe(PITY - 1);
  });
});

describe('進行', () => {
  const open = (w: Wishes, id: string, t: number, pull = 0): void => w.update(t, id, 1, pull);
  it('引き始めに決まり、途中で戻しても引き直しにならない。引き切って、初めて数える', () => {
    const d = memory(), w = new Wishes(d, dice(3));
    open(w, 'wish', 0);
    expect(w.cues).toEqual([]);
    open(w, 'wish', 1, 0.1);
    const got = w.cues[0]!.got;
    for (const [t, p] of [[2, 0.6], [3, 0], [4, 0.3], [5, 0.9]] as const) open(w, 'wish', t, p);
    expect(w.cues.map((c) => [c.kind, c.got])).toEqual([['wish', got]]);
    expect(d.now.count).toBe(0);
    open(w, 'wish', 6, 0.95);
    expect(w.cues.at(-1)).toMatchObject({ kind: 'land', at: 6, got, fresh: [true] });
    expect(d.now).toMatchObject({ count: 1, met: { [got![0]!]: 1 } });
    open(w, 'wish', 7, 1);
    expect(d.now.count).toBe(1);
    // 戻してから引くと、次の1回
    for (const [t, p] of [[8, 0.5], [9, 0], [10, 0.2], [11, 1]] as const) open(w, 'wish', t, p);
    expect(d.now.count).toBe(2);
  });
  it('十の星には、必ず★5がいる。記録の「あと何回」は、単発と続けて数える', () => {
    for (let seed = 1; seed < 60; seed++) {
      const d = memory({ count: 6, dry: 6, met: { stone: 6 } }), w = new Wishes(d, dice(seed));
      open(w, 'shower', 1);
      const { got, fresh } = w.cues[0]!;
      expect(got).toHaveLength(10);
      expect(got!.slice(0, 4).some((id) => starOf(id) === 5)).toBe(true); // 6回出ていないので、4枚目までに
      expect(got!.map((id, i) => got!.indexOf(id) === i && id !== 'stone')).toEqual(fresh);
      expect(d.now.count).toBe(16);
    }
  });
  it('札を押すと、降っている途中なら結果まで飛び、終わっていれば引き直す', () => {
    const d = memory(), w = new Wishes(d, dice(5));
    open(w, 'shower', 10);
    const got = w.cues[0]!.got!;
    w.cast(11, [0, 0, 0], 'upper.A', 0);
    expect(w.cues[0]!.got).toBe(got);
    expect(w.faces(11).cards).toEqual(got.map((id) => `card_${id}`));
    expect(d.now.count).toBe(10);
    w.cast(20, [0, 0, 0], 'lower.B', 0);
    expect(d.now.count).toBe(20);
    expect(w.cues[0]).toMatchObject({ kind: 'shower', at: 20, was: got });
    // 引き直した瞬間は前の札のまま。光に包まれてから裏返る
    expect(w.faces(20.05).cards).toEqual(got.map((id) => `card_${id}`));
    expect(new Set(w.faces(20.5).cards)).toEqual(new Set(['card_back']));
  });
  it('帯の記録は、だれだか分かるまで変わらない', () => {
    const w = new Wishes(memory(), () => 0.01); // 必ず★5
    open(w, 'wish', 0, 0.1);
    const before = w.tally;
    open(w, 'wish', 1, 1);
    open(w, 'wish', 1 + REVEAL[5] - 0.1, 1);
    expect(w.tally).toBe(before);
    expect(w.faces(1 + REVEAL[5] - 0.1).shade).toBe(1);
    open(w, 'wish', 1 + REVEAL[5] + 1, 1);
    expect(w.tally).toContain('図鑑 1/9');
    expect(w.faces(1 + REVEAL[5] + 1).shade).toBe(0);
  });
  it('こわれた記録でも始められる', () => {
    expect(() => new Wishes(memory({ count: 3, dry: 99, met: {} }), dice(1))).not.toThrow();
  });
});

describe('時刻表', () => {
  it('落ちるときの星の色は、必ず本当の★と同じで、途中で下がらない', () => {
    for (const s of [3, 4, 5] as const) for (let n = 0; n < 6; n++) {
      const road = omen(s, n);
      expect(road.at(-1)![1]).toBe(s);
      expect(road[0]![0]).toBe(0);
      for (let i = 1; i < road.length; i++) { expect(road[i]![1]).toBeGreaterThan(road[i - 1]![1]); expect(road[i]![0]).toBeGreaterThan(road[i - 1]![0]); }
    }
  });
  it('札は順にめくれ、★5は最後。終わりには全部、表を向いている', () => {
    const got: UnitId[] = ['akane', 'stone', 'nut', 'stone', 'second', 'villager', 'shiitake', 'ramune', 'stone', 'koyomi'], at = flips(got), five = at.filter((_, i) => starOf(got[i]!) === 5), rest = at.filter((_, i) => starOf(got[i]!) < 5);
    expect(Math.min(...five)).toBeGreaterThan(Math.max(...rest));
    expect(new Set(at).size).toBe(10);
    const cues: Cue[] = [{ kind: 'shower', at: 0, got }];
    expect(facesAt(showerSeconds(got), cues).cards).toEqual(got.map((id) => `card_${id}`));
    expect(facesAt(0.5, cues).cards!.every((c) => c === 'card_back')).toBe(true);
  });
  it('札の絵が替わる瞬間は、必ず光に包まれている', () => {
    const got: UnitId[] = ['stone', 'akane', 'nut', 'stone', 'koyomi', 'villager', 'shiitake', 'ramune', 'stone', 'second'], was = [...got].reverse(), at = flips(got), cues: Cue[] = [{ kind: 'shower', at: 0, got, was }];
    let swaps = 0;
    for (let t = 1 / 240, before = facesAt(0, cues).cards!; t < 12; t += 1 / 240) {
      const now = facesAt(t, cues).cards!;
      now.forEach((c, i) => { if (c !== before[i]) { swaps++; expect(wrap(t, at[i]!, true), `${i}枚目 ${t.toFixed(2)}秒`).toBeGreaterThan(0.95); } });
      before = now;
    }
    expect(swaps).toBe(20);
  });
  it('押した場所と、そこにいる人が合う', () => {
    expect([whoAt('ace', -30), whoAt('hills', -100), whoAt('hills', 90), whoAt('camp', 66), whoAt('camp', 0), whoAt('u_nut', 5), whoAt('vista', 0)]).toEqual(['akane', 'nemuri', 'second', 'stone', null, 'nut', null]);
  });
});
