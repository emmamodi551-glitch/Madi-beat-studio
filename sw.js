/* Madi Beat Studio — offline-capable service worker.
   The page itself is NETWORK-FIRST: every online visit fetches the
   freshest studio from the server and refreshes the cached copy, so
   an update (a new feature, a fix) reaches the device on the next
   visit instead of the phone being stuck on the first version it
   ever downloaded. The cached page is only served when the network
   is unreachable, so the studio — passcode gate included, since the
   gate is on-device code — still opens with zero internet connection.
   Static assets (icons, manifest, the MP3 encoder) stay cache-first:
   they rarely change and speed matters. Everything the producer
   saves (beats, takes, samples) already lives in the browser's own
   storage on the device, untouched by this worker. */
var CACHE = 'madi-beat-studio-v2';
var SHELL = [
  '../index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js'
];
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* a missed asset must not block install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});
function isPageRequest(request) {
  if (request.mode === 'navigate') return true;
  var url = new URL(request.url);
  return url.pathname.endsWith('/') || url.pathname.endsWith('/index.html') || url.pathname.endsWith('.html');
}
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  if (isPageRequest(event.request)) {
    /* Network-first for the studio page: fresh code wins whenever
       the device is online; the cache is the offline fallback. */
    event.respondWith(
      fetch(event.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy).catch(function () {}); });
        return res;
      }).catch(function () {
        return caches.match(event.request, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('../index.html');
        });
      })
    );
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(event.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy).catch(function () {}); });
        return res;
      }).catch(function () {
        throw new Error('offline and not cached');
      });
    })
  );
});
