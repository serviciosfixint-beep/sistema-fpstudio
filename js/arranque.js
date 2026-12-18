/* Arranque del frontend: obtiene la configuración pública (branding y efectos del landing) y luego carga
   la aplicación. La última configuración se guarda en este navegador, así las visitas siguientes abren al
   instante y se actualiza en segundo plano. También registra el service worker (app instalable / PWA). */
(function () {
  var CLAVE = 'fp_cfg_publica';
  var cache = null, cargada = false;
  try { cache = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) {}

  function titulo(c) { if (c && c.Nombre_Empresa) document.title = c.Nombre_Empresa + ' · Plataforma'; }
  function cargarApp() {
    if (cargada) return;
    cargada = true;
    var s = document.createElement('script');
    s.src = window.__APP_SRC__ || 'js/app.js';
    s.onerror = function () {
      var l = document.getElementById('loader');
      if (l) l.innerHTML = '<p style="color:#fff;font:500 15px/1.5 Inter,system-ui,sans-serif;text-align:center;padding:24px">' +
        'No se pudo cargar la plataforma. Revisa tu conexión y vuelve a intentarlo.<br><br>' +
        '<button onclick="location.reload()" style="padding:10px 18px;border-radius:10px;border:0;font-weight:600;cursor:pointer">Reintentar</button></p>';
    };
    document.body.appendChild(s);
  }

  window.__CFG__ = (cache && typeof cache === 'object') ? cache : {};
  titulo(window.__CFG__);
  if (cache) cargarApp();                         // visita repetida: abre ya con la configuración guardada
  var limite = setTimeout(cargarApp, 7000);       // primera visita: no espera más de 7 s

  window.API.llamar('apiConfig', []).then(function (c) {
    if (!c || typeof c !== 'object') return;
    try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch (e) {}
    if (!cargada) { window.__CFG__ = c; titulo(c); }
  }).catch(function () {}).then(function () { clearTimeout(limite); cargarApp(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
