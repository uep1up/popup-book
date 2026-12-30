/** モードB: 1枚の絵から飛び出す絵本を作る画面。 */
import { zipSync } from 'fflate';
import { DEG, type LightName } from '../../core/index.ts';
import { type Cutout, type MadeScene, assemble } from '../../maker/assemble.ts';
import { exportScene } from '../../scenes/export.ts';
import { BookView, texturesFromCanvases } from '../../view/bookView.ts';
import { inspect } from '../inspector.ts';
import { Storybook } from '../storybook.ts';
import { breathe, download, h, nextFrame, segmented, slider } from '../ui.ts';
import type { Viewport } from '../viewport.ts';
import { type DepthInfo, type Photo, PhotoLab, SAMPLE_LIST, loadSample, readPhoto } from './sources.ts';

const HOW: Record<DepthInfo['how'], string> = {
  webgpu: 'AI（Depth Anything V2）で奥行きを読み取りました', wasm: 'AI（Depth Anything V2・CPU）で奥行きを読み取りました', pseudo: 'AI を使えなかったため、色と位置から奥行きを推定しました',
};
const DEFAULT_TITLE = 'わたしの とびだすえほん';

export class Maker {
  readonly root: HTMLElement;
  readonly bar: { root: HTMLElement; update(): void };
  player: Storybook | null = null;
  /** 直近に組み立てたもの（書き出し・検証用） */
  built: MadeScene | null = null;

  private readonly lab = new PhotoLab();
  private cut: Cutout | null = null;
  private photo: Photo | null = null;
  private count = 5;
  private spread = 0.85;
  private job = 0;

  private readonly status = h('p', { class: 'status', role: 'status' });
  private readonly meter = h('i', {});
  private readonly progress = h('div', { class: 'progress', hidden: true }, this.meter);
  private readonly strip = h('div', { class: 'layers' });
  private readonly facts = h('p', { class: 'note' });
  private readonly samples: HTMLButtonElement[];
  private readonly countPick;
  private readonly depthSlider;
  private readonly title = h('input', { type: 'text', maxLength: 18, placeholder: DEFAULT_TITLE, 'aria-label': '題名' });
  private readonly photoOnly: HTMLElement;
  private readonly save = h('button', { type: 'button', class: 'primary', disabled: true, onClick: () => void this.exportZip() }, 'Blender用に書き出す（zip）');

  constructor(private readonly vp: Viewport, private readonly changed: () => void) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif', hidden: true });
    file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void this.usePhoto(f); });
    const drop = h('button', { type: 'button', class: 'drop', onClick: () => file.click() }, h('b', {}, '写真やイラストをここへ'), h('small', {}, 'PNG / JPG をドロップ、またはクリック'));
    this.samples = SAMPLE_LIST.map(([id, t]) => h('button', { type: 'button', 'aria-pressed': 'false', onClick: () => void this.useSample(id) }, h('img', { src: `./samples/${id}/thumb.jpg`, alt: '', loading: 'lazy' }), t));
    this.countPick = segmented<'4' | '5'>('紙の枚数', [['4', '4層'], ['5', '5層']], (v) => { this.count = Number(v); this.countPick.set(v); if (this.photo) void this.recut(); });
    this.countPick.set('5');
    this.depthSlider = slider('奥行き', { value: this.spread, onInput: (v) => { this.spread = v; this.depthSlider.set(v, `${Math.round(v * 100)}%`); }, onDone: () => void this.rebuild() });
    this.depthSlider.set(this.spread, '85%');
    this.title.addEventListener('change', () => void this.rebuild());
    this.photoOnly = h('div', { class: 'row', hidden: true }, h('span', {}, '紙の枚数'), this.countPick.root);
    this.root = h('aside', { class: 'maker sheet' },
      h('h2', {}, '1枚の絵から つくる'), drop, file,
      h('div', { class: 'samples', role: 'group', 'aria-label': 'サンプルの絵' }, ...this.samples),
      this.progress, this.status, this.strip,
      h('label', { class: 'field' }, h('span', {}, '題名'), this.title),
      this.photoOnly, this.depthSlider.root, this.facts, this.save);

    const open = slider('開き具合', { onInput: (v) => this.player?.setOpen(v) });
    const light = segmented<LightName>('光', [['morning', '朝'], ['sunset', '夕'], ['night', '夜']], (v) => this.player?.setLight(v));
    const toggle = h('button', { type: 'button', class: 'plain', onClick: () => this.player?.toggleOpen() });
    this.bar = {
      root: h('section', { class: 'bar slim sheet' }, h('div', { class: 'row' }, open.root, light.root, toggle)),
      update: () => {
        const p = this.player;
        if (!p) return;
        open.set(p.nav.x, `${(p.theta / DEG).toFixed(0)}°`);
        light.set(p.light === 'auto' ? (p.spreads[0]!.light ?? 'morning') : p.light);
        const t = p.nav.x > 0.5 ? '本を閉じる' : '本を開く';
        if (toggle.textContent !== t) toggle.textContent = t;
      },
    };

    const here = (): boolean => this.root.isConnected && !this.root.hidden;
    let over = 0;
    addEventListener('dragenter', (e) => { if (here() && e.dataTransfer?.types.includes('Files')) { over++; document.body.classList.add('dragging'); } });
    addEventListener('dragleave', () => { over = Math.max(0, over - 1); if (!over) document.body.classList.remove('dragging'); });
    addEventListener('dragover', (e) => { if (here()) e.preventDefault(); });
    addEventListener('drop', (e) => {
      over = 0;
      document.body.classList.remove('dragging');
      if (!here()) return;
      e.preventDefault();
      const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (f) void this.usePhoto(f); else this.say('画像ファイル（PNG / JPG）をドロップしてください', true);
    });
    addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f && here()) void this.usePhoto(f); });
  }

  async start(): Promise<void> {
    await this.useSample(SAMPLE_LIST[0][0]);
  }

  private say(text: string, bad = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('ng', bad);
  }
  private bump(ratio: number | null): void {
    this.progress.hidden = ratio === null;
    if (ratio !== null) this.meter.style.width = `${Math.round(ratio * 100)}%`;
  }
  /** 途中で別の絵が選ばれたら、前の仕事の結果は捨てる */
  private async run(work: (alive: () => boolean) => Promise<void>): Promise<void> {
    const id = ++this.job, alive = (): boolean => id === this.job;
    this.save.disabled = true;
    try { await work(alive); }
    catch (e) { if (alive()) { console.error(e); this.say(e instanceof Error ? e.message : String(e), true); } }
    finally { if (alive()) { this.bump(null); this.save.disabled = !this.built; } }
  }

  /** 画面の設定をまとめて変えてから作る（tools/make-book.mjs 用） */
  make(source: string | Blob, o: { title?: string; layers?: number; spread?: number; ai?: boolean } = {}): Promise<void> {
    if (o.layers) { this.count = o.layers; this.countPick.set(o.layers === 4 ? '4' : '5'); }
    if (o.spread !== undefined) { this.spread = o.spread; this.depthSlider.set(o.spread, `${Math.round(o.spread * 100)}%`); }
    this.facts.textContent = '';
    if (typeof source === 'string') return this.useSample(source, o.title);
    this.title.value = o.title ?? '';
    return this.usePhoto(source, o.ai);
  }

  useSample(id: string, title = ''): Promise<void> {
    return this.run(async (alive) => {
      this.samples.forEach((b, i) => b.setAttribute('aria-pressed', String(SAMPLE_LIST[i]![0] === id)));
      this.say('絵を読み込んでいます');
      this.bump(0.05);
      const cut = await loadSample(id);
      if (!alive()) return;
      this.photo = null;
      this.title.value = title;
      this.title.placeholder = cut.title;
      await this.build(cut, alive, true);
      if (alive()) this.say(`${cut.layers.length}枚の透過レイヤーから組み立てました`);
    });
  }

  usePhoto(file: Blob, ai = true): Promise<void> {
    return this.run(async (alive) => {
      this.samples.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      this.say('絵を読み込んでいます');
      this.bump(0.03);
      const photo = await readPhoto(file);
      const info = await this.lab.depth(photo, ai, (text, ratio) => { if (alive()) { this.say(text); this.bump(0.05 + ratio * 0.45); } });
      if (!alive()) return;
      this.photo = photo;
      this.title.placeholder = DEFAULT_TITLE;
      this.say('紙に切り分けています');
      this.bump(0.6);
      const cut = await this.lab.cut(photo, this.count, DEFAULT_TITLE);
      if (!alive()) return;
      await this.build(cut, alive, true);
      if (alive()) this.say(HOW[info.how]);
    });
  }

  private recut(): Promise<void> {
    return this.run(async (alive) => {
      this.say('紙に切り分けています');
      this.bump(0.4);
      const cut = await this.lab.cut(this.photo!, this.count, DEFAULT_TITLE);
      if (alive()) await this.build(cut, alive, false);
      if (alive()) this.say(`${cut.layers.length}枚の紙に分けました`);
    });
  }
  private rebuild(): Promise<void> {
    const cut = this.cut;
    return cut ? this.run(async (alive) => { this.say('組み立て直しています'); await this.build(cut, alive, false); if (alive()) this.say('組み立て直しました'); }) : Promise.resolve();
  }

  private async build(source: Cutout, alive: () => boolean, fresh: boolean): Promise<void> {
    this.cut = source;
    const cut = { ...source, title: this.title.value.trim() || source.title };
    const made = await assemble(cut, { spread: this.spread, onStep: async (i, n) => { if (alive()) this.bump(0.65 + (0.33 * i) / n); await breathe(); } });
    if (!alive()) return;
    const view = new BookView(made.scene, await texturesFromCanvases(made.canvases)), old = this.player, next = new Storybook(view);
    if (old && !fresh) { next.nav.x = old.nav.x; next.setLight(old.light); }
    this.vp.warm(view);
    if (made.warnings.length) console.info(made.warnings.join('\n'));
    this.player = next;
    this.built = made;
    this.photoOnly.hidden = !this.photo;
    this.showLayers(cut);
    this.changed();
    // 描画側が新しい本に切り替わってから、古い本の絵を片付ける
    if (old) { await nextFrame(); await nextFrame(); old.view.dispose(); }
    if (fresh) { await nextFrame(); next.goto(0); }
    void this.check(made, alive);
  }

  private async check(made: MadeScene, alive: () => boolean): Promise<void> {
    this.facts.textContent = '';
    const s = made.scene.spreads[0]!, r = await inspect(s, made.scene.book, alive);
    if (!r || !alive()) return;
    const tabs = s.mechanisms.flatMap((m) => m.parts).filter((p) => p.role === 'tab').length;
    this.facts.textContent = `V折り ${made.plan.layers.length}枚・支え ${s.mechanisms.filter((m) => m.type === 'strut').length}本・糊しろ ${tabs}枚。閉じたとき本の縁まで ${r.margin.toFixed(1)}mm、紙どうしの貫通 ${r.hits}か所（${r.poses}姿勢で検算）`;
    this.facts.classList.toggle('ng', !r.ok);
  }

  private showLayers(cut: Cutout): void {
    this.strip.replaceChildren(...cut.layers.map((l, i) => {
      const c = h('canvas', { width: 128, height: Math.round((128 * cut.h) / cut.w) }), g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(l.image, 0, 0, c.width, c.height);
      return h('figure', { title: l.name }, c, h('figcaption', {}, i === 0 ? '手前' : i === cut.layers.length - 1 ? '背景' : `${i + 1}`));
    }));
  }

  private async exportZip(): Promise<void> {
    const made = this.built;
    if (!made) return;
    this.save.disabled = true;
    this.say('書き出しています');
    try {
      const files = await exportScene(made), dir = `popup-${made.scene.id}`;
      const howto = `${made.scene.title}\n\nこのフォルダをまるごと popup-book の中に置き、次のコマンドで実写級の画像と動画になります。\n\n  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/render.py -- --scene ${dir}/scene.json --angles 5,65,175\n  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/render.py -- --scene ${dir}/scene.json --loop\n`;
      const zip = zipSync(Object.fromEntries([...files.map((f) => [`${dir}/${f.path}`, [f.data, { level: f.path.endsWith('.json') ? 6 : 0 }]] as const), [`${dir}/README.txt`, new TextEncoder().encode(howto)] as const]));
      download(`${dir}.zip`, zip as BlobPart, 'application/zip');
      this.say('zip を保存しました。中の README.txt に Blender のコマンドがあります');
    } catch (e) {
      console.error(e);
      this.say(e instanceof Error ? e.message : String(e), true);
    } finally { this.save.disabled = false; }
  }
}
