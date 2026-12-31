/** モードC: 3見開きの仕掛け絵本。時間とともに変わる値（めくり・タブ・電車・花びら・光・構図）をまとめて持つ。 */
import * as THREE from 'three';
import { type LightName, type V3, DEG, clamp, pullStroke, solveBook, spreadGap } from '../core/index.ts';
import type { BookView, ViewState } from '../view/bookView.ts';
import { S } from '../view/stage.ts';
import { type Orbit, type Pad, Framing, mixOrbit, spreadHeight } from './framing.ts';
import { BookNav, smoother } from './nav.ts';
import { type Caster, Spells } from './spells.ts';
import { Wishes } from './wishes.ts';

export type Weights = Partial<Record<LightName, number>>;
export interface Tick {
  view: ViewState;
  lights: Weights;
  orbit: Orbit;
  moving: boolean;
  /** 紙が大きく動いている（めくり・タブ） */
  fast: boolean;
}

/** 見開きの光。タブを引くと lightPulled へ移る */
export function lightWeights(from: LightName, pulled: LightName | undefined, pull: number): Weights {
  const k = pulled ? smoother((pull - 0.22) / 0.62) : 0;
  return pulled && pulled !== from ? { [from]: 1 - k, [pulled]: k } : { [from]: 1 };
}
export const mixWeights = (a: Weights, b: Weights, t: number): Weights => {
  const out: Weights = {};
  for (const [w, k] of [[a, 1 - t], [b, t]] as const) for (const [n, v] of Object.entries(w) as [LightName, number][]) out[n] = (out[n] ?? 0) + v * k;
  return out;
};

/** 表紙の開き具合 x に応じた、閉じた本の光 → 見開きの光 の移り具合 */
export const coverLight = (x: number): number => smoother((x - 0.12) / 0.6);

type Grab =
  | { kind: 'leaf'; key: 'x' | 't'; r: number; y: number; phi: number; lo: number; hi: number; v: number; to: THREE.Vector2 | null }
  | { kind: 'pull'; dir: THREE.Vector2; from: number; at: THREE.Vector2 };

export class Storybook {
  readonly nav: BookNav;
  light: LightName | 'auto' = 'auto';
  pull = 0;
  private pullTo: number | null = null;
  private pullFrom = 0;
  private pullTime = 0;
  private pullSpan = 1;
  private pullThen: (() => void) | null = null;
  /** 電車: 0=左の端, 0.5=駅, 1=右の端 */
  private train = 0;
  private trainRun: { to: number; time: number; from: number; dur: number; then?: () => void } | null = null;
  private trainShown = false;
  private clock = 0;
  private flow = 1;
  private awake = 0;
  private readonly frames: Framing[];
  private weights: Weights = { morning: 1 };
  private grab: Grab | null = null;
  /** 演出つきの本だけが持つ */
  readonly spells: Caster | null;
  /** 押し始めた場所が立っている紙だったとき: その点と、つかむ前のページ */
  private aim: { at: V3; frame: string; x: number; j: number; t: number } | null = null;

  constructor(readonly view: BookView) {
    const { book, spreads } = view.scene;
    this.nav = new BookNav(spreads.length);
    this.spells = !view.fx ? null : spreads.some((s) => s.deck) ? new Wishes() : new Spells();
    this.frames = spreads.map((s) => new Framing(book, spreadHeight(s)));
  }

  get spreads() {
    return this.view.scene.spreads;
  }
  /** 主に見えている見開きの、実際の開き角 [rad] */
  get theta(): number {
    return this.view.pose?.gutters[this.nav.current]?.angle ?? 0;
  }
  get thetaRange(): [number, number] {
    const { book } = this.view.scene, j = this.nav.current;
    const top = solveBook(book, this.spreads, { turn: this.spreads.map((_, i) => (i <= j ? 1 : 0)) }).gutters[j]!.angle;
    return [spreadGap(book, this.spreads[j]!), top];
  }

  /** 何か触られたら、止まっていた時間をまた流す */
  wake(): void {
    this.awake = 0;
  }
  setOpen(x: number): void {
    this.wake();
    this.nav.stop();
    if (this.nav.t > 0) { this.nav.t = Math.round(this.nav.t); this.nav.commit(); }
    this.nav.x = clamp(x, 0, 1);
  }
  goto(k: number): void {
    this.wake();
    this.nav.goto(k);
  }
  close(): void {
    this.wake();
    this.nav.close();
  }
  toggleOpen(): void {
    this.wake();
    if (this.nav.t > 0 || this.nav.x > 0.5) this.nav.close();
    else this.nav.goto(this.nav.j);
  }
  /** 前後の見開きへ。最初より前は本を閉じる */
  step(d: 1 | -1): void {
    const { nav } = this;
    if (nav.x < 0.5) { if (d > 0) this.goto(nav.j); return; }
    if (nav.current + d < 0) { this.wake(); nav.close(); return; }
    this.goto(nav.current + d);
  }
  setPull(v: number): void {
    this.wake();
    this.pullTo = this.pullThen = null;
    this.pull = clamp(v, 0, 1);
  }
  /** seconds: 端から端まで動かすときの長さ, then: 着いたらすること */
  animatePull(to: number, seconds = (to > 0.5 && this.spells?.pullSeconds) || 2, then: (() => void) | null = null): void {
    this.wake();
    this.pullTo = to;
    this.pullFrom = this.pull;
    this.pullTime = 0;
    this.pullSpan = Math.min(0.5, seconds / 4) + (seconds - Math.min(0.5, seconds / 4)) * Math.abs(to - this.pull);
    this.pullThen = then;
  }
  /** タブを押した: 引く、または戻す */
  tapPull(): void {
    if (this.pull <= 0.5) this.animatePull(1);
    else if (this.spells?.again) this.animatePull(0, 0.9, () => this.animatePull(1));
    else this.animatePull(0);
  }

  // ── つかむ ──────────────────────────────────────────────────────────

  /** クリックした場所に応じて、タブかページをつかむ。つかめなければ false（カメラ操作に回す） */
  pointerDown(p: THREE.Vector2, cam: THREE.PerspectiveCamera, size: THREE.Vector2): boolean {
    const hit = this.pick(p, cam), nav = this.nav;
    this.aim = hit?.stand ? { at: hit.at, ...hit.stand, j: nav.j, t: nav.t } : null;
    if (!hit) return false;
    this.wake();
    if (hit.tab) {
      const j = nav.current, m = this.spreads[j]!.mechanisms.find((q) => q.type === 'pullflip');
      const f = m ? this.view.solved[j]?.frames.get(`${m.id}.tab`) : undefined;
      if (f && m?.type === 'pullflip') {
        const a = this.screen([f.o[0], f.o[1], f.o[2]], cam, size);
        const L = pullStroke({ ...m, gap: m.gapDeg * DEG });
        const b = this.screen([f.o[0] + f.x[0] * L, f.o[1] + f.x[1] * L, f.o[2] + f.x[2] * L], cam, size);
        this.pullTo = this.pullThen = null;
        this.grab = { kind: 'pull', dir: b.sub(a), from: this.pull, at: this.px(p, size) };
        return true;
      }
    }
    nav.stop();
    const o = this.view.pose.origin, q = hit.at;
    const phi = Math.atan2(q[2] - o[2], q[0]), r = clamp(Math.hypot(q[0], q[2] - o[2]), 40, this.view.scene.book.pageWidth);
    // どの葉をつかんだか: 開き切った本の右ページ → 次へ、左ページ → 前へ。途中や閉じた本は表紙ごと動かす
    let key: 'x' | 't' = 'x';
    if (nav.t > 0) key = 't';
    else if (nav.x > 0.98) {
      const left = phi > Math.PI / 2;
      if (!left && nav.j < nav.n - 1) { key = 't'; nav.t = 1e-6; }
      else if (left && nav.j > 0) { key = 't'; nav.regrabBack(); }
      else if (!left) return false;
    }
    const leaf = key === 'x' ? nav.j : nav.j + 1;
    const at = (v: number): number => solveBook(this.view.scene.book, this.spreads, { turn: this.spreads.map((_, i) => (key === 'x' ? (i <= nav.j ? v : 0) : i <= nav.j ? 1 : i === leaf ? v : 0)) }).leaves[leaf]!.lower;
    this.grab = { kind: 'leaf', key, r, y: q[1], phi, lo: at(0), hi: at(1), v: 0, to: null };
    return true;
  }

  pointerMove(p: THREE.Vector2, cam: THREE.PerspectiveCamera, size: THREE.Vector2): void {
    const g = this.grab;
    if (!g) return;
    this.wake();
    const m = this.px(p, size);
    if (g.kind === 'pull') {
      this.pull = clamp(g.from + m.clone().sub(g.at).dot(g.dir) / g.dir.lengthSq(), 0, 1);
      return;
    }
    g.to = m;
    this.cam = cam;
    this.size.copy(size);
  }
  private cam: THREE.PerspectiveCamera | null = null;
  private readonly size = new THREE.Vector2();

  /** つかんだ点（のどから r, 奥行き y）が画面上でカーソルに最も近くなる角度へ、葉を寄せる */
  private followPointer(dt: number): void {
    const g = this.grab;
    if (g?.kind !== 'leaf' || !g.to || !this.cam) return;
    const o = this.view.pose.origin;
    let best = Infinity, phi = g.phi;
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI;
      const s = this.screen([g.r * Math.cos(a), g.y, o[2] + g.r * Math.sin(a)], this.cam, this.size);
      const e = s.distanceToSquared(g.to) + ((a - g.phi) * this.size.y * 0.05) ** 2;
      if (e < best) { best = e; phi = a; }
    }
    g.phi += (phi - g.phi) * (1 - Math.exp(-dt * 16));
    const v = clamp((g.phi - g.lo) / (g.hi - g.lo), g.key === 't' ? 1e-6 : 0, 1);
    g.v += ((v - this.nav[g.key]) / Math.max(dt, 0.004) - g.v) * 0.3;
    this.nav[g.key] = v;
  }

  pointerUp(moved: boolean): void {
    const g = this.grab;
    this.grab = null;
    if (!g) return;
    if (g.kind === 'pull') {
      if (!moved) this.tapPull();
      else if (this.pull > 0.6) this.animatePull(1);
      else if (this.pull < 0.25) this.animatePull(0);
      return;
    }
    const nav = this.nav;
    if (moved) { nav.settle(g.v); return; }
    // 動かさずに離した = クリック。つかんだ葉を反対側へ送る
    if (g.key === 'x') { if (nav.x > 0.5) nav.close(); else nav.goto(nav.j); }
    else if (nav.t < 0.5) nav.goto(nav.j + 1);
    else nav.goto(nav.j);
  }

  /** 演出がひと区切りしたときの案内。無ければ空 */
  get hint(): string {
    return this.nav.x > 0.99 && !this.nav.busy && !this.grab ? (this.spells?.hint(this.clock) ?? '') : '';
  }
  /** 押し始めた場所が立っている紙で、動かさずに離したなら、そこに魔法をかける（星呼びの書では、しゃべる・呼び直す）。押した拍子につかんだページは元に戻す */
  cast(): boolean {
    const { aim, nav } = this;
    if (!aim) return false;
    this.grab = null;
    nav.stop();
    [nav.j, nav.t] = [aim.j, aim.t];
    if (nav.x < 1) nav.goto(nav.j);
    this.wake();
    this.spells!.cast(this.clock, aim.at, aim.frame, aim.x);
    return true;
  }

  /** カーソルの下にあるもの（'pull' = タブ, 'page' = めくれる紙, 'cast' = 魔法をかけられる紙） */
  hover(p: THREE.Vector2, cam: THREE.PerspectiveCamera): 'pull' | 'page' | 'cast' | null {
    const h = this.pick(p, cam);
    return h ? (h.tab ? 'pull' : h.stand ? 'cast' : 'page') : null;
  }

  private readonly rc = new THREE.Raycaster();
  private pick(p: THREE.Vector2, cam: THREE.PerspectiveCamera): { at: V3; tab: boolean; stand: { frame: string; x: number } | null } | null {
    this.rc.setFromCamera(p, cam);
    const h = this.rc.intersectObjects(this.view.pickables(), true)[0];
    if (!h) return null;
    const q = this.view.root.worldToLocal(h.point.clone());
    const { nav } = this, part = this.spells && nav.t < 0.01 && nav.x > 0.97 ? this.view.spreads[nav.current]?.parts.find((x) => x.mesh === h.object) : null;
    return { at: [q.x, q.y, q.z], tab: this.view.pullTabs.includes(h.object), stand: part && !part.frame.startsWith('flip.') ? { frame: part.frame, x: h.object.worldToLocal(h.point.clone()).x } : null };
  }
  private px(p: THREE.Vector2, size: THREE.Vector2): THREE.Vector2 {
    return new THREE.Vector2(((p.x + 1) / 2) * size.x, ((1 - p.y) / 2) * size.y);
  }
  private screen(v: V3, cam: THREE.PerspectiveCamera, size: THREE.Vector2): THREE.Vector2 {
    const H = this.view.scene.book.pageHeight;
    const q = new THREE.Vector3(v[0] * S, v[2] * S, (H / 2 - v[1]) * S).project(cam);
    return this.px(new THREE.Vector2(q.x, q.y), size);
  }

  // ── 毎フレーム ──────────────────────────────────────────────────────

  /** 電車をクリック / 見開き1を開いたとき */
  private runTrain(to: number, dur: number, then?: () => void): void {
    this.trainRun = { to, from: this.train, time: 0, dur, ...(then ? { then } : {}) };
  }

  update(dt: number, aspect: number, pad: Pad): Tick {
    const nav = this.nav;
    this.followPointer(dt);
    let moving = nav.update(dt) || this.grab !== null;
    const fast = moving || this.pullTo !== null;
    const { book } = this.view.scene;
    const pose = solveBook(book, this.spreads, nav.state);
    const cur = nav.current, spec = this.spreads[cur]!, open = pose.gutters[cur]!.angle / this.thetaRangeOf(cur);

    if (this.pullTo !== null) {
      this.pullTime += dt;
      const u = clamp(this.pullTime / this.pullSpan, 0, 1);
      this.pull = this.pullFrom + (this.pullTo - this.pullFrom) * smoother(u);
      if (u >= 1) { const then = this.pullThen; this.pullTo = this.pullThen = null; then?.(); }
      moving = true;
    }
    // 電車は、見開きが開き切ると左から駅へ入ってくる
    if (spec.train && open > 0.97 && !this.trainShown && (!this.spells || this.clock - (this.spells.cues.find((c) => c.kind === 'summon')?.at ?? Infinity) > 2.4)) { this.trainShown = true; this.train = 0; this.runTrain(0.5, 5.2); }
    if (!spec.train || open < 0.5) { this.trainShown = false; }
    if (this.trainRun) {
      const r = this.trainRun;
      r.time += dt;
      const u = clamp(r.time / r.dur, 0, 1);
      this.train = r.from + (r.to - r.from) * (u * u * (3 - 2 * u));
      if (u >= 1) { this.trainRun = null; r.then?.(); }
      moving = true;
    }
    // 花びらと豆電球の揺らぎ。しばらく触られなければ時間を止め、写真のように仕上げる
    this.awake += dt;
    this.spells?.update(this.clock, spec.id, nav.t > 1e-3 && nav.t < 0.999 ? 0 : open, this.pull); // つかんだだけのページは、めくり始めと数えない
    const lively = !!this.spells || (spec.confetti && open > 0.6) || (this.stageBulbs > 0.4 && open > 0.3);
    const want = this.awake < (this.spells ? 45 : 16) ? 1 : 0;
    this.flow += (want - this.flow) * (1 - Math.exp(-dt * 1.6));
    if (this.flow < 0.004) this.flow = 0;
    this.clock += dt * this.flow;
    if (lively && this.flow > 0) moving = true;

    const lit = (j: number): Weights => {
      const s = this.spreads[j]!;
      return lightWeights(s.light ?? 'morning', s.lightPulled, this.pull);
    };
    const goal = this.light !== 'auto' ? { [this.light]: 1 } : nav.t > 0 ? mixWeights(lit(nav.j), lit(nav.j + 1), smoother(nav.t)) : book.light ? mixWeights({ [book.light]: 1 }, lit(nav.j), coverLight(nav.x)) : lit(nav.j);
    if (this.approach(goal, dt)) moving = true;

    const orbit = nav.t > 0
      ? ((): Orbit => {
          const o = mixOrbit(this.frames[nav.j]!.at(Math.PI * 0.97, aspect, pad), this.frames[nav.j + 1]!.at(Math.PI * 0.97, aspect, pad), smoother(nav.t));
          const lift = Math.sin(Math.PI * nav.t);
          return { ...o, dist: o.dist * (1 + 0.07 * lift), az: o.az * (1 - lift), target: [o.target[0], o.target[1], o.target[2] + 14 * lift] };
        })()
      : this.frames[nav.j]!.at(Math.max(0, pose.gutters[nav.j]!.angle), aspect, pad);
    const cj = this.spreads.findIndex((s) => s.confetti);
    const confetti = cj >= 0 ? smoother((this.openness(cj, pose) - 0.72) / 0.28) : 0;
    // スライダーや外からの操作でも確実に描き直す
    const now = [nav.j, nav.x, nav.t, this.pull, this.train].join();
    if (now !== this.seen) { this.seen = now; moving = true; }
    return { view: { book: nav.state, spread: this.spreads.map(() => ({ pull: this.pull, train: this.train })), time: this.clock, confetti, ...(this.spells ? { fx: { time: this.clock, cues: this.spells.cues } } : {}), ...(this.spells?.faces ? { faces: this.spells.faces(this.clock) } : {}) }, lights: this.weights, orbit, moving, fast };
  }

  private openness(j: number, pose: ReturnType<typeof solveBook>): number {
    return pose.gutters[j]!.angle / this.thetaRangeOf(j);
  }
  private readonly tops = new Map<number, number>();
  private thetaRangeOf(j: number): number {
    let v = this.tops.get(j);
    if (v === undefined) {
      v = solveBook(this.view.scene.book, this.spreads, { turn: this.spreads.map((_, i) => (i <= j ? 1 : 0)) }).gutters[j]!.angle;
      this.tops.set(j, v);
    }
    return v;
  }
  /** いまの照明に含まれる豆電球の強さ（おおよそ） */
  private get stageBulbs(): number {
    return this.weights.night ?? 0;
  }
  /** 照明はタブに直結させつつ、切り替えボタンでは 0.5 秒ほどでなじませる */
  private approach(goal: Weights, dt: number): boolean {
    const k = this.light === 'auto' && !this.fading ? 1 : 1 - Math.exp(-dt * 7);
    let gap = 0;
    const next: Weights = {};
    for (const n of ['morning', 'sunset', 'night'] as const) {
      const a = this.weights[n] ?? 0, b = goal[n] ?? 0;
      const v = Math.abs(b - a) < 0.002 ? b : a + (b - a) * k;
      gap = Math.max(gap, Math.abs(v - a));
      if (v > 0) next[n] = v;
      if (v !== b) gap = Math.max(gap, 0.002);
    }
    this.weights = next;
    if (gap === 0) this.fading = false;
    return gap > 0;
  }
  private fading = false;
  private seen = '';
  setLight(l: LightName | 'auto'): void {
    this.wake();
    this.light = l;
    this.fading = true;
  }
}
