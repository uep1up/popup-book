/** しくみ表示: いまの姿勢の折り線と糊付け線を、折り図の色（山折り=赤 / 谷折り=青 / 糊付け=緑 / ひも=橙）で重ねる。 */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { type Frame, type SolvedSpread, type SpreadSpec, type V2, type V3, lin, toWorld, vfoldParams } from '../core/index.ts';

export const FOLD_COLORS = { mountain: '#d9402a', valley: '#1f77b8', glue: '#3b9150', strap: '#e0902a' } as const;
type Kind = keyof typeof FOLD_COLORS;

/** 見開き1つぶんの線分（book 座標 mm） */
export function foldLines(spread: SpreadSpec, s: SolvedSpread): { kind: Kind; a: V3; b: V3 }[] {
  const out: { kind: Kind; a: V3; b: V3 }[] = [];
  const line = (kind: Kind, a: V3, b: V3): void => void out.push({ kind, a, b });
  const F = (k: string): Frame => s.frames.get(k)!;
  const seg = (kind: Kind, f: Frame, a: V2, b: V2): void => line(kind, toWorld(f, a), toWorld(f, b));
  for (const m of spread.mechanisms) {
    switch (m.type) {
      case 'vfold': {
        const p = vfoldParams(m);
        for (const [side, sign, beta] of [['A', -1, p.betaA], ['B', 1, p.betaB]] as const) {
          let reach = 0;
          for (const q of m.parts) if (q.panel === side) for (const [x] of q.outline) reach = Math.max(reach, Math.abs(x));
          if (reach > 0) seg('glue', F(`${m.id}.${side}`), [0, 0], [sign * reach, reach / Math.tan(beta)]);
        }
        let y0 = Infinity, y1 = -Infinity;
        for (const q of m.parts) if (q.panel === 'A') for (const [x, y] of q.outline) if (Math.abs(x) < 0.05) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (y1 > y0) seg(m.dir > 0 ? 'mountain' : 'valley', F(`${m.id}.A`), [0, y0], [0, y1]);
        break;
      }
      case 'platform': {
        const D = m.depth / 2;
        for (const [w, t, d] of [['wallA', 'topA', -m.dA], ['wallB', 'topB', m.dB]] as const) {
          seg('glue', F(`${m.id}.${w}`), [-D, 0], [D, 0]);
          seg('mountain', F(`${m.id}.${w}`), [-D, m.h], [D, m.h]);
          for (const y of [-D, D]) seg('valley', F(`${m.id}.${t}`), [0, y], [d * 0.12, y]);
        }
        seg('valley', F(`${m.id}.topB`), [0, -D], [0, D]);
        seg('glue', F(`${m.id}.post`), [-D, 0], [D, 0]);
        break;
      }
      case 'parallel': {
        const D = m.depth / 2;
        seg('glue', F(`${m.id}.A`), [-D, 0], [D, 0]);
        seg('glue', F(`${m.id}.B`), [-D, 0], [D, 0]);
        seg('mountain', F(`${m.id}.A`), [-D, m.c], [D, m.c]);
        break;
      }
      case 'pullflip': {
        const p = s.pull!, f = F(`${m.id}.flap`);
        seg('valley', f, [0, 5], [0, 265]);
        line('strap', p.attach, p.strapMid);
        line('strap', p.strapMid, p.slot);
        break;
      }
      case 'strut':
        for (const [side, q] of [['A', -1], ['B', 1]] as const) {
          const part = m.parts.find((x) => x.panel === side);
          if (!part) continue;
          const xs = part.outline.map(([x]) => Math.abs(x)), ys = part.outline.map(([, y]) => y);
          const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          for (const y of [y0, y1]) seg('valley', F(`${m.id}.${side}`), [q * x0, y], [q * x1, y]);
        }
        break;
    }
  }
  const page = F('page.B');
  line('valley', lin(page.o, [0, page.y]), lin(page.o, [270, page.y]));
  return out;
}

export class MechanismOverlay {
  readonly group = new THREE.Group();
  private readonly geo = new LineSegmentsGeometry();

  constructor() {
    // 見えている線は濃く、紙の裏に隠れた線は薄く
    const mats = [
      new LineMaterial({ linewidth: 3.4, vertexColors: true, transparent: true, opacity: 0.32, depthTest: false }),
      new LineMaterial({ linewidth: 5, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    ];
    mats.forEach((m, i) => {
      const l = new LineSegments2(this.geo, m);
      l.renderOrder = 10 + i;
      l.frustumCulled = false;
      this.group.add(l);
    });
    this.group.visible = false;
  }

  update(spreads: readonly SpreadSpec[], solved: readonly (SolvedSpread | null)[]): void {
    const pos: number[] = [], col: number[] = [];
    const c = new THREE.Color();
    solved.forEach((s, j) => {
      if (!s) return;
      for (const l of foldLines(spreads[j]!, s)) {
        pos.push(...l.a, ...l.b);
        c.set(FOLD_COLORS[l.kind]);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      }
    });
    if (!pos.length) { this.group.visible = false; return; }
    this.geo.setPositions(pos);
    this.geo.setColors(col);
    this.geo.instanceCount = pos.length / 6;
  }
}

/** 紙の枚数と機構の数（検算パネル用） */
export function countMechanisms(spread: SpreadSpec): { name: string; count: number }[] {
  const names: Record<string, string> = { parallel: '平行折り', platform: '平行折り（浮き段）', vfold: 'V折り', pullflip: 'プルタブ反転', strut: '平行の支え' };
  const map = new Map<string, number>();
  for (const m of spread.mechanisms) map.set(names[m.type]!, (map.get(names[m.type]!) ?? 0) + 1);
  return [...map].map(([name, count]) => ({ name, count }));
}
