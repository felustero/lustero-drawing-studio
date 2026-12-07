import { drawIcon } from './icons.js';
import { collectionCategories, describeBrush, legacyReferencePresets, referenceColor, referencePresets } from './brush-collection.js';
import { cleanBrush, connectExchange, studioFields } from './brush-exchange.js';
import { materialNames } from './materials.js';
import { maskFromPng } from './masks.js';
import { brushFields, paintTools, presets, tipNames } from './brushes.js';
import { rgba } from './colors.js';
import { clamp, finishInk, makeCanvas, Trail } from './engine.js';
import { canvasBlob, download } from './projects.js';
import { strokeAssist } from './smart-stroke.js';
import { inkDefaults, inkFields, inkProfiles } from './dynamic-ink.js';

const categories = ['Esboço', 'Contorno', 'Pintura', 'Acabamento', ...collectionCategories, 'Favoritos', 'Recentes', 'Personalizados'];

export function trace(ctx, options, color, secondary = '#f5e4c6') {
  const { width, height } = ctx.canvas;
  const drip = options.material === 'spray-drip';
  const ribbonFire = options.renderVersion === 2 && options.material?.startsWith('fire-');
  const diameter = clamp(options.size * (height / 93), 2.5, height * (drip ? .43 : ribbonFire ? .35 : .63));
  const baseline = drip ? .40 : ribbonFire ? .68 : .54;
  const ink = makeCanvas(width, height);
  const start = { x: width * .079, y: height * baseline, time: 0 };
  if (options.smudge || options.erase) {
    ctx.fillStyle = '#8d267a';
    ctx.fillRect(width * .04, height * .21, width * (options.smudge ? .37 : .91), height * .59);
    ctx.fillStyle = '#e4ae6e';
    ctx.fillRect(width * .04, height * .21, width * (options.smudge ? .15 : .43), height * .59);
  }
  const trail = new Trail(ink.getContext('2d'), start, {
    color: color.slice(0, 7), secondary, size: diameter, smoothing: options.smoothing, adaptive: options.adaptive, scale: 1, source: ctx.canvas
  }, options);
  const steps = 108;
  let time = 0;
  for (let index = 1; index <= steps; index++) {
    const t = index / steps;
    time += .65 + 5 * Math.sin(t * Math.PI) ** 2;
    const point = { x: width * (.079 + t * .84), y: height * (baseline + .15 * Math.sin(2 * Math.PI * t) - .12 * Math.sin(4 * Math.PI * t)), time };
    if (index === steps) finishInk(ink.getContext('2d'), [[trail, point]]);
    else trail.move(point);
  }
  ctx.save();
  ctx.globalAlpha = options.opacity / 100 * (options.erase || options.smudge ? 1 : rgba(color)[3] / 255);
  ctx.globalCompositeOperation = options.erase ? 'destination-out' : 'source-over';
  ctx.drawImage(ink, 0, 0);
  ctx.restore();
}

export function createBrushSheet(collection = presets) {
  const brushes = Object.values(collection);
  const columns = brushes.length > 42 ? 3 : 2;
  const step = columns === 3 ? 483 : 643;
  const width = columns * step + 90;
  const height = 166 + Math.ceil(brushes.length / columns) * 126;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5e4c6';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#121014';
  ctx.font = '47px Georgia';
  ctx.fillText('Lustero Drawing Studio', 50, 75);
  ctx.font = '21px system-ui';
  ctx.fillText(`Brush & Pattern Studio · ${brushes.length} amostras do motor de pintura`, 53, 114);
  const swatch = makeCanvas(step - 88, 82);
  const sc = swatch.getContext('2d');
  brushes.forEach((brush, index) => {
    const x = 46 + index % columns * step;
    const y = 145 + Math.floor(index / columns) * 126;
    ctx.fillStyle = '#fff9ef';
    ctx.fillRect(x, y, step - 16, 114);
    ctx.fillStyle = '#121014';
    ctx.font = '600 17px system-ui';
    ctx.fillText(brush.label, x + 15, y + 24, step - 165);
    ctx.fillStyle = '#663254';
    ctx.font = '13px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(brush.category, x + step - 30, y + 23, 135);
    ctx.textAlign = 'left';
    sc.clearRect(0, 0, swatch.width, swatch.height);
    trace(sc, brush, referenceColor(brush));
    ctx.drawImage(swatch, x + 32, y + 29);
  });
  return canvas;
}

export function createReferenceSheet() { return createBrushSheet(referencePresets); }

export function createMaterialComparison() {
  const rows = Object.entries(referencePresets).filter(([id]) => legacyReferencePresets[id + '-legacy']);
  const sheet = makeCanvas(1240, 148 + rows.length * 114);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#f5e4c6';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#32192f';
  ctx.font = '44px Georgia';
  ctx.fillText('Lustero Drawing Studio', 42, 63);
  ctx.font = '18px system-ui';
  ctx.fillText('Pincéis especiais · comparação pelo motor de pintura', 42, 99);
  ctx.font = '600 16px system-ui';
  ctx.fillText('Legacy · 0.3.0', 45, 130);
  ctx.fillText('Revisão · 0.4.0', 632, 130);
  const tile = makeCanvas(546, 78);
  const sample = tile.getContext('2d');
  rows.forEach(([id, newBrush], index) => {
    const y = 145 + index * 114;
    [legacyReferencePresets[id + '-legacy'], newBrush].forEach((brush, side) => {
      const x = 38 + 588 * side;
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(x, y, 563, 104);
      ctx.font = '600 15px system-ui';
      ctx.fillStyle = '#492142';
      ctx.fillText(newBrush.label, x + 12, y + 20);
      sample.clearRect(0, 0, tile.width, tile.height);
      trace(sample, brush, referenceColor(newBrush));
      ctx.drawImage(tile, x + 8, y + 25);
    });
  });
  return sheet;
}

function stampPad(options, color, secondary) {
  const canvas = makeCanvas(570, 184);
  const hold = makeCanvas(canvas.width, canvas.height);
  const ink = makeCanvas(canvas.width, canvas.height);
  const ctx = canvas.getContext('2d');
  const committed = hold.getContext('2d');
  const brushCtx = ink.getContext('2d');
  canvas.className = 'brush-pad';
  canvas.setAttribute('aria-label', 'Mesa de teste do pincel');
  let pointer;
  let trail;
  let brush;
  function show() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(hold, 0, 0);
    if (!brush) return;
    ctx.globalAlpha = brush.opacity / 100;
    ctx.globalCompositeOperation = brush.erase ? 'destination-out' : 'source-over';
    ctx.drawImage(ink, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.x) * canvas.width / rect.width,
      y: (event.clientY - rect.y) * canvas.height / rect.height, time: event.timeStamp,
      pressure: event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : undefined };
  }
  function clean() {
    committed.clearRect(0, 0, hold.width, hold.height);
    if (options().erase || options().smudge) {
      committed.fillStyle = '#8d267a';
      committed.fillRect(10, 12, 220, 158);
      committed.fillStyle = '#b78163';
      committed.fillRect(230, 12, 220, 158);
    }
    show();
  }
  canvas.onpointerdown = (event) => {
    if (pointer !== undefined || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    brush = options();
    brushCtx.clearRect(0, 0, ink.width, ink.height);
    trail = new Trail(brushCtx, point(event), { color: color.slice(0, 7), secondary, source: hold, scale: 1,
      size: brush.size, smoothing: brush.smoothing }, brush);
    show();
  };
  canvas.onpointermove = (event) => {
    if (event.pointerId !== pointer) return;
    const events = event.getCoalescedEvents?.();
    for (const sample of events?.length ? events : [event]) trail.move(point(sample));
    show();
  };
  function finish(event) {
    if (event.pointerId !== pointer) return;
    if (event.type === 'pointerup') {
      finishInk(brushCtx, [[trail, point(event)]]);
      committed.globalAlpha = brush.opacity / 100;
      committed.globalCompositeOperation = brush.erase ? 'destination-out' : 'source-over';
      committed.drawImage(ink, 0, 0);
      committed.globalAlpha = 1;
      committed.globalCompositeOperation = 'source-over';
    }
    pointer = trail = brush = undefined;
    show();
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = finish;
  clean();
  return { canvas, clean };
}

export function connectBrushes({ $, preferences, save, button, icon, labelWith, formWith, field, open, close, notify, changedTool, actions }) {
  const catalog = () => ({ ...presets, ...preferences.customBrushes });
  const list = $('#brush-list');
  const category = $('#brush-category');
  const search = $('#brush-search');
  const preview = $('#brush-preview').getContext('2d');
  const thumbs = new Map();
  const thumbnailObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      const job = target.paintThumbnail;
      if (job) { job(); delete target.paintThumbnail; }
      thumbnailObserver.unobserve(target);
    }
  }, { rootMargin: '100px' });
  let activeCategory = 'Contorno';

  function brush() {
    const tool = paintTools[preferences.tool];
    if (!tool?.initial) return null;
    const id = preferences.toolBrushes[preferences.tool] || tool.initial;
    const exists = preferences.customBrushes[id] ?? presets[id];
    const base = exists || presets[tool.initial];
    return { ...base, ...preferences.brushValues[id], id: exists ? id : tool.initial };
  }

  function select(id) {
    const definition = catalog()[id];
    if (!definition) return;
    const tool = definition.erase ? 'borracha' : ({ Esboço: 'esboco', Contorno: 'caneta', 'Contornos decorativos': 'caneta' })[definition.category] ?? 'tinta';
    preferences.tool = tool;
    preferences.toolBrushes[tool] = id;
    remember(id);
    changedTool();
    save();
    render();
  }

  function remember(id) {
    if (!id || !catalog()[id]) return;
    preferences.recentBrushes = [id, ...preferences.recentBrushes.filter((entry) => entry !== id)].slice(0, 18);
    if (!catalog()[id].erase) preferences.lastPaintBrush = id;
    save();
  }

  function togglePaint() {
    if (brush()?.erase || !brush()) select(preferences.lastPaintBrush || 'tecnica');
    else {
      const last = brush().id;
      remember(last);
      select(preferences.toolBrushes.borracha || 'dura');
    }
  }

  function paintThumbnail(canvas, preset, id) {
    const data = JSON.stringify(preset);
    const cached = thumbs.get(id);
    if (cached?.data === data) {
      canvas.getContext('2d').drawImage(cached.image, 0, 0);
      return;
    }
    const image = makeCanvas(canvas.width, canvas.height);
    trace(image.getContext('2d'), preset, referenceColor(preset));
    canvas.getContext('2d').drawImage(image, 0, 0);
    thumbs.set(id, { data, image });
  }

  function library() {
    const selected = brush()?.id;
    const previousId = document.activeElement?.dataset?.brush;
    const fold = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const term = fold(search.value.trim());
    thumbnailObserver.disconnect();
    list.replaceChildren();
    const entries = Object.entries(catalog());
    if (!term && activeCategory === 'Recentes') entries.sort(([a], [b]) =>
      preferences.recentBrushes.indexOf(a) - preferences.recentBrushes.indexOf(b));
    for (const [id, definition] of entries) {
      if (term) {
        if (!fold(definition.label + ' ' + definition.category).includes(term)) continue;
      } else if (activeCategory === 'Favoritos' ? !preferences.favoriteBrushes.includes(id) :
          activeCategory === 'Recentes' ? !preferences.recentBrushes.includes(id) :
          activeCategory === 'Personalizados' ? !Object.hasOwn(preferences.customBrushes, id) : activeCategory !== definition.category) continue;
      const item = button(definition.label, () => select(id), 'brush-item');
      const sample = makeCanvas(172, 54);
      sample.setAttribute('aria-hidden', 'true');
      sample.paintThumbnail = () => paintThumbnail(sample, { ...definition, ...preferences.brushValues[id] }, id);
      thumbnailObserver.observe(sample);
      const summary = document.createElement('small');
      summary.textContent = describeBrush(definition);
      summary.className = 'brush-item-summary';
      item.title = summary.textContent;
      item.setAttribute('aria-label', definition.label);
      item.append(sample, summary);
      item.dataset.brush = id;
      item.setAttribute('aria-pressed', String(selected === id));
      list.append(item);
      if (id === previousId) item.focus({ preventScroll: true });
    }
    if (!list.children.length) {
      const note = document.createElement('p');
      note.className = 'empty-list';
      note.textContent = term ? 'Nenhum pincel encontrado.' : activeCategory === 'Favoritos' ? 'Favorite um pincel pela estrela.' : activeCategory === 'Recentes' ? 'Use um pincel para vê-lo aqui.' : 'Salve uma cópia em Editar pincel.';
      list.append(note);
    }
  }

  function render({ rebuild = true } = {}) {
    const current = brush();
    for (const element of document.querySelectorAll('.editor-dock [data-tool]')) {
      element.setAttribute('aria-pressed', String(element.dataset.tool === preferences.tool));
    }
    $('#stage').dataset.tool = preferences.tool;
    $('#more-tools').toggleAttribute('data-tool-active', Boolean($('#special-tools [aria-pressed="true"]')));
    $('#brush-label').textContent = current?.label ?? paintTools[preferences.tool].label;
    const values = { size: current?.size ?? 1, opacity: current?.opacity ?? 100,
      smoothing: current ? strokeAssist(preferences, current).smoothing : 35 };
    for (const [key, value] of Object.entries(values)) {
      $('#' + key).value = value;
      $('#' + key).disabled = !current;
      $('#' + key + '-output').value = current ? value + (key === 'size' ? ' px' : '%') : '—';
    }
    const toPaint = current?.erase || !current;
    $('#quick-brush span').textContent = toPaint ? 'Voltar ao pincel' : 'Ir para borracha';
    const quickIcon = $('#quick-brush i');
    quickIcon.dataset.icon = toPaint ? 'brush' : 'eraser';
    quickIcon.dataset.art = quickIcon.dataset.icon;
    drawIcon(quickIcon);
    $('#brush-description').textContent = current ? describeBrush(current) : 'Selecione um pincel para ver a amostra e os ajustes.';
    preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);
    if (current) trace(preview, { ...current, ...strokeAssist(preferences, current) }, preferences.color, preferences.secondary);
    $('#brush-favorite').disabled = $('#edit-brush').disabled = !current;
    $('#brush-favorite').setAttribute('aria-pressed', String(preferences.favoriteBrushes.includes(current?.id)));
    if (rebuild) library();
  }

  function importBrushes(items) {
    if (Object.keys(preferences.customBrushes).length + items.length > 48) {
      notify('A biblioteca aceita até 48 pincéis personalizados.');
      return false;
    }
    const ids = items.map(() => crypto.randomUUID());
    items.forEach((item, index) => { preferences.customBrushes[ids[index]] = item; });
    activeCategory = category.value = 'Personalizados';
    search.value = '';
    select(ids[0]);
    return true;
  }

  function editor({ showInk = false } = {}) {
    const current = brush();
    if (!current) return;
    const name = field('text', { value: current.label, maxLength: 48, required: true });
    const tip = document.createElement('select');
    for (const [id, title] of Object.entries(tipNames)) tip.append(new Option(title, id));
    tip.value = current.tip;
    const effect = document.createElement('select');
    effect.append(new Option('Ponta raster', ''), ...Object.entries(materialNames).map(([id, title]) => new Option(title, id)));
    if (current.pattern) effect.append(new Option('Padrão atual', 'pattern'));
    effect.value = current.material || (current.pattern ? 'pattern' : '');
    const previousTaper = (current.taper ?? 0) * 100;
    const fallback = { pigment: 100, particles: 50, lineWeight: 100, startTaper: previousTaper, endTaper: previousTaper };
    const fields = [...brushFields, ...studioFields, ['aspect', 'Proporção da ponta', .13, 2]].map(([key, label, min, max]) => ({
      key, label, input: field('number', { value: current[key] ?? fallback[key] ?? 0, min, max, step: key === 'aspect' ? '.01' : 'any', required: true })
    }));
    const booleans = [['follows', 'Orientar pela direção'], ['double', 'Contorno duplo'], ['natural', 'Usar pigmento do material']]
      .map(([key, name]) => ({ key, name, input: field('checkbox', { checked: current[key] ?? key === 'natural' }) }));
    const details = [['author', 'Autor', 80], ['description', 'Descrição', 300], ['license', 'Licença', 80]]
      .map(([key, label, maxLength]) => ({ key, label, input: field('text', { value: current[key] ?? '', maxLength }) }));
    const masks = Object.fromEntries(['customTip', 'altTip', 'paperTip'].filter((key) => current[key]).map((key) => [key, current[key]]));
    const own = Object.hasOwn(preferences.customBrushes, current.id);
    const profile = current.dynamicInk ?? inkDefaults;
    const inkEnabled = field('checkbox', { checked: !!current.dynamicInk });
    const inkMode = document.createElement('select');
    inkMode.setAttribute('aria-label', 'Origem da pressão');
    for (const [value, text] of [['virtual', 'Pressão virtual'], ['pen', 'Pressão da caneta'], ['mix', 'Pressão combinada']]) {
      inkMode.add(new Option(text, value));
    }
    inkMode.value = profile.mode;
    const inkCap = document.createElement('select');
    inkCap.setAttribute('aria-label', 'Extremidades');
    inkCap.append(new Option('Arredondadas', 'round'), new Option('Pontiagudas', 'point'));
    inkCap.value = profile.cap;
    const inkInputs = inkFields.map(([key, label, min, max]) => ({ key, label, input: field('number', {
      value: profile[key], min, max, step: 'any', required: true
    }) }));
    const startingProfile = document.createElement('select');
    startingProfile.setAttribute('aria-label', 'Perfil inicial');
    startingProfile.append(new Option('Personalizado', ''), new Option('Contorno elástico', 'elastic'),
      new Option('Cachos e mechas', 'hair'), new Option('Caligrafia', 'calligraphy'));
    startingProfile.onchange = () => {
      const value = inkProfiles[startingProfile.value];
      if (!value) return;
      inkMode.value = value.mode;
      inkCap.value = value.cap;
      for (const item of inkInputs) item.input.value = value[item.key];
      syncInk();
    };
    const inkGroup = document.createElement('details');
    inkGroup.className = 'settings-category ink-editor';
    inkGroup.open = showInk;
    const inkTitle = Object.assign(document.createElement('summary'), { textContent: 'Lustero Dynamic Ink' });
    inkTitle.prepend(icon('dynamic-ink'));
    inkGroup.append(inkTitle);
    const inkControls = document.createElement('div');
    inkControls.append(labelWith('Ativar Dynamic Ink', inkEnabled, true), labelWith('Perfil inicial', startingProfile),
      labelWith('Origem da pressão', inkMode), labelWith('Extremidades', inkCap),
      ...inkInputs.map(({ label, input }) => labelWith(label, input)));
    inkGroup.append(inkControls);
    const syncInk = () => {
      inkEnabled.disabled = !!effect.value || current.smudge === true;
      startingProfile.disabled = inkMode.disabled = inkCap.disabled = inkEnabled.disabled || !inkEnabled.checked;
      for (const item of fields) {
        if (['startTaper', 'endTaper', 'velocity'].includes(item.key)) item.input.disabled = !inkMode.disabled;
      }
      for (const item of inkInputs) item.input.disabled = inkMode.disabled || (item.key === 'mix' && inkMode.value !== 'mix');
    };
    for (const item of [effect, inkEnabled, inkMode]) item.addEventListener('change', syncInk);
    syncInk();


    function draft() {
      const value = { ...current, ...masks, label: name.value.trim(), tip: tip.value };
      delete value.id;
      if (effect.value !== 'pattern') { delete value.pattern; delete value.patternSettings; }
      if (effect.value && effect.value !== 'pattern') value.material = effect.value;
      else delete value.material;
      for (const { key, input } of [...fields, ...details]) value[key] = input.type === 'number' ? Number(input.value) : input.value;
      for (const { key, input } of booleans) value[key] = input.checked;
      if (value.material) { delete value.smudge; delete value.erase; delete value.customTip; delete value.altTip; }
      if (inkEnabled.checked && !inkEnabled.disabled) {
        value.dynamicInk = { mode: inkMode.value, cap: inkCap.value };
        for (const { key, input } of inkInputs) value.dynamicInk[key] = input.valueAsNumber;
      } else delete value.dynamicInk;
      return value;
    }

    const pad = stampPad(draft, preferences.color, preferences.secondary);
    const textureControls = [];
    for (const [key, label] of [['customTip', 'Ponta PNG'], ['altTip', 'Ponta PNG alternada'], ['paperTip', 'Textura de papel PNG']]) {
      const file = field('file', { accept: 'image/png' });
      file.onchange = async () => {
        if (!file.files[0]) return;
        try {
          masks[key] = await maskFromPng(file.files[0], key === 'paperTip' ? 'paper' : 'tip');
          if (key !== 'paperTip') { effect.value = ''; syncInk(); }
          notify(label + ' carregada.');
        } catch (error) { notify(error.message); }
      };
      const group = labelWith(label, file);
      if (masks[key]) group.append(button('Remover', () => { delete masks[key]; delete current[key]; file.value = ''; }, 'outlined'));
      textureControls.push(group);
    }
    function saveBrush(copy) {
      if (fields.some(({ input }) => !input.reportValidity()) ||
        inkInputs.some(({ input }) => !input.reportValidity()) || !name.reportValidity()) return;
      const result = draft();
      if (copy && result.label === current.label) result.label = result.label.slice(0, 39) + ' (cópia)';
      try {
        const valid = cleanBrush(result);
        if ((copy || !own)) {
          if (!importBrushes([valid])) return;
        } else {
          preferences.customBrushes[current.id] = valid;
          delete preferences.brushValues[current.id];
          select(current.id);
        }
        close();
      } catch (error) { notify(error.message); }
    }

    const form = formWith(own ? 'Salvar pincel' : 'Salvar como pincel', () => saveBrush(false),
      labelWith('Nome', name), labelWith('Textura da ponta', tip), labelWith('Material', effect), inkGroup,
      ...fields.map(({ label, input }) => labelWith(label, input)),
      ...booleans.map(({ name, input }) => labelWith(name, input, true)),
      ...textureControls, ...details.map(({ label, input }) => labelWith(label, input)));
    form.classList.add('compact-form');
    open('Brush Studio', pad.canvas, actions(button('Limpar teste', pad.clean, 'outlined', 'clear-test'), button('Duplicar pincel', () => saveBrush(true), 'outlined', 'duplicate-brush')), form);
  }

  function addPattern(label, value) {
    const { type, opacity, color: _color, ...patternSettings } = value;
    return importBrushes([cleanBrush({ label: label.slice(0, 48), pattern: type, patternSettings, opacity, category: 'Padrões',
      tip: 'solid', size: 96, spacing: 12, flow: 100, hardness: 100, scatter: 0, grain: 0, tilt: 0, velocity: 0, smoothing: 38, aspect: 1 })]);
  }

  category.replaceChildren(...categories.map((name) => new Option(name)));
  category.value = activeCategory;
  category.onchange = () => { activeCategory = category.value; search.value = ''; library(); };
  search.oninput = library;
  $('#edit-brush').onclick = editor;
  $('#brush-sheet').onclick = async () => {
    try {
      const collection = activeCategory === 'Favoritos' ? Object.fromEntries(Object.entries(catalog()).filter(([id]) => preferences.favoriteBrushes.includes(id))) :
        activeCategory === 'Personalizados' ? preferences.customBrushes : presets;
      if (!Object.keys(collection).length) { notify('Adicione pincéis a esta coleção antes de exportar.'); return; }
      download(await canvasBlob(createBrushSheet(collection)), 'lustero-prancha-de-pinceis.png');
    }
    catch (error) { notify(error.message); }
  };
  $('#brush-favorite').onclick = () => {
    const id = brush()?.id;
    if (!id) return;
    preferences.favoriteBrushes = preferences.favoriteBrushes.includes(id) ?
      preferences.favoriteBrushes.filter((item) => item !== id) : [...preferences.favoriteBrushes, id];
    save(); render();
  };
  for (const control of ['size', 'opacity', 'smoothing']) {
    $('#' + control).oninput = (event) => {
      const value = +event.target.value;
      const id = brush()?.id;
      if (!id) return;
      preferences.brushValues[id] ??= {};
      if (control === 'smoothing' && strokeAssist(preferences, brush()).adaptive) {
        preferences.brushValues[id].strokeAssist = { level: 'custom', amount: value };
      } else preferences.brushValues[id][control] = value;
      save(); render({ rebuild: false });
    };
    $('#' + control).onchange = library;
  }
  connectExchange({ $, button, actions, field, open, close, notify, select: importBrushes, current: brush,
    customs: () => Object.entries(preferences.customBrushes).map(([id, preset]) => ({ ...preset, ...preferences.brushValues[id] })),
    preview: (definition) => {
      const sample = makeCanvas(260, 76);
      trace(sample.getContext('2d'), definition, referenceColor(definition));
      return sample;
    }
  });
  return { brush, render, addPattern, remember, togglePaint, editInk: () => editor({ showInk: true }),
    showCategory: (name) => { activeCategory = category.value = name; search.value = ''; library(); } };
}
