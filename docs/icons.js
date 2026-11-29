import { artwork, catalog, iconAsset, normalizeTheme } from './design-system.js';
import { provisionalPaths } from './icon-fallbacks.js';

const fallbacks = new Map();

export function iconFallbacks() { return [...fallbacks.values()]; }

function recordFallback(node, id, theme, size, reason) {
  node.dataset.artFallback = reason;
  const key = [theme, id, size, reason].join(':');
  const previous = fallbacks.get(key);
  fallbacks.set(key, { id, theme, size, reason, count: (previous?.count ?? 0) + 1 });
}

export function drawIcon(node, theme = normalizeTheme(document.documentElement.dataset.theme)) {
  const legacy = node.dataset.icon;
  const id = node.dataset.art || legacy;
  const size = Number(node.dataset.iconSize) || (node.closest('.tools, .document-actions, .mast-actions') ? 32 : 24);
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
    recordFallback(node, id, theme, size, reason);
    const path = provisionalPaths[legacy] ?? provisionalPaths[id];
    if (path) {
      node.innerHTML = `<svg viewBox="0 0 24 24" focusable="false">${path}</svg>`;
    } else {
      const label = control?.getAttribute('aria-label') || control?.title;
      if (label && !control?.querySelector(':scope > span')) node.textContent = label.slice(0, 2);
    }
  }
  if (!asset) { provisional('sem-mapeamento'); return; }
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
    if (image.src !== asset.url || image.naturalWidth !== asset.size) recordFallback(node, id, theme, size, 'densidade-canônica');
  });
  image.addEventListener('error', () => {
    if (picture.parentNode !== node) return;
    const canonical = iconAsset(id, theme, artwork.canonicalSize).url;
    if (image.src !== canonical) image.src = canonical;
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
