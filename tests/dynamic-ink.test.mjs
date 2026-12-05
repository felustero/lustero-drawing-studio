import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cleanInk, InkDynamics, inkProfiles, validInkContour } from '../docs/dynamic-ink.js';

test('pressão virtual serve ao dedo e ao mouse, com controle separado da espessura', () => {
  const settings = { ...inkProfiles.elastic, smoothing: 0, min: 24, max: 125, cap: 'round', start: 0, end: 0 };
  const virtual = new InkDynamics(settings, 20);
  virtual.update(.025, 12);
  const slow = virtual.thickness(20);
  virtual.update(4, 12);
  assert.ok(slow > 1.1 && virtual.thickness(40) < .45);
  virtual.update(.025, 12, .02);
  assert.equal(virtual.thickness(60), slow);
});

test('pressão física opcional, mistura e suavização controlam a resposta real', () => {
  const basic = { ...inkProfiles.elastic, mode: 'pen', smoothing: 0, cap: 'round', start: 0, end: 0 };
  const pen = new InkDynamics(basic, 22, .25);
  const mixed = new InkDynamics({ ...basic, mode: 'mix', mix: 35 }, 22, .25);
  assert.ok(pen.thickness(12) < mixed.thickness(12));
  assert.ok(new InkDynamics(basic, 22).thickness(12) > mixed.thickness(12));
  const smooth = new InkDynamics({ ...basic, smoothing: 100 }, 22, .25);
  pen.update(.25, 8, .88);
  smooth.update(.25, 8, .88);
  assert.ok(smooth.thickness(12) < pen.thickness(12));
});

test('pontas, perfil de largura e limites são válidos e serializáveis', () => {
  for (const [name, options] of Object.entries(inkProfiles)) {
    const config = cleanInk(JSON.parse(JSON.stringify(options)));
    const ink = new InkDynamics(config, 44, undefined, 240);
    const values = [0, 20, 60, 180, 220, 240].map(point => ink.thickness(point));
    assert.ok(values[0] < values[2] && values.at(-1) < values.at(-3), name);
    assert.ok(validInkContour({ cap: config.cap, weights: values }));
  }
  assert.throws(() => cleanInk({ ...inkProfiles.elastic, max: 4 }));
  assert.ok(!validInkContour({ cap: 'point', weights: [NaN, 1] }));
});
