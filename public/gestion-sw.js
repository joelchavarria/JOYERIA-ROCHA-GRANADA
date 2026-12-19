const cacheName = 'rocha-gestion-offline-v1';
self.addEventListener('install', event => { event.waitUntil(caches.open(cacheName).then(cache => cache.add('/gestion-offline.html'))); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/gestion-offline.html')));
  }
});
