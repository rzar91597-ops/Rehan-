const CACHE_NAME = 'jarvis-offline-shell-v2';
const CORE_ASSETS = [
  '/',
  '/manifest.webmanifest?v=2',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && (k.startsWith('jarvis-offline-shell-') || k.includes('workbox-precache')))
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const isGoogleFont =
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isGoogleFont) return;

  if (
    sameOrigin &&
    (url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/live') ||
      url.pathname.startsWith('/auth/') ||
      url.pathname === '/offline-sw.js' ||
      url.pathname === '/dev-sw.js')
  ) {
    return;
  }

  // Network-First with Cache Fallback: always fresh when online, works offline when network drops
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors')) {
          const clone = resp.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(req, clone))
            .catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached =
          (await caches.match(req)) ||
          (await caches.match(req, { ignoreSearch: true }));
        if (cached) return cached;

        if (req.mode === 'navigate') {
          const shell =
            (await caches.match('/')) ||
            (await caches.match('/index.html'));
          if (shell) return shell;
        }
        return Response.error();
      })
  );
});
