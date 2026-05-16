/* ═══════════════════════════════════════════
   FireBot RC — Service Worker
   Caches the app shell for offline use.
   Network-first for Blynk API calls so
   sensor data is always live when online.
   ═══════════════════════════════════════════ */

const CACHE_NAME = 'firebot-v2';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Rajdhani:wght@400;500;600;700&display=swap'
];

/* ── INSTALL: cache app shell ── */
self.addEventListener('install', event => {
  console.log('[SW] Installing FireBot service worker...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(APP_SHELL).catch(err => {
        console.warn('[SW] Some assets failed to cache (fonts may need network):', err);
      });
    }).then(() => self.skipWaiting())
  );
});

/* ── ACTIVATE: clean old caches ── */
self.addEventListener('activate', event => {
  console.log('[SW] Activating FireBot service worker...');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.log('[SW] Deleting old cache:', k);
          return caches.delete(k);
        })
      )
    ).then(() => self.clients.claim())
  );
});

/* ── FETCH: strategy depends on request type ── */
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Blynk API calls → network-first (need live sensor data)
  if (url.hostname === 'blynk.cloud') {
    event.respondWith(
      fetch(event.request).catch(() => {
        // If offline, return a minimal "offline" JSON response
        return new Response(JSON.stringify({ offline: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // Google Fonts → cache-first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(event.request).then(cached => {
        return cached || fetch(event.request).then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        });
      })
    );
    return;
  }

  // App shell → cache-first, fallback to network then index.html
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type !== 'opaque') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Offline fallback → serve index.html
        return caches.match('./index.html');
      });
    })
  );
});
