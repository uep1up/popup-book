/** 印刷する紙1枚ぶんの Canvas。描画座標はパネル局所座標そのもの（mm、上が +y）。文字だけ brush.text で反転を戻す。 */
export type Ctx = CanvasRenderingContext2D;
export type Rect = [number, number, number, number];

export interface Sheet {
  id: string;
  /** パネル局所座標（y 上向き）で覆う範囲 [x0, y0, x1, y1] */
  rect: Rect;
  ppmm: number;
  canvas: HTMLCanvasElement;
  ctx: Ctx;
}

export const PAPER = '#faf7f0';

export function newCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function createSheet(id: string, rect: Rect, ppmm = 7): Sheet {
  const canvas = newCanvas((rect[2] - rect[0]) * ppmm, (rect[3] - rect[1]) * ppmm);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.setTransform(ppmm, 0, 0, -ppmm, -rect[0] * ppmm, rect[3] * ppmm);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return { id, rect, ppmm, canvas, ctx };
}

/** アルファの外側を紙の白で埋めた印刷面を作る（白フチはここで現れる） */
export function onPaper(sheet: Sheet, paper = PAPER): HTMLCanvasElement {
  const c = newCanvas(sheet.canvas.width, sheet.canvas.height);
  const g = c.getContext('2d')!;
  g.fillStyle = paper;
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(sheet.canvas, 0, 0);
  return c;
}
