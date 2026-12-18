/* Botón «Instalar app» (PWA).
   - Chrome / Edge / Android: el navegador avisa que la app es instalable (beforeinstallprompt) y el botón
     abre el cuadro de instalación nativo.
   - iPhone / iPad (Safari): no existe ese aviso; el botón muestra los pasos «Compartir → Agregar a inicio».
   - Si la app ya se abrió instalada (modo standalone) o el navegador no permite instalarla, no se muestra nada.
   El botón aparece en la tarjeta de acceso y en la barra lateral del panel (encima de «Cerrar sesión»). */
(function () {
  var aviso = null;   // evento beforeinstallprompt guardado
  var ua = navigator.userAgent || '';
  var esIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function instalada() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }

  var css =
    '.pwa-btn{display:none;width:100%;align-items:center;justify-content:center;gap:9px;padding:12px;border-radius:12px;' +
    'font:600 .9rem/1.2 var(--disp,inherit);color:inherit;background:transparent;border:1px dashed rgba(255,255,255,.28);cursor:pointer;' +
    'transition:background .2s,border-color .2s,transform .15s}' +
    '.pwa-btn:hover{background:rgba(255,255,255,.06);border-color:var(--key,#FF7A3D)}' +
    '.pwa-btn:active{transform:scale(.98)}' +
    '.pwa-btn i{color:var(--key,#FF7A3D)}' +
    '.pwa-btn.pwa-ok{display:flex}' +
    '.login .pwa-btn{margin-top:12px}' +
    '.pwa-lateral{margin-top:12px}' +
    'html.tema-cliente .pwa-btn{border-color:rgba(255,255,255,.35)}' +
    '#pwaGuia{position:fixed;inset:0;z-index:5000;display:none;place-items:center;padding:18px;background:rgba(3,5,10,.72);backdrop-filter:blur(6px)}' +
    '#pwaGuia.show{display:grid}' +
    '#pwaGuia .pwa-caja{width:min(420px,100%);background:var(--surface,#141B2D);color:var(--ink,#EEF2FB);border:1px solid var(--line,rgba(255,255,255,.08));' +
    'border-radius:18px;padding:24px;box-shadow:0 30px 80px -20px rgba(0,0,0,.7);font-family:var(--body,Inter,system-ui,sans-serif)}' +
    '#pwaGuia h3{margin:0 0 6px;font:700 1.15rem/1.3 var(--disp,inherit)}' +
    '#pwaGuia p{margin:0 0 14px;color:var(--ink-soft,#AEB8D4);font-size:.9rem;line-height:1.5}' +
    '#pwaGuia ol{margin:0 0 18px;padding-left:22px;line-height:1.9;font-size:.95rem}' +
    '#pwaGuia ol i{color:var(--key,#FF7A3D);margin:0 3px}' +
    '#pwaGuia button{width:100%;padding:12px;border-radius:12px;border:0;font-weight:700;cursor:pointer;' +
    'background:linear-gradient(120deg,var(--key,#FF7A3D),var(--gold,#F5C04A));color:#1a0d05}';

  function montar() {
    if (instalada()) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    var html = '<i class="fa-solid fa-mobile-screen-button"></i> Instalar app';
    var b1 = document.createElement('button');
    b1.type = 'button'; b1.className = 'pwa-btn'; b1.id = 'btnInstalarApp'; b1.innerHTML = html;
    var login = document.getElementById('btnLogin');
    if (login && login.parentNode) login.parentNode.insertBefore(b1, login.nextSibling);

    var b2 = document.createElement('button');
    b2.type = 'button'; b2.className = 'pwa-btn pwa-lateral'; b2.id = 'btnInstalarAppPanel'; b2.innerHTML = html;
    var salir = document.getElementById('btnLogout');
    if (salir && salir.parentNode) salir.parentNode.insertBefore(b2, salir);

    var guia = document.createElement('div');
    guia.id = 'pwaGuia'; guia.setAttribute('role', 'dialog'); guia.setAttribute('aria-modal', 'true');
    guia.innerHTML = '<div class="pwa-caja"><h3>Instalar en tu iPhone o iPad</h3>' +
      '<p>Así tendrás la plataforma en tu pantalla de inicio, como una app.</p>' +
      '<ol><li>Abre esta página en <b>Safari</b>.</li>' +
      '<li>Toca <b>Compartir</b> <i class="fa-solid fa-arrow-up-from-bracket"></i> (abajo o arriba de la pantalla).</li>' +
      '<li>Elige <b>Agregar a pantalla de inicio</b> <i class="fa-regular fa-square-plus"></i>.</li>' +
      '<li>Toca <b>Agregar</b>.</li></ol>' +
      '<button type="button" id="pwaGuiaOk">Entendido</button></div>';
    document.body.appendChild(guia);
    guia.addEventListener('click', function (e) { if (e.target === guia || e.target.id === 'pwaGuiaOk') guia.classList.remove('show'); });

    var botones = [b1, b2];
    function mostrar(si) { botones.forEach(function (b) { b.classList.toggle('pwa-ok', !!si); }); }
    function alPulsar() {
      if (aviso) {
        var ev = aviso;
        aviso = null;
        ev.prompt();
        (ev.userChoice || Promise.resolve({})).then(function (r) {
          if (r && r.outcome === 'accepted') mostrar(false);
        }).catch(function () {});
        mostrar(false);   // el aviso del navegador solo se puede usar una vez; reaparece si vuelve a ofrecerlo
      } else if (esIOS) {
        guia.classList.add('show');
      }
    }
    botones.forEach(function (b) { b.addEventListener('click', alPulsar); });

    if (aviso) mostrar(true);
    else if (esIOS) mostrar(true);
    window.__PWA_MOSTRAR__ = mostrar;
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    aviso = e;
    if (window.__PWA_MOSTRAR__) window.__PWA_MOSTRAR__(true);
  });
  window.addEventListener('appinstalled', function () {
    aviso = null;
    if (window.__PWA_MOSTRAR__) window.__PWA_MOSTRAR__(false);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
