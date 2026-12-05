const curve = (length, point) => Array.from({ length }, (_, i) => point(i / (length - 1)));
const ellipse = (rx, ry, phase = 0) => curve(77, (t) => [
  140 + rx * Math.cos(t * Math.PI * 2 + phase), 100 + ry * Math.sin(t * Math.PI * 2 + phase)
]);
function chain(vertices) {
  return vertices.slice(1).flatMap((point, i) => curve(18, (t) => [
    vertices[i][0] + (point[0] - vertices[i][0]) * t, vertices[i][1] + (point[1] - vertices[i][1]) * t
  ]));
}

export const fixtures = [
  ['Linha', curve(70, t => [20 + 240 * t, 100]), 'line'],
  ['Círculo', ellipse(65, 64), 'circle'],
  ['Oval', ellipse(95, 47, .34), 'ellipse'],
  ['Retângulo', chain([[52, 43], [224, 43], [224, 148], [52, 148], [52, 43]]), 'rect'],
  ['Triângulo', chain([[58, 142], [140, 34], [235, 155], [58, 142]]), 'triangle'],
  ['Curva em C', curve(76, t => [127 - 71 * Math.cos((t - .5) * 3.7), 100 + 56 * Math.sin((t - .5) * 3.7)])],
  ['Curva em S', curve(80, t => [20 + 240 * t, 100 + 54 * Math.sin(t * 2 * Math.PI)])],
  ['Arco', curve(80, t => [135 + 81 * Math.cos(Math.PI * t), 119 - 81 * Math.sin(Math.PI * t)]), 'arc'],
  ['Cabeça', curve(83, t => [130 + (67 + 12 * Math.sin(6 * Math.PI * t)) * Math.cos(2 * Math.PI * t), 103 + 66 * Math.sin(2 * Math.PI * t)])],
  ['Braço elástico', curve(76, t => [30 + 220 * t, 57 + 74 * Math.sin(t * 2.8)])],
  ['Perna elástica', curve(72, t => [76 + 115 * t + 22 * Math.sin(t * 7), 19 + 154 * t])],
  ['Cauda', curve(89, t => [133 + (105 - 86 * t) * Math.cos(4.8 * t), 98 + (73 - 57 * t) * Math.sin(4.8 * t)])],
  ['Canto intencional', chain([[23, 39], [147, 39], [147, 156], [229, 173]])],
  ['Contorno fechado', curve(91, t => [134 + (101 + 15 * Math.cos(6 * Math.PI * t)) * Math.cos(t * 2 * Math.PI), 98 + 66 * Math.sin(t * 2 * Math.PI)])],
  ['Traço expressivo', chain([[32, 149], [56, 42], [104, 155], [133, 63], [205, 88], [251, 42]])]
];

export function irregular(points) {
  return points.map(([x, y], index) => {
    const noise = index > 0 && index < points.length - 1;
    return { x: x + (noise ? 1.25 * Math.sin(index * 2.4) : 0),
      y: y + (noise ? 2.7 * Math.cos(index * 1.7) : 0), time: index * 6 };
  });
}
