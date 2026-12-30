/** 紙パーツ1枚の立体: おもて面・裏面・切り口。局所座標は mm、厚みは z 方向に中心振り分け。 */
import * as THREE from 'three';
import type { PartSpec, TextureSpec } from '../core/types.ts';

export function buildPartGeometry(part: PartSpec, thickness: number, tex?: TextureSpec): THREE.BufferGeometry {
  const toV = (l: readonly (readonly [number, number])[]): THREE.Vector2[] => l.map(([x, y]) => new THREE.Vector2(x, y));
  const outer = toV(part.outline);
  if (THREE.ShapeUtils.area(outer) < 0) outer.reverse();
  const holes = (part.holes ?? []).map((h) => {
    const v = toV(h);
    if (THREE.ShapeUtils.area(v) > 0) v.reverse();
    return v;
  });
  const faces = THREE.ShapeUtils.triangulateShape(outer, holes);
  const ring = [outer, ...holes].flat();
  const n = ring.length;
  const z = thickness / 2 , lift = part.lift ?? 0;

  const pos: number[] = [], nor: number[] = [], uv: number[] = [], surf: number[] = [], idx: number[] = [];
  const [x0, y0, x1, y1] = tex?.rect ?? [0, 0, 1, 1];
  const push = (p: THREE.Vector2, pz: number, nx: number, ny: number, nz: number, s: number): void => {
    pos.push(p.x, p.y, pz + lift);
    nor.push(nx, ny, nz);
    uv.push((p.x - x0) / (x1 - x0), (p.y - y0) / (y1 - y0));
    surf.push(s);
  };
  for (const p of ring) push(p, z, 0, 0, 1, 0);
  for (const p of ring) push(p, -z, 0, 0, -1, 1);
  for (const [a, b, c] of faces as [number, number, number][]) {
    idx.push(a, b, c);
    idx.push(n + c, n + b, n + a);
  }
  for (const loop of [outer, ...holes]) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!, b = loop[(i + 1) % loop.length]!;
      const dx = b.x - a.x, dy = b.y - a.y;
      const L = Math.hypot(dx, dy) || 1;
      const nx = dy / L, ny = -dx / L; // 反時計回りの外向き
      const base = pos.length / 3;
      push(a, z, nx, ny, 0, 2);
      push(b, z, nx, ny, 0, 2);
      push(b, -z, nx, ny, 0, 2);
      push(a, -z, nx, ny, 0, 2);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
