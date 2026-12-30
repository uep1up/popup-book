/** 起動・モード切替・入力・描画ループ。 */
import * as THREE from 'three';
import type { PopUpScene } from '../core/types.ts';
import type { BuiltScene } from '../scenes/builder.ts';
import { BookView, texturesFromCanvases, texturesFromScene } from '../view/bookView.ts';
import { MechanismOverlay } from '../view/mechanism.ts';
import { BookBar } from './bookBar.ts';
import { Inspector } from './inspector.ts';
import type { Maker } from './maker/maker.ts';
import { MoviePanel } from './movie/panel.ts';
import { CameraRig } from './rig.ts';
import { Storybook } from './storybook.ts';
import { h } from './ui.ts';
import { Viewport } from './viewport.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);

/** 書き出し済みの scene.json を読む。?source=code のときだけ、コードから描き起こす */
async function loadStorybook(progressive: boolean, onUpdate: () => void): Promise<{ view: BookView; built: (BuiltScene & { warnings: string[] }) | null }> {
  if (params.get('source') !== 'code') {
    const base = './scenes/storybook/';
    const r = await fetch(`${base}scene.json`);
    if (!r.ok) throw new Error('絵本のデータ（public/scenes/storybook）がありません。npm run scene で書き出してください');
    const scene = (await r.json()) as PopUpScene;
    const texOpt = progressive ? {
      eager: [scene.book.coverFront, scene.book.coverBack].filter((x): x is string => !!x),
      batches: scene.spreads.map((s) => [
        s.ground,
        ...s.mechanisms.flatMap((m) => [
          ...(m.type === 'pullflip' && m.strapFront ? [m.strapFront] : []),
          ...m.parts.flatMap((p) => [p.front, p.back]),
        ]),
        ...(s.train?.cars.flatMap((c) => [c.part.front, c.part.back]) ?? []),
      ].filter((x): x is string => !!x)),
      onUpdate,
    } : undefined;
    return { view: new BookView(scene, await texturesFromScene(scene, base, 8, texOpt)), built: null };
  }
  const built = (await import('../scenes/index.ts')).buildStorybook();
  return { view: new BookView(built.scene, await texturesFromCanvases(built.canvases)), built };
}

async function start(): Promise<void> {
  const vp = new Viewport(canvas);
  const devMode = params.has('dev');
  let dirty = true, held = false;
  const [{ view, built }] = await Promise.all([
    loadStorybook(!devMode, () => { dirty = true; vp.pipe.reset(); }),
    vp.stage.ready,
  ]);
  const overlay = new MechanismOverlay();
  const rig = new CameraRig(), inspector = new Inspector();
  inspector.root.classList.add('sheet');

  const book = new Storybook(view);
  const bar = new BookBar(book);
  let maker: Maker | null = null;
  let mode: 'book' | 'maker' = 'book';
  const player = (): Storybook | null => (mode === 'book' ? book : (maker?.player ?? null));
  let shown: BookView | null = null;
  const show = (v: BookView | null): void => {
    if (shown === v) return;
    if (shown) { vp.stage.scene.remove(shown.root); shown.root.remove(overlay.group); }
    if (v) { vp.stage.scene.add(v.root); v.root.add(overlay.group); }
    shown = v;
    dirty = true;
  };
  show(view);
  if (devMode) vp.warm(view);
  document.querySelector('#boot')?.remove();

  // ── 画面の部品 ──────────────────────────────────────────────────────
  const hint = h('p', { class: 'hint' });
  let hintStage = 0;
  const say = (text: string): void => { if (hint.textContent !== text) hint.textContent = text; hint.classList.remove('off'); };
  const movie = new MoviePanel(vp, () => view, () => { layout(); dirty = true; }, () => { clean = true; layout(); });
  const mechBtn = h('button', { type: 'button', 'aria-pressed': 'false', onClick: () => toggleMechanism() }, 'しくみ', h('kbd', {}, 'K'));
  const movieBtn = h('button', { type: 'button', onClick: () => toggleMovie() }, '撮影', h('kbd', {}, 'M'));
  const tabs = ([['book', '絵本'], ['maker', '写真からつくる']] as const).map(([m, t]) => h('button', { type: 'button', role: 'tab', onClick: () => void setMode(m) }, t));
  ui.append(h('header', { class: 'top' }, h('nav', { class: 'tabs sheet', role: 'tablist' }, ...tabs), h('div', { class: 'tools sheet' }, mechBtn, movieBtn)), inspector.root, bar.root, movie.root, hint);

  function layout(): void {
    document.body.classList.toggle('clean', clean);
    bar.root.hidden = movie.active || mode !== 'book';
    if (maker) maker.root.hidden = maker.bar.root.hidden = movie.active || mode !== 'maker';
    tabs.forEach((b, i) => b.setAttribute('aria-selected', String((i === 0) === (mode === 'book'))));
    movieBtn.hidden = mode !== 'book';
  }
  let clean = false;
  const toggleMechanism = (): void => {
    const on = inspector.toggle();
    overlay.group.visible = on;
    mechBtn.setAttribute('aria-pressed', String(on));
    dirty = true;
  };
  const toggleMovie = (): void => {
    if (movie.active) { clean = false; movie.close(); }
    else if (mode === 'book') { clean = false; hint.classList.add('off'); show(view); movie.open(); }
    rig.snap();
  };
  const setMode = async (m: 'book' | 'maker'): Promise<void> => {
    if (movie.active) movie.close();
    mode = m;
    if (m === 'maker' && !maker) {
      const { Maker: M } = await import('./maker/maker.ts');
      maker = new M(vp, () => { dirty = true; rig.snap(); });
      ui.append(maker.root, maker.bar.root);
      void maker.start();
    }
    hint.classList.add('off');
    rig.reset();
    rig.snap();
    layout();
  };
  layout();

  // ── 入力 ────────────────────────────────────────────────────────────
  const size = new THREE.Vector2(), at = new THREE.Vector2();
  const locate = (e: PointerEvent | MouseEvent): THREE.Vector2 => {
    size.set(canvas.clientWidth, canvas.clientHeight);
    return at.set((e.clientX / size.x) * 2 - 1, 1 - (e.clientY / size.y) * 2);
  };
  const touches = new Map<number, { x: number; y: number }>();
  let drag: { kind: 'book' | 'orbit'; x: number; y: number; far: number } | null = null, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (held) return;
    if (movie.active) {
      if (e.button !== 0) return;
      if (clean) { clean = false; layout(); }
      else movie.toggle();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { if (drag?.kind === 'book') player()?.pointerUp(true); drag = null; pinch = spread(); return; }
    const p = player();
    drag = { kind: e.button === 0 && p?.pointerDown(locate(e), vp.camera, size) ? 'book' : 'orbit', x: e.clientX, y: e.clientY, far: 0 };
    canvas.classList.add('busy');
  });
  const spread = (): number => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  let hover: PointerEvent | null = null;
  canvas.addEventListener('pointermove', (e) => {
    if (movie.active) return;
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { const d = spread(); rig.wheel((pinch - d) * 3); pinch = d; return; }
    if (!drag) { hover = e; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far += Math.hypot(dx, dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.kind === 'orbit') { rig.drag(dx, dy); player()?.wake(); }
    else if (drag.far > 4) player()?.pointerMove(locate(e), vp.camera, size);
  });
  const release = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    if (drag?.kind === 'book') { player()?.pointerUp(drag.far > 4); hintStage = Math.max(hintStage, 1); }
    drag = null;
    canvas.classList.remove('busy');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!movie.active) rig.wheel(e.deltaY); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { if (!player()?.hover(locate(e), vp.camera)) rig.reset(); });
  addEventListener('resize', () => { vp.resize(); dirty = true; });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLInputElement && e.target.type !== 'range')) return;
    const p = player();
    const keys: Record<string, () => void> = {
      m: toggleMovie, k: toggleMechanism, h: () => { clean = !clean; layout(); },
      escape: () => { if (movie.active) toggleMovie(); else if (clean) { clean = false; layout(); } },
      arrowright: () => p?.step(1), arrowleft: () => p?.step(-1), t: () => p?.animatePull(p.pull > 0.5 ? 0 : 1),
      l: () => { if (p) { const o = ['auto', 'morning', 'sunset', 'night'] as const; p.setLight(o[(o.indexOf(p.light) + 1) % 4]!); } },
      ' ': () => (movie.active ? movie.toggle() : p?.toggleOpen()),
    };
    const run = keys[e.key.toLowerCase()];
    if (!run || (movie.active && !['m', 'escape', ' ', 'h'].includes(e.key.toLowerCase()))) return;
    e.preventDefault();
    if (e.target instanceof HTMLElement && e.key === ' ') e.target.blur();
    run();
  });

  // ── 描画ループ ──────────────────────────────────────────────────────
  let last = performance.now();
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (held) return;
    if (movie.active) { vp.setInset([0, 0, 0, 0], 9); movie.frame(dt); return; }
    const p = player();
    show(p?.view ?? null);
    if (!p) { if (dirty) { vp.renderer.setRenderTarget(null); vp.renderer.clear(); dirty = false; } return; }
    const wide = innerWidth > 720 && !clean;
    const low = mode === 'book' ? bar.root : maker!.bar.root;
    // 狭い画面では、作る画面が上に重なるぶん、本を下へずらす
    const top = !wide && mode === 'maker' ? maker!.root.getBoundingClientRect().bottom + 6 : 58;
    const inset = vp.setInset(clean ? [0, 0, 0, 0] : [top, wide && !inspector.root.hidden ? 310 : 0, low.offsetHeight + 26, wide && mode === 'maker' ? 318 : 0], dt);
    const t = p.update(dt, vp.aspect, vp.pad);
    const cam = rig.update(t.orbit, dt);
    const moving = t.moving || cam.moving || inset || dirty;
    dirty = false;
    if (moving) {
      vp.pose(p.view, t.view, t.lights);
      if (overlay.group.visible || !inspector.root.hidden) { overlay.group.visible = !inspector.root.hidden; overlay.update(p.spreads, p.view.solved); }
      const cur = p.nav.current;
      inspector.update(p.view.scene.book, p.spreads[cur]!, p.view.solved[cur] ?? null, p.theta);
    }
    vp.frame(p.view, cam.pose, moving, dt, t.fast || cam.moving);
    if (mode === 'book') { bar.update(); guide(); } else maker!.bar.update();
    if (hover && !drag) {
      const k = p.hover(locate(hover), vp.camera);
      canvas.classList.toggle('pull', k === 'pull');
      canvas.classList.toggle('page', k === 'page');
      hover = null;
    }
  };

  /** はじめての人向けの一言。操作が伝わったら出さない */
  function guide(): void {
    const { nav } = book;
    if (hintStage === 0 && nav.x < 0.02 && !nav.busy) say('表紙をつまんで、左へめくってください');
    else if (hintStage < 2 && nav.current === 1 && nav.x > 0.98 && nav.t === 0 && book.pull < 0.02) say('右下の「引っぱる →」のタブをつまんで、右へ');
    else {
      if (book.pull > 0.1) hintStage = 2;
      hint.classList.add('off');
    }
  }

  if (params.has('dev') || built) (await import('./dev.ts')).installDev(vp, () => shown ?? view, built, (on) => { held = on; dirty = true; });
  Object.assign(window, { ready: true, popup: { vp, book, rig, get maker() { return maker; }, setMode, movie } });
  requestAnimationFrame(loop);
}

start().catch((e: unknown) => {
  console.error(e);
  document.querySelector('#boot')?.remove();
  ui.append(h('div', { class: 'error' }, h('h2', {}, '絵本をひらけませんでした'), h('p', {}, e instanceof Error ? e.message : String(e))));
});
