import { catalog as baseCatalog } from './design-catalog.js';
import './art-release.js';
import './art-expansion-51.js';

export const artwork = globalThis.lusteroArtRelease;
export const expansion = globalThis.lusteroArtExpansion;
export const catalog = {
  ...baseCatalog, icons: { ...baseCatalog.icons, ...expansion.icons }, expansion: expansion.revision
};
const releases = [
  { data: artwork, ids: Object.keys(baseCatalog.icons) },
  { data: expansion, ids: Object.keys(expansion.icons) }
];

export function normalizeTheme(name) {
  if (name === 'claro') return 'Light';
  return catalog.themes.includes(name) ? name : 'Dark';
}

export function iconAsset(id, theme, cssSize, density = 1, state = 'normal') {
  if (!Object.hasOwn(catalog.icons, id) || !catalog.themes.includes(theme)) return null;
  const variants = catalog.variants?.[theme]?.[id]?.[state] ?? catalog.variants?.[theme]?.[id]?.normal;
  const required = cssSize * density;
  const selected = variants?.find(({ size }) => size >= required) ?? variants?.at(-1);
  const size = selected?.size ?? catalog.sizes.find((width) => width >= required) ?? catalog.sizes.at(-1);
  const path = selected?.path ?? `${artwork.folders[theme]}/${id}.png`;
  const release = Object.hasOwn(expansion.icons, id) ? expansion : artwork;
  const url = new URL('./' + release.root + path, import.meta.url).href;
  return { size, url, png: url, revision: release.revision, state };
}

function themeStorage(release, theme) {
  // Same prefix and immutable art revision as the service worker.
  return caches.open(`lustero-art-${release.revision}-${theme}`);
}

const themeMarker = (release, theme) => new URL('./' + release.root + artwork.folders[theme] + '/integrity-ready', import.meta.url);

async function sha256(buffer) {
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function checkedBytes(response, mime, digest) {
  if (!response?.ok || !response.headers.get('content-type')?.startsWith(mime)) return null;
  const bytes = await response.arrayBuffer();
  return await sha256(bytes) === digest ? bytes : null;
}

export async function themeIsOffline(theme) {
  if (!('caches' in globalThis)) return false;
  const markers = await Promise.all(releases.map(async ({ data }) => {
    const cache = await themeStorage(data, theme);
    return cache.match(themeMarker(data, theme));
  }));
  return markers.every(Boolean);
}

export async function downloadTheme(theme, progress) {
  if (!catalog.themes.includes(theme) || !('caches' in globalThis)) throw new Error('Cache de temas indisponível.');
  const total = Object.keys(catalog.icons).length;
  let completed = 0;
  for (const { data, ids } of releases) {
    const cache = await themeStorage(data, theme);
    const marker = themeMarker(data, theme);
    if (await cache.match(marker)) {
      completed += ids.length;
      progress?.(completed, total);
      continue;
    }
    const manifest = data.integrity[theme];
    const index = await checkedBytes(await fetch(new URL('./' + manifest.path, import.meta.url)), 'application/json', manifest.sha256);
    if (!index) throw new Error('O manifesto do tema falhou na verificação de integridade.');
    const hashes = JSON.parse(new TextDecoder().decode(index));
    for (let i = 0; i < ids.length; i += 8) {
      await Promise.all(ids.slice(i, i + 8).map(async (id) => {
        const { url } = iconAsset(id, theme, artwork.canonicalSize);
        if (!(await checkedBytes(await cache.match(url), 'image/png', hashes[id]))) {
          await cache.delete(url);
          const bytes = await checkedBytes(await fetch(url, { cache: 'reload' }), 'image/png', hashes[id]);
          if (!bytes) throw new Error('Um símbolo falhou na verificação de integridade.');
          await cache.put(url, new Response(bytes, { headers: { 'Content-Type': 'image/png' } }));
        }
        progress?.(++completed, total);
      }));
    }
    await cache.put(marker, new Response('ready'));
  }
}
