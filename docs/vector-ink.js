const point = (x, y) => x.toFixed(3) + ' ' + y.toFixed(3);

export function inkOutline(data, profile, width, closed) {
  if (!profile || !width || !data) return '';
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', data);
  const length = path.getTotalLength();
  if (!length) return '';
  const steps = Math.min(168, Math.max(20, Math.ceil(length / 4)));
  const left = [];
  const right = [];
  const radii = [];
  const delta = Math.min(length / 4, Math.max(.25, length / (steps * 6)));
  const last = profile.weights.length - 1;
  const positions = (offset) => path.getPointAtLength(closed ? (offset + length) % length : Math.max(0, Math.min(offset, length)));
  for (let i = 0; i <= steps; i++) {
    const where = length * i / steps;
    const here = positions(where);
    const a = positions(where - delta);
    const b = positions(where + delta);
    const norm = Math.hypot(b.x - a.x, b.y - a.y);
    const x = last * i / steps;
    const index = Math.min(last - 1, Math.floor(x));
    const fraction = x - index;
    const weight = profile.weights[index] * (1 - fraction) + profile.weights[index + 1] * fraction;
    const radius = width * weight / 2;
    const dx = norm ? -(b.y - a.y) / norm * radius : 0;
    const dy = norm ? (b.x - a.x) / norm * radius : radius;
    left.push(point(here.x + dx, here.y + dy));
    right.push(point(here.x - dx, here.y - dy));
    radii.push(radius);
  }
  const ending = (radius, to) => profile.cap === 'point' ? ' L' + to : ` A${radius.toFixed(3)} ${radius.toFixed(3)} 0 0 0 ${to}`;
  if (closed) return 'M' + left.join(' L') + ' Z M' + right.reverse().join(' L') + ' Z';
  right.reverse();
  return 'M' + left.join(' L') + ending(radii.at(-1), right[0]) + ' L' + right.slice(1).join(' L') +
    ending(radii[0], left[0]) + ' Z';
}
