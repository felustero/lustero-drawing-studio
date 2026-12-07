import { drawIcons } from './icons.js';
import { decorativeMaterials, materialNames } from './materials.js';
import { addPathNode, asPath, controlFor, distance, fromDrag, fromPoints, local, nearestOnGuide, nodesFor, organicCurve, pathData, recognize, refreshVector, shapeNames, svgShape, world } from './geometry.js';
import { canCorrectBrush, holdLimits, shapeModes } from './smart-stroke.js';
import { hexColor, rgba } from './colors.js';
import { layerFor, makeCanvas, MAX_LAYERS } from './engine.js';
import { layerVisible, layerLocked } from './layer-effects.js';
import { captureSelection, placeSelection } from './selection-edit.js';
import { adjustSelection, combineSelection, flood, full, mutateRaster, pushRaster, regionPath, toneRaster } from './raster.js';

const TAU = Math.PI * 2;
const svgNS = 'http://www.w3.org/2000/svg';
const guideNames = {
  ellipse: 'Elíptica', circle: 'Circular', line: 'Reta', curve: 'Curva', french: 'Francesa', radial: 'Radial',
  symmetry: 'Simetria', grid: 'Grade', perspective: 'Perspectiva de 1 ponto', perspective2: 'Perspectiva de 2 pontos',
  perspective3: 'Perspectiva de 3 pontos', lab: 'Rubber Hose Drawing Lab'
};

const lab = {
  'Cabeça oval': 'M-.88 0 C-.88-1 .88-1 .88 0 S-.88 1-.88 0 M-1 0H1 M0-1V1',
  'Tronco arredondado': 'M-.31-.81 Q0-.98 .31-.81 C.96-.43 1 .91 0 .95 C-1 .91-.96-.43-.31-.81Z M0-.94V.95',
  'Membros elásticos': 'M-.9-.5 C-.48-1 .48.98 .88.14 M-.95-.34 C-.52-.85 .4 1 .97.29',
  'Olhos Pie Cut': 'M-.46-.1 L-.1-.34 A.39.64 0 1 0-.09.15Z M.47-.1 L.8-.34 A.39.64 0 1 0 .81.15Z',
  'Luvas': 'M-.48.83 C-.55.43-.95.3-.9.02 Q-.85-.2-.64-.02 L-.54.08 L-.63-.55 Q-.62-.83-.43-.69 L-.3-.22 L-.29-.8 Q-.19-1 .01-.78 L.05-.2 L.18-.72 Q.35-.9.45-.66 L.39-.08 Q.76-.41.79-.12 Q.78.14.47.33 L.39.79Z M-.48.62Q0.53.39.59',
  'Sapatos': 'M-.87.34 Q-.98-.05-.44-.2 L.02-.31 Q.19-.84.54-.54 Q.62-.22.86.1 Q1 .33.76.6 L-.63.62Z M-.88.37Q0.49.89.35',
  'Focinho': 'M0-.17 C-.27-.7-1-.42-.92.17 C-.85.69-.2.72 0 .35 C.2.72.85.69.92.17 C1-.42.27-.7 0-.17Z M-.24-.22Q0-.5.24-.22 Q0 .2-.24-.22Z',
  'Bico': 'M-.92.02 Q-.21-.81.66-.48 Q.84-.27.97.04 Q.27.61-.49.38Z M-.86.03Q.17.28.97.04',
  'Orelhas': 'M-.17.83 C-.98.43-.99-.83-.65-.85 C-.29-.9-.2.33-.17.83Z M.17.83 C.98.43.99-.83.65-.85 C.29-.9.2.33.17.83Z',
  'Cauda': 'M-.84.07 C-.13 1.04.7.81.72.09 Q.71-.52.24-.34 Q-.09-.18.56-.12',
  'Linha de ação': 'M.63-.9 C-.94-.49-.45.57.61.89',
  'Proporções': 'M0-1V1 M-.76-.91H.76M-.76-.27H.76M-.76.28H.76M-.76.91H.76 M-.52-.57a.52.34 0 1 0 1.04 0a.52.34 0 1 0-1.04 0',
  'Expressões': 'M-.75-.37Q-.48-.7-.2-.4 M.2-.47Q.48-.67.75-.34 M-.62.16Q0.73.62.16 M-.62.16Q0.95.62.16',
  'Squash e stretch': 'M-1.02.13a.41.21 0 1 0 .82 0a.41.21 0 1 0-.82 0 M.23-.07a.28.67 0 1 0 .56 0a.28.67 0 1 0-.56 0 M-1.13.82H1.13',
  'Mandíbula': 'M-.85-.45 C-.84.1-.63.66-.27.84 Q0 1 .27.84 C.63.66.84.1.85-.45 M-.81.05H.81 M0-.68V.92',
  'Pupilas': 'M-.7 0a.24.54 0 1 0 .48 0a.24.54 0 1 0-.48 0 M.22 0a.24.54 0 1 0 .48 0a.24.54 0 1 0-.48 0 M-.94 0H.94',
  'Sobrancelhas': 'M-.92.15 Q-.68-.63-.23-.15 M-.92.15 Q-.61-.36-.23-.15 M.23-.15 Q.68-.63.92.15 M.23-.15 Q.61-.36.92.15',
  'Narizes': 'M-.65.25 C-.76-.24-.31-.53.01-.34 C.26-.59.72-.24.65.25 C.47.56-.46.58-.65.25 M-.21.33Q-.32.16-.46.31 M.21.33Q.32.16.46.31',
  'Bocas': 'M-.81-.19 Q0 .21.81-.19 C.58.53-.53.58-.81-.19Z M-.67.04Q0 .27.67.04 M0-.1V.4',
  'Cabelos cacheados': 'M-.75.66 C-1.13.24-.88-.31-.55-.22 C-.29-.11-.46.27-.72.13 C-1-.17-.47-.73-.05-.58 C.27-.45.14-.04-.12-.12 C-.49-.25.05-.85.48-.64 C.92-.43.52.09.36-.15 C.2-.44.83-.55.94-.18 Q.98.23.59.36',
  'Ondas e mechas': 'M-.93.61 C-.61-.14-.38.41-.08-.13 S.54-.77.94-.61 M-.91.74 C-.69.39-.35.55-.04.1 S.55-.57.92-.44 M-.74.85C-.54.61-.16.76.14.3 S.59-.31.85-.26',
  'Óculos': 'M-.92-.13 Q-.85-.47-.19-.39 Q-.04-.28-.12.19 Q-.61.49-.9.24Z M.92-.13 Q.85-.47.19-.39 Q.04-.28.12.19 Q.61.49.9.24Z M-.16-.17 Q0-.29.16-.17 M-.92-.06L-1.04-.14 M.92-.06L1.04-.14',
  'Pescoço e ombros': 'M-.31-.62 Q-.29.13-.39.23 C-.76.27-.91.44-.99.78 M.31-.62 Q.29.13.39.23 C.76.27.91.44.99.78 M-.38.3Q0 .74.38.3 M0-.61V.74',
  'Roupas e gola': 'M-.47-.44 Q-.67-.01-.91.31 L-.63.68 L-.3.39 L0 .79 L.3.39 L.63.68 L.91.31 Q.67-.01.47-.44 M-.46-.42Q0 .36.46-.42 M0 .79V.94'
};

function svg(parent, tag, attributes) {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent.append(element);
  return element;
}

const px = (value, min, max) => Math.max(min, Math.min(max, value));
const normalizedAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const rectangle = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) });

export function connectDrawingTools(host) {
  const { $, button, actions, open, announce, preferences, save, labelWith, field, formWith } = host;
  const overlay = $('#overlay');
  const bar = $('#mode-bar');
  let draft = null;
  let interpretations = [];
  let smartOriginal = null;
  let target = null;
  let nodeIndex = -1;
  let drawing = null;
  let bezier = [];
  let guide = null;
  let placingGuide = false;
  let selection = null;
  let rasterDraft = null;
  let clipBoard = null;
  let smartTimer = 0;
  let shapeKind = 'ellipse';
  let gradientKind = 'linear';
  let selectionKind = 'rect';
  let selectionOperation = 'replace';
  let polygonPoints = [];
  let fillAll = false;
  let fillReference = false;
  let fillLayerId = '';
  let fillExpand = 0;
  let fillSmooth = false;
  let fillTolerance = 24;
  let fillGap = 0;
  let liquifyRadius = 65;
  let liquifyStrength = 75;

  const style = () => ({
    stroke: preferences.color, fill: preferences.shapeFill ? preferences.secondary : null,
    width: preferences.shapeWidth ?? host.brush()?.size ?? 8
  });

  function picker(label, names, value, change) {
    const input = document.createElement('select');
    input.setAttribute('aria-label', label);
    for (const [key, text] of Object.entries(names)) input.append(new Option(text, key));
    input.value = value;
    input.onchange = () => change(input.value);
    return input;
  }

  function rememberGuide() {
    host.project().guide = guide ? { ...guide } : undefined;
    host.changed();
  }

  function reset() {
    clearTimeout(smartTimer);
    clearRasterDraft();
    draft = target = drawing = selection = null;
    interpretations = [];
    smartOriginal = null;
    guide = host.project()?.guide ? { ...host.project().guide } : null;
    placingGuide = false;
    bezier = [];
    polygonPoints = [];
    selectionOperation = 'replace';
    fillLayerId = host.project()?.fillLayerId ?? '';
    render();
  }

  function mode() {
    const tool = preferences.tool;
    if (tool !== 'selecao') polygonPoints = [];
    const controls = [];
    const maskControls = host.maskControls();
    if (maskControls.length) {
      controls.push(...maskControls);
    } else if (rasterDraft) {
      const ratio = button('Bloquear proporções', () => {
        rasterDraft.proportional = !rasterDraft.proportional;
        mode();
      }, '', 'lock');
      ratio.setAttribute('aria-pressed', String(rasterDraft.proportional));
      const flip = (key, label, symbol) => button(label, () => {
        rasterDraft.model[key] *= -1;
        renderRasterDraft();
        render();
      }, '', symbol);
      controls.push(button('Aplicar transformação', applyRasterDraft, 'primary', 'confirm'),
        button('Cancelar', cancel, '', 'cancel'), ratio,
        flip('sx', 'Espelhar H', 'flip-h'), flip('sy', 'Espelhar V', 'flip-v'));
    } else if (draft) {
      const note = document.createElement('span');
      note.className = 'mode-note';
      note.textContent = smartOriginal && draft.kind === 'bezier' ? 'Curva orgânica' : shapeNames[draft.kind];
      if (smartOriginal) note.prepend(host.icon(draft.kind === 'bezier' ? 'smart-curve' : 'smart-shape'));
      controls.push(note);
      if (interpretations.length > 1) {
        controls.push(picker('Interpretação do traço', Object.fromEntries(interpretations.map((item) =>
          [item.kind, item.kind === 'bezier' ? 'Curva orgânica' : shapeNames[item.kind]])), draft.kind, (kind) => {
          draft = structuredClone(interpretations.find((item) => item.kind === kind));
          nodeIndex = -1;
          render();
        }));
      }
      controls.push(button('Ajustar', properties), button(target ? 'Salvar objeto' : 'Aplicar', apply, 'primary'), button('Cancelar', cancel));
      if (smartOriginal) controls.push(button('Manter à mão livre', restoreSmartStroke));
    } else if (placingGuide && guide) {
      controls.push(button('Ajustar régua', guideDialog, '', 'adjust-ruler'), button('Concluir régua', () => { placingGuide = false; render(); }, 'primary', 'confirm'));
    } else if (tool === 'formas') {
      controls.push(picker('Tipo de forma', shapeNames, shapeKind, (value) => { shapeKind = value; bezier = []; render(); }));
      if (shapeKind === 'bezier') {
        const finish = button('Editar caminho', () => {
          if (bezier.length < 2) return;
          draft = fromPoints('bezier', bezier, style());
          bezier = [];
          render();
        }, 'primary', 'bezier');
        finish.disabled = bezier.length < 2;
        controls.push(finish);
      }
      controls.push(picker('Correção de formas', shapeModes, preferences.smartShapeMode, (value) => {
        preferences.smartShapeMode = value;
        save();
        host.refreshAssistance();
      }));
    } else if (tool === 'objetos') {
      const note = document.createElement('span');
      note.className = 'mode-note';
      note.textContent = 'Toque num objeto para editar';
      controls.push(note, button('Liquefação', () => host.selectTool('liquify'), '', 'liquify'));
    } else if (tool === 'liquify') {
      controls.push(button('Liquefação · Ajustar', () => {
        const radius = field('range', { min: 12, max: 150, value: liquifyRadius });
        const strength = field('range', { min: 1, max: 100, value: liquifyStrength });
        open('Ajustar liquefação', formWith('Aplicar ajustes', () => {
          liquifyRadius = Number(radius.value);
          liquifyStrength = Number(strength.value);
          host.close();
        }, labelWith('Raio (px)', radius), labelWith('Força (%)', strength)));
      }, '', 'liquify'), button('Objetos e nós', () => host.selectTool('objetos'), '', 'nodes'));
    } else if (tool === 'gradiente') {
      controls.push(picker('Tipo de gradiente', { linear: 'Linear', radial: 'Radial' }, gradientKind, (value) => { gradientKind = value; }));
    } else if (tool === 'balde') {
      controls.push(button('Ajustes do balde', fillDialog, '', 'fill-tolerance'));
    } else if (tool === 'selecao' || selection) {
      if (tool === 'selecao') {
        controls.push(picker('Tipo de seleção', { rect: 'Retângulo', ellipse: 'Elipse', lasso: 'Laço livre', polygon: 'Laço poligonal', wand: 'Varinha mágica', color: 'Selecionar por cor' }, selectionKind, (value) => {
          selectionKind = value;
          polygonPoints = [];
          render();
        }));
        if (selectionKind === 'polygon' && polygonPoints.length) {
          const done = button('Fechar laço', closePolygon, 'primary');
          done.disabled = polygonPoints.length < 3;
          controls.push(done, button('Cancelar laço', () => { polygonPoints = []; render(); }));
        } else if (selectionKind === 'wand' || selectionKind === 'color') controls.push(button('Tolerância', fillDialog));
        if (selectionOperation !== 'replace') {
          const label = { add: 'Adicionar à seleção', subtract: 'Subtrair da seleção', intersect: 'Intersectar seleção' }[selectionOperation];
          controls.push(Object.assign(document.createElement('span'), { className: 'mode-note', textContent: label }));
        }
      }
      if (tool === 'selecao' || selection || clipBoard) controls.push(button('Editar seleção', selectionDialog, '', 'edit-select'));
    }
    bar.replaceChildren(...controls);
    drawIcons(bar);
    bar.hidden = controls.length === 0;
  }

  function handles() {
    if (!draft) return [];
    const controls = [
      { key: 'size', ...world(draft, { x: 1, y: 1 }) },
      { key: 'rotate', ...world(draft, { x: 0, y: -1 - 24 / Math.max(.01, host.scale() * draft.ry) }) }
    ];
    nodesFor(draft).forEach((node, index) => {
      controls.push({ key: 'node', index, ...world(draft, node) });
      if (draft.kind === 'bezier' && index === nodeIndex) {
        controls.push({ key: 'tangent', index, ...world(draft, controlFor(node)) });
        controls.push({ key: 'tangent-in', index, ...world(draft, controlFor(node, true)) });
      }
    });
    return controls;
  }

  function guidePoints() {
    if (guide.kind === 'perspective2') return [world(guide, { x: -.75, y: 0 }), world(guide, { x: .75, y: 0 })];
    if (guide.kind === 'perspective3') return [world(guide, { x: -.75, y: -.33 }), world(guide, { x: .75, y: -.33 }), world(guide, { x: 0, y: .78 })];
    return [guide];
  }

  function curveSamples() {
    return Array.from({ length: 65 }, (_, index) => {
      const x = index / 32 - 1;
      const y = guide.kind === 'french' ? .7 * Math.sin(x * 4.2) * (1 - .45 * x) : .78 * (x * x - .5);
      return world(guide, { x, y });
    });
  }

  function drawGuide() {
    if (!guide?.visible) return;
    const project = host.project();
    const group = svg(overlay, 'g', { opacity: (guide.opacity ?? 70) / 70 });
    if (guide.kind === 'grid') {
      let d = '';
      for (let x = (guide.x % guide.rx + guide.rx) % guide.rx; x <= project.width; x += guide.rx) d += `M${x} 0V${project.height}`;
      for (let y = (guide.y % guide.ry + guide.ry) % guide.ry; y <= project.height; y += guide.ry) d += `M0 ${y}H${project.width}`;
      svg(group, 'path', { d, class: 'guide' });
    } else if (guide.kind === 'lab') {
      const transform = `translate(${guide.x} ${guide.y}) rotate(${guide.angle * 180 / Math.PI}) scale(${guide.rx} ${guide.ry})`;
      svg(group, 'path', { d: lab[guide.study] ?? lab['Cabeça oval'], transform, class: 'guide' });
    } else if (guide.kind === 'curve' || guide.kind === 'french') {
      svg(group, 'polyline', { points: curveSamples().map(({ x, y }) => `${x},${y}`).join(' '), class: 'guide' });
    } else if (guide.kind.startsWith('perspective') || guide.kind === 'radial') {
      for (const p of guidePoints()) {
        for (let i = 0; i < 8; i++) {
          const a = guide.angle + i * Math.PI / 8;
          const dx = Math.cos(a) * Math.hypot(project.width, project.height);
          const dy = Math.sin(a) * Math.hypot(project.width, project.height);
          svg(group, 'line', { x1: p.x - dx, y1: p.y - dy, x2: p.x + dx, y2: p.y + dy, class: 'guide' });
        }
      }
    } else {
      const line = guide.kind === 'line' || guide.kind === 'symmetry';
      const model = { ...guide, kind: line ? 'line' : 'ellipse', closed: !line, nodes: line ? [{ x: -1, y: 0 }, { x: 1, y: 0 }] : undefined };
      svg(group, 'path', { d: pathData(model), class: 'guide' });
    }
    if (placingGuide) {
      const end = world(guide, { x: 1, y: 0 });
      for (const point of [guide, end]) svg(group, 'circle', { cx: point.x, cy: point.y, r: 6 / host.scale(), class: 'handle' });
    }
  }

  function effectiveSelection() {
    return drawing?.type === 'selection' ? drawing.shape : selection;
  }

  function selectionData(value, inverted = value?.inverted) {
    if (!value) return '';
    const project = host.project();
    return (inverted ? `M0 0H${project.width}V${project.height}H0Z ` : '') + (value.path ?? pathData(value.shape));
  }

  function render() {
    const project = host.project();
    if (!project) return;
    overlay.replaceChildren();
    const boundary = svg(overlay, 'svg', { width: project.width, height: project.height, overflow: 'hidden' });
    drawGuide();
    // Clip guide and artwork previews to the paper. Handles can extend beyond it.
    while (overlay.childElementCount > 1) boundary.append(overlay.lastElementChild);
    const selected = effectiveSelection();
    if (selected && !rasterDraft) {
      svg(boundary, 'path', { d: selectionData(selected), fill: '#a332901a', 'fill-rule': 'evenodd', class: 'outline' }).style.fill = '#a332901a';
    }
    if (polygonPoints.length && preferences.tool === 'selecao') {
      svg(boundary, 'polyline', {
        points: polygonPoints.map(({ x, y }) => `${x},${y}`).join(' '), fill: 'none', class: 'outline'
      });
      for (const point of polygonPoints) svg(boundary, 'circle', { cx: point.x, cy: point.y, r: 4 / host.scale(), class: 'handle' });
    }
    const model = draft ?? drawing?.model;
    if (model) {
      svg(boundary, 'g', {}).innerHTML = svgShape(model);
    }
    if (rasterDraft) {
      const model = rasterFrame();
      svg(overlay, 'path', { d: pathData(model), class: 'outline' });
      for (const handle of rasterHandles(model)) {
        svg(overlay, 'circle', { cx: handle.x, cy: handle.y, r: 6 / host.scale(), class: 'handle', 'data-handle': handle.key });
      }
    }
    if (draft) {
      const frame = { ...draft, kind: 'rect', nodes: undefined, closed: true };
      svg(overlay, 'path', { d: pathData(frame), class: 'outline' });
      for (const handle of handles().filter((item) => !item.key.startsWith('tangent'))) {
        svg(overlay, 'circle', { cx: handle.x, cy: handle.y, r: 5.3 / host.scale(),
          class: 'handle' + (handle.key === 'node' && handle.index === nodeIndex ? ' selected' : ''), 'data-handle': handle.key });
      }
      for (const handle of handles().filter((item) => item.key.startsWith('tangent'))) {
        const origin = world(draft, draft.nodes[nodeIndex]);
        svg(overlay, 'line', { x1: origin.x, y1: origin.y, x2: handle.x, y2: handle.y, class: 'outline' });
        svg(overlay, 'circle', { cx: handle.x, cy: handle.y, r: 4.5 / host.scale(), class: 'handle', 'data-handle': handle.key });
      }
    } else if (bezier.length) {
      if (bezier.length > 1) {
        svg(boundary, 'path', { d: pathData(fromPoints('bezier', bezier, style())), stroke: preferences.color, 'stroke-width': style().width, fill: 'none' });
      }
      for (const point of bezier) svg(overlay, 'circle', { cx: point.x, cy: point.y, r: 5 / host.scale(), class: 'handle' });
    }
    if (drawing?.type === 'gradient') {
      const { start, end } = drawing;
      svg(boundary, 'line', { x1: start.x, y1: start.y, x2: end.x, y2: end.y, class: 'outline' });
    }
    if (drawing?.type === 'liquify') {
      const point = drawing.points.at(-1);
      svg(boundary, 'circle', { cx: point.x, cy: point.y, r: liquifyRadius, class: 'outline' });
    }
    // Keep select/button focus and avoid rebuilding the mode bar on each drag frame.
    if (!drawing) mode();
  }

  function cancel() {
    clearRasterDraft();
    draft = target = drawing = null;
    interpretations = [];
    smartOriginal = null;
    nodeIndex = -1;
    render();
    host.syncHistory();
  }

  function restoreSmartStroke() {
    if (!smartOriginal) return false;
    const original = smartOriginal;
    cancel();
    host.keepStroke(original);
    return true;
  }

  function apply(originalAction) {
    const automatic = typeof originalAction?.undo === 'function';
    if (!draft) return;
    const project = host.project();
    const active = host.layer();
    const originalLayers = project.layers;
    const above = originalLayers[originalLayers.indexOf(active) + 1];
    const nearby = above?.objects && above.groupId === active.groupId && layerVisible(project, above) && !layerLocked(project, above) ? above : null;
    let layer = target?.layer ?? (active.objects ? active : nearby);
    let newLayer = false;
    if (!layer) {
      if (originalLayers.length >= MAX_LAYERS) { if (!automatic) announce('Libere uma camada para inserir o objeto.'); return false; }
      layer = layerFor(project, 'Objetos ' + (originalLayers.filter((item) => item.objects).length + 1), {
        objects: [], groupId: active.groupId
      });
      newLayer = true;
    }
    if (layerLocked(project, layer) || !layerVisible(project, layer)) { announce('Desbloqueie e mostre a camada vetorial.'); return; }
    const index = target?.index;
    const object = { ...draft, id: draft.id ?? crypto.randomUUID() };
    const before = layer.objects;
    if (index === undefined && before.length >= 500) { if (!automatic) announce('A camada aceita até 500 objetos.'); return false; }
    const after = typeof index === 'number' ? before.map((item, i) => i === index ? object : item) : [...before, object];
    const layerIndex = project.layers.indexOf(active) + 1;
    const layers = newLayer ? [...originalLayers.slice(0, layerIndex), layer, ...originalLayers.slice(layerIndex)] : originalLayers;
    const activeId = project.activeId;
    const update = (list, objects) => {
      project.layers = list;
      if (!list.some((item) => item.id === project.activeId)) project.activeId = activeId;
      layer.objects = objects;
      refreshVector(layer);
    };
    if (automatic) originalAction.undo();
    host.history().push({
      label: automatic ? 'Correção automática de formas' : undefined,
      bytes: (newLayer ? project.width * project.height * 4 : 0) + (automatic ? originalAction.bytes : 0),
      undo: () => { update(originalLayers, before); if (automatic) originalAction.redo(); },
      redo: () => { if (automatic) originalAction.undo(); update(layers, after); }
    });
    update(layers, after);
    host.record(object.stroke, ...(object.fill ? [object.fill] : []));
    cancel();
    host.edited();
    return true;
  }

  function properties() {
    if (!draft) return;
    const fields = [
      ['x', 'Posição X', -4000, 4000], ['y', 'Posição Y', -4000, 4000],
      ['rx', 'Largura', 2, 6400, 2], ['ry', 'Altura', 2, 6400, 2],
      ['angle', 'Rotação (°)', -360, 360, 180 / Math.PI], ['width', 'Espessura', 0, 200]
    ];
    const entries = fields.map(([key, label, min, max, factor = 1]) => {
      const input = field('number', { min, max, step: 'any', required: true, value: Math.round(draft[key] * factor * 10) / 10 });
      return [key, factor, input, labelWith(label, input)];
    });
    const stroke = field('color', { value: draft.stroke.slice(0, 7) });
    const fill = field('color', { value: (draft.fill || preferences.secondary).slice(0, 7) });
    const filled = field('checkbox', { checked: !!draft.fill });
    const closed = field('checkbox', { checked: draft.closed });
    const widthFactors = draft.inkProfile ? ['Início', 'Meio', 'Fim'].map((label) => {
      const input = field('number', { value: 100, min: 10, max: 200, step: 1, required: true });
      return { input, control: labelWith(label + ' do perfil de tinta (%)', input) };
    }) : [];
    const decoration = draft.decoration ?? { material: '', size: 42, spacing: 57, tilt: 0, alternate: 0, lineWeight: 100, follows: true, double: false };
    const border = picker('Contorno decorativo', { '': 'Contorno contínuo', ...Object.fromEntries([...decorativeMaterials].map((id) => [id, materialNames[id]])) }, decoration.material, () => {});
    const borderFields = [['size', 'Tamanho do ornamento', 1, 200], ['spacing', 'Espaçamento do ornamento (%)', 4, 100],
      ['tilt', 'Rotação do ornamento (°)', -180, 180], ['alternate', 'Alternar escala (%)', 0, 100],
      ['lineWeight', 'Espessura do ornamento (%)', 10, 200]].map(([key, label, min, max]) => {
      const input = field('number', { value: decoration[key], min, max, required: true });
      return { key, input, control: labelWith(label, input) };
    });
    const follow = field('checkbox', { checked: decoration.follows });
    const double = field('checkbox', { checked: decoration.double });
    const extra = [...borderFields.map(({ control }) => control), labelWith('Seguir direção do caminho', follow, true), labelWith('Ornamento com linha dupla', double, true)];
    const toggleBorder = () => extra.forEach((node) => { node.hidden = !border.value; });
    border.onchange = toggleBorder;
    toggleBorder();
    const sides = draft.kind === 'polygon' && !draft.nodes ?
      field('number', { value: draft.sides ?? 5, min: 3, max: 20, required: true }) : null;
    const deleteObject = target && button('Excluir objeto', () => {
      const { layer, index } = target;
      const before = layer.objects;
      const after = before.filter((_, i) => i !== index);
      const change = (objects) => { layer.objects = objects; refreshVector(layer); };
      change(after);
      host.history().push({ bytes: 0, undo: () => change(before), redo: () => change(after) });
      host.close();
      cancel();
      host.edited();
    }, 'outlined', 'delete-object');
    const commands = [button('Converter em caminho', () => { draft = asPath(draft); render(); properties(); }, 'outlined', 'to-path')];
    if (draft.kind === 'bezier' && nodeIndex >= 0) {
      commands.push(button('Nó angular', () => {
        const node = draft.nodes[nodeIndex];
        const incoming = controlFor(node, true);
        Object.assign(node, { corner: true, inU: incoming.x - node.x, inV: incoming.y - node.y });
        render(); host.close();
      }, 'outlined', 'corner-node'), button('Nó suave', () => {
        const node = draft.nodes[nodeIndex];
        const adjacent = draft.nodes[nodeIndex + 1] ?? draft.nodes[nodeIndex - 1];
        if (adjacent && Math.hypot(node.u || 0, node.v || 0) < .005) {
          node.u = (adjacent.x - node.x) / 4;
          node.v = (adjacent.y - node.y) / 4;
        }
        node.corner = false;
        render(); host.close();
      }, 'outlined', 'smooth-node'), button('Adicionar nó', () => {
        if (draft.nodes.length >= 128) { announce('O caminho aceita até 128 nós.'); return; }
        addPathNode(draft, nodeIndex++);
        render(); host.close();
      }, 'outlined', 'node-add'), button('Remover nó', () => {
        if (draft.nodes.length <= 2) { announce('Um caminho precisa de dois nós.'); return; }
        draft.nodes.splice(nodeIndex, 1);
        nodeIndex = -1;
        render(); host.close();
      }, 'outlined', 'node-remove'));
    }
    if (deleteObject) commands.push(deleteObject);
    const form = formWith('Aplicar ajustes', () => {
      for (const [key, factor, input] of entries) draft[key] = Number(input.value) / factor;
      draft.stroke = stroke.value + draft.stroke.slice(7);
      draft.fill = filled.checked ? fill.value + (draft.fill?.slice(7) || '') : null;
      if (widthFactors.length) {
        const [a, b, c] = widthFactors.map(({ input }) => input.valueAsNumber / 100);
        const weights = draft.inkProfile.weights;
        draft.inkProfile.weights = weights.map((weight, i) => {
          const t = 2 * i / (weights.length - 1);
          const factor = t <= 1 ? a + (b - a) * t : b + (c - b) * (t - 1);
          return px(weight * factor, .012, 2);
        });
      }
      if (border.value) {
        draft.decoration = { material: border.value, follows: follow.checked, double: double.checked };
        for (const { key, input } of borderFields) draft.decoration[key] = Number(input.value);
      } else delete draft.decoration;
      if (sides) draft.sides = Number(sides.value);
      draft.closed = closed.checked && nodesFor(draft).length !== 2;
      render(); host.close();
    }, ...entries.map(([, , , label]) => label), labelWith('Contorno', stroke), labelWith('Cor de preenchimento', fill),
    labelWith('Preencher', filled, true), labelWith('Caminho fechado', closed, true), ...widthFactors.map(({ control }) => control), ...(sides ? [labelWith('Número de lados', sides)] : []), labelWith('Contorno', border), ...extra);
    form.classList.add('compact-form');
    open('Ajustar objeto', form, actions(...commands));
  }

  function guideDialog() {
    const project = host.project();
    guide ??= { kind: 'ellipse', x: project.width / 2, y: project.height / 2, rx: project.width * .3, ry: project.height * .25, angle: 0, visible: true, snap: true, study: Object.keys(lab)[0] };
    const type = picker('Tipo de régua', guideNames, guide.kind, (value) => {
      guide.kind = value;
      if (value === 'circle') guide.ry = guide.rx;
      if (value === 'grid') guide.rx = guide.ry = 60;
      guideDialog();
      render();
    });
    const show = field('checkbox', { checked: guide.visible });
    const opacity = field('number', { value: guide.opacity ?? 70, min: 10, max: 100, required: true });
    const snap = field('checkbox', { checked: guide.snap });
    const study = picker('Guia Rubber Hose', Object.fromEntries(Object.keys(lab).map((name) => [name, name])), guide.study, (value) => { guide.study = value; });
    const definitions = [['x', 'Centro X', -3200, 3200], ['y', 'Centro Y', -3200, 3200], ['rx', 'Raio horizontal / passo X', 8, 3200], ['ry', 'Raio vertical / passo Y', 8, 3200], ['angle', 'Inclinação (°)', -360, 360, 180 / Math.PI]];
    const inputs = definitions.map(([key, name, min, max, factor = 1]) => {
      const input = field('number', { min, max, step: 'any', required: true, value: Math.round(guide[key] * factor) });
      return { key, factor, input, label: labelWith(name, input) };
    });
    const form = formWith('Posicionar na tela', () => {
      for (const { key, factor, input } of inputs) guide[key] = Number(input.value) / factor;
      if (guide.kind === 'circle') guide.ry = guide.rx;
      guide.visible = show.checked;
      guide.opacity = Number(opacity.value);
      guide.snap = snap.checked;
      rememberGuide();
      placingGuide = guide.visible;
      host.close(); render();
    }, labelWith('Régua', type), ...(guide.kind === 'lab' ? [labelWith('Modelo', study)] : []),
    ...inputs.map(({ label }) => label), labelWith('Opacidade da guia (%)', opacity), labelWith('Exibir guia', show, true), labelWith('Atrair traço à guia', snap, true));
    form.classList.add('compact-form');
    open('Réguas e guias', form, button(guide.visible ? 'Ocultar guia' : 'Mostrar guia', () => {
      guide.visible = !guide.visible; placingGuide = false; rememberGuide(); host.close(); render();
    }, 'outlined', guide.visible ? 'hidden' : 'eye'));
  }

  function snap(point) {
    if (!guide?.visible || !guide.snap || placingGuide || guide.kind === 'symmetry' || guide.kind === 'lab') return point;
    let nearest;
    if (guide.kind === 'curve' || guide.kind === 'french') {
      nearest = curveSamples().reduce((best, item) => distance(point, item) < distance(point, best) ? item : best);
    } else if (guide.kind.startsWith('perspective') || guide.kind === 'radial') {
      nearest = guidePoints().map((position) => nearestOnGuide({ ...guide, ...position, kind: 'radial', rx: 1, ry: 1 }, point))
        .reduce((best, item) => distance(point, item) < distance(point, best) ? item : best);
    } else nearest = nearestOnGuide(guide, point);
    return { ...point, ...nearest };
  }

  function mirror(point) {
    if (!guide?.visible || !guide.snap || guide.kind !== 'symmetry') return null;
    const position = local(guide, point);
    return { ...point, ...world(guide, { x: position.x, y: -position.y }) };
  }

  function begin(point) {
    if (rasterDraft) {
      const base = { ...rasterDraft.model };
      const handle = rasterHandles(rasterFrame()).find((item) => distance(point, item) < 19 / host.scale());
      drawing = { type: 'raster-transform', start: point, base, handle };
      return true;
    }
    if (draft) {
      const available = handles();
      const tolerance = 14 / host.scale();
      const handle = available.filter((item) => !item.key.startsWith('tangent') || distance(item, world(draft, draft.nodes[item.index])) > 7 / host.scale())
        .sort((a, b) => distance(point, a) - distance(point, b))[0];
      const selected = handle && distance(point, handle) < tolerance ? handle : null;
      if (selected?.key === 'node' || selected?.key.startsWith('tangent')) nodeIndex = selected.index;
      drawing = { type: 'edit', start: point, base: structuredClone(draft), handle: selected };
      render();
      return true;
    }
    if (placingGuide && guide) {
      drawing = { type: 'guide', start: point, base: { ...guide },
        resize: distance(point, world(guide, { x: 1, y: 0 })) < 19 / host.scale() };
      return true;
    }
    const tool = preferences.tool;
    if (tool === 'formas') {
      if (shapeKind === 'curve') {
        drawing = { type: 'draw-vector-curve', points: [point] };
      } else if (shapeKind === 'bezier') {
        if (bezier.length >= 128) { announce('O caminho aceita até 128 nós.'); return true; }
        bezier.push({ ...point, u: 0, v: 0 });
        drawing = { type: 'node' };
      } else drawing = { type: 'shape', start: point, model: fromDrag(shapeKind, point, point, style()) };
      render();
      return true;
    }
    if (tool === 'objetos') {
      const context = host.renderer().ctx;
      for (const layer of [...host.project().layers].reverse()) {
        if (!layerVisible(host.project(), layer) || layerLocked(host.project(), layer) || !layer.objects) continue;
        for (let index = layer.objects.length - 1; index >= 0; index--) {
          const item = layer.objects[index];
          const path = new Path2D(pathData(item));
          context.save();
          context.lineWidth = Math.max(item.width, 22 / host.scale());
          const hit = context.isPointInStroke(path, point.x, point.y) || (item.closed && context.isPointInPath(path, point.x, point.y));
          context.restore();
          if (hit) {
            draft = structuredClone(item);
            target = { layer, index };
            nodeIndex = -1;
            render();
            return true;
          }
        }
      }
      return true;
    }
    if (tool === 'gradiente') { drawing = { type: 'gradient', start: point, end: point }; return true; }
    if (tool === 'liquify') {
      drawing = { type: 'liquify', points: [point] };
      render();
      return true;
    }
    if (tool === 'selecao') {
      if (selectionKind === 'polygon') {
        drawing = { type: 'polygon-vertex', start: point };
        return true;
      }
      if (selectionKind === 'wand' || selectionKind === 'color') {
        drawing = { type: 'color-selection', start: point };
        return true;
      }
      drawing = { type: 'selection', start: point, points: [point], shape: null };
      return true;
    }
    if (tool === 'balde') {
      // Defer the fill until release so a second touch can still start navigation.
      drawing = { type: 'bucket', start: point };
      return true;
    }
    return false;
  }

  function update(point) {
    if (!drawing) return;
    const { type, start, base, handle } = drawing;
    if (type === 'raster-transform') {
      const model = rasterDraft.model;
      if (handle?.key === 'raster-angle') {
        model.angle = normalizedAngle(base.angle + Math.atan2(point.y - base.y, point.x - base.x) - Math.atan2(start.y - base.y, start.x - base.x));
      } else if (handle?.key === 'raster-size') {
        const normalized = local(base, point);
        const original = local(base, start);
        const sx = px(Math.abs(normalized.x / (original.x || 1)) * Math.abs(base.sx), .04, 4);
        const sy = px(Math.abs(normalized.y / (original.y || 1)) * Math.abs(base.sy), .04, 4);
        model.sx = Math.sign(base.sx) * sx;
        model.sy = Math.sign(base.sy) * (rasterDraft.proportional ? px(sx * Math.abs(base.sy / base.sx), .04, 4) : sy);
      } else {
        model.x = base.x + point.x - start.x;
        model.y = base.y + point.y - start.y;
      }
      renderRasterDraft();
    } else if (type === 'draw-vector-curve') {
      if (drawing.points.length < 1024 && distance(point, drawing.points.at(-1)) > 1.5 / host.scale()) drawing.points.push(point);
      drawing.model = fromPoints('polygon', drawing.points, { ...style(), fill: null });
    } else if (type === 'edit') {
      if (handle?.key === 'rotate') {
        draft.angle = normalizedAngle(base.angle + Math.atan2(point.y - base.y, point.x - base.x) - Math.atan2(start.y - base.y, start.x - base.x));
      } else if (handle?.key === 'size') {
        const normalized = local(base, point);
        draft.rx = Math.max(2, Math.abs(normalized.x) * base.rx);
        draft.ry = Math.max(2, Math.abs(normalized.y) * base.ry);
        if (draft.kind === 'circle' && Math.abs(draft.rx - draft.ry) > 1) draft.kind = 'ellipse';
        if (draft.kind === 'square' && Math.abs(draft.rx - draft.ry) > 1) draft.kind = 'rect';
      } else if (handle) {
        const next = local(draft, point);
        draft.nodes ??= nodesFor(draft).map((node) => ({ ...node }));
        const node = draft.nodes[handle.index];
        if (handle.key === 'tangent') Object.assign(node, { u: next.x - node.x, v: next.y - node.y });
        else if (handle.key === 'tangent-in') {
          if (node.corner) Object.assign(node, { inU: next.x - node.x, inV: next.y - node.y });
          else Object.assign(node, { u: node.x - next.x, v: node.y - next.y });
        } else Object.assign(node, next);
      } else {
        draft.x = base.x + point.x - start.x;
        draft.y = base.y + point.y - start.y;
      }
    } else if (type === 'guide') {
      if (drawing.resize) {
        guide.rx = px(distance(point, guide), 8, 3200);
        guide.angle = Math.atan2(point.y - guide.y, point.x - guide.x);
        if (guide.kind === 'circle') guide.ry = guide.rx;
      } else {
        guide.x = base.x + point.x - start.x;
        guide.y = base.y + point.y - start.y;
      }
    } else if (type === 'node') {
      const node = bezier.at(-1);
      node.u = point.x - node.x;
      node.v = point.y - node.y;
    } else if (type === 'shape') drawing.model = fromDrag(shapeKind, start, point, style());
    else if (type === 'gradient') drawing.end = point;
    else if (type === 'liquify') {
      if (distance(drawing.points.at(-1), point) < 3) return;
      drawing.points.push(point);
    }
    else if (type === 'selection') {
      if (selectionKind === 'lasso' && distance(drawing.points.at(-1), point) > 4 / host.scale()) drawing.points.push(point);
      if (drawing.points.length > 256) drawing.points.splice(1, 1);
      drawing.shape = { inverted: false, bounds: rectangle(start, point),
        shape: selectionKind === 'lasso' ? fromPoints('polygon', drawing.points, {}, true) : fromDrag(selectionKind, start, point, {}) };
    }
    render();
  }

  function rasterEdit(painter, bounds, label) {
    const layer = host.layer();
    if (layer.objects || layer.pattern || layer.imagePlacement || layerLocked(host.project(), layer) || !layerVisible(host.project(), layer)) {
      announce('Selecione uma camada raster visível e desbloqueada.');
      return false;
    }
    const changed = mutateRaster(layer, host.history(), bounds ?? full(layer), painter, label);
    if (changed) host.edited();
    return changed;
  }

  function end(point) {
    if (!drawing) return;
    const current = drawing;
    if (point) update(point);
    drawing = null;
    if (point && current.type === 'shape' && distance(point, current.start) > 4 / host.scale()) draft = current.model;
    if (point && current.type === 'draw-vector-curve') {
      draft = organicCurve(current.points, { ...style(), fill: null }, preferences.curveStrength);
    }
    if (!point && current.type === 'raster-transform') {
      rasterDraft.model = current.base;
      renderRasterDraft();
    }
    if (point && current.type === 'selection' && current.shape && (selectionKind !== 'lasso' || current.points.length > 2)) {
      applySelection(current.shape);
    }
    if (point && current.type === 'polygon-vertex' && distance(point, current.start) < 10 / host.scale()) {
      if (polygonPoints.length >= 3 && distance(point, polygonPoints[0]) < 13 / host.scale()) closePolygon();
      else if (polygonPoints.length < 128) polygonPoints.push(point);
      else announce('Feche o laço antes de adicionar mais pontos.');
    }
    if (point && current.type === 'color-selection') {
      try {
        const layer = host.layer();
        const read = (ctx) => regionPath(ctx, current.start, fillTolerance, selectionKind === 'color');
        const path = fillReference ? host.renderer().sampleArtwork(read) : read(layer.ctx);
        if (path) applySelection({ path, inverted: false, shape: { x: current.start.x, y: current.start.y } });
      } catch (error) { announce(error.message); }
    }
    if (point && current.type === 'guide') rememberGuide();
    if (!point && current.type === 'guide') guide = current.base;
    if (point && current.type === 'gradient' && distance(current.start, current.end) > 2) {
      const { start, end } = current;
      if (rasterEdit((ctx) => {
        const gradient = gradientKind === 'radial' ? ctx.createRadialGradient(start.x, start.y, 0, start.x, start.y, distance(start, end))
          : ctx.createLinearGradient(start.x, start.y, end.x, end.y);
        gradient.addColorStop(0, preferences.color);
        gradient.addColorStop(1, preferences.secondary);
        ctx.save();
        applyClip(ctx);
        if (host.layer().alphaLock) ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      })) host.record(preferences.color, preferences.secondary);
    }
    if (point && current.type === 'bucket' && rasterEdit((ctx) => {
      const fill = (source) => flood(host.layer(), source, current.start, preferences.color, fillTolerance, fillAll,
        clip(), fillGap, fillExpand, fillSmooth);
      const reference = host.project().layers.find((item) => item.id === fillLayerId);
      return fillReference ? host.renderer().sampleArtwork(fill) : fill(reference?.ctx ?? ctx);
    })) host.record(preferences.color);
    if (point && current.type === 'liquify' && current.points.length > 1) {
      if (host.layer().alphaLock) announce('Desative o bloqueio alfa para liquefazer a camada.');
      else {
        const pad = liquifyRadius + 2;
        const bounds = { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity };
        for (const p of current.points) {
          bounds.x = Math.min(bounds.x, p.x - pad);
          bounds.y = Math.min(bounds.y, p.y - pad);
          bounds.right = Math.max(bounds.right, p.x + pad);
          bounds.bottom = Math.max(bounds.bottom, p.y + pad);
        }
        rasterEdit((ctx) => pushRaster(ctx, current.points, liquifyRadius, liquifyStrength / 100, clip()), bounds, 'Liquefação');
      }
    }
    if (!point && current.type === 'edit') draft = current.base;
    if (!point && current.type === 'node') bezier.pop();
    render();
  }

  function correction(gesture, automatic = false) {
    const stroke = host.renderer().stroke;
    const points = gesture.path;
    if (!stroke || !canCorrectBrush(stroke.brush) || points.length < 5 || gesture.suppressSmart) return null;
    if (automatic) {
      const extent = rectangle(points[0], points[0]);
      for (const p of points) {
        extent.x = Math.min(extent.x, p.x); extent.right = Math.max(extent.right, p.x);
        extent.y = Math.min(extent.y, p.y); extent.bottom = Math.max(extent.bottom, p.y);
      }
      if (Math.hypot(extent.right - extent.x, extent.bottom - extent.y) * host.scale() < 30) return null;
    }
    const channels = rgba(stroke.trail.settings.color);
    const styled = { ...style(), stroke: hexColor(...channels.slice(0, 3),
      Math.round(255 * (stroke.settings.alpha ?? 1) * stroke.settings.opacity / 100)), width: stroke.settings.size };
    if (automatic) styled.fill = null;
    const inkProfile = stroke.trail.inkContour();
    if (inkProfile) styled.inkProfile = inkProfile;
    const alternatives = [];
    const shape = automatic || preferences.smartShapeMode === 'hold' ? recognize(points, styled, alternatives, automatic) : null;
    const curve = !automatic && preferences.smartCurve ?
      organicCurve(points, { ...styled, fill: null }, preferences.curveStrength) : null;
    const model = shape ?? curve;
    return model && { model, alternatives: [model, ...alternatives, ...(curve ? [curve] : [])] };
  }

  function showHoldCorrection(gesture) {
    const result = correction(gesture);
    if (!result) return;
    const stroke = host.renderer().stroke;
    smartOriginal = { points: [...gesture.path], layer: stroke.layer, settings: stroke.settings, brush: stroke.brush };
    interpretations = [...new Map(result.alternatives.map((item) => [item.kind, item])).values()];
    host.cancelStroke();
    draft = structuredClone(result.model);
    gesture.snapped = true;
    render();
  }

  function observeStroke(gesture, point) {
    if (gesture.suppressSmart || !canCorrectBrush(host.renderer().stroke?.brush) ||
      (preferences.smartShapeMode === 'off' && !preferences.smartCurve)) return;
    const points = gesture.path;
    const scale = host.scale();
    if (!points.length || distance(points.at(-1), point) * scale >= 1.5) {
      if (points.length >= 1024) points.splice(1, 1);
      points.push(point);
    }
    if (preferences.smartShapeMode !== 'hold' && !preferences.smartCurve) return;
    const delay = px(preferences.smartHold || holdLimits.initial, holdLimits.min, holdLimits.max);
    if (gesture.hold && distance(gesture.hold, point) * scale < 7) {
      // Stay armed within a finger-sized zone, even with small touch jitter.
      if (gesture.armed || points.length < 5) return;
    } else {
      gesture.hold = point;
    }
    clearTimeout(smartTimer);
    gesture.armed = points.length >= 5;
    if (gesture.armed) smartTimer = setTimeout(() => showHoldCorrection(gesture), delay);
  }

  function finishCorrection(gesture, point) {
    if (!point || gesture.snapped || !gesture.path.length) return null;
    if (distance(gesture.path.at(-1), point) * host.scale() > .5) gesture.path.push(point);
    if (preferences.smartShapeMode === 'auto') return correction(gesture, true)?.model ?? null;
    const delay = px(preferences.smartHold || holdLimits.initial, holdLimits.min, holdLimits.max);
    if (gesture.hold && distance(gesture.hold, point) * host.scale() < 7 && point.time - gesture.hold.time >= delay) {
      showHoldCorrection(gesture);
    }
    return null;
  }

  function applyAutomatic(model, originalAction) {
    draft = model;
    if (apply(originalAction)) {
      announce(shapeNames[model.kind] + ' · correção aplicada. Anule para recuperar o traço original.');
      return true;
    }
    cancel();
    return false;
  }

  function fillDialog() {
    const tolerance = field('number', { value: fillTolerance, min: 0, max: 255, required: true });
    const reference = field('checkbox', { checked: fillReference });
    const gap = field('number', { value: fillGap, min: 0, max: 8, required: true });
    const all = field('checkbox', { checked: fillAll });
    const expand = field('number', { value: fillExpand, min: 0, max: 8, required: true });
    const smooth = field('checkbox', { checked: fillSmooth });
    const layer = document.createElement('select');
    layer.append(new Option('Camada ativa', ''));
    for (const item of [...host.project().layers].reverse()) {
      if (item.imagePlacement?.role !== 'guide') layer.append(new Option(item.name, item.id));
    }
    layer.value = [...layer.options].some((item) => item.value === fillLayerId) ? fillLayerId : '';
    layer.disabled = reference.checked;
    reference.onchange = () => { layer.disabled = reference.checked; };
    open('Balde de preenchimento', formWith('Salvar ajustes', () => {
      fillTolerance = Number(tolerance.value);
      fillGap = Number(gap.value);
      fillReference = reference.checked;
      fillAll = all.checked;
      fillLayerId = layer.value;
      host.project().fillLayerId = fillLayerId || undefined;
      fillExpand = Number(expand.value);
      fillSmooth = smooth.checked;
      host.changed();
      host.close();
    }, labelWith('Tolerância (0–255)', tolerance), labelWith('Fechar lacunas (0–8 px)', gap),
    labelWith('Expandir preenchimento (0–8 px)', expand), labelWith('Suavizar borda do preenchimento', smooth, true),
    labelWith('Camada de referência', layer), labelWith('Usar todas as camadas visíveis', reference, true),
    labelWith('Preencher todos os pixels de cor semelhante', all, true)));
  }

  function clip() { return selection ? new Path2D(selectionData(selection)) : null; }

  function applyClip(ctx) {
    const path = clip();
    if (path) ctx.clip(path, 'evenodd');
  }

  function copy() {
    if (!selection) return;
    const canvas = makeCanvas(host.project().width, host.project().height);
    const ctx = canvas.getContext('2d');
    applyClip(ctx);
    ctx.drawImage(host.layer().canvas, 0, 0);
    clipBoard = canvas;
    announce('Seleção copiada para o estúdio.');
  }

  function applySelection(value) {
    if (selection && selectionOperation !== 'replace') {
      const { width, height } = host.project();
      try {
        const path = combineSelection(width, height, selectionData(selection), selectionData(value), selectionOperation);
        selection = path ? { path, shape: { x: width / 2, y: height / 2 } } : null;
      } catch (error) { announce(error.message); }
    } else selection = value;
    selectionOperation = 'replace';
  }

  function closePolygon() {
    if (polygonPoints.length < 3) return;
    applySelection({ shape: fromPoints('polygon', polygonPoints, {}, true) });
    polygonPoints = [];
    render();
  }

  function selectAll() {
    const { width, height } = host.project();
    selection = { path: `M0 0H${width}V${height}H0Z`, shape: { x: width / 2, y: height / 2 } };
    polygonPoints = [];
    selectionOperation = 'replace';
    render();
  }

  function selectOperation(operation) {
    polygonPoints = [];
    selectionOperation = operation;
    host.close();
    if (preferences.tool !== 'selecao') host.selectTool('selecao');
    render();
  }

  function selectionDialog() {
    const controls = [button('Selecionar tudo', () => { host.close(); selectAll(); }, 'outlined', 'select-all')];
    if (selection) {
      controls.push(button('Adicionar à seleção', () => selectOperation('add'), 'outlined', 'select-add'),
        button('Subtrair da seleção', () => selectOperation('subtract'), 'outlined', 'select-remove'),
        button('Intersectar seleção', () => selectOperation('intersect'), 'outlined', 'select-intersect'));
      controls.push(button('Copiar', () => { copy(); selectionDialog(); }, 'outlined', 'copy'),
        button('Recortar', () => {
          if (host.layer().alphaLock) { announce('Desbloqueie a transparência para recortar.'); return; }
          copy();
          rasterEdit((ctx) => { ctx.save(); applyClip(ctx); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); });
          host.close();
        }, 'outlined', 'cut'), button('Inverter', () => { selection.inverted = !selection.inverted; host.close(); render(); }, 'outlined', 'invert-select'),
        button('Transformar pixels', transformDialog, 'outlined', 'transform'),
        button('Transformar no Canvas', startRasterDraft, 'outlined', 'transform'),
        button('Ajustar bordas', selectionEdges, 'outlined', 'edit-select'),
        button('Desmarcar', () => { selection = null; selectionOperation = 'replace'; polygonPoints = []; host.close(); render(); }, 'outlined', 'deselect'));
    }
    if (clipBoard) controls.push(button('Colar', () => { rasterEdit((ctx) => {
      ctx.save();
      if (host.layer().alphaLock) ctx.globalCompositeOperation = 'source-atop';
      ctx.drawImage(clipBoard, 0, 0); ctx.restore();
    }); host.close(); }, 'outlined', 'paste'));
    open('Editar seleção', actions(...controls));
  }

  function selectionEdges() {
    const radius = field('number', { value: 3, min: 1, max: 24, required: true });
    const operation = picker('Operação de borda', { expand: 'Expandir', contract: 'Contrair', smooth: 'Suavizar contorno' },
      'expand', (kind) => { radius.disabled = kind === 'smooth'; });
    open('Ajustar bordas da seleção', formWith('Aplicar borda', () => {
      const { width, height } = host.project();
      try {
        const path = adjustSelection(width, height, selectionData(selection), radius.valueAsNumber, operation.value);
        selection = path ? { path, shape: selection.shape, inverted: false } : null;
        host.close();
        render();
      } catch (error) { announce(error.message); }
    }, labelWith('Operação de borda', operation), labelWith('Distância (px)', radius)));
  }

  function transformDialog() {
    const definitions = [['Deslocamento X', 0, -3200, 3200], ['Deslocamento Y', 0, -3200, 3200],
      ['Escala X (%)', 100, -400, 400], ['Escala Y (%)', 100, -400, 400], ['Rotação (°)', 0, -360, 360]];
    const inputs = definitions.map(([label, value, min, max]) => [label, field('number', { value, min, max, required: true })]);
    open('Transformar seleção', formWith('Aplicar transformação', () => {
      const [x, y, sx, sy, angle] = inputs.map(([, input]) => +input.value);
      if (!sx || !sy) { announce('A escala não pode ser zero. Use −100 para espelhar.'); return; }
      if (host.layer().alphaLock) { announce('Desbloqueie a transparência para transformar pixels.'); return; }
      rasterEdit((ctx) => {
        const canvas = makeCanvas(ctx.canvas.width, ctx.canvas.height);
        const buffer = canvas.getContext('2d');
        applyClip(buffer);
        buffer.drawImage(ctx.canvas, 0, 0);
        ctx.save(); applyClip(ctx); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
        const center = selection.inverted ? { x: canvas.width / 2, y: canvas.height / 2 } : selection.shape;
        ctx.save();
        ctx.translate(center.x + x, center.y + y);
        ctx.rotate(angle * Math.PI / 180);
        ctx.scale(sx / 100, sy / 100);
        ctx.drawImage(canvas, -center.x, -center.y);
        ctx.restore();
        canvas.width = canvas.height = 1;
      });
      selection = null;
      host.close(); render();
    }, ...inputs.map(([label, input]) => labelWith(label, input))));
  }

  function rasterFrame() {
    const model = rasterDraft.model;
    return { ...model, rx: model.rx * Math.abs(model.sx), ry: model.ry * Math.abs(model.sy) };
  }

  function rasterHandles(model) {
    return [
      { key: 'raster-size', ...world(model, { x: 1, y: 1 }) },
      { key: 'raster-angle', ...world(model, { x: 0, y: -1 - 24 / (host.scale() * model.ry) }) }
    ];
  }

  function clearRasterDraft() {
    if (!rasterDraft) return;
    for (const item of [rasterDraft.source, rasterDraft.work, rasterDraft.preview]) item.width = item.height = 1;
    rasterDraft.preview.remove();
    $('#artwork').style.visibility = '';
    rasterDraft = null;
  }

  function renderRasterDraft() {
    const { layer, work, preview } = rasterDraft;
    const ctx = work.getContext('2d');
    ctx.clearRect(0, 0, work.width, work.height);
    ctx.drawImage(layer.canvas, 0, 0);
    placeSelection(ctx, rasterDraft);
    const visible = preview.getContext('2d');
    visible.clearRect(0, 0, work.width, work.height);
    host.renderer().composite(visible, { replacement: { layer, canvas: work } });
  }

  function startRasterDraft() {
    const layer = host.layer();
    if (layer.alphaLock || layer.objects || layer.pattern || layer.imagePlacement ||
      layerLocked(host.project(), layer) || !layerVisible(host.project(), layer)) {
      announce('Selecione uma camada raster visível e desbloqueada.');
      host.close();
      return;
    }
    rasterDraft = captureSelection(layer, clip());
    host.close();
    if (!rasterDraft) { announce('A seleção está vazia.'); return; }
    rasterDraft.work = makeCanvas(layer.canvas.width, layer.canvas.height);
    rasterDraft.preview = makeCanvas(layer.canvas.width, layer.canvas.height);
    rasterDraft.preview.className = 'selection-preview';
    rasterDraft.preview.setAttribute('aria-label', 'Prévia da transformação de pixels');
    $('#artwork').style.visibility = 'hidden';
    overlay.before(rasterDraft.preview);
    renderRasterDraft();
    render();
  }

  function applyRasterDraft() {
    if (host.layer() !== rasterDraft.layer) { cancel(); return; }
    if (rasterEdit((ctx) => placeSelection(ctx, rasterDraft), undefined, 'Transformar pixels')) selection = null;
    clearRasterDraft();
    render();
  }

  $('#guide-tool').onclick = guideDialog;
  function filterDialog() {
    const { canvas } = host.layer();
    const filters = {
      gray: { label: 'Tons de cinza' }, sepia: { label: 'Sépia' },
      contrast: { label: 'Contraste', signed: true }, invert: { label: 'Inverter cores' },
      brightness: { label: 'Luminosidade da imagem', signed: true },
      saturation: { label: 'Saturação da imagem', signed: true },
      hue: { label: 'Matiz da imagem', signed: true }, temperature: { label: 'Temperatura de cor', signed: true },
    };
    const kind = picker('Filtro', Object.fromEntries(Object.entries(filters).map(([id, { label }]) => [id, label])), 'gray', (value) => {
      amount.min = filters[value].signed ? '-100' : '0';
      amount.value = filters[value].signed ? '0' : '100';
      previewFilter();
    });
    const amount = field('range', { min: 0, max: 100, value: 100 });
    const displayed = document.createElement('output');
    const ratio = Math.min(1, 260 / Math.max(canvas.width, canvas.height));
    const preview = makeCanvas(Math.max(1, Math.round(canvas.width * ratio)), Math.max(1, Math.round(canvas.height * ratio)));
    preview.className = 'filter-preview';
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', 'Prévia do filtro');
    const previewCtx = preview.getContext('2d', { willReadFrequently: true });
    function previewFilter() {
      displayed.value = kind.value === 'hue' ? Math.round(Number(amount.value) * 1.8) + '°' : amount.value + '%';
      previewCtx.clearRect(0, 0, preview.width, preview.height);
      previewCtx.drawImage(canvas, 0, 0, preview.width, preview.height);
      if (selection) {
        const scaled = new Path2D();
        scaled.addPath(clip(), new DOMMatrix().scaleSelf(preview.width / canvas.width, preview.height / canvas.height));
        toneRaster(previewCtx, kind.value, Number(amount.value) / 100, scaled);
      } else toneRaster(previewCtx, kind.value, Number(amount.value) / 100);
    }
    amount.oninput = previewFilter;
    open('Filtros da camada', formWith('Aplicar filtro', () => {
      rasterEdit((ctx) => toneRaster(ctx, kind.value, Number(amount.value) / 100, clip()), undefined, filters[kind.value].label);
      host.close();
    }, labelWith('Filtro', kind), labelWith('Intensidade do ajuste', amount), displayed, preview));
    previewFilter();
  }

  return { reset, render, mode, begin, update, end, cancel, observeStroke, finishCorrection, applyAutomatic, filterDialog,
    restoreSmartStroke, hasSmartDraft: () => Boolean(smartOriginal), stopTimer: () => clearTimeout(smartTimer),
    clip, selectAll, selectionPath: () => selectionData(selection), draft: () => draft ?? rasterDraft, smartStyle: () => !draft && !placingGuide, snap, mirror,
    hasGuide: () => Boolean(guide?.visible && guide.snap), forceSelectionsOff: () => { selection = null; selectionOperation = 'replace'; polygonPoints = []; render(); } };
}
