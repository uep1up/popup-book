/**
 * 描く側（Web）の検査。机構の式は紙の中心面だけを扱うので、厚みのある紙を並べたときに起きることはここで調べる。
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type PopUpScene, dot, lin, openAt, solveBook, sub, turning } from '../src/core/index.ts';
import type { V3 } from '../src/core/index.ts';
import { awakenedReel } from '../src/app/movie/awakened.ts';
import { gachaReel } from '../src/app/movie/gacha.ts';
import type { Reel } from '../src/app/movie/path.ts';
import { reelFor } from '../src/app/movie/timeline.ts';
import { Spells } from '../src/app/spells.ts';
import { BookView } from '../src/view/bookView.ts';
import { poseCamera } from '../src/view/camera.ts';
import { CUE_SECONDS } from '../src/view/fx/cues.ts';

const read = (id: string): PopUpScene => JSON.parse(readFileSync(new URL(`../public/scenes/${id}/scene.json`, import.meta.url), 'utf8')) as PopUpScene;

describe.each(['storybook', 'grimoire', 'gacha'])('%s', (id) => {
const scene = read(id);
const view = new BookView(scene, new Map());
const n = scene.spreads.length;

/** 紙の頂点（厚みこみ）のうち、見開きのくさびの外に出た最大の深さ [mm]。clipped=true なら、切り取り面の外は描かれないものとして除く */
function leak(clipped: boolean): { depth: number; where: string } {
  const p = new THREE.Vector3();
  let depth = 0, where = '';
  for (let j = 0; j < n - 1; j++) {
    for (let t = 0.02; t < 1; t += 0.02) {
      const book = turning(n, j, t), pose = solveBook(scene.book, scene.spreads, book);
      view.update({ book, spread: scene.spreads.map(() => ({ pull: j === 0 ? 0 : 1, train: 0.5 })), time: 0, confetti: 0 });
      view.spreads.forEach((node, i) => {
        if (!node.root.visible) return;
        const g = pose.gutters[i]!;
        for (const { mesh, frame } of node.parts) {
          if (mesh.name === 'tab') continue; // 引っぱるタブはページの外へ出るのが仕事
          mesh.updateWorldMatrix(true, false);
          const pos = mesh.geometry.getAttribute('position');
          const planes = (mesh.material as THREE.Material).clippingPlanes ?? [];
          for (let k = 0; k < pos.count; k++) {
            p.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld);
            if (clipped && planes.some((c) => c.distanceToPoint(p) < -1e-7)) continue;
            const w = view.root.worldToLocal(p.clone());
            const q = sub([w.x, w.y, w.z] as V3, g.o);
            // くさびの角度で測る: 0（右ページ）〜 g.angle（左ページ）
            const r = Math.hypot(dot(q, g.b), dot(q, g.n)), a = Math.atan2(dot(q, g.n), dot(q, g.b));
            const over = r * Math.sin(Math.min(Math.PI / 2, Math.max(-a, a - g.angle, 0)));
            if (over > depth) { depth = over; where = `見開き${i + 1} ${frame} めくり${t.toFixed(2)}`; }
          }
        }
      });
    }
  }
  return { depth, where };
}

describe('ページをめくっている途中', () => {
  it('紙の厚みが、台紙を突き抜けて隣の見開きに出ない', () => {
    const bare = leak(false), drawn = leak(true);
    expect(bare.depth, '切り取りが無ければ、紙の厚みの半分ほど外へ出る（検査が効いている確認）').toBeGreaterThan(0.1);
    expect(drawn.depth, drawn.where).toBeLessThan(1e-4);
  });

  it('紙に触れるまで倒れた豆電球は描かない', () => {
    const spec = scene.spreads[1]!, lit = (x: number, pull: number): string[] => {
      view.update({ book: openAt(n, 1, x), spread: scene.spreads.map(() => ({ pull, train: 0 })), time: 0, confetti: 0 });
      return view.spreads[1]!.bulbs.flatMap((b, i) => (b.mesh.visible ? [spec.bulbs![i]!.id] : []));
    };
    // タブを引く前と後で、めくれる紙の下にしまわれるほうの電球は消える
    const on = (fold: string): string[] => spec.bulbs!.filter((b) => { const m = spec.mechanisms.find((x) => x.id === b.panel.split('.')[0]); return m?.type === 'vfold' && m.on === fold; }).map((b) => b.id);
    expect(on('flip.after').length).toBeGreaterThan(0);
    expect(lit(1, 1)).toEqual(on('flip.after'));
    expect(lit(1, 0)).toEqual(on('flip.before'));
    expect(lit(0.03, 1)).toEqual([]);
  });
});

describe('撮影モード', () => {
  // 見開き2でタブに寄る場面は、本の上をわざと切っている
  it('表紙やページが立ち上がっても、上端が画面から出ない', () => framed(scene, view, reelFor(view), 9.7, 11.6));
});
});

/** 台本のどのコマでも、立ち上がった紙の上端が画面に入っている（close〜until の寄りは除く） */
function framed(scene: PopUpScene, view: BookView, reel: Reel, close: number, until: number): void {
  const cam = new THREE.PerspectiveCamera(), { pageWidth, pageHeight: H, overhang: o } = scene.book, r = pageWidth + o;
  let top = 0, when = 0;
  for (let t = 0; t < reel.seconds; t += 1 / 30) {
    if (t > close && t < until) continue;
    const { view: state, pose } = reel.at(t);
    poseCamera(cam, pose, 16 / 9, H);
    for (const g of solveBook(scene.book, scene.spreads, state.book).gutters) for (const a of [0, g.angle]) for (const y of [-o, H + o]) {
      const q = lin(g.o, [y, g.k], [r * Math.cos(a), g.b], [r * Math.sin(a), g.n]);
      const v = view.root.localToWorld(new THREE.Vector3(...q)).project(cam).y;
      if (v > top) { top = v; when = t; }
    }
  }
  expect(top, `${when.toFixed(2)}秒で画面の高さの ${(((1 - top) / 2) * 100).toFixed(1)}% しか余っていない`).toBeLessThan(0.96);
}

describe('演出つきの本', () => {
  const scene = read('grimoire'), reel = awakenedReel(scene);

  it('表紙やページが立ち上がっても、上端が画面から出ない', () => framed(scene, new BookView(scene, new Map()), reel, 10.9, 12.3));

  it('撮影の始まりと終わりがつながる', () => {
    const a = reel.at(0), b = reel.at(reel.seconds - 1e-4);
    for (const k of [0, 1, 2]) { expect(b.pose.eye[k]).toBeCloseTo(a.pose.eye[k]!, 1); expect(b.pose.target[k]).toBeCloseTo(a.pose.target[k]!, 1); }
    expect([a.view.fx!.cover, b.view.fx!.cover!]).toEqual([0, expect.closeTo(0, 4)]);
    // 見せ場は、本が閉じ始める前に終わっている
    for (const c of b.view.fx!.cues) expect(c.at + CUE_SECONDS[c.kind]).toBeLessThan(32.2);
  });

  it('開き切ると一度だけ始まり、タブを戻すか閉じるともう一度できる', () => {
    const s = new Spells(), kinds = (): string => s.cues.map((c) => `${c.kind}@${c.at}`).join(' ');
    s.update(0, 'summon', 0.9, 0);
    expect(kinds()).toBe('');
    s.update(1, 'summon', 1, 0);
    s.update(2, 'summon', 1, 0);
    expect(kinds()).toBe('summon@1');
    s.update(3, 'seal', 1, 0.5);
    expect(kinds()).toBe('summon@1');
    s.update(4, 'seal', 1, 1);
    s.update(5, 'seal', 1, 1);
    expect(kinds()).toBe('summon@1 unseal@4');
    s.update(6, 'seal', 1, 0);
    s.update(7, 'seal', 1, 1);
    expect(kinds()).toBe('summon@1 unseal@7');
    s.update(8, 'dragon', 1, 1);
    s.update(9, 'dragon', 0.2, 1);
    s.update(10, 'dragon', 1, 1);
    expect(kinds()).toBe('summon@1 unseal@7 battle@10');
  });

  it('連打しても、一度に見える魔法は3つまで。終わったものは片づく', () => {
    const s = new Spells();
    for (let i = 0; i < 9; i++) s.cast(i * 0.1, [0, 0, 0]);
    expect(s.cues.map((c) => c.n)).toEqual([6, 7, 8]);
    s.update(0.9 + CUE_SECONDS.cast, 'dragon', 1, 0);
    expect(s.cues.filter((c) => c.kind === 'cast')).toHaveLength(0);
  });
});

describe('星呼びの書', () => {
  const scene = read('gacha'), view = new BookView(scene, new Map(scene.spreads[2]!.deck!.map((id) => [id, new THREE.Texture()]))), reel = gachaReel(scene), wish = view.spreads[1]!, shower = view.spreads[2]!;
  const state = (t: number): ReturnType<Reel['at']>['view'] => reel.at(t).view;

  it('表紙やページが立ち上がっても、上端が画面から出ない', () => framed(scene, view, reel, 9.2, 10));

  it('撮影の始まりと終わりがつながる', () => {
    const a = reel.at(0), b = reel.at(reel.seconds - 1e-4);
    for (const k of [0, 1, 2]) { expect(b.pose.eye[k]).toBeCloseTo(a.pose.eye[k]!, 1); expect(b.pose.target[k]).toBeCloseTo(a.pose.target[k]!, 1); }
    expect([a.view.fx!.cover, b.view.fx!.cover!]).toEqual([0, expect.closeTo(0, 4)]);
    expect(b.view.spread[1]!.pull).toBeCloseTo(a.view.spread[1]!.pull, 4);
  });

  it('呼ばれた1人だけが表に出て、入れ替わるのは紙がしまわれているときだけ', () => {
    let who = wish.variant, swaps = 0;
    for (let t = 0; t < reel.seconds; t += 1 / 60) {
      view.update(state(t));
      if (wish.root.visible && wish.open) expect(new Set(wish.parts.filter((p) => p.variant && p.mesh.visible).map((p) => p.variant))).toEqual(new Set([wish.variant]));
      if (wish.variant !== who) { swaps++; who = wish.variant; expect(state(t).spread[1]!.pull).toBeLessThan(0.02); }
    }
    expect(swaps).toBeGreaterThanOrEqual(2);
  });

  it('隠れている紙は、クリックの対象にならない', () => {
    view.update(state(20));
    const hidden = wish.parts.filter((p) => p.variant && p.variant !== wish.variant).map((p) => p.mesh), on = view.pickables();
    expect(hidden.length).toBeGreaterThan(8);
    expect(hidden.some((m) => on.includes(m))).toBe(false);
  });

  it('札は、出た人の絵に替わる（紙の形はそのまま）', () => {
    const cards = shower.parts.filter((p) => p.card), shape = cards.map((p) => p.mesh.geometry), map = (): unknown[] => cards.map((p) => (p.mesh.material as THREE.MeshStandardMaterial).map);
    view.update(state(25));
    const back = map();
    view.update(state(33));
    expect(new Set(cards.map((p) => p.card!.slot)).size).toBe(10);
    map().forEach((m, i) => { expect(m).toBeInstanceOf(THREE.Texture); expect(m).not.toBe(back[i]); });
    expect(cards.map((p) => p.mesh.geometry)).toEqual(shape);
    for (const p of cards) expect(p.mesh.scale.toArray()).toEqual([1, 1, 1]);
  });
});
