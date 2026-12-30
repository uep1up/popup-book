/** 撮影モードの画面: 台本の再生と、動画・連番の書き出し。 */
import type { BookView } from '../../view/bookView.ts';
import { download, h, segmented, slider } from '../ui.ts';
import type { Viewport } from '../viewport.ts';
import { type MovieFormat, recordMovie } from './record.ts';
import { DURATION, movieAt } from './timeline.ts';

const SIZES = { '1920x1080': [1920, 1080], '1080x1080': [1080, 1080], '1080x1350': [1080, 1350] } as const;

export class MoviePanel {
  readonly root: HTMLElement;
  active = false;
  playing = false;
  recording = false;
  private t = 0;
  private abort: AbortController | null = null;
  private size: keyof typeof SIZES = '1920x1080';
  private fps: '30' | '60' = '30';
  private format: MovieFormat = 'mp4';
  private readonly seek;
  private readonly play;
  private readonly save;
  private readonly status = h('p', { class: 'status' });
  private readonly bar = h('i');

  constructor(private readonly vp: Viewport, private readonly view: () => BookView, private readonly onChange: () => void, onHide?: () => void) {
    this.seek = slider('時刻', { max: DURATION, step: 1 / 60, onInput: (v) => { this.t = v; this.playing = false; this.onChange(); } });
    this.play = h('button', { type: 'button', class: 'primary', onClick: () => this.toggle() }, '再生');
    this.save = h('button', { type: 'button', class: 'primary', onClick: () => void this.record() }, '書き出す');
    const hide = h('button', { type: 'button', class: 'plain', onClick: () => onHide?.() }, '隠す', h('kbd', {}, 'H'));
    const close = h('button', { type: 'button', class: 'plain', onClick: () => this.close() }, '閉じる', h('kbd', {}, 'Esc'));
    const size = segmented('大きさ', [['1920x1080', '16:9'], ['1080x1080', '1:1'], ['1080x1350', '4:5']], (v) => { this.size = v; size.set(v); });
    const fps = segmented('コマ数', [['30', '30fps'], ['60', '60fps']], (v) => { this.fps = v; fps.set(v); });
    const format = segmented('形式', [['mp4', 'MP4'], ['webm', 'WebM'], ['png', '連番PNG']], (v) => { this.format = v; format.set(v); });
    size.set(this.size); fps.set(this.fps); format.set(this.format);
    this.root = h('section', { class: 'movie sheet', hidden: true },
      h('div', { class: 'row head' }, h('h2', {}, `撮影モード（${DURATION}秒のループ）`), h('div', { class: 'actions' }, ...(onHide ? [hide] : []), close)),
      h('div', { class: 'row' }, this.play, this.seek.root),
      h('div', { class: 'row' }, size.root, fps.root, format.root, this.save),
      h('div', { class: 'progress' }, this.bar), this.status);
    this.say('画面クリック・Space で再生/一時停止、H でパネルを隠す、M / Esc で戻ります。');
  }

  private say(text: string, ng = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('ng', ng);
  }

  open(): void {
    this.active = true;
    this.t = 0;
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
    if (this.recording) return;
    if (this.playing) this.t = (this.t + dt) % DURATION;
    this.seek.set(this.t, `${this.t.toFixed(1)} 秒`);
    this.play.textContent = this.playing ? '止める' : '再生';
    const m = movieAt(this.t);
    const v = this.view();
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
    const [width, height] = SIZES[this.size], t0 = performance.now();
    try {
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
