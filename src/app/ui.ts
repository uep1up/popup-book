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

export interface Slider {
  root: HTMLElement;
  set(v: number, text: string): void;
}
export function slider(label: string, o: { min?: number; max?: number; step?: number; value?: number; onInput: (v: number) => void; onDone?: () => void }): Slider {
  const { min = 0, max = 1, step = 0.001 } = o;
  const input = h('input', { type: 'range', min, max, step, value: o.value ?? min, 'aria-label': label });
  const out = h('output', {});
  let held = false;
  input.addEventListener('pointerdown', () => { held = true; });
  addEventListener('pointerup', () => { if (held) { held = false; o.onDone?.(); } });
  const paint = (): void => input.style.setProperty('--fill', `${((Number(input.value) - min) / (max - min)) * 100}%`);
  input.addEventListener('input', () => { paint(); o.onInput(Number(input.value)); });
  paint();
  return {
    root: h('label', { class: 'slider' }, h('span', {}, label), input, out),
    set(v, text) {
      if (!held) { input.value = String(v); paint(); }
      if (out.textContent !== text) out.textContent = text;
    },
  };
}

export interface Segmented<T extends string> {
  root: HTMLElement;
  set(v: T): void;
}
export function segmented<T extends string>(label: string, items: readonly (readonly [T, string, string?])[], onPick: (v: T) => void): Segmented<T> {
  const btns = items.map(([v, text, title]) => h('button', { type: 'button', title: title ?? '', onClick: () => onPick(v) }, text));
  return {
    root: h('div', { class: 'segmented', role: 'group', 'aria-label': label }, ...btns),
    set(v) {
      items.forEach(([k], i) => btns[i]!.setAttribute('aria-pressed', String(k === v)));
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
