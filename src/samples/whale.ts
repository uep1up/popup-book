/** 「くじらと ちいさな ふね」— 波は1枚ごとに層になり、くじらが水面を突き破って飛び出す */
import { MARU, alpha, clipped, cloud, darker, disc, foliage, hgrad, lighter, line, pick, poly, puffs, range, rect, rgrad, rng, text, vgrad } from '../art/brush.ts';
import { person } from '../art/props.ts';
import type { Ctx } from '../art/sheet.ts';
import type { V2 } from '../core/vec.ts';
import { type SampleArt, band, blob, flip, inside } from './art.ts';

const FOAM = '#fbfdf9', NAVY = '#2c4f7c', RED = '#dd5a43';

/** 波頭がとがった水面。白い泡が縁を走り、下に水の筋が入る */
function sea(g: Ctx, seed: number, h: (x: number) => number, amp: number, wave: number, c: [string, string], phase = 0, foam = 2.2): (x: number) => number {
  const r = rng(seed), top = (x: number): number => { const u = ((x / wave + phase) % 1 + 1) % 1, q = u < 0.62 ? (u / 0.62) ** 1.9 : ((1 - u) / 0.38) ** 1.25; return h(x) + amp * q; };
  band(g, top, vgrad(g, 0, h(0) + amp, [0, c[0]], [1, c[1]]));
  for (let k = 1; k < 5; k++) { g.strokeStyle = alpha(k % 2 ? lighter(c[1], 0.42) : darker(c[0], 0.12), 0.55); g.lineWidth = 0.9; g.beginPath(); for (let x = -152; x <= 152; x += 1) { const y = top(x + k * 2.2) - k * (2.4 + amp * 0.1) - 1.2; if (x === -152) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = FOAM; g.lineWidth = foam; g.beginPath(); for (let x = -152; x <= 152; x += 0.5) { if (x === -152) g.moveTo(x, top(x) - foam * 0.4); else g.lineTo(x, top(x) - foam * 0.4); } g.stroke();
  for (let i = -5; i < 150 / wave + 5; i++) { const x = (i + 0.62 - phase) * wave; if (Math.abs(x) > 150) continue; const y = h(x) + amp; for (let k = 0; k < 10; k++) disc(g, x + range(r, -wave * 0.17, wave * 0.13), y - range(r, 0, amp * 0.36), range(r, 0.7, 1.9) * Math.min(1.4, amp / 7), FOAM); }
  for (let i = 0; i < 130; i++) { const x = range(r, -150, 150); disc(g, x, top(x) - range(r, 1.6, 7), range(r, 0.25, 0.7), alpha(FOAM, 0.85)); }
  return top;
}
/** 大きく巻く波。根もとは水面につながる */
function curl(g: Ctx, x: number, y: number, k: number, d: 1 | -1, c: [string, string]): void {
  g.save(); g.translate(x, y); g.scale(k * d, k);
  const p: V2[] = [[-46, -8], [-34, 6], [-22, 22], [-6, 36], [12, 40], [25, 33], [29, 22], [23, 14], [15, 15.6], [17, 22], [13, 26.4], [4, 24], [-1, 13], [3, 2], [12, -8]];
  blob(g, p, vgrad(g, -6, 40, [0, c[0]], [1, c[1]]));
  inside(g, p, () => { for (let i = 0; i < 6; i++) { g.strokeStyle = alpha(i % 2 ? '#ffffff' : darker(c[0], 0.1), 0.42); g.lineWidth = 1.3; g.beginPath(); g.moveTo(-40 + i * 7, -8); g.bezierCurveTo(-24 + i * 5, 14, -10 + i * 3, 34 - i * 2.4, 14 + i, 36 - i * 2.6); g.stroke(); } });
  g.strokeStyle = FOAM; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-34, 6); g.bezierCurveTo(-20, 28, -4, 41, 12, 39.6); g.bezierCurveTo(26, 38, 32, 26, 24, 15); g.stroke();
  const r = rng(Math.round(x * 7 + 900));
  for (let i = 0; i < 26; i++) { const a = range(r, -0.9, 1.5); disc(g, 14 + Math.cos(a) * range(r, 12, 18), 25 + Math.sin(a) * range(r, 11, 17), range(r, 1.2, 3), FOAM); }
  for (const [a, b, q] of [[24, 9, 2.2], [20, 6, 1.5], [28, 5, 1.2]] as const) disc(g, a, b, q, FOAM);
  g.restore();
}

function whale(g: Ctx): void {
  const r = rng(31);
  const body: V2[] = [[-66, -2], [-60, 26], [-44, 58], [-16, 86], [18, 101], [50, 102], [73, 90], [80, 72], [72, 58], [52, 48], [34, 34], [24, 14], [20, -2]];
  const belly: V2[] = [[82, 74], [73, 57], [52, 47], [34, 33], [24, 13], [21, -6], [-6, -6], [4, 20], [18, 42], [38, 58], [60, 68]];
  // 潮
  for (const [dx, h, w] of [[0, 25, 5], [-9, 21, 4], [9, 22, 4], [-16, 14, 3.2], [16, 15, 3.2]] as const) { g.strokeStyle = '#d9eff4'; g.lineWidth = w; g.beginPath(); g.moveTo(27, 98); g.quadraticCurveTo(27 + dx * 0.3, 98 + h * 1.05, 27 + dx * 1.7, 98 + h); g.stroke(); }
  for (const [x, y, q] of [[27, 123, 5.4], [18, 122, 4.8], [36, 122.5, 4.8], [11, 118, 4], [43.6, 118, 4], [3, 112, 3.2], [52, 113, 3.2]] as const) disc(g, x, y, q, FOAM);
  // 胴
  blob(g, body, vgrad(g, 0, 104, [0, '#24436d'], [0.55, NAVY], [1, '#4674a4']));
  inside(g, body, () => {
    disc(g, 14, 104, 72, alpha('#86b4d4', 0.34), 20, 0.12);
    blob(g, belly, '#f4efe0');
    for (let i = 0; i < 9; i++) { const t = i / 9; g.strokeStyle = alpha('#b9b7ae', 0.95); g.lineWidth = 0.95; g.beginPath(); g.moveTo(80 - t * 22, 71 - t * 4.6); g.bezierCurveTo(54 - t * 17, 50 + t * 6, 24 - t * 13 + 6, 30 + t * 6, 20 - t * 25, -4); g.stroke(); }
    for (let i = 0; i < 64; i++) { const x = range(r, -58, 58), y = range(r, 6, 98); disc(g, x, y, range(r, 0.4, 1.3), alpha('#a9cbe2', 0.6)); }
  });
  // 口・目・ひれ
  g.strokeStyle = '#1c3557'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(80, 74); g.bezierCurveTo(66, 70, 52, 66, 43, 57); g.stroke(); g.beginPath(); g.arc(41.4, 59, 2.6, -1.1, 0.4); g.stroke();
  disc(g, 42.6, 68.6, 4.4, '#dbe8ef'); disc(g, 42.8, 68.5, 3.3, '#1b2438'); disc(g, 41.7, 69.9, 1.2, '#ffffff'); disc(g, 43.9, 67.3, 0.5, alpha('#ffffff', 0.8)); disc(g, 36, 61.4, 3.8, alpha('#f08a78', 0.55), 2.4);
  const fin: V2[] = [[0, 40], [-14, 36], [-32, 18], [-40, 6], [-26, 6], [-8, 16], [8, 32]];
  blob(g, fin, vgrad(g, 6, 40, [0, '#3f6a9a'], [1, '#274871'])); inside(g, fin, () => { for (let i = 0; i < 4; i++) line(g, [[-2 - i * 2, 38 - i * 3], [-34 + i * 5, 6]], alpha('#9cc1dc', 0.5), 0.8); });
}
function lighthouse(g: Ctx, x: number, y: number, h: number): void {
  const w = h * 0.24;
  const side = (t: number): number => (w / 2) * (1 - 0.32 * t);
  for (let i = 0; i < 6; i++) poly(g, [[x - side(i / 6), y + (h * 0.72 * i) / 6], [x + side(i / 6), y + (h * 0.72 * i) / 6], [x + side((i + 1) / 6), y + (h * 0.72 * (i + 1)) / 6], [x - side((i + 1) / 6), y + (h * 0.72 * (i + 1)) / 6]], i % 2 ? RED : '#fffaf0');
  poly(g, [[x + side(0) * 0.4, y], [x + side(0), y], [x + side(1), y + h * 0.72], [x + side(1) * 0.4, y + h * 0.72]], alpha('#3a4a6a', 0.16));
  rect(g, x - w * 0.46, y + h * 0.72, w * 0.92, h * 0.035, '#3d4c66', 0.5); rect(g, x - w * 0.26, y + h * 0.755, w * 0.52, h * 0.12, '#ffe08a'); for (const s of [-1, 0, 1]) line(g, [[x + s * w * 0.26, y + h * 0.755], [x + s * w * 0.26, y + h * 0.875]], '#3d4c66', 0.8);
  poly(g, [[x - w * 0.36, y + h * 0.87], [x + w * 0.36, y + h * 0.87], [x, y + h]], RED); disc(g, x, y + h, 1.2, '#3d4c66');
  rect(g, x - 2, y, 4, h * 0.1, '#5a4a4a', 1.6);
}
function gull(g: Ctx, x: number, y: number, k: number, d: 1 | -1): void {
  g.save(); g.translate(x, y); g.scale(k * d, k);
  blob(g, [[0, 0], [-7, 7], [-17, 8], [-10, 3.4], [-3, -2.4]], '#ffffff'); blob(g, [[1, 0], [7, 8.4], [17, 10.4], [12, 4.4], [4, -2]], '#eef2f3');
  poly(g, [[-17, 8], [-12, 7.8], [-12.4, 5]], '#5b6675'); poly(g, [[17, 10.4], [12.4, 9.8], [13.6, 6.4]], '#5b6675');
  blob(g, [[-6, -2.6], [0, 0.8], [6, 0.4], [8.6, -1.2], [5, -3.4], [-2, -3.8]], '#ffffff'); poly(g, [[8.2, -0.8], [11.6, -1.8], [8.2, -2.4]], '#efaa3c'); disc(g, 6.6, -0.8, 0.5, '#2c2c3a');
  g.restore();
}
function boat(g: Ctx, x: number, y: number, k: number): void {
  g.save(); g.translate(x, y); g.scale(k, k); g.rotate(0.06);
  rect(g, -1.1, 8, 2.2, 52, '#8a6242', 1);
  g.save(); g.beginPath(); g.moveTo(2.4, 15); g.lineTo(2.4, 57); g.quadraticCurveTo(21, 42, 25, 15); g.closePath(); g.clip();
  rect(g, 0, 10, 30, 50, '#fffaf0'); for (let i = 0; i < 4; i++) rect(g, 0, 17 + i * 11, 30, 5.4, RED); rect(g, 2, 10, 4, 50, alpha('#5a6a86', 0.14)); g.restore();
  g.fillStyle = '#ffe7ae'; g.beginPath(); g.moveTo(-2.4, 17); g.lineTo(-2.4, 52); g.quadraticCurveTo(-15, 36, -18, 17); g.closePath(); g.fill();
  poly(g, [[0, 60], [0, 66], [-10, 63]], '#3f8f9a');
  g.save(); g.translate(0, 9); person(g, { x: -12, h: 25, top: '#f2b441', bottom: '#3a5a86', hair: '#4a3030', hairStyle: 'cap', capColor: RED, face: 1, hands: [[-7, 13], [9, 22]] }); g.restore();
  g.save(); g.translate(13.4, 10); disc(g, 0, 7, 3.6, '#c98f5a', 5.6); disc(g, 0.8, 14.4, 4.2, '#d9a26c'); for (const s of [-1, 1]) disc(g, 0.8 + s * 3.7, 14.8, 1.5, '#8a5a38', 2.8, s * 0.3); disc(g, 2.6, 13.4, 2, '#f6e2c2', 1.5); disc(g, 3.6, 14.2, 0.7, '#2c2230'); disc(g, 0.2, 15.6, 0.55, '#2c2230'); g.restore();
  g.beginPath(); g.moveTo(-30, 14); g.quadraticCurveTo(0, 8, 32, 17); g.quadraticCurveTo(27, 0, 14, -8); g.lineTo(-15, -8); g.quadraticCurveTo(-26, 0, -30, 14); g.fillStyle = hgrad(g, -30, 32, [0, '#a8744a'], [1, '#c4905c']); g.fill();
  g.strokeStyle = '#fff3da'; g.lineWidth = 2; g.beginPath(); g.moveTo(-29.6, 13); g.quadraticCurveTo(0, 7, 31.4, 16); g.stroke();
  for (const q of [0.4, 0.72]) { g.strokeStyle = alpha('#6a4428', 0.6); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-28 + q * 9, 13 - q * 16); g.quadraticCurveTo(0, 8 - q * 17, 30 - q * 9, 15 - q * 16); g.stroke(); }
  g.restore();
}
function dolphin(g: Ctx, x: number, y: number, k: number, d: 1 | -1): void {
  g.save(); g.translate(x, y); g.scale(k * d, k);
  const p: V2[] = [[-20, -6], [-14, 10], [-2, 22], [12, 24], [22, 17], [30, 10], [27, 7.6], [20, 9], [12, 8], [4, 0], [0, -8]];
  blob(g, p, vgrad(g, -6, 24, [0, '#5b93b4'], [1, '#7fb4cd'])); inside(g, p, () => blob(g, [[30, 9], [20, 9.4], [12, 9], [3, 0], [-2, -8], [6, -8], [16, 2], [30, 4]], '#f2f4ec'));
  blob(g, [[-3, 20], [-9, 28], [-10, 21], [-9, 15]], '#5b93b4'); blob(g, [[8, 9], [2, 1], [4, 0], [13, 7]], '#4b83a6');
  disc(g, 18.4, 15.6, 1.1, '#1b2438'); line(g, [[29.4, 9.4], [22, 11.4]], '#3f6f8e', 0.6);
  g.restore();
}

export const whaleArt: SampleArt = {
  id: 'whale', title: 'くじらと ちいさな ふね', coverColor: '#2b6b7f', light: 'morning',
  layers: [
    {
      name: '手前の 大波', foot: 0,
      draw(g) {
        const c: [string, string] = ['#1f6f94', '#4aa9c2'];
        curl(g, -112, 7, 1.02, 1, c); curl(g, 114, 6, 0.96, -1, c);
        sea(g, 41, (x) => 8 + 4 * (x / 150) ** 2, 6.4, 43, ['#1a628a', '#46a4bf'], 0.2, 2.4);
        sea(g, 42, () => 2.4, 4.6, 31, ['#15547a', '#3590b0'], 0.55, 1.7);
      },
    },
    {
      name: 'ふねと イルカ', foot: 26, lamps: [{ x: -58, y: 40, power: 0.7 }],
      draw(g) {
        const c: [string, string] = ['#2580a3', '#5cb7ca'];
        dolphin(g, 86, 13, 1.2, -1); dolphin(g, 120, 9, 0.9, -1);
        boat(g, -68, 17, 1.14);
        sea(g, 43, (x) => 10 + 2 * (x / 150) ** 2, 7, 50, c, 0.1, 2.3);
        sea(g, 44, () => 3.6, 5, 36, ['#1c6d92', '#3f9dba'], 0.7, 1.7);
      },
    },
    {
      name: 'くじら', foot: 50, lamps: [{ x: 6, y: 62, color: '#bfe6ff', power: 0.8 }, { x: -30, y: 34, color: '#bfe6ff', power: 0.6 }],
      draw(g) {
        g.save(); g.translate(2, 9); whale(g); g.restore();
        const r = rng(35);
        for (const [x, q] of [[-66, 7], [-56, 9], [-45, 6], [22, 8], [33, 6.4], [13, 6], [-74, 5], [42, 4.6]] as const) { disc(g, x, 15 + q * 0.4, q, FOAM); for (let i = 0; i < 7; i++) { const a = range(r, 0.2, 2.9), e = range(r, q, q * 2.1); disc(g, x + Math.cos(a) * e, 15 + Math.sin(a) * e, range(r, 0.8, 2), FOAM); } }
        sea(g, 45, (x) => 11 + 3 * (x / 150) ** 2, 6.4, 46, ['#2f8fb0', '#74c6d2'], 0.4, 2.2);
        sea(g, 46, () => 4.4, 4.6, 33, ['#257fa2', '#52aec4'], 0.05, 1.6);
      },
    },
    {
      name: '灯台の 島', foot: 72, lamps: [{ x: -92, y: 64, color: '#ffd98a', power: 1.2 }],
      draw(g) {
        const r = rng(47);
        blob(g, [[-138, -2], [-132, 13], [-116, 20], [-98, 25], [-78, 22], [-62, 12], [-52, -2]], vgrad(g, 0, 26, [0, '#b7a184'], [1, '#d9c6a2']));
        lighthouse(g, -92, 21, 60);
        foliage(g, r, [...puffs(r, -116, 22, 17, 9, 9, [4.4, 6.6]), ...puffs(r, -70, 19, 13, 7, 8, [3.8, 5.6])], ['#3c7a58', '#5c9c66', '#8cc07c', '#cfe3a0'], 0.8, 1);
        blob(g, [[62, -2], [72, 14], [88, 24], [104, 19], [122, 28], [142, 17], [152, -2]], vgrad(g, 0, 28, [0, '#7fb2a4'], [1, '#9cc8b0']));
        for (const [x, y, k] of [[30, 15, 0.62]] as const) { rect(g, x - 0.6, y, 1.2, 24 * k * 1.4, '#7a5a44'); poly(g, [[x + 1, y + 6], [x + 1, y + 33 * k * 1.2], [x + 13, y + 7]], '#ffffff'); poly(g, [[x - 1, y + 6], [x - 1, y + 28 * k * 1.2], [x - 9, y + 7]], '#ffe7ae'); poly(g, [[x - 11, y + 4.6], [x + 14, y + 4.6], [x + 10, y - 2], [x - 8, y - 2]], '#8a5a3c'); }
        sea(g, 48, (x) => 10 + 1.2 * Math.sin(x * 0.03), 3.6, 34, ['#4aa6bd', '#8fd2d6'], 0.3, 1.5);
        sea(g, 49, () => 4.6, 3, 26, ['#3b97b3', '#6cc0cc'], 0.8, 1.2);
      },
    },
    {
      name: '入道雲の 空', foot: 86, lamps: [{ x: 104, y: 104, color: '#ffdf9a', power: 1 }],
      draw(g) {
        rect(g, -152, -4, 304, 145, vgrad(g, 0, 139, [0, '#e4f3ec'], [0.3, '#bfe5ea'], [0.7, '#83c9e3'], [1, '#56abd6']));
        disc(g, 104, 104, 80, rgrad(g, 104, 104, 80, [0, 'rgba(255,246,206,0.95)'], [0.3, 'rgba(255,240,190,0.5)'], [1, 'rgba(255,240,190,0)']));
        disc(g, 104, 104, 15, rgrad(g, 100, 108, 24, [0, '#fff6cf'], [1, '#ffd35c']));
        const r = rng(50);
        const cumulus = (x: number, w: number, h: number): void => {
          const ps = [...puffs(r, x, h * 0.3, w * 0.5, h * 0.3, 18, [w * 0.09, w * 0.15]), ...puffs(r, x - w * 0.06, h * 0.62, w * 0.3, h * 0.36, 13, [w * 0.08, w * 0.14])];
          const path = (): void => { g.beginPath(); for (const p of ps) { g.moveTo(p.x + p.r, p.y); g.arc(p.x, p.y, p.r, 0, 7); } g.roundRect(x - w * 0.56, -30, w * 1.12, 30 + h * 0.3, h * 0.15); };
          path(); g.fillStyle = '#ffffff'; g.fill();
          clipped(g, path, () => { for (const p of [...ps].sort((a, b) => b.y - a.y)) { disc(g, p.x + p.r * 0.1, p.y - p.r * 0.3, p.r * 0.96, alpha('#b9dbe8', 0.34)); disc(g, p.x - p.r * 0.12, p.y + p.r * 0.14, p.r * 0.8, alpha('#ffffff', 0.7)); } rect(g, x - w, -4, w * 2, h * 0.36, vgrad(g, -4, h * 0.36, [0, alpha('#a9d3e2', 0.9)], [1, alpha('#d9eef2', 0)])); });
        };
        cumulus(-96, 96, 92); cumulus(82, 104, 62); cumulus(-10, 70, 40);
        cloud(g, -20, 122, 44, '#ffffff', '#c9e4ee', 5); cloud(g, 44, 128, 30, '#ffffff', '#c9e4ee', 8);
        gull(g, -50, 112, 0.9, 1); gull(g, -28, 100, 0.66, 1); gull(g, 74, 84, 0.72, -1); gull(g, -128, 118, 0.6, 1);
      },
    },
  ],
  ground(g) {
    const r = rng(51), W = 210, H = 270;
    rect(g, -W, 0, 2 * W, H, vgrad(g, 0, H, [0, '#2e86a8'], [0.45, '#4aa7bf'], [1, '#8fd0d6']));
    for (let i = 0; i < 80; i++) disc(g, range(r, -W, W), range(r, 0, H), range(r, 18, 60), alpha(pick(r, ['#1f7298', '#6cc2cf', '#3a96b4', '#9fdadb']), 0.2), range(r, 4, 11));
    for (let i = 0; i < 520; i++) { const x = range(r, -W, W), y = range(r, 0, H), w = range(r, 5, 17) * (1 - (y / H) * 0.4); g.strokeStyle = alpha(i % 3 ? '#e9f8f6' : '#1b678d', range(r, 0.3, 0.75)); g.lineWidth = range(r, 0.4, 1.1); g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.5, y + 1.9, x, y); g.quadraticCurveTo(x + w * 0.5, y - 1.7, x + w, y); g.stroke(); }
    for (let i = 0; i < 26; i++) { const x = range(r, -W, W), y = range(r, 44, H); for (let k = 0; k < 9; k++) disc(g, x + range(r, -9, 9), y + range(r, -2, 2), range(r, 0.5, 1.7), alpha(FOAM, 0.8), 0.7); }
    // 泳ぐ魚の影
    for (const [x, y, k, d] of [[110, 24, 1, 1], [128, 34, 0.8, 1], [96, 36, 0.7, 1], [146, 20, 0.7, 1]] as const) { blob(g, (d > 0 ? (p: V2[]) => p : flip)([[x - 8 * k, y], [x, y + 2.8 * k], [x + 8 * k, y], [x, y - 2.8 * k]]), '#f3b04b'); poly(g, [[x - 7 * k, y], [x - 12 * k, y + 3.4 * k], [x - 11 * k, y - 3.4 * k]], '#e8903a'); disc(g, x + 4.6 * k, y + 0.7 * k, 0.7 * k, '#2c2230'); line(g, [[x + 0.6 * k, y + 2.3 * k], [x + 0.6 * k, y - 2.3 * k]], '#fff6e4', 1.1 * k); }
    text(g, 'せかいで いちばん', -96, 34, { size: 9.4, color: '#ffffff', font: MARU, weight: 700, track: 0.05, outline: ['#23789b', 0.9] });
    text(g, 'おおきな ともだちに であいました。', -96, 20, { size: 7.8, color: '#ffffff', font: MARU, weight: 700, track: 0.02, outline: ['#23789b', 0.9] });
  },
};
