/** 内蔵サンプルの絵を描いて public/samples/<id>/ に書き出す: npm run samples   … 引数に id を並べるとその絵だけ */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPage } from './browser.mjs';

const only = process.argv.slice(2), out = 'public/samples';
const { page, close } = await openPage({ query: 'package.json', quiet: true });
try {
  const list = await page.evaluate(async () => {
    const { SAMPLES } = await import('/src/samples/index.ts');
    return SAMPLES.map((s) => s.id);
  });
  for (const id of list) {
    if (only.length && !only.includes(id)) continue;
    const files = await page.evaluate(async (id) => {
      const [{ SAMPLES }, { renderSample, FRAME }] = await Promise.all([import('/src/samples/index.ts'), import('/src/samples/art.ts')]);
      const a = SAMPLES.find((s) => s.id === id), r = renderSample(a), k = r.picture.width / FRAME.w;
      const b64 = (c, type, q) => new Promise((ok) => c.toBlob(async (b) => { const d = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); ok(btoa(s)); }, type, q));
      const thumb = document.createElement('canvas'); thumb.width = 360; thumb.height = 270;
      const g = thumb.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(r.picture, 0, 0, 360, 270);
      const meta = { id: a.id, title: a.title, coverColor: a.coverColor, light: a.light, w: r.picture.width, h: r.picture.height,
        layers: a.layers.map((l, i) => ({ name: l.name, src: `layer${i + 1}.webp`, foot: Math.round((FRAME.h - l.foot) * k), lamps: (l.lamps ?? []).map((p) => ({ ...p, x: Math.round((p.x + FRAME.w / 2) * k), y: Math.round((FRAME.h - l.foot - p.y) * k) })) })) };
      const out = { 'sample.json': btoa(unescape(encodeURIComponent(JSON.stringify(meta, null, 1)))) };
      for (const [i, c] of r.layers.entries()) out[`layer${i + 1}.webp`] = await b64(c, 'image/webp', 0.9);
      out['picture.jpg'] = await b64(r.picture, 'image/jpeg', 0.92);
      out['ground.jpg'] = await b64(r.ground, 'image/jpeg', 0.92);
      out['thumb.jpg'] = await b64(thumb, 'image/jpeg', 0.86);
      return out;
    }, id);
    const dir = join(out, id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    let total = 0;
    for (const [name, data] of Object.entries(files)) { const b = Buffer.from(data, 'base64'); total += b.length; writeFileSync(join(dir, name), b); }
    console.log(`${id}: ${Object.keys(files).length} ファイル / ${(total / 1e6).toFixed(2)} MB → ${dir}`);
  }
} finally {
  await close();
}
