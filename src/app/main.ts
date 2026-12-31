/** 起動・モード切替・入力・描画ループ。 */
import * as THREE from 'three';
import type { PopUpScene } from '../core/types.ts';
import type { BuiltScene } from '../scenes/builder.ts';
import { BookView, texturesFromCanvases, texturesFromScene } from '../view/bookView.ts';
import type { Fx } from '../view/fx/fx.ts';
import { MechanismOverlay } from '../view/mechanism.ts';
import { BookBar } from './bookBar.ts';
import { Inspector } from './inspector.ts';
import type { Maker } from './maker/maker.ts';
import { MoviePanel } from './movie/panel.ts';
import { CameraRig } from './rig.ts';
import { Storybook } from './storybook.ts';
import { h, ring } from './ui.ts';
import { Viewport } from './viewport.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);

/** 棚にある本。最初の1冊が既定で、?book=grimoire のように選べる。awakened は魔導書と同じ紙に、ゲームのような演出を重ねたもの */
const SHELF = ['storybook', 'grimoire', 'awakened', 'gacha'] as const;
type BookId = (typeof SHELF)[number];
/** 演出つきの本: どの紙を使うか（of）、題名、演出のコード（その本を開くときに初めて読む） */
const LIVELY: Partial<Record<BookId, { of: Exclude<BookId, 'awakened'>; title?: string; fx: () => Promise<new (v: BookView) => Fx> }>> = {
  awakened: { of: 'grimoire', title: '飛びだす魔導書・覚醒', fx: async () => (await import('../view/fx/grimoire.ts')).GrimoireFx },
  gacha: { of: 'gacha', fx: async () => (await import('../view/fx/gacha.ts')).GachaFx },
};

interface Loaded {
  view: BookView;
  built: (BuiltScene & { warnings: string[] }) | null;
  /** 裏で読んでいる絵が全部届くまで */
  arrived: Promise<void>;
  /** もう使わない。届きかけの絵も捨てる */
  drop: () => void;
}

/** 本を読む。演出つきの本は、紙に演出を重ねる。?source=code&fx=0 なら紙だけ（書き出し用） */
async function loadBook(id: BookId, vp: Viewport, progressive: boolean, onUpdate: () => void): Promise<Loaded> {
  const lively = LIVELY[id];
  if (!lively) return loadPaper(id as Exclude<BookId, 'awakened'>, vp, progressive, onUpdate);
  const [got, Fx] = await Promise.all([loadPaper(lively.of, vp, progressive, onUpdate), lively.fx(), document.fonts.load('900 40px Obi', 'なついた')]);
  if (lively.title) got.view.scene.title = lively.title;
  got.view.fx = new Fx(got.view);
  got.view.fx.gentle = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return got;
}

/** 書き出し済みの scene.json を読む。?source=code のときだけ、コードから描き起こす */
async function loadPaper(id: Exclude<BookId, 'awakened'>, vp: Viewport, progressive: boolean, onUpdate: () => void): Promise<Loaded> {
  if (params.get('source') === 'code') {
    const built = (await import('../scenes/index.ts')).buildBook(id), view = new BookView(built.scene, await texturesFromCanvases(built.canvases));
    return { view, built, arrived: Promise.resolve(), drop: () => view.dispose() };
  }
  const base = `./scenes/${id}/`;
  const r = await fetch(`${base}scene.json`);
  if (!r.ok) throw new Error(`絵本のデータ（public/scenes/${id}）がありません。npm run scene で書き出してください`);
  const scene = (await r.json()) as PopUpScene, n = scene.spreads.length;
  if (!progressive) {
    const view = new BookView(scene, await texturesFromScene(scene, base));
    return { view, built: null, arrived: Promise.resolve(), drop: () => view.dispose() };
  }
  let live = true, all = (): void => {};
  const arrived = new Promise<void>((ok) => { all = ok; });
  // 取り替えの間は2冊ぶんの下ごしらえが1つの列に並ぶので、しまった本の番が来ても何もしない
  const later = (run: () => void, calm = false): void => { if (live) vp.later(() => { if (live) run(); }, calm); };
  // 表紙だけ待って見せ、残りは見開きの順に裏で読む。届いた絵は1枚ずつ GPU へ送り、そろった見開きは先に1度描いておく
  const textures = await texturesFromScene(scene, base, 8, {
    renderer: vp.renderer,
    after: vp.stage.ready,
    eager: [scene.book.coverFront, scene.book.coverBack].filter((x): x is string => !!x),
    batches: scene.spreads.map((s) => [
      s.ground,
      ...s.mechanisms.flatMap((m) => [
        ...(m.type === 'pullflip' && m.strapFront ? [m.strapFront] : []),
        ...m.parts.flatMap((p) => [p.front, p.back]),
      ]),
      ...(s.train?.cars.flatMap((c) => [c.part.front, c.part.back]) ?? []),
      ...(s.deck ?? []),
    ].filter((x): x is string => !!x)),
    onImage: (steps) => { steps.forEach((s) => later(s)); later(onUpdate); },
    onBatch: (i) => { if (i < n) later(() => vp.rehearse(view, i), true); else all(); },
  });
  const view = new BookView(scene, textures);
  return { view, built: null, arrived, drop: () => { live = false; view.dispose(); } };
}

async function start(): Promise<void> {
  const vp = new Viewport(canvas);
  const devMode = params.has('dev');
  let dirty = true, held = false;
  let id: BookId = SHELF.find((b) => b === params.get('book')) ?? SHELF[0];
  /** 裏で届いた絵が見えているかもしれないとき（本が開いているとき）だけ描き直す */
  const refresh = (): void => { if (book.nav.x > 0) { dirty = true; vp.pipe.reset(); } };
  const load = (b: BookId): Promise<Loaded> => loadBook(b, vp, !devMode, refresh);
  let [now] = await Promise.all([load(id), vp.stage.ready]);
  const overlay = new MechanismOverlay();
  const rig = new CameraRig(), inspector = new Inspector();

  const barOf = (b: Storybook): BookBar => new BookBar(() => b, b.spreads.map((_, i) => String(i + 1)), true, b.spreads.map((s) => s.title));
  let book = new Storybook(now.view), bar = barOf(book);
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
  /** 机に置いた本に合わせて、画面の色・題名・URL を替える */
  const dress = (): void => {
    document.body.dataset.book = id;
    document.title = now.view.scene.title;
    if (devMode) vp.warm(now.view);
    else vp.compile();
  };
  show(now.view);
  dress();
  // 画面が作り直されると、送り終えて捨てた絵を戻せない。開き直すのがいちばん早い
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  document.querySelector('#boot')?.remove();
  sessionStorage.removeItem('retry');

  // ── 画面の部品 ──────────────────────────────────────────────────────
  const hint = h('p', { class: 'hint off' }, '表紙をつまんで、左へ');
  let touched = false;
  /** 操作の案内。伝わったら、もう出さない */
  const guide = (): void => {
    const text = !touched ? '表紙をつまんで、左へ' : book.hint;
    if (text && hint.textContent !== text) hint.textContent = text;
    hint.classList.toggle('off', !text);
  };
  const movie = new MoviePanel(vp, () => now.view, async () => { await now.arrived; vp.finishChores(); }, () => { layout(); dirty = true; }, () => { clean = true; layout(); });
  const mechBtn = h('button', { type: 'button', class: 'word', title: '折り線と検算を見る（K）', 'aria-pressed': 'false', onClick: () => toggleMechanism() }, 'しくみ', ring());
  const movieBtn = h('button', { type: 'button', class: 'word', title: '動画にする（M）', onClick: () => toggleMovie() }, '撮影');
  const modeBtn = h('button', { type: 'button', class: 'word', onClick: () => void setMode(mode === 'book' ? 'maker' : 'book') });
  const links = h('nav', { class: 'links' }, mechBtn, movieBtn, modeBtn);
  // 画面の部品は、下の端に敷いた1本の帯にすべて収める
  const obi = h('footer', { class: 'obi' }, hint, inspector.root, bar.root, links, movie.root);
  ui.append(obi);

  function layout(): void {
    document.body.classList.toggle('clean', clean);
    bar.root.hidden = movie.active || mode !== 'book';
    if (maker) maker.root.hidden = maker.bar.root.hidden = movie.active || mode !== 'maker';
    links.hidden = movie.active;
    inspector.root.hidden = !mechanism || movie.active;
    movieBtn.hidden = mode !== 'book';
    modeBtn.textContent = mode === 'book' ? '写真からつくる' : '絵本にもどる';
  }
  let clean = false, mechanism = false;
  const toggleMechanism = (): void => {
    mechanism = overlay.group.visible = !mechanism;
    mechBtn.setAttribute('aria-pressed', String(mechanism));
    layout();
    dirty = true;
  };
  const toggleMovie = (): void => {
    if (swapping) return;
    if (movie.active) { clean = false; movie.close(); }
    else if (mode === 'book') { clean = false; hint.classList.add('off'); show(now.view); movie.open(); }
    rig.snap();
  };
  const setMode = async (m: 'book' | 'maker'): Promise<void> => {
    if (swapping) return;
    if (movie.active) movie.close();
    mode = m;
    if (m === 'maker' && !maker) {
      const { Maker: M } = await import('./maker/maker.ts');
      maker = new M(vp, () => { dirty = true; rig.snap(); });
      links.before(maker.root, maker.bar.root);
      void maker.start();
    } else if (m === 'maker' && maker?.built) {
      maker.warm();
    }
    hint.classList.add('off');
    rig.reset();
    rig.snap();
    layout();
  };
  layout();

  // ── 本の取り替え ────────────────────────────────────────────────────
  // 閉じて、机の左へ滑らせ、右から次の本を出す。読み込みはその間に済ませる
  let swapping = false;
  let glide: { from: number; to: number; time: number; dur: number; done: () => void } | null = null;
  const slide = (from: number, to: number, dur: number): Promise<void> => new Promise((done) => { glide = { from, to, time: 0, dur, done }; });
  let shut: (() => void) | null = null;
  async function swapBook(): Promise<void> {
    if (swapping || mode !== 'book' || movie.active) return;
    swapping = true;
    const next = SHELF[(SHELF.indexOf(id) + 1) % SHELF.length]!, coming = load(next);
    coming.catch(() => {});
    try {
      if (book.nav.x > 0) { book.close(); await new Promise<void>((ok) => { shut = ok; }); }
      await slide(0, -8, 0.5);
      const got = await coming, old = now, oldBar = bar;
      now = got;
      id = next;
      book = new Storybook(now.view);
      bar = barOf(book);
      now.view.root.position.x = 8;
      show(now.view);
      old.drop();
      oldBar.root.replaceWith(bar.root);
      dress();
      const url = new URL(location.href);
      if (id === SHELF[0]) url.searchParams.delete('book'); else url.searchParams.set('book', id);
      history.replaceState(null, '', url);
      await slide(8, 0, 0.75);
    } catch (e) {
      console.error(e);
      await slide(-8, 0, 0.5);
    } finally {
      swapping = false;
    }
  }

  // ── 入力 ────────────────────────────────────────────────────────────
  const size = new THREE.Vector2(), at = new THREE.Vector2();
  const locate = (e: PointerEvent | MouseEvent): THREE.Vector2 => {
    size.set(canvas.clientWidth, canvas.clientHeight);
    return at.set((e.clientX / size.x) * 2 - 1, 1 - (e.clientY / size.y) * 2);
  };
  const touches = new Map<number, { x: number; y: number }>();
  let drag: { kind: 'book' | 'orbit'; x: number; y: number; far: number } | null = null, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (held || swapping) return;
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
    const p = player();
    if (drag && drag.far <= 4 && e.type === 'pointerup' && p?.cast()) dirty = true;
    else if (drag?.kind === 'book') p?.pointerUp(drag.far > 4);
    drag = null;
    canvas.classList.remove('busy');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!movie.active) rig.wheel(e.deltaY); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { if (!player()?.hover(locate(e), vp.camera)) rig.reset(); });
  addEventListener('resize', () => { vp.resize(); dirty = true; });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLInputElement && (e.target.type !== 'range' || e.key.startsWith('Arrow')))) return;
    const p = player();
    const keys: Record<string, () => void> = {
      m: toggleMovie, k: toggleMechanism, h: () => { clean = !clean; layout(); },
      escape: () => { if (movie.active) toggleMovie(); else if (clean) { clean = false; layout(); } },
      arrowright: () => p?.step(1), arrowleft: () => p?.step(-1), t: () => p?.tapPull(),
      l: () => { if (p) { const o = ['auto', 'morning', 'sunset', 'night'] as const; p.setLight(o[(o.indexOf(p.light) + 1) % 4]!); } },
      ' ': () => (movie.active ? movie.toggle() : p?.toggleOpen()),
    };
    const run = keys[e.key.toLowerCase()];
    if (!run || swapping || (movie.active && !['m', 'escape', ' ', 'h'].includes(e.key.toLowerCase()))) return;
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
    document.body.classList.toggle('night', vp.night > 0.5);
    if (movie.active) { vp.setInset([0, 0, 0, 0], 9); movie.frame(dt); if (!movie.recording) vp.chore(false); return; }
    const p = player();
    show(p?.view ?? null);
    if (!p) { if (dirty) { vp.renderer.setRenderTarget(null); vp.renderer.clear(); dirty = false; } return; }
    const inset = vp.setInset(clean ? [0, 0, 0, 0] : [14, 0, obi.offsetHeight + (mode === 'book' && (!touched || book.view.fx) ? 56 : 14), 0], dt);
    const t = p.update(dt, vp.aspect, vp.pad);
    const cam = rig.update(t.orbit, dt);
    const gliding = glide !== null;
    if (glide) {
      const g = glide;
      g.time += dt;
      const u = Math.min(1, g.time / g.dur), k = g.to === 0 ? 1 - (1 - u) ** 3 : u ** 3; // 出ていくときは加速、来るときは減速
      p.view.root.position.x = g.from + (g.to - g.from) * k;
      p.view.root.updateMatrixWorld();
      if (u >= 1) { glide = null; g.done(); }
    }
    const moving = t.moving || cam.moving || inset || dirty || gliding;
    dirty = false;
    if (moving) {
      vp.pose(p.view, t.view, t.lights);
      if (mechanism) { overlay.group.visible = true; overlay.update(p.spreads.map((_, j) => p.view.shown(j)), p.view.solved); }
      const cur = p.nav.current;
      inspector.update(p.view.scene.book, p.view.shown(cur), p.view.solved[cur] ?? null, p.theta);
    }
    vp.frame(p.view, cam.pose, moving, dt, t.fast || cam.moving || gliding);
    if (shut && book.nav.x === 0) { shut(); shut = null; }
    vp.chore(!t.fast && !cam.moving && !drag && !swapping);
    if (mode === 'book') { bar.update(); touched ||= book.nav.x > 0.02; guide(); } else maker!.bar.update();
    if (hover && !drag) {
      const k = p.hover(locate(hover), vp.camera);
      canvas.classList.toggle('pull', k === 'pull');
      canvas.classList.toggle('page', k === 'page');
      canvas.classList.toggle('cast', k === 'cast');
      hover = null;
    }
  };

  if (devMode || now.built) (await import('./dev.ts')).installDev(vp, () => shown ?? now.view, now.built, (on) => { held = on; dirty = true; });
  Object.assign(window, { ready: true, popup: { vp, rig, setMode, swapBook, movie, get book() { return book; }, get maker() { return maker; } } });
  requestAnimationFrame(loop);
}

start().catch((e: unknown) => {
  console.error(e);
  document.querySelector('#boot')?.remove();
  ui.append(h('div', { class: 'error' }, h('h2', {}, '絵本をひらけませんでした'), h('p', {}, e instanceof Error ? e.message : String(e))));
});
