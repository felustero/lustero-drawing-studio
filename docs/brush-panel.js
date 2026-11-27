import { brushFields, paintTools, presets, tipNames } from './brushes.js';
import { rgba } from './colors.js';
import { clamp, makeCanvas, Trail } from './engine.js';
import { canvasBlob, download } from './projects.js';

const categories = ['Esboço', 'Contorno', 'Pintura', 'Acabamento', 'Favoritos', 'Personalizados'];

function trace(ctx, options, color) {
  const { width, height } = ctx.canvas;
  const diameter = clamp(options.size * (height / 93), 2.5, height * .55);
  const ink = makeCanvas(width, height);
  const start = { x: width * .079, y: height * .59, time: 0 };
  if (options.smudge || options.erase) {
    ctx.fillStyle = '#8d267a';
    ctx.fillRect(width * .04, height * .21, width * (options.smudge ? .37 : .91), height * .59);
    ctx.fillStyle = '#e4ae6e';
    ctx.fillRect(width * .04, height * .21, width * (options.smudge ? .15 : .43), height * .59);
  }
  const trail = new Trail(ink.getContext('2d'), start, {
    color: color.slice(0, 7), size: diameter, smoothing: options.smoothing, scale: 1, source: ctx.canvas
  }, options);
  const steps = 108;
  let time = 0;
  for (let index = 1; index <= steps; index++) {
    const t = index / steps;
    time += .65 + 5 * Math.sin(t * Math.PI) ** 2;
    trail.move({ x: width * (.079 + t * .84), y: height * (.55 + .18 * Math.sin(2 * Math.PI * t) - .12 * Math.sin(4 * Math.PI * t)), time }, index === steps);
  }
  ctx.save();
  ctx.globalAlpha = options.opacity / 100 * (options.erase || options.smudge ? 1 : rgba(color)[3] / 255);
  ctx.globalCompositeOperation = options.erase ? 'destination-out' : 'source-over';
  ctx.drawImage(ink, 0, 0);
  ctx.restore();
}

export function createBrushSheet() {
  const width = 1376;
  const height = 1770;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5e4c6';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#121014';
  ctx.font = '47px Georgia';
  ctx.fillText('Lustero Drawing Studio', 59, 75);
  ctx.font = '22px system-ui';
  ctx.fillText('Prancha de pincéis · amostras do motor de desenho', 61, 116);
  const swatch = makeCanvas(530, 80);
  const sc = swatch.getContext('2d');
  Object.values(presets).forEach((brush, index) => {
    const column = index % 2;
    const x = 60 + column * 643;
    const y = 151 + Math.floor(index / 2) * 125;
    ctx.fillStyle = '#fff9ef';
    ctx.fillRect(x, y, 606, 111);
    ctx.fillStyle = '#121014';
    ctx.font = '600 20px system-ui';
    ctx.fillText(brush.label, x + 16, y + 25);
    ctx.fillStyle = '#663254';
    ctx.font = '15px system-ui';
    ctx.fillText(brush.category, x + 501, y + 25);
    sc.clearRect(0, 0, swatch.width, swatch.height);
    trace(sc, brush, ['#351d35', '#8d267a', '#37635f', '#ac4859'][categories.indexOf(brush.category)]);
    ctx.drawImage(swatch, x + 39, y + 27);
  });
  return canvas;
}

export function connectBrushes({ $, preferences, save, button, labelWith, formWith, field, open, close, notify, changedTool }) {
  const catalog = () => ({ ...presets, ...preferences.customBrushes });
  const list = $('#brush-list');
  const category = $('#brush-category');
  const preview = $('#brush-preview').getContext('2d');
  const thumbs = new Map();
  let activeCategory = 'Contorno';

  function brush() {
    const tool = paintTools[preferences.tool];
    if (!tool?.initial) return null;
    const id = preferences.toolBrushes[preferences.tool] || tool.initial;
    const base = catalog()[id] || presets[tool.initial];
    const altered = preferences.brushValues[id];
    return { ...base, ...altered, id: catalog()[id] ? id : tool.initial };
  }

  function select(id) {
    const definition = catalog()[id];
    if (!definition) return;
    const tool = definition.erase ? 'borracha' : ({ 'Esboço': 'esboco', 'Contorno': 'caneta', 'Pintura': 'tinta', 'Acabamento': 'tinta' })[definition.category];
    preferences.tool = tool;
    preferences.toolBrushes[tool] = id;
    changedTool();
    save();
    render();
  }

  function paintThumbnail(canvas, preset, id) {
    const data = JSON.stringify(preset);
    const cached = thumbs.get(id);
    if (cached?.data === data) {
      canvas.getContext('2d').drawImage(cached.image, 0, 0);
      return;
    }
    const image = makeCanvas(canvas.width, canvas.height);
    trace(image.getContext('2d'), preset, '#281927');
    canvas.getContext('2d').drawImage(image, 0, 0);
    thumbs.set(id, { data, image });
  }

  function library() {
    const selected = brush()?.id;
    const previousId = document.activeElement?.dataset?.brush;
    list.replaceChildren();
    for (const [id, definition] of Object.entries(catalog())) {
      if (activeCategory === 'Favoritos' ? !preferences.favoriteBrushes.includes(id) :
          activeCategory === 'Personalizados' ? !Object.hasOwn(preferences.customBrushes, id) : activeCategory !== definition.category) continue;
      const item = button(definition.label, () => select(id), 'brush-item');
      const sample = makeCanvas(172, 54);
      sample.setAttribute('aria-hidden', 'true');
      paintThumbnail(sample, { ...definition, ...preferences.brushValues[id] }, id);
      item.append(sample);
      item.dataset.brush = id;
      item.setAttribute('aria-pressed', String(selected === id));
      list.append(item);
      if (id === previousId) item.focus({ preventScroll: true });
    }
    if (!list.children.length) {
      const note = document.createElement('p');
      note.className = 'empty-list';
      note.textContent = activeCategory === 'Favoritos' ? 'Favorite um pincel pela estrela.' : 'Salve uma cópia em Editar pincel.';
      list.append(note);
    }
  }

  function render({ rebuild = true } = {}) {
    const current = brush();
    for (const element of $('#tools').children) {
      element.setAttribute('aria-pressed', String(element.dataset.tool === preferences.tool));
    }
    $('#stage').dataset.tool = preferences.tool;
    $('#brush-label').textContent = current?.label ?? paintTools[preferences.tool].label;
    const values = { size: current?.size ?? 1, opacity: current?.opacity ?? 100,
      smoothing: current?.smoothing ?? 35 };
    for (const [key, value] of Object.entries(values)) {
      $('#' + key).value = value;
      $('#' + key).disabled = !current;
      $('#' + key + '-output').value = current ? value + (key === 'size' ? ' px' : '%') : '—';
    }
    $('#quick-brush').disabled = !current;
    $('#quick-brush span').textContent = current ? `${values.size} px · ${values.opacity}%` : 'Pincéis';
    preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);
    if (current) trace(preview, { ...current, smoothing: values.smoothing }, preferences.color);
    $('#brush-favorite').disabled = $('#edit-brush').disabled = !current;
    $('#brush-favorite').setAttribute('aria-pressed', String(preferences.favoriteBrushes.includes(current?.id)));
    if (rebuild) library();
  }

  function editor() {
    const current = brush();
    if (!current) return;
    const name = field('text', { value: current.label, maxLength: 48, required: true });
    const tip = document.createElement('select');
    for (const [id, title] of Object.entries(tipNames)) tip.append(new Option(title, id));
    tip.value = current.tip;
    const fields = brushFields.map(([key, label, min, max]) => ({
      key, label, input: field('number', { value: current[key], min, max, required: true })
    }));
    const own = Object.hasOwn(preferences.customBrushes, current.id);
    function saveBrush(copy) {
      if (fields.some(({ input }) => !input.reportValidity()) || !name.reportValidity()) return;
      const label = name.value.trim();
      if (!label) { name.focus(); return; }
      if ((copy || !own) && Object.keys(preferences.customBrushes).length >= 48) {
        notify('A biblioteca aceita até 48 pincéis personalizados.');
        return;
      }
      const id = copy || !own ? crypto.randomUUID() : current.id;
      const updated = { ...current, tip: tip.value, label: copy && label === current.label ? label.slice(0, 39) + ' (cópia)' : label };
      delete updated.id;
      for (const { key, input } of fields) updated[key] = Number(input.value);
      preferences.customBrushes[id] = updated;
      delete preferences.brushValues[id];
      activeCategory = category.value = 'Personalizados';
      select(id);
      close();
    }
    const form = formWith(own ? 'Salvar pincel' : 'Salvar como pincel', () => saveBrush(false),
      labelWith('Nome', name), labelWith('Textura da ponta', tip), ...fields.map(({ label, input }) => labelWith(label, input)));
    form.classList.add('compact-form');
    open('Ajustar pincel', form, button('Duplicar pincel', () => saveBrush(true), 'outlined'));
  }

  category.replaceChildren(...categories.map((name) => new Option(name)));
  category.value = activeCategory;
  category.onchange = () => { activeCategory = category.value; library(); };
  $('#edit-brush').onclick = editor;
  $('#brush-sheet').onclick = async () => {
    try { download(await canvasBlob(createBrushSheet()), 'lustero-prancha-de-pinceis.png'); }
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
      preferences.brushValues[id][control] = value;
      save(); render({ rebuild: false });
    };
    $('#' + control).onchange = library;
  }
  return { brush, render, showCategory: (name) => { activeCategory = category.value = name; library(); } };
}
