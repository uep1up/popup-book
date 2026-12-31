/**
 * 魔導書の演出（ゲームのVFX）。
 *
 *   召喚   陣が描かれる → 光が杖に集まる → 閃光と光の柱 → 渦の門がひらく
 *   封印   引くほど稲妻が走る → 鎖が砕ける → 目がひらき、鼓動のたびに衝撃波
 *   決戦   咆哮 → 炎のブレスを障壁で受ける → 追尾弾 → 斬撃 → とどめ → なつく
 *   魔法   紙を押した場所で、炎・氷・雷・星が炸裂する
 */
import * as THREE from 'three';
import type { V3 } from '../../core/vec.ts';
import type { BookView, ViewState } from '../bookView.ts';
import { circleTexture, runeTexture } from './art.ts';
import { CUE_SECONDS, type Cue, type FxInput } from './cues.ts';
import { type At, C, Fx, type Page } from './fx.ts';
import { type Rgb, bezier, env, hash, kick, ramp } from './kit.ts';

/** 決戦の時刻表 [s] */
const B = { roar: 0.45, gather: 1.25, breath: 2.05, stop: 4.3, shatter: 4.45, aim: 4.75, missile: 5.15, slash: 6.75, charge: 7.25, final: 7.95, tame: 9.1 } as const;
const MISSILES = 12;

export class GrimoireFx extends Fx {
  constructor(view: BookView) {
    super(view, { holy: circleTexture(6, 21), demon: circleTexture(7, 31), glyphs: runeTexture() });
    for (const t of ['CRITICAL!', 'でっかいのが なついた！']) this.label(t);
  }

  /** 部屋を暗くする量 0〜1。照明は姿勢より先に決まるので、これだけ別に求める */
  darkness(f: FxInput): number {
    let d = 0;
    for (const c of f.cues) {
      const t = f.time - c.at;
      if (c.kind === 'battle') d = Math.max(d, env(t, 0.05, 0.7, B.final + 0.2, B.tame + 0.2));
      if (c.kind === 'cast') d = Math.max(d, 0.7 * env(t, 0, 0.2, 0.7, 1.5));
    }
    return d;
  }

  /** 豆電球の明るさ 0〜1。演出の間は絞る。全開のままだと、紙の光が魔法の光に勝ってしまう */
  bulbs(state: ViewState, f: FxInput): number {
    const j = this.view.scene.spreads.findIndex((s) => s.id === 'seal');
    return (1 - 0.78 * this.darkness(f)) * (1 - 0.45 * (state.spread[j]?.pull ?? 0));
  }

  protected scene({ id, open, pull, at, last }: Page, f: FxInput): void {
    if (id === 'summon') this.summon(last('summon'), open, at);
    if (id === 'seal') this.seal(last('unseal'), pull, open, at);
    if (id === 'dragon') this.battle(last('battle'), open, at);
    for (const c of f.cues) if (c.kind === 'cast' && this.time >= c.at && this.time - c.at < CUE_SECONDS.cast) this.cast(this.time - c.at, open, c, id === 'dragon');
  }

  protected leakColors(j: number): readonly [Rgb, Rgb, Rgb] {
    return ([[C.cyan, C.violet, C.white], [C.blood, C.dusk, C.cream], [C.amber, C.fire, C.cream]] as const)[j] ?? [C.cyan, C.violet, C.white];
  }

  protected cover(t: number, k: number, phi: number, o: V3): void {
    if (k <= 0.01) return;
    const [c, s] = [Math.cos(phi), Math.sin(phi)], on = (x: number, y: number, z: number): V3 => [o[0] + x * c - z * s, y, o[2] + x * s + z * c];
    const beat = 0.6 + 0.4 * Math.sin(t * 1.9) ** 4, gem = on(114.5, 120, 4), R = 74;
    this.p.disc.show(t, 0.55 * k * beat, { tex: this.p.demon, k: [1, 0.5, 0.9, 0.35], c: [C.gold, C.magenta, C.gold] }).span(on(114.5, 120, 5), [R * c, 0, R * s], [0, R, 0]);
    this.p.disc.show(t, 0.3 * k * beat, { tex: this.p.demon, k: [1, -0.8, 1, 0], c: [C.violet, C.gold, C.magenta] }).span(on(114.5, 120, 16 + 3 * Math.sin(t)), [R * 0.72 * c, 0, R * 0.72 * s], [0, R * 0.72, 0]);
    this.p.flare.show(t, 0.5 * k * beat, { c: [C.magenta, C.magenta, C.white], k: [26, 0.12, 0.2] }).at(gem, 74, 26);
    this.p.motes.show(t, 0.9 * k, { a: [105, 132, 6], b: [96, 128, 70], k: [3.6, 1.7, 6], c: [C.gold, C.magenta] });
    this.lit(on(114.5, 116, 26), C.magenta, 0.5 * k * beat);
  }

  // ── 見開き1: 召喚 ─────────────────────────────────────────────────────

  private summon(t: number | null, g: number, at: At): void {
    const T = this.time, F = 1.75, gate = at('ring.A', [0, 72, 6]), staff = at('altar.A', [-6, 91, -3]), foot: V3 = [0, 146, 4];
    const after = t === null ? 1 : ramp(t, F, F + 0.7), hot = t === null ? 0 : t;
    const quad = (r: number, z: V3 = gate): [V3, V3, V3] => [z, [r, 0, 0], [0, 0, r]];
    const cyan = [C.cyan, C.magenta, C.ice], charge = t === null ? 0 : env(hot, 0.15, F, F, F + 0.08);

    // ずっと続く: 床の陣・渦の門・漂う光
    const draw = t === null ? 1 : ramp(hot, 0, F * 0.92);
    this.p.circle.show(T, g * (0.5 + 1.3 * charge + 2.6 * (t === null ? 0 : kick(hot, F, 0.45))), { tex: this.p.holy, k: [draw, 0.7 + 1.6 * charge, 0.8, 0.5], c: cyan }).at([0, 128, 1.2], 106);
    this.p.vortex.show(T, g * (0.75 * after + 1.6 * (t === null ? 0 : kick(hot, F, 0.5))), { k: [0.12 + 0.88 * after, 1, 1.3 + 0.5 * Math.sin(T * 2.3), 1.5], c: [C.cyan, C.violet, C.white] }).span(...quad(47, [gate[0], gate[1] + 14, gate[2]]));
    this.p.motes.show(T, g * (0.35 + 0.8 * after), { a: [0, 128, 2], b: [150, 100, 95], k: [4.6, 2, 7], c: [C.ice, C.magenta] });
    this.p.runes.show(T, g * after * 0.75, { a: foot, k: [66, 150, 5, 5], c: [C.cyan, C.magenta] });
    this.p.flare.show(T, g * (0.35 + 0.1 * Math.sin(T * 5) + 2.2 * charge ** 2), { c: [C.cyan, C.blue, C.white], k: [22, 0.1 + 0.1 * charge, 0.35] }).at(staff, 60 + 90 * charge, 26 + 12 * charge);
    this.lit([gate[0], gate[1] - 46, gate[2] + 12], C.cyan, g * (0.8 * after + 3 * charge));
    this.post.halo = Math.max(this.post.halo, g * 0.5);
    if (t === null || t > CUE_SECONDS.summon) return;

    // 溜め: 浮き上がる小さな陣と、杖へ集まる光、門の縁を走る稲妻
    this.p.gather.show(t, g * 1.2 * (1 - ramp(t, F, F + 0.15)), { a: staff, k: [120, F - 0.55, 0.62], c: [C.cyan, C.magenta] });
    for (let i = 0; i < 3; i++) {
      const a = env(t, 0.4 + i * 0.28, 0.9 + i * 0.28, F + 0.25, F + 1.1 + i * 0.12), up = ramp(t, F, F + 1.1), r = (74 - i * 17) * (1 + 0.5 * up);
      this.p.disc.show(T * (i % 2 ? -1 : 1), g * a * 1.5, { tex: i % 2 ? this.p.demon : this.p.holy, k: [ramp(t, 0.4 + i * 0.28, 1.2 + i * 0.28), 2.2, 0.4, 0.15], c: i % 2 ? [C.magenta, C.violet, C.ice] : cyan }).span([0, 140, 16 + i * 34 + up * (40 + i * 30)], [r, 0, 0], [0, r, 0]);
    }
    for (let i = 0; i < 4; i++) { const a = hash(i + Math.floor(t * 5) * 3) * Math.PI * 2; this.bolt(staff, [gate[0] + Math.cos(a) * 54, gate[1], gate[2] + Math.sin(a) * 54], t + i * 0.13, i + 1, 2.6, i % 2 ? C.magenta : C.cyan, g * env(t, 0.55 + i * 0.12, 1.0, F + 0.25, F + 0.75) * 0.9, 13); }

    // 解放: 閃光・歪み・光の柱・床を走る輪
    this.flash(C.cyan, g * kick(t, F, 0.07) * 0.4);
    this.shock(gate, t, F, 0.05 * g);
    this.shake += g * (0.22 * charge ** 3 + 1.1 * kick(t, F, 0.32));
    this.post.split += g * 0.007 * kick(t, F, 0.3);
    if (t > F && t < F + 0.6) this.post.zoom = { p: gate, k: 0.12 * g * kick(t, F, 0.16) };
    for (const [d, r, w] of [[0, 190, 0.05], [0.16, 150, 0.03]] as const) { const u = t - F - d; if (u > 0) this.p.ring.show(t, g * 2.4 * (1 - ramp(u, 0.1, 1.05)), { k: [1 - Math.exp(-u * 3.4), w, 1, 1], c: [C.cyan, C.violet, C.white] }).at([0, 146, 1.6], r); }
    const col = env(t, F - 0.02, F + 0.09, F + 1.0, F + 2.1);
    this.p.pillar.show(t, g * col * 0.95, { k: [1.25, 2.2, 9, 1.4], c: [C.cyan, C.violet, C.white] }).stand(foot, 50 - 14 * ramp(t, F + 0.5, F + 2), 330);
    this.p.pillar.show(t + 3, g * col * 0.8, { k: [0.9, 3.4, 5, 1], c: [C.ice, C.cyan, C.white] }).stand(foot, 21, 360);
    this.p.burst.show(t - F, g * 1.5, { a: gate, b: [0, -0.35, 0.1], k: [560, 1.5, 60, 1.7], c: [C.cyan, C.magenta, C.white] });
    this.p.stars.show(t - F - 0.04, g * 1.4, { a: gate, b: [0, -0.2, 0.3], k: [330, 2.6, 26, 6], c: [C.ice, C.violet, C.white] });
    this.p.runes.show(t, g * env(t, F, F + 0.3, F + 2, F + 3.2) * 1.5, { a: foot, k: [62, 230, 1.7, 7], c: [C.ice, C.magenta] });
    this.lit([gate[0], gate[1] - 70, gate[2] + 26], C.ice, g * 14 * kick(t, F, 0.42));
    this.lit([0, 150, 40], C.cyan, g * 5 * col);
    // 門から小さいのが飛び出していく軌跡（ぽんぽんぽん、と3回）
    for (let i = 0; i < 3; i++) {
      const u = (t - F - 0.55 - i * 0.24) / 0.75, to: V3 = [18 + i * 13, 76, 22];
      if (u <= 0 || u > 1.6) continue;
      const c = [C.gold, C.ice, C.cyan][i]!, e = Math.min(1, u);
      if (u < 1.25) this.ribbons.add(bezier(gate, [gate[0] + 30 * (i - 1), 120, gate[2] + 60], [to[0], 92, to[2] + 60], to, Math.max(0, e - 0.4), e, 18), (x) => 5.5 * x, c, (x) => g * 1.7 * x * (1 - ramp(u, 1, 1.25)));
      this.p.stars.show((u - 1) * 0.75, g, { a: to, b: [0, 0, 0.5], k: [120, 0.8, 80, 4], c: [c, c, C.white] });
    }
  }

  // ── 見開き2: 封印 ─────────────────────────────────────────────────────

  private seal(t: number | null, pull: number, g: number, at: At): void {
    const T = this.time, still = 1 - ramp(pull, 0.02, 0.12), night = ramp(pull, 0.86, 0.99);
    const eye: V3 = [0.7, 212, 65], hot = t ?? 99, red = [C.blood, C.amber, C.rose];

    // 引く前: 札の結界がゆっくり脈打つ
    if (still > 0) {
      const beat = 0.5 + 0.5 * Math.sin(T * 2.1), lock = at('gateShut.A', [0, 62, 3]);
      this.p.circle.show(T, g * still * (0.42 + 0.3 * beat), { tex: this.p.demon, k: [1, 0.35, 0.9, 0.2], c: [C.blood, C.blood, C.rose] }).at([0, 128, 1.2], 93);
      this.p.disc.show(T, g * still * (0.42 + 0.36 * beat), { tex: this.p.demon, k: [1, 0.9, 0.6, 0.2], c: [C.gold, C.blood, C.gold] }).span([lock[0], lock[1] - 7, lock[2]], [36, 0, 0], [0, 0, 36]);
      this.p.aura.show(T, g * still * 0.7, { a: [0, 212, 2], b: [40, 10, 46], k: [2.6, 11, 0.25, 8], c: [C.dusk, C.smoke, C.violet] });
      this.p.motes.show(T, g * still * 0.35, { a: [0, 128, 2], b: [150, 100, 70], k: [5, 1.5, 6], c: [C.rose, C.gold] });
      this.lit([0, 176, 60], C.blood, g * still * (0.35 + 0.6 * beat));
    }
    // 引いている間: 封印がきしみ、稲妻が漏れる
    const strain = g * env(pull, 0.03, 0.4, 0.8, 0.995);
    if (strain > 0.01) {
      for (let i = 0; i < 5; i++) { const a = hash(i * 5 + Math.floor(T * 6)) * Math.PI, L = 60 + 60 * hash(i + Math.floor(T * 6)); this.bolt([(hash(i) - 0.5) * 40, 186, 6], [Math.cos(a) * L * 1.2, 190 - 60 * hash(i * 3), 10 + Math.sin(a) * L], T + i * 0.17, i + 20, 3, i % 2 ? C.magenta : C.blood, strain, 15, 0.2); }
      this.p.embers.show(T, strain * 1.3, { a: [0, 150, 2], b: [130, 80, 130], k: [1.3, 1.7, 9], c: [C.amber, C.blood] });
      this.p.circle.show(T, strain * 1.1, { tex: this.p.demon, k: [1, 3, 1, 0.8], c: red }).at([0, 128, 1.4], 93);
      this.shake += strain * 0.16;
      this.lit([0, 170, 50], C.blood, strain * 5);
      this.post.halo = Math.max(this.post.halo, strain * 0.5);
    }
    if (night <= 0) return;

    // 引き切ったあと: 目と瘴気
    const lift = 4.5; // めくれた紙が左に重なるので、床の光はその上に置く
    const wake = t === null ? 1 : ramp(hot, 0.1, 0.55), k = g * night;
    const beats = t === null ? [] : [0.28, 1.35, 2.35, 3.35], thump = beats.reduce((s, b) => s + kick(hot, b, 0.24), 0), look = 0.75 + 0.12 * Math.sin(T * 3.1) + 0.08 * Math.sin(T * 7.7);
    this.p.circle.show(T, k * (0.6 + 0.9 * thump), { tex: this.p.demon, k: [1, 0.9, 0.9, 0.7], c: red }).at([0, 128, lift], 94);
    this.p.flare.show(T, k * wake * (0.62 * look + 1.5 * thump), { c: [C.amber, C.fire, C.cream], k: [30, 0.16, 0.12] }).at(eye, 210, 46);
    this.p.rays.show(T, k * wake * (0.3 + 1.2 * thump + 0.9 * (t === null ? 0 : env(hot, 0.2, 0.6, 3, 4.6))), { c: [C.amber, C.blood], k: [9, 3, 0.1] }).at([eye[0], eye[1] - 3, eye[2]], 190);
    this.p.aura.show(T, k * 0.85, { a: [-92, 200, 2], b: [58, 26, 92], k: [2.1, 17, 0.4, 14], c: [C.violet, C.dusk, C.magenta] });
    this.p.aura.show(T + 5, k * 0.85, { a: [92, 200, 2], b: [58, 26, 92], k: [2.1, 17, 0.4, -14], c: [C.magenta, C.dusk, C.rose] });
    this.p.aura.show(T + 9, k * (0.3 + 0.4 * thump), { a: [0, 168, 0], b: [84, 40, 34], k: [1.4, 9, 0.1, 5], c: [C.fire, C.ember, C.gold] });
    this.p.embers.show(T, k * 1.15, { a: [0, 140, 2], b: [160, 110, 150], k: [3.4, 1.8, 12], c: [C.amber, C.blood] });
    this.lit([0, 168, 60], C.fire, k * (0.9 * look + 0.9 * thump));
    this.post.halo = Math.max(this.post.halo, k * 0.22);
    for (let i = 0; i < 2; i++) { const w = Math.floor(T * 0.9 + i * 0.5), u = T * 0.9 + i * 0.5 - w; this.bolt([(hash(w) - 0.5) * 230, 196, 118], [(hash(w + 9) - 0.5) * 260, 130, 5], T, w % 50 + i * 60, 2.4, i ? C.magenta : C.violet, k * env(u, 0, 0.04, 0.16, 0.34) * 0.9, 18); }
    if (t === null || t > CUE_SECONDS.unseal) return;

    // 砕ける
    this.flash(C.blood, g * (kick(t, 0, 0.08) * 0.22 + 0.02 * thump));
    this.shake += g * (1.5 * kick(t, 0, 0.42) + 0.45 * thump);
    this.post.split += g * (0.012 * kick(t, 0, 0.35) + 0.004 * thump);
    if (t < 0.8) this.post.zoom = { p: eye, k: 0.085 * g * kick(t, 0, 0.18) };
    this.p.shards.show(t, g * 1.2, { a: [0, 186, 62], b: [64, 8, 46], k: [330, 2.6, 260, 7], c: [C.gold, C.ember] });
    this.p.shards.show(t - 0.03, g, { a: [0, 180, 62], b: [44, 8, 50], k: [420, 2.2, 230, 4.4], c: [C.rose, C.dusk] });
    this.p.burst.show(t, g * 1.6, { a: eye, b: [0, -0.6, 0.15], k: [620, 1.6, 90, 1.9], c: [C.amber, C.blood, C.cream] });
    this.p.puff.show(t, g * 0.4, { a: [0, 190, 30], b: [0, -0.5, 0.25], k: [240, 1.9, -30, 26], c: [C.dusk, C.smoke, C.blood] });
    for (const [i, b] of [0, ...beats.slice(1)].entries()) {
      const u = t - b;
      if (u > 0 && u < 1.3) this.p.ring.show(t, g * (i ? 0.9 : 2) * (1 - ramp(u, 0.15, 1.2)), { k: [1 - Math.exp(-u * 2.7), 0.045, 1.2, 1.4], c: red }).at([0, 176, lift + 0.4], 200);
      this.shock(eye, t, b, g * (i ? 0.016 : 0.06), i ? 1.1 : 1.6, i ? 0.6 : 0.8);
    }
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; this.bolt([eye[0] + s * 20, 206, 60 + 20 * hash(i)], [s * (90 + 50 * hash(i + 4)), 150 + 40 * hash(i + 8), i < 2 ? 88 : 6], t + i * 0.11, i + 40, 3.4, i % 3 ? C.blood : C.magenta, g * env(t, 0.02 + i * 0.05, 0.1 + i * 0.05, 1.4, 2.8), 14, 0.2); }
    this.lit([0, 150, 70], C.blood, g * 7 * kick(t, 0, 0.5));
  }

  // ── 見開き3: 決戦 ─────────────────────────────────────────────────────

  private battle(t: number | null, g: number, at: At): void {
    const T = this.time, mouth = at('head.A', [0, 15, 7]), brow = at('head.A', [0, 60, 5]), heart = at('chest.A', [0, 40, 6]), mage = at('party.A', [-46, 22, 0]), staff = at('party.A', [-31, 49, 3]);
    const done = t === null || t > CUE_SECONDS.battle, tamed = t === null ? 1 : ramp(t, B.tame, B.tame + 0.8);
    // 余韻: 金貨のきらめきと、あたたかい光の粒
    this.p.motes.show(T, g * 0.6 * tamed, { a: [0, 120, 2], b: [165, 110, 100], k: [4.2, 1.8, 6], c: [C.gold, C.rose] });
    this.p.circle.show(T, g * (0.22 * tamed), { tex: this.p.holy, k: [1, 0.4, 0.9, 0.3], c: [C.gold, C.amber, C.pale] }).at([0, 140, 1.2], 124);
    if (tamed > 0) this.p.hearts.show((T * 1) % 6, g * tamed * (done ? 1 : 0), { a: [mouth[0], mouth[1] - 8, 190], k: [4, 30, 90, 5], c: [C.rose] });
    if (done || t === null) return;

    const dark = env(t, 0.05, 0.7, B.final + 0.2, B.tame + 0.2);
    // 竜の背に立つ赤い大きな陣
    this.p.disc.show(T, g * dark * (0.4 + 0.5 * kick(t, B.roar, 0.5)) * (1 - ramp(t, B.final, B.final + 0.25)), { tex: this.p.demon, k: [ramp(t, 0.1, 1.2), 1, 0.8, 0.35], c: [C.blood, C.fire, C.rose] }).span([0, 258, 150], [172, 0, 0], [0, 0, 172]);
    this.p.embers.show(T, g * dark * 1.1, { a: [0, 130, 2], b: [170, 120, 190], k: [2.8, 1.8, 12], c: [C.amber, C.blood] });
    this.post.halo = Math.max(this.post.halo, g * 0.4 * Math.max(dark, 0.5));

    // 咆哮
    const roar = env(t, B.roar, B.roar + 0.08, B.roar + 0.5, B.roar + 0.95);
    for (let i = 0; i < 3; i++) this.shock(mouth, t, B.roar + i * 0.2, g * 0.028, 1.35, 0.8);
    this.shake += g * 0.45 * roar;
    if (roar > 0) this.post.zoom = { p: mouth, k: 0.055 * g * roar };
    this.p.ring.show(t, g * 1.6 * env(t, B.roar, B.roar + 0.05, B.roar + 0.4, B.roar + 1.2), { k: [1 - Math.exp(-(t - B.roar) * 2.6), 0.05, 1.3, 1.6], c: [C.amber, C.ember, C.cream] }).at([0, 130, 1.6], 205);
    this.p.puff.show(t - B.roar, g * 0.5, { a: [0, 96, 6], b: [0, -0.5, 0.1], k: [330, 1.3, -20, 17], c: [C.dusk, C.smoke, C.amber] });
    for (const s of [-1, 1]) this.p.flare.show(T, g * dark * (0.5 + 1.2 * roar) * (1 - ramp(t, B.final - 0.1, B.final + 0.1)), { c: [C.fire, C.blood, C.gold], k: [26, 0.1, 0.1] }).at(at(s < 0 ? 'head.A' : 'head.B', [s * 18, 47, 5]), 58, 17);

    // 口に火をためて、吹く
    const blow = env(t, B.breath, B.breath + 0.12, B.stop - 0.25, B.stop + 0.1), fill = env(t, B.gather, B.breath, B.breath + 0.2, B.breath + 0.5), ball: V3 = [mage[0], mage[1] - 4, 24], R = 37;
    this.p.gather.show(t - B.gather, g * 1.3 * (1 - ramp(t, B.breath, B.breath + 0.3)), { a: mouth, k: [95, 0.5, 0.42], c: [C.amber, C.gold] });
    this.p.flare.show(T, g * (1.5 * fill + 1.1 * blow), { c: [C.amber, C.fire, C.cream], k: [18, 0.24 + 0.1 * fill, 0.3] }).at(mouth, 90 + 70 * fill, 32 + 16 * fill);
    if (t < B.stop + 1.4) this.p.breath.show(t - B.breath, g * 1.7, { a: mouth, b: ball, k: [B.stop - B.breath, 0.36, 3, 19], c: [C.amber, C.ember, C.cream] });
    // BREATH と同じ曲線。いったん手前へ吹き出し、障壁には斜め上から当たる
    const arch: V3 = [mouth[0] * 0.75 + ball[0] * 0.25, ball[1] - 12, mouth[2] - 6], along = (e: number): V3 => [0, 1, 2].map((k) => (1 - e) ** 2 * mouth[k]! + 2 * e * (1 - e) * arch[k]! + e * e * ball[k]!) as unknown as V3;
    const dir: V3 = [arch[0] - ball[0], arch[1] - ball[1], arch[2] - ball[2]], len = Math.hypot(...dir), hit = along(0.8);
    if (blow > 0) {
      const to = 0.82 * ramp(t, B.breath, B.breath + 0.22), core = Array.from({ length: 13 }, (_, i): V3 => { const q = along((to * i) / 12), w = i / 6; return [q[0] + w * Math.sin(t * 31 + i * 1.5), q[1], q[2] + w * Math.sin(t * 37 + i * 1.8)]; });
      this.ribbons.add(core, (u) => 9 + 22 * u, C.fire, (u) => g * blow * 0.55 * (1 - 0.6 * u));
      this.p.burst.show((t * 1.9) % 0.52, g * blow * 1.1, { a: hit, b: [dir[0] / len, dir[1] / len, dir[2] / len + 0.2], k: [330, 0.5, 120, 1.3], c: [C.gold, C.fire, C.white] });
      this.shake += g * blow * 0.16;
      this.lit([hit[0] + 6, hit[1] - 14, hit[2] + 20], C.amber, g * blow * (3.4 + 0.3 * Math.sin(t * 43) + 0.25 * Math.sin(t * 29)));
    }
    this.lit([mouth[0], mouth[1] - 26, mouth[2]], C.amber, g * (3 * fill + 2.6 * blow + 2 * roar));

    // 障壁: 受け切って、砕ける
    const guard = env(t, B.breath - 0.35, B.breath - 0.1, B.shatter, B.shatter + 0.12);
    const ball0 = this.p.shield.show(t, g * guard * 1.15, { k: [ramp(t, B.breath - 0.35, B.breath + 0.05), blow, t, ramp(t, B.stop - 0.5, B.shatter) * 0.5], c: [C.cyan, C.blue, C.white] });
    if (ball0.mesh.visible) { ball0.stand([ball[0], ball[1], 4], R, R * 1.05); (ball0.u.uB!.value as THREE.Vector3).set(...dir); }
    this.p.circle.show(T, g * env(t, B.breath - 0.5, B.breath, B.slash, B.final), { tex: this.p.holy, k: [ramp(t, B.breath - 0.5, B.breath + 0.1), 1.8, 0.5, 0.8], c: [C.cyan, C.ice, C.magenta] }).at([ball[0], ball[1], 1.8], 41);
    this.p.shards.show(t - B.shatter, g * 1.2, { a: [ball[0], ball[1], 24], b: [R * 0.7, R * 0.6, 24], k: [240, 1.4, 150, 4.6], c: [C.ice, C.blue] });
    this.shock([ball[0], ball[1], 24], t, B.shatter, g * 0.022, 1, 0.5);
    this.p.aura.show(T, g * env(t, B.breath + 0.3, B.breath + 0.8, B.stop + 0.4, B.stop + 1.8), { a: [ball[0] + 6, ball[1] - 34, 4], b: [58, 22, 26], k: [0.9, 9, 0.12, 5], c: [C.amber, C.ember, C.cream] });

    // 反撃: 杖の先から追尾弾
    const aim = env(t, B.aim - 0.1, B.aim + 0.25, B.slash - 0.4, B.slash - 0.1), muzzle: V3 = [staff[0] + 2, staff[1] - 4, staff[2] + 6];
    this.p.disc.show(T, g * aim * 2, { tex: this.p.holy, k: [ramp(t, B.aim - 0.1, B.aim + 0.35), 3, 0.3, 0.6], c: [C.cyan, C.magenta, C.white] }).span([muzzle[0], muzzle[1] + 6, muzzle[2] + 4], [29, 6, 0], [-3, 13, 26]);
    this.p.flare.show(T, g * aim * 0.9, { c: [C.cyan, C.magenta, C.white], k: [22, 0.12, 0.3] }).at(muzzle, 60, 22);
    this.lit([muzzle[0] + 8, muzzle[1] - 18, muzzle[2] + 10], C.cyan, g * aim * 3.4);
    let struck = 0;
    for (let i = 0; i < MISSILES; i++) {
      const t0 = B.missile + i * 0.085, u = (t - t0) / 0.52, a = (i / MISSILES) * Math.PI * 2 * 2.4 + 0.6, c = [C.cyan, C.magenta, C.gold, C.violet][i % 4]!;
      if (u <= 0 || u > 2.4) continue;
      const goal: V3 = [heart[0] + (hash(i) - 0.5) * 56, heart[1] - 2, heart[2] + (hash(i + 5) - 0.35) * 90];
      const b1: V3 = [muzzle[0] + Math.cos(a) * 130, muzzle[1] - 40 + 30 * Math.sin(a * 1.7), muzzle[2] + 50 + Math.sin(a) * 80], b2: V3 = [goal[0] + Math.cos(a) * 90, goal[1] - 70, goal[2] + Math.sin(a) * 60];
      const e = Math.min(1, u ** 1.35), s = Math.max(0, Math.min(1, (u - 0.42)) ** 1.35);
      if (s < 0.99) this.ribbons.add(bezier(muzzle, b1, b2, goal, s, e, 22), (x) => 0.8 + 9 * x, c, (x) => g * 2.6 * x);
      if (u >= 1) {
        const v = (u - 1) * 0.52;
        struck += kick(v, 0, 0.1);
        this.p.burst.show(v, g * 1.3, { a: goal, b: [0, -0.7, 0.1], k: [240, 0.55, 80, 1.3], c: [c, c, C.white] });
        if (i % 3 === 0) this.say(String(1000 + Math.floor(hash(i + 3) * 8400)), [goal[0] + (i % 2 ? 30 : -26), goal[1] - 34, goal[2] + 26 + i * 2], v, 7.5, [C.white, C.pale, C.ember], 0.6, (i % 2 ? 1 : -1) * 0.07);
      }
    }
    this.shake += g * Math.min(0.5, struck * 0.22);
    this.lit([heart[0], heart[1] - 40, heart[2] + 6], C.ice, g * Math.min(4, struck * 3));

    // 斬撃: 交差する2本
    for (const [i, s] of [-1, 1].entries()) {
      const u = t - B.slash - i * 0.17;
      if (u <= 0 || u > 0.7) continue;
      const head = ramp(u, 0, 0.11), arc = Array.from({ length: 30 }, (_, k): V3 => { const a = (-0.86 + 1.72 * (k / 29) * head) * 1.0; return [heart[0] + s * Math.sin(a) * 128, heart[1] - 40 - 16 * Math.cos(a), heart[2] + 34 + a * 84 * -1 + 26 * Math.cos(a) - 14]; });
      this.ribbons.add(arc, (x) => 19 * Math.sin(Math.PI * Math.min(1, x * 0.98 + 0.01)) ** 0.8 * (1 - 0.85 * ramp(u, 0.1, 0.5)), i ? C.magenta : C.cyan, (x) => g * 2.8 * (0.25 + x) * (1 - ramp(u, 0.18, 0.62)));
      this.shake += g * 0.55 * kick(u, 0, 0.14);
      this.post.split += g * 0.004 * kick(u, 0, 0.16);
      this.p.burst.show(u - 0.05, g * 1.2, { a: [heart[0], heart[1] - 30, heart[2] + 22], b: [s * 0.8, -0.3, 0.4], k: [420, 0.6, 60, 1.4], c: [i ? C.magenta : C.cyan, C.violet, C.white] });
      this.say(i ? '12,480' : '9,999', [heart[0] + s * 58, heart[1] - 44, heart[2] + 40 - i * 16], u - 0.06, 10, [C.white, i ? C.rose : C.ice, C.dusk], 0.75, s * 0.09);
    }

    // とどめ: 金色の陣が満ちて、光の柱
    const F = B.final, load = env(t, B.charge, F, F, F + 0.05), burn = env(t, F, F + 0.07, F + 0.7, F + 1.5);
    this.p.circle.show(T, g * (env(t, B.charge - 0.1, B.charge + 0.3, F + 0.6, F + 1.6) * 1.4 + 3 * kick(t, F, 0.35)), { tex: this.p.holy, k: [ramp(t, B.charge - 0.1, F - 0.12), 2.6, 0.4, 1], c: [C.gold, C.amber, C.pale] }).at([0, 140, 1.4], 128);
    this.p.gather.show(t - B.charge, g * 1.2 * (1 - ramp(t, F, F + 0.1)), { a: brow, k: [210, 0.35, 0.36], c: [C.gold, C.white] });
    this.p.pillar.show(t, g * burn * 0.95, { k: [0.7, 2.8, 9, 1.6], c: [C.gold, C.amber, C.cream] }).stand([4, 158, 3], 104 - 40 * ramp(t, F + 0.3, F + 1.4), 460);
    this.p.pillar.show(t + 2, g * burn * 0.8, { k: [0.5, 4, 5, 1], c: [C.cream, C.gold, C.white] }).stand([4, 158, 3], 40, 480);
    for (let i = 0; i < 4; i++) this.bolt([(hash(i) - 0.5) * 150, 150, 330], [(hash(i + 3) - 0.5) * 230, 130, 6], t + i * 0.07, i + 70, 5, i % 2 ? C.pale : C.gold, g * env(t, F - 0.02, F + 0.02, F + 0.3, F + 0.75), 15, 0.13);
    for (const [d, w] of [[0, 0.055], [0.14, 0.03]] as const) { const u = t - F - d; if (u > 0 && u < 1.3) this.p.ring.show(t, g * 2.8 * (1 - ramp(u, 0.1, 1.2)), { k: [1 - Math.exp(-u * 3), w, 1.2, 1], c: [C.gold, C.amber, C.white] }).at([0, 140, 1.7], 215); }
    this.flash(C.gold, g * kick(t, F, 0.08) * 0.6);
    this.shock([4, 150, 110], t, F, g * 0.075, 1.7, 0.85);
    this.shake += g * (0.3 * load ** 2 + 1.2 * kick(t, F, 0.32));
    this.post.split += g * 0.013 * kick(t, F, 0.35);
    if (t > F && t < F + 0.9) this.post.zoom = { p: [4, 150, 120], k: 0.17 * g * kick(t, F, 0.22) };
    this.p.burst.show(t - F, g * 1.7, { a: [4, 140, 120], b: [0, -0.35, 0.2], k: [760, 1.7, 90, 2.1], c: [C.gold, C.amber, C.white] });
    this.p.stars.show(t - F - 0.05, g * 1.5, { a: [4, 130, 130], b: [0, -0.3, 0.3], k: [470, 2.4, 60, 7], c: [C.pale, C.amber, C.white] });
    this.lit([4, 70, 120], C.gold, g * (16 * kick(t, F, 0.5) + 3 * load));
    this.say('CRITICAL!', [4, 84, 214], t - F - 0.1, 12, [C.white, C.gold, C.ember], 1.0, -0.05);
    this.say('99,999', [4, 82, 184], t - F - 0.18, 19, [C.white, C.gold, C.ember], 1.0, -0.05);

    // なついた
    for (const s of [-1, 1]) this.p.coins.show(t - B.tame + 0.25, g, { a: [s * 104, 96, 8], k: [1.0, 120, 78, 3.7], c: [C.gold] });
    this.p.hearts.show(t - B.tame, g * (1 - ramp(t, 11, 11.4)), { a: [mouth[0], mouth[1] - 8, 176], k: [0.9, 52, 96, 8.5], c: [C.rose] });
    this.say('でっかいのが なついた！', [2, 40, 82], t - B.tame - 0.35, 12, [C.white, C.rose, C.dusk], 1.6, -0.03);
  }

  // ── 紙を押したときの魔法 ──────────────────────────────────────────────

  private cast(t: number, g: number, c: Cue, foe: boolean): void {
    const p = c.pos!, n = c.n ?? 0, front: V3 = [p[0], p[1] - 5, p[2]], [a, b, w] = ([[C.amber, C.ember, C.cream], [C.ice, C.blue, C.white], [C.pale, C.violet, C.white], [C.magenta, C.violet, C.white]] as const)[n % 4]!, H = 0.24;
    this.p.disc.show(this.time, g * env(t, 0, 0.12, 0.5, 0.95) * 1.7, { tex: n % 2 ? this.p.holy : this.p.demon, k: [ramp(t, 0, 0.24), 4, 0.3, 0.5], c: [a, w, a] }).span(front, [24 + 10 * ramp(t, H, 0.9), 0, 0], [0, 0, 24 + 10 * ramp(t, H, 0.9)]);
    this.p.flare.show(t, g * (1.8 * kick(t, H, 0.16) + 0.5 * env(t, 0, 0.2, H, H + 0.05)), { c: [a, b, w], k: [18, 0.2, 0.4] }).at(front, 96, 34);
    this.p.burst.show(t - H, g * 1.5, { a: front, b: [0, -0.5, 0.2], k: [n % 4 === 1 ? 250 : 380, 0.95, n % 4 === 0 ? -40 : 130, 1.6], c: [a, b, w] });
    if (n % 4 === 0) this.p.puff.show(t - H, g * 0.6, { a: front, b: [0, -0.3, 0.7], k: [100, 0.9, -90, 8.5], c: [C.amber, C.ember, C.gold] });
    if (n % 4 === 1) this.p.shards.show(t - H, g * 1.3, { a: front, b: [10, 4, 10], k: [230, 1.3, 190, 5.4], c: [C.ice, C.blue] });
    if (n % 4 === 2) for (let i = 0; i < 2; i++) this.bolt([p[0] + (hash(n + i) - 0.5) * 60, p[1] - 6, p[2] + 190], front, t + i * 0.05, n + i, 5, C.pale, g * env(t, H - 0.03, H, H + 0.16, H + 0.4), 18, 0.12);
    if (n % 4 === 3) this.p.stars.show(t - H, g * 1.4, { a: front, b: [0, -0.4, 0.4], k: [240, 1.4, 70, 6], c: [C.rose, C.violet, C.white] });
    this.shock(front, t, H, g * 0.016, 0.8, 0.45);
    this.shake += g * 0.4 * kick(t, H, 0.16);
    this.lit([p[0], p[1] - 26, p[2] + 8], a, g * 7 * kick(t, H, 0.22));
    this.post.halo = Math.max(this.post.halo, g * 0.15 * env(t, H, H + 0.05, 0.5, 1));
    if (!foe) return;
    const crit = n % 5 === 4;
    if (crit) this.say('CRITICAL!', [front[0], front[1] - 24, front[2] + 52], t - H, 10, [C.white, C.gold, C.ember], 0.7);
    this.say(String(Math.floor((crit ? 30000 : 1200) + hash(n * 3 + 1) * (crit ? 60000 : 8000))).replace(/\B(?=(\d{3})+$)/, ','), [front[0], front[1] - 24, front[2] + 28], t - H - 0.03, crit ? 17 : 13, [C.white, crit ? C.gold : a, C.ember], 0.7, (hash(n) - 0.5) * 0.2);
  }
}
