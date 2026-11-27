import { revisedMaterials } from './material-revision.js';
import { materialNames } from './materials.js';
import { patternNames } from './patterns.js';

const material = (id, category, size, options = {}) => ({
  label: materialNames[id], category, material: id, size, tip: 'solid', opacity: 100, flow: 90,
  hardness: 65, spacing: 20, scatter: 0, grain: 58, tilt: 0, velocity: 0, smoothing: 36,
  aspect: 1, jitter: 0, sizeJitter: 0, particles: 50, pigment: 100, lineWeight: 100, natural: true, ...options
});

const ornament = (id, size, options = {}) => material(id, 'Contornos decorativos', size,
  { spacing: 47, follows: true, flow: 100, smoothing: 46, ...options });

const organic = (id, size, options = {}) => material(id, 'Texturas orgânicas', size,
  { flow: 49, spacing: 26, scatter: 7, ...options });

const metal = (id, size, options = {}) => material(id, 'Metal', size,
  { spacing: 10, hardness: 100, smoothing: 49, flow: 100, ...options });

const wash = (id, size, options = {}) => material(id, 'Aquarela', size,
  { flow: 21, spacing: 12, opacity: 74, hardness: 43, scatter: 9, sizeJitter: 12, ...options });

const fire = (id, size, options = {}) => material(id, 'Fogo', size,
  { spacing: 61, flow: 100, hardness: 90, particles: 35, ...options });

const spray = (id, size, options = {}) => material(id, 'Spray e grafite', size,
  { spacing: 13, flow: 38, scatter: 6, ...options });

const effect = (id, size, options = {}) => material(id, 'Materiais e efeitos', size, options);

const studio = (label, options = {}) => ({
  label, category: 'Rubber Hose 1930', tip: 'solid', size: 16, opacity: 100, spacing: 13, flow: 100,
  hardness: 92, scatter: 0, grain: 0, tilt: 0, velocity: 40, smoothing: 52, aspect: 1, ...options
});

const originalReferencePresets = {
  starFill: ornament('star-fill', 45, { spacing: 55 }),
  starOutline: ornament('star-outline', 48, { spacing: 43, alternate: 44, lineWeight: 115 }),
  starAlternating: ornament('star-alt', 51, { spacing: 41 }),
  vintageBorder: ornament('ornament', 42, { spacing: 79, alternate: 41 }),
  crack: organic('cracks', 100, { flow: 97, spacing: 74, hardness: 89, grain: 71, jitter: 47 }),
  bloodDark: organic('blood-dark', 48, { flow: 85, spacing: 11, hardness: 92, scatter: 0, velocity: 93, taper: .68 }),
  bloodLiquid: organic('blood-wet', 54, { flow: 89, spacing: 11, hardness: 100, scatter: 1, velocity: 73, aspect: .79, follows: true, tilt: 17, taper: .43 }),
  bloodGrain: organic('blood-grain', 70, { flow: 63, spacing: 29, grain: 68, hardness: 83, aspect: .65, follows: true, tilt: 22 }),
  bloodDry: organic('blood-dry', 70, { flow: 66, spacing: 51, hardness: 65, grain: 82, aspect: .71, follows: true, tilt: 28 }),
  kawaiiSoft: organic('kawaii-soft', 84, { flow: 26, hardness: 0, spacing: 14, grain: 31, natural: false }),
  kawaiiDry: organic('kawaii-dry', 68, { flow: 56, spacing: 22, grain: 90, scatter: 19, jitter: 34, natural: false }),
  kawaiiOrganic: organic('kawaii-organic', 73, { flow: 42, scatter: 20, tilt: 23, aspect: .65, jitter: 49, natural: false }),
  kawaiiRich: organic('kawaii-rich', 86, { flow: 74, hardness: 59, spacing: 19, scatter: 5, natural: false }),
  metalLiquid: metal('metal-fluid', 47, { velocity: 47, taper: .36 }),
  metalChrome: metal('metal-outline', 28, { velocity: 7 }),
  metalPolished: metal('metal-polish', 53, { velocity: 24 }),
  watercolorGrain: wash('water-grain', 90, { grain: 88, flow: 27 }),
  watercolorSoft: wash('water-soft', 98, { grain: 23, opacity: 62, flow: 19, hardness: 10 }),
  watercolorPool: wash('water-pool', 93, { flow: 32, grain: 69, opacity: 83, spacing: 18, hardness: 66 }),
  fire01: fire('fire-wide', 96, { spacing: 64, aspect: .96, sizeJitter: 21 }),
  fire02: fire('fire-curl', 80, { spacing: 72, tilt: 13, jitter: 20, aspect: 1.14 }),
  fire03: fire('fire-long', 76, { spacing: 83, tilt: 90, follows: true, jitter: 9, aspect: 1.65 }),
  realSpray: spray('spray', 84, { particles: 46, spacing: 11, flow: 44, velocity: 29 }),
  particleSpray: spray('spray-dots', 91, { particles: 83, flow: 66, spacing: 24, scatter: 27 }),
  dripSpray: spray('spray-drip', 64, { particles: 62, flow: 90, spacing: 17 }),
  graffitiMarker: spray('graffiti', 60, { particles: 22, flow: 84, spacing: 9, aspect: .35, tilt: 27 })
};

const patternPresets = Object.fromEntries(Object.entries(patternNames).filter(([id]) => id !== 'custom').map(([id, label]) => [
  'pattern-' + id, { ...studio(label, { pattern: id, size: 93, velocity: 0, smoothing: 24 }), category: 'Padrões' }
]));

export const legacyReferencePresets = Object.fromEntries(Object.entries(originalReferencePresets)
  .filter(([, brush]) => revisedMaterials.has(brush.material))
  .map(([id, brush]) => [id + '-legacy', { ...brush, label: brush.label + ' · Legacy', category: 'Legacy' }]));
export const referencePresets = Object.fromEntries(Object.entries(originalReferencePresets).map(([id, brush]) =>
  [id, revisedMaterials.has(brush.material) ? { ...brush, renderVersion: 2 } : brush]));

export const studioPresets = {
  ...legacyReferencePresets,
  ...patternPresets,
  ...referencePresets,
  chainLinks: ornament('chain', 36, { spacing: 58 }),
  pearlString: ornament('pearls', 35, { spacing: 64, alternate: 40 }),
  embroidered: ornament('stitch', 34, { spacing: 69, alternate: 21 }),
  cottonLace: ornament('lace', 40, { spacing: 60 }),
  flowerBorder: ornament('flower', 42, { spacing: 69, alternate: 42 }),
  brokenLine: ornament('dash', 31, { spacing: 76, double: true }),
  waveBorder: ornament('wave', 43, { spacing: 75 }),
  woodGrain: effect('wood', 97, { spacing: 28, aspect: .76, follows: true }),
  stoneGrain: effect('stone', 83, { spacing: 39, grain: 84 }),
  leatherGrain: effect('leather', 95, { spacing: 48, grain: 76, flow: 77 }),
  woven: effect('cloth', 80, { spacing: 37, flow: 80, aspect: .84 }),
  glassGlint: effect('glass', 56, { spacing: 38, flow: 53, particles: 8 }),
  smokeTrail: effect('smoke', 110, { flow: 19, spacing: 18, opacity: 74, aspect: .74, follows: true, jitter: 34 }),
  clouds: effect('cloud', 104, { flow: 39, spacing: 27, opacity: 77, sizeJitter: 35 }),
  arcSpark: effect('spark', 78, { spacing: 84, follows: true, tilt: 90, particles: 31 }),
  glow: effect('glow', 91, { spacing: 22, flow: 35, opacity: 69, particles: 13 }),
  dust: effect('dust', 97, { spacing: 31, flow: 59, particles: 73, scatter: 21 }),
  paintSplashes: effect('splatter', 92, { flow: 88, spacing: 57, particles: 28, scatter: 38 }),
  impastoOil: effect('oil', 78, { flow: 82, spacing: 55, aspect: .64, follows: true }),
  oilPastel: effect('oil-pastel', 58, { flow: 67, spacing: 28, aspect: .70, grain: 73, follows: true, natural: false }),
  calligraphy: { ...studio('Caligrafia', { tip: 'chisel', size: 25, aspect: .20, tilt: 38, velocity: 20 }), category: 'Contorno' },
  cartoonClassic: studio('Classic Cartoon Ink', { size: 18, hardness: 100, taper: .45 }),
  fleischerInk: studio('Fleischer Ink', { tip: 'bristle', grain: 19, size: 24, aspect: .65, follows: true, flow: 79, velocity: 67 }),
  rubberOutline: studio('Rubber Hose Outline', { size: 25, hardness: 100, velocity: 12, smoothing: 66 }),
  cartoonPencil: studio('Cartoon Pencil', { tip: 'graphite', size: 11, opacity: 84, hardness: 58, grain: 55, flow: 42 }),
  vintageNib: studio('Vintage Nib', { tip: 'chisel', size: 20, tilt: 43, aspect: .28, velocity: 35 }),
  celInk: studio('Cel Animation Ink', { size: 10, hardness: 100, velocity: 0, smoothing: 34 }),
  classicStipple: studio('Classic Stipple', { material: 'spray-dots', size: 69, spacing: 29, particles: 43, flow: 78 }),
  vintageHalftone: studio('Vintage Halftone', { tip: 'solid', pattern: 'halftone', size: 89, hardness: 100, velocity: 0 }),
  dryInk1930: studio('Dry Ink 1930', { tip: 'bristle', size: 44, spacing: 36, aspect: .42, grain: 84, follows: true }),
  oldCinemaGrain: studio('Old Cinema Grain', { pattern: 'film', size: 115, hardness: 70, opacity: 71, velocity: 0 }),
  vintagePaper: studio('Vintage Paper', { pattern: 'paper', size: 122, hardness: 67, opacity: 84, velocity: 0 }),
  technicolorWash: studio('Technicolor Wash', { material: 'water-pool', size: 76, opacity: 83, grain: 57, flow: 28 }),
  rubberShadow: studio('Rubber Hose Shadow', { tip: 'chisel', size: 36, hardness: 100, aspect: .59, tilt: 34, velocity: 20 }),
  classicHighlight: studio('Classic Cartoon Highlight', { size: 10, opacity: 89, hardness: 100, taper: .85, velocity: 78 })
};

export const collectionCategories = [
  'Contornos decorativos', 'Texturas orgânicas', 'Metal', 'Aquarela', 'Fogo',
  'Spray e grafite', 'Materiais e efeitos', 'Rubber Hose 1930', 'Padrões', 'Legacy'
];

export function referenceColor(brush) {
  switch (brush.category) {
    case 'Texturas orgânicas': return '#852325';
    case 'Aquarela': return '#526f95';
    case 'Spray e grafite': return '#221727';
    case 'Materiais e efeitos': return '#537475';
    default: return '#351d35';
  }
}


export function describeBrush(brush) {
  if (brush.description) return brush.description;
  if (brush.category === 'Legacy') return 'Renderização original da versão 0.3.0 para manter o acabamento anterior.';
  if (brush.pattern) return 'Pinta o padrão mantendo seu alinhamento no papel, mesmo quando o traço muda de direção.';
  const head = brush.material ?? brush.tip;
  if (head.startsWith('fire-')) return 'Fogo contínuo com halo e núcleo luminoso. A velocidade e a direção modelam a chama.';
  if (head.startsWith('metal-')) return 'Faixas de sombra e reflexo acompanham a curva e dão volume ao traço.';
  if (head.startsWith('water-') || head === 'wash') return 'Pigmento translúcido que se acumula na sobreposição e deixa a granulação visível.';
  if (head.startsWith('spray')) return head === 'spray-drip' ? 'Névoa e partículas com gotas que descem no papel.' : 'Partículas dispersas formam textura suave em volta do traço.';
  if (head.startsWith('blood-')) return head === 'blood-wet' ? 'Pigmento denso com brilho úmido variável e bordas orgânicas.' : 'Pigmentação irregular em tons escuros, modulada por textura e sobreposição.';
  if (head.startsWith('kawaii-')) return 'Depósito orgânico que muda de acabamento entre macio, seco, irregular e intenso.';
  if (head.startsWith('star-')) return 'Repete estrelas de quatro pontas orientadas pelo movimento.';
  if (head === 'cracks') return 'Abre fissuras transparentes e ramificadas no pigmento.';
  if (brush.erase) return 'Remove pigmento da camada atual em vez de aplicar cor.';
  if (brush.smudge) return 'Mistura e arrasta a tinta da camada atual.';
  if (head === 'bristle') return 'As cerdas deixam estrias visíveis e respondem à direção do traço.';
  if (head === 'graphite') return 'Grão de grafite para marcas suaves e estudos de valor.';
  if (head === 'chisel') return 'Ponta chanfrada para alternar linhas finas e largas conforme a direção.';
  return 'Aplique o traço e ajuste o fluxo, a opacidade e a estabilização no painel.';
}
