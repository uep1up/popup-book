/**
 * 「星呼びの書」の演出（ソシャゲのガチャ）。
 *
 *   旅立ちの丘  風が吹きわたる → 石の輪のしるしが順にともる → 金の流れ星が横切る
 *   星を呼ぶ    引くほど流れ星が近づく（途中で青→紫→金に変わることがある）→ 落ちて光の柱 → 影絵の上で星座が結ばれる → 色が入る
 *   十の星      10本の流れ星が札に降る → 順にめくれる。★5 は最後に、ひと呼吸おいて
 *   紙を押す    しるしの色の星がはじけて、その人がしゃべる
 */
import type { V3 } from '../../core/vec.ts';
import { LIGHTS, ROSTER, SIGNS, type Rarity, unitOf } from '../../scenes/gacha/roster.ts';
import type { BookView, ViewState } from '../bookView.ts';
import { astroTexture, signTexture } from './astro.ts';
import { CUE_SECONDS, type Cue, type CueKind, type FxInput } from './cues.ts';
import { type At, C, Fx, type Page } from './fx.ts';
import { type Panel, type Particles, type Pool, type Rgb, bezier, env, hash, kick, ramp, rgb } from './kit.ts';
import { DRIFT, DUST } from './motions.ts';
import { CARD } from './panels.ts';
import { FALL, HUSH, REVEAL, flips, omen, showerSeconds, starOf, wrap } from './stars.ts';

/** ★ごとの光: 主・副・芯 */
const L: Record<Rarity, readonly [Rgb, Rgb, Rgb]> = {
  3: [rgb(LIGHTS[3], 1.6), rgb('#2a55e8', 1.5), rgb('#e2f1ff', 2)],
  4: [rgb(LIGHTS[4], 1.7), rgb('#6c2fe0', 1.6), rgb('#f4e4ff', 2)],
  5: [C.gold, C.amber, C.cream],
};
const SKY = { gold: C.gold, blue: rgb('#6fb0ff', 1.5), night: rgb('#3a55c8', 1.3), breeze: rgb('#eafcff', 1.2) };
/** 派手さ */
const LOUD: Record<Rarity, number> = { 3: 0.35, 4: 0.7, 5: 1 };

const newest = (f: FxInput, kind: CueKind): Cue | undefined => f.cues.filter((c) => c.kind === kind && c.at <= f.time).at(-1);
const mid = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

/** 札1枚の置き場所。折り目をまたぐ札は、左右の面の両方から決める */
interface Slot { frames: string[]; x: number; y: number }

export class GachaFx extends Fx {
  private readonly slots: Slot[] = [];
  private readonly glow: Pool<Panel>;
  private readonly drift: Pool<Particles>;
  private readonly dust: Pool<Particles>;

  constructor(view: BookView) {
    super(view, { holy: astroTexture(false), demon: astroTexture(true), glyphs: signTexture() }, { burst: 6, stars: 12, runes: 1, breath: 0, shards: 0, coins: 0, hearts: 0, vortex: 0, shield: 0, embers: 1, disc: 5, circle: 3, flare: 26, rays: 3, label: 14 });
    this.glow = this.make.face(10, 'plane', CARD, 11);
    this.drift = this.make.dots(2, 130, 'star', DRIFT);
    this.dust = this.make.dots(1, 170, 'glow', DUST);
    for (const m of view.scene.spreads.flatMap((s) => (s.deck ? s.mechanisms : []))) for (const p of m.parts) {
      if (p.slot === undefined) continue;
      const xs = p.outline.map(([x]) => x), ys = p.outline.map(([, y]) => y), s = (this.slots[p.slot] ??= { frames: [], x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
      s.frames.push(`${m.id}.${p.panel}`);
      if (s.frames.length > 1) s.x = 0;
    }
    for (const t of ['★', '★★★★★', 'NEW!', ...ROSTER.map((u) => u.line)]) this.label(t);
  }

  darkness(f: FxInput): number {
    const c = newest(f, 'shower');
    if (!c?.got) return 0;
    const t = f.time - c.at, end = showerSeconds(c.got);
    return 0.6 * env(t, 0, 0.5, end - 1.6, end - 0.4);
  }
  bulbs(state: ViewState, f: FxInput): number {
    const j = this.view.scene.spreads.findIndex((s) => s.id === 'wish');
    return (1 - 0.7 * this.darkness(f)) * (1 - 0.35 * (state.spread[j]?.pull ?? 0));
  }

  protected scene({ id, pull, open, at }: Page, f: FxInput): void {
    if (id === 'vista') this.vista(newest(f, 'greet'), open, at);
    if (id === 'wish') this.wish(pull, open, at, f);
    if (id === 'shower') this.shower(newest(f, 'shower'), open, at);
    for (const c of f.cues) if (c.kind === 'cast' && this.time >= c.at && this.time - c.at < CUE_SECONDS.cast) this.cast(this.time - c.at, open, c);
  }

  protected leakColors(j: number): readonly [Rgb, Rgb, Rgb] {
    return ([[C.pale, SKY.blue, C.cream], [SKY.blue, C.violet, C.white], [C.gold, C.violet, C.cream]] as const)[j] ?? [C.gold, SKY.blue, C.cream];
  }

  // ── 表紙 ──────────────────────────────────────────────────────────────

  protected cover(t: number, k: number, phi: number, o: V3): void {
    if (k <= 0.01) return;
    const [c, s] = [Math.cos(phi), Math.sin(phi)], on = (x: number, y: number, z: number): V3 => [o[0] + x * c - z * s, y, o[2] + x * s + z * c];
    const X = 106, Y = 158, beat = 0.65 + 0.35 * Math.sin(t * 1.4) ** 2, R = 68, core = on(X, Y, 4.5);
    this.p.disc.show(t, 0.42 * k * beat, { tex: this.p.holy, k: [1, 0.35, 0.8, 0.22], c: [C.gold, C.cream, SKY.blue] }).span(on(X, Y, 4.6), [R * c, 0, R * s], [0, R, 0]);
    this.p.flare.show(t, 0.5 * k * beat, { c: [C.gold, C.amber, C.white], k: [24, 0.12, 0.35] }).at(core, 70, 30);
    this.p.motes.show(t, 0.8 * k, { a: [105, 132, 6], b: [96, 128, 70], k: [4.2, 1.6, 7], c: [C.pale, SKY.blue] });
    // 表紙の絵の流れ星に沿って、ときどき本物が流れる
    const u = (t % 3.4) / 0.9, a = on(152, 236, 12), b = on(42, 112, 9);
    if (u < 1.5) {
      const e = ramp(u, 0, 1), q = Array.from({ length: 14 }, (_, i): V3 => mid(a, b, Math.max(0, e - 0.42 * (1 - i / 13))));
      this.ribbons.add(q, (x) => 0.6 + 5 * x, C.pale, (x) => 1.7 * k * x * x * (1 - ramp(u, 0.95, 1.4)));
      this.p.stars.show((u - 0.96) * 0.9, 0.8 * k, { a: b, b: [0, 0, 0.6], k: [90, 1.1, 60, 4], c: [C.gold, SKY.blue, C.white] });
    }
    this.lit(on(X, Y, 30), C.gold, 0.45 * k * beat);
  }

  // ── 見開き1: 旅立ちの丘 ───────────────────────────────────────────────

  private vista(cue: Cue | undefined, g: number, at: At): void {
    const T = this.time, t = cue ? T - cue.at : 99, gust = env(t, 0.1, 0.8, 1.6, 3.4), sun = at('vista.A', [0, 92, 6]);
    // 草原をわたる風
    for (let i = 0; i < 7; i++) {
      const w = T * (0.13 + 0.05 * hash(i + 2)) + hash(i + 11) + 0.55 * ramp(t, 0.1, 2.4), u = w - Math.floor(w), h = u * 1.36 - 0.36;
      const road = (e: number): V3 => { const x = -240 + 480 * e; return [x, 44 + 27 * i + 8 * Math.sin(e * 5 + i), 26 + 17 * ((i * 3) % 7) + 13 * Math.sin(e * 7 + i * 2 + Math.floor(w)) + 10 * Math.sin(e * 3)]; };
      this.ribbons.add(Array.from({ length: 22 }, (_, k) => road(h + (0.36 * k) / 21)), (x) => (1.6 + 1.6 * hash(i)) * Math.sin(Math.PI * x), SKY.breeze, (x) => g * (0.16 + 0.75 * gust) * Math.sin(Math.PI * x) * Math.sin(Math.PI * Math.min(1, Math.max(0, h + 0.36 * x))));
    }
    this.p.motes.show(T, g * (0.5 + 0.5 * gust), { a: [0, 128, 2], b: [170, 110, 110], k: [5.5, 1.7, 12], c: [C.cream, SKY.breeze] });
    // 石の輪のむこうの朝日
    this.p.rays.show(T, g * (0.16 + 1.1 * env(t, 0.2, 1.1, 1.9, 3.8)), { c: [C.cream, C.gold], k: [8, 4, 0.12] }).at([sun[0], sun[1] - 6, sun[2]], 190);
    this.p.disc.show(T, g * (0.12 + 0.8 * env(t, 0.3, 1.2, 2, 3.8)), { tex: this.p.holy, k: [ramp(t, 0.2, 1.7), 0.8, 0.5, 0.1], c: [C.gold, C.cream, C.pale] }).span([sun[0], sun[1] - 4, sun[2]], [64, 0, 0], [0, 0, 64]);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (0.5 - (i + 0.5) / 6), x = Math.cos(a) * 74, on = env(t, 0.35 + i * 0.08, 0.5 + i * 0.08, 0.7 + i * 0.08, 1.7 + i * 0.08);
      this.p.flare.show(T, g * on * 1.1, { c: [SKY.blue, SKY.blue, C.white], k: [16, 0.2, 0.9] }).at(at(x < 0 ? 'vista.A' : 'vista.B', [x, 92 + Math.sin(a) * 74, 3]), 17, 17);
    }
    // 剣の炎と、たき火
    this.p.aura.show(T, g * 0.55, { a: at('ace.A', [-33, 82, 3]), b: [7, 3, 46], k: [0.75, 4.2, 0.1, 3], c: [C.amber, C.ember, C.gold] });
    const fire = at('camp.A', [-30, 12, 3]), flick = 1 + 0.12 * Math.sin(T * 11) + 0.08 * Math.sin(T * 17.3);
    this.p.aura.show(T + 3, g * 0.75, { a: fire, b: [6, 3, 24], k: [0.7, 4, 0.12, 2.5], c: [C.amber, C.ember, C.gold] });
    this.lit([fire[0], fire[1] - 12, fire[2] + 10], C.amber, g * 0.7 * flick);
    // 金の流れ星がひとつ
    const u = (t - 0.7) / 1.05;
    if (u > 0 && u < 1.6) {
      const e = ramp(u, 0, 1), p = bezier([190, 262, 262], [90, 250, 236], [-60, 236, 190], [-176, 226, 120], Math.max(0, e - 0.3), e, 20), fade = 1 - ramp(u, 0.95, 1.5);
      this.ribbons.add(p, (x) => 1 + 8 * x, C.gold, (x) => g * 2.2 * x * x * fade);
      this.p.flare.show(T, g * 1.2 * fade * ramp(u, 0, 0.1), { c: [C.gold, C.amber, C.white], k: [20, 0.2, 0.6] }).at(p.at(-1)!, 46, 22);
      this.p.stars.show((u - 0.95) * 1.05, g, { a: [-176, 226, 120], b: [0, -0.3, 0.3], k: [130, 1.4, 50, 5], c: [C.gold, C.amber, C.white] });
    }
  }

  // ── 見開き2: 星を呼ぶ ─────────────────────────────────────────────────

  private wish(pull: number, g: number, at: At, f: FxInput): void {
    const T = this.time, w = newest(f, 'wish'), l = newest(f, 'land'), who = w?.got?.[0], star: Rarity = who ? starOf(who) : 3, t = l && w && l.at >= w.at ? T - l.at : null;
    const still = 1 - ramp(pull, 0.02, 0.14), down: V3 = [0, 150, 60];

    // 遠くの空を、ときどき流れる
    for (let i = 0; i < 2; i++) {
      const c = T * 0.27 + i * 0.5, n = Math.floor(c), u = (c - n) / 0.2, x = (hash(n * 3 + i) - 0.35) * 250;
      if (u < 1.3) this.ribbons.add(Array.from({ length: 10 }, (_, k): V3 => mid([x + 60, 264, 236], [x - 70, 264, 150], Math.max(0, ramp(u, 0, 1) - 0.4 * (1 - k / 9)))), (q) => 0.4 + 2.6 * q, SKY.blue, (q) => g * 1.1 * q * q * (1 - ramp(u, 0.9, 1.3)));
    }
    // 引く前: 星盤がゆっくりまわる
    if (still > 0) {
      const beat = 0.5 + 0.5 * Math.sin(T * 1.7), dial = at('shrine.A', [0, 88, 5]);
      this.p.circle.show(T, g * still * (0.36 + 0.24 * beat), { tex: this.p.demon, k: [1, 0.4, 0.8, 0.2], c: [C.gold, C.cream, SKY.blue] }).at([0, 138, 1.2], 97);
      this.p.disc.show(T, g * still * (0.45 + 0.3 * beat), { tex: this.p.holy, k: [1, 1.1, 0.6, 0.2], c: [C.gold, C.cream, SKY.blue] }).span([dial[0], dial[1] - 5, dial[2]], [47, 0, 0], [0, 0, 47]);
      this.p.motes.show(T, g * still * 0.7, { a: [0, 128, 2], b: [150, 100, 90], k: [5, 1.6, 6], c: [C.pale, SKY.blue] });
      this.lit([0, 170, 70], C.gold, g * still * (0.4 + 0.4 * beat));
    }
    if (!who || !w) return;

    // 引いている間: 流れ星が近づいてくる
    if (t === null) {
      const near = ramp(pull, 0.03, 0.3), e = Math.min(1, pull / 0.93) ** 1.55, road = omen(star, w.n ?? 0), now = L[road.filter(([p]) => pull >= p).at(-1)![1]];
      const p = bezier([196, 290, 214], [150, 262, 222], [52, 205, 172], down, Math.max(0, e - 0.4), e, 24), head = p.at(-1)!, tail = p[0]!;
      this.ribbons.add(p, (x) => 26 * x, now[1], (x) => g * near * 0.55 * x * x);
      this.ribbons.add(p, (x) => 1 + 11 * x, now[0], (x) => g * near * 2.4 * x * x);
      this.dust.show(T, g * near * 1.3, { a: head, b: [tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]], k: [0.9, 2.2, 34], c: now });
      this.p.flare.show(T, g * near * (0.8 + 0.8 * e), { c: [now[0], now[1], C.white], k: [18, 0.16, 0.7] }).at(head, 60 + 70 * e, 34 + 26 * e);
      this.p.circle.show(T, g * near * (0.3 + 0.9 * e), { tex: this.p.holy, k: [ramp(pull, 0.05, 0.85), 1 + 2 * e, 0.6, 0.5], c: [now[0], now[2], now[0]] }).at([0, 138, 4.4], 112);
      this.lit([head[0], head[1] - 24, head[2]], now[0], g * near * (1.5 + 4.5 * e));
      this.post.halo = Math.max(this.post.halo, g * 0.5 * near);
      this.shake += g * 0.12 * e * e * near;
      // 格が上がる
      road.forEach(([q, s], i) => {
        const u = (pull - q) / 0.14;
        if (!i || u <= 0 || u >= 1) return;
        this.flash(L[s][0], g * 0.08 * (1 - u) ** 2);
        this.post.shocks.push({ p: head, r: 0.02 + 0.5 * u, k: 0.02 * g * (1 - u) });
        this.p.stars.show(u * 0.7, g * 1.4, { a: head, b: [0, 0, 0], k: [300, 0.9, 20, 6], c: L[s] });
        this.p.flare.show(T, g * 1.6 * (1 - u) ** 2, { c: [L[s][0], L[s][1], C.white], k: [14, 0.26, 0.8] }).at(head, 190, 60);
      });
      return;
    }

    // 落ちた（タブを戻すと、光もしまわれる）
    g *= ramp(pull, 0.5, 0.9);
    const c = L[star], R = REVEAL[star], loud = LOUD[star], foot: V3 = [0, 150, 4], seen = ramp(t, R - 0.05, R + 0.35);
    this.flash(c[0], g * loud * 0.5 * kick(t, 0, 0.08));
    this.shock(down, t, 0, 0.05 * loud * g);
    this.shake += g * 0.6 * loud * kick(t, 0, 0.2);
    this.post.split += g * 0.005 * loud * kick(t, 0, 0.22);
    if (t < 0.6 && star > 3) this.post.zoom = { p: down, k: 0.1 * g * loud * kick(t, 0, 0.16) };
    for (const [d, r, q] of [[0, 200, 0.05], [0.15, 160, 0.03]] as const) { const u = t - d; if (u > 0 && u < 1.4) this.p.ring.show(t, g * (0.9 + 1.6 * loud) * (1 - ramp(u, 0.1, 1.2)), { k: [1 - Math.exp(-u * 3.2), q, 1, 1], c }).at([0, 150, 5], r); }
    const col = env(t, -0.02, 0.07, Math.max(0.2, R - 0.5), R + 0.5);
    this.p.pillar.show(t, g * col * (0.35 + 0.6 * loud), { k: [1.1, 1.3, 9, 1.4], c }).stand(foot, 34 + 34 * loud, 340);
    if (star > 3) this.p.pillar.show(t + 3, g * col * 0.7 * loud, { k: [0.8, 1.8, 5, 1], c: [c[2], c[0], C.white] }).stand(foot, 24, 370);
    this.p.burst.show(t, g * (0.6 + loud), { a: down, b: [0, -0.4, 0.3], k: [260 + 340 * loud, 1.4, 70, 1.8], c });
    if (star === 3) this.p.puff.show(t, g * 0.4, { a: [0, 132, 14], b: [0, -0.5, 0.3], k: [130, 1.3, -20, 13], c: [L[3][2], SKY.night, C.white] });

    // 影絵の上に、その人の星座が結ばれる
    const u = unitOf(who), S = u.stars.map(([x, y]): V3 => [x * 62, 116, 92 + y * 60]), fade = 1 - ramp(t, R, R + 0.45), T0 = 0.12, step = (R - T0 - 0.12) / u.links.length;
    if (fade > 0) {
      u.links.forEach(([a, b], i) => { const e = ramp(t, T0 + step * i, T0 + step * (i + 1)); if (e > 0) this.ribbons.add([S[a]!, mid(S[a]!, S[b]!, e / 2), mid(S[a]!, S[b]!, e)], 2.6, c[0], g * 1.5 * fade * (1 + 1.4 * kick(t, R - 0.04, 0.12))); });
      S.forEach((p, i) => { const n = Math.max(0, u.links.findIndex(([a, b]) => a === i || b === i)), e = ramp(t, T0 + step * n, T0 + step * n + 0.12); this.p.flare.show(T, g * e * fade * (1 + 0.8 * kick(t, T0 + step * n + 0.06, 0.2)), { c: [c[0], c[0], C.white], k: [15, 0.24, 0.9] }).at(p, 15, 15); });
    }
    // 色が入る
    this.flash(c[0], g * loud * 0.32 * kick(t, R, 0.09));
    this.shock([0, 120, 90], t, R, 0.03 * loud * g, 1.2, 0.6);
    this.shake += g * 0.45 * loud * kick(t, R, 0.22);
    this.p.stars.show(t - R, g * (0.7 + 0.8 * loud), { a: [0, 112, 92], b: [0, -0.3, 0.3], k: [160 + 280 * loud, 2, 50, 4.5 + 2.5 * loud], c });
    if (star > 3) this.p.burst.show(t - R, g * 1.4 * loud, { a: [0, 116, 96], b: [0, -0.4, 0.1], k: [560, 1.3, 70, 1.8], c });
    for (let i = 0; i < star; i++) this.say('★', [(i - (star - 1) / 2) * 19, 108, 176], t - R - 0.12 - i * 0.09, 17, [C.white, c[0], c[1]], 2.4 - i * 0.05, 0, g ** 3);
    // 名札に重ならないよう、せりふは手前の床の上に出す
    this.say(u.line, [0, 34, 4], t - R - 0.55, 12, [C.white, c[2], star === 5 ? C.ember : c[1]], 2.2, -0.03, g ** 3);
    if (l?.fresh?.[0]) this.say('NEW!', [-74, 100, 146], t - R - 0.3, 14, [C.white, C.rose, C.magenta], 2.5, 0.16, g ** 3);

    // 余韻
    const calm = g * seen;
    this.p.circle.show(T, g * (0.35 + 0.3 * loud + 1.4 * loud * kick(t, 0, 0.6)), { tex: this.p.holy, k: [1, 0.6, 0.7, 0.45], c: [c[0], c[2], c[0]] }).at([0, 138, 4.4], 112);
    if (star > 3) this.p.rays.show(T, g * loud * (0.34 * seen + 0.9 * env(t, 0.2, 0.7, R, R + 0.6) + 1.3 * kick(t, R, 0.5)), { c: [c[0], c[1]], k: [9, 4, 0.14] }).at([0, 176, 96], 190);
    this.drift.show(T, calm * (0.35 + 0.75 * loud), { a: [0, 130, 4], b: [140, 80, 210], k: [5, 2.6 + 2 * loud, 8], c: [c[0], c[2]] });
    this.p.motes.show(T, calm * 0.8, { a: [0, 130, 2], b: [150, 100, 110], k: [4.4, 1.8, 7], c: [c[0], SKY.blue] });
    this.lit([0, 60, 120], C.cream, calm * (0.8 + 0.1 * loud) + g * 4 * loud * kick(t, R, 0.3));
    this.lit([0, 186, 60], c[0], g * (0.4 + 0.3 * loud + 8 * loud * kick(t, 0, 0.4)));
    this.post.halo = Math.max(this.post.halo, g * (0.12 + 0.2 * loud) * (0.5 + 0.5 * col));
  }

  // ── 見開き3: 十の星 ───────────────────────────────────────────────────

  /** 札 i の中心と、横・縦の1mm */
  private card(i: number, at: At): { o: V3; x: V3; y: V3 } {
    const { frames, x, y } = this.slots[i]!, lift = frames.length > 1 ? 7 : 1.6;
    const mean = (p: V3): V3 => { const q = frames.map((k) => at(k, p)), n = q.length; return [0, 1, 2].map((d) => q.reduce((s, v) => s + v[d]!, 0) / n) as unknown as V3; };
    const o = mean([x, y, lift]), a = mean([x + 1, y, lift]), b = mean([x, y + 1, lift]);
    return { o, x: [a[0] - o[0], a[1] - o[1], a[2] - o[2]], y: [b[0] - o[0], b[1] - o[1], b[2] - o[2]] };
  }

  private shower(cue: Cue | undefined, g: number, at: At): void {
    const T = this.time, t = cue ? T - cue.at : 0, got = cue?.got, when = got ? flips(got) : [], end = got ? showerSeconds(got) : 0, show = got ? env(t, 0, 0.5, end - 1.4, end) : 0;
    this.p.circle.show(T, g * (0.32 + 0.5 * show), { tex: this.p.holy, k: [1, 0.5 + 1.2 * show, 0.8, 0.3], c: [C.gold, C.cream, SKY.blue] }).at([0, 140, 1.2], 98);
    this.p.motes.show(T, g * 0.7, { a: [0, 128, 2], b: [170, 110, 120], k: [5, 1.7, 7], c: [C.pale, SKY.blue] });
    this.drift.show(T, g * 0.45, { a: [0, 150, 4], b: [170, 90, 230], k: [6, 2.6, 8], c: [SKY.blue, C.white] });
    this.lit([0, 60, 130], C.cream, g * 0.9);
    this.post.halo = Math.max(this.post.halo, g * (0.1 + 0.25 * show));
    if (!got) return;
    got.forEach((id, i) => {
      const star = starOf(id), c = L[star], loud = LOUD[star], { o, x, y } = this.card(i, at), hit = FALL.from + FALL.step * i + FALL.time, u = (t - hit + FALL.time) / FALL.time, turn = when[i]!, up = t >= turn;
      // 降ってくる
      if (u > 0 && u < 1.5) {
        const e = Math.min(1, u) ** 1.3, p = bezier([o[0] * 1.2 + 120, 320, o[2] + 210], [o[0] * 1.1 + 70, 280, o[2] + 130], [o[0] + 20, o[1] + 20, o[2] + 40], o, Math.max(0, e - 0.45 + 0.45 * ramp(u, 1, 1.45)), e, 14);
        this.ribbons.add(p, (q) => 0.8 + (5 + 5 * loud) * q, c[0], (q) => g * (1.3 + loud) * q * q);
        if (u < 1) this.p.flare.show(T, g * (0.7 + 0.5 * loud), { c: [c[0], c[1], C.white], k: [18, 0.2, 0.5] }).at(p.at(-1)!, 30 + 26 * loud, 14 + 10 * loud);
      }
      this.shake += g * (0.05 + 0.16 * loud ** 3) * kick(t, hit, 0.14);
      // 札のまわりの光。色で、めくる前から格が分かる
      const pre = ramp(t, hit, hit + 0.1) * (up ? 0 : 1), breath = 0.82 + 0.18 * Math.sin(T * 4 + i), hush = star === 5 ? env(t, turn - HUSH, turn - HUSH + 0.35, turn - 0.05, turn + 0.05) : 0;
      const sweep = ((T * 0.42 + i * 0.17) % 1.7) * 6 - 3.4;
      const rim = pre * breath * ({ 3: 0.4, 4: 0.8, 5: 1.15 } as const)[star] + (up ? breath * ({ 3: 0.12, 4: 0.5, 5: 0.95 } as const)[star] : 0) + 1.6 * kick(t, hit, 0.16) + 1.5 * loud * kick(t, turn, 0.3) + 1.2 * hush;
      this.glow.show(T, g, { k: [wrap(t, turn, !!cue!.was), rim, sweep, up ? ({ 3: 0, 4: 0.16, 5: 0.4 } as const)[star] : 0], c }).span(o, [x[0] * 40, x[1] * 40, x[2] * 40], [y[0] * 54, y[1] * 54, y[2] * 54]);
      if (star < 5) {
        this.p.stars.show(t - turn, g * (0.6 + 0.6 * loud), { a: o, b: [0, -0.5, 0.2], k: [90 + 110 * loud, 0.9, 60, 3.2 + 1.6 * loud], c });
        if (star === 4) this.lit([o[0], o[1] - 30, o[2]], c[0], g * 3.4 * kick(t, turn, 0.24));
      } else {
        // ★5: ひと呼吸おいて、金の光が集まり、はじける
        const front: V3 = [o[0], o[1] - 6, o[2]], v = t - turn;
        this.p.gather.show(t - turn + HUSH, g * 1.2 * (1 - ramp(v, -0.05, 0.05)), { a: front, k: [130, HUSH - 0.6, 0.5], c: [C.gold, C.white] });
        this.p.rays.show(T, g * (1.1 * hush + 1.5 * kick(t, turn, 0.6) + (v > 0 ? 0.28 : 0)), { c: [C.gold, C.amber], k: [8, 5, 0.12] }).at([o[0], o[1] + 5, o[2]], 118);
        this.p.pillar.show(t, g * env(t, turn - 0.4, turn, turn + 0.35, turn + 1.1) * 0.6, { k: [0.9, 3, 8, 0.6], c }).stand([o[0], o[1] - 2, o[2] - 40], 30, 300);
        this.flash(C.gold, g * 0.42 * kick(t, turn, 0.08));
        this.shock(front, t, turn, 0.04 * g, 1.4, 0.7);
        this.shake += g * (0.12 * hush + 0.8 * kick(t, turn, 0.28));
        this.post.split += g * 0.006 * kick(t, turn, 0.3);
        this.p.burst.show(v, g * 1.5, { a: front, b: [0, -0.4, 0.2], k: [560, 1.3, 80, 1.8], c });
        this.p.stars.show(v - 0.03, g * 1.4, { a: front, b: [0, -0.3, 0.3], k: [330, 2.1, 50, 6.5], c });
        this.lit([o[0], o[1] - 36, o[2]], C.gold, g * (2 * hush + 9 * kick(t, turn, 0.4) + (v > 0 ? 0.7 : 0)));
        this.say('★★★★★', [o[0] * 0.9, o[1] - 24, o[2] - 26], v - 0.1, 13, [C.white, C.gold, C.ember], 1.3, -0.03);
      }
      if (cue!.fresh?.[i]) this.say('NEW!', [o[0] - x[0] * 14, o[1] - 14, o[2] + 40], t - turn - 0.05, 8, [C.white, C.rose, C.magenta], 0.8, 0.1);
    });
  }

  // ── 紙を押したとき ────────────────────────────────────────────────────

  private cast(t: number, g: number, c: Cue): void {
    const p = c.pos!, u = c.who ? unitOf(c.who) : null, tone = u ? rgb(SIGNS[u.sign], 1.7) : C.gold, front: V3 = [p[0], p[1] - 6, p[2]], H = 0.08;
    this.p.disc.show(this.time, g * env(t, 0, 0.1, 0.4, 0.9) * 1.2, { tex: this.p.holy, k: [ramp(t, 0, 0.2), 4, 0.3, 0.4], c: [tone, C.white, tone] }).span(front, [17 + 9 * ramp(t, H, 0.9), 0, 0], [0, 0, 17 + 9 * ramp(t, H, 0.9)]);
    this.p.stars.show(t - H, g * 1.3, { a: front, b: [0, -0.4, 0.5], k: [190, 1.3, 80, 5], c: [tone, C.pale, C.white] });
    this.p.flare.show(t, g * 1.3 * kick(t, H, 0.18), { c: [tone, tone, C.white], k: [18, 0.2, 0.5] }).at(front, 60, 26);
    this.lit([p[0], p[1] - 26, p[2] + 8], tone, g * 4 * kick(t, H, 0.24));
    if (u) this.say(u.line, [front[0] * 0.7, front[1] - 20, front[2] + 24], t - 0.1, 12, [C.white, C.cream, C.dusk], 1.35, (c.n ?? 0) % 2 ? 0.05 : -0.05);
  }
}
