// Change VERSION for every release that changes a cached file.
const VERSION = '0.4.0';
const PREFIX = 'lustero-studio-';
const CACHE = PREFIX + VERSION;
const SHELL = [
  './index.html', './studio.css', './interface-layout.css', './interface-tools.js', './studio.js', './engine.js', './projects.js',
  './materials.js', './material-revision.js', './brush-collection.js', './brush-exchange.js', './masks.js', './patterns.js', './pattern-panel.js',
  './vendor/jsqr.js', './vendor/qrcode.js', './vendor/fflate.js',
  './brushes.js', './brush-panel.js', './colors.js', './color-panel.js', './geometry.js', './drawing-tools.js', './raster.js',
  './icons.js', './manifest.webmanifest', './assets/icone-32.png', './assets/icone-180.png',
  './assets/icone-192.png', './assets/icone-512.png', './assets/simbolo.webp',
  './assets/logo-oficial.webp', './assets/vinheta.mp4'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(SHELL.map((path) => new Request(path, { cache: 'reload' })))));
});

// Updates wait until all studio windows close so every session uses a consistent set of assets.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate' && (url.pathname === new URL('./', self.location).pathname ||
      url.pathname === new URL('./index.html', self.location).pathname)) {
      return (await cache.match('./index.html')) ?? fetch(request);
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
