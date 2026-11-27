import { noise } from './materials.js';

export const patternNames = {
  dots: 'Pontilhismo uniforme', stipple: 'Pontilhismo irregular', density: 'Pontilhismo de intensidade variável',
  manga: 'Retícula de mangá', benday: 'Ben-Day dots', halftone: 'Halftone', hatch: 'Hachura',
  crosshatch: 'Hachura cruzada', parallel: 'Linhas paralelas', checkered: 'Xadrez', grid: 'Quadriculado', stripes: 'Listras',
  geometry: 'Geometria', textile: 'Tecido', film: 'Granulação cinematográfica', paper: 'Papel envelhecido', print: 'Impressão vintage',
  custom: 'Padrão PNG'
};

export const patternDefaults = { spacing: 18, density: 55, size: 42, rotation: 0, scale: 100, opacity: 100, offsetX: 0, offsetY: 0, color: '#8d267a' };
export const patternFields = [
  ['spacing', 'Espaçamento (px)', 4, 120], ['density', 'Densidade (%)', 1, 100], ['size', 'Tamanho (%)', 1, 100],
  ['rotation', 'Rotação (°)', -180, 180], ['scale', 'Escala (%)', 25, 400], ['opacity', 'Opacidade (%)', 1, 100],
  ['offsetX', 'Deslocamento X', -1600, 1600], ['offsetY', 'Deslocamento Y', -1600, 1600]
];

const tileCache = new Map();
const tileSpan = 96;

function dots(ctx, cell, width, type, size, density) {
  const columns = Math.round(width / cell);
  for (let row = 0; row < columns; row++) {
    for (let col = 0; col < columns; col++) {
      const irregular = type === 'stipple' || type === 'density';
      if (irregular && noise(col + 77, row) > density) continue;
      const x = col * cell + cell * (irregular ? .16 + .68 * noise(col, row + 18) : .50);
      const y = row * cell + cell * (irregular ? .16 + .68 * noise(col + 82, row) : .50);
      const growth = type === 'density' ? .26 + .71 * noise(col, row + 23) : type === 'halftone'
        ? .21 + .75 * (.5 + .5 * Math.sin((col + .34) / columns * Math.PI * 2)) : 1;
      const radius = cell * .43 * size * growth * (irregular ? .25 + .64 * noise(row, col) : .5 + density * .5);
      ctx.beginPath();
      if (type === 'manga') {
        ctx.moveTo(x, y - radius); ctx.lineTo(x + radius, y); ctx.lineTo(x, y + radius); ctx.lineTo(x - radius, y); ctx.fill();
      } else {
        ctx.ellipse(x, y, radius, type === 'benday' ? radius * .75 : radius, type === 'benday' ? .6 : 0, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }
}

function lines(ctx, cell, width, p) {
  const thickness = Math.max(.3, cell * p.size / 100 * (p.type === 'stripes' ? .70 : .18));
  ctx.lineWidth = thickness;
  ctx.beginPath();
  for (let coordinate = 0; coordinate <= width * 2; coordinate += cell) {
    if (p.type === 'parallel' || p.type === 'stripes') {
      if (coordinate <= width) { ctx.moveTo(0, coordinate); ctx.lineTo(width, coordinate); }
    } else if (p.type === 'grid') {
      if (coordinate <= width) {
        ctx.moveTo(0, coordinate); ctx.lineTo(width, coordinate); ctx.moveTo(coordinate, 0); ctx.lineTo(coordinate, width);
      }
    } else {
      ctx.moveTo(0, coordinate); ctx.lineTo(coordinate, 0);
      ctx.moveTo(coordinate - width, width); ctx.lineTo(width, coordinate - width);
      if (p.type === 'crosshatch') {
        ctx.moveTo(0, coordinate - width); ctx.lineTo(width, coordinate);
      }
    }
  }
  ctx.globalAlpha = .16 + p.density / 119;
  ctx.stroke();
}

function surface(ctx, width, p) {
  const grain = Math.round(p.density * 12);
  const type = p.type;
  for (let i = 0; i < grain; i++) {
    const x = width * noise(i, 43);
    const y = width * noise(i, 545);
    const cluster = type === 'paper' ? .28 + .72 * (Math.sin(x * .12 + Math.cos(y * .09) * 2.46) ** 2) : 1;
    ctx.globalAlpha = cluster * (type === 'film' ? .18 + .63 * noise(i, 69) : .028 + .31 * noise(i, 325));
    const radius = (.25 + 1.64 * noise(i, 3)) * (.28 + p.size / 85);
    ctx.fillRect(x, y, type === 'print' ? radius * 2.6 : radius, type === 'paper' ? radius * 3.3 : radius);
  }
  if (type === 'paper') {
    ctx.globalAlpha = .14;
    ctx.fillRect(0, 0, width, width);
  }
}

function buildTile(p, image) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = tileSpan;
  const ctx = tile.getContext('2d');
  if (image) {
    ctx.drawImage(image, 0, 0, tileSpan, tileSpan);
    return tile;
  }
  const count = Math.round(tileSpan / 16);
  const cell = tileSpan / count;
  ctx.fillStyle = ctx.strokeStyle = p.color;
  if (['dots', 'stipple', 'density', 'manga', 'benday', 'halftone'].includes(p.type)) {
    dots(ctx, cell, tileSpan, p.type, p.size / 100, p.density / 100);
  } else if (['hatch', 'crosshatch', 'parallel', 'grid', 'stripes'].includes(p.type)) {
    lines(ctx, cell, tileSpan, p);
  } else if (['film', 'paper', 'print'].includes(p.type)) {
    surface(ctx, tileSpan, p);
  } else {
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        const x = col * cell;
        const y = row * cell;
        ctx.globalAlpha = .13 + p.density / 116;
        if (p.type === 'checkered') {
          if ((row + col) % 2 === 0) ctx.fillRect(x, y, cell, cell);
        } else if (p.type === 'textile') {
          ctx.globalAlpha *= .76;
          const t = Math.max(1.2, cell * p.size / 100 * .57);
          ctx.fillRect(x + cell * .25, y, t, cell);
          ctx.fillRect(x, y + cell * .30, cell, t * .71);
        } else {
          const r = cell * (.2 + p.size / 230);
          ctx.beginPath(); ctx.moveTo(x + cell / 2, y + cell / 2 - r); ctx.lineTo(x + cell / 2 + r, y + cell / 2);
          ctx.lineTo(x + cell / 2, y + cell / 2 + r); ctx.lineTo(x + cell / 2 - r, y + cell / 2); ctx.fill();
        }
      }
    }
  }
  return tile;
}

export function canvasPattern(ctx, settings, image) {
  const p = { ...patternDefaults, ...settings };
  const key = [p.type, p.color, p.density, p.size].join(':');
  let tile = image ? null : tileCache.get(key);
  if (!tile) {
    tile = buildTile(p, image);
    if (!image) {
      if (tileCache.size >= 32) tileCache.delete(tileCache.keys().next().value);
      tileCache.set(key, tile);
    }
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  const scale = p.scale / 100 * p.spacing / 16;
  pattern.setTransform(new DOMMatrix().translate(p.offsetX, p.offsetY).rotate(p.rotation).scale(scale));
  return pattern;
}

export function drawPattern(ctx, settings, width, height, image) {
  const p = { ...patternDefaults, ...settings };
  ctx.save();
  if (p.clip) ctx.clip(new Path2D(p.clip), 'evenodd');
  ctx.globalAlpha = p.opacity / 100;
  ctx.fillStyle = canvasPattern(ctx, p, image);
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function refreshPattern(layer) {
  layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  drawPattern(layer.ctx, layer.pattern, layer.canvas.width, layer.canvas.height, layer.patternImage);
  layer.bitmap = null;
}

export function validPattern(value) {
  if (!value || !Object.hasOwn(patternNames, value.type) || !/^#[\da-f]{6}([\da-f]{2})?$/i.test(value.color)) return false;
  if (!patternFields.every(([key, , min, max]) => typeof value[key] === 'number' && value[key] >= min && value[key] <= max)) return false;
  if (value.clip !== undefined && (typeof value.clip !== 'string' || value.clip.length > 530000 || !/^[MLCHVZ\d.e+\-\s]+$/i.test(value.clip))) return false;
  return value.type !== 'custom' || typeof value.asset === 'string' && value.asset.length <= 180000 && /^data:image\/png;base64,iVBORw0KGgo/.test(value.asset);
}
