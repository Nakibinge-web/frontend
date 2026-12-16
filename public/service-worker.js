// Catalog Plus PWA Service Worker
// Precaches the app shell & hashed Vite bundles for offline boot.
// API requests are intentionally NEVER cached here: offline reads/writes are
// strictly managed in IndexedDB for POS sales, adding products, and adding categories only.

const CACHE_PREFIX = 'stockpro-pwa-shell-';
const DEFAULT_SHELL_CACHE = `${CACHE_PREFIX}v4`;
const RUNTIME_STATIC_CACHE = 'stockpro-pwa-static-v4';
const FONT_CACHE = 'stockpro-pwa-fonts-v4';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/icons/icon-192.png',
  '/icons/cp-logo-nobg.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32x32.png',
  '/icons/favicon-16x16.png',
];

const FONT_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://cdnjs.cloudflare.com',
]);

async function resolvePrecacheList() {
  try {
    const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
    if (res && res.ok) {
      const json = await res.json();
      const assets = Array.isArray(json?.assets) && json.assets.length > 0
        ? Array.from(new Set([...CORE_ASSETS, ...json.assets]))
        : CORE_ASSETS;
      const version = json?.version ? `${CACHE_PREFIX}${json.version}` : DEFAULT_SHELL_CACHE;
      return { cacheName: version, assets };
    }
  } catch {
    // Dev server or offline install fallback
  }
  return { cacheName: DEFAULT_SHELL_CACHE, assets: CORE_ASSETS };
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const { cacheName, assets } = await resolvePrecacheList();
      const cache = await caches.open(cacheName);
      await Promise.allSettled(
        assets.map(async (asset) => {
          try {
            const req = new Request(asset, { cache: 'reload' });
            const resp = await fetch(req);
            if (resp && resp.ok) {
              await cache.put(asset, resp);
            }
          } catch {
            // Do not abort SW install if one optional asset fails
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const { cacheName } = await resolvePrecacheList();
      const validCaches = new Set([cacheName, RUNTIME_STATIC_CACHE, FONT_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (!validCaches.has(key)) {
            return caches.delete(key);
          }
          return null;
        })
      );
      await self.clients.claim();
    })()
  );
});

function isApiRequest(url) {
  return (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/sanctum') ||
    url.pathname.startsWith('/storage/')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET mutations (handled directly by app offline sync engine)
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle http(s)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache API endpoints or Sanctum routes
  if (isApiRequest(url)) return;

  // Stale-while-revalidate for Google Fonts & Font Awesome assets
  if (url.origin !== self.location.origin) {
    if (!FONT_ORIGINS.has(url.origin)) return;

    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((resp) => {
            if (resp && (resp.ok || resp.type === 'opaque')) {
              cache.put(request, resp.clone()).catch(() => {});
            }
            return resp;
          })
          .catch(() => null);

        return cached || (await networkPromise) || new Response('', { status: 504 });
      })
    );
    return;
  }

  // Never cache the service worker or precache manifest itself
  if (url.pathname === '/service-worker.js' || url.pathname === '/precache-manifest.json') {
    return;
  }

  const acceptHeader = request.headers.get('accept') || '';
  const isNavigation = request.mode === 'navigate' || acceptHeader.includes('text/html');

  // SPA navigation: network-first so online deployments update immediately,
  // falling back to cached /index.html so all routes work offline.
  if (isNavigation) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(RUNTIME_STATIC_CACHE).then((cache) => {
              cache.put('/index.html', copy).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;
          const cachedIndex = await caches.match('/index.html');
          if (cachedIndex) return cachedIndex;
          const cachedRoot = await caches.match('/');
          if (cachedRoot) return cachedRoot;
          return new Response(
            '<!doctype html><html><head><meta charset="utf-8"><title>Catalog Plus Offline</title></head><body style="font-family:sans-serif;padding:32px;text-align:center;"><h2>Catalog Plus is offline</h2><p>Please reconnect once to finish loading the app shell.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // Same-origin static assets (JS, CSS, images, icons, manifest): cache-first with background refresh
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(RUNTIME_STATIC_CACHE).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        event.waitUntil(networkFetch);
        return cachedResponse;
      }

      return networkFetch.then((resp) => resp || new Response('', { status: 504 }));
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Background Sync hook (Chromium) -> notify open app tabs to flush offline queue
self.addEventListener('sync', (event) => {
  if (event.tag === 'stockpro-offline-sync') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'SYNC_OFFLINE_QUEUE' });
        });
      })
    );
  }
});
