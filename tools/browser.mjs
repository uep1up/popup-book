/**
 * GPU 付きヘッドレス Chrome の起動（書き出し・スクリーンショット用）。
 * 開発サーバーが動いていなければ、このプロセスの中で立ち上げる。
 */
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

export const ROOT = join(import.meta.dirname, '..');
export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const BASE = process.env.POPUP_URL ?? 'http://localhost:5178/';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureServer() {
  if (await fetch(BASE, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)) return null;
  if (process.env.POPUP_URL) throw new Error(`${BASE} に接続できません`);
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error' });
  await server.listen();
  return server;
}

/** @param {{ width?: number, height?: number, query?: string, quiet?: boolean, profile?: string }} o  profile: 次回も使うキャッシュの置き場（AI モデルなど） */
export async function openPage({ width = 1280, height = 720, query = '', quiet = false, profile = process.env.POPUP_PROFILE } = {}) {
  const server = await ensureServer();
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
    ...(profile ? { userDataDir: profile } : {}),
    defaultViewport: { width, height, deviceScaleFactor: 1 },
    protocolTimeout: 1_800_000,
  });
  const page = await browser.newPage();
  page.on('console', (m) => { if ((!quiet || m.type() === 'error') && !m.location().url?.endsWith('/favicon.ico')) console.log(`[${m.type()}]`, m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  // 書き出しの途中でソースを編集しても、開発サーバーにページを再読み込みさせない
  await page.evaluateOnNewDocument(() => {
    window.WebSocket = new Proxy(window.WebSocket, { construct: (T, [url, kind]) => (String(kind).startsWith('vite') ? Object.assign(new EventTarget(), { send() {}, close() {} }) : new T(url, kind)) });
  });
  await page.goto(BASE + query, { waitUntil: 'load' });
  /** 後片付け。Chrome の終了待ちが長引くことがあるので、上限を設ける */
  const close = async () => { await Promise.race([browser.close(), sleep(3000)]); browser.process()?.kill('SIGKILL'); await server?.close(); };
  return { browser, page, close };
}
