/** モードC の操作バー: 見開きの選択・開き具合・タブ・照明 */
import { DEG, type LightName } from '../core/index.ts';
import type { Storybook } from './storybook.ts';
import { h, segmented, slider } from './ui.ts';

export class BookBar {
  readonly root: HTMLElement;
  private readonly open;
  private readonly pull;
  private readonly light;
  private readonly pages: HTMLButtonElement[];
  private readonly toggle: HTMLButtonElement;

  constructor(private readonly p: Storybook, names: string[] = p.spreads.map((s) => s.title)) {
    this.pages = names.map((t, i) => h('button', { type: 'button', title: t, onClick: () => p.goto(i) }, `${i + 1}　${t}`));
    this.open = slider('開き具合', { onInput: (v) => p.setOpen(v) });
    this.pull = slider('タブを引く', { onInput: (v) => p.setPull(v) });
    this.pull.root.classList.add('pull');
    this.light = segmented<LightName | 'auto'>('光', [['auto', 'おまかせ', 'ページに合わせて変わる'], ['morning', '朝'], ['sunset', '夕'], ['night', '夜']], (v) => p.setLight(v));
    this.toggle = h('button', { type: 'button', class: 'plain', onClick: () => p.toggleOpen() });
    this.root = h('section', { class: 'bar sheet' },
      h('div', { class: 'row' }, h('div', { class: 'pages', role: 'group', 'aria-label': 'ページ' }, ...this.pages), this.light.root),
      h('div', { class: 'row' }, this.open.root, this.pull.root, this.toggle));
  }

  update(): void {
    const { p } = this, cur = p.nav.current, x = p.nav.t > 0 ? 1 : p.nav.x;
    this.open.set(x, `${(p.theta / DEG).toFixed(0)}°`);
    this.pull.root.hidden = !p.spreads[cur]!.mechanisms.some((m) => m.type === 'pullflip') || x < 0.5;
    this.pull.set(p.pull, `${Math.round(p.pull * 100)}%`);
    this.light.set(p.light);
    this.toggle.textContent = x > 0.5 ? '本を閉じる' : '本を開く';
    this.pages.forEach((b, i) => { const on = String(i === cur && x > 0.5); if (b.getAttribute('aria-current') !== on) b.setAttribute('aria-current', on); });
  }
}
