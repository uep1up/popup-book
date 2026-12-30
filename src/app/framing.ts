/**
 * 自動の構図。閉じた本・立てた本・開いた本の3つで「画面に収まる距離」を求め、開き角で補間する。
 * どの縦横比の窓でも、どの見開きの高さでも、本が切れない。
 */
import { type BookSpec, type SpreadSpec, type V3, DEG, gutterFold, solveSpread, toWorld } from '../core/index.ts';
import type { CameraPose } from '../view/camera.ts';

export interface Orbit {
  /** 方位 [rad]。0=正面、＋で右へ回り込む */
  az: number;
  /** 仰角 [rad] */
  el: number;
  dist: number;
  target: V3;
  lens: number;
  focus?: V3;
  fstop?: number;
}

export function orbitPose(o: Orbit): CameraPose {
  const [x, y, z] = o.target;
  return {
    eye: [x + o.dist * Math.sin(o.az) * Math.cos(o.el), y - o.dist * Math.cos(o.az) * Math.cos(o.el), Math.max(12, z + o.dist * Math.sin(o.el))],
    target: o.target, lens: o.lens, ...(o.focus ? { focus: o.focus } : {}), ...(o.fstop ? { fstop: o.fstop } : {}),
  };
}

/** 点の集まりが画面（余白込み）に収まる最短の距離 */
export function fitDistance(points: readonly V3[], o: Omit<Orbit, 'dist'>, aspect: number, pad: { x: number; top: number; bottom: number }): number {
  const tx = 18 / o.lens, ty = tx / aspect;
  const [sa, ca, se, ce] = [Math.sin(o.az), Math.cos(o.az), Math.sin(o.el), Math.cos(o.el)];
  // カメラ座標: 右 r, 上 u, 奥 f（target から eye へ向かう向きの逆）
  const f: V3 = [-sa * ce, ca * ce, -se], r: V3 = [ca, sa, 0], u: V3 = [-sa * se, ca * se, ce];
  let d = 0;
  for (const p of points) {
    const q = [p[0] - o.target[0], p[1] - o.target[1], p[2] - o.target[2]] as const;
    const X = q[0] * r[0] + q[1] * r[1], Y = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], Z = q[0] * f[0] + q[1] * f[1] + q[2] * f[2];
    d = Math.max(d, Math.abs(X) / (tx * (1 - pad.x)) - Z, Y > 0 ? Y / (ty * (1 - pad.top)) - Z : -Y / (ty * (1 - pad.bottom)) - Z);
  }
  return d;
}

/** 全開のときの高さ [mm] */
export function spreadHeight(s: SpreadSpec): number {
  const v = solveSpread(s, gutterFold(175 * DEG), { pull: 0, train: 0 });
  let h = 20;
  for (const m of s.mechanisms) for (const p of m.parts) for (const q of p.outline) h = Math.max(h, toWorld(v.frames.get(`${m.id}.${p.panel}`)!, q)[2]);
  return h;
}

export interface Pad { x: number; top: number; bottom: number }

export class Framing {
  private keys: Orbit[] = [];
  private sig = '';

  constructor(private readonly book: BookSpec, readonly height: number) {}

  /** 閉・90°・全開の3つの構図 */
  private solve(aspect: number, pad: Pad): void {
    const sig = `${aspect.toFixed(3)}|${pad.x}|${pad.top}|${pad.bottom}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const { pageWidth: W, pageHeight: H, overhang: o } = this.book;
    const quad = (x0: number, x1: number, z0: number, z1: number): V3[] => [[x0, -o, z0], [x1, -o, z1], [x0, H + o, z0], [x1, H + o, z1]];
    const h = this.height;
    const right = quad(0, W + o, 0, 0);
    // 仕掛けは手前ほど低い、おおまかな山形として見積もる
    const hill: V3[] = [[-60, H * 0.72, h], [60, H * 0.72, h], [-150, H * 0.75, h * 0.62], [150, H * 0.75, h * 0.62]];
    const mk = (az: number, el: number, target: V3, focus: V3, pts: V3[]): Orbit => {
      const base = { az: az * DEG, el: el * DEG, target, lens: 40, focus, fstop: 7.1 };
      return { ...base, dist: fitDistance(pts, base, aspect, pad) };
    };
    this.keys = [
      mk(17, 42, [W * 0.5, H * 0.5, 8], [W * 0.5, H * 0.45, 14], [...right, ...quad(0, W + o, 16, 16)]),
      mk(27, 27, [W * 0.3, H * 0.5, W * 0.36], [W * 0.2, H * 0.4, 40], [...right, ...quad(0, 0, 0, W + o)]),
      mk(-9, 25, [0, H * 0.5, h * 0.36], [0, H * 0.4, h * 0.32], [...quad(-W - o, W + o, 0, 0), ...hill]),
    ];
  }

  /** 見開きの開き角 θ [rad] に応じた構図 */
  at(theta: number, aspect: number, pad: Pad): Orbit {
    this.solve(aspect, pad);
    const u = Math.cos(theta);
    const w = [(u * (u + 1)) / 2, 1 - u * u, (u * (u - 1)) / 2];
    const mix = (f: (k: Orbit) => number): number => this.keys.reduce((s, k, i) => s + f(k) * w[i]!, 0);
    const v3 = (f: (k: Orbit) => V3): V3 => [mix((k) => f(k)[0]), mix((k) => f(k)[1]), mix((k) => f(k)[2])];
    return { az: mix((k) => k.az), el: mix((k) => k.el), dist: mix((k) => k.dist), target: v3((k) => k.target), lens: 40, focus: v3((k) => k.focus!), fstop: 7.1 };
  }
}

export const mixOrbit = (a: Orbit, b: Orbit, t: number): Orbit => {
  const m = (p: number, q: number): number => p + (q - p) * t;
  const v = (p: V3, q: V3): V3 => [m(p[0], q[0]), m(p[1], q[1]), m(p[2], q[2])];
  return { az: m(a.az, b.az), el: m(a.el, b.el), dist: m(a.dist, b.dist), target: v(a.target, b.target), lens: m(a.lens, b.lens), focus: v(a.focus ?? a.target, b.focus ?? b.target), fstop: m(a.fstop ?? 8, b.fstop ?? 8) };
};
