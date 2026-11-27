import { makeCanvas } from './engine.js';
import { rgba } from './colors.js';

export function mutateRaster(layer, history, bounds, paint) {
  const x = Math.max(0, Math.floor(bounds.x));
  const y = Math.max(0, Math.floor(bounds.y));
  const width = Math.min(layer.canvas.width, Math.ceil(bounds.right)) - x;
  const height = Math.min(layer.canvas.height, Math.ceil(bounds.bottom)) - y;
  if (width <= 0 || height <= 0) return false;
  const before = layer.ctx.getImageData(x, y, width, height);
  if (paint(layer.ctx) === false) return false;
  const after = layer.ctx.getImageData(x, y, width, height);
  const restore = (pixels) => { layer.ctx.putImageData(pixels, x, y); layer.bitmap = null; };
  history.push({ undo: () => restore(before), redo: () => restore(after), bytes: before.data.byteLength + after.data.byteLength });
  layer.bitmap = null;
  return true;
}

export const full = (layer) => ({ x: 0, y: 0, right: layer.canvas.width, bottom: layer.canvas.height });

function sampleRegion(sample, point, tolerance, matchAll, gap = 0) {
  const width = sample.canvas.width;
  const height = sample.canvas.height;
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const { data } = sample.getImageData(0, 0, width, height);
  const seed = y * width + x;
  const reference = data.slice(seed * 4, seed * 4 + 4);
  const matches = (index) => {
    const offset = index * 4;
    let max = Math.abs(data[offset + 3] - reference[3]);
    if (!data[offset + 3] && !reference[3]) return true;
    for (let channel = 0; channel < 3; channel++) max = Math.max(max, Math.abs(data[offset + channel] - reference[channel]));
    return max <= tolerance;
  };
  const bridges = !matchAll && gap ? bridgeSlits(width, height, matches, gap) : null;
  const painted = scan(width, height, seed, bridges ? (index) => !bridges[index] && matches(index) : matches, matchAll);
  return { width, height, ...painted };
}

function bridgeSlits(width, height, matches, gap) {
  const walls = new Uint8Array(width * height);
  for (let i = 0; i < walls.length; i++) walls[i] = Number(!matches(i));
  const result = new Uint8Array(walls.length);
  function bridge(outer, inner, step, stride) {
    for (let line = 0; line < outer; line++) {
      let previous = -gap - 2;
      for (let position = 0; position < inner; position++) {
        if (!walls[line * stride + position * step]) continue;
        if (position - previous <= gap + 1) {
          for (let index = previous + 1; index < position; index++) result[line * stride + index * step] = 1;
        }
        previous = position;
      }
    }
  }
  bridge(height, width, 1, width);
  bridge(width, height, width, 1);
  return result;
}

export function regionPath(sample, point, tolerance, matchAll) {
  const region = sampleRegion(sample, point, tolerance, matchAll);
  if (!region?.count) return '';
  const { width, height, visited } = region;
  let active = new Map();
  const rectangles = [];
  for (let y = 0; y < height; y++) {
    const next = new Map();
    let x = 0;
    while (x < width) {
      if (visited[y * width + x] !== 1) { x++; continue; }
      const begin = x;
      while (x < width && visited[y * width + x] === 1) x++;
      const key = begin * (width + 1) + x;
      const run = active.get(key) ?? [begin, y, x, y];
      run[3] = y + 1;
      active.delete(key);
      next.set(key, run);
    }
    rectangles.push(...active.values());
    if (rectangles.length > 18000) throw new Error('A seleção por cor é muito fragmentada. Ajuste a tolerância.');
    active = next;
  }
  rectangles.push(...active.values());
  return rectangles.map(([left, top, right, bottom]) => `M${left} ${top}H${right}V${bottom}H${left}Z`).join(' ');
}

export function flood(layer, sample, point, color, tolerance, matchAll = false, clip = null, gap = 0) {
  const painted = sampleRegion(sample, point, tolerance, matchAll, gap);
  if (!painted?.count) return false;
  const { width, height } = painted;
  const mask = makeCanvas(width, height);
  const ctx = mask.getContext('2d');
  const image = ctx.createImageData(width, height);
  const components = rgba(color);
  for (let index = 0; index < painted.visited.length; index++) {
    if (painted.visited[index] === 1) image.data.set(components, index * 4);
  }
  ctx.putImageData(image, 0, 0);
  layer.ctx.save();
  if (layer.alphaLock) layer.ctx.globalCompositeOperation = 'source-atop';
  if (clip) layer.ctx.clip(clip, 'evenodd');
  layer.ctx.drawImage(mask, 0, 0);
  layer.ctx.restore();
  mask.width = mask.height = 1;
  return true;
}

function scan(width, height, seed, matches, matchAll) {
  const size = width * height;
  const visited = new Uint8Array(size);
  let count = 0;
  if (matchAll) {
    for (let i = 0; i < size; i++) if (matches(i)) { visited[i] = 1; count++; }
  } else {
    const queue = new Int32Array(size);
    let offset = 0;
    let length = 1;
    queue[0] = seed;
    visited[seed] = 1;
    function add(index) {
      if (visited[index]) return;
      if (!matches(index)) { visited[index] = 2; return; }
      visited[index] = 1;
      queue[length++] = index;
    }
    while (offset < length) {
      const index = queue[offset++];
      const x = index % width;
      if (x > 0) add(index - 1);
      if (x < width - 1) add(index + 1);
      if (index >= width) add(index - width);
      if (index < size - width) add(index + width);
    }
    count = length;
  }
  return { count, visited };
}
