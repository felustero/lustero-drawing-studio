import { brushes, clamp, createProject, History, layerFor, makeCanvas, MAX_LAYERS, MAX_SIDE, PAPER, Renderer, Trail } from './engine.js';
import { canvasBlob, databaseRequest, download, exportBackup, loadImage, openDatabase, projectRecord, readPreference, restoreProject, saveProject, writePreference } from './projects.js';
import { drawIcons } from './icons.js';

const $ = (selector, root = document) => root.querySelector(selector);
const stage = $('#stage');
const dialog = $('#dialog');
const content = $('#dialog-content');
const inspector = $('#inspector');
const narrow = matchMedia('(max-width: 850px)');
const renderer = new Renderer($('#artwork'));
const preview = $('#brush-preview').getContext('2d');
const sampleCanvas = makeCanvas(preview.canvas.width, preview.canvas.height);
const sampleContext = sampleCanvas.getContext('2d');
const defaultPreferences = { theme: 'claro', color: '#121014', smoothing: 35, tool: 'caneta', brushValues: {}, rotate: true, precision: false, velocity: false, intro: true };
const preferences = { ...defaultPreferences, ...readPreference('editor', {}) };
const palette = [
  ['Preto noturno', '#121014'], ['Púrpura Lustero', '#8d267a'], ['Marfim vintage', '#f5e4c6'],
  ['Rosa antigo', '#be757a'], ['Verde sálvia', '#71816a'], ['Cinza ardósia', '#646075']
];
const pointers = new Map();
const view = { x: 0, y: 0, zoom: 1, angle: 0, scale: 1 };
const viewCenter = () => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 - 19 });
let database;
let project;
let history;
let interaction;
let renderFrame = 0;
let saveTimer;
let noticeTimer;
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
  $('#save-status').textContent = message;
}

function savePreferences() {
  writePreference('editor', preferences);
}

function setTheme() {
  document.documentElement.dataset.theme = preferences.theme;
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
  revision = savedRevision = 0;
  history = new History();
  writePreference('lastProject', project.id);
  renderer.setProject(project);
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
  const input = brushes[preferences.tool];
  return input.size ? { ...input, ...preferences.brushValues[preferences.tool] } : null;
}

function renderBrush() {
  const tool = brushes[preferences.tool];
  const options = brushOptions();
  for (const element of $('#tools').children) {
    element.setAttribute('aria-pressed', String(element.dataset.tool === preferences.tool));
  }
  stage.dataset.tool = preferences.tool;
  $('#brush-label').textContent = tool.label;
  $('#size').value = options?.size ?? 1;
  $('#opacity').value = options?.opacity ?? 100;
  $('#smoothing').value = preferences.smoothing;
  for (const control of ['size', 'opacity', 'smoothing']) $('#' + control).disabled = !options;
  $('#size-output').value = options ? options.size + ' px' : '—';
  $('#opacity-output').value = options ? options.opacity + '%' : '—';
  $('#smoothing-output').value = preferences.smoothing + '%';
  preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);
  if (!options) return;
  sampleContext.clearRect(0, 0, sampleCanvas.width, sampleCanvas.height);
  const settings = { color: options.erase ? '#8e7d8b' : preferences.color, scale: 1, size: clamp(options.size * 1.17, 3, 58), smoothing: preferences.smoothing };
  const sampleBrush = { ...options, velocity: Boolean(options.velocity || preferences.velocity) && !options.erase };
  const trail = new Trail(sampleContext, { x: 19, y: 53, time: 0 }, settings, sampleBrush);
  for (let x = 24; x <= 421; x += 3) {
    const y = 50 + 16 * Math.sin((x - 17) / 60) + 5 * Math.sin(x / 33);
    trail.move({ x, y, time: x / 2 }, x === 420);
  }
  preview.globalAlpha = options.opacity / 100;
  preview.drawImage(sampleCanvas, 0, 0);
  preview.globalAlpha = 1;
}

function selectTool(key) {
  preferences.tool = key;
  savePreferences();
  renderBrush();
}

function chooseColor(color) {
  preferences.color = color;
  $('#color').value = color;
  for (const swatch of $('#palette').children) {
    swatch.setAttribute('aria-pressed', String(swatch.dataset.color === color));
  }
  savePreferences();
  renderBrush();
}

function setInspector(open) {
  inspector.hidden = !open;
  $('.studio').classList.toggle('inspector-hidden', !open);
  $('#toggle-inspector').setAttribute('aria-expanded', String(open));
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
  for (const layer of [...project.layers].reverse()) {
    const row = document.createElement('div');
    const selected = project.activeId === layer.id;
    row.className = 'layer' + (selected ? ' active' : '');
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
    if (layer.locked) select.append(icon('lock'));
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
  project.activeId = id;
  renderLayers();
  changed();
}

function historyControls() {
  $('#undo').disabled = !history.undoStack.length;
  $('#redo').disabled = !history.redoStack.length;
}

function edited() {
  renderer.render();
  renderLayers();
  historyControls();
  changed();
}

function undoRedo(action) {
  if (busy || renderer.stroke) return;
  history[action]();
  edited();
}

function editLayer(layer, key, value, previous = layer[key]) {
  if (value === previous) return;
  layer[key] = value;
  history.push({ bytes: 0, undo: () => { layer[key] = previous; }, redo: () => { layer[key] = value; } });
  edited();
}

function changeLayerList(layers, activeId, bitmapCount = 0) {
  const before = project.layers;
  const previousId = project.activeId;
  const replace = (list, id) => Object.assign(project, { layers: list, activeId: id });
  replace(layers, activeId);
  history.push({
    bytes: bitmapCount * project.width * project.height * 4,
    undo: () => replace(before, previousId),
    redo: () => replace(layers, activeId)
  });
  edited();
}

function insertLayer(layer) {
  const index = project.layers.indexOf(activeLayer()) + 1;
  const layers = [...project.layers];
  layers.splice(index, 0, layer);
  changeLayerList(layers, layer.id, 1);
}

function addLayer() {
  if (busy || project.layers.length >= MAX_LAYERS) return;
  let index = 1;
  while (project.layers.some((layer) => layer.name === `Camada ${index}`)) index++;
  insertLayer(layerFor(project, `Camada ${index}`));
}

function updateView() {
  if (!project || !stage.clientWidth || !stage.clientHeight) return;
  const horizontal = stage.clientWidth > 420 ? 72 : 24;
  const vertical = stage.clientHeight > 320 ? 92 : 64;
  const fitted = Math.min(Math.max(1, stage.clientWidth - horizontal) / project.width,
    Math.max(1, stage.clientHeight - vertical) / project.height);
  view.scale = fitted * view.zoom;
  const paper = $('#paper');
  paper.style.width = project.width * view.scale + 'px';
  paper.style.top = viewCenter().y + 'px';
  paper.style.transform = `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) rotate(${view.angle}rad)`;
  $('#zoom-label').textContent = Math.round(view.scale * 100) + '%';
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
  return { x: event.clientX - rect.x, y: event.clientY - rect.y, time: event.timeStamp, type: event.pointerType };
}

function canvasPoint(point) {
  const offset = preferences.precision && point.type === 'touch' ? 27 : 0;
  const center = viewCenter();
  const x = (point.x - center.x - view.x) / view.scale;
  const y = (point.y - offset - center.y - view.y) / view.scale;
  const sin = Math.sin(view.angle);
  const cos = Math.cos(view.angle);
  return { x: project.width / 2 + x * cos + y * sin, y: project.height / 2 - x * sin + y * cos, time: point.time };
}

function inPaper(point) {
  return point.x >= 0 && point.y >= 0 && point.x < project.width && point.y < project.height;
}

function drawFrame() {
  renderFrame = 0;
  if (renderer.stroke) renderer.render(renderer.stroke.trail.takeDamage());
}

function cursorAt(point) {
  const cursor = $('#cursor');
  cursor.hidden = !preferences.precision || point.type !== 'touch';
  cursor.style.left = point.x + 'px';
  cursor.style.top = (point.y - 27) + 'px';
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
  if (busy || !project || event.target.closest('button') || (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1)) return;
  if (pointers.size && event.pointerType !== 'touch') return;
  const client = clientPoint(event);
  pointers.set(event.pointerId, client);
  stage.setPointerCapture(event.pointerId);
  if (pointers.size > 1) {
    renderer.finish(null, history);
    $('#cursor').hidden = true;
    interaction = { type: 'pinch', last: gesture() };
    stage.dataset.panning = '';
    return;
  }
  if (preferences.tool === 'mao' || event.button === 1 || spaceHeld) {
    interaction = { type: 'pan', last: client };
    stage.dataset.panning = '';
    return;
  }
  const point = canvasPoint(client);
  if (!inPaper(point)) return;
  if (preferences.tool === 'cor') {
    const pixel = renderer.ctx.getImageData(Math.floor(point.x), Math.floor(point.y), 1, 1).data;
    const rgb = [255, 249, 239].map((background, index) => (
      Math.round(pixel[index] * pixel[3] / 255 + background * (1 - pixel[3] / 255)).toString(16).padStart(2, '0')
    ));
    chooseColor('#' + rgb.join(''));
    return;
  }
  const layer = activeLayer();
  if (layer.locked || !layer.visible || layer.opacity === 0) {
    announce(layer.locked ? 'A camada está bloqueada.' : 'A camada está oculta ou sem opacidade.');
    return;
  }
  const options = brushOptions();
  renderer.start(layer, point, { ...options, scale: view.scale, color: preferences.color, smoothing: preferences.smoothing },
    { ...options, velocity: Boolean(options.velocity || preferences.velocity) && !options.erase });
  cursorAt(client);
  interaction = { type: 'drawing', id: event.pointerId };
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
    const delta = next.angle - last.angle;
    const angle = preferences.rotate ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
    zoomBy(next.distance / last.distance, last.center, next.center, angle);
    interaction.last = next;
  } else if (interaction.type === 'pan') {
    view.x += client.x - interaction.last.x;
    view.y += client.y - interaction.last.y;
    interaction.last = client;
    updateView();
  } else if (interaction.type === 'drawing' && interaction.id === event.pointerId) {
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) renderer.stroke.trail.move(canvasPoint(clientPoint(sample)));
    cursorAt(client);
    if (!renderFrame) renderFrame = requestAnimationFrame(drawFrame);
  }
}

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (interaction?.type === 'drawing' && interaction.id === event.pointerId) {
    const point = event.type === 'pointerup' ? canvasPoint(clientPoint(event)) : null;
    if (renderer.finish(point, history)) {
      historyControls();
      renderLayers();
      changed();
    }
    $('#cursor').hidden = true;
    interaction = null;
  }
  if (interaction?.type === 'pinch' && pointers.size >= 2) interaction.last = gesture();
  if (!pointers.size) {
    interaction = null;
    delete stage.dataset.panning;
  }
}

function openDialog(title, ...children) {
  $('#dialog-title').textContent = title;
  content.replaceChildren(...children);
  drawIcons(content);
  if (!dialog.open) dialog.showModal();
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

function layerMenu() {
  const layer = activeLayer();
  const index = project.layers.indexOf(layer);
  const duplicate = button('Duplicar', () => {
    const copy = layerFor(project, (layer.name.slice(0, 72) + ' (cópia)'), {
      visible: layer.visible, opacity: layer.opacity
    });
    copy.ctx.drawImage(layer.canvas, 0, 0);
    insertLayer(copy);
    dialog.close();
  }, 'outlined');
  duplicate.disabled = project.layers.length >= MAX_LAYERS;

  function move(offset) {
    const layers = [...project.layers];
    [layers[index], layers[index + offset]] = [layers[index + offset], layers[index]];
    changeLayerList(layers, layer.id);
    layerMenu();
  }

  const raise = button('Subir', () => move(1), 'outlined');
  raise.disabled = index === project.layers.length - 1;
  const lower = button('Descer', () => move(-1), 'outlined');
  lower.disabled = index === 0;
  const remove = button('Excluir camada', () => {
    openDialog('Excluir camada?', paragraph(layer.name), actions(button('Excluir', () => {
      const layers = project.layers.filter((candidate) => layer !== candidate);
      changeLayerList(layers, layers[Math.max(0, index - 1)].id, 1);
      dialog.close();
    }, 'primary'), button('Cancelar', layerMenu)));
  }, 'outlined');
  remove.disabled = project.layers.length === 1;
  openDialog(layer.name, actions(button('Renomear', () => renameDialog(layer), 'outlined'), duplicate,
    button(layer.locked ? 'Desbloquear' : 'Bloquear', () => {
      editLayer(layer, 'locked', !layer.locked);
      dialog.close();
    }, 'outlined'), raise, lower, remove));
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
  const width = dimension(1280);
  const height = dimension(960);
  openDialog('Novo desenho', formWith('Criar desenho', () =>
    switchProject(() => createProject(name.value.trim() || 'Sem título', +width.value, +height.value)),
  labelWith('Nome', name), labelWith('Largura (px)', width), labelWith('Altura (px)', height)));
}

function openGallery() {
  return work(async () => {
    if (database) await flush();
    const toolbar = actions(button('Novo desenho', newProjectDialog, 'primary', 'plus'),
      button('Restaurar backup', () => $('#backup-file').click(), 'outlined'));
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
    records.sort((first, second) => second.updated - first.updated);
    for (const record of records) {
      const current = record.id === project.id;
      const element = button(record.name, () => current ? dialog.close() :
        switchProject(async () => restoreProject(await databaseRequest(database, 'readonly', (store) => store.get(record.id)))), 'outlined');
      element.append(Object.assign(document.createElement('small'), {
        textContent: current ? 'Aberto' : `${record.width} × ${record.height}`
      }));
      rows.append(element);
    }
    if (!rows.childElementCount) rows.append(paragraph('Nenhum desenho salvo.'));
    openDialog('Galeria', toolbar, rows);
  });
}

function exportDialog() {
  const exportPng = (opaque) => work(async () => {
    const canvas = makeCanvas(project.width, project.height);
    const context = canvas.getContext('2d');
    if (opaque) { context.fillStyle = PAPER; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(renderer.canvas, 0, 0);
    download(await canvasBlob(canvas), filename('png'));
    canvas.width = canvas.height = 1;
    dialog.close();
  });
  openDialog('Exportar desenho', actions(button('PNG transparente', () => exportPng(false), 'primary'),
    button('PNG com papel', () => exportPng(true), 'outlined'),
    button('Backup editável', () => work(async () => {
      download(await exportBackup(project), filename('lustero'));
      dialog.close();
    }), 'outlined')), paragraph('O backup editável preserva as camadas e pode ser restaurado pela Galeria.'));
}

function settingsDialog() {
  const fields = document.createElement('fieldset');
  fields.append(Object.assign(document.createElement('legend'), { textContent: 'Desenho e navegação' }));
  const settings = [['rotate', 'Rotação com dois dedos'], ['precision', 'Cursor 27 px acima do dedo'],
    ['velocity', 'Variar espessura com a velocidade'], ['intro', 'Exibir vinheta na abertura']];
  for (const [key, label] of settings) {
    const checkbox = field('checkbox', { checked: preferences[key] });
    checkbox.addEventListener('change', () => { preferences[key] = checkbox.checked; savePreferences(); renderBrush(); });
    fields.append(labelWith(label, checkbox, true));
  }
  const theme = document.createElement('select');
  for (const name of ['claro', 'escuro']) theme.append(new Option(name === 'claro' ? 'Claro' : 'Escuro', name));
  theme.value = preferences.theme;
  theme.addEventListener('change', () => { preferences.theme = theme.value; savePreferences(); setTheme(); });
  const themeLabel = labelWith('Tema', theme);
  themeLabel.className = 'range';
  openDialog('Configurações', themeLabel, fields, button('Sobre o estúdio', aboutDialog, 'outlined'));
}

function aboutDialog() {
  const logo = Object.assign(document.createElement('img'), {
    src: './assets/logo-oficial.webp', alt: 'Lustero Entertainment', className: 'about-logo', width: 160, height: 160
  });
  openDialog('Sobre o estúdio', logo, paragraph('Lustero Drawing Studio · 0.1.0'),
    paragraph('Estúdio de desenho manual da Lustero Entertainment. Seus projetos ficam neste dispositivo.'));
}

function helpDialog() {
  openDialog('Como usar', paragraph('Arraste um dedo para desenhar. Use dois dedos para mover, ampliar ou girar. Toque na porcentagem de zoom para reenquadrar.'),
    paragraph('No computador, use a roda para ampliar e segure Espaço para arrastar o papel.'),
    paragraph('No iPhone, abra no Safari. Toque em Compartilhar e em Adicionar à Tela de Início. Ative Abrir como App da Web se a opção aparecer e toque em Adicionar.'),
    paragraph('O Safari pode apagar dados locais. Guarde backups editáveis no app Arquivos.'));
}

function showIntro() {
  if (!preferences.intro || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const splash = $('#splash');
  const video = $('#intro');
  const regions = [$('.masthead'), $('.studio')];
  const timeout = setTimeout(close, 4900);
  function close() {
    clearTimeout(timeout);
    video.pause();
    splash.hidden = true;
    for (const region of regions) region.inert = false;
    if (document.activeElement === document.body) $('#gallery').focus({ preventScroll: true });
  }
  splash.hidden = false;
  for (const region of regions) region.inert = true;
  video.addEventListener('ended', close, { once: true });
  splash.onkeydown = (event) => { if (event.key === 'Escape') close(); };
  $('#skip-intro').focus();
  $('#skip-intro').addEventListener('click', close, { once: true });
  video.play().catch(() => {});
}

function connect() {
  const toolList = $('#tools');
  for (const [key, tool] of Object.entries(brushes)) {
    const element = button(tool.label, () => selectTool(key), 'tool-button', tool.icon);
    element.title = `${tool.label} (${tool.key.toUpperCase()})`;
    element.dataset.tool = key;
    toolList.append(element);
  }
  for (const [name, color] of palette) {
    const element = square(name, null, () => chooseColor(color));
    element.className = 'swatch';
    element.append(document.createElement('span'));
    element.dataset.color = color;
    element.style.setProperty('--swatch', color);
    $('#palette').append(element);
  }
  drawIcons(document);
  chooseColor(preferences.color);
  setTheme();
  setInspector(!narrow.matches);
  narrow.addEventListener('change', (event) => setInspector(!event.matches));
  $('#toggle-inspector').onclick = () => setInspector(inspector.hidden);
  $('#color').oninput = (event) => chooseColor(event.target.value);
  for (const control of ['size', 'opacity', 'smoothing']) {
    $('#' + control).oninput = (event) => {
      const value = Number(event.target.value);
      if (control === 'smoothing') preferences.smoothing = value;
      else {
        preferences.brushValues[preferences.tool] ??= {};
        preferences.brushValues[preferences.tool][control] = value;
      }
      savePreferences();
      renderBrush();
    };
  }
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
  $('#undo').onclick = () => undoRedo('undo');
  $('#redo').onclick = () => undoRedo('redo');
  $('#gallery').onclick = openGallery;
  $('#rename').onclick = () => renameDialog();
  $('#export').onclick = exportDialog;
  $('#settings').onclick = settingsDialog;
  $('#help').onclick = helpDialog;
  $('#close-dialog').onclick = () => dialog.close();
  $('#add-layer').onclick = addLayer;
  $('#layer-more').onclick = layerMenu;
  $('#import-image').onclick = () => $('#image-file').click();
  $('#image-file').onchange = (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file || project.layers.length >= MAX_LAYERS) return;
    work(async () => {
      if (file.size > 25 * 1024 * 1024) throw new Error('A imagem excede o limite de 25 MB.');
      const name = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 80) || 'Referência';
      const layer = layerFor(project, name, { locked: true, opacity: .55 });
      await loadImage(file, (image) => {
        const scale = Math.min(project.width / image.width, project.height / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        layer.ctx.drawImage(image, (project.width - width) / 2, (project.height - height) / 2, width, height);
      });
      const index = project.layers.indexOf(activeLayer());
      const layers = [...project.layers];
      layers.splice(index, 0, layer);
      changeLayerList(layers, project.activeId, 1);
      announce('Referência adicionada abaixo da camada ativa.');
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
  } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.code === 'Space' && !event.target.closest('button')) { spaceHeld = true; event.preventDefault(); }
    const tool = Object.entries(brushes).find(([, value]) => value.key === event.key.toLowerCase());
    if (tool) selectTool(tool[0]);
  }
});
window.addEventListener('keyup', (event) => { if (event.code === 'Space') spaceHeld = false; });
window.addEventListener('blur', () => { spaceHeld = false; });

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
  if (!project) useProject(createProject());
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
