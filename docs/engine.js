import { hexColor, rgba } from './colors.js';
import { canvasPattern } from './patterns.js';
import { brushDamage } from './materials.js';
import { Dabs } from './brushes.js';
import { AdaptiveStroke } from './smart-stroke.js';
import { InkDynamics, canUseDynamicInk } from './dynamic-ink.js';
import { clippingBase, layerGroup } from './layer-effects.js';

export const PAPER = '#fff9ef';
export const MAX_LAYERS = 12;
export const MAX_SIDE = 1600;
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

export class Trail {
  constructor(ctx, start, settings, brush) {
    this.ctx = ctx;
    this.settings = settings;
    if (brush.mix && settings.secondary) {
      const other = rgba(settings.secondary);
      const color = hexColor(...rgba(settings.color).slice(0, 3).map((value, index) =>
        value + (other[index] - value) * brush.mix / 100));
      this.settings = { ...settings, color };
    }
    this.brush = { tip: 'solid', hardness: 100, flow: 100, aspect: 1, scatter: 0, grain: 0, spacing: 12, tilt: 0, ...brush };
    const { tip, hardness, flow, aspect, scatter, grain, velocity, erase, spacing, smudge, taper } = this.brush;
    this.damageScale = brushDamage(this.brush);
    this.pattern = this.brush.pattern ? canvasPattern(ctx, {
      type: this.brush.pattern, ...this.brush.patternSettings, color: settings.color
    }, this.brush.patternImage) : null;
    if (brush.dynamicInk && canUseDynamicInk(brush)) {
      this.dynamics = new InkDynamics(brush.dynamicInk, settings.size, start.pressure, settings.finalInkLength);
      if (settings.finalInkLength === undefined) {
        this.inkSamples = [start];
        this.inkWidths = [[0, this.dynamics.current]];
      }
    }
    this.continuous = this.pattern || !this.dynamics && !settings.penInput && !this.brush.material && !brush.customTip && !brush.altTip && !brush.paperTip && !brush.jitter && !brush.pigment && !brush.startTaper && !brush.endTaper && tip === 'solid' && hardness === 100 && flow === 100 && aspect === 1 && !scatter && !grain && !velocity && !smudge && !taper && spacing <= 20;
    if (!this.continuous) this.dabs = new Dabs(ctx, this.brush, { ...this.settings, color: erase ? '#000000' : this.settings.color });
    this.filtered = this.raw = start;
    if (settings.adaptive) this.adaptive = new AdaptiveStroke(start, settings.smoothing, settings.scale);
    this.weight = 1;
    this.pressure = start.pressure;
    this.length = 0;
    const entry = (1 - (brush.startTaper === undefined ? taper ?? 0 : brush.startTaper / 100) * .57) * this.pressureFactor();
    this.position = { ...start, radius: settings.size * (this.dynamics?.thickness(0) ?? entry) / 2 };
    this.bounds = null;
    this.damage = null;
    this.mark(this.position);
  }

  mark(start, end = start, control = start) {
    const { ctx } = this;
    const radius = Math.max(start.radius, end.radius) * (1.47 + this.brush.scatter / 100 + this.damageScale);
    const x = Math.floor(Math.min(start.x, end.x, control.x) - radius - 2);
    const y = Math.floor(Math.min(start.y, end.y, control.y) - radius - 2);
    const right = Math.ceil(Math.max(start.x, end.x, control.x) + radius + 2);
    const bottom = Math.ceil(Math.max(start.y, end.y, control.y) + radius + 2);
    const bounds = { x: Math.max(0, x), y: Math.max(0, y), right: Math.min(ctx.canvas.width, right), bottom: Math.min(ctx.canvas.height, bottom) };
    if (bounds.x >= bounds.right || bounds.y >= bounds.bottom) return;
    this.bounds = mergeBounds(this.bounds, bounds);
    this.damage = mergeBounds(this.damage, bounds);
    if (this.continuous) {
      ctx.fillStyle = ctx.strokeStyle = this.pattern ?? this.settings.color;
      ctx.beginPath();
      if (start === end) {
        ctx.arc(start.x, start.y, start.radius, 0, 2 * Math.PI);
        ctx.fill();
      } else {
        ctx.lineCap = 'round';
        ctx.lineWidth = start.radius * 2;
        ctx.moveTo(start.x, start.y);
        ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
        ctx.stroke();
      }
      return;
    }
    if (start === end) {
      this.dabs.move(start, start.radius * 2);
      return;
    }
    const length = Math.hypot(control.x - start.x, control.y - start.y) + Math.hypot(end.x - control.x, end.y - control.y);
    const steps = Math.max(1, Math.ceil(length / Math.max(1, Math.min(start.radius, end.radius) * .6)));
    for (let index = 1; index <= steps; index++) {
      const t = index / steps;
      const inverse = 1 - t;
      this.dabs.move({
        x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x,
        y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y,
        nibAngle: end.nibAngle ?? start.nibAngle
      }, (start.radius + (end.radius - start.radius) * t) * 2, this.speed);
    }
  }

  pressureFactor() {
    return this.pressure === undefined ? 1 : .22 + .78 * this.pressure;
  }

  move(point, end = false) {
    const distance = Math.hypot(point.x - this.raw.x, point.y - this.raw.y);
    const elapsed = clamp(point.time - this.raw.time, 4, 45);
    if (distance < .05 && !end) return;
    this.speed = distance * (this.settings.scale ?? 1) / elapsed;
    const follow = end ? 1 : 1 - this.settings.smoothing * .0084;
    const next = this.adaptive?.move(point, end) ?? {
      x: this.filtered.x + (point.x - this.filtered.x) * follow,
      y: this.filtered.y + (point.y - this.filtered.y) * follow
    };
    if (this.brush.velocity && !end) {
      const target = 1.14 - Math.min(.73, distance * (this.settings.scale ?? 1) / elapsed * .33);
      this.weight += (1 + (target - 1) * this.brush.velocity / 100 - this.weight) * .38;
    }
    this.length += distance;
    if (point.pressure !== undefined) this.pressure = point.pressure;
    if (this.dynamics) {
      this.dynamics.update(this.speed, elapsed, this.pressure);
      this.inkSamples?.push(point);
      this.inkWidths?.push([this.length, this.dynamics.current]);
      if (this.inkSamples?.length > 8192) this.inkSamples = this.inkWidths = null;
    }
    const taper = this.brush.taper ?? 0;
    const startTaper = this.brush.startTaper === undefined ? taper : this.brush.startTaper / 100;
    const endTaper = this.brush.endTaper === undefined ? taper : this.brush.endTaper / 100;
    const entry = 1 - startTaper * .6 * Math.max(0, 1 - this.length / Math.max(2, this.settings.size * 3));
    const exit = end ? 1 - endTaper * .51 : 1;
    const ratio = this.dynamics?.thickness(this.length, undefined, undefined, end) ??
      this.weight * this.pressureFactor() * Math.min(entry, exit);
    const position = {
      x: end || next.corner ? next.x : (next.x + this.filtered.x) / 2,
      y: end || next.corner ? next.y : (next.y + this.filtered.y) / 2,
      radius: Math.max(.36, this.settings.size * ratio / 2),
      nibAngle: point.nibAngle
    };
    if (Math.hypot(position.x - this.position.x, position.y - this.position.y) >= .02) {
      this.mark(this.position, position, this.filtered);
    }
    this.position = position;
    this.raw = point;
    this.filtered = next;
    if (end) this.dabs?.finish();
  }

  inkContour() {
    if (!this.inkWidths?.length || this.length < 2) return undefined;
    const weights = [];
    let index = 1;
    for (let step = 0; step <= 32; step++) {
      const where = this.length * step / 32;
      while (index < this.inkWidths.length - 1 && this.inkWidths[index][0] < where) index++;
      const [start, a] = this.inkWidths[index - 1];
      const [end, b] = this.inkWidths[index];
      const value = a + (b - a) * clamp((where - start) / Math.max(.001, end - start), 0, 1);
      weights.push(this.dynamics.thickness(where, value, this.length));
    }
    return { cap: this.brush.dynamicInk.cap, weights };
  }

  takeDamage() {
    const bounds = this.damage;
    this.damage = null;
    return bounds;
  }
}

// Refine the terminal taper from the same pointer samples, without moving the geometry.
export function finishInk(ctx, strokes, clearAll = false) {
  const pairs = strokes.filter(([trail]) => trail);
  for (const [trail, point] of pairs) trail.move(point, true);
  let bounds = pairs.reduce((result, [trail]) => mergeBounds(result, trail.bounds), null);
  if (!bounds || !pairs.every(([trail]) => trail.inkSamples && trail.length > 2) ||
    !pairs.some(([trail]) => trail.brush.dynamicInk.end || trail.brush.dynamicInk.cap === 'point')) return bounds;
  if (clearAll) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  else ctx.clearRect(...rectArguments(bounds));
  for (const [trail] of pairs) {
    const points = trail.inkSamples;
    const finished = new Trail(ctx, points[0], { ...trail.settings, finalInkLength: trail.length }, trail.brush);
    for (let index = 1; index < points.length; index++) finished.move(points[index], index === points.length - 1);
    bounds = mergeBounds(bounds, finished.bounds);
  }
  return bounds;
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
    this.compositionBuffers = new Map();
  }

  setProject(project) {
    for (const ctx of this.compositionBuffers.values()) ctx.canvas.width = ctx.canvas.height = 1;
    this.compositionBuffers.clear();
    this.project = project;
    this.stroke = null;
    for (const canvas of [this.canvas, this.ink, this.preview]) {
      canvas.width = project.width;
      canvas.height = project.height;
    }
    this.render();
  }

  start(layer, point, settings, brush) {
    const target = settings.paintMask ? layer.mask : layer;
    const trail = new Trail(this.inkCtx, point, { ...settings, source: target.canvas }, brush);
    const mirrorStart = settings.mirror?.(point);
    const mirrored = mirrorStart ? new Trail(this.inkCtx, mirrorStart, { ...settings, source: layer.canvas }, brush) : null;
    this.stroke = { layer, target, trail, mirrored, settings, brush };
  }

  move(point) {
    const { trail, mirrored, settings } = this.stroke;
    trail.move(point);
    if (mirrored) mirrored.move(settings.mirror(point) ?? point);
  }

  takeDamage() {
    return mergeBounds(this.stroke.trail.takeDamage(), this.stroke.mirrored?.takeDamage());
  }

  render(bounds = { x: 0, y: 0, right: this.project.width, bottom: this.project.height }) {
    if (!bounds) return;
    this.ctx.clearRect(...rectArguments(bounds));
    this.composite(this.ctx, { bounds, stroke: this.stroke });
  }

  buffer(name, area, source) {
    let ctx = this.compositionBuffers.get(name);
    if (!ctx) {
      ctx = makeCanvas(this.project.width, this.project.height).getContext('2d');
      this.compositionBuffers.set(name, ctx);
    }
    ctx.clearRect(...area);
    if (source) ctx.drawImage(source, ...area, ...area);
    return ctx;
  }

  layerPixels(layer, area, stroke, buffer, replacement) {
    let source = replacement?.layer === layer ? replacement.canvas : layer.canvas;
    let mask = layer.mask?.enabled ? layer.mask.canvas : null;
    if (stroke?.layer === layer) {
      const isMask = stroke.target === layer.mask;
      this.previewCtx.clearRect(...area);
      this.previewCtx.drawImage(isMask ? mask : source, ...area, ...area);
      this.overlay(this.previewCtx, area);
      if (isMask) mask = this.preview;
      else source = this.preview;
    }
    if (!mask) return source;
    const ctx = this.buffer(buffer, area, source);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, ...area, ...area);
    ctx.globalCompositeOperation = 'source-over';
    return ctx.canvas;
  }

  composite(ctx, { layers = this.project.layers, bounds, stroke, includeGuides = true, replacement } = {}) {
    const area = bounds ? rectArguments(bounds) : [0, 0, this.project.width, this.project.height];
    ctx.save();
    for (let index = 0; index < layers.length; index++) {
      const layer = layers[index];
      const group = layerGroup(this.project, layer);
      if (!group) {
        this.compositeLayer(ctx, layer, area, stroke, includeGuides, replacement);
        continue;
      }
      let end = index + 1;
      while (end < layers.length && layers[end].groupId === group.id) end++;
      if (group.visible && group.opacity > 0) {
        const isolated = this.buffer('group', area);
        isolated.save();
        for (let i = index; i < end; i++) this.compositeLayer(isolated, layers[i], area, stroke, includeGuides, replacement);
        isolated.restore();
        ctx.globalAlpha = group.opacity;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(isolated.canvas, ...area, ...area);
      }
      index = end - 1;
    }
    ctx.restore();
  }

  compositeLayer(ctx, layer, area, stroke, includeGuides, replacement) {
    if (!layer.visible || layer.opacity === 0 || (!includeGuides && layer.imagePlacement?.role === 'guide')) return;
    const base = layer.clipped ? clippingBase(this.project.layers, layer) : null;
    if (layer.clipped && (!base?.visible || !base.opacity)) return;
    let source = this.layerPixels(layer, area, stroke, 'masked-layer', replacement);
    if (base) {
      const clipped = this.buffer('clipped', area, source);
      const mask = this.layerPixels(base, area, stroke, 'masked-base', replacement);
      clipped.globalCompositeOperation = 'destination-in';
      clipped.globalAlpha = base.opacity;
      clipped.drawImage(mask, ...area, ...area);
      clipped.globalAlpha = 1;
      clipped.globalCompositeOperation = 'source-over';
      source = clipped.canvas;
    }
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = layer.blend ?? 'source-over';
    ctx.drawImage(source, ...area, ...area);
  }

  artwork(ctx, opaque, paper = PAPER) {
    const hasGuide = this.project.layers.some((layer) => layer.visible && layer.opacity && layer.imagePlacement?.role === 'guide');
    if (hasGuide) this.composite(ctx, { includeGuides: false });
    if (opaque) {
      ctx.save();
      if (hasGuide) ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
    if (!hasGuide) ctx.drawImage(this.canvas, 0, 0);
  }

  sampleArtwork(read) {
    if (!this.project.layers.some((layer) => layer.visible && layer.opacity && layer.imagePlacement?.role === 'guide')) return read(this.ctx);
    const canvas = makeCanvas(this.project.width, this.project.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    try {
      this.composite(ctx, { includeGuides: false });
      return read(ctx);
    } finally { canvas.width = canvas.height = 1; }
  }

  overlay(ctx, area) {
    ctx.save();
    if (this.stroke.settings.clip) ctx.clip(this.stroke.settings.clip, 'evenodd');
    ctx.globalAlpha = this.stroke.settings.opacity / 100 * (this.stroke.brush.erase || this.stroke.brush.smudge ? 1 : (this.stroke.settings.alpha ?? 1));
    ctx.globalCompositeOperation = this.stroke.brush.erase ? 'destination-out' : this.stroke.target.alphaLock ? 'source-atop' : 'source-over';
    ctx.drawImage(this.ink, ...area, ...area);
    ctx.restore();
  }

  finish(point, history) {
    if (!this.stroke) return false;
    const { target, trail, mirrored, settings } = this.stroke;
    const bounds = point ? finishInk(this.inkCtx, [[trail, point], [mirrored, settings.mirror?.(point) ?? point]]) :
      mergeBounds(trail.bounds, mirrored?.bounds);
    if (!bounds) {
      this.stroke = null;
      return false;
    }
    const area = rectArguments(bounds);
    if (point) {
      const before = target.ctx.getImageData(...area);
      this.overlay(target.ctx, area);
      const after = target.ctx.getImageData(...area);
      const restore = (pixels) => {
        target.ctx.putImageData(pixels, area[0], area[1]);
        target.bitmap = null;
      };
      history.push({ label: this.stroke.brush.label || 'Pincelada', undo: () => restore(before), redo: () => restore(after), bytes: before.data.byteLength + after.data.byteLength });
      target.bitmap = null;
    }
    this.stroke = null;
    this.inkCtx.clearRect(...area);
    this.render(bounds);
    return Boolean(point);
  }
}
