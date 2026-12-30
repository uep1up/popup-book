/**
 * 1枚の絵から飛び出す絵本を作り、Blender 用の scene.json + textures を書き出す（画面の「書き出す」ボタンと同じ処理）。
 *   npm run book -- 写真.jpg [出力フォルダ] [--title 題名] [--layers 4|5] [--spread 0-1] [--no-ai]
 *   npm run book -- fox                       … 内蔵サンプル（sheep / fox / whale）
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { unzipSync } from 'fflate';
import { ROOT, openPage, sleep } from './browser.mjs';

const { values: o, positionals: [source, dest] } = parseArgs({ allowPositionals: true, options: { title: { type: 'string' }, layers: { type: 'string', default: '5' }, spread: { type: 'string', default: '0.85' }, 'no-ai': { type: 'boolean', default: false } } });
if (!source) { console.log('使い方: npm run book -- 写真.jpg [出力フォルダ] [--title 題名] [--layers 4|5] [--spread 0-1] [--no-ai]'); process.exit(1); }
const sample = ['sheep', 'fox', 'whale'].includes(source), out = dest ?? join('out/books', basename(source).replace(/\.\w+$/, ''));
const dl = mkdtempSync(join(tmpdir(), 'popup-book-'));
const { browser, page, close } = await openPage({ quiet: true, profile: process.env.POPUP_PROFILE ?? join(ROOT, 'node_modules/.cache/popup-chrome') });
try {
  await (await browser.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  await page.waitForFunction(() => window.ready, { timeout: 60_000 });
  await page.evaluate(() => window.popup.setMode('maker'));
  await page.waitForFunction(() => window.popup.maker?.built, { timeout: 60_000, polling: 100 });
  const b64 = sample ? null : readFileSync(source).toString('base64');
  await page.evaluate(({ sample, source, b64, title, layers, spread, ai }) => window.popup.maker.make(sample ? source : new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]), { title, layers, spread, ai }), { sample, source, b64, title: o.title ?? '', layers: Number(o.layers), spread: Number(o.spread), ai: !o['no-ai'] });
  await page.waitForFunction(() => /検算/.test(document.querySelector('.maker .note').textContent), { timeout: 60_000, polling: 100 });
  const [status, note, bad] = await page.evaluate(() => { const s = document.querySelector('.maker .status'); return [s.textContent, document.querySelector('.maker .note').textContent, s.classList.contains('ng')]; });
  if (bad) throw new Error(status);
  console.log(`${status}\n${note}`);
  await page.evaluate(() => document.querySelector('.maker .primary').click());
  let zip;
  for (let i = 0; i < 300 && !zip; i++) { await sleep(100); zip = readdirSync(dl).find((f) => f.endsWith('.zip')); }
  if (!zip) throw new Error('書き出しが終わりませんでした');
  for (const [path, data] of Object.entries(unzipSync(readFileSync(join(dl, zip))))) {
    const p = join(out, path.split('/').slice(1).join('/'));
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, data);
  }
  console.log(`→ ${out}/scene.json`);
} finally {
  await close();
  rmSync(dl, { recursive: true, force: true });
}
process.exit(0);
