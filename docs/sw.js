// Change VERSION for every release that changes a cached file.
const VERSION = '0.5.0-alpha.9';
importScripts('./art-release.js', './art-expansion-51.js');
const PREFIX = 'lustero-studio-';
const CACHE = PREFIX + VERSION + '-root-1';
const REVIEW = new URL('./review', self.registration.scope).pathname;
const SHELL = [
  './', './studio.css', './design-system.css', './design-catalog.js', './design-system.js', './review.html', './review.js', './review.css', './interface-layout.css', './workspace-layout.css', './interface-tools.js', './studio.js', './engine.js', './projects.js', './image-placement.js',
  './materials.js', './material-revision.js', './brush-collection.js', './brush-exchange.js', './masks.js', './patterns.js', './pattern-panel.js',
  './vendor/jsqr.js', './vendor/qrcode.js', './vendor/fflate.js',
  './brushes.js', './brush-panel.js', './colors.js', './color-panel.js', './geometry.js', './drawing-tools.js', './raster.js', './smart-stroke.js', './layer-effects.js', './layer-groups.js', './selection-edit.js', './dynamic-ink.js', './vector-ink.js',
  './icons.js', './icon-fallbacks.js', './art-release.js', './art-expansion-51.js', './vintage-paper.js', './manifest.webmanifest',
  './assets/logo-ds-32.png', './assets/logo-ds-180.png', './assets/logo-ds-192.png', './assets/logo-ds-512.png',
  './assets/logo-ds-maskable-512.png',
  './assets/logo-oficial.webp', './assets/vinheta.mp4'
];

const ART = globalThis.lusteroArtRelease;
const RELEASES = [ART, globalThis.lusteroArtExpansion];
const ART_PATH = /^([^/]+)\/([a-z0-9-]+)\.png$/;
const THEME_BY_FOLDER = new Map(Object.entries(ART.folders).map(([theme, folder]) => [folder, theme]));
const artPath = (release, theme, id) => './' + release.root + ART.folders[theme] + '/' + id + '.png';
const DARK_STARTUP = [
  'brush', 'brush-edit', 'brush-library', 'brush-sheet', 'center', 'close', 'color', 'eraser',
  'exchange', 'eye', 'eyedropper', 'export', 'fill', 'focus', 'gallery', 'gradient', 'hand', 'help',
  'history', 'image', 'layer-add', 'layers', 'lock', 'more', 'nodes', 'panel', 'pattern-studio', 'size',
  'redo', 'rename', 'rotate-canvas', 'ruler', 'selection', 'settings', 'shape', 'star', 'sun',
  'swap', 'transform', 'tutorial', 'undo', 'zoom-in', 'zoom-out'
];

async function artResponse(request, release, theme, id) {
  const art = await caches.open('lustero-art-' + release.revision + '-' + theme);
  const cached = request.cache === 'reload' ? null :
    (await art.match(request)) ?? (await caches.match(request, { cacheName: CACHE }));
  if (cached) return cached;
  const fallback = new URL(artPath(release, theme, id), self.registration.scope);
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
      // A full cache or a denied disk write must not discard a valid response.
      if (request.cache !== 'reload') {
        try { await art.put(request, response.clone()); } catch {}
      }
      return response;
    }
  } catch {}
  return (await art.match(fallback)) ?? (await caches.match(fallback, { cacheName: CACHE })) ?? Response.error();
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll([...SHELL, ...DARK_STARTUP.map((id) => artPath(ART, 'Dark', id))]
      .map((path) => new Request(path, { cache: 'reload' })))));
});

// Updates wait until all studio windows close so every session uses a consistent set of assets.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => (key.startsWith(PREFIX) && key !== CACHE) || key.startsWith('lustero-art-r1-'))
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const relative = url.href.slice(self.registration.scope.length).split('?')[0];
  const release = RELEASES.find(({ root }) => relative.startsWith(root));
  const art = release && ART_PATH.exec(relative.slice(release.root.length));
  const theme = art && THEME_BY_FOLDER.get(art[1]);
  if (theme) {
    event.respondWith(artResponse(request, release, theme, art[2]));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate' && (url.pathname === new URL('./', self.location).pathname ||
      url.pathname === new URL('./index.html', self.location).pathname)) {
      // Static hosts can redirect index.html to the directory URL.
      return (await cache.match('./')) ?? fetch(request);
    }
    if (request.mode === 'navigate' && [REVIEW, REVIEW + '.html', REVIEW + '/'].includes(url.pathname)) {
      const review = await cache.match('./review.html');
      if (review?.redirected) {
        // Safari rejects cached navigation responses marked as redirected.
        return new Response(review.body, { headers: review.headers, status: review.status });
      }
      return review ?? fetch(request);
    }
    const cached = await cache.match(request, { ignoreSearch: true });
    // Safari often asks for byte ranges to start an MP4.
    const range = request.headers.get('range');
    if (cached && range && url.pathname.endsWith('.mp4')) {
      const data = await cached.arrayBuffer();
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416 });
      const start = match[1] ? Number(match[1]) : Math.max(0, data.byteLength - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), data.byteLength - 1) : data.byteLength - 1;
      if (start > end || start >= data.byteLength) return new Response(null, {
        status: 416, headers: { 'Content-Range': `bytes */${data.byteLength}` }
      });
      return new Response(data.slice(start, end + 1), {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${data.byteLength}`
        }
      });
    }
    return cached ?? fetch(request);
  })());
});
