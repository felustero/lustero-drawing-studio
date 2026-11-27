import { continuousMaterials, makeRevisedPainter } from './material-revision.js';

export const materialNames = {
  'star-fill': 'Estrelas preenchidas', 'star-outline': 'Estrelas vazadas', 'star-alt': 'Estrelas alternadas',
  ornament: 'Ornamento vintage', chain: 'Corrente', pearls: 'Pérolas', stitch: 'Costura', lace: 'Renda',
  flower: 'Flores', dash: 'Tracejado', wave: 'Linha ondulada',
  cracks: 'Textura rachada', 'blood-dark': 'Sangue escuro', 'blood-wet': 'Sangue líquido',
  'blood-grain': 'Sangue granulado', 'blood-dry': 'Sangue seco', 'kawaii-soft': 'Kawaii Soft',
  'kawaii-dry': 'Kawaii Dry', 'kawaii-organic': 'Kawaii Orgânico', 'kawaii-rich': 'Kawaii Pigmento',
  'metal-fluid': 'Metal líquido', 'metal-outline': 'Contorno cromado', 'metal-polish': 'Metal polido 3D',
  'water-grain': 'Aquarela granulada', 'water-soft': 'Aquarela suave', 'water-pool': 'Aquarela de pigmento acumulado',
  'fire-wide': 'Fire 01 · Largas', 'fire-curl': 'Fire 02 · Fluidas', 'fire-long': 'Fire 03 · Direcionais',
  spray: 'Spray realista', 'spray-dots': 'Spray de partículas', 'spray-drip': 'Spray com escorrimento',
  graffiti: 'Marcador de grafite', wood: 'Madeira', stone: 'Pedra', leather: 'Couro', cloth: 'Tecido',
  glass: 'Vidro', smoke: 'Fumaça', cloud: 'Nuvens', spark: 'Eletricidade', glow: 'Brilho',
  dust: 'Poeira', splatter: 'Respingos', oil: 'Óleo simulado', 'oil-pastel': 'Pastel oleoso'
};

export const decorativeMaterials = new Set([
  'star-fill', 'star-outline', 'star-alt', 'ornament', 'chain', 'pearls', 'stitch', 'lace', 'flower', 'dash', 'wave'
]);

export function noise(x, y) {
  let n = Math.imul(x + 721, 73856093) ^ Math.imul(y + 953, 19349663);
  n = Math.imul(n ^ (n >>> 13), 0x5bd1e995);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const fade = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, amount) => a.map((value, i) => Math.round(mix(value, b[i], amount)));
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
const rgb = (color) => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));

export function brushDamage(brush) {
  if (brush.renderVersion === 2 && brush.material?.startsWith('fire-')) return 3.6;
  if (brush.material === 'spray-drip') return 2.85;
  return brush.material ? 1.15 : 0;
}

function smoothNoise(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const a = fade(x - i);
  const b = fade(y - j);
  return mix(mix(noise(i + seed, j), noise(i + seed + 1, j), a),
    mix(noise(i + seed, j + 1), noise(i + seed + 1, j + 1), a), b);
}

function cellEdge(x, y, seed) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  let closest = Infinity;
  let next = Infinity;
  for (let j = row - 1; j <= row + 1; j++) {
    for (let i = column - 1; i <= column + 1; i++) {
      const dx = x - i - noise(i + seed, j);
      const dy = y - j - noise(i, j - seed);
      const d = dx * dx + dy * dy;
      if (d < closest) { next = closest; closest = d; }
      else if (d < next) next = d;
    }
  }
  return Math.sqrt(next) - Math.sqrt(closest);
}

const pixels = 112;
const atlas = new Map();
const pigmentTextures = new Set(['water-grain', 'water-soft', 'water-pool', 'cracks', 'blood-grain', 'blood-dry', 'kawaii-dry',
  'kawaii-soft', 'kawaii-organic', 'kawaii-rich', 'wood', 'stone', 'leather', 'cloth', 'smoke', 'cloud', 'oil', 'oil-pastel']);

function physicalPigment(material, selected, natural) {
  if (!natural) return selected;
  if (material.startsWith('blood-') || material === 'cracks') return [149, 24, 23];
  if (material.startsWith('fire-')) return [244, 83, 17];
  if (material === 'wood') return [134, 87, 46];
  if (material === 'stone') return [96, 95, 112];
  if (material === 'leather') return [123, 56, 43];
  if (material === 'glass') return [82, 159, 166];
  if (material === 'smoke' || material === 'cloud') return [117, 113, 127];
  return selected;
}

function pigmentPixel(brush, pigment, x, y, px, py, seed) {
  const type = brush.material;
  const grain = brush.grain / 100;
  const grit = noise(px + seed, py);
  const fiber = noise((px + seed) >> 1, py * 13);
  const broad = smoothNoise(x * 4.4, y * 4.4, seed);
  const ragged = smoothNoise(x * 15 + .7, y * 15, seed + 64);
  const field = .64 * broad + .36 * ragged;
  const radius = Math.hypot(x, y);
  const roughRadius = radius + (field - .48) * (type === 'water-soft' ? .21 : .55);
  const edge = clamp01((1 - roughRadius) / Math.max(.06, .45 - brush.hardness / 290));
  if (!edge) return null;
  let alpha = edge;
  let tone = 0;
  switch (type) {
    case 'water-grain':
    case 'water-soft':
    case 'water-pool': {
      const strong = type === 'water-pool';
      const finePaper = mix(fiber, grit, .62);
      const sediment = clamp01((broad - .24) * 1.38) * grain;
      const rim = Math.exp(-((roughRadius - .85) ** 2) * 182);
      const wash = strong ? .26 + sediment * .63 + rim * .6 : .35 + sediment * .22 + rim * (type === 'water-soft' ? .08 : .35);
      const paper = .45 + .55 * (finePaper > grain * .55 ? 1 : finePaper);
      alpha *= wash * (type === 'water-soft' ? .73 + paper * .27 : paper);
      tone = -.24 * sediment - rim * (strong ? .16 : .033);
      break;
    }
    case 'cracks':
    case 'blood-dry':
    case 'leather': {
      const edgeDist = cellEdge(x * 4.8 + broad, y * 5.8 + ragged * .54, seed);
      const cracked = type === 'cracks';
      const fissure = fade(clamp01((edgeDist - (cracked ? .035 : .009)) * (cracked ? 20 : 27)));
      alpha *= (cracked ? .55 + broad * .45 : .23 + broad * .77) * (type === 'leather' ? .83 + fissure * .17 : fissure);
      alpha *= grit > .1 + grain * .3 ? .88 : .30;
      tone = cracked ? -.37 - .52 * broad + .08 * grit :
        type === 'leather' ? -.43 * (1 - fissure) + .12 * broad : -.33 - .38 * broad + .12 * grit;
      break;
    }
    case 'blood-wet':
    case 'blood-dark': {
      const irregular = type === 'blood-dark' ? roughRadius : radius + (field - .5) * .14;
      const core = clamp01((.94 - irregular) * 9);
      const reflected = type === 'blood-wet' ? Math.exp(-((y + .35) ** 2) * 95 - ((x - .09) ** 2) * 3.5) :
        Math.exp(-((x + .22 + y * .49) ** 2) * 155 - ((y + .26) ** 2) * 16);
      alpha *= .72 + .28 * core;
      tone = -(type === 'blood-dark' ? .86 : .68) * core + (type === 'blood-wet' ? .92 : .19) * reflected + .08 * (1 - grit);
      break;
    }
    case 'blood-grain':
    case 'kawaii-dry':
    case 'kawaii-organic':
    case 'stone': {
      const threshold = type === 'kawaii-dry' ? .59 : .30;
      const cluster = clamp01(broad * .56 + ragged * .24 + grit * .42);
      alpha *= cluster > threshold + (1 - edge) * .18 ? .47 + grit * .47 : .026;
      tone = type === 'stone' ? (broad - .49) * .64 : -.54 * broad + .10 * grit;
      break;
    }
    case 'kawaii-soft':
    case 'kawaii-rich':
    case 'smoke':
    case 'cloud':
      alpha *= (type === 'kawaii-rich' ? .55 : .24) + broad * .69;
      if (type === 'smoke') alpha *= .34 + .60 * Math.sin((y + broad * .32) * 7) ** 2;
      if (type === 'cloud') alpha *= .38 + .70 * broad;
      tone = type === 'cloud' ? .71 * broad : -.62 * clamp01(1 - roughRadius) * broad;
      break;
    case 'wood':
      alpha *= .37 + .55 * Math.cos(y * 69 + broad * 9 + ragged * .82) ** 2;
      tone = -.55 * alpha + .16 * grit;
      break;
    case 'cloth': {
      const warp = Math.sin(x * 67 + y * 2.4);
      const weft = Math.sin(y * 63 - x * 2.9);
      alpha *= .35 + .58 * Math.max(warp, weft) ** 2;
      tone = (warp + weft) * .17;
      break;
    }
    case 'oil':
    case 'oil-pastel': {
      const groove = .5 + .5 * Math.sin((y + broad * .07) * 66);
      alpha *= type === 'oil' ? .74 + groove * .23 : (.3 + groove * .57) * (grit > grain * .43 ? 1 : .2);
      tone = groove * (type === 'oil' ? .37 : .22) - .27 * broad;
      break;
    }
  }
  const color = blend(pigment, tone < 0 ? [12, 7, 8] : [255, 251, 242], Math.abs(tone));
  return [...color, Math.round(255 * clamp01(alpha))];
}

const flameShapes = {
  'fire-wide': [
    ['M7 91C3 79 15 77 13 63C12 56 27 45 24 27C36 31 38 40 35 51C44 39 47 32 45 19C48 11 62 4 70 4C61 16 62 26 69 33C72 27 79 26 82 18C90 36 80 45 90 57C93 48 99 49 102 41C112 60 99 65 106 78C113 101 79 103 55 104C31 103 20 104 7 91Z',
     'M21 86C15 72 34 70 31 51C42 60 37 63 45 67C56 60 57 50 61 37C72 43 62 57 73 61C83 62 83 70 86 78C95 87 83 92 76 96C65 101 35 99 21 86Z'],
    ['M7 83C5 71 23 67 17 53C30 54 24 62 32 66C41 54 34 46 49 35C57 27 54 17 69 8C66 19 72 28 70 38C78 34 82 33 86 20C99 32 87 46 96 54C106 52 106 63 104 72C112 89 102 99 85 102C59 106 14 102 7 83Z',
     'M20 88C18 79 36 73 43 69C38 60 47 58 57 53C57 59 60 71 70 72C79 64 81 62 84 56C85 69 96 76 96 89C89 101 39 106 20 88Z']
  ],
  'fire-curl': [[
    'M18 86C4 68 19 54 39 43C47 38 47 29 36 23C52 18 63 37 54 47C73 36 71 28 66 19C76 7 93 7 105 18C91 12 83 20 86 26C93 28 96 38 89 49C81 58 97 67 79 89C64 105 29 107 18 86Z',
    'M26 83C18 73 31 62 44 57C52 54 67 42 73 32C76 39 69 53 74 62C79 72 71 88 59 92C49 102 30 94 26 83Z'
  ], [
    'M16 86C8 67 30 61 36 51C41 43 36 36 24 30C52 28 55 48 47 55C71 45 66 32 60 28C57 18 67 9 82 13C71 17 71 25 77 28C96 28 105 42 98 53C92 46 83 50 84 56C96 71 79 96 59 101C41 108 23 101 16 86Z',
    'M25 87C20 71 48 66 58 60C65 57 72 52 74 46C80 55 71 66 76 74C75 87 57 98 40 95Z'
  ]],
  'fire-long': [[
    'M48 106C34 90 52 70 43 60C38 47 51 33 58 22C61 16 61 10 66 3C69 22 63 31 64 37C71 34 73 27 78 21C80 44 66 54 70 67C76 67 79 60 82 56C80 80 63 89 64 99C61 101 53 107 48 106Z',
    'M49 95C46 77 61 71 55 57C48 46 59 35 61 31C61 42 60 52 64 55C69 64 59 78 58 83C65 80 68 76 72 75C63 93 52 101 49 95Z'
  ], [
    'M46 108C40 88 46 74 52 63C47 51 63 39 61 28C59 20 64 9 71 2C66 20 72 29 69 39C75 35 78 31 81 24C85 48 67 57 70 66C79 65 82 51 87 48C81 73 75 90 60 95C56 101 55 105 46 108Z',
    'M51 94C45 77 61 70 61 54C64 46 66 42 71 39C66 50 75 57 65 69C61 77 69 77 76 68C74 81 61 87 51 94Z'
  ]]
};

function drawFlame(ctx, type, variant, pigment, natural, embers) {
  const [shell, inner] = flameShapes[type][variant % 2];
  const outer = new Path2D(shell);
  const core = new Path2D(inner);
  const rim = natural ? [245, 83, 15] : pigment;
  const middle = blend(rim, natural ? [255, 220, 54] : [255, 245, 222], .73);
  const warm = blend(middle, [255, 255, 203], .42);
  // Two translucent halos have a fixed, bounded footprint on all browsers.
  ctx.save();
  ctx.strokeStyle = css(rim);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [width, opacity] of [[15, .05], [9, .09], [5, .14]]) {
    ctx.globalAlpha = opacity;
    ctx.lineWidth = width;
    ctx.stroke(outer);
  }
  ctx.globalAlpha = .98;
  const heat = ctx.createLinearGradient(0, 8, 0, 105);
  heat.addColorStop(0, css(rim));
  heat.addColorStop(.48, css(blend(rim, middle, .19)));
  heat.addColorStop(1, css(middle));
  ctx.fillStyle = heat;
  ctx.fill(outer);
  ctx.fillStyle = css(warm);
  ctx.fill(core);
  ctx.fillStyle = css(rim);
  for (let i = 0; i < embers; i++) {
    const x = 11 + noise(91 + i, variant + 47) * 94;
    const y = 11 + noise(i, variant + 904) * 64;
    ctx.globalAlpha = .28 + .54 * noise(i, variant + 11);
    ctx.beginPath();
    ctx.ellipse(x, y, .8 + noise(i, 4) * 2, 1 + noise(i, variant) * 3, .45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function gradientFill(ctx, pigment, stops) {
  const g = ctx.createRadialGradient(56, 56, 0, 56, 56, 55);
  for (const [pos, alpha] of stops) g.addColorStop(pos, `rgba(${pigment.join(',')},${alpha})`);
  return g;
}

function drawParticles(ctx, brush, pigment, variant) {
  const kind = brush.material;
  const isSpray = kind.startsWith('spray');
  const hasCore = kind === 'spray' || kind === 'spray-drip' || kind === 'graffiti';
  const paint = css(pigment);
  if (hasCore || kind === 'glow' || kind === 'glass') {
    const hot = kind === 'glow' || kind === 'glass';
    const stops = hot ? [[0, .95], [.22, .76], [.55, .23], [1, 0]] :
      [[0, .93], [.34, .88], [.56, .47], [.8, .078], [1, 0]];
    ctx.fillStyle = gradientFill(ctx, pigment, stops);
    ctx.fillRect(0, 0, pixels, pixels);
  }
  ctx.fillStyle = paint;
  const density = Math.round((brush.particles ?? 50) * (isSpray ? 2.2 : 1.05)) + 6;
  for (let i = 0; i < density; i++) {
    const range = isSpray ? Math.pow(noise(i, variant + 163), .60) : Math.pow(noise(i, variant + 119), .38);
    const angle = noise(i + 64, variant + 51) * Math.PI * 2;
    const radius = range * 54;
    const r = kind === 'splatter' ? .72 + Math.pow(noise(77 + i, variant), 2) * 4.6 : .38 + Math.pow(noise(i, 77 + variant), 2) * 1.45;
    ctx.globalAlpha = (kind === 'dust' ? .58 : .98) * (hasCore ? .30 : 1) * (1 - range * .64);
    ctx.beginPath();
    ctx.ellipse(56 + Math.cos(angle) * radius, 56 + Math.sin(angle) * radius, r,
      kind === 'graffiti' ? r * 1.48 : r, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (kind === 'glass') {
    ctx.strokeStyle = css(blend(pigment, [255, 255, 255], .80));
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(56, 56, 36, 43, .22, 3.24, 5.11); ctx.stroke();
  }
  if (kind === 'spark') {
    const bolt = new Path2D('M56 4L53 34L69 31L52 55L62 54L43 84L44 67L31 68L49 43L41 45Z');
    ctx.shadowColor = paint; ctx.shadowBlur = 8;
    ctx.fillStyle = css(blend(pigment, [255, 255, 228], .62)); ctx.fill(bolt);
    ctx.shadowBlur = 0;
  }
}

function materialStamp(brush, color, index) {
  const variant = brush.material === 'blood-wet' ? 0 : index % 4;
  const key = [brush.material, color, brush.natural, brush.hardness, brush.grain, brush.particles, variant].join(':');
  if (atlas.has(key)) return atlas.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const ctx = canvas.getContext('2d');
  const pigment = physicalPigment(brush.material, rgb(color), brush.natural);
  if (brush.material.startsWith('fire-')) drawFlame(ctx, brush.material, variant, pigment, brush.natural, Math.round((brush.particles ?? 45) / 11));
  else if (pigmentTextures.has(brush.material) || brush.material.startsWith('blood-')) {
    const image = ctx.createImageData(pixels, pixels);
    const seed = 175 + 76 * variant;
    for (let y = 0; y < pixels; y++) {
      for (let x = 0; x < pixels; x++) {
        const p = pigmentPixel(brush, pigment, (x + .5) / 56 - 1, (y + .5) / 56 - 1, x, y, seed);
        if (p) image.data.set(p, (y * pixels + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  } else drawParticles(ctx, brush, pigment, variant);
  if (atlas.size >= 52) atlas.delete(atlas.keys().next().value);
  atlas.set(key, canvas);
  return canvas;
}

const star = 'M-.48 0C-.12-.10-.065-.34 0-.99C.065-.34.12-.10.48 0C.12.10.065.34 0 .99C-.065.34-.12.10-.48 0Z';
const ornaments = {
  'star-fill': star, 'star-outline': star, 'star-alt': star,
  ornament: 'M-.86 0Q-.36-.12 0-.76Q.32-.14.86 0Q.32.14 0 .76Q-.36.12-.86 0Z M-.78 0Q-.53-.69-.19-.34 M.78 0Q.53.69.19.34',
  chain: 'M-.73 0A.73.39 0 1 0 .73 0A.73.39 0 1 0-.73 0Z',
  stitch: 'M-.50.36L.49-.36 M-.50-.36L.49.36',
  lace: 'M-.60.15Q0 1.18.60.15 M-.60.15Q0-.62.60.15 M-.27.16Q0.64.27.16Q0-.25-.27.16Z',
  flower: 'M0-.16C-.84-.97-.11-1.07 0-.31C.11-1.07.84-.97.25-.12C1.07-.21.90.47.22.20C.75.85.06.98 0 .31C-.06.98-.75.85-.22.20C-.9.47-1.07-.21 0-.16Z',
  dash: 'M-.58 0H.58', wave: 'M-.75 0Q-.375-.72 0 0T.75 0'
};
const ornamentPaths = new Map();

export function ornamentScale(brush, index) {
  const alternating = brush.material === 'star-alt' ? .54 : 1 - (brush.alternate ?? 0) / 140;
  return index % 2 ? alternating : 1;
}

export function ornamentWidth(brush) {
  return (brush.material === 'star-outline' ? .035 : .083) * (brush.lineWeight ?? 100) / 100;
}

function markOrnament(ctx, brush, color, index) {
  const type = brush.material;
  if (type === 'pearls') {
    const g = ctx.createRadialGradient(-.1, -.18, .025, 0, 0, .65);
    g.addColorStop(0, '#fffdf1');
    g.addColorStop(.34, css(blend(rgb(color), [255, 238, 214], .81)));
    g.addColorStop(.68, css(blend(rgb(color), [255, 238, 214], .43)));
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, .61, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (!ornamentPaths.has(type)) ornamentPaths.set(type, new Path2D(ornaments[type]));
  const path = ornamentPaths.get(type);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = ornamentWidth(brush);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (type === 'star-fill' || type === 'star-alt' || type === 'flower') ctx.fill(path);
  else {
    if (type === 'chain' && index % 2) ctx.scale(1, .55);
    ctx.stroke(path);
    if (brush.double) { ctx.translate(0, .18); ctx.stroke(path); }
  }
}

const metalBands = {
  'metal-fluid': [[0, 67], [.05, 131], [.14, 242], [.24, 183], [.36, 51], [.49, 27], [.64, 79], [.81, 202], [.93, 132], [1, 57]],
  'metal-outline': [[0, 39], [.09, 160], [.20, 253], [.29, 94], [.44, 25], [.56, 25], [.71, 100], [.79, 215], [.90, 238], [1, 54]],
  'metal-polish': [[0, 83], [.08, 159], [.19, 236], [.32, 203], [.47, 163], [.54, 65], [.68, 34], [.80, 108], [.92, 199], [1, 83]]
};

function ribbonColor(brush, color, band) {
  return css(blend([band, band, Math.min(255, band + 5)], color, brush.natural ? 0 : .37));
}

function across(point, offset) {
  return { x: point.x - Math.sin(point.angle) * point.radius * offset, y: point.y + Math.cos(point.angle) * point.radius * offset };
}

class MetalStroke {
  constructor(ctx, brush, color) {
    this.ctx = ctx;
    this.brush = brush;
    this.colors = metalBands[brush.material].map(([offset, level]) => [offset, ribbonColor(brush, rgb(color), level)]);
    this.point = null;
  }

  add(point, size, angle, distance) {
    const { ctx, brush, colors } = this;
    const radius = size * .49 * (brush.material === 'metal-fluid' ? .90 + .10 * Math.sin(distance / (size * .58)) : 1);
    const here = { ...point, radius, angle };
    const last = this.point;
    this.point = here;
    const min = across(here, -1);
    const max = across(here, 1);
    ctx.save();
    ctx.globalAlpha = brush.flow / 100;
    const gradient = ctx.createLinearGradient(min.x, min.y, max.x, max.y);
    for (const [offset, paint] of colors) gradient.addColorStop(offset, paint);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    if (last) {
      const a = across(last, -1);
      const b = across(last, 1);
      const extension = Math.min(.9, radius * .28);
      // Bridge subpixel seams between adjacent quads without stacking round stamps.
      ctx.moveTo(a.x - Math.cos(last.angle) * extension, a.y - Math.sin(last.angle) * extension);
      ctx.lineTo(min.x, min.y);
      ctx.lineTo(max.x, max.y);
      ctx.lineTo(b.x - Math.cos(last.angle) * extension, b.y - Math.sin(last.angle) * extension);
      ctx.closePath();
    } else ctx.ellipse(here.x, here.y, radius * .72, radius, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  finish() {
    if (!this.point) return;
    const { ctx, colors, point } = this;
    const a = across(point, -1);
    const b = across(point, 1);
    const cap = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    for (const [offset, paint] of colors) cap.addColorStop(offset, paint);
    ctx.save();
    ctx.fillStyle = cap;
    ctx.globalAlpha = this.brush.flow / 100;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, point.radius * .62, point.radius, point.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function followsRibbon(brush) {
  return brush.renderVersion === 2 && continuousMaterials.has(brush.material);
}

export function makeMaterialPainter(ctx, brush, color) {
  const revised = makeRevisedPainter(ctx, brush, color);
  if (revised) return revised;
  if (brush.material.startsWith('metal-')) {
    const metal = new MetalStroke(ctx, brush, color);
    return { draw: (point, size, angle, _index, distance) => metal.add(point, size, angle, distance), finish: () => metal.finish() };
  }
  const ornamental = decorativeMaterials.has(brush.material);
  let last;
  let lastRun = -Infinity;
  let nextMark = 0;
  function drip(point, size, seed) {
    const length = size * (.56 + .68 * noise(seed, 59));
    const dx = size * (noise(seed, 673) - .5) * .19;
    ctx.save();
    ctx.globalAlpha = brush.flow / 100 * .91;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(.65, size * (.034 + .037 * noise(seed, 91)));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(point.x, point.y + size * .16);
    ctx.quadraticCurveTo(point.x + dx * .68, point.y + length * .65, point.x + dx, point.y + length);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(point.x + dx, point.y + length, ctx.lineWidth * .67, ctx.lineWidth * .95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function draw(point, size, angle, index, distance, speed = 1, paper = 1) {
    const theta = (brush.tilt + (brush.rotation ?? 0)) * Math.PI / 180 + (brush.follows ? angle : 0);
    const rotation = theta + (noise(index, 724) - .5) * (brush.jitter ?? 0) * Math.PI / 180;
    const alternative = ornamental ? ornamentScale(brush, index) : 1 + (noise(index, 834) - .5) * (brush.sizeJitter ?? 0) / 100;
    const scale = size * alternative;
    ctx.save();
    ctx.globalAlpha = brush.flow / 100 * (.28 + .72 * paper) * (brush.pigment === undefined ? 1 : .45 + brush.pigment * .0055);
    ctx.translate(point.x, point.y);
    ctx.rotate(rotation);
    if (ornamental) {
      ctx.scale(scale / 2, scale * brush.aspect / 2);
      markOrnament(ctx, brush, color, index);
    } else {
      const stamp = materialStamp(brush, color, index);
      const width = scale;
      const height = scale * brush.aspect;
      ctx.drawImage(stamp, -width / 2, -height / 2, width, height);
    }
    ctx.restore();
    last = { point, size, index, distance };
    if (brush.material === 'spray-drip' && index >= nextMark && (speed < .5 || noise(index, 555) > .94)) {
      drip(point, size, index);
      nextMark = index + 13;
      lastRun = distance;
    }
  }
  return {
    draw,
    finish: () => {
      if (brush.material === 'spray-drip' && last && last.distance - lastRun > last.size * .65) drip(last.point, last.size, last.index + 99);
    }
  };
}

const measure = () => document.createElementNS('http://www.w3.org/2000/svg', 'path');

export function ornamentPositions(pathData, brush, closed) {
  const path = measure();
  path.setAttribute('d', pathData);
  const total = path.getTotalLength();
  if (total < .1) return [];
  const spacing = Math.max(2, brush.size * brush.spacing / 100);
  const count = Math.min(800, Math.max(1, Math.round(total / spacing)));
  const step = closed ? total / count : spacing;
  const marks = [];
  for (let i = 0; i < (closed ? count : Math.min(800, 1 + Math.floor(total / step))); i++) {
    const t = i * step;
    const at = path.getPointAtLength(t);
    const before = path.getPointAtLength(closed && t < .8 ? total - .8 : Math.max(0, t - .8));
    const after = path.getPointAtLength(Math.min(total, t + .8));
    const angle = Math.atan2(after.y - before.y, after.x - before.x);
    const size = brush.size * ornamentScale(brush, i) / 2;
    marks.push({ x: at.x, y: at.y, angle: (brush.follows ? angle : 0) + (brush.tilt ?? 0) * Math.PI / 180, size });
  }
  return marks;
}

export function decorateCanvas(ctx, pathData, color, brush, closed) {
  const marks = ornamentPositions(pathData, brush, closed);
  for (let index = 0; index < marks.length; index++) {
    const { x, y, angle, size } = marks[index];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    markOrnament(ctx, brush, color, index);
    ctx.restore();
  }
}

export function decorateSvg(pathData, color, brush, closed) {
  const marks = ornamentPositions(pathData, brush, closed);
  return marks.map(({ x, y, angle, size }, index) => {
    const type = brush.material;
    const filled = type === 'star-fill' || type === 'star-alt' || type === 'flower';
    const scale = type === 'chain' && index % 2 ? size * .55 : size;
    const transform = `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(angle * 180 / Math.PI).toFixed(2)}) scale(${size.toFixed(3)} ${scale.toFixed(3)})`;
    const mark = type === 'pearls' ? `<circle r=".61" fill="${color}"/><circle cx="-.16" cy="-.21" r=".19" fill="#fff6e6"/>` :
      `<path d="${ornaments[type]}" fill="${filled ? color : 'none'}" stroke="${filled ? 'none' : color}" stroke-width="${ornamentWidth(brush)}" stroke-linecap="round"/>`;
    return `<g transform="${transform}">${mark}${brush.double && !filled && type !== 'pearls' ? '<g transform="translate(0 .18)">' + mark + '</g>' : ''}</g>`;
  }).join('');
}

export function validDecoration(value) {
  return value && decorativeMaterials.has(value.material) &&
    [['size', 1, 200], ['spacing', 4, 100], ['tilt', -180, 180], ['alternate', 0, 100], ['lineWeight', 10, 200]]
      .every(([key, min, max]) => Number.isFinite(value[key]) && value[key] >= min && value[key] <= max) &&
    typeof value.double === 'boolean' && typeof value.follows === 'boolean';
}
