"""ポップアップ折り紙機構の運動学（src/core/*.ts の移植）。

Blender 同梱の Python でも素の python3 でも動くように、標準ライブラリだけで書いてある。
座標は book 座標: x=右, y=背表紙に沿って奥, z=上。単位は mm、角度は rad（JSON の *Deg と alpha/beta は度）。
TypeScript 側との一致は blender/test_kinematics.py が全パネルの姿勢で確かめる。
"""
from __future__ import annotations

import math
from collections import namedtuple

DEG = math.pi / 180

# ── ベクトル ────────────────────────────────────────────────────────────


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def length(a):
    return math.sqrt(dot(a, a))


def norm(a):
    return mul(a, 1 / length(a))


def lin(o, *terms):
    x, y, z = o
    for s, v in terms:
        x += s * v[0]
        y += s * v[1]
        z += s * v[2]
    return (x, y, z)


def clamp(x, lo, hi):
    return min(hi, max(lo, x))


ZERO = (0.0, 0.0, 0.0)

# 剛体パネルの姿勢。x・y が紙面内、z が「おもて面」の法線
Frame = namedtuple('Frame', 'o x y z')
# 谷折り。hostB は b 方向、hostA は b から angle だけ起きた方向に広がる
Fold = namedtuple('Fold', 'o k b n angle')


def frame(o, x, y):
    return Frame(o, x, y, cross(x, y))


def to_world(f, p):
    return lin(f.o, (p[0], f.x), (p[1], f.y), (p[2] if len(p) > 2 else 0.0, f.z))


def make_fold(o, k, b, angle):
    return Fold(o, k, b, cross(b, k), angle)


def dir_at(f, t):
    return lin(ZERO, (math.cos(t), f.b), (math.sin(t), f.n))


def host_a(f):
    return dir_at(f, f.angle)


def along(f, y):
    return add(f.o, mul(f.k, y))


def gutter_fold(theta, rho=0.0, origin=ZERO):
    return make_fold(origin, (0.0, 1.0, 0.0), (math.cos(rho), 0.0, math.sin(rho)), theta)


def _angle_between(u, v):
    return math.atan2(length(cross(u, v)), dot(u, v))


# ── 平行折り ────────────────────────────────────────────────────────────


def solve_parallel(f, y, a, b, c, d):
    """平面4節リンク。a+c=b+d を使い、θ→0 でも桁落ちしない形で稜線 R を求める"""
    o = along(f, y)
    s = math.sin(f.angle / 2)
    pa = (a * math.cos(f.angle), a * math.sin(f.angle))
    pb = (b, 0.0)
    D = math.sqrt((a - b) ** 2 + 4 * a * b * s * s)
    if D < 1e-9:
        r = ((a + c) * math.cos(f.angle / 2), (a + c) * math.sin(f.angle / 2))
    else:
        rad = c * d - a * b * s * s
        h = 2 * s * math.sqrt(a * b * max(0.0, rad)) / D
        lam = 0.5 + ((c - d) * (c + d)) / (2 * D * D)
        u = ((pb[0] - pa[0]) / D, (pb[1] - pa[1]) / D)
        r = (pa[0] + lam * D * u[0] - h * u[1], pa[1] + lam * D * u[1] + h * u[0])

    def at(q):
        return lin(o, (q[0], f.b), (q[1], f.n))

    def unit(p0, l):
        return lin(ZERO, ((r[0] - p0[0]) / l, f.b), ((r[1] - p0[1]) / l, f.n))

    up_a, up_b = unit(pa, c), unit(pb, d)
    wa, wb = at(pa), at(pb)
    panels = {'A': frame(wa, mul(f.k, -1), up_a), 'B': frame(wb, f.k, up_b)}
    folds = {
        'outerA': make_fold(wa, f.k, up_a, _angle_between(up_a, host_a(f))),
        'outerB': make_fold(wb, f.k, f.b, _angle_between(f.b, up_b)),
    }
    return panels, folds


def solve_platform(f, y, d_a, d_b, h):
    """浮き段: 中央の支柱を共有する2つの平行四辺形。天面は同じ角度で開く「浮いた本」になる"""
    o = along(f, y)
    a = host_a(f)
    m = dir_at(f, f.angle / 2)
    top = lin(o, (h, m))
    foot_a, foot_b = lin(o, (d_a, a)), lin(o, (d_b, f.b))
    panels = {
        'wallA': frame(foot_a, mul(f.k, -1), m),
        'wallB': frame(foot_b, f.k, m),
        'topA': frame(top, mul(a, -1), f.k),
        'topB': frame(top, f.b, f.k),
        'post': frame(o, f.k, m),
    }
    folds = {
        'top': Fold(top, f.k, f.b, f.n, f.angle),
        'outerA': make_fold(foot_a, f.k, m, f.angle / 2),
        'outerB': make_fold(foot_b, f.k, f.b, f.angle / 2),
    }
    return panels, folds


# ── V折り ───────────────────────────────────────────────────────────────

VFold = namedtuple('VFold', 'panels crease apex glueA glueB')


def intersect_cones(fa, beta_a, fb, beta_b, up):
    g = dot(fa, fb)
    ca, cb = math.cos(beta_a), math.cos(beta_b)
    w = 1 - g * g
    x, y = (ca - g * cb) / w, (cb - g * ca) / w
    axis = cross(fa, fb)
    z = math.sqrt(max(0.0, (1 - x * x - y * y - 2 * x * y * g) / w))
    if dot(axis, up) < 0:
        z = -z
    return lin(ZERO, (x, fa), (y, fb), (z, axis))


def solve_vfold(f, y, alpha, beta, sgn):
    """球面4節リンク。折り目は、2本の糊付け線を軸とする円錐の交線"""
    aa, ab = alpha
    ba, bb = beta
    apex = along(f, y)
    a = host_a(f)

    def glue(al, side):
        return lin(ZERO, (sgn * math.cos(al), f.k), (math.sin(al), side))

    ga, gb = glue(aa, a), glue(ab, f.b)
    if aa == ab and ba == bb:
        P = sgn * math.cos(aa)
        Q = math.sin(aa) * math.cos(f.angle / 2)
        r = math.cos(ba) / math.hypot(P, Q)
        gamma = math.atan2(Q, P) + sgn * math.acos(clamp(r, -1, 1))
        c = lin(ZERO, (math.cos(gamma), f.k), (math.sin(gamma), dir_at(f, f.angle / 2)))
    elif f.angle < 1e-7:
        g = ab + bb
        c = lin(ZERO, (sgn * math.cos(g), f.k), (math.sin(g), f.b))
    else:
        c = intersect_cones(ga, ba, gb, bb, dir_at(f, f.angle / 2))

    def x_axis(g, be):
        return lin(ZERO, (1 / math.sin(be), g), (-math.cos(be) / math.sin(be), c))

    def by_glue(g, s):
        return frame(apex, mul(g, s), norm(lin(c, (-dot(c, g), g))))

    panels = {
        'A': frame(apex, mul(x_axis(ga, ba), -1), c),
        'B': frame(apex, x_axis(gb, bb), c),
        'Ag': by_glue(ga, -1),
        'Bg': by_glue(gb, 1),
    }
    return VFold(panels, c, apex, ga, gb)


# ── プルタブ反転 ─────────────────────────────────────────────────────────

Pull = namedtuple('Pull', 'panels folds slide strapFree strapSpan chi attach slot strapMid')


def pull_stroke(q, r, gap):
    return q + r - math.sqrt(q * q + r * r - 2 * q * r * math.cos(gap))


def solve_pullflip(f, q, r, strap_y, gap, t):
    slide = pull_stroke(q, r, gap) * clamp(t, 0, 1)
    free = q + r - slide
    g = min(gap, f.angle / 2)
    chi = math.acos(clamp((q * q + r * r - free * free) / (2 * q * r), -1, 1))
    chi = clamp(chi, g, f.angle - g)
    d = dir_at(f, f.angle - chi)
    a = host_a(f)
    o_strap = along(f, strap_y)
    attach, slot = lin(o_strap, (r, d)), lin(o_strap, (q, a))
    span = length(sub(slot, attach))
    al = norm(sub(slot, attach)) if span > 1e-6 else d
    # 弛んだ分は、のどの側へ折れて逃げる
    bow = math.sqrt(max(0.0, free * free - span * span)) / 2
    side = cross(al, f.k)
    half = mul(add(attach, slot), 0.5)
    mid = lin(half, (bow if dot(sub(o_strap, half), side) >= 0 else -bow, side))
    panels = {
        'flap': frame(f.o, d, f.k),
        'tab': frame(lin(f.o, (slide, f.b)), f.b, f.k),
        'strap': Frame(attach, al, f.k, cross(al, f.k)),
    }
    folds = {
        'before': make_fold(f.o, f.k, d, chi),
        'after': Fold(f.o, f.k, f.b, f.n, f.angle - chi),
    }
    return Pull(panels, folds, slide, free, span, chi, attach, slot, mid)


# ── 電車 ────────────────────────────────────────────────────────────────


def _rail(v, s, y):
    return to_world(v.panels['A'] if s < 0 else v.panels['B'], (s, y))


def _rear_bogie(v, s, base, y):
    if s <= 0 or s - base >= 0:
        return s - base
    p = _rail(v, s, y)
    lo, hi = -(s + base) - 1, 0.0
    for _ in range(48):
        mid = (lo + hi) / 2
        if length(sub(p, _rail(v, mid, y))) - base > 0:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def solve_train(v, head, y, cars):
    out = []
    s = head
    for car in cars:
        r = _rear_bogie(v, s, car['base'], y)
        p, q = _rail(v, s, y), _rail(v, r, y)
        out.append(frame(mul(add(p, q), 0.5), norm(sub(p, q)), v.crease))
        s = r - car['gap']
    return out


def train_position(u, angle):
    """閉じるにつれて、折り目をまたがない端まで走り切る"""
    x = clamp((angle / DEG - 105) / 45, 0, 1)
    run = x * x * (3 - 2 * x)
    park = 0.0 if u < 0.5 else 1.0
    return park + (u - park) * run


# ── 見開き・本 ──────────────────────────────────────────────────────────

# bulbs = (球の中心, 腕の付け根, 起き具合, 描くか)。腕が倒れて球が紙に触れる角度では描かない
Solved = namedtuple('Solved', 'folds frames pull bulbs')
BULB_RADIUS = 1.15
BULB_CLEAR = BULB_RADIUS + 0.2


def _pair(v):
    return (v[0], v[1]) if isinstance(v, (list, tuple)) else (v, v)


def pick_variant(spread, name=None):
    """差し替え（variant）のうち name の機構だけを残した見開き。省略時は最初の1つ。差し替えが無ければそのまま返す"""
    names = [m['variant'] for m in spread['mechanisms'] if 'variant' in m]
    if not names:
        return spread
    pick = name if name in names else names[0]
    return dict(spread, mechanisms=[m for m in spread['mechanisms'] if m.get('variant', pick) == pick])


def solve_spread(spread, gutter, pull=0.0, train=0.0):
    folds = {'gutter': gutter}
    frames = {
        'page.B': frame(gutter.o, gutter.b, gutter.k),
        'page.A': frame(gutter.o, mul(host_a(gutter), -1), gutter.k),
    }
    vfolds = {}
    pulled = None

    for m in spread['mechanisms']:
        mid, kind = m['id'], m['type']
        if kind == 'strut':
            p, q = vfolds[m['front']], vfolds[m['back']]
            step = sub(q.apex, p.apex)

            def mk(g):
                y = norm(step)
                x = norm(cross(cross(y, g), y))
                return frame(lin(p.apex, (m['h'], p.crease)), x, y)

            frames[mid + '.A'] = mk(mul(p.glueA, -1))
            frames[mid + '.B'] = mk(p.glueB)
            continue
        f = folds[m['on']]
        panels, new = {}, {}
        if kind == 'parallel':
            panels, new = solve_parallel(f, m['y'], m['a'], m['b'], m['c'], m['d'])
        elif kind == 'platform':
            panels, new = solve_platform(f, m['y'], m['dA'], m['dB'], m['h'])
            # 子の機構が見開き共通の y を使えるよう、谷折りの原点を y=0 に戻す
            new = {k: g._replace(o=lin(g.o, (-m['y'], g.k))) for k, g in new.items()}
        elif kind == 'vfold':
            al, be = _pair(m['alpha']), _pair(m['beta'])
            v = solve_vfold(f, m['y'], (al[0] * DEG, al[1] * DEG), (be[0] * DEG, be[1] * DEG), m['dir'])
            vfolds[mid] = v
            panels = v.panels
        elif kind == 'pullflip':
            pulled = solve_pullflip(f, m['q'], m['r'], m['strapY'], m['gapDeg'] * DEG, pull)
            panels, new = pulled.panels, pulled.folds
        else:
            raise ValueError('未知の機構: ' + kind)
        for k, v in panels.items():
            frames[mid + '.' + k] = v
        for k, v in new.items():
            folds[mid + '.' + k] = v
        frames[mid + '.hostB'] = frame(f.o, f.b, f.k)
        frames[mid + '.hostA'] = frame(f.o, mul(host_a(f), -1), f.k)

    t = spread.get('train')
    if t:
        u = train_position(train, gutter.angle)
        for i, fr in enumerate(solve_train(vfolds[t['on']], t['from'] + (t['to'] - t['from']) * u, t['y'], t['cars'])):
            frames['train.%d' % i] = fr

    by_id = {m['id']: m for m in spread['mechanisms']}
    bulbs = []
    for b in spread.get('bulbs') or []:
        host = by_id.get(b['panel'].split('.')[0], {})
        f = folds.get(host.get('on', 'gutter'), gutter)
        op = math.sin(min(f.angle, math.pi) / 2)
        lean = math.cos(min(f.angle, math.pi) / 2) * abs(b['pos'][2])  # 長さ |z| の剛体の腕が θ/2 だけ起きる
        x, y, z = b['pos']
        fr = frames[b['panel']]
        bulbs.append((to_world(fr, (x, y - lean, z * op)), to_world(fr, (x, y, 0.0)), op, abs(z) * op >= BULB_CLEAR))
    return Solved(folds, frames, pulled, bulbs)


def spread_gap(book, spread):
    return spread.get('gapDeg', book['gapDeg']) * DEG


BookPose = namedtuple('BookPose', 'origin leaves gutters')


def solve_book(book, spreads, turn):
    """葉 i のめくり量 turn[i]（0=右, 1=左）から、表紙・台紙の角度と各見開きののどを求める"""
    n = len(spreads)
    gaps = [spread_gap(book, s) for s in spreads]
    w = book['leafDeg'] * DEG
    origin = (0.0, 0.0, book['boardThickness'])
    leaves = []
    for i in range(n + 1):
        wedge = 0.0 if i in (0, n) else w
        t = 0.0 if i == n else clamp(turn[i], 0, 1)
        right = 0.0 if i == n else sum(gaps[i:]) + max(0, n - 1 - i) * w
        left = math.pi - (sum(gaps[:i]) + max(0, i - 1) * w)
        lower = right + (left - wedge - right) * t
        leaves.append((lower, lower + wedge))
    gutters = []
    for j in range(n):
        rho = leaves[j + 1][1]
        gutters.append(gutter_fold(max(0.0, leaves[j][0] - rho), rho, origin))
    return BookPose(origin, leaves, gutters)


def open_at(n, j, x):
    """見開き j を開き量 x (0–1) で開いた状態"""
    return [x if i <= j else 0.0 for i in range(n)]


def turning(n, j, t):
    """見開き j → j+1 へめくる途中"""
    return [1.0 if i <= j else t if i == j + 1 else 0.0 for i in range(n)]


def open_for_angle(book, spreads, j, theta):
    """見開き j の開き角が theta [rad] になる開き量 x。範囲外は端に丸める"""
    n = len(spreads)
    at = lambda x: solve_book(book, spreads, open_at(n, j, x)).gutters[j].angle
    lo, hi = at(0.0), at(1.0)
    return clamp((theta - lo) / (hi - lo), 0.0, 1.0)


# ── 紙吹雪（src/core/confetti.ts と同じ式） ─────────────────────────────

_M = 0xFFFFFFFF


def hash01(n):
    h = ((n ^ 0x9E3779B9) & _M) * 0x85EBCA6B & _M
    h = ((h ^ (h >> 13)) * 0xC2B2AE35) & _M
    return ((h ^ (h >> 16)) & _M) / 4294967296


def petal_pose(c, i, t, fall=330.0):
    """i 枚目の花びらの位置と XYZ オイラー角。時刻だけの関数"""
    h = lambda k: hash01(c['seed'] * 1000003 + i * 16 + k)
    tau = math.pi * 2
    speed = 34 + 26 * h(0)
    u = (t / (fall / speed) + h(1)) % 1
    z = fall * (1 - u)
    sway = 16 + 22 * h(2)
    w = tau * (0.35 + 0.35 * h(3))
    ph = tau * h(4)
    p = (-230 + 460 * h(5) + sway * math.sin(w * t + ph) + 26 * u, -30 + 330 * h(6) + sway * 0.7 * math.cos(w * 0.83 * t + ph * 1.7), z + 3)
    return p, (ph + t * (1.2 + 2.2 * h(7)), t * (0.8 + 1.6 * h(8)) + tau * h(9), ph * 2 + t * 0.7)
