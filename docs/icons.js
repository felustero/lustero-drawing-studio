import { catalog, iconAsset, normalizeTheme } from './design-system.js';

export function drawIcon(node, theme = normalizeTheme(document.documentElement.dataset.theme)) {
  const legacy = node.dataset.icon;
  const id = node.dataset.art || legacy;
  const size = Number(node.dataset.iconSize) || (node.closest('.tools, .document-actions, .mast-actions') ? 32 : 24);
  const asset = iconAsset(id, theme, size, window.devicePixelRatio || 1);
  const stamp = [id, legacy, size, theme, asset?.size].join(':');
  if (node.dataset.renderedIcon === stamp) return;
  node.dataset.renderedIcon = stamp;
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--studio-icon-size', size + 'px');
  node.replaceChildren();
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
  image.addEventListener('error', () => {
    if (picture.parentNode !== node) return;
    const canonical = iconAsset(id, theme, 96).png;
    if (image.src !== canonical) image.src = canonical;
  });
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
