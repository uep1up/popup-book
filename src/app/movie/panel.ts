/** 撮影モードの画面: 台本の再生と、動画・連番の書き出し。 */
import type { BookView } from '../../view/bookView.ts';
import { choice, download, h, slider } from '../ui.ts';
import type { Viewport } from '../viewport.ts';
import { type MovieFormat, recordMovie } from './record.ts';
import type { Reel } from './path.ts';
import { reelFor } from './timeline.ts';

const SIZES = { '1920x1080': [1920, 1080], '1080x1080': [1080, 1080], '1080x1350': [1080, 1350] } as const;

export class MoviePanel {
  readonly root: HTMLElement;
  active = false;
  playing = false;
  recording = false;
  private t = 0;
  private reel: Reel | null = null;
  private abort: AbortController | null = null;
  private size: keyof typeof SIZES = '1920x1080';
  private fps: '30' | '60' = '30';
  private format: MovieFormat = 'mp4';
  private readonly seek;
  private readonly play;
  private readonly save;
  private readonly status = h('p', { class: 'status' });
  private readonly bar = h('i');

  constructor(private readonly vp: Viewport, private readonly view: () => BookView, private readonly ready: () => Promise<void>, private readonly onChange: () => void, onHide: () => void) {
    this.seek = slider('いまの場面', { step: 1 / 3600, onInput: (v) => { this.t = v * (this.reel?.seconds ?? 0); this.playing = false; this.onChange(); } });
    this.play = h('button', { type: 'button', class: 'word', onClick: () => this.toggle() }, '再生');
    this.save = h('button', { type: 'button', class: 'block', onClick: () => void this.record() }, '書き出す');
    const hide = h('button', { type: 'button', class: 'word', title: 'H キーでも隠せます。画面を押すと戻ります', onClick: () => onHide() }, '帯をかくす');
    const back = h('button', { type: 'button', class: 'word', onClick: () => this.close() }, '絵本にもどる');
    const size = choice('大きさ', [['1920x1080', '16:9'], ['1080x1080', '1:1'], ['1080x1350', '4:5']], (v) => { this.size = v; size.set(v); }, true);
    const fps = choice('1秒のコマ数', [['30', '30'], ['60', '60']], (v) => { this.fps = v; fps.set(v); }, true);
    const format = choice('形式', [['mp4', 'MP4'], ['webm', 'WebM'], ['png', '連番PNG']], (v) => { this.format = v; format.set(v); }, true);
    size.set(this.size); fps.set(this.fps); format.set(this.format);
    this.root = h('section', { class: 'movie', 'aria-label': '撮影', hidden: true },
      h('div', { class: 'progress' }, this.bar),
      h('div', { class: 'reel' }, this.play, this.seek.root, hide, back),
      h('div', { class: 'reel' }, size.root, format.root, fps.root, this.status, this.save));
  }

  private say(text: string, ng = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('ng', ng);
  }

  open(): void {
    this.active = true;
    this.t = 0;
    this.reel = reelFor(this.view());
    this.playing = true;
    this.root.hidden = false;
    this.onChange();
  }
  close(): void {
    this.abort?.abort();
    this.active = this.playing = false;
    this.root.hidden = true;
    this.onChange();
  }
  toggle(): void {
    if (this.recording) return;
    this.playing = !this.playing;
    this.onChange();
  }

  /** 画面での再生。書き出し中は record 側が描くので何もしない */
  frame(dt: number): void {
    if (this.recording || !this.reel) return;
    const { seconds, at } = this.reel;
    if (this.playing) this.t = (this.t + dt) % seconds;
    this.seek.set(this.t / seconds, `${this.t.toFixed(1)} / ${Math.round(seconds)} 秒`);
    this.play.textContent = this.playing ? '止める' : '再生';
    const v = this.view(), m = at(this.t);
    this.vp.pose(v, m.view, m.lights);
    this.vp.frame(v, m.pose, this.playing || this.moved(), dt, this.playing);
  }
  private last = -1;
  private moved(): boolean {
    const d = this.t !== this.last;
    this.last = this.t;
    return d;
  }

  private async record(): Promise<void> {
    if (this.recording) { this.abort?.abort(); return; }
    this.recording = true;
    this.playing = false;
    this.abort = new AbortController();
    this.save.textContent = '中止';
    this.onChange();
    const [width, height] = SIZES[this.size];
    try {
      await this.ready(); // 読みかけの絵が白いまま写らないように
      const t0 = performance.now();
      const r = await recordMovie(this.vp, this.view(), { width, height, fps: Number(this.fps), samples: 20, format: this.format }, (i, n) => {
        this.bar.style.width = `${(i / n) * 100}%`;
        const left = ((performance.now() - t0) / i) * (n - i) / 1000;
        this.say(`${i} / ${n} コマ（残り およそ ${Math.ceil(left)} 秒）`);
      }, this.abort.signal);
      if (r) { download(r.name, r.data, r.type); this.say(`${r.name}（${(r.data.length / 1e6).toFixed(1)} MB）を保存しました。`); }
      else this.say('書き出しを中止しました。');
    } catch (e) {
      this.say(`書き出せませんでした: ${e instanceof Error ? e.message : String(e)}`, true);
    } finally {
      this.recording = false;
      this.save.textContent = '書き出す';
      this.bar.style.width = '0';
      this.last = -1;
      this.onChange();
    }
  }
}
