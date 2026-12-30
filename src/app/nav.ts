/** 本のめくり状態。「見開き j を x だけ開いた本」か「j から j+1 へ t だけめくる途中」のどちらか。 */
import { type BookState, clamp, openAt, turning } from '../core/index.ts';

export const smoother = (x: number): number => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (6 * t - 15) + 10);
};

interface Step {
  key: 'x' | 't';
  to: number;
  /** 0→1 を動かし切るのにかける時間 [s] */
  span: number;
  /** 始める直前に t=1 の状態で1つ前の見開きへ持ち替える */
  back?: boolean;
}

export class BookNav {
  j = 0;
  x = 0;
  t = 0;
  private queue: Step[] = [];
  private run: { from: number; time: number; dur: number } | null = null;

  constructor(readonly n: number) {}

  get state(): BookState {
    return this.t > 0 ? turning(this.n, this.j, this.t) : openAt(this.n, this.j, this.x);
  }
  get busy(): boolean {
    return this.queue.length > 0;
  }
  /** いま主に見えている見開き */
  get current(): number {
    return this.t > 0.5 ? this.j + 1 : this.j;
  }

  stop(): void {
    this.queue = [];
    this.run = null;
  }

  /** 見開き k を開く。閉じていれば一気に、開いていれば1枚ずつめくる */
  goto(k: number, span = 1.7): void {
    k = clamp(k, 0, this.n - 1);
    this.stop();
    if (this.x < 0.02 && this.t === 0) {
      this.j = k;
      this.queue.push({ key: 'x', to: 1, span: span * 1.5 });
      return;
    }
    if (this.x < 1) this.queue.push({ key: 'x', to: 1, span: span * 1.5 });
    let at = this.j;
    if (this.t > 0) {
      const forward = k > this.j;
      this.queue.push({ key: 't', to: forward ? 1 : 0, span });
      if (forward) at++;
    }
    const each = Math.abs(k - at) > 1 ? span * 0.75 : span;
    for (; at < k; at++) this.queue.push({ key: 't', to: 1, span: each });
    for (; at > k; at--) this.queue.push({ key: 't', to: 0, span: each, back: true });
  }
  /** 本ごと閉じる */
  close(span = 2.4): void {
    this.stop();
    if (this.t > 0) this.queue.push({ key: 't', to: this.t > 0.5 ? 1 : 0, span: 0.8 });
    this.queue.push({ key: 'x', to: 0, span });
  }
  /** 手を離したあと、近いほうへ落ち着かせる */
  settle(v: number): void {
    const key = this.t > 0 ? 't' : 'x';
    const now = this[key];
    this.stop();
    this.queue.push({ key, to: now + v * 0.25 > 0.5 ? 1 : 0, span: key === 'x' ? 2 : 1.3 });
  }

  /** 1つ前の見開きへ戻し始める持ち替え（t=1 の turning と x=1 の openAt は同じ姿勢） */
  regrabBack(): void {
    if (this.j > 0 && this.t === 0) { this.j--; this.t = 1; }
  }
  commit(): void {
    if (this.t >= 1) { this.j++; this.t = 0; }
  }

  update(dt: number): boolean {
    const s = this.queue[0];
    if (!s) return false;
    if (!this.run) {
      if (s.back) this.regrabBack();
      const from = this[s.key], d = Math.abs(s.to - from);
      this.run = { from, time: 0, dur: Math.max(0.12, s.span * Math.sqrt(d)) };
    }
    const r = this.run;
    r.time += dt;
    const u = clamp(r.time / r.dur, 0, 1);
    this[s.key] = r.from + (s.to - r.from) * smoother(u);
    if (u >= 1) {
      this[s.key] = s.to;
      this.commit();
      this.queue.shift();
      this.run = null;
    }
    return true;
  }
}
