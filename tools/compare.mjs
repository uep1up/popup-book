/**
 * 同じ scene.json を、同じカメラ・同じ開き具合で Web 版（Three.js）と Blender 版（Cycles）の両方で撮り、見比べる。
 *
 *   npm run compare -- castle                      … 絵本の見開き: spring / street / night / castle
 *   npm run compare -- out/books/fox/scene.json    … 1枚の絵から作った本
 *     [--open 0-1] [--pull 0-1] [--light morning|sunset|night] [--camera '<CameraPose の JSON>']
 *     [--size 1600x900] [--samples 0（自動）] [--out out/compare] [--name 名前]
 *   → <名前>_web.png, <名前>_blender.png, <名前>_split.png（1枚を左右で分ける）, <名前>_stack.png（上下に並べる）
 *
 *   npm run compare -- castle --loop               … render.py --loop の動画と同じ動きを Web でも撮り、動画で見比べる
 *     [--reuse]  撮影済みの Web 動画を使い、並べ直すだけにする
 *   → <名前>_loop_web.mp4, <名前>_loop_wipe.mp4（境目が左右に動く）, <名前>_loop_stack.mp4（上下に並べる）
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, openPage } from './browser.mjs';

const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
/** 見栄えのする構図。ここに無い本は、画面に収まる自動の構図で撮る */
const PRESETS = {
  spring: { spread: 'spring', camera: { eye: [-60, -420, 330], target: [0, 130, 45], lens: 38, focus: [0, 120, 60], fstop: 8 } },
  street: { spread: 'street', camera: { eye: [-60, -420, 330], target: [0, 130, 45], lens: 38, focus: [0, 120, 60], fstop: 8 } },
  night: { spread: 'street', pull: 1, camera: { eye: [-150, -330, 170], target: [-4, 130, 55], lens: 40, focus: [-20, 120, 50], fstop: 5.6 } },
  castle: { spread: 'castle', camera: { eye: [-60, -470, 330], target: [5, 130, 90], lens: 36, focus: [0, 120, 100], fstop: 8 } },
};

const { values: o, positionals: [what] } = parseArgs({
  allowPositionals: true,
  options: {
    open: { type: 'string', default: '1' }, pull: { type: 'string' }, light: { type: 'string' }, camera: { type: 'string' }, spread: { type: 'string' },
    size: { type: 'string', default: '1600x900' }, samples: { type: 'string', default: '0' }, out: { type: 'string', default: 'out/compare' }, name: { type: 'string' }, loop: { type: 'boolean', default: false }, reuse: { type: 'boolean', default: false },
  },
});
if (!what) { console.log('使い方: npm run compare -- spring|street|night|castle|<scene.json> [--open 1] [--pull 0] [--light …] [--size 1600x900] [--loop]'); process.exit(1); }
const preset = PRESETS[what] ?? {};
const scenePath = PRESETS[what] ? join(ROOT, 'public/scenes/storybook/scene.json') : resolve(what);
const name = o.name ?? (PRESETS[what] ? what : basename(dirname(scenePath)));
const scene = JSON.parse(readFileSync(scenePath, 'utf8'));
const id = o.spread ?? preset.spread ?? scene.spreads.at(-1).id;
const spread = scene.spreads.findIndex((s) => s.id === id);
if (spread < 0) throw new Error(`見開き ${id} がありません（${scene.spreads.map((s) => s.id).join(' / ')}）`);
const spec = scene.spreads[spread], open = Number(o.open), pull = Number(o.pull ?? preset.pull ?? 0);
const light = o.light ?? (pull > 0.5 ? spec.lightPulled : undefined) ?? spec.light ?? 'morning';
mkdirSync(o.out, { recursive: true });
const file = (tail) => join(o.out, `${name}_${tail}`);

const run = (cmd, args) => new Promise((ok, ng) => {
  const p = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', (d) => { log += d; });
  p.stderr.on('data', (d) => { log += d; });
  p.on('close', (code) => (code === 0 ? ok(log) : ng(new Error(`${basename(cmd)} が失敗しました\n${log.slice(-2000)}`))));
});
const ffmpeg = (...args) => run('ffmpeg', ['-y', '-loglevel', 'error', ...args]);

/** 絵を data URL に埋め込む（プロジェクトの外にある本も開けるように） */
const embed = () => ({
  ...scene,
  textures: Object.fromEntries(Object.entries(scene.textures).map(([k, t]) => [k, t.src.startsWith('data:') ? t : { ...t, src: `data:image/${{ '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp' }[extname(t.src)]};base64,${readFileSync(join(dirname(scenePath), t.src)).toString('base64')}` }])),
});
const label = (page, text) => page.evaluate((text) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 26px "Hiragino Sans", sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 36; c.height = 50;
  g.fillStyle = 'rgba(24,18,12,.62)'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 10); g.fill();
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 18, 27);
  return c.toDataURL('image/png').split(',')[1];
}, text);

const tmp = mkdtempSync(join(tmpdir(), 'popup-compare-'));
const { page, close } = await openPage({ query: '?dev', quiet: true });
try {
  await page.waitForFunction(() => window.ready && window.shoot, { timeout: 60_000 });
  await page.evaluate((s) => window.openScene(s), embed());
  const tags = [join(tmp, 'web.png'), join(tmp, 'blender.png')];
  for (const [i, t] of ['Web（Three.js）', 'Blender（Cycles）'].entries()) writeFileSync(tags[i], Buffer.from(await label(page, t), 'base64'));
  const tagInputs = tags.flatMap((t) => ['-i', t]);
  if (o.loop) await loop(tagInputs); else await still(tagInputs);
} finally {
  await close();
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(0);

async function still(tagInputs) {
  const [w, h] = o.size.split('x').map(Number);
  const auto = await page.evaluate((j, x, a) => window.framing(j, x, a), spread, open, w / h);
  const cam = o.camera ? JSON.parse(o.camera) : (preset.camera ?? { ...auto.cam, fstop: 5.6 });
  const s = Math.min(1, Math.max(0, (open - 0.75) / 0.25)), confetti = s * s * s * (s * (6 * s - 15) + 10);
  const web = file('web.png'), cycles = file('blender.png');
  await Promise.all([
    page.evaluate((s) => window.shoot(s), { w, h, spread, open, pull, light, cam, samples: 96, confetti }).then((b) => writeFileSync(web, Buffer.from(b, 'base64'))),
    run(BLENDER, ['-b', '--factory-startup', '-P', 'blender/render.py', '--', '--scene', scenePath, '--spread', id, '--angles', String(auto.angle), '--pull', String(pull), '--light', light, '--camera', JSON.stringify(cam), '--res', `${w}x${h}`, '--samples', o.samples, '--out', resolve(o.out), '--name', `${name}_blender`]),
  ]);
  const made = readdirSync(o.out).find((f) => f.startsWith(`${name}_blender_theta`));
  if (!made) throw new Error('Blender の画像ができませんでした');
  renameSync(join(o.out, made), cycles);
  const input = ['-i', web, '-i', cycles, ...tagInputs];
  await Promise.all([
    ffmpeg(...input, '-filter_complex', `[0]crop=iw/2:ih:0:0[a];[1]crop=iw/2:ih:iw/2:0[b];[a][b]hstack,drawbox=x=iw/2-1:y=0:w=3:h=ih:color=white:t=fill[c];[c][2]overlay=24:H-h-24[d];[d][3]overlay=W-w-24:H-h-24`, '-frames:v', '1', file('split.png')),
    ffmpeg(...input, '-filter_complex', `[0][2]overlay=24:H-h-24[a];[1][3]overlay=24:H-h-24[b];[a][b]vstack`, '-frames:v', '1', file('stack.png')),
  ]);
  console.log(`${spec.id}  θ=${auto.angle.toFixed(1)}°  光 ${light}\n→ ${file('split.png')}\n→ ${file('stack.png')}`);
}

async function loop(tagInputs) {
  const video = join(ROOT, `out/blender/${name}_loop.mp4`), record = join(ROOT, `out/blender/${name}_track.json`);
  if (!existsSync(video) || !existsSync(record)) throw new Error(`先に Blender のループを描いてください（render.py --loop --name ${name}）`);
  const track = JSON.parse(readFileSync(record, 'utf8')), seconds = track.frames.length / track.fps;
  const [w, h] = (await run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', video])).trim().split('x').map(Number);
  const web = file('loop_web.mp4');
  if (!o.reuse) writeFileSync(web, Buffer.from(await page.evaluate((k, q) => window.exportTrack(k, q), track, { width: w, height: h, samples: 20 }), 'base64'));
  const enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart'];
  // 境目の位置（偶数の画素）。Web の絵を右へ寄せて画面の端で切り、同じ量だけ戻して Blender の絵に重ねる
  const x = `2*floor(${w / 2}*(0.5-0.44*cos(2*PI*t/${seconds / 2})))`;
  const input = ['-i', web, '-i', video, ...tagInputs];
  await Promise.all([
    ffmpeg(...input, '-filter_complex', `color=black:s=${w}x${h}:r=${track.fps}[z];[z][0]overlay=x='${w}-${x}':shortest=1,drawbox=x=iw-4:y=0:w=4:h=ih:color=white:t=fill[left];[1][left]overlay=x='${x}-${w}'[c];[c][2]overlay=24:H-h-24[d];[d][3]overlay=W-w-24:H-h-24`, ...enc, file('loop_wipe.mp4')),
    ffmpeg(...input, '-filter_complex', `[0]scale=1080:608[p];[1]scale=1080:608[q];[p][2]overlay=16:H-h-16[a];[q][3]overlay=16:H-h-16[b];[a][b]vstack`, ...enc, file('loop_stack.mp4')),
  ]);
  console.log(`${spec.id}  ${seconds}秒\n→ ${web}\n→ ${file('loop_wipe.mp4')}\n→ ${file('loop_stack.mp4')}`);
}
