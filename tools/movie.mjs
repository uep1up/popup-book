/**
 * 撮影モードをヘッドレスで書き出す。
 *   npm run movie -- [出力先] [--book grimoire] [--fps 30] [--size 1920x1080] [--samples 20] [--format mp4|webm|png] [--from 秒] [--to 秒]
 *     出力先を省くと out/web/<本の名前>.mp4。--format を省くと拡張子で決める（.mp4 / .webm、連番PNGは .zip）
 *   npm run movie -- [フォルダ] --at 0,3,6    … 指定した時刻[s]の静止画だけ
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { openPage } from './browser.mjs';

const { values: o, positionals: [dest] } = parseArgs({
  allowPositionals: true,
  options: {
    book: { type: 'string', default: 'storybook' }, fps: { type: 'string', default: '30' }, size: { type: 'string', default: '1920x1080' }, samples: { type: 'string', default: '20' },
    format: { type: 'string' }, at: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
  },
});
const EXT = { mp4: '.mp4', webm: '.webm', png: '.zip' };
const format = o.format ?? Object.keys(EXT).find((f) => EXT[f] === extname(dest ?? '')) ?? 'mp4';
if (!EXT[format]) { console.log('--format は mp4 / webm / png（連番PNGのzip）のどれかを指定してください'); process.exit(1); }
const out = dest ?? (o.at ? 'out/web/stills' : `out/web/${o.book}${EXT[format]}`);
const [w, h] = o.size.split('x').map(Number), samples = Number(o.samples);
const { page, close } = await openPage({ query: `?dev&book=${o.book}`, quiet: true });
try {
  await page.waitForFunction(() => window.ready && window.movieFrame, { timeout: 60_000 });
  if (o.at) {
    mkdirSync(out, { recursive: true });
    for (const t of o.at.split(',').map(Number)) {
      const b64 = await page.evaluate((a) => window.movieFrame(a), { w, h, t, samples });
      writeFileSync(`${out}/t${t.toFixed(1).padStart(4, '0')}.png`, Buffer.from(b64, 'base64'));
    }
  } else {
    mkdirSync(dirname(out), { recursive: true });
    const t0 = Date.now();
    const range = Object.fromEntries(['from', 'to'].filter((k) => o[k]).map((k) => [k, Number(o[k])]));
    const r = await page.evaluate((a) => window.exportMovie(a), { width: w, height: h, fps: Number(o.fps), samples, format, ...range });
    const buf = Buffer.from(r.b64, 'base64');
    writeFileSync(out, buf);
    console.log(`${out}  ${(buf.length / 1e6).toFixed(1)} MB  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
} finally {
  await close();
}
