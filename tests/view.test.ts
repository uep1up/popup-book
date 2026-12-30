/**
 * 描く側（Web）の検査。机構の式は紙の中心面だけを扱うので、厚みのある紙を並べたときに起きることはここで調べる。
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type PopUpScene, dot, lin, openAt, solveBook, sub, turning } from '../src/core/index.ts';
import type { V3 } from '../src/core/index.ts';
import { DURATION, movieAt } from '../src/app/movie/timeline.ts';
import { BookView } from '../src/view/bookView.ts';
import { poseCamera } from '../src/view/camera.ts';

const scene = JSON.parse(readFileSync(new URL('../public/scenes/storybook/scene.json', import.meta.url), 'utf8')) as PopUpScene;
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
    const lit = (x: number): number => {
      view.update({ book: openAt(n, 1, x), spread: scene.spreads.map(() => ({ pull: 1, train: 0 })), time: 0, confetti: 0 });
      return view.spreads[1]!.bulbs.filter((b) => b.mesh.visible).length;
    };
    const all = scene.spreads[1]!.bulbs!.length;
    expect(lit(1)).toBe(all);
    expect(lit(0.03)).toBe(0);
    // 昼（タブを引く前）は、夜の街が紙の下にしまわれている
    view.update({ book: openAt(n, 1, 1), spread: scene.spreads.map(() => ({ pull: 0, train: 0 })), time: 0, confetti: 0 });
    expect(view.spreads[1]!.bulbs.filter((b) => b.mesh.visible)).toHaveLength(0);
  });
});

describe('撮影モード', () => {
  it('表紙やページが立ち上がっても、上端が画面から出ない', () => {
    const cam = new THREE.PerspectiveCamera(), { pageWidth, pageHeight: H, overhang: o } = scene.book, r = pageWidth + o;
    let top = 0, when = 0;
    for (let t = 0; t < DURATION; t += 1 / 30) {
      if (t > 9.7 && t < 11.6) continue; // タブに寄る場面は、街の上をわざと切っている
      const { view: state, pose } = movieAt(t);
      poseCamera(cam, pose, 16 / 9, H);
      for (const g of solveBook(scene.book, scene.spreads, state.book).gutters) for (const a of [0, g.angle]) for (const y of [-o, H + o]) {
        const q = lin(g.o, [y, g.k], [r * Math.cos(a), g.b], [r * Math.sin(a), g.n]);
        const v = view.root.localToWorld(new THREE.Vector3(...q)).project(cam).y;
        if (v > top) { top = v; when = t; }
      }
    }
    expect(top, `${when.toFixed(2)}秒で画面の高さの ${(((1 - top) / 2) * 100).toFixed(1)}% しか余っていない`).toBeLessThan(0.96);
  });
});
