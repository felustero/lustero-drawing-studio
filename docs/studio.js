import { describeTool, makeToolRail, setInterfaceProfile } from './interface-tools.js';
import { clamp, createProject, History, layerFor, makeCanvas, MAX_LAYERS, MAX_SIDE, PAPER, Renderer } from './engine.js';
import { paintTools } from './brushes.js';
import { connectPatterns } from './pattern-panel.js';
import { refreshPattern } from './patterns.js';
import { connectBrushes, createMaterialComparison } from './brush-panel.js';
import { connectColors } from './color-panel.js';
import { colorValid, hexColor, rgba } from './colors.js';
import { connectDrawingTools } from './drawing-tools.js';
import { distance, refreshVector, svgShape } from './geometry.js';
import { blendModes, canvasBlob, databaseRequest, download, exportBackup, loadImage, openDatabase, prepareImage, projectRecord, readPreference, restoreProject, saveProject, writePreference } from './projects.js';
import { fitImage, imageRoles, maxImageScale, minImageScale, paintPlacedLayer, placementPreview } from './image-placement.js';
import { drawIcons } from './icons.js';
import { clippingBase, layerGroup, layerLocked, layerVisible, maskPixelBudget, rasterLayer } from './layer-effects.js';
import { connectLayerGroups } from './layer-groups.js';
import { paperDefaults, paperTile, paperTileSize, paperTones } from './vintage-paper.js';
import { assistLevels, canCorrectBrush, holdLimits, shapeModes, strokeAssist } from './smart-stroke.js';
import { catalog, downloadTheme, normalizeTheme, themeIsOffline } from './design-system.js';

const $ = (selector, root = document) => root.querySelector(selector);
const stage = $('#stage');
const dialog = $('#dialog');
const content = $('#dialog-content');
const inspector = $('#inspector');
const narrow = matchMedia('(max-width: 740px), (max-width: 950px) and (max-height: 500px)');
const renderer = new Renderer($('#artwork'));
const defaultPreferences = {
  theme: 'Dark', solidTheme: false, economyTheme: false, precisionOffset: 27, hand: 'direita', color: '#121014', secondary: '#f5e4c6', customPalettes: [], colorHistory: [], colorFavorites: [],
  tool: 'caneta', toolBrushes: {}, brushValues: {}, customBrushes: {}, favoriteBrushes: [], rotate: true, precision: false,
  velocity: false, intro: true, undoTouch: false, workspaceMode: 'professional', recentBrushes: [],
  deskGrid: false, smartCurve: false, curveStrength: 50, smartHold: holdLimits.initial, penInput: false
};
const preferences = { ...defaultPreferences, ...readPreference('editor', {}) };
preferences.theme = normalizeTheme(preferences.theme);
if (!Object.hasOwn(shapeModes, preferences.smartShapeMode)) preferences.smartShapeMode = preferences.smart ? 'hold' : 'off';
delete preferences.smart;
preferences.precisionOffset = Number.isFinite(preferences.precisionOffset) ? clamp(preferences.precisionOffset, 0, 72) : 27;
let downloadingTheme = null;
if (!Object.hasOwn(paintTools, preferences.tool)) preferences.tool = preferences.tool === 'cobertura' ? 'tinta' : 'caneta';
if (!Object.keys(preferences.toolBrushes).length) {
  for (const [key, tool] of Object.entries(paintTools)) {
    if (tool.initial && preferences.brushValues[key]) {
      preferences.brushValues[tool.initial] ??= preferences.brushValues[key];
      delete preferences.brushValues[key];
    }
  }
}
if (Number.isFinite(preferences.smoothing)) {
  const key = paintTools[preferences.tool].initial;
  if (key) {
    preferences.brushValues[key] ??= {};
    preferences.brushValues[key].smoothing ??= preferences.smoothing;
  }
  delete preferences.smoothing;
}
let brushPanel;
let colorPanel;
let drawingTools;
let patternPanel;
let pane = 'brush';
const openPanes = new Set();
const pointers = new Map();
const view = { x: 0, y: 0, zoom: 1, angle: 0, scale: 1 };
const viewCenter = () => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 - (narrow.matches ? 24 : 0) });
let database;
let project;
let history;
let interaction;
let renderFrame = 0;
let saveTimer;
let noticeTimer;
let maskEditId = null;
let maskPaint = 'hide';
let brushEraser = false;
let layerGroups;
let finishPreview;
let saveQueue = Promise.resolve(true);
let revision = 0;
let savedRevision = 0;
let busy = false;

function icon(name) {
  const element = document.createElement('i');
  element.dataset.icon = name;
  return element;
}

function button(text, listener, className = '', symbol) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  if (symbol) element.append(icon(symbol));
  if (text) element.append(Object.assign(document.createElement('span'), { textContent: text }));
  element.addEventListener('click', listener);
  return element;
}

function square(label, symbol, listener) {
  const element = button('', listener, 'square', symbol);
  element.title = label;
  element.setAttribute('aria-label', label);
  return element;
}

function announce(message) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3300);
}

function setStatus(message) {
  const status = $('#save-status');
  status.textContent = message;
  status.dataset.status = message === 'Salvo neste dispositivo' ? 'saved' : (message === 'Salvando…' ? 'pending' : 'error');
}

function savePreferences() {
  writePreference('editor', preferences);
}

function setTheme() {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.dataset.hand = preferences.hand;
  root.toggleAttribute('data-solid', preferences.solidTheme);
  root.toggleAttribute('data-economy', preferences.economyTheme);
  root.toggleAttribute('data-desk-grid', preferences.deskGrid);
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(root).getPropertyValue('--head').trim() || catalog.tokens[preferences.theme].ground;
  setInterfaceProfile(root, preferences.workspaceMode);
  drawIcons(document);
}

function changed() {
  revision++;
  setStatus(database ? 'Salvando…' : 'Salvamento indisponível');
  clearTimeout(saveTimer);
  if (database) saveTimer = setTimeout(flush, 280);
}

function flush() {
  clearTimeout(saveTimer);
  if (!project || revision === savedRevision) return saveQueue;
  if (!database) return Promise.resolve(false);
  const target = project;
  const version = revision;
  const record = projectRecord(target);
  record.catch(() => {}); // The serialized write below handles the error.
  saveQueue = saveQueue.then(async () => {
    if (project !== target || savedRevision === version) return true;
    try {
      const snapshot = await record;
      snapshot.updated = Math.max(snapshot.updated, target.updated + 1);
      await saveProject(database, snapshot, target.updated);
      if (project === target) {
        target.updated = snapshot.updated;
        savedRevision = version;
        if (version === revision) setStatus('Salvo neste dispositivo');
      }
      return true;
    } catch (error) {
      console.error(error);
      if (project === target) {
        const conflict = error.name === 'ProjectConflict';
        setStatus(conflict ? 'Conflito entre janelas' : 'Falha no salvamento');
        if (conflict) announce(error.message);
      }
      return false;
    }
  });
  return saveQueue;
}

function activeLayer() {
  return project.layers.find((layer) => layer.id === project.activeId);
}

function filename(extension) {
  const name = project.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim();
  return (name || 'desenho') + '.' + extension;
}

function useProject(target) {
  clearTimeout(saveTimer);
  project = target;
  maskEditId = null;
  revision = savedRevision = 0;
  history = new History();
  writePreference('lastProject', project.id);
  renderer.setProject(project);
  renderFinishPaper();
  $('#overlay').setAttribute('viewBox', `0 0 ${project.width} ${project.height}`);
  drawingTools.reset();
  $('#project-name').textContent = project.name;
  $('#dimensions').textContent = `${project.width} × ${project.height} px`;
  $('#paper').style.aspectRatio = `${project.width} / ${project.height}`;
  $('#undo').disabled = $('#redo').disabled = true;
  resetView();
  renderLayers();
  setStatus(database ? 'Salvo neste dispositivo' : 'Salvamento indisponível');
  if (!project.updated) changed();
}

function brushOptions() {
  const brush = brushPanel.brush();
  return brushEraser && brush && !brush.smudge && !brush.erase ? {
    ...brush, label: 'Apagar · ' + brush.label, erase: true, texturedEraser: true
  } : brush;
}

function updateActiveTool() {
  const style = describeTool(preferences.tool);
  const label = brushOptions()?.label || style.label;
  const active = $('#active-tool');
  active.textContent = label;
  active.title = style.hint;
  $('#quick-settings').disabled = !brushOptions();
  if ($('#assist-panel').hidden) refreshAssistance();
  else setAssistance(true);
}

function contextHelp() {
  const { label, hint } = describeTool(preferences.tool);
  openDialog('Tutorial · ' + label, paragraph(hint),
    paragraph('O toque com dois dedos move, amplia ou gira a vista. Os botões Anular e Refazer ficam no cabeçalho.'));
}

function selectTool(key) {
  if (renderer.stroke) return;
  brushEraser = false;
  if (!paintTools[key]?.initial) maskEditId = null;
  if (drawingTools.draft()) drawingTools.cancel();
  preferences.tool = key;
  savePreferences();
  const category = { esboco: 'Esboço', lapis: 'Esboço', caneta: 'Contorno', tinta: 'Pintura', borracha: 'Acabamento' }[key];
  if (category) {
    brushPanel.showCategory(category);
  }
  brushPanel.render();
  updateActiveTool();
  drawingTools.mode();
}

const paneTriggers = { brush: '#brush-library-open', color: '#ink-chip', layers: '#layers-toggle' };

function updateWorkspacePanels() {
  const visible = openPanes.size > 0;
  if (!visible) resizeWorkspaceSheet(false);
  inspector.hidden = !visible;
  $('.studio').classList.toggle('inspector-hidden', !visible);
  $('#toggle-inspector').setAttribute('aria-expanded', String(visible));
  for (const [name, trigger] of Object.entries(paneTriggers)) {
    const open = openPanes.has(name);
    const control = $(trigger);
    control.setAttribute('aria-expanded', String(open));
    control.setAttribute('aria-pressed', String(open));
    const section = $('[data-panel="' + name + '"]');
    if (section.hidden !== !open) section.hidden = !open;
  }
}

function showPane(next) {
  pane = next;
  if (narrow.matches) {
    openPanes.clear();
    resizeWorkspaceSheet(false);
    setAssistance(false);
    setViewControls(false);
  } else if (next === 'color') {
    openPanes.delete('brush');
  } else if (next === 'brush') {
    openPanes.delete('color');
  }
  openPanes.add(next);
  updateWorkspacePanels();
  if (next === 'color') colorPanel.update();
}

function togglePane(name) {
  if (openPanes.delete(name)) updateWorkspacePanels();
  else showPane(name);
}

function setInspector(open) {
  if (open) showPane(pane);
  else {
    openPanes.clear();
    updateWorkspacePanels();
  }
}

function resizeWorkspaceSheet(expanded) {
  if (inspector.hasAttribute('data-expanded') === expanded) return;
  inspector.toggleAttribute('data-expanded', expanded);
  for (const control of inspector.querySelectorAll('[data-size-pane]')) {
    control.setAttribute('aria-expanded', String(expanded));
    control.setAttribute('aria-label', expanded ? 'Reduzir painel' : 'Ampliar painel');
    $('i', control).dataset.icon = expanded ? 'collapse' : 'chevron';
  }
  drawIcons(inspector);
}

function setViewControls(open) {
  if (open && narrow.matches) {
    setInspector(false);
    setAssistance(false);
  }
  $('#view-controls').hidden = !open;
  $('#view-toggle').setAttribute('aria-expanded', String(open));
}

function setToolExtras(open) {
  $('#extra-tools').hidden = !open;
  $('#more-tools').setAttribute('aria-expanded', String(open));
}

function renderLayerOpacity() {
  $('#layer-opacity').value = Math.round(activeLayer().opacity * 100);
  $('#layer-opacity-output').value = $('#layer-opacity').value + '%';
}

function renderLayers() {
  const list = $('#layer-list');
  const focused = document.activeElement;
  const focusLayer = focused?.dataset?.layer;
  const focusAction = focused?.dataset?.layerAction;
  list.replaceChildren();
  const renderedGroups = new Set();
  for (const layer of [...project.layers].reverse()) {
    const group = layerGroup(project, layer);
    if (group && !renderedGroups.has(group.id)) {
      renderedGroups.add(group.id);
      const heading = document.createElement('div');
      heading.className = 'layer group-row';
      const expand = square((group.collapsed ? 'Expandir ' : 'Recolher ') + group.name,
        group.collapsed ? 'chevron' : 'collapse', () => layerGroups.toggleCollapsed(group));
      expand.setAttribute('aria-expanded', String(!group.collapsed));
      const menu = button(group.name, () => layerGroups.groupMenu(group), 'layer-select', 'layer-group');
      if (group.locked) menu.append(icon('lock'));
      if (!group.visible) menu.append(icon('hidden'));
      heading.append(menu, expand);
      list.append(heading);
    }
    if (group?.collapsed) continue;
    const row = document.createElement('div');
    const selected = project.activeId === layer.id;
    row.className = 'layer' + (selected ? ' active' : '');
    if (group) row.classList.add('group-child');
    const select = button(layer.name, () => setActiveLayer(layer.id), 'layer-select');
    select.setAttribute('aria-pressed', String(selected));
    const image = makeCanvas(44, 38);
    image.className = 'thumbnail';
    image.setAttribute('aria-hidden', 'true');
    const scale = Math.min(44 / project.width, 38 / project.height);
    const width = project.width * scale;
    const height = project.height * scale;
    image.getContext('2d').drawImage(layer.canvas, (44 - width) / 2, (38 - height) / 2, width, height);
    select.prepend(image);
    if (layer.imagePlacement) {
      const type = layer.imagePlacement.role === 'guide' ? 'ruler' : 'image';
      const symbol = icon(type);
      symbol.title = imageRoles[layer.imagePlacement.role];
      select.append(symbol);
    }
    if (layer.clipped) {
      const indicator = icon('clip-mask');
      const base = clippingBase(project.layers, layer);
      const description = base ? `Recorte em ${base.name}` : 'Recorte sem camada base';
      indicator.title = description;
      select.setAttribute('aria-description', description);
      select.append(indicator);
    }
    if (layer.mask) {
      const indicator = icon('layer-mask');
      indicator.title = layer.mask.enabled ? 'Máscara ativa' : 'Máscara desativada';
      select.append(indicator);
    }
    if (layerLocked(project, layer)) select.append(icon('lock'));
    const toggle = square((layer.visible ? 'Ocultar ' : 'Mostrar ') + layer.name, layer.visible ? 'eye' : 'hidden', () => editLayer(layer, 'visible', !layer.visible));
    for (const [element, action] of [[select, 'select'], [toggle, 'toggle']]) {
      element.dataset.layer = layer.id;
      element.dataset.layerAction = action;
    }
    row.append(select, toggle);
    list.append(row);
  }
  drawIcons(list);
  if (focusLayer) {
    const replacement = [...list.querySelectorAll('button')].find((element) => element.dataset.layer === focusLayer && element.dataset.layerAction === focusAction);
    replacement?.focus({ preventScroll: true });
  }
  $('#add-layer').disabled = project.layers.length >= MAX_LAYERS;
  $('#import-image').disabled = project.layers.length >= MAX_LAYERS;
  renderLayerOpacity();
}

function setActiveLayer(id) {
  if (project.activeId === id) return;
  if (drawingTools.draft()) drawingTools.cancel();
  project.activeId = id;
  maskEditId = null;
  renderLayers();
  drawingTools.mode();
  changed();
}

function historyControls() {
  $('#undo').disabled = !history.undoStack.length && !drawingTools?.hasSmartDraft();
  $('#redo').disabled = !history.redoStack.length;
}

function edited() {
  const layer = activeLayer();
  if (maskEditId && (layer.id !== maskEditId || !layer.mask?.enabled || layerLocked(project, layer) || !layerVisible(project, layer))) maskEditId = null;
  renderer.render();
  renderFinishPaper();
  renderLayers();
  drawingTools.mode();
  historyControls();
  changed();
}

function undoRedo(action) {
  if (busy || renderer.stroke || pointers.size) return;
  if (action === 'undo' && drawingTools.restoreSmartStroke()) return;
  if (drawingTools.draft()) drawingTools.cancel();
  history[action]();
  edited();
}

function editLayer(layer, key, value, previous = layer[key], bytes = 0) {
  if (value === previous) return;
  layer[key] = value;
  history.push({ bytes, undo: () => { layer[key] = previous; }, redo: () => { layer[key] = value; } });
  edited();
}

function changeLayerList(layers, activeId, bitmapCount = 0, groups = project.groups) {
  const before = project.layers;
  const previousGroups = project.groups;
  const previousId = project.activeId;
  const nextGroups = groups?.filter((group) => layers.some((layer) => layer.groupId === group.id));
  const replace = (list, id, groups) => Object.assign(project, { layers: list, activeId: id, groups });
  replace(layers, activeId, nextGroups);
  history.push({
    bytes: bitmapCount * project.width * project.height * 4,
    undo: () => replace(before, previousId, previousGroups),
    redo: () => replace(layers, activeId, nextGroups)
  });
  edited();
}

function insertLayer(layer, index = project.layers.indexOf(activeLayer()) + 1, groupId = activeLayer().groupId) {
  layer.groupId = groupId || undefined;
  const layers = [...project.layers];
  layers.splice(index, 0, layer);
  changeLayerList(layers, layer.id, 1 + Number(!!layer.mask));
}

function addLayer() {
  if (busy || project.layers.length >= MAX_LAYERS) return;
  if (layerGroup(project, activeLayer())?.locked) { announce('Desbloqueie o grupo para adicionar uma camada.'); return; }
  let index = 1;
  while (project.layers.some((layer) => layer.name === `Camada ${index}`)) index++;
  insertLayer(layerFor(project, `Camada ${index}`));
}

function updateView() {
  if (!project || !stage.clientWidth || !stage.clientHeight) return;
  const horizontal = stage.clientWidth > 420 ? 72 : 24;
  const vertical = narrow.matches ? (stage.clientHeight > 320 ? 96 : 74) : 58;
  const fitted = Math.min(Math.max(1, stage.clientWidth - horizontal) / project.width,
    Math.max(1, stage.clientHeight - vertical) / project.height);
  view.scale = fitted * view.zoom;
  const paper = $('#paper');
  paper.style.width = project.width * view.scale + 'px';
  paper.style.top = viewCenter().y + 'px';
  paper.style.transform = `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) rotate(${view.angle}rad)`;
  $('#zoom-label').textContent = Math.round(view.scale * 100) + '%';
  drawingTools?.render();
}

function resetView() {
  Object.assign(view, { x: 0, y: 0, zoom: 1, angle: 0 });
  updateView();
}

function zoomBy(factor, from, to = from, angle = 0) {
  const oldZoom = view.zoom;
  view.zoom = clamp(oldZoom * factor, .15, 24);
  const ratio = view.zoom / oldZoom;
  const origin = viewCenter();
  const center = { x: origin.x + view.x, y: origin.y + view.y };
  const dx = (center.x - from.x) * ratio;
  const dy = (center.y - from.y) * ratio;
  view.x = to.x + dx * Math.cos(angle) - dy * Math.sin(angle) - origin.x;
  view.y = to.y + dx * Math.sin(angle) + dy * Math.cos(angle) - origin.y;
  view.angle += angle;
  updateView();
}

function clientPoint(event) {
  const rect = stage.getBoundingClientRect();
  const point = { x: event.clientX - rect.x, y: event.clientY - rect.y, time: event.timeStamp, type: event.pointerType };
  const useHardware = event.pointerType === 'pen' && (preferences.penInput || renderer.stroke?.settings.penInput ||
    (event.type === 'pointerdown' && ['pen', 'mix'].includes(brushOptions()?.dynamicInk?.mode)));
  if (useHardware) {
    if (event.pressure > 0 && event.pressure <= 1) point.pressure = event.pressure;
    if (Math.hypot(event.tiltX, event.tiltY) > 0) point.nibAngle = Math.atan2(event.tiltY, event.tiltX) - view.angle;
  }
  return point;
}

function canvasPoint(point, precision = true) {
  const offset = precision && preferences.precision && point.type === 'touch' ? preferences.precisionOffset : 0;
  const center = viewCenter();
  const x = (point.x - center.x - view.x) / view.scale;
  const y = (point.y - offset - center.y - view.y) / view.scale;
  const sin = Math.sin(view.angle);
  const cos = Math.cos(view.angle);
  return { x: project.width / 2 + x * cos + y * sin, y: project.height / 2 - x * sin + y * cos,
    time: point.time, pressure: point.pressure, nibAngle: point.nibAngle };
}

function inPaper(point) {
  return point.x >= 0 && point.y >= 0 && point.x < project.width && point.y < project.height;
}

function drawFrame() {
  renderFrame = 0;
  if (renderer.stroke) renderer.render(renderer.takeDamage());
}

function cursorAt(point) {
  const cursor = $('#cursor');
  cursor.hidden = !preferences.precision || point.type !== 'touch';
  cursor.style.left = point.x + 'px';
  cursor.style.top = (point.y - preferences.precisionOffset) + 'px';
}

function gesture() {
  const [a, b] = pointers.values();
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    angle: Math.atan2(b.y - a.y, b.x - a.x)
  };
}

function startPointer(event) {
  if (busy || !project || event.target.closest('button, select, input, .mode-bar, .view-controls, .floating-reference') ||
      (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1)) return;
  if (pointers.size && event.pointerType !== 'touch') return;
  const client = clientPoint(event);
  pointers.set(event.pointerId, client);
  document.documentElement.setAttribute('data-stroking', '');
  stage.setPointerCapture(event.pointerId);
  if (pointers.size > 1) {
    drawingTools.stopTimer();
    if (interaction?.snapped) drawingTools.cancel();
    if (interaction?.type === 'tool') drawingTools.end(null);
    renderer.finish(null, history);
    $('#cursor').hidden = true;
    interaction = { type: 'pinch', last: gesture(), first: gesture(), start: event.timeStamp, tap: pointers.size === 2 && preferences.undoTouch };
    stage.dataset.panning = '';
    return;
  }
  if (preferences.tool === 'mao' || event.button === 1 || spaceHeld) {
    interaction = { type: 'pan', last: client };
    stage.dataset.panning = '';
    return;
  }
  const exact = canvasPoint(client, false);
  if (drawingTools.begin(exact)) {
    interaction = { type: 'tool', id: event.pointerId };
    return;
  }
  const point = canvasPoint(client);
  if (!inPaper(point)) return;
  if (preferences.tool === 'cor') {
    const pixel = renderer.sampleArtwork((ctx) => ctx.getImageData(Math.floor(point.x), Math.floor(point.y), 1, 1).data);
    colorPanel.setPrimary(pixel[3] ? hexColor(...pixel) : PAPER);
    return;
  }
  let layer = activeLayer();
  if (layer.imagePlacement) {
    announce('Selecione uma camada vazia para desenhar sobre a imagem.');
    return;
  }
  if (layer.objects || layer.pattern) {
    const raster = [...project.layers].reverse().find((candidate) => rasterLayer(candidate) &&
      !layerLocked(project, candidate) && layerVisible(project, candidate) && candidate.opacity > 0);
    if (!raster) { announce('Adicione uma camada raster para pintar.'); return; }
    setActiveLayer(raster.id);
    layer = raster;
  }
  if (layerLocked(project, layer) || !layerVisible(project, layer) || layer.opacity === 0 || layerGroup(project, layer)?.opacity === 0) {
    announce(layerLocked(project, layer) ? 'A camada está bloqueada.' : 'A camada está oculta ou sem opacidade.');
    return;
  }
  const currentBrush = brushOptions();
  const paintingMask = maskEditId === layer.id && !!layer.mask?.enabled;
  const options = paintingMask && currentBrush ? { ...currentBrush, erase: maskPaint === 'hide', smudge: false } : currentBrush;
  if (!options) return;
  if (!paintingMask && layer.alphaLock && options.erase) { announce('Desbloqueie a transparência para apagar.'); return; }
  const projected = drawingTools.snap(point);
  const followsGuide = projected !== point && distance(projected, point) * view.scale <= 23;
  const first = followsGuide ? projected : point;
  const mirrored = drawingTools.mirror(point);
  const assistance = followsGuide ? { smoothing: 0 } : strokeAssist(preferences, options);
  const alpha = rgba(preferences.color)[3] / 255;
  const clip = drawingTools.clip();
  renderer.start(layer, first, { ...options, alpha: paintingMask ? 1 : alpha, clip, paintMask: paintingMask, mirror: mirrored ? drawingTools.mirror : null,
    scale: view.scale, penInput: client.type === 'pen' && (preferences.penInput || ['pen', 'mix'].includes(options.dynamicInk?.mode)),
    color: paintingMask ? '#ffffff' : preferences.color.slice(0, 7), secondary: preferences.secondary, ...assistance },
    { ...options, velocity: options.erase && !options.texturedEraser ? 0 : Math.max(options.velocity, preferences.velocity ? 60 : 0) });
  cursorAt(client);
  interaction = { type: 'drawing', id: event.pointerId, followsGuide, path: [],
    suppressSmart: Boolean(paintingMask || layer.clipped || layer.mask || options.erase || options.smudge ||
      followsGuide || mirrored || clip || first.pressure !== undefined && !options.dynamicInk) };
  drawingTools.observeStroke(interaction, point);
  if (!renderFrame) renderFrame = requestAnimationFrame(drawFrame);
}

function movePointer(event) {
  if (!pointers.has(event.pointerId)) return;
  const client = clientPoint(event);
  pointers.set(event.pointerId, client);
  if (!interaction) return;
  if (interaction.type === 'pinch' && pointers.size >= 2) {
    const next = gesture();
    const last = interaction.last;
    const first = interaction.first;
    if (interaction.tap && (distance(first.center, next.center) > 8 || Math.abs(next.distance - first.distance) > 8 || Math.abs(next.angle - first.angle) > .12)) interaction.tap = false;
    if (interaction.tap) return;
    const delta = next.angle - last.angle;
    const angle = preferences.rotate ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
    zoomBy(next.distance / last.distance, last.center, next.center, angle);
    interaction.last = next;
  } else if (interaction.type === 'pan') {
    view.x += client.x - interaction.last.x;
    view.y += client.y - interaction.last.y;
    interaction.last = client;
    updateView();
  } else if (interaction.type === 'tool' && interaction.id === event.pointerId) drawingTools.update(canvasPoint(client, false));
  else if (interaction.type === 'drawing' && interaction.id === event.pointerId && renderer.stroke) {
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      const point = canvasPoint(clientPoint(sample));
      renderer.move(interaction.followsGuide ? drawingTools.snap(point) : point);
      drawingTools.observeStroke(interaction, point);
    }
    cursorAt(client);
    if (!renderFrame) renderFrame = requestAnimationFrame(drawFrame);
  }
}

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (interaction?.type === 'tool' && interaction.id === event.pointerId) {
    drawingTools.end(event.type === 'pointerup' ? canvasPoint(clientPoint(event), false) : null);
  }
  if (interaction?.type === 'drawing' && interaction.id === event.pointerId) {
    drawingTools.stopTimer();
    let point = event.type === 'pointerup' ? canvasPoint(clientPoint(event)) : null;
    if (point && interaction.followsGuide) point = drawingTools.snap(point);
    const brush = renderer.stroke?.brush;
    const paintingMask = renderer.stroke?.settings.paintMask;
    const automatic = drawingTools.finishCorrection(interaction, point);
    if (!point && interaction.snapped) drawingTools.cancel();
    if (renderer.finish(point, history)) {
      const corrected = automatic && drawingTools.applyAutomatic(automatic, history.undoStack.at(-1));
      if (brush?.id) brushPanel.remember(brush.id);
      if (!corrected) {
        renderLayers();
        if (!paintingMask && !brush?.erase && !brush?.smudge) colorPanel.record(preferences.color);
        changed();
      }
    }
    historyControls();
    $('#cursor').hidden = true;
    interaction = null;
  }
  if (interaction?.type === 'pinch' && pointers.size >= 2) interaction.last = gesture();
  if (interaction?.type === 'pinch' && event.type !== 'pointerup') interaction.tap = false;
  if (!pointers.size) {
    if (interaction?.type === 'pinch' && interaction.tap && event.timeStamp - interaction.start < 285 && !$('#undo').disabled) undoRedo('undo');
    interaction = null;
    delete stage.dataset.panning;
    document.documentElement.removeAttribute('data-stroking');
  }
}

function openDialog(title, ...children) {
  setHeaderExtras(false);
  setToolExtras(false);
  delete dialog.dataset.presentation;
  $('#dialog-title').textContent = title;
  content.replaceChildren(...children);
  drawIcons(content);
  if (!dialog.open) dialog.showModal();
}

function setHeaderExtras(open) {
  $('#header-more').setAttribute('aria-expanded', String(open));
  $('#header-extra').toggleAttribute('data-open', open);
}

function shapeModeControl() {
  const select = document.createElement('select');
  for (const [key, label] of Object.entries(shapeModes)) select.append(new Option(label, key));
  select.value = preferences.smartShapeMode;
  select.onchange = () => {
    preferences.smartShapeMode = select.value;
    savePreferences();
    drawingTools.mode();
    refreshAssistance();
  };
  const label = labelWith('Correção de formas', select);
  label.classList.add('themed-label');
  label.prepend(icon('smart-shape'));
  return label;
}

function refreshAssistance() {
  if (!brushPanel) return;
  const brush = brushOptions();
  const strength = brush ? strokeAssist(preferences, brush).smoothing : 0;
  const enabled = [strength > 0, preferences.smartShapeMode !== 'off', preferences.smartCurve, Boolean(brush?.dynamicInk)];
  const trigger = $('#assist-toggle');
  trigger.dataset.enabled = enabled.filter(Boolean).length;
  trigger.title = enabled.some(Boolean) ? enabled.filter(Boolean).length + ' recursos de assistência ativos' : 'Assistência de desenho';
  const summary = $('#assist-summary');
  if (summary) {
    summary.textContent = (strength > 0 ? strength + '%' : 'Estabilização desativada') + ' · ' + shapeModes[preferences.smartShapeMode] +
      ' · ' + (preferences.smartCurve ? 'Curvas ligadas' : 'Curvas desligadas');
  }
  const compatibility = $('#assist-compatibility');
  if (compatibility) {
    compatibility.hidden = Boolean(canCorrectBrush(brush));
    compatibility.textContent = 'A correção de formas e curvas funciona com canetas de ponta sólida compatíveis.';
  }
  const modes = $('#assist-content').querySelector('select[aria-label="Correção de formas"]');
  if (modes) modes.value = preferences.smartShapeMode;
  const ink = $('#assist-ink');
  if (ink) {
    ink.disabled = !brush || Boolean(brush.erase || brush.smudge);
    ink.dataset.enabled = String(Boolean(brush?.dynamicInk));
    ink.lastElementChild.textContent = 'Dinâmica de tinta · ' + (brush?.dynamicInk ? 'Ativa' : 'Desativada');
  }
}

function setAssistance(open) {
  const panel = $('#assist-panel');
  if (open) {
    if (narrow.matches) { setInspector(false); setViewControls(false); }
    const content = $('#assist-content');
    const summary = Object.assign(document.createElement('p'), { id: 'assist-summary', className: 'assist-summary' });
    const geometry = document.createElement('div');
    geometry.className = 'assist-geometry';
    const shape = shapeModeControl();
    $('select', shape).setAttribute('aria-label', 'Correção de formas');
    const curve = field('checkbox', { checked: preferences.smartCurve });
    curve.onchange = () => { preferences.smartCurve = curve.checked; savePreferences(); refreshAssistance(); };
    const curveLabel = labelWith('Correção de curvas ao segurar', curve, true);
    curveLabel.prepend(icon('smart-curve'));
    geometry.append(shape, curveLabel);
    const ink = button('Dinâmica de tinta', () => brushPanel.editInk(), 'outlined', 'dynamic-ink');
    ink.id = 'assist-ink';
    const settings = assistanceControls(brushPanel.brush(), 'Estabilização');
    const compatibility = Object.assign(document.createElement('p'), { id: 'assist-compatibility', className: 'assist-summary' });
    content.replaceChildren(summary, geometry, compatibility, settings, ink);
    drawIcons(content);
    refreshAssistance();
  }
  panel.hidden = !open;
  $('#assist-toggle').setAttribute('aria-expanded', String(open));
  $('.studio').toggleAttribute('data-assisting', open);
}

function quickBrushSettings() {
  const brush = brushPanel.brush();
  if (!brush) return;
  const items = [['size', 'Espessura', 'px'], ['opacity', 'Opacidade', '%']];
  const list = document.createElement('div');
  list.className = 'quick-brush-sliders';
  for (const [id, title, unit] of items) {
    const original = $('#' + id);
    const slider = field('range', { min: original.min, max: original.max, value: original.value });
    const value = document.createElement('output');
    value.value = slider.value + unit;
    const label = labelWith(title + ' do pincel', slider);
    label.className = 'range';
    label.append(value);
    slider.oninput = () => {
      original.value = slider.value;
      original.dispatchEvent(new Event('input'));
      value.value = slider.value + unit;
    };
    list.append(label);
  }
  const useBrushAsEraser = button(brushEraser ? 'Voltar a pintar' : 'Usar pincel como borracha', () => {
    brushEraser = !brushEraser;
    brushPanel.render();
    updateActiveTool();
    dialog.close();
  }, 'outlined', 'eraser');
  openDialog('Ajustes rápidos', paragraph(brush.label), list, assistanceControls(brush),
    button('Lustero Dynamic Ink', brushPanel.editInk, 'outlined', 'dynamic-ink'),
    ...(!brush.erase && !brush.smudge ? [useBrushAsEraser] : []), button('Abrir painel de cor', () => {
    dialog.close();
    showPane('color');
  }, 'outlined', 'color'));
  dialog.dataset.presentation = 'quick';
}

function assistanceControls(brush, heading = 'Lustero Smart Stroke — Assistência de traço') {
  const scope = document.createElement('select');
  scope.append(new Option('Configuração global', 'global'));
  if (brush) scope.append(new Option('Este pincel', 'brush'));
  scope.value = brush?.strokeAssist ? 'brush' : 'global';
  const preset = document.createElement('select');
  for (const [value, title] of Object.entries({
    inherit: 'Herdar padrão', off: 'Desativado', light: 'Leve', medium: 'Moderado', strong: 'Forte', custom: 'Personalizado'
  })) preset.append(new Option(title, value));
  const slider = field('range', { min: 0, max: 100 });
  const intensity = labelWith('Intensidade do Smart Stroke', slider);
  intensity.className = 'range';
  const number = document.createElement('output');
  intensity.append(number);
  function selected() {
    return scope.value === 'brush' ? preferences.brushValues[brush.id]?.strokeAssist : preferences.strokeAssist;
  }
  function sync() {
    const value = selected();
    preset.value = value?.level ?? 'inherit';
    slider.value = value?.amount ?? (scope.value === 'brush' ? strokeAssist(preferences, { ...brush, strokeAssist: undefined }).smoothing : brush?.smoothing ?? 34);
    number.value = slider.value + '%';
  }
  function update(level, amount) {
    const options = level === 'inherit' ? undefined : { level, amount };
    if (scope.value === 'brush') {
      preferences.brushValues[brush.id] ??= {};
      preferences.brushValues[brush.id].strokeAssist = options;
    } else preferences.strokeAssist = options;
    savePreferences();
    brushPanel.render({ rebuild: false });
    refreshAssistance();
  }
  scope.onchange = sync;
  preset.onchange = () => { update(preset.value, assistLevels[preset.value] ?? slider.valueAsNumber); sync(); };
  slider.oninput = () => {
    update('custom', slider.valueAsNumber);
    preset.value = 'custom';
    number.value = slider.value + '%';
  };
  const advanced = document.createElement('details');
  advanced.className = 'settings-category';
  const summary = Object.assign(document.createElement('summary'), { textContent: 'Perfis e alcance' });
  const profile = document.createElement('div');
  profile.append(labelWith('Aplicação', scope), labelWith('Perfil de estabilização', preset));
  if (brush) profile.append(paragraph('A preferência deste pincel tem prioridade sobre o perfil global.'));
  advanced.append(summary, profile);
  const section = document.createElement('fieldset');
  const title = Object.assign(document.createElement('legend'), { textContent: heading });
  title.className = 'themed-label';
  title.prepend(icon('smart-stroke'));
  section.append(title, intensity, advanced);
  sync();
  return section;
}

function actions(...buttons) {
  const row = document.createElement('div');
  row.className = 'dialog-actions';
  row.append(...buttons);
  return row;
}

function paragraph(message) {
  return Object.assign(document.createElement('p'), { textContent: message });
}

function labelWith(text, input, check = false) {
  const label = document.createElement('label');
  if (check) { label.className = 'check'; label.append(input, text); }
  else label.append(text, input);
  return label;
}

function field(type, properties) {
  return Object.assign(document.createElement('input'), { type, ...properties });
}

function formWith(label, handler, ...fields) {
  const form = document.createElement('form');
  const submit = button(label, () => {}, 'primary');
  submit.type = 'submit';
  form.append(...fields, actions(submit));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handler();
  });
  return form;
}

function renameDialog(layer) {
  const target = layer || project;
  const input = field('text', { value: target.name, required: true, maxLength: 80, autofocus: true });
  openDialog(layer ? 'Renomear camada' : 'Renomear desenho', formWith('Salvar nome', () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    if (layer) editLayer(layer, 'name', name);
    else {
      project.name = name;
      $('#project-name').textContent = name;
      changed();
    }
    dialog.close();
  }, labelWith('Nome', input)));
  input.focus();
  input.select();
}

let imageRequest = { intent: 'layer' };

function openImageFile(intent, layer) {
  imageRequest = { intent, layer, project };
  $('#image-file').click();
}

function newLayerMenu() {
  openDialog('Adicionar camada', actions(
    button('Camada vazia', () => { addLayer(); dialog.close(); }, 'primary', 'layer-add'),
    button('Importar imagem', () => openImageFile('layer'), 'outlined', 'image')));
}

function imageDialog({ name, image, source, intent, layer, previousSize }) {
  const previous = layer?.imagePlacement;
  const role = document.createElement('select');
  if (intent === 'project') role.add(new Option('Novo projeto', 'project'));
  else for (const [value, title] of Object.entries(imageRoles)) role.add(new Option(title, value));
  role.value = previous?.role ?? intent;
  role.disabled = Boolean(layer);
  const frame = intent === 'project' ? { width: Math.max(64, image.width), height: Math.max(64, image.height) } : project;
  const { width, height } = frame;
  const index = layer ? project.layers.indexOf(layer) : project.layers.indexOf(activeLayer());
  const groupId = activeLayer().groupId;
  function insertionIndex() {
    if (layer) return index;
    if (!groupId) return index + Number(role.value === 'layer');
    return role.value === 'layer' ? project.layers.findLastIndex((item) => item.groupId === groupId) + 1 :
      project.layers.findIndex((item) => item.groupId === groupId);
  }
  const placement = previous ? { ...previous } : {
    ...fitImage(image, width, height), angle: 0, flipX: false, flipY: false
  };
  if (!previous) placement.scale = Math.min(1, placement.scale);
  if (previousSize) {
    placement.scale = clamp(placement.scale * Math.min(previousSize.width / image.width,
      previousSize.height / image.height), minImageScale, maxImageScale);
  }
  const preview = makeCanvas(1, 1);
  preview.className = 'placement-preview';
  preview.setAttribute('role', 'img');
  preview.setAttribute('aria-label', 'Prévia do posicionamento da imagem');
  const inputs = {
    x: field('number', { min: -MAX_SIDE * 2, max: MAX_SIDE * 2, step: 'any', required: true }),
    y: field('number', { min: -MAX_SIDE * 2, max: MAX_SIDE * 2, step: 'any', required: true }),
    scale: field('number', { min: minImageScale * 100, max: maxImageScale * 100, step: 'any', required: true }),
    angle: field('number', { min: -180, max: 180, step: 'any', required: true })
  };
  const precision = { x: 10, y: 10, scale: 100, angle: 10 };
  const formatNumber = (key) => String(Math.round(placement[key] * (key === 'scale' ? 100 : 1) * precision[key]) / precision[key]);
  function syncFields(keys = Object.keys(inputs)) {
    for (const key of keys) inputs[key].value = formatNumber(key);
    paint();
  }
  function relativeLayers(above) {
    if (intent === 'project') return [];
    const slot = insertionIndex();
    return above ? project.layers.slice(slot + Number(Boolean(layer))) : project.layers.slice(0, slot);
  }
  const opacityFor = () => layer?.opacity ?? ({ reference: .55, guide: .35 })[role.value] ?? 1;
  const paint = placementPreview(preview, image, frame,
    (ctx) => renderer.composite(ctx, { layers: relativeLayers(false) }),
    (ctx) => renderer.composite(ctx, { layers: relativeLayers(true) }),
    () => ({ ...placement, opacity: opacityFor(), blend: layer?.blend ?? 'source-over' }),
    (x, y) => {
      placement.x = clamp(x, -MAX_SIDE * 2, MAX_SIDE * 2);
      placement.y = clamp(y, -MAX_SIDE * 2, MAX_SIDE * 2);
      syncFields(['x', 'y']);
    });
  for (const [key, input] of Object.entries(inputs)) input.oninput = () => {
    if (!input.validity.valid) return;
    placement[key] = input.valueAsNumber / (key === 'scale' ? 100 : 1);
    paint();
  };
  const flip = (axis, label, title, symbol) => {
    const toggle = button(label, () => {
      placement[axis] = !placement[axis];
      toggle.setAttribute('aria-pressed', String(placement[axis]));
      paint();
    }, 'outlined', symbol);
    toggle.setAttribute('aria-label', title);
    toggle.title = title;
    toggle.setAttribute('aria-pressed', String(placement[axis]));
    return toggle;
  };
  const fit = button('Ajustar', () => {
    Object.assign(placement, fitImage(image, width, height, placement.angle));
    syncFields();
  }, 'outlined', 'image-fit-canvas');
  fit.setAttribute('aria-label', 'Ajustar ao Canvas');
  fit.title = 'Ajustar ao Canvas';
  const hint = paragraph('');
  function updateRole() {
    hint.textContent = {
      layer: 'Arraste na prévia. Pinte em uma camada acima da imagem.',
      reference: 'A referência fica bloqueada abaixo da camada ativa. Oculte-a antes de exportar se quiser um PNG limpo.',
      guide: 'O guia fica bloqueado abaixo da camada ativa e aparece somente no editor.',
      project: `Novo documento de ${width} × ${height} px. Arraste a imagem na prévia para ajustar a posição.`
    }[role.value];
    paint();
  }
  role.onchange = updateRole;
  const fields = document.createElement('div');
  fields.className = 'placement-fields';
  fields.append(labelWith('Posição X (px)', inputs.x), labelWith('Posição Y (px)', inputs.y),
    labelWith('Escala proporcional (%)', inputs.scale), labelWith('Rotação (°)', inputs.angle));
  const roleField = labelWith('Usar como', role);
  roleField.className = 'placement-role';
  const tools = actions(fit, flip('flipX', 'Espelhar H', 'Espelhar horizontal', 'flip-h'),
    flip('flipY', 'Espelhar V', 'Espelhar vertical', 'flip-v'));
  tools.classList.add('placement-tools');
  const form = formWith(intent === 'project' ? 'Criar projeto' : previousSize ? 'Confirmar substituição' : 'Confirmar imagem', () => {
    if (layer && (project.layers[index] !== layer || layerLocked(project, layer))) {
      announce('A camada original mudou. Abra o posicionamento novamente.');
      dialog.close();
      return;
    }
    const config = {
      source, x: placement.x, y: placement.y, scale: placement.scale, angle: placement.angle,
      flipX: placement.flipX, flipY: placement.flipY, role: intent === 'project' ? 'layer' : role.value
    };
    if (intent === 'project') {
      switchProject(() => {
        const target = createProject(name, width, height);
        target.layers[0].name = 'Imagem';
        paintPlacedLayer(target.layers[0], image, config);
        return target;
      });
      return;
    }
    if (!layer && project.layers.length >= MAX_LAYERS) return;
    const options = layer ? {
      id: layer.id, opacity: layer.opacity, blend: layer.blend, visible: layer.visible, locked: layer.locked, groupId: layer.groupId
    } : { opacity: opacityFor(), locked: role.value !== 'layer' };
    const placed = layerFor(project, name, options);
    paintPlacedLayer(placed, image, config);
    if (layer || role.value !== 'layer') {
      const list = [...project.layers];
      list.splice(insertionIndex(), Number(Boolean(layer)), placed);
      changeLayerList(list, project.activeId, 1);
    } else insertLayer(placed, insertionIndex(), null);
    dialog.close();
    announce(previousSize ? 'Imagem substituída.' : layer ? 'Posicionamento atualizado.' : 'Imagem adicionada ao desenho.');
  }, ...(intent === 'project' ? [] : [roleField]), preview, fields, tools, hint);
  form.className = 'placement-form';
  form.lastElementChild.append(button('Cancelar', () => dialog.close(), 'outlined', 'cancel'));
  syncFields();
  updateRole();
  openDialog(previousSize ? 'Substituir imagem' : 'Posicionar imagem', form);
  dialog.addEventListener('close', () => {
    if (!dialog.open && form.parentNode === content) form.remove();
  }, { once: true });
}

function maskCanvas(layer, invert = false, x = 0, y = 0) {
  const canvas = makeCanvas(project.width, project.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!layer.mask || invert) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (layer.mask) {
    if (invert) ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(layer.mask.canvas, x, y);
    ctx.globalCompositeOperation = 'source-over';
  }
  return { canvas, ctx, enabled: layer.mask?.enabled ?? true, bitmap: null };
}

function maskControls() {
  const layer = activeLayer();
  if (maskEditId !== layer.id || !layer.mask?.enabled) return [];
  const note = Object.assign(document.createElement('span'), { className: 'mode-note', textContent: 'Máscara de camada' });
  const options = [['hide', 'Ocultar'], ['reveal', 'Revelar']].map(([value, title]) => {
    const action = button(title, () => { maskPaint = value; drawingTools.mode(); });
    action.setAttribute('aria-pressed', String(maskPaint === value));
    return action;
  });
  return [note, ...options, button('Concluir máscara', () => {
    maskEditId = null;
    drawingTools.mode();
  }, 'primary', 'confirm')];
}

function maskMenu(layer) {
  const pixels = project.width * project.height;
  const bytes = pixels * 4;
  const locked = layerLocked(project, layer);
  const canEdit = !locked && layerVisible(project, layer);
  if (!layer.mask) {
    const create = button('Criar máscara', () => {
      if ((project.layers.filter((item) => item.mask).length + 1) * pixels > maskPixelBudget) {
        announce('Limite de memória de máscaras atingido neste documento.');
        return;
      }
      editLayer(layer, 'mask', maskCanvas(layer), undefined, bytes);
      maskMenu(layer);
    }, 'primary', 'layer-mask');
    create.disabled = !canEdit;
    openDialog('Máscara de camada', paragraph('Pinte a máscara para ocultar ou revelar partes da camada.'), actions(create));
    return;
  }
  const edit = button('Editar máscara', () => {
    dialog.close();
    if (!brushOptions()) selectTool('caneta');
    maskEditId = layer.id;
    maskPaint = 'hide';
    if (narrow.matches) setInspector(false);
    drawingTools.mode();
  }, 'primary', 'layer-mask');
  edit.disabled = !canEdit || !layer.mask.enabled;
  const toggle = button(layer.mask.enabled ? 'Desativar máscara' : 'Ativar máscara', () => {
    editLayer(layer, 'mask', { ...layer.mask, enabled: !layer.mask.enabled });
    maskMenu(layer);
  }, 'outlined', 'layer-mask');
  toggle.disabled = locked;
  const invert = button('Inverter máscara', () => {
    editLayer(layer, 'mask', maskCanvas(layer, true), layer.mask, bytes);
    maskMenu(layer);
  }, 'outlined', 'mask-invert');
  invert.disabled = !canEdit;
  const remove = button('Excluir máscara', () => {
    editLayer(layer, 'mask', undefined, layer.mask, bytes);
    dialog.close();
  }, 'outlined', 'layer-delete');
  remove.disabled = locked;
  const apply = button('Aplicar máscara…', () => {
    openDialog('Aplicar máscara aos pixels?', paragraph('A máscara será incorporada à camada. É possível desfazer na sessão atual.'), actions(
      button('Aplicar aos pixels', () => {
        const replacement = layerFor(project, layer.name, {
          id: layer.id, visible: layer.visible, opacity: layer.opacity, blend: layer.blend,
          alphaLock: layer.alphaLock, clipped: layer.clipped, groupId: layer.groupId
        });
        replacement.ctx.drawImage(layer.canvas, 0, 0);
        replacement.ctx.globalCompositeOperation = 'destination-in';
        replacement.ctx.drawImage(layer.mask.canvas, 0, 0);
        replacement.ctx.globalCompositeOperation = 'source-over';
        changeLayerList(project.layers.map((item) => item === layer ? replacement : item), layer.id, 2);
        dialog.close();
      }, 'primary', 'confirm'), button('Cancelar', () => maskMenu(layer), 'outlined', 'cancel')));
  }, 'outlined', 'rasterize');
  apply.disabled = !canEdit || !layer.mask.enabled;
  openDialog('Máscara de camada', paragraph(layer.mask.enabled ? 'Máscara ativa' : 'Máscara desativada'),
    actions(edit, toggle, invert, remove, apply));
}

function cloneLayer(layer, x, y) {
  const moving = x !== undefined;
  const copy = layerFor(project, moving ? layer.name : layer.name.slice(0, 72) + ' (cópia)', {
      visible: layer.visible, opacity: layer.opacity, blend: layer.blend, alphaLock: layer.alphaLock, clipped: layer.clipped,
      groupId: layer.groupId, ...(moving ? { id: layer.id, locked: layer.locked } : {}),
      ...(layer.mask ? { mask: maskCanvas(layer, false, x, y) } : {}),
      ...(layer.imagePlacement ? { imagePlacement: { ...layer.imagePlacement }, locked: layer.locked } : {}),
      ...(layer.pattern ? { pattern: { ...layer.pattern }, patternImage: layer.patternImage } : {}),
      ...(layer.objects ? { objects: layer.objects.map((item) => ({ ...structuredClone(item), id: crypto.randomUUID() })) } : {})
  });
  copy.ctx.drawImage(layer.canvas, x ?? 0, y ?? 0);
  return copy;
}

function layerMenu() {
  const layer = activeLayer();
  const index = project.layers.indexOf(layer);
  const group = layerGroup(project, layer);
  const locked = layerLocked(project, layer);
  const duplicate = button('Duplicar', () => {
    const copy = cloneLayer(layer);
    insertLayer(copy);
    dialog.close();
  }, 'outlined', 'layer-copy');
  duplicate.disabled = project.layers.length >= MAX_LAYERS || group?.locked ||
    (layer.mask && (project.layers.filter((item) => item.mask).length + 1) * project.width * project.height > maskPixelBudget);

  function move(offset) {
    const layers = [...project.layers];
    [layers[index], layers[index + offset]] = [layers[index + offset], layers[index]];
    changeLayerList(layers, layer.id);
    layerMenu();
  }

  const raise = button('Subir', () => move(1), 'outlined', 'layer-up');
  raise.disabled = index === project.layers.length - 1 || group?.locked || layer.groupId !== project.layers[index + 1]?.groupId;
  const lower = button('Descer', () => move(-1), 'outlined', 'layer-down');
  lower.disabled = index === 0 || group?.locked || layer.groupId !== project.layers[index - 1]?.groupId;
  const remove = button('Excluir camada', () => {
    openDialog('Excluir camada?', paragraph(layer.name), actions(button('Excluir', () => {
      const layers = project.layers.filter((candidate) => layer !== candidate);
      changeLayerList(layers, layers[Math.max(0, index - 1)].id, 1);
      dialog.close();
    }, 'primary', 'layer-delete'), button('Cancelar', layerMenu, 'outlined', 'cancel')));
  }, 'outlined', 'layer-delete');
  remove.disabled = project.layers.length === 1 || group?.locked;
  const blend = document.createElement('select');
  for (const [value, title] of Object.entries(blendModes)) blend.append(new Option(title, value));
  blend.value = layer.blend ?? 'source-over';
  blend.onchange = () => editLayer(layer, 'blend', blend.value);
  const alphaLock = field('checkbox', { checked: !!layer.alphaLock, disabled: !!layer.objects || !!layer.pattern || !!layer.imagePlacement });
  alphaLock.onchange = () => editLayer(layer, 'alphaLock', alphaLock.checked);
  const extra = [];
  if (!group?.locked) {
    if ((project.groups ?? []).some((item) => item.id !== layer.groupId && !item.locked)) {
      extra.push(button('Mover para grupo…', () => layerGroups.addToGroup(layer), 'outlined', 'group'));
    }
    if (group) extra.push(button('Retirar do grupo', () => layerGroups.removeFromGroup(layer), 'outlined', 'ungroup'));
  }
  if (rasterLayer(layer)) {
    const base = clippingBase(project.layers, layer);
    const clip = button(layer.clipped ? 'Desativar recorte' : 'Recortar na camada abaixo', () => {
      editLayer(layer, 'clipped', !layer.clipped);
      layerMenu();
    }, 'outlined', 'clip-mask');
    clip.disabled = locked || (!layer.clipped && !base);
    extra.push(clip, button('Máscara de camada', () => maskMenu(layer), 'outlined', 'layer-mask'));
  }
  if (rasterLayer(layer) && !locked && layerVisible(project, layer)) extra.push(button('Filtros da camada', drawingTools.filterDialog, 'outlined', 'filter'));
  if (layer.imagePlacement && !locked) {
    extra.push(button('Posicionar imagem', () => work(async () => {
      const { source, role: intent } = layer.imagePlacement;
      const image = await loadImage(source, (image) => image);
      imageDialog({ name: layer.name, image, source, intent, layer });
    }), 'outlined', 'transform'));
    extra.push(button('Substituir imagem', () => openImageFile(layer.imagePlacement.role, layer), 'outlined', 'image-replace'));
    if (layer.imagePlacement.role === 'layer') extra.push(button('Rasterizar imagem', () => {
      editLayer(layer, 'imagePlacement', undefined);
      dialog.close();
    }, 'outlined', 'rasterize'));
  }
  if (layer.objects && !group?.locked) {
    extra.push(button('Rasterizar objetos', () => {
      const objects = layer.objects;
      const change = (next) => { layer.objects = next; };
      change(undefined);
      history.push({
        bytes: 0, undo: () => { change(objects); refreshVector(layer); }, redo: () => change(undefined)
      });
      edited(); dialog.close();
    }, 'outlined', 'rasterize'));
  }
  const lowerLayer = project.layers[index - 1];
  if (layer.pattern && !locked) extra.push(button('Editar padrão', () => patternPanel.edit(layer), 'outlined', 'edit-pattern'),
    button('Rasterizar padrão', () => {
      const previous = layer.pattern;
      const image = layer.patternImage;
      const change = (pattern) => { layer.pattern = pattern; layer.patternImage = pattern ? image : null; };
      change(undefined);
      history.push({ bytes: 0, undo: () => { change(previous); refreshPattern(layer); }, redo: () => change(undefined) });
      edited(); dialog.close();
    }, 'outlined', 'raster-pattern'));
  if (lowerLayer && rasterLayer(layer) && rasterLayer(lowerLayer) && !layer.mask && !lowerLayer.mask && !layer.clipped && !lowerLayer.clipped && layer.visible && lowerLayer.visible &&
      layer.groupId === lowerLayer.groupId && !locked && !layerLocked(project, lowerLayer) &&
      [layer.blend, lowerLayer.blend].every((mode) => !mode || mode === 'source-over')) {
    extra.push(button('Mesclar abaixo', () => {
      const merged = layerFor(project, lowerLayer.name, { groupId: layer.groupId });
      merged.ctx.globalAlpha = lowerLayer.opacity;
      merged.ctx.drawImage(lowerLayer.canvas, 0, 0);
      merged.ctx.globalAlpha = layer.opacity;
      merged.ctx.drawImage(layer.canvas, 0, 0);
      merged.ctx.globalAlpha = 1;
      const layers = [...project.layers];
      layers.splice(index - 1, 2, merged);
      changeLayerList(layers, merged.id, 3);
      dialog.close();
    }, 'outlined', 'merge'));
  }
  openDialog(layer.name, labelWith('Modo de mesclagem', blend), labelWith('Bloquear transparência', alphaLock, true),
    actions(button('Renomear', () => renameDialog(layer), 'outlined', 'rename'), duplicate,
    button(layer.locked ? 'Desbloquear' : 'Bloquear', () => {
      editLayer(layer, 'locked', !layer.locked);
      dialog.close();
    }, 'outlined', layer.locked ? 'unlock' : 'lock'), raise, lower, ...extra, remove));
}

async function work(task) {
  if (busy || renderer.stroke || !project) return;
  busy = true;
  try { await task(); }
  catch (error) { console.error(error); announce(error.message || 'Não foi possível concluir a operação.'); }
  finally { busy = false; }
}

async function switchProject(getTarget) {
  await work(async () => {
    if (database && !(await flush())) {
      announce('O desenho atual não foi salvo. Exporte um backup antes de sair.');
      return;
    }
    useProject(await getTarget());
    dialog.close();
  });
}

function newProjectDialog() {
  const name = field('text', { value: 'Sem título', maxLength: 80, required: true });
  const dimension = (value) => field('number', { value, min: 64, max: MAX_SIDE, step: 1, required: true });
  const portrait = matchMedia('(max-width: 520px) and (orientation: portrait)').matches;
  const width = dimension(portrait ? 960 : 1280);
  const height = dimension(portrait ? 1280 : 960);
  openDialog('Novo desenho', formWith('Criar desenho', () =>
    switchProject(() => createProject(name.value.trim() || 'Sem título', +width.value, +height.value)),
  labelWith('Nome', name), labelWith('Largura (px)', width), labelWith('Altura (px)', height)));
}

function openGallery() {
  return work(async () => {
    if (database) await flush();
    const toolbar = actions(button('Novo desenho', newProjectDialog, 'primary', 'project-new'),
      button('Novo a partir de imagem', () => openImageFile('project'), 'outlined', 'project-from-image'),
      button('Restaurar backup', () => $('#backup-file').click(), 'outlined', 'backup-restore'));
    const rows = document.createElement('div');
    rows.className = 'gallery-list';
    if (!database) {
      openDialog('Galeria', toolbar, paragraph('O armazenamento local está indisponível. Exporte o desenho atual antes de abrir outro.'));
      return;
    }
    const records = await databaseRequest(database, 'readonly', (store) => {
      const output = [];
      const keys = store.openCursor();
      keys.onsuccess = () => {
        const cursor = keys.result;
        if (!cursor) return;
        const { id, name, updated, width, height } = cursor.value;
        output.push({ id, name, updated, width, height });
        cursor.continue();
      };
      return { result: output };
    });
    const filter = field('search', { placeholder: 'Buscar desenhos', autocomplete: 'off' });
    const sort = document.createElement('select');
    sort.append(new Option('Editados recentemente', 'recent'), new Option('Nome (A–Z)', 'name'));
    sort.value = readPreference('gallery-order', 'recent');
    const normalize = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
    function renderRecords() {
      const term = normalize(filter.value.trim());
      const order = sort.value === 'name' ?
        (a, b) => a.name.localeCompare(b.name, 'pt-BR') : (a, b) => b.updated - a.updated;
      const matching = records.filter((record) => normalize(record.name).includes(term)).sort(order);
      rows.replaceChildren(...matching.map((record) => {
        const current = record.id === project.id;
        const element = button(record.name, () => current ? dialog.close() :
          switchProject(async () => restoreProject(await databaseRequest(database, 'readonly', (store) => store.get(record.id)))), 'outlined');
        element.append(Object.assign(document.createElement('small'), {
          textContent: current ? 'Aberto' : `${record.width} × ${record.height}`
        }));
        return element;
      }));
      if (!matching.length) rows.append(paragraph(term ? 'Nenhum desenho corresponde à busca.' : 'Nenhum desenho salvo.'));
    }
    filter.oninput = renderRecords;
    sort.onchange = () => { writePreference('gallery-order', sort.value); renderRecords(); };
    renderRecords();
    openDialog('Galeria', toolbar, labelWith('Buscar desenhos', filter), labelWith('Ordenar por', sort), rows);
  });
}

function renderFinishPaper() {
  const finish = project.paperFinish;
  if (finishPreview?.project === project && finishPreview.finish === finish) return;
  const paper = $('#paper');
  const tile = finish?.enabled ? paperTile(finish) : null;
  if (finishPreview?.tile) finishPreview.tile.width = finishPreview.tile.height = 1;
  finishPreview = { project, finish, tile };
  paper.style.backgroundImage = tile ? `url(${tile.toDataURL()})` : '';
  paper.style.backgroundSize = tile ? `${100 * paperTileSize / project.width}% ${100 * paperTileSize / project.height}%` : '';
}

function vintagePaperDialog() {
  if (!project) return;
  const previous = project.paperFinish;
  const values = previous ?? paperDefaults;
  const enabled = field('checkbox', { checked: values.enabled });
  const tone = document.createElement('select');
  tone.setAttribute('aria-label', 'Tipo de papel');
  for (const [key, entry] of Object.entries(paperTones)) tone.append(new Option(entry.label, key));
  tone.value = values.tone;
  const grain = field('range', { min: 0, max: 100, value: values.grain });
  const grainLabel = labelWith('Intensidade do grão', grain);
  grainLabel.className = 'range';
  const meter = Object.assign(document.createElement('output'), { value: grain.value + '%' });
  grainLabel.append(meter);
  const inExport = field('checkbox', { checked: values.inExport });
  const swatch = makeCanvas(240, 44);
  swatch.className = 'paper-sample';
  swatch.setAttribute('aria-label', 'Amostra de papel');
  swatch.setAttribute('role', 'img');
  const snapshot = () => ({ enabled: enabled.checked, tone: tone.value, grain: grain.valueAsNumber, inExport: inExport.checked });
  const preview = () => {
    const ctx = swatch.getContext('2d');
    const tile = paperTile(snapshot());
    meter.value = grain.value + '%';
    ctx.fillStyle = ctx.createPattern(tile, 'repeat');
    ctx.fillRect(0, 0, swatch.width, swatch.height);
    tile.width = tile.height = 1;
  };
  tone.onchange = grain.oninput = preview;
  preview();
  openDialog('Lustero Vintage Finish', paragraph('O papel aparece atrás da arte. A exportação transparente preserva o canal alfa.'), swatch,
    formWith('Aplicar acabamento', () => {
      const next = snapshot();
      const set = (value) => { project.paperFinish = value; };
      set(next);
      history.push({ label: 'Papel vintage', bytes: 0, undo: () => set(previous), redo: () => set(next) });
      edited();
      dialog.close();
    }, labelWith('Exibir acabamento de papel', enabled, true), labelWith('Tipo de papel', tone), grainLabel,
    labelWith('Incluir em PNG com papel e JPEG', inExport, true)));
}

function exportDialog() {
  const exportImage = (type, extension, opaque, quality) => work(async () => {
    const canvas = makeCanvas(project.width, project.height);
    const context = canvas.getContext('2d');
    try {
      const tile = opaque && project.paperFinish?.inExport ? finishPreview?.tile : null;
      renderer.artwork(context, opaque, tile ? context.createPattern(tile, 'repeat') : PAPER);
      download(await canvasBlob(canvas, type, quality), filename(extension));
      dialog.close();
    } finally { canvas.width = canvas.height = 1; }
  });
  const vectors = project.layers.filter((layer) => layerVisible(project, layer) && layer.opacity > 0 && layer.objects?.length);
  const exportSvg = button('SVG vetorial', () => {
    const vectorContents = (layer) => {
      const blend = layer.blend && layer.blend !== 'source-over' ? ` style="mix-blend-mode:${layer.blend}"` : '';
      const paths = layer.objects.map(svgShape);
      return `<g opacity="${layer.opacity}"${blend}>${paths.join('')}</g>`;
    };
    let body = '';
    let currentGroup = null;
    for (const layer of vectors) {
      const nextGroup = layerGroup(project, layer) || null;
      if (nextGroup !== currentGroup) {
        if (currentGroup) body += '</g>';
        currentGroup = nextGroup;
        if (currentGroup) body += `<g opacity="${currentGroup.opacity}">`;
      }
      body += vectorContents(layer);
    }
    if (currentGroup) body += '</g>';
    download(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${project.width}" height="${project.height}" viewBox="0 0 ${project.width} ${project.height}">${body}</svg>`],
      { type: 'image/svg+xml' }), filename('svg'));
    dialog.close();
  }, 'outlined', 'export-svg');
  const commands = [button('PNG transparente', () => exportImage('image/png', 'png', false), 'primary', 'export-png'),
    button('PNG com papel', () => exportImage('image/png', 'png', true), 'outlined', 'png-paper'),
    button('Backup editável', () => work(async () => {
      download(await exportBackup(project), filename('lustero'));
      dialog.close();
    }), 'outlined', 'export-project')];
  if (vectors.length) commands.push(exportSvg);
  const quality = field('range', { min: 10, max: 100, value: 90 });
  const indicator = Object.assign(document.createElement('output'), { value: '90%' });
  quality.oninput = () => { indicator.value = quality.value + '%'; };
  const controls = labelWith('Qualidade de JPEG e WebP', quality);
  controls.className = 'range';
  controls.append(indicator);
  openDialog('Exportar desenho', actions(...commands), controls,
    actions(button('JPEG com papel', () => exportImage('image/jpeg', 'jpg', true, quality.valueAsNumber / 100), 'outlined'),
      button('WebP transparente', () => exportImage('image/webp', 'webp', false, quality.valueAsNumber / 100), 'outlined')),
    paragraph('O backup editável preserva camadas, imagens posicionáveis, guias e objetos vetoriais. Restaure pela Galeria.'));
}

function historyDialog() {
  const list = document.createElement('ol');
  list.className = 'history-list';
  for (const item of [...history.undoStack].reverse()) {
    const entry = document.createElement('li');
    entry.textContent = item.label || 'Edição de camada ou seleção';
    list.append(entry);
  }
  const undo = button('Anular último', () => { undoRedo('undo'); historyDialog(); }, 'outlined', 'undo');
  const redo = button('Refazer último', () => { undoRedo('redo'); historyDialog(); }, 'outlined', 'redo');
  undo.disabled = !history.undoStack.length;
  redo.disabled = !history.redoStack.length;
  const snapshot = button('Salvar ponto de controle', () => work(async () => {
    if (!database) { announce('O armazenamento local está indisponível.'); return; }
    const checkpoint = await projectRecord(project);
    checkpoint.id = crypto.randomUUID();
    checkpoint.name = project.name.slice(0, 60) + ' · Ponto de controle';
    await saveProject(database, checkpoint, 0);
    announce('Ponto de controle salvo na Galeria.');
  }), 'outlined', 'checkpoint');
  openDialog('Histórico', paragraph(`${history.undoStack.length} ações nesta sessão · ${history.redoStack.length} disponíveis para refazer`),
    actions(undo, redo, snapshot), list);
}

function themeSettings() {
  const box = document.createElement('fieldset');
  box.append(Object.assign(document.createElement('legend'), { textContent: 'Tema' }));
  const options = document.createElement('div');
  options.className = 'theme-options';
  const download = button('Baixar tema para uso offline', async () => {
    const theme = preferences.theme;
    downloadingTheme = theme;
    download.disabled = true;
    try {
      await downloadTheme(theme, (count, total) => {
        if (preferences.theme === theme) info.textContent = `Baixando ${theme} · ${count}/${total}`;
      });
      announce(`Tema ${theme} disponível offline.`);
    } catch {
      announce('Não foi possível baixar o tema. Verifique a conexão e o espaço disponível.');
    } finally {
      downloadingTheme = null;
      document.dispatchEvent(new Event('art-cache-change'));
    }
  }, 'outlined');
  const info = paragraph('');
  info.setAttribute('role', 'status');
  async function updateOfflineStatus() {
    const theme = preferences.theme;
    const cached = await themeIsOffline(theme).catch(() => false);
    if (theme !== preferences.theme) return;
    download.disabled = cached || !!downloadingTheme;
    info.textContent = cached ? `${theme} disponível offline` :
      downloadingTheme ? `Baixando ${downloadingTheme}…` : `Baixe ${theme} para usar toda a coleção sem conexão.`;
  }
  for (const theme of catalog.themes) {
    const label = document.createElement('label');
    const radio = field('radio', { name: 'studio-theme', value: theme, checked: theme === preferences.theme });
    radio.setAttribute('aria-label', theme);
    radio.onchange = () => {
      preferences.theme = theme;
      savePreferences();
      setTheme();
      updateOfflineStatus();
    };
    label.append(radio, icon('theme-' + theme.toLowerCase()), document.createTextNode(theme));
    options.append(label);
  }
  const row = actions(download, info);
  row.classList.add('theme-offline');
  // Reopening the dialog while a download is running must still report completion.
  document.addEventListener('art-cache-change', updateOfflineStatus, { once: true });
  dialog.addEventListener('close', () => document.removeEventListener('art-cache-change', updateOfflineStatus), { once: true });
  box.append(options, row);
  updateOfflineStatus();
  return box;
}

function settingsDialog() {
  function setting(key, label, update = () => {}, symbol) {
    const checkbox = field('checkbox', { checked: preferences[key] });
    checkbox.onchange = () => { preferences[key] = checkbox.checked; savePreferences(); update(); };
    const row = labelWith(label, checkbox, true);
    if (symbol) checkbox.after(icon(symbol));
    return row;
  }
  function category(name, ...items) {
    const section = document.createElement('details');
    section.className = 'settings-category';
    section.open = name === 'Temas';
    const summary = Object.assign(document.createElement('summary'), { textContent: name });
    const controls = document.createElement('div');
    controls.append(...items);
    section.append(summary, controls);
    return section;
  }
  const offset = field('range', { value: preferences.precisionOffset, min: '0', max: '72' });
  const distanceLabel = labelWith('Deslocamento do cursor (px)', offset);
  const distanceOutput = Object.assign(document.createElement('output'), { value: offset.value + ' px' });
  offset.oninput = () => {
    preferences.precisionOffset = Number(offset.value); distanceOutput.value = offset.value + ' px'; savePreferences();
  };
  distanceLabel.classList.add('range');
  const hand = document.createElement('select');
  hand.append(new Option('Destro', 'direita'), new Option('Canhoto', 'esquerda'));
  hand.value = preferences.hand;
  hand.onchange = () => { preferences.hand = hand.value; savePreferences(); setTheme(); };
  const profile = document.createElement('select');
  profile.append(new Option('Iniciante', 'beginner'), new Option('Profissional', 'professional'));
  profile.value = preferences.workspaceMode;
  profile.onchange = () => {
    preferences.workspaceMode = profile.value; savePreferences(); setTheme();
    if (preferences.workspaceMode === 'beginner' && preferences.tool === 'gradiente') selectTool('caneta');
  };
  openDialog('Configurações',
    category('Temas', themeSettings()),
    category('Aparência', setting('deskGrid', 'Mostrar pontos ao redor do papel', setTheme), setting('intro', 'Mostrar marca na abertura'),
      button('Lustero Vintage Finish', vintagePaperDialog, 'outlined', 'png-paper')),
    category('Espaço de trabalho', labelWith('Modo de trabalho', profile), labelWith('Posição das ferramentas', hand)),
    category('Desenho', assistanceControls(brushPanel.brush()),
      shapeModeControl(),
      setting('smartCurve', 'Suavizar curvas orgânicas ao manter o dedo pressionado', refreshAssistance, 'smart-curve'),
      labelWith('Retenção para Smart Shape e Smart Curve (ms)', Object.assign(field('number', {
        value: preferences.smartHold, min: holdLimits.min, max: holdLimits.max, step: 1
      }), { onchange: (event) => {
        const input = event.target;
        preferences.smartHold = clamp(input.valueAsNumber || holdLimits.initial, holdLimits.min, holdLimits.max);
        input.value = preferences.smartHold;
        savePreferences();
      } })),
      labelWith('Intensidade da curva orgânica (%)', Object.assign(field('range', {
        value: preferences.curveStrength, min: 0, max: 100
      }), { oninput: (event) => { preferences.curveStrength = event.target.valueAsNumber; savePreferences(); } }))),
    category('Pincéis', setting('velocity', 'Variar espessura em todos os pincéis', () => brushPanel.render()),
      setting('penInput', 'Usar pressão e inclinação da caneta quando disponíveis')),
    category('Gestos', setting('rotate', 'Rotação com dois dedos'), setting('undoTouch', 'Anular com toque de dois dedos')),
    category('Navegação', button('Reenquadrar desenho', () => { dialog.close(); $('#fit').click(); }, 'outlined', 'center')),
    category('Acessibilidade', setting('solidTheme', 'Reduzir transparência', setTheme), setting('precision', 'Cursor deslocado do dedo'), distanceLabel, distanceOutput),
    category('Desempenho', setting('economyTheme', 'Economizar efeitos visuais', setTheme)),
    category('Armazenamento', paragraph('Seus projetos ficam neste navegador. Guarde cópias .lustero para levar seus desenhos a outro endereço ou dispositivo.')),
    category('Importação e exportação', actions(
      button('Abrir exportação', exportDialog, 'outlined', 'export'),
      button('Restaurar projeto na galeria', openGallery, 'outlined', 'backup-restore'))),
    category('Sobre o aplicativo', button('Sobre o estúdio', aboutDialog, 'outlined', 'help')));
}

function aboutDialog() {
  const marks = document.createElement('div');
  marks.className = 'about-marks';
  for (const [file, alt] of [['logo-ds-192.png', 'Lustero Drawing Studio'], ['logo-oficial.webp', 'Marca institucional da Lustero Company']]) {
    marks.append(Object.assign(document.createElement('img'), { src: './assets/' + file, alt, width: 88, height: 88 }));
  }
  openDialog('Sobre o estúdio', marks, paragraph('Lustero Drawing Studio · 0.5.0-alpha.9'),
    paragraph('Desenvolvido pela Lustero Company. Seus projetos ficam neste dispositivo.'));
}

function helpDialog() {
  openDialog('Como usar', paragraph('Arraste um dedo para desenhar. Use dois dedos para mover, ampliar ou girar. Toque na porcentagem de zoom para reenquadrar.'),
    paragraph(`Desenho atual · ${project.width} × ${project.height} px`),
    paragraph('Em Formas, arraste para construir a geometria. Para corrigir um traço livre, ligue a correção, desenhe e mantenha o dedo parado até a forma aparecer.'),
    paragraph('No computador, use a roda para ampliar e segure Espaço para arrastar o papel.'),
    paragraph('No iPhone, abra no Safari. Toque em Compartilhar e em Adicionar à Tela de Início. Ative Abrir como App da Web se a opção aparecer e toque em Adicionar.'),
    paragraph('O Safari pode apagar dados locais. Guarde backups editáveis no app Arquivos.'), actions(
      button('Histórico', historyDialog, 'outlined', 'history'), button('Comparar pincéis especiais', () => work(async () => {
        download(await canvasBlob(createMaterialComparison()), 'lustero-comparacao-pinceis.png');
      }), 'outlined', 'export')));
}

function showIntro() {
  if (!preferences.intro || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const splash = $('#splash');
  const regions = [$('.masthead'), $('.studio')];
  const timeout = setTimeout(close, 1000);
  function close() {
    clearTimeout(timeout);
    splash.hidden = true;
    for (const region of regions) region.inert = false;
    if (document.activeElement === document.body) $('#gallery').focus({ preventScroll: true });
  }
  splash.hidden = false;
  for (const region of regions) region.inert = true;
  splash.onkeydown = (event) => { if (event.key === 'Escape') close(); };
  $('#skip-intro').focus();
  $('#skip-intro').addEventListener('click', close, { once: true });
}

function paletteForm(entry, save) {
  const name = field('text', { maxLength: 32, required: true, value: entry?.name ?? '' });
  const colors = document.createElement('textarea');
  colors.rows = 4;
  colors.value = (entry?.colors ?? [preferences.color, preferences.secondary, ...preferences.colorFavorites.slice(0, 6)]).join(' ');
  openDialog(entry ? 'Editar paleta' : 'Criar paleta', formWith('Salvar paleta', () => {
    const values = colors.value.trim().split(/[\s,;]+/).filter(Boolean);
    if (!name.value.trim() || !values.length || values.length > 24 || !values.every(colorValid)) {
      announce('Informe um nome e de 1 a 24 cores HEX válidas.');
      return;
    }
    save({ name: name.value.trim(), colors: values.map((color) => color.toLowerCase()) });
    dialog.close();
  }, labelWith('Nome da paleta', name), labelWith('Cores HEX separadas por espaço', colors)));
}

function connect() {
  makeToolRail({ list: $('#tools'), secondary: $('#special-tools'), button, selectTool });
  $('[data-tool="borracha"]').after($('#ink-chip'));
  const panel = { $, preferences, button, labelWith, formWith, field, actions, icon,
    changedTool: () => { brushEraser = false; if (drawingTools?.draft()) drawingTools.cancel(); drawingTools?.mode(); updateActiveTool(); },
    open: openDialog, close: () => dialog.close(), notify: announce, save: savePreferences };
  layerGroups = connectLayerGroups({ ...panel, project: () => project, active: activeLayer,
    change: changeLayerList, clone: cloneLayer, announce });
  brushPanel = connectBrushes(panel);
  colorPanel = connectColors({ ...panel, paletteForm, onChange: () => brushPanel.render({ rebuild: false }) });
  drawingTools = connectDrawingTools({ ...panel, announce, selectTool, layer: activeLayer, history: () => history, project: () => project,
    renderer: () => renderer, scale: () => view.scale, edited, changed, brush: brushOptions, record: colorPanel.record,
    maskControls, refreshAssistance, syncHistory: historyControls,
    cancelStroke: () => { renderer.finish(null, history); $('#cursor').hidden = true; },
    keepStroke: ({ points, layer, settings, brush }) => {
      if (!project.layers.includes(layer) || layerLocked(project, layer) || !layerVisible(project, layer)) return;
      renderer.start(layer, points[0], settings, brush);
      for (const point of points.slice(1, -1)) renderer.move(point);
      if (renderer.finish(points.at(-1), history)) {
        brushPanel.remember(brush.id);
        colorPanel.record(preferences.color);
        edited();
      }
    }
  });
  patternPanel = connectPatterns({ ...panel, color: () => preferences.color, makeBrush: brushPanel.addPattern,
    selection: drawingTools.selectionPath, apply: (layer, name, pattern, image) => {
      if (!layer) {
        if (layerGroup(project, activeLayer())?.locked) { announce('Desbloqueie o grupo para adicionar um padrão.'); return false; }
        if (project.layers.length >= MAX_LAYERS) { announce('Libere uma camada para o padrão.'); return false; }
        const next = layerFor(project, name, { pattern, patternImage: image });
        refreshPattern(next);
        insertLayer(next);
        return true;
      }
      const previous = { name: layer.name, pattern: layer.pattern, patternImage: layer.patternImage };
      const next = { name, pattern, patternImage: image };
      const change = (data) => { Object.assign(layer, data); refreshPattern(layer); };
      change(next);
      history.push({ bytes: 0, undo: () => change(previous), redo: () => change(next) });
      edited();
      return true;
    }
  });
  drawIcons(document);
  brushPanel.render();
  updateActiveTool();
  setTheme();
  setInspector(false);
  narrow.addEventListener('change', () => {
    if (narrow.matches && openPanes.size) showPane(pane);
    updateView();
  });
  $('#toggle-inspector').onclick = () => setInspector(inspector.hidden);
  for (const [name, trigger] of Object.entries(paneTriggers)) $(trigger).onclick = () => togglePane(name);
  for (const control of document.querySelectorAll('[data-close-pane]')) {
    control.onclick = () => {
      togglePane(control.dataset.closePane);
      $(paneTriggers[control.dataset.closePane]).focus();
    };
  }
  for (const control of inspector.querySelectorAll('[data-size-pane]')) {
    control.onclick = () => resizeWorkspaceSheet(!inspector.hasAttribute('data-expanded'));
  }
  $('#assist-toggle').onclick = () => setAssistance($('#assist-panel').hidden);
  $('#assist-close').onclick = () => { setAssistance(false); $('#assist-toggle').focus(); };
  $('#quick-brush').onclick = () => brushPanel.togglePaint();
  $('#quick-settings').onclick = quickBrushSettings;
  $('#view-toggle').onclick = () => setViewControls($('#view-controls').hidden);
  $('#more-tools').onclick = () => setToolExtras($('#extra-tools').hidden);
  $('#extra-tools').addEventListener('click', (event) => {
    if (event.target.closest('button')) setToolExtras(false);
  });
  $('#header-more').onclick = () => setHeaderExtras(!$('#header-extra').hasAttribute('data-open'));
  $('#header-extra').addEventListener('click', () => setHeaderExtras(false));
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.mast-actions')) setHeaderExtras(false);
    if (!event.target.closest('.editor-dock')) setToolExtras(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if ($('#header-extra').hasAttribute('data-open')) {
      setHeaderExtras(false);
      $('#header-more').focus();
    } else if (!$('#extra-tools').hidden) {
      setToolExtras(false);
      $('#more-tools').focus();
    } else if (!dialog.open && $('#assist-panel').contains(document.activeElement)) {
      setAssistance(false);
      $('#assist-toggle').focus();
    }
  });
  $('#tool-guide').onclick = contextHelp;
  $('#focus-mode').onclick = (event) => {
    const focus = $('.studio').classList.toggle('focus');
    event.currentTarget.setAttribute('aria-pressed', String(focus));
    if (focus) { setAssistance(false); setToolExtras(false); setViewControls(false); }
    $('#toggle-inspector').disabled = focus;
  };
  let opacityBefore;
  $('#layer-opacity').oninput = (event) => {
    opacityBefore ??= activeLayer().opacity;
    activeLayer().opacity = Number(event.target.value) / 100;
    $('#layer-opacity-output').value = event.target.value + '%';
    renderer.render();
  };
  $('#layer-opacity').onchange = () => {
    const layer = activeLayer();
    const previous = opacityBefore;
    opacityBefore = undefined;
    if (previous !== undefined) editLayer(layer, 'opacity', layer.opacity, previous);
    else changed();
  };
  $('#history-open').onclick = historyDialog;
  $('#undo').onclick = () => undoRedo('undo');
  $('#redo').onclick = () => undoRedo('redo');
  $('#gallery').onclick = openGallery;
  $('#rename').onclick = () => renameDialog();
  $('#export').onclick = exportDialog;
  $('#settings').onclick = settingsDialog;
  $('#help').onclick = helpDialog;
  $('#close-dialog').onclick = () => dialog.close();
  $('#add-layer').onclick = newLayerMenu;
  $('#layer-more').onclick = layerMenu;
  $('#organize-layers').onclick = layerGroups.organize;
  $('#import-image').onclick = () => openImageFile('reference');
  const reference = $('#floating-reference');
  const referenceImage = $('#reference-preview');
  $('#open-reference').onclick = () => $('#reference-file').click();
  $('#reference-close').onclick = () => {
    reference.hidden = true;
    referenceImage.width = referenceImage.height = 1;
    $('#open-reference').focus();
  };
  $('#reference-side').onclick = () => { reference.dataset.side = reference.dataset.side === 'start' ? 'end' : 'start'; };
  $('#reference-size').oninput = (event) => reference.style.setProperty('--reference-size', event.target.value + '%');
  $('#reference-opacity').oninput = (event) => { referenceImage.style.opacity = event.target.valueAsNumber / 100; };
  $('#reference-file').onchange = (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    work(async () => {
      if (file.size > 25 * 1024 * 1024) throw new Error('A imagem excede o limite de 25 MB.');
      await loadImage(file, (image) => {
        const scale = Math.min(640 / Math.max(image.width, image.height), 1);
        referenceImage.width = Math.max(1, Math.round(image.width * scale));
        referenceImage.height = Math.max(1, Math.round(image.height * scale));
        referenceImage.getContext('2d').drawImage(image, 0, 0, referenceImage.width, referenceImage.height);
      });
      $('#reference-name').textContent = file.name.replace(/\.[^.]+$/, '') || 'Referência';
      reference.hidden = false;
      announce('Referência flutuante aberta.');
    });
  };
  $('#image-file').onchange = (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    const { intent, layer, project: owner } = imageRequest;
    imageRequest = { intent: 'layer' };
    if (!file || (owner && owner !== project) ||
      (!layer && intent !== 'project' && project.layers.length >= MAX_LAYERS)) return;
    work(async () => {
      if (layer && (!project.layers.includes(layer) || layerLocked(project, layer))) return;
      const name = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 80) || 'Imagem';
      const asset = await prepareImage(file);
      const previousSize = layer && await loadImage(layer.imagePlacement.source, (image) => ({
        width: image.naturalWidth, height: image.naturalHeight
      }));
      imageDialog({ name: layer?.name ?? name, ...asset, intent, layer, previousSize });
    });
  };
  $('#backup-file').onchange = (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    switchProject(async () => {
      if (file.size > 150 * 1024 * 1024) throw new Error('O backup excede o limite de 150 MB.');
      let record;
      try { record = JSON.parse(await file.text()); }
      catch { throw new Error('O arquivo não é um backup Lustero válido.'); }
      return restoreProject(record, true);
    });
  };
  $('#zoom-out').onclick = () => zoomBy(.8, viewCenter());
  $('#zoom-in').onclick = () => zoomBy(1.25, viewCenter());
  $('#fit').onclick = resetView;
  $('#rotate').onclick = () => zoomBy(1, viewCenter(), viewCenter(), Math.PI / 12);
  stage.addEventListener('pointerdown', startPointer);
  stage.addEventListener('pointermove', movePointer);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, endPointer);
  stage.addEventListener('wheel', (event) => {
    if (!project || pointers.size) return;
    event.preventDefault();
    zoomBy(Math.exp(-clamp(event.deltaY, -150, 150) * .005), clientPoint(event));
  }, { passive: false });
  new ResizeObserver(updateView).observe(stage);
  addEventListener('pagehide', () => { flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}

let spaceHeld = false;
window.addEventListener('keydown', (event) => {
  if (!project || dialog.open || !$('#splash').hidden || event.target.matches('input, textarea, select, [contenteditable]')) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (!$(event.shiftKey ? '#redo' : '#undo').disabled) undoRedo(event.shiftKey ? 'redo' : 'undo');
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    if (!$('#redo').disabled) undoRedo('redo');
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    selectTool('selecao');
    drawingTools.selectAll();
  } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.code === 'Space' && !event.target.closest('button')) { spaceHeld = true; event.preventDefault(); }
    const tool = Object.entries(paintTools).find(([, value]) => value.key === event.key.toLowerCase());
    if (event.key.toLowerCase() === 'x') colorPanel.swap();
    else if (event.key === 'Escape' && drawingTools.draft()) drawingTools.cancel();
    else if (tool) selectTool(tool[0]);
  }
});
window.addEventListener('keyup', (event) => { if (event.code === 'Space') spaceHeld = false; });
window.addEventListener('blur', () => {
  spaceHeld = false;
  document.documentElement.removeAttribute('data-stroking');
});
window.addEventListener('resize', () => drawIcons(document));

async function start() {
  const studio = $('.studio');
  const masthead = $('.masthead');
  studio.inert = masthead.inert = true;
  connect();
  try {
    database = await openDatabase();
    const id = readPreference('lastProject', null);
    if (id) {
      const record = await databaseRequest(database, 'readonly', (store) => store.get(id));
      if (record) useProject(await restoreProject(record));
    }
  } catch (error) {
    console.error(error);
    announce('Não foi possível abrir o último desenho. Verifique a Galeria e seus backups.');
  }
  if (!project) {
    const portrait = matchMedia('(max-width: 520px) and (orientation: portrait)').matches;
    useProject(portrait ? createProject('Sem título', 960, 1280) : createProject());
  }
  studio.inert = masthead.inert = false;
  showIntro();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
      const inform = () => announce('Atualização disponível. Reabra o estúdio após o salvamento.');
      if (registration.waiting) inform();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) inform();
        });
      });
    }).catch((error) => console.error('Cache offline indisponível', error));
  }
}

start();
