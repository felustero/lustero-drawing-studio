const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const unit = value => clamp(value, 0, 1);
const smoothStep = value => value * value * (3 - 2 * value);

export const inkFields = [
  ['min', 'Espessura mínima (% do tamanho)', 2, 200],
  ['max', 'Espessura máxima (% do tamanho)', 2, 200],
  ['slow', 'Pressão em velocidade baixa (%)', 0, 100],
  ['medium', 'Pressão em velocidade média (%)', 0, 100],
  ['fast', 'Pressão em velocidade alta (%)', 0, 100],
  ['sensitivity', 'Sensibilidade à velocidade (%)', 0, 100],
  ['smoothing', 'Suavização da espessura (%)', 0, 100],
  ['start', 'Afinamento no início (%)', 0, 100],
  ['end', 'Afinamento no fim (%)', 0, 100],
  ['mix', 'Proporção de pressão física (%)', 0, 100]
];

export const inkDefaults = {
  mode: 'virtual', min: 17, max: 126, slow: 96, medium: 61, fast: 12,
  sensitivity: 50, smoothing: 43, start: 61, end: 88, mix: 65, cap: 'point'
};

export const inkProfiles = {
  elastic: { ...inkDefaults },
  hair: { ...inkDefaults, min: 7, max: 137, slow: 100, medium: 48, fast: 4, smoothing: 55, start: 82, end: 100 },
  calligraphy: { ...inkDefaults, min: 24, max: 148, slow: 92, medium: 73, fast: 21, smoothing: 66, cap: 'round', start: 34, end: 72 }
};

export function canUseDynamicInk(brush) {
  return !brush.material && !brush.pattern && !brush.smudge;
}

export function cleanInk(raw) {
  if (!raw || !['virtual', 'pen', 'mix'].includes(raw.mode) || !['round', 'point'].includes(raw.cap)) {
    throw new Error('Perfil de Dynamic Ink inválido.');
  }
  const result = { mode: raw.mode, cap: raw.cap };
  for (const [key, label, min, max] of inkFields) {
    if (!Number.isFinite(raw[key]) || raw[key] < min || raw[key] > max) throw new Error(label + ' fora do intervalo.');
    result[key] = raw[key];
  }
  if (result.max < result.min) throw new Error('A espessura máxima precisa ser maior ou igual à mínima.');
  return result;
}

export class InkDynamics {
  constructor(profile, size, pressure, totalLength) {
    this.profile = profile;
    this.size = size;
    this.totalLength = totalLength;
    this.current = this.target(0, pressure);
  }

  target(speed, pressure) {
    const p = this.profile;
    const input = unit(speed * (.36 + p.sensitivity * .023));
    const x = input * 2;
    const virtual = x <= 1 ? p.slow + (p.medium - p.slow) * x :
      p.medium + (p.fast - p.medium) * (x - 1);
    if (!Number.isFinite(pressure) || p.mode === 'virtual') return virtual / 100;
    if (p.mode === 'pen') return unit(pressure);
    return virtual / 100 * (1 - p.mix / 100) + unit(pressure) * p.mix / 100;
  }

  update(speed, elapsed, pressure) {
    const time = this.profile.smoothing * .65;
    const response = time ? -Math.expm1(-elapsed / time) : 1;
    this.current += (this.target(speed, pressure) - this.current) * response;
  }

  thickness(length, current = this.current, total = this.totalLength, end = false) {
    const p = this.profile;
    const pointed = p.cap === 'point' ? .9 : 0;
    const start = Math.max(pointed, p.start / 100);
    const finish = Math.max(pointed, p.end / 100);
    const extent = Math.max(7, this.size * 2.2);
    const span = total === undefined ? extent : Math.min(extent, Math.max(3, total * .36));
    const entry = 1 - start * (1 - smoothStep(unit(length / span)));
    const exit = total !== undefined
      ? 1 - finish * (1 - smoothStep(unit((total - length) / span)))
      : end && length > 2 ? 1 - finish : 1;
    const normal = (p.min + (p.max - p.min) * current) / 100;
    return clamp(normal * Math.min(entry, exit), .012, 2);
  }
}

export function validInkContour(profile) {
  return profile && ['round','point'].includes(profile.cap) && Array.isArray(profile.weights) &&
    profile.weights.length >= 2 && profile.weights.length <= 96 &&
    profile.weights.every(value => Number.isFinite(value) && value >= .012 && value <= 2);
}
