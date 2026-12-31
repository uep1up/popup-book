/**
 * 演出（ゲームのVFX）の舞台。どの本にも共通の、部品の在庫・照明・画面効果・ページのすき間からもれる光を持つ。
 * 本ごとの見せ場は、これを継いだ grimoire.ts と gacha.ts が描く。
 *
 * 紙の仕掛けには手を触れず、光だけを重ねる。いつ何が起きたか（Cue）と時刻から、毎コマすべてを計算し直す。
 */
import * as THREE from 'three';
import { solveBook, openAt } from '../../core/book.ts';
import { type Frame, type V3, toWorld } from '../../core/vec.ts';
import type { BookView, ViewState } from '../bookView.ts';
import type { CameraPose } from '../camera.ts';
import type { CueKind, FxInput } from './cues.ts';
import { type Label, labelTexture } from './art.ts';
import { Particles, Panel, Pool, Ribbons, type Rgb, type Uniforms, boltPath, env, hash, noiseTexture, ramp, rgb } from './kit.ts';
import { AURA, BREATH, BURST, COINS, GATHER, HEARTS, ORBIT, RISE, SHARDS, TRAIL } from './motions.ts';
import { CIRCLE, FLARE, LABEL, LEAK, PILLAR, RAYS, RING, SHIELD, VORTEX } from './panels.ts';

/** 画面全体にかける効果 */
export interface Post {
  /** 空気のゆがみ: 中心・画面の高さに対する半径・強さ */
  shocks: { p: V3; r: number; k: number }[];
  /** 中心へ流れるぼけ */
  zoom: { p: V3; k: number } | null;
  /** 色ずれ */
  split: number;
  flash: THREE.Color;
  /** 光のにじみの上乗せ */
  halo: number;
}

/** 光の色 */
export const C = {
  cyan: rgb('#46d8ff', 1.5), ice: rgb('#a8f0ff', 1.6), blue: rgb('#2c5cff', 1.6), violet: rgb('#8a4dff', 1.7), magenta: rgb('#ff4fb4', 1.6), white: rgb('#ffffff', 2),
  gold: rgb('#ffc04a', 1.7), amber: rgb('#ff8a1e', 1.7), fire: rgb('#ff4a12', 1.8), ember: rgb('#c41e08', 1.4), blood: rgb('#ff1f3a', 1.7), dusk: rgb('#5a1a8c', 1.2), cream: rgb('#fff0c4', 2), rose: rgb('#ff7fa8', 1.4), smoke: rgb('#2a1838', 1), pale: rgb('#ffe9a8', 1.6),
};

/** 見開きの紙の上の点（'<機構>.<面>', 面の中の座標）→ book 座標 */
export type At = (frame: string, p: V3) => V3;
/** 開いている見開き */
export interface Page {
  id: string;
  /** タブの引き具合 0–1 */
  pull: number;
  /** 演出の濃さ 0–1。開き切ると 1 */
  open: number;
  at: At;
  /** その種類の、いちばん新しい Cue からの秒。まだ起きていなければ null */
  last: (kind: CueKind) => number | null;
}
/** 本ごとの図柄。holy・demon は回る陣（RGB に3つの輪）、glyphs は横に8つ並んだ記号 */
export interface Emblems { holy: THREE.Texture; demon: THREE.Texture; glyphs: THREE.Texture }

/** 部品の名前。在庫の数は、本ごとに変えられる */
export type Part = 'gather' | 'burst' | 'stars' | 'motes' | 'embers' | 'runes' | 'breath' | 'aura' | 'puff' | 'shards' | 'coins' | 'hearts' | 'trail' | 'circle' | 'disc' | 'pillar' | 'ring' | 'vortex' | 'leak' | 'flare' | 'rays' | 'label' | 'shield';

export abstract class Fx {
  readonly group = new THREE.Group();
  readonly post: Post = { shocks: [], zoom: null, split: 0, flash: new THREE.Color(0, 0, 0), halo: 0 };
  protected shake = 0;
  protected time = 0;
  /** 画面の揺れと閃光を弱める（動きを減らす設定のとき） */
  gentle = false;
  private readonly tops: number[];
  protected readonly shared: Uniforms;
  private readonly textures: THREE.Texture[] = [];
  private readonly labels = new Map<string, Label>();
  private readonly lamps: THREE.PointLight[];
  private lamp = 0;
  protected readonly ribbons: Ribbons;
  private readonly pools: Pool<Particles | Panel>[] = [];
  protected readonly p;
  /** 本ごとに足す部品を作る */
  protected readonly make;

  constructor(protected readonly view: BookView, { holy, demon, glyphs: runes }: Emblems, stock: Partial<Record<Part, number>> = {}) {
    const { book, spreads } = view.scene;
    this.tops = spreads.map((_, j) => solveBook(book, spreads, openAt(spreads.length, j, 1)).gutters[j]!.angle);
    const noise = noiseTexture();
    this.textures.push(noise, holy, demon, runes);
    this.shared = { uNoise: { value: noise }, uGO: { value: new THREE.Vector3() }, uGA: { value: new THREE.Vector3(1, 0, 0) }, uGB: { value: new THREE.Vector3(1, 0, 0) } };
    const s = this.shared, pool = <T extends Particles | Panel>(n: number, mk: () => T): Pool<T> => {
      const q = new Pool(Array.from({ length: n }, mk), mk());
      q.items.forEach((x) => this.group.add(x.mesh));
      this.pools.push(q as unknown as Pool<Particles | Panel>);
      return q;
    };
    type Dot = ConstructorParameters<typeof Particles>[1];
    const dots = (k: number, n: number, sprite: Dot['sprite'], body: string, span?: Dot['span'], order = 12): Pool<Particles> => pool(k, () => new Particles(s, { n, sprite, body, order, tex: runes, ...(span ? { span } : {}) }));
    const face = (k: number, mount: 'plane' | 'ground' | 'face' | 'tube', frag: string, order = 11): Pool<Panel> => pool(k, () => new Panel(s, mount, frag, { order }));
    const burst: Dot['span'] = (k) => k[1]!, pour: Dot['span'] = (k) => k[0]! + 2.45;
    this.make = { dots, face };
    const n = (part: Part, usual: number): number => stock[part] ?? usual;
    this.p = {
      holy, demon,
      gather: dots(n('gather', 2), 320, 'streak', GATHER, (k) => k[1]! + 1.3 * k[2]!), burst: dots(n('burst', 9), 230, 'streak', BURST, burst), stars: dots(n('stars', 5), 70, 'star', BURST, burst), motes: dots(n('motes', 2), 190, 'glow', RISE), embers: dots(n('embers', 2), 240, 'glow', RISE),
      runes: dots(n('runes', 2), 34, 'rune', ORBIT), breath: dots(n('breath', 1), 900, 'flame', BREATH, (k) => k[0]! + 1.9 * k[1]!, 13), aura: dots(n('aura', 3), 110, 'flame', AURA, undefined, 10), puff: dots(n('puff', 4), 60, 'flame', BURST, burst, 10),
      shards: dots(n('shards', 3), 90, 'shard', SHARDS, burst), coins: dots(n('coins', 2), 70, 'coin', COINS, pour), hearts: dots(n('hearts', 2), 16, 'heart', HEARTS, pour), trail: dots(n('trail', 2), 420, 'glow', TRAIL),
      circle: face(n('circle', 5), 'ground', CIRCLE, 9), disc: face(n('disc', 6), 'plane', CIRCLE), pillar: face(n('pillar', 3), 'tube', PILLAR), ring: face(n('ring', 6), 'ground', RING, 9), vortex: face(n('vortex', 1), 'plane', VORTEX, 8),
      leak: face(n('leak', 10), 'plane', LEAK, 9), flare: face(n('flare', 9), 'face', FLARE, 15), rays: face(n('rays', 1), 'face', RAYS, 10), label: face(n('label', 9), 'face', LABEL, 16),
      shield: pool(n('shield', 1), () => new Panel(s, 'tube', SHIELD, { order: 12, geometry: new THREE.SphereGeometry(1, 48, 32).rotateX(Math.PI / 2) })),
    };
    this.ribbons = new Ribbons(s);
    this.group.add(this.ribbons.mesh);
    // 紙を照らす光。数は固定（増減するとシェーダーが作り直される）
    this.lamps = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 5.5, 2));
    this.group.add(...this.lamps);
    view.root.add(this.group);
  }

  protected label(text: string): Label {
    let l = this.labels.get(text);
    if (!l) this.labels.set(text, (l = labelTexture(text)));
    return l;
  }

  /** 部屋を暗くする量 0〜1。照明は姿勢より先に決まるので、これだけ別に求める */
  abstract darkness(f: FxInput): number;
  /** 豆電球の明るさ 0〜1 */
  abstract bulbs(state: ViewState, f: FxInput): number;
  /** 開いている見開きの見せ場 */
  protected abstract scene(page: Page, f: FxInput): void;
  /** 閉じた表紙の光。k: 強さ, phi: 表紙の角度, o: のど */
  protected abstract cover(t: number, k: number, phi: number, o: V3): void;
  /** 見開き j のすき間からもれる光の色 */
  protected abstract leakColors(j: number): readonly [Rgb, Rgb, Rgb];

  // ── 1コマ ─────────────────────────────────────────────────────────────

  private begin(): void {
    for (const p of this.pools) p.reset();
    this.ribbons.begin();
    this.post.shocks.length = 0;
    this.post.zoom = null;
    this.post.split = this.post.halo = this.shake = 0;
    this.post.flash.setRGB(0, 0, 0);
    for (const l of this.lamps) l.intensity = 0;
    this.lamp = 0;
  }

  /** 演出なし（下ごしらえの1枚など） */
  hide(): void {
    this.begin();
  }
  /** 全部の部品を1度だけ描かせて、初めて使うときの引っかかりをなくす */
  warm(): void {
    this.begin();
    for (const p of this.pools) for (const x of p.items) { x.mesh.visible = true; x.u.uGain!.value = 0.003; x.u.uT!.value = 0.5; }
    this.ribbons.add([[0, 100, 40], [10, 100, 60], [0, 100, 80]], 1, C.cyan, 0.003);
    this.ribbons.end();
  }

  update(state: ViewState, f: FxInput): void {
    this.begin();
    const { view } = this, { pose, solved } = view, t = this.time = f.time;
    const o = pose.origin, n = view.spreads.length;
    const ratio = pose.gutters.map((g, j) => Math.min(1, g.angle / this.tops[j]!));
    // 主に見えている見開きの床
    const cur = ratio.indexOf(Math.max(...ratio)), sol = solved[cur];
    if (sol) {
      const A = sol.frames.get('page.A')!, P = sol.frames.get('page.B')!;
      (this.shared.uGO!.value as THREE.Vector3).set(...A.o);
      (this.shared.uGA!.value as THREE.Vector3).set(...A.x);
      (this.shared.uGB!.value as THREE.Vector3).set(...P.x);
    }
    this.cover(t, (f.cover ?? 1) * (1 - ramp(ratio.reduce((a, b) => Math.max(a, b), 0), 0.03, 0.4)), pose.leaves[0]!.lower, o);
    // ひらきかけの見開きからもれる光
    for (let j = 0; j < n; j++) this.leaks(t, j, ratio[j]!, pose.gutters[j]!.angle, pose.leaves[j + 1]!.upper, o);
    // めくれている葉の縁
    pose.leaves.slice(0, n).forEach((l) => {
      const a = l.lower / Math.PI, k = Math.sin(Math.PI * Math.min(1, Math.max(0, (a - 0.04) / 0.92)));
      if (k > 0.03) this.p.trail.show(t, k * 1.1, { a: o, b: [l.lower, 0.5 * k, view.scene.book.pageWidth + 2], k: [view.scene.book.pageHeight - 8], c: [C.pale, C.violet] });
    });
    const open = ramp(ratio[cur]!, 0.94, 0.995);
    if (sol && open > 0) {
      const at = (k: string, p: V3): V3 => toWorld(sol.frames.get(k) as Frame, p);
      const last = (kind: CueKind): number | null => { const c = f.cues.filter((x) => x.kind === kind).at(-1); return c && t >= c.at ? t - c.at : null; };
      this.scene({ id: view.scene.spreads[cur]!.id, pull: state.spread[cur]!.pull, open, at, last }, f);
    }
    this.ribbons.end();
    if (this.gentle) { this.shake *= 0.15; this.post.flash.multiplyScalar(0.25); this.post.zoom = null; this.post.split *= 0.2; for (const s of this.post.shocks) s.k *= 0.3; }
  }

  /** 構図に、いまの揺れを足す */
  camera(p: CameraPose): CameraPose {
    if (this.shake < 0.002) return p;
    const t = this.time, k = this.shake * 5.2;
    const d: V3 = [(Math.sin(t * 61) + 0.6 * Math.sin(t * 97 + 1)) * k, 0, (Math.sin(t * 73 + 2) + 0.6 * Math.sin(t * 109)) * k * 0.8];
    return { ...p, eye: [p.eye[0] + d[0] * 0.5, p.eye[1], p.eye[2] + d[2] * 0.5], target: [p.target[0] + d[0], p.target[1], p.target[2] + d[2]] };
  }

  protected lit(p: V3, c: Rgb, k: number): void {
    if (k < 0.01 || this.lamp >= this.lamps.length) return;
    const l = this.lamps[this.lamp++]!;
    l.position.set(...p);
    l.color.copy(c);
    l.intensity = k * 0.45;
  }
  protected flash(c: Rgb, k: number): void {
    if (k > 0.003) this.post.flash.add(c.clone().multiplyScalar(k * 0.28));
  }
  protected shock(p: V3, t: number, t0: number, k: number, speed = 1.5, life = 0.7): void {
    const a = t - t0;
    if (a > 0 && a < life) this.post.shocks.push({ p, r: 0.02 + speed * a * (1 - 0.35 * (a / life)), k: k * (1 - a / life) ** 1.5 });
  }
  /** 1本の稲妻。1秒に rate 回、形が変わり、枝分かれする。広い範囲が速く明滅しないよう、明るさの差は小さく、切り替わりは遅めにする */
  protected bolt(a: V3, b: V3, t: number, seed: number, w: number, c: Rgb, k: number, rate = 16, rough = 0.15): void {
    if (k < 0.01) return;
    t *= 0.62;
    const f = Math.floor(t * rate), u = t * rate - f, s = seed * 97 + f, on = k * (0.6 + 0.4 * hash(s)) * (1 - 0.35 * u);
    const p = boltPath(a, b, s, rough);
    this.ribbons.add(p, (x) => w * (0.55 + 0.45 * Math.sin(Math.PI * x)), c, on);
    for (let i = 0; i < 2; i++) {
      const m = p[Math.floor((0.25 + 0.5 * hash(s + i * 7)) * (p.length - 1))]!, L = 0.28 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const e: V3 = [m[0] + (hash(s + i + 3) - 0.5) * 2 * L, m[1] + (hash(s + i + 5) - 0.5) * L, m[2] + (hash(s + i + 9) - 0.7) * 1.4 * L];
      this.ribbons.add(boltPath(m, e, s + i * 31, 0.2, 3), (x) => w * 0.5 * (1 - x), c, on * 0.7);
    }
  }
  protected say(text: string, p: V3, t: number, h: number, c: readonly [Rgb, Rgb, Rgb], hold: number, tilt = -0.06, gain = 1): void {
    if (t < 0 || t > hold + 0.35) return;
    const l = this.label(text), pop = t < 0.09 ? 2.1 - 1.25 * (t / 0.09) : 1 + 0.16 * Math.exp(-(t - 0.09) * 9) * Math.cos((t - 0.09) * 26) - 0.15 * Math.exp(-(t - 0.09) * 14);
    this.p.label.show(t, 1.35 * gain * ramp(t, 0, 0.05) * (1 - ramp(t, hold, hold + 0.35)), { tex: l.tex, c, k: [0, -0.4 + 2.2 * ramp(t, 0.12, 0.62)] }).at([p[0], p[1], p[2] + 14 * ramp(t, 0, 0.5) + 10 * ramp(t, hold, hold + 0.35)], h * l.aspect * pop, h * pop, tilt);
  }

  private leaks(t: number, j: number, ratio: number, angle: number, rho: number, o: V3): void {
    const k = env(ratio, 0.012, 0.14, 0.62, 0.97);
    if (k < 0.01) return;
    const col = this.leakColors(j);
    const H = this.view.scene.book.pageHeight, L = 250;
    for (let i = 0; i < 5; i++) {
      const a = rho + angle * (0.14 + 0.18 * i + 0.02 * Math.sin(t * 1.3 + i * 2)), d: V3 = [Math.cos(a), 0, Math.sin(a)];
      this.p.leak.show(t, 1.15 * k, { k: [i * 1.7 + j, 2.6], c: col }).span([o[0] + (d[0] * L) / 2, H / 2, o[2] + (d[2] * L) / 2], [0, H / 2 - 5, 0], [(d[0] * L) / 2, 0, (d[2] * L) / 2]);
    }
    const m = rho + angle / 2;
    this.lit([o[0] + Math.cos(m) * 70, H * 0.45, o[2] + Math.sin(m) * 70], col[0], 3.2 * k * Math.min(1, angle));
    this.post.halo = Math.max(this.post.halo, 0.5 * k);
  }

  dispose(): void {
    for (const p of this.pools) p.dispose();
    this.ribbons.mesh.geometry.dispose();
    this.ribbons.mesh.material.dispose();
    this.textures.forEach((x) => x.dispose());
    this.labels.forEach((l) => l.tex.dispose());
  }
}
