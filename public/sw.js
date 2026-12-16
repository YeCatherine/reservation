/*
 * Service worker for the installed app (production builds only).
 *
 * It keeps the app shell (index.html and the built assets) so the app opens
 * offline. It never stores API answers: the booking screen keeps its own
 * copy of the client's schedule (src/booking/offline.ts), removed on
 * sign-out. Requests to other origins, the API included, pass straight
 * through.
 */
const SHELL = 'reservation-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const page = await fetch('/index.html', { cache: 'no-store' });
      const html = await page.clone().text();
      // The hashed scripts and styles the page loads first.
      const assets = [
        ...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
      ].map((m) => m[1]);
      await cache.put('/index.html', page);
      await cache.addAll([
        '/manifest.webmanifest',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        ...assets,
      ]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('reservation-shell') && n !== SHELL)
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

// Where supported, other origins skip the worker entirely.
self.addEventListener('install', (event) => {
  if (!('addRoutes' in event) || typeof URLPattern === 'undefined') return;
  const here = new URL(self.location.href);
  event.addRoutes({
    condition: {
      not: {
        urlPattern: new URLPattern({
          protocol: here.protocol.slice(0, -1),
          hostname: here.hostname,
          port: here.port,
        }),
      },
    },
    source: 'network',
  });
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Fresh page when online (and keep it); the kept page when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            response.ok &&
            response.headers.get('content-type')?.includes('text/html')
          ) {
            const copy = response.clone();
            void caches.open(SHELL).then((c) => c.put('/index.html', copy));
          }
          return response;
        })
        .catch(
          async () => (await caches.match('/index.html')) ?? Response.error()
        )
    );
    return;
  }

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    // Built files are named by content hash: a kept copy never goes stale.
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              void caches.open(SHELL).then((c) => c.put(request, copy));
            }
            return response;
          })
      )
    );
  }
  // Everything else (the mock API's /api, other files) goes to the network.
});
