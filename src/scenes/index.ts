import { type BuiltScene, SceneBuilder } from './builder.ts';
import { buildCastle } from './castle.ts';
import { drawCover } from './cover.ts';
import { BOOK } from './layout.ts';
import { buildSpring } from './spring.ts';
import { buildStreet } from './street.ts';

export function buildStorybook(): BuiltScene & { warnings: string[] } {
  const b = new SceneBuilder('storybook', 'とびだす まちの えほん', BOOK);
  drawCover(b);
  b.add(buildSpring(b));
  b.add(buildStreet(b));
  b.add(buildCastle(b));
  return { ...b.build(), warnings: b.warnings };
}
