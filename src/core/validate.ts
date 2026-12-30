/** 紙工作として成立しているかの検証。UI の「構造チェック」と単体テストの両方で使う。 */
import { type Fold, gutterFold, hostA, innerNormals } from './fold.ts';
import { pullStroke } from './pullflip.ts';
import { type SolvedSpread, type SpreadState, solveSpread, vfoldParams } from './solver.ts';
import type { BookSpec, MechanismSpec, PartSpec, SpreadSpec } from './types.ts';
import { DEG, type Frame, type V2, type V3, cross, dist, dot, len, lin, mul, sub, toWorld } from './vec.ts';

export interface PlacedPart {
  key: string;
  mech: string;
  panel: string;
  part: PartSpec;
  frame: Frame;
}

/** 解いた姿勢を各紙パーツに対応づける */
export function placeParts(spread: SpreadSpec, solved: SolvedSpread): PlacedPart[] {
  const out: PlacedPart[] = [];
  for (const m of spread.mechanisms) {
    for (const part of m.parts) {
      const f = solved.frames.get(`${m.id}.${part.panel}`);
      if (!f) throw new Error(`${m.id}/${part.id}: パネル '${part.panel}' は存在しません`);
      out.push({ key: `${m.id}/${part.id}`, mech: m.id, panel: part.panel, part, frame: f });
    }
  }
  spread.train?.cars.forEach((c, i) => {
    out.push({ key: `train/${i}`, mech: 'train', panel: String(i), part: c.part, frame: solved.frames.get(`train.${i}`)! });
  });
  return out;
}

// ── 1. 設計式のチェック ────────────────────────────────────────────────

export interface RuleResult {
  mech: string;
  rule: string;
  value: number;
  limit: number;
  ok: boolean;
}

/** 谷折りの原点が、閉じたとき本ののどからどれだけ離れているか */
const closedOffset = (spread: SpreadSpec, ref: string, pull: number): number => {
  const s = solveSpread(spread, gutterFold(0), { pull, train: 0 });
  return s.folds.get(ref)!.o[0];
};

/** d + h ≤ pageWidth などの解析的な成立条件 */
export function checkRules(spread: SpreadSpec, book: BookSpec): RuleResult[] {
  const out: RuleResult[] = [];
  const le = (mech: string, rule: string, value: number, limit: number): void => {
    out.push({ mech, rule, value, limit, ok: value <= limit + 1e-9 });
  };
  for (const m of spread.mechanisms) {
    switch (m.type) {
      case 'parallel': {
        const o = closedOffset(spread, m.on, 0);
        le(m.id, '|a+c − (b+d)| = 0（平坦に畳める）', Math.abs(m.a + m.c - m.b - m.d), 1e-6);
        le(m.id, 'のど距離 + a + c ≤ pageWidth', o + m.a + m.c, book.pageWidth);
        break;
      }
      case 'platform': {
        const o = closedOffset(spread, m.on, 0);
        le(m.id, 'のど距離 + d + h ≤ pageWidth', o + Math.max(m.dA, m.dB) + m.h, book.pageWidth);
        break;
      }
      case 'vfold': {
        const p = vfoldParams(m);
        le(m.id, '|αA+βA − (αB+βB)| = 0（平坦に畳める）', Math.abs(p.alphaA + p.betaA - p.alphaB - p.betaB) / DEG, 1e-6);
        break;
      }
      case 'pullflip':
        le(m.id, 'タブのストローク ≤ 2·min(q, r)', pullStroke({ ...m, gap: m.gapDeg * DEG }), 2 * Math.min(m.q, m.r));
        break;
      case 'strut':
        break;
    }
  }
  return out;
}

// ── 2. 閉じたときの外形 ────────────────────────────────────────────────

export interface ClosedFit {
  ok: boolean;
  /** 小口・天・地までの最小の余裕 [mm]（負ならはみ出し） */
  margin: number;
  worst: string;
  /** 閉じたとき、面外にずれている最大量 [mm]（重ね貼りの浮かせ量を除く。理論上 0） */
  flatness: number;
}

export function checkClosedFit(spread: SpreadSpec, book: BookSpec): ClosedFit {
  let margin = Infinity;
  let worst = '';
  let flatness = 0;
  const pulls = spread.mechanisms.some((m) => m.type === 'pullflip') ? [0, 1] : [0];
  for (const pull of pulls) {
    const solved = solveSpread(spread, gutterFold(0), { pull, train: 0 });
    for (const p of placeParts(spread, solved)) {
      if (p.part.role === 'pull') continue; // タブはページの外へ出るのが仕事
      for (const q of p.part.outline) {
        const w = toWorld(p.frame, q);
        flatness = Math.max(flatness, Math.abs(w[2]));
        // のど側は 0 が正常（折り線に接する）なので、突き抜けたときだけ数える
        const e = Math.min(w[0] < -1e-6 ? w[0] : Infinity, book.pageWidth - w[0], w[1], book.pageHeight - w[1]);
        if (e < margin) {
          margin = e;
          worst = p.key;
        }
      }
    }
  }
  return { ok: margin >= -1e-6 && flatness < 1e-6, margin, worst, flatness };
}

export interface ClosedStack {
  /** 最も重なる場所の枚数 */
  sheets: number;
  /** その場所の紙の厚み [mm] */
  thickness: number;
  /** 紙の束を収めるのに必要なくさび角 [deg]。のど際（60mm 未満）は紙のたわみで逃げるので数えない */
  needDeg: number;
}

/** 閉じたときの紙の重なりを cell mm 格子で数える */
export function closedStack(spread: SpreadSpec, book: BookSpec, cell = 3): ClosedStack {
  const out: ClosedStack = { sheets: 0, thickness: 0, needDeg: 0 };
  const nx = Math.ceil(book.pageWidth / cell);
  const ny = Math.ceil(book.pageHeight / cell);
  for (const pull of spread.mechanisms.some((m) => m.type === 'pullflip') ? [0, 1] : [0]) {
    const solved = solveSpread(spread, gutterFold(0), { pull, train: 0 });
    const count = new Uint16Array(nx * ny);
    const thick = new Float32Array(nx * ny);
    for (const p of placeParts(spread, solved)) {
      if (p.part.role === 'pull') continue;
      const loops = [p.part.outline, ...(p.part.holes ?? [])].map((l) => l.map((q) => toWorld(p.frame, q)));
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const w of loops[0]!) {
        x0 = Math.min(x0, w[0]); x1 = Math.max(x1, w[0]);
        y0 = Math.min(y0, w[1]); y1 = Math.max(y1, w[1]);
      }
      for (let j = Math.max(0, Math.floor(y0 / cell)); j < Math.min(ny, Math.ceil(y1 / cell)); j++) {
        for (let i = Math.max(0, Math.floor(x0 / cell)); i < Math.min(nx, Math.ceil(x1 / cell)); i++) {
          const x = (i + 0.5) * cell, y = (j + 0.5) * cell;
          let inside = false;
          for (const l of loops) {
            for (let a = 0, b = l.length - 1; a < l.length; b = a++) {
              const P = l[a]!, Q = l[b]!;
              if (P[1] > y !== Q[1] > y && x < ((Q[0] - P[0]) * (y - P[1])) / (Q[1] - P[1]) + P[0]) inside = !inside;
            }
          }
          if (inside) {
            count[j * nx + i]!++;
            thick[j * nx + i]! += p.part.thickness ?? book.paperThickness;
          }
        }
      }
    }
    for (let i = 0; i < count.length; i++) {
      const x = ((i % nx) + 0.5) * cell;
      if (count[i]! > out.sheets) {
        out.sheets = count[i]!;
        out.thickness = thick[i]!;
      }
      if (x >= 60) out.needDeg = Math.max(out.needDeg, Math.atan(thick[i]! / x) / DEG);
    }
  }
  return out;
}

// ── 3. 蝶番の一致（辺長保存） ──────────────────────────────────────────

/**
 * 隣り合う剛体パネルが共有する点を両側から計算し、食い違いの最大値を返す [mm]。
 * パネルは剛体（Frame は正規直交）なので、これが 0 なら全ての辺長が保存されている。
 */
export function hingeError(spread: SpreadSpec, solved: SolvedSpread): { error: number; worst: string } {
  let error = 0;
  let worst = '';
  const F = (r: string): Frame => solved.frames.get(r)!;
  const chk = (name: string, a: V3, b: V3): void => {
    const e = dist(a, b);
    if (e > error) {
      error = e;
      worst = name;
    }
  };
  for (const [name, f] of solved.frames) {
    const e = Math.max(
      Math.abs(len(f.x) - 1), Math.abs(len(f.y) - 1), Math.abs(len(f.z) - 1),
      Math.abs(dot(f.x, f.y)), Math.abs(dot(f.x, f.z)), Math.abs(dot(f.y, f.z)),
    ) * 100;
    if (e > error) {
      error = e;
      worst = `${name}（正規直交性）`;
    }
  }
  for (const m of spread.mechanisms) {
    const id = m.id;
    const host = m.type === 'strut' ? null : solved.folds.get(m.on)!;
    switch (m.type) {
      case 'parallel': {
        const D = m.depth / 2;
        for (const s of [-D, D]) {
          chk(`${id} 稜線`, toWorld(F(`${id}.A`), [-s, m.c]), toWorld(F(`${id}.B`), [s, m.d]));
          chk(`${id} 糊付けA`, toWorld(F(`${id}.A`), [-s, 0]), lin(host!.o, [m.y + s, host!.k], [m.a, hostA(host!)]));
          chk(`${id} 糊付けB`, toWorld(F(`${id}.B`), [s, 0]), lin(host!.o, [m.y + s, host!.k], [m.b, host!.b]));
        }
        break;
      }
      case 'platform': {
        const D = m.depth / 2;
        for (const s of [-D, D]) {
          chk(`${id} 壁A-天面`, toWorld(F(`${id}.wallA`), [-s, m.h]), toWorld(F(`${id}.topA`), [-m.dA, s]));
          chk(`${id} 壁B-天面`, toWorld(F(`${id}.wallB`), [s, m.h]), toWorld(F(`${id}.topB`), [m.dB, s]));
          chk(`${id} 天面-支柱`, toWorld(F(`${id}.topA`), [0, s]), toWorld(F(`${id}.post`), [s, m.h]));
          chk(`${id} 天面左右`, toWorld(F(`${id}.topA`), [0, s]), toWorld(F(`${id}.topB`), [0, s]));
          chk(`${id} 壁A-土台`, toWorld(F(`${id}.wallA`), [-s, 0]), lin(host!.o, [m.y + s, host!.k], [m.dA, hostA(host!)]));
          chk(`${id} 壁B-土台`, toWorld(F(`${id}.wallB`), [s, 0]), lin(host!.o, [m.y + s, host!.k], [m.dB, host!.b]));
        }
        break;
      }
      case 'vfold': {
        const p = vfoldParams(m);
        for (const L of [40, 160]) {
          chk(`${id} 折り目`, toWorld(F(`${id}.A`), [0, L]), toWorld(F(`${id}.B`), [0, L]));
          // 糊付け線上の点（正面座標では x=l·sinβ, y=l·cosβ）が土台の面に乗る
          const gA = lin(host!.o, [m.y + m.dir * L * Math.cos(p.alphaA), host!.k], [L * Math.sin(p.alphaA), hostA(host!)]);
          const gB = lin(host!.o, [m.y + m.dir * L * Math.cos(p.alphaB), host!.k], [L * Math.sin(p.alphaB), host!.b]);
          chk(`${id} 糊付けA`, toWorld(F(`${id}.A`), [-L * Math.sin(p.betaA), L * Math.cos(p.betaA)]), gA);
          chk(`${id} 糊付けB`, toWorld(F(`${id}.B`), [L * Math.sin(p.betaB), L * Math.cos(p.betaB)]), gB);
        }
        break;
      }
      case 'pullflip': {
        const s = solved.pull!;
        chk(`${id} ひもの端`, s.attach, toWorld(F(`${id}.flap`), [m.r, m.strapY]));
        // ひもは伸びない: 直線距離が剛体長を超えた分だけ誤差
        chk(`${id} ひもの長さ`, [Math.max(0, s.strapSpan - s.strapFree), 0, 0], [0, 0, 0]);
        break;
      }
      case 'strut': {
        const v = spread.mechanisms.find((x) => x.id === m.back) as Extract<MechanismSpec, { type: 'vfold' }>;
        const w = spread.mechanisms.find((x) => x.id === m.front) as Extract<MechanismSpec, { type: 'vfold' }>;
        const step = v.y - w.y;
        chk(`${id} 奥の端`, toWorld(F(`${id}.B`), [0, step]), toWorld(F(`${m.back}.B`), [0, m.h]));
        chk(`${id} 手前の端`, toWorld(F(`${id}.B`), [0, 0]), toWorld(F(`${m.front}.B`), [0, m.h]));
        break;
      }
    }
  }
  return { error, worst };
}

// ── 4. 貫通 ────────────────────────────────────────────────────────────

/** 折り目を共有していて、平面の交線＝折り目になる組（貫通判定から外す） */
const HINGED: Record<string, [string, string][]> = {
  parallel: [['A', 'B']],
  vfold: [['A', 'B'], ['Ag', 'B'], ['A', 'Bg'], ['Ag', 'Bg'], ['A', 'Ag'], ['B', 'Bg']],
  platform: [['wallA', 'topA'], ['wallB', 'topB'], ['topA', 'topB'], ['topA', 'post'], ['topB', 'post']],
  pullflip: [],
  strut: [['A', 'B']],
};
/** 子機構が親のどのパネルに糊付けされるか */
const FOLD_HOSTS: Record<string, [string, string]> = {
  top: ['topA', 'topB'],
  outerA: ['', 'wallA'],
  outerB: ['wallB', ''],
  before: ['', 'flap'],
  after: ['flap', ''],
};

export interface Hit {
  a: string;
  b: string;
  /** 交線の長さ [mm] */
  length: number;
  /** 交線が両方の紙の縁からどれだけ内側に入っているか [mm]。縁で接しているだけなら 0 */
  depth: number;
  at: V3;
}

/** 点から多角形の縁までの距離 */
function edgeDistance(loops: V2[][], x: number, y: number): number {
  let best = Infinity;
  for (const l of loops) {
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const a = l[j]!, b = l[i]!;
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const L = ex * ex + ey * ey;
      const t = L > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / L)) : 0;
      best = Math.min(best, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y));
    }
  }
  return best;
}

type Interval = [number, number];

/** 平面多角形を直線 P + s·d（同一平面内）で切った区間 */
function clipLine(loops: V2[][], P: V2, d: V2): Interval[] {
  const ts: number[] = [];
  for (const l of loops) {
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const a = l[j]!, b = l[i]!;
      const sa = (a[0] - P[0]) * d[1] - (a[1] - P[1]) * d[0];
      const sb = (b[0] - P[0]) * d[1] - (b[1] - P[1]) * d[0];
      if (sa > 0 === sb > 0) continue;
      const u = sa / (sa - sb);
      const x = a[0] + (b[0] - a[0]) * u - P[0];
      const y = a[1] + (b[1] - a[1]) * u - P[1];
      ts.push(x * d[0] + y * d[1]);
    }
  }
  ts.sort((p, q) => p - q);
  const out: Interval[] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i]!, ts[i + 1]!]);
  return out;
}

export function findCollisions(spread: SpreadSpec, solved: SolvedSpread, tol = 0.5): Hit[] {
  const parts = placeParts(spread, solved).filter((p) => !p.panel.startsWith('host') && p.part.role !== 'pull');
  const mech = new Map(spread.mechanisms.map((m) => [m.id, m]));
  const loops = parts.map((p) => [p.part.outline, ...(p.part.holes ?? [])]);
  const hits: Hit[] = [];

  const related = (p: PlacedPart, q: PlacedPart): boolean => {
    if (p.mech === q.mech) {
      if (p.panel === q.panel) return true;
      const t = mech.get(p.mech)?.type;
      if (!t) return true; // 車両どうし
      return HINGED[t]!.some(([a, b]) => (a === p.panel && b === q.panel) || (a === q.panel && b === p.panel));
    }
    const glued = (child: PlacedPart, parent: PlacedPart): boolean => {
      const m = mech.get(child.mech);
      if (!m) return false;
      if (m.type === 'strut') return parent.mech === m.front || parent.mech === m.back;
      const [pid, fold] = m.on.split('.');
      if (pid !== parent.mech || !fold) return false;
      const [a, b] = FOLD_HOSTS[fold] ?? ['', ''];
      const left = /A/.test(child.panel) || child.panel === 'post';
      const right = /B/.test(child.panel) || child.panel === 'post';
      return (left && parent.panel === a) || (right && parent.panel === b);
    };
    return glued(p, q) || glued(q, p);
  };

  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const p = parts[i]!, q = parts[j]!;
      if (related(p, q)) continue;
      const nd = cross(p.frame.z, q.frame.z);
      const L2 = dot(nd, nd);
      if (L2 < 1e-10) continue; // 平行
      const d = mul(nd, 1 / Math.sqrt(L2));
      const hp = dot(p.frame.z, p.frame.o) + (p.part.lift ?? 0);
      const hq = dot(q.frame.z, q.frame.o) + (q.part.lift ?? 0);
      // 2平面の交線上の1点
      const X = mul(lin([0, 0, 0], [hp, cross(q.frame.z, nd)], [hq, cross(nd, p.frame.z)]), 1 / L2);
      const local = (f: Frame): { P: V2; d: V2 } => {
        const r = sub(X, f.o);
        return { P: [dot(r, f.x), dot(r, f.y)], d: [dot(d, f.x), dot(d, f.y)] };
      };
      const lp = local(p.frame), lq = local(q.frame);
      const ip = clipLine(loops[i]!, lp.P, lp.d);
      if (!ip.length) continue;
      const iq = clipLine(loops[j]!, lq.P, lq.d);
      let depth = 0, length = 0, at = 0;
      for (const [a0, a1] of ip) {
        for (const [b0, b1] of iq) {
          const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
          if (hi - lo <= tol) continue;
          for (let k = 1; k < 8; k++) {
            const s = lo + ((hi - lo) * k) / 8;
            const e = Math.min(
              edgeDistance(loops[i]!, lp.P[0] + lp.d[0] * s, lp.P[1] + lp.d[1] * s),
              edgeDistance(loops[j]!, lq.P[0] + lq.d[0] * s, lq.P[1] + lq.d[1] * s),
            );
            if (e > depth) {
              depth = e;
              length = hi - lo;
              at = s;
            }
          }
        }
      }
      if (depth > tol) hits.push({ a: p.key, b: q.key, length, depth, at: lin(X, [at, d]) });
    }
  }
  return hits.sort((x, y) => y.depth - x.depth);
}

/** 左右のページを突き抜けた最大の深さ [mm]（0 以下なら貫通なし） */
export function pagePenetration(spread: SpreadSpec, solved: SolvedSpread, gutter: Fold): { depth: number; worst: string } {
  const { a: nA, b: nB } = innerNormals(gutter);
  let depth = -Infinity;
  let worst = '';
  for (const p of placeParts(spread, solved)) {
    if (p.part.role === 'pull' || p.panel.startsWith('host')) continue;
    for (const q of p.part.outline) {
      const w = sub(toWorld(p.frame, q), gutter.o);
      const e = Math.max(-dot(w, nB), -dot(w, nA));
      if (e > depth) {
        depth = e;
        worst = p.key;
      }
    }
  }
  return { depth, worst };
}

export const REST: SpreadState = { pull: 0, train: 0 };
