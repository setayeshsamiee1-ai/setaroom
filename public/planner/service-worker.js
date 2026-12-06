const scope = self.registration.scope;
const cachePrefix = 'keep-shift:' + scope + ':';
// Increment this version when the precached files change.
const cacheName = cachePrefix + '3';
const absolute = path => new URL(path, scope).href;
const pages = new Map([
  [new URL(scope).pathname, absolute('./')],
  [new URL('index.html', scope).pathname, absolute('./')],
  ...['fa', 'fa/', 'fa/index.html'].map(path => [new URL(path, scope).pathname, absolute('fa/')]),
]);
const assets = new Set([
  'styles.css', 'room-tour.css', 'install-app.js', 'manifest.webmanifest',
  'layout.js', 'layout-worker.js', 'planner-runtime.js', 'translations.js',
  'photo-design.js', 'tour-model.js', 'room-tour.js', 'app.js',
  ...[
    'mark.svg', 'app-icon-180.png', 'app-icon-192.png', 'app-icon-512.png',
    'fonts/setaroom-wordmark.woff2',
    'original.webp', 'original-768.webp', 'original-1152.webp',
    'rearranged.webp', 'rearranged-768.webp', 'rearranged-1152.webp',
    'sample-bedroom.jpg', 'sample-tour-atlas.webp',
  ].map(name => 'assets/' + name),
].map(absolute));

self.addEventListener('install', event => {
  const files = new Set([...pages.values(), ...assets]);
  const requests = Array.from(files, url => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;

  const fallback = request.mode === 'navigate' ? pages.get(url.pathname)
    : assets.has(url.href) ? url.href : null;
  if (!fallback) return;

  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(fallback) ?? Response.error();
  }));
});
