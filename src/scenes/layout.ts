/** 3見開き共通の寸法。ここの数値だけを変えて構造を調整する（貫通・はみ出しは tests/scenes.test.ts が検査）。 */
import type { BookSpec } from '../core/types.ts';
import { betaForUpright } from '../core/vfold.ts';
import { DEG } from '../core/vec.ts';

export const BOOK: BookSpec = {
  pageWidth: 210,
  pageHeight: 270,
  paperThickness: 0.32,
  boardThickness: 2.8,
  overhang: 4,
  gapDeg: 1.5,
  leafDeg: 0.3,
  coverColor: '#29545a',
  coverFront: 'cover_front',
  coverBack: 'cover_back',
};

/** 見開きを開き切ったときの実際の角度。残り2つの閉じた見開き（1.9〜2.9°）と台紙の厚みで 180° には届かない */
export const REST_DEG = 174.6;
/** 正面のV折り。全部同じ α・β にすると面が互いに平行のまま動くので、何枚重ねても干渉しない */
export const ALPHA = 76;
export const BETA = betaForUpright(ALPHA * DEG, REST_DEG * DEG) / DEG;
