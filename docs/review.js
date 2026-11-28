import { catalog, normalizeTheme } from './design-system.js';
import { drawIcons } from './icons.js';

const chooseTheme = document.querySelector('#review-theme');
const chooseSize = document.querySelector('#review-size');
const chooseState = document.querySelector('#review-state');
const search = document.querySelector('#review-search');
const list = document.querySelector('#review-list');
const count = document.querySelector('#review-count');
const initial = new URL(location.href).searchParams.get('tema');

for (const name of catalog.themes) chooseTheme.append(new Option(name));
for (const size of [24, 32, 48, 64]) chooseSize.append(new Option(size + ' px', size));
chooseTheme.value = normalizeTheme(initial);
chooseSize.value = '32';

function render() {
  const theme = chooseTheme.value;
  document.documentElement.dataset.theme = theme;
  const state = chooseState.value;
  const filter = search.value.toLocaleLowerCase('pt-BR').trim();
  const entries = Object.entries(catalog.icons).filter(([id, { name }]) => (id + ' ' + name).toLocaleLowerCase('pt-BR').includes(filter));
  const rows = entries.map(([id, item]) => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.sampleState = state;
    button.disabled = state === 'disabled';
    button.setAttribute('aria-label', item.name);
    button.setAttribute('aria-pressed', String(state === 'active'));
    const icon = document.createElement('i');
    icon.dataset.icon = id;
    icon.dataset.iconSize = chooseSize.value;
    button.append(icon);
    button.onclick = () => button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    row.append(button, Object.assign(document.createElement('span'), { textContent: item.name }),
      Object.assign(document.createElement('small'), {
        textContent: id + ' · ' + (item.approved.includes(theme) ? 'origem aprovada' : 'candidato')
      }));
    return row;
  });
  list.replaceChildren(...rows);
  drawIcons(list);
  count.textContent = `${entries.length} de ${Object.keys(catalog.icons).length} símbolos`;
}
for (const input of [chooseTheme, chooseSize, chooseState, search]) input.addEventListener('input', render);
window.addEventListener('resize', () => drawIcons(list));
render();
