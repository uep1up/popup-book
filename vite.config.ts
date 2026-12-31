import { defineConfig, type Plugin } from 'vite';

/** Cloudflare Workers Static Assets の 25MiB 上限に引っかかる ORT の巨大 WASM を除外（実行時は jsDelivr CDN から取得） */
const dropOrtWasm = (): Plugin => ({
  name: 'drop-ort-wasm',
  generateBundle(_, bundle) {
    for (const k of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(k)) delete bundle[k];
  },
});

export default defineConfig({
  base: './',
  server: { port: 5178, strictPort: true },
  // public/assets（絵や環境光）と混ざらないように分ける。キャッシュの扱いが違う（public/_headers）
  build: { target: 'es2023', assetsDir: 'app', chunkSizeWarningLimit: 2000 },
  worker: { plugins: () => [dropOrtWasm()] },
  // onnxruntime-web は自前で wasm を取りに行くので事前バンドルから外す
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
});
