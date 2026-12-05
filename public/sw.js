const CACHE_NAME = 'school-attendance-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Network-first so updates always reach users; fall back to cache when offline.
  // APK downloads are always fetched fresh (no HTTP cache) so a new release is
  // never masked by a cached copy of an older build.
  const isApk = /\.apk(\?|$)/i.test(event.request.url);
  const fetchOpts = isApk ? { cache: 'no-store' } : undefined;
  event.respondWith(
    fetch(event.request, fetchOpts)
      .then((response) => {
        if (response && response.status === 200 && event.request.method === 'GET') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
