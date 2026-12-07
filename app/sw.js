/* Clean Stream service worker.
 *
 * The app is static: a page, a stylesheet, a script, the ONNX backbone, the
 * head weights and the runtime. Cache them once and the app keeps working in a
 * bin room with no signal, which is the whole point of running on the device.
 * Cache-first, network as a fallback that also refreshes the cache.
 */
const CACHE = 'cleanstream-v1';
const CORE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './selftest_expected.json',
  './model/features.onnx',
  './model/head.json',
  './vendor/ort.min.js',
  './vendor/ort-wasm-simd-threaded.mjs',
  './vendor/ort-wasm-simd-threaded.wasm',
  './samples/manifest.json',
];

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

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
