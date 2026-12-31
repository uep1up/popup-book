/** コードで描いた絵本を public/scenes/<id>/ に書き出す: npm run scene（全部） / npm run scene -- grimoire（1冊） / node tools/export-scene.mjs grimoire 出力先 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openPage } from './browser.mjs';

const [, , only, dest] = process.argv;

async function exportBook(id, out) {
  const { page, close } = await openPage({ query: `?source=code&book=${id}`, quiet: true });
  try {
    await page.waitForFunction(() => window.ready && window.exportStorybook, { timeout: 120_000 });
    const files = await page.evaluate(async () => {
      const r = await window.exportStorybook();
      return r.files.concat(r.warnings.map((w) => ({ warning: w })));
    });
    // 前回の絵が残らないように、このフォルダの textures だけ作り直す
    rmSync(join(out, 'textures'), { recursive: true, force: true });
    let total = 0;
    for (const f of files) {
      if (f.warning) { console.log('注意:', f.warning); continue; }
      const p = join(out, f.path);
      mkdirSync(dirname(p), { recursive: true });
      const buf = Buffer.from(f.b64, 'base64');
      total += buf.length;
      writeFileSync(p, buf);
    }
    console.log(`${files.length} ファイル / ${(total / 1e6).toFixed(1)} MB → ${out}`);
  } finally {
    await close();
  }
}

for (const id of only ? [only] : ['storybook', 'grimoire', 'gacha']) await exportBook(id, dest ?? `public/scenes/${id}`);
