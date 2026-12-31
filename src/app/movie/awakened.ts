/** 演出つきの本の台本。召喚・封印・決戦の見せ場に時間を割き、カメラも演出の山に合わせて寄り引きする */
import { clamp, openAt, turning } from '../../core/index.ts';
import type { PopUpScene } from '../../core/types.ts';
import type { Cue } from '../../view/fx/cues.ts';
import { coverLight, lightWeights, mixWeights, type Weights } from '../storybook.ts';
import { type Key, type Reel, cameraPath, ramp } from './path.ts';

const SECONDS = 35.2;
const CUES: Cue[] = [{ kind: 'summon', at: 2.9 }, { kind: 'unseal', at: 12.9 }, { kind: 'battle', at: 20.2 }];

const KEYS: Key[] = [
  { t: 0.0, az: 20, el: 41, dist: 640, target: [104, 132, 8], focus: [104, 128, 14], fstop: 6 },
  { t: 1.4, az: 24, el: 35, dist: 690, target: [92, 132, 20], focus: [96, 116, 20], fstop: 6 },
  { t: 2.3, az: 21, el: 29, dist: 840, target: [48, 132, 68], focus: [40, 110, 44], fstop: 8 },
  { t: 3.4, az: 11, el: 21, dist: 700, target: [4, 130, 62], focus: [0, 104, 60], fstop: 8 },
  { t: 4.55, az: 3, el: 14, dist: 540, target: [-4, 126, 68], focus: [-4, 102, 70], fstop: 7 },
  { t: 5.3, az: 0, el: 16, dist: 720, target: [0, 134, 88], focus: [0, 120, 80], fstop: 8 },
  { t: 6.8, az: -13, el: 19, dist: 610, target: [0, 126, 60], focus: [0, 92, 50], fstop: 6 },
  { t: 8.2, az: -15, el: 23, dist: 720, target: [0, 130, 56], focus: [0, 110, 54], fstop: 7 },
  { t: 9.2, az: 1, el: 28, dist: 850, target: [0, 132, 62], focus: [0, 112, 54], fstop: 8 },
  { t: 10.4, az: 14, el: 21, dist: 650, target: [4, 128, 50], focus: [0, 112, 50], fstop: 7 },
  { t: 11.6, az: 18, el: 27, dist: 520, target: [66, 94, 26], focus: [150, 40, 10], fstop: 6 },
  { t: 12.5, az: 11, el: 21, dist: 680, target: [14, 128, 58], focus: [10, 120, 54], fstop: 7 },
  { t: 13.3, az: 3, el: 13, dist: 620, target: [0, 134, 66], focus: [0, 150, 62], fstop: 7 },
  { t: 14.8, az: -5, el: 9, dist: 450, target: [0, 138, 64], focus: [0, 170, 62], fstop: 6 },
  { t: 16.6, az: -13, el: 14, dist: 590, target: [0, 132, 60], focus: [0, 130, 58], fstop: 6 },
  { t: 18.4, az: -12, el: 20, dist: 720, target: [0, 132, 60], focus: [0, 112, 58], fstop: 7 },
  { t: 19.4, az: 0, el: 25, dist: 890, target: [0, 134, 82], focus: [0, 112, 70], fstop: 8 },
  { t: 20.7, az: 9, el: 10, dist: 680, target: [2, 132, 114], focus: [4, 150, 110], fstop: 7 },
  { t: 21.6, az: 13, el: 9, dist: 700, target: [2, 130, 106], focus: [4, 140, 100], fstop: 7 },
  { t: 22.8, az: 25, el: 12, dist: 560, target: [-10, 112, 80], focus: [-20, 90, 70], fstop: 7 },
  { t: 24.3, az: 29, el: 14, dist: 580, target: [-10, 112, 78], focus: [-20, 90, 60], fstop: 7 },
  { t: 25.4, az: 4, el: 9, dist: 560, target: [-10, 112, 78], focus: [-20, 80, 60], fstop: 7 },
  { t: 26.7, az: -9, el: 10, dist: 660, target: [0, 126, 98], focus: [0, 110, 90], fstop: 8 },
  { t: 27.7, az: 0, el: 8, dist: 740, target: [2, 130, 112], focus: [2, 120, 100], fstop: 8 },
  { t: 28.5, az: 4, el: 12, dist: 860, target: [2, 132, 120], focus: [2, 112, 110], fstop: 8 },
  { t: 30.2, az: -5, el: 13, dist: 660, target: [2, 118, 88], focus: [2, 90, 80], fstop: 7 },
  { t: 32.0, az: -6, el: 19, dist: 820, target: [0, 134, 96], focus: [0, 110, 90], fstop: 7 },
  { t: 33.6, az: 17, el: 31, dist: 870, target: [62, 134, 58], focus: [50, 114, 40], fstop: 7 },
];

export const awakenedReel = ({ book: cover, spreads: [s1, s2, s3] }: PopUpScene): Reel => {
  const camera = cameraPath(KEYS, SECONDS);
  return {
    seconds: SECONDS,
    at: (time) => {
      const t = ((time % SECONDS) + SECONDS) % SECONDS;
      const open = ramp(t, 0.9, 3.4), turn1 = ramp(t, 8.2, 10.1), turn2 = ramp(t, 18.4, 20.3), shut = ramp(t, 32.2, 34.7);
      const pull = ramp(t, 11.5, 13.3) * (1 - ramp(t, 20.6, 22));
      const book = t < 8.2 ? openAt(3, 0, open) : t < 10.1 ? turning(3, 0, turn1) : t < 18.4 ? openAt(3, 1, 1) : t < 20.3 ? turning(3, 1, turn2) : openAt(3, 2, 1 - shut);
      const u = clamp((t - 5.3) / 2.6, 0, 1), lit = (l: string | undefined): Weights => ({ [l ?? 'morning']: 1 });
      const closed = lit(cover.light ?? s1!.light), first = lit(s1!.light), last = lit(s3!.light), second = lightWeights(s2!.light ?? 'morning', s2!.lightPulled, pull);
      const lights = t < 8.2 ? mixWeights(closed, first, coverLight(open)) : t < 10.1 ? mixWeights(first, second, turn1) : t < 32.2 ? mixWeights(second, last, turn2) : mixWeights(last, closed, ramp(t, 32.8, 34.9));
      return {
        view: { book, spread: [0, 1, 2].map(() => ({ pull, train: 0.5 * u * u * (3 - 2 * u) })), time: t, confetti: ramp(t, 4.4, 5.4) * (1 - ramp(t, 8.2, 9.4)), fx: { time: t, cues: CUES.filter((c) => c.at <= t), cover: ramp(t, 0, 0.9) * (1 - ramp(t, SECONDS - 0.7, SECONDS)) } },
        lights,
        pose: camera(t),
      };
    },
  };
};
