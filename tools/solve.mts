/** TypeScript 側の解を JSON で出す（blender/test_kinematics.py が Python 側と突き合わせる）。入力は標準入力の {scene, cases} */
import { readFileSync } from 'node:fs';
import { type PopUpScene, openAt, solveBook, solveSpread, turning } from '../src/core/index.ts';
import { petalPose } from '../src/core/confetti.ts';

const { scene: file, cases, petals } = JSON.parse(readFileSync(0, 'utf8')) as {
  scene: string; cases: { spread: number; open?: number; turn?: number; pull: number; train: number }[]; petals: number[];
};
const scene = JSON.parse(readFileSync(file, 'utf8')) as PopUpScene;
const n = scene.spreads.length;
const solved = cases.map((c) => {
  const pose = solveBook(scene.book, scene.spreads, c.turn !== undefined ? turning(n, c.spread, c.turn) : openAt(n, c.spread, c.open ?? 1));
  return {
    leaves: pose.leaves.map((l) => [l.lower, l.upper]),
    spreads: scene.spreads.map((s, j) => {
      const v = solveSpread(s, pose.gutters[j]!, { pull: c.pull, train: c.train });
      return {
        frames: Object.fromEntries([...v.frames].map(([k, f]) => [k, [f.o, f.x, f.y, f.z]])),
        bulbs: v.bulbs.map((b) => [b.p, b.foot, b.open, b.shown]),
        strap: v.pull ? [v.pull.attach, v.pull.strapMid, v.pull.slot, v.pull.strapFree] : null,
      };
    }),
  };
});
const spec = scene.spreads.find((s) => s.confetti)?.confetti ?? { count: 8, colors: [], size: 5, seed: 4 };
process.stdout.write(JSON.stringify({ solved, spec, petals: petals.map((t) => Array.from({ length: 12 }, (_, i) => petalPose(spec, i, t))) }));
