export const PAPER = '#fff9ef';
export const MAX_LAYERS = 12;
export const MAX_SIDE = 1600;
export const brushes = {
  esboco: { label: 'Esboço', icon: 'sketch', key: 'p', size: 8, opacity: 62, texture: 1 },
  lapis: { label: 'Lápis', icon: 'pencil', key: 'l', size: 7, opacity: 84, texture: 2 },
  caneta: { label: 'Caneta', icon: 'pen', key: 'b', size: 12, opacity: 100 },
  tinta: { label: 'Tinta', icon: 'brush', key: 'i', size: 31, opacity: 100, velocity: true },
  cobertura: { label: 'Cobertura', icon: 'fill', key: 'c', size: 70, opacity: 100 },
  borracha: { label: 'Borracha', icon: 'eraser', key: 'e', size: 36, opacity: 100, erase: true },
  cor: { label: 'Conta-gotas', icon: 'eyedropper', key: 'k' },
  mao: { label: 'Mão', icon: 'hand', key: 'h' }
};

export const clamp = (number, min, max) => Math.min(max, Math.max(min, number));

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function mergeBounds(a, b) {
  if (!a) return b;
  if (!b) return a;
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) };
}

export function layerFor(project, name, options = {}) {
  const canvas = makeCanvas(project.width, project.height);
  return {
    id: crypto.randomUUID(), name, visible: true, locked: false, opacity: 1,
    canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }), bitmap: null,
    ...options
  };
}

export function createProject(name = 'Sem título', width = 1280, height = 960) {
  const project = { id: crypto.randomUUID(), name, width, height, updated: 0 };
  project.layers = [layerFor(project, 'Camada 1')];
  project.activeId = project.layers[0].id;
  return project;
}

function tipStyle(ctx, color, density) {
  if (!density) return color;
  const tile = makeCanvas(24, 24);
  const tileCtx = tile.getContext('2d');
  tileCtx.fillStyle = color;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const hash = Math.imul((x + 41) ^ Math.imul(y + 137, 1073676287), 1747631) >>> 0;
      if (((hash ^ (hash >>> 12)) >>> 0) < (density === 1 ? 0xc1000000 : 0xf1000000)) {
        tileCtx.fillRect(x, y, 1, 1);
      }
    }
  }
  return ctx.createPattern(tile, 'repeat');
}

export class Trail {
  constructor(ctx, start, settings, brush) {
    this.ctx = ctx;
    this.settings = settings;
    this.brush = brush;
    this.style = tipStyle(ctx, settings.color, brush.texture);
    this.previous = this.filtered = this.raw = start;
    this.weight = 1;
    this.position = { ...start, radius: settings.size / 2 };
    this.bounds = null;
    this.damage = null;
    this.mark(this.position);
  }

  mark(start, end = start, control = start) {
    const { ctx } = this;
    const radius = Math.max(start.radius, end.radius);
    const x = Math.floor(Math.min(start.x, end.x, control.x) - radius - 2);
    const y = Math.floor(Math.min(start.y, end.y, control.y) - radius - 2);
    const right = Math.ceil(Math.max(start.x, end.x, control.x) + radius + 2);
    const bottom = Math.ceil(Math.max(start.y, end.y, control.y) + radius + 2);
    const bounds = { x: Math.max(0, x), y: Math.max(0, y), right: Math.min(ctx.canvas.width, right), bottom: Math.min(ctx.canvas.height, bottom) };
    if (bounds.x >= bounds.right || bounds.y >= bounds.bottom) return;
    this.bounds = mergeBounds(this.bounds, bounds);
    this.damage = mergeBounds(this.damage, bounds);
    ctx.fillStyle = this.style;
    ctx.strokeStyle = this.style;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (start === end) {
      ctx.arc(start.x, start.y, start.radius, 0, 2 * Math.PI);
      ctx.fill();
      return;
    }
    if (!this.brush.velocity) {
      ctx.lineWidth = radius * 2;
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
      ctx.stroke();
      return;
    }
    const length = Math.hypot(control.x - start.x, control.y - start.y) + Math.hypot(end.x - control.x, end.y - control.y);
    const steps = Math.max(1, Math.ceil(length / Math.max(.65, Math.min(start.radius, end.radius))));
    for (let index = 1; index <= steps; index++) {
      const t = index / steps;
      const inverse = 1 - t;
      const x = inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x;
      const y = inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y;
      const r = start.radius + (end.radius - start.radius) * t;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  move(point, end = false) {
    const distance = Math.hypot(point.x - this.raw.x, point.y - this.raw.y);
    const elapsed = clamp(point.time - this.raw.time, 4, 45);
    if (distance < .05 && !end) return;
    const follow = end ? 1 : 1 - this.settings.smoothing * .0084;
    const next = {
      x: this.filtered.x + (point.x - this.filtered.x) * follow,
      y: this.filtered.y + (point.y - this.filtered.y) * follow
    };
    if (this.brush.velocity && !end) {
      const target = 1.14 - Math.min(.73, distance * this.settings.scale / elapsed * .26);
      this.weight += (target - this.weight) * .34;
    }
    const position = {
      x: end ? next.x : (next.x + this.filtered.x) / 2,
      y: end ? next.y : (next.y + this.filtered.y) / 2,
      radius: Math.max(.36, this.settings.size * this.weight / 2)
    };
    if (Math.hypot(position.x - this.position.x, position.y - this.position.y) >= .02) {
      this.mark(this.position, position, this.filtered);
    }
    this.position = position;
    this.raw = point;
    this.filtered = next;
  }

  takeDamage() {
    const bounds = this.damage;
    this.damage = null;
    return bounds;
  }
}

export class History {
  constructor() {
    this.undoStack = [];
    this.redoStack = [];
    this.bytes = 0;
  }

  push(action) {
    this.bytes -= this.redoStack.reduce((size, item) => size + item.bytes, 0);
    this.redoStack.length = 0;
    this.undoStack.push(action);
    this.bytes += action.bytes;
    while (this.undoStack.length > 1 && (this.bytes > 44 * 1024 * 1024 || this.undoStack.length > 45)) {
      this.bytes -= this.undoStack.shift().bytes;
    }
  }

  undo() {
    const action = this.undoStack.pop();
    if (!action) return;
    action.undo();
    this.redoStack.push(action);
  }

  redo() {
    const action = this.redoStack.pop();
    if (!action) return;
    action.redo();
    this.undoStack.push(action);
  }
}

function rectArguments(bounds) {
  return [bounds.x, bounds.y, bounds.right - bounds.x, bounds.bottom - bounds.y];
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.ink = makeCanvas(1, 1);
    this.inkCtx = this.ink.getContext('2d');
    this.preview = makeCanvas(1, 1);
    this.previewCtx = this.preview.getContext('2d');
  }

  setProject(project) {
    this.project = project;
    this.stroke = null;
    for (const canvas of [this.canvas, this.ink, this.preview]) {
      canvas.width = project.width;
      canvas.height = project.height;
    }
    this.render();
  }

  start(layer, point, settings, brush) {
    const trail = new Trail(this.inkCtx, point, settings, brush);
    this.stroke = { layer, trail, settings, brush };
  }

  render(bounds = { x: 0, y: 0, right: this.project.width, bottom: this.project.height }) {
    if (!bounds) return;
    const area = rectArguments(bounds);
    const { ctx, stroke } = this;
    ctx.clearRect(...area);
    for (const layer of this.project.layers) {
      if (!layer.visible || layer.opacity === 0) continue;
      let source = layer.canvas;
      if (stroke?.layer === layer) {
        this.previewCtx.clearRect(...area);
        this.previewCtx.drawImage(source, ...area, ...area);
        this.overlay(this.previewCtx, area);
        source = this.preview;
      }
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(source, ...area, ...area);
    }
    ctx.globalAlpha = 1;
  }

  overlay(ctx, area) {
    ctx.save();
    ctx.globalAlpha = this.stroke.settings.opacity / 100;
    ctx.globalCompositeOperation = this.stroke.brush.erase ? 'destination-out' : 'source-over';
    ctx.drawImage(this.ink, ...area, ...area);
    ctx.restore();
  }

  finish(point, history) {
    if (!this.stroke) return false;
    const { layer, trail } = this.stroke;
    if (point) trail.move(point, true);
    if (!trail.bounds) {
      this.stroke = null;
      return false;
    }
    const area = rectArguments(trail.bounds);
    if (point) {
      const before = layer.ctx.getImageData(...area);
      this.overlay(layer.ctx, area);
      const after = layer.ctx.getImageData(...area);
      const restore = (pixels) => {
        layer.ctx.putImageData(pixels, area[0], area[1]);
        layer.bitmap = null;
      };
      history.push({ undo: () => restore(before), redo: () => restore(after), bytes: before.data.byteLength + after.data.byteLength });
      layer.bitmap = null;
    }
    this.stroke = null;
    this.inkCtx.clearRect(...area);
    this.render(trail.bounds);
    return Boolean(point);
  }
}
