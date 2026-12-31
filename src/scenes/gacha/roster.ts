/** 「星呼びの書」に出てくる顔ぶれと、出る割合。絵・演出・抽選がそろって参照する */
export type Rarity = 3 | 4 | 5;
export type Sign = '灯' | '夢' | '刻' | '葉' | '鋼' | '泡' | '野';
export interface Unit {
  id: string;
  star: Rarity;
  /** 二つ名と名前 */
  title: string;
  name: string;
  /** この世界で力のもとになる「しるし」 */
  sign: Sign;
  /** 呼ばれたとき、押されたときのひとこと */
  line: string;
  /** その人の星座: 星の位置（−1〜1）と、結ぶ線 */
  stars: readonly (readonly [number, number])[];
  links: readonly (readonly [number, number])[];
}
export const ROSTER = [
  // 翼をひろげた竜
  { id: 'akane', star: 5, title: '暁竜の騎士', name: 'アカネ', sign: '灯', line: '燃えてきた！', stars: [[0, -0.7], [0, -0.1], [0.1, 0.42], [-0.12, 0.72], [-0.5, 0.3], [-0.95, 0.62], [-0.62, -0.18], [0.5, 0.3], [0.95, 0.62], [0.62, -0.18], [0.42, -0.86]], links: [[10, 0], [0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 6], [6, 1], [1, 7], [7, 8], [8, 9], [9, 1]] },
  // 三日月と、つるした星
  { id: 'nemuri', star: 5, title: '眠れる月の巫女', name: 'ネムリ', sign: '夢', line: 'あと5分だけ……', stars: [[0.35, 0.85], [-0.28, 0.78], [-0.72, 0.36], [-0.8, -0.18], [-0.46, -0.66], [0.1, -0.84], [0.6, -0.62], [0.02, -0.4], [-0.26, 0.04], [-0.1, 0.5], [0.72, 0.36], [0.72, -0.08]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0], [10, 11]] },
  // 砂時計と、ふたつの翼
  { id: 'second', star: 5, title: '刻針の御使い', name: 'セコンド', sign: '刻', line: '時間どおりです', stars: [[-0.34, 0.76], [0.34, 0.76], [0, 0.04], [-0.34, -0.7], [0.34, -0.7], [-0.62, 0.3], [-0.98, 0.56], [-0.84, -0.06], [0.62, 0.3], [0.98, 0.56], [0.84, -0.06]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 2], [2, 0], [2, 5], [5, 6], [5, 7], [2, 8], [8, 9], [8, 10]] },
  // 狐の顔
  { id: 'koyomi', star: 4, title: '紅葉渡りの狐忍', name: 'コヨミ', sign: '葉', line: '見つかっちゃった', stars: [[-0.7, 0.86], [-0.3, 0.34], [0.3, 0.34], [0.7, 0.86], [0.66, 0], [0, -0.8], [-0.66, 0], [-0.26, -0.1], [0.26, -0.1]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]] },
  // スパナ
  { id: 'nut', star: 4, title: '遺跡守りの機工師', name: 'ナット', sign: '鋼', line: '修理は おまかせ', stars: [[-0.6, -0.8], [0.12, 0.12], [-0.06, 0.6], [0.24, 0.9], [0.36, 0.5], [0.7, 0.4], [0.86, 0.7], [0.9, 0.2], [0.5, -0.02]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 1]] },
  // 帆船
  { id: 'ramune', star: 4, title: '泡沫の海の船長', name: 'ラムネ', sign: '泡', line: 'ヨーソロー！', stars: [[-0.86, -0.34], [-0.5, -0.76], [0.5, -0.76], [0.9, -0.3], [0, -0.32], [0, 0.86], [0.66, 0], [-0.56, 0.06]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 5], [5, 6], [6, 4], [5, 7], [7, 4]] },
  // くわ
  { id: 'villager', star: 3, title: 'はじまりの村の', name: '村人A', sign: '野', line: 'ここは はじまりの村です', stars: [[-0.3, -0.8], [0, 0], [0.2, 0.6], [0.7, 0.3]], links: [[0, 1], [1, 2], [2, 3]] },
  // ただの丸
  { id: 'stone', star: 3, title: '道ばたの', name: '石', sign: '野', line: '……', stars: [[-0.6, -0.4], [-0.4, 0.4], [0.3, 0.5], [0.66, -0.3]], links: [[0, 1], [1, 2], [2, 3], [3, 0]] },
  // きのこ
  { id: 'shiitake', star: 3, title: '森のめぐみ', name: 'しいたけ', sign: '野', line: '焼くと おいしいよ', stars: [[-0.8, 0.1], [0, 0.8], [0.8, 0.1], [0.24, 0], [0.24, -0.74], [-0.24, -0.74], [-0.24, 0]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]] },
] as const satisfies readonly Unit[];
export type UnitId = (typeof ROSTER)[number]['id'];
export const unitOf = (id: UnitId): (typeof ROSTER)[number] => ROSTER.find((u) => u.id === id)!;

/** 立っている紙の、押された場所にいる人。mech: 機構の id, x: 折り目からの横の位置 [mm] */
export function whoAt(mech: string, x: number): UnitId | null {
  if (mech.startsWith('u_')) return mech.slice(2) as UnitId;
  const row = ({ hills: [['nemuri', -92, 60], ['second', 94, 60]], ace: [['akane', 0, 90]], camp: [['shiitake', -62, 16], ['villager', 38, 13], ['stone', 66, 14]], pilgrims: [['villager', -66, 18], ['shiitake', 28, 14], ['stone', 64, 16]] } as Record<string, [UnitId, number, number][]>)[mech];
  return row?.find(([, at, half]) => Math.abs(x - at) < half)?.[0] ?? null;
}

/** 1回あたりの割合 [%]。同じ★の中では等しく出る */
export const RATES: Record<Rarity, number> = { 5: 5, 4: 25, 3: 70 };
/** ★5が出ないまま、この回数目になったら必ず★5 */
export const PITY = 10;
/** 光の色: ★5は金、★4は紫、★3は青 */
export const LIGHTS: Record<Rarity, string> = { 5: '#ffc24a', 4: '#b47bff', 3: '#5aa8ff' };
export const SIGNS: Record<Sign, string> = { 灯: '#ff7a48', 夢: '#ab8cff', 刻: '#39c4ba', 葉: '#f09a38', 鋼: '#7fa6d6', 泡: '#45bdf2', 野: '#8dbb58' };
