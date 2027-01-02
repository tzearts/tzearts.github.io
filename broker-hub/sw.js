/* Service Worker — עבודה אופליין + קבלת עדכונים.
   קוד ותצוגה: cache קודם ורענון ברקע (stale-while-revalidate) — פתיחה מהירה
   גם בלי קליטה, ועדכונים מגיעים בפתיחה הבאה. אייקונים: cache בלבד.
   חשוב: להעלות את מספר הגרסה בכל שינוי בקבצים! */
var CACHE = 'broker-hub-v1.12.1';
var ASSETS = [
  './',
  './index.html',
  './guide.html',
  './guide/homes.webp',
  './guide/paste.webp',
  './guide/open.webp',
  './guide/prices.webp',
  './guide/client.webp',
  './guide/match.webp',
  './guide/ai-ask.webp',
  './guide/ai-list.webp',
  './guide/map.webp',
  './guide/sat.webp',
  './guide/list.webp',
  './guide/new.webp',
  './guide/publish.webp',
  './guide/backup.webp',
  './manifest.json',
  './css/styles.css',
  './js/store.js',
  './js/streets.js',
  './js/data.js',
  './js/ui.js',
  './js/screens.js',
  './js/app.js',
  './js/b7.js',
  './js/alerts.js',
  './js/checker.js',
  './js/finder.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './vendor/leaflet.js',
  './vendor/leaflet.css'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* כל קובץ בנפרד: כשל באחד לא מבטל את כל מצב האופליין,
         ו-cache:'reload' עוקף עותקים ישנים של הדפדפן */
      return Promise.allSettled(ASSETS.map(function (u) {
        return fetch(u, { cache: 'reload' }).then(function (res) {
          if (res && res.status === 200) return c.put(u, res);
        }).catch(function () { });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  /* רק דף האפליקציה עצמו; למדריך יש דף משלו */
  var isNav = e.request.mode === 'navigate' && !/guide\.html$/.test(url.pathname);
  var isCode = /\.(html|css|js)$/.test(url.pathname);

  if (isNav || isCode) {
    /* stale-while-revalidate: עונים מיד מה-cache ומרעננים ברקע */
    e.respondWith(
      caches.open(CACHE).then(function (c) {
        var key = isNav ? './index.html' : e.request;
        return c.match(key).then(function (hit) {
          var net = fetch(e.request).then(function (res) {
            if (res && res.status === 200 && res.type === 'basic') c.put(key, res.clone());
            return res;
          }).catch(function () { return hit; });
          return hit || net;
        });
      })
    );
    return;
  }

  /* שאר הקבצים (אייקונים, manifest): cache קודם, רשת כהשלמה.
     בלי נפילה ל-index.html — קובץ שנכשל לא הופך לדף HTML */
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var clone = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, clone); });
        }
        return res;
      });
    })
  );
});
