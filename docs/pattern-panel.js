import { makeCanvas } from './engine.js';
import { drawPattern, patternDefaults, patternFields, patternNames } from './patterns.js';

function readTexture(file) {
  if (!/^image\/png$/.test(file.type) && !/\.png$/i.test(file.name)) throw new Error('Escolha uma textura PNG.');
  if (!file.size || file.size > 4_000_000) throw new Error('Use uma textura PNG de até 4 MB.');
  return createImageBitmap(file).then((image) => {
    try {
      if (image.width * image.height > 16_000_000) throw new Error('Use uma textura de até 16 megapixels.');
      const canvas = makeCanvas(128, 128);
      canvas.getContext('2d').drawImage(image, 0, 0, 128, 128);
      return canvas;
    } finally { image.close(); }
  });
}

export function connectPatterns({ $, button, labelWith, field, formWith, open, close, notify, color, apply, makeBrush, selection, actions }) {
  let last = { ...patternDefaults, type: 'dots' };
  let lastImage;

  function show(layer) {
    let image = layer ? layer.patternImage : lastImage;
    let asset = layer ? layer.pattern.asset : last.asset;
    const p = { ...patternDefaults, color: color(), ...last, ...(layer?.pattern ?? {}) };
    if (!layer) p.color = color();
    const type = document.createElement('select');
    type.setAttribute('aria-label', 'Tipo de padrão');
    for (const [id, name] of Object.entries(patternNames)) type.append(new Option(name, id, false, p.type === id));
    const ink = field('color', { value: p.color.slice(0, 7) });
    const texture = field('file', { accept: 'image/png' });
    const name = field('text', { value: layer?.name ?? 'Padrão', maxLength: 64, required: true });
    const entries = patternFields.map(([key, label, min, max]) => ({
      key, input: field('number', { value: p[key], min, max, required: true }), label
    }));
    const masked = field('checkbox', { checked: !!layer?.pattern?.clip || !!selection(), disabled: !layer?.pattern?.clip && !selection() });
    const preview = makeCanvas(540, 160);
    preview.className = 'brush-preview pattern-preview';
    preview.setAttribute('aria-label', 'Prévia do padrão');
    preview.setAttribute('role', 'img');
    function parameters() {
      const next = { type: type.value, color: ink.value };
      for (const { key, input } of entries) next[key] = Math.max(Number(input.min), Math.min(Number(input.max), Number(input.value)));
      if (masked.checked && (layer?.pattern?.clip || selection())) next.clip = layer?.pattern?.clip || selection();
      if (next.type === 'custom' && asset) next.asset = asset;
      return next;
    }
    function redraw() {
      const ctx = preview.getContext('2d');
      ctx.clearRect(0, 0, preview.width, preview.height);
      const { clip, ...value } = parameters();
      if (value.type !== 'custom' || image) drawPattern(ctx, value, preview.width, preview.height, value.type === 'custom' ? image : null);
    }
    const form = formWith(layer ? 'Atualizar camada de padrão' : 'Criar camada de padrão', () => {
      const value = parameters();
      if (value.type === 'custom' && !image) { notify('Carregue a textura PNG para continuar.'); return; }
      const label = name.value.trim();
      if (!label) return;
      if (apply(layer, label, value, value.type === 'custom' ? image : null)) {
        last = value;
        lastImage = image;
        close();
      }
    }, labelWith('Nome da camada', name), labelWith('Tipo de padrão', type),
    labelWith('Cor do padrão', ink), labelWith('Padrão PNG', texture),
    ...entries.map(({ label, input }) => labelWith(label, input)), labelWith('Limitar à seleção', masked, true));
    form.classList.add('compact-form');
    form.addEventListener('input', redraw);
    texture.onchange = async () => {
      const file = texture.files[0];
      if (!file) return;
      try {
        image = await readTexture(file);
        asset = image.toDataURL('image/png');
        type.value = 'custom';
        redraw();
      } catch (error) { notify(error.message); }
    };
    const brush = button('Salvar como pincel', () => {
      const value = parameters();
      if (value.type === 'custom') { notify('Para uma ponta PNG, use o importador do Brush Studio.'); return; }
      const { clip, ...brushPattern } = value;
      if (makeBrush(name.value.trim() || patternNames[value.type], brushPattern)) close();
    }, 'outlined', 'brush-new');
    redraw();
    open('Pattern Studio', preview, form, actions(brush));
  }

  $('#pattern-studio').onclick = () => show();
  return { edit: show };
}
