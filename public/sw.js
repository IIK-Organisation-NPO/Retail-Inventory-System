// public/sw.js
// Keeps a copy of the app's files so the page can open without internet.
const CACHE = 'spazanet-app-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Remove old copies when the version above changes
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only the app's own files. API calls (port 5000) are never cached here.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network first, so you always see your latest code while online
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const saved = await caches.match(request);
        if (saved) return saved;
        // Any page address (like /store-owner/sell) opens the React app
        if (request.mode === 'navigate') return caches.match('/');
        return Response.error();
      })
  );
});