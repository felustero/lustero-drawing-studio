import { catalog, expansion, normalizeTheme } from './design-system.js';
import { drawIcons } from './icons.js';

const chooseTheme = document.querySelector('#review-theme');
const chooseSize = document.querySelector('#review-size');
const chooseState = document.querySelector('#review-state');
const chooseCollection = document.querySelector('#review-collection');
const search = document.querySelector('#review-search');
const list = document.querySelector('#review-list');
const count = document.querySelector('#review-count');
const params = new URL(location.href).searchParams;

for (const name of catalog.themes) chooseTheme.append(new Option(name));
for (const size of [24, 32, 48, 64]) chooseSize.append(new Option(size + ' px', size));
chooseTheme.value = normalizeTheme(params.get('tema'));
chooseCollection.value = params.get('colecao') === 'expansao' ? 'expansion' : 'all';
chooseSize.value = ['24', '32', '48', '64'].includes(params.get('tamanho')) ? params.get('tamanho') : '32';

function render() {
  const theme = chooseTheme.value;
  document.documentElement.dataset.theme = theme;
  const state = chooseState.value;
  const filter = search.value.toLocaleLowerCase('pt-BR').trim();
  const source = chooseCollection.value === 'expansion' ? expansion.icons : catalog.icons;
  const entries = Object.entries(source).filter(([id, { name }]) => (id + ' ' + name).toLocaleLowerCase('pt-BR').includes(filter));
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
    const status = item.status === 'catalogued' ? 'previsto · no catálogo' : item.status === 'integrated' ? 'integrado · em homologação' :
      item.approved.includes(theme) ? 'origem aprovada' : 'candidato';
    row.append(button, Object.assign(document.createElement('span'), { textContent: item.name }),
      Object.assign(document.createElement('small'), {
        textContent: id + ' · ' + status
      }));
    return row;
  });
  list.replaceChildren(...rows);
  drawIcons(list);
  count.textContent = `${entries.length} de ${Object.keys(source).length} símbolos`;
}
for (const input of [chooseTheme, chooseCollection, chooseSize, chooseState, search]) input.addEventListener('input', render);
window.addEventListener('resize', () => drawIcons(list));
render();
