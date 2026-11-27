import { decorateCanvas, decorateSvg, validDecoration } from './materials.js';

export const shapeNames = {
  circle: 'Círculo', oval: 'Oval', ellipse: 'Elipse', line: 'Linha reta', arc: 'Arco',
  triangle: 'Triângulo', square: 'Quadrado', rect: 'Retângulo', polygon: 'Polígono',
  curve: 'Curva suavizada', bezier: 'Caneta Bézier'
};

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const rotate = (point, angle) => ({
  x: point.x * Math.cos(angle) - point.y * Math.sin(angle),
  y: point.x * Math.sin(angle) + point.y * Math.cos(angle)
});

export function world(shape, point) {
  const p = rotate({ x: point.x * shape.rx, y: point.y * shape.ry }, shape.angle);
  return { x: shape.x + p.x, y: shape.y + p.y };
}

export function local(shape, point) {
  const p = rotate(offset(point, shape), -shape.angle);
  return { x: p.x / shape.rx, y: p.y / shape.ry };
}

function bounds(points) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, rx: Math.max(1, (maxX - minX) / 2), ry: Math.max(1, (maxY - minY) / 2) };
}

export function fromDrag(kind, start, end, style) {
  const area = bounds([start, end]);
  if (kind === 'circle' || kind === 'square') area.rx = area.ry = Math.max(area.rx, area.ry);
  if (kind === 'line') return fromPoints(kind, [start, end], style);
  return { ...area, kind, angle: 0, ...style, closed: !['arc', 'curve', 'bezier'].includes(kind) };
}

export function fromPoints(kind, points, style, closed = false) {
  const shape = { ...bounds(points), angle: 0, kind, closed, ...style };
  shape.nodes = points.map((point) => ({ ...local(shape, point), u: (point.u || 0) / shape.rx, v: (point.v || 0) / shape.ry, corner: !!point.corner }));
  return shape;
}

function uniform(points, count = 72) {
  const cuts = [0];
  for (let i = 1; i < points.length; i++) cuts.push(cuts.at(-1) + distance(points[i - 1], points[i]));
  if (!cuts.at(-1)) return [points[0]];
  const result = [points[0]];
  let index = 1;
  for (let i = 1; i < count; i++) {
    const target = cuts.at(-1) * i / count;
    while (index < cuts.length - 1 && cuts[index] < target) index++;
    const frac = (target - cuts[index - 1]) / Math.max(.0001, cuts[index] - cuts[index - 1]);
    const a = points[index - 1];
    const b = points[index];
    result.push({ x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac });
  }
  result.push(points.at(-1));
  return result;
}

function segmentDistance(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fraction = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(.0001, dx * dx + dy * dy), 0, 1);
  return Math.hypot(p.x - a.x - dx * fraction, p.y - a.y - dy * fraction);
}

function simplify(points, tolerance) {
  if (points.length <= 2) return points;
  const distances = points.map((p) => segmentDistance(p, points[0], points.at(-1)));
  const max = Math.max(...distances);
  if (max < tolerance) return [points[0], points.at(-1)];
  const index = distances.indexOf(max);
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

function fitEllipse(points, center) {
  let best;
  for (let index = 0; index < 36; index++) {
    const angle = Math.PI * index / 36;
    const turned = points.map((point) => rotate(offset(point, center), -angle));
    const box = bounds(turned);
    if (box.rx < 3 || box.ry < 3) continue;
    const errors = turned.map((p) => Math.abs(Math.hypot((p.x - box.x) / box.rx, (p.y - box.y) / box.ry) - 1));
    const rms = Math.sqrt(errors.reduce((sum, error) => sum + error * error, 0) / errors.length);
    if (!best || rms < best.rms) {
      const origin = rotate(box, angle);
      best = { ...box, x: center.x + origin.x, y: center.y + origin.y, angle, rms, max: Math.max(...errors) };
    }
  }
  return best;
}

function fitArc(points, style) {
  const first = points[0];
  const middle = offset(points[Math.floor(points.length / 2)], first);
  const last = offset(points.at(-1), first);
  const divisor = 2 * (middle.x * last.y - last.x * middle.y);
  if (Math.abs(divisor) < .001) return null;
  const ml = middle.x ** 2 + middle.y ** 2;
  const ll = last.x ** 2 + last.y ** 2;
  const center = { x: first.x + (last.y * ml - middle.y * ll) / divisor, y: first.y + (middle.x * ll - last.x * ml) / divisor };
  const radius = distance(first, center);
  const error = points.reduce((sum, point) => sum + Math.abs(distance(point, center) - radius), 0) / points.length;
  if (radius > 2600 || error > radius * .068) return null;
  const angle = Math.atan2(first.y - center.y, first.x - center.x);
  let sweep = 0;
  let previous = angle;
  for (const point of points.slice(1)) {
    const next = Math.atan2(point.y - center.y, point.x - center.x);
    sweep += Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
    previous = next;
  }
  if (Math.abs(sweep) < .32 || Math.abs(sweep) > TAU) return null;
  return { ...center, rx: radius, ry: radius, angle, sweep, kind: 'arc', closed: false, ...style };
}

export function recognize(raw, style) {
  if (raw.length < 5) return null;
  const points = uniform(raw);
  const box = bounds(points);
  const span = Math.hypot(box.rx, box.ry) * 2;
  if (span < 14) return null;
  const first = points[0];
  const last = points.at(-1);
  const gap = distance(first, last);
  if (gap > span * .25 && Math.max(...points.map((p) => segmentDistance(p, first, last))) < span * .063) {
    return fromPoints('line', [first, last], style);
  }
  if (gap < span * .19) {
    const fit = fitEllipse(points, box);
    if (fit && fit.rms < .082 && fit.max < .24) {
      const ratio = Math.min(fit.rx, fit.ry) / Math.max(fit.rx, fit.ry);
      const { rms, max, ...shape } = fit;
      if (ratio > .88) shape.rx = shape.ry = (fit.rx + fit.ry) / 2;
      return { ...shape, kind: ratio > .88 ? 'circle' : 'ellipse', closed: true, ...style };
    }
    const index = points.reduce((best, point, i) => distance(point, first) > distance(points[best], first) ? i : best, 0);
    const loop = [...simplify(points.slice(0, index + 1), span * .045).slice(0, -1),
      ...simplify([...points.slice(index, -1), first], span * .045).slice(0, -1)];
    // A stroke can begin midway along an edge.
    const corners = loop.filter((point, i) => segmentDistance(point, loop[(i + loop.length - 1) % loop.length], loop[(i + 1) % loop.length]) > span * .036);
    if (corners.length === 4) {
      const sides = corners.map((point, i) => distance(point, corners[(i + 1) % 4]));
      const cosines = corners.map((point, i) => {
        const a = offset(corners[(i + 3) % 4], point);
        const b = offset(corners[(i + 1) % 4], point);
        return Math.abs(a.x * b.x + a.y * b.y) / Math.max(1, sides[i] * sides[(i + 3) % 4]);
      });
      if (Math.max(...cosines) < .35) {
        const edge = offset(corners[1], corners[0]);
        const angle = Math.atan2(edge.y, edge.x);
        const rx = (sides[0] + sides[2]) / 4;
        const ry = (sides[1] + sides[3]) / 4;
        const square = Math.min(rx, ry) / Math.max(rx, ry) > .85;
        const center = corners.reduce((sum, p) => ({ x: sum.x + p.x / 4, y: sum.y + p.y / 4 }), { x: 0, y: 0 });
        return { ...center, rx: square ? (rx + ry) / 2 : rx, ry: square ? (rx + ry) / 2 : ry, angle, closed: true, kind: square ? 'square' : 'rect', ...style };
      }
    }
    if (corners.length >= 3 && corners.length <= 10) {
      return fromPoints(corners.length === 3 ? 'triangle' : 'polygon', corners, style, true);
    }
  } else {
    const arc = fitArc(points, style);
    if (arc) return arc;
  }
  const nodes = simplify(points, span * .028).slice(0, 32);
  return fromPoints('curve', nodes, style);
}

export function nodesFor(shape) {
  if (shape.nodes) return shape.nodes;
  if (shape.kind === 'triangle') return [{ x: 0, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];
  if (shape.kind === 'polygon') {
    return Array.from({ length: shape.sides ?? 5 }, (_, index) => ({ x: Math.sin(index * TAU / (shape.sides ?? 5)), y: -Math.cos(index * TAU / (shape.sides ?? 5)) }));
  }
  if (shape.kind === 'rect' || shape.kind === 'square') return [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];
  if (shape.kind === 'curve' || shape.kind === 'bezier') return [{ x: -1, y: .7 }, { x: 0, y: -.75 }, { x: 1, y: .25 }];
  return [];
}

function textPoint(shape, point) {
  const p = world(shape, point);
  return `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
}

export function pathData(shape) {
  if (['circle', 'oval', 'ellipse', 'arc'].includes(shape.kind) && !shape.nodes) {
    const sweep = shape.kind === 'arc' ? (shape.sweep ?? Math.PI) : TAU;
    const start = shape.kind === 'arc' && !shape.sweep ? Math.PI : 0;
    const segments = Math.ceil(Math.abs(sweep) / (Math.PI / 2));
    const step = sweep / segments;
    const k = 4 / 3 * Math.tan(step / 4);
    let data = 'M' + textPoint(shape, { x: Math.cos(start), y: Math.sin(start) });
    for (let i = 0; i < segments; i++) {
      const a = start + i * step;
      const b = a + step;
      data += ' C' + textPoint(shape, { x: Math.cos(a) - k * Math.sin(a), y: Math.sin(a) + k * Math.cos(a) });
      data += ' ' + textPoint(shape, { x: Math.cos(b) + k * Math.sin(b), y: Math.sin(b) - k * Math.cos(b) });
      data += ' ' + textPoint(shape, { x: Math.cos(b), y: Math.sin(b) });
    }
    return data + (shape.closed ? ' Z' : '');
  }
  const nodes = nodesFor(shape);
  if (nodes.length < 2) return '';
  let data = 'M' + textPoint(shape, nodes[0]);
  const length = shape.closed ? nodes.length + 1 : nodes.length;
  for (let i = 1; i < length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i % nodes.length];
    if (shape.kind === 'bezier') {
      data += ' C' + textPoint(shape, controlFor(a));
      data += ' ' + textPoint(shape, controlFor(b, true));
      data += ' ' + textPoint(shape, b);
    } else if (shape.kind === 'curve') {
      const previous = nodes[(shape.closed ? i - 2 + nodes.length : Math.max(i - 2, 0)) % nodes.length];
      const next = nodes[(shape.closed ? i + 1 : Math.min(i + 1, nodes.length - 1)) % nodes.length];
      data += ' C' + textPoint(shape, { x: a.x + (b.x - previous.x) / 6, y: a.y + (b.y - previous.y) / 6 });
      data += ' ' + textPoint(shape, { x: b.x - (next.x - a.x) / 6, y: b.y - (next.y - a.y) / 6 });
      data += ' ' + textPoint(shape, b);
    } else data += ' L' + textPoint(shape, b);
  }
  return data + (shape.closed ? ' Z' : '');
}

export function controlFor(node, incoming = false) {
  if (incoming && node.corner) return { x: node.x + (node.inU || 0), y: node.y + (node.inV || 0) };
  const direction = incoming ? -1 : 1;
  return { x: node.x + direction * (node.u || 0), y: node.y + direction * (node.v || 0) };
}

export function addPathNode(shape, index) {
  const a = shape.nodes[index];
  const b = shape.nodes[index + 1] ?? (shape.closed ? shape.nodes[0] : null);
  if (!b) { shape.nodes.push({ x: a.x + .22, y: a.y }); return; }
  const midpoint = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const first = controlFor(a);
  const second = controlFor(b, true);
  const left = midpoint(a, first);
  const middle = midpoint(first, second);
  const right = midpoint(second, b);
  const incoming = midpoint(left, middle);
  const outgoing = midpoint(middle, right);
  const center = midpoint(incoming, outgoing);
  const originalIncoming = controlFor(a, true);
  Object.assign(a, { corner: true, u: left.x - a.x, v: left.y - a.y, inU: originalIncoming.x - a.x, inV: originalIncoming.y - a.y });
  Object.assign(b, { corner: true, inU: right.x - b.x, inV: right.y - b.y });
  shape.nodes.splice(index + 1, 0, { ...center, u: outgoing.x - center.x, v: outgoing.y - center.y });
}

export function asPath(shape) {
  if (shape.kind === 'bezier') return shape;
  const nodes = nodesFor(shape);
  if (nodes.length) return { ...shape, kind: 'bezier', nodes: nodes.map((node, index) => {
    if (shape.kind !== 'curve') return { ...node };
    const previous = nodes[Math.max(0, index - 1)];
    const next = nodes[Math.min(nodes.length - 1, index + 1)];
    return { ...node, u: (next.x - previous.x) / 6, v: (next.y - previous.y) / 6, corner: false };
  }) };
  const sweep = shape.sweep ?? (shape.closed ? TAU : Math.PI);
  const count = Math.ceil(Math.abs(sweep) / (Math.PI / 4));
  const start = shape.kind === 'arc' && !shape.sweep ? Math.PI : 0;
  const k = 4 / 3 * Math.tan(sweep / count / 4);
  return { ...shape, kind: 'bezier', nodes: Array.from({ length: count + Number(!shape.closed) }, (_, i) => {
    const a = start + i * sweep / count;
    return { x: Math.cos(a), y: Math.sin(a), u: -k * Math.sin(a), v: k * Math.cos(a) };
  }) };
}

export function paintShape(ctx, shape) {
  const data = pathData(shape);
  const path = new Path2D(data);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = shape.width;
  ctx.strokeStyle = shape.stroke;
  if (shape.fill && shape.closed) {
    ctx.fillStyle = shape.fill;
    ctx.fill(path);
  }
  if (shape.decoration) decorateCanvas(ctx, data, shape.stroke, shape.decoration, shape.closed);
  else if (shape.width > 0) ctx.stroke(path);
  ctx.restore();
}

export function svgShape(shape) {
  const data = pathData(shape);
  const fill = shape.closed && shape.fill ? shape.fill : 'none';
  const stroke = shape.decoration ? 'none' : shape.stroke;
  const base = `<path d="${data}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return base + (shape.decoration ? decorateSvg(data, shape.stroke, shape.decoration, shape.closed) : '');
}

export function refreshVector(layer) {
  layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  for (const shape of layer.objects ?? []) paintShape(layer.ctx, shape);
  layer.bitmap = null;
}

export function nearestOnGuide(guide, point) {
  const here = local(guide, point);
  if (guide.kind === 'line') return world(guide, { x: clamp(here.x, -1, 1), y: 0 });
  if (guide.kind === 'grid') {
    return { ...point, x: guide.x + Math.round((point.x - guide.x) / guide.rx) * guide.rx,
      y: guide.y + Math.round((point.y - guide.y) / guide.ry) * guide.ry };
  }
  if (guide.kind === 'radial' || guide.kind === 'perspective') {
    const a = Math.atan2(here.y, here.x);
    const snapped = Math.round(a / (Math.PI / 8)) * Math.PI / 8;
    const radius = Math.max(0, here.x * Math.cos(snapped) + here.y * Math.sin(snapped));
    return world(guide, { x: radius * Math.cos(snapped), y: radius * Math.sin(snapped) });
  }
  const x = here.x * guide.rx;
  const y = here.y * guide.ry;
  let theta = Math.atan2(here.y, here.x);
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const slope = (guide.ry ** 2 - guide.rx ** 2) * s * c + guide.rx * x * s - guide.ry * y * c;
    const derivative = (guide.ry ** 2 - guide.rx ** 2) * (c * c - s * s) + guide.rx * x * c + guide.ry * y * s;
    if (Math.abs(derivative) < .001) break;
    theta -= clamp(slope / derivative, -.6, .6);
  }
  return world(guide, { x: Math.cos(theta), y: Math.sin(theta) });
}

export function validShape(shape) {
  return shape && typeof shape.id === 'string' && Object.hasOwn(shapeNames, shape.kind)
    && ['x', 'y', 'rx', 'ry', 'angle', 'width'].every((key) => Number.isFinite(shape[key]) && Math.abs(shape[key]) < 9600)
    && shape.rx > 0 && shape.ry > 0 && shape.width >= 0 && shape.width <= 200
    && typeof shape.closed === 'boolean' && /^#[\da-f]{6}([\da-f]{2})?$/i.test(shape.stroke)
    && (shape.fill === null || /^#[\da-f]{6}([\da-f]{2})?$/i.test(shape.fill))
    && (shape.decoration === undefined || validDecoration(shape.decoration))
    && (shape.sides === undefined || Number.isInteger(shape.sides) && shape.sides >= 3 && shape.sides <= 20)
    && (shape.sweep === undefined || Number.isFinite(shape.sweep) && Math.abs(shape.sweep) <= TAU)
    && (shape.nodes === undefined || Array.isArray(shape.nodes) && shape.nodes.length <= 128 && shape.nodes.every((node) =>
      node && ['x', 'y'].every((key) => Number.isFinite(node[key]) && Math.abs(node[key]) < 9600) &&
      ['u', 'v', 'inU', 'inV'].every((key) => node[key] === undefined || Number.isFinite(node[key]) && Math.abs(node[key]) < 9600)));
}
