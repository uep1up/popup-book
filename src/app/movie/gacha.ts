/** 「星呼びの書」の台本。1回目は石、2回目で★5、最後に十の星。出る人は決めておく（画面で遊ぶときは wishes.ts の抽選） */
import { clamp, openAt, turning } from '../../core/index.ts';
import type { PopUpScene } from '../../core/types.ts';
import { type UnitId, whoAt } from '../../scenes/gacha/roster.ts';
import type { Cue } from '../../view/fx/cues.ts';
import { facesAt } from '../../view/fx/stars.ts';
import { coverLight, lightWeights, mixWeights, type Weights } from '../storybook.ts';
import { type Key, type Reel, cameraPath, ramp } from './path.ts';

const SECONDS = 37;
const TEN: readonly UnitId[] = ['shiitake', 'villager', 'koyomi', 'stone', 'ramune', 'stone', 'nut', 'akane', 'shiitake', 'villager'];

const pullAt = (t: number): number => ramp(t, 9.9, 11.9) * (1 - ramp(t, 13.9, 14.8)) + ramp(t, 15, 18) * (1 - ramp(t, 24.6, 26));
/** 引き切った時刻（pull が 0.93 を超えるとき） */
const landing = (from: number): number => { let t = from; while (pullAt(t) < 0.93) t += 1 / 240; return t; };
const CUES: Cue[] = [
  { kind: 'greet', at: 2.8 },
  { kind: 'cast', at: 6, pos: [0, 124, 96], n: 0, who: whoAt('ace', 0) },
  { kind: 'wish', at: 9.9, n: 0, got: ['stone'] }, { kind: 'land', at: landing(9.9), got: ['stone'] },
  { kind: 'wish', at: 14.95, n: 0, got: ['second'] }, { kind: 'land', at: landing(15), got: ['second'], fresh: [true] },
  { kind: 'shower', at: 24.3, n: 0, got: TEN, fresh: TEN.map((id) => id === 'akane') },
];

const KEYS: Key[] = [
  { t: 0.0, az: 20, el: 41, dist: 640, target: [104, 132, 8], focus: [104, 128, 14], fstop: 6 },
  { t: 1.4, az: 24, el: 35, dist: 690, target: [92, 132, 20], focus: [96, 116, 20], fstop: 6 },
  { t: 2.3, az: 21, el: 29, dist: 850, target: [48, 132, 68], focus: [40, 110, 44], fstop: 8 },
  { t: 3.5, az: 9, el: 19, dist: 730, target: [2, 132, 78], focus: [0, 124, 70], fstop: 8 },
  { t: 5.2, az: -6, el: 13, dist: 600, target: [0, 128, 74], focus: [0, 124, 74], fstop: 7 },
  { t: 6.7, az: -12, el: 16, dist: 640, target: [0, 128, 72], focus: [0, 122, 72], fstop: 7 },
  { t: 8.3, az: 1, el: 27, dist: 870, target: [0, 132, 76], focus: [0, 120, 60], fstop: 8 },
  { t: 9.5, az: 12, el: 24, dist: 720, target: [26, 120, 54], focus: [60, 100, 30], fstop: 7 },
  { t: 10.7, az: 8, el: 17, dist: 720, target: [6, 134, 84], focus: [0, 140, 70], fstop: 8 },
  { t: 12.2, az: 0, el: 11, dist: 640, target: [0, 132, 80], focus: [0, 150, 76], fstop: 7 },
  { t: 13.5, az: -4, el: 11, dist: 560, target: [0, 132, 78], focus: [0, 150, 76], fstop: 7 },
  { t: 15.0, az: 7, el: 18, dist: 740, target: [6, 134, 84], focus: [0, 140, 70], fstop: 8 },
  { t: 17.4, az: 3, el: 11, dist: 700, target: [2, 134, 92], focus: [0, 148, 84], fstop: 8 },
  { t: 19.0, az: 0, el: 8, dist: 570, target: [0, 134, 88], focus: [0, 150, 84], fstop: 7 },
  { t: 20.2, az: -4, el: 11, dist: 690, target: [0, 132, 92], focus: [0, 148, 84], fstop: 7 },
  { t: 21.9, az: -10, el: 14, dist: 640, target: [0, 132, 86], focus: [0, 146, 80], fstop: 7 },
  { t: 23.3, az: 0, el: 25, dist: 880, target: [0, 134, 84], focus: [0, 120, 70], fstop: 8 },
  { t: 24.8, az: 6, el: 13, dist: 730, target: [0, 136, 88], focus: [0, 150, 86], fstop: 8 },
  { t: 26.8, az: 2, el: 11, dist: 640, target: [0, 136, 86], focus: [0, 150, 86], fstop: 8 },
  { t: 29.2, az: -5, el: 11, dist: 610, target: [0, 134, 84], focus: [0, 140, 84], fstop: 8 },
  { t: 30.8, az: 0, el: 11, dist: 520, target: [4, 128, 70], focus: [0, 126, 56], fstop: 7 },
  { t: 32.6, az: -6, el: 16, dist: 720, target: [0, 134, 82], focus: [0, 140, 76], fstop: 8 },
  { t: 35.3, az: 17, el: 31, dist: 890, target: [62, 134, 58], focus: [50, 114, 40], fstop: 7 },
];

export const gachaReel = ({ book: cover, spreads: [s1, s2, s3] }: PopUpScene): Reel => {
  const camera = cameraPath(KEYS, SECONDS);
  return {
    seconds: SECONDS,
    at: (time) => {
      const t = ((time % SECONDS) + SECONDS) % SECONDS;
      const open = ramp(t, 0.9, 3.4), turn1 = ramp(t, 7.4, 9.3), turn2 = ramp(t, 22.3, 24.2), shut = ramp(t, 33.8, 36.4);
      const pull = clamp(pullAt(t), 0, 1), cues = CUES.filter((c) => c.at <= t);
      const book = t < 7.4 ? openAt(3, 0, open) : t < 9.3 ? turning(3, 0, turn1) : t < 22.3 ? openAt(3, 1, 1) : t < 24.2 ? turning(3, 1, turn2) : openAt(3, 2, 1 - shut);
      const lit = (l: string | undefined): Weights => ({ [l ?? 'morning']: 1 });
      const closed = lit(cover.light ?? s1!.light), first = lit(s1!.light), last = lit(s3!.light), second = lightWeights(s2!.light ?? 'morning', s2!.lightPulled, pull);
      const lights = t < 7.4 ? mixWeights(closed, first, coverLight(open)) : t < 9.3 ? mixWeights(first, second, turn1) : t < 33.8 ? mixWeights(second, last, turn2) : mixWeights(last, closed, ramp(t, 34.5, 36.6));
      return {
        view: {
          book, spread: [0, 1, 2].map(() => ({ pull, train: 0 })), time: t, confetti: ramp(t, 3, 4) * (1 - ramp(t, 7.4, 8.6)),
          fx: { time: t, cues, cover: ramp(t, 0, 0.9) * (1 - ramp(t, SECONDS - 0.7, SECONDS)) }, faces: facesAt(t, cues),
        },
        lights,
        pose: camera(t),
      };
    },
  };
};
