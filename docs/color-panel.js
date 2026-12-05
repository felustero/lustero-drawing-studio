import { colorValid, hexColor, hsvToRgb, palettes, rgba, rgbToHsv, validatePalettes } from './colors.js';
import { download } from './projects.js';

export function connectColors({ $, preferences, button, icon, save, open, notify, onChange, paletteForm }) {
  const wheel = $('#color-wheel');
  const plane = $('#color-plane');
  const hex = $('#hex-color');
  let field = 'color';
  let hue = 0;
  let model = 'RGB';
  let palette = 'Lustero';

  function current() { return preferences[field]; }

  function swatches(selector, colors) {
    const target = $(selector);
    target.replaceChildren(...colors.map((color, index) => {
      const swatch = button('', () => set(color), 'swatch');
      swatch.dataset.color = color.toLowerCase();
      swatch.title = color.toUpperCase();
      swatch.setAttribute('aria-label', `Cor ${color.toUpperCase()}`);
      swatch.setAttribute('aria-pressed', String(color.toLowerCase() === current()));
      const chip = document.createElement('span');
      chip.style.setProperty('--chip', color);
      swatch.append(chip);
      swatch.dataset.index = index;
      return swatch;
    }));
  }

  function renderPalette() {
    const names = [...Object.keys(palettes), ...preferences.customPalettes.map(({ name }) => name)];
    if (!names.includes(palette)) palette = 'Lustero';
    const picker = $('#palette-name');
    picker.replaceChildren(...names.map((name) => new Option(name)));
    picker.value = palette;
    swatches('#palette', palettes[palette] ?? preferences.customPalettes.find(({ name }) => palette === name).colors);
    swatches('#color-history', preferences.colorHistory);
    swatches('#color-favorites', preferences.colorFavorites);
  }

  function update() {
    const [r, g, b, a] = rgba(current());
    const [h, s, v] = rgbToHsv(r, g, b, hue);
    hue = h;
    const angle = h * Math.PI / 180;
    const ringRadius = .5 - 9 / (wheel.clientWidth || 196);
    $('#hue-thumb').style.left = (50 + 100 * ringRadius * Math.sin(angle)) + '%';
    $('#hue-thumb').style.top = (50 - 100 * ringRadius * Math.cos(angle)) + '%';
    wheel.setAttribute('aria-valuenow', Math.round(h));
    plane.style.setProperty('--hue', `hsl(${h} 100% 50%)`);
    $('#plane-thumb').style.left = s + '%';
    $('#plane-thumb').style.top = (100 - v) + '%';
    if (document.activeElement !== hex) hex.value = current().toUpperCase();
    $('#alpha').value = Math.round(a / 255 * 100);
    $('#alpha-output').value = $('#alpha').value + '%';
    const values = model === 'RGB' ? [r, g, b] : [h, s, v];
    [...$('#channel-fields').querySelectorAll('input')].forEach((input, index) => {
      if (document.activeElement !== input) input.value = Math.round(values[index]);
    });
    for (const [id, color] of [['primary-color', preferences.color], ['secondary-color', preferences.secondary], ['ink-chip', preferences.color]]) {
      $('#' + id + ' span').style.setProperty('--chip', color);
    }
    $('#primary-color').setAttribute('aria-pressed', String(field === 'color'));
    $('#secondary-color').setAttribute('aria-pressed', String(field === 'secondary'));
    $('#favorite-color').setAttribute('aria-pressed', String(preferences.colorFavorites.includes(current())));
    for (const swatch of document.querySelectorAll('.swatch')) {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.color === current()));
    }
  }

  function set(color, target = field) {
    if (!colorValid(color)) return;
    preferences[target] = color.toLowerCase();
    save();
    update();
    onChange();
  }

  function setHSV(h, s, v) {
    hue = h;
    set(hexColor(...hsvToRgb(h, s, v), rgba(current())[3]));
  }

  function draggable(node, move) {
    const apply = (event) => {
      const rect = node.getBoundingClientRect();
      move((event.clientX - rect.x) / rect.width, (event.clientY - rect.y) / rect.height);
    };
    node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      node.setPointerCapture(event.pointerId);
      apply(event);
    });
    node.addEventListener('pointermove', (event) => { if (node.hasPointerCapture(event.pointerId)) apply(event); });
  }

  function channels() {
    const rgb = model === 'RGB';
    $('#channel-fields').replaceChildren(...(rgb ? ['R', 'G', 'B'] : ['H', 'S', 'V']).map((label, index) => {
      const group = document.createElement('label');
      const input = Object.assign(document.createElement('input'), { type: 'number', min: 0, max: rgb ? 255 : index ? 100 : 360 });
      group.append(label, input);
      input.addEventListener('change', () => {
        const next = [...$('#channel-fields').querySelectorAll('input')].map((control) => Math.max(0, Math.min(+control.max, +control.value)));
        if (rgb) set(hexColor(...next, rgba(current())[3]));
        else setHSV(...next);
        input.value = next[index];
      });
      return group;
    }));
    update();
  }

  function addPalette(entry) {
    let name = entry.name;
    for (let number = 2; Object.hasOwn(palettes, name) || preferences.customPalettes.some((item) => item.name === name); number++) {
      name = entry.name.slice(0, 27) + ' ' + number;
    }
    preferences.customPalettes = [...preferences.customPalettes, { ...entry, name }].slice(-20);
    palette = name;
    save();
    renderPalette();
  }

  function manage() {
    const selected = preferences.customPalettes.find((entry) => entry.name === palette);
    const active = selected ?? { name: palette, colors: palettes[palette] };
    const list = preferences.customPalettes;
    const exportPalettes = (entries) => download(new Blob([JSON.stringify({
      format: 'lustero-palettes', version: 1, palettes: entries
    }, null, 2)], { type: 'application/json' }), 'lustero-paletas.json');
    const controls = [
      button('Criar paleta', () => paletteForm(null, addPalette), 'outlined', 'palette-new'),
      button('Duplicar paleta ativa', () => paletteForm({ ...active, name: active.name.slice(0, 22) + ' (cópia)' }, addPalette),
        'outlined', 'copy'),
      button('Importar JSON', () => $('#palette-file').click(), 'outlined', 'import'),
      button('Exportar paleta ativa', () => exportPalettes([active]), 'outlined', 'palette-export'),
      button('Exportar paletas', () => exportPalettes(list.length ? list : [active]), 'outlined', 'palette-export')
    ];
    if (selected) {
      controls.push(button('Editar ' + selected.name, () => paletteForm(selected, (entry) => {
        preferences.customPalettes = preferences.customPalettes.filter((item) => item !== selected);
        addPalette(entry);
      }), 'outlined'));
    }
    open('Paletas do estúdio', ...controls);
  }

  draggable(wheel, (x, y) => {
    const [, s, v] = rgbToHsv(...rgba(current()).slice(0, 3), hue);
    setHSV((Math.atan2(x - .5, .5 - y) * 180 / Math.PI + 360) % 360, s, v);
  });
  draggable(plane, (x, y) => setHSV(hue, x * 100, (1 - y) * 100));
  wheel.addEventListener('keydown', (event) => {
    if (event.target !== wheel || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const [, s, v] = rgbToHsv(...rgba(current()).slice(0, 3), hue);
    setHSV(hue + (['ArrowDown', 'ArrowLeft'].includes(event.key) ? -1 : 1) * (event.shiftKey ? 10 : 1), s, v);
  });
  plane.addEventListener('keydown', (event) => {
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const [, s, v] = rgbToHsv(...rgba(current()).slice(0, 3), hue);
    setHSV(hue, s + (event.key === 'ArrowRight') - (event.key === 'ArrowLeft'), v + (event.key === 'ArrowUp') - (event.key === 'ArrowDown'));
  });
  hex.onchange = () => {
    const value = hex.value.startsWith('#') ? hex.value : '#' + hex.value;
    if (colorValid(value)) set(value);
    else notify('Use seis dígitos HEX ou oito com alfa.');
    hex.value = current().toUpperCase();
  };
  $('#alpha').oninput = (event) => set(hexColor(...rgba(current()).slice(0, 3), Math.round(+event.target.value * 2.55)));
  $('#color-model').onchange = (event) => { model = event.target.value; channels(); };
  $('#palette-name').onchange = (event) => { palette = event.target.value; renderPalette(); };
  $('#primary-color').onclick = () => { field = 'color'; update(); };
  $('#secondary-color').onclick = () => { field = 'secondary'; update(); };
  function swap() {
    [preferences.color, preferences.secondary] = [preferences.secondary, preferences.color];
    save();
    update();
    onChange();
  }
  $('#swap-colors').onclick = swap;
  $('#favorite-color').onclick = () => {
    const color = current();
    const colors = preferences.colorFavorites;
    preferences.colorFavorites = colors.includes(color) ? colors.filter((item) => item !== color) : [color, ...colors].slice(0, 24);
    renderPalette(); update(); save();
  };
  $('#edit-palettes').onclick = manage;
  $('#palette-file').onchange = async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 40_000) throw new Error('Arquivo de paletas muito grande.');
      for (const entry of validatePalettes(JSON.parse(await file.text()))) addPalette(entry);
      manage();
      notify('Paletas importadas.');
    } catch (error) { notify(error.message); }
  };
  channels();
  renderPalette();
  return {
    update, swap, setPrimary: (color) => set(color, 'color'),
    record: (...colors) => {
      preferences.colorHistory = [...new Set([...colors, ...preferences.colorHistory])].slice(0, 18);
      swatches('#color-history', preferences.colorHistory);
      save();
    }
  };
}
