import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { AdaptiveStroke, canCorrectBrush, strokeAssist } from '../docs/smart-stroke.js';
import { organicCurve, recognize, validShape, world } from '../docs/geometry.js';
import { fixtures, irregular } from './stroke-fixtures.mjs';

const ink = { stroke: '#30207590', width: 6, fill: null };
const levels = [0, 25, 50, 75, 100];

test('assistência adaptativa conserva início, fim e giro intencional nos quinze traços', () => {
  for (const [label, path] of fixtures) {
    const points = irregular(path);
    for (const level of levels) {
      const filter = new AdaptiveStroke(points[0], level);
      let maximum = 0;
      for (const point of points.slice(1, -1)) {
        const result = filter.move(point);
        maximum = Math.max(maximum, Math.hypot(result.x - point.x, result.y - point.y));
      }
      assert.ok(maximum <= 2 + 7 * level / 100 + .001, label);
      if (level === 0) assert.equal(maximum, 0);
      assert.deepEqual(filter.move(points.at(-1), true), points.at(-1), label);
    }
  }
  const points = irregular(fixtures[0][1]);
  const filter = new AdaptiveStroke(points[0], 100);
  const error = points.slice(1, -1).map(point => Math.abs(filter.move(point).y - 100));
  assert.ok(error.reduce((a, b) => a + b) / error.length < 1.4);
  const turn = new AdaptiveStroke({ x: 0, y: 0, time: 0 }, 100);
  turn.move({ x: 15, y: 0, time: 12 });
  turn.move({ x: 30, y: 0, time: 24 });
  assert.equal(turn.move({ x: 30, y: 9, time: 36 }).corner, true);
});

test('Smart Shape reconhece primitivas irregulares, oferece alternativa oval e deixa ambiguidade livre', () => {
  for (const [label, path, kind] of fixtures.filter(item => item[2])) {
    const alternatives = [];
    const shape = recognize(irregular(path), ink, alternatives);
    assert.equal(shape?.kind, kind, label);
    assert.equal(shape.stroke, ink.stroke);
    assert.equal(shape.width, ink.width);
    if (kind === 'ellipse') assert.ok(alternatives.some(item => item.kind === 'oval'));
  }
  assert.equal(recognize(irregular(fixtures[6][1]), ink), null);
});

test('Smart Curve cria Bézier editável com extremos exatos, inflexão em S e contorno fechado', () => {
  for (const [label, path] of fixtures) {
    const points = irregular(path);
    for (const level of levels) {
      const shape = organicCurve(points, ink, level);
      assert.ok(shape && validShape({ ...shape, id: label }), label);
      const where = (i) => world(shape, shape.nodes.at(i));
      assert.ok(Math.hypot(where(0).x - points[0].x, where(0).y - points[0].y) < .001, label);
      if (!shape.closed) assert.ok(Math.hypot(where(-1).x - points.at(-1).x, where(-1).y - points.at(-1).y) < .001, label);
      if (label === 'Curva em S') assert.ok(shape.nodes.some(node => node.y > .5) && shape.nodes.some(node => node.y < -.5));
      if (label === 'Contorno fechado') assert.equal(shape.closed, true);
      if (label === 'Canto intencional') assert.ok(shape.nodes.some(node => node.corner));
    }
  }
});

test('preferências do pincel prevalecem e materiais incompatíveis não são convertidos', () => {
  assert.deepEqual(strokeAssist({}, { smoothing: 31 }), { smoothing: 31, adaptive: false });
  const preferences = { strokeAssist: { level: 'strong', amount: 75 } };
  assert.equal(strokeAssist(preferences, { smoothing: 31 }).smoothing, 75);
  assert.equal(strokeAssist(preferences, { strokeAssist: { level: 'off', amount: 0 } }).smoothing, 0);
  assert.ok(canCorrectBrush({ tip: 'solid' }));
  for (const item of [{ material: 'ink' }, { grain: 20 }, { erase: true }, { category: 'Esboço' }, { customTip: {} }]) {
    assert.ok(!canCorrectBrush({ tip: 'solid', ...item }));
  }
});
