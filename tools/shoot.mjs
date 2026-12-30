/** 使い方: node tools/shoot.mjs shots.json 出力フォルダ   … shots.json = [{name, ...Shot}] */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { openPage } from './browser.mjs';

const [, , file, out = 'out/shots'] = process.argv;
const shots = JSON.parse(readFileSync(file, 'utf8'));
mkdirSync(out, { recursive: true });
const { page, close } = await openPage({ query: process.env.POPUP_QUERY ?? '?dev' });
try {
  await page.waitForFunction(() => window.ready && window.shoot, { timeout: 60_000 });
  for (const { name, ...s } of shots) {
    const t = Date.now();
    const data = await page.evaluate((shot) => window.shoot(shot), s);
    writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'));
    console.log(name, Date.now() - t, 'ms');
  }
} finally {
  await close();
}
