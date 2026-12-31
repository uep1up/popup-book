/** 帯の本体: 題名・ページ・開き具合・タブ・光。絵本と「写真からつくる」で共通 */
import { DEG, type LightName } from '../core/index.ts';
import type { Storybook } from './storybook.ts';
import { choice, dial, h, slider } from './ui.ts';

export class BookBar {
  readonly root: HTMLElement;
  private readonly name = h('h1', {});
  /** 本に添える記録（星呼びの書の図鑑） */
  private readonly tally = h('p', { class: 'tally', hidden: true });
  private readonly pages;
  private readonly open;
  private readonly pull;
  private readonly light;
  /** 開き具合の行き先。飛ばずに、すばやく追いつかせる */
  private goal: number | null = null;

  /** pages: 表紙に続くページの呼び名。auto: ページに合わせて光が変わる「おまかせ」を出す */
  constructor(private readonly book: () => Storybook | null, pages: string[], private readonly auto: boolean, titles: string[] = [], ...more: HTMLElement[]) {
    this.pages = choice('ページ', [['0', '表紙', '本を閉じる'], ...pages.map((t, i) => [String(i + 1), t, titles[i] ?? '本を開く'] as const)], (v) => this.turn(Number(v)));
    this.open = dial('開き具合', { range: () => { const [a, b] = book()?.thetaRange ?? [0, Math.PI]; return [a / DEG, b / DEG]; }, onInput: (x) => { const p = book(); if (p?.nav.busy) p.setOpen(p.nav.t > 0 ? 1 : p.nav.x); this.goal = x; } });
    this.pull = slider('タブを引く', { face: true, onInput: (v) => book()?.setPull(v), onTap: () => book()?.tapPull() });
    this.light = choice<LightName | 'auto'>('光', [...(auto ? [['auto', 'おまかせ', 'ページに合わせて変わる'] as const] : []), ['morning', '朝'], ['sunset', '夕'], ['night', '夜']], (v) => book()?.setLight(v));
    this.root = h('section', { class: 'main' }, h('div', { class: 'head' }, this.name, this.pages.root, this.tally), this.open.root, this.light.root, this.pull.root, ...more);
  }

  private turn(k: number): void {
    const p = this.book();
    this.goal = null;
    if (k > 0) p?.goto(k - 1);
    else if (p && p.nav.x > 0) p.close();
  }

  update(): void {
    const p = this.book();
    if (!p) return;
    const { nav } = p;
    if (this.goal !== null) {
      const d = this.goal - nav.x;
      if (nav.busy) this.goal = null;
      else if (Math.abs(d) < 0.003) { p.setOpen(this.goal); this.goal = null; }
      else p.setOpen(nav.x + d * 0.35);
    }
    const cur = nav.current, x = nav.t > 0 ? 1 : nav.x, spec = p.spreads[cur]!, { title } = p.view.scene;
    const name = x > 0.3 && p.spreads.length > 1 ? spec.title : title;
    if (this.name.textContent !== name) this.name.textContent = name;
    this.pages.set(x > 0.3 ? String(cur + 1) : '0');
    this.open.set(p.theta / DEG);
    this.pull.root.hidden = x < 0.5 || !spec.mechanisms.some((m) => m.type === 'pullflip');
    const [out, back] = p.spells?.words ?? ['引っぱる →', '← もどす'], tally = x > 0.3 ? (p.spells?.tally ?? '') : '';
    this.pull.set(p.pull, p.pull > (p.spells?.again ? 0.93 : 0.5) ? back : out);
    this.tally.hidden = !tally;
    if (this.tally.textContent !== tally) this.tally.textContent = tally;
    this.light.set(p.light === 'auto' && !this.auto ? (spec.light ?? 'morning') : p.light);
  }
}
