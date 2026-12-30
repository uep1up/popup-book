/** 切り絵の小物: 人・提灯・ネオン文字・のれん・旗など。どれも地面 y=0 に立つ。 */
import type { V2 } from '../core/vec.ts';
import { MARU, type Rng, alpha, darker, disc, lighter, line, poly, range, rect, rgrad, text } from './brush.ts';
import type { Ctx } from './sheet.ts';

/** 角を丸めた多角形 */
export function roundPoly(p: readonly V2[], r: number, seg = 5): V2[] {
  const out: V2[] = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n]!, b = p[i]!, c = p[(i + 1) % n]!;
    const u: V2 = [a[0] - b[0], a[1] - b[1]], v: V2 = [c[0] - b[0], c[1] - b[1]];
    const lu = Math.hypot(...u), lv = Math.hypot(...v);
    const t = Math.min(r, lu / 2, lv / 2);
    const P: V2 = [b[0] + (u[0] / lu) * t, b[1] + (u[1] / lu) * t], Q: V2 = [b[0] + (v[0] / lv) * t, b[1] + (v[1] / lv) * t];
    for (let k = 0; k <= seg; k++) {
      const s = k / seg, w = 1 - s;
      out.push([w * w * P[0] + 2 * w * s * b[0] + s * s * Q[0], w * w * P[1] + 2 * w * s * b[1] + s * s * Q[1]]);
    }
  }
  return out.map(([x, y]): V2 => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
}

export interface PersonOpt {
  x: number;
  h: number;
  top: string;
  /** ズボン・スカートの色 */
  bottom: string;
  skirt?: boolean;
  hair: string;
  hairStyle?: 'short' | 'bob' | 'bun' | 'tails' | 'cap';
  capColor?: string;
  /** 右向き=1 */
  face?: 1 | -1;
  /** 手の位置（足元からの相対 mm）: 左, 右 */
  hands?: [V2, V2];
  /** 足の開き */
  stride?: number;
  skin?: string;
}
export function person(g: Ctx, o: PersonOpt): void {
  const { x, h, face = 1 } = o;
  const skin = o.skin ?? '#f6d3b0';
  const st = o.stride ?? 0.07;
  const hip = h * 0.37, sh = h * 0.68, w = h * 0.115;
  const legC = o.skirt ? skin : o.bottom;
  for (const s of [-1, 1]) {
    line(g, [[x + s * w * 0.45, hip], [x + s * h * st, h * 0.03]], legC, h * 0.085);
    disc(g, x + s * h * st + face * h * 0.018, h * 0.022, h * 0.055, '#4b3a38', h * 0.032);
  }
  const hands = o.hands ?? [[-h * 0.16, h * 0.4], [h * 0.16, h * 0.4]];
  hands.forEach(([hx, hy], i) => {
    const s = i ? 1 : -1;
    line(g, [[x + s * w * 0.75, sh - h * 0.03], [x + hx, hy]], darker(o.top, 0.12), h * 0.07);
    disc(g, x + hx, hy, h * 0.036, skin);
  });
  if (o.skirt) poly(g, [[x - w * 0.8, h * 0.5], [x + w * 0.8, h * 0.5], [x + w * 1.75, h * 0.24], [x - w * 1.75, h * 0.24]], o.bottom);
  poly(g, roundPoly([[x - w * 0.95, hip - h * 0.02], [x + w * 0.95, hip - h * 0.02], [x + w * 0.88, sh + h * 0.03], [x - w * 0.88, sh + h * 0.03]], w * 0.5), o.top);
  // 頭
  const cy = h * 0.83, r = h * 0.135;
  if (o.hairStyle === 'tails') for (const s of [-1, 1]) disc(g, x + s * r * 1.25, cy - r * 0.2, r * 0.42, o.hair, r * 0.62, s * 0.4);
  if (o.hairStyle === 'bun') disc(g, x - face * r * 0.35, cy + r * 1.12, r * 0.46, o.hair);
  if (o.hairStyle === 'bob') rect(g, x - r * 1.12, cy - r * 0.85, r * 2.24, r * 1.4, o.hair, r * 0.5);
  disc(g, x, cy, r, skin);
  g.fillStyle = o.hairStyle === 'cap' ? o.capColor ?? '#c8503d' : o.hair;
  g.beginPath();
  g.ellipse(x, cy + r * 0.08, r * 1.1, r * 1.04, 0, 0.12 * Math.PI, 0.88 * Math.PI);
  g.quadraticCurveTo(x, cy + r * 0.28, x + r * 1.02, cy + r * 0.46);
  g.fill();
  if (o.hairStyle === 'cap') rect(g, face > 0 ? x : x - r * 1.6, cy + r * 0.36, r * 1.6, r * 0.24, darker(o.capColor ?? '#c8503d', 0.2), r * 0.1);
  for (const s of [-1, 1]) {
    disc(g, x + s * r * 0.34 + face * r * 0.14, cy - r * 0.06, r * 0.1, '#3c2f2f', r * 0.13);
    disc(g, x + s * r * 0.6 + face * r * 0.1, cy - r * 0.36, r * 0.17, alpha('#ec7f73', 0.6), r * 0.11);
  }
  line(g, [[x + face * r * 0.14 - r * 0.14, cy - r * 0.42], [x + face * r * 0.14, cy - r * 0.5], [x + face * r * 0.14 + r * 0.14, cy - r * 0.42]], '#9c4b3f', r * 0.08);
}

/** 提灯。紙の地がよく透けるよう、中央ほど明るく刷る */
export function lantern(g: Ctx, x: number, y: number, r: number, color: string, label = '', o: { lit?: boolean; tall?: number } = {}): void {
  const ry = r * (o.tall ?? 1.18);
  const lit = o.lit ?? true;
  rect(g, x - r * 0.42, y + ry * 0.93, r * 0.84, r * 0.22, '#33262c', r * 0.05);
  rect(g, x - r * 0.42, y - ry * 1.12, r * 0.84, r * 0.22, '#33262c', r * 0.05);
  disc(g, x, y, r, lit ? rgrad(g, x, y - r * 0.1, r * 1.15, [0, lighter(color, 0.62)], [0.55, lighter(color, 0.22)], [1, darker(color, 0.12)]) : color, ry);
  for (let i = -3; i <= 3; i++) {
    const t = i / 4;
    const hw = r * Math.sqrt(1 - t * t);
    line(g, [[x - hw * 0.98, y + t * ry], [x + hw * 0.98, y + t * ry]], alpha(darker(color, 0.45), 0.28), r * 0.045);
  }
  if (label) {
    const n = [...label].length;
    const size = Math.min(r * 1.1, (ry * 1.7) / n);
    text(g, label, x, y, { size, color: '#33202a', weight: 800, vertical: n > 1, track: -0.06 });
  }
}

/** ネオン管の文字: にじみ → 管 → 白い芯 */
export function neon(g: Ctx, s: string, x: number, y: number, size: number, color: string, o: { vertical?: boolean; track?: number; glow?: number } = {}): void {
  const k = Math.hypot(g.getTransform().a, g.getTransform().b);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = size * 0.5 * k * (o.glow ?? 1);
  const base = { size, vertical: o.vertical ?? false, track: o.track ?? 0.08, weight: 700 } as const;
  text(g, s, x, y, { ...base, color: alpha(color, 0.55), outline: [alpha(color, 0.5), size * 0.06] });
  g.shadowBlur = size * 0.2 * k;
  text(g, s, x, y, { ...base, color: lighter(color, 0.25), outline: [color, size * 0.035] });
  g.restore();
  text(g, s, x, y, { ...base, color: '#fffdf4' });
}
export function neonLine(g: Ctx, pts: readonly V2[], color: string, w: number): void {
  const k = Math.hypot(g.getTransform().a, g.getTransform().b);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = w * 3.2 * k;
  line(g, pts, color, w);
  line(g, pts, color, w);
  g.restore();
  line(g, pts, lighter(color, 0.8), w * 0.42);
}

/** のれん */
export function noren(g: Ctx, x: number, y: number, w: number, h: number, color: string, label: string, n = 4): void {
  const s = w / n;
  rect(g, x - 1.5, y + h - 0.6, w + 3, 1.3, '#6b4a34', 0.5);
  for (let i = 0; i < n; i++) {
    const x0 = x + i * s;
    poly(g, [[x0 + 0.25, y + h], [x0 + s - 0.25, y + h], [x0 + s - 0.45 + (i % 2) * 0.3, y + (i % 2) * 0.5], [x0 + 0.45, y + ((i + 1) % 2) * 0.4]], color);
  }
  rect(g, x, y + h * 0.82, w, h * 0.18, alpha('#1b1420', 0.12));
  const cs = [...label];
  const step = w / cs.length;
  cs.forEach((c, i) => text(g, c, x + step * (i + 0.5), y + h * 0.42, { size: Math.min(step * 0.86, h * 0.72), color: '#fff8ea', weight: 800 }));
}

export function flag(g: Ctx, x: number, y0: number, y1: number, len: number, h: number, color: string, dir: 1 | -1, pole = '#8a6a3a'): void {
  line(g, [[x, y0], [x, y1]], pole, 0.9);
  const s = dir;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y1);
  g.bezierCurveTo(x + s * len * 0.35, y1 + h * 0.22, x + s * len * 0.6, y1 - h * 0.3, x + s * len, y1 - h * 0.1);
  g.lineTo(x + s * len * 0.8, y1 - h * 0.55);
  g.lineTo(x + s * len * 0.98, y1 - h);
  g.bezierCurveTo(x + s * len * 0.6, y1 - h * 1.2, x + s * len * 0.35, y1 - h * 0.75, x, y1 - h);
  g.fill();
  disc(g, x, y1 + 0.7, 1.1, '#e0a83a');
}

export function dog(g: Ctx, x: number, h: number, c: string, dir: 1 | -1): void {
  const d = darker(c, 0.15);
  for (const lx of [-0.62, -0.42, 0.3, 0.5]) line(g, [[x + dir * lx * h, h * 0.42], [x + dir * lx * h, h * 0.05]], d, h * 0.13);
  rect(g, x - h * 0.72, h * 0.34, h * 1.34, h * 0.4, c, h * 0.2);
  disc(g, x + dir * h * 0.7, h * 0.86, h * 0.27, c);
  disc(g, x + dir * h * 0.92, h * 0.78, h * 0.16, lighter(c, 0.4), h * 0.12);
  disc(g, x + dir * h * 1.03, h * 0.82, h * 0.05, '#33262c');
  disc(g, x + dir * h * 0.76, h * 0.92, h * 0.04, '#33262c');
  disc(g, x + dir * h * 0.52, h * 0.88, h * 0.1, d, h * 0.2, dir * 0.3);
  line(g, [[x - dir * h * 0.68, h * 0.62], [x - dir * h * 0.92, h * 0.98]], c, h * 0.12);
}

export function bicycle(g: Ctx, x: number, r: number, c: string): void {
  const t = '#3f3a40';
  for (const s of [-1, 1]) {
    g.strokeStyle = t;
    g.lineWidth = r * 0.16;
    g.beginPath(); g.arc(x + s * r * 1.25, r, r * 0.9, 0, 7); g.stroke();
    for (let i = 0; i < 4; i++) line(g, [[x + s * r * 1.25 - Math.cos(i * 0.785) * r * 0.85, r - Math.sin(i * 0.785) * r * 0.85], [x + s * r * 1.25 + Math.cos(i * 0.785) * r * 0.85, r + Math.sin(i * 0.785) * r * 0.85]], alpha('#8f9396', 0.9), r * 0.045);
  }
  const A: V2 = [x - r * 1.25, r], B: V2 = [x + r * 1.25, r], C: V2 = [x - r * 0.1, r * 0.95], D: V2 = [x - r * 0.55, r * 2.05], E: V2 = [x + r * 0.95, r * 2.15];
  for (const [p, q] of [[A, C], [A, D], [C, D], [D, E], [C, E], [E, B]] as const) line(g, [p, q], c, r * 0.17);
  line(g, [[D[0], D[1]], [D[0] - r * 0.06, D[1] + r * 0.25]], t, r * 0.12);
  rect(g, D[0] - r * 0.42, D[1] + r * 0.2, r * 0.72, r * 0.2, '#6b4a34', r * 0.1);
  line(g, [E, [E[0] - r * 0.08, E[1] + r * 0.4], [E[0] - r * 0.45, E[1] + r * 0.5]], t, r * 0.13);
  rect(g, E[0] + r * 0.05, E[1] - r * 0.1, r * 0.8, r * 0.52, '#c79a5e', r * 0.08);
}

export function mailbox(g: Ctx, x: number, h: number): void {
  const c = '#cf3f32';
  rect(g, x - h * 0.2, 0, h * 0.4, h * 0.08, darker(c, 0.3));
  rect(g, x - h * 0.17, 0, h * 0.34, h * 0.78, c, h * 0.02);
  rect(g, x - h * 0.17, 0, h * 0.09, h * 0.78, alpha('#1b1420', 0.14));
  rect(g, x - h * 0.21, h * 0.74, h * 0.42, h * 0.06, darker(c, 0.12), h * 0.02);
  g.fillStyle = c;
  g.beginPath(); g.ellipse(x, h * 0.8, h * 0.18, h * 0.18, 0, 0, Math.PI); g.fill();
  rect(g, x - h * 0.1, h * 0.61, h * 0.2, h * 0.045, '#3a2426', h * 0.01);
  rect(g, x - h * 0.09, h * 0.34, h * 0.18, h * 0.18, '#f6eee0', h * 0.01);
  text(g, '〒', x, h * 0.43, { size: h * 0.14, color: c, weight: 800 });
}

/** 夜空の星 */
export function stars(g: Ctx, r: Rng, n: number, x0: number, y0: number, x1: number, y1: number): void {
  for (let i = 0; i < n; i++) {
    const x = range(r, x0, x1), y = range(r, y0, y1), s = range(r, 0.25, 0.75);
    disc(g, x, y, s, alpha('#fff4cf', range(r, 0.6, 1)));
    if (s > 0.62) {
      line(g, [[x - s * 3.2, y], [x + s * 3.2, y]], alpha('#fff4cf', 0.75), 0.22);
      line(g, [[x, y - s * 3.2], [x, y + s * 3.2]], alpha('#fff4cf', 0.75), 0.22);
    }
  }
}
export { MARU };
