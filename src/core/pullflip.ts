/**
 * プルタブ反転リンク（Pull-Tab Flip）
 *
 * のどに蝶番で付いた小ページ（フラップ）を、ページ右端のタブで裏返す。
 *
 *        attach (フラップ上、のどから r)
 *          ╲
 *           ╲  ℓ … 紙ひも（伸びない）
 *            ╲
 *   ──────slot────O────────────────[引っぱる →]
 *          (左ページ上、のどから q)
 *
 * ひもは左ページのスリットを通り、ページの中をのどを越えて右端のタブまで続く1本の紙。
 * タブを s だけ引くと、スリットより上に出ている長さがちょうど s だけ短くなる:
 *     ℓ(s) = (q + r) − s
 * フラップと左ページのなす角 χ は余弦定理だけで決まる:
 *     cosχ = (q² + r² − ℓ²) / (2qr)
 * 本がまだ θ までしか開いていなければひもは弛むので  χ = min(θ, χ(s))。
 * よってフラップは必ず左右ページの間にあり、どんな引き具合でも本は閉じられる。
 *
 * 畳まれた側にも紙の束の厚みがあるので、フラップは両ページから最低 gap だけ離れる。
 * 引き切りの位置（ストローク）は、ひもが χ = gap まで引いたところで決まる。
 *
 * フラップは2つの谷折りを作る:
 *   folds.before … 左ページとフラップのおもて（引く前に開いている側）  角 χ
 *   folds.after  … フラップの裏と右ページ（引くと開く側）              角 θ − χ
 */
import { type Fold, alongCrease, dirAt, hostA, makeFold } from './fold.ts';
import { type Frame, type V3, clamp, cross, dist, dot, frame, lerp3, lin, norm, sub } from './vec.ts';

export interface PullFlipParams {
  q: number;
  r: number;
  /** ひもとタブの中心の、折り線方向の位置 */
  strapY: number;
  /** 畳まれた紙束のくさび角 [rad] */
  gap?: number;
}

/** 引き切りまでのストローク [mm]。gap=0 なら 2·min(q, r) */
export const pullStroke = (p: Pick<PullFlipParams, 'q' | 'r' | 'gap'>): number =>
  p.q + p.r - Math.sqrt(p.q * p.q + p.r * p.r - 2 * p.q * p.r * Math.cos(p.gap ?? 0));

export interface PullFlipSolution {
  panels: {
    /** フラップ。x=のどから外、y=奥。z が「引く前に見えている面」の法線 */
    flap: Frame;
    /** タブ。右ページと平行に b 方向へ s だけ滑る */
    tab: Frame;
    /** ひもの見えている区間。x=attach→slot */
    strap: Frame;
  };
  folds: { before: Fold; after: Fold };
  /** タブの引き出し量 [mm] */
  slide: number;
  /** ひものうちスリットより上に出ている長さ（剛体長 q+r − slide） */
  strapFree: number;
  /** attach–slot の直線距離。strapFree 以下（差は弛み） */
  strapSpan: number;
  chi: number;
  attach: V3;
  slot: V3;
  /** ひもの折れ目。弛んでいるときも両側の長さは strapFree/2 ずつで、合計は変わらない */
  strapMid: V3;
}

export function flapAngleFromPull(p: Pick<PullFlipParams, 'q' | 'r'>, slide: number): number {
  const l = p.q + p.r - slide;
  return Math.acos(clamp((p.q * p.q + p.r * p.r - l * l) / (2 * p.q * p.r), -1, 1));
}

export function solvePullFlip(f: Fold, p: PullFlipParams, t: number): PullFlipSolution {
  const slide = pullStroke(p) * clamp(t, 0, 1);
  const g = Math.min(p.gap ?? 0, f.angle / 2);
  const chi = clamp(flapAngleFromPull(p, slide), g, f.angle - g);
  const dir = dirAt(f, f.angle - chi);
  const a = hostA(f);
  const oStrap = alongCrease(f, p.strapY);
  const attach = lin(oStrap, [p.r, dir]);
  const slot = lin(oStrap, [p.q, a]);
  const strapSpan = dist(attach, slot);
  // 完全に閉じる極限で attach と slot が一致したらフラップの向きを使う
  const along = strapSpan > 1e-6 ? norm(sub(slot, attach)) : dir;
  const strapFree = p.q + p.r - slide;
  // 弛んだ分は、のどの側へ折れて逃げる（引く前は、折れ目がちょうどのどに重なる）
  const bow = Math.sqrt(Math.max(0, strapFree * strapFree - strapSpan * strapSpan)) / 2;
  const side = cross(along, f.k);
  const half = lerp3(attach, slot, 0.5);
  const strapMid = lin(half, [dot(sub(oStrap, half), side) >= 0 ? bow : -bow, side]);
  return {
    panels: {
      flap: frame(f.o, dir, f.k),
      tab: frame(lin(f.o, [slide, f.b]), f.b, f.k),
      strap: { o: attach, x: along, y: f.k, z: cross(along, f.k) },
    },
    folds: {
      before: makeFold(f.o, f.k, dir, chi),
      after: { o: f.o, k: f.k, b: f.b, n: f.n, angle: f.angle - chi },
    },
    slide,
    strapFree,
    strapSpan,
    chi,
    attach,
    slot,
    strapMid,
  };
}
