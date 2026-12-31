/**
 * 画面の文字に使う Zen Antique Soft（OFL）から、使う字だけを抜き出して src/app/fonts/ui.woff2 を作る: npm run font
 * 画面の文言に新しい漢字を足したら実行し直す（忘れると tests/font.test.ts が落ちる）。
 */
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SOURCE = 'https://raw.githubusercontent.com/google/fonts/70bcf4897b4cc67d0fc31551e97bc3c6b54d36b5/ofl/zenantiquesoft/ZenAntiqueSoft-Regular.ttf';
export const LIST = join(ROOT, 'src/app/fonts/ui.txt');

/** 画面に出る字。コメントは除く。題名は自由に打てるので、かなは全部入れる */
export function uiChars() {
  const text = [...globSync(['index.html', 'src/app/**/*.{ts,css}'], { cwd: ROOT }), 'src/view/mechanism.ts', 'src/scenes/gacha/roster.ts', ...globSync('src/view/fx/*.ts', { cwd: ROOT })].map((f) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<!:)\/\/.*$/gm, ''));
  const scenes = globSync('public/scenes/*/scene.json', { cwd: ROOT }).map((f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8')));
  const titles = [...scenes.flatMap((b) => [b.title, ...b.spreads.map((s) => s.title)]), ...globSync('public/samples/*/sample.json', { cwd: ROOT }).map((f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8')).title)];
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i));
  return [...new Set([...range(0x20, 0x7e), ...range(0x3041, 0x3096), ...range(0x30a1, 0x30fc), ...'、。・「」（）°×θ', ...text.join('') + titles.join('')])].filter((c) => c >= ' ').sort().join('');
}

if (process.argv[1] === import.meta.filename) {
  const { default: subset } = await import('subset-font');
  const cache = join(ROOT, 'node_modules/.cache/ZenAntiqueSoft-Regular.ttf');
  if (!existsSync(cache)) {
    const r = await fetch(SOURCE);
    if (!r.ok) throw new Error(`書体を取得できませんでした（${r.status}）`);
    mkdirSync(dirname(cache), { recursive: true });
    writeFileSync(cache, Buffer.from(await r.arrayBuffer()));
  }
  const chars = uiChars(), out = await subset(readFileSync(cache), chars, { targetFormat: 'woff2' });
  writeFileSync(join(ROOT, 'src/app/fonts/ui.woff2'), out);
  writeFileSync(LIST, chars);
  console.log(`${[...chars].length} 字 / ${(out.length / 1024).toFixed(0)} KB`);
}
