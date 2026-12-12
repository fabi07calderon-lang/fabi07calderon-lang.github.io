const CACHE_NAME = 'mapas-scr-offline-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isMapTile =
    url.hostname.includes('google.com') && url.pathname.includes('/vt/') ||
    url.hostname.includes('openstreetmap.org');
  const isLeaflet = url.hostname.includes('unpkg.com') && url.pathname.includes('leaflet');
  const isSameOrigin = url.origin === self.location.origin;
  const isStaticAsset = isSameOrigin && url.pathname.endsWith('.js') && url.pathname.includes('master_gps_');

  if (!isSameOrigin && !isLeaflet && !isMapTile) return;

  // Tiles, Leaflet & hashed master_gps_*.js assets: Cache-first (saves mobile data & works 100% offline!)
  if (isMapTile || isLeaflet || isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req, { ignoreVary: true }).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((resp) => {
            if (resp && (resp.ok || resp.type === 'opaque')) {
              cache.put(req, resp.clone()).catch(() => {});
            }
            return resp;
          }).catch(() => cached || new Response('', { status: 504 }));
        })
      )
    );
    return;
  }

  // HTML map pages: Network-first bypassing HTTP cache when online (always fresh!), Cache fallback when offline
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      fetch(req, { cache: 'no-cache' })
        .then((resp) => {
          if (resp && resp.ok) {
            cache.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        })
        .catch(() =>
          cache.match(req, { ignoreSearch: true, ignoreVary: true }).then(
            (cached) => cached || new Response('Sin conexión y mapa no guardado aún.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
          )
        )
    )
  );
});
