import { type BuiltScene, SceneBuilder } from './builder.ts';
import { buildCastle } from './castle.ts';
import { drawCover } from './cover.ts';
import { drawCover as drawGachaCover } from './gacha/cover.ts';
import { buildShower } from './gacha/shower.ts';
import { buildVista } from './gacha/vista.ts';
import { buildWish } from './gacha/wish.ts';
import { drawCover as drawGrimoireCover } from './grimoire/cover.ts';
import { buildDragon } from './grimoire/dragon.ts';
import { buildSeal } from './grimoire/seal.ts';
import { buildSummon } from './grimoire/summon.ts';
import { BOOK } from './layout.ts';
import { buildSpring } from './spring.ts';
import { buildStreet } from './street.ts';

/** 絵本1冊ぶんの作り方。id は public/scenes/ のフォルダ名と ?book= の値 */
const BOOKS = {
  storybook: (): SceneBuilder => {
    const b = new SceneBuilder('storybook', 'とびだす まちの えほん', BOOK);
    drawCover(b);
    b.add(buildSpring(b));
    b.add(buildStreet(b));
    b.add(buildCastle(b));
    return b;
  },
  grimoire: (): SceneBuilder => {
    const b = new SceneBuilder('grimoire', '飛びだす魔導書', { ...BOOK, coverColor: '#2a1f3d', light: 'sunset' });
    drawGrimoireCover(b);
    b.add(buildSummon(b));
    b.add(buildSeal(b));
    b.add(buildDragon(b));
    return b;
  },
  gacha: (): SceneBuilder => {
    const b = new SceneBuilder('gacha', '星呼びの書', { ...BOOK, coverColor: '#22356e', light: 'sunset' });
    drawGachaCover(b);
    b.add(buildVista(b));
    b.add(buildWish(b));
    b.add(buildShower(b));
    return b;
  },
};
export type SceneId = keyof typeof BOOKS;
export const SCENE_IDS = Object.keys(BOOKS) as SceneId[];

export function buildBook(id: SceneId): BuiltScene & { warnings: string[] } {
  const b = BOOKS[id]();
  return { ...b.build(), warnings: b.warnings };
}
