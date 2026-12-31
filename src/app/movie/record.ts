/** 台本を1コマずつ焼いて、MP4 / WebM / 連番PNG(zip) にする。実時間では撮らないので、コマ落ちしない。 */
import { Zip, ZipPassThrough } from 'fflate';
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat, canEncodeVideo } from 'mediabunny';
import type { BookView } from '../../view/bookView.ts';
import type { Viewport } from '../viewport.ts';
import type { Script } from './path.ts';
import { reelFor } from './timeline.ts';

export type MovieFormat = 'mp4' | 'webm' | 'png';
export interface RecordOptions {
  width: number;
  height: number;
  fps: number;
  samples: number;
  format: MovieFormat;
  /** 一部だけ書き出す [s] */
  from?: number;
  to?: number;
  /** 台本。省略すると撮影モードのもの */
  script?: Script;
}
export interface Recorded { name: string; type: string; data: Uint8Array<ArrayBuffer> }

const png = (c: HTMLCanvasElement): Promise<Uint8Array> =>
  new Promise((ok, ng) => c.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : ng(new Error('PNG に変換できませんでした'))), 'image/png'));

/** 時刻 t の1コマを描く。シャッターは 180°（1コマの半分の時間）ぶん開ける */
export async function renderFrame(vp: Viewport, view: BookView, t: number, fps: number, samples: number, frame: number, script: Script = reelFor(view).at): Promise<void> {
  await vp.bake(view, samples, frame, (sub) => {
    const m = script(t + (0.5 * sub) / fps);
    vp.pose(view, m.view, m.lights);
    return m.pose;
  });
}

export async function recordMovie(vp: Viewport, view: BookView, o: RecordOptions, onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<Recorded | null> {
  const from = Math.round((o.from ?? 0) * o.fps), total = Math.round((o.to ?? reelFor(view).seconds) * o.fps) - from;
  const base = `popup-book_${o.width}x${o.height}_${o.fps}fps`;
  vp.setFixedSize({ w: o.width, h: o.height });
  try {
    if (o.format === 'png') {
      const chunks: Uint8Array[] = [];
      let fail: Error | null = null;
      const zip = new Zip((e, d) => { if (e) fail = e; else chunks.push(d); });
      for (let i = 0; i < total; i++) {
        if (signal.aborted) return null;
        await renderFrame(vp, view, (from + i) / o.fps, o.fps, o.samples, i, o.script);
        const f = new ZipPassThrough(`frame_${String(i + 1).padStart(4, '0')}.png`); // PNG は圧縮済みなのでそのまま詰める
        zip.add(f);
        f.push(await png(vp.canvas), true);
        if (fail) throw fail;
        onProgress(i + 1, total);
      }
      zip.end();
      return { name: `${base}.zip`, type: 'application/zip', data: new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer()) };
    }
    const codec = o.format === 'mp4' ? 'avc' : 'vp9';
    const bitrate = Math.round(o.width * o.height * o.fps * 0.24);
    if (!(await canEncodeVideo(codec, { width: o.width, height: o.height, bitrate }))) throw new Error(`このブラウザは ${o.format.toUpperCase()}（${codec}）の書き出しに対応していません。連番PNGをお試しください`);
    const output = new Output({ format: o.format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target: new BufferTarget() });
    const src = new CanvasSource(vp.canvas, { codec, bitrate, keyFrameInterval: 2 });
    output.addVideoTrack(src, { frameRate: o.fps });
    await output.start();
    for (let i = 0; i < total; i++) {
      if (signal.aborted) { await output.cancel(); return null; }
      await renderFrame(vp, view, (from + i) / o.fps, o.fps, o.samples, i, o.script);
      await src.add(i / o.fps, 1 / o.fps);
      onProgress(i + 1, total);
    }
    await output.finalize();
    return { name: `${base}.${o.format}`, type: o.format === 'mp4' ? 'video/mp4' : 'video/webm', data: new Uint8Array(output.target.buffer!) };
  } finally {
    vp.setFixedSize(null);
  }
}
