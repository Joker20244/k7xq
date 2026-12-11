/* شركة جوكر — service worker
   بيخزّن كل حاجة الصفحة محتاجاها عشان تفتح من غير نت. */
var VERSION = 'joker-v3';
var CORE = [
  './',
  './index.html',
  './style2.css?v=37',
  './app.js?v=36',
  './data.js?v=36',
  './room3d.js?v=36',
  './manifest.json',
  './icon.svg',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&family=Lalezar&display=swap'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      return Promise.all(CORE.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { if (k !== VERSION) return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  /* الفيد لازم يفضل نت عشان يجيب الجديد؛ لو النت قطع نرجّع آخر حاجة متخزنة */
  var isFeed = url.hostname === 'api.github.com';
  if (isFeed) {
    e.respondWith(
      fetch(req).then(function (r) {
        var copy = r.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
        return r;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) {
          var copy = r.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return r;
      }).catch(function () {
        if (req.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});
