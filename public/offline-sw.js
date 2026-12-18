// Only the static offline page and its content-hashed resources can be read from Cache Storage.
const cacheName = 'ziwei-offline-v1';
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = url.pathname === '/offline' && request.mode === 'navigate' && !url.search;
  if (!page && !url.pathname.startsWith('/_next/static/')) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      if (!page) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
      try {
        return await fetch(request);
      } catch (error) {
        const hit = await cache.match(request);
        if (hit) return hit;
        throw error;
      }
    })(),
  );
});
