export const assistLevels = { off: 0, light: 25, medium: 50, strong: 75 };
export const holdLimits = { min: 250, max: 1500, initial: 560 };
export const shapeModes = { off: 'Desativado', hold: 'Ao segurar', auto: 'Automático' };

export function strokeAssist(preferences, brush) {
  const global = preferences.strokeAssist;
  const choice = brush?.strokeAssist ?? global;
  if (!choice) return { smoothing: brush?.smoothing ?? 0, adaptive: false };
  return { smoothing: Math.max(0, Math.min(100, Number(choice.amount) || 0)), adaptive: true };
}

// Keep velocity in screen pixels so changing the zoom does not change the filter's feel.
export class AdaptiveStroke {
  constructor(start, amount, scale = 1) {
    this.raw = this.filtered = start;
    this.strength = amount / 100;
    this.scale = scale;
    this.heading = null;
    this.travel = 0;
  }

  move(point, end = false) {
    if (end || !this.strength) return point;
    const dx = point.x - this.raw.x;
    const dy = point.y - this.raw.y;
    const length = Math.hypot(dx, dy);
    if (!length) return this.filtered;
    const screenDistance = length * this.scale;
    const elapsed = Math.max(4, Math.min(40, point.time - this.raw.time));
    const vx = dx / length;
    const vy = dy / length;
    const turn = this.heading ? vx * this.heading.x + vy * this.heading.y : 1;
    // Small shake samples should not reset the filter. A deliberate turn does.
    const corner = this.travel >= 5 && screenDistance >= 3.5 && turn < .35;
    const velocity = screenDistance / elapsed;
    const tau = (7 + 35 * this.strength) / (1 + velocity * 1.7);
    const gain = corner ? 1 : Math.max(.14, elapsed / (elapsed + tau));
    let x = this.filtered.x + (point.x - this.filtered.x) * gain;
    let y = this.filtered.y + (point.y - this.filtered.y) * gain;
    const lag = Math.hypot(point.x - x, point.y - y) * this.scale;
    const limit = 2 + 7 * this.strength;
    if (lag > limit) {
      const ratio = limit / lag;
      x = point.x + (x - point.x) * ratio;
      y = point.y + (y - point.y) * ratio;
    }
    if (!this.heading || corner) this.heading = { x: vx, y: vy };
    else {
      const weight = Math.min(.45, screenDistance / 14);
      const hx = this.heading.x * (1 - weight) + vx * weight;
      const hy = this.heading.y * (1 - weight) + vy * weight;
      const norm = Math.hypot(hx, hy) || 1;
      this.heading = { x: hx / norm, y: hy / norm };
    }
    this.travel = corner ? 0 : this.travel + screenDistance;
    this.raw = point;
    this.filtered = { ...point, x, y, corner };
    return this.filtered;
  }
}

export function canCorrectBrush(brush) {
  // Editable contours use a solid vector outline. Preserve effects and textures as freehand ink.
  return brush && brush.tip === 'solid' && !brush.erase && !brush.smudge && !brush.material && !brush.pattern &&
    !brush.customTip && !brush.altTip && !brush.paperTip && !brush.grain && !brush.scatter &&
    !['Esboço', 'Padrões', 'Contornos decorativos'].includes(brush.category);
}
