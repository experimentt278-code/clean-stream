/* Clean Stream service worker.
 *
 * The app is static: a page, a stylesheet, a script, the ONNX backbone, the
 * head weights and the runtime. Cache them once and the app keeps working in a
 * bin room with no signal, which is the whole point of running on the device.
 *
 * Strategy:
 *   - The page itself (HTML) is network-first, so a new deploy shows up on the
 *     next visit and falls back to the cached copy when there is no signal.
 *   - Everything else (model, wasm, script, styles) is cache-first and gets
 *     refreshed in the background when the network is available.
 */
const CACHE = 'cleanstream-v2';
const CORE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './selftest_expected.json',
  './model/features.onnx',
  './model/head.json',
  './vendor/ort.wasm.min.js',
  './vendor/ort-wasm-simd-threaded.mjs',
  './vendor/ort-wasm-simd-threaded.wasm',
  './samples/manifest.json',
];

const isPage = (req) => req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (isPage(req)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
