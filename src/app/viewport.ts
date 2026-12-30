/** 画面への描画。操作中は1フレームのサンプル数を実時間に合わせ、静止したら足し込んで仕上げる。 */
import * as THREE from 'three';
import { openAt } from '../core/index.ts';
import type { BookView, ViewState } from '../view/bookView.ts';
import { type CameraPose, poseCamera } from '../view/camera.ts';
import { Pipeline } from '../view/pipeline.ts';
import { Stage } from '../view/stage.ts';
import type { Weights } from './storybook.ts';

/** 静止画として仕上げる枚数 */
const CONVERGED = 96;
/** これ以上の画素数にはしない（Retina の大画面で重くなりすぎるのを防ぐ） */
const MAX_PIXELS = 3.6e6;

/** 1コマに何枚足せるかを、実際のコマ間隔から決める。60fps を保てる範囲で、いちばん多くする */
class Pacer {
  budget = 4;
  private slow = 16.7;
  /** 重くて減らした直後は、しばらくこの枚数を超えない */
  private cap = 8;
  private rest = 0;

  tick(ms: number): void {
    this.slow += (Math.min(ms, 40) - this.slow) * 0.1;
    this.rest -= ms;
    if (this.slow > 19.5 && this.budget > 1) { this.cap = --this.budget; this.slow = 17; this.rest = 6000; }
    else if (this.slow < 17.3 && this.budget < 8 && (this.budget < this.cap || this.rest < 0)) { this.cap = Math.max(this.cap, ++this.budget); this.slow = 18.2; }
  }
}

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly stage: Stage;
  readonly pipe: Pipeline;
  readonly camera = new THREE.PerspectiveCamera();
  private readonly pacer = new Pacer();
  private seq = 0;
  /** 止まってからの残りコマ数。この間は古い絵を捨て続け、残像が仕上げに混ざらないようにする */
  private settling = 0;
  private dpr = 0;
  private fixed: { w: number; h: number } | null = null;
  /** UI が覆っている幅 [CSS px]: 上右下左。残りの領域の中央に本を置く */
  private inset: [number, number, number, number] = [0, 0, 0, 0];

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.localClippingEnabled = true; // 見開きごとの切り取り（BookView の clip）
    this.stage = new Stage(this.renderer);
    this.pipe = new Pipeline(this.renderer);
    this.resize();
  }

  get aspect(): number {
    return this.pipe.width / this.pipe.height;
  }
  get samples(): number {
    return this.pipe.samples;
  }
  /** 動いているときの1フレームのサンプル数 */
  get budget(): number {
    return this.pacer.budget;
  }

  resize(): void {
    this.dpr = devicePixelRatio;
    let w = innerWidth, h = innerHeight;
    if (this.fixed) ({ w, h } = this.fixed);
    else {
      const k = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (w * h)));
      w = Math.max(2, Math.round(w * k));
      h = Math.max(2, Math.round(h * k));
    }
    if (w === this.pipe.width && h === this.pipe.height) return;
    this.renderer.setSize(w, h, false);
    this.pipe.setSize(w, h, 4);
    this.pipe.reset();
  }

  /** 書き出し用に画素数を固定する（null で画面に合わせる） */
  setFixedSize(size: { w: number; h: number } | null): void {
    this.fixed = size;
    if (size) this.camera.clearViewOffset();
    this.resize();
  }

  setInset(goal: [number, number, number, number], dt: number): boolean {
    const k = 1 - Math.exp(-dt * 6);
    let gap = 0;
    this.inset = this.inset.map((v, i) => {
      const d = goal[i]! - v;
      gap = Math.max(gap, Math.abs(d));
      return Math.abs(d) < 0.5 ? goal[i]! : v + d * k;
    }) as [number, number, number, number];
    const [t, r, b, l] = this.inset, k2 = this.pipe.width / innerWidth;
    const [w, h] = [this.pipe.width, this.pipe.height];
    if (this.fixed) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, Math.round((-(l - r) / 2) * k2), Math.round((-(t - b) / 2) * k2), w, h);
    return gap > 0;
  }
  /** 自動構図に渡す余白: 画面の半分に対する割合 */
  get pad(): { x: number; top: number; bottom: number } {
    const [t, r, b, l] = this.inset, v = 1 - ((innerHeight - t - b) / innerHeight) * 0.95;
    return { x: 1 - ((innerWidth - l - r) / innerWidth) * 0.94, top: v, bottom: v };
  }

  /** 光と姿勢を決める。豆電球の明るさは姿勢の計算で使うので、必ずここを通して「光 → 姿勢」の順にする */
  pose(view: BookView, state: ViewState, lights: Weights): void {
    this.stage.setLights(lights);
    view.bulbLevel = this.stage.bulbLevel;
    view.setTranslucency(this.stage.trans, this.stage.transTint);
    view.update(state);
  }

  /** 全見開きを1度ずつ裏で描き、絵の転送とシェーダーの準備を済ませる（初めて開いた瞬間の引っかかりを防ぐ） */
  warm(view: BookView): void {
    const { spreads, book } = view.scene, n = spreads.length, alone = !view.root.parent;
    if (alone) this.stage.scene.add(view.root);
    const lens = poseCamera(this.camera, { eye: [0, -620, 620], target: [0, 130, 70], lens: 28, fstop: 16 }, this.aspect, book.pageHeight);
    for (let j = 0; j < n; j++) {
      this.pose(view, { book: openAt(n, j, 1), spread: spreads.map(() => ({ pull: 0.5, train: 0.5 })), time: 0, confetti: 1 }, { sunset: 1 });
      this.sample(view, lens, j);
    }
    this.pipe.reset();
    if (alone) this.stage.scene.remove(view.root);
  }

  /**
   * 1フレーム描く。moving=false なら前のフレームまでの結果に足し込む。fast は紙が大きく動いている間。
   * 戻り値が false なら、もう収束していて描く必要がない。
   */
  frame(view: BookView, pose: CameraPose, moving: boolean, dt: number, fast = false): boolean {
    if (!this.fixed && this.dpr !== devicePixelRatio) this.resize(); // 画素密度の違う画面へ窓を移したとき
    if (moving) this.settling = 7;
    else if (this.settling > 0) this.settling--;
    else if (this.pipe.samples >= CONVERGED) return false;
    const lens = poseCamera(this.camera, pose, this.aspect, view.scene.book.pageHeight);
    if (moving) this.pacer.tick(dt * 1000);
    // 前のコマを少し残すと、少ない枚数のざらつきが消える。速く動く間は残像が見えるので控えめにする
    if (this.settling > 0) this.pipe.keep(this.budget * (fast ? 0.3 : 1));
    for (let i = 0; i < this.budget; i++) this.sample(view, lens, this.seq++ % 4096);
    this.pipe.present(this.stage.grade, this.seq);
    return true;
  }

  /** 書き出し用: 1コマを n 枚で焼く。shutter を渡すと、その間の姿勢を平均してモーションブラーにする */
  async bake(view: BookView, n: number, frame: number, at: (sub: number) => CameraPose): Promise<void> {
    this.pipe.reset();
    for (let i = 0; i < n; i++) {
      const lens = poseCamera(this.camera, at((i + 0.5) / n), this.aspect, view.scene.book.pageHeight);
      this.sample(view, lens, i);
    }
    this.pipe.present(this.stage.grade, frame);
  }

  private sample(_view: BookView, lens: ReturnType<typeof poseCamera>, i: number): void {
    this.stage.jitterLights(i);
    this.renderer.shadowMap.needsUpdate = true;
    this.pipe.addSample(this.stage.scene, this.camera, lens, i, true);
  }
}
