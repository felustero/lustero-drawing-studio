import { catalog } from './design-catalog.js';

export { catalog };

export function normalizeTheme(name) {
  if (name === 'claro') return 'Light';
  return catalog.themes.includes(name) ? name : 'Dark';
}

export function iconAsset(id, theme, cssSize, density = 1) {
  if (!Object.hasOwn(catalog.icons, id) || !catalog.themes.includes(theme)) return null;
  const size = catalog.sizes.find((width) => width >= cssSize * density) ?? catalog.sizes.at(-1);
  const base = new URL(`./assets/design-system/${catalog.revision}/${theme}/${size}/${id}`, import.meta.url).href;
  return { size, png: base + '.png', webp: catalog.webp[theme]?.[size]?.includes(id) ? base + '.webp' : null };
}

function themeStorage(theme) {
  // Same prefix and immutable art revision as the service worker.
  return caches.open(`lustero-art-${catalog.revision}-${theme}`);
}

const themeMarker = (theme) => new URL(`./assets/design-system/${catalog.revision}/${theme}/offline-ready`, import.meta.url);

export async function themeIsOffline(theme) {
  if (!('caches' in globalThis)) return false;
  const cache = await themeStorage(theme);
  return Boolean(await cache.match(themeMarker(theme)));
}

export async function downloadTheme(theme, progress) {
  if (!catalog.themes.includes(theme) || !('caches' in globalThis)) throw new Error('Cache de temas indisponível.');
  const cache = await themeStorage(theme);
  const ids = Object.keys(catalog.icons);
  let completed = 0;
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async (id) => {
      const { png } = iconAsset(id, theme, 96);
      if (!(await cache.match(png))) {
        const response = await fetch(png);
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) {
          throw new Error('Um símbolo não pôde ser baixado. Tente novamente com conexão.');
        }
        await cache.put(png, response);
      }
      progress?.(++completed, ids.length);
    }));
  }
  await cache.put(themeMarker(theme), new Response('ready'));
}
