const CACHE_NAME = 'tempo-shell-v33';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './tokens.css',
  './styles.css',
  './lucian-ui.css',
  './manifest.json',
  './assets/tempo-icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-512-maskable.png',
  './assets/tempo-core.wasm',
  './js/wasm-bridge.js',
  './js/receipt-store.js',
  './js/receipt-scanner.js',
  './js/store.js',
  './js/tlu-extractor.js',
  './js/timetable-ocr.js',
  './js/importer-ui.js',
  './js/calendar-ui.js',
  './js/wallet-ui.js',
  './js/ledger-ui.js',
  './js/lucian-ui.js',
  './js/qr-svg.js',
  './js/family-sync.js',
  './js/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Refresh the cache-first WASM even when patching the same shell version.
      .then((cache) => cache.addAll(APP_SHELL_ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('tempo-shell-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isBinaryAsset = url.pathname.endsWith('.svg') || url.pathname.endsWith('.png');

  if (isBinaryAsset) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-First with Cache Fallback for HTML/CSS/JS/JSON (updates when online, 100% offline fallback)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }))
  );
});
