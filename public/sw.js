const CACHE_NAME = 'nekopocket-cache-v5';

const BASE_PATH = new URL(self.registration.scope).pathname;
const CORE_ASSETS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.json`,
  `${BASE_PATH}icon.svg`,
  `${BASE_PATH}apple-touch-icon.png`,
  `${BASE_PATH}pwa-192x192.png`,
  `${BASE_PATH}pwa-512x512.png`,
  `${BASE_PATH}pwa-maskable-512x512.png`,
];

const IS_DEV_HOST =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname.startsWith('ais-dev-');

function isViteInternalUrl(url) {
  return (
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('import') ||
    url.searchParams.has('v')
  );
}

function hasValidMime(request, response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  const pathname = new URL(request.url).pathname.toLowerCase();

  // Never cache Vite HMR JS transforms as CSS stylesheets
  if (request.destination === 'style' || pathname.endsWith('.css')) {
    return ct.includes('text/css');
  }
  if (request.destination === 'script' || pathname.endsWith('.js')) {
    return ct.includes('javascript');
  }
  if (request.mode === 'navigate' || pathname.endsWith('.html')) {
    return ct.includes('text/html');
  }
  return true;
}

self.addEventListener('install', (event) => {
  if (IS_DEV_HOST) {
    self.skipWaiting();
    return;
  }

  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => {
              if (!res || !res.ok) return;
              const ct = (res.headers.get('content-type') || '').toLowerCase();
              if (url.endsWith('.html') && !ct.includes('text/html')) return;
              if (url.endsWith('.json') && !ct.includes('json')) return;
              return cache.put(url, res);
            })
            .catch(() => {})
        )
      );

      // Optional static-host stylesheet & script (only cached when served with true MIME types)
      await Promise.allSettled([
        fetch('${BASE_PATH}style.css', { cache: 'reload', headers: { Accept: 'text/css,*/*;q=0.1' } })
          .then((res) => {
            const ct = ((res && res.headers.get('content-type')) || '').toLowerCase();
            if (res && res.ok && ct.includes('text/css')) return cache.put('/style.css', res);
          })
          .catch(() => {}),
        fetch('${BASE_PATH}app.js', { cache: 'reload' })
          .then((res) => {
            const ct = ((res && res.headers.get('content-type')) || '').toLowerCase();
            if (res && res.ok && ct.includes('javascript')) return cache.put('/app.js', res);
          })
          .catch(() => {}),
      ]);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => IS_DEV_HOST || key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();

      if (IS_DEV_HOST) {
        const windowClients = await self.clients.matchAll({ type: 'window' });
        await self.registration.unregister();
        for (const client of windowClients) {
          if (client.url && 'navigate' in client) {
            client.navigate(client.url).catch(() => {});
          }
        }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept dev preview or Vite HMR requests
  if (IS_DEV_HOST || isViteInternalUrl(url)) return;

  // Network-first for HTML navigations so new deployments never load stale asset hashes
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && hasValidMime(request, networkResponse)) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('${BASE_PATH}index.html') || caches.match('/')))
    );
    return;
  }

  // Cache-first with strict MIME checking for static assets
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse && hasValidMime(request, cachedResponse)) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (networkResponse.type === 'basic' || networkResponse.type === 'cors') &&
            hasValidMime(request, networkResponse)
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
