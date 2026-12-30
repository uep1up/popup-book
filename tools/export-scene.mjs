/** モードCの絵本を描いて public/scenes/storybook/ に書き出す: npm run scene */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openPage } from './browser.mjs';

const out = process.argv[2] ?? 'public/scenes/storybook';
const { page, close } = await openPage({ query: '?source=code', quiet: true });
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
