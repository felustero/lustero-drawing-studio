import { makeCanvas } from './engine.js';

export function captureSelection(layer, path) {
  const { width, height } = layer.canvas;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clip(path, 'evenodd');
  ctx.drawImage(layer.canvas, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
  }
  if (right <= left || bottom <= top) { canvas.width = canvas.height = 1; return null; }
  const source = makeCanvas(right - left, bottom - top);
  source.getContext('2d').drawImage(canvas, left, top, source.width, source.height, 0, 0, source.width, source.height);
  canvas.width = canvas.height = 1;
  const model = { x: (left + right) / 2, y: (top + bottom) / 2, rx: source.width / 2, ry: source.height / 2,
    sx: 1, sy: 1, angle: 0, kind: 'rect', closed: true };
  return { layer, source, path, model, proportional: true };
}

export function placeSelection(ctx, draft) {
  const { x, y, rx, ry, angle, sx, sy } = draft.model;
  ctx.save();
  ctx.clip(draft.path, 'evenodd');
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(sx, sy);
  ctx.drawImage(draft.source, -rx, -ry, rx * 2, ry * 2);
  ctx.restore();
}
