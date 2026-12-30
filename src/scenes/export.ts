/** PopUpScene + 絵 → scene.json と画像ファイル。Web の読み込みと Blender の入力は、どちらもこの出力。 */
import type { BuiltScene } from './builder.ts';

export interface ExportFile {
  /** scene.json から見た相対パス */
  path: string;
  data: Uint8Array;
}

const toWebp = (c: HTMLCanvasElement, quality: number): Promise<Uint8Array> =>
  new Promise((ok, ng) => c.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : ng(new Error('WebP に変換できませんでした'))), 'image/webp', quality));

export async function exportScene(built: BuiltScene, quality = 0.88): Promise<ExportFile[]> {
  const files: ExportFile[] = [{ path: 'scene.json', data: new TextEncoder().encode(JSON.stringify(built.scene)) }];
  const done = new Set<string>();
  for (const [id, canvas] of built.canvases) {
    const path = built.scene.textures[id]!.src;
    if (done.has(path)) continue;
    done.add(path);
    files.push({ path, data: await toWebp(canvas, quality) });
  }
  return files;
}
