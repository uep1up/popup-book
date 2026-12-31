/** 重い計算（奥行き推定・層分け）を画面と別のスレッドで行う。 */
import { type Plane, plane } from './imageOps.ts';
import { pseudoDepth } from './pseudo.ts';
import { splitLayers } from './split.ts';

export const MODEL = 'onnx-community/depth-anything-v2-small';

export type Request =
  | { id: number; type: 'warm' }
  | { id: number; type: 'depth'; rgba: Uint8ClampedArray; w: number; h: number; ai: boolean }
  | { id: number; type: 'split'; rgba: Uint8ClampedArray; w: number; h: number; layers: number };
export type Reply =
  | { id: number; type: 'warm'; ok: boolean }
  | { id: number; type: 'progress'; text: string; ratio: number }
  | { id: number; type: 'depth'; how: 'webgpu' | 'wasm' | 'pseudo'; why?: string; preview: Uint8ClampedArray; w: number; h: number }
  | { id: number; type: 'split'; layers: { rgba: Uint8ClampedArray<ArrayBuffer>; foot: number; share: number }[]; floor: Uint8ClampedArray; ground: boolean }
  | { id: number; type: 'error'; text: string };

const say = (r: Reply, move: Transferable[] = []): void => (self as unknown as Worker).postMessage(r, move);
let depth: Plane | null = null;

type Estimator = (image: unknown) => Promise<{ predicted_depth: { data: Float32Array; dims: number[] } }>;
let ready: Promise<{ run: Estimator; device: 'webgpu' | 'wasm'; RawImage: new (d: Uint8ClampedArray, w: number, h: number, c: number) => { rgb(): unknown } }> | null = null;

const watching = new Set<number>();
let latestProgress: { text: string; ratio: number } | null = null;

async function loadModel(id?: number): Promise<Awaited<NonNullable<typeof ready>>> {
  if (id !== undefined) {
    watching.add(id);
    if (ready !== null && latestProgress !== null) say({ id, type: 'progress', ...latestProgress });
  }
  ready ??= (async () => {
    const { pipeline, RawImage } = await import('@huggingface/transformers');
    const size = new Map<string, [number, number]>();
    const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }): void => {
      if (p.status !== 'progress' || !p.file || !p.total) return;
      size.set(p.file, [p.loaded ?? 0, p.total]);
      const [a, b] = [...size.values()].reduce(([x, y], [l, t]) => [x + l, y + t], [0, 0]);
      latestProgress = { text: `奥行きを読み取る AI を準備しています（${(a / 1e6).toFixed(0)} / ${(b / 1e6).toFixed(0)} MB・初回だけ）`, ratio: a / b };
      for (const target of watching) say({ id: target, type: 'progress', ...latestProgress });
    };
    const adapter = await (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu?.requestAdapter().catch(() => null);
    const plans = [...(adapter ? [{ device: 'webgpu', dtype: adapter.features.has('shader-f16') ? 'fp16' : 'fp32' }] : []), { device: 'wasm', dtype: 'q8' }] as const;
    let last: unknown;
    for (const o of plans) {
      try {
        const run = (await pipeline('depth-estimation', MODEL, { ...o, progress_callback } as never)) as unknown as Estimator;
        latestProgress = null;
        return { run, device: o.device as 'webgpu' | 'wasm', RawImage: RawImage as never };
      } catch (e) { last = e; console.warn(`${o.device} では動かせませんでした:`, e); }
    }
    latestProgress = null;
    throw last;
  })();
  ready.catch(() => { ready = null; latestProgress = null; });
  try {
    return await ready;
  } finally {
    if (id !== undefined) watching.delete(id);
  }
}

self.onmessage = async (e: MessageEvent<Request>): Promise<void> => {
  const q = e.data;
  try {
    if (q.type === 'warm') {
      const ok = await loadModel().then(() => true, () => false);
      say({ id: q.id, type: 'warm', ok });
      return;
    }
    if (q.type === 'depth') {
      let how: 'webgpu' | 'wasm' | 'pseudo' = 'pseudo', why: string | undefined;
      depth = null;
      if (q.ai) {
        try {
          const m = await loadModel(q.id);
          say({ id: q.id, type: 'progress', text: '写真の奥行きを読み取っています', ratio: 1 });
          const { predicted_depth: p } = await m.run(new m.RawImage(q.rgba, q.w, q.h, 4).rgb()), [h, w] = p.dims.slice(-2) as [number, number];
          depth = plane(w, h, Float32Array.from(p.data));
          how = m.device;
        } catch (err) { why = err instanceof Error ? err.message : String(err); console.warn('奥行き推定に失敗したので、色と位置から推定します:', err); }
      }
      depth ??= pseudoDepth(q.rgba, q.w, q.h);
      // 透明な所（切り抜き済みのイラスト）は、いちばん奥とみなす
      const lo = depth.data.reduce((a, b) => Math.min(a, b), Infinity), hi = depth.data.reduce((a, b) => Math.max(a, b), -Infinity);
      const preview = new Uint8ClampedArray(depth.w * depth.h * 4);
      for (let i = 0; i < depth.data.length; i++) {
        const x = Math.min(q.w - 1, Math.floor((((i % depth.w) + 0.5) / depth.w) * q.w)), y = Math.min(q.h - 1, Math.floor(((Math.floor(i / depth.w) + 0.5) / depth.h) * q.h));
        if (q.rgba[(y * q.w + x) * 4 + 3]! < 128) depth.data[i] = lo - (hi - lo) * 0.08;
        preview.fill(((depth.data[i]! - lo) / (hi - lo || 1)) * 255, i * 4, i * 4 + 3);
        preview[i * 4 + 3] = 255;
      }
      say({ id: q.id, type: 'depth', how, ...(why ? { why } : {}), preview, w: depth.w, h: depth.h }, [preview.buffer]);
    } else {
      if (!depth) throw new Error('先に奥行きを求めてください');
      const r = splitLayers({ rgba: q.rgba, w: q.w, h: q.h, depth, layers: q.layers });
      say({ id: q.id, type: 'split', layers: r.layers.map(({ rgba, foot, share }) => ({ rgba, foot, share })), floor: r.floor, ground: r.ground }, [...r.layers.map((l) => l.rgba.buffer), r.floor.buffer as ArrayBuffer]);
    }
  } catch (err) {
    say({ id: q.id, type: 'error', text: err instanceof Error ? err.message : String(err) });
  }
};
