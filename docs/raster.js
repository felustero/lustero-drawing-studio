import { makeCanvas } from './engine.js';
import { rgba } from './colors.js';

export function mutateRaster(layer, history, bounds, paint, label) {
  const x = Math.max(0, Math.floor(bounds.x));
  const y = Math.max(0, Math.floor(bounds.y));
  const width = Math.min(layer.canvas.width, Math.ceil(bounds.right)) - x;
  const height = Math.min(layer.canvas.height, Math.ceil(bounds.bottom)) - y;
  if (width <= 0 || height <= 0) return false;
  const before = layer.ctx.getImageData(x, y, width, height);
  if (paint(layer.ctx) === false) return false;
  const after = layer.ctx.getImageData(x, y, width, height);
  const restore = (pixels) => { layer.ctx.putImageData(pixels, x, y); layer.bitmap = null; };
  history.push({ undo: () => restore(before), redo: () => restore(after), bytes: before.data.byteLength + after.data.byteLength, label });
  layer.bitmap = null;
  return true;
}

export const full = (layer) => ({ x: 0, y: 0, right: layer.canvas.width, bottom: layer.canvas.height });

export function toneRaster(ctx, effect, intensity, clip = null) {
  if (intensity === 0) return false;
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height);
  const { data } = pixels;
  let altered = false;
  const turn = intensity * Math.PI;
  const c = Math.cos(turn), h = Math.sin(turn);
  const hue = effect === 'hue' ? [
    .213 + .787 * c - .213 * h, .715 - .715 * c - .715 * h, .072 - .072 * c + .928 * h,
    .213 - .213 * c + .143 * h, .715 + .285 * c + .140 * h, .072 - .072 * c - .283 * h,
    .213 - .213 * c - .787 * h, .715 - .715 * c + .715 * h, .072 + .928 * c + .072 * h,
  ] : null;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const gray = r * .2126 + g * .7152 + b * .0722;
    if (effect === 'gray') {
      data[i] = r + (gray - r) * intensity;
      data[i + 1] = g + (gray - g) * intensity;
      data[i + 2] = b + (gray - b) * intensity;
    } else if (effect === 'sepia') {
      data[i] = r + (Math.min(255, gray * 1.16 + 8) - r) * intensity;
      data[i + 1] = g + (gray * .96 - g) * intensity;
      data[i + 2] = b + (gray * .74 - b) * intensity;
    } else if (effect === 'invert') {
      data[i] = r + (255 - 2 * r) * intensity;
      data[i + 1] = g + (255 - 2 * g) * intensity;
      data[i + 2] = b + (255 - 2 * b) * intensity;
    } else if (effect === 'brightness') {
      const shift = intensity * 128;
      data[i] = r + shift;
      data[i + 1] = g + shift;
      data[i + 2] = b + shift;
    } else if (effect === 'saturation') {
      data[i] = r + (r - gray) * intensity;
      data[i + 1] = g + (g - gray) * intensity;
      data[i + 2] = b + (b - gray) * intensity;
    } else if (effect === 'temperature') {
      data[i] = r + intensity * 58;
      data[i + 1] = g + intensity * 9;
      data[i + 2] = b - intensity * 58;
    } else if (hue) {
      data[i] = r * hue[0] + g * hue[1] + b * hue[2];
      data[i + 1] = r * hue[3] + g * hue[4] + b * hue[5];
      data[i + 2] = r * hue[6] + g * hue[7] + b * hue[8];
    } else {
      data[i] = r + (r - 128) * intensity * .75;
      data[i + 1] = g + (g - 128) * intensity * .75;
      data[i + 2] = b + (b - 128) * intensity * .75;
    }
    altered ||= data[i] !== r || data[i + 1] !== g || data[i + 2] !== b;
  }
  if (!altered) return false;
  if (clip) {
    const result = makeCanvas(width, height);
    result.getContext('2d').putImageData(pixels, 0, 0);
    ctx.save();
    ctx.clip(clip, 'evenodd');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(result, 0, 0);
    ctx.restore();
    result.width = result.height = 1;
  } else ctx.putImageData(pixels, 0, 0);
  return true;
}

export function pushRaster(ctx, points, radius, strength, clip) {
  const stamp = makeCanvas(1, 1);
  const stampCtx = stamp.getContext('2d');
  let changed = false;
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const end = points[i];
    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    const steps = Math.ceil(distance / (radius * .35));
    if (!steps) continue;
    const dx = (end.x - start.x) / steps;
    const dy = (end.y - start.y) / steps;
    for (let step = 1; step <= steps; step++) {
      const cx = start.x + dx * step;
      const cy = start.y + dy * step;
      const left = Math.max(0, Math.floor(cx - radius - 1));
      const top = Math.max(0, Math.floor(cy - radius - 1));
      const width = Math.min(ctx.canvas.width, Math.ceil(cx + radius + 1)) - left;
      const height = Math.min(ctx.canvas.height, Math.ceil(cy + radius + 1)) - top;
      if (width <= 0 || height <= 0) continue;
      const source = ctx.getImageData(left, top, width, height);
      const output = new ImageData(new Uint8ClampedArray(source.data), width, height);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const ratio = ((left + x - cx) ** 2 + (top + y - cy) ** 2) / radius ** 2;
          if (ratio >= 1 || (clip && !ctx.isPointInPath(clip, left + x + .5, top + y + .5, 'evenodd'))) continue;
          const falloff = strength * (1 - ratio) ** 2;
          interpolate(source, output, x, y, x - dx * falloff, y - dy * falloff);
        }
      }
      if (clip) {
        stamp.width = width;
        stamp.height = height;
        stampCtx.putImageData(output, 0, 0);
        ctx.save();
        ctx.clip(clip, 'evenodd');
        ctx.clearRect(left, top, width, height);
        ctx.drawImage(stamp, left, top);
        ctx.restore();
      } else ctx.putImageData(output, left, top);
      changed = true;
    }
  }
  return changed;
}

function interpolate(source, output, x, y, sourceX, sourceY) {
  const { width, height, data } = source;
  const x0 = Math.floor(sourceX);
  const y0 = Math.floor(sourceY);
  const u = sourceX - x0;
  const v = sourceY - y0;
  let alpha = 0;
  let red = 0, green = 0, blue = 0;
  for (let row = 0; row < 2; row++) {
    const yy = y0 + row;
    if (yy < 0 || yy >= height) continue;
    for (let column = 0; column < 2; column++) {
      const xx = x0 + column;
      if (xx < 0 || xx >= width) continue;
      const from = (yy * width + xx) * 4;
      const weight = data[from + 3] * (row ? v : 1 - v) * (column ? u : 1 - u);
      alpha += weight;
      red += data[from] * weight;
      green += data[from + 1] * weight;
      blue += data[from + 2] * weight;
    }
  }
  const to = (y * width + x) * 4;
  output.data[to + 3] = alpha;
  output.data[to] = alpha ? red / alpha : 0;
  output.data[to + 1] = alpha ? green / alpha : 0;
  output.data[to + 2] = alpha ? blue / alpha : 0;
}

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
  return traceSelection(width, height, (index) => visited[index] === 1);
}

/** Combine even-odd paths at document-pixel resolution, preserving true overlaps. */
export function combineSelection(width, height, first, second, operation) {
  const scratch = makeCanvas(width, height);
  try {
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.fill(new Path2D(first), 'evenodd');
    ctx.globalCompositeOperation = { subtract: 'destination-out', intersect: 'destination-in' }[operation] ?? 'source-over';
    ctx.fill(new Path2D(second), 'evenodd');
    const { data } = ctx.getImageData(0, 0, width, height);
    return traceSelection(width, height, (index) => data[index * 4 + 3] >= 128);
  } finally {
    scratch.width = scratch.height = 1;
  }
}

function traceSelection(width, height, includes) {
  let active = new Map();
  const rectangles = [];
  for (let y = 0; y < height; y++) {
    const next = new Map();
    let x = 0;
    while (x < width) {
      if (!includes(y * width + x)) { x++; continue; }
      const begin = x;
      while (x < width && includes(y * width + x)) x++;
      const key = begin * (width + 1) + x;
      const run = active.get(key) ?? [begin, y, x, y];
      run[3] = y + 1;
      active.delete(key);
      next.set(key, run);
    }
    rectangles.push(...active.values());
    if (rectangles.length + next.size > 18000) throw new Error('A seleção é muito fragmentada. Tente uma área menor ou ajuste a tolerância.');
    active = next;
  }
  rectangles.push(...active.values());
  return rectangles.map(([left, top, right, bottom]) => `M${left} ${top}H${right}V${bottom}H${left}Z`).join(' ');
}

function expandCoverage({ width, height, visited }, radius, smooth) {
  const limit = radius + Number(smooth);
  const distance = new Uint8Array(visited.length);
  distance.fill(limit + 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (visited[i] === 1) distance[i] = 0;
      else distance[i] = Math.min(distance[i], 1 + Math.min(
        x ? distance[i - 1] : limit, y ? distance[i - width] : limit));
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      distance[i] = Math.min(distance[i], 1 + Math.min(
        x + 1 < width ? distance[i + 1] : limit,
        y + 1 < height ? distance[i + width] : limit));
    }
  }
  return distance;
}

export function adjustSelection(width, height, path, amount, operation) {
  const canvas = makeCanvas(width, height);
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fill(new Path2D(path), 'evenodd');
    const { data } = ctx.getImageData(0, 0, width, height);
    const visited = new Uint8Array(width * height);
    const contract = operation === 'contract';
    for (let i = 0; i < visited.length; i++) visited[i] = Number((data[i * 4 + 3] >= 128) !== contract);
    if (operation === 'smooth') {
      return traceSelection(width, height, (index) => {
        const x = index % width;
        const y = Math.floor(index / width);
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) count += visited[index + dy * width + dx];
          }
        }
        return count >= 5;
      });
    }
    const distance = expandCoverage({ width, height, visited }, amount, false);
    return traceSelection(width, height, (index) => {
      if (!contract) return distance[index] <= amount;
      const x = index % width;
      const y = Math.floor(index / width);
      return distance[index] > amount && Math.min(x + 1, y + 1, width - x, height - y) > amount;
    });
  } finally {
    canvas.width = canvas.height = 1;
  }
}

export function flood(layer, sample, point, color, tolerance, matchAll = false, clip = null, gap = 0, expand = 0, smooth = false) {
  const painted = sampleRegion(sample, point, tolerance, matchAll, gap);
  if (!painted?.count) return false;
  const { width, height } = painted;
  const mask = makeCanvas(width, height);
  const ctx = mask.getContext('2d');
  const image = ctx.createImageData(width, height);
  const components = rgba(color);
  const distance = expand || smooth ? expandCoverage(painted, expand, smooth) : null;
  for (let index = 0; index < painted.visited.length; index++) {
    if (painted.visited[index] === 1 || (distance && distance[index] <= expand)) image.data.set(components, index * 4);
    else if (smooth && distance[index] === expand + 1) {
      image.data.set(components, index * 4);
      image.data[index * 4 + 3] = components[3] * .36;
    }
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
