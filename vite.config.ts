import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5178, strictPort: true },
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
  // onnxruntime-web は自前で wasm を取りに行くので事前バンドルから外す
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
});
