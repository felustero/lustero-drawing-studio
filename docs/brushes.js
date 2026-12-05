import { maskPixels, sampleMask } from './masks.js';
import { studioPresets } from './brush-collection.js';
import { decorativeMaterials, followsRibbon, makeMaterialPainter, noise } from './materials.js';

const preset = (label, category, tip, size, opacity, parameters = {}) => ({
  label, category, tip, size, opacity, spacing: 16, flow: 72, hardness: 80, scatter: 0,
  grain: 0, tilt: 0, velocity: 0, smoothing: 34, aspect: 1, ...parameters
});

export const presets = {
  hb: preset('Lápis HB', 'Esboço', 'graphite', 8, 80, { spacing: 15, flow: 32, grain: 69, hardness: 72 }),
  b2: preset('Lápis 2B', 'Esboço', 'graphite', 13, 88, { spacing: 18, flow: 54, grain: 58, hardness: 58, aspect: .8 }),
  b6: preset('Lápis 6B', 'Esboço', 'graphite', 23, 93, { flow: 69, grain: 49, hardness: 24, aspect: .59, tilt: 28 }),
  lapiseira: preset('Lapiseira', 'Esboço', 'solid', 4, 85, { flow: 100, hardness: 100, smoothing: 22 }),
  texturizado: preset('Lápis texturizado', 'Esboço', 'flecks', 20, 90, { grain: 83, flow: 53, spacing: 25, scatter: 18, aspect: .7 }),
  carvao: preset('Carvão', 'Esboço', 'charcoal', 43, 93, { grain: 85, hardness: 39, flow: 46, spacing: 23, scatter: 23, aspect: .84 }),
  g: preset('Caneta G', 'Contorno', 'solid', 14, 100, { flow: 100, hardness: 100, velocity: 82, smoothing: 49, taper: .8 }),
  bico: preset('Bico de pena', 'Contorno', 'chisel', 20, 100, { hardness: 100, flow: 100, aspect: .23, tilt: 34, spacing: 8 }),
  tecnica: preset('Caneta técnica', 'Contorno', 'solid', 12, 100, { flow: 100, hardness: 100 }),
  variavel: preset('Caneta de espessura variável', 'Contorno', 'solid', 25, 100, { flow: 100, hardness: 100, velocity: 100, smoothing: 50, aspect: .88 }),
  nanquim: preset('Pincel de nanquim', 'Contorno', 'bristle', 30, 100, { grain: 30, flow: 86, aspect: .41, tilt: -12, velocity: 86, follows: true }),
  rubber: preset('Caneta Rubber Hose', 'Contorno', 'solid', 18, 100, { flow: 100, hardness: 100, velocity: 16, smoothing: 67 }),
  marcador: preset('Marcador', 'Pintura', 'chisel', 42, 53, { spacing: 9, flow: 100, hardness: 100, aspect: .52, tilt: -35 }),
  redondo: preset('Pincel redondo', 'Pintura', 'solid', 39, 98, { flow: 75, hardness: 70, velocity: 51 }),
  chato: preset('Pincel chato', 'Pintura', 'bristle', 53, 100, { grain: 30, flow: 94, hardness: 85, aspect: .38, tilt: 72, follows: true }),
  guache: preset('Guache', 'Pintura', 'gouache', 57, 100, { grain: 24, flow: 82, hardness: 83, spacing: 19 }),
  aquarela: preset('Aquarela simulada', 'Pintura', 'wash', 73, 71, { grain: 67, flow: 17, hardness: 42, spacing: 13, scatter: 10 }),
  pastel: preset('Pastel', 'Pintura', 'flecks', 50, 85, { grain: 67, flow: 77, hardness: 37, spacing: 27, scatter: 24, aspect: .64, tilt: -27 }),
  seca: preset('Tinta seca', 'Pintura', 'bristle', 62, 95, { grain: 88, flow: 70, hardness: 77, spacing: 29, scatter: 8, aspect: .28, follows: true }),
  aero: preset('Aerógrafo suave', 'Acabamento', 'solid', 88, 80, { flow: 14, hardness: 0, spacing: 22 }),
  aeroduro: preset('Aerógrafo duro', 'Acabamento', 'solid', 59, 88, { flow: 22, hardness: 56, spacing: 20 }),
  esfumar: preset('Esfumador', 'Acabamento', 'solid', 65, 82, { hardness: 20, flow: 57, spacing: 24, smudge: true }),
  textura: preset('Pincel de textura', 'Acabamento', 'spatter', 75, 90, { grain: 71, flow: 77, scatter: 37, spacing: 43, aspect: .82 }),
  dura: preset('Borracha dura', 'Acabamento', 'solid', 36, 100, { flow: 100, hardness: 100, erase: true }),
  suave: preset('Borracha suave', 'Acabamento', 'solid', 70, 82, { flow: 34, hardness: 5, erase: true }),
  ...studioPresets
};

export const paintTools = {
  esboco: { label: 'Esboço', icon: 'sketch', key: 'p', initial: 'hb' },
  lapis: { label: 'Lápis', icon: 'pencil', key: 'l', initial: 'b2' },
  caneta: { label: 'Caneta', icon: 'pen', key: 'b', initial: 'tecnica' },
  tinta: { label: 'Tinta', icon: 'brush', key: 'i', initial: 'guache' },
  borracha: { label: 'Borracha', icon: 'eraser', key: 'e', initial: 'dura' },
  formas: { label: 'Formas', icon: 'shape', key: 'u' },
  objetos: { label: 'Objetos e nós', icon: 'nodes', key: 'v' },
  gradiente: { label: 'Gradiente', icon: 'gradient', key: 'g' },
  selecao: { label: 'Seleção', icon: 'selection', key: 'm' },
  liquify: { label: 'Liquefação', icon: 'nodes', key: 'q' },
  balde: { label: 'Balde', icon: 'fill', key: 'f' },
  cor: { label: 'Conta-gotas', icon: 'eyedropper', key: 'k' },
  mao: { label: 'Mão', icon: 'hand', key: 'h' }
};

export const brushFields = [
  ['size', 'Espessura', 1, 200], ['opacity', 'Opacidade', 1, 100], ['spacing', 'Espaçamento', 4, 100],
  ['flow', 'Fluxo', 1, 100], ['hardness', 'Dureza', 0, 100], ['scatter', 'Dispersão', 0, 100],
  ['grain', 'Granulação', 0, 100], ['tilt', 'Inclinação', -180, 180],
  ['velocity', 'Variação por velocidade', 0, 100], ['smoothing', 'Suavização', 0, 100]
];

export const tipNames = {
  solid: 'Lisa', graphite: 'Grafite', chisel: 'Chanfrada', bristle: 'Cerdas', charcoal: 'Carvão',
  flecks: 'Granulada', gouache: 'Guache', wash: 'Lavagem', spatter: 'Salpicos'
};

const resolution = 72;
const cache = new Map();
export const limit = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function tipAlpha(tip, x, y, px, py, hardness, grain) {
  const rough = noise(px, py);
  const cluster = noise(px >> 2, py >> 2);
  const radius = tip === 'chisel' ? Math.max(Math.abs(x), Math.abs(y)) :
    tip === 'bristle' ? Math.hypot(x * .86, y) : Math.hypot(x, y);
  const edge = limit((1 - radius) / Math.max(.035, 1 - hardness));
  if (!edge) return 0;
  switch (tip) {
    case 'graphite': return edge * (1 - grain * (.18 + .82 * rough)) * (rough > grain * .43 ? 1 : .16);
    case 'charcoal': return edge * (rough * .48 + cluster * .52 > grain * .58 ? .83 : .04);
    case 'flecks': return edge * (rough > .14 + grain * .55 ? .45 + cluster * .55 : 0);
    case 'gouache': return edge * (.84 + rough * .16) * (1 - grain * cluster * .46);
    case 'wash': return edge * (.34 + grain * cluster * .24 + Math.exp(-((radius - .76) ** 2) * 120) * .65);
    case 'bristle': return edge * (noise(py >> 1, 713) * .82 + rough * .18 > grain * .81 ? .85 + rough * .15 : .04);
    case 'spatter': return edge * (cluster > .67 && rough > grain * .62 ? .85 : 0);
    default: return edge * (1 - grain * rough);
  }
}

export function stampFor(brush, color) {
  const key = [brush.tip, brush.hardness, brush.grain, color, brush.customTip].join(':');
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(resolution, resolution);
  const rgb = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16));
  const hardness = brush.hardness / 100;
  const grain = brush.grain / 100;
  const mask = maskPixels(brush.customTip);
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const index = (y * resolution + x) * 4;
      const radiusX = (x + .5) * 2 / resolution - 1;
      const radiusY = (y + .5) * 2 / resolution - 1;
      image.data[index] = rgb[0];
      image.data[index + 1] = rgb[1];
      image.data[index + 2] = rgb[2];
      image.data[index + 3] = 255 * (mask ? sampleMask(mask, (x + .5) / resolution, (y + .5) / resolution)
        : tipAlpha(brush.tip, radiusX, radiusY, x, y, hardness, grain));
    }
  }
  ctx.putImageData(image, 0, 0);
  if (cache.size >= 48) cache.delete(cache.keys().next().value);
  cache.set(key, canvas);
  return canvas;
}

export class Dabs {
  constructor(ctx, brush, settings) {
    this.ctx = ctx;
    this.brush = brush;
    this.settings = settings;
    this.index = 0;
    this.remaining = 0;
    this.previous = null;
    this.pickup = null;
    this.smudgeCanvas = brush.smudge ? document.createElement('canvas') : null;
    this.painter = brush.material ? makeMaterialPainter(ctx, brush, settings.color) : null;
    this.ribbon = followsRibbon(brush);
    this.oriented = this.painter && (this.ribbon || decorativeMaterials.has(brush.material) || brush.material.startsWith('metal-') || brush.follows);
    this.stamp = this.painter ? null : stampFor(brush, settings.color);
    this.alternateStamp = this.painter || !brush.altTip ? null : stampFor({ ...brush, customTip: brush.altTip }, settings.color);
    this.paper = maskPixels(brush.paperTip);
    this.traveled = 0;
  }

  dab(point, size, angle, distance = 0, velocity = 0) {
    const { ctx, brush } = this;
    const index = this.index++;
    const shift = brush.scatter / 100 * size * .48;
    const x = point.x + shift * (2 * noise(index, 834) - 1);
    const y = point.y + shift * (2 * noise(236, index) - 1);
    const width = size * (1 + (noise(index, 456) - .5) * (brush.sizeJitter ?? 0) / 100);
    const height = width * brush.aspect;
    if (x + size < 0 || y + size < 0 || x - size > ctx.canvas.width || y - size > ctx.canvas.height) return;
    const contact = this.paper ? sampleMask(this.paper, ((x % 96) + 96) % 96 / 96, ((y % 96) + 96) % 96 / 96) : 1;
    if (this.painter) {
      this.painter.draw({ x, y }, size, angle, index, distance, velocity, contact);
      return;
    }
    let stamp = this.alternateStamp && index % 2 ? this.alternateStamp : this.stamp;
    if (brush.smudge) {
      const radius = Math.max(2, Math.ceil(size / 2));
      const current = { x: Math.round(x), y: Math.round(y) };
      const previous = this.pickup;
      this.pickup = current;
      if (!previous || !this.settings.source) return;
      const sample = this.smudgeCanvas;
      const side = radius * 2;
      if (sample.width !== side || sample.height !== side) sample.width = sample.height = side;
      const sampleCtx = sample.getContext('2d');
      sampleCtx.clearRect(0, 0, side, side);
      sampleCtx.globalCompositeOperation = 'source-over';
      sampleCtx.drawImage(this.settings.source, radius - previous.x, radius - previous.y);
      sampleCtx.drawImage(ctx.canvas, radius - previous.x, radius - previous.y);
      sampleCtx.globalCompositeOperation = 'destination-in';
      sampleCtx.drawImage(this.stamp, 0, 0, side, side);
      stamp = sample;
    }
    ctx.save();
    ctx.globalAlpha = brush.flow / 100 * (.28 + .72 * contact) * (brush.pigment === undefined ? 1 : .45 + brush.pigment * .0055);
    ctx.translate(x, y);
    const orientation = point.nibAngle ?? (brush.follows ? angle : 0);
    ctx.rotate((brush.tilt + (brush.rotation ?? 0) + (noise(index, 29) - .5) * (brush.jitter ?? 0)) * Math.PI / 180 + orientation);
    ctx.drawImage(stamp, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  step(size) {
    const spacing = this.ribbon ? Math.min(11, this.brush.spacing * .24) : this.brush.spacing;
    return Math.max(.52, size * spacing / 100);
  }

  move(point, size, velocity = 0) {
    if (!this.previous) {
      if (!this.oriented) this.dab(point, size, 0);
      this.previous = { ...point, size };
      this.remaining = this.step(size);
      return;
    }
    const dx = point.x - this.previous.x;
    const dy = point.y - this.previous.y;
    const distance = Math.hypot(dx, dy);
    if (distance < .001) return;
    const angle = Math.atan2(dy, dx);
    if (this.oriented && this.index === 0) this.dab(this.previous, this.previous.size, angle, 0, velocity);
    let traveled = this.remaining;
    while (traveled <= distance) {
      const fraction = traveled / distance;
      const diameter = this.previous.size + (size - this.previous.size) * fraction;
      this.dab({ x: this.previous.x + dx * fraction, y: this.previous.y + dy * fraction,
        nibAngle: point.nibAngle ?? this.previous.nibAngle }, diameter, angle, this.traveled + traveled, velocity);
      traveled += this.step(diameter);
    }
    this.traveled += distance;
    this.angle = angle;
    this.remaining = traveled - distance;
    this.previous = { ...point, size };
  }

  finish() {
    if (!this.painter || !this.previous) return;
    const endpoint = this.ribbon || this.brush.material.startsWith('metal-');
    if (this.index === 0 || endpoint && this.traveled > .02) {
      this.dab(this.previous, this.previous.size, this.angle ?? 0, this.traveled);
    }
    this.painter.finish();
  }
}
