/** DOM を1行で組むための小道具と、共通の部品。 */
type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k in el && k !== 'list') (el as unknown as Props)[k] = v;
    else el.setAttribute(k, String(v));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

/** SVG を1つだけ入れた飾り */
const drawing = (cls: string, svg: string): HTMLElement => { const el = h('i', { class: cls, 'aria-hidden': 'true' }); el.innerHTML = svg; return el; };

// 手で囲んだように、少しずつ形の違う丸
const RINGS = ['M57 6C31 2 7 12 6 30s22 25 47 24 43-12 41-29S69 4 40 8', 'M43 5C19 6 4 17 7 33s27 23 51 20 39-15 35-31S62 3 31 10', 'M62 7C40 2 11 7 7 27s18 28 45 27 45-13 42-30S74 5 49 6'];
let rings = 0;
/** 選んだものを囲む赤鉛筆の丸 */
export const ring = (): HTMLElement => drawing('ring', `<svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d="${RINGS[rings++ % RINGS.length]}"/></svg>`);

export interface Slider {
  root: HTMLElement;
  set(v: number, text: string): void;
}
/** face を渡すと、つまみに文字が入った「引っぱるタブ」になる。onTap は動かさずに離したとき */
export function slider(label: string, o: { min?: number; max?: number; step?: number; value?: number; face?: boolean; onInput: (v: number) => void; onDone?: () => void; onTap?: () => void }): Slider {
  const { min = 0, max = 1, step = 0.001 } = o;
  const input = h('input', { type: 'range', min, max, step, value: o.value ?? min, 'aria-label': label });
  const out = h('output', {});
  const root = h('label', { class: o.face ? 'pulltab' : 'slider' }, o.face ? null : h('span', {}, label), input, out);
  let held = false, moved = false, x0 = 0;
  input.addEventListener('pointerdown', (e) => { held = true; moved = !o.face; x0 = e.clientX; });
  // 指で触れるとつまみが指の位置へ飛ぶので、タブは少し動かすまで「押しただけ」とみなす
  addEventListener('pointermove', (e) => { if (held && Math.abs(e.clientX - x0) > 6) moved = true; });
  const release = (): void => {
    if (!held) return;
    held = false;
    input.blur(); // マウスで触ったあとの ← → は、つまみではなくページめくりに使う
    if (moved) o.onDone?.(); else o.onTap?.();
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  const paint = (): void => root.style.setProperty('--v', String((Number(input.value) - min) / (max - min)));
  input.addEventListener('input', () => { if (held && !moved) return; paint(); o.onInput(Number(input.value)); if (!held) o.onDone?.(); });
  paint();
  return {
    root,
    set(v, text) {
      if (!held) { input.value = String(v); paint(); }
      if (out.textContent !== text) out.textContent = text;
    },
  };
}

export interface Dial {
  root: HTMLElement;
  set(deg: number): void;
}
/** 本を横から見た図。左の表紙をつまんで回すと、そのぶん本が開く */
export function dial(label: string, o: { range: () => readonly [number, number]; onInput: (x: number) => void }): Dial {
  const [W, H, CX, CY, R] = [96, 52, 48, 45, 37];
  const art = drawing('leaf', `<svg viewBox="0 0 ${W} ${H}"><path class="arc" d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}"/><path class="page" d="M${CX} ${CY}H${CX + R}"/><path class="page cover"/><circle r="5.5"/></svg>`);
  const cover = art.querySelector<SVGPathElement>('.cover')!, knob = art.querySelector('circle')!, out = h('output', {});
  const root = h('div', { class: 'dial', role: 'slider', tabindex: '0', title: '表紙をまわして、ひらく', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 180 }, art, out);
  let now = -1, range: readonly [number, number] = [0, 180];
  const send = (deg: number): void => o.onInput(Math.min(1, Math.max(0, (deg - range[0]) / (range[1] - range[0]))));
  const follow = (e: PointerEvent): void => {
    const b = art.getBoundingClientRect(), x = e.clientX - b.left - (b.width * CX) / W, y = b.top + (b.height * CY) / H - e.clientY;
    send(y > 0 ? (Math.atan2(y, x) * 180) / Math.PI : x < 0 ? 180 : 0);
  };
  art.addEventListener('pointerdown', (e) => { range = o.range(); art.setPointerCapture(e.pointerId); follow(e); });
  art.addEventListener('pointermove', (e) => { if (art.hasPointerCapture(e.pointerId)) follow(e); });
  root.addEventListener('keydown', (e) => {
    const to = ({ ArrowUp: now + 5, ArrowRight: now + 5, ArrowDown: now - 5, ArrowLeft: now - 5, Home: 0, End: 180 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    range = o.range();
    send(to);
  });
  return {
    root,
    set(deg) {
      if (Math.abs(deg - now) < 0.05) return;
      now = deg;
      const a = (deg * Math.PI) / 180, x = (CX + R * Math.cos(a)).toFixed(2), y = (CY - R * Math.sin(a)).toFixed(2);
      cover.setAttribute('d', `M${CX} ${CY}L${x} ${y}`);
      knob.setAttribute('cx', x);
      knob.setAttribute('cy', y);
      out.textContent = `${deg.toFixed(0)}°`;
      root.setAttribute('aria-valuenow', deg.toFixed(0));
    },
  };
}

export interface Choice<T extends string> {
  root: HTMLElement;
  set(v: T): void;
}
/** 並んだ言葉から1つを丸で囲む */
export function choice<T extends string>(label: string, items: readonly (readonly [T, string, string?])[], onPick: (v: T) => void, caption = false): Choice<T> {
  const btns = items.map(([v, text, title]) => h('button', { type: 'button', title: title ?? '', onClick: () => onPick(v) }, text, ring()));
  return {
    root: h('div', { class: 'choice', role: 'group', 'aria-label': label }, caption && h('span', {}, label), ...btns),
    set(v) {
      items.forEach(([k], i) => { const on = String(k === v), b = btns[i]!; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    },
  };
}

export function download(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const nextFrame = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => ok()));
export const breathe = (): Promise<void> => new Promise((ok) => setTimeout(ok));
