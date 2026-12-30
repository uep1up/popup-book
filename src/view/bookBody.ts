/** ハードカバー本体: 表紙板・背・本文の台紙。姿勢は core/book.ts が決める。 */
import * as THREE from 'three';
import type { BookPose } from '../core/book.ts';
import type { BookSpec, SpreadSpec } from '../core/types.ts';
import { DEG } from '../core/vec.ts';
import { makePaperMaterial } from './paper.ts';

/** 表紙板がのどから離れて始まる位置（ここから内側が布の背になる） */
const HINGE = 5;
const SPINE_SEG = 18;

function boxWithBevel(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0 + r);
  s.lineTo(x1 - r, y0 + r);
  s.lineTo(x1 - r, y1 - r);
  s.lineTo(x0 + r, y1 - r);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 1 });
  g.translate(0, 0, z0 + r);
  // 表紙絵の UV: x=のど→小口, y=地→天
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - x0) / (x1 - x0);
    uv[i * 2 + 1] = (p.getY(i) - y0) / (y1 - y0);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** 台紙の1面: のど x=0 から小口まで。絵は見開き1枚を左右で共有 */
function pagePlane(W: number, H: number, side: 'A' | 'B', thickness: number): THREE.BufferGeometry {
  const s = side === 'B' ? 1 : -1;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], surf: number[] = [], idx: number[] = [];
  const add = (x: number, y: number, z: number, n: [number, number, number], sf: number): number => {
    pos.push(x, y, z);
    nor.push(...n);
    uv.push((x + W) / (2 * W), y / H);
    surf.push(sf);
    return pos.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number): void => void idx.push(a, b, c, a, c, d);
  const xa = s > 0 ? 0 : -W, xb = s > 0 ? W : 0;
  quad(add(xa, 0, 0, [0, 0, 1], 0), add(xb, 0, 0, [0, 0, 1], 0), add(xb, H, 0, [0, 0, 1], 0), add(xa, H, 0, [0, 0, 1], 0));
  // 小口・天・地の断面（奥行き thickness のくさび）
  const tz = -thickness;
  const X = s * W;
  const e = (p: [number, number, number][], n: [number, number, number]): void => {
    const [a, b, c, d] = p.map((q) => add(q[0], q[1], q[2], n, 2)) as [number, number, number, number];
    quad(a, b, c, d);
  };
  if (s > 0) {
    e([[X, 0, 0], [X, 0, tz], [X, H, tz], [X, H, 0]], [1, 0, 0]);
    e([[0, 0, 0], [0, 0, 0], [X, 0, tz], [X, 0, 0]], [0, -1, 0]);
    e([[X, H, 0], [X, H, tz], [0, H, 0], [0, H, 0]], [0, 1, 0]);
  } else {
    e([[X, 0, tz], [X, 0, 0], [X, H, 0], [X, H, tz]], [-1, 0, 0]);
    e([[X, 0, 0], [X, 0, tz], [0, 0, 0], [0, 0, 0]], [0, -1, 0]);
    e([[0, H, 0], [0, H, 0], [X, H, tz], [X, H, 0]], [0, 1, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 1));
  g.setIndex(idx);
  return g;
}

export class BookBody {
  readonly group = new THREE.Group();
  private readonly pagesA: THREE.Mesh[] = [];
  private readonly pagesB: THREE.Mesh[] = [];
  private readonly covers: [THREE.Group, THREE.Group];
  private readonly spine: THREE.Mesh;
  private readonly spinePos: THREE.BufferAttribute;
  /** ドラッグの当たり判定に使う面 */
  readonly pickables: THREE.Object3D[] = [];

  constructor(private readonly book: BookSpec, spreads: SpreadSpec[], tex: (id: string) => THREE.Texture | null, cloth: THREE.Texture | null) {
    const { pageWidth: W, pageHeight: H, overhang: o, boardThickness: t } = book;
    const leaf = W * Math.tan(book.leafDeg * DEG * 0.5);
    spreads.forEach((s, j) => {
      for (const side of ['A', 'B'] as const) {
        const m = new THREE.Mesh(pagePlane(W, H, side, Math.max(0.5, leaf)), makePaperMaterial({ front: tex(s.ground), translucency: 0, roughness: 0.82 }));
        m.receiveShadow = true;
        m.castShadow = true;
        m.name = `page.${j}.${side}`;
        (side === 'A' ? this.pagesA : this.pagesB).push(m);
        this.group.add(m);
        this.pickables.push(m);
      }
    });

    const coverMat = (map: THREE.Texture | null): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : new THREE.Color(book.coverColor), roughness: 0.78, bumpMap: cloth, bumpScale: 0.6 });
    const board = (map: THREE.Texture | null, sign: 1 | -1): THREE.Group => {
      const g = new THREE.Group();
      // 板の内面は紙1枚ぶん外側
      const geo = boxWithBevel(HINGE, W + o, -o, H + o, 0, t - 0.1, 0.7);
      const mesh = new THREE.Mesh(geo, coverMat(map));
      mesh.position.z = 0.1;
      if (sign < 0) {
        // 右（後ろ表紙）は下向きに厚みが付く
        mesh.scale.z = -1;
        mesh.position.z = -0.1;
      }
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      this.pickables.push(mesh);
      return g;
    };
    const front = board(book.coverFront ? tex(book.coverFront) : null, 1);
    front.name = 'cover.front';
    const back = board(book.coverBack ? tex(book.coverBack) : null, -1);
    back.name = 'cover.back';
    this.covers = [front, back];
    this.group.add(front, back);

    const sg = new THREE.PlaneGeometry(1, 1, 1, SPINE_SEG);
    this.spinePos = sg.getAttribute('position') as THREE.BufferAttribute;
    this.spine = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: new THREE.Color(book.coverColor), roughness: 0.8, side: THREE.DoubleSide, bumpMap: cloth, bumpScale: 0.6 }));
    this.spine.castShadow = this.spine.receiveShadow = true;
    this.group.add(this.spine);
  }

  update(pose: BookPose): void {
    const { boardThickness: t, pageHeight: H, overhang: o } = this.book;
    const [ox, oy, oz] = pose.origin;
    pose.gutters.forEach((g, j) => {
      const rho = pose.leaves[j + 1]!.upper;
      const left = pose.leaves[j]!.lower;
      const visible = g.angle > 1e-4;
      const b = this.pagesB[j]!, a = this.pagesA[j]!;
      b.position.set(ox, oy, oz);
      b.rotation.set(0, -rho, 0);
      a.position.set(ox, oy, oz);
      // 左ページは局所 x=−W..0 を持つので、水平(180°)が回転0
      a.rotation.set(0, Math.PI - left, 0);
      a.visible = b.visible = visible;
    });
    const phi = pose.leaves[0]!.lower;
    const [front, back] = this.covers;
    front.position.set(ox, oy, oz);
    front.rotation.set(0, -phi, 0);
    back.position.set(ox, oy, oz);

    // 背: 前後の表紙の外側の縁を、長さ一定の曲線でつなぐ
    const at = (ang: number, x: number, out: number): [number, number] => [ox + x * Math.cos(ang) - out * Math.sin(ang), oz + x * Math.sin(ang) + out * Math.cos(ang)];
    const lift = 0.15;
    const P = at(phi, HINGE + 1.5, t - lift);
    const Q = at(0, HINGE + 1.5, -(t - lift));
    const dirP: [number, number] = [-Math.cos(phi), -Math.sin(phi)];
    const dirQ: [number, number] = [-1, 0];
    const want = 2 * (HINGE + 1.5) + 1.2;
    const curve = (h: number): [number, number][] => {
      const A: [number, number] = [P[0] + dirP[0] * h, P[1] + dirP[1] * h];
      const B: [number, number] = [Q[0] + dirQ[0] * h, Q[1] + dirQ[1] * h];
      return Array.from({ length: SPINE_SEG + 1 }, (_, i) => {
        const u = i / SPINE_SEG, v = 1 - u;
        const w = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u] as const;
        return [w[0] * P[0] + w[1] * A[0] + w[2] * B[0] + w[3] * Q[0], Math.max(lift, w[0] * P[1] + w[1] * A[1] + w[2] * B[1] + w[3] * Q[1])];
      });
    };
    const length = (c: [number, number][]): number => c.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - c[i]![0], p[1] - c[i]![1]), 0);
    let lo = 0, hi = 16;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (length(curve(mid)) < want) lo = mid;
      else hi = mid;
    }
    curve((lo + hi) / 2).forEach(([x, z], i) => {
      this.spinePos.setXYZ(i * 2, x, -o, z);
      this.spinePos.setXYZ(i * 2 + 1, x, H + o, z);
    });
    this.spinePos.needsUpdate = true;
    this.spine.geometry.computeVertexNormals();
    this.spine.geometry.computeBoundingSphere();
  }
}
