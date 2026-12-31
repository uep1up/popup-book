/**
 * 書き出した絵本（Web と Blender が読む scene.json そのもの）が、紙工作として成立しているか。
 * 開き角 2°〜180°・タブの引き具合を総当たりして、貫通・はみ出し・蝶番のずれを調べる。
 */
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import {
  type PopUpScene, type SpreadSpec, DEG, checkClosedFit, checkRules, closedStack, everyVariant, findCollisions, gutterFold, hingeError, openAt, pagePenetration, solveBook, solveSpread, variantNames,
} from '../src/core/index.ts';

const read = <T = PopUpScene>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const scene = read('../public/scenes/storybook/scene.json');
const grimoire = read('../public/scenes/grimoire/scene.json');
const gacha = read('../public/scenes/gacha/scene.json');
const { book } = scene;
/** モードBが書き出した本（内蔵サンプル「キツネの あかり」） */
const made = read('./fixtures/maker.scene.json');

const pulls = (s: SpreadSpec): number[] => (s.mechanisms.some((m) => m.type === 'pullflip') ? [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1] : [0]);
const angles = Array.from({ length: 60 }, (_, i) => 3 * (i + 1));

/** 全状態を回して、見つかった不具合を「部品の組: 状態」で返す */
function sweep(s: SpreadSpec, list = angles, ps = pulls(s), trains = s.train ? [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1] : [0]): { hits: Map<string, string>; hinge: number; page: number } {
  const hits = new Map<string, string>();
  let hinge = 0, page = -Infinity;
  for (const [pull, train] of ps.flatMap((p) => trains.map((t) => [p, t] as const))) {
    for (const deg of list) {
      const g = gutterFold(deg * DEG);
      const v = solveSpread(s, g, { pull, train });
      expect(v.locked, `${s.id} θ=${deg}`).toEqual([]);
      hinge = Math.max(hinge, hingeError(s, v).error);
      page = Math.max(page, pagePenetration(s, v, g).depth);
      for (const h of findCollisions(s, v)) hits.set(`${h.a} × ${h.b}`, `θ=${deg}° 引き=${pull} 電車=${train} 深さ=${h.depth.toFixed(2)}mm`);
    }
  }
  return { hits, hinge, page };
}

describe('scene.json の形式', () => {
  const validate = new Ajv2020({ allErrors: true }).compile(read<object>('../schema/popup-scene.schema.json'));
  it.each([['まちの絵本', scene], ['魔導書', grimoire], ['星呼びの書', gacha], ['モードBの本', made]])('%s は schema/popup-scene.schema.json に合う', (_, s) => {
    validate(s);
    expect(validate.errors ?? []).toEqual([]);
  });
  it('余計な項目や、足りない項目は通らない', () => {
    expect(validate({ ...scene, scaleY: 0.5 })).toBe(false);
    const { ground: _g, ...rest } = scene.spreads[0]!;
    expect(validate({ ...scene, spreads: [rest] })).toBe(false);
  });
});

// 差し替えのある見開きは、表に出うる組み合わせごとに調べる
describe.each([...scene.spreads, ...grimoire.spreads, ...gacha.spreads, ...made.spreads].flatMap((s) => everyVariant(s).map((v) => [s.title + (variantNames(s).length ? `（${v.mechanisms.find((m) => m.variant)!.variant}）` : ''), v] as const)))('%s', (_, s) => {
  it('設計式（平坦に畳める・d+h ≤ pageWidth）を満たす', () => {
    expect(checkRules(s, book).filter((r) => !r.ok)).toEqual([]);
  });
  it('閉じると平らになり、本からはみ出さない', () => {
    const f = checkClosedFit(s, book);
    expect(f.flatness).toBeLessThan(1e-6);
    expect(f.margin, `最も外側: ${f.worst}`).toBeGreaterThan(0.3);
  });
  it('畳んだ紙の束が、閉じた見開きのくさびに収まる', () => {
    const k = closedStack(s, book), gap = s.gapDeg ?? book.gapDeg;
    console.log(`${s.id}: 最大 ${k.sheets} 枚重ね ${k.thickness.toFixed(2)}mm / 必要なくさび ${k.needDeg.toFixed(2)}° / 用意 ${gap}°`);
    expect(k.needDeg).toBeLessThan(gap);
  });
  it('どの角度でも紙どうし・ページを貫通せず、蝶番がずれない', () => {
    const r = sweep(s);
    expect([...r.hits].map(([k, v]) => `${k}: ${v}`)).toEqual([]);
    expect(r.hinge).toBeLessThan(1e-9);
    expect(r.page).toBeLessThan(0.05);
  });
});

describe('検査が見逃さないこと（わざと壊した絵本）', () => {
  const clone = (id: string): SpreadSpec => structuredClone(scene.spreads.find((s) => s.id === id)!);
  it('段を高くしすぎると、はみ出しを検出する', () => {
    const s = clone('castle');
    const m = s.mechanisms.find((x) => x.id === 't1')!;
    if (m.type !== 'platform') throw new Error();
    m.h += 70;
    expect(checkRules(s, book).some((r) => !r.ok && r.mech === 't1')).toBe(true);
    expect(checkClosedFit(s, book).ok).toBe(false);
  });
  it('正面のV折りを箱に近づけすぎると、貫通を検出する', () => {
    const s = clone('castle');
    s.mechanisms.find((x) => x.id === 'high')!.id = 'high';
    const m = s.mechanisms.find((x) => x.id === 'high')!;
    if (m.type !== 'vfold') throw new Error();
    m.y += 22;
    expect(sweep(s, [60, 120, 175]).hits.size).toBeGreaterThan(0);
  });
  it('V折りの角度を1枚だけ変えると、貫通を検出する', () => {
    const s = clone('street');
    const m = s.mechanisms.find((x) => x.id === 'dShops')!;
    if (m.type !== 'vfold') throw new Error();
    m.alpha = 52;
    m.beta = 90;
    expect(sweep(s, [40, 90, 140, 175], [0]).hits.size).toBeGreaterThan(0);
  });
});

it('本をめくる途中でも、見開きの角度は 0〜180° に収まる', () => {
  for (let j = 0; j < scene.spreads.length; j++) {
    for (let x = 0; x <= 1.0001; x += 0.05) {
      for (const g of solveBook(book, scene.spreads, openAt(scene.spreads.length, j, x)).gutters) {
        expect(g.angle).toBeGreaterThanOrEqual(0);
        expect(g.angle).toBeLessThanOrEqual(Math.PI);
      }
    }
  }
});
