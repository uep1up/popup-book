/** 画素の下にある部品を調べる: node tools/pick.mjs shot.json(1件) x y [x y ...] */
import { readFileSync } from 'node:fs';
import { openPage } from './browser.mjs';

const [, , file, ...xy] = process.argv;
const shot = [].concat(JSON.parse(readFileSync(file, 'utf8')))[0];
const { page, close } = await openPage({ query: '?dev', quiet: true });
try {
  await page.waitForFunction(() => window.ready && window.pick, { timeout: 60_000 });
  for (let i = 0; i < xy.length; i += 2) {
    const r = await page.evaluate((s, x, y) => window.pick(s, x, y), shot, +xy[i], +xy[i + 1]);
    console.log(`(${xy[i]}, ${xy[i + 1]})\n` + r.map((h) => `  ${h.d.toFixed(5)}  ${h.name}  p=${h.p.map((v) => v.toFixed(2))}`).join('\n'));
  }
} finally {
  await close();
}
