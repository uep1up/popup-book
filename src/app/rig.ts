/** カメラ操作。自動の構図に、利用者が加えた回り込み・見下ろし・寄りを重ねて、なめらかに追いかける。 */
import { DEG, clamp } from '../core/index.ts';
import type { CameraPose } from '../view/camera.ts';
import { type Orbit, mixOrbit, orbitPose } from './framing.ts';

export class CameraRig {
  az = 0;
  el = 0;
  zoom = 1;
  private now: Orbit | null = null;

  reset(): void {
    this.az = this.el = 0;
    this.zoom = 1;
  }
  /** 次のフレームで追従せず即座に合わせる */
  snap(): void {
    this.now = null;
  }
  drag(dx: number, dy: number): void {
    this.az = clamp(this.az - dx * 0.0062, -160 * DEG, 160 * DEG);
    this.el = clamp(this.el + dy * 0.005, -60 * DEG, 62 * DEG);
  }
  wheel(dy: number): void {
    this.zoom = clamp(this.zoom * Math.exp(dy * 0.0011), 0.3, 1.7);
  }

  update(auto: Orbit, dt: number): { pose: CameraPose; moving: boolean } {
    const goal: Orbit = { ...auto, az: auto.az + this.az, el: clamp(auto.el + this.el, 4 * DEG, 86 * DEG), dist: auto.dist * this.zoom };
    if (!this.now) this.now = goal;
    const next = mixOrbit(this.now, goal, 1 - Math.exp(-dt * 7));
    const gap = Math.abs(goal.az - next.az) * 400 + Math.abs(goal.el - next.el) * 400 + Math.abs(goal.dist - next.dist) + Math.hypot(...goal.target.map((v, i) => v - next.target[i]!));
    const moving = gap > 0.12;
    this.now = moving ? next : goal;
    const snapped = !moving && gap > 0;
    return { pose: orbitPose(this.now), moving: moving || snapped };
  }
}
