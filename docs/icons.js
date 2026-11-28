import { catalog, iconAsset, normalizeTheme } from './design-system.js';

const paths = {
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  color: '<circle cx="12" cy="12" r="9"/><path d="m12 4 7 12H5z"/><circle cx="12" cy="12" r="1"/>',
  focus: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  shape: '<rect x="3" y="3" width="12" height="12" rx="1.5"/><circle cx="15" cy="15" r="6"/>',
  nodes: '<path d="M4 17c4-13 14-13 16 0M6 7h12"/><rect x="2" y="16" width="4" height="4" rx=".7"/><rect x="18" y="16" width="4" height="4" rx=".7"/><circle cx="6" cy="7" r="1.5"/><circle cx="18" cy="7" r="1.5"/>',
  ruler: '<path d="m3 15 12-12 6 6L9 21zM7 11l2 2m1-5 2 2m1-5 2 2"/>',
  gradient: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 6v12m4-11v10m4-8v6"/>',
  selection: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/>',
  swap: '<path d="M4 8h15l-4-4m5 12H5l4 4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.3"/><path d="m3 17 5-4 3 2 4-5 6 6"/>',
  settings: '<path d="m9 3-.6 2.2-2 .9-2-.7-1.7 2.9 1.5 1.6v2.2l-1.5 1.6 1.7 2.9 2-.7 2 .9L9 19h3.4l.6-2.2 2-.9 2 .7 1.7-2.9-1.5-1.6V9.9l1.5-1.6L17 5.4l-2 .7-2-.9L12.4 3z" transform="translate(1.2 1)"/><circle cx="12" cy="12" r="2.6"/>',
  export: '<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  undo: '<path d="m7 6-4 4 4 4M3 10h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m17 6 4 4-4 4m4-4H10a5 5 0 0 0 0 10h3"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16m3-11h1m-1 3h1m-1 3h1"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  sketch: '<path d="M3 18c3-7 6-11 9-11 4 0-4 10 0 10 2 0 4-5 6-5l3 2M4 20h16"/>',
  pencil: '<path d="m4 20 4-1 12-12-3-3L5 16zM14 7l3 3M5 16l3 3"/>',
  pen: '<path d="m20 4-3-1L7 9l-3 11 11-3 6-10zm-9 9-7 7"/><circle cx="12" cy="12" r="1.4"/>',
  brush: '<path d="M13 16c4-2 8-8 8-12-4 0-10 4-12 8m4 4c0 4-7 5-10 4 2-1 2-2 2-4 0-4 5-5 8 0zm-2-6 3 3"/>',
  fill: '<path d="m9 3 8 8-7 7-7-7 8-8m-7 9h12m4 0c1 2 2 3 2 4a2 2 0 0 1-4 0c0-1 1-2 2-4z"/>',
  eraser: '<path d="m8 19-5-5a2 2 0 0 1 0-3l7-7a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-6 6zm-2-11 10 9M11 19h10"/>',
  eyedropper: '<path d="m13 6 5 5m-4-4 3-3a2 2 0 0 1 3 3l-3 3m-3-3L5 16l-1 4 4-1 9-9"/>',
  hand: '<path d="M7 12V7a1.4 1.4 0 0 1 2.8 0v4-6a1.4 1.4 0 0 1 2.8 0v6-4a1.4 1.4 0 0 1 2.8 0v5-2a1.4 1.4 0 0 1 2.8 0v6a5 5 0 0 1-5 5h-1.4c-3 0-4-1-6-4l-2.1-3a1.5 1.5 0 0 1 2.2-2z"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  rotate: '<path d="M4 11a8 8 0 1 1 2.5 7M4 4v7h7"/>',
  eye: '<path d="M2 12q10-13 20 0Q12 25 2 12Z"/><circle cx="12" cy="12" r="2.4"/>',
  hidden: '<path d="M3 3l18 18M3 12q3-4 6-5m4-1q4 0 9 6-1 2-4 4m-3 1q-6 3-12-5"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3m-4 4v1"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 6m-7-11h4m-2-2v4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-.8.3-1 1-1 2m0 2.7v.1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};

export function drawIcon(node, theme = normalizeTheme(document.documentElement.dataset.theme)) {
  const legacy = node.dataset.icon;
  const id = node.dataset.art || catalog.legacy[legacy] || legacy;
  const size = Number(node.dataset.iconSize) || (node.closest('.tools, .document-actions, .mast-actions') ? 32 : 24);
  const asset = iconAsset(id, theme, size, window.devicePixelRatio || 1);
  const stamp = [id, legacy, size, theme, asset?.size].join(':');
  if (node.dataset.renderedIcon === stamp) return;
  node.dataset.renderedIcon = stamp;
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--studio-icon-size', size + 'px');
  const fallback = paths[legacy] ?? paths[id];
  node.innerHTML = fallback ? `<svg viewBox="0 0 24 24" focusable="false">${fallback}</svg>` : '';
  node.removeAttribute('data-art-ready');
  if (!asset) return;
  const picture = document.createElement('picture');
  const image = document.createElement('img');
  image.width = image.height = size;
  image.alt = '';
  image.decoding = 'async';
  image.loading = 'lazy';
  image.addEventListener('load', () => {
    if (picture.parentNode !== node) return;
    picture.dataset.ready = '';
    node.dataset.artReady = '';
  });
  if (asset.webp) {
    const source = document.createElement('source');
    source.type = 'image/webp';
    source.srcset = asset.webp;
    picture.append(source);
    image.addEventListener('error', () => source.remove(), { once: true });
  }
  image.src = asset.png;
  picture.append(image);
  node.append(picture);
}

export function drawIcons(root) {
  for (const [id, selectors] of Object.entries(catalog.selectors)) {
    for (const selector of selectors) {
      for (const control of root.querySelectorAll(selector)) {
        const node = control.querySelector(':scope > i[data-icon]');
        if (node && !node.dataset.art) node.dataset.art = id;
      }
    }
  }
  for (const node of root.querySelectorAll('i[data-icon]')) drawIcon(node);
}
