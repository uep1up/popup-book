"""自動の構図。本と仕掛けの輪郭が、ループのどの時刻でも余白を残して画面に収まるカメラの道すじを求める（bpy に依存しない）。

1. 開き角から、回り込む向き（方位・仰角）を決める
2. その向きから見て輪郭がちょうど収まる、いちばん近い位置を解く。画面の4辺それぞれの条件は
   「輪郭のどの点も、視錐台の面より内側」という一次式なので、反復なしで求まる
3. いちばん外の点が表紙の角から塔の先へ入れ替わる瞬間に動きが折れるので、ループ全体を輪にしてならす
"""
from __future__ import annotations

import math

import kinematics as K

LENS, SENSOR = 40.0, 36.0
# 動きをならす幅（ループの長さに対する比。16秒なら約0.5秒）
SMOOTH = 0.03
# ならしたあとでも必ず残す余白（画面の幅・高さに対する比）
MARGIN = 0.035


def smoother(x):
    x = K.clamp(x, 0, 1)
    return x * x * x * (x * (6 * x - 15) + 10)


def loop_open(u):
    """閉 → 開 → 見せる → 閉。両端は閉じて静止しているので、つなぎ目がない。u はループ内の時刻 0–1"""
    if u < 0.40:
        return smoother((u - 0.055) / 0.345)
    return 1 - smoother((u - 0.655) / 0.30)


def still_u(x):
    """静止画の開き具合 x が、ループのどの時刻に当たるか（開く側。全開は回り込んだ位置）"""
    if x >= 0.999:
        return 0.50
    lo, hi = 0.055, 0.40
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if loop_open(mid) < x else (lo, mid)
    return lo


def _hull(pts):
    """凸包。平らな紙がいちばん外に写るのは必ずこの頂点なので、これだけ調べればよい"""
    pts = sorted({(p[0], p[1]) for p in pts})
    if len(pts) < 3:
        return pts

    def half(it):
        out = []
        for p in it:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) <= (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]):
                out.pop()
            out.append(p)
        return out[:-1]

    return half(pts) + half(reversed(pts))


class Outline:
    """開き具合 x のときの、表紙と紙の輪郭（book 座標, mm）"""

    def __init__(self, scene, j, pull=0.0):
        self.scene, self.j, self.pull = scene, j, pull
        self.parts = [('%s.%s' % (m['id'], p['panel']), _hull(p['outline'])) for m in scene['spreads'][j]['mechanisms'] for p in m['parts']]

    def at(self, x):
        book, spreads = self.scene['book'], self.scene['spreads']
        pose = K.solve_book(book, spreads, K.open_at(len(spreads), self.j, x))
        gutter = pose.gutters[self.j]
        r, o = book['pageWidth'] + book['overhang'], book['overhang']
        lid = pose.leaves[0][1]  # 左の表紙の角度
        pts = [(r * math.cos(a), y, z + r * math.sin(a)) for a, z in ((0.0, 0.0), (lid, book['boardThickness'])) for y in (-o, book['pageHeight'] + o)]
        frames = K.solve_spread(spreads[self.j], gutter, self.pull, 0.5).frames
        for key, hull in self.parts:
            pts += [K.to_world(frames[key], q) for q in hull]
        return pts, gutter.angle


def _axes(az, el):
    """カメラの右・上・奥"""
    sa, ca, se, ce = math.sin(az), math.cos(az), math.sin(el), math.cos(el)
    return (ca, sa, 0.0), (-sa * se, ca * se, ce), (-sa * ce, ca * ce, -se)


def _planes(pts, axes, tx, ty):
    """画面の4辺に接する面。左右 |X − a| ≤ tx·(Z + d)、上下 |Y − b| ≤ ty·(Z + d) を a, b, d について整理した定数"""
    right, up, fwd = axes
    p = q = r = s = -math.inf
    for v in pts:
        x, y, z = K.dot(v, right), K.dot(v, up), K.dot(v, fwd)
        p, q, r, s = max(p, x - tx * z), max(q, -x - tx * z), max(r, y - ty * z), max(s, -y - ty * z)
    return p, q, r, s


def _angles(theta, u):
    """表紙は左から右のページへ覆いかぶさるので、立っている間は右から覗く。開ききったら左へ回り込み、閉じる前に右へ戻る"""
    c = (1 + math.cos(theta)) / 2  # 1=閉, 0=全開
    side = smoother((u - 0.27) / 0.27) * (1 - smoother((u - 0.54) / 0.24))
    return math.radians(24 - 38 * side), math.radians(24 + 11 * c - 5 * math.sin(theta) + 1.2 * math.sin(2 * math.pi * u))


def _margin(theta):
    """ねらいの余白。閉じた本は机が見える大きさに、開いた本は画面いっぱいに。表紙が立つ間は一瞬なので詰める"""
    k = math.cos(theta)
    return 0.045 + 0.09 * k * k + 0.055 * k


def _ring_blur(v, sigma):
    """両端がつながった列をガウス関数でならす"""
    n = len(v)
    if sigma < 0.3:
        return list(v)
    h = min(n // 2, math.ceil(sigma * 3.5))
    w = [math.exp(-0.5 * (i / sigma) ** 2) for i in range(-h, h + 1)]
    total = sum(w)
    return [sum(w[i + h] * v[(k + i) % n] for i in range(-h, h + 1)) / total for k in range(n)]


def camera_path(scene, j, aspect, n, pull=0.0):
    """ループを n 等分した各時刻の CameraPose（mm）。最後の次は最初につながる"""
    outline = Outline(scene, j, pull)
    tx, ty = SENSOR / 2 / LENS, SENSOR / 2 / LENS / aspect
    seen, rows = {}, []
    for i in range(n):
        u = i / n
        x = loop_open(u)
        pts, theta = seen.get(x) or seen.setdefault(x, outline.at(x))
        az, el = _angles(theta, u)
        axes, k = _axes(az, el), 1 - 2 * _margin(theta)
        p, q, r, s = _planes(pts, axes, tx * k, ty * k)
        d = max((p + q) / (2 * tx * k), (r + s) / (2 * ty * k))
        rows.append((pts, theta, axes, (p - q) / 2, (r - s) / 2, d))
    # 縦長の画面では、立った表紙のほうが閉じた本より近くに寄れる。寄ってから引く動きにならないよう、閉と全開の間は下回らない
    near, far = rows[0][5], rows[n // 2][5]
    dist = [max(d, near + (far - near) * (1 - math.cos(theta)) / 2) for _, theta, *_, d in rows]
    a, b, d = (_ring_blur(v, SMOOTH * n) for v in ([row[3] for row in rows], [row[4] for row in rows], dist))
    # ならすと山が低くなり、表紙が立つ間だけ余白が足りなくなる。足りない時刻の周りだけ、なめらかに引く
    k = 1 - 2 * MARGIN
    short = []
    for (pts, _, axes, *_), ai, bi, di in zip(rows, a, b, d):
        p, q, r, s = _planes(pts, axes, tx * k, ty * k)
        short.append(max(0.0, (p - ai) / (tx * k) - di, (q + ai) / (tx * k) - di, (r - bi) / (ty * k) - di, (s + bi) / (ty * k) - di))
    w = math.ceil(SMOOTH * n * 1.5)
    pull_back = _ring_blur([max(short[(i + m) % n] for m in range(-w, w + 1)) for i in range(n)], SMOOTH * n)
    rest = max(0.0, max(e - v for e, v in zip(short, pull_back)))
    d = [v + e + rest for v, e in zip(d, pull_back)]

    book = scene['book']
    W, H = book['pageWidth'], book['pageHeight']
    top = max(p[2] for p in outline.at(1.0)[0])
    out = []
    for (_, theta, (right, up, fwd), *_), ai, bi, di in zip(rows, a, b, d):
        c = (1 + math.cos(theta)) / 2
        focus = (W * 0.5 * c, H * (0.36 + 0.06 * c), 16 * c + top * 0.3 * (1 - c))
        # 注視点は、画面の中心の線上でピントの合う深さに置く
        depth = K.dot(focus, fwd)
        target = K.lin((0.0, 0.0, 0.0), (ai, right), (bi, up), (depth, fwd))
        out.append({'eye': K.lin((0.0, 0.0, 0.0), (ai, right), (bi, up), (-di, fwd)), 'target': target, 'lens': LENS, 'focus': focus})
    return out
