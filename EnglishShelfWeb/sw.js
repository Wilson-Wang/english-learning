const BUILD = '535ea093a7eb';
const CACHE_NAME = 'english-shelf-app-' + BUILD;
const APP_FILES = ['./英语书架.html', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES.map(path => new Request(path, {cache:'reload'})));
    const html = await cache.match(APP_FILES[0]);
    if (!(await html.text()).includes("const BUILD = '" + BUILD + "';")) {
      await caches.delete(CACHE_NAME);
      throw Error('页面与离线版本不一致');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('english-shelf-app-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE_NAME).then(async cache => {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    if (event.request.mode === 'navigate' && ['', 'index.html', '英语书架.html'].some(path => url.pathname === new URL(path,self.registration.scope).pathname)) return cache.match('./英语书架.html');
    return fetch(event.request);
  }));
});

self.addEventListener('message', event => {
  if (event.data === 'version') event.source.postMessage({shelfBuild:BUILD});
});
