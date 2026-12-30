/** PopUpScene を Three.js の物体にし、毎フレーム core/solver の姿勢を写す。見た目側で形を変えることはしない。 */
import * as THREE from 'three';
import { type BookPose, type BookState, solveBook, spreadGap } from '../core/book.ts';
import { innerNormals } from '../core/fold.ts';
import { BULB_RADIUS, type SolvedSpread, type SpreadState, solveSpread } from '../core/solver.ts';
import type { ConfettiSpec, PartSpec, PopUpScene, SpreadSpec } from '../core/types.ts';
import { type Frame, type V3, cross, dot, lin, norm, sub } from '../core/vec.ts';
import { BookBody } from './bookBody.ts';
import { confettiPose } from './confetti.ts';
import { makePaperMaterial, paperUniforms } from './paper.ts';
import { buildPartGeometry } from './partGeometry.ts';
import { S } from './stage.ts';

export interface ViewState {
  book: BookState;
  spread: SpreadState[];
  /** 演出の時刻 [s]（花びら・電球のゆらぎ） */
  time: number;
  /** 0–1: 花びらの量 */
  confetti: number;
}

interface PartNode {
  mesh: THREE.Mesh;
  frame: string;
  /** 引っぱるタブ。見開きが閉じても、引き出した分は本の外に残る */
  pull: boolean;
}
interface SpreadNode {
  spec: SpreadSpec;
  root: THREE.Group;
  open: boolean;
  /** 左右のページ面。紙はこの内側だけを描く（紙の厚みが、台紙の薄いのど際を突き抜けて隣の見開きに出るのを防ぐ） */
  clip: [THREE.Plane, THREE.Plane];
  parts: PartNode[];
  strap: { mesh: THREE.Mesh; id: string; width: number; q: number; r: number; y: number; rect: [number, number, number, number] } | null;
  petals: { mesh: THREE.InstancedMesh; spec: ConfettiSpec } | null;
  bulbs: { color: THREE.Color; power: number; mesh: THREE.Mesh; arm: THREE.Mesh }[];
}

/** 点光源の数は固定（増減するとシェーダが作り直されて引っかかる） */
const LAMP_POOL = 10;

const m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), at = new THREE.Vector3();
export const applyFrame = (o: THREE.Object3D, f: Frame): void => {
  m4.set(f.x[0], f.y[0], f.z[0], f.o[0], f.x[1], f.y[1], f.z[1], f.o[1], f.x[2], f.y[2], f.z[2], f.o[2], 0, 0, 0, 1);
  o.matrix.copy(m4);
  o.matrixWorldNeedsUpdate = true;
};

export class BookView {
  /** book 座標（mm）のルート */
  readonly root = new THREE.Group();
  readonly body: BookBody;
  readonly spreads: SpreadNode[] = [];
  readonly lamps: THREE.PointLight[] = [];
  readonly pullTabs: THREE.Object3D[] = [];
  pose!: BookPose;
  solved: (SolvedSpread | null)[] = [];
  bulbLevel = 0;

  constructor(readonly scene: PopUpScene, private readonly textures: Map<string, THREE.Texture>) {
    const { book } = scene;
    this.root.scale.setScalar(S);
    this.root.rotation.x = -Math.PI / 2;
    this.root.position.set(0, 0, (book.pageHeight / 2) * S);
    const tex = (id: string): THREE.Texture | null => textures.get(id) ?? null;
    this.body = new BookBody(book, scene.spreads, tex, null);
    this.root.add(this.body.group);

    this.root.updateMatrixWorld();
    const bulbGeo = new THREE.SphereGeometry(BULB_RADIUS, 16, 12);
    const wire = new THREE.MeshStandardMaterial({ color: '#c98a5c', metalness: 0.9, roughness: 0.4 });
    for (const spec of scene.spreads) {
      const root = new THREE.Group();
      const parts: PartNode[] = [];
      const clip: SpreadNode['clip'] = [new THREE.Plane(), new THREE.Plane()];
      const add = (p: PartSpec, frameKey: string): THREE.Mesh => {
        const t = p.thickness ?? book.paperThickness;
        const geo = buildPartGeometry(p, t, p.front ? scene.textures[p.front] : undefined);
        const mesh = new THREE.Mesh(geo, makePaperMaterial({
          front: p.front ? tex(p.front) : null, back: p.back ? tex(p.back) : null, ...(p.color ? { color: p.color } : {}),
          translucency: p.translucency ?? (t > 0.5 ? 0.25 : 1),
        }));
        (mesh.material as THREE.Material).clippingPlanes = clip;
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = p.id;
        root.add(mesh);
        parts.push({ mesh, frame: frameKey, pull: p.role === 'pull' });
        return mesh;
      };
      let strap: SpreadNode['strap'] = null;
      for (const m of spec.mechanisms) {
        for (const p of m.parts) {
          const mesh = add(p, `${m.id}.${p.panel}`);
          if (p.role === 'pull') this.pullTabs.push(mesh);
        }
        if (m.type === 'pullflip') {
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), makePaperMaterial({ color: '#efe6d2', front: m.strapFront ? tex(m.strapFront) : null }));
          mesh.material.clippingPlanes = clip;
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          root.add(mesh);
          strap = { mesh, id: m.id, width: m.strapWidth, q: m.q, r: m.r, y: m.strapY, rect: m.strapFront ? scene.textures[m.strapFront]!.rect : [0, 0, 1, 1] };
        }
      }
      spec.train?.cars.forEach((c, i) => add(c.part, `train.${i}`));

      let petals: SpreadNode['petals'] = null;
      if (spec.confetti) {
        const c = spec.confetti;
        const g = petalGeometry(c.size);
        const mat = makePaperMaterial({ color: '#ffffff' });
        mat.side = THREE.DoubleSide;
        const mesh = new THREE.InstancedMesh(g, mat, c.count);
        const cols = c.colors.map((x) => new THREE.Color(x));
        for (let i = 0; i < c.count; i++) mesh.setColorAt(i, cols[i % cols.length]!);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        root.add(mesh);
        petals = { mesh, spec: c };
      }

      const bulbs = (spec.bulbs ?? []).map((b) => {
        const mesh = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
        const L = Math.abs(b.pos[2]);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, L, 8).translate(0, L / 2, 0), wire);
        root.add(mesh, arm);
        return { color: new THREE.Color(b.color), power: b.power, mesh, arm };
      });
      this.root.add(root);
      this.spreads.push({ spec, root, open: true, clip, parts, strap, petals, bulbs });
    }
    for (let i = 0; i < LAMP_POOL; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 3.6, 2);
      this.lamps.push(l);
      this.root.add(l);
    }
  }

  /** クリックでつかめるもの（花びら・電球を除く、いま見えている紙と表紙） */
  pickables(): THREE.Object3D[] {
    return [this.body.group, ...this.spreads.filter((s) => s.open).flatMap((s) => s.parts.map((p) => p.mesh))];
  }

  setTranslucency(level: number, tint: THREE.Color): void {
    paperUniforms.uTrans.value = level;
    paperUniforms.uTransTint.value.copy(tint);
  }

  update(state: ViewState): void {
    const { book, spreads } = this.scene;
    this.pose = solveBook(book, spreads, state.book);
    this.body.update(this.pose);
    let lamp = 0;
    this.solved = this.spreads.map((node, j) => {
      const g = this.pose.gutters[j]!;
      // 閉じている見開きは描かない（厚みぶんのすき間に収まっている）。引き出したままのタブだけは本の外に見える
      const open = g.angle > spreadGap(book, node.spec) + 0.004;
      const st = state.spread[j]!, tabOut = !open && st.pull > 0 && node.strap !== null;
      node.root.visible = open || tabOut;
      if (node.open !== open) {
        node.open = open;
        for (const p of node.parts) p.mesh.visible = open || p.pull;
        for (const o of [node.strap?.mesh, node.petals?.mesh, ...node.bulbs.flatMap((b) => [b.mesh, b.arm])]) if (o) o.visible = open;
      }
      if (!node.root.visible) return null;
      const inner = innerNormals(g);
      [inner.a, inner.b].forEach((v, i) => node.clip[i]!.setFromNormalAndCoplanarPoint(dir.set(...v), at.set(...g.o)).applyMatrix4(this.root.matrixWorld));
      const solved = solveSpread(node.spec, g, st);
      for (const p of node.parts) if (p.mesh.visible) applyFrame(p.mesh, solved.frames.get(p.frame)!);
      if (!open) return null;
      if (node.strap && solved.pull) this.updateStrap(node.strap, solved, g.k);
      if (node.petals) confettiPose(node.petals.mesh, node.petals.spec, state.time, state.confetti);
      node.bulbs.forEach((b, i) => {
        const { p, foot, open, shown } = solved.bulbs[i]!;
        b.mesh.visible = b.arm.visible = shown;
        b.mesh.position.set(...p);
        b.arm.position.set(...foot);
        b.arm.quaternion.setFromUnitVectors(UP, dir.set(...sub(p, foot)).normalize());
        // フィラメントのゆらぎ
        const flick = 1 + 0.035 * Math.sin(state.time * 7.1 + i * 2.3) + 0.02 * Math.sin(state.time * 17.3 + i * 5.1);
        const on = this.bulbLevel * b.power * flick * open * open;
        (b.mesh.material as THREE.MeshBasicMaterial).color.copy(b.color).multiplyScalar(0.25 + on * 14);
        const l = this.lamps[lamp];
        if (l && on > 0) {
          l.position.copy(b.mesh.position);
          l.color.copy(b.color);
          l.intensity = on * 0.9;
          lamp++;
        }
      });
      return solved;
    });
    for (let i = lamp; i < LAMP_POOL; i++) this.lamps[i]!.intensity = 0;
  }

  /** ひもは伸びない: 紙の長さ q+r のうちスリットより上に出ている分だけを、折れ目をはさんだ2枚で描く */
  private updateStrap(s: NonNullable<SpreadNode['strap']>, solved: SolvedSpread, k: V3): void {
    const { attach, slot, strapMid, strapFree } = solved.pull!;
    const g = s.mesh.geometry;
    if (!g.getAttribute('position')) {
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(16), 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
      g.setAttribute('aSurf', new THREE.Float32BufferAttribute(new Float32Array(8), 1));
      g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
      (s.mesh.material as THREE.Material).side = THREE.DoubleSide;
    }
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), nor = g.getAttribute('normal');
    const [x0, y0, x1, y1] = s.rect;
    // 引く前（attach=+r, slot=−q）に上から見た絵の位置。attach から測った紙の長さで決まるので、引くと絵ごと滑る
    const seg = (i: number, from: V3, to: V3, l0: number, l1: number): void => {
      const d = sub(to, from);
      const n = dot(d, d) > 1e-9 ? norm(cross(k, d)) : ([0, 0, 1] as V3);
      const lift = 0.3;
      ([[from, l0, -1], [to, l1, -1], [to, l1, 1], [from, l0, 1]] as const).forEach(([p, l, side], j) => {
        const q = lin(p, [lift, n], [(side * s.width) / 2, k]);
        pos.setXYZ(i + j, q[0], q[1], q[2]);
        nor.setXYZ(i + j, n[0], n[1], n[2]);
        uv.setXY(i + j, (s.r - l - x0) / (x1 - x0), (s.y + (side * s.width) / 2 - y0) / (y1 - y0));
      });
    };
    seg(0, attach, strapMid, 0, strapFree / 2);
    seg(4, strapMid, slot, strapFree / 2, strapFree);
    pos.needsUpdate = uv.needsUpdate = nor.needsUpdate = true;
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.textures.forEach((t) => t.dispose());
  }
}

/** 真ん中で少し折れた花びら */
function petalGeometry(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const a = size / 2;
  s.moveTo(0, -a);
  s.bezierCurveTo(a * 0.75, -a * 0.6, a * 0.7, a * 0.5, a * 0.22, a);
  s.lineTo(0, a * 0.72);
  s.lineTo(-a * 0.22, a);
  s.bezierCurveTo(-a * 0.7, a * 0.5, -a * 0.75, -a * 0.6, 0, -a);
  const g = new THREE.ShapeGeometry(s, 5);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.35 + (p.getY(i) / a) ** 2 * size * 0.05);
  g.computeVertexNormals();
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(new Float32Array(p.count), 1));
  return g;
}

export async function texturesFromCanvases(canvases: Map<string, HTMLCanvasElement>, aniso = 8): Promise<Map<string, THREE.Texture>> {
  const out = new Map<string, THREE.Texture>(), same = new Map<HTMLCanvasElement, THREE.Texture>();
  for (const [id, c] of canvases) {
    const t = same.get(c) ?? prep(new THREE.CanvasTexture(c), aniso);
    same.set(c, t);
    out.set(id, t);
  }
  return out;
}
export interface TextureLoadOptions {
  /** 最初に揃うまで待つテクスチャ ID。指定すると、それ以外は裏で段階的に読み込む */
  eager?: Iterable<string>;
  /** 裏で読み込む順番（見開きごとの配列）。手前の見開きを優先する */
  batches?: readonly (readonly string[])[];
  /** 裏読みしたテクスチャが届いたときの通知 */
  onUpdate?: () => void;
}

const decodeImg = async (url: string): Promise<HTMLImageElement> => {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.src = url;
  await im.decode();
  return im;
};

export async function texturesFromScene(scene: PopUpScene, baseUrl: string, aniso = 8, opt?: TextureLoadOptions): Promise<Map<string, THREE.Texture>> {
  const resolveUrl = (src: string): string => (src.startsWith('data:') ? src : baseUrl + src);
  if (!opt?.eager) {
    const tl = new THREE.TextureLoader(), same = new Map<string, Promise<THREE.Texture>>();
    const load = (src: string): Promise<THREE.Texture> => {
      const p = same.get(src) ?? tl.loadAsync(resolveUrl(src)).then((t) => prep(t, aniso));
      same.set(src, p);
      return p;
    };
    const entries = await Promise.all(Object.entries(scene.textures).map(async ([id, t]) => [id, await load(t.src)] as const));
    return new Map(entries);
  }

  const eagerIds = new Set(opt.eager);
  const bySrc = new Map<string, THREE.Texture>();
  const map = new Map<string, THREE.Texture>();
  const eagerSrc = new Set<string>();
  for (const [id, spec] of Object.entries(scene.textures)) {
    let t = bySrc.get(spec.src);
    if (!t) {
      // image を未設定のまま作ると、届くまでは Three.js が 1x1 白ダミーを使い、届いた実サイズで初めて GPU 領域を確保する
      t = prep(new THREE.Texture(), aniso);
      bySrc.set(spec.src, t);
    }
    map.set(id, t);
    if (eagerIds.has(id)) eagerSrc.add(spec.src);
  }
  const done = new Set<string>();
  const fill = async (src: string): Promise<void> => {
    if (done.has(src)) return;
    done.add(src);
    const t = bySrc.get(src);
    if (!t) return;
    const im = await decodeImg(resolveUrl(src));
    t.image = im;
    t.needsUpdate = true;
  };
  await Promise.all([...eagerSrc].map((src) => fill(src)));

  // 残りは見開き順のバッチで裏読み込みし、1見開き揃うごとに画面を更新する
  const batches = opt.batches ?? [];
  void (async () => {
    try {
      for (const ids of batches) {
        const srcs = [...new Set(ids.map((id) => scene.textures[id]?.src).filter((s): s is string => !!s && !done.has(s)))];
        if (!srcs.length) continue;
        await Promise.all(srcs.map((s) => fill(s).then(() => opt.onUpdate?.())));
      }
      const rest = [...bySrc.keys()].filter((s) => !done.has(s));
      if (rest.length) await Promise.all(rest.map((s) => fill(s).then(() => opt.onUpdate?.())));
    } catch (e) {
      console.error('テクスチャの裏読み込みに失敗しました:', e);
    }
  })();
  return map;
}
const prep = (t: THREE.Texture, aniso: number): THREE.Texture => {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
};
