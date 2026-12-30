// Offline cache. Bump VERSION whenever you change any game file.
const VERSION = 'sk-v12';
const CORE = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './maskable-512.png',
  './game.js', './fx.js', './hdr.js', './mocap.js', './sky.hdr', './realcar.glb', './creator.js', './char7.js','./worlds.js', './data.js', './audio.js', './three.js', './geomutils.js', './loaders.js',
  './font.js', './tex.js', './assets.js', './assets2.js', './archtex.js', './facadeatlas.js',
];
const OPTIONAL = ['./apple-touch-icon.png', './card-atata.jpg', './card-lembi.jpg', './card-hdabour.jpg', './face-atata.jpg', './face-lembi.jpg', './face-hdabour.jpg'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE);
    await Promise.allSettled(OPTIONAL.map((f) => c.add(f)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok && new URL(e.request.url).origin === location.origin) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
