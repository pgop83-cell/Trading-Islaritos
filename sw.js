const CACHE_NAME = 'islaritos-finantials-v3.4.0';
// const ASSETS = ['./', './index.html', './manifest.json', './sw.js'];
// Fix v1.9.5: se añaden los iconos PNG del manifest
const ASSETS = ['./', './index.html', './manifest.json', './sw.js', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.includes('/worker/data/')) return;
  if (url.origin !== self.location.origin) return;
  // Datos del worker (.json): siempre de la red, nunca de la caché.
  if (url.pathname.endsWith('.json') && !url.pathname.endsWith('manifest.json')) return;
  // Red primero (así una versión nueva de la app se ve al momento); caché solo sin conexión.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)); }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
