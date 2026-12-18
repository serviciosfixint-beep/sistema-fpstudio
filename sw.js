/* Service worker · FP Studio (PWA)
   - Archivos propios (HTML, CSS, JS, iconos): primero la red y, sin conexión, la copia guardada.
     Así cada publicación nueva se ve al abrir la app, y sin internet al menos abre la interfaz.
   - Librerías y tipografías de CDN: copia guardada con actualización en segundo plano.
   - La API de Apps Script y las subidas a Drive NUNCA pasan por la caché (son POST / otros dominios). */
var VERSION = '202612182112';
var CACHE = 'fpstudio-' + VERSION;
var NUCLEO = ['./', 'index.html', 'css/estilos.css', 'js/config.js', 'js/api.js', 'js/arranque.js', 'js/instalar.js', 'js/app.js',
  'manifest.webmanifest', 'iconos/icon-192.png', 'iconos/icon-512.png'];
var CDN = /^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(NUCLEO); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('fpstudio-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copia = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copia); }); }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
      });
    }));
    return;
  }

  if (CDN.test(req.url)) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (guardada) {
        var red = fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; })
          .catch(function () { return guardada || Response.error(); });
        return guardada || red;
      });
    }));
  }
});
