/** 「しくみ」の段: 折り線の凡例と、紙工作として成立しているかの検算。計算は core/validate そのもの（単体テストと同じ関数）。 */
import { type BookSpec, type SolvedSpread, type SpreadSpec, DEG, checkClosedFit, checkRules, closedStack, findCollisions, gutterFold, hingeError, pagePenetration, solveSpread } from '../core/index.ts';
import { FOLD_COLORS, countMechanisms } from '../view/mechanism.ts';
import { breathe, h } from './ui.ts';

export interface Report {
  ok: boolean;
  rules: number;
  rulesOk: number;
  margin: number;
  sheets: number;
  thickness: number;
  needDeg: number;
  gapDeg: number;
  poses: number;
  hits: number;
}

/** 3°刻みで開閉しながら、貫通・はみ出し・厚みを数える。画面を止めないよう小分けに進める */
export async function inspect(s: SpreadSpec, book: BookSpec, alive: () => boolean = () => true): Promise<Report | null> {
  const rules = checkRules(s, book), fit = checkClosedFit(s, book), stack = closedStack(s, book);
  const pairs = new Set<string>();
  let poses = 0, t = performance.now();
  for (const pull of s.mechanisms.some((m) => m.type === 'pullflip') ? [0, 0.35, 0.7, 1] : [0]) {
    for (let deg = 3; deg <= 180; deg += 3) {
      const g = gutterFold(deg * DEG), v = solveSpread(s, g, { pull, train: 0.5 });
      for (const q of findCollisions(s, v)) pairs.add(`${q.a}×${q.b}`);
      if (pagePenetration(s, v, g).depth > 0.05) pairs.add('page');
      poses++;
      if (performance.now() - t > 9) {
        await breathe();
        if (!alive()) return null;
        t = performance.now();
      }
    }
  }
  const gapDeg = s.gapDeg ?? book.gapDeg, rulesOk = rules.filter((r) => r.ok).length;
  return { ok: rulesOk === rules.length && fit.ok && stack.needDeg <= gapDeg && pairs.size === 0, rules: rules.length, rulesOk, margin: fit.margin, sheets: stack.sheets, thickness: stack.thickness, needDeg: stack.needDeg, gapDeg, poses, hits: pairs.size };
}

export class Inspector {
  readonly root: HTMLElement;
  private readonly angle = h('b', {}, '');
  private readonly edge = h('b', {}, '');
  private readonly parts = h('b', {}, '');
  private readonly list = h('dl', { class: 'checks' });
  private shown: SpreadSpec | null = null;
  private readonly cache = new Map<SpreadSpec, Report>();

  constructor() {
    const key = (k: keyof typeof FOLD_COLORS, t: string): HTMLElement => h('li', {}, h('i', { style: `--c:${FOLD_COLORS[k]}` }), t);
    const fact = (name: string, value: HTMLElement): HTMLElement => h('div', {}, h('dt', {}, name), h('dd', {}, value));
    this.root = h('section', { class: 'mech', 'aria-label': 'しくみ', hidden: true },
      h('ul', { class: 'legend' }, key('mountain', '山折り'), key('valley', '谷折り'), key('glue', '糊しろ'), key('strap', 'ひも')),
      h('dl', {}, fact('開き角 θ', this.angle), fact('紙の辺長の誤差', this.edge), fact('仕掛け', this.parts)), this.list);
  }

  update(book: BookSpec, spec: SpreadSpec, solved: SolvedSpread | null, theta: number): void {
    if (this.root.hidden) return;
    this.angle.textContent = `${(theta / DEG).toFixed(1)}°`;
    this.edge.textContent = solved ? `${hingeError(spec, solved).error.toFixed(4)} mm` : '—';
    if (this.shown === spec) return;
    this.shown = spec;
    this.parts.textContent = countMechanisms(spec).map((m) => `${m.name}×${m.count}`).join('　');
    const done = this.cache.get(spec);
    if (done) { this.print(done); return; }
    this.list.replaceChildren(h('div', {}, h('dt', {}, '検算しています')));
    void inspect(spec, book, () => this.shown === spec).then((r) => {
      if (!r) return;
      this.cache.set(spec, r);
      if (this.shown === spec) this.print(r);
    });
  }

  private print(r: Report): void {
    const row = (name: string, value: string, ok: boolean): HTMLElement => h('div', {}, h('dt', {}, name), h('dd', { class: ok ? 'ok' : 'ng' }, value));
    this.list.replaceChildren(
      row('平らに畳める条件', `${r.rulesOk}/${r.rules} 式`, r.rulesOk === r.rules),
      row('本の縁までの余裕', `${r.margin.toFixed(1)} mm`, r.margin >= 0),
      row(`畳んだ紙（${r.sheets} 枚）`, `${r.thickness.toFixed(1)} mm`, r.needDeg <= r.gapDeg),
      row(`紙どうしの貫通（${r.poses} 姿勢）`, `${r.hits} か所`, r.hits === 0),
    );
  }
}
