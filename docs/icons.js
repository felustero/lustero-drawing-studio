import { artwork, catalog, iconAsset, normalizeTheme } from './design-system.js';
import { provisionalPaths } from './icon-fallbacks.js';

const fallbacks = new Map();

export function iconFallbacks() { return [...fallbacks.values()]; }

function recordFallback(node, id, theme, size, reason, replacement) {
  const dialog = node.closest('dialog');
  const area = dialog?.querySelector('#dialog-title')?.textContent ||
    node.closest('[data-panel]')?.dataset.panel ||
    node.closest('nav')?.getAttribute('aria-label') ||
    node.closest('.view-controls')?.getAttribute('aria-label') ||
    (node.closest('.masthead') ? 'Cabeçalho' : node.closest('.status-bar') ? 'Controles inferiores' : 'Editor');
  const file = `${artwork.folders[theme]}/${id}.png`;
  node.dataset.artFallback = reason;
  const key = [theme, id, size, area, reason].join(':');
  const previous = fallbacks.get(key);
  fallbacks.set(key, { id, theme, size, reason, file, area, replacement, count: (previous?.count ?? 0) + 1 });
}

export function drawIcon(node, theme = normalizeTheme(document.documentElement.dataset.theme)) {
  const legacy = node.dataset.icon;
  const id = node.dataset.art || legacy;
  const size = Number(node.dataset.iconSize) || (node.closest('.editor-dock, .document-actions, .mast-actions') ? 32 : 24);
  const control = node.closest('button');
  const state = control?.dataset.sampleState || (control?.disabled ? 'disabled' :
    control?.getAttribute('aria-pressed') === 'true' ? 'active' : 'normal');
  const asset = iconAsset(id, theme, size, window.devicePixelRatio || 1, state);
  const stamp = [id, legacy, size, asset?.url].join(':');
  if (node.dataset.renderedIcon === stamp) return;
  node.dataset.renderedIcon = stamp;
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--studio-icon-size', size + 'px');
  node.replaceChildren();
  node.removeAttribute('data-art-ready');
  delete node.dataset.artFallback;
  function provisional(reason) {
    const path = provisionalPaths[legacy] ?? provisionalPaths[id];
    const label = control?.getAttribute('aria-label') || control?.title;
    const shortLabel = label && !control?.querySelector(':scope > span');
    recordFallback(node, id, theme, size, reason, path ? 'SVG provisório' : shortLabel ? 'Rótulo abreviado' : 'Rótulo existente');
    if (path) {
      node.innerHTML = `<svg viewBox="0 0 24 24" focusable="false">${path}</svg>`;
    } else if (shortLabel) node.textContent = label.slice(0, 2);
  }
  if (!asset) { provisional('sem-mapeamento'); return; }
  const picture = document.createElement('picture');
  const image = document.createElement('img');
  image.width = image.height = size;
  image.alt = '';
  image.decoding = 'async';
  image.loading = 'lazy';
  const backupId = catalog.icons[id]?.fallback;
  const backup = backupId && iconAsset(backupId, theme, size, window.devicePixelRatio || 1)?.url;
  image.addEventListener('load', () => {
    if (picture.parentNode !== node) return;
    picture.dataset.ready = '';
    node.dataset.artReady = '';
    if (image.src === backup) recordFallback(node, id, theme, size, 'arte-indisponível', 'PNG oficial · ' + backupId);
    else if (image.src !== asset.url || image.naturalWidth !== asset.size) recordFallback(node, id, theme, size, 'densidade-canônica', 'PNG canônico');
  });
  image.addEventListener('error', () => {
    if (picture.parentNode !== node) return;
    const canonical = iconAsset(id, theme, artwork.canonicalSize).url;
    if (image.src !== canonical && image.src !== backup) image.src = canonical;
    else if (backup && image.src !== backup) image.src = backup;
    else provisional('arte-indisponível');
  });
  image.src = asset.url;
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

if (typeof document !== 'undefined') {
  window.addEventListener('online', () => {
    for (const node of document.querySelectorAll('i[data-art-fallback]')) {
      delete node.dataset.renderedIcon;
      drawIcon(node);
    }
  });
  new MutationObserver((changes) => {
    for (const { target } of changes) {
      const node = target.querySelector(':scope > i[data-icon]');
      if (node) drawIcon(node);
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'disabled', 'data-sample-state'] });
}
