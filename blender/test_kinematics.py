"""kinematics.py の単体テスト: TypeScript 側との一致と、機構そのものの性質。実行: python3 blender/test_kinematics.py"""
from __future__ import annotations

import json
import math
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import kinematics as K  # noqa: E402


class SameAsTypeScript:
    """同じ scene.json を両方で解き、全パネル・電球・ひもの位置を比べる"""
    path: Path
    mechanisms: set

    @classmethod
    def setUpClass(cls):
        cls.scene = json.loads(cls.path.read_text())
        n = len(cls.scene['spreads'])
        cls.cases = [{'spread': j, 'open': x, 'pull': p, 'train': t}
                     for j in range(n) for x in (0, 0.03, 0.2, 0.37, 0.61, 0.85, 1) for p, t in ((0, 0), (0.3, 0.45), (0.77, 0.6), (1, 1))]
        cls.cases += [{'spread': j, 'turn': x, 'pull': 0.4, 'train': 0.5} for j in range(n - 1) for x in (0.1, 0.5, 0.9)]
        cls.times = [0, 0.4, 3.7, 12.25]
        src = json.dumps({'scene': str(cls.path), 'cases': cls.cases, 'petals': cls.times})
        r = subprocess.run(['node', str(ROOT / 'tools/solve.mts')], input=src, capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError('node tools/solve.mts が失敗しました:\n' + r.stderr)
        cls.ts = json.loads(r.stdout)

    def test_all_frames(self):
        book, spreads = self.scene['book'], self.scene['spreads']
        self.assertEqual({m['type'] for s in spreads for m in s['mechanisms']}, self.mechanisms)
        n, worst, count, fold = len(spreads), 0.0, 0, 0.0
        for c, ref in zip(self.cases, self.ts['solved']):
            turn = K.turning(n, c['spread'], c['turn']) if 'turn' in c else K.open_at(n, c['spread'], c['open'])
            pose = K.solve_book(book, spreads, turn)
            for (a, b), (p, q) in zip(pose.leaves, ref['leaves']):
                self.assertAlmostEqual(a, p, 12)
                self.assertAlmostEqual(b, q, 12)
            for s, g, rs in zip(spreads, pose.gutters, ref['spreads']):
                v = K.solve_spread(s, g, c['pull'], c['train'])
                self.assertEqual(set(v.frames), set(rs['frames']))
                for key, f in v.frames.items():
                    for u, w in zip(f, rs['frames'][key]):
                        worst = max(worst, K.length(K.sub(u, w)))
                        count += 1
                for (p, foot, op, shown), (q, qfoot, oq, qshown), spec in zip(v.bulbs, rs['bulbs'], s.get('bulbs') or []):
                    worst = max(worst, K.length(K.sub(p, q)), K.length(K.sub(foot, qfoot)), abs(op - oq))
                    self.assertAlmostEqual(K.length(K.sub(p, foot)), abs(spec['pos'][2]), 9)  # 腕は伸び縮みしない
                    self.assertEqual(shown, qshown)
                if rs['strap']:
                    a, m, b, free = rs['strap']
                    worst = max(worst, K.length(K.sub(v.pull.attach, a)), K.length(K.sub(v.pull.slot, b)), abs(v.pull.strapFree - free))
                    # ひもの折れ目は √(ほぼ0) を含むので、丸め誤差 1e-14 が 1e-7 まで広がる
                    fold = max(fold, K.length(K.sub(v.pull.strapMid, m)))
        print('  %d 本のベクトルを比較。最大の差 %.1e mm（ひもの折れ目 %.1e mm）' % (count, worst, fold))
        self.assertLess(worst, 1e-10)
        self.assertLess(fold, 1e-6)


class Storybook(SameAsTypeScript, unittest.TestCase):
    """モードC: 3見開きの絵本"""
    path = ROOT / 'public/scenes/storybook/scene.json'
    mechanisms = {'parallel', 'platform', 'vfold', 'pullflip'}

    def test_petals(self):
        for t, row in zip(self.times, self.ts['petals']):
            for i, ref in enumerate(row):
                p, r = K.petal_pose(self.ts['spec'], i, t)
                self.assertLess(K.length(K.sub(p, ref['p'])), 1e-8)
                self.assertLess(K.length(K.sub(r, ref['r'])), 1e-8)


class MadeFromPicture(SameAsTypeScript, unittest.TestCase):
    """モードB: 1枚の絵から作った本（層どうしをつなぐ支えを含む）"""
    path = ROOT / 'tests/fixtures/maker.scene.json'
    mechanisms = {'vfold', 'strut'}


class Mechanisms(unittest.TestCase):
    ANGLES = [math.radians(d) for d in (0.01, 1, 5, 30, 65, 90, 140, 175, 180)]

    def test_parallel_keeps_lengths(self):
        for a, b, c, d in ((58, 58, 74, 74), (30, 50, 60, 40), (20, 45, 45, 20)):
            for th in self.ANGLES:
                f = K.gutter_fold(th)
                p, _ = K.solve_parallel(f, 0, a, b, c, d)
                ridge_a, ridge_b = K.to_world(p['A'], (0, c)), K.to_world(p['B'], (0, d))
                self.assertLess(K.length(K.sub(ridge_a, ridge_b)), 1e-9)
                self.assertAlmostEqual(K.length(p['A'].y), 1, 9)
                self.assertAlmostEqual(K.length(p['B'].y), 1, 9)

    def test_platform_closes_flat(self):
        p, _ = K.solve_platform(K.gutter_fold(0), 0, 104, 104, 46)
        far = K.to_world(p['wallB'], (0, 46))
        self.assertAlmostEqual(far[2], 0, 9)
        self.assertAlmostEqual(far[0], 104 + 46, 9)  # 閉じた外端 = d + h

    def test_vfold_keeps_angles(self):
        al, be = 76 * K.DEG, 88 * K.DEG
        for th in self.ANGLES:
            v = K.solve_vfold(K.gutter_fold(th), 90, (al, al), (be, be), 1)
            self.assertAlmostEqual(K.dot(v.crease, v.glueA), math.cos(be), 9)
            self.assertAlmostEqual(K.dot(v.crease, v.glueB), math.cos(be), 9)
            self.assertAlmostEqual(K.length(v.crease), 1, 9)

    def test_strap_never_stretches(self):
        for th in self.ANGLES[2:]:
            for t in (0, 0.2, 0.5, 0.9, 1):
                p = K.solve_pullflip(K.gutter_fold(th), 24, 24, 14, 1.2 * K.DEG, t)
                l = K.length(K.sub(p.attach, p.strapMid)) + K.length(K.sub(p.strapMid, p.slot))
                self.assertAlmostEqual(l, p.strapFree, 8)


if __name__ == '__main__':
    unittest.main(verbosity=2)
