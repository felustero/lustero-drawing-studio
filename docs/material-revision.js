// Original Canvas materials. Sampling uses distance along the filtered gesture.
const TAU = 2 * Math.PI;
const clamp = (value) => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
function hash(x, y) {
  let n = Math.imul(x + 181, 73856093) ^ Math.imul(y + 953, 19349663);
  n = Math.imul(n ^ (n >>> 13), 0x5bd1e995);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const a = Math.floor(x), b = Math.floor(y);
  const tx = x - a, ty = y - b;
  const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
  return lerp(lerp(hash(a, b), hash(a + 1, b), u), lerp(hash(a, b + 1), hash(a + 1, b + 1), u), v);
}
const rgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
const mix = (color, target, amount) => color.map((value, i) => Math.round(lerp(value, target[i], amount)));
const tint = (color, light) => mix(color, light < 0 ? [9, 3, 8] : [255, 248, 232], Math.abs(light));
const rgba = (color, alpha = 1) => `rgba(${color.join(',')},${clamp(alpha)})`;

const fire = {
  'fire-wide': { above: 1.29, below: .39, amplitude: .62, octave: 1.27, phase: 1.8, halo: .22 },
  'fire-curl': { above: 1.04, below: .29, amplitude: .45, octave: .92, phase: 4.7, halo: .24 },
  'fire-long': { above: .58, below: .15, amplitude: .22, octave: 2.8, phase: 2.5, halo: .20 }
};
const metal = {
  'metal-fluid': [[0, .19], [.07, .91], [.16, .71], [.34, .19], [.53, .07], [.69, .30], [.85, .85], [.97, .40], [1, .13]],
  'metal-outline': [[0, .13], [.05, .93], [.14, .78], [.27, .32], [.5, .06], [.73, .28], [.87, .71], [.96, .93], [1, .14]],
  'metal-polish': [[0, .25], [.10, .65], [.24, .97], [.42, .62], [.56, .16], [.69, .06], [.85, .40], [.97, .74], [1, .24]]
};
export const continuousMaterials = new Set([...Object.keys(fire), ...Object.keys(metal), 'blood-wet', 'blood-dark']);
const water = new Set(['water-grain', 'water-soft', 'water-pool']);
const dry = new Set(['cracks', 'blood-dry', 'blood-grain', 'kawaii-dry', 'kawaii-soft', 'kawaii-organic', 'kawaii-rich']);
export const revisedMaterials = new Set([...continuousMaterials, ...water, ...dry, 'spray', 'spray-dots', 'spray-drip', 'graffiti']);

function normal(point, offset) {
  return { x: point.x + point.nx * offset, y: point.y + point.ny * offset };
}

function boundsAt(point, top, bottom) {
  return [normal(point, top), normal(point, -bottom)];
}

function band(ctx, previous, next, above, below, paint) {
  const [a, b] = boundsAt(previous, above(previous), below(previous));
  const [c, d] = boundsAt(next, above(next), below(next));
  ctx.fillStyle = paint;
  ctx.beginPath();
  // A small overlap closes antialias seams while the edge itself follows the gesture.
  const overlap = Math.min(.52, Math.hypot(next.x - previous.x, next.y - previous.y) * .18);
  ctx.moveTo(a.x + previous.ny * overlap, a.y - previous.nx * overlap);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.lineTo(b.x + previous.ny * overlap, b.y - previous.nx * overlap);
  ctx.closePath();
  ctx.fill();
}

function crossGradient(ctx, point, top, bottom, stops) {
  const [a, b] = boundsAt(point, top, bottom);
  const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

function makeRibbon(ctx, brush, ink) {
  const type = brush.material;
  const warm = brush.natural ? [244, 69, 12] : ink;
  const gold = brush.natural ? [255, 194, 28] : tint(ink, .61);
  const white = brush.natural ? [255, 255, 181] : tint(ink, .91);
  const blood = brush.natural ? [156, 24, 23] : ink;
  const heat = fire[type];
  const chrome = metal[type];
  let last;
  let origin;
  let travelled = 0;
  let nextEmber = 0;

  function shape(point, size, angle, distance, speed) {
    const rho = Math.max(1, size);
    const n = distance / Math.max(4, (origin.size ?? size) * .93);
    const swell = noise(n, Math.floor(origin.y) * .11);
    const grain = noise(n * 3.3, origin.x * .17);
    // Speed is estimated from the gesture, independent of the display frame rate.
    const weight = heat ? 1 - Math.min(.22, speed * .10) : 1;
    const start = .63 + .37 * clamp(distance / (rho * .85));
    let radius = rho * .50 * start * weight;
    if (type === 'metal-fluid') radius *= .81 + swell * .29;
    if (heat) {
      const slow = noise(n * heat.octave, heat.phase);
      const phase = n * 2.8 + slow * 4.3;
      const tongue = Math.pow(.5 + .5 * Math.sin(phase + .68 * Math.sin(phase)), type === 'fire-curl' ? 3 : 5);
      const tower = heat.above * (.27 + .85 * tongue + heat.amplitude * slow);
      const rise = (type === 'fire-curl' ? .28 : type === 'fire-long' ? .41 : .16) * tongue * rho;
      point = { ...point, x: point.x + Math.cos(angle) * rise, y: point.y + Math.sin(angle) * rise };
      return { ...point, angle, nx: Math.sin(angle), ny: -Math.cos(angle),
        top: rho * tower * start, bottom: rho * heat.below * (.59 + .41 * swell),
        light: grain, fold: slow, radius };
    }
    if (!chrome) radius *= (type === 'blood-dark' ? .61 : .71) + .52 * swell + .12 * grain;
    return { ...point, angle, nx: Math.sin(angle), ny: -Math.cos(angle),
      top: radius * (chrome ? 1 : .91 + .19 * grain), bottom: radius * (chrome ? 1 : .88 + .24 * swell),
      light: grain, fold: swell, radius };
  }

  function style(point) {
    if (heat) {
      const hot = .58 + .34 * point.fold;
      return [[0, rgba(warm, .03)], [.09, rgba(warm, .74)], [.24, rgba(mix(warm, gold, hot), .99)],
        [.46, rgba(gold)], [.66, rgba(white)], [.83, rgba(mix(gold, white, .36), .92)], [1, rgba(warm, 0)]];
    }
    if (chrome) {
      const reflection = .86 + .09 * Math.cos(point.angle - .77) + .09 * point.fold;
      return chrome.map(([offset, value]) => {
        const level = Math.round(clamp(value * reflection) * 255);
        const gray = [level, level, Math.min(255, level + 7)];
        return [offset, rgba(brush.natural ? gray : mix(gray, ink, .37), offset === 0 || offset === 1 ? .95 : 1)];
      });
    }
    const accumulation = .18 + point.fold * .44;
    const core = type === 'blood-wet' ? tint(blood, -.62 - .18 * point.fold) : tint(blood, -.64 - .28 * point.fold);
    if (type === 'blood-dark') return [[0, rgba(blood, .06)], [.11, rgba(tint(blood, -.15), .91)],
      [.29, rgba(tint(blood, -accumulation), .99)], [.48, rgba(tint(core, -.38))], [.71, rgba(tint(core, -.23))], [1, rgba(blood, .06)]];
    const glint = .11 + .17 * point.light + .04 * Math.cos(point.angle);
    return [[0, rgba(blood, .14)], [.08, rgba(tint(blood, -.36))], [glint, rgba(tint(blood, .38 + .40 * point.fold))],
      [glint + .066, rgba(tint(blood, -.28))], [.50, rgba(core)], [.73, rgba(tint(blood, -.53))],
      [.91, rgba(tint(blood, .10), .81)], [1, rgba(blood, .09)]];
  }

  function coat(a, b) {
    if (heat) {
      const haloAbove = (p) => p.top * 1.17 + p.radius * .16;
      const haloBelow = (p) => p.bottom + p.radius * .27;
      band(ctx, a, b, haloAbove, haloBelow, crossGradient(ctx, b, haloAbove(b), haloBelow(b),
        [[0, rgba(warm, 0)], [.31, rgba(warm, heat.halo)], [.64, rgba(gold, heat.halo)], [1, rgba(warm, 0)]]));
    }
    const dx = a.nx + b.nx, dy = a.ny + b.ny;
    const length = Math.hypot(dx, dy) || 1;
    const mid = { ...b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx: dx / length, ny: dy / length,
      top: (a.top + b.top) / 2, bottom: (a.bottom + b.bottom) / 2,
      light: (a.light + b.light) / 2, fold: (a.fold + b.fold) / 2 };
    const paint = crossGradient(ctx, mid, mid.top, mid.bottom, style(mid));
    band(ctx, a, b, (p) => p.top, (p) => p.bottom, paint);
  }

  function cap(point, length, ending) {
    const front = ending ? 1 : -1;
    const taper = heat ? Math.max(2, length * (type === 'fire-long' ? .95 : .41)) : Math.max(1, length * .30);
    const previousAlpha = ctx.globalAlpha;
    if (heat) {
      const tip = { ...point, x: point.x + Math.cos(point.angle) * taper * front + point.nx * point.top * .31,
        y: point.y + Math.sin(point.angle) * taper * front + point.ny * point.top * .31,
        top: Math.max(.22, point.top * .055), bottom: Math.max(.22, point.bottom * .052) };
      // A tapered directional cap avoids a vertical chop at the end of a gesture.
      coat(point, tip);
    } else {
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.rotate(point.angle);
      const gradient = ctx.createLinearGradient(0, -point.top, 0, point.bottom);
      for (const [offset, color] of style(point)) gradient.addColorStop(offset, color);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(0, (point.bottom - point.top) / 2, taper, (point.top + point.bottom) / 2, 0,
        ending ? -Math.PI / 2 : Math.PI / 2, ending ? Math.PI / 2 : 3 * Math.PI / 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = previousAlpha;
  }

  return {
    draw(point, size, angle, index, distance, speed) {
      origin ??= { ...point, size };
      if (last) {
        const turn = Math.atan2(Math.sin(angle - last.angle), Math.cos(angle - last.angle));
        angle = last.angle + turn * .54;
      }
      const center = shape(point, size, angle, distance, speed);
      ctx.save();
      ctx.globalAlpha = brush.flow / 100;
      if (last) coat(last, center);
      else cap(center, size, false);
      if (heat && last && distance >= nextEmber) {
        nextEmber = distance + size * (1.05 + hash(index, 328) * 1.2) * (1.4 - (brush.particles ?? 45) / 130);
        const ember = normal(center, center.top + size * (.057 + .19 * hash(index, 772)));
        ctx.fillStyle = rgba(mix(warm, gold, .62), .65);
        ctx.beginPath(); ctx.ellipse(ember.x, ember.y, size * .027, size * .057, angle + .6, 0, TAU); ctx.fill();
      }
      ctx.restore();
      last = center;
      travelled = distance;
    },
    finish() {
      if (!last) return;
      ctx.save();
      ctx.globalAlpha = brush.flow / 100;
      cap(last, last.radius * 2, true);
      // A tap leaves a compact flame silhouette.
      if (heat && travelled < .1) {
        const peak = { ...normal(last, last.top * .85), angle: last.angle, nx: last.nx, ny: last.ny,
          top: .4, bottom: .4, light: .4, fold: .7, radius: .2 };
        coat(last, peak);
      }
      ctx.restore();
    }
  };
}

const atlas = new Map();
const W = 138;
function fault(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let first = Infinity, second = Infinity;
  for (let row = iy - 1; row <= iy + 1; row++) for (let col = ix - 1; col <= ix + 1; col++) {
    const dx = x - col - .12 - .76 * hash(col, row + seed);
    const dy = y - row - .12 - .76 * hash(col + seed, row);
    const d = dx * dx + dy * dy;
    if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
  return Math.sqrt(second) - Math.sqrt(first);
}

function blot(brush, color, index) {
  const type = brush.material;
  const seed = 79 + index % (type === 'cracks' ? 2 : 3) * 37;
  const key = [type, color.join('-'), brush.hardness, brush.grain, seed].join(':');
  if (atlas.has(key)) return atlas.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(W, W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = (2 * x + 1) / W - 1, v = (2 * y + 1) / W - 1;
    const rug = hash(x, y + seed), fiber = hash(x >> 1, y * 3);
    const tide = noise(u * 4 + 5, v * 4 - 12 + seed);
    const granular = noise(u * 17 - 2, v * 17 + seed);
    const wash = water.has(type);
    const margin = Math.hypot(u, v) + (granular - .50) * (wash ? .22 : .37) + (tide - .49) * .22;
    let alpha = clamp((1 - margin) / (type === 'kawaii-soft' ? .53 : .34 - brush.hardness * .0019));
    if (!alpha) continue;
    let light;
    if (wash) {
      const intensity = brush.grain / 100;
      const wake = Math.exp(-Math.pow((margin - .82) * 16, 2));
      const fibers = lerp(.56 + .20 * fiber + .24 * rug, 1, type === 'water-soft' ? .76 : .16);
      const deposit = type === 'water-pool' ? .32 + .50 * wake + .41 * tide : .33 + (type === 'water-soft' ? .14 : .26) * tide + .16 * wake;
      alpha *= deposit * (1 - intensity * (1 - fibers) * 1.5);
      light = -.19 * intensity * granular - .16 * wake;
    } else if (type === 'cracks' || type === 'blood-dry') {
      const a = u * 3.84 + noise(u * 6, v * 6, seed) * .82;
      const b = v * 4.45 + noise(u * 6 + 30, v * 6 + 20, seed) * .91;
      const main = fault(a, b, seed);
      const fork = fault(a * 1.93 + granular * .16, b * 1.73, seed + 19);
      const crack = clamp((main - (type === 'cracks' ? .037 : .018)) * 30) *
        (main < .19 && tide > .46 ? .28 + .72 * clamp((fork - .019) * 31) : 1);
      alpha *= crack * (.32 + .65 * tide) * (rug > .29 ? 1 : .23 + .39 * granular);
      light = -.39 - .47 * tide + .19 * fiber;
    } else {
      const coarse = clamp(granular * .62 + tide * .28 + rug * .35);
      if (type === 'kawaii-soft') alpha *= (.16 + .69 * tide) * clamp((1.08 - margin) * 2.0);
      else if (type === 'kawaii-dry') alpha *= coarse > .62 ? .38 + .57 * rug : .019;
      else if (type === 'kawaii-organic') alpha *= (.14 + .76 * granular) * (tide > .39 ? .96 : .26);
      else if (type === 'kawaii-rich') alpha *= (.33 + .61 * tide) * (.81 + .19 * rug);
      else alpha *= coarse > .53 ? .43 + .51 * rug : .071;
      light = -.18 - .63 * tide + .13 * rug;
    }
    const i = (y * W + x) * 4;
    image.data.set([...tint(color, light), Math.round(255 * clamp(alpha))], i);
  }
  ctx.putImageData(image, 0, 0);
  if (atlas.size === 30) atlas.delete(atlas.keys().next().value);
  atlas.set(key, canvas);
  return canvas;
}

const paperMasks = new Map();
let fissureTile;

function fissurePattern(ctx, diameter) {
  if (!fissureTile) {
    const side = 176;
    fissureTile = document.createElement('canvas');
    fissureTile.width = fissureTile.height = side;
    const temp = fissureTile.getContext('2d');
    const image = temp.createImageData(side, side);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const u = x / side * 8, v = y / side * 8;
      const nx = u + noise(u * 2.12 + 2, v * 1.76) * .26;
      const ny = v + noise(u * 2.62, v * 2.02 + 8) * .36;
      const edge = fault(nx, ny, 803);
      const branches = fault(nx * 2.18, ny * 2.18, 912);
      const branching = edge < .26 ? .49 * clamp((.042 - branches) * 28) * clamp((.26 - edge) * 5) : 0;
      const fissure = clamp((.075 - edge) * 14) * (.65 + .28 * noise(nx * 3, ny * 3)) + branching;
      image.data[(y * side + x) * 4 + 3] = 255 * clamp(fissure);
    }
    temp.putImageData(image, 0, 0);
  }
  const pattern = ctx.createPattern(fissureTile, 'repeat');
  pattern.setTransform(new DOMMatrix().scaleSelf(Math.max(.30, diameter * 2.9 / fissureTile.width)));
  return pattern;
}

function paper(ctx, color, type) {
  const key = color.join(',') + type;
  let canvas = paperMasks.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const scratch = canvas.getContext('2d'), pixels = scratch.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const pore = .48 * hash(x, y) + .32 * hash(x >> 1, y * 12) + .20 * hash(x >> 2, y >> 2);
      pixels.data.set([...tint(color, -.31), Math.round(255 * Math.max(0, pore - .48) * (type === 'water-soft' ? .28 : .68))], (y * 64 + x) * 4);
    }
    scratch.putImageData(pixels, 0, 0);
    if (paperMasks.size >= 15) paperMasks.delete(paperMasks.keys().next().value);
    paperMasks.set(key, canvas);
  }
  return ctx.createPattern(canvas, 'repeat');
}

function makeBlots(ctx, brush, ink) {
  const type = brush.material;
  const color = brush.natural && (type.startsWith('blood-') || type === 'cracks') ? [137, 25, 19] : ink;
  const fixedPaper = water.has(type) ? paper(ctx, color, type) : null;
  let fissures;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  return {
    draw(point, size, angle, index, _distance, velocity, contact = 1) {
      const stamp = blot(brush, color, index);
      const width = size * (1 + (hash(index, 304) - .5) * (brush.sizeJitter ?? 0) / 100);
      const height = width * brush.aspect;
      const rotation = (brush.follows ? angle : 0) + (brush.tilt + (brush.rotation ?? 0)) * Math.PI / 180 +
        (hash(index, 66) - .5) * (brush.jitter ?? 0) * Math.PI / 180;
      ctx.save();
      const hydration = fixedPaper ? .65 + .29 / (1 + velocity * 2) : 1;
      ctx.globalAlpha = brush.flow / 100 * hydration * (.30 + .70 * contact) * (.46 + (brush.pigment ?? 100) * .0054);
      ctx.translate(point.x, point.y); ctx.rotate(rotation);
      ctx.drawImage(stamp, -width / 2, -height / 2, width, height);
      ctx.restore();
      if (type === 'cracks') {
        fissures ??= fissurePattern(ctx, size);
        const extent = Math.hypot(width, height) / 2;
        left = Math.min(left, point.x - extent); top = Math.min(top, point.y - extent);
        right = Math.max(right, point.x + extent); bottom = Math.max(bottom, point.y + extent);
      }
      if (fixedPaper) {
        // Pattern uses document coordinates, so retracing deposits into the same paper grain.
        ctx.save();
        ctx.globalAlpha = brush.flow / 100 * (type === 'water-soft' ? .11 : .37) * contact;
        ctx.fillStyle = fixedPaper;
        ctx.beginPath(); ctx.ellipse(point.x, point.y, width * .38, height * .37, rotation, 0, TAU); ctx.fill();
        ctx.restore();
      }
    },
    finish() {
      if (!fissures) return;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = fissures;
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.restore();
    }
  };
}

function makeSpray(ctx, brush, ink) {
  const type = brush.material;
  const core = type !== 'spray-dots';
  const marker = type === 'graffiti';
  let last, previousDrip = -Infinity, dripPhase = 0;
  function drip(point, size, index) {
    const length = size * (.45 + hash(index, 31) * .79);
    const dx = size * (hash(index, 976) - .45) * .17;
    ctx.save();
    const gradient = ctx.createLinearGradient(point.x, point.y, point.x + dx, point.y + length);
    gradient.addColorStop(0, rgba(ink, .25)); gradient.addColorStop(.27, rgba(ink, .86)); gradient.addColorStop(1, rgba(ink, .73));
    ctx.lineWidth = Math.max(.66, size * (.026 + hash(index, 13) * .049));
    ctx.lineCap = 'round'; ctx.strokeStyle = gradient;
    ctx.beginPath(); ctx.moveTo(point.x, point.y); ctx.quadraticCurveTo(point.x + dx * .52, point.y + length * .49, point.x + dx, point.y + length); ctx.stroke();
    ctx.restore();
  }
  return {
    draw(point, size, angle, index, distance, speed) {
      const speedFlow = .62 + .38 / (1 + speed * 1.17);
      const radius = size * .51;
      ctx.save();
      ctx.globalAlpha = brush.flow / 100 * speedFlow;
      ctx.translate(point.x, point.y);
      if (marker) { ctx.rotate(angle + brush.tilt * Math.PI / 180); ctx.scale(1, brush.aspect); }
      if (core) {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        g.addColorStop(0, rgba(ink, .91));
        g.addColorStop(marker ? .60 : .28, rgba(ink, .63));
        g.addColorStop(.69, rgba(ink, .13));
        g.addColorStop(1, rgba(ink, 0));
        ctx.fillStyle = g;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      }
      const particles = Math.round(7 + (brush.particles ?? 40) * .73);
      for (let j = 0; j < particles; j++) {
        const seed = index * 79 + j;
        const angle = TAU * hash(seed, 49), spread = radius * (.21 + .83 * Math.sqrt(hash(seed, 371)));
        const dot = Math.max(.28, size * (.006 + .023 * hash(seed, 123) ** 3));
        ctx.fillStyle = rgba(ink, (1 - spread / radius * .63) * (core ? .22 : .77));
        ctx.beginPath(); ctx.arc(Math.cos(angle) * spread, Math.sin(angle) * spread, dot, 0, TAU); ctx.fill();
      }
      ctx.restore();
      if (type === 'spray-drip' && distance - previousDrip > size * 1.13) {
        dripPhase += .15 + .58 / (1 + speed * 1.2);
        if (dripPhase > .87 || index === 0) {
          drip(point, size, index);
          previousDrip = distance;
          dripPhase = 0;
        }
      }
      last = { point, size, distance, index };
    },
    finish() {
      if (type === 'spray-drip' && last && last.distance - previousDrip > last.size * .52) drip(last.point, last.size, last.index + 53);
    }
  };
}

export function makeRevisedPainter(ctx, brush, color) {
  if (brush.renderVersion !== 2 || !revisedMaterials.has(brush.material)) return null;
  const ink = rgb(color);
  if (continuousMaterials.has(brush.material)) return makeRibbon(ctx, brush, ink);
  if (water.has(brush.material) || dry.has(brush.material)) return makeBlots(ctx, brush, ink);
  return makeSpray(ctx, brush, ink);
}
