/** 差し替えできる機構（variant）。1つの本にとじてある紙のうち、表に出ている1組だけを残した見開きを作る。 */
import type { SpreadSpec } from './types.ts';

/** 見開きにある差し替えの名前。並び順 */
export const variantNames = (s: SpreadSpec): string[] => [...new Set(s.mechanisms.flatMap((m) => m.variant ?? []))];

/** name の機構だけを残した見開き（省略時・知らない名前なら最初の1つ）。差し替えが無ければ s をそのまま返す */
export function pickVariant(s: SpreadSpec, name?: string): SpreadSpec {
  const names = variantNames(s);
  if (!names.length) return s;
  const pick = name !== undefined && names.includes(name) ? name : names[0];
  return { ...s, mechanisms: s.mechanisms.filter((m) => m.variant === undefined || m.variant === pick) };
}

/** 検査用: 表に出うるすべての組み合わせ */
export const everyVariant = (s: SpreadSpec): SpreadSpec[] => {
  const names = variantNames(s);
  return names.length ? names.map((n) => pickVariant(s, n)) : [s];
};
