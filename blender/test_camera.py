"""camera.py の単体テスト: どの見開き・どの縦横比でも、ループのあいだ本と仕掛けが画面から切れず、動きがなめらかなこと"""
from __future__ import annotations

import json
import math
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import camera as C  # noqa: E402
import kinematics as K  # noqa: E402

BOOK = json.loads((ROOT / 'public/scenes/storybook/scene.json').read_text())
MADE = json.loads((ROOT / 'tests/fixtures/maker.scene.json').read_text())
CASES = [(BOOK, 0, 0.0), (BOOK, 1, 0.0), (BOOK, 1, 1.0), (BOOK, 2, 0.0), (MADE, 0, 0.0)]
N = 160


def on_screen(pose, p, aspect):
    """点 p の画面上の位置（中心 0, 端 ±1）。camera.py の式を使わず、視点と注視点だけから求める"""
    fwd = K.norm(K.sub(pose['target'], pose['eye']))
    right = K.norm(K.cross(fwd, (0.0, 0.0, 1.0)))
    up = K.cross(right, fwd)
    q = K.sub(p, pose['eye'])
    t = C.SENSOR / 2 / pose['lens'] * K.dot(q, fwd)
    return K.dot(q, right) / t, K.dot(q, up) / t * aspect


class CameraPath(unittest.TestCase):
    def test_nothing_is_cropped(self):
        for scene, j, pull in CASES:
            spread = scene['spreads'][j]
            for aspect in (16 / 9, 1.0, 4 / 5):
                path = C.camera_path(scene, j, aspect, N, pull)
                for i in range(0, N, 4):
                    # 輪郭は凸包に頼らず、全部の点で調べる
                    pose = K.solve_book(scene['book'], scene['spreads'], K.open_at(len(scene['spreads']), j, C.loop_open(i / N)))
                    frames = K.solve_spread(spread, pose.gutters[j], pull, 0.5).frames
                    pts = C.Outline(scene, j, pull).at(C.loop_open(i / N))[0][:4]
                    pts += [K.to_world(frames['%s.%s' % (m['id'], p['panel'])], q) for m in spread['mechanisms'] for p in m['parts'] for q in p['outline'][::3]]
                    edge = max(max(map(abs, on_screen(path[i], p, aspect))) for p in pts)
                    self.assertLess(edge, 1 - 2 * C.MARGIN + 1e-3, '%s 縦横比%.2f 時刻%.2f' % (spread['id'], aspect, i / N))

    def test_moves_smoothly_around_the_loop(self):
        for scene, j, pull in CASES:
            path = C.camera_path(scene, j, 16 / 9, 480, pull)
            for key in ('eye', 'target'):
                v = [K.sub(path[(i + 1) % 480][key], path[i][key]) for i in range(480)]
                jerk = max(K.length(K.sub(v[(i + 1) % 480], v[i])) for i in range(480))
                # 1コマごとの動きの変わり方。ならさないと、外側の点が入れ替わる所で 8〜16mm 跳ねる
                self.assertLess(jerk, 0.6, '%s %s' % (scene['spreads'][j]['id'], key))

    def test_loop_starts_and_ends_closed(self):
        self.assertEqual((C.loop_open(0), C.loop_open(0.05), C.loop_open(0.5), C.loop_open(0.96), C.loop_open(1)), (0, 0, 1, 0, 0))
        for x in (0.02, 0.4, 0.9):
            self.assertAlmostEqual(C.loop_open(C.still_u(x)), x, 6)


if __name__ == '__main__':
    unittest.main(verbosity=2)
