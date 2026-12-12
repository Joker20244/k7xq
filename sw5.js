/* شركة جوكر — service worker (نسخة التحديث)
   بيخزّن كل حاجة الصفحة محتاجاها عشان تفتح من غير نت،
   وبيجيب الصفحة من النت الأول عشان أي تحديث يوصل فورًا. */
var VERSION = 'joker-v22';
var CORE = [
  './',
  './index.html',
  './style3.css?v=50',
  './theme.css?v=2',
  './chat.css?v=4',
  './pixel.css?v=3',
  './theme.js?v=2',
  './app.js?v=51',
  './data.js?v=37',
  './presence.js?v=2',
  './chat.js?v=14',
  './pixel.js?v=2',
  './room3d.js?v=36',
  './manifest2.json',
  './icon.svg',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&family=El+Messiri:wght@500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Lalezar&display=swap'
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
    }).then(function () { return self.clients.claim(); }).then(function () {
      /* تحديث الصفحة مرة واحدة بعد الترقية عشان النسخة الجديدة تظهر فورًا */
      return self.clients.matchAll({ type: 'window' }).then(function (cs) {
        cs.forEach(function (c) { if (c.url && c.url.indexOf(location.origin) === 0) c.navigate(c.url).catch(function () {}); });
      });
    }).catch(function () {})
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var isWorker = url.hostname === 'joker-orders.17yh2h.workers.dev';
  if (isWorker) { e.respondWith(fetch(req)); return; }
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
  /* الصفحة نفسها: النت الأول، والكاش لو النت قطع */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'reload' }).then(function (r) {
        var copy = r.clone();
        caches.open(VERSION).then(function (c) { c.put('./index.html', copy); });
        return r;
      }).catch(function () { return caches.match('./index.html').then(function (hit) { return hit || caches.match('./'); }); })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) {
          var copy = r.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return r;
      }).catch(function () {});
    })
  );
});
