/**
 * PopUpScene — Web(Three.js) と Blender(Cycles) が共有するシーン定義。
 * 長さは mm、角度は度。JSON にそのまま書き出せる値だけで構成する。
 * 変更したら schema/popup-scene.schema.json と blender/kinematics.py も合わせること。
 */
import type { V2 } from './vec.ts';

export interface PopUpScene {
  format: 'popup-scene';
  version: 1;
  id: string;
  title: string;
  unit: 'mm';
  book: BookSpec;
  textures: Record<string, TextureSpec>;
  spreads: SpreadSpec[];
}

export interface BookSpec {
  /** のどから小口まで */
  pageWidth: number;
  /** 背表紙に沿った長さ */
  pageHeight: number;
  paperThickness: number;
  boardThickness: number;
  /** 表紙がページより張り出す量 */
  overhang: number;
  /** 閉じた見開き1つが占めるくさび角 [deg]（畳んだ紙の厚みぶん）。見開きごとに上書きできる */
  gapDeg: number;
  /** 本文の台紙1枚のくさび角 [deg] */
  leafDeg: number;
  coverColor: string;
  /** 本を閉じているときの照明。省略時は、開こうとしている見開きの光のまま */
  light?: LightName;
  coverFront?: string;
  coverBack?: string;
}

export interface TextureSpec {
  /** scene.json からの相対パス、または data URI */
  src: string;
  /** この画像が覆うパネル局所座標の範囲 [x0, y0, x1, y1] (mm, y上向き) */
  rect: [number, number, number, number];
}

export interface SpreadSpec {
  id: string;
  title: string;
  /** 見開き1枚の地面の絵。座標は x=右(のどが0), y=奥(手前の端が0) */
  ground: string;
  mechanisms: MechanismSpec[];
  bulbs?: BulbSpec[];
  train?: TrainSpec;
  confetti?: ConfettiSpec;
  /** 畳んだ紙の束が占めるくさび角 [deg]。省略時は book.gapDeg */
  gapDeg?: number;
  /** 既定の照明 */
  light?: LightName;
  /** 引き切ったときの照明（プルタブで切り替わる） */
  lightPulled?: LightName;
  /** 札（slot のある紙）に刷れる絵。どれも札と同じ大きさ */
  deck?: string[];
}
export type LightName = 'morning' | 'sunset' | 'night';

/** 'gutter' または '<機構id>.<谷折り名>' */
export type FoldRef = string;
/** '<機構id>.<パネル名>' または 'page.A' / 'page.B' */
export type PanelRef = string;

interface MechanismBase {
  id: string;
  on: FoldRef;
  parts: PartSpec[];
  /** 差し替えの名前。同じ見開きに variant のある機構がいくつもあるとき、表に出すのは1つだけ（省略時は最初の1つ） */
  variant?: string;
}
export interface ParallelSpec extends MechanismBase {
  type: 'parallel';
  /** 折り線方向の中心位置と奥行き */
  y: number;
  depth: number;
  a: number;
  b: number;
  c: number;
  d: number;
}
export interface PlatformSpec extends MechanismBase {
  type: 'platform';
  y: number;
  depth: number;
  dA: number;
  dB: number;
  h: number;
}
export interface VFoldSpec extends MechanismBase {
  type: 'vfold';
  y: number;
  /** [左, 右] または左右共通 */
  alpha: number | [number, number];
  beta: number | [number, number];
  dir: 1 | -1;
}
export interface PullFlipSpec extends MechanismBase {
  type: 'pullflip';
  q: number;
  r: number;
  strapY: number;
  strapWidth: number;
  /** 畳まれた側の紙束が占めるくさび角 [deg] */
  gapDeg: number;
  /** ひもの絵。x は「引く前にのどから測った位置」（−q..r）、y は見開き座標 */
  strapFront?: string;
}
/** 平行な2枚のV折りをつなぐ支え（底辺が平行な平行四辺形リンク）。パネルは常にページと平行 */
export interface StrutSpec extends MechanismBase {
  type: 'strut';
  front: string;
  back: string;
  /** 折り目に沿った高さ */
  h: number;
}
export type MechanismSpec = ParallelSpec | PlatformSpec | VFoldSpec | PullFlipSpec | StrutSpec;

export interface PartSpec {
  id: string;
  /** 乗っているパネル名（機構内の名前） */
  panel: string;
  /** パネル局所座標の外形。反時計回り */
  outline: V2[];
  holes?: V2[][];
  /** おもて面（局所 z+ 側）の絵。無ければ color */
  front?: string;
  /** 裏面の絵。裏から見た座標（x を反転）で貼る */
  back?: string;
  /** 印刷のない紙の色 */
  color?: string;
  /** 法線方向の浮かせ量 [mm]（重ね貼り） */
  lift?: number;
  thickness?: number;
  /** 光の透けやすさ 0–1（既定 1 = 画用紙） */
  translucency?: number;
  role?: 'art' | 'tab' | 'support' | 'pull';
  /** 札の番号。front を、見開きの deck の絵と差し替えられる */
  slot?: number;
}

export interface BulbSpec {
  id: string;
  /** 取り付け先の剛体 */
  panel: PanelRef;
  /** 全開（180°）での球の位置。パネル局所座標 [x, y, z]。|z| が腕の長さになり、閉じると −y 側へ倒れて紙に沿う */
  pos: [number, number, number];
  color: string;
  /** 相対光量（1 = 豆電球1個） */
  power: number;
}
export interface TrainSpec {
  /** レールになるV折り */
  on: string;
  /** レールの高さ（正面座標 y） */
  y: number;
  /** 運行範囲: 先頭の弧長 */
  from: number;
  to: number;
  cars: { base: number; gap: number; part: PartSpec }[];
}
export interface ConfettiSpec {
  count: number;
  colors: string[];
  /** 花びら1枚の長さ [mm] */
  size: number;
  seed: number;
}
