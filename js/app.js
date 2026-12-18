/* Generado por construir.js · 202612182101 — no editar a mano: se regenera desde Script.html */
(function () {
  if (document.readyState === 'loading') return;
  var orig = document.addEventListener;
  document.addEventListener = function (tipo, fn, op) {
    if (tipo === 'DOMContentLoaded' && document.readyState !== 'loading') { setTimeout(fn, 0); return; }
    return orig.call(this, tipo, fn, op);
  };
})();
/**************************************************************************************************
 * ESTUDIO AUDIOVISUAL · MARKETING — Web App (Google Apps Script)
 * ----------------------------------------------------------------------------------------------
 * Script.html · Lógica del frontend (landing, autenticación, panel por rol, CRUD y "tiempo real").
 *
 * Comunicación con el backend: API JSON de Apps Script por fetch (js/api.js), envuelta en gr().
 * "Tiempo real": Apps Script no tiene websockets → se hace POLLING cada REFRESH_MS milisegundos
 *   y, además, se refresca tras cada operación. Así los cambios de un usuario se propagan al resto.
 * Diálogos: modales propios (sin alert/confirm nativos, que fallan dentro del iframe de GAS).
 * Movimiento: GSAP + ScrollTrigger + Lenis (jsDelivr) a través del módulo MOTION (primer bloque de este archivo).
 **************************************************************************************************/

/* ============================ MOVIMIENTO · GSAP + Lenis ============================
 * Capa de animación de la interfaz. GSAP, ScrollTrigger y Lenis se cargan desde jsDelivr en Index.html.
 * - Si las librerías no cargan, o el usuario pidió "reducir movimiento" en su sistema, MOTION queda en modo
 *   "sin animación": todas sus funciones existen pero no hacen nada y la interfaz funciona igual (con las
 *   animaciones CSS de siempre).
 * - Nada queda oculto por error: cada animación termina limpiando sus estilos, y si algo falla al iniciar,
 *   Index.html retira la clase "gsap-on" a los 3 segundos.
 * - El "tiempo real" (polling) repinta las listas a menudo: solo se animan al entrar a una vista o justo
 *   después de que el usuario cambia de pestaña, filtro o tipo de vista (no en cada refresco automático). */
(function () {
  'use strict';
  var root = document.documentElement;
  var G = window.gsap, ST = window.ScrollTrigger, Lenis = window.Lenis;
  var M = { on: false, lenis: null };
  var noop = function () {};
  ['landing', 'entrarApp', 'vista', 'modal', 'toast', 'armar', 'bloqueo'].forEach(function (k) { M[k] = noop; });
  M.cortina = function (fn) { fn(); };
  M.cerrarModal = function (ov, fin) { fin(); };
  window.MOTION = M;
  if (!G || !root.classList.contains('gsap-on')) return;
  M.on = true;
  window.__MOTION_OK__ = true;
  if (ST) G.registerPlugin(ST);

  var mqMovil = window.matchMedia('(max-width:720px)');
  var punteroFino = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  var EXPO = 'expo.out';
  var LIMPIAR = 'opacity,visibility,transform';
  var visible = function (el) { return !!el && el.offsetParent !== null; };
  var $q = function (s, c) { return (c || document).querySelector(s); };
  var $qa = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  function seguro(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { /* la animación nunca rompe la app */ } }; }

  /* ---------- Desplazamiento suave (Lenis) ---------- */
  // Las zonas con desplazamiento propio (ventanas, menú lateral, chats, tablas anchas) se desplazan solas.
  function scrollPropio(node) {
    for (var el = node; el && el !== document.body && el !== root; el = el.parentElement) {
      if (el.nodeType !== 1) continue;
      if (el.hasAttribute('data-lenis-prevent')) return true;
      var cs = getComputedStyle(el);
      if (cs.position === 'fixed') return true;
      if (/(auto|scroll)/.test(cs.overflowY + ' ' + cs.overflowX) &&
          (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) return true;
    }
    return false;
  }
  if (Lenis) {
    try {
      var lenis = new Lenis({ lerp: 0.12, smoothWheel: true, wheelMultiplier: 1, allowNestedScroll: true, prevent: scrollPropio, autoRaf: false });
      M.lenis = lenis;
      G.ticker.add(function (t) { lenis.raf(t * 1000); });
      G.ticker.lagSmoothing(0);
      if (ST) lenis.on('scroll', ST.update);
    } catch (e) { M.lenis = null; }
  }
  // Con una ventana o el menú móvil abiertos, la página de fondo no se mueve.
  M.bloqueo = seguro(function () {
    if (!M.lenis) return;
    var sb = document.getElementById('sidebar');
    var bloquear = root.classList.contains('modal-open') || !!$q('.overlay.show') || !!(sb && sb.classList.contains('open') && mqMovil.matches);
    if (bloquear) M.lenis.stop(); else M.lenis.start();
  });
  try {
    var obs = new MutationObserver(M.bloqueo);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('DOMContentLoaded', function () {
      var sb = document.getElementById('sidebar'); if (sb) obs.observe(sb, { attributes: true, attributeFilter: ['class'] });
    });
  } catch (e) {}

  /* ---------- Barra de progreso de lectura (arriba del panel) ---------- */
  var barra = null;
  function progreso() {
    if (!barra) return;
    var max = Math.max(1, (document.scrollingElement || root).scrollHeight - window.innerHeight);
    var y = M.lenis ? M.lenis.scroll : window.scrollY;
    barra.style.transform = 'scaleX(' + Math.min(1, Math.max(0, y / max)).toFixed(4) + ')';
  }
  document.addEventListener('DOMContentLoaded', function () {
    barra = document.createElement('div'); barra.className = 'mx-progreso'; barra.setAttribute('aria-hidden', 'true');
    var app = document.getElementById('app'); if (app) app.appendChild(barra);
    if (M.lenis) M.lenis.on('scroll', progreso); else window.addEventListener('scroll', progreso, { passive: true });
    window.addEventListener('resize', progreso);
  });

  /* ---------- Landing e inicio de sesión ---------- */
  M.landing = seguro(function () {
    var L = document.getElementById('landing'); if (!L) return;
    var login = $q('.login', L), cuerpo = login ? $qa('.body > *', login).filter(visible) : [];
    var tl = G.timeline({ defaults: { ease: EXPO } });
    tl.fromTo($q('.lnav', L), { autoAlpha: 0, y: -18 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0)
      .fromTo($q('.eyebrow', L), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0.1)
      .fromTo(login, { autoAlpha: 0, y: 54, rotationX: 16, transformPerspective: 1100, transformOrigin: '50% 100%' },
                     { autoAlpha: 1, y: 0, rotationX: 0, duration: 1.15 }, 0.25)
      .fromTo(cuerpo, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.5)
      .fromTo($q('.hero-sub', L), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.9 }, 0.5)
      .fromTo($qa('.hero-stats .s', L), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.09 }, 0.65);
    tl.eventCallback('onComplete', function () { G.set([login].concat(cuerpo), { clearProps: 'transform' }); });
  });
  // Paralaje suave con el mouse: el fondo, el mensaje y la tarjeta de acceso se mueven a distinta profundidad.
  if (punteroFino) document.addEventListener('DOMContentLoaded', seguro(function () {
    var L = document.getElementById('landing'); if (!L) return;
    var capas = [[$q('.hero', L), -14, 1.06], [$q('.lead-col', L), 8], [$q('.login', L), -10]].filter(function (c) { return c[0]; });
    var mov = capas.map(function (c) {
      if (c[2]) G.set(c[0], { scale: c[2] });
      return { f: c[1], x: G.quickTo(c[0], 'x', { duration: 1.1, ease: 'power3.out' }), y: G.quickTo(c[0], 'y', { duration: 1.1, ease: 'power3.out' }) };
    });
    L.addEventListener('pointermove', function (e) {
      if (L.style.display === 'none') return;
      var nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5;
      mov.forEach(function (m) { m.x(nx * m.f * 2); m.y(ny * m.f * 2); });
    });
    L.addEventListener('pointerleave', function () { mov.forEach(function (m) { m.x(0); m.y(0); }); });
  }));

  // Cortina de cine al ingresar: dos franjas cierran la escena y se abren sobre el panel.
  M.cortina = function (fn) {
    var hecho = false;
    function seguir() { if (hecho) return; hecho = true; fn(); }
    try {
      var c = document.createElement('div'); c.className = 'mx-cortina'; c.setAttribute('aria-hidden', 'true');
      c.innerHTML = '<span class="a"></span><span class="b"></span>';
      document.body.appendChild(c);
      var a = c.firstChild, b = c.lastChild;
      setTimeout(seguir, 900);                       // por si la animación no corre (pestaña en segundo plano)
      G.timeline({ onComplete: function () { c.remove(); } })
        .fromTo([a, b], { scaleY: 0 }, { scaleY: 1, duration: 0.42, ease: 'power3.in' })
        .add(seguir)
        .to([a, b], { scaleY: 0, duration: 0.8, ease: 'expo.inOut', delay: 0.06 });
    } catch (e) { seguir(); }
  };

  M.entrarApp = seguro(function () {
    var tl = G.timeline({ defaults: { ease: EXPO } });
    if (!mqMovil.matches) {
      tl.fromTo($q('#sidebar .brand'), { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: 0.8, clearProps: LIMPIAR }, 0.1)
        .fromTo($qa('#navMenu > .navlink, #navMenu > .navgroup').filter(visible), { autoAlpha: 0, x: -22 },
                { autoAlpha: 1, x: 0, duration: 0.7, stagger: 0.035, clearProps: LIMPIAR }, 0.18);
      var pie = $qa('#sidebar > *').filter(visible).slice(-1);
      tl.fromTo(pie, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.7, clearProps: LIMPIAR }, 0.35);
    }
    tl.fromTo($q('.topbar'), { autoAlpha: 0, y: -16 }, { autoAlpha: 1, y: 0, duration: 0.7, clearProps: LIMPIAR }, 0.12);
  });

  /* ---------- Cambio de vista ---------- */
  var ITEMS = '.card, .vm-tile, .vl-item, .vg-grupo, .vista-tbl tbody tr, .kpi, .pf-card, .prog-fila';
  var reveal = [], ocultos = [];
  function matarReveal() {
    reveal.forEach(function (t) { try { t.kill(); } catch (e) {} });
    reveal = [];
    if (ocultos.length) { G.set(ocultos, { clearProps: LIMPIAR }); ocultos = []; }
  }
  function enPantalla(el) { var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }
  // Anima las fichas visibles en cascada; las de más abajo aparecen al llegar a ellas con el scroll.
  function entrarItems(lista, conScroll) {
    lista = lista.filter(visible);
    if (!lista.length) return;
    var arriba = [], abajo = [];
    lista.forEach(function (el) { (enPantalla(el) ? arriba : abajo).push(el); });
    if (arriba.length) {
      G.killTweensOf(arriba);
      G.fromTo(arriba.slice(0, 24), { autoAlpha: 0, y: 22, scale: 0.985 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: EXPO, stagger: { each: 0.035, from: 'start' }, clearProps: LIMPIAR });
    }
    if (conScroll && ST && abajo.length) {
      abajo = abajo.slice(0, 120);
      G.set(abajo, { autoAlpha: 0, y: 30 });
      ocultos = ocultos.concat(abajo);
      reveal = reveal.concat(ST.batch(abajo, {
        start: 'top bottom', once: true,
        onEnter: function (lote) {
          ocultos = ocultos.filter(function (x) { return lote.indexOf(x) === -1; });
          G.to(lote, { autoAlpha: 1, y: 0, duration: 0.7, ease: EXPO, stagger: 0.05, overwrite: true, clearProps: LIMPIAR });
        }
      }));
    }
  }
  // Título de la vista: cada palabra sube desde una máscara.
  function animarTitulo(h) {
    if (!h) return;
    var txt = h.textContent.trim(); if (!txt) return;
    h.setAttribute('aria-label', txt);
    h.innerHTML = txt.split(/\s+/).map(function (w) { return '<span class="mx-w" aria-hidden="true"><span>' + w.replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '</span></span>'; }).join(' ');
    G.fromTo($qa('.mx-w > span', h), { yPercent: 110 }, { yPercent: 0, duration: 0.75, ease: EXPO, stagger: 0.05 });
  }
  M.vista = seguro(function (view, id) {
    if (!view) return;
    matarReveal();
    if (M.lenis) M.lenis.scrollTo(0, { immediate: true, force: true });
    progreso();
    animarTitulo(document.getElementById('viewTitle'));
    G.fromTo('#viewSub', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.55, delay: 0.12, ease: EXPO, clearProps: LIMPIAR });
    if (id === 'vistaResumen') return;              // el Resumen tiene su propia entrada de KPIs y widgets
    var bloques = $qa(':scope > *', view).filter(visible).slice(0, 8);
    G.fromTo(bloques, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: EXPO, stagger: 0.06, clearProps: LIMPIAR });
    entrarItems($qa(ITEMS, view), true);
    M.armar(1800);                                  // los datos que lleguen enseguida también entran animados
  });

  /* ---------- Fichas nuevas tras una acción del usuario ---------- */
  var armadoHasta = 0, pendientes = [], rafPend = 0;
  M.armar = function (ms) { armadoHasta = Date.now() + (ms || 1500); };
  // Cambiar de pestaña, filtro, tipo de vista o página arma la animación de lo que se pinte enseguida.
  var ARMAN = '.vs-btn, .navlink, .tab, [data-tab], [data-filtro], [data-f], .chip, .seg button, .pg button, .pager button, .pf-pill, .pf-aviso';
  document.addEventListener('click', function (e) { var t = e.target; if (t && t.closest && t.closest(ARMAN)) M.armar(); }, true);
  document.addEventListener('change', function (e) { var t = e.target; if (t && t.closest && t.closest('.view') && /SELECT|INPUT/.test(t.tagName) && t.type !== 'file') M.armar(); }, true);
  var procesar = seguro(function () {
    rafPend = 0;
    var lote = pendientes.filter(function (el) { return el.isConnected && el.closest('.view.show') && !el.closest('#vistaResumen'); });
    pendientes = [];
    if (lote.length) entrarItems(lote, false);
  });
  document.addEventListener('DOMContentLoaded', function () {
    var main = $q('.main'); if (!main || !window.MutationObserver) return;
    new MutationObserver(function (muts) {
      if (Date.now() > armadoHasta) return;
      muts.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches(ITEMS)) pendientes.push(n);
          else if (n.querySelectorAll) pendientes = pendientes.concat($qa(ITEMS, n).slice(0, 60));
        });
      });
      if (pendientes.length && !rafPend) rafPend = requestAnimationFrame(procesar);
    }).observe(main, { childList: true, subtree: true });
  });

  /* ---------- Ventanas (modales) ---------- */
  M.modal = seguro(function (ov) {
    var md = ov.querySelector('.modal');
    G.killTweensOf([ov, md]);
    ov.classList.remove('mx-saliendo');
    G.fromTo(ov, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out', clearProps: 'opacity' });
    if (!md) return;
    if (mqMovil.matches) {
      G.fromTo(md, { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: EXPO, clearProps: 'transform' });
    } else {
      G.fromTo(md, { y: 34, scale: 0.95, opacity: 0, rotationX: -8, transformPerspective: 1000, transformOrigin: '50% 0%' },
        { y: 0, scale: 1, opacity: 1, rotationX: 0, duration: 0.6, ease: EXPO, clearProps: 'transform,opacity' });
    }
    var partes = $qa('.mhead, .mbody > *, .mfoot', md).filter(visible).slice(0, 10);
    G.fromTo(partes, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out', stagger: 0.035, delay: 0.08, clearProps: LIMPIAR });
  });
  // Al cerrar: la ventana deja de estar abierta al instante (clase "show"), y una copia visual
  // (clase "mx-saliendo", sin clics) hace una salida corta. Si se vuelve a abrir antes, la salida se cancela.
  M.cerrarModal = function (ov, fin) {
    var md = ov && ov.querySelector('.modal'), estaba = !!ov && ov.classList.contains('show');
    fin();
    if (!estaba || !md) return;
    try {
      G.killTweensOf([ov, md]);
      ov.classList.add('mx-saliendo');
      G.to(md, mqMovil.matches ? { yPercent: 100, duration: 0.26, ease: 'power2.in' } : { y: 18, scale: 0.97, opacity: 0, duration: 0.18, ease: 'power2.in' });
      G.to(ov, { opacity: 0, duration: 0.22, ease: 'power1.in', onComplete: function () {
        ov.classList.remove('mx-saliendo');
        G.set([ov, md], { clearProps: 'opacity,transform' });
      } });
    } catch (e) { ov.classList.remove('mx-saliendo'); }
  };

  /* ---------- Avisos (toasts) ---------- */
  M.toast = seguro(function (el) {
    var desde = mqMovil.matches ? { y: 40, opacity: 0, scale: 0.94 } : { x: 70, opacity: 0, scale: 0.92 };
    G.fromTo(el, desde, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.5)', clearProps: 'transform,opacity' });
    var ic = el.querySelector('i');
    if (ic) G.fromTo(ic, { scale: 0, rotation: -120 }, { scale: 1, rotation: 0, duration: 0.55, delay: 0.12, ease: 'back.out(2.6)', clearProps: 'transform' });
  });

  /* ---------- Botones magnéticos (solo con mouse) ---------- */
  if (punteroFino) {
    var MAG = '.btn-login, .btn-primary';
    document.addEventListener('pointerover', seguro(function (e) {
      var b = e.target.closest && e.target.closest(MAG);
      if (!b || b._mxMag) return;
      b._mxMag = true; b.classList.add('mx-mag');
      var qx = G.quickTo(b, 'x', { duration: 0.4, ease: 'power3.out' }), qy = G.quickTo(b, 'y', { duration: 0.4, ease: 'power3.out' });
      b.addEventListener('pointermove', function (ev) {
        if (b.disabled) return;
        var r = b.getBoundingClientRect();
        qx(Math.max(-6, Math.min(6, (ev.clientX - r.left - r.width / 2) * 0.18)));
        qy(Math.max(-4, Math.min(4, (ev.clientY - r.top - r.height / 2) * 0.3)));
      });
      b.addEventListener('pointerleave', function () { G.to(b, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)', overwrite: true }); });
    }));
  }
})();

(function () {
  'use strict';
  var MOTION = window.MOTION;

  /* ============================ CONFIGURACIÓN DEL FRONTEND ============================ */
  var REFRESH_MS = 15000;                  // Frecuencia base del "tiempo real" (pestaña en segundo plano o sin actividad)
  var REFRESH_ACTIVO_MS = 5000;            // Frecuencia mientras el usuario está usando la plataforma
  var MAX_PORTADA_MB = 5;                  // Límite de subida de portada
  var MAX_VIDEO_MB = 150;                  // Límite de subida de video directo a Drive (solicitudes y actividades)
  var TOKEN_KEY = 'estudio_token';         // Clave en sessionStorage (persiste tras recargar)

  // Imágenes del carrusel del landing. Puedes reemplazarlas por URLs de tu carpeta de Drive.
  var HERO_IMAGES = [
    'https://picsum.photos/seed/estudio-cam/1920/1080',
    'https://picsum.photos/seed/estudio-set/1920/1080',
    'https://picsum.photos/seed/estudio-edit/1920/1080',
    'https://picsum.photos/seed/estudio-color/1920/1080',
    'https://picsum.photos/seed/estudio-light/1920/1080'
  ];

  /* ============================ ESTADO GLOBAL ============================ */
  var SESSION = null;     // token de sesión
  var PERFIL = null;      // { id, nombre, rol, usuario }
  var DATA = {};          // último snapshot devuelto por cargarPanel()
  var pollTimer = null;   // referencia al setInterval
  var portadaPend = null; // { base64, nombre, mime, dataUrl } portada pendiente de subir
  var videoPend = null;   // { base64, nombre, mime } video mp4 pendiente de subir
  var imgsSolPend = [];  // imágenes pendientes (hasta 10, c/comentario) para la solicitud
  var videoSolPend = null; // video adjunto pendiente para la solicitud
  var imgsAtPend = [];   // imágenes pendientes para la respuesta al atender
  var videoAtPend = null; // video adjunto pendiente para la respuesta al atender
  var imgsReabPend = [];   // imágenes pendientes para la reapertura
  var videoReabPend = null; // video adjunto pendiente para la reapertura
  var idActSolAct = null; // actividad cuyo modal de solicitudes está abierto
  var _imgStore = {};      // imágenes por clave para el visor de galería
  var fotoPerfilPend = null; // foto de perfil pendiente de subir
  var quitarFotoPerfil = false; // marca para eliminar la foto actual
  var logoConfigPend = null; // logo de empresa pendiente de subir
  var quitarLogo = false; // marca para eliminar el logo
  var confirmCb = null;   // callback del modal de confirmación

  // Filtros / búsquedas activas (se respetan al repintar por polling)
  var fltr = { post: 'todos', postQ: '', cliQ: '', cli: 'activos', usrQ: '', sol: 'todas', miact: 'todas', grup: 'todas', cprod: 'todos', cprodQ: '', ccompraQ: '', cgastoQ: '', fact: 'todos', cfacturaQ: '', emp: 'todos', empQ: '' };

  /* ============================ ATAJOS / UTILIDADES ============================ */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ini(nombre) {
    var p = String(nombre || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
  }

  /* Llama a la API de Apps Script (js/api.js) y devuelve una promesa. Detecta sesión expirada de forma centralizada. */
  function gr(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    return window.API.llamar(fn, args).catch(function (err) {
      if (err && String(err.message).indexOf('SESION_EXPIRADA') !== -1) sesionExpirada();
      throw err;
    });
  }

  /* ============================ TOASTS ============================ */
  function toast(msg, tipo) {
    tipo = tipo || 'ok';
    var icon = tipo === 'err' ? 'fa-circle-exclamation' : (tipo === 'warn' ? 'fa-triangle-exclamation' : 'fa-circle-check');
    var el = document.createElement('div');
    el.className = 'toast ' + tipo;
    el.innerHTML = '<i class="fa-solid ' + icon + '"></i><span>' + esc(msg) + '</span>';
    $('#toasts').appendChild(el);
    MOTION.toast(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s, transform .3s';
      el.style.opacity = '0'; el.style.transform = 'translateX(40px)';
      setTimeout(function () { el.remove(); }, 320);
    }, 3200);
  }

  /* ============================ MODALES ============================ */
  // La ventana abierta más reciente queda siempre encima (p. ej. una confirmación sobre otra ventana).
  var zVentana = 1000;
  function abrir(id) { var o = $('#' + id); if (!o) return; o.style.zIndex = String(++zVentana); o.classList.add('show'); MOTION.modal(o); }
  function cerrar(id) { var o = $('#' + id); if (o) MOTION.cerrarModal(o, function () { o.classList.remove('show'); }); }
  function cerrarTodo() { $all('.overlay').forEach(function (o) { o.classList.remove('show'); }); }

  // Confirmación con promesa (reemplaza al confirm() nativo)
  function confirmar(titulo, texto, okLabel) {
    $('#confTitulo').textContent = titulo || 'Confirmar';
    $('#confTexto').textContent = texto || '¿Deseas continuar?';
    $('#btnConfirmOk').innerHTML = '<i class="fa-solid fa-check"></i> ' + esc(okLabel || 'Confirmar');
    abrir('ovConfirm');
    return new Promise(function (resolve) { confirmCb = resolve; });
  }

  /* ============================ HeroFX · CARRUSEL / VIDEO CON EFECTOS ============================
   * Motor único para el fondo del landing y para la vista previa de Configuración ▸ Efectos visuales.
   * crearHeroFX(root, dots, cfg) construye: escenario (imágenes + video opcional) → duotono → velo → capas FX.
   * - Transiciones: fundido, kenburns, alejamiento, deslizamiento, barrido, desenfoque (o aleatoria).
   * - Video: mp4 directo, YouTube, Vimeo o Drive. Si no reproduce en ~9 s, sigue el carrusel (respaldo).
   * - Se pausa con la pestaña oculta y respeta "reducir movimiento" (sin video, sin paralaje, solo fundidos).
   * ============================================================================================== */
  var REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TRANS_LIST = ['fundido', 'kenburns', 'alejamiento', 'deslizamiento', 'barrido', 'desenfoque'];
  var FX_CAPAS = ['vineta', 'grano', 'scanlines', 'destello', 'cine'];
  var heroLanding = null;

  function _clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }

  // Normaliza la configuración (de window.__CFG__ o del formulario) a valores seguros para el motor.
  function heroCfgDe(src) {
    src = src || {};
    var imgs = [];
    if (src.Hero_Imagenes) { try { imgs = JSON.parse(src.Hero_Imagenes) || []; } catch (e) { imgs = []; } }
    imgs = (imgs || []).filter(function (u) { return u; });
    var fxRaw = (src.Hero_FX == null) ? 'vineta,destello' : String(src.Hero_FX);
    var intv = parseInt(src.Hero_Intervalo, 10), velo = parseInt(src.Hero_Velo, 10);
    return {
      imagenes: imgs.length ? imgs : HERO_IMAGES,
      modo: src.Hero_Modo === 'video' ? 'video' : 'imagenes',
      transicion: (TRANS_LIST.indexOf(src.Hero_Transicion) !== -1) ? src.Hero_Transicion : 'aleatoria',
      intervalo: _clamp(isNaN(intv) ? 6 : intv, 3, 20),
      velo: _clamp(isNaN(velo) ? 75 : velo, 0, 95),
      video: String(src.Hero_Video_URL || '').trim(),
      fx: fxRaw.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; }),
      texto: (['palabras', 'maquina', 'fundido', 'ninguna'].indexOf(src.Hero_Texto_Anim) !== -1) ? src.Hero_Texto_Anim : 'palabras'
    };
  }

  // Convierte la URL configurada en una fuente reproducible (video nativo o reproductor embebido).
  function resolverVideo(url) {
    url = String(url || '').trim();
    if (!/^https:\/\//i.test(url)) return null;
    var m = url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
    if (m) return { tipo: 'iframe', src: 'https://www.youtube.com/embed/' + m[1] + '?autoplay=1&mute=1&controls=0&loop=1&playlist=' + m[1] + '&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1' };
    m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    if (m) return { tipo: 'iframe', src: 'https://player.vimeo.com/video/' + m[1] + '?background=1&autoplay=1&muted=1&loop=1' };
    if (/(?:drive|docs)\.google\.com/i.test(url)) {
      var id = _driveIdUrl(url);
      if (id) return { tipo: 'video', src: 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id) };
    }
    return { tipo: 'video', src: url };
  }

  function _el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function _cssUrl(u) { return String(u).replace(/["\\\n\r]/g, function (c) { return encodeURIComponent(c); }); }

  function crearHeroFX(root, dotsEl, cfg) {
    var st = { idx: -1, slides: [], timer: 0, prevTimer: 0, vidTimer: 0, video: null, conVideo: false, fin: false, raf: 0, ev: null, onMove: null, area: null };
    root.innerHTML = '';
    root.classList.remove('is-paused', 'con-video');
    if (dotsEl) { dotsEl.innerHTML = ''; dotsEl.style.display = ''; }
    root.style.setProperty('--veil', (cfg.velo / 100).toFixed(2));
    root.style.setProperty('--hero-dur', cfg.intervalo + 's');
    root.style.setProperty('--hero-kb', (cfg.intervalo + 1.4) + 's');

    var stage = _el('div', 'hero-stage');
    root.appendChild(stage);
    cfg.imagenes.forEach(function (src, i) {
      var s = _el('div', 'slide');
      s.style.backgroundImage = 'url("' + _cssUrl(src) + '")';
      stage.appendChild(s);
      st.slides.push(s);
      if (dotsEl && cfg.imagenes.length > 1) {
        var d = _el('button');
        d.type = 'button';
        d.setAttribute('aria-label', 'Imagen ' + (i + 1));
        d.innerHTML = '<b></b>';
        d.addEventListener('click', function () { ir(i, true); });
        dotsEl.appendChild(d);
      }
    });
    if (cfg.fx.indexOf('duotono') !== -1) root.appendChild(_el('div', 'hero-duo'));
    root.appendChild(_el('div', 'hero-veil'));
    FX_CAPAS.forEach(function (f) { if (cfg.fx.indexOf(f) !== -1) root.appendChild(_el('div', 'fx fx-' + f)); });

    function transicion() {
      if (REDUCE_MOTION) return 'fundido';
      return cfg.transicion === 'aleatoria' ? TRANS_LIST[Math.floor(Math.random() * TRANS_LIST.length)] : cfg.transicion;
    }
    function limpiar(s) { s.className = 'slide'; s.style.transform = ''; s.style.transformOrigin = ''; }
    function marcarDots(n) {
      if (!dotsEl) return;
      var ds = $all('button', dotsEl);
      ds.forEach(function (d, k) { d.classList.remove('on'); d.classList.toggle('seen', k < n); });
      if (ds[n]) { void ds[n].offsetWidth; ds[n].classList.add('on'); }
    }
    function programar() {
      clearTimeout(st.timer);
      if (st.fin || st.conVideo || st.slides.length < 2 || root.classList.contains('is-paused')) return;
      st.timer = setTimeout(function () { ir(st.idx + 1); }, cfg.intervalo * 1000);
    }
    function ir(i) {
      if (st.fin || !st.slides.length) return;
      var n = (i + st.slides.length) % st.slides.length;
      var prev = st.idx >= 0 ? st.slides[st.idx] : null;
      var cur = st.slides[n];
      if (prev === cur) { marcarDots(n); programar(); return; }
      var t = transicion();
      st.slides.forEach(function (s) { if (s !== prev && s !== cur) limpiar(s); });
      if (prev) {
        // Congela la escala actual (Ken Burns) para que la imagen saliente no "salte" al perder su animación.
        var tf = window.getComputedStyle ? getComputedStyle(prev).transform : '';
        prev.style.transform = (tf && tf !== 'none') ? tf : '';
        prev.className = 'slide is-prev' + (t === 'deslizamiento' ? ' out-deslizamiento' : '');
      }
      limpiar(cur);
      void cur.offsetWidth; // reinicia la animación de entrada
      if (t === 'kenburns' || t === 'alejamiento') {
        cur.style.transformOrigin = Math.round(20 + Math.random() * 60) + '% ' + Math.round(25 + Math.random() * 50) + '%';
      }
      cur.className = 'slide t-' + t + ' is-active';
      st.idx = n;
      clearTimeout(st.prevTimer);
      st.prevTimer = setTimeout(function () { if (prev && prev !== st.slides[st.idx]) limpiar(prev); }, 1400);
      marcarDots(n);
      programar();
    }

    // ---- Video de fondo ----
    function mostrarVideo(node) {
      if (st.fin || st.conVideo || node !== st.video) return;
      st.conVideo = true;
      clearTimeout(st.vidTimer); clearTimeout(st.timer);
      node.classList.add('on');
      root.classList.add('con-video');
      if (dotsEl) dotsEl.style.display = 'none';
    }
    function fallarVideo() {
      clearTimeout(st.vidTimer);
      if (st.video) { try { if (st.video.pause) st.video.pause(); } catch (e) {} if (st.video.parentNode) st.video.parentNode.removeChild(st.video); }
      st.video = null; st.conVideo = false;
      root.classList.remove('con-video');
      if (dotsEl) dotsEl.style.display = '';
      programar();
    }
    function iniciarVideo() {
      var v = resolverVideo(cfg.video);
      if (!v || REDUCE_MOTION) return;
      var node;
      if (v.tipo === 'iframe') {
        node = _el('iframe', 'hero-video');
        node.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
        node.setAttribute('tabindex', '-1');
        node.setAttribute('title', 'Video de fondo');
        node.addEventListener('load', function () { setTimeout(function () { mostrarVideo(node); }, 700); });
        node.src = v.src;
      } else {
        node = _el('video', 'hero-video');
        node.muted = true; node.defaultMuted = true; node.setAttribute('muted', '');
        node.loop = true; node.autoplay = true; node.playsInline = true; node.setAttribute('playsinline', '');
        node.preload = 'auto';
        node.addEventListener('playing', function () { mostrarVideo(node); });
        node.addEventListener('error', function () { if (node === st.video) fallarVideo(); });
        node.src = v.src;
      }
      stage.appendChild(node);
      st.video = node;
      if (node.play) { try { var p = node.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
      st.vidTimer = setTimeout(function () { if (!st.conVideo && node === st.video) fallarVideo(); }, 9000);
    }

    // ---- Paralaje (solo puntero fino y sin "reducir movimiento") ----
    var finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    if (cfg.fx.indexOf('paralaje') !== -1 && !REDUCE_MOTION && finePointer) {
      st.area = root.parentElement || root;
      st.onMove = function (e) {
        st.ev = e;
        if (st.raf) return;
        st.raf = requestAnimationFrame(function () {
          st.raf = 0;
          var r = st.area.getBoundingClientRect();
          if (!r.width || !r.height || !st.ev) return;
          var x = (st.ev.clientX - r.left) / r.width - 0.5, y = (st.ev.clientY - r.top) / r.height - 0.5;
          stage.style.transform = 'translate(' + (-x * 2.4).toFixed(2) + '%,' + (-y * 2.4).toFixed(2) + '%)';
        });
      };
      st.area.addEventListener('pointermove', st.onMove);
    }

    // ---- Pausa con la pestaña oculta ----
    function onVis() {
      if (document.hidden) { root.classList.add('is-paused'); clearTimeout(st.timer); }
      else { root.classList.remove('is-paused'); marcarDots(st.idx); programar(); }
    }
    document.addEventListener('visibilitychange', onVis);

    function destruir() {
      st.fin = true;
      clearTimeout(st.timer); clearTimeout(st.prevTimer); clearTimeout(st.vidTimer);
      if (st.raf) cancelAnimationFrame(st.raf);
      if (st.onMove && st.area) st.area.removeEventListener('pointermove', st.onMove);
      document.removeEventListener('visibilitychange', onVis);
      if (st.video) { try { if (st.video.pause) st.video.pause(); } catch (e) {} }
      root.innerHTML = '';
      root.classList.remove('is-paused', 'con-video');
      if (dotsEl) { dotsEl.innerHTML = ''; dotsEl.style.display = ''; }
    }

    cfg.imagenes.slice(1, 6).forEach(function (src) { var im = new Image(); im.src = src; });
    ir(0);
    if (cfg.modo === 'video' && cfg.video) iniciarVideo();
    return { destruir: destruir, ir: ir };
  }

  // Fondo del landing con la configuración pública inyectada por el servidor.
  function construirHero() {
    if (heroLanding) heroLanding.destruir();
    var hero = $('#hero'); if (!hero) return;
    heroLanding = crearHeroFX(hero, $('#heroDots'), heroCfgDe(window.__CFG__ || {}));
  }
  function detenerHero() { if (heroLanding) { heroLanding.destruir(); heroLanding = null; } }

  /* ---- Animación del título (palabra por palabra · máquina de escribir · fundido) ---- */
  function animarTitulo(el, modo) {
    if (!el) return;
    if (el._hxTimer) { clearInterval(el._hxTimer); el._hxTimer = 0; }
    if (el._hxEnd) { clearTimeout(el._hxEnd); el._hxEnd = 0; }
    if (el._hxHtml == null || el._hxSrc !== el.getAttribute('data-src')) { el._hxHtml = el.innerHTML; el._hxSrc = el.getAttribute('data-src'); }
    el.innerHTML = el._hxHtml;
    el.classList.remove('hx-fade');
    if (REDUCE_MOTION || modo === 'ninguna') return;
    if (modo === 'fundido') { void el.offsetWidth; el.classList.add('hx-fade'); return; }
    if (modo === 'maquina') {
      var full = el.textContent, html = el._hxHtml, i = 0;
      var txt = document.createTextNode(''), caret = _el('span', 'hx-caret');
      el.textContent = ''; el.appendChild(txt); el.appendChild(caret);
      var paso = _clamp(Math.round(1500 / Math.max(1, full.length)), 22, 60);
      el._hxEnd = setTimeout(function () {
        el._hxTimer = setInterval(function () {
          i++; txt.nodeValue = full.slice(0, i);
          if (i >= full.length) {
            clearInterval(el._hxTimer); el._hxTimer = 0;
            el._hxEnd = setTimeout(function () { el.innerHTML = html; }, 1100);
          }
        }, paso);
      }, 300);
      return;
    }
    // Palabra por palabra: cada palabra sube desde una máscara, en secuencia (70 ms entre palabras).
    var n = 0;
    (function envolver(node, grad) {
      Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
        if (ch.nodeType === 3) {
          var frag = document.createDocumentFragment();
          ch.nodeValue.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = _el('span', 'hx-w'), inner = _el('span', grad ? 'grad' : '');
            inner.textContent = part;
            inner.style.setProperty('--i', n++);
            w.appendChild(inner); frag.appendChild(w);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1) {
          envolver(ch, grad || ch.tagName === 'EM');
        }
      });
    })(el, false);
  }

  /* ---- Contador animado (ease-out cúbico). fmt(valor) devuelve el texto a mostrar. ---- */
  function contar(el, hasta, fmt, dur) {
    if (!el) return;
    if (el._cnt) cancelAnimationFrame(el._cnt);
    if (REDUCE_MOTION || !isFinite(hasta) || hasta === 0) { el.textContent = fmt(hasta); return; }
    var t0 = 0; dur = dur || 900;
    el.textContent = fmt(0);
    el._cnt = requestAnimationFrame(function paso(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(p < 1 ? hasta * e : hasta);
      el._cnt = p < 1 ? requestAnimationFrame(paso) : 0;
    });
  }

  // Estadísticas del landing ("+120", "35", "98%"): cuentan desde cero al cargar.
  function contarStatsLanding() {
    $all('#landing [data-count]').forEach(function (b) {
      var m = String(b.getAttribute('data-count')).match(/^(\D*)(\d+)(\D*)$/);
      if (!m) return;
      var pre = m[1], num = parseInt(m[2], 10), suf = m[3];
      contar(b, num, function (v) { return pre + Math.round(v) + suf; }, 1100);
    });
  }

  // Golpe de la claqueta (al cargar y al pulsar Entrar).
  function golpeClaqueta() {
    var c = $('#clap'); if (!c || REDUCE_MOTION) return;
    c.classList.remove('snap'); void c.offsetWidth; c.classList.add('snap');
  }

  // Secuencia completa del landing: fondo + título + contadores + claqueta.
  function introLanding() {
    aplicarBrandingLanding();
    construirHero();
    var cfg = heroCfgDe(window.__CFG__ || {});
    animarTitulo(document.querySelector('.hero-title'), cfg.texto);
    setTimeout(contarStatsLanding, 650);
    setTimeout(golpeClaqueta, 950);
    MOTION.landing();
  }

  /* Relojito timecode del landing (decorativo) */
  function relojTimecode() {
    setInterval(function () {
      var d = new Date();
      var hh = String(d.getHours()).padStart(2, '0');
      var mm = String(d.getMinutes()).padStart(2, '0');
      var ss = String(d.getSeconds()).padStart(2, '0');
      var ff = String(Math.floor(d.getMilliseconds() / 40)).padStart(2, '0');
      var el = $('#tcClock'); if (el) el.textContent = hh + ':' + mm + ':' + ss + ':' + ff;
    }, 40);
  }

  /* ============================ AUTENTICACIÓN ============================ */
  function mostrarError(msg) {
    var e = $('#loginErr'); e.textContent = msg; e.classList.add('show');
    setTimeout(function () { e.classList.remove('show'); }, 4200);
  }

  // Deja el botón "Entrar" listo para usarse (tras un error, al cerrar sesión o si la sesión expira).
  var loginEnCurso = false;
  function restaurarBotonLogin() {
    loginEnCurso = false;
    var btn = $('#btnLogin'); if (!btn) return;
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-clapperboard"></i> Entrar';
  }
  function hacerLogin() {
    if (loginEnCurso) return;                      // evita dobles envíos (doble clic o Enter repetido)
    var usuario = $('#usuario').value.trim();
    var password = $('#password').value;
    if (!usuario || !password) { mostrarError('Ingresa usuario y contraseña.'); return; }
    golpeClaqueta();
    var btn = $('#btnLogin'); btn.disabled = true; loginEnCurso = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando…';

    // Credenciales y panel llegan en la misma respuesta: el dashboard se pinta sin una segunda espera.
    gr('loginConPanel', usuario, password).then(function (r) {
      if (!r || !r.ok) {
        mostrarError((r && r.msg) || 'No se pudo iniciar sesión.');
        restaurarBotonLogin();
        return;
      }
      SESSION = r.token; PERFIL = r.perfil;
      try { sessionStorage.setItem(TOKEN_KEY, SESSION); } catch (e) {}
      $('#password').value = '';                  // la contraseña no queda escrita en el formulario oculto
      // Cortina de cine (si hay animación): cierra la escena del acceso y se abre sobre el panel.
      MOTION.cortina(function () {
        entrarAlPanel(r.panel);
        restaurarBotonLogin();                    // listo para el próximo ingreso tras cerrar sesión
      });
    }).catch(function (err) {
      mostrarError((err && err.message) || 'Error de conexión.');
      restaurarBotonLogin();
    });
  }

  /* Limpia todo lo que pertenece a la sesión actual (datos, memorias, avisos, filtros y ventanas abiertas),
   * para que el siguiente usuario que ingrese en esta misma pestaña empiece desde cero. */
  function limpiarSesionLocal() {
    detenerSync();
    panelEnVuelo = false; panelPendiente = false; syncFallos = 0; ultimaSync = 0;
    verVistasAbiertas = ''; firmaSonidos = ''; detalleClave = ''; verClienteAbierto = '';
    SESSION = null; PERFIL = null; DATA = {};
    borrarPanelLocal(); panelSeq = 0; panelAplicado = 0; ultimoPanelCompleto = 0;
    notifPrimed = false; prevTareaIds = {}; prevSolIds = {}; prevGrupIds = {}; prevGrupMsgs = {}; prevGrupNL = {};
    SONIDOS = sonidosVacios(); audioSrc = sonidosVacios(); audioEls = {}; notifVistos = null; sonidosListos = false;
    VISTAS = {}; vistasDeServidor = false; clearTimeout(vistasTimer); prevSolResp = {}; solVerAbierta = '';
    swrBorrar(); precargaSecTs = 0; clearTimeout(precargaSecTimer); areaActual = ''; areaSig = '';
    chatGrupAbierto = null; IM = { uid: '', filtro: '', pag: 1 }; TA = { modo: '', id: '', t: null, seq: 0 }; AV_INT = {}; AV_INT_PEND = {}; try { sessionStorage.removeItem(AV_INT_KEY); } catch (e) {} cronoFiltroCli = ''; ARCH = {}; posterPrecargado = {}; fltr.cli = 'activos'; fltr.cliQ = '';
    ['posts', 'sol', 'miact', 'grup'].forEach(function (k) { FAV[k] = Object.assign({}, FAV_DEF); }); try { sessionStorage.removeItem(FAV_KEY); } catch (e) {}
    try { $('#buscarCliente').value = ''; } catch (e) {}
    try { cancelarGrabacion(); } catch (e) {}
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
    $all('.overlay.show').forEach(function (o) { o.classList.remove('show'); });
    try { cerrarVisor(); } catch (e) {}
    try { document.documentElement.classList.remove('modal-open'); } catch (e) {}
    reiniciarDashboard();
  }
  // Tema editorial de la sesión del cliente (negro, títulos grandes, portafolio).
  function temaCliente(on) {
    document.documentElement.classList.toggle('tema-cliente', !!on);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', on ? '#000000' : '#080B14');
  }
  function volverAlLogin() {
    temaCliente(false);
    $('#app').classList.remove('show');
    $('#landing').style.display = '';
    restaurarBotonLogin();
    introLanding();
  }

  function sesionExpirada() {
    limpiarSesionLocal();
    volverAlLogin();
    toast('Tu sesión expiró. Vuelve a ingresar.', 'warn');
  }

  function cerrarSesion() {
    if (SESSION) gr('logout', SESSION).catch(function () {});
    limpiarSesionLocal();
    $('#usuario').value = ''; $('#password').value = '';
    volverAlLogin();
    toast('Sesión cerrada.', 'ok');
  }

  /* ============================ ENTRADA AL PANEL ============================ */
  function entrarAlPanel(panelInicial, desdeCache) {
    detenerHero();
    $('#landing').style.display = 'none';
    $('#app').classList.add('show');
    temaCliente(PERFIL && PERFIL.rol === 'Cliente');
    MOTION.entrarApp();

    // Caja de usuario
    pintarAvatarSidebar();
    $('#uNombre').textContent = PERFIL.nombre;
    pintarRolSidebar();

    construirMenuPorRol();
    aplicarEtiquetasPorRol();
    cargarVistasLocal();
    montarSelectoresVista();
    montarFiltrosAv();
    pintarDashSkeleton();

    // Vista inicial
    var primera = $('#navMenu .navlink:not(.hide)');
    irAVista(primera ? primera.getAttribute('data-view') : 'vistaResumen');

    // Primera carga: si el panel ya vino con el ingreso (o desde la copia local), se pinta al instante.
    if (panelInicial && panelInicial.tareas) {
      aplicarPanel(panelInicial, desdeCache);
      if (!desdeCache) { ultimaSync = Date.now(); estadoSync('ok'); }
    } else {
      refrescarPanel(true);
    }
    cargarSonidos();
    iniciarSync();
  }

  // Muestra solo los enlaces permitidos para el rol; oculta botones según permisos
  function construirMenuPorRol() {
    $all('#navMenu .navlink').forEach(function (a) {
      var roles = (a.getAttribute('data-roles') || '').split(',');
      a.classList.toggle('hide', roles.indexOf(PERFIL.rol) === -1);
    });
    // Oculta el grupo desplegable completo si el rol no tiene acceso.
    $all('#navMenu .navgroup').forEach(function (g) {
      if (!g.getAttribute('data-roles')) return;
      var roles = g.getAttribute('data-roles').split(',');
      g.classList.toggle('hide', roles.indexOf(PERFIL.rol) === -1);
    });
    var esGestor = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || PERFIL.rol === 'Coordinador';
    // Crear producciones: coordinador (o Asistente del área), administradores e integrantes con el permiso.
    $('#btnNuevaTarea').style.display = (esGestor || PERFIL.puedeCrearProd) ? '' : 'none';
    // Asignaciones: solo administradores y el Jefe del Área (o su Asistente).
    var asig = puedeAsignarUI();
    $all('#navMenu [data-view="vistaAsignaciones"]').forEach(function (a) { if (!asig) a.classList.add('hide'); });
    if ($('#btnNuevaAsignacion')) $('#btnNuevaAsignacion').style.display = asig ? '' : 'none';
    // Coordinador sin área: sus producciones pasan por la aprobación de un Jefe de Área.
    $('#btnNuevaTarea').innerHTML = esCoordSinArea() ? '<i class="fa-solid fa-paper-plane"></i> Nueva producción' : '<i class="fa-solid fa-plus"></i> Nueva tarea';
    $('#btnNuevaTarea').title = esCoordSinArea() ? 'Se envía para aprobación a un Jefe de Área o a un integrante con permiso asignado al cliente' : '';
    // Nueva actividad interna: coordinador (para sí mismo) y admin (asigna a un coordinador)
    var esGestorInterno = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || PERFIL.rol === 'Coordinador';
    if ($('#btnNuevaMiActividad')) $('#btnNuevaMiActividad').style.display = (esGestorInterno || PERFIL.rol === 'Diseñador' || PERFIL.rol === 'Contabilidad') ? '' : 'none';
    // Clientes: el coordinador solo los visualiza; crear y editar es de administradores.
    var esAdm = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    if ($('#btnNuevoCliente')) $('#btnNuevoCliente').style.display = esAdm ? '' : 'none';
    // Módulos de área: administradores ven todos; el resto del equipo solo el de su área.
    $all('#navMenu [data-area]').forEach(function (a) {
      if (!esAdm && a.getAttribute('data-area') !== (PERFIL.area || '')) a.classList.add('hide');
    });
    var gA = $('#grpAreas');
    if (gA) {
      var hayArea = $all('[data-area]', gA).some(function (a) { return !a.classList.contains('hide'); });
      if (!hayArea) gA.classList.add('hide');
      $('#lblAreas').textContent = esAdm ? 'Áreas' : 'Mi área';
    }
    if ($('#btnNuevaGrupal')) $('#btnNuevaGrupal').style.display = esGestorInterno ? '' : 'none';
    // Filtro "Coordinadores" en Solicitudes: solo administradores / superadmin
    var esAdminSol = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    if ($('#chipCoords')) $('#chipCoords').style.display = esAdminSol ? '' : 'none';
    actualizarNavAlmacen();
  }

  function puedeAsignarUI() { return !!PERFIL && (PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || !!PERFIL.puedeAsignar); }
  // Textos que cambian según el rol (ej. el cliente ve "Mis publicaciones")
  function aplicarEtiquetasPorRol() {
    var esCliente = PERFIL.rol === 'Cliente';
    var lbl = $('#navMenu [data-label-cliente]');
    if (lbl) lbl.textContent = esCliente ? lbl.getAttribute('data-label-cliente') : lbl.getAttribute('data-label-default');
    $('#postsTitulo').textContent = esCliente ? 'Mis producciones' : 'Producciones';
    $('#postsSub').textContent = esCliente ? 'Resultados de tus campañas' : 'Avance de cada pieza';
  }

  /* ============================ NAVEGACIÓN ENTRE VISTAS ============================ */
  var TITULOS = {
    vistaResumen: ['Resumen', 'Vista general de la operación'],
    vistaPosts: ['Producciones', 'Avance de cada pieza'],
    vistaMisActividades: ['Mis Actividades', 'Actividades internas asignadas y propias'],
    vistaClientes: ['Clientes', 'Empresas y marcas registradas'],
    vistaUsuarios: ['Usuarios', 'Equipo del estudio'],
    vistaAsignaciones: ['Asignaciones', 'Clientes por diseñador'],
    vistaSolicitudes: ['Solicitudes', 'Coordinación interna'],
    vistaPerfil: ['Mi perfil', 'Tu cuenta, acceso y foto'],
    vistaConfiguracion: ['Configuración', 'Datos e identidad de la empresa'],
    vistaInicio: ['Inicio', 'Texto y carrusel de la pantalla de inicio'],
    vistaEfectos: ['Efectos visuales', 'Carrusel, video de fondo y animaciones'],
    vistaSuperAdmin: ['SuperAdmin', 'Licencia, enlace de acceso y sonidos del sistema'],
    vistaGrupales: ['Actividades Grupales', 'Chats de trabajo del equipo'],
    vistaContProductos: ['Productos y servicios', 'Catálogo de la empresa con su costo base'],
    vistaContCompras: ['Compras', 'Adquisición de productos (egresos)'],
    vistaContGastos: ['Gastos', 'Servicios contratados (egresos)'],
    vistaContFacturas: ['Facturación', 'Facturas emitidas (ingresos)'],
    vistaContCalculos: ['Cálculos Contables', 'Resumen mensual de egresos, ingresos y utilidad'],
    vistaRH: ['Recursos Humanos', 'Registro de empleados de la empresa'],
    vistaAlmacen: ['Almacenamiento', 'Espacio de los discos de las PCs de la red'],
    vistaCliProg: ['Programaciones', 'Actividades que programaste con el estudio']
  };
  function irAVista(id) {
    id = String(id || 'vistaResumen');
    var areaSel = id.indexOf('area:') === 0 ? id.slice(5) : '';
    $all('.view').forEach(function (v) { v.classList.toggle('show', v.id === (areaSel ? 'vistaArea' : id)); });
    $all('#navMenu .navlink').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-view') === id); });
    // Si la vista activa está dentro de un menú desplegable, lo deja abierto.
    var act = $('#navMenu .navlink.active');
    if (act) { var g = act.closest('.navgroup'); if (g) g.classList.add('open'); }
    var t = TITULOS[id] || ['', ''];
    if (areaSel) { var defA = areaDefUI(areaSel); t = [defA ? defA.etiqueta : areaSel, defA ? defA.descripcion : '']; }
    $('#viewTitle').textContent = (id === 'vistaPosts' && PERFIL && PERFIL.rol === 'Cliente') ? 'Mis producciones' : t[0];
    $('#viewSub').textContent = t[1];
    // Bajadas propias de la sesión del cliente.
    if (esClienteUI()) {
      var subCli = { vistaResumen: 'Tus producciones, aprobaciones y programaciones con el estudio', vistaPosts: 'Tu portafolio con el estudio, por plataforma',
        vistaCliProg: 'Sesiones, reuniones y entregas que agendaste con el estudio', vistaPerfil: 'Tus datos de acceso' }[id];
      if (subCli) $('#viewSub').textContent = subCli;
    }
    if (id === 'vistaPerfil') { cargarFormPerfil(); pintarAjustePantalla(); }
    if (id === 'vistaConfiguracion') cargarFormConfig();
    if (id === 'vistaInicio') cargarFormInicio();
    if (id === 'vistaSuperAdmin') cargarFormSuperAdmin();
    if (id.indexOf('vistaCont') === 0) cargarCont();
    if (id === 'vistaRH') cargarRHUI();
    if (id === 'vistaAlmacen') pintarAlmacen();
    if (id === 'vistaCliProg') pintarCliProg();
    // Efectos visuales: la vista previa solo corre mientras la vista está abierta.
    if (areaSel) { areaActual = areaSel; areaAnimados = {}; areaSig = ''; cargarArea(areaSel, true); }
    else areaActual = '';
    if (id === 'vistaEfectos') cargarFormEfectos();
    else if (fxPrev) { fxPrev.destruir(); fxPrev = null; }
    // Resumen: cada visita vuelve a reproducir la entrada de KPIs y widgets (una sola vez por visita).
    if (id === 'vistaResumen') { dashAnimados = {}; dashKpiAnimado = false; dashSig = ''; pintarDashboard(); }
    cerrarMenuMovil();
    MOTION.vista($('#' + (areaSel ? 'vistaArea' : id)), id);
  }

  /* ============================ POLLING / CARGA DE DATOS ============================ */
  /* ---------- Carga del panel (rápida) ----------
   * - El polling envía la versión de los datos que ya tiene: si nada cambió, el servidor responde
   *   "sinCambios" sin leer la hoja y no se repinta nada.
   * - Cada 2 minutos se pide el panel completo igual (por si alguien editó la hoja a mano).
   * - Si llegan respuestas fuera de orden, se descarta la más vieja.
   * - El último panel se guarda en esta pestaña (sessionStorage) para mostrarlo al instante al recargar. */
  var panelSeq = 0, panelAplicado = 0, ultimoPanelCompleto = 0;
  function aplicarPanel(d, desdeCache) {
    DATA = d || {};
    if (!desdeCache && DATA.prefVistas) aplicarVistasServidor(DATA.prefVistas);
    if (!desdeCache) ultimoPanelCompleto = Date.now();
    if (PERFIL && DATA.perfil) {
      PERFIL.puedeAprobar = !!DATA.perfil.puedeAprobar;
      var areaAntes = PERFIL.area || '', sinAreaAntes = !!PERFIL.sinArea;
      var firmaPermAntes = [PERFIL.rol, !!PERFIL.puedeAsignar, !!PERFIL.puedeCrearProd, !!PERFIL.esAsistenteArea].join('|');
      ['area', 'cargo', 'esJefeArea', 'esAsistenteArea', 'nombre', 'foto', 'sinArea', 'verAlmacen', 'rol', 'rolBase', 'puedeAsignar', 'puedeCrearProd', 'puedeReportar'].forEach(function (k) { if (DATA.perfil[k] !== undefined) PERFIL[k] = DATA.perfil[k]; });
      // Designación de Asistente o permisos cambiados por un administrador: el menú se ajusta en vivo.
      if ([PERFIL.rol, !!PERFIL.puedeAsignar, !!PERFIL.puedeCrearProd, !!PERFIL.esAsistenteArea].join('|') !== firmaPermAntes) { construirMenuPorRol(); aplicarEtiquetasPorRol(); }
      actualizarNavAlmacen();
      if ((PERFIL.area || '') !== areaAntes || !!PERFIL.sinArea !== sinAreaAntes) construirMenuPorRol();
      pintarRolSidebar();
    }
    pintarTodo();
    if (!desdeCache) { guardarPanelLocal(); programarPrecargaHistorial(); programarPrecargaChats(); programarPrecargaArchivos(); programarPrecargaSecciones(); }
  }
  // Una sola consulta a la vez: si llega otra mientras tanto (p. ej. tras guardar algo), se repite al terminar.
  var panelEnVuelo = false, panelPendiente = false, ultimaSync = 0, syncFallos = 0;
  function refrescarPanel(conSpinner) {
    if (!SESSION) return;
    if (panelEnVuelo && !conSpinner) { panelPendiente = true; return; }
    panelEnVuelo = true; ultimoIntento = Date.now();
    var seq = ++panelSeq;
    var ver = (DATA && DATA.ver && Date.now() - ultimoPanelCompleto < 120000) ? DATA.ver : '';
    estadoSync('cargando');
    gr('cargarPanel', SESSION, ver).then(function (d) {
      ultimaSync = Date.now(); syncFallos = 0; estadoSync('ok');
      if (seq < panelAplicado) return;          // llegó tarde: ya se aplicó una respuesta más nueva
      panelAplicado = seq;
      if (d && d.sinCambios) return;            // nada nuevo: no se repinta
      aplicarPanel(d);
    }).catch(function (err) {
      var msg = (err && err.message) ? String(err.message) : 'Error desconocido';
      if (msg.indexOf('SESION_EXPIRADA') === -1) {
        syncFallos++; estadoSync('error');
        // En la primera carga mostramos el error real (ayuda a diagnosticar); el polling no molesta.
        if (conSpinner) toast('No se pudo cargar el panel: ' + msg, 'err');
        if (window.console) console.error('cargarPanel falló:', err);
      }
    }).then(function () {
      panelEnVuelo = false;
      if (panelPendiente && SESSION) { panelPendiente = false; refrescarPanel(false); }
    });
  }

  /* ---------- Sincronización en vivo ----------
   * Apps Script no tiene conexiones en tiempo real: el navegador consulta si hubo cambios (consulta liviana:
   * si nada cambió, el servidor responde sin recalcular).
   * - Mientras el usuario usa la plataforma (pestaña visible y con actividad reciente): cada 5 s.
   * - En segundo plano o sin actividad: cada 15 s. Si falla la conexión, se espacia hasta 1 min.
   * - Al volver a la pestaña, recuperar la conexión o el foco: se actualiza de inmediato.
   * - Tras cada operación propia se actualiza al momento. */
  var syncRapidoTimer = null, ultimaActividad = Date.now();
  function usuarioActivo() {
    var foco = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
    return !document.hidden && foco && Date.now() - ultimaActividad < 120000;
  }
  var ultimoIntento = 0;
  function esperaPorFallos() { return syncFallos ? Math.min(60000, 5000 * Math.pow(2, syncFallos - 1)) : 0; }
  function tocaSincronizar(minMs) {
    return SESSION && !panelEnVuelo && Date.now() - ultimaSync >= minMs && Date.now() - ultimoIntento >= esperaPorFallos();
  }
  function iniciarSync() {
    detenerSync();
    pollTimer = setInterval(function () { if (SESSION && !panelEnVuelo && Date.now() - ultimoIntento >= esperaPorFallos()) refrescarPanel(false); }, REFRESH_MS);
    syncRapidoTimer = setInterval(function () { if (usuarioActivo() && tocaSincronizar(REFRESH_ACTIVO_MS - 500)) refrescarPanel(false); }, REFRESH_ACTIVO_MS);
  }
  function detenerSync() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (syncRapidoTimer) { clearInterval(syncRapidoTimer); syncRapidoTimer = null; }
  }
  function syncAlVolver() { if (SESSION && !document.hidden && Date.now() - ultimaSync > 2000) { syncFallos = 0; refrescarPanel(false); } }
  (function () {
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { ultimaActividad = Date.now(); }, { passive: true, capture: true }); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { ultimaActividad = Date.now(); syncAlVolver(); } });
    window.addEventListener('focus', function () { ultimaActividad = Date.now(); syncAlVolver(); });
    window.addEventListener('online', function () { syncFallos = 0; syncAlVolver(); });
    window.addEventListener('offline', function () { estadoSync('offline'); });
  })();
  // Indicador del encabezado: EN VIVO · al día / actualizando / sin conexión.
  function estadoSync(e) {
    var chip = $('#liveSync'), txt = $('#liveTxt'); if (!chip || !txt) return;
    chip.classList.remove('err', 'cargando');
    if (e === 'cargando') { chip.classList.add('cargando'); return; }
    if (e === 'error' || e === 'offline') { chip.classList.add('err'); txt.textContent = e === 'offline' ? 'SIN CONEXIÓN · reintentando' : 'RECONECTANDO…'; return; }
    var h = new Date(), z = function (n) { return String(n).padStart(2, '0'); };
    txt.textContent = 'EN VIVO · al día';
    chip.title = 'Actualizado a las ' + z(h.getHours()) + ':' + z(h.getMinutes()) + ':' + z(h.getSeconds()) + ' · se actualiza solo';
  }

  /* ---------- Secciones y ventanas abiertas: se actualizan solas cuando cambian los datos ---------- */
  var verVistasAbiertas = '', firmaSonidos = '', detalleClave = '', verClienteAbierto = '';
  function refrescarVistasAbiertas() {
    if (!DATA || !DATA.ver || DATA.ver === verVistasAbiertas) return;
    var primera = !verVistasAbiertas;
    verVistasAbiertas = DATA.ver;
    // Sonidos cambiados por el SuperAdmin.
    var fs = (DATA.config || {}).Sonidos_Firma || '';
    if (firmaSonidos && fs && fs !== firmaSonidos) cargarSonidos();
    firmaSonidos = fs || firmaSonidos;
    if (primera) return;
    var vista = $('.view.show'), id = vista ? vista.id : '';
    if (id.indexOf('vistaCont') === 0) cargarCont();
    if (id === 'vistaRH') cargarRHUI();
    if (id === 'vistaSuperAdmin') { cargarLinkAcceso(); cargarAlmacenSA(); swr('lic', function () { return gr('obtenerLicencia', SESSION); }, function (r) {
      if (!r || !r.ok) return;
      if (document.activeElement !== $('#saLicFecha')) $('#saLicFecha').value = r.fecha || '';
      if (document.activeElement !== $('#saLicMensaje')) $('#saLicMensaje').value = r.mensaje || '';
      pintarEstadoLicencia(r.fecha, r.vencida);
    }).catch(function () {}); }
    // Ventanas abiertas.
    if (detalleAbierto && $('#ovDetalle').classList.contains('show')) {
      var t = (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === detalleAbierto; })[0];
      if (t && claveTareaUI(t) !== detalleClave) refrescarDetalleAbierto(t);
    }
    if ($('#ovAvancesInt').classList.contains('show')) {
      var idA = $('#avIntId').value, a = actIntPorId(idA), c = AV_INT[idA];
      if (a && (!c || c.clave !== claveAvInt(a))) {
        pintarFormAvInt(a._puedeAvanzar, a.Estado); cargarAvancesInt(idA);
        var bv = $('#btnAvIntVid'); if (!(bv && bv.disabled)) pintarVideoAvInt(a);   // video cambiado por otro participante
      }
    }
    if ($('#ovCronograma').classList.contains('show')) pintarCronogramaCompleto();
    if (IM.uid && $('#ovIntMiembro').classList.contains('show')) pintarIntMiembro();
    if (verClienteAbierto && $('#ovVerCliente').classList.contains('show')) {
      var body = $('#ovVerCliente .mbody'), pos = body ? body.scrollTop : 0;
      verCliente(verClienteAbierto); if (body) body.scrollTop = pos;
    }
  }
  function refrescarDetalleAbierto(t) {
    var id = detalleAbierto;
    detalleClave = claveTareaUI(t);
    gr('detalleTarea', SESSION, id).then(function (r) {
      if (detalleAbierto !== id || !$('#ovDetalle').classList.contains('show') || !r || !r.ok) return;
      if (r.clave) HIST[id] = { clave: r.clave, avances: r.avances, solicitudes: r.solicitudes || [] };
      var cuerpo = $('#ovDetalle .mbody'), pos = cuerpo ? cuerpo.scrollTop : 0;
      pintarDetalle(r.tarea, r.avances, r.solicitudes);
      if (cuerpo) cuerpo.scrollTop = pos;
    }).catch(function () {});
  }

  var PANEL_KEY = 'estudio.panel';
  function guardarPanelLocal() {
    try { sessionStorage.setItem(PANEL_KEY, JSON.stringify({ token: SESSION, perfil: PERFIL, panel: DATA, t: Date.now() })); }
    catch (e) { try { sessionStorage.removeItem(PANEL_KEY); } catch (e2) {} }   // sin espacio: no se guarda
  }
  function leerPanelLocal(token) {
    try {
      var j = JSON.parse(sessionStorage.getItem(PANEL_KEY) || 'null');
      if (j && j.token === token && j.panel && Date.now() - (j.t || 0) < 6 * 3600 * 1000) return j;
    } catch (e) {}
    return null;
  }
  function borrarPanelLocal() { try { sessionStorage.removeItem(PANEL_KEY); } catch (e) {} HIST = {}; borrarChatsLocal(); }

  /* ---------- Historial de avances precargado ----------
   * Tras cada carga del panel se piden, en una sola llamada y en segundo plano, los avances de las
   * producciones más recientes (máx. 40) que cambiaron. Al abrir "Ver avances" el historial ya está aquí. */
  var HIST = {}, precargaTimer = 0, precargando = false;
  function claveTareaUI(t) { return String(t.Fecha_Actualizacion || '') + '|' + String(t.Estado_Tarea || 'Pendiente'); }
  function programarPrecargaHistorial() {
    if (!PERFIL || PERFIL.rol === 'Cliente') return;
    clearTimeout(precargaTimer);
    precargaTimer = setTimeout(precargarHistorial, 700);
  }
  function precargarHistorial() {
    if (precargando || !SESSION) return;
    var pend = (DATA.tareas || []).filter(function (t) { var h = HIST[t.ID_Tarea]; return !h || h.clave !== claveTareaUI(t); })
      .sort(function (a, b) { return String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || '')); })
      .slice(0, 40).map(function (t) { return t.ID_Tarea; });
    if (!pend.length) return;
    precargando = true;
    gr('historialTareas', SESSION, pend).then(function (r) {
      if (r && r.ok && r.historial) Object.keys(r.historial).forEach(function (id) { HIST[id] = r.historial[id]; });
    }).catch(function () {}).then(function () { precargando = false; });
  }

  /* ===================== NOTIFICACIONES SONORAS ===================== */
  // Se reproduce un sonido cuando el usuario RECIBE una nueva actividad o solicitud.
  // Los sonidos se guardan como data URI (se reproducen sin red ni CORS dentro del sandbox).
  var notifPrimed = false, prevTareaIds = {}, prevSolIds = {}, prevSolResp = {};
  function respuestasDeOtros(s) { return (s.Respuestas || []).filter(function (r) { return !r.Mio; }).length; }
  // Tipos de sonido y su clave en Configuración.
  var SND_TIPOS = { actividad: 'Sonido_Actividad', solicitud: 'Sonido_Solicitud', grupal: 'Sonido_Grupal', vencimiento: 'Sonido_Vencimiento', observada: 'Sonido_Observada' };
  function sonidosVacios() { var o = {}; Object.keys(SND_TIPOS).forEach(function (k) { o[k] = ''; }); return o; }
  function sonidosDesdeConfig(cfg) { Object.keys(SND_TIPOS).forEach(function (k) { SONIDOS[k] = (cfg && cfg[SND_TIPOS[k]]) || ''; }); }
  var SONIDOS = sonidosVacios();
  var audioEls = {}, audioSrc = sonidosVacios();
  var audioUnlocked = false;
  function _idset(arr, key) { var m = {}; (arr || []).forEach(function (o) { if (o[key] != null) m[String(o[key])] = true; }); return m; }
  function obtenerAudio(tipo) {
    var url = SONIDOS[tipo] || '';
    if (!url) return null;
    if (audioSrc[tipo] !== url) { audioEls[tipo] = new Audio(url); audioSrc[tipo] = url; }
    return audioEls[tipo];
  }
  function reproducirSonido(tipo) {
    var a = obtenerAudio(tipo); if (!a) return;
    try { a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  // Desbloqueo de audio: la política de autoplay exige una interacción previa del usuario.
  function desbloquearAudio() {
    if (audioUnlocked) return;
    var alguno = false;
    Object.keys(SND_TIPOS).forEach(function (t) {
      var a = obtenerAudio(t); if (!a) return;
      alguno = true;
      try { a.muted = true; var p = a.play(); if (p && p.then) p.then(function () { a.pause(); a.currentTime = 0; a.muted = false; }).catch(function () { a.muted = false; }); } catch (e) {}
    });
    if (alguno) audioUnlocked = true;
  }
  // Carga los sonidos una sola vez (no viajan en cada polling).
  function cargarSonidos() {
    if (!SESSION) return;
    sonidosListos = false;
    gr('obtenerSonidos', SESSION).then(function (s) {
      Object.keys(SND_TIPOS).forEach(function (k) { SONIDOS[k] = (s && s[k]) || ''; });
    }).catch(function () {}).then(function () {
      // Los avisos pendientes (vencimientos, observadas) esperan a tener los sonidos cargados.
      sonidosListos = true;
      if (DATA && DATA.tareas) detectarVencimientosYObservadas();
    });
  }
  var prevGrupIds = {}, prevGrupMsgs = {}, prevGrupNL = {};
  function detectarNotificaciones() {
    if (!PERFIL) return;
    var curT = _idset(DATA.tareas, 'ID_Tarea');
    var curS = _idset(DATA.solicitudes, 'ID_Solicitud');
    var curG = _idset(DATA.grupales, 'ID');
    var curSR = {}; (DATA.solicitudes || []).forEach(function (s) { curSR[String(s.ID_Solicitud)] = respuestasDeOtros(s); });
    var curGMsgs = {}, curGNL = {};
    (DATA.grupales || []).forEach(function (g) { curGMsgs[String(g.ID)] = Number(g.NumMensajes) || 0; curGNL[String(g.ID)] = noLeidosDe(g); });
    if (!notifPrimed) { prevTareaIds = curT; prevSolIds = curS; prevGrupIds = curG; prevGrupMsgs = curGMsgs; prevGrupNL = curGNL; prevSolResp = curSR; notifPrimed = true; return; }
    // Nueva actividad recibida: aparece una que el usuario no había visto y que no creó él mismo.
    var hayActNueva = (DATA.tareas || []).some(function (t) {
      return !prevTareaIds[String(t.ID_Tarea)] && String(t.Creado_Por) !== String(PERFIL.id);
    });
    // Nueva solicitud recibida: el usuario es el destinatario (Para_ID).
    var haySolNueva = (DATA.solicitudes || []).some(function (s) {
      var id = String(s.ID_Solicitud);
      if (!prevSolIds[id]) return !!s._paraMi || String(s.Para_ID) === String(PERFIL.id) || !!s._vinculada;   // nueva para mí o para el equipo del cliente
      return curSR[id] > (prevSolResp[id] || 0) && !(solVerAbierta === id && $('#ovVerSolicitud').classList.contains('show'));   // nueva respuesta de otro
    });
    // Nueva actividad grupal: se creó una donde el usuario es miembro (no autor), o llegó un mensaje
    // nuevo a un grupo del que es miembro y cuyo chat no tiene abierto.
    var hayGrupNueva = (DATA.grupales || []).some(function (g) {
      if (!g.EsMiembro) return false;
      var id = String(g.ID);
      if (!prevGrupIds[id]) return !g.EsAutor; // grupo nuevo para el usuario (no lo creó él)
      // Mensajes nuevos de OTROS usuarios (no leídos) en un chat que no está abierto.
      if (g.NoLeidos != null) return curGNL[id] > (prevGrupNL[id] || 0);
      var msgs = Number(g.NumMensajes) || 0;
      return msgs > (prevGrupMsgs[id] || 0) && String(chatGrupAbierto) !== id;
    });
    if (hayActNueva) reproducirSonido('actividad');
    if (haySolNueva) reproducirSonido('solicitud');
    if (hayGrupNueva) reproducirSonido('grupal');
    prevTareaIds = curT; prevSolIds = curS; prevGrupIds = curG; prevGrupMsgs = curGMsgs; prevGrupNL = curGNL; prevSolResp = curSR;
    detectarVencimientosYObservadas();
  }

  /* ---------- Vencimientos y producciones observadas ----------
   * Se avisa una sola vez por cada caso, aunque el usuario cierre sesión o recargue: lo ya avisado se
   * recuerda en este navegador (localStorage, por usuario). Si no hay almacenamiento, se recuerda en memoria.
   *  - Vencimiento: una actividad propia (Mis actividades, como responsable) o grupal (como miembro) llega a
   *    su fecha límite sin estar finalizada. Si cambian la fecha, se vuelve a avisar al vencer la nueva.
   *  - Observada: una producción Finalizada, Aprobada o Publicada vuelve a En progreso. Se avisa a su
   *    responsable y a quien la creó, salvo a quien hizo el cambio. */
  var notifVistos = null, sonidosListos = false;
  function _claveNotif() { return 'estudio.notif.' + (PERFIL ? PERFIL.id : ''); }
  function cargarVistos() {
    if (notifVistos) return notifVistos;
    notifVistos = { v: {}, o: {} };
    try { var raw = localStorage.getItem(_claveNotif()); if (raw) { var j = JSON.parse(raw); notifVistos.v = j.v || {}; notifVistos.o = j.o || {}; } } catch (e) {}
    return notifVistos;
  }
  function guardarVistos() {
    try {
      // Se conservan como máximo 300 avisos de cada tipo para no crecer sin límite.
      ['v', 'o'].forEach(function (k) { var ks = Object.keys(notifVistos[k]); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (x) { delete notifVistos[k][x]; }); });
      localStorage.setItem(_claveNotif(), JSON.stringify(notifVistos));
    } catch (e) {}
  }
  function detectarVencimientosYObservadas() {
    if (!PERFIL || PERFIL.rol === 'Cliente' || !sonidosListos) return;
    var vistos = cargarVistos(), cambio = false;
    // Vencimientos
    var vencidas = [];
    (DATA.misActividades || []).forEach(function (a) {
      if (!a._esResponsable || a.Estado === 'Finalizado' || !a.Fecha_Limite) return;
      var d = diasHasta(a.Fecha_Limite); if (d === null || d > 0) return;
      var k = 'i:' + a.ID + ':' + a.Fecha_Limite;
      if (!vistos.v[k]) { vistos.v[k] = 1; vencidas.push({ t: a.Titulo, tipo: 'Mis actividades', vista: 'vistaMisActividades' }); }
    });
    (DATA.grupales || []).forEach(function (g) {
      if (!g.EsMiembro || g.Estado === 'Finalizada' || !g.Fecha_Limite) return;
      var d = diasHasta(g.Fecha_Limite); if (d === null || d > 0) return;
      var k = 'g:' + g.ID + ':' + g.Fecha_Limite;
      if (!vistos.v[k]) { vistos.v[k] = 1; vencidas.push({ t: g.Titulo, tipo: 'Actividad grupal', vista: 'vistaGrupales' }); }
    });
    if (vencidas.length) {
      cambio = true;
      reproducirSonido('vencimiento');
      toast(vencidas.length === 1 ? 'Venció «' + vencidas[0].t + '» (' + vencidas[0].tipo + ').' : 'Vencieron ' + vencidas.length + ' actividades: ' + vencidas.map(function (x) { return x.t; }).slice(0, 3).join(', ') + (vencidas.length > 3 ? '…' : '') + '.', 'warn');
    }
    // Producciones observadas
    var obs = [];
    (DATA.tareas || []).forEach(function (t) {
      if (!t.Observada_Fecha || t.Estado_Tarea !== 'En Progreso') return;
      if (String(t.Observada_Por) === String(PERFIL.id)) { vistos.o[t.ID_Tarea] = t.Observada_Fecha; return; }
      var mia = String(t.ID_Disenador) === String(PERFIL.id) || String(t.Creado_Por) === String(PERFIL.id) || !!t._avanceEquipo;
      if (!mia || vistos.o[t.ID_Tarea] === t.Observada_Fecha) return;
      vistos.o[t.ID_Tarea] = t.Observada_Fecha; obs.push(t);
    });
    if (obs.length) {
      cambio = true;
      reproducirSonido('observada');
      toast(obs.length === 1 ? 'Producción observada: «' + obs[0].Titulo + '» volvió a En progreso' + (obs[0].ObservadaPorNombre ? ' (' + obs[0].ObservadaPorNombre + ')' : '') + '.'
                             : obs.length + ' producciones observadas volvieron a En progreso.', 'warn');
    }
    if (cambio) guardarVistos();
  }

  /* ===================== ACTIVIDADES GRUPALES (chat) ===================== */
  var chatGrupAbierto = null;   // ID de la actividad cuyo chat está abierto
  var grupSel = {};             // participantes marcados al crear
  var grupRec = { rec: null, chunks: [], stream: null, timer: null, t0: 0 };

  function pintarGrupales() {
    var cont = $('#grupalesGrid'); if (!cont) return;
    var arr = (DATA.grupales || []).filter(function (g) {
      if (!pasaFav('grup', g)) return false;
      if (fltr.grup === 'Abierta' || fltr.grup === 'Finalizada') return g.Estado === fltr.grup;
      return true;
    });
    var modo = prepararContVista(cont, 'grup');
    trasPintarFav('grup', arr.length);
    if (!arr.length) { cont.innerHTML = vacio(FAV.grup.arch ? 'box-archive' : 'comments', FAV.grup.arch ? 'No tienes actividades grupales archivadas en esta vista.' : 'No hay actividades grupales en esta vista.'); return; }
    if (modo !== 'fichas') { cont.innerHTML = vistaGrupales(arr, modo); enlazarGrupales(cont); return; }
    cont.innerHTML = arr.map(function (g) {
      var fin = g.Estado === 'Finalizada';
      var total = (g.ParticipantesNombres || []).length + 1;
      var nl = noLeidosDe(g), u = g.UltimoMsg;
      var ultimo = u ? '<div class="grup-last' + (nl ? ' nuevo' : '') + '"><b>' + esc(u.Nombre) + ':</b> ' +
        (u.Tipo === 'imagen' ? '<i class="fa-solid fa-image"></i> Imagen' : u.Tipo === 'voz' ? '<i class="fa-solid fa-microphone"></i> Nota de voz' : u.Tipo === 'link' ? '<i class="fa-solid fa-link"></i> ' + esc(u.Texto || 'Link compartido') : esc(u.Texto)) +
        '<span class="grup-last-t">' + esc(String(u.Fecha || '').slice(11, 16)) + '</span></div>' : '';
      return '<article class="card grup-card' + (nl ? ' grup-unread' : '') + '" data-grup="' + esc(g.ID) + '">' +
        '<div class="cbody">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
            '<span class="grup-state ' + (fin ? 'finalizada' : 'abierta') + '">' + (fin ? '<i class="fa-solid fa-flag-checkered"></i> Finalizada' : '<i class="fa-solid fa-circle" style="font-size:.55em;vertical-align:middle"></i> Abierta') + '</span>' +
            (g.EsAutor ? '<span class="muted" style="font-size:.7rem"><i class="fa-solid fa-user-tie"></i> Autor</span>' : '') +
          '</div>' +
          '<h3 style="margin-top:8px">' + esc(g.Titulo) + '</h3>' +
          (g.Descripcion ? '<p class="desc">' + esc(g.Descripcion) + '</p>' : '') +
          '<div class="meta" style="margin-top:8px">' +
            '<span><i class="fa-solid fa-user-tie"></i> ' + esc(g.AutorNombre) + '</span>' +
            '<span><i class="fa-solid fa-users"></i> ' + total + '</span>' +
            '<span><i class="fa-regular fa-comments"></i> ' + (g.NumMensajes || 0) + '</span>' +
            (g.Fecha_Limite ? (function () {
              var d = diasHasta(g.Fecha_Limite), venc = !fin && d !== null && d <= 0;
              return '<span class="' + (venc ? 'vence-chip' : '') + '"><i class="fa-regular fa-calendar"></i> ' + (venc ? (d === 0 ? 'Vence hoy' : 'Vencida') + ' · ' : 'Vence ') + esc(fechaLicencia(g.Fecha_Limite)) + '</span>';
            })() : '') +
          '</div>' +
          ultimo +
        '</div>' +
        '<div class="cfoot">' + (nl ? '<span class="grup-nl"><i class="fa-solid fa-circle"></i> ' + nl + (nl === 1 ? ' mensaje nuevo' : ' mensajes nuevos') + '</span>' : '') + '<div class="spacer" style="flex:1"></div>' +
          botonArchivo('grup', g) +
          '<button class="btn btn-fill btn-sm btn-rel" data-abrirgrup="' + esc(g.ID) + '"><i class="fa-solid fa-comments"></i> ' + (fin ? 'Ver chat' : 'Abrir chat') +
          (nl ? '<span class="btn-badge btn-badge-nl">' + (nl > 99 ? '99+' : nl) + '</span>' : '') + '</button>' +
        '</div>' +
      '</article>';
    }).join('');
    enlazarGrupales(cont);
  }
  function enlazarGrupales(cont) {
    enlazarAbrirVista(cont, abrirChatGrupal);
    $all('[data-grup]', cont).forEach(function (c) { c.onclick = function () { abrirChatGrupal(c.getAttribute('data-grup')); }; });
    $all('[data-abrirgrup]', cont).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); abrirChatGrupal(b.getAttribute('data-abrirgrup')); }; });
    enlazarArchivo(cont);
  }
  function botonChatGrupal(g) {
    var nl = noLeidosDe(g), fin = g.Estado === 'Finalizada';
    return botonArchivo('grup', g) + '<button class="btn btn-fill btn-sm btn-rel" data-abrirgrup="' + esc(g.ID) + '"><i class="fa-solid fa-comments"></i> ' + (fin ? 'Ver chat' : 'Abrir chat') +
      (nl ? '<span class="btn-badge btn-badge-nl">' + (nl > 99 ? '99+' : nl) + '</span>' : '') + '</button>';
  }
  function estadoGrupal(g) {
    var fin = g.Estado === 'Finalizada';
    return '<span class="grup-state ' + (fin ? 'finalizada' : 'abierta') + '">' + (fin ? '<i class="fa-solid fa-flag-checkered"></i> Finalizada' : '<i class="fa-solid fa-circle" style="font-size:.55em;vertical-align:middle"></i> Abierta') + '</span>';
  }
  function venceGrupal(g) {
    if (!g.Fecha_Limite) return '<span class="muted">—</span>';
    var d = diasHasta(g.Fecha_Limite), venc = g.Estado !== 'Finalizada' && d !== null && d <= 0;
    return '<span class="' + (venc ? 'vence-chip' : '') + '">' + (venc ? (d === 0 ? 'Vence hoy' : 'Vencida') + ' · ' : '') + esc(fechaLicencia(g.Fecha_Limite)) + '</span>';
  }

  /* ---------- Chat grupal rápido ----------
   * - Cada chat abierto o precargado queda en memoria (y en esta pestaña): al abrirlo se muestra al instante.
   * - Luego se piden SOLO los mensajes nuevos (desde el último que ya se tiene) y se marcan como leídos.
   * - Tras cada carga del panel se precargan en segundo plano, en una sola llamada, los chats con novedades.
   * - Se pintan los últimos 80 mensajes; los anteriores se muestran con "Ver mensajes anteriores". */
  var CHATS = {}, CHAT_KEY = 'estudio.chats', chatsLeidosLocal = false, chatSeq = 0;
  var CHAT_LIMITE = 80, chatVerTodo = false, CHAT_PEND = {}, chatPrecargaTimer = 0, chatPrecargando = false;
  function guardarChatsLocal() {
    try { sessionStorage.setItem(CHAT_KEY, JSON.stringify({ token: SESSION, chats: CHATS })); }
    catch (e) { try { sessionStorage.removeItem(CHAT_KEY); } catch (e2) {} }
  }
  function leerChatsLocal() {
    if (chatsLeidosLocal) return;
    chatsLeidosLocal = true;
    try { var j = JSON.parse(sessionStorage.getItem(CHAT_KEY) || 'null'); if (j && j.token === SESSION && j.chats) CHATS = j.chats; } catch (e) {}
  }
  function borrarChatsLocal() { CHATS = {}; CHAT_PEND = {}; chatsLeidosLocal = false; try { sessionStorage.removeItem(CHAT_KEY); } catch (e) {} }
  function grupoDe(id) { return (DATA.grupales || []).filter(function (g) { return String(g.ID) === String(id); })[0] || null; }
  function chatVisible(id) { return chatGrupAbierto != null && String(chatGrupAbierto) === String(id) && $('#ovChatGrupal').classList.contains('show'); }
  // Mensajes sin leer de una actividad (el chat abierto siempre cuenta 0).
  function noLeidosDe(g) { return chatVisible(g.ID) ? 0 : (Number(g.NoLeidos) || 0); }
  function totalNoLeidos() { return (DATA.grupales || []).reduce(function (a, g) { return a + noLeidosDe(g); }, 0); }
  // Al abrir un chat su contador se quita de inmediato en tarjetas, menú y resumen.
  function marcarLeidoLocal(id, total) {
    var g = grupoDe(id); if (!g) return;
    var antes = Number(g.NoLeidos) || 0;
    g.NoLeidos = 0;
    if (total != null && total > (Number(g.NumMensajes) || 0)) g.NumMensajes = total;
    prevGrupNL[String(id)] = 0;
    if (total != null) prevGrupMsgs[String(id)] = Number(g.NumMensajes) || 0;
    if (!antes) return;
    [pintarGrupales, pintarBadges, pintarKpis].forEach(function (fn) { try { fn(); } catch (e) {} });
    guardarPanelLocal();
  }

  function abrirChatGrupal(id) {
    leerChatsLocal();
    chatGrupAbierto = id; chatVerTodo = false;
    alternarBarraLinkChat(false);
    $('#chatGrupRec').style.display = 'none'; $('#chatGrupComposer').style.display = '';
    abrir('ovChatGrupal');
    var c = CHATS[id], g = grupoDe(id);
    if (c) {
      pintarChatGrupal(c, true);                                   // al instante desde la memoria
    } else {
      if (g) pintarCabeceraChat(g, g.Estado === 'Abierta' && !!g.EsMiembro);
      else { $('#chatGrupTitulo').textContent = 'Actividad'; $('#chatGrupSub').textContent = ''; }
      $('#chatGrupMsgs').innerHTML = '<div class="chat-skel">' +
        '<span class="sk-b"></span><span class="sk-b mine"></span><span class="sk-b"></span><span class="sk-b mine short"></span></div>';
    }
    marcarLeidoLocal(id);
    cargarChatGrupal(true);
  }
  // Pide al servidor solo lo nuevo del chat abierto y lo integra a lo que ya se tiene.
  function cargarChatGrupal(scroll) {
    if (!chatGrupAbierto) return Promise.resolve();
    var id = String(chatGrupAbierto), c = CHATS[id], seq = ++chatSeq;
    var desde = (c && c.mensajes && c.mensajes.length) ? c.mensajes[c.mensajes.length - 1].ID : '';
    return gr('detalleGrupal', SESSION, id, desde).then(function (d) {
      if (!d || !d.ok) {
        delete CHATS[id]; guardarChatsLocal();
        if (String(chatGrupAbierto) === id) { toast((d && d.msg) || 'No se pudo abrir la actividad.', 'err'); cerrar('ovChatGrupal'); chatGrupAbierto = null; }
        return;
      }
      var actual = CHATS[id], hayNuevos = true, lista;
      if (d.incremental && actual) {
        var ids = {}; actual.mensajes.forEach(function (m) { ids[String(m.ID)] = true; });
        var nuevos = d.mensajes.filter(function (m) { return !ids[String(m.ID)]; });
        lista = actual.mensajes.concat(nuevos);
        if (lista.length !== d.total) {                           // desfasado: se pide el chat completo
          delete CHATS[id];
          if (String(chatGrupAbierto) === id && seq === chatSeq) return cargarChatGrupal(scroll);
          return;
        }
        hayNuevos = nuevos.length > 0;
      } else {
        lista = d.mensajes;
      }
      CHATS[id] = { actividad: d.actividad, puedeEnviar: d.puedeEnviar, mensajes: lista, total: d.total };
      guardarChatsLocal();
      marcarLeidoLocal(id, d.total);
      if (String(chatGrupAbierto) !== id || !$('#ovChatGrupal').classList.contains('show')) return;
      pintarCabeceraChat(d.actividad, d.puedeEnviar);
      if (hayNuevos || !$('#chatGrupMsgs .cmsg') || (CHAT_PEND[id] || []).length) pintarMensajesChat(id, scroll);
    }).catch(errToast);
  }
  function pintarChatGrupal(c, scroll) {
    if (!$('#ovChatGrupal').classList.contains('show')) return;
    pintarCabeceraChat(c.actividad, c.puedeEnviar);
    pintarMensajesChat(chatGrupAbierto, scroll);
  }
  function pintarCabeceraChat(a, puedeEnviar) {
    var nParts = (a.ParticipantesNombres || []).length + 1;
    $('#chatGrupTitulo').textContent = a.Titulo;
    $('#chatGrupSub').textContent = (a.Estado === 'Finalizada' ? 'Finalizada · ' : '') + 'Autor: ' + a.AutorNombre + ' · ' + nParts + ' participantes';
    $('#btnFinalizarGrupal').style.display = (a.EsAutor && a.Estado === 'Abierta') ? '' : 'none';
    $('#btnReabrirGrupal').style.display = (a.EsAutor && a.Estado === 'Finalizada') ? '' : 'none';
    // Mientras se graba, no se toca el composer
    if (!grupRec.rec) {
      $('#chatGrupComposer').style.display = puedeEnviar ? '' : 'none';
      var cerrado = $('#chatGrupCerrado');
      cerrado.style.display = puedeEnviar ? 'none' : '';
      if (!puedeEnviar) {
        cerrado.innerHTML = (a.Estado === 'Finalizada')
          ? '<i class="fa-solid fa-lock"></i> Actividad finalizada · no se pueden enviar más mensajes'
          : '<i class="fa-solid fa-eye"></i> Solo lectura · no participas en esta actividad';
      }
    }
  }
  function htmlMensajeChat(m) {
    var cuerpo;
    if (m.Tipo === 'imagen') cuerpo = '<img class="cmsg-img" loading="lazy" data-imgver="' + esc(m.Adjunto_URL) + '" src="' + esc(m.Adjunto_URL) + '" alt="imagen" />';
    else if (m.Tipo === 'voz') cuerpo = '<div class="cmsg-voz"><button data-voz="' + esc(m.ID) + '"><i class="fa-solid fa-play"></i></button><span class="wave"></span></div>';
    else if (m.Tipo === 'link') cuerpo = '<a class="cmsg-link" href="' + esc(m.Adjunto_URL) + '" target="_blank" rel="noopener noreferrer" title="' + esc(m.Adjunto_URL) + '">' +
      '<i class="' + iconoLink(m.Adjunto_URL) + '"></i><span><b>' + esc(m.Texto || 'Material compartido') + '</b><small>' + esc(hostLink(m.Adjunto_URL)) + '</small></span>' +
      '<i class="fa-solid fa-arrow-up-right-from-square cmsg-link-ext"></i></a>';
    else cuerpo = linkificar(esc(m.Texto));
    return '<div class="cmsg' + (m.Mio ? ' mine' : '') + '">' +
      (m.Mio ? '' : '<div class="cmsg-who">' + esc(m.UsuarioNombre) + ' <span class="rol">· ' + esc(m.UsuarioRol) + '</span></div>') +
      '<div class="cmsg-bub">' + cuerpo + '</div>' +
      '<div class="cmsg-time">' + esc(String(m.Fecha || '').slice(0, 16)) + '</div>' +
    '</div>';
  }
  function pintarMensajesChat(id, scroll) {
    var c = CHATS[id] || { mensajes: [] }, cont = $('#chatGrupMsgs');
    var mensajes = c.mensajes || [];
    // Mensajes enviados que aún esperan confirmación (se quitan cuando llegan del servidor).
    var enLista = {}; mensajes.forEach(function (m) { enLista[String(m.ID)] = true; });
    var pend = (CHAT_PEND[id] || []).filter(function (p) { return !(p.mensajeId && enLista[String(p.mensajeId)]); });
    CHAT_PEND[id] = pend;
    if (!mensajes.length && !pend.length) {
      cont.innerHTML = '<div class="chat-empty"><i class="fa-regular fa-comments" style="font-size:1.7rem"></i><br>Aún no hay mensajes.</div>';
      return;
    }
    var nearBottom = (cont.scrollHeight - cont.scrollTop - cont.clientHeight) < 90;
    var ocultos = chatVerTodo ? 0 : Math.max(0, mensajes.length - CHAT_LIMITE);
    cont.innerHTML = (ocultos ? '<button type="button" class="chat-mas" id="btnChatMas"><i class="fa-solid fa-angles-up"></i> Ver ' + ocultos + ' mensajes anteriores</button>' : '') +
      mensajes.slice(ocultos).map(htmlMensajeChat).join('') +
      pend.map(function (p) {
        return '<div class="cmsg mine pend"><div class="cmsg-bub">' + esc(p.texto) + '</div><div class="cmsg-time"><i class="fa-regular fa-clock"></i> Enviando…</div></div>';
      }).join('');
    if ($('#btnChatMas')) $('#btnChatMas').onclick = function () { var h = cont.scrollHeight; chatVerTodo = true; pintarMensajesChat(id, false); cont.scrollTop = cont.scrollHeight - h; };
    $all('[data-imgver]', cont).forEach(function (im) { im.onclick = function () { window.open(im.getAttribute('data-imgver'), '_blank', 'noopener'); }; });
    $all('[data-voz]', cont).forEach(function (b) { b.onclick = function () { reproducirNotaVoz(b.getAttribute('data-voz'), b); }; });
    if (scroll || nearBottom) cont.scrollTop = cont.scrollHeight;
  }
  // Precarga en segundo plano (una sola llamada) los chats con novedades que aún no están en memoria.
  function programarPrecargaChats() {
    if (!PERFIL || PERFIL.rol === 'Cliente' || PERFIL.rol === 'Contabilidad') return;
    clearTimeout(chatPrecargaTimer);
    chatPrecargaTimer = setTimeout(precargarChats, 1200);
  }
  function precargarChats() {
    if (chatPrecargando || !SESSION) return;
    leerChatsLocal();
    var pend = (DATA.grupales || []).filter(function (g) {
      if (chatVisible(g.ID)) return false;
      var c = CHATS[String(g.ID)];
      return !c || c.total !== (Number(g.NumMensajes) || 0) || (c.actividad && c.actividad.Estado !== g.Estado);
    }).sort(function (a, b) {
      return ((Number(b.NoLeidos) || 0) - (Number(a.NoLeidos) || 0)) || String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || ''));
    }).slice(0, 8).map(function (g) { return g.ID; });
    if (!pend.length) return;
    chatPrecargando = true;
    gr('precargarChatsGrupales', SESSION, pend).then(function (r) {
      if (!r || !r.ok || !r.chats) return;
      Object.keys(r.chats).forEach(function (id) {
        if (chatVisible(id)) return;                     // el chat abierto se actualiza con su propia carga
        var d = r.chats[id];
        CHATS[id] = { actividad: d.actividad, puedeEnviar: d.puedeEnviar, mensajes: d.mensajes, total: d.total };
      });
      guardarChatsLocal();
    }).catch(function () {}).then(function () { chatPrecargando = false; });
  }
  function reproducirNotaVoz(mensajeId, btn) {
    var ic = btn.querySelector('i'); ic.className = 'fa-solid fa-spinner fa-spin';
    gr('obtenerAudioGrupal', SESSION, chatGrupAbierto, mensajeId).then(function (r) {
      if (!r || !r.ok) { ic.className = 'fa-solid fa-play'; toast((r && r.msg) || 'No se pudo cargar el audio.', 'err'); return; }
      var a = new Audio(r.dataUri);
      a.onended = function () { ic.className = 'fa-solid fa-play'; };
      ic.className = 'fa-solid fa-pause';
      var p = a.play(); if (p && p.catch) p.catch(function () { ic.className = 'fa-solid fa-play'; toast('No se pudo reproducir.', 'err'); });
    }).catch(function () { ic.className = 'fa-solid fa-play'; errToast(); });
  }
  function refrescarChatGrupalAbierto() {
    if (chatGrupAbierto && $('#ovChatGrupal').classList.contains('show') && !grupRec.rec) cargarChatGrupal(false);
  }

  // --- Envío de mensajes ---
  function enviarTextoGrupal() {
    var txt = $('#fGrupMsg').value.trim();
    if (!txt || !chatGrupAbierto) return;
    var id = String(chatGrupAbierto);
    $('#fGrupMsg').value = '';
    // Se muestra al instante como "Enviando…" y se confirma al llegar del servidor.
    var p = { texto: txt, mensajeId: '' };
    (CHAT_PEND[id] = CHAT_PEND[id] || []).push(p);
    pintarMensajesChat(id, true);
    function quitar() { CHAT_PEND[id] = (CHAT_PEND[id] || []).filter(function (x) { return x !== p; }); if (chatVisible(id)) pintarMensajesChat(id, false); }
    gr('enviarMensajeGrupal', SESSION, id, { tipo: 'texto', texto: txt }).then(function (r) {
      if (!r || !r.ok) { quitar(); if (!$('#fGrupMsg').value) $('#fGrupMsg').value = txt; toast((r && r.msg) || 'No se pudo enviar.', 'err'); return; }
      p.mensajeId = r.id;
      if (chatVisible(id)) cargarChatGrupal(true); else quitar();
    }).catch(function (e) { quitar(); if (!$('#fGrupMsg').value) $('#fGrupMsg').value = txt; errToast(e); });
  }
  function enviarImagenGrupal(file) {
    if (!file || !chatGrupAbierto) return;
    if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('La imagen supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var b64 = String(e.target.result).split(',')[1];
      toast('Enviando imagen…', 'warn');
      gr('enviarMensajeGrupal', SESSION, chatGrupAbierto, { tipo: 'imagen', base64: b64, nombre: file.name, mime: file.type || 'image/png' }).then(function (r) {
        if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo enviar.', 'err'); return; }
        cargarChatGrupal(true);
      }).catch(errToast);
    };
    reader.readAsDataURL(file);
  }

  // --- Notas de voz (grabación) ---
  var vozUsarArchivo = false; // si el micrófono no está disponible, se adjunta un audio del dispositivo

  // Punto de entrada del botón de voz: graba en vivo si se puede; si no, adjunta un audio.
  function grabarVozGrupal() {
    var soporta = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined' &&
                  window.isSecureContext !== false;
    if (!soporta || vozUsarArchivo) { $('#fileGrupVoz').click(); return; }
    iniciarGrabacion();
  }

  // Envía como nota de voz un archivo de audio (grabado con la app del dispositivo o existente).
  function enviarAudioGrupal(file) {
    if (!file || !chatGrupAbierto) return;
    if (!/audio\//i.test(file.type || '') && !/\.(mp3|m4a|ogg|oga|wav|webm|aac|opus|amr|3gp)$/i.test(file.name || '')) {
      toast('Selecciona un archivo de audio.', 'err'); return;
    }
    if (file.size > 15 * 1024 * 1024) { toast('El audio supera los 15 MB. Usa un clip más corto.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var b64 = String(e.target.result).split(',')[1];
      toast('Enviando nota de voz…', 'warn');
      gr('enviarMensajeGrupal', SESSION, chatGrupAbierto, { tipo: 'voz', base64: b64, nombre: file.name || 'nota-voz', mime: file.type || 'audio/mpeg' }).then(function (r) {
        if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo enviar.', 'err'); return; }
        cargarChatGrupal(true);
      }).catch(errToast);
    };
    reader.onerror = function () { toast('No se pudo leer el audio.', 'err'); };
    reader.readAsDataURL(file);
  }

  function iniciarGrabacion() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      $('#fileGrupVoz').click(); return; // fallback: adjuntar un audio del dispositivo
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      grupRec.stream = stream; grupRec.chunks = [];
      var mr = new MediaRecorder(stream); grupRec.rec = mr;
      mr.ondataavailable = function (ev) { if (ev.data && ev.data.size) grupRec.chunks.push(ev.data); };
      mr.start(); grupRec.t0 = Date.now();
      $('#chatGrupComposer').style.display = 'none';
      $('#chatGrupRec').style.display = '';
      $('#chatGrupRecTime').textContent = 'Grabando… 0:00';
      grupRec.timer = setInterval(function () {
        var s = Math.floor((Date.now() - grupRec.t0) / 1000);
        $('#chatGrupRecTime').textContent = 'Grabando… ' + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
        if (s >= 120) detenerGrabacion(true);
      }, 400);
    }).catch(function () { vozUsarArchivo = true; toast('No se pudo usar el micrófono. Toca de nuevo para adjuntar un audio.', 'warn'); });
  }
  function limpiarGrabacion() {
    if (grupRec.timer) clearInterval(grupRec.timer);
    if (grupRec.stream) { try { grupRec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    grupRec.rec = null; grupRec.stream = null; grupRec.timer = null;
    $('#chatGrupRec').style.display = 'none';
    $('#chatGrupComposer').style.display = '';
  }
  function cancelarGrabacion() {
    if (grupRec.rec && grupRec.rec.state !== 'inactive') { grupRec.rec.onstop = null; try { grupRec.rec.stop(); } catch (e) {} }
    limpiarGrabacion();
  }
  function detenerGrabacion(enviar) {
    var mr = grupRec.rec; if (!mr) return;
    mr.onstop = function () {
      var chunks = grupRec.chunks.slice();
      var blob = new Blob(chunks, { type: (chunks[0] && chunks[0].type) || 'audio/webm' });
      limpiarGrabacion();
      if (!enviar || !blob.size || !chatGrupAbierto) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        var b64 = String(e.target.result).split(',')[1];
        toast('Enviando nota de voz…', 'warn');
        gr('enviarMensajeGrupal', SESSION, chatGrupAbierto, { tipo: 'voz', base64: b64, nombre: 'nota-voz.webm', mime: blob.type || 'audio/webm' }).then(function (r) {
          if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo enviar.', 'err'); return; }
          cargarChatGrupal(true);
        }).catch(errToast);
      };
      reader.readAsDataURL(blob);
    };
    try { mr.stop(); } catch (e) { limpiarGrabacion(); }
  }

  function finalizarGrupalUI() {
    if (!chatGrupAbierto) return;
    confirmar('Finalizar actividad', 'Una vez finalizada, nadie podrá enviar nuevos mensajes (podrás reabrirla luego). ¿Continuar?', 'Finalizar').then(function (ok) {
      if (!ok) return;
      gr('finalizarGrupal', SESSION, chatGrupAbierto).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { cargarChatGrupal(false); refrescarPanel(false); }
      }).catch(errToast);
    });
  }

  function reabrirGrupalUI() {
    if (!chatGrupAbierto) return;
    var id = String(chatGrupAbierto);
    bloquear('#btnReabrirGrupal', gr('reabrirGrupal', SESSION, id)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      var g = grupoDe(id); if (g) g.Estado = 'Abierta';
      if (DATA.archivados && DATA.archivados.grup) DATA.archivados.grup = DATA.archivados.grup.filter(function (x) { return x !== id; });
      if (CHATS[id] && CHATS[id].actividad) CHATS[id].actividad.Estado = 'Abierta';
      cargarChatGrupal(false); pintarGrupales(); refrescarPanel(false);
    }).catch(errToast);
  }

  // --- Crear actividad grupal ---
  function abrirNuevaGrupal() {
    $('#fGrupTitulo').value = ''; $('#fGrupDesc').value = ''; $('#fGrupBuscar').value = ''; $('#fGrupFecha').value = '';
    grupSel = {};
    renderParticipantesGrupal('');
    abrir('ovNuevaGrupal');
  }
  function renderParticipantesGrupal(filtro) {
    var f = _q(filtro);
    var arr = (DATA.miembrosGrupal || []).filter(function (m) { return !f || _q(m.Nombre).indexOf(f) !== -1 || _q(m.Rol).indexOf(f) !== -1; });
    var cont = $('#fGrupParticipantes');
    if (!arr.length) { cont.innerHTML = '<span class="muted" style="font-size:.82rem">Sin coincidencias.</span>'; return; }
    cont.innerHTML = arr.map(function (m) {
      var on = grupSel[String(m.ID)] ? ' checked' : '';
      return '<label class="chk"><input type="checkbox" value="' + esc(m.ID) + '"' + on + ' /> <span>' + esc(m.Nombre) + ' <span class="muted">· ' + esc(m.Rol) + '</span></span></label>';
    }).join('');
    $all('input[type=checkbox]', cont).forEach(function (chk) {
      chk.addEventListener('change', function () { if (chk.checked) grupSel[chk.value] = true; else delete grupSel[chk.value]; });
    });
  }
  function crearGrupalUI() {
    var titulo = $('#fGrupTitulo').value.trim();
    if (!titulo) { toast('Escribe un título.', 'warn'); return; }
    var parts = Object.keys(grupSel);
    if (!parts.length) { toast('Selecciona al menos un participante.', 'warn'); return; }
    bloquear('#btnCrearGrupal', gr('crearGrupal', SESSION, { Titulo: titulo, Descripcion: $('#fGrupDesc').value.trim(), Participantes: parts, Fecha_Limite: $('#fGrupFecha').value })).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { cerrar('ovNuevaGrupal'); refrescarPanel(false); if (r.id) setTimeout(function () { abrirChatGrupal(r.id); }, 250); }
    }).catch(errToast);
  }

  function pintarTodo() {
    // Cada sección se pinta de forma aislada: si una fallara, las demás se muestran igual.
    // El dashboard (pintarKpis) va después de pintarBadges: sus accesos rápidos leen los contadores del menú.
    [pintarResumen, pintarPosts, pintarCliProg, pintarClientes, pintarUsuarios,
     pintarAsignaciones, pintarSolicitudes, pintarMisActividades, pintarGrupales, pintarBadges, pintarKpis, refrescarAreaAbierta, pintarAvatarSidebar, pintarPerfilHead, aplicarConfigMarca, refrescarSolsActividadAbierto, refrescarVerSolicitudAbierta, refrescarChatGrupalAbierto, refrescarVistasAbiertas, aplicarColoresFichas, pintarAlmacen, detectarNotificaciones]
      .forEach(function (fn) {
        try { fn(); }
        catch (e) { if (window.console) console.error('Error al pintar (' + (fn.name || '?') + '):', e); }
      });
  }

  function pintarBadges() {
    var pendP = (DATA.tareas || []).filter(function (t) { return t.Estado_Tarea === 'Pendiente' || (t.Estado_Tarea === EST_POR_APROBAR && t._puedeAprobar); }).length;
    var progP = (DATA.tareas || []).filter(function (t) { return t.Estado_Tarea === 'En Progreso'; }).length;
    var bpp = $('#nPostsPend'); if (bpp) { bpp.textContent = pendP; bpp.style.display = pendP ? '' : 'none'; }
    var bpr = $('#nPostsProg'); if (bpr) { bpr.textContent = progP; bpr.style.display = progP ? '' : 'none'; }

    var pend = (DATA.solicitudes || []).filter(function (s) {
      return (s._puedoAtender) || ((s._paraMi || String(s.Para_ID) === String(PERFIL.id)) && s.Estado !== 'Atendido');
    }).length;
    var bs = $('#nSolic'); bs.textContent = pend; bs.style.display = pend ? '' : 'none';

    var nAct = (DATA.misActividades || []).filter(function (a) {
      return a._esResponsable && a.Estado !== 'Finalizado';
    }).length;
    var ba = $('#nMisAct'); if (ba) { ba.textContent = nAct; ba.style.display = nAct ? '' : 'none'; }
    var bac = $('#nMisActConta'); if (bac) { bac.textContent = nAct; bac.style.display = nAct ? '' : 'none'; }

    var nGrup = (DATA.grupales || []).filter(function (g) { return g.Estado === 'Abierta'; }).length;
    var bg = $('#nGrupales'); if (bg) { bg.textContent = nGrup; bg.style.display = nGrup ? '' : 'none'; }
    // Mensajes sin leer en los chats grupales (se quitan al abrir cada chat).
    var nNL = totalNoLeidos();
    var bnl = $('#nGrupNoLeidos'); if (bnl) { bnl.textContent = nNL > 99 ? '99+' : nNL; bnl.style.display = nNL ? '' : 'none'; bnl.title = nNL + (nNL === 1 ? ' mensaje sin leer' : ' mensajes sin leer'); }

    // Badge agregado del grupo "Actividades" (visible cuando el desplegable está colapsado).
    var totalAct = pendP + progP + nAct + nGrup + pend + nNL;
    var bagg = $('#nActGrupo'); if (bagg) { bagg.textContent = totalAct; bagg.style.display = totalAct ? '' : 'none'; }
  }

  /* ---------- KPIs: los pinta el dashboard por rol (ver DASHBOARD POR ROL) ---------- */
  function pintarKpis() { pintarDashboard(); }

  /* ---------- Resumen (tarjetas recientes) ---------- */
  function pintarResumen() {
    var arr = (DATA.tareas || []).slice().sort(function (a, b) {
      return String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || ''));
    }).slice(0, 6);
    var cont = $('#resumenCards');
    if (!arr.length) { cont.innerHTML = vacio('film', 'Aún no hay actividad registrada.'); return; }
    if (esClienteUI()) { cont.innerHTML = '<div class="pf-grid">' + arr.map(cardPf).join('') + '</div>'; enlazarPf(cont); return; }
    cont.innerHTML = arr.map(tarjetaTarea).join('');
    enlazarTarjetas(cont);
  }

  /* ---------- Posts (grid principal) ---------- */
  // Muestra en cada botón de estado el número de actividades registradas en ese estado.
  function actualizarContadoresPost() {
    var tareas = DATA.tareas || [];
    var conteo = {};
    tareas.forEach(function (t) { var e = t.Estado_Tarea || 'Pendiente'; conteo[e] = (conteo[e] || 0) + 1; });
    $all('[data-fpost]').forEach(function (chip) {
      var key = chip.getAttribute('data-fpost');
      var n = (key === 'todos') ? tareas.length : (conteo[key] || 0);
      var span = chip.querySelector('.chip-n');
      if (!span) { span = document.createElement('span'); span.className = 'chip-n'; chip.appendChild(span); }
      span.textContent = n;
      if (key === EST_POR_APROBAR) chip.style.display = n ? '' : 'none';   // solo aparece si hay alguna
    });
    if (fltr.post === EST_POR_APROBAR && !(conteo[EST_POR_APROBAR] > 0)) {
      fltr.post = 'todos';
      $all('[data-fpost]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-fpost') === 'todos'); });
    }
  }

  /* ===================== SESIÓN DEL CLIENTE · portafolio, aprobación y programaciones =====================
   * Tema editorial (html.tema-cliente): fondo negro, títulos grandes, filtros en píldora y portafolio en cuadrícula.
   * El cliente ve las producciones que el estudio le reportó (finalizadas para aprobar y publicadas), las filtra
   * por plataforma, las aprueba u observa, hace solicitudes y programa actividades con su equipo. */
  var PLATAFORMAS = [
    { k: 'tiktok', l: 'TikTok', campo: 'Link_TikTok', ic: 'fa-brands fa-tiktok' },
    { k: 'instagram', l: 'Instagram', campo: 'Link_Instagram', ic: 'fa-brands fa-instagram' },
    { k: 'facebook', l: 'Facebook', campo: 'Link_Facebook', ic: 'fa-brands fa-facebook-f' },
    { k: 'youtube', l: 'YouTube', campo: 'Link_YouTube', ic: 'fa-brands fa-youtube' }
  ];
  var EST_CLI = [['', 'Todo'], ['pend', 'Por aprobar'], ['apr', 'Aprobadas'], ['pub', 'Publicadas'], ['corr', 'En corrección']];
  var cliPf = { plat: '', est: '' };
  function esClienteUI() { return !!PERFIL && PERFIL.rol === 'Cliente'; }
  function platCampo(k) { var p = PLATAFORMAS.filter(function (x) { return x.k === k; })[0]; return p ? p.campo : ''; }
  function platDe(t) { return PLATAFORMAS.filter(function (p) { return t[p.campo]; }); }
  // Estado de la producción tal como lo entiende el cliente.
  function estadoCli(t) {
    var e = t.Estado_Tarea, a = t.Aprob_Cliente;
    if (e === 'En Progreso' || e === 'Pendiente') return { k: 'corr', l: 'En corrección', ic: 'fa-rotate' };
    if (e === 'Finalizado' && a !== 'Aprobado' && a !== 'Observado') return { k: 'pend', l: 'Espera tu aprobación', ic: 'fa-hourglass-half' };
    if (e === 'Publicado') return { k: 'pub', l: a === 'Aprobado' ? 'Publicada · aprobada' : a === 'Observado' ? 'Publicada · con observaciones' : 'Publicada', ic: 'fa-bullhorn' };
    if (a === 'Observado') return { k: 'obs', l: 'Con tus observaciones', ic: 'fa-comment-dots' };
    return { k: 'apr', l: 'Aprobada', ic: 'fa-thumbs-up' };
  }
  function pasaEstCli(t, k) {
    var e = estadoCli(t).k;
    if (!k) return true;
    if (k === 'pend') return e === 'pend';
    if (k === 'pub') return t.Estado_Tarea === 'Publicado';
    if (k === 'apr') return t.Estado_Tarea !== 'Publicado' && (e === 'apr' || t.Aprob_Cliente === 'Aprobado');
    if (k === 'corr') return e === 'corr' || e === 'obs';
    return true;
  }
  function porAprobarCli() { return (DATA.tareas || []).filter(function (t) { return estadoCli(t).k === 'pend'; }); }
  function fechaCorta(f) { var d = _fechaDe(String(f || '').slice(0, 10)); return d ? d.getDate() + ' ' + MESES_C[d.getMonth()] + ' ' + d.getFullYear() : ''; }
  function cardPf(t) {
    var st = estadoCli(t), pl = platDe(t);
    var ini = String(t.Titulo || '·').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
    var tag = String(t.Descripcion || '').trim();
    tag = tag ? (tag.length > 72 ? tag.slice(0, 70).trim() + '…' : tag) : (t.Fecha_Actualizacion ? 'Actualizada el ' + fechaCorta(t.Fecha_Actualizacion) : '');
    return '<article class="pf-card est-' + st.k + '" data-pfver="' + esc(t.ID_Tarea) + '" tabindex="0" role="button" aria-label="Ver ' + esc(t.Titulo) + ' (' + esc(st.l) + ')">' +
      '<div class="pf-media"' + (t.URL_Portada ? ' style="background-image:url(\'' + esc(t.URL_Portada) + '\')"' : '') + '>' +
        (t.URL_Portada ? '' : '<span class="pf-ph" aria-hidden="true">' + esc(ini) + '</span>') +
        '<span class="pf-flag"><i class="fa-solid ' + st.ic + '"></i> ' + esc(st.l) + '</span>' +
        (pl.length ? '<span class="pf-plats">' + pl.map(function (p) { return '<i class="' + p.ic + '" title="' + p.l + '"></i>'; }).join('') + '</span>' : '') +
        (t.Video_URL ? '<span class="pf-play" aria-hidden="true"><i class="fa-solid fa-play"></i></span>' : '') +
      '</div>' +
      '<h3>' + esc(t.Titulo) + '</h3>' + (tag ? '<p>' + esc(tag) + '</p>' : '') + '</article>';
  }
  function enlazarPf(cont) {
    $all('[data-pfver]', cont).forEach(function (c) {
      c.onclick = function () { abrirDetalle(c.getAttribute('data-pfver')); };
      c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirDetalle(c.getAttribute('data-pfver')); } };
    });
  }
  // Portafolio del cliente: filtros por plataforma y por estado, y cuadrícula de producciones.
  function pintarPortafolioCliente() {
    var cont = $('#postsGrid'); if (!cont) return;
    cont.setAttribute('data-vista', 'portafolio');
    var T = DATA.tareas || [];
    var enPlat = function (t, k) { return !k || !!t[platCampo(k)]; };
    var pills = function (lista, attr, actual) {
      return lista.map(function (o) {
        return '<button type="button" class="pf-pill' + (actual === o.k ? ' on' : '') + '" data-' + attr + '="' + o.k + '" aria-pressed="' + (actual === o.k) + '"' + (o.n || o.k === actual || !o.k ? '' : ' disabled') + '>' +
          (o.ic ? '<i class="' + o.ic + '"></i> ' : '') + esc(o.l) + ' <span>' + o.n + '</span></button>';
      }).join('');
    };
    var plats = [{ k: '', l: 'Todas', n: T.filter(function (t) { return pasaEstCli(t, cliPf.est); }).length }].concat(PLATAFORMAS.map(function (p) {
      return { k: p.k, l: p.l, ic: p.ic, n: T.filter(function (t) { return t[p.campo] && pasaEstCli(t, cliPf.est); }).length };
    }));
    var ests = EST_CLI.map(function (e) { return { k: e[0], l: e[1], n: T.filter(function (t) { return pasaEstCli(t, e[0]) && enPlat(t, cliPf.plat); }).length }; });
    var arr = T.filter(function (t) { return pasaEstCli(t, cliPf.est) && enPlat(t, cliPf.plat); }).sort(function (a, b) {
      var pa = estadoCli(a).k === 'pend' ? 0 : 1, pb = estadoCli(b).k === 'pend' ? 0 : 1;
      return (pa - pb) || String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || ''));
    });
    var nPend = porAprobarCli().length;
    cont.innerHTML = '<div class="pf">' +
      (nPend ? '<button type="button" class="pf-aviso" data-pfest="pend"><span class="pf-aviso-n">' + nPend + '</span><span><b>' + (nPend === 1 ? 'Una producción espera' : nPend + ' producciones esperan') + ' tu aprobación</b><small>Revísalas: puedes aprobarlas o enviar observaciones.</small></span><i class="fa-solid fa-arrow-right"></i></button>' : '') +
      '<div class="pf-bar">' +
        '<div class="pf-pills" role="group" aria-label="Filtrar por plataforma">' + pills(plats, 'pfplat', cliPf.plat) + '</div>' +
        '<div class="pf-pills pf-pills-est" role="group" aria-label="Filtrar por estado">' + pills(ests, 'pfest', cliPf.est) + '</div>' +
      '</div>' +
      (arr.length ? '<div class="pf-grid">' + arr.map(cardPf).join('') + '</div>'
        : '<div class="pf-vacio"><i class="fa-regular fa-images"></i><b>' + (T.length ? 'No hay producciones con estos filtros.' : 'Aún no hay producciones reportadas.') + '</b>' +
          '<span>' + (T.length ? 'Prueba con otra plataforma o estado.' : 'Cuando el estudio termine o publique tus piezas, aparecerán aquí.') + '</span></div>') +
    '</div>';
    $all('[data-pfplat]', cont).forEach(function (b) { b.onclick = function () { cliPf.plat = b.getAttribute('data-pfplat'); pintarPortafolioCliente(); }; });
    $all('[data-pfest]', cont).forEach(function (b) { b.onclick = function () { cliPf.est = cliPf.est === b.getAttribute('data-pfest') && b.classList.contains('pf-aviso') ? '' : b.getAttribute('data-pfest'); pintarPortafolioCliente(); }; });
    enlazarPf(cont);
  }

  // Bloque de respuesta del cliente en el detalle: estado, acciones y sus solicitudes.
  var CLI_SOLS = {};
  function panelCliDetalle(t) {
    var st = estadoCli(t), e = t.Estado_Tarea, nota = t.Aprob_Cliente_Nota ? '<q>' + esc(t.Aprob_Cliente_Nota) + '</q>' : '';
    var revisable = ['Finalizado', 'Aprobado', 'Publicado'].indexOf(e) !== -1;
    var txt = {
      pend: '<b>El estudio terminó esta producción y espera tu aprobación.</b> Revísala y apruébala, o cuéntanos qué te gustaría cambiar.',
      corr: '<b>El equipo está trabajando en tus observaciones.</b> ' + nota + ' Te la volveremos a reportar cuando esté lista.',
      obs: '<b>Enviaste observaciones' + (t.Aprob_Cliente_Fecha ? ' el ' + esc(fechaCorta(t.Aprob_Cliente_Fecha)) : '') + '.</b> ' + nota + ' El equipo ya fue avisado.',
      apr: '<b>Aprobaste esta producción' + (t.Aprob_Cliente_Fecha ? ' el ' + esc(fechaCorta(t.Aprob_Cliente_Fecha)) : '') + '.</b> ' + nota,
      pub: t.Aprob_Cliente === 'Aprobado' ? '<b>Publicada y aprobada por ti.</b> ' + nota
         : t.Aprob_Cliente === 'Observado' ? '<b>Publicada · enviaste observaciones.</b> ' + nota + ' El equipo ya fue avisado.'
         : '<b>Esta producción ya está publicada.</b> ¿Todo bien? Dale tu conformidad o envía observaciones.'
    }[st.k];
    var btns = '';
    if (revisable && t.Aprob_Cliente !== 'Aprobado') btns += '<button type="button" class="btn btn-primary" data-cliacc="aprobar"><i class="fa-solid fa-thumbs-up"></i> Aprobar</button>';
    if (revisable) btns += '<button type="button" class="btn btn-ghost" data-cliacc="observar"><i class="fa-solid fa-comment-dots"></i> Enviar observaciones</button>';
    btns += '<button type="button" class="btn btn-ghost" data-cliacc="solicitud"><i class="fa-solid fa-inbox"></i> Nueva solicitud</button>';
    return '<div class="cli-panel est-' + st.k + '"><div class="cli-panel-st"><span class="cli-panel-ic"><i class="fa-solid ' + st.ic + '"></i></span><p>' + txt + '</p></div>' +
      '<div class="cli-panel-acts">' + btns + '</div>' +
      '<div class="cli-sols" id="cliSols">' + htmlCliSols(t.ID_Tarea) + '</div></div>';
  }
  function htmlCliSols(id) {
    var lista = CLI_SOLS[String(id)];
    if (!lista) return '<h4 class="detalle-h"><i class="fa-solid fa-inbox"></i> Tus solicitudes</h4><div class="skeleton" style="height:46px;border-radius:0"></div>';
    if (!lista.length) return '<h4 class="detalle-h"><i class="fa-solid fa-inbox"></i> Tus solicitudes</h4><p class="muted cli-sols-vacio">Aún no hiciste solicitudes sobre esta producción.</p>';
    return '<h4 class="detalle-h"><i class="fa-solid fa-inbox"></i> Tus solicitudes (' + lista.length + ')</h4>' + lista.map(function (x) {
      var at = x.Estado === 'Atendido';
      return '<article class="cli-sol' + (at ? ' at' : '') + '">' +
        '<header><b>' + esc(x.Asunto) + '</b><span class="badge ' + (at ? 'b-ok' : x.Estado === 'Pendiente' ? 'b-warn' : 'b-info') + '">' + (at ? 'Atendida' : x.Estado === 'Pendiente' ? 'Reabierta' : 'En revisión') + '</span>' +
          '<time class="mono">' + esc(String(x.Fecha).slice(0, 16)) + '</time></header>' +
        (x.Descripcion ? '<p>' + esc(x.Descripcion) + '</p>' : '') + htmlLinksComp(x.Links) +
        (x.Nota_Pendiente && !at ? '<p class="cli-sol-falta"><i class="fa-solid fa-rotate-left"></i> Falta: ' + esc(x.Nota_Pendiente) + '</p>' : '') +
        (x.Resp_Comentario ? '<div class="cli-sol-resp"><span>Respuesta del estudio</span>' + esc(x.Resp_Comentario) + '</div>' : '') +
        (x.Respuestas.length ? '<ul class="cli-sol-hilo">' + x.Respuestas.map(function (r) {
          return '<li class="' + (r.Mio ? 'mio' : '') + '"><b>' + esc(r.Nombre) + '</b> ' + esc(r.Texto) + htmlLinksComp(r.Links) + '<time class="mono">' + esc(String(r.Fecha).slice(0, 16)) + '</time></li>';
        }).join('') + '</ul>' : '') +
        '<div class="cli-sol-acts">' +
          (x._puedoComentar ? '<button type="button" class="btn btn-ghost btn-sm" data-cliacc="comentar" data-sol="' + esc(x.ID) + '"><i class="fa-regular fa-comment"></i> Comentar</button>' : '') +
          (x._puedoReabrir ? '<button type="button" class="btn btn-ghost btn-sm" data-cliacc="reabrir" data-sol="' + esc(x.ID) + '"><i class="fa-solid fa-rotate-left"></i> Reabrir</button>' : '') +
        '</div></article>';
    }).join('');
  }
  function cargarCliSols(id) {
    gr('solicitudesClienteTarea', SESSION, id).then(function (r) {
      if (!r || !r.ok) return;
      CLI_SOLS[String(id)] = r.solicitudes || [];
      var box = $('#cliSols'); if (box && detalleAbierto === String(id)) box.innerHTML = htmlCliSols(id);
    }).catch(function () {});
  }
  var CLI_ACC = {
    aprobar: { t: 'Aprobar producción', ic: 'fa-thumbs-up', btn: 'Aprobar', lb: 'Comentario para el equipo (opcional)', ph: '¡Quedó excelente! …',
      ayuda: function (t) { return t && t.Estado_Tarea === 'Finalizado' ? 'Al aprobarla, el equipo podrá publicarla.' : 'Registraremos tu conformidad con esta publicación.'; } },
    observar: { t: 'Enviar observaciones', ic: 'fa-comment-dots', btn: 'Enviar observaciones', lb: '¿Qué te gustaría cambiar?', ph: 'Ej. Cambiar la música del final y acortar la intro…', req: true,
      ayuda: function (t) { return t && t.Estado_Tarea === 'Publicado' ? 'El equipo recibirá tus observaciones sobre esta publicación.' : 'La producción volverá al equipo para corregirla y te la reportarán de nuevo.'; } },
    solicitud: { t: 'Nueva solicitud', ic: 'fa-inbox', btn: 'Enviar solicitud', lb: 'Detalle (opcional)', ph: 'Cuéntanos qué necesitas…', asunto: true, link: true,
      ayuda: function () { return 'El equipo de tu producción la recibirá y te responderá aquí.'; } },
    comentar: { t: 'Comentar solicitud', ic: 'fa-comment', btn: 'Enviar comentario', lb: 'Tu comentario', ph: '', req: true, link: true, ayuda: function () { return ''; } },
    reabrir: { t: 'Reabrir solicitud', ic: 'fa-rotate-left', btn: 'Reabrir', lb: '¿Qué falta?', ph: 'Ej. Falta el subtítulo en la versión vertical…', req: true,
      ayuda: function () { return 'La solicitud volverá al equipo como pendiente.'; } }
  };
  var cliAcc = { modo: '', id: '', sol: '' };
  function abrirCliAccion(modo, id, sol) {
    var c = CLI_ACC[modo], t = tareaPorId(id); if (!c) return;
    cliAcc = { modo: modo, id: String(id || ''), sol: sol || '' };
    $('#tlCliAccion').innerHTML = '<i class="fa-solid ' + c.ic + '"></i> ' + esc(c.t);
    $('#cliAccProd').textContent = t ? t.Titulo : '';
    var ay = c.ayuda(t); $('#cliAccAyuda').textContent = ay; $('#cliAccAyuda').style.display = ay ? '' : 'none';
    $('#cliAccAsuntoWrap').style.display = c.asunto ? '' : 'none';
    $('#cliAccLinkWrap').style.display = c.link ? '' : 'none';
    $('#lbCliAccTexto').textContent = c.lb; $('#fCliAccTexto').placeholder = c.ph || '';
    ['#fCliAccAsunto', '#fCliAccTexto', '#fCliAccLink'].forEach(function (s) { $(s).value = ''; $(s).classList.remove('inv'); });
    $('#btnCliAccion').innerHTML = '<i class="fa-solid ' + c.ic + '"></i> ' + esc(c.btn);
    abrir('ovCliAccion');
    setTimeout(function () { try { (c.asunto ? $('#fCliAccAsunto') : $('#fCliAccTexto')).focus(); } catch (e) {} }, 60);
  }
  function enviarCliAccion() {
    var c = CLI_ACC[cliAcc.modo]; if (!c) return;
    var asunto = $('#fCliAccAsunto').value.trim(), texto = $('#fCliAccTexto').value.trim(), link = $('#fCliAccLink').value.trim();
    if (c.asunto && !asunto) { toast('Escribe el asunto de tu solicitud.', 'warn'); marcarInvalido('#fCliAccAsunto'); return; }
    if (c.req && texto.length < 5) { toast(cliAcc.modo === 'observar' ? 'Cuéntanos qué te gustaría cambiar (al menos unas palabras).' : 'Escribe un poco más.', 'warn'); marcarInvalido('#fCliAccTexto'); return; }
    if (link && !/^https?:\/\/\S+$/i.test(link)) { toast('El enlace debe empezar con https:// y no tener espacios.', 'warn'); marcarInvalido('#fCliAccLink'); return; }
    var links = link ? [{ URL: link, Titulo: 'Referencia' }] : [];
    var p = cliAcc.modo === 'aprobar' || cliAcc.modo === 'observar' ? gr('accionClienteTarea', SESSION, cliAcc.id, cliAcc.modo, texto)
          : cliAcc.modo === 'solicitud' ? gr('solicitudClienteTarea', SESSION, cliAcc.id, asunto, texto, links)
          : cliAcc.modo === 'comentar' ? gr('responderSolicitud', SESSION, cliAcc.sol, texto, links)
          : gr('reabrirSolicitud', SESSION, cliAcc.sol, texto, {});
    var id = cliAcc.id;
    bloquear('#btnCliAccion', p).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) { if (r.campo === 'nota') marcarInvalido('#fCliAccTexto'); return; }
      cerrar('ovCliAccion');
      cargarCliSols(id);
      refrescarPanel(false);
    }).catch(errToast);
  }

  // Resumen del cliente: lo que espera su aprobación y sus programaciones.
  function wAprobCli(lista) {
    if (!lista.length) return wVacio('circle-check', 'Nada pendiente: cuando el estudio te reporte una producción terminada, podrás aprobarla aquí.');
    return '<div class="pf-grid pf-grid-mini">' + lista.slice(0, 6).map(cardPf).join('') + '</div>';
  }
  function wCliProg() {
    var P = (DATA.programaciones || []).filter(function (p) { return p.Estado !== 'Realizada'; })
      .slice().sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); }).slice(0, 4);
    var btn = '<button type="button" class="btn btn-primary btn-sm" data-cliprognueva><i class="fa-solid fa-plus"></i> Programar</button>';
    if (!P.length) return wVacio('calendar-plus', 'Programa sesiones, reuniones o entregas: tu equipo las verá en su cronograma.') + '<div class="crono-vacio-acc">' + btn + '</div>';
    return '<ul class="agenda">' + P.map(function (p) {
      var dt = _fechaDe(p.Fecha), et = etiquetaPlazo(p);
      return '<li class="ag" data-progcli="' + esc(p.ID) + '" tabindex="0"><div class="ag-date"><b>' + (dt ? dt.getDate() : '—') + '</b><span>' + (dt ? MESES_C[dt.getMonth()] : '') + '</span></div>' +
        '<div class="ag-body"><b>' + esc(p.Titulo) + '</b><span>' + esc(p.Descripcion || 'Sin descripción') + '</span></div>' + btnReunion(p.Link_Reunion, 'ic') +
        '<span class="ag-left ' + et.cls + '">' + esc(et.t) + '</span></li>';
    }).join('') + '</ul><div class="crono-vacio-acc">' + btn + '</div>';
  }

  // Programaciones del cliente (vista propia).
  var cpFiltro = 'pend';
  function pintarCliProg() {
    var cont = $('#cliProgLista'); if (!cont || !esClienteUI()) return;
    var P = (DATA.programaciones || []).slice().sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    var n = { pend: P.filter(function (p) { return p.Estado !== 'Realizada'; }).length, real: P.filter(function (p) { return p.Estado === 'Realizada'; }).length, todas: P.length };
    $all('#vistaCliProg [data-cpf]').forEach(function (b) {
      var k = b.getAttribute('data-cpf'); b.classList.toggle('on', k === cpFiltro); b.setAttribute('aria-pressed', String(k === cpFiltro));
      b.innerHTML = { pend: 'Próximas', real: 'Realizadas', todas: 'Todas' }[k] + ' <span>' + n[k] + '</span>';
    });
    var arr = cpFiltro === 'pend' ? P.filter(function (p) { return p.Estado !== 'Realizada'; }) : cpFiltro === 'real' ? P.filter(function (p) { return p.Estado === 'Realizada'; }) : P;
    if (!arr.length) {
      cont.innerHTML = '<div class="pf-vacio"><i class="fa-regular fa-calendar"></i><b>' + (P.length ? 'No hay programaciones en esta lista.' : 'Aún no programaste actividades.') + '</b>' +
        '<span>Usa <b>Programar actividad</b>: tu equipo asignado la verá en su cronograma.</span></div>';
      return;
    }
    cont.innerHTML = arr.map(function (p) { return htmlProgFila(p, true, false); }).join('');
    $all('[data-progedit]', cont).forEach(function (b) { b.onclick = function () { abrirProgramacion(b.getAttribute('data-progedit')); }; });
    $all('[data-progtoggle]', cont).forEach(function (b) {
      b.onclick = function () { var p = progPorIdGlobal(b.getAttribute('data-progtoggle')); if (p) marcarProgramacionUI(p, p.Estado === 'Realizada' ? 'Pendiente' : 'Realizada'); };
    });
    $all('[data-progdel]', cont).forEach(function (b) {
      b.onclick = function () {
        var p = progPorIdGlobal(b.getAttribute('data-progdel')); if (!p) return;
        confirmar('Eliminar programación', '¿Eliminar «' + p.Titulo + '»? Tu equipo dejará de verla en su cronograma.', 'Eliminar').then(function (ok) {
          if (!ok) return;
          gr('eliminarProgramacion', SESSION, p.ID).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { aplicarProgLocal(p, true); refrescarPanel(false); } }).catch(errToast);
        });
      };
    });
  }
  function progPorIdGlobal(id) { return (DATA.programaciones || []).filter(function (p) { return String(p.ID) === String(id); })[0]; }

  function pintarPosts() {
    actualizarContadoresPost();
    if (esClienteUI()) { pintarPortafolioCliente(); return; }   // el cliente ve su portafolio
    var q = fltr.postQ.toLowerCase();
    var arr = (DATA.tareas || []).filter(function (t) {
      var okF = fltr.post === 'todos' || String(t.Estado_Tarea) === fltr.post;
      var okQ = !q || (String(t.Titulo) + ' ' + t.Cliente + ' ' + t.Disenador).toLowerCase().indexOf(q) !== -1;
      return okF && okQ && pasaFav('posts', t);
    });
    var cont = $('#postsGrid');
    var modo = prepararContVista(cont, 'posts');
    trasPintarFav('posts', arr.length);
    if (!arr.length) { cont.innerHTML = vacio('photo-film', nFavActivos('posts') ? 'No hay producciones con estos filtros.' : 'No hay posts que coincidan.'); return; }
    if (modo === 'fichas') cont.innerHTML = arr.map(tarjetaTarea).join('');
    else cont.innerHTML = vistaPosts(arr, modo);
    if (modo === 'grupos') enlazarGrupos(cont);
    enlazarTarjetas(cont);
    enlazarAbrirVista(cont, abrirDetalle);
  }

  // Estados que el rol actual puede asignar (espejo del backend; el servidor revalida).
  var ESTADO_LBL = { 'Por Aprobar': 'Pendiente de aprobación', 'Pendiente': 'Pendiente', 'En Progreso': 'En progreso', 'Finalizado': 'Finalizado', 'Aprobado': 'Aprobado', 'Publicado': 'Publicado' };
  function estadosPermitidosUI(rol, actual, puedeAprobar) {
    actual = actual || 'Pendiente';
    var trabajo = ['Pendiente', 'En Progreso', 'Finalizado'];
    if (rol === 'Administrador' || rol === 'SuperAdmin') return ['Pendiente', 'En Progreso', 'Finalizado', 'Aprobado', 'Publicado'];
    if (rol === 'Coordinador') {
      if (puedeAprobar) return ['Pendiente', 'En Progreso', 'Finalizado', 'Aprobado', 'Publicado'];
      if (actual === 'Aprobado') return ['Aprobado', 'Publicado'];
      if (actual === 'Publicado') return ['Publicado'];
      return trabajo;
    }
    if (rol === 'Diseñador') {
      if (actual === 'Pendiente' || actual === 'En Progreso') return ['En Progreso'];
      return [actual];
    }
    return [actual];
  }

  function estadoBadge(estado) {
    var e = String(estado || 'Pendiente').toLowerCase();
    if (e === 'por aprobar') return '<span class="badge b-poraprob">Pendiente de aprobación</span>';
    if (e === 'publicado') return '<span class="badge b-pub">Publicado</span>';
    if (e === 'aprobado') return '<span class="badge b-apr">Aprobado</span>';
    if (e === 'finalizado') return '<span class="badge b-ok">Finalizado</span>';
    if (e === 'en progreso') return '<span class="badge b-info">En progreso</span>';
    return '<span class="badge b-warn">Pendiente</span>';
  }

  function tarjetaTarea(t) {
    var esGestor = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || PERFIL.rol === 'Coordinador';
    var esDis = PERFIL.rol === 'Diseñador';
    var esCliente = PERFIL.rol === 'Cliente';
    var cover = t.URL_Portada
      ? '<div class="cover cover-zoom" data-portada="' + esc(t.URL_Portada) + '" data-portada-tit="' + esc(t.Titulo) + '" title="Ver portada" style="background-image:url(\'' + esc(t.URL_Portada) + '\')"><span class="zoom-ic"><i class="fa-solid fa-magnifying-glass-plus"></i></span>'
      : '<div class="cover"><span class="ph"><i class="fa-solid fa-image"></i></span>';
    var reportPill = (esGestor) ? (t.Estado_Reportado === 'Si'
        ? '<span class="badge b-ok">Reportado</span>'
        : '<span class="badge b-mute">Oculto</span>') : '';
    var obsPill = (t.Observada_Fecha && t.Estado_Tarea === 'En Progreso')
      ? '<span class="badge b-obs" title="' + esc('Volvió a En progreso' + (t.ObservadaPorNombre ? ' · ' + t.ObservadaPorNombre : '') + ' · ' + String(t.Observada_Fecha).slice(0, 16)) + '"><i class="fa-solid fa-rotate-left"></i> Observada</span>' : '';
    var tag = '<div class="tag">' + estadoBadge(t.Estado_Tarea) + obsPill + reportPill + '</div>';
    var acciones = accionesTarea(t);
    return '<article class="card" data-card="' + esc(t.ID_Tarea) + '" data-ficha="' + esc(t.ID_Tarea) + '">' +
      cover + tag + '</div>' +
      '<div class="cbody">' +
        '<h3>' + esc(t.Titulo) + '</h3>' +
        '<div class="meta">' +
          '<span><i class="fa-solid fa-building"></i> <b>' + esc(t.Cliente) + '</b></span>' +
          (esCliente ? '' : '<span><i class="fa-solid fa-user-pen"></i> ' + (t.Disenador ? esc(t.Disenador) : '<span class="muted">Sin responsable</span>') + '</span>') +
          (!esCliente && t.AreaTarea ? '<span title="Área de la producción"><i class="fa-solid fa-sitemap"></i> ' + esc(etiquetaArea(t.AreaTarea)) + '</span>' : '') +
          (!esCliente && t._reasignada ? '<span class="reasig-chip" title="Reasignada por ' + esc(t.ReasignadoPorNombre || 'el Jefe de Área') + (t.DisenadorOriginal ? ' · asignada a la marca: ' + esc(t.DisenadorOriginal) : '') + '"><i class="fa-solid fa-people-arrows"></i> Reasignada' + (t.DisenadorOriginal ? ' · antes ' + esc(t.DisenadorOriginal) : '') + '</span>' : '') +
          (esCliente ? '' : '<span title="Autor de la producción"><i class="fa-solid fa-user-tie"></i> ' + esc(t.CreadorNombre) + '</span>') +
          '<span><i class="fa-regular fa-calendar"></i> ' + esc(t.Fecha_Limite || '—') + '</span>' +
        '</div>' +
        (esCliente ? '' : infoAprobFicha(t)) +
        (esCliente || t.Estado_Reportado !== 'Si' ? '' : '<div class="ficha-cli">' + chipCliente(t) +
          (t.Aprob_Cliente === 'Observado' && t.Aprob_Cliente_Nota ? '<span class="ficha-cli-nota">«' + esc(t.Aprob_Cliente_Nota) + '»</span>' : '') + '</div>') +
        (t.Descripcion ? '<p class="desc">' + esc(t.Descripcion) + '</p>' : '') +
      '</div>' +
      '<div class="cfoot">' +
        (redesLinks(t) || '<span class="muted" style="font-size:.78rem">Sin enlaces</span>') +
        '<div class="spacer" style="flex:1"></div>' + controlColorFicha(t.ID_Tarea) + acciones +
      '</div>' +
    '</article>';
  }
  // Reporte al cliente y su respuesta (aprobación u observación), para el panel interno.
  function chipCliente(t) {
    if (!t || t.Estado_Reportado !== 'Si') return '';
    var a = t.Aprob_Cliente;
    if (a === 'Pendiente') return '<span class="badge b-cli-pend" title="Reportada para la aprobación del cliente"><i class="fa-solid fa-hourglass-half"></i> Cliente: por aprobar</span>';
    if (a === 'Aprobado') return '<span class="badge b-ok" title="' + esc(t.Aprob_Cliente_Nota || 'El cliente la aprobó') + '"><i class="fa-solid fa-thumbs-up"></i> Cliente: aprobó</span>';
    if (a === 'Observado') return '<span class="badge b-obs" title="' + esc(t.Aprob_Cliente_Nota || '') + '"><i class="fa-solid fa-comment-dots"></i> Cliente: observó</span>';
    return '<span class="badge b-info"><i class="fa-solid fa-bullhorn"></i> Reportada al cliente</span>';
  }
  // Reportar (u ocultar) al cliente. Una Finalizada queda esperando su aprobación: se avisa antes de reportarla.
  function reportarUI(t, on) {
    var seguir = (on && t.Estado_Tarea === 'Finalizado')
      ? confirmar('Reportar al cliente', 'Al reportarla, el cliente podrá verla y dar su aprobación (o enviar observaciones). Si la aprueba, pasará a Aprobado.', 'Reportar para aprobación')
      : Promise.resolve(true);
    return seguir.then(function (okC) {
      if (!okC) return null;
      return gr('reportarTarea', SESSION, t.ID_Tarea, on).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); return r; });
    }).catch(errToast);
  }
  // Botones de acción de una producción (los mismos en todas las vistas).
  function accionesTarea(t) {
    var esGestor = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || PERFIL.rol === 'Coordinador';
    var esDis = PERFIL.rol === 'Diseñador';
    var esCliente = PERFIL.rol === 'Cliente';
    var acciones = '<button class="btn btn-ghost btn-sm" data-ver="' + esc(t.ID_Tarea) + '"><i class="fa-solid fa-eye"></i> Ver</button>';
    // Pendiente de aprobación: solo aprobar (Jefe / admin), editar (creador / Jefe / admin) y eliminar.
    if (t.Estado_Tarea === EST_POR_APROBAR) {
      if (t._puedeAprobar) acciones += '<button class="btn btn-primary btn-sm" data-aprobar="' + esc(t.ID_Tarea) + '"><i class="fa-solid fa-circle-check"></i> Aprobar</button>';
      if (t._puedeEditarAprob && !t._puedeAprobar) acciones += '<button class="btn btn-ghost btn-sm" data-editaprob="' + esc(t.ID_Tarea) + '"><i class="fa-solid fa-pen-to-square"></i> Editar</button>';
      if (esAdminRol()) acciones += '<button class="btn btn-danger btn-sm btn-icon" data-deltarea="' + esc(t.ID_Tarea) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>';
      return acciones;
    }
    if (t._puedeReasignar) acciones += '<button class="btn btn-ghost btn-sm" data-reasig="' + esc(t.ID_Tarea) + '" title="Reasignar a otro integrante del área"><i class="fa-solid fa-people-arrows"></i> ' + (t._reasignada ? 'Reasignada' : 'Reasignar') + '</button>';
    if (t._porAprobacion && t._puedeEditarAprob) acciones += '<button class="btn btn-ghost btn-sm" data-editaprob="' + esc(t.ID_Tarea) + '"><i class="fa-solid fa-pen-to-square"></i> Editar</button>';
    if (t.Video_URL) acciones += '<button class="btn btn-fill btn-sm" data-vervid="' + esc(t.Video_URL) + '"><i class="fa-solid fa-circle-play"></i> Ver video</button>';
    if (!esCliente) {
      var nPend = parseInt(t.SolicitudesPendientes, 10) || 0, nTot = parseInt(t.SolicitudesTotal, 10) || 0;
      // Rojo: pendientes por atender · gris: todas atendidas.
      var badgeSol = nPend > 0 ? '<span class="btn-badge" title="' + nPend + ' pendiente(s) de ' + nTot + '">' + nPend + '</span>'
                   : nTot > 0 ? '<span class="btn-badge btn-badge-ok" title="' + nTot + ' atendida(s)">' + nTot + '</span>' : '';
      acciones += '<button class="btn btn-ghost btn-sm btn-rel" data-sols="' + esc(t.ID_Tarea) + '" title="Ver y crear solicitudes de esta producción"><i class="fa-solid fa-inbox"></i> Solicitudes' + badgeSol + '</button>';
    }
    // Avance: coordinadores y administradores siempre; integrantes solo con la producción Pendiente o En progreso.
    var estT = t.Estado_Tarea || 'Pendiente';
    // (el integrante solo si es el responsable: el servidor rechaza avances de quien no lo es)
    if (esGestor || (esDis && (String(t.ID_Disenador) === String(PERFIL.id) || t._avanceEquipo) && (estT === 'Pendiente' || estT === 'En Progreso'))) {
      acciones += '<button class="btn btn-fill btn-sm" data-prog="' + esc(t.ID_Tarea) + '"><i class="fa-solid fa-pen"></i> Avance</button>';
    }
    // Reportar al cliente: administradores, Jefes (y Asistentes) de Área y coordinadores con permiso de aprobar.
    if (t._puedeReportar && !esCliente) {
      if (t.Estado_Reportado === 'Si') {
        acciones += '<button class="btn btn-ghost btn-sm" data-report="' + esc(t.ID_Tarea) + '" data-on="0" title="Dejar de mostrarla al cliente"><i class="fa-solid fa-eye-slash"></i> Ocultar al cliente</button>';
      } else if (t.Estado_Tarea === 'Publicado' || t.Estado_Tarea === 'Finalizado') {
        acciones += '<button class="btn btn-ghost btn-sm" data-report="' + esc(t.ID_Tarea) + '" data-on="1" title="' + (t.Estado_Tarea === 'Finalizado' ? 'El cliente podrá aprobarla' : 'El cliente la verá en su portafolio') + '"><i class="fa-solid fa-bullhorn"></i> ' + (t.Estado_Tarea === 'Finalizado' ? 'Reportar para aprobación' : 'Reportar') + '</button>';
      }
    }
    if (esGestor) {
      // Solo los administradores pueden eliminar producciones.
      if (esAdminRol()) acciones += '<button class="btn btn-danger btn-sm btn-icon" data-deltarea="' + esc(t.ID_Tarea) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>';
    }
    if (esCliente && t.Link_Post) {
      acciones += '<a class="btn btn-fill btn-sm" href="' + esc(t.Link_Post) + '" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Ver post</a>';
    }
    return acciones;
  }

  // Asocia clics de las tarjetas (avance, reportar, eliminar, abrir detalle de cliente)
  function enlazarTarjetas(cont) {
    $all('[data-ver]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); abrirDetalle(b.getAttribute('data-ver')); });
    });
    $all('[data-vervid]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); verVideoModal(b.getAttribute('data-vervid'), b); });
    });
    $all('[data-reasig]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); abrirReasignar(b.getAttribute('data-reasig')); });
    });
    $all('[data-aprobar]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); abrirTareaAprob('aprobar', b.getAttribute('data-aprobar')); });
    });
    $all('[data-editaprob]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var t = tareaPorId(b.getAttribute('data-editaprob')); if (!t) return;
        abrirTareaAprob(t.Estado_Tarea === EST_POR_APROBAR && !t._puedeAprobar ? 'editar' : t.Estado_Tarea === EST_POR_APROBAR ? 'aprobar' : 'editarJefe', t.ID_Tarea);
      });
    });
    $all('[data-sols]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); abrirSolsActividad(b.getAttribute('data-sols')); });
    });
    $all('[data-portada]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); verPortadaModal(b.getAttribute('data-portada'), b.getAttribute('data-portada-tit')); });
    });
    $all('[data-prog]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); abrirProgreso(b.getAttribute('data-prog')); });
    });
    $all('[data-report]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var t = tareaPorId(b.getAttribute('data-report')); if (!t) return;
        reportarUI(t, b.getAttribute('data-on') === '1');
      });
    });
    $all('[data-deltarea]', cont).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        confirmar('Eliminar tarea', '¿Eliminar esta tarea/post? No se puede deshacer.', 'Eliminar').then(function (ok) {
          if (!ok) return;
          gr('eliminarTarea', SESSION, b.getAttribute('data-deltarea')).then(function (r) {
            toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false);
          }).catch(errToast);
        });
      });
    });
    // El cliente abre el detalle al hacer clic en la tarjeta
    if (PERFIL.rol === 'Cliente') {
      $all('[data-card]', cont).forEach(function (c) {
        c.style.cursor = 'pointer';
        c.addEventListener('click', function (e) { if (e.target.closest('.ficha-paint-card')) return; abrirDetalle(c.getAttribute('data-card')); });
      });
    }
  }

  /* ===================== VISTAS: Fichas · Tabla · Lista · Miniaturas (· Agrupar en Producciones) =====================
   * Producciones, Mis Actividades, Actividades Grupales y Solicitudes. Cada usuario elige su vista en cada módulo;
   * se recuerda en este navegador al instante y en su cuenta (se aplica en todos sus dispositivos).
   * Las cuatro vistas usan los mismos botones de acción; en Tabla, Lista y Miniaturas, tocar la fila abre el elemento. */
  var VISTA_MODS = { posts: '#vistaPosts', miact: '#vistaMisActividades', grup: '#vistaGrupales', sol: '#vistaSolicitudes' };
  var VISTA_OPC = [['fichas', 'fa-table-cells-large', 'Fichas'], ['tabla', 'fa-table-list', 'Tabla'], ['lista', 'fa-list-ul', 'Lista'], ['minis', 'fa-grip', 'Miniaturas'],
                   ['grupos', 'fa-layer-group', 'Agrupar', ['posts']]];   // Agrupar (por cliente): solo en Producciones
  function vistaOpcDe(k) { return VISTA_OPC.filter(function (o) { return !o[3] || o[3].indexOf(k) !== -1; }); }
  var VISTAS = {}, vistasTimer = 0, vistasDeServidor = false;
  // Vista con la que abre cada módulo al ingresar al sistema: Producciones siempre empieza en «Agrupar»
  // (durante la sesión se respeta la vista que el usuario elija).
  var VISTA_INICIAL = { posts: 'grupos' };
  function claveVistasLocal() { return 'estudio.vistas.' + (PERFIL ? PERFIL.id : ''); }
  function vistaDe(k) {
    var v = VISTAS[k] || VISTA_INICIAL[k] || 'fichas';
    return vistaOpcDe(k).some(function (o) { return o[0] === v; }) ? v : 'fichas';
  }
  function cargarVistasLocal() {
    VISTAS = {}; vistasDeServidor = false;
    try { var o = JSON.parse(localStorage.getItem(claveVistasLocal()) || '{}'); if (o && typeof o === 'object') VISTAS = o; } catch (e) {}
    Object.keys(VISTA_INICIAL).forEach(function (k) { VISTAS[k] = VISTA_INICIAL[k]; });
  }
  // Primera carga completa del panel: la preferencia guardada en la cuenta manda.
  function aplicarVistasServidor(pref) {
    if (vistasDeServidor || !pref) return;
    vistasDeServidor = true;
    var cambio = false;
    Object.keys(VISTA_MODS).forEach(function (k) { if (!VISTA_INICIAL[k] && pref[k] && pref[k] !== VISTAS[k]) { VISTAS[k] = pref[k]; cambio = true; } });
    try { localStorage.setItem(claveVistasLocal(), JSON.stringify(VISTAS)); } catch (e) {}
    pintarSelectoresVista();
    return cambio;
  }
  function cambiarVista(k, v) {
    if (vistaDe(k) === v) return;
    VISTAS[k] = v;
    try { localStorage.setItem(claveVistasLocal(), JSON.stringify(VISTAS)); } catch (e) {}
    pintarSelectoresVista();
    ({ posts: pintarPosts, miact: pintarMisActividades, grup: pintarGrupales, sol: pintarSolicitudes })[k]();
    try { aplicarColoresFichas(); } catch (e) {}
    clearTimeout(vistasTimer);
    vistasTimer = setTimeout(function () { if (SESSION) gr('guardarPrefVistas', SESSION, VISTAS).catch(function () {}); }, 600);
  }
  function montarSelectoresVista() {
    Object.keys(VISTA_MODS).forEach(function (k) {
      var bar = $(VISTA_MODS[k] + ' .filterbar'); if (!bar || bar.querySelector('.vista-sel')) return;
      var sel = document.createElement('div');
      sel.className = 'vista-sel'; sel.setAttribute('role', 'group'); sel.setAttribute('aria-label', 'Tipo de vista');
      sel.innerHTML = vistaOpcDe(k).map(function (o) {
        return '<button type="button" class="vs-btn" data-vsel="' + k + '" data-v="' + o[0] + '" title="' + o[2] + '" aria-label="Vista ' + o[2] + '"><i class="fa-solid ' + o[1] + '"></i><span>' + o[2] + '</span></button>';
      }).join('');
      bar.appendChild(sel);
      $all('.vs-btn', sel).forEach(function (b) { b.addEventListener('click', function () { cambiarVista(k, b.getAttribute('data-v')); }); });
    });
    pintarSelectoresVista();
  }
  function pintarSelectoresVista() {
    $all('.vs-btn').forEach(function (b) {
      var on = vistaDe(b.getAttribute('data-vsel')) === b.getAttribute('data-v');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function prepararContVista(cont, k) { var v = vistaDe(k); cont.setAttribute('data-vista', v); return v; }
  // En Tabla / Lista / Miniaturas, tocar la fila (fuera de los botones) abre el elemento.
  function enlazarAbrirVista(cont, fn) {
    $all('[data-abrir]', cont).forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('button,a,input,label,select,.redes-links')) return;
        fn(el.getAttribute('data-abrir'));
      });
      el.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); fn(el.getAttribute('data-abrir')); }
      });
    });
  }
  // Piezas comunes de las vistas.
  function vtTabla(cols, filas) {
    return '<div class="tablewrap vt-wrap"><table class="tbl vista-tbl"><thead><tr>' + cols.map(function (c) { return '<th' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + c[0] + '</th>'; }).join('') +
      '</tr></thead><tbody>' + filas.join('') + '</tbody></table></div>';
  }
  function vtFila(id, celdas) {
    return '<tr class="vt-fila" data-abrir="' + esc(id) + '" tabindex="0">' + celdas.map(function (c) { return '<td data-label="' + esc(c[0]) + '"' + (c[2] ? ' class="' + c[2] + '"' : '') + '>' + c[1] + '</td>'; }).join('') + '</tr>';
  }
  function vlItem(id, thumb, titulo, sub, tags, acciones, extraCls) {
    return '<div class="vl-item' + (extraCls ? ' ' + extraCls : '') + '" data-abrir="' + esc(id) + '" tabindex="0">' + thumb +
      '<div class="vl-body"><b class="vl-tit">' + titulo + '</b><span class="vl-sub">' + sub + '</span></div>' +
      '<div class="vl-tags">' + tags + '</div><div class="vl-acts">' + acciones + '</div></div>';
  }
  function vmTile(id, fondo, icono, titulo, sub, tag, extraCls) {
    return '<div class="vm-tile' + (extraCls ? ' ' + extraCls : '') + '" data-abrir="' + esc(id) + '" tabindex="0" title="' + esc(titulo) + '">' +
      '<div class="vm-thumb"' + (fondo ? ' style="background-image:url(\'' + esc(fondo) + '\')"' : '') + '>' + (fondo ? '' : '<i class="fa-solid ' + icono + '"></i>') +
        '<span class="vm-tag">' + tag + '</span></div>' +
      '<div class="vm-body"><b>' + esc(titulo) + '</b><span>' + sub + '</span></div></div>';
  }
  function vlIcono(icono, cls) { return '<span class="vl-ic ' + (cls || '') + '"><i class="fa-solid ' + icono + '"></i></span>'; }

  // Acciones compactas para la Tabla: solo íconos (el texto pasa al tooltip y a aria-label), para que no se corten.
  function accionesCompactas(html) {
    var box = document.createElement('div'); box.innerHTML = html;
    $all('.btn', box).forEach(function (b) {
      var badge = b.querySelector('.btn-badge'), txt = '';
      Array.prototype.forEach.call(b.childNodes, function (n) { if (n.nodeType === 3) txt += n.textContent; });
      txt = txt.trim();
      if (txt) {
        if (!b.getAttribute('title')) b.setAttribute('title', txt);
        b.setAttribute('aria-label', txt + (badge ? ' (' + badge.textContent + ')' : ''));
        b.innerHTML = b.innerHTML.replace(/(<\/i>)\s*([^<]+)/, '$1<span class="btn-txt">$2</span>');
      }
      b.classList.add('btn-ic');
    });
    return box.innerHTML;
  }
  // Agrupar: grupos por cliente que se pueden plegar (se recuerda en este navegador).
  var GRUPOS_CERRADOS = null;
  function gruposCerrados() {
    if (!GRUPOS_CERRADOS) { GRUPOS_CERRADOS = {}; try { GRUPOS_CERRADOS = JSON.parse(localStorage.getItem('estudio.gruposPosts.' + (PERFIL ? PERFIL.id : '')) || '{}') || {}; } catch (e) {} }
    return GRUPOS_CERRADOS;
  }
  function alternarGrupo(btn) {
    var k = btn.getAttribute('data-vgrupo'), g = btn.closest('.vg-grupo'), cerr = gruposCerrados();
    var cerrar = !g.classList.contains('cerrado');
    g.classList.toggle('cerrado', cerrar); btn.setAttribute('aria-expanded', cerrar ? 'false' : 'true');
    if (cerrar) cerr[k] = 1; else delete cerr[k];
    try { localStorage.setItem('estudio.gruposPosts.' + (PERFIL ? PERFIL.id : ''), JSON.stringify(cerr)); } catch (e) {}
  }
  function enlazarGrupos(cont) {
    $all('[data-vgrupo]', cont).forEach(function (b) { b.addEventListener('click', function () { alternarGrupo(b); }); });
  }
  var ORDEN_EST = ['Por Aprobar', 'Pendiente', 'En Progreso', 'Finalizado', 'Aprobado', 'Publicado'];
  function vistaGruposPosts(arr, thumb, obs) {
    var esCliente = PERFIL.rol === 'Cliente', grupos = {}, orden = [], cerr = gruposCerrados();
    arr.forEach(function (t) {
      var k = String(t.ID_Cliente || t.Cliente || '—');
      if (!grupos[k]) { grupos[k] = { nombre: String(t.Cliente || 'Sin cliente'), items: [] }; orden.push(k); }
      grupos[k].items.push(t);
    });
    orden.sort(function (a, b) { return grupos[a].nombre.localeCompare(grupos[b].nombre, 'es', { sensitivity: 'base' }); });
    var fotos = {};
    (DATA.clientes || DATA.clientesProd || []).forEach(function (c) { if (c.Foto_URL) fotos[String(c.ID)] = c.Foto_URL; });
    return '<div class="vgrupos">' + orden.map(function (k) {
      var g = grupos[k], n = g.items.length, cuenta = {};
      g.items.forEach(function (t) { var e = t.Estado_Tarea || 'Pendiente'; cuenta[e] = (cuenta[e] || 0) + 1; });
      var chips = ORDEN_EST.filter(function (e) { return cuenta[e]; }).map(function (e) {
        return '<span class="vg-est" title="' + esc(ESTADO_LBL[e] || e) + '">' + estadoBadge(e).replace('</span>', ' · ' + cuenta[e] + '</span>') + '</span>';
      }).join('');
      var cerrado = !!cerr[k], idB = 'vg-' + k.replace(/[^\w-]/g, '_');
      return '<section class="vg-grupo' + (cerrado ? ' cerrado' : '') + '">' +
        '<button type="button" class="vg-head" data-vgrupo="' + esc(k) + '" aria-expanded="' + (cerrado ? 'false' : 'true') + '" aria-controls="' + esc(idB) + '">' +
          miniAv(fotos[k], g.nombre) +
          '<span class="vg-nom"><b>' + esc(g.nombre) + '</b><small>' + n + (n === 1 ? ' producción' : ' producciones') + '</small></span>' +
          '<span class="vg-ests">' + chips + '</span><i class="fa-solid fa-chevron-down vg-chev" aria-hidden="true"></i></button>' +
        '<div class="vg-body vlist" id="' + esc(idB) + '">' + g.items.map(function (t) {
          return vlItem(t.ID_Tarea, thumb(t), esc(t.Titulo),
            (esCliente ? '' : '<i class="fa-solid fa-user"></i> ' + esc(t.Disenador) + ' · ') + '<i class="fa-regular fa-calendar"></i> ' + esc(t.Fecha_Limite || '—'),
            estadoBadge(t.Estado_Tarea) + obs(t), accionesTarea(t));
        }).join('') + '</div></section>';
    }).join('') + '</div>';
  }

  // --- Producciones ---
  function vistaPosts(arr, modo) {
    var esCliente = PERFIL.rol === 'Cliente';
    function thumb(t) { return t.URL_Portada ? '<span class="vl-thumb" style="background-image:url(\'' + esc(t.URL_Portada) + '\')"></span>' : vlIcono('fa-photo-film'); }
    function obs(t) { return ((t.Observada_Fecha && t.Estado_Tarea === 'En Progreso') ? '<span class="badge b-obs"><i class="fa-solid fa-rotate-left"></i> Observada</span>' : '') + (esCliente ? '' : chipCliente(t)); }
    if (modo === 'tabla') {
      var cols = [['Producción'], ['Cliente']].concat(esCliente ? [] : [['Responsable']]).concat([['Estado'], ['Fecha límite'], ['Redes', 'vt-redes'], ['Acciones', 'vt-acts']]);
      return vtTabla(cols, arr.map(function (t) {
        return vtFila(t.ID_Tarea, [['Producción', '<div class="vt-tit">' + thumb(t) + '<b>' + esc(t.Titulo) + '</b></div>', 'strong'], ['Cliente', esc(t.Cliente)]]
          .concat(esCliente ? [] : [['Responsable', esc(t.Disenador)]])
          .concat([['Estado', estadoBadge(t.Estado_Tarea) + ' ' + obs(t)], ['Fecha límite', esc(t.Fecha_Limite || '—'), 'mono'], ['Redes', redesLinks(t) || '<span class="muted">—</span>', 'vt-redes'],
                   ['Acciones', '<div class="acts">' + accionesCompactas(accionesTarea(t)) + '</div>', 'vt-acts']]));
      }));
    }
    if (modo === 'grupos') return vistaGruposPosts(arr, thumb, obs);
    if (modo === 'lista') {
      return '<div class="vlist">' + arr.map(function (t) {
        return vlItem(t.ID_Tarea, thumb(t), esc(t.Titulo),
          '<i class="fa-solid fa-building"></i> ' + esc(t.Cliente) + (esCliente ? '' : ' · ' + esc(t.Disenador)) + ' · <i class="fa-regular fa-calendar"></i> ' + esc(t.Fecha_Limite || '—'),
          estadoBadge(t.Estado_Tarea) + obs(t), accionesTarea(t));
      }).join('') + '</div>';
    }
    return '<div class="vminis">' + arr.map(function (t) {
      return vmTile(t.ID_Tarea, t.URL_Portada, 'fa-photo-film', t.Titulo, esc(t.Cliente) + ' · ' + esc(t.Fecha_Limite || '—'), estadoBadge(t.Estado_Tarea));
    }).join('') + '</div>';
  }
  // --- Mis Actividades ---
  function vistaMisAct(arr, modo) {
    function avs(a) { var n = Number(a.NumAvances) || 0; return n ? '<span class="vt-n"><i class="fa-solid fa-list-check"></i> ' + n + '</span>' : '<span class="muted">0</span>'; }
    if (modo === 'tabla') {
      return vtTabla([['Actividad'], ['Responsable'], ['Origen'], ['Estado'], ['Fecha límite'], ['Avances'], ['Acciones', 'vt-acts']], arr.map(function (a) {
        return vtFila(a.ID, [['Actividad', '<b>' + esc(a.Titulo) + '</b>', 'strong'], ['Responsable', esc(a.ResponsableNombre)], ['Origen', origenMiAct(a, true)],
          ['Estado', estadoBadge(a.Estado)], ['Fecha límite', esc(a.Fecha_Limite || '—'), 'mono'], ['Avances', avs(a)], ['Acciones', '<div class="acts">' + accionesMiAct(a) + '</div>']]);
      }));
    }
    if (modo === 'lista') {
      return '<div class="vlist">' + arr.map(function (a) {
        return vlItem(a.ID, vlIcono('fa-list-check', 'ic-violet'), esc(a.Titulo),
          '<i class="fa-solid fa-user-tie"></i> ' + esc(a.ResponsableNombre) + ' · <i class="fa-regular fa-calendar"></i> ' + esc(a.Fecha_Limite || '—') +
          (a.UltimoAvance ? ' · último avance: ' + esc(a.UltimoAvance.Nombre) : ''),
          estadoBadge(a.Estado) + origenMiAct(a, true), accionesMiAct(a));
      }).join('') + '</div>';
    }
    return '<div class="vminis">' + arr.map(function (a) {
      var n = Number(a.NumAvances) || 0;
      return vmTile(a.ID, '', 'fa-list-check', a.Titulo, esc(a.ResponsableNombre) + ' · ' + esc(a.Fecha_Limite || '—') + (n ? ' · ' + n + (n === 1 ? ' avance' : ' avances') : ''), estadoBadge(a.Estado), 'vm-violet');
    }).join('') + '</div>';
  }
  // --- Actividades Grupales ---
  function vistaGrupales(arr, modo) {
    function msgs(g) { var nl = noLeidosDe(g); return '<span class="vt-n"><i class="fa-regular fa-comments"></i> ' + (g.NumMensajes || 0) + '</span>' + (nl ? ' <span class="badge b-nl">' + nl + ' nuevos</span>' : ''); }
    if (modo === 'tabla') {
      return vtTabla([['Actividad'], ['Autor'], ['Participantes'], ['Mensajes'], ['Estado'], ['Vence'], ['Acciones', 'vt-acts']], arr.map(function (g) {
        return vtFila(g.ID, [['Actividad', '<b>' + esc(g.Titulo) + '</b>', 'strong'], ['Autor', esc(g.AutorNombre)], ['Participantes', String((g.ParticipantesNombres || []).length + 1)],
          ['Mensajes', msgs(g)], ['Estado', estadoGrupal(g)], ['Vence', venceGrupal(g)], ['Acciones', '<div class="acts">' + botonChatGrupal(g) + '</div>']]);
      }));
    }
    if (modo === 'lista') {
      return '<div class="vlist">' + arr.map(function (g) {
        var u = g.UltimoMsg;
        return vlItem(g.ID, vlIcono('fa-comments', 'ic-fill'), esc(g.Titulo),
          (u ? '<b>' + esc(u.Nombre) + ':</b> ' + (u.Tipo === 'imagen' ? 'Imagen' : u.Tipo === 'voz' ? 'Nota de voz' : esc(u.Texto)) : esc(g.AutorNombre) + ' · ' + ((g.ParticipantesNombres || []).length + 1) + ' participantes'),
          estadoGrupal(g) + (noLeidosDe(g) ? '<span class="badge b-nl">' + noLeidosDe(g) + ' nuevos</span>' : ''), botonChatGrupal(g), noLeidosDe(g) ? 'vl-unread' : '');
      }).join('') + '</div>';
    }
    return '<div class="vminis">' + arr.map(function (g) {
      var nl = noLeidosDe(g);
      return vmTile(g.ID, '', 'fa-comments', g.Titulo, (g.NumMensajes || 0) + ' mensajes' + (nl ? ' · <b class="vm-nl">' + nl + ' nuevos</b>' : ''), estadoGrupal(g), 'vm-fill' + (nl ? ' vm-unread' : ''));
    }).join('') + '</div>';
  }
  // --- Solicitudes ---
  function vistaSolicitudes(arr, modo) {
    function adj(s) {
      var ni = (s.Imagenes || []).length + (s.Resp_Imagenes || []).length + (s.Reab_Imagenes || []).length;
      var nv = [s.Video_URL, s.Resp_Video_URL, s.Reab_Video_URL].filter(Boolean).length;
      return (ni ? '<span class="vt-n"><i class="fa-solid fa-image"></i> ' + ni + '</span> ' : '') + (nv ? '<span class="vt-n"><i class="fa-solid fa-film"></i> ' + nv + '</span>' : '') || '<span class="muted">—</span>';
    }
    function ver(s) { return '<button class="btn btn-ghost btn-sm" data-versol="' + esc(s.ID_Solicitud) + '"><i class="fa-solid fa-eye"></i> Ver</button>'; }
    if (modo === 'tabla') {
      return vtTabla([['Asunto'], ['De'], ['Para'], ['Producción'], ['Estado'], ['Fecha'], ['Adjuntos'], ['Comentarios'], ['Acciones', 'vt-acts']], arr.map(function (s) {
        return vtFila(s.ID_Solicitud, [['Asunto', '<b>' + esc(s.Asunto) + '</b>', 'strong'], ['De', '<div class="cell-user">' + miniAv(s.De_Foto, s.De_Nombre) + esc(s.De_Nombre) + '</div>'],
          ['Para', s._paraEquipo ? '<span class="muted"><i class="fa-solid fa-users"></i> Quienes ven la producción</span>' : '<div class="cell-user">' + miniAv(s.Para_Foto, s.Para_Nombre) + esc(paraCorto(s)) + '</div>'], ['Producción', s.ID_Actividad ? esc(s.ActividadTitulo) + '<div class="vt-sub"><i class="fa-solid fa-building"></i> ' + esc(s.ActividadCliente || '—') + '</div>' : '<span class="muted">—</span>'],
          ['Estado', badgeSolicitud(s)], ['Fecha', esc(String(s.Fecha_Creacion || '').slice(0, 16)), 'mono'], ['Adjuntos', adj(s)],
          ['Comentarios', (s.Respuestas || []).length ? '<span class="vt-n"><i class="fa-regular fa-comments"></i> ' + s.Respuestas.length + '</span>' : '<span class="muted">0</span>'],
          ['Acciones', '<div class="acts">' + ver(s) + accionesSolicitud(s) + '</div>']]);
      }));
    }
    if (modo === 'lista') {
      return '<div class="vlist">' + arr.map(function (s) {
        return vlItem(s.ID_Solicitud, miniAv(s.De_Foto, s.De_Nombre), esc(s.Asunto),
          esc(s.De_Nombre) + ' <i class="fa-solid fa-arrow-right-long"></i> ' + esc(s._paraEquipo ? 'Equipo de la producción' : paraCorto(s)) + ' · ' + esc(String(s.Fecha_Creacion || '').slice(0, 10)) + (s.ID_Actividad ? ' · ' + esc(s.ActividadTitulo) + ' (' + esc(s.ActividadCliente || '—') + ')' : ''),
          badgeSolicitud(s) + (s._vinculada ? '<span class="badge b-vinc"><i class="fa-solid fa-building"></i> Equipo</span>' : '') + adj(s) +
            ((s.Respuestas || []).length ? '<span class="vt-n"><i class="fa-regular fa-comments"></i> ' + s.Respuestas.length + '</span>' : ''), ver(s) + accionesSolicitud(s));
      }).join('') + '</div>';
    }
    return '<div class="vminis">' + arr.map(function (s) {
      var img = (s.Imagenes || [])[0];
      return vmTile(s.ID_Solicitud, img ? img.url : '', 'fa-inbox', s.Asunto, esc(s.De_Nombre) + ' → ' + esc(s._paraEquipo ? (s.ActividadCliente || 'Equipo de la producción') : paraCorto(s)), badgeSolicitud(s), 'vm-info');
    }).join('') + '</div>';
  }

  /* ---------- Clientes (tabla) ---------- */
  // Filtros: Activos (no archivados) · Inactivos (solo administradores) · Archivados (archivo personal de cada usuario).
  function filtroCliente(c, f) {
    var admin = esAdminRol();
    if (f === 'archivados') return !!c.Archivado;
    if (c.Archivado) return false;
    if (f === 'inactivos') return admin && c.Estado === 'Inactivo';
    return c.Estado !== 'Inactivo';
  }
  function contadoresClientes() {
    var todos = DATA.clientes || [];
    $all('[data-fcli]').forEach(function (chip) {
      var n = todos.filter(function (c) { return filtroCliente(c, chip.getAttribute('data-fcli')); }).length;
      var span = chip.querySelector('.chip-n');
      if (!span) { span = document.createElement('span'); span.className = 'chip-n'; chip.appendChild(span); }
      span.textContent = n;
    });
  }
  function pintarClientes() {
    var admin = esAdminRol();
    if (!admin && fltr.cli === 'inactivos') fltr.cli = 'activos';
    if ($('#chipCliInactivos')) $('#chipCliInactivos').style.display = admin ? '' : 'none';
    $all('[data-fcli]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-fcli') === fltr.cli); });
    var puedeArchivar = admin || (PERFIL && PERFIL.rol === 'Coordinador');
    if ($('#cliArchNota')) $('#cliArchNota').style.display = (puedeArchivar && fltr.cli === 'archivados') ? '' : 'none';
    contadoresClientes();
    var arr = (DATA.clientes || []).filter(function (c) { return filtroCliente(c, fltr.cli); });
    var q = fltr.cliQ.toLowerCase();
    if (q) arr = arr.filter(function (c) {
      var cont = (c.Contactos || []).map(function (x) { return x.Nombre + ' ' + x.Telefono; }).join(' ');
      return (c.Nombre_Empresa + ' ' + c.Contacto + ' ' + c.Usuario + ' ' + (c.Correo || '') + ' ' + cont).toLowerCase().indexOf(q) !== -1;
    });
    var tb = $('#tbodyClientes');
    if (!arr.length) {
      tb.innerHTML = filaVacia(7, q ? 'Sin coincidencias.' : fltr.cli === 'archivados' ? 'No tienes clientes archivados.' : fltr.cli === 'inactivos' ? 'No hay clientes inactivos.' : 'Sin clientes activos.');
      return;
    }
    var puedeEditar = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    tb.innerHTML = arr.map(function (c) {
      var act = c.Estado !== 'Inactivo';
      return '<tr>' +
        '<td data-label="Empresa" class="strong"><div class="cell-user">' + miniAv(c.Foto_URL, c.Nombre_Empresa) + esc(c.Nombre_Empresa) + '</div></td>' +
        '<td data-label="Contacto">' + celdaContactoCli(c) + '</td>' +
        '<td data-label="Programaciones">' + celdaProgCli(c, puedeEditar) + '</td>' +
        '<td data-label="Inversión">' + (c.Inversion ? esc(c.Inversion) : '<span class="muted">—</span>') + '</td>' +
        '<td data-label="Estado">' + (act ? '<span class="badge b-ok">Activo</span>' : '<span class="badge b-mute">Inactivo</span>') + '</td>' +
        '<td data-label="Alta" class="mono">' + esc((c.Fecha_Registro || '').slice(0, 10)) + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-vercli="' + esc(c.ID) + '" title="Visualizar"><i class="fa-solid fa-eye"></i></button>' +
          (!puedeEditar && PERFIL.rol === 'Coordinador' ? '<button class="btn btn-fill btn-sm btn-icon" data-progcoord="' + esc(c.ID) + '" title="Nueva programación"><i class="fa-solid fa-calendar-plus"></i></button>' : '') +
          (puedeArchivar ? (c.Archivado
            ? '<button class="btn btn-ghost btn-sm btn-icon" data-archcli="' + esc(c.ID) + '" data-arch="0" title="Desarchivar (volver a Activos)"><i class="fa-solid fa-box-open"></i></button>'
            : '<button class="btn btn-ghost btn-sm btn-icon" data-archcli="' + esc(c.ID) + '" data-arch="1" title="Archivar"><i class="fa-solid fa-box-archive"></i></button>') : '') +
          (puedeEditar ?
          '<button class="btn btn-fill btn-sm btn-icon" data-infocli="' + esc(c.ID) + '" title="Información adicional"><i class="fa-solid fa-circle-info"></i></button>' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editcli="' + esc(c.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-progcliente="' + esc(c.ID) + '" title="Programaciones"><i class="fa-solid fa-calendar-days"></i></button>' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-clavecli="' + esc(c.ID) + '" title="Ver cuenta y restablecer clave de acceso"><i class="fa-solid fa-key"></i></button>' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-togglecli="' + esc(c.ID) + '" data-est="' + (act ? 'Inactivo' : 'Activo') + '" title="' + (act ? 'Desactivar' : 'Activar') + '"><i class="fa-solid ' + (act ? 'fa-toggle-on' : 'fa-toggle-off') + '"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delcli="' + esc(c.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>'
          : '') + '</div></td>' +
      '</tr>';
    }).join('');

    $all('[data-vercli]', tb).forEach(function (b) { b.onclick = function () { verCliente(b.getAttribute('data-vercli')); }; });
    $all('[data-infocli]', tb).forEach(function (b) { b.onclick = function () { abrirInfoCliente(b.getAttribute('data-infocli')); }; });
    $all('[data-editcli]', tb).forEach(function (b) { b.onclick = function () { abrirCliente(b.getAttribute('data-editcli')); }; });
    $all('[data-progcliente]', tb).forEach(function (b) { b.onclick = function () { abrirCliente(b.getAttribute('data-progcliente'), 'prog'); }; });
    $all('[data-progcoord]', tb).forEach(function (b) { b.onclick = function () { abrirProgramacion(null, b.getAttribute('data-progcoord')); }; });
    $all('[data-archcli]', tb).forEach(function (b) { b.onclick = function () { archivarClienteUI(b.getAttribute('data-archcli'), b.getAttribute('data-arch') === '1', b); }; });
    $all('[data-cronocli]', tb).forEach(function (b) { b.onclick = function () { abrirCronograma(b.getAttribute('data-cronocli')); }; });
    $all('[data-clavecli]', tb).forEach(function (b) { b.onclick = function () { abrirClaveUsuario(b.getAttribute('data-clavecli')); }; });
    $all('[data-togglecli]', tb).forEach(function (b) { b.onclick = function () {
      gr('cambiarEstadoCliente', SESSION, b.getAttribute('data-togglecli'), b.getAttribute('data-est'))
        .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); }).catch(errToast);
    }; });
    $all('[data-delcli]', tb).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar cliente', '¿Eliminar este cliente? Se perderá su acceso.', 'Eliminar').then(function (ok) {
        if (!ok) return;
        gr('eliminarCliente', SESSION, b.getAttribute('data-delcli'))
          .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); }).catch(errToast);
      });
    }; });
  }

  /* ---------- Usuarios (tabla · solo administradores) ----------
   * Las cuentas se crean desde Recursos Humanos. Aquí solo se visualizan, se activa/desactiva el acceso
   * y se otorga o retira el permiso de aprobar producciones a coordinadores. */
  function pintarUsuarios() {
    var arr = (DATA.usuarios || []);
    var q = fltr.usrQ.toLowerCase();
    if (q) arr = arr.filter(function (u) { return (u.Nombre + ' ' + u.Usuario + ' ' + u.Rol + ' ' + (u.Area || '')).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyUsuarios');
    if (!arr.length) { tb.innerHTML = filaVacia(7, q ? 'Ningún usuario coincide con la búsqueda.' : 'Aún no hay usuarios. Créalos al registrar empleados en Recursos Humanos.'); return; }
    tb.innerHTML = arr.map(function (u) {
      var act = u.Estado !== 'Inactivo';
      var yo = PERFIL && String(u.ID) === String(PERFIL.id);
      return '<tr>' +
        '<td data-label="Nombre" class="strong"><div class="cell-user">' + miniAv(u.Foto_URL, u.Nombre) + esc(u.Nombre) +
          (u.Empleado_ID ? '<span class="emp-mark" title="' + esc('Empleado registrado en Recursos Humanos' + (u.Empleado_Cargo ? ' · ' + u.Empleado_Cargo : '')) + '"><i class="fa-solid fa-id-card"></i></span>' : '') + '</div></td>' +
        '<td data-label="Usuario" class="mono">' + esc(u.Usuario) + '</td>' +
        '<td data-label="Cargo"><span class="role-pill" title="' + esc('Rol en el sistema: ' + u.Rol) + '">' + esc(u.Cargo || u.Rol) + '</span>' + (u.Rol === 'Coordinador' && u.Puede_Aprobar ? ' <span class="badge b-apr" title="Puede aprobar producciones">Aprueba</span>' : '') + '</td>' +
        '<td data-label="Área">' + (u.Area ? esc(u.Area) : '<span class="muted">—</span>') + '</td>' +
        '<td data-label="Acceso">' + (act ? '<span class="badge b-ok">Activo</span>' : '<span class="badge b-mute">Desactivado</span>') + '</td>' +
        '<td data-label="Alta" class="mono">' + esc((u.Fecha_Registro || '').slice(0, 10)) + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          (yo ? '<button class="btn btn-sm btn-icon btn-ghost" data-go-perfil="1" title="Tu clave se cambia en Mi perfil"><i class="fa-solid fa-key"></i></button><span class="muted" style="font-size:.76rem">Tu cuenta</span>'
              : '<button class="btn btn-sm btn-icon btn-ghost" data-claveusr="' + esc(u.ID) + '" title="Ver cuenta y restablecer clave de acceso"><i class="fa-solid fa-key"></i></button>') +
          (yo ? ''
              : '<button class="btn btn-sm ' + (act ? 'btn-ghost' : 'btn-fill') + '" data-toggleusr="' + esc(u.ID) + '" data-est="' + (act ? 'Inactivo' : 'Activo') + '" title="' + (act ? 'Desactivar acceso al sistema' : 'Activar acceso al sistema') + '"><i class="fa-solid ' + (act ? 'fa-user-lock' : 'fa-user-check') + '"></i> ' + (act ? 'Desactivar' : 'Activar') + '</button>') +
          (u.Rol === 'Coordinador' ? '<button class="btn btn-sm btn-icon ' + (u.Puede_Aprobar ? 'btn-fill' : 'btn-ghost') + '" data-aprobarusr="' + esc(u.ID) + '" data-on="' + (u.Puede_Aprobar ? '0' : '1') + '" title="' + (u.Puede_Aprobar ? 'Quitar permiso de aprobar producciones' : 'Permitir aprobar producciones') + '"><i class="fa-solid fa-clipboard-check"></i></button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');

    $all('[data-toggleusr]', tb).forEach(function (b) { b.onclick = function () {
      var desactivar = b.getAttribute('data-est') === 'Inactivo';
      var hacer = function () {
        gr('cambiarEstadoUsuario', SESSION, b.getAttribute('data-toggleusr'), b.getAttribute('data-est'))
          .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); }).catch(errToast);
      };
      if (!desactivar) { hacer(); return; }
      confirmar('Desactivar acceso', 'Esta persona ya no podrá ingresar al sistema hasta que reactives su acceso. Sus datos se conservan.', 'Desactivar')
        .then(function (ok) { if (ok) hacer(); });
    }; });
    $all('[data-claveusr]', tb).forEach(function (b) { b.onclick = function () { abrirClaveUsuario(b.getAttribute('data-claveusr')); }; });
    $all('[data-go-perfil]', tb).forEach(function (b) { b.onclick = function () { irAVista('vistaPerfil'); }; });
    $all('[data-aprobarusr]', tb).forEach(function (b) { b.onclick = function () {
      gr('permitirAprobar', SESSION, b.getAttribute('data-aprobarusr'), b.getAttribute('data-on') === '1')
        .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); }).catch(errToast);
    }; });
  }

  /* ---------- Asignaciones (tabla) ---------- */
  function pintarAsignaciones() {
    var arr = (DATA.asignaciones || []);
    var cont = $('#asignacionesGrupos');
    if (!cont) return;
    if (!arr.length) { cont.innerHTML = '<div class="asig-vacio"><i class="fa-solid fa-link-slash"></i> Aún no hay clientes asignados.</div>'; return; }
    // Agrupar por cliente
    var grupos = {}, orden = [];
    arr.forEach(function (a) {
      var k = String(a.ID_Cliente);
      if (!grupos[k]) { grupos[k] = { cliente: a.Cliente, items: [] }; orden.push(k); }
      grupos[k].items.push(a);
    });
    orden.sort(function (x, y) { return String(grupos[x].cliente).localeCompare(String(grupos[y].cliente)); });
    cont.innerHTML = orden.map(function (k) {
      var g = grupos[k];
      var items = g.items.slice().sort(function (a, b) { return String(a.Disenador).localeCompare(String(b.Disenador)); });
      var n = items.length;
      return '<div class="asig-cli">' +
        '<div class="asig-cli-head">' +
          '<span class="asig-cli-ic"><i class="fa-solid fa-building"></i></span>' +
          '<div class="asig-cli-info"><span class="asig-cli-nom">' + esc(g.cliente) + '</span>' +
          '<span class="asig-cli-meta">' + n + (n === 1 ? ' persona asignada' : ' personas asignadas') + '</span></div>' +
        '</div>' +
        '<div class="asig-dis-list">' +
          items.map(function (a) {
            return '<div class="asig-dis">' +
              '<span class="asig-dis-nom"><i class="fa-solid ' + (a.EsCoordinador ? 'fa-user-tie' : 'fa-user-pen') + '"></i> ' + esc(a.Disenador) +
                (a.EsCoordinador ? '<span class="asig-dis-area asig-coord">Coordinador sin área</span>' : a.Area ? '<span class="asig-dis-area">' + esc(a.Area) + '</span>' : '') +
              '</span>' +
              '<span class="asig-dis-fecha mono">' + esc((a.Fecha || '').slice(0, 10)) + '</span>' +
              (puedeAsignarUI() ? '<button class="btn btn-danger btn-sm btn-icon" data-delasig="' + esc(a.ID) + '" title="Quitar asignación" aria-label="Quitar la asignación de ' + esc(a.Disenador) + '"><i class="fa-solid fa-link-slash"></i></button>' : '') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('');
    $all('[data-delasig]', cont).forEach(function (b) { b.onclick = function () {
      confirmar('Quitar asignación', '¿Quitar a esta persona del cliente?', 'Quitar').then(function (ok) {
        if (!ok) return;
        gr('eliminarAsignacion', SESSION, b.getAttribute('data-delasig'))
          .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false); }).catch(errToast);
      });
    }; });
  }

  /* ---------- Solicitudes (grid de tarjetas) ---------- */
  function pintarSolicitudes() {
    var esAdminUI = PERFIL.rol === 'Administrador';
    var arr = (DATA.solicitudes || []).filter(function (s) {
      // Filtro exclusivo de administradores: todas las solicitudes realizadas por coordinadores.
      if (fltr.sol === 'coordinadores') return s.De_EsCoordinador === true;
      // En las demás vistas, el administrador solo ve las solicitudes en las que participa
      // (no las de coordinadores ajenas, que se ven con el chip "Coordinadores").
      if (esAdminUI && s._participa === false) return false;
      if (fltr.sol === 'recibidas') return !!s._paraMi || String(s.Para_ID) === String(PERFIL.id);
      if (fltr.sol === 'enviadas') return String(s.De_ID) === String(PERFIL.id);
      if (fltr.sol === 'Pendiente') return s.Estado === 'Pendiente';
      if (fltr.sol === 'clientes') return !!s._vinculada;
      return true;
    }).filter(function (s) { return pasaFav('sol', s); });
    if ($('#chipSolClientes')) $('#chipSolClientes').style.display = (PERFIL.rol !== 'Cliente') ? '' : 'none';
    var cont = $('#solicitudesGrid');
    var modo = prepararContVista(cont, 'sol');
    trasPintarFav('sol', arr.length);
    if (!arr.length) { cont.innerHTML = vacio(FAV.sol.arch ? 'box-archive' : 'inbox', FAV.sol.arch ? 'No tienes solicitudes archivadas en esta vista.' : 'No hay solicitudes en esta vista.'); return; }
    cont.innerHTML = modo === 'fichas' ? arr.map(function (s) { return tarjetaSolicitud(s, true); }).join('') : vistaSolicitudes(arr, modo);
    enlazarSolicitudes(cont);
  }
  function badgeSolicitud(s) {
    return s.Estado === 'Atendido' ? '<span class="badge b-ok">Atendido</span>'
         : s.Estado === 'Pendiente' ? '<span class="badge b-warn">Pendiente</span>'
         : '<span class="badge b-info">Solicitado</span>';
  }
  function accionesSolicitud(s) {
    var acc = '';
    var nR = (s.Respuestas || []).length;
    // Comentarios: todos los que la ven, mientras no se haya dado la respuesta.
    if (s._puedoResponder || nR) {
      acc += '<button class="btn btn-ghost btn-sm btn-rel" data-responder="' + esc(s.ID_Solicitud) + '"><i class="fa-regular fa-comment"></i> ' + (s._puedoResponder ? 'Comentar' : 'Comentarios') +
        (nR ? '<span class="btn-badge btn-badge-av">' + nR + '</span>' : '') + '</button>';
    }
    if (s._puedoAtender) acc += '<button class="btn btn-fill btn-sm" data-aten="' + esc(s.ID_Solicitud) + '" title="Dar la respuesta y marcarla como atendida"><i class="fa-solid fa-check"></i> Responder</button>';
    acc += botonesVideoSol(s);                       // todo el que ve la solicitud puede descargar sus videos
    if (s._puedoReabrir) acc += '<button class="btn btn-ghost btn-sm" data-reab="' + esc(s.ID_Solicitud) + '"><i class="fa-solid fa-rotate-left"></i> Reabrir</button>';
    acc += botonArchivo('sol', s);
    return acc;
  }
  function tarjetaSolicitud(s, conColor) {
    // Siempre se muestra el autor (remitente) de la solicitud y, a continuación, el destinatario.
    var quien =
      '<span class="sol-who">' + miniAv(s.De_Foto, s.De_Nombre) +
        '<span class="sol-autor"><i class="fa-solid fa-user-pen"></i> <b>' + esc(s.De_Nombre) + '</b> · ' + esc(s.De_Rol) + '</span></span>' +
      '<span class="sol-who"><i class="fa-solid fa-arrow-right-long sol-flecha"></i> ' + (s._paraEquipo ? '<span class="mini-av mini-av-eq"><i class="fa-solid fa-users"></i></span>' : miniAv(s.Para_Foto, s.Para_Nombre)) +
        '<span' + ((s.Para_Lista || []).length > 1 ? ' title="' + esc(s.Para_Nombre) + '"' : '') + '>para <b>' + esc(s._paraEquipo ? 'quienes ven la producción' : paraCorto(s)) + '</b>' + (s._paraEquipo ? '' : ' · ' + esc(s.Para_Rol)) + '</span></span>';
    var nota = s.Estado === 'Pendiente' && s.Nota_Pendiente
      ? '<div class="badge b-warn" style="margin-top:8px;white-space:normal;border-radius:10px"><i class="fa-solid fa-circle-info"></i> Falta: ' + esc(s.Nota_Pendiente) + '</div>' : '';
    return '<article class="card"' + (conColor ? ' data-ficha="' + esc(s.ID_Solicitud) + '"' : '') + '><div class="cbody">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">' + badgeSolicitud(s) +
        '<span class="mono" style="font-size:.7rem;color:var(--muted)">' + esc((s.Fecha_Creacion || '').slice(0, 16)) + '</span></div>' +
      '<h3 style="margin-top:6px">' + esc(s.Asunto) + '</h3>' +
      '<div class="meta sol-meta">' + quien + '</div>' +
      (s.ID_Actividad ? '<div class="sol-prod-badges"><span class="badge b-info" title="Producción vinculada"><i class="fa-solid fa-photo-film"></i> ' + esc(s.ActividadTitulo || 'Producción') + '</span>' +
        '<span class="badge b-vinc sol-cli-badge" title="' + (s._vinculada ? 'La ves porque puedes ver esta producción en tu panel' : 'Cliente de la producción') + '"><i class="fa-solid fa-building"></i> ' + esc(s.ActividadCliente || 'Sin cliente') + '</span></div>' : '') +
      ((s._compartidaConmigo || (s.NumCompartida && esGestorSolVis())) ? '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">' +
        (s._compartidaConmigo ? '<span class="badge b-comp" title="Tu coordinador te agregó: puedes comentarla y darle respuesta"><i class="fa-solid fa-user-plus"></i> Te agregaron a esta solicitud</span>' : '') +
        (s.NumCompartida && esGestorSolVis() ? '<span class="badge b-comp"><i class="fa-solid fa-users"></i> Compartida con ' + s.NumCompartida + (s.NumCompartida === 1 ? ' miembro' : ' miembros') + '</span>' : '') +
      '</div>' : '') +
      (s.Descripcion ? '<p class="desc"' + (conColor ? ' style="-webkit-line-clamp:4"' : ' style="-webkit-line-clamp:unset;display:block;white-space:pre-wrap"') + '>' + esc(s.Descripcion) + '</p>' : '') + htmlLinksComp(s.Links) + nota + reaperturaViewer(s) +
      adjuntosViewer(s) + respuestaViewer(s) +
      htmlHiloRespuestas(s, !conColor) +
    '</div>' +
    '<div class="cfoot">' + (conColor ? controlColorFicha(s.ID_Solicitud) : '') + '<div class="spacer" style="flex:1"></div>' + accionesSolicitud(s) + '</div>' +
    '</article>';
  }
  /* ---- Respuestas de una solicitud (remitente, destinatario y equipo asignado al cliente) ---- */
  function htmlHiloRespuestas(s, todas) {
    var rs = s.Respuestas || [];
    if (!rs.length) return '';
    var ver = todas ? rs : rs.slice(-2);
    return '<div class="sol-hilo"><div class="sol-hilo-tit"><i class="fa-regular fa-comments"></i> Comentarios (' + rs.length + ')' +
        (!todas && rs.length > 2 ? '<button type="button" class="sol-hilo-mas" data-versol="' + esc(s.ID_Solicitud) + '">Ver todas</button>' : '') + '</div>' +
      ver.map(function (r) {
        return '<div class="sol-resp' + (r.Mio ? ' mia' : '') + '">' + miniAv(r.Foto, r.Nombre) +
          '<div class="sol-resp-b"><div class="sol-resp-h"><b>' + esc(r.Mio ? 'Tú' : r.Nombre) + '</b><span>' + esc(r.Rol) + ' · <span class="mono">' + esc(String(r.Fecha || '').slice(0, 16)) + '</span></span>' +
            (todas && r.PuedoEliminar ? '<button type="button" class="sol-resp-del" data-delresp="' + esc(r.ID) + '" title="Eliminar respuesta"><i class="fa-solid fa-trash"></i></button>' : '') + '</div>' +
          (r.Texto ? '<p>' + esc(r.Texto) + '</p>' : '') + htmlLinksComp(r.Links) + '</div></div>';
      }).join('') + '</div>';
  }
  function enlazarSolicitudes(cont) {
    $all('[data-aten]', cont).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); abrirAtender(b.getAttribute('data-aten')); }; });
    $all('[data-reab]', cont).forEach(function (b) { b.onclick = function (e) {
      e.stopPropagation();
      $('#reabrirId').value = b.getAttribute('data-reab'); $('#fReabrirNota').value = '';
      imgsReabPend = []; videoReabPend = null;
      galeriaImagenes(imgsReabPend, 'galReabImg'); $('#previewReabVid').innerHTML = '';
      abrir('ovReabrir');
    }; });
    enlazarDescargasVideo(cont);
    enlazarArchivo(cont);
    enlazarVisores(cont);
    enlazarAbrirVista(cont, verSolicitud);
    $all('[data-versol]', cont).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); verSolicitud(b.getAttribute('data-versol')); }; });
    $all('[data-responder]', cont).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); verSolicitud(b.getAttribute('data-responder'), true); }; });
    $all('[data-delresp]', cont).forEach(function (b) { b.onclick = function (e) {
      e.stopPropagation();
      confirmar('Eliminar respuesta', '¿Eliminar tu respuesta? No se puede deshacer.', 'Eliminar').then(function (ok) {
        if (!ok) return;
        gr('eliminarRespuestaSolicitud', SESSION, b.getAttribute('data-delresp')).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err');
          if (r.ok) quitarRespuestaLocal(b.getAttribute('data-delresp'));
        }).catch(errToast);
      });
    }; });
  }
  // Solicitud completa en una ventana (desde las vistas Tabla, Lista y Miniaturas).
  var solVerAbierta = '';
  function solicitudPorId(id) {
    var f = function (x) { return String(x.ID_Solicitud) === String(id); };
    return (DATA.solicitudes || []).filter(f)[0] || (SOLACT.sols || []).filter(f)[0];
  }
  function verSolicitud(id, responder) {
    var s = solicitudPorId(id); if (!s) return;
    solVerAbierta = String(id);
    $('#bodyVerSolicitud').innerHTML = '<div id="solVerCuerpo"></div>' +
      '<div class="sol-vis" id="solVisBox" style="display:none"></div>' +
      (s._puedoResponder ? '<div class="sol-composer" id="solComposer">' +
        '<label for="fSolRespuesta"><i class="fa-regular fa-comment"></i> Tu comentario</label>' +
        '<textarea id="fSolRespuesta" rows="3" maxlength="2000" placeholder="Escribe un comentario para el equipo…"></textarea>' +
        lkHtml('vresp_' + s.ID_Solicitud, 'Links de Drive') +
        '<div class="sol-composer-foot"><span class="muted" id="solRespInfo"></span><button type="button" class="btn btn-primary btn-sm" id="btnSolResponder"><i class="fa-solid fa-paper-plane"></i> Enviar comentario</button></div>' +
      '</div>' : (s.Estado === 'Atendido' ? '<div class="sol-cerrado"><i class="fa-solid fa-lock"></i> Solicitud respondida: los comentarios están cerrados. Se abren de nuevo si la solicitud se reabre.</div>' : ''));
    pintarVerSolicitud(s);
    lkRestaurar($('#ovVerSolicitud'));
    if ($('#btnSolResponder')) $('#btnSolResponder').onclick = enviarRespuestaSolicitud;
    if ($('#fSolRespuesta')) {
      $('#fSolRespuesta').onkeydown = function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviarRespuestaSolicitud(); } };
      pintarInfoRespuesta(s);
    }
    abrir('ovVerSolicitud');
    cargarVisSolicitud(s);
    if (responder && $('#fSolRespuesta')) setTimeout(function () { try { $('#fSolRespuesta').focus(); } catch (e) {} }, 120);
  }
  /* ---- Visibilidad de la solicitud (coordinadores y administradores): quién la creó, quiénes la ven y compartir con su equipo ---- */
  function esGestorSolVis() { return !!PERFIL && (PERFIL.rol === 'Coordinador' || esAdminRol()); }
  var VIS_SOL = {}, visSolSeq = 0, visSolEdit = false;
  function cargarVisSolicitud(s) {
    var box = $('#solVisBox'); if (!box || !esGestorSolVis()) return;
    box.style.display = '';
    var id = String(s.ID_Solicitud), seq = ++visSolSeq;
    visSolEdit = false;
    if (VIS_SOL[id]) pintarVisSolicitud(id, VIS_SOL[id]);
    else box.innerHTML = '<div class="sol-vis-h"><i class="fa-solid fa-eye"></i> Visibilidad</div><div class="skeleton" style="height:42px;border-radius:10px"></div>';
    gr('visibilidadSolicitud', SESSION, id).then(function (r) {
      if (seq !== visSolSeq || solVerAbierta !== id) return;
      if (!r || !r.ok) { box.style.display = 'none'; return; }
      VIS_SOL[id] = r; if (!visSolEdit) pintarVisSolicitud(id, r);
    }).catch(function () {});
  }
  function chipPersona(p) {
    return '<span class="vis-chip" title="' + esc(p.Nombre + ' · ' + p.Cargo + ' — ' + p.Motivo) + '">' + miniAv(p.Foto, p.Nombre) +
      '<span><b>' + esc(p.Nombre) + '</b><small>' + esc(p.Motivo) + '</small></span></span>';
  }
  function pintarVisSolicitud(id, r) {
    var box = $('#solVisBox'); if (!box) return;
    var c = r.creador || {};
    box.innerHTML = '<div class="sol-vis-h"><i class="fa-solid fa-eye"></i> Visibilidad</div>' +
      '<div class="sol-vis-creador">' + miniAv(c.Foto, c.Nombre) + '<span>Creada por <b>' + esc(c.Nombre || '—') + '</b>' + (c.Cargo ? ' · ' + esc(c.Cargo) : '') +
        (c.Fecha ? ' <span class="mono muted" style="white-space:nowrap">· ' + esc(String(c.Fecha).slice(0, 16)) + '</span>' : '') + '</span></div>' +
      '<div class="sol-vis-sub">Visible para (' + r.visibles.length + ')</div>' +
      '<div class="vis-chips">' + r.visibles.map(chipPersona).join('') + '</div>' +
      (r.puedeCompartir && r.candidatos.length
        ? '<div class="sol-vis-acc"><button type="button" class="btn btn-ghost btn-sm" id="btnSolCompartir"><i class="fa-solid fa-user-plus"></i> Compartir con mi equipo</button></div><div id="solCompartirBox"></div>'
        : '');
    var b = $('#btnSolCompartir'); if (b) b.onclick = function () { abrirCompartirSol(id); };
  }
  function abrirCompartirSol(id) {
    var r = VIS_SOL[id], box = $('#solCompartirBox'); if (!r || !box) return;
    visSolEdit = true;
    $('#btnSolCompartir').style.display = 'none';
    box.innerHTML = '<div class="sol-comp">' +
      '<p class="sol-comp-ayuda"><i class="fa-solid fa-circle-info"></i><span>Las personas que marques podrán ver la solicitud, comentarla y darle respuesta.</span></p>' +
      '<div class="sol-comp-lista">' + r.candidatos.map(function (u) {
        return '<label class="sol-comp-op' + (u.YaVe ? ' ya' : '') + '">' +
          '<input type="checkbox" value="' + esc(u.ID) + '"' + (u.Seleccionado ? ' checked' : '') + (u.YaVe ? ' disabled' : '') + ' />' +
          miniAv(u.Foto, u.Nombre) + '<span><b>' + esc(u.Nombre) + '</b><small>' + esc(u.Cargo) + (u.YaVe ? ' · ya la ve' : '') + '</small></span></label>';
      }).join('') + '</div>' +
      '<div class="sol-comp-pie"><button type="button" class="btn btn-ghost btn-sm" id="btnSolCompCancelar">Cancelar</button>' +
      '<button type="button" class="btn btn-primary btn-sm" id="btnSolCompGuardar"><i class="fa-solid fa-check"></i> Guardar</button></div></div>';
    $('#btnSolCompCancelar').onclick = function () { visSolEdit = false; pintarVisSolicitud(id, VIS_SOL[id]); };
    $('#btnSolCompGuardar').onclick = function () {
      var ids = $all('#solCompartirBox input:checked').filter(function (i) { return !i.disabled; }).map(function (i) { return i.value; });
      bloquear('#btnSolCompGuardar', gr('compartirSolicitudEquipo', SESSION, id, ids)).then(function (x) {
        toast(x.msg, x.ok ? 'ok' : 'err');
        if (!x.ok) return;
        visSolEdit = false; delete VIS_SOL[id];
        var s = solicitudPorId(id); if (s) cargarVisSolicitud(s);
        refrescarPanel(false);
      }).catch(errToast);
    };
  }
  function pintarInfoRespuesta(s) {
    var i = $('#solRespInfo'); if (!i) return;
    var otros = [s.De_Nombre].concat((s.Para_Lista || []).map(function (d) { return d.Nombre; })).filter(String);
    if (!s.Para_Lista || !s.Para_Lista.length) otros.push(s.Para_Nombre);
    i.textContent = s._paraEquipo ? 'Lo verán todos los que pueden ver la producción.' : 'Lo verán ' + otros.filter(String).join(', ') + '.';
  }
  function pintarVerSolicitud(s) {
    var cuerpo = $('#solVerCuerpo'); if (!cuerpo) return;
    cuerpo.innerHTML = tarjetaSolicitud(s, false);
    $all('#solVerCuerpo [data-responder]').forEach(function (b) { b.parentNode.removeChild(b); });
    enlazarSolicitudes(cuerpo);
    $all('[data-aten],[data-reab]', cuerpo).forEach(function (b) { var f = b.onclick; b.onclick = function (e) { cerrar('ovVerSolicitud'); f.call(b, e); }; });
    var hilo = cuerpo.querySelector('.sol-hilo'); if (hilo) hilo.scrollTop = hilo.scrollHeight;
  }
  // Si la solicitud abierta cambia (nuevas respuestas), se actualiza sin tocar lo que se está escribiendo.
  function refrescarVerSolicitudAbierta() {
    if (!solVerAbierta || !$('#ovVerSolicitud').classList.contains('show')) return;
    var s = solicitudPorId(solVerAbierta); if (s) pintarVerSolicitud(s);
  }
  function enviarRespuestaSolicitud() {
    var id = solVerAbierta, txt = $('#fSolRespuesta').value.trim();
    var lkR = lkLeer('vresp_' + id);
    if (lkR.error) { toast(lkR.error, 'warn'); return; }
    if (!txt && !lkR.links.length) { toast('Escribe tu comentario o agrega un link.', 'warn'); marcarInvalido('#fSolRespuesta'); return; }
    bloquear('#btnSolResponder', gr('responderSolicitud', SESSION, id, txt, lkR.links)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      $('#fSolRespuesta').value = '';
      LK['vresp_' + id] = [];
      var s = solicitudPorId(id);
      if (s) {
        (s.Respuestas = s.Respuestas || []).push({ ID: r.id, Usuario_ID: PERFIL.id, Nombre: PERFIL.nombre, Rol: PERFIL.cargo || PERFIL.rol, Foto: PERFIL.foto || '',
          Texto: txt, Links: lkR.links, Fecha: '', Mio: true, PuedoEliminar: true });
        prevSolResp[String(id)] = respuestasDeOtros(s);
        pintarVerSolicitud(s);
        try { pintarSolicitudes(); } catch (e) {}
      }
      refrescarPanel(false);
    }).catch(errToast);
  }
  function quitarRespuestaLocal(idResp) {
    (DATA.solicitudes || []).forEach(function (s) { s.Respuestas = (s.Respuestas || []).filter(function (r) { return String(r.ID) !== String(idResp); }); });
    try { pintarSolicitudes(); } catch (e) {}
    refrescarVerSolicitudAbierta();
    refrescarPanel(false);
  }

  /* ============================ MODALES: ABRIR / GUARDAR ============================ */
  // -- Cliente --
  /* ---- Información adicional del cliente ---- */
  var infoCliExtra = [];
  function renderInfoCliExtra() {
    var c = $('#infoCliExtra'); if (!c) return;
    if (!infoCliExtra.length) { c.innerHTML = '<p class="muted items-empty">Sin campos adicionales. Usa “Agregar campo”.</p>'; return; }
    c.innerHTML = infoCliExtra.map(function (it, i) {
      return '<div class="item-row r2" data-i="' + i + '">' +
        '<input class="it-campo" type="text" placeholder="Campo (ej. Rubro)" value="' + esc(it.Campo || '') + '" />' +
        '<input class="it-valor" type="text" placeholder="Valor" value="' + esc(it.Valor || '') + '" />' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon it-del" title="Quitar"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
    $all('.item-row', c).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      row.querySelector('.it-campo').addEventListener('input', function (e) { infoCliExtra[i].Campo = e.target.value; });
      row.querySelector('.it-valor').addEventListener('input', function (e) { infoCliExtra[i].Valor = e.target.value; });
      row.querySelector('.it-del').addEventListener('click', function () { infoCliExtra.splice(i, 1); renderInfoCliExtra(); });
    });
  }
  function verCliente(id) {
    verClienteAbierto = String(id);
    var c = (DATA.clientes || []).filter(function (x) { return x.ID === id; })[0]; if (!c) return;
    var info = c.Info_Adicional || {};
    var foto = c.Foto_URL ? '<span class="emp-avatar lg" style="background-image:url(' + esc(c.Foto_URL) + ')"></span>' : '<span class="emp-avatar lg emp-avatar-none"><i class="fa-solid fa-building"></i></span>';
    var kv = function (l, v) { return v ? ('<dt>' + esc(l) + '</dt><dd>' + esc(v) + '</dd>') : ''; };
    var extra = (info.Extra || []).filter(function (e) { return e.Campo || e.Valor; });
    var html = '<div class="emp-det-head">' + foto + '<div><h3 style="margin:0">' + esc(c.Nombre_Empresa) + '</h3><span class="muted">' + esc(c.Contacto || '') + '</span></div></div>' +
      '<dl class="kv">' +
        kv('Usuario', c.Usuario) +
        '<dt>Estado</dt><dd>' + (c.Estado === 'Inactivo' ? 'Inactivo' : 'Activo') + '</dd>' +
        (c.Fecha_Registro ? '<dt>Fecha de alta</dt><dd class="mono">' + esc((c.Fecha_Registro || '').slice(0, 10)) + '</dd>' : '') +
        kv('Inversión', c.Inversion) +
        kv('Correo', c.Correo) +
        kv('Dirección', c.Direccion) +
        kv('RUC / Documento', info.RUC) +
        kv('Teléfono de la empresa', info.Telefono) +
        kv('Sitio web', info.Web) +
      '</dl>' +
      ((c.Contactos || []).length ? '<div class="det-block"><h4>Contactos</h4><div class="cli-contactos-ver">' + c.Contactos.map(function (x) {
        return '<div class="cli-cont-card"><span class="cli-cont-av">' + esc(iniciales(x.Nombre)) + '</span><div><b>' + esc(x.Nombre) + '</b>' +
          (x.Telefono ? '<a href="tel:' + esc(x.Telefono.replace(/[^0-9+]/g, '')) + '"><i class="fa-solid fa-phone"></i> ' + esc(x.Telefono) + '</a>' : '<span class="muted">Sin teléfono</span>') + '</div></div>';
      }).join('') + '</div></div>' : '') +
      (c.Observaciones ? '<div class="det-block"><h4>Observaciones</h4><p style="color:var(--ink-soft);font-size:.9rem;white-space:pre-wrap">' + esc(c.Observaciones) + '</p></div>' : '') +
      (function () {
        var ps = progsDeCliente(c.ID).filter(function (x) { return x.Estado !== 'Realizada'; });
        return ps.length ? '<div class="det-block"><h4>Programaciones pendientes</h4>' + ps.map(function (x) { return htmlProgFila(x, false); }).join('') + '</div>' : '';
      })() +
      (extra.length ? '<div class="det-block"><h4>Campos personalizados</h4>' + extra.map(function (e) { return '<div class="det-item"><b>' + esc(e.Campo || '—') + '</b><span>' + esc(e.Valor || '') + '</span></div>'; }).join('') + '</div>' : '');
    $('#bodyVerCliente').innerHTML = html;
    $all('[data-progver]', $('#bodyVerCliente')).forEach(function (b) { b.onclick = function (e) { if (e.target.closest('.reu-btn')) return; abrirProgDetalle(b.getAttribute('data-progver')); }; });
    abrir('ovVerCliente');
  }
  function abrirInfoCliente(id) {
    var c = (DATA.clientes || []).filter(function (x) { return x.ID === id; })[0]; if (!c) return;
    $('#infoCliId').value = c.ID;
    var foto = c.Foto_URL ? '<span class="emp-avatar lg" style="background-image:url(' + esc(c.Foto_URL) + ')"></span>' : '<span class="emp-avatar lg emp-avatar-none"><i class="fa-solid fa-building"></i></span>';
    $('#infoCliHead').innerHTML = foto + '<div><h3 style="margin:0">' + esc(c.Nombre_Empresa) + '</h3><span class="muted">' + esc(c.Contacto || '') + '</span></div>';
    var act = c.Estado === 'Activo';
    $('#infoCliBase').innerHTML =
      (c.Usuario ? '<dt>Usuario</dt><dd class="mono">' + esc(c.Usuario) + '</dd>' : '') +
      (c.Contacto ? '<dt>Contacto</dt><dd>' + esc(c.Contacto) + '</dd>' : '') +
      '<dt>Estado</dt><dd>' + (act ? 'Activo' : 'Inactivo') + '</dd>' +
      (c.Fecha_Registro ? '<dt>Fecha de alta</dt><dd class="mono">' + esc((c.Fecha_Registro || '').slice(0, 10)) + '</dd>' : '');
    var info = c.Info_Adicional || {};
    $('#fInfoRUC').value = info.RUC || ''; $('#fInfoTel').value = info.Telefono || ''; $('#fInfoWeb').value = info.Web || '';
    infoCliExtra = (info.Extra || []).map(function (x) { return { Campo: x.Campo, Valor: x.Valor }; });
    renderInfoCliExtra();
    abrir('ovInfoCliente');
  }
  function guardarInfoClienteUI() {
    var info = { RUC: $('#fInfoRUC').value, Telefono: $('#fInfoTel').value, Web: $('#fInfoWeb').value, Extra: infoCliExtra };
    bloquear('#btnGuardarInfoCli', gr('guardarInfoCliente', SESSION, $('#infoCliId').value, info).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { cerrar('ovInfoCliente'); refrescarPanel(false); }
    }).catch(errToast));
  }

  // Archiva o desarchiva al instante (se confirma con el servidor; si falla, se revierte).
  function archivarClienteUI(id, archivar, btn) {
    var c = (DATA.clientes || []).filter(function (x) { return String(x.ID) === String(id); })[0]; if (!c) return;
    if (btn) btn.disabled = true;
    var antes = !!c.Archivado;
    c.Archivado = archivar; pintarClientes();
    gr('archivarCliente', SESSION, id, archivar).then(function (r) {
      if (!r || !r.ok) { c.Archivado = antes; pintarClientes(); toast((r && r.msg) || 'No se pudo actualizar.', 'err'); return; }
      toast(r.msg, 'ok');
      guardarPanelLocal();
    }).catch(function (e) { c.Archivado = antes; pintarClientes(); errToast(e); });
  }

  /* ---------- Ficha del cliente: contactos (hasta 4) y programaciones ---------- */
  var MAX_CONT_CLI = 4, cliContactos = [], progNuevas = [], progSeqLocal = 0;
  function iniciales(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('') || '?'; }
  function celdaContactoCli(c) {
    var cs = c.Contactos || [];
    if (!cs.length) return c.Contacto ? esc(c.Contacto) : '<span class="muted">—</span>';
    return '<div class="cli-cont-wrap"><div class="cli-cont-cell"><b>' + esc(cs[0].Nombre) + '</b>' + (cs[0].Telefono ? '<span class="mono">' + esc(cs[0].Telefono) + '</span>' : '') +
      (cs.length > 1 ? '<em title="' + esc(cs.slice(1).map(function (x) { return x.Nombre; }).join(', ')) + '">+' + (cs.length - 1) + '</em>' : '') + '</div>' +
      (c.Correo ? '<small class="muted cli-mail">' + esc(c.Correo) + '</small>' : '') + '</div>';
  }
  function progsDeCliente(id) { return (DATA.programaciones || []).filter(function (p) { return String(p.ID_Cliente) === String(id); }); }
  function celdaProgCli(c, admin) {
    var pend = progsDeCliente(c.ID).filter(function (p) { return p.Estado !== 'Realizada'; });
    var coord = !admin && PERFIL && PERFIL.rol === 'Coordinador';
    if (coord) {
      // Coordinador: el chip abre el cronograma de ese cliente; "Programar" registra una nueva.
      if (!pend.length) return '<button type="button" class="prog-chip vacio" data-progcoord="' + esc(c.ID) + '"><i class="fa-solid fa-plus"></i> Programar</button>';
      var px = pend[0], dx = diasHasta(px.Fecha), clsx = dx !== null && dx < 0 ? ' late' : dx !== null && dx <= 2 ? ' warn' : '';
      return '<button type="button" class="prog-chip' + clsx + '" data-cronocli="' + esc(c.ID) + '" title="Próxima: ' + esc(px.Titulo) + '"><i class="fa-solid fa-calendar-days"></i> ' + pend.length + ' · <span>' + esc(fechaLicencia(px.Fecha)) + '</span></button>';
    }
    if (!pend.length) return admin ? '<button type="button" class="prog-chip vacio" data-progcliente="' + esc(c.ID) + '"><i class="fa-solid fa-plus"></i> Programar</button>' : '<span class="muted">—</span>';
    var prox = pend[0], d = diasHasta(prox.Fecha);
    var cls = d !== null && d < 0 ? ' late' : d !== null && d <= 2 ? ' warn' : '';
    var inner = '<i class="fa-solid fa-calendar-days"></i> ' + pend.length + ' · <span>' + esc(fechaLicencia(prox.Fecha)) + '</span>';
    return admin ? '<button type="button" class="prog-chip' + cls + '" data-progcliente="' + esc(c.ID) + '" title="Próxima: ' + esc(prox.Titulo) + '">' + inner + '</button>'
                 : '<span class="prog-chip' + cls + '" title="Próxima: ' + esc(prox.Titulo) + '">' + inner + '</span>';
  }
  function etiquetaPlazo(p) {
    if (p.Estado === 'Realizada') return { t: 'Realizada', cls: 'done' };
    var d = diasHasta(p.Fecha);
    if (d === null) return { t: '—', cls: '' };
    if (d < 0) return { t: 'Vencida hace ' + (-d) + (d === -1 ? ' día' : ' días'), cls: 'late' };
    if (d === 0) return { t: 'Hoy', cls: 'warn' };
    if (d === 1) return { t: 'Mañana', cls: 'warn' };
    return { t: 'En ' + d + ' días', cls: d <= 7 ? 'soon' : '' };
  }
  // Administradores y coordinadores ven el cronograma de todos los clientes con su equipo asignado.
  function esGestorCrono() { return esAdminRol() || (!!PERFIL && PERFIL.rol === 'Coordinador'); }
  function areaEtq(k) { var a = areaDefUI(k); return a ? a.etiqueta : (k || 'Sin área'); }
  function equipoCorto(p, max) {
    var eq = p.Asignados || []; max = max || 2;
    if (!eq.length) return '';
    return eq.slice(0, max).map(function (u) { return String(u.Nombre || '').split(/\s+/).slice(0, 2).join(' '); }).join(', ') + (eq.length > max ? ' +' + (eq.length - max) : '');
  }
  // Fila de una programación (ficha del cliente, ver cliente y cronograma completo).
  /* ---- Reunión virtual de una programación: Google Meet, Jitsi Meet (meet.jit.si) o Zoom ---- */
  var REU = {
    meet:  { n: 'Google Meet', ic: 'fa-brands fa-google', crear: 'https://meet.google.com/new',
             ayuda: 'Se abrió Google Meet en otra pestaña: crea la reunión, copia su enlace y pégalo aquí.' },
    jitsi: { n: 'Jitsi Meet', ic: 'fa-solid fa-video',
             ayuda: 'Sala de Jitsi Meet lista: no requiere cuenta, basta con abrir el enlace a la hora de la actividad.' },
    zoom:  { n: 'Zoom', ic: 'fa-solid fa-video', crear: 'https://zoom.us/meeting/schedule',
             ayuda: 'Se abrió Zoom en otra pestaña: programa la reunión y pega aquí el enlace de invitación.' }
  };
  // Igual que en el servidor (_reunion_): normaliza el enlace y reconoce la plataforma.
  function reunionDe(txt) {
    var url = String(txt || '').trim(); if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    var m = url.match(/^https?:\/\/([^\/?#:@\s]+)(?::\d+)?([\/?#][^\s]*)?$/i); if (!m) return null;
    var host = m[1].toLowerCase(), resto = m[2] || '', k = '';
    if (host === 'meet.google.com') k = 'meet';
    else if (host === 'meet.jit.si') k = 'jitsi';
    else if (/(^|\.)zoom\.(us|com)$/.test(host)) k = 'zoom';
    if (!k || resto.replace(/[\/?#]/g, '').length < 3) return null;
    return { url: 'https://' + host + resto, k: k };
  }
  function btnReunion(url, modo) {
    var r = reunionDe(url); if (!r) return '';
    var d = REU[r.k];
    if (modo === 'ic') return '<a class="reu-btn ic reu-' + r.k + '" href="' + esc(r.url) + '" target="_blank" rel="noopener" title="Unirse por ' + d.n + '" aria-label="Unirse por ' + d.n + '"><i class="' + d.ic + '"></i></a>';
    return '<a class="reu-btn reu-' + r.k + '" href="' + esc(r.url) + '" target="_blank" rel="noopener"><i class="' + d.ic + '"></i> Unirse por ' + d.n + '</a>';
  }
  // Sala de Jitsi con nombre legible y un sufijo aleatorio (difícil de adivinar).
  function salaJitsi(cliente, titulo) {
    var base = String((cliente || '') + ' ' + (titulo || '')).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(String)
      .map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }).join('').slice(0, 40) || 'Reunion';
    var az = 'abcdefghijkmnpqrstuvwxyz23456789', suf = '';
    try { var a = new Uint32Array(8); crypto.getRandomValues(a); for (var i = 0; i < 8; i++) suf += az[a[i] % az.length]; }
    catch (e) { for (var j = 0; j < 8; j++) suf += az[Math.floor(Math.random() * az.length)]; }
    return 'https://meet.jit.si/Estudio-' + base + '-' + suf;
  }
  // Campo "Reunión virtual" de los formularios de programación (prefijo de ids: fProg / fProgCli).
  var reuCampos = {};
  function conectarCampoReunion(pref, contexto) {
    var campo = $('#' + pref + 'ReuCampo'); if (!campo) return;
    var inp = $('#' + pref + 'Reunion'), ayuda = campo.querySelector('.reu-ayuda'), ic = campo.querySelector('.reu-ic');
    var pista = '';
    function pintar() {
      var v = inp.value.trim(), r = reunionDe(v);
      campo.setAttribute('data-plat', r ? r.k : '');
      inp.classList.toggle('inv', !!v && !r);
      ic.innerHTML = '<i class="' + (r ? REU[r.k].ic : 'fa-solid fa-link') + '"></i>';
      $all('[data-reuplat]', campo).forEach(function (b) { b.setAttribute('aria-pressed', r && b.getAttribute('data-reuplat') === r.k ? 'true' : 'false'); });
      campo.querySelector('.reu-x').style.display = v ? '' : 'none';
      ayuda.className = 'reu-ayuda' + (v && !r ? ' warn' : '');
      ayuda.innerHTML = v && !r ? '<i class="fa-solid fa-triangle-exclamation"></i> Este enlace no es de Google Meet, Jitsi Meet (meet.jit.si) ni Zoom.'
        : r ? '<i class="fa-solid fa-circle-check"></i> Reunión de ' + REU[r.k].n + ' lista · <a href="' + esc(r.url) + '" target="_blank" rel="noopener">Probar enlace</a>' + (pista ? '<br>' + esc(pista) : '')
        : (pista ? '<i class="fa-solid fa-circle-info"></i> ' + esc(pista) : '');
    }
    $all('[data-reuplat]', campo).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-reuplat'), d = REU[k], ctx = contexto() || {};
        pista = d.ayuda;
        if (k === 'jitsi') {
          var r = reunionDe(inp.value);
          if (!r || r.k !== 'jitsi') inp.value = salaJitsi(ctx.cliente, ctx.titulo);
        } else {
          try { window.open(d.crear, '_blank', 'noopener'); } catch (e) {}
          var r2 = reunionDe(inp.value); if (r2 && r2.k !== k) inp.value = '';
          try { inp.focus(); } catch (e) {}
        }
        pintar();
      });
    });
    inp.addEventListener('input', function () { pintar(); });
    inp.addEventListener('blur', function () { var r = reunionDe(inp.value); if (r) inp.value = r.url; pintar(); });
    campo.querySelector('.reu-x').addEventListener('click', function () { inp.value = ''; pista = ''; pintar(); try { inp.focus(); } catch (e) {} });
    reuCampos[pref] = {
      poner: function (url) { inp.value = url || ''; pista = ''; pintar(); },
      // Devuelve el enlace normalizado, '' si está vacío, o null si no es válido.
      leer: function () { var v = inp.value.trim(); if (!v) return ''; var r = reunionDe(v); return r ? r.url : null; },
      enfocar: function () { marcarInvalido('#' + pref + 'Reunion'); }
    };
    pintar();
  }
  function reuPoner(pref, url) { if (reuCampos[pref]) reuCampos[pref].poner(url); }
  function reuLeer(pref) { return reuCampos[pref] ? reuCampos[pref].leer() : ''; }

  function htmlProgFila(p, editable, conCliente) {
    var dt = _fechaDe(p.Fecha), et = etiquetaPlazo(p);
    var compartir = esGestorCrono() ? (p.Compartir ? '<span class="prog-tag share"><i class="fa-solid fa-users"></i> Compartida</span>' : '<span class="prog-tag priv"><i class="fa-solid fa-lock"></i> ' + (esAdminRol() ? 'Solo administradores' : 'Privada') + '</span>') : '';
    var acc = editable ? '<div class="prog-acts">' +
        '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-progtoggle="' + esc(p.ID) + '" title="' + (p.Estado === 'Realizada' ? 'Marcar pendiente' : 'Marcar realizada') + '"><i class="fa-solid ' + (p.Estado === 'Realizada' ? 'fa-rotate-left' : 'fa-check') + '"></i></button>' +
        '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-progedit="' + esc(p.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon" data-progdel="' + esc(p.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button></div>' : '';
    return '<div class="prog-fila' + (p.Estado === 'Realizada' ? ' realizada' : '') + (editable ? '' : ' clic') + '"' + (editable ? '' : ' data-progver="' + esc(p.ID) + '" tabindex="0"') + '>' +
      '<div class="ag-date"><b>' + (dt ? dt.getDate() : '—') + '</b><span>' + (dt ? MESES_C[dt.getMonth()] : '') + '</span></div>' +
      '<div class="prog-body"><b>' + esc(p.Titulo) + '</b>' +
        (conCliente ? '<span class="prog-cli"><i class="fa-solid fa-building"></i> ' + esc(p.Cliente) +
          (esGestorCrono() ? ' <span class="prog-eq"><i class="fa-solid fa-user-group"></i> ' + (equipoCorto(p, 3) ? esc(equipoCorto(p, 3)) : 'Sin integrantes asignados') + '</span>' : '') + '</span>' : '') +
        (p.Descripcion ? '<p>' + esc(p.Descripcion) + '</p>' : '') +
        '<div class="prog-tags"><span class="ag-left ' + et.cls + '">' + esc(et.t) + '</span>' + compartir +
          (p.PorCliente && !esClienteUI() ? '<span class="prog-tag cli"><i class="fa-solid fa-building"></i> Programada por el cliente</span>' : '') + btnReunion(p.Link_Reunion) + '</div></div>' + acc + '</div>';
  }

  function abrirCliente(id, tab) {
    var edit = !!id;
    $('#tlCliente').textContent = edit ? 'Editar cliente' : 'Nuevo cliente';
    $('#lbClientePass').textContent = edit ? 'Contraseña (dejar en blanco para no cambiar)' : 'Contraseña';
    $('#clienteId').value = id || '';
    var c = edit ? (DATA.clientes || []).filter(function (x) { return String(x.ID) === String(id); })[0] : null;
    $('#fClienteEmpresa').value = c ? c.Nombre_Empresa : '';
    $('#fClienteUsuario').value = c ? c.Usuario : '';
    $('#fClienteCorreo').value = c ? (c.Correo || '') : '';
    $('#fClienteDireccion').value = c ? (c.Direccion || '') : '';
    $('#fClienteObs').value = c ? (c.Observaciones || '') : '';
    if ($('#fClienteInversion')) $('#fClienteInversion').value = c ? (c.Inversion || '') : '';
    $('#fClientePass').value = '';
    cliContactos = c ? (c.Contactos || []).map(function (x) { return { Nombre: x.Nombre, Telefono: x.Telefono }; }) : [];
    if (!cliContactos.length) cliContactos = [{ Nombre: '', Telefono: '' }];
    renderContactosCli();
    progNuevas = [];
    $('#fProgCliVerReal').checked = false;
    limpiarFormProgCli();
    $('#progCliNotaAlta').style.display = edit ? 'none' : '';
    pintarProgCli();
    tabCliente(tab === 'prog' ? 'prog' : 'datos');
    abrir('ovCliente');
  }
  function tabCliente(t) {
    $all('#cliTabs [data-clitab]').forEach(function (b) {
      var on = b.getAttribute('data-clitab') === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $all('#ovCliente [data-clipane]').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-clipane') === t); });
  }
  function renderContactosCli() {
    var cont = $('#cliContactos'); if (!cont) return;
    $('#cliContN').textContent = '(' + cliContactos.filter(function (x) { return x.Nombre || x.Telefono; }).length + ' de ' + MAX_CONT_CLI + ')';
    $('#btnAddContactoCli').disabled = cliContactos.length >= MAX_CONT_CLI;
    cont.innerHTML = cliContactos.map(function (x, i) {
      return '<div class="item-row cli-cont-row" data-i="' + i + '">' +
        '<span class="cli-cont-n">' + (i + 1) + '</span>' +
        '<input class="cc-nombre" type="text" maxlength="80" autocomplete="off" placeholder="Nombre y apellido" aria-label="Nombre y apellido del contacto ' + (i + 1) + '" value="' + esc(x.Nombre || '') + '" />' +
        '<input class="cc-tel" type="tel" inputmode="tel" maxlength="30" autocomplete="off" placeholder="Teléfono" aria-label="Teléfono del contacto ' + (i + 1) + '" value="' + esc(x.Telefono || '') + '" />' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon cc-del" title="Quitar contacto"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('') || '<p class="muted items-empty">Sin contactos. Usa “Agregar contacto”.</p>';
    $all('.cli-cont-row', cont).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      row.querySelector('.cc-nombre').addEventListener('input', function (e) { cliContactos[i].Nombre = e.target.value; $('#cliContN').textContent = '(' + cliContactos.filter(function (x) { return x.Nombre || x.Telefono; }).length + ' de ' + MAX_CONT_CLI + ')'; });
      row.querySelector('.cc-tel').addEventListener('input', function (e) { cliContactos[i].Telefono = e.target.value; });
      row.querySelector('.cc-del').addEventListener('click', function () { cliContactos.splice(i, 1); renderContactosCli(); });
    });
  }
  function agregarContactoCli() {
    if (cliContactos.length >= MAX_CONT_CLI) { toast('Puedes registrar hasta ' + MAX_CONT_CLI + ' contactos.', 'warn'); return; }
    cliContactos.push({ Nombre: '', Telefono: '' });
    renderContactosCli();
    var ins = $all('#cliContactos .cc-nombre'); if (ins.length) ins[ins.length - 1].focus();
  }
  function guardarCliente() {
    var id = $('#clienteId').value;
    var contactos = cliContactos.map(function (x) { return { Nombre: String(x.Nombre || '').trim(), Telefono: String(x.Telefono || '').trim() }; })
      .filter(function (x) { return x.Nombre || x.Telefono; });
    var correo = $('#fClienteCorreo').value.trim();
    if (correo && !/^[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,}$/.test(correo)) { tabCliente('datos'); toast('El correo electrónico no es válido.', 'warn'); $('#fClienteCorreo').focus(); return; }
    if (contactos.some(function (x) { return !x.Nombre; })) { tabCliente('datos'); toast('Escribe el nombre y apellido de cada contacto.', 'warn'); return; }
    var data = {
      Nombre_Empresa: $('#fClienteEmpresa').value.trim(),
      Usuario: $('#fClienteUsuario').value.trim(),
      Inversion: $('#fClienteInversion').value.trim(),
      Contrasena: $('#fClientePass').value,
      Correo: correo,
      Direccion: $('#fClienteDireccion').value.trim(),
      Observaciones: $('#fClienteObs').value.trim(),
      Contactos: contactos
    };
    if (!id) data.Programaciones = progNuevas.map(function (p) { return { Titulo: p.Titulo, Descripcion: p.Descripcion, Fecha: p.Fecha, Compartir: p.Compartir, Estado: p.Estado, Link_Reunion: p.Link_Reunion || '' }; });
    var p = id ? gr('actualizarCliente', SESSION, id, data) : gr('crearCliente', SESSION, data);
    bloquear('#btnGuardarCliente', p).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { progNuevas = []; cerrar('ovCliente'); refrescarPanel(false); }
    }).catch(errToast);
  }

  /* ---- Programaciones del cliente (pestaña) ----
   * Cliente existente: cada cambio se guarda al momento. Cliente nuevo: se acumulan y se guardan al crearlo. */
  function listaProgCli() {
    var id = $('#clienteId').value;
    return id ? progsDeCliente(id) : progNuevas;
  }
  function pintarProgCli() {
    var todas = listaProgCli().slice().sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    var pend = todas.filter(function (p) { return p.Estado !== 'Realizada'; });
    var n = $('#cliTabProgN'); n.textContent = pend.length; n.classList.toggle('nuevo', pend.length > 0);
    var verReal = $('#fProgCliVerReal').checked;
    var arr = verReal ? todas : pend;
    var cont = $('#progCliLista');
    if (!arr.length) {
      cont.innerHTML = '<div class="prog-vacio"><i class="fa-regular fa-calendar"></i><span>' +
        (todas.length ? 'No hay programaciones pendientes.' : 'Aún no hay programaciones para este cliente.') + '</span></div>';
      return;
    }
    cont.innerHTML = arr.map(function (p) { return htmlProgFila(p, true, false); }).join('');
    $all('[data-progedit]', cont).forEach(function (b) { b.onclick = function () { editarProgCli(b.getAttribute('data-progedit')); }; });
    $all('[data-progdel]', cont).forEach(function (b) { b.onclick = function () { eliminarProgCli(b.getAttribute('data-progdel')); }; });
    $all('[data-progtoggle]', cont).forEach(function (b) { b.onclick = function () { alternarProgCli(b.getAttribute('data-progtoggle')); }; });
  }
  function limpiarFormProgCli() {
    $('#progCliId').value = ''; $('#fProgCliTitulo').value = ''; $('#fProgCliDesc').value = '';
    $('#fProgCliFecha').value = ''; $('#fProgCliCompartir').checked = false; reuPoner('fProgCli', '');
    $('#progCliFormTit').innerHTML = '<i class="fa-solid fa-calendar-plus"></i> Nueva programación';
    $('#btnProgCliGuardar').innerHTML = '<i class="fa-solid fa-plus"></i> Agregar programación';
    $('#btnProgCliCancelar').style.display = 'none';
    $('#progCliForm').classList.remove('editando');
  }
  function progPorId(id) { return listaProgCli().filter(function (p) { return String(p.ID) === String(id); })[0]; }
  function editarProgCli(id) {
    var p = progPorId(id); if (!p) return;
    $('#progCliId').value = p.ID; $('#fProgCliTitulo').value = p.Titulo; $('#fProgCliDesc').value = p.Descripcion || '';
    $('#fProgCliFecha').value = String(p.Fecha || '').slice(0, 10); $('#fProgCliCompartir').checked = !!p.Compartir; reuPoner('fProgCli', p.Link_Reunion || '');
    $('#progCliFormTit').innerHTML = '<i class="fa-solid fa-pen"></i> Editar programación';
    $('#btnProgCliGuardar').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar cambios';
    $('#btnProgCliCancelar').style.display = '';
    $('#progCliForm').classList.add('editando');
    $('#fProgCliTitulo').focus();
  }
  // Refleja en memoria un cambio confirmado por el servidor (la tabla, la ficha y el Resumen se actualizan al instante).
  function aplicarProgLocal(p, quitar) {
    var arr = DATA.programaciones = (DATA.programaciones || []).filter(function (x) { return String(x.ID) !== String(p.ID); });
    if (!quitar) arr.push(p);
    arr.sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    pintarProgCli();
    [pintarClientes, pintarKpis, pintarCliProg].forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  function guardarProgCliUI() {
    var idCli = $('#clienteId').value, idProg = $('#progCliId').value;
    var data = { ID: idProg, ID_Cliente: idCli, Titulo: $('#fProgCliTitulo').value.trim(), Descripcion: $('#fProgCliDesc').value.trim(),
      Fecha: $('#fProgCliFecha').value, Compartir: $('#fProgCliCompartir').checked, Link_Reunion: reuLeer('fProgCli') };
    if (!data.Titulo) { toast('Escribe el nombre de la actividad.', 'warn'); $('#fProgCliTitulo').focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.Fecha)) { toast('Indica la fecha de la actividad.', 'warn'); $('#fProgCliFecha').focus(); return; }
    if (data.Link_Reunion === null) { toast('El enlace de la reunión debe ser de Google Meet, Jitsi Meet (meet.jit.si) o Zoom.', 'warn'); marcarInvalido('#fProgCliReunion'); return; }
    if (!idCli) {
      // Cliente nuevo: se guarda en la lista local.
      var prev = idProg ? progPorId(idProg) : null;
      if (prev) { prev.Titulo = data.Titulo; prev.Descripcion = data.Descripcion; prev.Fecha = data.Fecha; prev.Compartir = data.Compartir; prev.Link_Reunion = data.Link_Reunion; }
      else progNuevas.push({ ID: 'NUEVA-' + (++progSeqLocal), Titulo: data.Titulo, Descripcion: data.Descripcion, Fecha: data.Fecha, Compartir: data.Compartir, Link_Reunion: data.Link_Reunion, Estado: 'Pendiente', Cliente: $('#fClienteEmpresa').value.trim() });
      limpiarFormProgCli(); pintarProgCli();
      return;
    }
    var prevP = idProg ? progPorId(idProg) : null;
    bloquear('#btnProgCliGuardar', gr('guardarProgramacion', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      var cli = (DATA.clientes || []).filter(function (c) { return String(c.ID) === String(idCli); })[0] || {};
      aplicarProgLocal({ ID: r.id, ID_Cliente: idCli, Cliente: cli.Nombre_Empresa || '', ClienteFoto: cli.Foto_URL || '', Titulo: data.Titulo, Descripcion: data.Descripcion,
        Fecha: data.Fecha, Compartir: !!data.Compartir, Link_Reunion: data.Link_Reunion, Estado: prevP ? prevP.Estado : 'Pendiente', CreadorNombre: prevP ? prevP.CreadorNombre : (PERFIL.nombre || '') });
      limpiarFormProgCli();
      refrescarPanel(false);
    }).catch(errToast);
  }
  function alternarProgCli(id) {
    var p = progPorId(id); if (!p) return;
    var nuevo = p.Estado === 'Realizada' ? 'Pendiente' : 'Realizada';
    if (!$('#clienteId').value) { p.Estado = nuevo; pintarProgCli(); return; }
    marcarProgramacionUI(p, nuevo);
  }
  function marcarProgramacionUI(p, estado) {
    return gr('marcarProgramacion', SESSION, p.ID, estado).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { aplicarProgLocal(Object.assign({}, p, { Estado: estado })); refrescarPanel(false); }
      return r;
    }).catch(errToast);
  }
  function eliminarProgCli(id) {
    var p = progPorId(id); if (!p) return;
    confirmar('Eliminar programación', '¿Eliminar "' + p.Titulo + '"? No se puede deshacer.', 'Eliminar').then(function (ok) {
      if (!ok) return;
      if ($('#progCliId').value === String(id)) limpiarFormProgCli();
      if (!$('#clienteId').value) { progNuevas = progNuevas.filter(function (x) { return x !== p; }); pintarProgCli(); return; }
      gr('eliminarProgramacion', SESSION, id).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { aplicarProgLocal(p, true); refrescarPanel(false); }
      }).catch(errToast);
    });
  }

  /* ---- Ventana "Programación": administradores y coordinadores (de cualquier cliente) ---- */
  function equipoDeCliente(idCli) { return ((DATA.equipoClientes || {})[String(idCli)] || []); }
  function pintarEquipoProg() {
    var idCli = $('#fProgCliente').value, eq = equipoDeCliente(idCli), cont = $('#progEquipo');
    if (!idCli) { cont.innerHTML = ''; return; }
    cont.innerHTML = '<span class="prog-equipo-tit"><i class="fa-solid fa-user-group"></i> Equipo asignado a este cliente</span>' +
      (eq.length ? '<div class="prog-det-eq-list">' + eq.map(function (u) {
        return '<span class="prog-eq-chip"><b>' + esc(u.Nombre) + '</b><small>' + esc([u.Cargo, areaEtq(u.Area)].filter(String).join(' · ')) + '</small></span>';
      }).join('') + '</div>' : '<span class="muted" style="font-size:.8rem">Aún no tiene integrantes asignados: si la compartes, la verán los coordinadores.</span>');
  }
  function abrirProgramacion(id, idCli) {
    var p = id ? (DATA.programaciones || []).filter(function (x) { return String(x.ID) === String(id); })[0] : null;
    if (id && !p) return;
    var esCli = esClienteUI();
    // El cliente programa actividades de su propia cuenta, siempre visibles para su equipo asignado.
    $('#progClienteWrap').style.display = esCli ? 'none' : '';
    $('#progEquipo').style.display = esCli ? 'none' : '';
    $('#progCompartirWrap').style.display = esCli ? 'none' : '';
    if (esCli) idCli = PERFIL.id;
    var clientes = esCli ? [{ ID: PERFIL.id, Nombre_Empresa: PERFIL.nombre }] : (DATA.clientes || []).filter(function (c) { return c.Estado !== 'Inactivo' || (p && String(c.ID) === String(p.ID_Cliente)); })
      .slice().sort(function (a, b) { return String(a.Nombre_Empresa).localeCompare(String(b.Nombre_Empresa)); });
    $('#fProgCliente').innerHTML = '<option value="">— Selecciona el cliente —</option>' + clientes.map(opt('ID', 'Nombre_Empresa')).join('');
    $('#progId').value = p ? p.ID : '';
    $('#fProgCliente').value = p ? p.ID_Cliente : (idCli || '');
    $('#fProgCliente').disabled = !!p;                   // una programación no cambia de cliente
    $('#fProgTitulo').value = p ? p.Titulo : '';
    $('#fProgFecha').value = p ? String(p.Fecha || '').slice(0, 10) : '';
    $('#fProgDescripcion').value = p ? (p.Descripcion || '') : '';
    $('#fProgCompartir').checked = p ? !!p.Compartir : true;
    reuPoner('fProg', p ? (p.Link_Reunion || '') : '');
    $('#tlProgramacion').innerHTML = p ? '<i class="fa-solid fa-pen"></i> Editar programación' : '<i class="fa-solid fa-calendar-plus"></i> Nueva programación';
    ['#fProgCliente', '#fProgTitulo', '#fProgFecha'].forEach(function (x) { $(x).classList.remove('inv'); });
    pintarEquipoProg();
    abrir('ovProgramacion');
  }
  function guardarProgramacionUI() {
    var id = $('#progId').value;
    if (esClienteUI()) { $('#fProgCliente').value = PERFIL.id; $('#fProgCompartir').checked = true; }
    var data = { ID: id, ID_Cliente: $('#fProgCliente').value, Titulo: $('#fProgTitulo').value.trim(), Fecha: $('#fProgFecha').value,
      Descripcion: $('#fProgDescripcion').value.trim(), Compartir: $('#fProgCompartir').checked, Link_Reunion: reuLeer('fProg') };
    if (!data.ID_Cliente) { toast('Selecciona el cliente.', 'warn'); marcarInvalido('#fProgCliente'); return; }
    if (!data.Titulo) { toast('Escribe el nombre de la actividad.', 'warn'); marcarInvalido('#fProgTitulo'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.Fecha)) { toast('Indica la fecha de la actividad.', 'warn'); marcarInvalido('#fProgFecha'); return; }
    if (data.Link_Reunion === null) { toast('El enlace de la reunión debe ser de Google Meet, Jitsi Meet (meet.jit.si) o Zoom.', 'warn'); marcarInvalido('#fProgReunion'); return; }
    var prev = id ? (DATA.programaciones || []).filter(function (x) { return String(x.ID) === String(id); })[0] : null;
    bloquear('#btnGuardarProgramacion', gr('guardarProgramacion', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      var cli = (DATA.clientes || []).filter(function (c) { return String(c.ID) === String(data.ID_Cliente); })[0] || {};
      aplicarProgLocal(Object.assign({}, prev || {}, {
        ID: r.id, ID_Cliente: data.ID_Cliente, Cliente: cli.Nombre_Empresa || (prev && prev.Cliente) || (esClienteUI() ? PERFIL.nombre : ''), ClienteFoto: cli.Foto_URL || '',
        PorCliente: esClienteUI() || !!(prev && prev.PorCliente),
        Titulo: data.Titulo, Descripcion: data.Descripcion, Fecha: data.Fecha, Compartir: !!data.Compartir, Link_Reunion: data.Link_Reunion,
        Estado: prev ? prev.Estado : 'Pendiente', CreadorNombre: prev ? prev.CreadorNombre : (PERFIL.nombre || ''),
        Asignados: equipoDeCliente(data.ID_Cliente), PuedoEditar: true, Mia: prev ? prev.Mia : true
      }));
      cerrar('ovProgramacion');
      if ($('#ovCronograma').classList.contains('show')) pintarCronogramaCompleto();
      refrescarPanel(false);
    }).catch(errToast);
  }

  /* ---- Detalle de una programación y cronograma completo ---- */
  function abrirProgDetalle(id) {
    var p = (DATA.programaciones || []).filter(function (x) { return String(x.ID) === String(id); })[0]; if (!p) return;
    var dt = _fechaDe(p.Fecha), et = etiquetaPlazo(p);
    var fechaLarga = dt ? dt.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : p.Fecha;
    $('#tlVisor').innerHTML = '<i class="fa-solid fa-calendar-days"></i> Programación';
    $('#bodyVisor').innerHTML = '<div class="prog-det">' +
      '<div class="prog-det-cli">' + miniAv(p.ClienteFoto, p.Cliente) + '<span>' + esc(p.Cliente) + '</span></div>' +
      '<h3>' + esc(p.Titulo) + '</h3>' +
      '<div class="prog-det-fecha"><i class="fa-regular fa-calendar"></i> ' + esc(fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1)) + '</div>' +
      '<div class="prog-tags"><span class="ag-left ' + et.cls + '">' + esc(et.t) + '</span>' +
        (esGestorCrono() ? (p.Compartir ? '<span class="prog-tag share"><i class="fa-solid fa-users"></i> Compartida con el equipo</span>' : '<span class="prog-tag priv"><i class="fa-solid fa-lock"></i> ' + (esAdminRol() ? 'Solo administradores' : 'Privada: tú y la administración') + '</span>') : '') + '</div>' +
      (p.Descripcion ? '<p class="prog-det-desc">' + esc(p.Descripcion) + '</p>' : '<p class="muted">Sin descripción.</p>') +
      (function () {
        var r = reunionDe(p.Link_Reunion); if (!r) return '';
        return '<div class="prog-det-reu reu-' + r.k + '"><span class="reu-logo reu-' + r.k + '"><i class="' + REU[r.k].ic + '"></i></span>' +
          '<div class="prog-det-reu-txt"><b>Reunión por ' + REU[r.k].n + '</b><span>' + esc(r.url.replace(/^https:\/\//, '')) + '</span></div>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-icon" id="btnReuCopiar" title="Copiar enlace" aria-label="Copiar enlace"><i class="fa-regular fa-copy"></i></button>' +
          btnReunion(r.url) + '</div>';
      })() +
      (esGestorCrono() ? '<div class="prog-det-eq"><h4><i class="fa-solid fa-user-group"></i> Equipo asignado al cliente</h4>' +
        ((p.Asignados || []).length ? '<div class="prog-det-eq-list">' + p.Asignados.map(function (u) {
          return '<span class="prog-eq-chip"><b>' + esc(u.Nombre) + '</b><small>' + esc([u.Cargo, areaEtq(u.Area)].filter(String).join(' · ')) + '</small></span>';
        }).join('') + '</div>' : '<p class="muted" style="margin:0">Aún no hay integrantes asignados a este cliente.</p>') + '</div>' : '') +
      (p.CreadorNombre ? '<small class="muted">Registrada por ' + esc(p.CreadorNombre) + '</small>' : '') + '</div>';
    var pie = '';
    var editable = esAdminRol() || !!p.PuedoEditar;
    if (editable) {
      pie += '<button class="btn btn-ghost" id="btnProgDetEditar"><i class="fa-solid fa-pen"></i> Editar</button>' +
             '<button class="btn btn-fill" id="btnProgDetMarcar"><i class="fa-solid ' + (p.Estado === 'Realizada' ? 'fa-rotate-left' : 'fa-check') + '"></i> ' + (p.Estado === 'Realizada' ? 'Marcar pendiente' : 'Marcar realizada') + '</button>';
    }
    if (esAdminRol()) pie += '<button class="btn btn-ghost" id="btnProgDetCli"><i class="fa-solid fa-building"></i> Abrir en el cliente</button>';
    $('#footVisor').innerHTML = pie + '<button class="btn btn-primary" data-cerrarvisor>Cerrar</button>';
    enlazarCierreVisor();
    if ($('#btnReuCopiar')) $('#btnReuCopiar').onclick = function () { copiarTextoAlm((reunionDe(p.Link_Reunion) || {}).url || '', 'Enlace de la reunión copiado.'); };
    if ($('#btnProgDetCli')) $('#btnProgDetCli').onclick = function () { cerrarVisor(); abrirCliente(p.ID_Cliente, 'prog'); };
    if ($('#btnProgDetEditar')) $('#btnProgDetEditar').onclick = function () { cerrarVisor(); abrirProgramacion(p.ID); };
    if ($('#btnProgDetMarcar')) $('#btnProgDetMarcar').onclick = function () {
      var b = this; b.disabled = true;
      marcarProgramacionUI(p, p.Estado === 'Realizada' ? 'Pendiente' : 'Realizada').then(function (r) { if (r && r.ok) { cerrarVisor(); pintarCronogramaCompleto(); } else b.disabled = false; });
    };
    abrir('ovVisor');
  }
  function abrirCronograma(idCli) {
    var P = DATA.programaciones || [];
    $('#btnCronoNueva').style.display = esGestorCrono() ? '' : 'none';
    var clis = {}; P.forEach(function (p) { clis[p.ID_Cliente] = p.Cliente; });
    var prev = $('#fCronoCliente').value;
    $('#fCronoCliente').innerHTML = '<option value="">Todos los clientes</option>' + Object.keys(clis).sort(function (a, b) { return String(clis[a]).localeCompare(String(clis[b])); })
      .map(function (k) { return '<option value="' + esc(k) + '">' + esc(clis[k]) + '</option>'; }).join('');
    if (prev && clis[prev]) $('#fCronoCliente').value = prev;
    if (idCli !== undefined) $('#fCronoCliente').value = clis[idCli] ? idCli : '';
    var gestor = esGestorCrono();
    $('#fCronoArea').style.display = gestor ? '' : 'none';
    $('#fCronoMiembro').style.display = gestor ? '' : 'none';
    if (gestor) {
      var areas = {}; P.forEach(function (p) { (p.Asignados || []).forEach(function (u) { areas[u.Area || ''] = true; }); });
      var prevA = $('#fCronoArea').value;
      $('#fCronoArea').innerHTML = '<option value="">Todas las áreas</option>' + Object.keys(areas).sort(function (a, b) { return areaEtq(a).localeCompare(areaEtq(b)); })
        .map(function (k) { return '<option value="' + esc(k) + '">' + esc(areaEtq(k)) + '</option>'; }).join('');
      if (prevA && areas[prevA] !== undefined) $('#fCronoArea').value = prevA;
      llenarMiembrosCrono();
    }
    pintarCronogramaCompleto();
    abrir('ovCronograma');
  }
  // Integrantes del filtro (según el área elegida).
  function llenarMiembrosCrono() {
    var area = $('#fCronoArea').value, prev = $('#fCronoMiembro').value, mm = {};
    (DATA.programaciones || []).forEach(function (p) { (p.Asignados || []).forEach(function (u) { if (!area || (u.Area || '') === area) mm[u.ID] = u; }); });
    var ids = Object.keys(mm).sort(function (a, b) { return String(mm[a].Nombre).localeCompare(String(mm[b].Nombre)); });
    $('#fCronoMiembro').innerHTML = '<option value="">' + (area ? 'Todos los integrantes del área' : 'Todos los integrantes') + '</option>' +
      ids.map(function (k) { return '<option value="' + esc(k) + '">' + esc(mm[k].Nombre) + (mm[k].Cargo ? ' · ' + esc(mm[k].Cargo) : '') + '</option>'; }).join('');
    if (prev && mm[prev]) $('#fCronoMiembro').value = prev;
  }
  function pintarCronogramaCompleto() {
    var cont = $('#cronoCompleto'); if (!cont) return;
    var f = $('#fCronoCliente').value, real = $('#fCronoReal').checked;
    var gestor = esGestorCrono();
    var fa = gestor ? $('#fCronoArea').value : '', fm = gestor ? $('#fCronoMiembro').value : '';
    var arr = (DATA.programaciones || []).filter(function (p) {
      if (fa && !(p.Asignados || []).some(function (u) { return (u.Area || '') === fa; })) return false;
      if (fm && !(p.Asignados || []).some(function (u) { return String(u.ID) === fm; })) return false;
      return (!f || String(p.ID_Cliente) === f) && (real || p.Estado !== 'Realizada');
    })
      .slice().sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    if (!arr.length) { cont.innerHTML = '<div class="prog-vacio"><i class="fa-regular fa-calendar"></i><span>No hay programaciones para mostrar.</span></div>'; return; }
    var MESES_L = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    var html = '', mes = '';
    arr.forEach(function (p) {
      var dt = _fechaDe(p.Fecha), m = dt ? dt.getFullYear() + '-' + dt.getMonth() : '';
      if (m !== mes) { if (mes) html += '</div>'; mes = m; html += '<div class="crono-mes"><h4>' + (dt ? MESES_L[dt.getMonth()] + ' ' + dt.getFullYear() : 'Sin fecha') + '</h4>'; }
      html += htmlProgFila(p, false, true);
    });
    cont.innerHTML = html + '</div>';
    $all('[data-progver]', cont).forEach(function (b) {
      b.onclick = function (e) { if (e.target.closest('.reu-btn')) return; abrirProgDetalle(b.getAttribute('data-progver')); };
      b.onkeydown = function (e) { if (e.key === 'Enter' && !e.target.closest('.reu-btn')) abrirProgDetalle(b.getAttribute('data-progver')); };
    });
  }

  // -- Tarea (crear) --
  function renderCoordChecks(contId, coords, marcados) {
    var c = $('#' + contId);
    if (!coords.length) { c.innerHTML = '<span class="muted" style="font-size:.85rem">No hay otros coordinadores disponibles.</span>'; return; }
    c.innerHTML = coords.map(function (co) {
      var on = marcados.indexOf(String(co.ID)) !== -1 ? ' checked' : '';
      return '<label class="chk"><input type="checkbox" value="' + esc(co.ID) + '"' + on + ' /> <span>' + esc(co.Nombre) + '</span></label>';
    }).join('');
  }
  function leerCoordChecks(contId) {
    var out = [];
    $all('#' + contId + ' input[type=checkbox]:checked').forEach(function (i) { out.push(i.value); });
    return out;
  }
  function coordsCompartibles(excluirId) {
    return (DATA.coordinadores || []).filter(function (c) { return String(c.ID) !== String(excluirId); });
  }

  // Clientes para crear producciones: los del panel (coordinador/administrador) o, para el integrante con permiso,
  // solo los clientes que tiene asignados.
  function clientesParaTarea() { return DATA.clientes || DATA.clientesProd || []; }
  function creaComoIntegrante() { return !!PERFIL && PERFIL.rol === 'Diseñador' && !!PERFIL.puedeCrearProd; }
  // Cómo se comporta "Nueva tarea / post" según quién la crea:
  //  'jefe'       Jefe de Área (o su Asistente): elige cliente → responsable de su área asignado al cliente, o «Todos».
  //  'integrante' integrante con permiso de crear producciones: él mismo es el responsable (no ve el selector).
  //  'general'    administradores y coordinadores sin área: como siempre.
  function modoTarea() {
    if (creaComoIntegrante()) return 'integrante';
    var d = PERFIL && PERFIL.rol === 'Coordinador' && !PERFIL.sinArea ? areaDefUI(PERFIL.area) : null;
    return d && d.tipo === 'prod' ? 'jefe' : 'general';
  }
  function areaPropiaTarea() { return modoTarea() === 'general' ? '' : String(PERFIL.area || ''); }
  // Compartir vista con: las áreas de producción (excepto la propia) y los coordinadores sin área asignados al cliente.
  // Compartir con un área = su Jefe (y Asistente) + los integrantes de esa área asignados al cliente.
  function renderCompartirProd(idCli, marcados) {
    var op = DATA.compartirProd || {}, mia = areaPropiaTarea(), m = marcados || [];
    var areas = (op.areas || []).filter(function (a) { return a.k !== mia; });
    var coords = (op.coordsSinArea || []).filter(function (c) {
      return String(c.ID) !== String(PERFIL.id) && !!idCli && (c.Clientes || []).indexOf(String(idCli)) !== -1;
    });
    function chk(val, html) {
      var on = m.indexOf(String(val)) !== -1 ? ' checked' : '';
      return '<label class="chk"><input type="checkbox" value="' + esc(val) + '"' + on + ' /> <span>' + html + '</span></label>';
    }
    var h = '';
    if (areas.length) h += '<div class="chk-cap">Áreas</div>' + areas.map(function (a) {
      var d = areaDefUI(a.k) || {};
      return chk('area:' + a.k, '<i class="fa-solid ' + esc(d.icono || 'fa-layer-group') + '"></i> ' + esc(a.etiqueta) + (a.Jefe ? ' <small class="muted">· Jefe: ' + esc(a.Jefe) + '</small>' : ''));
    }).join('');
    h += '<div class="chk-cap">Coordinadores sin área</div>' + (coords.length
      ? coords.map(function (c) { return chk(c.ID, '<i class="fa-solid fa-user-tie"></i> ' + esc(c.Nombre)); }).join('')
      : '<span class="muted chk-vacio">' + (idCli ? 'Ningún coordinador sin área está asignado a este cliente.' : 'Elige el cliente para ver a los coordinadores sin área asignados.') + '</span>');
    $('#fTareaCompartir').innerHTML = h;
  }
  function leerCompartirProd() {
    var out = { areas: [], coords: [] };
    leerCoordChecks('fTareaCompartir').forEach(function (v) { if (v.indexOf('area:') === 0) out.areas.push(v.slice(5)); else out.coords.push(v); });
    return out;
  }
  // Diseñadores asignados a un cliente (según la hoja de Asignaciones). El Jefe de Área solo ve a los de su área.
  function disenadoresDeCliente(clienteId) {
    if (!clienteId) return [];
    var ids = {}, area = modoTarea() === 'jefe' ? String(PERFIL.area || '') : '';
    (DATA.asignaciones || []).forEach(function (a) {
      if (String(a.ID_Cliente) === String(clienteId)) ids[String(a.ID_Disenador)] = true;
    });
    return (DATA.disenadores || []).filter(function (d) { return ids[String(d.ID)] && (!area || String(d.Area || '') === area); });
  }
  // «Todos»: la producción no tiene un responsable único; la ven todos los integrantes del área asignados al cliente.
  function tareaTodosCambio() {
    var on = $('#fTareaTodos').checked, sel = $('#fTareaDisenador');
    sel.classList.remove('inv');
    if (on) sel.value = '';
    // El primer elemento ("Elige un integrante…") pasa a indicar que es para todo el equipo.
    if (sel.options[0] && !sel.options[0].value) sel.options[0].textContent = on ? 'Todo el equipo asignado' : 'Elige un integrante…';
    sel.disabled = on || !disenadoresDeCliente($('#fTareaCliente').value).length;
  }
  // Rellena el selector de responsables con los asignados al cliente elegido.
  // Si el cliente no tiene responsables, se avisa claramente y se ofrece asignarle uno ahí mismo.
  function llenarDisenadoresTarea() {
    var idCli = $('#fTareaCliente').value, modo = modoTarea();
    $('#fTareaCliente').classList.remove('inv');
    // La lista para compartir depende del cliente elegido (se conservan los que sigan disponibles).
    renderCompartirProd(idCli, leerCoordChecks('fTareaCompartir'));
    var aviso = $('#tareaSinResp');
    $('#fTareaTodos').checked = false;
    if (modo === 'integrante') { aviso.style.display = 'none'; return; }   // el responsable es él
    var dis = disenadoresDeCliente(idCli);
    var sel = $('#fTareaDisenador');
    sel.classList.remove('inv');
    $('#tareaTodosWrap').style.display = (modo === 'jefe' && dis.length > 1) ? '' : 'none';
    if (modo === 'jefe' && !idCli) {
      sel.innerHTML = '<option value="">Elige primero el cliente</option>'; sel.disabled = true;
      aviso.style.display = 'none'; return;
    }
    sel.innerHTML = dis.length
      ? (modo === 'jefe' && dis.length > 1 ? '<option value="">Elige un integrante…</option>' : '') + dis.map(opt('ID', 'Nombre')).join('')
      : '<option value="">— Sin responsables asignados —</option>';
    sel.disabled = !dis.length;
    aviso.style.display = (idCli && !dis.length) ? '' : 'none';
    if (idCli && !dis.length) {
      var equipo = (DATA.disenadores || []).filter(function (d) {
        return String(d.Estado || 'Activo') !== 'Inactivo' && (modo !== 'jefe' || String(d.Area || '') === String(PERFIL.area || ''));
      });
      // Asignar ahí mismo: solo quien puede asignar clientes (administradores, Jefe o Asistente del área).
      var asignaAqui = puedeAsignarUI();
      $('#tareaSinRespTxt').innerHTML = asignaAqui
        ? '<b>Este cliente no tiene responsables asignados' + (modo === 'jefe' ? ' de tu área' : '') + '.</b> Asígnale un integrante de tu equipo para poder crear la producción.'
        : '<b>Este cliente no tiene responsables asignados.</b> Pide al Jefe del área (o a un administrador) que se lo asigne a un integrante.';
      if (!asignaAqui) { $('#tareaAsigRapida').style.display = 'none'; return; }
      $('#tareaAsigRapida').style.display = equipo.length ? '' : 'none';
      $('#fTareaAsigMiembro').innerHTML = equipo.map(function (d) {
        return '<option value="' + esc(d.ID) + '">' + esc(d.Nombre) + (d.Cargo ? ' · ' + esc(d.Cargo) : '') + '</option>';
      }).join('');
      if (!equipo.length) aviso.querySelector('.tarea-sinresp-msg span').innerHTML = '<b>Este cliente no tiene responsables asignados</b> y aún no hay integrantes en tu equipo para asignarle.';
    }
  }
  // Asigna el cliente al integrante elegido y lo deja como responsable de la producción.
  function asignarRapidoTarea() {
    var idCli = $('#fTareaCliente').value, idDis = $('#fTareaAsigMiembro').value;
    if (!idCli || !idDis) return;
    bloquear('#btnTareaAsignar', gr('asignarCliente', SESSION, idDis, idCli)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      (DATA.asignaciones = DATA.asignaciones || []).push({ ID: 'tmp', ID_Cliente: idCli, ID_Disenador: idDis });
      etiquetarClientesTarea();
      llenarDisenadoresTarea();
      $('#fTareaDisenador').value = idDis;
      refrescarPanel(false);
    }).catch(errToast);
  }
  // Marca en el selector los clientes que aún no tienen responsables.
  function etiquetarClientesTarea() {
    $all('#fTareaCliente option').forEach(function (o) {
      if (!o.value) return;
      var c = clientesParaTarea().filter(function (x) { return String(x.ID) === o.value; })[0] || {};
      o.textContent = (c.Nombre_Empresa || o.textContent) + (disenadoresDeCliente(o.value).length ? '' : '  (sin responsables)');
    });
  }

  function abrirTarea() {
    var modo = modoTarea();
    var clientes = clientesParaTarea().filter(function (c) { return c.Estado !== 'Inactivo'; });
    var cli = clientes.map(opt('ID', 'Nombre_Empresa'));
    $('#fTareaCliente').innerHTML = !clientes.length
      ? '<option value="">' + (modo === 'integrante' ? 'No tienes clientes asignados' : '(sin clientes)') + '</option>'
      : (modo === 'general' ? '' : '<option value="">Selecciona el cliente…</option>') + cli.join('');
    $('#fTareaCliente').classList.remove('inv'); $('#fTareaTitulo').classList.remove('inv'); $('#fTareaFecha').classList.remove('inv');
    if (modo !== 'integrante') etiquetarClientesTarea();
    if (modo === 'general') {
      // Se preselecciona el primer cliente que ya tiene responsables.
      var conResp = clientes.filter(function (c) { return disenadoresDeCliente(c.ID).length; })[0];
      if (conResp) $('#fTareaCliente').value = conResp.ID;
    }
    // El integrante con permiso es el responsable: no ve el selector.
    $('#tareaRespWrap').style.display = modo === 'integrante' ? 'none' : '';
    $('#tareaYoResp').style.display = modo === 'integrante' ? '' : 'none';
    $('#fTareaCompartir').innerHTML = '';
    llenarDisenadoresTarea();
    $('#tareaCompNota').innerHTML = '<i class="fa-solid fa-circle-info"></i> Al compartir con un área la verán su Jefe y los integrantes de esa área asignados al cliente.' +
      (modo === 'integrante' ? ' Solo aparecen tus clientes asignados.' : '');
    $('#fTareaTitulo').value = ''; $('#fTareaDesc').value = ''; $('#fTareaFecha').value = '';
    abrir('ovTarea');
  }
  function guardarTarea() {
    var modo = modoTarea(), comp = leerCompartirProd();
    var todos = modo === 'jefe' && $('#fTareaTodos').checked;
    var data = {
      Titulo: $('#fTareaTitulo').value.trim(),
      ID_Cliente: $('#fTareaCliente').value,
      ID_Disenador: modo === 'integrante' ? String(PERFIL.id) : (todos ? '' : $('#fTareaDisenador').value),
      Todos: todos,
      Fecha_Limite: $('#fTareaFecha').value,
      Descripcion: $('#fTareaDesc').value.trim(),
      Coords_Compartidos: comp.coords,
      Areas_Compartidas: comp.areas
    };
    // Validación previa con el campo exacto que falta.
    var CAMPO = { titulo: '#fTareaTitulo', cliente: '#fTareaCliente', responsable: '#fTareaDisenador', fecha: '#fTareaFecha' };
    function falta(campo, msg) {
      toast(msg, 'warn');
      if (campo === 'responsable' && $('#fTareaDisenador').disabled) { var b = $('#fTareaAsigMiembro'); if (b) try { b.focus(); } catch (e) {} }
      else marcarInvalido(CAMPO[campo]);
    }
    if (!data.Titulo) { falta('titulo', 'Escribe el título de la producción.'); return; }
    if (!data.ID_Cliente) { falta('cliente', 'Selecciona el cliente.'); return; }
    if (!data.ID_Disenador && !todos) {
      if (modo === 'jefe' && disenadoresDeCliente(data.ID_Cliente).length) falta('responsable', 'Elige el responsable o marca «Todos».');
      else falta('responsable', 'Este cliente no tiene un responsable asignado. Asígnale un integrante en el aviso de abajo.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.Fecha_Limite)) { falta('fecha', 'Indica la fecha límite.'); return; }
    bloquear('#btnGuardarTarea', gr('crearTarea', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { cerrar('ovTarea'); refrescarPanel(false); }
      else if (r.campo && CAMPO[r.campo] && !(r.campo === 'responsable' && $('#fTareaDisenador').disabled)) marcarInvalido(CAMPO[r.campo]);
    }).catch(errToast);
  }

  /* ---------- Producciones por aprobación ----------
   * Coordinador sin área: crea la producción (link del material, fecha propuesta) y elige al Jefe de Área.
   * Jefe de Área (o administrador): la aprueba fijando la fecha límite y el responsable; luego la edita y cambia su estado.
   * Modos de la ventana: 'crear' · 'editar' (creador, antes de aprobar) · 'aprobar' · 'editarJefe' (ya aprobada). */
  var EST_POR_APROBAR = 'Por Aprobar';
  var TA = { modo: '', id: '', t: null, seq: 0 };
  function esCoordSinArea() { return !!PERFIL && PERFIL.rol === 'Coordinador' && !!PERFIL.sinArea; }
  function areasProdUI() { return AREAS_UI.filter(function (a) { return a.tipo === 'prod'; }); }
  function tareaPorId(id) { return (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === String(id); })[0] || null; }
  function etiquetaArea(k) { var d = areaDefUI(k); return d ? d.etiqueta : String(k || ''); }
  function porAprobarDelJefe() {
    return (DATA.tareas || []).filter(function (t) { return t.Estado_Tarea === EST_POR_APROBAR && t._puedeAprobar; });
  }
  function taVer(campo, on) { var el = $('#ovTareaAprob [data-ta="' + campo + '"]'); if (el) el.style.display = on ? '' : 'none'; }
  function taAreaJefeSel() {
    if (TA.modo === 'crear' || TA.modo === 'editar') {
      var j = aprobadoresUI($('#fTaCliente').value).filter(function (x) { return String(x.ID) === $('#fTaJefe').value; })[0];
      return j ? j.Area : '';
    }
    return TA.t ? TA.t.AreaJefe : '';
  }
  // A quién se envía la consulta: Jefes de Área + integrantes con permiso de crear producciones asignados a ese cliente.
  function aprobadoresUI(idCli) {
    var out = (DATA.jefesArea || []).map(function (j) { return Object.assign({ Tipo: 'jefe' }, j); });
    (DATA.aprobadoresMiembros || []).forEach(function (m) {
      if (idCli && (m.Clientes || []).indexOf(String(idCli)) !== -1 && !out.some(function (x) { return String(x.ID) === String(m.ID); })) out.push(m);
    });
    return out;
  }
  function taPintarAprobadores(actual) {
    var idCli = $('#fTaCliente').value, lista = aprobadoresUI(idCli);
    var jefes = lista.filter(function (x) { return x.Tipo === 'jefe'; }), miembros = lista.filter(function (x) { return x.Tipo !== 'jefe'; });
    var prev = actual != null ? String(actual) : $('#fTaJefe').value;
    $('#fTaJefe').innerHTML = '<option value="">' + (lista.length ? 'Elige quién la aprueba…' : 'No hay aprobadores disponibles') + '</option>' +
      (jefes.length ? '<optgroup label="Jefes de Área">' + jefes.map(function (j) { return '<option value="' + esc(j.ID) + '">' + esc(j.Nombre + ' · Jefe de ' + j.AreaEtiqueta) + '</option>'; }).join('') + '</optgroup>' : '') +
      (miembros.length ? '<optgroup label="Integrantes asignados al cliente">' + miembros.map(function (m) { return '<option value="' + esc(m.ID) + '">' + esc(m.Nombre + (m.Cargo ? ' · ' + m.Cargo : '') + ' · ' + m.AreaEtiqueta) + '</option>'; }).join('') + '</optgroup>' : '');
    if (prev && lista.some(function (x) { return String(x.ID) === prev; })) $('#fTaJefe').value = prev;
    else if (!prev && lista.length === 1) $('#fTaJefe').value = String(lista[0].ID);
    $('#taJefeNota').innerHTML = !idCli ? '<i class="fa-solid fa-circle-info"></i><span>Elige el cliente para ver también a los integrantes que lo atienden.</span>'
      : miembros.length ? '<i class="fa-solid fa-circle-info"></i><span>Puedes enviarla a un Jefe de Área o a un integrante con permiso de crear producciones asignado a este cliente.</span>'
      : '<i class="fa-solid fa-circle-info"></i><span>Ningún integrante con permiso de crear producciones atiende a este cliente: envíala a un Jefe de Área.</span>';
  }
  function taPintarAreas(marcadas) {
    var aj = taAreaJefeSel();
    var lista = areasProdUI().filter(function (a) { return a.k !== aj; });
    $('#fTaAreas').innerHTML = lista.map(function (a) {
      var on = (marcadas || []).indexOf(a.k) !== -1 ? ' checked' : '';
      return '<label class="chk"><input type="checkbox" value="' + esc(a.k) + '"' + on + ' /> <span><i class="fa-solid ' + esc(a.icono) + '"></i> ' + esc(a.etiqueta) + '</span></label>';
    }).join('') || '<span class="muted" style="font-size:.85rem">No hay otras áreas de producción.</span>';
  }
  function taLeerAreas() { return leerCoordChecks('fTaAreas'); }
  function taLimpiarInvalidos() { $all('#ovTareaAprob .inv').forEach(function (x) { x.classList.remove('inv'); }); }

  function abrirTareaAprob(modo, id) {
    var t = id ? tareaPorId(id) : null;
    if (id && !t) { toast('La producción ya no está disponible.', 'warn'); return; }
    TA = { modo: modo, id: id || '', t: t, seq: TA.seq + 1 };
    taLimpiarInvalidos();
    var deCreador = modo === 'crear' || modo === 'editar';
    var esJefeModo = modo === 'aprobar' || modo === 'editarJefe';
    var titulos = { crear: 'Nueva producción para aprobación', editar: 'Editar propuesta de producción', aprobar: 'Aprobar producción', editarJefe: 'Editar producción' };
    var botones = {
      crear: '<i class="fa-solid fa-paper-plane"></i> Enviar a aprobación', editar: '<i class="fa-solid fa-floppy-disk"></i> Guardar cambios',
      aprobar: '<i class="fa-solid fa-circle-check"></i> Aprobar producción', editarJefe: '<i class="fa-solid fa-floppy-disk"></i> Guardar cambios'
    };
    $('#tlTareaAprob').innerHTML = '<i class="fa-solid ' + (modo === 'aprobar' ? 'fa-stamp' : 'fa-clapperboard') + '"></i> ' + esc(titulos[modo]);
    $('#btnTaGuardar').innerHTML = botones[modo];
    $('#btnTaGuardar').disabled = false;
    // Cliente: activo; solo se elige/cambia antes de aprobar. El coordinador sin área solo ve los clientes que tiene asignados.
    var misCli = (deCreador && esCoordSinArea() && DATA.misClientesAsig) ? DATA.misClientesAsig.map(String) : null;
    var clientes = (DATA.clientes || []).filter(function (c) {
      if (t && String(c.ID) === String(t.ID_Cliente)) return true;
      return c.Estado !== 'Inactivo' && (!misCli || misCli.indexOf(String(c.ID)) !== -1);
    });
    $('#fTaCliente').innerHTML = '<option value="">' + (clientes.length ? 'Selecciona el cliente…' : 'No tienes clientes asignados') + '</option>' + clientes.map(opt('ID', 'Nombre_Empresa')).join('');
    var jefes = DATA.jefesArea || [];
    taVer('cliente', deCreador || (modo === 'aprobar'));
    $('#fTaCliente').disabled = modo === 'aprobar';
    taVer('jefe', deCreador);
    taVer('responsable', esJefeModo);
    taVer('estado', modo === 'editarJefe');
    $('#lbTaFecha').textContent = deCreador ? 'Fecha propuesta' : 'Fecha límite para tu equipo';
    var aviso = '';
    var sinClientes = modo === 'crear' && !!misCli && !clientes.length;
    var hayAprob = jefes.length || (DATA.aprobadoresMiembros || []).length;
    if (modo === 'crear') {
      aviso = sinClientes
        ? '<i class="fa-solid fa-triangle-exclamation"></i><span><b>No tienes clientes asignados.</b> Pide a un administrador que te asigne clientes en Clientes › Asignaciones para crear producciones.</span>'
        : hayAprob
        ? '<i class="fa-solid fa-circle-info"></i><span>La producción quedará <b>Pendiente de aprobación</b>. Quien elijas (un Jefe de Área o un integrante con permiso asignado al cliente) la revisa, confirma la fecha y la habilita para su equipo asignado al cliente.</span>'
        : '<i class="fa-solid fa-triangle-exclamation"></i><span><b>No hay a quién enviar la consulta.</b> Pide a un administrador que designe Jefes de Área o que dé permiso de crear producciones a un integrante.</span>';
    } else if (modo === 'aprobar') {
      aviso = '<i class="fa-solid fa-user-tie"></i><span>Propuesta de <b>' + esc(t.CreadorNombre) + '</b> para <b>' + esc(t.Cliente) + '</b>. Fecha propuesta: <b class="mono">' + esc(t.Fecha_Propuesta || '—') + '</b>.' +
        ' Al aprobarla pasa a <b>Pendiente</b> y la verán los integrantes de tu área asignados al cliente.</span>';
    } else if (modo === 'editarJefe') {
      aviso = '<i class="fa-solid fa-stamp"></i><span>Aprobada' + (t.AprobadaPorNombre ? ' por <b>' + esc(t.AprobadaPorNombre) + '</b>' : '') +
        (t.Fecha_Aprobacion ? ' el <span class="mono">' + esc(String(t.Fecha_Aprobacion).slice(0, 10)) + '</span>' : '') +
        '. Propuesta de ' + esc(t.CreadorNombre) + (t.Fecha_Propuesta ? ' para el <span class="mono">' + esc(t.Fecha_Propuesta) + '</span>' : '') + '.</span>';
    } else if (modo === 'editar') {
      aviso = '<i class="fa-solid fa-hourglass-half"></i><span>Pendiente de aprobación de <b>' + esc(t.JefeNombre || 'quien recibió la consulta') + '</b>. Puedes ajustarla hasta que la apruebe.</span>';
    }
    // Coordinador sin área: la aprobación es obligatoria (no hay atajo para crear directo).
    $('#taAviso').innerHTML = aviso;
    $('#taAviso').className = 'ta-aviso' + (modo === 'crear' && (!hayAprob || sinClientes) ? ' warn' : '');
    $('#btnTaGuardar').disabled = modo === 'crear' && (!hayAprob || sinClientes);
    // Valores
    $('#fTaTitulo').value = t ? t.Titulo || '' : '';
    $('#fTaDesc').value = t ? t.Descripcion || '' : '';
    $('#fTaLink').value = t ? t.Link_Material || '' : '';
    $('#fTaCliente').value = t ? String(t.ID_Cliente) : (clientes.length === 1 ? String(clientes[0].ID) : '');
    if (deCreador) taPintarAprobadores(t ? String(t.Jefe_Aprobador || '') : '');
    $('#fTaFecha').value = t ? (modo === 'aprobar' ? (t.Fecha_Propuesta || t.Fecha_Limite || '') : deCreador ? (t.Fecha_Propuesta || t.Fecha_Limite || '') : (t.Fecha_Limite || '')) : '';
    $('#taFechaNota').innerHTML = esJefeModo && t && t.Fecha_Propuesta ? '<i class="fa-regular fa-lightbulb"></i><span>Fecha propuesta por ' + esc(t.CreadorNombre) + ': <b class="mono" style="white-space:nowrap">' + esc(t.Fecha_Propuesta) + '</b></span>' : '';
    taPintarAreas(t ? (t.Areas_Compartidas || []) : []);
    if (modo === 'editarJefe') {
      var est = t.Estado_Tarea || 'Pendiente';
      // Un integrante que aprobó la consulta la gestiona con las funciones del coordinador.
      var rolEf = (PERFIL.rol === 'Diseñador' && t._esJefeAprob) ? 'Coordinador' : PERFIL.rol;
      var permitidos = estadosPermitidosUI(rolEf, est, !!PERFIL.puedeAprobar);
      if (permitidos.indexOf(est) === -1) permitidos.unshift(est);
      $('#fTaEstado').innerHTML = permitidos.map(function (e) { return '<option value="' + esc(e) + '"' + (e === est ? ' selected' : '') + '>' + esc(ESTADO_LBL[e] || e) + '</option>'; }).join('');
    }
    if (esJefeModo) taCargarResponsables();
    abrir('ovTareaAprob');
    setTimeout(function () { try { $(deCreador && !t ? '#fTaTitulo' : '#fTaFecha').focus(); } catch (e) {} }, 60);
  }
  // Responsables posibles: integrantes del área del Jefe asignados al cliente (los valida el servidor).
  function taCargarResponsables() {
    var t = TA.t, seq = TA.seq, sel = $('#fTaResp');
    var actual = t && t.ID_Disenador ? String(t.ID_Disenador) : '';
    sel.innerHTML = '<option value="">Cargando…</option>'; sel.disabled = true;
    $('#taRespNota').textContent = '';
    gr('opcionesTareaAprob', SESSION, TA.id).then(function (r) {
      if (seq !== TA.seq) return;
      sel.disabled = false;
      if (!r || !r.ok) { sel.innerHTML = '<option value="">—</option>'; return; }
      var l = r.responsables || [];
      sel.innerHTML = '<option value="">' + (l.length ? 'Sin responsable por ahora' : 'Nadie del área tiene asignado este cliente') + '</option>' +
        l.map(function (u) { return '<option value="' + esc(u.ID) + '">' + esc(u.Nombre + (u.Cargo ? ' · ' + u.Cargo : '')) + '</option>'; }).join('');
      if (actual && !l.some(function (u) { return u.ID === actual; }) && t.Disenador) sel.innerHTML += '<option value="' + esc(actual) + '">' + esc(t.Disenador) + '</option>';
      sel.value = actual || (l.length === 1 && TA.modo === 'aprobar' ? l[0].ID : '');
      $('#taRespNota').innerHTML = l.length
        ? '<i class="fa-solid fa-circle-info"></i><span>El responsable registra los avances; los demás asignados al cliente la verán.</span>'
        : '<i class="fa-solid fa-triangle-exclamation"></i><span>Asigna el cliente a un integrante de tu área (Clientes › Asignaciones) para que la vea tu equipo.</span>';
    }).catch(function () { if (seq === TA.seq) { sel.disabled = false; sel.innerHTML = '<option value="">—</option>'; } });
  }
  function guardarTareaAprob() {
    taLimpiarInvalidos();
    var CAMPO = { titulo: '#fTaTitulo', cliente: '#fTaCliente', jefe: '#fTaJefe', fecha: '#fTaFecha', link: '#fTaLink', responsable: '#fTaResp', estado: '#fTaEstado' };
    function falta(c, msg) { toast(msg, 'warn'); marcarInvalido(CAMPO[c]); }
    var modo = TA.modo, titulo = $('#fTaTitulo').value.trim(), fecha = $('#fTaFecha').value, link = $('#fTaLink').value.trim();
    if (!titulo) return falta('titulo', 'Escribe el título de la producción.');
    if ((modo === 'crear' || modo === 'editar') && !$('#fTaCliente').value) return falta('cliente', 'Selecciona el cliente.');
    if ((modo === 'crear' || modo === 'editar') && !$('#fTaJefe').value) return falta('jefe', 'Elige a quién enviar la consulta (un Jefe de Área o un integrante asignado al cliente).');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return falta('fecha', modo === 'crear' || modo === 'editar' ? 'Indica la fecha propuesta.' : 'Indica la fecha límite para tu equipo.');
    if (link && !/^https?:\/\/[^\s<>"']+$/i.test(link)) return falta('link', 'El link del material debe empezar con https:// y no tener espacios.');
    var data = { Titulo: titulo, Descripcion: $('#fTaDesc').value.trim(), Link_Material: link, Areas_Compartidas: taLeerAreas() };
    var p;
    if (modo === 'crear') {
      data.ID_Cliente = $('#fTaCliente').value; data.Jefe_Aprobador = $('#fTaJefe').value; data.Fecha_Propuesta = fecha;
      p = gr('crearTareaAprobacion', SESSION, data);
    } else if (modo === 'editar') {
      data.ID_Cliente = $('#fTaCliente').value; data.Jefe_Aprobador = $('#fTaJefe').value; data.Fecha_Propuesta = fecha;
      p = gr('editarTareaAprobacion', SESSION, TA.id, data);
    } else if (modo === 'aprobar') {
      data.Fecha_Limite = fecha; data.ID_Disenador = $('#fTaResp').value;
      p = gr('aprobarTarea', SESSION, TA.id, data);
    } else {
      data.Fecha_Limite = fecha; data.ID_Disenador = $('#fTaResp').disabled ? undefined : $('#fTaResp').value; data.Estado_Tarea = $('#fTaEstado').value;
      if (data.ID_Disenador === undefined) delete data.ID_Disenador;
      p = gr('editarTareaAprobacion', SESSION, TA.id, data);
    }
    bloquear('#btnTaGuardar', p).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { cerrar('ovTareaAprob'); delete HIST[String(TA.id)]; refrescarPanel(false); }
      else if (r.campo && CAMPO[r.campo]) marcarInvalido(CAMPO[r.campo]);
    }).catch(errToast);
  }
  function conectarTareaAprob() {
    if (!$('#ovTareaAprob')) return;
    $('#btnTaGuardar').addEventListener('click', guardarTareaAprob);
    $('#fTaJefe').addEventListener('change', function () { taPintarAreas(taLeerAreas()); });
    // Al cambiar el cliente cambian los integrantes que pueden recibir la consulta.
    $('#fTaCliente').addEventListener('change', function () { if (TA.modo === 'crear' || TA.modo === 'editar') { taPintarAprobadores(); taPintarAreas(taLeerAreas()); } });
  }
  // Ficha: bloque con la información de aprobación (Jefe, fecha propuesta, áreas, material).
  function infoAprobFicha(t) {
    if (!t._porAprobacion) return '';
    var por = t.Estado_Tarea === EST_POR_APROBAR;
    return '<div class="aprob-info' + (por ? ' por' : '') + '">' +
      '<span title="' + (t.AprobadorTipo === 'integrante' ? 'Integrante que aprueba' : 'Jefe de Área que aprueba') + '"><i class="fa-solid fa-stamp"></i> ' + (por ? 'Por aprobar · ' : 'Aprobada · ') + esc(t.JefeNombre || '—') +
        (t.AreaJefe ? ' <small>(' + esc(etiquetaArea(t.AreaJefe)) + ')</small>' : '') + '</span>' +
      (t.Fecha_Propuesta && (por || t.Fecha_Propuesta !== t.Fecha_Limite) ? '<span title="Fecha propuesta por el creador"><i class="fa-regular fa-lightbulb"></i> Propuesta: <span class="mono">' + esc(t.Fecha_Propuesta) + '</span></span>' : '') +
      ((t.Areas_Compartidas || []).length ? '<span title="Áreas con las que se compartió"><i class="fa-solid fa-share-nodes"></i> ' + esc(t.Areas_Compartidas.map(etiquetaArea).join(', ')) + '</span>' : '') +
      (t.Link_Material ? '<a class="aprob-mat" href="' + esc(t.Link_Material) + '" target="_blank" rel="noopener noreferrer" title="' + esc(t.Link_Material) + '"><i class="fa-solid fa-folder-open"></i> Material</a>' : '') +
    '</div>';
  }

  /* ---------- Reasignar una tarea a otro integrante del área (Jefe de Área) ---------- */
  var RS = { id: '', seq: 0, sel: '', datos: null };
  function abrirReasignar(id) {
    var t = tareaPorId(id); if (!t) return;
    RS = { id: String(id), seq: RS.seq + 1, sel: '', datos: null };
    var seq = RS.seq;
    $('#rsInfo').innerHTML = '<b>' + esc(t.Titulo) + '</b><span>' + esc(t.Cliente || '') + (t.DisenadorOriginal ? ' · asignada a la marca: ' + esc(t.DisenadorOriginal) : '') + '</span>';
    $('#rsLista').innerHTML = '<div class="tl-cargando"><div class="skeleton"></div><div class="skeleton"></div></div>';
    $('#btnRsQuitar').style.display = t._reasignada ? '' : 'none';
    $('#btnRsQuitar').innerHTML = '<i class="fa-solid fa-rotate-left"></i> Quitar reasignación' + (t.DisenadorOriginal ? ' (vuelve a ' + esc(t.DisenadorOriginal.split(' ')[0]) + ')' : '');
    $('#btnRsGuardar').disabled = true;
    abrir('ovReasignar');
    gr('opcionesReasignar', SESSION, id).then(function (r) {
      if (seq !== RS.seq) return;
      if (!r || !r.ok) { $('#rsLista').innerHTML = '<div class="empty" style="padding:18px">' + esc((r && r.msg) || 'No disponible.') + '</div>'; return; }
      RS.datos = r; RS.sel = r.actual || '';
      pintarReasignar();
    }).catch(function (e) { if (seq === RS.seq) { $('#rsLista').innerHTML = '<div class="empty" style="padding:18px">No se pudo cargar.</div>'; errToast(e); } });
  }
  function pintarReasignar() {
    var r = RS.datos, orig = r.original ? r.original.ID : '';
    $('#rsArea').textContent = r.areaEtiqueta;
    var lista = r.miembros.filter(function (m) { return m.ID !== orig; });
    $('#rsLista').innerHTML = lista.length ? lista.map(function (m) {
      var on = RS.sel === m.ID;
      return '<button type="button" class="rs-op' + (on ? ' on' : '') + '" data-rsop="' + esc(m.ID) + '" role="radio" aria-checked="' + on + '">' +
        miniAv(m.Foto, m.Nombre) +
        '<span class="rs-op-b"><b>' + esc(m.Nombre) + '</b><span>' + esc(m.Cargo || 'Integrante') + '</span></span>' +
        (r.actual === m.ID ? '<span class="badge b-info">Actual</span>' : '') +
        (m.AsignadoMarca ? '<span class="badge b-ok" title="Tiene asignada esta marca">Marca asignada</span>' : '') +
        '<i class="fa-solid ' + (on ? 'fa-circle-dot' : 'fa-circle') + ' rs-radio"></i></button>';
    }).join('') : '<div class="empty" style="padding:18px">No hay otros integrantes activos en el área.</div>';
    $('#btnRsGuardar').disabled = !RS.sel || RS.sel === r.actual;
  }
  function guardarReasignar(quitar) {
    var btn = quitar ? '#btnRsQuitar' : '#btnRsGuardar';
    var id = RS.id;
    bloquear(btn, gr('reasignarTarea', SESSION, id, quitar ? '' : RS.sel)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      cerrar('ovReasignar'); delete HIST[id]; refrescarPanel(false);
      if (detalleAbierto === id && $('#ovDetalle').classList.contains('show')) refrescarDetalleYa(id);
    }).catch(errToast);
  }
  function conectarReasignar() {
    if (!$('#ovReasignar')) return;
    $('#rsLista').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rsop]'); if (!b || !RS.datos) return;
      RS.sel = b.getAttribute('data-rsop'); pintarReasignar();
      var f = $('#rsLista [data-rsop="' + RS.sel + '"]'); if (f) try { f.focus(); } catch (er) {}
    });
    $('#btnRsGuardar').addEventListener('click', function () { guardarReasignar(false); });
    $('#btnRsQuitar').addEventListener('click', function () { guardarReasignar(true); });
  }

  /* ======================= FILTROS AVANZADOS Y ARCHIVO PERSONAL =======================
   * Panel "Filtros" en Producciones, Solicitudes, Mis actividades y Actividades grupales (fecha, marcas, áreas,
   * remitente, coordinador, responsable, administrador). El chip "Archivadas" muestra lo que cada usuario archivó.
   * Los filtros se recuerdan en esta pestaña; el archivo se guarda en el servidor (es personal). */
  var FAV_KEY = 'estudio.fav';
  var FAV_DEF = { desde: '', hasta: '', campo: '', cliente: '', remitente: '', coord: '', resp: '', admin: '', area: '', arch: false };
  var FAV = {};
  try { FAV = JSON.parse(sessionStorage.getItem(FAV_KEY) || '{}') || {}; } catch (e) { FAV = {}; }
  ['posts', 'sol', 'miact', 'grup'].forEach(function (k) { FAV[k] = Object.assign({}, FAV_DEF, FAV[k] || {}); });
  function guardarFav() { try { sessionStorage.setItem(FAV_KEY, JSON.stringify(FAV)); } catch (e) {} }
  var FAV_VISTA = { posts: '#vistaPosts', sol: '#vistaSolicitudes', miact: '#vistaMisActividades', grup: '#vistaGrupales' };
  var FAV_ARCH = { sol: 'sol', miact: 'int', grup: 'grup' };             // módulo → tipo de archivo
  var FAV_PINTAR = { posts: function () { pintarPosts(); }, sol: function () { pintarSolicitudes(); }, miact: function () { pintarMisActividades(); }, grup: function () { pintarGrupales(); } };
  var FAV_FECHA = {
    posts: { campos: [['limite', 'Fecha límite']] },
    sol: { campos: [['creacion', 'Fecha de envío']] },
    miact: { campos: [['limite', 'Fecha límite'], ['creacion', 'Fecha de creación']] },
    grup: { campos: [['creacion', 'Fecha de creación'], ['limite', 'Fecha límite']] }
  };
  function _dia(v) { return String(v || '').slice(0, 10); }
  function fechaFav(mod, x) {
    var campo = FAV[mod].campo || FAV_FECHA[mod].campos[0][0];
    if (mod === 'posts') return _dia(x.Fecha_Limite);
    if (mod === 'sol') return _dia(x.Fecha_Creacion);
    return campo === 'creacion' ? _dia(x.Fecha_Creacion) : _dia(x.Fecha_Limite);
  }
  function esAdminRolNombre(r) { return r === 'Administrador' || r === 'SuperAdmin'; }
  /** ¿El elemento pasa los filtros avanzados (y el de archivadas) de su módulo? */
  function pasaFav(mod, x) {
    var f = FAV[mod];
    if (FAV_ARCH[mod]) {
      var arch = estaArchivado(FAV_ARCH[mod], x);
      if (arch !== !!f.arch) return false;
    }
    if (f.desde || f.hasta) {
      var d = fechaFav(mod, x);
      if (!d) return false;
      if (f.desde && d < f.desde) return false;
      if (f.hasta && d > f.hasta) return false;
    }
    if (f.cliente && String(x.ID_Cliente || '') !== f.cliente) return false;
    if (mod === 'posts' && f.area && (x.AreasCompartidasTodas || []).indexOf(f.area) === -1) return false;
    if (mod === 'sol') {
      if (f.remitente && String(x.De_ID) !== f.remitente) return false;
      if (f.coord && !(x.Coords || []).some(function (c) { return String(c.ID) === f.coord; })) return false;
    }
    if (mod === 'miact') {
      if (f.resp && String(x.Responsable_ID) !== f.resp) return false;
      if (f.admin) {
        if (!esAdminRolNombre(x.CreadorRol)) return false;
        if (f.admin !== '*' && String(x.Creado_Por) !== f.admin) return false;
      }
    }
    return true;
  }
  function nFavActivos(mod) {
    var f = FAV[mod], n = 0;
    if (f.desde || f.hasta) n++;
    ['cliente', 'remitente', 'coord', 'resp', 'admin', 'area'].forEach(function (k) { if (f[k]) n++; });
    return n;
  }
  // ---- Archivo personal ----
  // Solo se archivan elementos cerrados; si se reabren, vuelven solos a la vista principal.
  var ARCH_ESTADO = { sol: 'Atendido', int: 'Finalizado', grup: 'Finalizada' };
  function idArch(tipo, x) { return String(tipo === 'sol' ? x.ID_Solicitud : x.ID); }
  function archivable(tipo, x) { return !!x && String(x.Estado || '') === ARCH_ESTADO[tipo]; }
  function esArchivado(tipo, id) { return ((DATA.archivados || {})[tipo] || []).indexOf(String(id)) !== -1; }
  function estaArchivado(tipo, x) { return archivable(tipo, x) && esArchivado(tipo, idArch(tipo, x)); }
  function botonArchivo(tipo, x) {
    var id = idArch(tipo, x), a = estaArchivado(tipo, x);
    if (!a && !archivable(tipo, x)) return '';                    // abiertas / sin contestar: no se archivan
    return '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-archivo="' + tipo + '" data-archid="' + esc(id) + '" title="' + (a ? 'Restaurar (quitar de Archivadas)' : 'Archivar') + '" aria-label="' + (a ? 'Restaurar' : 'Archivar') + '">' +
      '<i class="fa-solid ' + (a ? 'fa-box-open' : 'fa-box-archive') + '"></i></button>';
  }
  function alternarArchivo(tipo, id) {
    DATA.archivados = DATA.archivados || { sol: [], int: [], grup: [] };
    var lista = DATA.archivados[tipo] = (DATA.archivados[tipo] || []).slice();
    var archivar = lista.indexOf(String(id)) === -1;
    var el = ({ sol: DATA.solicitudes, int: DATA.misActividades, grup: DATA.grupales }[tipo] || []).filter(function (x) { return idArch(tipo, x) === String(id); })[0];
    if (archivar && !archivable(tipo, el)) { toast(tipo === 'sol' ? 'Solo se archivan solicitudes contestadas.' : 'Solo se archivan actividades finalizadas.', 'warn'); DATA.archivados[tipo] = lista; return; }
    if (archivar) lista.push(String(id)); else lista.splice(lista.indexOf(String(id)), 1);
    var mod = { sol: 'sol', int: 'miact', grup: 'grup' }[tipo];
    FAV_PINTAR[mod](); pintarChipArch(mod);                       // al instante
    gr('archivarElemento', SESSION, tipo, id, archivar).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) {                                                  // se revierte
        var l = DATA.archivados[tipo]; var i = l.indexOf(String(id));
        if (archivar && i !== -1) l.splice(i, 1); else if (!archivar && i === -1) l.push(String(id));
        FAV_PINTAR[mod](); pintarChipArch(mod);
      } else guardarPanelLocal();
    }).catch(errToast);
  }
  function enlazarArchivo(cont) {
    $all('[data-archivo]', cont).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); alternarArchivo(b.getAttribute('data-archivo'), b.getAttribute('data-archid')); };
    });
  }
  function pintarChipArch(mod) {
    var chip = $(FAV_VISTA[mod] + ' [data-farch]'); if (!chip) return;
    var tipo = FAV_ARCH[mod], lista = { sol: DATA.solicitudes, int: DATA.misActividades, grup: DATA.grupales }[tipo] || [];
    var n = lista.filter(function (x) { return estaArchivado(tipo, x); }).length;
    chip.classList.toggle('on', !!FAV[mod].arch);
    chip.setAttribute('aria-pressed', FAV[mod].arch ? 'true' : 'false');
    chip.innerHTML = '<i class="fa-solid fa-box-archive"></i> Archivadas<span class="chip-n">' + n + '</span>';
  }
  // ---- Panel de filtros ----
  function montarFiltrosAv() {
    Object.keys(FAV_VISTA).forEach(function (mod) {
      var bar = $(FAV_VISTA[mod] + ' .filterbar'); if (!bar || bar.querySelector('.fav-btn')) return;
      var vs = bar.querySelector('.vista-sel');
      if (FAV_ARCH[mod]) {
        var ch = document.createElement('button');
        ch.type = 'button'; ch.className = 'chip chip-arch'; ch.setAttribute('data-farch', mod);
        bar.insertBefore(ch, vs);
        ch.addEventListener('click', function () { FAV[mod].arch = !FAV[mod].arch; guardarFav(); pintarChipArch(mod); FAV_PINTAR[mod](); });
        pintarChipArch(mod);
      }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip fav-btn'; b.setAttribute('data-favbtn', mod); b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-controls', 'favPanel_' + mod);
      bar.insertBefore(b, vs);
      var panel = document.createElement('div');
      panel.className = 'fav-panel'; panel.id = 'favPanel_' + mod; panel.hidden = true;
      bar.parentNode.insertBefore(panel, bar.nextSibling);
      b.addEventListener('click', function () {
        panel.hidden = !panel.hidden; b.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
        b.classList.toggle('abierto', !panel.hidden);
        if (!panel.hidden) pintarPanelFav(mod, true);
      });
      panel.addEventListener('change', function (e) {
        var k = e.target.getAttribute('data-fav'); if (!k) return;
        FAV[mod][k] = e.target.value;
        if (k === 'desde' && FAV[mod].hasta && FAV[mod].desde > FAV[mod].hasta) { FAV[mod].hasta = FAV[mod].desde; var h = panel.querySelector('[data-fav="hasta"]'); if (h) h.value = FAV[mod].hasta; }
        if (k === 'hasta' && FAV[mod].desde && FAV[mod].hasta < FAV[mod].desde) { FAV[mod].desde = FAV[mod].hasta; var dd = panel.querySelector('[data-fav="desde"]'); if (dd) dd.value = FAV[mod].desde; }
        guardarFav(); pintarBotonFav(mod); FAV_PINTAR[mod]();
      });
      panel.addEventListener('click', function (e) {
        var rap = e.target.closest('[data-favrap]');
        if (rap) { aplicarRangoRapido(mod, rap.getAttribute('data-favrap')); return; }
        if (e.target.closest('[data-favlimpiar]')) {
          var arch = FAV[mod].arch; FAV[mod] = Object.assign({}, FAV_DEF, { arch: arch });
          guardarFav(); pintarPanelFav(mod, true); pintarBotonFav(mod); FAV_PINTAR[mod]();
        }
      });
      pintarBotonFav(mod);
    });
  }
  function _iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function aplicarRangoRapido(mod, r) {
    var hoy = new Date(), d1 = new Date(hoy), d2 = new Date(hoy);
    if (r === 'semana') { var dw = (hoy.getDay() + 6) % 7; d1.setDate(hoy.getDate() - dw); d2.setDate(d1.getDate() + 6); }
    else if (r === 'mes') { d1 = new Date(hoy.getFullYear(), hoy.getMonth(), 1); d2 = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0); }
    else if (r === '30') { d1.setDate(hoy.getDate() - 29); }
    FAV[mod].desde = _iso(d1); FAV[mod].hasta = _iso(d2);
    guardarFav(); pintarPanelFav(mod, true); pintarBotonFav(mod); FAV_PINTAR[mod]();
  }
  function pintarBotonFav(mod) {
    var b = $(FAV_VISTA[mod] + ' [data-favbtn]'); if (!b) return;
    var n = nFavActivos(mod);
    b.classList.toggle('on', n > 0);
    b.innerHTML = '<i class="fa-solid fa-sliders"></i> Filtros' + (n ? '<span class="chip-n">' + n + '</span>' : '');
  }
  function _opcionesUnicas(lista, idF, nomF) {
    var vistos = {}, out = [];
    lista.forEach(function (x) {
      var id = String(typeof idF === 'function' ? idF(x) : x[idF] || ''), nom = typeof nomF === 'function' ? nomF(x) : x[nomF];
      if (!id || vistos[id]) return; vistos[id] = 1; out.push([id, nom || id]);
    });
    return out.sort(function (a, b) { return String(a[1]).localeCompare(String(b[1]), 'es'); });
  }
  function _selFav(k, label, opciones, valor, todos) {
    if (valor && !opciones.some(function (o) { return o[0] === valor; })) opciones = opciones.concat([[valor, '(sin coincidencias)']]);
    return '<label class="fav-f"><span>' + esc(label) + '</span><select data-fav="' + k + '">' +
      '<option value="">' + esc(todos) + '</option>' +
      opciones.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === valor ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') +
      '</select></label>';
  }
  /** Pinta (o actualiza) el panel de filtros. Si el usuario está usando un control, no se repinta para no interrumpirlo. */
  function pintarPanelFav(mod, forzar) {
    var panel = $('#favPanel_' + mod); if (!panel || panel.hidden) return;
    if (!forzar && panel.contains(document.activeElement)) return;
    var f = FAV[mod], h = '';
    var campos = FAV_FECHA[mod].campos;
    h += '<div class="fav-fila fav-fechas">' +
      (campos.length > 1
        ? '<label class="fav-f"><span>Fecha</span><select data-fav="campo">' + campos.map(function (c) { return '<option value="' + c[0] + '"' + ((f.campo || campos[0][0]) === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select></label>'
        : '') +
      '<label class="fav-f"><span>' + (campos.length > 1 ? 'Desde' : esc(campos[0][1]) + ' · desde') + '</span><input type="date" data-fav="desde" value="' + esc(f.desde) + '" /></label>' +
      '<label class="fav-f"><span>Hasta</span><input type="date" data-fav="hasta" value="' + esc(f.hasta) + '" /></label>' +
      '<div class="fav-rap" role="group" aria-label="Rangos rápidos"><button type="button" data-favrap="hoy">Hoy</button><button type="button" data-favrap="semana">Esta semana</button><button type="button" data-favrap="mes">Este mes</button><button type="button" data-favrap="30">Últimos 30 días</button></div>' +
    '</div>';
    var sel = '';
    if (mod === 'posts') {
      var T = DATA.tareas || [];
      sel += _selFav('cliente', 'Marca / cliente', _opcionesUnicas(T, 'ID_Cliente', 'Cliente'), f.cliente, 'Todas las marcas');
      sel += _selFav('area', 'Área compartida', AREAS_UI.filter(function (a) { return a.tipo === 'prod'; }).map(function (a) { return [a.k, a.etiqueta]; }), f.area, 'Cualquier área');
    } else if (mod === 'sol') {
      var S = DATA.solicitudes || [], coords = [];
      S.forEach(function (x) { (x.Coords || []).forEach(function (c) { coords.push(c); }); });
      sel += _selFav('remitente', 'Remitente', _opcionesUnicas(S, 'De_ID', 'De_Nombre'), f.remitente, 'Todos los remitentes');
      sel += _selFav('cliente', 'Marca / cliente', _opcionesUnicas(S.filter(function (x) { return x.ID_Cliente; }), 'ID_Cliente', 'ActividadCliente'), f.cliente, 'Todas las marcas');
      sel += _selFav('coord', 'Coordinador', _opcionesUnicas(coords, 'ID', 'Nombre'), f.coord, 'Todos los coordinadores');
    } else if (mod === 'miact') {
      var A = DATA.misActividades || [];
      sel += _selFav('cliente', 'Marca / cliente', _opcionesUnicas(A.filter(function (x) { return x.ID_Cliente; }), 'ID_Cliente', 'ClienteNombre'), f.cliente, 'Todas las marcas');
      sel += _selFav('resp', 'Responsable', _opcionesUnicas(A, 'Responsable_ID', 'ResponsableNombre'), f.resp, 'Todos los responsables');
      sel += _selFav('admin', 'Administradores', [['*', 'Creadas por cualquier administrador']].concat(
        _opcionesUnicas(A.filter(function (x) { return esAdminRolNombre(x.CreadorRol); }), 'Creado_Por', function (x) { return 'Creadas por ' + x.CreadorNombre; })), f.admin, 'Sin filtrar');
    }
    if (sel) h += '<div class="fav-fila">' + sel + '</div>';
    h += '<div class="fav-pie"><span class="fav-res" id="favRes_' + mod + '"></span><button type="button" class="btn btn-ghost btn-sm" data-favlimpiar><i class="fa-solid fa-eraser"></i> Limpiar filtros</button></div>';
    panel.innerHTML = h;
  }
  /** Tras pintar un módulo: actualiza el contador de resultados y las opciones del panel (si está abierto). */
  function trasPintarFav(mod, n) {
    pintarPanelFav(mod, false);
    var r = $('#favRes_' + mod); if (r) r.textContent = n + (n === 1 ? ' resultado' : ' resultados');
    pintarBotonFav(mod); if (FAV_ARCH[mod]) pintarChipArch(mod);
  }
  // ---- Descarga de videos de solicitudes (todo el que ve la solicitud) ----
  function botonesVideoSol(s) {
    var out = '';
    [['', s.Video_URL, 'Descargar video'], ['resp', s.Resp_Video_URL, 'Video de la respuesta'], ['reab', s.Reab_Video_URL, 'Video de la reapertura']].forEach(function (v) {
      if (v[1]) out += '<button type="button" class="btn btn-ghost btn-sm" data-descvid="' + esc(s.ID_Solicitud) + '" data-cual="' + v[0] + '"><i class="fa-solid fa-download"></i> ' + v[2] + '</button>';
    });
    return out;
  }
  function enlazarDescargasVideo(cont) {
    $all('[data-descvid]', cont).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); descargarVideoSolicitud(b.getAttribute('data-descvid'), b.getAttribute('data-cual') || ''); };
    });
  }

  /* ======================= LINKS DE DRIVE PARA COMPARTIR MATERIALES =======================
   * Editor reutilizable (avances de Producciones, nueva solicitud, respuestas). Cada editor se identifica por
   * una clave (data-lk) y su lista sobrevive a los repintados (sincronización en vivo). */
  var LK = {}, LK_MAX = 10;
  function lkHtml(key, etiqueta) {
    return '<div class="lk-ed" data-lk="' + esc(key) + '">' +
      '<div class="items-head"><span><i class="fa-brands fa-google-drive"></i> ' + esc(etiqueta || 'Links de Drive') +
        ' <span class="muted" style="font-weight:400">(opcional · materiales en Drive, Docs…)</span></span>' +
      '<button type="button" class="btn btn-fill btn-sm lk-add"><i class="fa-solid fa-plus"></i> Agregar link</button></div>' +
      '<div class="items-list lk-list"></div></div>';
  }
  function lkReset(key) { LK[key] = []; lkRender(key); }
  function lkRender(key) {
    var ed = document.querySelector('[data-lk="' + key + '"]'); if (!ed) return;
    var arr = LK[key] = LK[key] || [];
    ed.querySelector('.lk-add').disabled = arr.length >= LK_MAX;
    ed.querySelector('.lk-list').innerHTML = arr.map(function (l, i) {
      return '<div class="item-row avint-link-row" data-i="' + i + '">' +
        '<input class="al-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://drive.google.com/…" aria-label="Link ' + (i + 1) + '" value="' + esc(l.URL || '') + '" />' +
        '<input class="al-tit" type="text" maxlength="100" placeholder="Nombre (opcional)" aria-label="Nombre del link ' + (i + 1) + '" value="' + esc(l.Titulo || '') + '" />' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon al-del" title="Quitar link" aria-label="Quitar link"><i class="fa-solid fa-xmark"></i></button></div>';
    }).join('');
  }
  /** Repinta los editores de links presentes en un contenedor (tras un innerHTML). */
  function lkRestaurar(cont) { $all('[data-lk]', cont || document).forEach(function (ed) { lkRender(ed.getAttribute('data-lk')); }); }
  /** Lee y valida los links de un editor. Devuelve { links } o { error } (y marca la fila inválida). */
  function lkLeer(key) {
    var arr = (LK[key] || []).map(function (l) { return { URL: String(l.URL || '').trim(), Titulo: String(l.Titulo || '').trim() }; })
      .filter(function (l) { return l.URL || l.Titulo; });
    var malo = -1;
    arr.forEach(function (l, i) { if (malo === -1 && !/^https?:\/\/[^\s<>"']+$/i.test(l.URL)) malo = i; });
    if (malo !== -1) {
      var filas = $all('[data-lk="' + key + '"] .al-url');
      var idx = (LK[key] || []).findIndex(function (l) { return String(l.URL || '').trim() === arr[malo].URL && String(l.Titulo || '').trim() === arr[malo].Titulo; });
      if (filas[idx]) { filas[idx].classList.add('inv'); try { filas[idx].focus(); } catch (e) {} }
      return { error: 'Revisa los links: cada uno debe empezar con https:// (por ejemplo, un enlace de Google Drive).' };
    }
    return { links: arr };
  }
  document.addEventListener('click', function (e) {
    var ed = e.target.closest && e.target.closest('[data-lk]'); if (!ed) return;
    var key = ed.getAttribute('data-lk'), arr = LK[key] = LK[key] || [];
    if (e.target.closest('.lk-add')) {
      if (arr.length >= LK_MAX) { toast('Puedes agregar hasta ' + LK_MAX + ' links.', 'warn'); return; }
      arr.push({ URL: '', Titulo: '' }); lkRender(key);
      var ins = ed.querySelectorAll('.al-url'); if (ins.length) ins[ins.length - 1].focus();
    } else if (e.target.closest('.al-del')) {
      var row = e.target.closest('[data-i]'); arr.splice(+row.getAttribute('data-i'), 1); lkRender(key);
    }
  });
  document.addEventListener('input', function (e) {
    var ed = e.target.closest && e.target.closest('[data-lk]'); if (!ed) return;
    var row = e.target.closest('[data-i]'); if (!row) return;
    var it = (LK[ed.getAttribute('data-lk')] || [])[+row.getAttribute('data-i')]; if (!it) return;
    if (e.target.classList.contains('al-url')) { it.URL = e.target.value; e.target.classList.remove('inv'); }
    if (e.target.classList.contains('al-tit')) it.Titulo = e.target.value;
  });
  /** Links compartidos como botones (abren en una pestaña nueva). */
  function htmlLinksComp(links) {
    if (!links || !links.length) return '';
    return '<div class="avint-links">' + links.map(function (l) {
      return '<a class="avint-link" href="' + esc(l.URL) + '" target="_blank" rel="noopener noreferrer" title="' + esc(l.URL) + '"><i class="' + iconoLink(l.URL) + '"></i><span>' +
        esc(l.Titulo || hostLink(l.URL)) + '</span><i class="fa-solid fa-arrow-up-right-from-square avint-ext"></i></a>';
    }).join('') + '</div>';
  }
  /** Convierte en enlaces las URL de un texto ya escapado (mensajes del chat). */
  function linkificar(htmlEsc) {
    return String(htmlEsc).replace(/(https?:\/\/[^\s<>"']+)/g, function (u) {
      return '<a class="cmsg-a" href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
    });
  }
  /* ---- Subida de video directa a Drive (reutilizable) ---- */
  function subirVideoDriveUI(file, onPct) {
    return gr('tokenSubidaDrive', SESSION).then(function (tk) {
      if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
      return subirVideoResumable(file, tk.token, tk.folderId, onPct);
    }).then(function (fileId) {
      return gr('finalizarArchivoDrive', SESSION, fileId, 'video');
    }).then(function (fin) {
      if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
      return fin.url;
    });
  }
  /* ---- Video de una actividad interna (Mis actividades): adjuntar, cambiar o quitar ---- */
  var videoMiActPend = null;
  function elegirVideoMiAct(file) {
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    videoMiActPend = file;
    $('#previewMiActVid').innerHTML = '<span class="vid-chip"><i class="fa-solid fa-circle-check"></i> ' + esc(file.name) + ' · ' + (file.size / 1048576).toFixed(1) + ' MB</span>';
  }
  function pintarVideoAvInt(a) {
    var box = $('#avIntVideo'); if (!box) return;
    if (!a || (!a.Video_URL && !a._puedeVideo)) { box.innerHTML = ''; box.style.display = 'none'; return; }
    box.style.display = '';
    box.innerHTML = '<div class="avint-vid-h"><i class="fa-solid fa-film"></i> Video de la actividad</div>' +
      '<div class="avint-vid-b">' +
        (a.Video_URL ? miniVideo(a.Video_URL, 'Reproducir video') : '<span class="muted" style="font-size:.85rem">Sin video adjunto.</span>') +
        (a._puedeVideo ? '<div class="avint-vid-acc">' +
          '<button type="button" class="btn btn-fill btn-sm" id="btnAvIntVid"><i class="fa-solid fa-upload"></i> ' + (a.Video_URL ? 'Cambiar video' : 'Adjuntar video') + '</button>' +
          (a.Video_URL ? '<button type="button" class="btn btn-ghost btn-sm" id="btnAvIntVidQuitar"><i class="fa-solid fa-xmark"></i> Quitar</button>' : '') +
        '</div>' : '') +
      '</div>';
    var b = $('#btnAvIntVid'); if (b) b.onclick = function () { $('#fileAvIntVid').value = ''; $('#fileAvIntVid').click(); };
    var q = $('#btnAvIntVidQuitar'); if (q) q.onclick = function () {
      confirmar('Quitar video', '¿Quitar el video de esta actividad? Quedará registrado en sus avances.', 'Quitar').then(function (ok) { if (ok) guardarVideoAvInt(a.ID, '', q); });
    };
  }
  function guardarVideoAvInt(id, url, btn) {
    var p = gr('cambiarVideoInterna', SESSION, id, url);
    (btn ? bloquear(btn, p) : p).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      var a = actIntPorId(id); if (a) { a.Video_URL = url; pintarVideoAvInt(a); }
      delete AV_INT[id]; cargarAvancesInt(id); refrescarPanel(false);
    }).catch(errToast);
  }
  function subirVideoAvInt(file) {
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    var id = $('#avIntId').value, b = $('#btnAvIntVid'); if (!b) return;
    var orig = b.innerHTML; b.disabled = true;
    subirVideoDriveUI(file, function (pct) { b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo… ' + pct + '%'; })
      .then(function (url) { b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando…'; return gr('cambiarVideoInterna', SESSION, id, url).then(function (r) { return { r: r, url: url }; }); })
      .then(function (x) {
        toast(x.r.msg, x.r.ok ? 'ok' : 'err');
        if (!x.r.ok) return;
        var a = actIntPorId(id); if (a) { a.Video_URL = x.url; pintarVideoAvInt(a); }
        delete AV_INT[id]; cargarAvancesInt(id); refrescarPanel(false);
      })
      .catch(function (e) { toast((e && e.message) || 'No se pudo subir el video.', 'err'); })
      .then(function () { var bb = $('#btnAvIntVid'); if (bb && bb.disabled) { bb.disabled = false; bb.innerHTML = orig; } });
  }
  /* ---- Chat grupal: compartir un link de Drive ---- */
  function alternarBarraLinkChat(mostrar) {
    var bar = $('#chatLinkBar'); if (!bar) return;
    bar.hidden = mostrar === undefined ? !bar.hidden : !mostrar;
    if (!bar.hidden) { $('#fGrupLinkUrl').value = ''; $('#fGrupLinkNom').value = ''; setTimeout(function () { try { $('#fGrupLinkUrl').focus(); } catch (e) {} }, 30); }
  }
  function enviarLinkGrupal() {
    var url = $('#fGrupLinkUrl').value.trim(), nom = $('#fGrupLinkNom').value.trim();
    if (!/^https?:\/\/[^\s<>"']+$/i.test(url)) { toast('Pega un enlace válido (por ejemplo, de Google Drive) que empiece con https://.', 'warn'); marcarInvalido('#fGrupLinkUrl'); return; }
    if (!chatGrupAbierto) return;
    var id = String(chatGrupAbierto);
    bloquear('#btnGrupLinkEnviar', gr('enviarMensajeGrupal', SESSION, id, { tipo: 'link', url: url, texto: nom })).then(function (r) {
      if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo enviar.', 'err'); return; }
      alternarBarraLinkChat(false);
      if (chatVisible(id)) cargarChatGrupal(true);
    }).catch(errToast);
  }
  function conectarLinksYVideo() {
    if ($('#btnGrupLink')) {
      $('#btnGrupLink').addEventListener('click', function () { alternarBarraLinkChat(); });
      $('#btnGrupLinkEnviar').addEventListener('click', enviarLinkGrupal);
      $('#btnGrupLinkCancelar').addEventListener('click', function () { alternarBarraLinkChat(false); });
      ['#fGrupLinkUrl', '#fGrupLinkNom'].forEach(function (s) {
        $(s).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); enviarLinkGrupal(); } if (e.key === 'Escape') alternarBarraLinkChat(false); });
      });
    }
    if ($('#fileAvIntVid')) $('#fileAvIntVid').addEventListener('change', function (e) { subirVideoAvInt(e.target.files[0]); });
    if ($('#dropMiActVid')) {
      $('#dropMiActVid').addEventListener('click', function () { $('#fileMiActVid').click(); });
      $('#dropMiActVid').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileMiActVid').click(); } });
      $('#fileMiActVid').addEventListener('change', function (e) { elegirVideoMiAct(e.target.files[0]); });
    }
  }

  /* ---------- Mis Actividades (actividades internas) ---------- */
  function pintarMisActividades() {
    var cont = $('#misActGrid'); if (!cont) return;
    var arr = (DATA.misActividades || []).filter(function (a) {
      if (!pasaFav('miact', a)) return false;
      if (fltr.miact === 'responsable') return a._esResponsable === true;
      if (fltr.miact === 'Pendiente' || fltr.miact === 'En Progreso' || fltr.miact === 'Finalizado') return a.Estado === fltr.miact;
      return true;
    });
    var modo = prepararContVista(cont, 'miact');
    trasPintarFav('miact', arr.length);
    if (!arr.length) { cont.innerHTML = vacio(FAV.miact.arch ? 'box-archive' : 'list-check', FAV.miact.arch ? 'No tienes actividades archivadas en esta vista.' : 'No hay actividades en esta vista.'); return; }
    cont.innerHTML = modo === 'fichas' ? arr.map(tarjetaMiActividad).join('') : vistaMisAct(arr, modo);
    enlazarMisAct(cont);
  }
  function enlazarMisAct(cont) {
    enlazarAbrirVista(cont, abrirAvancesInt);
    enlazarArchivo(cont);
    $all('[data-editmiact]', cont).forEach(function (b) { b.onclick = function () { abrirMiActividad(b.getAttribute('data-editmiact')); }; });
    $all('[data-avint]', cont).forEach(function (b) { b.onclick = function () { abrirAvancesInt(b.getAttribute('data-avint')); }; });
    $all('[data-delmiact]', cont).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar actividad', '¿Eliminar esta actividad? No se puede deshacer.', 'Eliminar').then(function (ok) {
        if (!ok) return;
        gr('eliminarActividadInterna', SESSION, b.getAttribute('data-delmiact')).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err'); refrescarPanel(false);
        }).catch(errToast);
      });
    }; });
  }

  function accionesMiAct(a) {
    var acc = '';
    var nAv = Number(a.NumAvances) || 0;
    acc += '<button class="btn btn-fill btn-sm btn-rel" data-avint="' + esc(a.ID) + '"><i class="fa-solid fa-list-check"></i> ' + (a._puedeAvanzar ? 'Avances' : 'Ver avances') +
      (nAv ? '<span class="btn-badge btn-badge-av">' + nAv + '</span>' : '') + '</button>';
    if (a._puedeEditar) acc += '<button class="btn btn-ghost btn-sm" data-editmiact="' + esc(a.ID) + '"><i class="fa-solid fa-pen"></i> Editar</button>';
    acc += botonArchivo('int', a);
    if (a._puedeEliminar) acc += '<button class="btn btn-danger btn-sm btn-icon" data-delmiact="' + esc(a.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>';
    return acc;
  }
  function origenMiAct(a, corto) {
    return a._esResponsable
      ? (String(a.Creado_Por) === String(a.Responsable_ID)
          ? '<span class="badge b-info" style="border-radius:10px"><i class="fa-solid fa-user"></i> Propia</span>'
          : '<span class="badge b-warn" style="border-radius:10px"><i class="fa-solid fa-inbox"></i> ' + (corto ? 'Asignada' : 'Asignada por ' + esc(a.CreadorNombre)) + '</span>')
      : '<span class="badge b-mute" style="border-radius:10px"><i class="fa-solid fa-share-nodes"></i> Compartida</span>';
  }
  function tarjetaMiActividad(a) {
    var acc = accionesMiAct(a);
    var origen = a._esResponsable
      ? (String(a.Creado_Por) === String(a.Responsable_ID)
          ? '<span class="badge b-info" style="border-radius:10px"><i class="fa-solid fa-user"></i> Propia</span>'
          : '<span class="badge b-warn" style="border-radius:10px"><i class="fa-solid fa-inbox"></i> Asignada por ' + esc(a.CreadorNombre) + '</span>')
      : '<span class="badge b-mute" style="border-radius:10px"><i class="fa-solid fa-share-nodes"></i> Compartida</span>';
    return '<article class="card"><div class="cbody">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">' + estadoBadge(a.Estado) +
        '<span class="mono" style="font-size:.7rem;color:var(--muted)">' + esc((a.Fecha_Creacion || '').slice(0, 16)) + '</span></div>' +
      '<h3 style="margin-top:6px">' + esc(a.Titulo) + '</h3>' +
      '<div style="margin-top:6px">' + origen + '</div>' +
      '<div class="meta" style="margin-top:8px">' +
        '<span title="Responsable"><i class="fa-solid fa-user-tie"></i> ' + esc(a.ResponsableNombre) + '</span>' +
        '<span><i class="fa-regular fa-calendar"></i> ' + esc(a.Fecha_Limite || '—') + '</span>' +
        (a.ClienteNombre ? '<span title="Marca / cliente"><i class="fa-solid fa-building"></i> ' + esc(a.ClienteNombre) + '</span>' : '') +
      '</div>' +
      (a.Descripcion ? '<p class="desc">' + esc(a.Descripcion) + '</p>' : '') +
      (a.CompartidosNombres ? '<div style="margin-top:6px;font-size:.82rem;color:var(--muted)"><i class="fa-solid fa-share-nodes"></i> ' + esc(a.CompartidosNombres) + '</div>' : '') +
      (a.Video_URL ? '<div class="adjuntos-btns" style="margin-top:8px">' + miniVideo(a.Video_URL, 'Ver video') + '</div>' : '') +
      (a.UltimoAvance ? '<div class="avint-ult"><i class="fa-solid fa-clock-rotate-left"></i> Último avance: <b>' + esc(a.UltimoAvance.Nombre) + '</b> · ' + esc(String(a.UltimoAvance.Fecha || '').slice(0, 16)) + '</div>' : '') +
    '</div>' +
    (acc ? '<div class="cfoot">' + acc + '</div>' : '') +
    '</article>';
  }

  // Checkboxes de compartir: diseñadores del responsable + administradores.
  // Equipo con el que se puede compartir: el área del responsable (y, por compatibilidad, quienes registró).
  function disenadoresDeResponsable(respId) {
    if (PERFIL && String(respId) === String(PERFIL.id)) return DATA.equipoArea || [];
    var coord = (DATA.coordinadores || []).filter(function (c) { return String(c.ID) === String(respId); })[0];
    var area = coord ? coord.Area : '';
    return (DATA.disenadores || []).filter(function (d) { return (area && d.Area === area) || String(d.Creado_Por) === String(respId); });
  }
  function _chkItem(id, nombre, marcados) {
    var on = (marcados || []).indexOf(String(id)) !== -1 ? ' checked' : '';
    return '<label class="chk"><input type="checkbox" value="' + esc(id) + '"' + on + ' /> <span>' + esc(nombre) + '</span></label>';
  }
  function renderCompartirInternos(responsableId, marcados) {
    var dis = disenadoresDeResponsable(responsableId);
    var idsDis = dis.map(function (d) { return String(d.ID); });
    var admins = (DATA.administradores || []).filter(function (a) { return idsDis.indexOf(String(a.ID)) === -1 && String(a.ID) !== String(PERFIL.id) && String(a.ID) !== String(responsableId); });
    var html =
      '<div class="chk-cap">Equipo del área</div><div class="chk-list">' +
        (dis.length ? dis.map(function (d) { return _chkItem(d.ID, d.Nombre + (d.Cargo ? ' · ' + d.Cargo : ''), marcados); }).join('') : '<span class="muted" style="font-size:.82rem">Sin integrantes en el área</span>') +
      '</div>' +
      '<div class="chk-cap" style="margin-top:10px">Administradores</div><div class="chk-list">' +
        (admins.length ? admins.map(function (a) { return _chkItem(a.ID, a.Nombre, marcados); }).join('') : '<span class="muted" style="font-size:.82rem">Sin administradores</span>') +
      '</div>';
    $('#fMiActCompartir').innerHTML = html;
  }

  function abrirMiActividad(id) {
    var esAdmin = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    var a = id ? (DATA.misActividades || []).filter(function (x) { return String(x.ID) === String(id); })[0] : null;
    $('#tlMiActividad').textContent = id ? 'Editar actividad' : 'Nueva actividad';
    $('#miActId').value = id || '';
    $('#fMiActTitulo').value = a ? a.Titulo : '';
    $('#fMiActDesc').value = a ? a.Descripcion : '';
    $('#fMiActFecha').value = a ? (a.Fecha_Limite || '') : '';
    $('#fMiActEstado').value = a ? a.Estado : 'Pendiente';
    // Marca / cliente (opcional): para filtrar y agrupar las actividades por marca.
    var marcas = (DATA.marcasSel || []).slice();
    if (a && a.ID_Cliente && !marcas.some(function (m) { return String(m.ID) === String(a.ID_Cliente); })) marcas.push({ ID: a.ID_Cliente, Nombre: a.ClienteNombre || a.ID_Cliente });
    $('#fMiActCliente').innerHTML = '<option value="">Sin marca</option>' + marcas.map(function (m) { return '<option value="' + esc(m.ID) + '">' + esc(m.Nombre) + '</option>'; }).join('');
    $('#fMiActCliente').value = a ? String(a.ID_Cliente || '') : '';
    // Video: se adjunta al crear; luego lo cambian los participantes desde "Avances".
    videoMiActPend = null; $('#fileMiActVid').value = ''; $('#previewMiActVid').innerHTML = '';
    $('#wrapMiActVid').style.display = id ? 'none' : '';
    // Responsable: el admin elige coordinador; el coordinador es responsable de lo suyo.
    var responsable;
    if (esAdmin) {
      $('#wrapMiActResp').style.display = '';
      var coords = (DATA.coordinadores || []).map(opt('ID', 'Nombre'));
      $('#fMiActResp').innerHTML = coords.join('') || '<option value="">(sin coordinadores)</option>';
      if (a) $('#fMiActResp').value = a.Responsable_ID;
      responsable = $('#fMiActResp').value;
      $('#fMiActResp').disabled = !!id; // al editar no se cambia el responsable
    } else {
      $('#wrapMiActResp').style.display = 'none';
      responsable = a ? a.Responsable_ID : PERFIL.id;
    }
    renderCompartirInternos(responsable, a ? a.CompartidosIDs : []);
    abrir('ovMiActividad');
  }

  function guardarMiActividad() {
    var esAdmin = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    var id = $('#miActId').value;
    var data = {
      Titulo: $('#fMiActTitulo').value.trim(),
      Descripcion: $('#fMiActDesc').value.trim(),
      Fecha_Limite: $('#fMiActFecha').value,
      Estado: $('#fMiActEstado').value,
      ID_Cliente: $('#fMiActCliente').value,
      Compartidos: leerCoordChecks('fMiActCompartir')
    };
    if (esAdmin && !id) data.Responsable_ID = $('#fMiActResp').value;
    if (!id && (!data.Titulo || !data.Fecha_Limite)) { toast('Completa el título y la fecha límite.', 'warn'); return; }
    var btn = $('#btnGuardarMiActividad'), orig = btn.innerHTML;
    var previo = (!id && videoMiActPend)
      ? (btn.disabled = true, subirVideoDriveUI(videoMiActPend, function (pct) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… ' + pct + '%'; })
          .then(function (url) { data.Video_URL = url; btn.disabled = false; btn.innerHTML = orig; }))
      : Promise.resolve();
    previo.then(function () {
      var fn = id ? gr('actualizarActividadInterna', SESSION, id, data) : gr('crearActividadInterna', SESSION, data);
      return bloquear('#btnGuardarMiActividad', fn).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { videoMiActPend = null; cerrar('ovMiActividad'); refrescarPanel(false); }
      });
    }).catch(function (e) { btn.disabled = false; btn.innerHTML = orig; toast((e && e.message) || 'No se pudo guardar.', 'err'); });
  }

  /* ---------- Avances de Mis Actividades ----------
   * Registran avances el autor, el responsable y las personas con quienes se compartió, hasta que se finalice.
   * Cada avance tiene texto y, opcionalmente, enlaces a archivos (hasta 10). El historial se guarda en memoria
   * por actividad y se vuelve a pedir solo cuando cambió (número de avances / última actualización). */
  var AV_INT = {}, AV_INT_PEND = {}, avIntLinks = [], MAX_LINKS_AV = 10, AV_INT_KEY = 'estudio.avint', avIntGuardarTimer = null;
  // El historial de avances se guarda en este navegador (sesión) para abrirse al instante; la "clave" detecta si cambió.
  try { AV_INT = JSON.parse(sessionStorage.getItem(AV_INT_KEY) || '{}') || {}; } catch (e) { AV_INT = {}; }
  function guardarAvIntLocal() {
    clearTimeout(avIntGuardarTimer);
    avIntGuardarTimer = setTimeout(function () {
      try {
        var ids = Object.keys(AV_INT);
        if (ids.length > 150) ids.sort(function (a, b) { return (AV_INT[a].ts || 0) - (AV_INT[b].ts || 0); }).slice(0, ids.length - 150).forEach(function (k) { delete AV_INT[k]; });
        sessionStorage.setItem(AV_INT_KEY, JSON.stringify(AV_INT));
      } catch (e) {}
    }, 400);
  }
  function ponerAvInt(id, clave, avances) { AV_INT[id] = { clave: clave, avances: avances, ts: Date.now() }; guardarAvIntLocal(); }
  function avIntAlDia(a) { var c = AV_INT[a.ID]; return !!c && c.clave === claveAvInt(a); }
  /* Precarga en UNA llamada los avances de varias actividades. Las que no tienen avances se resuelven sin ir al servidor. */
  function precargarAvancesInt(lista) {
    var faltan = [];
    (lista || []).forEach(function (a) {
      if (!a || avIntAlDia(a)) return;
      if (!(Number(a.NumAvances) > 0)) { ponerAvInt(a.ID, claveAvInt(a), []); return; }
      if (!AV_INT_PEND[a.ID]) faltan.push(String(a.ID));
    });
    if (!faltan.length || !SESSION) return Promise.resolve();
    faltan = faltan.slice(0, 60);
    faltan.forEach(function (id) { AV_INT_PEND[id] = 1; });
    return gr('avancesInternasLote', SESSION, faltan).then(function (r) {
      if (!r || !r.ok || !r.porId) return;
      Object.keys(r.porId).forEach(function (id) {
        var a = actIntPorId(id), x = r.porId[id];
        ponerAvInt(id, a ? claveAvInt(a) : '', x.avances);
        // Si su historial ya está abierto (esperando), se pinta ahora.
        if ($('#avIntId').value === String(id) && $('#ovAvancesInt').classList.contains('show')) {
          pintarFormAvInt(x.puedeAvanzar, x.estado); pintarListaAvInt(x.avances);
        }
      });
    }).catch(function () {}).then(function () {
      faltan.forEach(function (id) {
        delete AV_INT_PEND[id];
        // Si la precarga no lo trajo y la ventana lo espera, se pide individualmente.
        var c = AV_INT[id], a = actIntPorId(id);
        if ($('#avIntId').value === id && $('#ovAvancesInt').classList.contains('show') && a && (!c || c.clave !== claveAvInt(a))) cargarAvancesInt(id);
      });
    });
  }
  function claveAvInt(a) { return (Number(a.NumAvances) || 0) + '|' + String(a.Fecha_Actualizacion || '') + '|' + String(a.Estado || ''); }
  function actIntPorId(id) {
    var f = function (x) { return String(x.ID) === String(id); };
    return (DATA.misActividades || []).filter(f)[0] || (DATA.internasAreas || []).filter(f)[0];
  }
  function abrirAvancesInt(id) {
    var a = actIntPorId(id); if (!a) return;
    $('#avIntId').value = id;
    $('#tlAvancesInt').innerHTML = '<i class="fa-solid fa-list-check"></i> Avances · ' + esc(a.Titulo);
    $('#avIntResumen').innerHTML = estadoBadge(a.Estado) +
      '<span><i class="fa-solid fa-user-tie"></i> ' + esc(a.ResponsableNombre) + '</span>' +
      '<span><i class="fa-regular fa-calendar"></i> ' + esc(a.Fecha_Limite || '—') + '</span>' +
      (a.CompartidosNombres ? '<span><i class="fa-solid fa-share-nodes"></i> ' + esc(a.CompartidosNombres) + '</span>' : '') +
      (a.Descripcion ? '<p>' + esc(a.Descripcion) + '</p>' : '');
    $('#fAvIntTexto').value = '';
    avIntLinks = [];
    renderLinksAvInt();
    pintarVideoAvInt(a);
    pintarFormAvInt(a._puedeAvanzar, a.Estado);
    // Sin avances: se sabe al instante, no hace falta ir al servidor.
    if (!avIntAlDia(a) && !(Number(a.NumAvances) > 0)) ponerAvInt(id, claveAvInt(a), []);
    var c = AV_INT[id];
    if (c && c.clave === claveAvInt(a)) pintarListaAvInt(c.avances);
    else if (c && c.avances) pintarListaAvInt(c.avances);   // copia anterior mientras llega la nueva
    else $('#avIntLista').innerHTML = '<div class="avint-skel"><span></span><span></span></div>';
    abrir('ovAvancesInt');
    if ((!c || c.clave !== claveAvInt(a)) && !AV_INT_PEND[id]) cargarAvancesInt(id);
  }
  function pintarFormAvInt(puede, estado) {
    $('#avIntForm').style.display = puede ? '' : 'none';
    var cerr = $('#avIntCerrada');
    cerr.style.display = puede ? 'none' : '';
    cerr.innerHTML = estado === 'Finalizado'
      ? '<i class="fa-solid fa-flag-checkered"></i> La actividad está finalizada: ya no se registran avances.'
      : esAdminRol() ? '<i class="fa-solid fa-eye"></i> Consulta de administrador: los avances los registran el autor, el responsable y las personas con quienes se compartió.'
      : '<i class="fa-solid fa-eye"></i> Solo el autor, el responsable y las personas con quienes se compartió registran avances.';
  }
  function cargarAvancesInt(id) {
    return gr('avancesActividadInterna', SESSION, id).then(function (r) {
      if (!r || !r.ok) { toast((r && r.msg) || 'No se pudieron cargar los avances.', 'err'); return; }
      var a = actIntPorId(id);
      ponerAvInt(id, a ? claveAvInt(a) : '', r.avances);
      if ($('#avIntId').value === String(id) && $('#ovAvancesInt').classList.contains('show')) {
        pintarFormAvInt(r.puedeAvanzar, r.estado);
        pintarListaAvInt(r.avances);
      }
    }).catch(errToast);
  }
  function iconoLink(url) {
    var u = String(url || '').toLowerCase();
    if (/docs\.google\.com\/spreadsheets/.test(u)) return 'fa-solid fa-table';
    if (/docs\.google\.com\/presentation/.test(u)) return 'fa-solid fa-person-chalkboard';
    if (/docs\.google\.com/.test(u)) return 'fa-solid fa-file-lines';
    if (/drive\.google\.com/.test(u)) return 'fa-brands fa-google-drive';
    if (/dropbox\./.test(u)) return 'fa-brands fa-dropbox';
    if (/youtube\.|youtu\.be/.test(u)) return 'fa-brands fa-youtube';
    if (/figma\./.test(u)) return 'fa-brands fa-figma';
    if (/canva\./.test(u)) return 'fa-solid fa-palette';
    if (/\.pdf(\?|#|$)/.test(u)) return 'fa-solid fa-file-pdf';
    return 'fa-solid fa-link';
  }
  function hostLink(url) { var m = String(url || '').match(/^https?:\/\/([^\/?#]+)/i); return m ? m[1].replace(/^www\./, '') : url; }
  function pintarListaAvInt(lista) {
    $('#avIntN').textContent = lista.length ? lista.length + (lista.length === 1 ? ' avance' : ' avances') : '';
    var cont = $('#avIntLista');
    if (!lista.length) { cont.innerHTML = '<div class="prog-vacio"><i class="fa-regular fa-note-sticky"></i><span>Aún no hay avances registrados.</span></div>'; return; }
    cont.innerHTML = lista.map(function (v) {
      return '<article class="avint-item' + (v.Mio ? ' mio' : '') + '">' +
        '<div class="avint-head">' + miniAv(v.Foto_URL, v.UsuarioNombre) +
          '<div class="avint-who"><b>' + esc(v.Mio ? 'Tú' : v.UsuarioNombre) + '</b><span>' + esc(v.UsuarioCargo) + ' · <span class="mono">' + esc(String(v.Fecha || '').slice(0, 16)) + '</span></span></div>' +
          (v.PuedoEliminar ? '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-delavint="' + esc(v.ID) + '" title="Eliminar avance"><i class="fa-solid fa-trash"></i></button>' : '') +
        '</div>' +
        (v.Texto ? '<p class="avint-txt">' + esc(v.Texto) + '</p>' : '') +
        ((v.Links || []).length ? '<div class="avint-links">' + v.Links.map(function (l) {
          return '<a class="avint-link" href="' + esc(l.URL) + '" target="_blank" rel="noopener noreferrer" title="' + esc(l.URL) + '"><i class="' + iconoLink(l.URL) + '"></i><span>' + esc(l.Titulo || hostLink(l.URL)) + '</span><i class="fa-solid fa-arrow-up-right-from-square avint-ext"></i></a>';
        }).join('') + '</div>' : '') +
      '</article>';
    }).join('');
    $all('[data-delavint]', cont).forEach(function (b) {
      b.onclick = function () {
        confirmar('Eliminar avance', '¿Eliminar este avance? No se puede deshacer.', 'Eliminar').then(function (ok) {
          if (!ok) return;
          var id = $('#avIntId').value;
          gr('eliminarAvanceInterna', SESSION, b.getAttribute('data-delavint')).then(function (r) {
            toast(r.msg, r.ok ? 'ok' : 'err');
            if (r.ok) { delete AV_INT[id]; cargarAvancesInt(id); refrescarPanel(false); }
          }).catch(errToast);
        });
      };
    });
  }
  function renderLinksAvInt() {
    var cont = $('#avIntLinks');
    $('#btnAvIntAddLink').disabled = avIntLinks.length >= MAX_LINKS_AV;
    cont.innerHTML = avIntLinks.map(function (l, i) {
      return '<div class="item-row avint-link-row" data-i="' + i + '">' +
        '<input class="al-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://drive.google.com/…" aria-label="Enlace ' + (i + 1) + '" value="' + esc(l.URL || '') + '" />' +
        '<input class="al-tit" type="text" maxlength="100" placeholder="Nombre (opcional)" aria-label="Nombre del enlace ' + (i + 1) + '" value="' + esc(l.Titulo || '') + '" />' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon al-del" title="Quitar enlace"><i class="fa-solid fa-xmark"></i></button></div>';
    }).join('');
    $all('.avint-link-row', cont).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      row.querySelector('.al-url').addEventListener('input', function (e) { avIntLinks[i].URL = e.target.value; e.target.classList.remove('inv'); });
      row.querySelector('.al-tit').addEventListener('input', function (e) { avIntLinks[i].Titulo = e.target.value; });
      row.querySelector('.al-del').addEventListener('click', function () { avIntLinks.splice(i, 1); renderLinksAvInt(); });
    });
  }
  function agregarLinkAvInt() {
    if (avIntLinks.length >= MAX_LINKS_AV) { toast('Puedes adjuntar hasta ' + MAX_LINKS_AV + ' enlaces por avance.', 'warn'); return; }
    avIntLinks.push({ URL: '', Titulo: '' });
    renderLinksAvInt();
    var ins = $all('#avIntLinks .al-url'); if (ins.length) ins[ins.length - 1].focus();
  }
  function guardarAvanceInt() {
    var id = $('#avIntId').value;
    var texto = $('#fAvIntTexto').value.trim();
    var links = avIntLinks.map(function (l) { return { URL: String(l.URL || '').trim(), Titulo: String(l.Titulo || '').trim() }; }).filter(function (l) { return l.URL || l.Titulo; });
    var malo = -1;
    links.forEach(function (l, i) { if (malo < 0 && !/^https?:\/\/[^\s<>"']+$/i.test(l.URL)) malo = i; });
    if (malo >= 0) {
      toast('Revisa el enlace ' + (malo + 1) + ': debe empezar con https:// y no tener espacios.', 'warn');
      var filas = $all('#avIntLinks .al-url'); if (filas[malo]) { filas[malo].classList.add('inv'); filas[malo].focus(); }
      return;
    }
    if (!texto && !links.length) { toast('Escribe el avance o agrega al menos un enlace.', 'warn'); marcarInvalido('#fAvIntTexto'); return; }
    bloquear('#btnAvIntGuardar', gr('registrarAvanceInterna', SESSION, id, { Texto: texto, Links: links })).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) return;
      $('#fAvIntTexto').value = ''; avIntLinks = []; renderLinksAvInt();
      var a = actIntPorId(id);
      if (a) { a.NumAvances = (Number(a.NumAvances) || 0) + 1; a.UltimoAvance = { Nombre: 'Tú', Fecha: '' }; if (r.estado) a.Estado = r.estado; }
      delete AV_INT[id];
      cargarAvancesInt(id);
      try { pintarMisActividades(); } catch (e) {}
      refrescarPanel(false);
    }).catch(errToast);
  }

  /* ---------- Color de fondo POR FICHA (preferencia individual de cada usuario) ---------- */
  function _lumFicha(hex) {
    var c = String(hex || '').replace('#', ''); if (c.length === 3) c = c.split('').map(function (x) { return x + x; }).join('');
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  // Control de color que se inserta en el pie de cada ficha.
  function controlColorFicha(id) {
    return '<span class="ficha-paint-card">' +
      '<label class="ficha-color-card" title="Color de esta ficha"><i class="fa-solid fa-palette"></i>' +
        '<input type="color" data-colorcard="' + esc(id) + '" value="#141B2D" /></label>' +
      '<button class="btn btn-ghost btn-sm btn-icon" data-resetcard="' + esc(id) + '" title="Quitar color" style="display:none"><i class="fa-solid fa-rotate-left"></i></button>' +
    '</span>';
  }
  // Aplica (o quita) el color a una ficha concreta, ajustando el contraste del texto.
  function pintarFicha(el, hex) {
    var inp = el.querySelector('[data-colorcard]');
    var rst = el.querySelector('[data-resetcard]');
    if (!hex) {
      el.style.background = '';
      ['--ink', '--ink-soft', '--muted', '--line', '--line-2'].forEach(function (v) { el.style.removeProperty(v); });
      el.classList.remove('tinted');
      if (inp && document.activeElement !== inp) inp.value = '#141B2D';
      if (rst) rst.style.display = 'none';
      return;
    }
    var dark = _lumFicha(hex) <= 0.6;
    var fg = dark ? '#F5F7FF' : '#0B1020';
    var fg2 = dark ? 'rgba(245,247,255,.66)' : 'rgba(11,16,32,.62)';
    var line = dark ? 'rgba(245,247,255,.16)' : 'rgba(11,16,32,.16)';
    el.style.background = hex;
    el.style.setProperty('--ink', fg); el.style.setProperty('--ink-soft', fg);
    el.style.setProperty('--muted', fg2); el.style.setProperty('--line', line); el.style.setProperty('--line-2', line);
    el.classList.add('tinted');
    if (inp && document.activeElement !== inp) inp.value = hex;
    if (rst) rst.style.display = '';
  }
  // Reaplica los colores guardados a todas las fichas de Actividades y Solicitudes.
  function aplicarColoresFichas() {
    var mapa = DATA.prefColores || {};
    $all('#postsGrid [data-ficha], #solicitudesGrid [data-ficha]').forEach(function (el) {
      pintarFicha(el, mapa[el.getAttribute('data-ficha')] || '');
    });
  }
  // Persiste el color de una ficha (solo para el usuario actual) y refleja el cambio localmente.
  function guardarColorFichaUI(id, color) {
    if (!DATA.prefColores) DATA.prefColores = {};
    if (color) DATA.prefColores[id] = color; else delete DATA.prefColores[id];
    if (SESSION) gr('guardarColorFicha', SESSION, id, color).catch(function () {});
  }

  // -- Progreso (diseñador) --
  function abrirProgreso(id) {
    lkReset('prog');
    var t = (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === String(id); })[0];
    if (!t) return;
    $('#tlProgreso').textContent = 'Avance · ' + t.Titulo;
    $('#progresoId').value = id;
    // Selector de estado: solo las opciones que el rol puede asignar según el estado actual.
    var estadoActual = t.Estado_Tarea || 'Pendiente';
    var gestor = esGestorAvance();
    // Integrantes del área: solo registran avances mientras la producción está Pendiente o En progreso.
    if (!gestor && estadoActual !== 'Pendiente' && estadoActual !== 'En Progreso') {
      toast('La producción está "' + (ESTADO_LBL[estadoActual] || estadoActual) + '": solo coordinadores y administradores registran avances.', 'warn');
      return;
    }
    var permitidos = estadosPermitidosUI(PERFIL.rol, estadoActual, !!PERFIL.puedeAprobar);
    // Para roles que no son diseñador, si el estado actual no es asignable se muestra igual (solo lectura).
    if (PERFIL.rol !== 'Diseñador' && permitidos.indexOf(estadoActual) === -1) permitidos = [estadoActual].concat(permitidos);
    var valorSel = (permitidos.indexOf(estadoActual) !== -1) ? estadoActual : permitidos[0];
    var selEst = $('#fProgEstado');
    selEst.innerHTML = permitidos.map(function (e) {
      return '<option value="' + esc(e) + '"' + (e === valorSel ? ' selected' : '') + '>' + esc(ESTADO_LBL[e] || e) + '</option>';
    }).join('');
    selEst.value = valorSel;
    // Si no hay ningún cambio posible (p. ej. diseñador con la actividad ya avanzada), se bloquea el selector.
    selEst.disabled = permitidos.length <= 1;
    $('#fProgLTiktok').value = t.Link_TikTok || '';
    $('#fProgLInstagram').value = t.Link_Instagram || '';
    $('#fProgLFacebook').value = t.Link_Facebook || '';
    $('#fProgLYoutube').value = t.Link_YouTube || '';
    // "Acciones realizadas" siempre abre en blanco para escribir el avance nuevo;
    // la última acción registrada se muestra como referencia debajo del campo.
    $('#fProgAcciones').value = '';
    var ult = String(t.Acciones_Realizadas || '').trim();
    var notaUlt = $('#accUltimaNote');
    if (notaUlt) {
      notaUlt.innerHTML = ult ? '<i class="fa-solid fa-clock-rotate-left"></i> <span>Último avance: ' + esc(ult.length > 160 ? ult.slice(0, 160) + '…' : ult) + '</span>' : '';
      notaUlt.style.display = ult ? 'flex' : 'none';
    }
    $('#fProgDesc').value = t.Descripcion || '';
    // La descripción del post publicado solo la edita quien registró la actividad.
    var esCreador = String(t.Creado_Por) === String(PERFIL.id);
    var desc = $('#fProgDesc');
    desc.readOnly = !esCreador;
    desc.classList.toggle('is-readonly', !esCreador);
    if ($('#descLockNote')) $('#descLockNote').style.display = esCreador ? 'none' : 'flex';
    $('#fProgLink').value = t.Link_Post || '';
    portadaPend = null;
    videoPend = null;
    $('#previewVideo').innerHTML = t.Video_URL
      ? '<span class="vid-ok"><i class="fa-solid fa-circle-check"></i> Video cargado</span>' : '';
    $('#previewPortada').innerHTML = t.URL_Portada
      ? '<img src="' + esc(t.URL_Portada) + '" alt="portada actual" />' : '';
    // Secciones visibles según el rol y el estado de la producción.
    $('#ovProgreso').setAttribute('data-estado-actual', estadoActual);
    $('#wrapEstadoProg').style.display = gestor ? '' : 'none';
    $('#wrapPortadaProg').style.display = (gestor || estadoActual === 'En Progreso') ? '' : 'none';
    var nota = $('#progRolNote');
    if (gestor) {
      nota.style.display = 'none'; nota.innerHTML = '';
    } else {
      nota.innerHTML = estadoActual === 'Pendiente'
        ? '<i class="fa-solid fa-circle-info"></i> <span>Escribe las acciones realizadas. Al guardar tu avance, la producción pasará a <b>En progreso</b> y podrás cargar la portada.</span>'
        : '<i class="fa-solid fa-circle-info"></i> <span>Producción <b>En progreso</b>: registra tus acciones realizadas y, si ya la tienes, carga la portada (imagen).</span>';
      nota.style.display = 'flex';
    }
    actualizarVisibilidadVideo();
    abrir('ovProgreso');
  }
  function guardarProgreso() {
    var id = $('#progresoId').value;
    var data = {
      Estado_Tarea: $('#fProgEstado').value,
      Link_TikTok: $('#fProgLTiktok').value.trim(),
      Link_Instagram: $('#fProgLInstagram').value.trim(),
      Link_Facebook: $('#fProgLFacebook').value.trim(),
      Link_YouTube: $('#fProgLYoutube').value.trim(),
      Acciones_Realizadas: $('#fProgAcciones').value.trim(),
      Descripcion: $('#fProgDesc').value.trim(),
      Link_Post: $('#fProgLink').value.trim()
    };
    var lkProg = lkLeer('prog');
    if (lkProg.error) { toast(lkProg.error, 'warn'); return; }
    var gestorAv = esGestorAvance();
    if (!gestorAv) {
      // Integrante: solo envía su avance (acciones, descripción y portada); la tarea pasa a En progreso.
      if (!data.Acciones_Realizadas) { toast('Escribe las acciones realizadas en este avance.', 'warn'); $('#fProgAcciones').focus(); return; }
      data = { Estado_Tarea: 'En Progreso', Acciones_Realizadas: data.Acciones_Realizadas, Descripcion: data.Descripcion };
      data.Links = lkProg.links;
      if ($('#ovProgreso').getAttribute('data-estado-actual') !== 'En Progreso') portadaPend = null;
      videoPend = null;
    }
    data.Links = lkProg.links;                       // links de Drive para compartir materiales
    // Para publicar se exige al menos un enlace (principal o de alguna red).
    if (data.Estado_Tarea === 'Publicado') {
      var hayEnlace = [data.Link_Post, data.Link_TikTok, data.Link_Instagram, data.Link_Facebook, data.Link_YouTube]
        .some(function (x) { return String(x || '').trim() !== ''; });
      if (!hayEnlace) { toast('Agrega el enlace del post antes de pasar a Publicado.', 'warn'); return; }
    }
    if (portadaPend) {
      data.PortadaBase64 = portadaPend.base64;
      data.PortadaNombre = portadaPend.nombre;
      data.PortadaMime = portadaPend.mime;
    }
    var btn = $('#btnGuardarProgreso');
    var labelOrig = btn.innerHTML;
    btn.disabled = true;

    function guardar() {
      return gr('actualizarProgresoTarea', SESSION, id, data).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { cerrar('ovProgreso'); portadaPend = null; videoPend = null; refrescarPanel(false); }
      });
    }

    var cadena;
    if (videoPend) {
      // Video grande (hasta 150 MB): subida resumible directa a Drive, luego se guarda solo la referencia.
      var videoFileId = '';
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… 0%';
      cadena = gr('tokenSubidaDrive', SESSION).then(function (tk) {
        if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
        return subirVideoResumable(videoPend, tk.token, tk.folderId, function (pct) {
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… ' + pct + '%';
        });
      }).then(function (fileId) {
        videoFileId = fileId;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando…';
        return gr('finalizarArchivoDrive', SESSION, fileId, 'video');
      }).then(function (fin) {
        if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
        data.Video_ID = videoFileId;
        data.Video_URL = fin.url;
        return guardar();
      });
    } else {
      cadena = guardar();
    }
    cadena.catch(function (e) { toast((e && e.message) || 'No se pudo guardar el avance.', 'err'); })
      .then(function () { btn.disabled = false; btn.innerHTML = labelOrig; });
  }

  // -- Asignar --
  function abrirAsignar() {
    var esAdm = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
    $('#fAsigCliente').innerHTML = (DATA.clientes || []).filter(function (c) { return c.Estado !== 'Inactivo'; }).map(opt('ID', 'Nombre_Empresa')).join('') || '<option value="">(sin clientes)</option>';
    // Integrantes agrupados por área; los administradores también asignan a coordinadores sin área.
    var porArea = {}, orden = [];
    (DATA.disenadores || []).forEach(function (u) { var k = u.Area || 'Integrantes sin área'; if (!porArea[k]) { porArea[k] = []; orden.push(k); } porArea[k].push(u); });
    orden.sort();
    var html = orden.map(function (k) {
      return '<optgroup label="' + esc(etiquetaArea(k) || k) + '">' + porArea[k].map(function (u) { return '<option value="' + esc(u.ID) + '">' + esc(u.Nombre + (u.Cargo ? ' · ' + u.Cargo : '')) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    var coords = esAdm ? (DATA.coordsSinArea || []) : [];
    if (coords.length) html += '<optgroup label="Coordinadores sin área">' + coords.map(function (u) { return '<option value="' + esc(u.ID) + '">' + esc(u.Nombre) + ' · Coordinador</option>'; }).join('') + '</optgroup>';
    $('#fAsigDisenador').innerHTML = html || '<option value="">(sin integrantes)</option>';
    $('#tlAsignar').textContent = esAdm ? 'Asignar cliente' : 'Asignar cliente a un integrante';
    $('#lbAsigDis').textContent = esAdm ? 'Integrante o coordinador' : 'Integrante de tu área';
    $('#asigNota').innerHTML = esAdm
      ? '<i class="fa-solid fa-circle-info"></i> Los coordinadores sin área crean producciones de sus clientes asignados y las envían a un Jefe de Área o a un integrante con permiso asignado al mismo cliente.'
      : '<i class="fa-solid fa-circle-info"></i> Como ' + (PERFIL.esAsistenteArea ? 'Asistente' : 'Jefe') + ' del área asignas clientes a los integrantes de tu equipo.';
    abrir('ovAsignar');
  }
  function guardarAsignacion() {
    bloquear('#btnGuardarAsignacion', gr('asignarCliente', SESSION, $('#fAsigDisenador').value, $('#fAsigCliente').value))
      .then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { cerrar('ovAsignar'); refrescarPanel(false); }
      }).catch(errToast);
  }

  // -- Solicitud --
  // Normaliza para búsqueda (minúsculas, sin acentos).
  function _q(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  /* ---- Nueva solicitud ----
   * Desde "Nueva solicitud": uno o varios destinatarios (sin producción).
   * Desde el botón "Solicitudes" de una producción: queda vinculada a ella, sin destinatarios; la ven
   * todos los que pueden ver esa producción en su panel. */
  var SOL_NEW = { tarea: '', dest: {} };
  function _grupoDest(d) { return esAdminRolNombre(d.Rol) ? 'Administración' : d.Rol === 'Coordinador' ? 'Coordinadores' : 'Integrantes'; }
  function destSolPorId(id) { return (DATA.destinatarios || []).filter(function (d) { return String(d.ID) === String(id); })[0] || null; }
  function pintarDestinosSol() {
    var list = $('#fSolDestinos'); if (!list) return;
    var dest = DATA.destinatarios || [], f = _q($('#fSolBuscarDest').value);
    var vis = dest.filter(function (d) { return !f || _q(d.Nombre + ' ' + (d.Cargo || '') + ' ' + d.Rol).indexOf(f) !== -1; });
    var sel = function (d) { return !!SOL_NEW.dest[String(d.ID)]; };
    var html = '';
    ['Administración', 'Coordinadores', 'Integrantes'].forEach(function (g) {
      var arr = vis.filter(function (d) { return _grupoDest(d) === g; });
      if (!arr.length) return;
      var todos = arr.every(sel);
      html += '<div class="dest-grupo"><span>' + g + ' <small>' + arr.length + '</small></span>' +
        (arr.length > 1 ? '<button type="button" class="dest-todos" data-destgrupo="' + g + '">' + (todos ? 'Quitar todos' : 'Elegir todos') + '</button>' : '') + '</div>' +
        arr.map(function (d) {
          return '<label class="dest-op' + (sel(d) ? ' on' : '') + '"><input type="checkbox" value="' + esc(d.ID) + '"' + (sel(d) ? ' checked' : '') + ' />' +
            miniAv(d.Foto, d.Nombre) + '<span><b>' + esc(d.Nombre) + '</b><small>' + esc(d.Cargo || d.Rol) + '</small></span>' +
            '<i class="fa-solid fa-check dest-tick"></i></label>';
        }).join('');
    });
    var top = list.scrollTop;
    list.innerHTML = dest.length ? (html || '<div class="dest-vacio"><i class="fa-solid fa-magnifying-glass"></i> Sin coincidencias.</div>')
                                 : '<div class="dest-vacio"><i class="fa-solid fa-user-slash"></i> No tienes destinatarios disponibles.</div>';
    list.scrollTop = top;
    pintarDestSel();
  }
  function pintarDestSel() {
    var box = $('#solDestSel'); if (!box) return;
    var ids = Object.keys(SOL_NEW.dest);
    box.innerHTML = ids.length
      ? '<span class="dest-cuenta">' + ids.length + (ids.length === 1 ? ' destinatario' : ' destinatarios') + '</span>' + ids.map(function (id) {
          var d = destSolPorId(id) || { Nombre: id };
          return '<span class="dest-chip">' + miniAv(d.Foto, d.Nombre) + '<span>' + esc(d.Nombre) + '</span>' +
            '<button type="button" data-destquitar="' + esc(id) + '" aria-label="Quitar a ' + esc(d.Nombre) + '"><i class="fa-solid fa-xmark"></i></button></span>';
        }).join('')
      : '<span class="dest-ph"><i class="fa-regular fa-user"></i> Elige uno o varios destinatarios de la lista.</span>';
  }
  function conectarDestinosSol() {
    var list = $('#fSolDestinos'), box = $('#solDestSel'); if (!list) return;
    $('#fSolBuscarDest').addEventListener('input', pintarDestinosSol);
    list.addEventListener('change', function (e) {
      var i = e.target; if (!i || i.type !== 'checkbox') return;
      if (i.checked) SOL_NEW.dest[String(i.value)] = true; else delete SOL_NEW.dest[String(i.value)];
      pintarDestinosSol();
    });
    list.addEventListener('click', function (e) {
      var g = e.target.closest('[data-destgrupo]'); if (!g) return;
      var grupo = g.getAttribute('data-destgrupo'), f = _q($('#fSolBuscarDest').value);
      var arr = (DATA.destinatarios || []).filter(function (d) { return _grupoDest(d) === grupo && (!f || _q(d.Nombre + ' ' + (d.Cargo || '') + ' ' + d.Rol).indexOf(f) !== -1); });
      var todos = arr.every(function (d) { return SOL_NEW.dest[String(d.ID)]; });
      arr.forEach(function (d) { if (todos) delete SOL_NEW.dest[String(d.ID)]; else SOL_NEW.dest[String(d.ID)] = true; });
      pintarDestinosSol();
    });
    box.addEventListener('click', function (e) {
      var q = e.target.closest('[data-destquitar]'); if (!q) return;
      delete SOL_NEW.dest[String(q.getAttribute('data-destquitar'))];
      pintarDestinosSol();
    });
  }
  function tareaUIporId(id) { return (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === String(id); })[0] || null; }
  // ¿Puede el usuario pedir algo sobre esta producción? ('' = sí). El servidor confirma con la misma regla.
  function motivoNoSolicitar(t) {
    if (!t) return 'Producción no disponible.';
    var est = t.Estado_Tarea || 'Pendiente';
    if (est === EST_POR_APROBAR) return 'La producción aún está pendiente de aprobación.';
    if (est === 'Publicado') return 'No se pueden hacer solicitudes a producciones ya publicadas.';
    if ((est === 'Finalizado' || est === 'Aprobado') && !esGestorAvance()) return 'Esta producción está "' + est + '": solo coordinadores y administradores pueden hacerle solicitudes.';
    return '';
  }
  function pintarSolProd(t) {
    $('#solProdBox').innerHTML = '<div class="sol-prod-vinc">' +
      '<div class="sol-prod-top"><span class="sol-prod-ic"><i class="fa-solid fa-photo-film"></i></span><div class="sol-prod-txt"><small>Vinculada a la producción</small><b>' + esc(t.Titulo) + '</b>' +
        '<span class="sol-prod-cli"><span><i class="fa-solid fa-building"></i> ' + esc(t.Cliente || '—') + '</span>' +
        (t.AreaTarea ? '<span><i class="fa-solid fa-sitemap"></i> ' + esc(etiquetaArea(t.AreaTarea)) + '</span>' : '') + '</span></div></div>' +
      '<p class="sol-prod-nota"><i class="fa-solid fa-users"></i><span>No necesitas elegir destinatarios: la verán todos los que pueden ver esta producción en su panel (también en Solicitudes internas, con su cliente), y cualquiera de ellos puede comentarla y darle respuesta.</span></p>' +
      '<div class="tarea-vis sol-prod-vis" id="solProdVis">' + htmlVisTarea(t.ID_Tarea, true) + '</div></div>';
    cargarVisTarea(t);
  }
  function abrirSolicitud(idTarea) {
    idTarea = (typeof idTarea === 'string' || typeof idTarea === 'number') ? String(idTarea) : '';
    var t = idTarea ? tareaUIporId(idTarea) : null;
    if (idTarea) {
      var mot = motivoNoSolicitar(t);
      if (mot) { toast(mot, 'warn'); return; }
    }
    SOL_NEW = { tarea: t ? String(t.ID_Tarea) : '', dest: {} };
    $('#tlSolicitud').innerHTML = t ? '<i class="fa-solid fa-paper-plane"></i> Nueva solicitud de la producción' : 'Nueva solicitud interna';
    $('#solParaWrap').style.display = t ? 'none' : '';
    $('#solProdBox').style.display = t ? '' : 'none';
    if (t) pintarSolProd(t);
    else { $('#solProdBox').innerHTML = ''; $('#fSolBuscarDest').value = ''; pintarDestinosSol(); }
    $('#fSolAsunto').value = ''; $('#fSolDesc').value = '';
    imgsSolPend = []; videoSolPend = null;
    galeriaImagenes(imgsSolPend, 'galSolImg'); $('#previewSolVid').innerHTML = '';
    lkReset('solnew');
    abrir('ovSolicitud');
    var b = $('#ovSolicitud .mbody'); if (b) b.scrollTop = 0;
  }

  // ---- Galería de imágenes (hasta 10, cada una con comentario) ----
  function galeriaImagenes(arr, contId) {
    var c = $('#' + contId);
    if (!c) return;
    c.innerHTML = arr.map(function (im, i) {
      return '<div class="img-item">' +
        '<img src="' + im.dataUrl + '" alt="imagen" />' +
        '<input type="text" class="img-coment" placeholder="Comentario (opcional)" value="' + esc(im.comentario || '') + '" data-ci="' + i + '" maxlength="140" />' +
        '<button type="button" class="img-del" data-di="' + i + '" title="Quitar"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
    $all('.img-coment', c).forEach(function (inp) {
      inp.oninput = function () { arr[+inp.getAttribute('data-ci')].comentario = inp.value; };
    });
    $all('.img-del', c).forEach(function (b) {
      b.onclick = function () { arr.splice(+b.getAttribute('data-di'), 1); galeriaImagenes(arr, contId); };
    });
  }

  function agregarImagenesA(arr, files, contId) {
    if (!files || !files.length) return;
    if (arr.length >= 10) { toast('Máximo 10 imágenes.', 'err'); return; }
    Array.prototype.slice.call(files).forEach(function (file) {
      if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('"' + file.name + '" supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); return; }
      var reader = new FileReader();
      reader.onload = function (e) {
        if (arr.length >= 10) { toast('Solo se permiten 10 imágenes.', 'err'); return; }
        arr.push({ base64: String(e.target.result).split(',')[1], nombre: file.name, mime: file.type || 'image/png', dataUrl: e.target.result, comentario: '' });
        galeriaImagenes(arr, contId);
      };
      reader.readAsDataURL(file);
    });
  }

  // Sube las imágenes pendientes (una llamada por imagen) y devuelve [{url, comentario}].
  function subirImagenesPend(arr, onProgress) {
    if (!arr.length) return Promise.resolve([]);
    var total = arr.length, hechas = 0;
    return Promise.all(arr.map(function (im) {
      return gr('subirImagenSolicitud', SESSION, im.base64, im.nombre, im.mime).then(function (r) {
        hechas++; if (onProgress) onProgress(Math.round(hechas / total * 100));
        if (!r || !r.ok) throw new Error('No se pudo subir una imagen.');
        return { url: r.url, comentario: im.comentario || '' };
      });
    }));
  }

  function elegirVideoSol(file) {
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    videoSolPend = file; // guardamos el archivo y se sube directo a Drive (subida resumible)
    $('#previewSolVid').innerHTML = '<span class="vid-chip"><i class="fa-solid fa-circle-check"></i> ' + esc(file.name) + ' · ' + (file.size / 1048576).toFixed(1) + ' MB</span>';
  }

  // Sube un archivo grande directamente a Drive usando subida resumible (init + PUT con progreso).
  function subirVideoResumable(file, accessToken, folderId, onProgress) {
    return new Promise(function (resolve, reject) {
      var meta = { name: file.name, parents: [folderId] };
      fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + accessToken, 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(meta)
      }).then(function (res) {
        if (!res.ok) { reject(new Error('No se pudo iniciar la subida (' + res.status + ').')); return; }
        var sessionUrl = res.headers.get('Location');
        if (!sessionUrl) { reject(new Error('Drive no devolvió la sesión de subida.')); return; }
        var xhr = new XMLHttpRequest();
        xhr.open('PUT', sessionUrl, true);
        xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
        if (xhr.upload && onProgress) {
          xhr.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
        }
        xhr.onload = function () {
          if (xhr.status >= 200 && xhr.status < 300) {
            try { resolve(JSON.parse(xhr.responseText).id); }
            catch (e) { reject(new Error('Respuesta de Drive no válida.')); }
          } else { reject(new Error('Error al subir el video (' + xhr.status + ').')); }
        };
        xhr.onerror = function () { reject(new Error('Fallo de red durante la subida del video.')); };
        xhr.send(file);
      }).catch(reject);
    });
  }

  function guardarSolicitud() {
    var btn = $('#btnGuardarSolicitud');
    var idT = SOL_NEW.tarea, ids = Object.keys(SOL_NEW.dest);
    if (!idT && !ids.length) { toast('Selecciona al menos un destinatario.', 'warn'); return; }
    if (!$('#fSolAsunto').value.trim()) { toast('Escribe el asunto de la solicitud.', 'warn'); $('#fSolAsunto').focus(); return; }
    var lkS = lkLeer('solnew');
    if (lkS.error) { toast(lkS.error, 'warn'); return; }
    var adj = { Links: lkS.links };
    var labelOrig = btn.innerHTML;
    btn.disabled = true;

    function crear() {
      return gr('crearSolicitud', SESSION, idT ? '' : ids, $('#fSolAsunto').value.trim(), $('#fSolDesc').value.trim(), idT, adj)
        .then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err');
          if (!r.ok) return;
          cerrar('ovSolicitud'); refrescarPanel(false);
          // Creada desde la producción: su lista de solicitudes se actualiza al instante.
          if (idT && idActSolAct === idT && $('#ovSolActividad').classList.contains('show')) abrirSolsActividad(idT);
        });
    }

    // 1) subir imágenes → 2) subir video resumible → 3) crear solicitud
    var cadena = subirImagenesPend(imgsSolPend, function (pct) {
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo imágenes… ' + pct + '%';
    }).then(function (imgs) {
      if (imgs.length) adj.Imagenes = imgs;
      if (!videoSolPend) return crear();
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… 0%';
      return gr('tokenSubidaDrive', SESSION).then(function (tk) {
        if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
        return subirVideoResumable(videoSolPend, tk.token, tk.folderId, function (pct) {
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… ' + pct + '%';
        });
      }).then(function (fileId) {
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando…';
        return gr('finalizarArchivoDrive', SESSION, fileId, 'video');
      }).then(function (fin) {
        if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
        adj.Video_URL = fin.url;
        return crear();
      });
    });

    cadena.catch(function (e) { toast((e && e.message) || 'No se pudo enviar la solicitud.', 'err'); })
      .then(function () { btn.disabled = false; btn.innerHTML = labelOrig; });
  }
  function elegirVideoReab(file) {
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    videoReabPend = file;
    $('#previewReabVid').innerHTML = '<span class="vid-chip"><i class="fa-solid fa-circle-check"></i> ' + esc(file.name) + ' · ' + (file.size / 1048576).toFixed(1) + ' MB</span>';
  }

  function guardarReabrir() {
    var btn = $('#btnGuardarReabrir');
    var id = $('#reabrirId').value;
    var nota = $('#fReabrirNota').value.trim();
    var adj = {};
    var labelOrig = btn.innerHTML;
    btn.disabled = true;

    function reabrir() {
      return gr('reabrirSolicitud', SESSION, id, nota, adj).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { cerrar('ovReabrir'); refrescarPanel(false); }
      });
    }

    var cadena = subirImagenesPend(imgsReabPend, function (pct) {
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo imágenes… ' + pct + '%';
    }).then(function (imgs) {
      if (imgs.length) adj.Imagenes = imgs;
      if (!videoReabPend) return reabrir();
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… 0%';
      return gr('tokenSubidaDrive', SESSION).then(function (tk) {
        if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
        return subirVideoResumable(videoReabPend, tk.token, tk.folderId, function (pct) {
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… ' + pct + '%';
        });
      }).then(function (fileId) {
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando…';
        return gr('finalizarArchivoDrive', SESSION, fileId, 'video');
      }).then(function (fin) {
        if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
        adj.Video_URL = fin.url;
        return reabrir();
      });
    });
    cadena.catch(function (e) { toast((e && e.message) || 'No se pudo reabrir la solicitud.', 'err'); })
      .then(function () { btn.disabled = false; btn.innerHTML = labelOrig; });
  }

  // -- Detalle (cliente) --
  // Íconos de las redes que tienen enlace registrado; cada uno abre la publicación en una pestaña nueva.
  function redesLinks(o) {
    var redes = [
      { k: 'Link_TikTok', cls: 'rl-tk', ic: 'fa-tiktok' },
      { k: 'Link_Instagram', cls: 'rl-ig', ic: 'fa-instagram' },
      { k: 'Link_Facebook', cls: 'rl-fb', ic: 'fa-facebook-f' },
      { k: 'Link_YouTube', cls: 'rl-yt', ic: 'fa-youtube' }
    ];
    var items = redes.filter(function (r) { return o[r.k]; }).map(function (r) {
      return '<a class="rl ' + r.cls + '" href="' + esc(o[r.k]) + '" target="_blank" rel="noopener" title="Ver publicación"><i class="fa-brands ' + r.ic + '"></i></a>';
    });
    return items.length ? '<span class="redes-links">' + items.join('') + '</span>' : '';
  }

  // Visores de adjuntos: imagen (se amplía al tocar) y reproductor de video.
  // Botones de adjuntos: abren una ventana emergente con el visor de imagen o el reproductor de video.
  // Botón que abre la galería de imágenes (1..10) en el visor emergente.
  function botonImagenes(imgs, key) {
    if (!imgs || !imgs.length) return '';
    _imgStore[key] = imgs;
    var label = imgs.length === 1 ? 'Ver imagen' : 'Ver imágenes (' + imgs.length + ')';
    return '<button class="btn btn-ghost btn-sm" data-vergal="' + esc(key) + '"><i class="fa-solid fa-image"></i> ' + label + '</button>';
  }

  function adjuntosViewer(s) {
    var btns = botonImagenes(s.Imagenes, s.ID_Solicitud + '_o');
    if (s.Video_URL) btns += miniVideo(s.Video_URL);
    return btns ? '<div class="adjuntos-btns">' + btns + '</div>' : '';
  }

  function _driveIdUrl(url) {
    url = String(url || '');
    var m = url.match(/[?&]id=([^&]+)/); if (m) return m[1];
    m = url.match(/\/file\/d\/([^/]+)/); if (m) return m[1];
    return '';
  }

  /* ===================== ARCHIVOS DE DRIVE · VISOR RÁPIDO =====================
   * - Tras cada carga del panel se consulta en UNA llamada (y en segundo plano) si los videos e imágenes
   *   adjuntos siguen existiendo. Al tocar "Ver video" o una imagen ya se sabe: si no existe, solo aparece
   *   una alerta emergente; si existe, se abre al instante.
   * - Videos: reproductor nativo (<video>) que descarga directamente el archivo de Drive y empieza a
   *   reproducir mientras carga, con la miniatura de portada de fondo. Si Drive no permite la reproducción
   *   directa (archivos de más de ~95 MB o recién subidos), se usa automáticamente el reproductor de Drive. */
  var ARCH = {}, ARCH_TTL = 5 * 60 * 1000, archTimer = 0, visorSeq = 0, posterPrecargado = {};
  function estadoArchivo(id) { var e = ARCH[id]; return (e && Date.now() - e.t < ARCH_TTL) ? e : null; }
  function consultarArchivos(ids, forzar) {
    var pend = [];
    (ids || []).forEach(function (id) { if (id && pend.indexOf(id) === -1 && (forzar || !estadoArchivo(id))) pend.push(id); });
    if (!pend.length || !SESSION) return Promise.resolve();
    return gr('estadoArchivosDrive', SESSION, pend.slice(0, 60)).then(function (r) {
      if (r && r.ok && r.archivos) Object.keys(r.archivos).forEach(function (id) { ARCH[id] = Object.assign({ t: Date.now() }, r.archivos[id]); });
    });
  }
  function posterVideo(id) { return id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1280' : ''; }
  // IDs de los videos e imágenes adjuntos del panel (producciones y solicitudes).
  function idsMediosPanel() {
    var vids = [], imgs = [];
    function v(u) { var id = _driveIdUrl(u); if (id && vids.indexOf(id) === -1) vids.push(id); }
    function im(u) { var id = _driveIdUrl(u); if (id && imgs.indexOf(id) === -1) imgs.push(id); }
    (DATA.tareas || []).slice().sort(function (a, b) { return String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || '')); })
      .forEach(function (t) { if (t.Video_URL) v(t.Video_URL); if (t.URL_Portada) im(t.URL_Portada); });
    (DATA.solicitudes || []).forEach(function (s) {
      [s.Video_URL, s.Resp_Video_URL, s.Reab_Video_URL].forEach(function (u) { if (u) v(u); });
      [s.Imagenes, s.Resp_Imagenes, s.Reab_Imagenes].forEach(function (l) { (l || []).forEach(function (x) { if (x && x.url) im(x.url); }); });
    });
    return { videos: vids, imagenes: imgs };
  }
  function programarPrecargaArchivos() {
    if (!PERFIL) return;
    clearTimeout(archTimer);
    archTimer = setTimeout(function () {
      var m = idsMediosPanel();
      consultarArchivos(m.videos.concat(m.imagenes).slice(0, 60)).then(function () {
        // Miniaturas de los videos más recientes en caché del navegador: el reproductor las muestra al instante.
        m.videos.slice(0, 8).forEach(function (id) {
          var e = estadoArchivo(id);
          if (e && e.ok && !posterPrecargado[id]) { posterPrecargado[id] = true; var im = new Image(); im.src = posterVideo(id); }
        });
      }).catch(function () {});
    }, 1500);
  }
  // Alerta emergente.
  function alerta(titulo, texto, icono) {
    $('#alertaTitulo').textContent = titulo;
    $('#alertaTexto').textContent = texto || '';
    $('#alertaIc').innerHTML = '<i class="fa-solid ' + (icono || 'fa-circle-info') + '"></i>';
    abrir('ovAlerta');
    setTimeout(function () { try { $('#btnAlertaOk').focus(); } catch (e) {} }, 50);
  }
  function alertaArchivoNoExiste(tipo) {
    alerta(tipo === 'video' ? 'El video ya no existe' : tipo === 'imagenes' ? 'Las imágenes ya no existen' : 'La imagen ya no existe',
      'El archivo fue eliminado de Drive y ya no se puede abrir.' + (tipo === 'video' ? ' (Los videos se eliminan automáticamente al publicar la producción o al liberar los adjuntos de una solicitud).' : ''),
      'fa-file-circle-xmark');
  }
  // Verifica (casi siempre ya precargado) y luego abre; si no existe, solo muestra la alerta.
  function conArchivo(ids, tipo, abrirFn, btn) {
    ids = (ids || []).filter(String);
    if (!ids.length) { abrirFn(); return; }
    function decidir() {
      var vivos = ids.filter(function (id) { var e = estadoArchivo(id); return !e || e.ok; });
      if (!vivos.length) { alertaArchivoNoExiste(tipo); return; }
      abrirFn(vivos);
    }
    if (ids.every(function (id) { return !!estadoArchivo(id); })) { decidir(); return; }
    var orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Abriendo…'; }
    consultarArchivos(ids).then(decidir, function () { abrirFn(ids); })
      .then(function () { if (btn) { btn.disabled = false; btn.innerHTML = orig; } });
  }

  function verGaleriaModal(key, btn) {
    var imgs = _imgStore[key] || [];
    var ids = imgs.map(function (im) { return _driveIdUrl(im.url); });
    conArchivo(ids, imgs.length > 1 ? 'imagenes' : 'imagen', function (vivos) {
      var lista = imgs.filter(function (im) { var id = _driveIdUrl(im.url); return !id || !vivos || vivos.indexOf(id) !== -1; });
      var faltan = imgs.length - lista.length;
      var seq = ++visorSeq;
      $('#tlVisor').innerHTML = '<i class="fa-solid fa-image"></i> ' + (lista.length > 1 ? 'Imágenes adjuntas (' + lista.length + ')' : 'Imagen adjunta');
      $('#bodyVisor').innerHTML = (faltan ? '<p class="visor-aviso"><i class="fa-solid fa-triangle-exclamation"></i> ' + faltan + (faltan === 1 ? ' imagen ya no existe y no se muestra.' : ' imágenes ya no existen y no se muestran.') + '</p>' : '') +
        '<div class="visor-gal">' + lista.map(function (im) {
          return '<figure class="visor-figure cargando"><a href="' + esc(im.url) + '" target="_blank" rel="noopener" title="Abrir en pestaña nueva"><img src="' + esc(im.url) + '" alt="imagen adjunta" decoding="async" /></a>' +
            (im.c ? '<figcaption>' + esc(im.c) + '</figcaption>' : '') + '</figure>';
        }).join('') + '</div>';
      prepararImagenesVisor(seq, imgs.length > 1 ? 'imagenes' : 'imagen');
      $('#footVisor').innerHTML = '<button class="btn btn-primary" data-cerrarvisor>Cerrar</button>';
      enlazarCierreVisor();
      abrir('ovVisor');
    }, btn);
  }
  // Las imágenes aparecen con un fundido al cargar; si alguna falla se marca, y si fallan todas, solo queda la alerta.
  function prepararImagenesVisor(seq, tipo) {
    var figs = $all('#bodyVisor .visor-figure'), fallidas = 0;
    figs.forEach(function (f) {
      var img = f.querySelector('img'); if (!img) return;
      function listo() { f.classList.remove('cargando'); }
      function fallo() {
        if (seq !== visorSeq) return;
        fallidas++;
        f.classList.remove('cargando'); f.classList.add('no-existe');
        f.innerHTML = '<div class="visor-falta"><i class="fa-solid fa-file-circle-xmark"></i><span>Esta imagen ya no existe</span></div>';
        if (fallidas === figs.length) { cerrarVisor(); alertaArchivoNoExiste(tipo); }
      }
      if (img.complete && img.naturalWidth) listo(); else if (img.complete && !img.naturalWidth && img.src) fallo();
      img.addEventListener('load', listo); img.addEventListener('error', fallo);
    });
  }

  // Muestra la portada (imagen) de una producción en el visor.
  function verPortadaModal(url, titulo, btn) {
    if (!url) return;
    conArchivo([_driveIdUrl(url)], 'imagen', function () {
      var seq = ++visorSeq;
      $('#tlVisor').innerHTML = '<i class="fa-solid fa-image"></i> Portada' + (titulo ? ' · ' + esc(titulo) : '');
      $('#bodyVisor').innerHTML = '<div class="visor-gal"><figure class="visor-figure visor-portada cargando"><img src="' + esc(url) + '" alt="portada de la producción" decoding="async" /></figure></div>';
      prepararImagenesVisor(seq, 'imagen');
      $('#footVisor').innerHTML = '<a class="btn btn-ghost" href="' + esc(url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-up-right-from-square"></i> Abrir en pestaña nueva</a>' +
        '<button class="btn btn-primary" data-cerrarvisor>Cerrar</button>';
      enlazarCierreVisor();
      abrir('ovVisor');
    }, btn);
  }

  function verVideoModal(previewUrl, btn) {
    var id = _driveIdUrl(previewUrl);
    conArchivo([id], 'video', function () { reproducirVideo(previewUrl, id ? estadoArchivo(id) : null); }, btn);
  }
  function reproducirVideo(previewUrl, est) {
    var id = _driveIdUrl(previewUrl);
    var seq = ++visorSeq;
    var viewUrl = id ? 'https://drive.google.com/file/d/' + id + '/view' : previewUrl;
    var poster = posterVideo(id);
    $('#tlVisor').innerHTML = '<i class="fa-solid fa-circle-play"></i> Video';
    $('#bodyVisor').innerHTML = '<div class="visor-vid" id="visorVid">' +
        (poster ? '<div class="vv-poster" style="background-image:url(\'' + esc(poster) + '\')"></div>' : '') +
        '<div class="vv-cargando" id="vvCargando"><span class="vv-spin"></span><span id="vvTexto">Preparando video…</span></div>' +
      '</div>';
    $('#footVisor').innerHTML = '<a class="btn btn-ghost" href="' + esc(viewUrl) + '" target="_blank" rel="noopener"><i class="fa-solid fa-up-right-from-square"></i> Abrir en pestaña nueva</a>' +
      '<button class="btn btn-primary" data-cerrarvisor>Cerrar</button>';
    enlazarCierreVisor();
    abrir('ovVisor');
    var grande = est && est.size && est.size > 95 * 1024 * 1024;
    if (!id) { usarIframeVideo(seq, previewUrl); return; }
    if (grande) { usarIframeVideo(seq, 'https://drive.google.com/file/d/' + id + '/preview'); return; }
    usarVideoNativo(seq, id, poster);
  }
  function visorVigente(seq) { return seq === visorSeq && $('#ovVisor').classList.contains('show') && $('#visorVid'); }
  function ocultarCargaVideo() { var c = $('#vvCargando'); if (c) c.classList.add('oculto'); var p = $('#visorVid .vv-poster'); if (p) p.classList.add('oculto'); }
  // Reproductor nativo: empieza a reproducir apenas llegan los primeros datos (descarga progresiva).
  function usarVideoNativo(seq, id, poster) {
    var cont = $('#visorVid'); if (!cont) return;
    var v = document.createElement('video');
    v.className = 'vv-video';
    v.controls = true; v.preload = 'auto'; v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('controlslist', 'nodownload');
    if (poster) v.poster = poster;
    var listo = false, caido = false;
    function alListo() {
      if (listo || !visorVigente(seq)) return;
      listo = true; ocultarCargaVideo();
      try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
    function alFallar() {
      if (caido || listo || !visorVigente(seq)) return;
      caido = true;
      try { v.removeAttribute('src'); v.load(); } catch (e) {}
      // ¿Se eliminó mientras tanto? Se consulta de nuevo (sin caché local).
      consultarArchivos([id], true).then(function () {
        if (!visorVigente(seq)) return;
        var e = estadoArchivo(id);
        if (e && !e.ok) { cerrarVisor(); alertaArchivoNoExiste('video'); return; }
        if (v.parentNode) v.parentNode.removeChild(v);
        usarIframeVideo(seq, 'https://drive.google.com/file/d/' + id + '/preview');
      }, function () { if (visorVigente(seq)) usarIframeVideo(seq, 'https://drive.google.com/file/d/' + id + '/preview'); });
    }
    v.addEventListener('loadeddata', alListo);
    v.addEventListener('canplay', alListo);
    v.addEventListener('error', alFallar);
    v.addEventListener('waiting', function () { if (listo) { var c = $('#vvCargando'); if (c) { c.classList.remove('oculto'); c.classList.add('sutil'); } } });
    v.addEventListener('playing', function () { var c = $('#vvCargando'); if (c) c.classList.add('oculto'); });
    cont.appendChild(v);
    v.src = 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id);
    // Si Drive no entrega el archivo directamente en unos segundos, se pasa a su reproductor.
    setTimeout(function () { if (!listo && !caido && visorVigente(seq) && v.readyState < 2) alFallar(); }, 9000);
  }
  function usarIframeVideo(seq, src) {
    var cont = $('#visorVid'); if (!cont || !visorVigente(seq)) return;
    var t = $('#vvTexto'); if (t) t.textContent = 'Abriendo el reproductor de Drive…';
    var f = document.createElement('iframe');
    f.className = 'vv-iframe'; f.allow = 'autoplay; fullscreen'; f.setAttribute('allowfullscreen', '');
    f.addEventListener('load', function () { if (visorVigente(seq)) ocultarCargaVideo(); });
    f.src = src;
    cont.appendChild(f);
  }
  // Miniatura de video (detalle de producción y solicitudes): portada + botón de reproducir.
  function miniVideo(url, etiqueta) {
    var id = _driveIdUrl(url);
    return '<button type="button" class="vid-tile" data-vervid="' + esc(url) + '"' + (id ? ' style="--thumb:url(\'' + esc(posterVideo(id)) + '\')"' : '') + '>' +
      '<span class="vt-play"><i class="fa-solid fa-play"></i></span><span class="vt-lbl">' + esc(etiqueta || 'Ver video') + '</span></button>';
  }

  // Cierra el visor y vacía el cuerpo (detiene la reproducción y la descarga del video).
  function cerrarVisor() {
    visorSeq++;
    $all('#bodyVisor video').forEach(function (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} });
    cerrar('ovVisor'); $('#bodyVisor').innerHTML = ''; $('#footVisor').innerHTML = '';
  }
  function enlazarCierreVisor() {
    $all('[data-cerrarvisor]', $('#ovVisor')).forEach(function (b) { b.onclick = cerrarVisor; });
  }

  // Enlaza los botones "Ver imágenes" (galería) / "Ver video" dentro de un contenedor.
  function enlazarVisores(cont) {
    $all('[data-vergal]', cont).forEach(function (b) { b.onclick = function () { verGaleriaModal(b.getAttribute('data-vergal'), b); }; });
    $all('[data-vervid]', cont).forEach(function (b) { b.onclick = function () { verVideoModal(b.getAttribute('data-vervid'), b); }; });
  }

  // ---- Atender solicitud con respuesta (comentario + imagen + video) ----
  function abrirAtender(id) {
    $('#atenderId').value = id;
    $('#fAtComentario').value = '';
    imgsAtPend = []; videoAtPend = null;
    galeriaImagenes(imgsAtPend, 'galAtImg'); $('#previewAtVid').innerHTML = '';
    abrir('ovAtender');
  }

  function elegirVideoAt(file) {
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    videoAtPend = file;
    $('#previewAtVid').innerHTML = '<span class="vid-chip"><i class="fa-solid fa-circle-check"></i> ' + esc(file.name) + ' · ' + (file.size / 1048576).toFixed(1) + ' MB</span>';
  }

  function confirmarAtender() {
    var btn = $('#btnConfirmarAtender');
    var id = $('#atenderId').value;
    var resp = { Comentario: $('#fAtComentario').value.trim() };
    var labelOrig = btn.innerHTML;
    btn.disabled = true;

    function atender() {
      return gr('atenderSolicitud', SESSION, id, resp).then(function (r) {
        toast(r.msg, r.ok ? 'ok' : 'err');
        if (r.ok) { cerrar('ovAtender'); refrescarPanel(false); if ($('#ovSolActividad').classList.contains('show')) abrirSolsActividad(idActSolAct); }
      });
    }

    var cadena = subirImagenesPend(imgsAtPend, function (pct) {
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo imágenes… ' + pct + '%';
    }).then(function (imgs) {
      if (imgs.length) resp.Imagenes = imgs;
      if (!videoAtPend) return atender();
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… 0%';
      return gr('tokenSubidaDrive', SESSION).then(function (tk) {
        if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
        return subirVideoResumable(videoAtPend, tk.token, tk.folderId, function (pct) {
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo video… ' + pct + '%';
        });
      }).then(function (fileId) {
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando…';
        return gr('finalizarArchivoDrive', SESSION, fileId, 'video');
      }).then(function (fin) {
        if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
        resp.Video_URL = fin.url;
        return atender();
      });
    });
    cadena.catch(function (e) { toast((e && e.message) || 'No se pudo atender la solicitud.', 'err'); })
      .then(function () { btn.disabled = false; btn.innerHTML = labelOrig; });
  }

  // Vista de la respuesta del destinatario (comentario + botones de visor).
  function respuestaViewer(s) {
    var tieneImgs = s.Resp_Imagenes && s.Resp_Imagenes.length;
    if (!s.Resp_Comentario && !tieneImgs && !s.Resp_Video_URL) return '';
    var html = '<div class="resp-box"><div class="resp-head"><i class="fa-solid fa-reply"></i> Respuesta del destinatario</div>';
    if (s.Resp_Comentario) html += '<p class="resp-txt">' + esc(s.Resp_Comentario) + '</p>';
    var btns = botonImagenes(s.Resp_Imagenes, s.ID_Solicitud + '_r');
    if (s.Resp_Video_URL) btns += miniVideo(s.Resp_Video_URL);
    if (btns) html += '<div class="adjuntos-btns">' + btns + '</div>';
    return html + '</div>';
  }

  // Botones de los adjuntos que el remitente añadió al reabrir (devolver) la solicitud.
  function reaperturaViewer(s) {
    var tieneImgs = s.Reab_Imagenes && s.Reab_Imagenes.length;
    if (!tieneImgs && !s.Reab_Video_URL) return '';
    var btns = botonImagenes(s.Reab_Imagenes, s.ID_Solicitud + '_b');
    if (s.Reab_Video_URL) btns += miniVideo(s.Reab_Video_URL);
    return '<div class="adjuntos-btns">' + btns + '</div>';
  }

  // Descarga el video de una solicitud atendida y, tras confirmar, libera los adjuntos de Drive.
  function descargarVideoSolicitud(id, cual) {
    gr('urlDescargaVideo', SESSION, id, cual || '').then(function (r) {
      if (!r.ok) { toast(r.msg, 'err'); return; }
      window.open(r.url, '_blank');   // inicia la descarga directa desde Drive
      // Liberar los adjuntos de Drive solo lo ofrecen remitente, destinatario o administradores, con la solicitud atendida.
      if (!r.puedeLimpiar) { toast('La descarga del video se abrió en una pestaña nueva.', 'ok'); return; }
      return confirmar('Liberar adjuntos de Drive',
        'El video se está descargando en una pestaña nueva. Cuando termine correctamente, confirma para eliminar de Drive el video y la imagen de esta solicitud y liberar el espacio.',
        'Ya descargué, eliminar adjuntos').then(function (ok) {
          if (!ok) return;
          return gr('limpiarAdjuntosSolicitud', SESSION, id).then(function (r2) {
            toast(r2.msg, r2.ok ? 'ok' : 'err');
            if (r2.ok) { if ($('#ovSolActividad').classList.contains('show')) cerrar('ovSolActividad'); refrescarPanel(false); }
          });
        });
    }).catch(errToast);
  }

  var SOLACT = { filtro: '', sols: [], puede: true, motivo: '' };
  function estadoBotonSolAct() {
    var b = $('#btnSolActNueva'); if (!b) return;
    b.disabled = !SOLACT.puede;
    b.title = SOLACT.puede ? 'Crear una solicitud vinculada a esta producción' : SOLACT.motivo;
  }
  function abrirSolsActividad(id) {
    var nueva = idActSolAct !== id || !$('#ovSolActividad').classList.contains('show');
    idActSolAct = id;
    var t = tareaUIporId(id);
    if (nueva) SOLACT.filtro = '';
    SOLACT.motivo = motivoNoSolicitar(t); SOLACT.puede = !SOLACT.motivo;
    estadoBotonSolAct();
    $('#tlSolAct').textContent = 'Solicitudes · ' + (t ? t.Titulo : 'producción');
    // Al instante: lo guardado de esta producción o, si no hay, las solicitudes que ya están en el panel.
    if (!swrDato('solact:' + id)) {
      var locales = (DATA.solicitudes || []).filter(function (s) { return String(s.ID_Actividad) === String(id); });
      if (locales.length || t) pintarSolsActividad(locales);
      else $('#bodySolAct').innerHTML = '<div class="tl-cargando"><div class="skeleton"></div><span><i class="fa-solid fa-spinner fa-spin"></i> Buscando solicitudes…</span></div>';
    }
    abrir('ovSolActividad');
    swr('solact:' + id, function () { return gr('solicitudesDeActividad', SESSION, id); }, function (r) {
      if (idActSolAct !== id) return;
      if (!r || !r.ok) { $('#bodySolAct').innerHTML = '<div class="empty" style="padding:26px">' + esc((r && r.msg) || 'No se pudo cargar.') + '</div>'; SOLACT.puede = false; SOLACT.motivo = (r && r.msg) || ''; estadoBotonSolAct(); return; }
      $('#tlSolAct').textContent = 'Solicitudes · ' + (r.titulo || 'producción');
      if (r.puedeSolicitar !== undefined) { SOLACT.puede = !!r.puedeSolicitar; SOLACT.motivo = r.motivoNoSolicitar || ''; estadoBotonSolAct(); }
      SOLACT.cliente = r.cliente || '';
      pintarSolsActividad(r.solicitudes);
    }).catch(function (err) {
      if (!swrDato('solact:' + id)) $('#bodySolAct').innerHTML = '<div class="empty" style="padding:26px">No se pudo cargar el historial.</div>';
      errToast(err);
    });
  }

  // Mantiene vivo el modal de "Solicitudes de la producción" durante el polling:
  // si está abierto y otra persona responde o crea una, se actualiza solo (sin spinner).
  function refrescarSolsActividadAbierto() {
    if (!idActSolAct || !$('#ovSolActividad').classList.contains('show')) return;
    var id = idActSolAct;
    gr('solicitudesDeActividad', SESSION, id).then(function (r) {
      if (!r || !r.ok || idActSolAct !== id) return;
      if (r.puedeSolicitar !== undefined) { SOLACT.puede = !!r.puedeSolicitar; SOLACT.motivo = r.motivoNoSolicitar || ''; estadoBotonSolAct(); }
      pintarSolsActividad(r.solicitudes);
    }).catch(function () {});
  }

  function pintarSolsActividad(sols) {
    sols = sols || [];
    SOLACT.sols = sols;
    var pend = sols.filter(function (s) { return s.Estado !== 'Atendido'; }).length, aten = sols.length - pend;
    var t = tareaUIporId(idActSolAct);
    var cli = (t && t.Cliente) || SOLACT.cliente || (sols[0] && sols[0].ActividadCliente) || '';
    var F = [{ k: '', l: 'Todas', n: sols.length }, { k: 'pend', l: 'Pendientes', n: pend }, { k: 'aten', l: 'Atendidas', n: aten }];
    var cab = '<div class="sa-head">' +
      '<div class="sa-res">' +
        (cli ? '<span class="sa-cli"><i class="fa-solid fa-building"></i> ' + esc(cli) + '</span>' : '') +
        '<span class="sa-pend"><i class="fa-regular fa-clock"></i> <b>' + pend + '</b> ' + (pend === 1 ? 'pendiente' : 'pendientes') + '</span>' +
        '<span class="sa-ok"><i class="fa-solid fa-check"></i> <b>' + aten + '</b> ' + (aten === 1 ? 'atendida' : 'atendidas') + '</span>' +
      '</div>' +
      (sols.length ? '<div class="sa-filtros" role="group" aria-label="Filtrar por estado">' + F.map(function (f) {
        return '<button type="button" class="sa-f' + (SOLACT.filtro === f.k ? ' on' : '') + '" data-safiltro="' + f.k + '" aria-pressed="' + (SOLACT.filtro === f.k) + '">' + f.l + ' <b>' + f.n + '</b></button>';
      }).join('') + '</div>' : '') +
      (!SOLACT.puede && SOLACT.motivo ? '<p class="sa-aviso"><i class="fa-solid fa-circle-info"></i> ' + esc(SOLACT.motivo) + '</p>' : '') +
    '</div>';
    if (!sols.length) {
      $('#bodySolAct').innerHTML = cab + '<div class="empty sa-vacio"><i class="fa-solid fa-inbox"></i><span>Esta producción aún no tiene solicitudes.</span>' +
        (SOLACT.puede ? '<small>Usa <b>Nueva solicitud</b>: la verán todos los que pueden ver esta producción.</small>' : '') + '</div>';
      return;
    }
    var lista = sols.filter(function (s) { return !SOLACT.filtro || (SOLACT.filtro === 'pend' ? s.Estado !== 'Atendido' : s.Estado === 'Atendido'); });
    $('#bodySolAct').innerHTML = cab + (lista.length ? '<ol class="timeline">' + lista.map(function (s) {
      var badge = s.Estado === 'Atendido' ? '<span class="badge b-ok"><i class="fa-solid fa-check"></i> Atendida</span>'
                : s.Estado === 'Pendiente' ? '<span class="badge b-warn"><i class="fa-solid fa-rotate-left"></i> Pendiente · reabierta</span>'
                : '<span class="badge b-info"><i class="fa-regular fa-clock"></i> Pendiente</span>';
      var nota = s.Estado === 'Pendiente' && s.Nota_Pendiente
        ? '<div class="badge b-warn" style="margin-top:4px;white-space:normal;border-radius:10px"><i class="fa-solid fa-circle-info"></i> Falta: ' + esc(s.Nota_Pendiente) + '</div>' : '';
      return '<li class="tl-item"><span class="tl-dot' + (s.Estado === 'Atendido' ? ' ok' : '') + '"></span><div class="tl-card">' +
        '<div class="tl-top"><div class="tl-who"><b>' + esc(s.Asunto) + '</b></div>' + badge +
          '<span class="tl-date mono">' + esc((s.Fecha_Creacion || '').slice(0, 16)) + '</span></div>' +
        '<div class="tl-body">' +
          '<span class="sol-who">' + miniAv(s.De_Foto, s.De_Nombre) + '<span><i class="fa-solid fa-arrow-up-long"></i> de <b>' + esc(s.De_Nombre) + '</b> · ' + esc(s.De_Rol) + '</span></span>' +
          (s._paraEquipo ? '<span class="sol-who sol-who-eq"><i class="fa-solid fa-users"></i><span>Visible para quienes ven la producción</span></span>'
                         : '<span class="sol-who">' + miniAv(s.Para_Foto, s.Para_Nombre) + '<span><i class="fa-solid fa-arrow-down-long"></i> para <b>' + esc(paraCorto(s)) + '</b> · ' + esc(s.Para_Rol) + '</span></span>') +
          (s.Descripcion ? '<span class="tl-txt">' + esc(s.Descripcion) + '</span>' : '') + htmlLinksComp(s.Links) + nota + reaperturaViewer(s) +
          adjuntosViewer(s) + respuestaViewer(s) + htmlHiloRespuestas(s, true).replace(/<button type="button" class="sol-resp-del"[^>]*>[\s\S]*?<\/button>/g, '') +
          '<div class="sa-acc">' + accionesSolicitud(s) + '</div>' +
        '</div>' +
      '</div></li>';
    }).join('') + '</ol>' : '<div class="empty" style="padding:22px">No hay solicitudes con este estado.</div>');
    enlazarSolicitudes($('#bodySolAct'));
    enlazarDescargasVideo($('#bodySolAct'));
    enlazarVisores($('#bodySolAct'));
  }
  // Destinatarios para mostrar: hasta 3 nombres y "+N".
  function paraCorto(s) {
    var l = s.Para_Lista || [];
    if (l.length <= 3) return s.Para_Nombre || '';
    return l.slice(0, 3).map(function (d) { return d.Nombre; }).join(', ') + ' +' + (l.length - 3);
  }

  // El detalle se abre al instante con los datos que ya están en el navegador (y el historial precargado,
  // si está al día); en paralelo se confirma con el servidor y se actualiza sin parpadeos.
  var detalleAbierto = '';
  function abrirDetalle(id) {
    if (detalleAbierto !== String(id) || !$('#ovDetalle').classList.contains('show')) { if (esClienteUI()) cargarCliSols(id); }
    detalleAbierto = String(id);
    var tk = (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === String(id); })[0];
    detalleClave = tk ? claveTareaUI(tk) : '';
    $('#btnAbrirPost').style.display = 'none';
    var local = (DATA.tareas || []).filter(function (x) { return String(x.ID_Tarea) === String(id); })[0];
    var h = local ? HIST[local.ID_Tarea] : null;
    var cacheAlDia = !!(local && h && h.clave === claveTareaUI(local));
    if (local) {
      var tl = Object.assign({}, local);
      var esAdm = PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin';
      tl._puedeCompartir = esAdm || (PERFIL.rol === 'Coordinador' && (String(local.Creado_Por) === String(PERFIL.id) ||
        (DATA.disenadores || []).some(function (d) { return String(d.ID) === String(local.ID_Disenador); })));
      pintarDetalle(tl, cacheAlDia ? h.avances : null, cacheAlDia ? (h.solicitudes || []) : null);
    } else {
      $('#tlDetalle').textContent = 'Detalle de la producción';
      $('#bodyDetalle').innerHTML = '<div class="empty" style="padding:26px"><i class="fa-solid fa-spinner fa-spin"></i> Cargando…</div>';
    }
    abrir('ovDetalle');
    gr('detalleTarea', SESSION, id).then(function (r) {
      if (detalleAbierto !== String(id) || !$('#ovDetalle').classList.contains('show')) return;
      if (!r.ok) { $('#bodyDetalle').innerHTML = '<div class="empty" style="padding:26px">' + esc(r.msg) + '</div>'; return; }
      if (r.clave) HIST[String(id)] = { clave: r.clave, avances: r.avances, solicitudes: r.solicitudes || [] };
      var cuerpo = $('#ovDetalle .mbody'), pos = cuerpo ? cuerpo.scrollTop : 0;
      pintarDetalle(r.tarea, r.avances, r.solicitudes);
      if (cuerpo) cuerpo.scrollTop = pos;          // conserva la posición si el usuario ya estaba leyendo
    }).catch(function (err) {
      if (local) return;                           // ya se muestra la información disponible
      $('#bodyDetalle').innerHTML = '<div class="empty" style="padding:26px">No se pudo cargar el detalle.</div>';
      errToast(err);
    });
  }

  // Pinta los datos de la actividad y el historial completo de avances.
  function pintarDetalle(t, avances, sols) {
    $('#tlDetalle').textContent = t.Titulo || 'Detalle de la producción';
    var esCliente = PERFIL.rol === 'Cliente';
    var cover = t.URL_Portada
      ? '<div class="detail-cover" style="background-image:url(\'' + esc(t.URL_Portada) + '\')"></div>' : '';
    var datos = '<dl class="kv">' +
      '<dt>Cliente</dt><dd>' + esc(t.Cliente) + '</dd>' +
      (esCliente ? '' : '<dt>Diseñador</dt><dd>' + (t.Disenador ? esc(t.Disenador) : '<span class="muted">Sin responsable</span>') + '</dd>') +
      (!esCliente && (t._reasignada || t._puedeReasignar) ? '<dt>Reasignación</dt><dd>' + (t._reasignada
        ? '<span class="reasig-chip"><i class="fa-solid fa-people-arrows"></i> Reasignada a ' + esc(t.Disenador) + '</span> <span class="muted" style="font-size:.82rem">por ' + esc(t.ReasignadoPorNombre || '—') +
          (t.Fecha_Reasignacion ? ' · <span class="mono">' + esc(String(t.Fecha_Reasignacion).slice(0, 16)) + '</span>' : '') + (t.DisenadorOriginal ? ' · asignada a la marca: ' + esc(t.DisenadorOriginal) : '') + '</span>'
        : '<span class="muted" style="font-size:.85rem">Sin reasignar</span>') +
        (t._puedeReasignar ? ' <button type="button" class="btn btn-ghost btn-sm" data-detreasig style="margin-left:6px"><i class="fa-solid fa-people-arrows"></i> ' + (t._reasignada ? 'Cambiar' : 'Reasignar') + '</button>' : '') + '</dd>' : '') +
      (esCliente ? '' : '<dt>Creada por</dt><dd>' + esc(t.CreadorNombre) + (t.CreadorArea ? ' <span class="muted">· ' + esc(etiquetaArea(t.CreadorArea)) + '</span>' : '') + '</dd>') +
      (esCliente ? '' : '<dt>Área</dt><dd>' + (t.AreaTarea ? '<span class="area-chip"><i class="fa-solid fa-sitemap"></i> ' + esc(etiquetaArea(t.AreaTarea)) + '</span>' : '<span class="muted">Sin área</span>') + '</dd>') +
      (!esCliente && t.CompartidosNombres ? '<dt>Compartida con</dt><dd><i class="fa-solid fa-share-nodes"></i> ' + esc(t.CompartidosNombres) + '</dd>' : '') +
      '<dt>Estado</dt><dd>' + (esCliente ? '<span class="badge b-info">' + esc(estadoCli(t).l) + '</span>' : estadoBadge(t.Estado_Tarea)) + '</dd>' +
      (esCliente ? '' : '<dt>Reporte al cliente</dt><dd class="det-cli">' + (t.Estado_Reportado === 'Si'
          ? chipCliente(t) + (t.Reportado_Fecha ? ' <span class="muted" style="font-size:.8rem">· ' + esc(String(t.Reportado_Fecha).slice(0, 16)) + (t.ReportadoPorNombre ? ' por ' + esc(t.ReportadoPorNombre) : '') + '</span>' : '') +
            (t.Aprob_Cliente_Nota ? '<div class="det-cli-nota"><i class="fa-solid fa-quote-left"></i> ' + esc(t.Aprob_Cliente_Nota) + '</div>' : '')
          : '<span class="muted" style="font-size:.85rem">No reportada</span>') +
        (t._puedeReportar && (t.Estado_Reportado === 'Si' || t.Estado_Tarea === 'Finalizado' || t.Estado_Tarea === 'Publicado')
          ? ' <button type="button" class="btn btn-ghost btn-sm" data-detreport="' + (t.Estado_Reportado === 'Si' ? '0' : '1') + '">' + (t.Estado_Reportado === 'Si' ? '<i class="fa-solid fa-eye-slash"></i> Ocultar al cliente'
            : '<i class="fa-solid fa-bullhorn"></i> ' + (t.Estado_Tarea === 'Finalizado' ? 'Reportar para aprobación' : 'Reportar')) + '</button>' +
            (t.Estado_Reportado !== 'Si' && t.Estado_Tarea === 'Finalizado' ? '<div class="det-cli-ayuda"><i class="fa-solid fa-circle-info"></i> Al reportarla, el cliente podrá dar su aprobación.</div>' : '')
          : '') + '</dd>') +
      '<dt>Fecha límite</dt><dd class="mono">' + esc(t.Fecha_Limite || '—') + '</dd>' +
      '<dt>Link del Post por red social</dt><dd>' + (redesLinks(t) || '<span class="muted" style="font-size:.85rem">Sin enlaces registrados</span>') + '</dd>' +
      '<dt>Última actualización</dt><dd class="mono">' + esc((t.Fecha_Actualizacion || '—').slice(0, 16)) + '</dd>' +
      (t.Video_URL ? '<dt>Video cargado</dt><dd>' + miniVideo(t.Video_URL, 'Reproducir video') + '</dd>' : '') +
      (t.Descripcion ? '<dt>Descripción</dt><dd>' + esc(t.Descripcion) + '</dd>' : '') +
    '</dl>';
    var hist;
    // El historial mezcla los avances y las solicitudes vinculadas (con sus respuestas), del más reciente al más antiguo.
    var items = [];
    (avances || []).forEach(function (a) { items.push({ f: String(a.Fecha || ''), av: a }); });
    (sols || []).forEach(function (x) { items.push({ f: String(x.Fecha_Creacion || ''), sol: x }); });
    items.sort(function (a, b) { return b.f.localeCompare(a.f); });
    if (avances === null) {
      hist = '<div class="tl-cargando"><div class="skeleton"></div><div class="skeleton"></div><span><i class="fa-solid fa-spinner fa-spin"></i> Cargando historial de avances…</span></div>';
    } else if (!items.length) {
      hist = '<div class="empty" style="padding:18px"><i class="fa-solid fa-clock-rotate-left"></i> Aún no hay avances registrados.</div>';
    } else {
      hist = '<ol class="timeline">' + items.map(function (it) {
        if (it.sol) return itemSolHistorial(it.sol);
        var a = it.av;
        return '<li class="tl-item">' +
          '<span class="tl-dot"></span>' +
          '<div class="tl-card">' +
            '<div class="tl-top">' + miniAv(a.Foto, a.Usuario) +
              '<div class="tl-who"><b>' + esc(a.Usuario) + '</b><span class="muted"> · ' + esc(a.Rol) + '</span></div>' +
              '<span class="tl-date mono">' + esc((a.Fecha || '').slice(0, 16)) + '</span>' +
            '</div>' +
            '<div class="tl-body">' +
              (a.Estado_Tarea ? estadoBadge(a.Estado_Tarea) + ' ' : '') +
              (a.Acciones ? '<span class="tl-txt">' + esc(a.Acciones) + '</span>' : '<span class="muted">Sin nota.</span>') +
              htmlLinksComp(a.Links) +
              (redesLinks(a) ? '<div class="tl-views">' + redesLinks(a) + '</div>' : '') +
              (a.Link_Post ? '<div><a href="' + esc(a.Link_Post) + '" target="_blank" rel="noopener" class="mono" style="font-size:.76rem"><i class="fa-solid fa-link"></i> enlace del post</a></div>' : '') +
            '</div>' +
          '</div>' +
        '</li>';
      }).join('') + '</ol>';
    }
    var compartir = '';
    if (esCliente) datos = panelCliDetalle(t) + datos;
    if (!esCliente) datos += '<div class="tarea-vis" id="tareaVisBox">' + htmlVisTarea(t.ID_Tarea) + '</div>';
    if (!esCliente && t._porAprobacion) datos = bloqueAprobDetalle(t) + datos;
    if (t._puedeCompartir && !t._porAprobacion) {
      var elegibles = coordsCompartibles(t.Creado_Por);
      compartir = '<div class="compartir-box">' +
        '<h4 class="detalle-h"><i class="fa-solid fa-share-nodes"></i> Compartir con coordinadores</h4>' +
        '<div class="chk-list" id="detCompartir"></div>' +
        '<div style="margin-top:10px"><button class="btn btn-fill btn-sm" id="btnGuardarCompartir"><i class="fa-solid fa-check"></i> Guardar compartidos</button></div>' +
        '</div>';
      // El render de los checks se hace tras inyectar el HTML.
      setTimeout(function () {
        renderCoordChecks('detCompartir', elegibles, t.CompartidosIDs || []);
        var b = $('#btnGuardarCompartir');
        if (b) b.onclick = function () {
          bloquear('#btnGuardarCompartir', gr('actualizarCompartidosTarea', SESSION, t.ID_Tarea, leerCoordChecks('detCompartir')))
            .then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) refrescarPanel(false); }).catch(errToast);
        };
      }, 0);
    }
    var histSeccion = esCliente ? '' :
      '<h4 class="detalle-h"><i class="fa-solid fa-clock-rotate-left"></i> Historial de avances</h4>' + hist;
    // Conserva lo que el usuario estaba escribiendo en una respuesta si el detalle se repinta (sincronización en vivo).
    var foco = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-solrespin') : null;
    var selIni = foco ? document.activeElement.selectionStart : 0;
    $('#bodyDetalle').innerHTML = cover + datos + compartir + histSeccion;
    enlazarVisores($('#bodyDetalle'));
    enlazarSolHistorial(t, foco, selIni);
    if (!esCliente) cargarVisTarea(t);
    var bdr = $('#bodyDetalle [data-detreasig]'); if (bdr) bdr.onclick = function () { abrirReasignar(t.ID_Tarea); };
    var bdp = $('#bodyDetalle [data-detreport]'); if (bdp) bdp.onclick = function () { reportarUI(t, bdp.getAttribute('data-detreport') === '1'); };
    var ab = $('#btnAbrirPost');
    if (t.Link_Post) { ab.style.display = ''; ab.href = t.Link_Post; } else { ab.style.display = 'none'; }
  }

  /* ---- Quiénes pueden ver una producción (detalle) ---- */
  var VIS_TAREA = {}, visTareaPend = {};
  function htmlVisTarea(id, paraSol) {
    var r = VIS_TAREA[String(id)], tit = paraSol ? 'La verán' : 'Quiénes pueden verla';
    if (!r) return '<div class="sol-vis-h"><i class="fa-solid fa-eye"></i> ' + tit + '</div><div class="skeleton" style="height:42px;border-radius:10px"></div>';
    return '<div class="sol-vis-h"><i class="fa-solid fa-eye"></i> ' + tit + ' (' + r.visibles.length + ')</div>' +
      '<div class="vis-chips">' + r.visibles.map(chipPersona).join('') +
        (r.cliente && !paraSol ? '<span class="vis-chip vis-cli" title="Portal del cliente"><span class="vis-cli-ic"><i class="fa-solid fa-building"></i></span><span><b>' + esc(r.cliente.Nombre) + '</b><small>' +
          (r.cliente.Ve ? 'Cliente · la ve en su portal' : 'Cliente · la verá cuando se le reporte') + '</small></span></span>' : '') +
      '</div>';
  }
  function cargarVisTarea(t) {
    var id = String(t.ID_Tarea), clave = claveTareaUI(t);
    var r = VIS_TAREA[id];
    if (r && r._clave === clave) return;
    if (visTareaPend[id] === clave) return;
    visTareaPend[id] = clave;
    gr('visibilidadTarea', SESSION, id).then(function (x) {
      delete visTareaPend[id];
      var bs = $('#solProdVis'), enSol = bs && SOL_NEW.tarea === id;
      if (!x || !x.ok) { var b0 = $('#tareaVisBox'); if (b0 && detalleAbierto === id) b0.style.display = 'none'; if (enSol) bs.style.display = 'none'; return; }
      x._clave = clave; VIS_TAREA[id] = x;
      var b = $('#tareaVisBox'); if (b && detalleAbierto === id) b.innerHTML = htmlVisTarea(id);
      if (enSol) bs.innerHTML = htmlVisTarea(id, true);
    }).catch(function () { delete visTareaPend[id]; });
  }

  /* ---- Solicitudes vinculadas dentro del Historial de avances (cada uno puede responder: la respuesta queda como avance) ---- */
  var BORRADOR_RESP = {};
  function itemSolHistorial(x) {
    var badge = x.Estado === 'Atendido' ? '<span class="badge b-ok">Atendido</span>'
              : x.Estado === 'Pendiente' ? '<span class="badge b-warn">Pendiente</span>' : '<span class="badge b-info">Solicitado</span>';
    var nota = x.Estado === 'Pendiente' && x.Nota_Pendiente
      ? '<div class="badge b-warn" style="margin-top:6px;white-space:normal;border-radius:10px"><i class="fa-solid fa-circle-info"></i> Falta: ' + esc(x.Nota_Pendiente) + '</div>' : '';
    var resp = (x.Respuestas || []).map(function (r) {
      return '<li class="tl-resp">' + miniAv(r.Foto, r.Nombre) +
        '<div class="tl-resp-b"><div class="tl-resp-h"><b>' + esc(r.Nombre) + '</b><span class="muted"> · ' + esc(r.Rol) + '</span>' +
          '<span class="tl-resp-tag"><i class="fa-regular fa-comment"></i> Comentario · avance</span>' +
          '<span class="tl-date mono">' + esc(String(r.Fecha || '').slice(0, 16)) + '</span></div>' +
        (r.Texto ? '<span class="tl-txt">' + esc(r.Texto) + '</span>' : '') + htmlLinksComp(r.Links) + '</div></li>';
    }).join('');
    var composer = x._puedoResponder
      ? '<div class="tl-sol-resp">' +
          '<textarea rows="2" maxlength="2000" data-solrespin="' + esc(x.ID_Solicitud) + '" placeholder="Escribe un comentario; quedará registrado como avance…" aria-label="Comentar la solicitud ' + esc(x.Asunto) + '">' + esc(BORRADOR_RESP[x.ID_Solicitud] || '') + '</textarea>' +
          lkHtml('hresp_' + x.ID_Solicitud, 'Links de Drive') +
          '<div class="tl-sol-resp-acc">' +
            (x._puedoAtender ? '<button type="button" class="btn btn-ghost btn-sm" data-solaten="' + esc(x.ID_Solicitud) + '" title="Da la respuesta (con el texto escrito) y la marca como atendida"><i class="fa-solid fa-check"></i> Responder</button>' : '') +
            '<button type="button" class="btn btn-fill btn-sm" data-solresp="' + esc(x.ID_Solicitud) + '"><i class="fa-regular fa-comment"></i> Comentar como avance</button>' +
          '</div></div>' : '';
    return '<li class="tl-item tl-sol">' +
      '<span class="tl-dot"><i class="fa-solid fa-inbox"></i></span>' +
      '<div class="tl-card">' +
        '<div class="tl-top">' + miniAv(x.De_Foto, x.De_Nombre) +
          '<div class="tl-who"><b>' + esc(x.De_Nombre) + '</b><span class="muted"> · ' + esc(x.De_Rol) + '</span></div>' +
          '<span class="tl-date mono">' + esc(String(x.Fecha_Creacion || '').slice(0, 16)) + '</span>' +
        '</div>' +
        '<div class="tl-body">' +
          '<div class="tl-sol-h"><span class="tl-sol-tag"><i class="fa-solid fa-inbox"></i> Solicitud</span>' + badge + '<b>' + esc(x.Asunto) + '</b></div>' +
          '<span class="tl-sol-para"><i class="fa-solid fa-arrow-right-long"></i> para ' + esc(x.Para_Nombre) + (x.Para_Rol ? ' · ' + esc(x.Para_Rol) : '') + '</span>' +
          (x.Descripcion ? '<span class="tl-txt">' + esc(x.Descripcion) + '</span>' : '') + htmlLinksComp(x.Links) + nota +
          adjuntosViewer(x) + respuestaViewer(x) +
          (botonesVideoSol(x) ? '<div class="sol-vids">' + botonesVideoSol(x) + '</div>' : '') +
          (resp ? '<ul class="tl-resps">' + resp + '</ul>' : '') + composer +
        '</div>' +
      '</div>' +
    '</li>';
  }
  function enlazarSolHistorial(t, foco, selIni) {
    var cont = $('#bodyDetalle');
    enlazarDescargasVideo(cont);
    lkRestaurar(cont);
    $all('[data-solrespin]', cont).forEach(function (ta) {
      ta.oninput = function () { BORRADOR_RESP[ta.getAttribute('data-solrespin')] = ta.value; };
      ta.onkeydown = function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { var b = cont.querySelector('[data-solresp="' + ta.getAttribute('data-solrespin') + '"]'); if (b) b.click(); } };
    });
    if (foco) {
      var ta = cont.querySelector('[data-solrespin="' + foco + '"]');
      if (ta) { try { ta.focus({ preventScroll: true }); ta.setSelectionRange(selIni, selIni); } catch (e) {} }
    }
    $all('[data-solresp]', cont).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-solresp'), ta = cont.querySelector('[data-solrespin="' + id + '"]');
        var texto = ta ? ta.value.trim() : '';
        var lkH = lkLeer('hresp_' + id);
        if (lkH.error) { toast(lkH.error, 'warn'); return; }
        if (!texto && !lkH.links.length) { toast('Escribe tu comentario o agrega un link.', 'warn'); if (ta) { marcarInvalido(ta); ta.focus(); } return; }
        bloquear(b, gr('responderSolicitud', SESSION, id, texto, lkH.links)).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err');
          if (!r.ok) return;
          delete BORRADOR_RESP[id]; LK['hresp_' + id] = [];
          if (ta) ta.value = '';
          refrescarDetalleYa(t.ID_Tarea);
          refrescarPanel(false);
        }).catch(errToast);
      };
    });
    $all('[data-solaten]', cont).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-solaten'), ta = cont.querySelector('[data-solrespin="' + id + '"]');
        var com = ta ? ta.value.trim() : '';
        bloquear(b, gr('atenderSolicitud', SESSION, id, { Comentario: com })).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err');
          if (!r.ok) return;
          delete BORRADOR_RESP[id];
          refrescarDetalleYa(t.ID_Tarea);
          refrescarPanel(false);
        }).catch(errToast);
      };
    });
  }
  // Vuelve a pedir el detalle abierto (tras responder) sin esperar a la sincronización.
  function refrescarDetalleYa(id) {
    if (detalleAbierto !== String(id)) return;
    gr('detalleTarea', SESSION, id).then(function (r) {
      if (detalleAbierto !== String(id) || !$('#ovDetalle').classList.contains('show') || !r || !r.ok) return;
      if (r.clave) HIST[String(id)] = { clave: r.clave, avances: r.avances, solicitudes: r.solicitudes || [] };
      var cuerpo = $('#ovDetalle .mbody'), pos = cuerpo ? cuerpo.scrollTop : 0;
      pintarDetalle(r.tarea, r.avances, r.solicitudes);
      if (cuerpo) cuerpo.scrollTop = pos;
    }).catch(function () {});
  }

  // Detalle: estado de la aprobación, Jefe, fechas, áreas, material y acciones (aprobar / editar).
  function bloqueAprobDetalle(t) {
    var por = t.Estado_Tarea === EST_POR_APROBAR;
    var acc = '';
    if (t._puedeAprobar) acc += '<button type="button" class="btn btn-primary btn-sm" data-detaprob="aprobar"><i class="fa-solid fa-circle-check"></i> Aprobar</button>';
    if (t._puedeEditarAprob && !(por && t._puedeAprobar)) acc += '<button type="button" class="btn btn-ghost btn-sm" data-detaprob="' + (por ? 'editar' : 'editarJefe') + '"><i class="fa-solid fa-pen-to-square"></i> Editar</button>';
    setTimeout(function () {
      $all('#bodyDetalle [data-detaprob]').forEach(function (b) {
        b.onclick = function () { abrirTareaAprob(b.getAttribute('data-detaprob'), t.ID_Tarea); };
      });
    }, 0);
    return '<div class="aprob-det' + (por ? ' por' : '') + '">' +
      '<div class="aprob-det-h"><i class="fa-solid ' + (por ? 'fa-hourglass-half' : 'fa-stamp') + '"></i><b>' + (por ? 'Pendiente de aprobación' : 'Aprobada') + '</b>' +
        (acc ? '<span class="aprob-det-acc">' + acc + '</span>' : '') + '</div>' +
      '<dl class="kv">' +
        '<dt>Jefe de Área</dt><dd>' + esc(t.JefeNombre || '—') + (t.AreaJefe ? ' <span class="muted">· ' + esc(etiquetaArea(t.AreaJefe)) + '</span>' : '') + '</dd>' +
        '<dt>Fecha propuesta</dt><dd class="mono">' + esc(t.Fecha_Propuesta || '—') + '</dd>' +
        (!por ? '<dt>Aprobada por</dt><dd>' + esc(t.AprobadaPorNombre || '—') + (t.Fecha_Aprobacion ? ' <span class="muted mono">· ' + esc(String(t.Fecha_Aprobacion).slice(0, 16)) + '</span>' : '') + '</dd>' : '') +
        '<dt>Áreas compartidas</dt><dd>' + ((t.Areas_Compartidas || []).length ? esc(t.Areas_Compartidas.map(etiquetaArea).join(', ')) : '<span class="muted">Solo el área del Jefe</span>') + '</dd>' +
        '<dt>Link del material</dt><dd>' + (t.Link_Material ? '<a class="aprob-mat" href="' + esc(t.Link_Material) + '" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-folder-open"></i> Abrir material</a>' : '<span class="muted">Sin link</span>') + '</dd>' +
      '</dl></div>';
  }

  /* ============================ PERFIL PROPIO ============================ */
  // Avatar del sidebar: muestra la foto si existe; si no, las iniciales.
  function pintarAvatarSidebar() {
    var a = $('#uAvatar'); if (!a) return;
    if (PERFIL.foto) { a.style.backgroundImage = 'url("' + PERFIL.foto + '")'; a.textContent = ''; }
    else { a.style.backgroundImage = ''; a.textContent = ini(PERFIL.nombre); }
  }

  // Encabezado de la vista de perfil (no toca los inputs ni la previsualización pendiente).
  function pintarPerfilHead() {
    var a = $('#pAvatar'); if (!a) return;
    if (!fotoPerfilPend && !quitarFotoPerfil) {
      if (PERFIL.foto) { a.style.backgroundImage = 'url("' + PERFIL.foto + '")'; a.textContent = ''; }
      else { a.style.backgroundImage = ''; a.textContent = ini(PERFIL.nombre); }
    }
    $('#pNombre').textContent = PERFIL.nombre;
    $('#pRol').textContent = PERFIL.esAsistenteArea ? 'Asistente del área · funciones de coordinador' : PERFIL.rol;
    $('#pUser').textContent = '@' + PERFIL.usuario;
  }

  // Rellena el formulario al abrir la vista (solo aquí, para no pisar lo que el usuario escribe).
  function cargarFormPerfil() {
    var esSuper = PERFIL.rol === 'SuperAdmin';
    $('#perfilWrap').style.display = esSuper ? 'none' : '';
    $('#perfilSistema').style.display = esSuper ? '' : 'none';
    if (esSuper) return;
    fotoPerfilPend = null; quitarFotoPerfil = false;
    $('#previewFoto').innerHTML = '';
    $('#pfUsuario').value = PERFIL.usuario || '';
    // Los empleados ingresan con el correo registrado en Recursos Humanos: no lo editan desde aquí.
    var pfU = $('#pfUsuario');
    pfU.readOnly = !!PERFIL.empleado;
    pfU.classList.toggle('is-readonly', !!PERFIL.empleado);
    pfU.title = PERFIL.empleado ? 'Tu usuario es tu correo registrado en Recursos Humanos.' : '';
    $('#pfActual').value = ''; $('#pfNueva').value = ''; $('#pfConfirma').value = '';
    pintarPerfilHead();
  }

  function elegirFotoPerfil(file) {
    if (!file) return;
    if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('La imagen supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var dataUrl = e.target.result;
      fotoPerfilPend = { base64: String(dataUrl).split(',')[1], nombre: file.name, mime: file.type || 'image/jpeg' };
      quitarFotoPerfil = false;
      $('#previewFoto').innerHTML = '<img src="' + dataUrl + '" alt="nueva foto" />';
      var a = $('#pAvatar'); a.style.backgroundImage = 'url("' + dataUrl + '")'; a.textContent = '';
    };
    reader.readAsDataURL(file);
  }

  function quitarFoto() {
    if (!PERFIL.foto && !fotoPerfilPend) { toast('No tienes foto para quitar.', 'warn'); return; }
    fotoPerfilPend = null; quitarFotoPerfil = true;
    $('#previewFoto').innerHTML = '';
    var a = $('#pAvatar'); a.style.backgroundImage = ''; a.textContent = ini(PERFIL.nombre);
    toast('Pulsa "Guardar foto" para confirmar la eliminación.', 'warn');
  }

  function guardarFotoPerfil() {
    var data = {};
    if (fotoPerfilPend) {
      data.FotoBase64 = fotoPerfilPend.base64; data.FotoNombre = fotoPerfilPend.nombre; data.FotoMime = fotoPerfilPend.mime;
    } else if (quitarFotoPerfil) {
      data.Foto_URL = '';
    } else { toast('Elige una imagen primero.', 'warn'); return; }
    bloquear('#btnGuardarFoto', gr('actualizarPerfil', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { fotoPerfilPend = null; quitarFotoPerfil = false; $('#previewFoto').innerHTML = ''; aplicaPerfil(r.perfil); }
    }).catch(errToast);
  }

  function guardarCredenciales() {
    var usuario = $('#pfUsuario').value.trim();
    var actual = $('#pfActual').value;
    var nueva = $('#pfNueva').value;
    var confirma = $('#pfConfirma').value;
    if (!usuario) { toast('El nombre de usuario no puede quedar vacío.', 'err'); return; }
    if (nueva && nueva !== confirma) { toast('La nueva contraseña y su confirmación no coinciden.', 'err'); return; }
    var cambiaUser = usuario.toLowerCase() !== String(PERFIL.usuario).toLowerCase();
    if (!cambiaUser && !nueva) { toast('No hay cambios en tus credenciales.', 'warn'); return; }
    if (!actual) { toast('Ingresa tu contraseña actual para confirmar.', 'err'); return; }
    var data = { Usuario: usuario, ContrasenaActual: actual };
    if (nueva) data.Contrasena = nueva;
    bloquear('#btnGuardarCredenciales', gr('actualizarPerfil', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { $('#pfActual').value = ''; $('#pfNueva').value = ''; $('#pfConfirma').value = ''; aplicaPerfil(r.perfil); }
    }).catch(errToast);
  }

  // Aplica el perfil devuelto por el servidor y refresca avatares y datos.
  function aplicaPerfil(perfil) {
    if (perfil) PERFIL = perfil;
    pintarAvatarSidebar();
    pintarPerfilHead();
    $('#pfUsuario').value = PERFIL.usuario || '';
    refrescarPanel(false);
  }

  /* ============================ CONFIGURACIÓN DE LA EMPRESA ============================ */
  // Aplica el logo y el nombre de la empresa a la marca del sidebar (para todos los roles).
  function aplicarConfigMarca() {
    var cfg = DATA.config || {};
    var logo = $('#brandLogo');
    if (logo) {
      if (cfg.Logo_URL) { logo.style.backgroundImage = 'url("' + cfg.Logo_URL + '")'; logo.innerHTML = ''; }
      else { logo.style.backgroundImage = ''; logo.innerHTML = '<i class="fa-solid fa-play"></i>'; }
    }
    var nom = $('#brandNombre');
    if (nom && cfg.Nombre_Empresa) nom.textContent = cfg.Nombre_Empresa;
    // Fecha de vencimiento de la licencia, debajo del logo de la empresa.
    var lic = $('#brandLicencia');
    if (lic) {
      if (cfg.Licencia_Vencimiento) {
        var bonita = fechaLicencia(cfg.Licencia_Vencimiento);
        lic.innerHTML = '<i class="fa-solid fa-calendar-check"></i> Licencia: ' + esc(bonita);
        lic.style.display = '';
      } else {
        lic.style.display = 'none';
      }
    }
  }

  // Rellena el formulario de configuración al abrir la vista (solo aquí, para no pisar lo escrito).
  /* ---------- Inicio: texto y carrusel del landing (solo administradores) ---------- */
  /* ===================== SUPERADMIN · LICENCIA ===================== */
  function cargarFormSuperAdmin() {
    if ($('#cfgSonidoActUrl')) $('#cfgSonidoActUrl').value = SONIDOS.actividad || '';
    if ($('#cfgSonidoSolUrl')) $('#cfgSonidoSolUrl').value = SONIDOS.solicitud || '';
    if ($('#cfgSonidoGrupUrl')) $('#cfgSonidoGrupUrl').value = SONIDOS.grupal || '';
    if ($('#cfgSonidoVencUrl')) $('#cfgSonidoVencUrl').value = SONIDOS.vencimiento || '';
    if ($('#cfgSonidoObsUrl')) $('#cfgSonidoObsUrl').value = SONIDOS.observada || '';
    cargarLinkAcceso();
    cargarAlmacenSA();
    swr('lic', function () { return gr('obtenerLicencia', SESSION); }, function (r) {
      if (!r || !r.ok) { errToast(); return; }
      // No se pisa lo que el SuperAdmin esté escribiendo.
      if (document.activeElement !== $('#saLicFecha')) $('#saLicFecha').value = r.fecha || '';
      if (document.activeElement !== $('#saLicMensaje')) $('#saLicMensaje').value = r.mensaje || '';
      pintarEstadoLicencia(r.fecha, r.vencida);
    }).catch(errToast);
  }
  /* ===================== ALMACENAMIENTO DE PCs =====================
   * Vista para las áreas que habilite el SuperAdmin (y los administradores, si lo permite).
   * Los datos llegan con el panel (DATA.almacen), así que se actualizan solos con la sincronización en vivo. */
  var ALM = { filtro: '', q: '' };
  function fmtBytes(n) {
    n = Number(n) || 0;
    var u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'], i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (i >= 3 ? n.toFixed(n >= 100 ? 0 : 1) : Math.round(n)) + ' ' + u[i];
  }
  function fmtPct(p) { return (Math.round((Number(p) || 0) * 10) / 10).toString().replace('.', ',') + ' %'; }
  function haceTxt(ms) {
    if (!ms) return 'nunca';
    var m = Math.floor((Date.now() - ms) / 60000);
    if (m < 1) return 'hace instantes';
    if (m < 60) return 'hace ' + m + ' min';
    var h = Math.floor(m / 60);
    if (h < 24) return 'hace ' + h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    var d = Math.floor(h / 24);
    return 'hace ' + d + (d === 1 ? ' día' : ' días');
  }
  function almSinReporte(e, A) { return !e.Ultimo_Ms || (Date.now() - e.Ultimo_Ms) > ((A && A.sinReporteMin) || 120) * 60000; }
  function actualizarNavAlmacen() {
    var ver = !!(PERFIL && PERFIL.verAlmacen && PERFIL.rol !== 'Cliente');
    var a = $('#navAlmacen'); if (a) a.classList.toggle('hide', !ver);
    var v = $('#vistaAlmacen');
    if (!ver && v && v.classList.contains('show')) {
      var p = $('#navMenu .navlink:not(.hide)');
      irAVista(p ? p.getAttribute('data-view') : 'vistaResumen');
    }
  }
  function pintarBadgeAlmacen(A) {
    var b = $('#nAlmacen'); if (!b) return;
    var n = 0;
    ((A && A.equipos) || []).forEach(function (e) { (e.unidades || []).forEach(function (u) { if (u.nivel === 'rojo') n++; }); });
    b.textContent = n; b.style.display = n ? '' : 'none';
  }
  function estadoEqAlm(e, A) {
    if (almSinReporte(e, A)) return { c: 'sin', i: 'fa-plug-circle-xmark', t: e.Ultimo_Ms ? 'Sin reporte' : 'Esperando datos' };
    if (e.nivel === 'rojo') return { c: 'rojo', i: 'fa-circle-exclamation', t: 'Crítico' };
    if (e.nivel === 'ambar') return { c: 'ambar', i: 'fa-triangle-exclamation', t: 'Advertencia' };
    return { c: 'ok', i: 'fa-circle-check', t: 'Normal' };
  }
  function tarjetaAlm(e, A) {
    var est = estadoEqAlm(e, A), us = e.unidades || [];
    var unidades = us.map(function (u) {
      return '<li class="alm-u ' + u.nivel + '">' +
        '<div class="alm-u-top"><span class="alm-letra">' + esc(u.letra) + '</span><span class="alm-etq">' + esc(u.etiqueta || 'Disco local') + '</span>' +
          '<span class="alm-pct">' + fmtPct(u.pct) + '</span></div>' +
        '<div class="alm-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + u.pct + '" aria-label="' + esc(u.letra) + ' ' + fmtPct(u.pct) + ' usado">' +
          '<i style="width:' + Math.min(100, u.pct) + '%"></i>' +
          '<span class="alm-mark" style="left:' + A.ambar + '%" title="Advertencia ' + A.ambar + ' %"></span>' +
          '<span class="alm-mark rojo" style="left:' + A.rojo + '%" title="Crítico ' + A.rojo + ' %"></span></div>' +
        '<div class="alm-u-foot"><span><b>' + fmtBytes(u.libre) + '</b> libres</span><span>' + fmtBytes(u.usado) + ' de ' + fmtBytes(u.total) + (u.fs ? ' · ' + esc(u.fs) : '') + '</span></div>' +
      '</li>';
    }).join('');
    var sub = [e.Ubicacion, e.Host].filter(function (x) { return x; }).map(esc).join(' · ');
    return '<article class="alm-eq ' + est.c + '" data-almeq="' + esc(e.ID) + '">' +
      '<header class="alm-eq-h"><span class="alm-eq-ic"><i class="fa-solid fa-server"></i></span>' +
        '<div class="alm-eq-t"><h3>' + esc(e.Nombre) + '</h3>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' +
        '<span class="alm-est ' + est.c + '"><i class="fa-solid ' + est.i + '"></i> ' + est.t + '</span></header>' +
      (us.length ? '<ul class="alm-us">' + unidades + '</ul>'
                 : '<div class="alm-vacio-eq"><i class="fa-solid fa-hourglass-half"></i> Esta PC aún no envía datos. Instala su script desde SuperAdmin → Almacenamiento.</div>') +
      '<footer class="alm-eq-f"><span class="alm-hace" title="' + esc(e.Ultimo_Reporte || '') + '"><i class="fa-regular fa-clock"></i> ' +
        (e.Ultimo_Ms ? 'Último reporte ' + haceTxt(e.Ultimo_Ms) : 'Sin reportes todavía') + '</span>' +
        (us.length ? '<button type="button" class="btn btn-ghost btn-sm" data-almhist="' + esc(e.ID) + '"><i class="fa-solid fa-chart-line"></i> Historial</button>' : '') +
      '</footer></article>';
  }
  function pintarAlmacen() {
    var v = $('#vistaAlmacen'); if (!v || !PERFIL) return;
    var A = DATA.almacen;
    pintarBadgeAlmacen(A);
    if (!v.classList.contains('show')) return;
    var esSA = PERFIL.rol === 'SuperAdmin';
    $('#btnAlmIrConfig').style.display = esSA ? '' : 'none';
    $('#almAvisoInactivo').style.display = (esSA && A && !A.activo) ? '' : 'none';
    if (!A) {
      $('#almKpis').innerHTML = '';
      $('#almFiltros').style.display = 'none';
      $('#almGrid').innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i> Cargando…</div>';
      return;
    }
    var eqs = A.equipos || [];
    var nU = 0, nAl = 0, nRojo = 0, nSin = 0, libre = 0, total = 0, ult = 0;
    eqs.forEach(function (e) {
      if (almSinReporte(e, A)) nSin++;
      ult = Math.max(ult, e.Ultimo_Ms || 0);
      (e.unidades || []).forEach(function (u) { nU++; total += u.total; libre += u.libre; if (u.nivel !== 'ok') nAl++; if (u.nivel === 'rojo') nRojo++; });
    });
    var K = [
      { ic: 'fa-desktop', col: 'var(--info)', n: eqs.length, l: eqs.length === 1 ? 'PC monitoreada' : 'PCs monitoreadas', s: nSin ? nSin + ' sin reporte' : '' },
      { ic: 'fa-hard-drive', col: 'var(--fill)', n: nU, l: nU === 1 ? 'Unidad' : 'Unidades' },
      { ic: nRojo ? 'fa-circle-exclamation' : 'fa-triangle-exclamation', col: nRojo ? 'var(--danger)' : (nAl ? 'var(--warn)' : 'var(--ok)'), n: nAl, l: 'En alerta', s: nRojo ? nRojo + ' crítica' + (nRojo === 1 ? '' : 's') : '' },
      { ic: 'fa-database', col: 'var(--violet)', n: fmtBytes(libre), l: 'Libres en total', s: total ? 'de ' + fmtBytes(total) : '' }
    ];
    $('#almKpis').innerHTML = K.map(function (x) {
      return '<div class="kpi"><div class="ic" style="background:color-mix(in srgb,' + x.col + ' 16%,transparent);color:' + x.col + '"><i class="fa-solid ' + x.ic + '"></i></div>' +
        '<b>' + esc(String(x.n)) + '</b><span>' + esc(x.l) + '</span>' + (x.s ? '<small class="alm-kpi-s">' + esc(x.s) + '</small>' : '') + '</div>';
    }).join('');
    $('#almSync').innerHTML = ult ? '<i class="fa-solid fa-circle alm-live"></i> Último dato ' + haceTxt(ult) : '';
    $('#almFiltros').style.display = eqs.length ? '' : 'none';
    if (!eqs.length) {
      $('#almGrid').innerHTML = '<div class="empty alm-vacio"><i class="fa-solid fa-hard-drive"></i><b>Aún no hay PCs monitoreadas</b><span>' +
        (esSA ? 'Registra la PC que comparte la información en SuperAdmin → Almacenamiento e instala su script.' : 'Cuando el SuperAdmin registre una PC, verás aquí el espacio de sus discos.') + '</span></div>';
      return;
    }
    var q = _q(ALM.q);
    var lista = eqs.filter(function (e) {
      if (ALM.filtro === 'alerta' && (almSinReporte(e, A) || (e.nivel !== 'ambar' && e.nivel !== 'rojo'))) return false;
      if (ALM.filtro === 'sin' && !almSinReporte(e, A)) return false;
      if (!q) return true;
      var txt = [e.Nombre, e.Ubicacion, e.Host].concat((e.unidades || []).map(function (u) { return u.letra + ' ' + u.etiqueta; })).join(' ');
      return _q(txt).indexOf(q) !== -1;
    });
    // Primero lo que necesita atención.
    var peso = { rojo: 0, ambar: 1, sin: 2, ok: 3 };
    lista.sort(function (a, b) { return (peso[estadoEqAlm(a, A).c] - peso[estadoEqAlm(b, A).c]) || String(a.Nombre).localeCompare(String(b.Nombre)); });
    $('#almGrid').innerHTML = lista.length ? lista.map(function (e) { return tarjetaAlm(e, A); }).join('')
      : '<div class="empty" style="grid-column:1/-1">No hay PCs que coincidan con el filtro.</div>';
  }
  function conectarAlmacen() {
    $('#buscarAlm').addEventListener('input', function (e) { ALM.q = e.target.value; pintarAlmacen(); });
    $all('[data-falm]').forEach(function (c) {
      c.addEventListener('click', function () {
        ALM.filtro = c.getAttribute('data-falm');
        $all('[data-falm]').forEach(function (x) { x.classList.toggle('on', x === c); });
        pintarAlmacen();
      });
    });
    $('#almGrid').addEventListener('click', function (e) {
      var h = e.target.closest('[data-almhist]'); if (h) abrirHistAlm(h.getAttribute('data-almhist'));
    });
    $('#btnAlmIrConfig').addEventListener('click', function () {
      irAVista('vistaSuperAdmin');
      setTimeout(function () { var s = $('#saAlmacen'); if (s && s.scrollIntoView) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    });
    $('#almRangos').addEventListener('click', function (e) {
      var b = e.target.closest('[data-almdias]'); if (!b) return;
      ALMH.dias = parseInt(b.getAttribute('data-almdias'), 10) || 30;
      $all('[data-almdias]').forEach(function (x) { x.classList.toggle('on', x === b); });
      cargarHistAlm();
    });
    // "Hace X min" y "Sin reporte" se recalculan cada minuto aunque no lleguen datos nuevos.
    setInterval(function () { if (SESSION && DATA && DATA.almacen) pintarAlmacen(); }, 60000);
    conectarAlmacenSA();
  }

  /* ---- Historial de una PC (un punto por día) ---- */
  var ALMH = { id: '', dias: 30 };
  function abrirHistAlm(id) {
    var e = ((DATA.almacen && DATA.almacen.equipos) || []).filter(function (x) { return String(x.ID) === String(id); })[0];
    ALMH = { id: String(id), dias: 30 };
    $all('[data-almdias]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-almdias') === '30'); });
    $('#tlAlmHist').innerHTML = '<i class="fa-solid fa-chart-line"></i> Historial · ' + esc(e ? e.Nombre : 'PC');
    $('#almHistBody').innerHTML = '<div class="skeleton" style="height:180px;border-radius:14px"></div>';
    abrir('ovAlmHist');
    cargarHistAlm();
  }
  function cargarHistAlm() {
    var id = ALMH.id, dias = ALMH.dias;
    swr('almh:' + id + ':' + dias, function () { return gr('historialAlmacen', SESSION, id, dias); }, function (r) {
      if (ALMH.id !== id || ALMH.dias !== dias) return;
      if (!r || !r.ok) { $('#almHistBody').innerHTML = '<div class="empty">' + esc((r && r.msg) || 'No se pudo cargar el historial.') + '</div>'; return; }
      pintarHistAlm(r);
    }).catch(errToast);
  }
  function _diaNum(f) { var p = String(f).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function pintarHistAlm(r) {
    var A = DATA.almacen || { ambar: 75, rojo: 90 };
    var por = {}, orden = [];
    (r.historial || []).forEach(function (d) {
      (d.unidades || []).forEach(function (u) {
        if (!por[u.letra]) { por[u.letra] = []; orden.push(u.letra); }
        if (u.total > 0) por[u.letra].push({ fecha: d.fecha, total: u.total, libre: Math.min(u.libre, u.total) });
      });
    });
    orden.sort();
    if (!orden.length) {
      $('#almHistBody').innerHTML = '<div class="empty alm-vacio"><i class="fa-solid fa-chart-line"></i><b>Aún no hay historial en este rango</b><span>Se guarda un punto por día desde el primer reporte de la PC.</span></div>';
      return;
    }
    var e = ((DATA.almacen && DATA.almacen.equipos) || []).filter(function (x) { return String(x.ID) === String(ALMH.id); })[0] || {};
    var etq = {}; (e.unidades || []).forEach(function (u) { etq[u.letra] = u.etiqueta; });
    var hoyN = _diaNum(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
    var desdeN = hoyN - (r.dias - 1);
    $('#almHistBody').innerHTML = orden.map(function (l) {
      var pts = por[l];
      var ult = pts[pts.length - 1], pctUlt = (ult.total - ult.libre) / ult.total * 100;
      var nivel = pctUlt >= A.rojo ? 'rojo' : pctUlt >= A.ambar ? 'ambar' : 'ok';
      return '<section class="alm-h ' + nivel + '"><div class="alm-h-top"><span class="alm-letra">' + esc(l) + '</span><b>' + esc(etq[l] || 'Disco local') + '</b>' +
        '<span class="alm-h-pct">' + fmtPct(pctUlt) + ' usado · ' + fmtBytes(ult.libre) + ' libres de ' + fmtBytes(ult.total) + '</span></div>' +
        graficoAlm(pts, desdeN, hoyN, A) + estimacionAlm(pts) + '</section>';
    }).join('');
  }
  function graficoAlm(pts, desdeN, hoyN, A) {
    // El ancho del dibujo sigue al del contenedor: en el celular los textos no se encogen.
    var cw = ($('#almHistBody') && $('#almHistBody').clientWidth) || 640;
    var W = Math.max(300, Math.min(760, cw)), H = W < 480 ? 150 : 170, pl = 34, pr = 10, pt = 10, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
    var span = Math.max(1, hoyN - desdeN);
    var X = function (f) { return pl + (Math.min(Math.max(_diaNum(f), desdeN), hoyN) - desdeN) / span * iw; };
    var Y = function (p) { return pt + ih - Math.max(0, Math.min(100, p)) / 100 * ih; };
    var P = pts.map(function (p) { var pct = (p.total - p.libre) / p.total * 100; return { x: X(p.fecha), y: Y(pct), pct: pct, p: p }; });
    var linea = P.map(function (q, i) { return (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' ');
    var area = P.length > 1 ? linea + ' L' + P[P.length - 1].x.toFixed(1) + ' ' + (pt + ih) + ' L' + P[0].x.toFixed(1) + ' ' + (pt + ih) + ' Z' : '';
    var f = function (n) { var d = new Date(n * 86400000); return ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2); };
    var svg = '<svg class="alm-graf" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Porcentaje usado por día">' +
      [0, 50, 100].map(function (v) { return '<line class="g-grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="g-ylab" x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '">' + v + '%</text>'; }).join('') +
      '<line class="g-umb ambar" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(A.ambar) + '" y2="' + Y(A.ambar) + '"/>' +
      '<line class="g-umb rojo" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(A.rojo) + '" y2="' + Y(A.rojo) + '"/>' +
      (area ? '<path class="g-area" d="' + area + '"/>' : '') +
      '<path class="g-linea" d="' + linea + '"/>' +
      P.map(function (q, i) {
        return '<circle class="g-pt' + (i === P.length - 1 ? ' ult' : '') + '" cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + (i === P.length - 1 ? 4.5 : 3) + '"><title>' +
          esc(q.p.fecha + ' · ' + fmtPct(q.pct) + ' usado · ' + fmtBytes(q.p.libre) + ' libres') + '</title></circle>';
      }).join('') +
      '<text class="g-xlab" x="' + pl + '" y="' + (H - 6) + '">' + f(desdeN) + '</text>' +
      '<text class="g-xlab fin" x="' + (W - pr) + '" y="' + (H - 6) + '">Hoy</text>' +
      '</svg>';
    return svg;
  }
  /** Ritmo de crecimiento (regresión lineal de lo usado por día) y días estimados hasta llenarse. */
  function estimacionAlm(pts) {
    if (pts.length < 3) return '<p class="alm-h-est"><i class="fa-solid fa-circle-info"></i><span>Se necesitan al menos 3 días de datos para estimar el crecimiento.</span></p>';
    var xs = pts.map(function (p) { return _diaNum(p.fecha); }), ys = pts.map(function (p) { return p.total - p.libre; });
    var n = xs.length, mx = xs.reduce(function (a, b) { return a + b; }, 0) / n, my = ys.reduce(function (a, b) { return a + b; }, 0) / n;
    var num = 0, den = 0;
    for (var i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) * (xs[i] - mx); }
    var pend = den ? num / den : 0, ult = pts[pts.length - 1];
    // Menos de 0,05 % de la capacidad por día se considera estable (variaciones normales del sistema).
    if (pend <= ult.total * 0.0005) return '<p class="alm-h-est ok"><i class="fa-solid ' + (pend < 0 ? 'fa-arrow-trend-down' : 'fa-minus') + '"></i><span>Uso ' + (pend < 0 ? 'en descenso' : 'estable') + ' en este periodo.</span></p>';
    var dias = Math.floor(ult.libre / pend);
    var fecha = new Date(Date.now() + dias * 86400000);
    var ff = ('0' + fecha.getDate()).slice(-2) + '/' + ('0' + (fecha.getMonth() + 1)).slice(-2) + '/' + fecha.getFullYear();
    return '<p class="alm-h-est' + (dias <= 30 ? ' rojo' : dias <= 90 ? ' ambar' : '') + '"><i class="fa-solid fa-arrow-trend-up"></i><span>Crece unos <b>' + fmtBytes(pend) + ' por día</b>. ' +
      (dias > 3650 ? 'A este ritmo tardaría más de 10 años en llenarse.' : 'A este ritmo se llenaría en <b>~' + dias + (dias === 1 ? ' día' : ' días') + '</b> (' + ff + ').') + '</span></p>';
  }

  /* ---- SuperAdmin: configuración y PCs ---- */
  var ALMSA = null, almCfgSucia = false, almScript = null;
  function cargarAlmacenSA(forzar) {
    return swr('almsa', function () { return gr('obtenerConfigAlmacen', SESSION); }, function (r) {
      if (!r || !r.ok) return;
      ALMSA = r;
      if (!almCfgSucia) pintarCfgAlmSA();
      pintarEquiposAlmSA();
    }, forzar).catch(function () {});
  }
  function pintarCfgAlmSA() {
    if (!ALMSA) return;
    var c = ALMSA.cfg;
    $('#almCfgActivo').checked = !!c.activo;
    $('#almCfgAdmins').checked = !!c.admins;
    $('#almCfgAreas').innerHTML = (ALMSA.areas || []).map(function (a) {
      return '<label class="alm-area"><input type="checkbox" value="' + esc(a.k) + '"' + (c.areas.indexOf(a.k) !== -1 ? ' checked' : '') + ' /><span>' + esc(a.etiqueta) + '</span></label>';
    }).join('');
    $('#almCfgAmbar').value = c.ambar; $('#almCfgRojo').value = c.rojo;
    $('#almCfgIntervalo').value = String(c.intervaloMin); $('#almCfgSinRep').value = c.sinReporteMin;
    $('#almCfgUrl').value = c.url || '';
    $('#almCfgAlertas').checked = !!c.alertas.activo;
    $('#almCfgCorreos').value = (c.alertas.correos || []).join(', ');
    $('#almCfgNivel').value = c.alertas.nivel; $('#almCfgRepetir').value = String(c.alertas.repetirHoras);
    pintarNotasAlmSA();
  }
  function pintarNotasAlmSA() {
    var areas = $all('#almCfgAreas input:checked').map(function (i) { return i.parentNode.textContent.trim(); });
    var quien = ['SuperAdmin'].concat($('#almCfgAdmins').checked ? ['Administradores'] : []).concat(areas);
    var n = $('#almCfgQuien');
    if (!$('#almCfgActivo').checked) n.innerHTML = '<i class="fa-solid fa-eye-slash"></i> Módulo apagado: solo el SuperAdmin lo ve.';
    else if (quien.length === 1) n.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Solo el SuperAdmin lo verá: marca al menos un área o los administradores.';
    else n.innerHTML = '<i class="fa-solid fa-eye"></i> Lo verán: <b>' + quien.map(esc).join('</b>, <b>') + '</b>.';
    n.classList.toggle('warn', $('#almCfgActivo').checked && quien.length === 1);
    var det = (ALMSA && ALMSA.urlDetectada) || '';
    $('#almCfgUrlNota').innerHTML = '<i class="fa-solid fa-circle-info"></i> Vacía = implementación activa' + (det ? ' (<span class="mono">' + esc(det) + '</span>)' : '') +
      '. Debe ser la URL <b>/exec</b> de una implementación con acceso <b>«Cualquier persona»</b> para que las PCs puedan enviar datos. Si la cambias, vuelve a generar los scripts.';
    $('#almCfgAlertasBox').classList.toggle('alm-off', !$('#almCfgAlertas').checked);
  }
  function leerCfgAlmSA() {
    return {
      activo: $('#almCfgActivo').checked, admins: $('#almCfgAdmins').checked,
      areas: $all('#almCfgAreas input:checked').map(function (i) { return i.value; }),
      ambar: $('#almCfgAmbar').value, rojo: $('#almCfgRojo').value,
      intervaloMin: $('#almCfgIntervalo').value, sinReporteMin: $('#almCfgSinRep').value, url: $('#almCfgUrl').value.trim(),
      alertas: { activo: $('#almCfgAlertas').checked, correos: $('#almCfgCorreos').value, nivel: $('#almCfgNivel').value, repetirHoras: $('#almCfgRepetir').value }
    };
  }
  function guardarCfgAlmSA() {
    var campos = { umbral: '#almCfgRojo', url: '#almCfgUrl', correos: '#almCfgCorreos' };
    bloquear('#btnAlmGuardarCfg', gr('guardarConfigAlmacen', SESSION, leerCfgAlmSA())).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) { if (campos[r.campo]) $(campos[r.campo]).focus(); return; }
      almCfgSucia = false;
      if (ALMSA) { ALMSA.cfg = r.cfg; pintarCfgAlmSA(); }
      cargarAlmacenSA(true);
      refrescarPanel(false);
    }).catch(errToast);
  }
  function pintarEquiposAlmSA() {
    var box = $('#almEquiposSA'); if (!box || !ALMSA) return;
    var eqs = ALMSA.equipos || [];
    if (!eqs.length) {
      box.innerHTML = '<div class="alm-sa-vacio"><i class="fa-solid fa-desktop"></i><span>Aún no registras PCs. Agrega la PC que comparte la información y luego instala su script en ella.</span></div>';
      return;
    }
    box.innerHTML = '<div class="alm-sa-lista">' + eqs.map(function (e) {
      var off = e.Estado === 'Inactivo';
      return '<div class="alm-sa-eq' + (off ? ' off' : '') + '">' +
        '<div class="alm-sa-info"><div class="alm-sa-nom"><b>' + esc(e.Nombre) + '</b>' +
          '<span class="badge ' + (off ? 'b-mute' : 'b-ok') + '">' + (off ? 'Desactivada' : 'Activa') + '</span></div>' +
          '<small><span class="mono">' + esc(e.ID) + '</span>' + (e.Ubicacion ? ' · ' + esc(e.Ubicacion) : '') + '</small>' +
          '<small>' + (e.Ultimo_Ms ? '<i class="fa-regular fa-clock"></i> Último reporte ' + haceTxt(e.Ultimo_Ms) + (e.Host ? ' · ' + esc(e.Host) : '') + ' · ' + e.Unidades + (e.Unidades === 1 ? ' unidad' : ' unidades')
                                     : '<i class="fa-solid fa-hourglass-half"></i> Aún no envía datos: instala su script') + '</small></div>' +
        '<div class="alm-sa-acc">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-almscript="' + esc(e.ID) + '" title="Generar una clave nueva y su script"><i class="fa-solid fa-key"></i> Script</button>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-almeditar="' + esc(e.ID) + '" title="Editar" aria-label="Editar ' + esc(e.Nombre) + '"><i class="fa-solid fa-pen"></i></button>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-icon" data-almestado="' + esc(e.ID) + '" data-on="' + (off ? '1' : '0') + '" title="' + (off ? 'Activar' : 'Desactivar') + '" aria-label="' + (off ? 'Activar' : 'Desactivar') + ' ' + esc(e.Nombre) + '"><i class="fa-solid ' + (off ? 'fa-toggle-off' : 'fa-toggle-on') + '"></i></button>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-icon alm-del" data-almdel="' + esc(e.ID) + '" title="Eliminar" aria-label="Eliminar ' + esc(e.Nombre) + '"><i class="fa-solid fa-trash"></i></button>' +
        '</div></div>';
    }).join('') + '</div>';
  }
  function eqAlmSA(id) { return ((ALMSA && ALMSA.equipos) || []).filter(function (e) { return String(e.ID) === String(id); })[0] || null; }
  function abrirEquipoAlm(id) {
    var e = id ? eqAlmSA(id) : null;
    $('#almEqId').value = e ? e.ID : '';
    $('#almEqNombre').value = e ? e.Nombre : '';
    $('#almEqUbic').value = e ? e.Ubicacion : '';
    $('#tlAlmEquipo').textContent = e ? 'Editar PC' : 'Agregar PC';
    $('#almEqNota').style.display = e ? 'none' : '';
    abrir('ovAlmEquipo');
    setTimeout(function () { $('#almEqNombre').focus(); }, 50);
  }
  function guardarEquipoAlmUI() {
    var data = { ID: $('#almEqId').value, Nombre: $('#almEqNombre').value.trim(), Ubicacion: $('#almEqUbic').value.trim() };
    if (!data.Nombre) { toast('Escribe un nombre para la PC.', 'warn'); $('#almEqNombre').focus(); return; }
    bloquear('#btnAlmGuardarEq', gr('guardarEquipoAlmacen', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) { if (r.campo === 'nombre') $('#almEqNombre').focus(); return; }
      cerrar('ovAlmEquipo');
      if (r.script) mostrarScriptAlm(r);
      cargarAlmacenSA(true); refrescarPanel(false);
    }).catch(errToast);
  }
  function mostrarScriptAlm(r) {
    almScript = r;
    var cmd = 'powershell -ExecutionPolicy Bypass -File .\\' + r.archivo + ' -Instalar';
    var iv = r.intervaloMin >= 60 ? (r.intervaloMin / 60) + (r.intervaloMin === 60 ? ' hora' : ' horas') : r.intervaloMin + ' minutos';
    $('#tlAlmScript').innerHTML = '<i class="fa-solid fa-terminal"></i> Script · ' + esc(r.Nombre || '');
    $('#almScriptBody').innerHTML =
      '<div class="alm-sc-aviso"><i class="fa-solid fa-key"></i><div><b>Guarda este script ahora.</b> Contiene la clave secreta de esta PC y no se volverá a mostrar. Si lo pierdes, genera uno nuevo (el anterior dejará de funcionar).</div></div>' +
      '<ol class="alm-pasos">' +
        '<li><b>Descarga</b> el archivo <span class="mono">' + esc(r.archivo) + '</span> y cópialo a la PC «' + esc(r.Nombre || '') + '» (por ejemplo, al Escritorio).</li>' +
        '<li>En esa PC abre <b>PowerShell como administrador</b>: clic derecho en Inicio → <i>Terminal (Administrador)</i> o <i>Windows PowerShell (Administrador)</i>.</li>' +
        '<li>Entra a la carpeta del archivo (por ejemplo <span class="mono">cd $HOME\\Desktop</span>) y ejecuta:' +
          '<div class="alm-cmd"><code>' + esc(cmd) + '</code><button type="button" class="btn btn-ghost btn-sm" data-almcopiar="cmd"><i class="fa-regular fa-copy"></i> Copiar</button></div></li>' +
        '<li>Debe aparecer <b>«Reporte recibido»</b>. La PC aparecerá en <b>Almacenamiento</b> con sus discos y se actualizará cada ' + esc(iv) + ' y al encender la PC.</li>' +
      '</ol>' +
      '<details class="alm-sc-det"><summary>Ver el script</summary><pre class="alm-pre">' + esc(r.script) + '</pre></details>' +
      '<p class="alm-cfg-nota"><i class="fa-solid fa-circle-info"></i> Envía los datos a <span class="mono">' + esc(r.url || '—') + '</span>. Requiere Windows 8/10/11 o Windows Server 2012 o superior, con internet. ' +
        'Para desinstalarlo: el mismo comando con <span class="mono">-Desinstalar</span>.</p>';
    abrir('ovAlmScript');
  }
  function copiarTextoAlm(t, msg) {
    function ok() { toast(msg || 'Copiado.', 'ok'); }
    function respaldo() {
      var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('No se pudo copiar: selecciónalo y cópialo manualmente.', 'warn'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(respaldo);
    else respaldo();
  }
  function descargarScriptAlm() {
    if (!almScript) return;
    try {
      // Con BOM UTF-8: Windows PowerShell lo abre sin problemas de codificación.
      var blob = new Blob(['﻿' + almScript.script], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = almScript.archivo; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
      toast('Descargando ' + almScript.archivo + '. Si no se descarga, usa «Copiar script» y guárdalo con ese nombre.', 'ok');
    } catch (e) {
      toast('El navegador no permitió la descarga: usa «Copiar script» y guárdalo como ' + almScript.archivo + '.', 'warn');
    }
  }
  function conectarAlmacenSA() {
    var sa = $('#saAlmacen'); if (!sa) return;
    sa.addEventListener('input', function () { almCfgSucia = true; pintarNotasAlmSA(); });
    sa.addEventListener('change', function () { almCfgSucia = true; pintarNotasAlmSA(); });
    $('#btnAlmGuardarCfg').addEventListener('click', guardarCfgAlmSA);
    $('#btnAlmProbar').addEventListener('click', function () {
      bloquear('#btnAlmProbar', gr('probarAlertaAlmacen', SESSION, $('#almCfgCorreos').value)).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); }).catch(errToast);
    });
    $('#btnAlmNuevaPC').addEventListener('click', function () { abrirEquipoAlm(''); });
    $('#btnAlmGuardarEq').addEventListener('click', guardarEquipoAlmUI);
    $('#almEqNombre').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guardarEquipoAlmUI(); } });
    $('#btnAlmCopiarScript').addEventListener('click', function () { if (almScript) copiarTextoAlm(almScript.script, 'Script copiado. Guárdalo como ' + almScript.archivo + '.'); });
    $('#btnAlmDescargarScript').addEventListener('click', descargarScriptAlm);
    $('#almScriptBody').addEventListener('click', function (e) {
      if (e.target.closest('[data-almcopiar]') && almScript) copiarTextoAlm('powershell -ExecutionPolicy Bypass -File .\\' + almScript.archivo + ' -Instalar', 'Comando copiado.');
    });
    $('#almEquiposSA').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id, eq;
      if ((id = b.getAttribute('data-almeditar'))) { abrirEquipoAlm(id); return; }
      if ((id = b.getAttribute('data-almscript'))) {
        eq = eqAlmSA(id);
        confirmar('Generar script', 'Se creará una clave nueva para «' + (eq ? eq.Nombre : id) + '». Si la PC ya tenía el script instalado, deberás reemplazarlo: la clave anterior dejará de funcionar.', 'Generar').then(function (ok) {
          if (!ok) return;
          gr('regenerarClaveEquipoAlmacen', SESSION, id).then(function (r) {
            if (!r.ok) { toast(r.msg, 'err'); return; }
            mostrarScriptAlm(r); cargarAlmacenSA(true);
          }).catch(errToast);
        });
        return;
      }
      if ((id = b.getAttribute('data-almestado'))) {
        var activar = b.getAttribute('data-on') === '1';
        bloquear(b, gr('cambiarEstadoEquipoAlmacen', SESSION, id, activar)).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err'); cargarAlmacenSA(true); refrescarPanel(false);
        }).catch(errToast);
        return;
      }
      if ((id = b.getAttribute('data-almdel'))) {
        eq = eqAlmSA(id);
        confirmar('Eliminar PC', '¿Eliminar «' + (eq ? eq.Nombre : id) + '» y todo su historial? Su script dejará de funcionar. No se puede deshacer.', 'Eliminar').then(function (ok) {
          if (!ok) return;
          gr('eliminarEquipoAlmacen', SESSION, id).then(function (r) {
            toast(r.msg, r.ok ? 'ok' : 'err'); cargarAlmacenSA(true); refrescarPanel(false);
          }).catch(errToast);
        });
      }
    });
  }

  /* ---- Enlace de acceso (correos de credenciales) ---- */
  var linkDefecto = '';
  var RE_LINK = /^https:\/\/[^\s<>"']+\.[^\s<>"']+$/i;
  function cargarLinkAcceso() {
    swr('link', function () { return gr('obtenerLinkAcceso', SESSION); }, function (r) {
      if (!r || !r.ok) return;
      linkDefecto = r.porDefecto || '';
      if (document.activeElement !== $('#saLinkAcceso')) $('#saLinkAcceso').value = r.link || '';
      pintarLinkAcceso();
    }).catch(function () {});
  }
  function linkEfectivo() { var v = $('#saLinkAcceso').value.trim(); return v || linkDefecto; }
  function pintarLinkAcceso() {
    var v = $('#saLinkAcceso').value.trim(), valido = !v || RE_LINK.test(v);
    $('#saLinkAcceso').classList.toggle('inv', !valido);
    $('#saLinkDef').innerHTML = v
      ? (valido ? '<i class="fa-solid fa-circle-check" style="color:var(--ok)"></i> Los correos usarán este enlace.' : '<i class="fa-solid fa-triangle-exclamation" style="color:var(--danger)"></i> Debe empezar con https:// y no tener espacios.')
      : '<i class="fa-solid fa-circle-info"></i> Sin enlace propio: se usa el de la implementación activa' + (linkDefecto ? ' · <span class="mono">' + esc(linkDefecto) + '</span>' : '.');
    $('#saLinkPrev').textContent = linkEfectivo() || '(sin enlace disponible)';
  }
  function guardarLinkAccesoUI() {
    var v = $('#saLinkAcceso').value.trim();
    if (v && !RE_LINK.test(v)) { toast('El enlace no es válido. Debe empezar con https:// y no tener espacios.', 'warn'); $('#saLinkAcceso').focus(); return; }
    bloquear('#btnGuardarLinkAcceso', gr('guardarLinkAcceso', SESSION, v)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) pintarLinkAcceso();
    }).catch(errToast);
  }
  function probarLinkAcceso() {
    var u = linkEfectivo();
    if (!u || !RE_LINK.test(u)) { toast('No hay un enlace válido para probar.', 'warn'); return; }
    window.open(u, '_blank', 'noopener');
  }
  function guardarSonidos() {
    var data = {
      Sonido_Actividad: $('#cfgSonidoActUrl').value.trim(),
      Sonido_Solicitud: $('#cfgSonidoSolUrl').value.trim(),
      Sonido_Grupal: $('#cfgSonidoGrupUrl').value.trim(),
      Sonido_Vencimiento: $('#cfgSonidoVencUrl').value.trim(),
      Sonido_Observada: $('#cfgSonidoObsUrl').value.trim()
    };
    bloquear('#btnGuardarSonidos', gr('guardarConfiguracion', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) {
        DATA.config = r.config;
        sonidosDesdeConfig(r.config);
        audioUnlocked = false; // re-priming en el próximo gesto con los nuevos sonidos
      }
    }).catch(errToast);
  }
  function pintarEstadoLicencia(fecha, vencida) {
    var el = $('#licEstado'); if (!el) return;
    if (!fecha) {
      el.className = 'lic-estado lic-off';
      el.innerHTML = '<i class="fa-solid fa-circle-info"></i> Sin licencia configurada · acceso sin restricción.';
    } else if (vencida) {
      el.className = 'lic-estado lic-venc';
      el.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Licencia VENCIDA el ' + esc(fecha) + ' · solo el SuperAdmin puede ingresar.';
    } else {
      el.className = 'lic-estado lic-ok';
      el.innerHTML = '<i class="fa-solid fa-circle-check"></i> Licencia activa hasta el ' + esc(fecha) + '.';
    }
  }
  function guardarLicenciaUI() {
    var data = { fecha: $('#saLicFecha').value, mensaje: $('#saLicMensaje').value.trim() };
    bloquear('#btnGuardarLicencia', gr('guardarLicencia', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) cargarFormSuperAdmin();
    }).catch(errToast);
  }

  var inicioImgs = [];
  function cargarFormInicio() {
    var c = DATA.config || {};
    $('#fInicioTitulo').value = c.Inicio_Titulo || '';
    $('#fInicioSub').value = c.Inicio_Subtitulo || '';
    inicioImgs = [];
    if (c.Hero_Imagenes) { try { inicioImgs = JSON.parse(c.Hero_Imagenes) || []; } catch (e) { inicioImgs = []; } }
    inicioImgs = (inicioImgs || []).filter(function (u) { return u; });
    pintarInicioImgs();
  }
  function pintarInicioImgs() {
    var c = $('#inicioImgsList');
    if (!inicioImgs.length) { c.innerHTML = '<span class="muted" style="font-size:.85rem">Sin imágenes propias. Se usarán las predeterminadas.</span>'; return; }
    c.innerHTML = inicioImgs.map(function (u, i) {
      return '<div class="hero-img-row">' +
        '<span class="hero-img-thumb" style="background-image:url(\'' + esc(u) + '\')"></span>' +
        '<input type="url" value="' + esc(u) + '" data-imgidx="' + i + '" />' +
        '<button class="btn btn-ghost btn-sm btn-icon" data-imgdel="' + i + '" title="Quitar"><i class="fa-solid fa-trash"></i></button>' +
      '</div>';
    }).join('');
    $all('[data-imgidx]', c).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var i = parseInt(inp.getAttribute('data-imgidx'), 10);
        inicioImgs[i] = inp.value.trim();
        var thumb = inp.parentNode.querySelector('.hero-img-thumb');
        if (thumb) thumb.style.backgroundImage = 'url("' + inicioImgs[i] + '")';
      });
    });
    $all('[data-imgdel]', c).forEach(function (b) {
      b.addEventListener('click', function () { inicioImgs.splice(parseInt(b.getAttribute('data-imgdel'), 10), 1); pintarInicioImgs(); });
    });
  }
  function agregarHeroUrl() {
    var u = $('#fInicioImgUrl').value.trim();
    if (!u) return;
    if (inicioImgs.length >= 12) { toast('Máximo 12 imágenes.', 'warn'); return; }
    inicioImgs.push(u); $('#fInicioImgUrl').value = ''; pintarInicioImgs();
  }
  function elegirImagenesHero(files) {
    files = Array.prototype.slice.call(files || []);
    if (!files.length) return;
    var restantes = 12 - inicioImgs.length;
    if (restantes <= 0) { toast('Máximo 12 imágenes.', 'warn'); return; }
    var cola = files.slice(0, restantes);
    var box = $('#dropHero'), htmlOrig = box.innerHTML;
    box.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo imágenes…';
    function siguiente() {
      if (!cola.length) { box.innerHTML = htmlOrig; pintarInicioImgs(); return; }
      var file = cola.shift();
      if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('"' + file.name + '" supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); siguiente(); return; }
      var reader = new FileReader();
      reader.onload = function (e) {
        var b64 = String(e.target.result).split(',')[1];
        gr('subirImagenInicio', SESSION, b64, file.name, file.type || 'image/png').then(function (r) {
          if (r && r.ok && r.url) inicioImgs.push(r.url);
          siguiente();
        }).catch(function () { toast('No se pudo subir "' + file.name + '".', 'err'); siguiente(); });
      };
      reader.readAsDataURL(file);
    }
    siguiente();
  }
  function guardarInicioUI() {
    var data = {
      Inicio_Titulo: $('#fInicioTitulo').value.trim(),
      Inicio_Subtitulo: $('#fInicioSub').value.trim(),
      Imagenes: inicioImgs.filter(function (u) { return u; })
    };
    bloquear('#btnGuardarInicio', gr('guardarInicio', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok && r.config) {
        DATA.config = r.config;
        // Refresca __CFG__ para que el landing refleje los cambios al cerrar sesión.
        if (window.__CFG__) {
          window.__CFG__.Inicio_Titulo = r.config.Inicio_Titulo;
          window.__CFG__.Inicio_Subtitulo = r.config.Inicio_Subtitulo;
          window.__CFG__.Hero_Imagenes = r.config.Hero_Imagenes;
        }
      }
    }).catch(errToast);
  }

  /* ---------- Sonidos de notificación (Configuración) ---------- */
  // El audio se guarda como data URI (se reproduce de forma fiable dentro del sandbox de Apps Script).
  var SND_MAP = {
    act: { url: '#cfgSonidoActUrl', btn: '#btnSubirSonidoAct' },
    sol: { url: '#cfgSonidoSolUrl', btn: '#btnSubirSonidoSol' },
    grup: { url: '#cfgSonidoGrupUrl', btn: '#btnSubirSonidoGrup' },
    venc: { url: '#cfgSonidoVencUrl', btn: '#btnSubirSonidoVenc' },
    obs: { url: '#cfgSonidoObsUrl', btn: '#btnSubirSonidoObs' }
  };
  function subirSonidoCfg(tipo, file) {
    if (!file) return;
    var m = SND_MAP[tipo] || SND_MAP.act;
    var inp = $(m.url);
    var btn = $(m.btn);
    var html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    var reader = new FileReader();
    reader.onload = function (e) {
      btn.disabled = false; btn.innerHTML = html;
      var dataUrl = String(e.target.result || '');
      if (dataUrl.length > 48000) { toast('El audio es muy pesado. Usa un clip más corto (≈35 KB) o pega una URL.', 'err'); return; }
      inp.value = dataUrl;
      toast('Audio listo. Pulsa "Probar" o "Guardar configuración".', 'warn');
    };
    reader.onerror = function () { btn.disabled = false; btn.innerHTML = html; toast('No se pudo leer el audio.', 'err'); };
    reader.readAsDataURL(file);
  }
  function probarSonido(tipo) {
    var m = SND_MAP[tipo] || SND_MAP.act;
    var url = $(m.url).value.trim();
    if (!url) { toast('No hay sonido configurado.', 'warn'); return; }
    try { var a = new Audio(url); var p = a.play(); if (p && p.catch) p.catch(function () { toast('No se pudo reproducir el audio.', 'err'); }); }
    catch (e) { toast('No se pudo reproducir el audio.', 'err'); }
  }

  function cargarFormConfig() {
    var cfg = DATA.config || {};
    logoConfigPend = null; quitarLogo = false;
    $('#previewLogo').innerHTML = '';
    $('#cfgNombre').value = cfg.Nombre_Empresa || '';
    $('#cfgRuc').value = cfg.RUC || '';
    $('#cfgTelefono').value = cfg.Telefono || '';
    $('#cfgDireccion').value = cfg.Direccion || '';
    pintarConfigPreview();
  }

  // Vista previa (logo + nombre + ruc) dentro del panel de configuración.
  function pintarConfigPreview() {
    var cfg = DATA.config || {};
    var box = $('#cfgLogoPreview');
    if (box && !logoConfigPend && !quitarLogo) {
      if (cfg.Logo_URL) { box.style.backgroundImage = 'url("' + cfg.Logo_URL + '")'; box.innerHTML = ''; }
      else { box.style.backgroundImage = ''; box.innerHTML = '<i class="fa-solid fa-building"></i>'; }
    }
    var nombre = ($('#cfgNombre') && $('#cfgNombre').value) || cfg.Nombre_Empresa || 'Empresa';
    var ruc = ($('#cfgRuc') && $('#cfgRuc').value) || cfg.RUC || '';
    if ($('#cfgNombrePreview')) $('#cfgNombrePreview').textContent = nombre;
    if ($('#cfgRucPreview')) $('#cfgRucPreview').textContent = ruc ? ('RUC ' + ruc) : '';
  }

  function elegirLogo(file) {
    if (!file) return;
    if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('La imagen supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var dataUrl = e.target.result;
      logoConfigPend = { base64: String(dataUrl).split(',')[1], nombre: file.name, mime: file.type || 'image/png' };
      quitarLogo = false;
      $('#previewLogo').innerHTML = '<img src="' + dataUrl + '" alt="nuevo logo" />';
      var box = $('#cfgLogoPreview'); box.style.backgroundImage = 'url("' + dataUrl + '")'; box.innerHTML = '';
    };
    reader.readAsDataURL(file);
  }

  function quitarLogoEmpresa() {
    var cfg = DATA.config || {};
    if (!cfg.Logo_URL && !logoConfigPend) { toast('No hay logotipo para quitar.', 'warn'); return; }
    logoConfigPend = null; quitarLogo = true;
    $('#previewLogo').innerHTML = '';
    var box = $('#cfgLogoPreview'); box.style.backgroundImage = ''; box.innerHTML = '<i class="fa-solid fa-building"></i>';
    toast('Pulsa "Guardar configuración" para confirmar.', 'warn');
  }

  function guardarConfig() {
    var data = {
      Nombre_Empresa: $('#cfgNombre').value.trim(),
      RUC: $('#cfgRuc').value.trim(),
      Telefono: $('#cfgTelefono').value.trim(),
      Direccion: $('#cfgDireccion').value.trim()
    };
    if (logoConfigPend) {
      data.LogoBase64 = logoConfigPend.base64; data.LogoNombre = logoConfigPend.nombre; data.LogoMime = logoConfigPend.mime;
    } else if (quitarLogo) {
      data.Logo_URL = '';
    }
    bloquear('#btnGuardarConfig', gr('guardarConfiguracion', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) {
        DATA.config = r.config;
        sonidosDesdeConfig(r.config);
        audioUnlocked = false; // re-priming en el próximo gesto con los nuevos sonidos
        logoConfigPend = null; quitarLogo = false; $('#previewLogo').innerHTML = '';
        aplicarConfigMarca(); pintarConfigPreview();
      }
    }).catch(errToast);
  }

  /* ============================ EFECTOS VISUALES (Configuración) ============================
   * El administrador elige modo de fondo, transición, tiempos, velo, capas FX y animación del título.
   * La vista previa usa el mismo motor HeroFX que el landing. Al guardar se publica en window.__CFG__
   * (lo verá el próximo visitante del inicio) y en DATA.config (animaciones del panel).
   * ========================================================================================== */
  var fxPrev = null, fxVideoSubiendo = false;
  var FX_NOMBRES = { aleatoria: 'Aleatoria', fundido: 'Fundido', kenburns: 'Ken Burns', alejamiento: 'Alejamiento', deslizamiento: 'Deslizamiento', barrido: 'Barrido', desenfoque: 'Desenfoque' };
  var CFG_EFECTOS = ['Hero_Modo', 'Hero_Transicion', 'Hero_Intervalo', 'Hero_Velo', 'Hero_Video_URL', 'Hero_FX', 'Hero_Texto_Anim'];

  function _radio(name) { var x = document.querySelector('input[name="' + name + '"]:checked'); return x ? x.value : ''; }
  function _marcar(name, val) { $all('input[name="' + name + '"]').forEach(function (i) { i.checked = (i.value === val); }); }

  function leerFormEfectos() {
    return {
      Hero_Modo: _radio('fxModo') || 'imagenes',
      Hero_Transicion: _radio('fxTrans') || 'aleatoria',
      Hero_Intervalo: $('#fxIntervalo').value,
      Hero_Velo: $('#fxVelo').value,
      Hero_Video_URL: $('#fxVideoUrl').value.trim(),
      Hero_FX: $all('#fxCapas input:checked').map(function (i) { return i.value; }).join(','),
      Hero_Texto_Anim: _radio('fxTexto') || 'palabras',
      Panel_Animaciones: _radio('fxPanel') || 'Si'
    };
  }

  function cargarFormEfectos() {
    var c = DATA.config || {};
    var h = heroCfgDe(c);
    _marcar('fxModo', h.modo);
    _marcar('fxTrans', h.transicion);
    _marcar('fxTexto', h.texto);
    _marcar('fxPanel', c.Panel_Animaciones === 'No' ? 'No' : 'Si');
    $('#fxIntervalo').value = h.intervalo;
    $('#fxVelo').value = h.velo;
    $('#fxVideoUrl').value = h.video;
    $all('#fxCapas input').forEach(function (i) { i.checked = h.fx.indexOf(i.value) !== -1; });
    var tit = $('#fxPrevTitle');
    tit.textContent = c.Inicio_Titulo || 'Tu marca, en cada cuadro.';
    tit._hxHtml = null;
    $('#fxPrevSub').textContent = c.Inicio_Subtitulo || 'Coordinamos grabación, diseño y publicación en un solo lugar.';
    $('#fxSaved').style.display = 'none';
    actualizarPreviewEfectos(true);
  }

  function infoPreviewEfectos(d) {
    var capas = d.Hero_FX ? d.Hero_FX.split(',').length : 0;
    var modo = d.Hero_Modo === 'video' ? (resolverVideo(d.Hero_Video_URL) ? 'Video de fondo' : 'Video sin URL válida (se usan imágenes)') : 'Carrusel';
    return modo + ' · ' + (FX_NOMBRES[d.Hero_Transicion] || '') + ' · ' + d.Hero_Intervalo + ' s · ' + capas + (capas === 1 ? ' efecto' : ' efectos');
  }

  // Reconstruye la vista previa con lo que hay en el formulario (sin guardar).
  function actualizarPreviewEfectos(replayTitulo) {
    var d = leerFormEfectos();
    $('#fxIntervaloVal').textContent = d.Hero_Intervalo + ' s';
    $('#fxVeloVal').textContent = d.Hero_Velo + '%';
    $('#fxVideoBox').style.opacity = d.Hero_Modo === 'video' ? '1' : '.6';
    var src = {}; var base = DATA.config || {};
    Object.keys(base).forEach(function (k) { src[k] = base[k]; });
    Object.keys(d).forEach(function (k) { src[k] = d[k]; });
    var cfg = heroCfgDe(src);
    if (fxPrev) fxPrev.destruir();
    fxPrev = crearHeroFX($('#fxPrevHero'), $('#fxPrevDots'), cfg);
    if (replayTitulo) animarTitulo($('#fxPrevTitle'), cfg.texto);
    $('#fxPrevInfo').textContent = infoPreviewEfectos(d);
    $('#fxSaved').style.display = 'none';
  }

  function guardarEfectosUI() {
    var d = leerFormEfectos();
    if (fxVideoSubiendo) { toast('Espera a que termine de subir el video.', 'warn'); return; }
    if (d.Hero_Modo === 'video' && !d.Hero_Video_URL) { toast('Para usar video de fondo, sube un video o pega su URL.', 'warn'); return; }
    if (d.Hero_Video_URL && !/^https:\/\//i.test(d.Hero_Video_URL)) { toast('La URL del video debe empezar con https://', 'warn'); return; }
    bloquear('#btnGuardarEfectos', gr('guardarEfectos', SESSION, d)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok || !r.config) return;
      DATA.config = DATA.config || {};
      CFG_EFECTOS.concat(['Panel_Animaciones']).forEach(function (k) { DATA.config[k] = r.config[k]; });
      if (window.__CFG__) CFG_EFECTOS.forEach(function (k) { window.__CFG__[k] = r.config[k]; });
      $('#fxSaved').style.display = 'inline-flex';
      dashSig = '';
    }).catch(errToast);
  }

  // Sube un video a Drive (subida resumible, hasta MAX_VIDEO_MB) y lo deja como URL del fondo.
  function subirVideoEfectos(file) {
    if (!file) return;
    if (!/video\//i.test(file.type || '') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || '')) { toast('Selecciona un archivo de video (mp4 recomendado).', 'err'); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB. Usa un clip más corto.', 'err'); return; }
    fxVideoSubiendo = true;
    var btn = $('#btnFxSubirVideo'), html = btn.innerHTML;
    var bar = $('#fxUploadProg'), fill = bar.querySelector('b');
    btn.disabled = true; bar.style.display = 'block'; fill.style.transform = 'scaleX(0)';
    var fileId = '';
    gr('tokenSubidaDrive', SESSION).then(function (tk) {
      if (!tk || !tk.ok) throw new Error('No se pudo iniciar la subida del video.');
      return subirVideoResumable(file, tk.token, tk.folderId, function (pct) {
        fill.style.transform = 'scaleX(' + (pct / 100) + ')';
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + pct + '%';
      });
    }).then(function (id) {
      fileId = id;
      return gr('finalizarArchivoDrive', SESSION, id, 'video');
    }).then(function (fin) {
      if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'No se pudo procesar el video.');
      $('#fxVideoUrl').value = 'https://drive.google.com/file/d/' + fileId + '/view';
      _marcar('fxModo', 'video');
      actualizarPreviewEfectos(false);
      toast('Video subido. Pulsa "Guardar efectos" para publicarlo.', 'ok');
    }).catch(function (e) {
      toast((e && e.message) || 'No se pudo subir el video.', 'err');
    }).then(function () {
      fxVideoSubiendo = false; btn.disabled = false; btn.innerHTML = html;
      setTimeout(function () { bar.style.display = 'none'; }, 700);
    });
  }

  /* ============================ DASHBOARD POR ROL (Resumen) ============================
   * Cada rol ve KPIs y widgets de los módulos a los que tiene acceso. Los datos salen de cargarPanel
   * (polling) y, para administradores, de resumenModulos (contabilidad + RH, a demanda cada 60 s).
   * El HTML solo se repinta si cambia el modelo (firma), y la entrada animada (contadores, barras,
   * donas) ocurre una sola vez por visita al Resumen. Se puede desactivar en Efectos visuales.
   * ==================================================================================== */
  var dashSig = '', dashAnimados = {}, dashKpiAnimado = false;
  var DASH_MOD = null, dashModTs = 0, dashModCargando = false;
  var MESES_C = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  var EST_DEF = [
    { k: 'Pendiente', l: 'Pendientes', c: 'var(--st-pend)' },
    { k: 'En Progreso', l: 'En progreso', c: 'var(--st-prog)' },
    { k: 'Finalizado', l: 'Finalizadas', c: 'var(--st-fin)' },
    { k: 'Aprobado', l: 'Aprobadas', c: 'var(--st-apr)' },
    { k: 'Publicado', l: 'Publicadas', c: 'var(--st-pub)' }
  ];
  var CERRADOS = ['Finalizado', 'Aprobado', 'Publicado'];

  function reiniciarDashboard() {
    dashSig = ''; dashAnimados = {}; dashKpiAnimado = false; DASH_MOD = null; dashModTs = 0;
    if (fxPrev) { fxPrev.destruir(); fxPrev = null; }
  }
  function animPanelOn() { return !REDUCE_MOTION && (DATA.config || {}).Panel_Animaciones !== 'No'; }
  function esAdminRol() { return !!PERFIL && (PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin'); }
  function _int(n) { return Math.round(Number(n) || 0).toLocaleString('es-PE'); }
  function diasHasta(f) {
    var p = String(f || '').slice(0, 10).split('-');
    if (p.length < 3 || !p[0]) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]); if (isNaN(d)) return null;
    var h = new Date(); h.setHours(0, 0, 0, 0);
    return Math.round((d - h) / 86400000);
  }
  function _fechaDe(s) { var p = String(s || '').slice(0, 10).split('-'); if (p.length < 3) return null; var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
  function contarPorEstado(T) { var c = {}; EST_DEF.forEach(function (e) { c[e.k] = 0; }); T.forEach(function (t) { var e = t.Estado_Tarea || 'Pendiente'; c[e] = (c[e] || 0) + 1; }); return c; }

  /* ---------- Piezas de gráfico (SVG / CSS, sin librerías) ---------- */
  function wVacio(icono, txt) { return '<div class="w-empty"><div><i class="fa-solid fa-' + icono + '"></i>' + esc(txt) + '</div></div>'; }
  function donutHtml(segs, centro, etiqueta) {
    var total = segs.reduce(function (a, s) { return a + s.v; }, 0);
    var R = 52, C = 2 * Math.PI * R, acc = 0, i = 0;
    var vivos = segs.filter(function (s) { return s.v > 0; });
    var arcs = vivos.map(function (s) {
      var len = total ? s.v / total * C : 0, gap = vivos.length > 1 ? 1.6 : 0;
      var dash = Math.max(0, len - gap);
      var h = '<circle class="seg" cx="64" cy="64" r="' + R + '" style="stroke:' + s.c + ';--i:' + (i++) + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '"><title>' + esc(s.l) + ': ' + s.v + '</title></circle>';
      acc += len; return h;
    }).join('');
    var leyenda = segs.map(function (s) {
      var pct = total ? Math.round(s.v / total * 100) : 0;
      return '<li style="--c:' + s.c + '"><i></i><span>' + esc(s.l) + '</span><b>' + s.v + '</b><em>' + pct + '%</em></li>';
    }).join('');
    return '<div class="donut"><div class="donut-c"><svg viewBox="0 0 128 128" aria-hidden="true"><circle class="trk" cx="64" cy="64" r="' + R + '"></circle>' + arcs + '</svg>' +
      '<div class="dn-lbl"><b>' + esc(centro) + '</b><span>' + esc(etiqueta) + '</span></div></div><ul class="legend">' + leyenda + '</ul></div>';
  }
  function hbarsHtml(items, fmt) {
    var max = items.reduce(function (a, x) { return Math.max(a, x.v); }, 0) || 1;
    fmt = fmt || function (v) { return _int(v); };
    return '<div class="hbars">' + items.map(function (x, i) {
      return '<div class="hb" title="' + esc(x.l) + ': ' + esc(fmt(x.v)) + '"><span class="hb-l">' + esc(x.l) + '</span>' +
        '<span class="hb-t"><span class="hb-f" style="transform:scaleX(' + (x.v / max).toFixed(4) + ');--c:' + (x.c || 'var(--key)') + ';--i:' + i + '"></span></span>' +
        '<span class="hb-v">' + esc(fmt(x.v)) + '</span></div>';
    }).join('') + '</div>';
  }
  function vbarsHtml(cols, series, fmt) {
    fmt = fmt || function (v) { return _int(v); };
    var max = 0;
    cols.forEach(function (c) { c.vals.forEach(function (v) { max = Math.max(max, v); }); });
    max = max || 1;
    var n = 0;
    var html = '<div class="vbars">' + cols.map(function (c) {
      return '<div class="vb"><div class="vb-bars">' + c.vals.map(function (v, k) {
        var h = Math.max(1.5, v / max * 100);
        return '<span class="vb-bar" style="height:' + h.toFixed(1) + '%;--c:' + series[k].c + ';--i:' + (n++) + '" title="' + esc(c.l + ' · ' + series[k].l + ': ' + fmt(v)) + '"></span>';
      }).join('') + '</div><span class="vb-l">' + esc(c.l) + '</span></div>';
    }).join('') + '</div>';
    if (series.length > 1) html += '<div class="vb-legend">' + series.map(function (s) { return '<span style="--c:' + s.c + '">' + esc(s.l) + '</span>'; }).join('') + '</div>';
    return html;
  }
  function miniStats(arr) {
    return '<div class="mini-stats">' + arr.map(function (m) { return '<div class="ms' + (m.cls ? ' ' + m.cls : '') + '"><b>' + esc(m.v) + '</b><span>' + esc(m.l) + '</span></div>'; }).join('') + '</div>';
  }

  /* ---------- Widgets ---------- */
  function wFlujo(T) {
    var c = contarPorEstado(T), total = T.length;
    if (!total) return wVacio('photo-film', 'Aún no hay producciones registradas.');
    var bar = '<div class="flow-bar" role="img" aria-label="Distribución de producciones por estado">' + EST_DEF.map(function (e) {
      return c[e.k] ? '<span style="flex:' + c[e.k] + ';--c:' + e.c + '" title="' + esc(e.l) + ': ' + c[e.k] + '"></span>' : '';
    }).join('') + '</div>';
    var pasos = '<div class="flow-steps">' + EST_DEF.map(function (e) {
      return '<button type="button" class="flow-step" style="--c:' + e.c + '" data-fpost-go="' + esc(e.k) + '"><b>' + c[e.k] + '</b><span>' + esc(e.l) + '</span></button>';
    }).join('') + '</div>';
    return bar + pasos;
  }
  // Próximos vencimientos: pestaña "En proceso" (primero las producciones vencidas) y pestaña
  // "Finalizadas y aprobadas" (las que aún no se publican). La pestaña elegida se conserva entre repintados.
  var agendaTab = 'proc';
  function lblDias(d) { return d < 0 ? (-d) + (d === -1 ? ' día' : ' días') + ' tarde' : d === 0 ? 'Vence hoy' : d === 1 ? 'Mañana' : 'En ' + d + ' días'; }
  function agItem(x, chip, chipCls) {
    var dt = _fechaDe(x.f);
    return '<li class="ag" ' + x.attr + ' tabindex="0"><div class="ag-date"><b>' + (dt ? dt.getDate() : '—') + '</b><span>' + (dt ? MESES_C[dt.getMonth()] : '') + '</span></div>' +
      '<div class="ag-body"><b>' + esc(x.t) + '</b><span>' + esc(x.s) + '</span></div><span class="ag-left' + chipCls + '">' + esc(chip) + '</span></li>';
  }
  function wAgenda(T, acts) {
    T = T || [];
    var respDe = function (t) { return PERFIL.rol !== 'Diseñador' && t.Disenador ? ' · ' + t.Disenador : ''; };
    var procesoProd = [], items = [];
    T.forEach(function (t) {
      if (CERRADOS.indexOf(t.Estado_Tarea) !== -1) return;
      var d = diasHasta(t.Fecha_Limite); if (d === null) return;
      items.push({ d: d, f: t.Fecha_Limite, t: t.Titulo, prod: true, s: (t.Cliente || '') + respDe(t), attr: 'data-tarea="' + esc(t.ID_Tarea) + '"' });
    });
    (acts || []).forEach(function (a) {
      if (a.Estado === 'Finalizado' || !a._esResponsable) return;
      var d = diasHasta(a.Fecha_Limite); if (d === null) return;
      items.push({ d: d, f: a.Fecha_Limite, t: a.Titulo, s: 'Actividad interna', attr: 'data-go="vistaMisActividades"' });
    });
    (DATA.grupales || []).forEach(function (g) {
      if (!g.EsMiembro || g.Estado === 'Finalizada' || !g.Fecha_Limite) return;
      var d = diasHasta(g.Fecha_Limite); if (d === null) return;
      items.push({ d: d, f: g.Fecha_Limite, t: g.Titulo, s: 'Actividad grupal', attr: 'data-grup="' + esc(g.ID) + '"' });
    });
    // Finalizadas y aprobadas que aún no se publican (las más atrasadas primero).
    var porPub = T.filter(function (t) { return t.Estado_Tarea === 'Finalizado' || t.Estado_Tarea === 'Aprobado'; })
      .map(function (t) { var d = diasHasta(t.Fecha_Limite); return { d: d === null ? 9999 : d, f: t.Fecha_Limite, t: t.Titulo, e: t.Estado_Tarea, s: (t.Cliente || '') + respDe(t), attr: 'data-tarea="' + esc(t.ID_Tarea) + '"' }; })
      .sort(function (a, b) { return a.d - b.d; });
    var conPestanas = T.length > 0;                      // Contabilidad solo ve sus actividades: sin pestañas
    var tab = conPestanas ? agendaTab : 'proc';
    var tabs = !conPestanas ? '' :
      '<div class="ag-tabs" role="tablist" aria-label="Qué vencimientos ver">' +
        '<button type="button" role="tab" data-agtab="proc" aria-selected="' + (tab === 'proc') + '" class="' + (tab === 'proc' ? 'on' : '') + '"><i class="fa-solid fa-person-running"></i> En proceso <span>' + items.length + '</span></button>' +
        '<button type="button" role="tab" data-agtab="pub" aria-selected="' + (tab === 'pub') + '" class="' + (tab === 'pub' ? 'on' : '') + '"><i class="fa-solid fa-clipboard-check"></i> Sin publicar <span>' + porPub.length + '</span></button>' +
      '</div>';
    if (tab === 'pub') {
      if (!porPub.length) return tabs + wVacio('bullhorn', 'No hay producciones finalizadas ni aprobadas pendientes de publicar.');
      var nF = porPub.filter(function (x) { return x.e === 'Finalizado'; }).length, nA = porPub.length - nF;
      return tabs + '<div class="ag-scroll"><div class="ag-cap"><i class="fa-solid fa-bullhorn"></i> Finalizadas ' + nF + ' · Aprobadas ' + nA + '</div><ul class="agenda">' + porPub.map(function (x) {
        var y = Object.assign({}, x, { s: x.s + (x.d === 9999 ? '' : ' · ' + (x.d < 0 ? 'vencía hace ' + (-x.d) + (x.d === -1 ? ' día' : ' días') : 'límite ' + lblDias(x.d).toLowerCase())) });
        return agItem(y, x.e === 'Aprobado' ? 'Aprobada' : 'Finalizada', x.e === 'Aprobado' ? '' : ' soon');
      }).join('') + '</ul></div>';
    }
    // En proceso: primero lo vencido (producciones antes que actividades; lo más atrasado arriba), luego lo próximo.
    var venc = items.filter(function (x) { return x.d < 0; }).sort(function (a, b) { return (a.prod === b.prod ? 0 : a.prod ? -1 : 1) || a.d - b.d; });
    var prox = items.filter(function (x) { return x.d >= 0; }).sort(function (a, b) { return a.d - b.d; });
    prox = prox.slice(0, Math.max(3, 6 - venc.length));
    if (!venc.length && !prox.length) return tabs + wVacio('calendar-check', 'Nada pendiente con fecha límite.');
    var lista = function (arr) { return '<ul class="agenda">' + arr.map(function (x) { return agItem(x, lblDias(x.d), x.d < 0 ? ' late' : x.d <= 2 ? ' warn' : ''); }).join('') + '</ul>'; };
    var nVP = venc.filter(function (x) { return x.prod; }).length;
    return tabs + '<div class="ag-scroll">' +
      (venc.length ? '<div class="ag-cap late"><i class="fa-solid fa-triangle-exclamation"></i> Vencidas · ' + venc.length +
        (nVP && nVP !== venc.length ? ' <small>(' + nVP + (nVP === 1 ? ' producción' : ' producciones') + ')</small>' : '') + '</div>' + lista(venc) : '') +
      (prox.length ? (venc.length ? '<div class="ag-cap"><i class="fa-regular fa-calendar"></i> Próximas</div>' : '') + lista(prox) : '') +
      '</div>';
  }
  // Cronograma de clientes: línea de tiempo con las próximas programaciones (vencidas primero).
  var cronoFiltroCli = '';
  function wCronograma(P) {
    var gestor = esGestorCrono();
    var todasPend = P.filter(function (p) { return p.Estado !== 'Realizada'; }).slice().sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    var btnNueva = gestor ? '<button type="button" class="btn btn-fill btn-sm" data-nuevaprog><i class="fa-solid fa-calendar-plus"></i> Programar</button>' : '';
    if (!todasPend.length) {
      return wVacio('calendar-check', esAdminRol() ? 'No hay programaciones pendientes. Regístralas desde aquí o desde Clientes.'
        : PERFIL.rol === 'Coordinador' ? 'No hay programaciones pendientes de los clientes.' : 'No hay programaciones compartidas de tus clientes asignados.') +
        (btnNueva ? '<div class="crono-vacio-acc">' + btnNueva + '</div>' : '');
    }
    // Filtro por cliente (solo clientes con programaciones pendientes).
    var clis = {}; todasPend.forEach(function (p) { clis[p.ID_Cliente] = p.Cliente; });
    if (cronoFiltroCli && !clis[cronoFiltroCli]) cronoFiltroCli = '';
    var pend = cronoFiltroCli ? todasPend.filter(function (p) { return String(p.ID_Cliente) === String(cronoFiltroCli); }) : todasPend;
    var selCli = '<select class="crono-sel" data-cronofiltro aria-label="Filtrar el cronograma por cliente">' +
      '<option value="">Todos los clientes (' + todasPend.length + ')</option>' +
      Object.keys(clis).sort(function (a, b) { return String(clis[a]).localeCompare(String(clis[b])); }).map(function (k) {
        var n = todasPend.filter(function (p) { return String(p.ID_Cliente) === String(k); }).length;
        return '<option value="' + esc(k) + '"' + (String(k) === String(cronoFiltroCli) ? ' selected' : '') + '>' + esc(clis[k]) + ' (' + n + ')</option>';
      }).join('') + '</select>';
    var venc = pend.filter(function (p) { var d = diasHasta(p.Fecha); return d !== null && d < 0; }).length;
    var hoy = pend.filter(function (p) { return diasHasta(p.Fecha) === 0; }).length;
    var sem = pend.filter(function (p) { var d = diasHasta(p.Fecha); return d !== null && d >= 0 && d <= 7; }).length;
    var DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    var items = pend.slice(0, 12);
    return '<div class="crono-barra">' + selCli +
        '<button type="button" class="btn btn-ghost btn-sm" data-cronograma><i class="fa-solid fa-timeline"></i> Ver cronograma completo</button>' + btnNueva +
      '</div>' +
      '<div class="crono-resumen">' +
        '<span class="crono-stat' + (venc ? ' late' : '') + '"><b>' + venc + '</b> vencidas</span>' +
        '<span class="crono-stat' + (hoy ? ' warn' : '') + '"><b>' + hoy + '</b> para hoy</span>' +
        '<span class="crono-stat"><b>' + sem + '</b> en 7 días</span>' +
        '<span class="crono-stat"><b>' + pend.length + '</b> pendientes</span>' +
      '</div>' +
      '<div class="crono-track" role="list">' + items.map(function (p) {
        var dt = _fechaDe(p.Fecha), et = etiquetaPlazo(p);
        return '<div class="crono-node ' + et.cls + '" role="listitem" tabindex="0" data-progcli="' + esc(p.ID) + '">' +
          '<div class="crono-fecha"><span>' + (dt ? DIAS[dt.getDay()] : '') + '</span><b>' + (dt ? dt.getDate() : '—') + '</b><span>' + (dt ? MESES_C[dt.getMonth()] : '') + '</span></div>' +
          '<span class="crono-dot"></span>' +
          '<div class="crono-card"><b>' + esc(p.Titulo) + '</b><span class="crono-cli"><i class="fa-solid fa-building"></i> ' + esc(p.Cliente) + '</span>' +
            (gestor && equipoCorto(p) ? '<span class="crono-cli crono-eq"><i class="fa-solid fa-user-group"></i> ' + esc(equipoCorto(p)) + '</span>' : '') +
            '<span class="ag-left ' + et.cls + '">' + esc(et.t) + '</span>' + btnReunion(p.Link_Reunion, 'ic') +
            (p.PorCliente ? '<i class="fa-solid fa-building crono-porcli" title="Programada por el cliente"></i>' : '') +
            (gestor && !p.Compartir ? '<i class="fa-solid fa-lock crono-priv" title="No compartida"></i>' : '') + '</div></div>';
      }).join('') + (pend.length > items.length ? '<button type="button" class="crono-mas" data-cronograma>+' + (pend.length - items.length) + ' más</button>' : '') + '</div>';
  }
  // Actividades internas por área (solo administradores): cuántas creó cada miembro y en qué estado están.
  var intAreaFiltro = '';
  try { intAreaFiltro = sessionStorage.getItem('estudio.intArea') || ''; } catch (e) {}
  function _estInt(e) { return e === 'Finalizado' ? 'fin' : e === 'Pendiente' || !e ? 'pend' : 'prog'; }
  function _contarInt(lista) {
    var c = { total: lista.length, pend: 0, prog: 0, fin: 0 };
    lista.forEach(function (a) { c[_estInt(a.Estado)]++; });
    return c;
  }
  function _barraInt(c) {
    if (!c.total) return '<span class="ia-bar vacia"></span>';
    var p = function (n) { return (n / c.total * 100).toFixed(1) + '%'; };
    return '<span class="ia-bar" title="' + c.pend + ' pendientes · ' + c.prog + ' en progreso · ' + c.fin + ' finalizadas">' +
      (c.pend ? '<i class="pend" style="width:' + p(c.pend) + '"></i>' : '') + (c.prog ? '<i class="prog" style="width:' + p(c.prog) + '"></i>' : '') +
      (c.fin ? '<i class="fin" style="width:' + p(c.fin) + '"></i>' : '') + '</span>';
  }
  function _numsInt(c) {
    return '<span class="ia-nums">' +
      '<span class="ia-n tot" title="Creadas"><b>' + c.total + '</b><small>Creadas</small></span>' +
      '<span class="ia-n pend" title="Pendientes"><b>' + c.pend + '</b><small>Pendientes</small></span>' +
      '<span class="ia-n prog" title="En progreso"><b>' + c.prog + '</b><small>En progreso</small></span>' +
      '<span class="ia-n fin" title="Finalizadas"><b>' + c.fin + '</b><small>Finalizadas</small></span></span>';
  }
  function wInternasArea() {
    var ACT = DATA.internasAreas || [], U = (DATA.usuarios || []).filter(function (u) { return u.Rol !== 'Cliente'; });
    var areas = AREAS_UI.map(function (a) { return a.k; });
    if (intAreaFiltro && areas.indexOf(intAreaFiltro) === -1) intAreaFiltro = '';
    var porArea = {}; ACT.forEach(function (a) { (porArea[a.Area || ''] = porArea[a.Area || ''] || []).push(a); });
    var sel = '<select class="crono-sel" data-intarea aria-label="Filtrar actividades internas por área">' +
      '<option value="">Todas las áreas (' + areas.reduce(function (n, k) { return n + (porArea[k] || []).length; }, 0) + ')</option>' +
      areas.map(function (k) {
        var def = areaDefUI(k) || {};
        return '<option value="' + esc(k) + '"' + (k === intAreaFiltro ? ' selected' : '') + '>' + esc(def.etiqueta || k) + ' (' + (porArea[k] || []).length + ')</option>';
      }).join('') + '</select>';

    if (!intAreaFiltro) {
      // Vista general: una fila por área; al tocarla se filtra.
      var filas = areas.map(function (k) {
        var def = areaDefUI(k) || {}, c = _contarInt(porArea[k] || []);
        var miembros = U.filter(function (u) { return u.Area === k && u.Estado !== 'Inactivo'; }).length;
        return '<li class="ia-row ia-area" data-intareasel="' + esc(k) + '" tabindex="0" role="button" aria-label="Ver ' + esc(def.etiqueta || k) + '">' +
          '<span class="ia-ic"><i class="fa-solid ' + esc(def.icono || 'fa-sitemap') + '"></i></span>' +
          '<span class="ia-who"><b>' + esc(def.etiqueta || k) + '</b><span>' + miembros + (miembros === 1 ? ' miembro' : ' miembros') + '</span>' + _barraInt(c) + '</span>' +
          _numsInt(c) + '<i class="fa-solid fa-chevron-right ia-go"></i></li>';
      }).join('');
      return '<div class="crono-barra">' + sel + '</div>' +
        (ACT.length ? '' : '<p class="ia-nota"><i class="fa-regular fa-circle-question"></i> Aún no se han creado actividades internas.</p>') +
        '<ul class="ia-list">' + filas + '</ul>';
    }

    // Vista de un área: un renglón por miembro con lo que creó; se despliega para ver cada actividad y sus avances.
    var def = areaDefUI(intAreaFiltro) || {}, actsArea = porArea[intAreaFiltro] || [];
    var porCreador = {}; actsArea.forEach(function (a) { (porCreador[a.Creado_Por] = porCreador[a.Creado_Por] || []).push(a); });
    var miembros = U.filter(function (u) { return u.Area === intAreaFiltro && (u.Estado !== 'Inactivo' || porCreador[u.ID]); });
    miembros = miembros.map(function (u) { return { u: u, acts: porCreador[u.ID] || [] }; })
      .sort(function (a, b) { return b.acts.length - a.acts.length || String(a.u.Nombre).localeCompare(String(b.u.Nombre)); });
    var cA = _contarInt(actsArea);
    var cab = '<div class="crono-barra">' + sel + '<button type="button" class="btn btn-ghost btn-sm" data-intareasel=""><i class="fa-solid fa-layer-group"></i> Todas las áreas</button></div>' +
      '<div class="crono-resumen"><span class="crono-stat"><b>' + cA.total + '</b> creadas</span>' +
        '<span class="crono-stat warn"><b>' + cA.pend + '</b> pendientes</span>' +
        '<span class="crono-stat ia-st-prog"><b>' + cA.prog + '</b> en progreso</span>' +
        '<span class="crono-stat ia-st-fin"><b>' + cA.fin + '</b> finalizadas</span>' +
        '<span class="crono-stat"><b>' + miembros.length + '</b> ' + (miembros.length === 1 ? 'miembro' : 'miembros') + '</span></div>';
    if (!miembros.length) return cab + wVacio('user-slash', 'No hay miembros registrados en ' + (def.etiqueta || intAreaFiltro) + '.');
    return cab + '<ul class="ia-list">' + miembros.map(function (m) {
      var u = m.u, c = _contarInt(m.acts);
      return '<li class="ia-row ia-miembro' + (c.total ? '' : ' sin') + '"' + (c.total ? ' data-intmiembro="' + esc(u.ID) + '" tabindex="0" role="button" aria-haspopup="dialog" aria-label="Ver las actividades internas de ' + esc(u.Nombre) + '"' : '') + '>' +
          miniAv(u.Foto_URL, u.Nombre) +
          '<span class="ia-who"><b>' + esc(u.Nombre) + (u.Estado === 'Inactivo' ? ' <span class="ia-inact">Inactivo</span>' : '') + '</b><span>' + esc(u.Cargo || u.Rol || '') + '</span>' + _barraInt(c) + '</span>' +
          _numsInt(c) +
          (c.total ? '<i class="fa-solid fa-up-right-from-square ia-go" title="Ver actividades y avances"></i>' : '<span class="ia-go"></span>') +
        '</li>';
    }).join('') + '</ul>';
  }

  /* ---------- Ventana: actividades internas de un miembro (10 por página) y sus avances ---------- */
  var IM = { uid: '', filtro: '', pag: 1 }, IM_POR_PAG = 10;
  function usuarioPorId(id) { return (DATA.usuarios || []).filter(function (u) { return String(u.ID) === String(id); })[0] || null; }
  function actsDeMiembro(uid) { return (DATA.internasAreas || []).filter(function (a) { return String(a.Creado_Por) === String(uid); }); }
  function abrirIntMiembro(uid) {
    IM = { uid: String(uid), filtro: '', pag: 1 };
    pintarIntMiembro();
    abrir('ovIntMiembro');
    var b = $('#ovIntMiembro .mbody'); if (b) b.scrollTop = 0;
  }
  function pintarIntMiembro() {
    var u = usuarioPorId(IM.uid) || {}, acts = actsDeMiembro(IM.uid), c = _contarInt(acts);
    var nombre = u.Nombre || (acts[0] && acts[0].CreadorNombre) || '';
    var def = areaDefUI(u.Area) || {};
    $('#tlIntMiembro').innerHTML = '<i class="fa-solid fa-list-check"></i> Actividades internas · ' + esc(nombre);
    $('#imHead').innerHTML = miniAv(u.Foto_URL, nombre) +
      '<div class="im-who"><b>' + esc(nombre) + (u.Estado === 'Inactivo' ? ' <span class="ia-inact">Inactivo</span>' : '') + '</b>' +
      '<span>' + esc(u.Cargo || u.Rol || '') + (def.etiqueta ? ' · ' + esc(def.etiqueta) : '') + '</span>' + _barraInt(c) + '</div>';
    var F = [{ k: '', l: 'Todas', n: c.total }, { k: 'pend', l: 'Pendientes', n: c.pend }, { k: 'prog', l: 'En progreso', n: c.prog }, { k: 'fin', l: 'Finalizadas', n: c.fin }];
    $('#imFiltros').innerHTML = F.map(function (f) {
      return '<button type="button" class="im-f' + (f.k ? ' ' + f.k : '') + (IM.filtro === f.k ? ' on' : '') + '" data-imfiltro="' + f.k + '" aria-pressed="' + (IM.filtro === f.k) + '">' +
        esc(f.l) + ' <b>' + f.n + '</b></button>';
    }).join('');
    var lista = IM.filtro ? acts.filter(function (a) { return _estInt(a.Estado) === IM.filtro; }) : acts;
    var paginas = Math.max(1, Math.ceil(lista.length / IM_POR_PAG));
    if (IM.pag > paginas) IM.pag = paginas;
    if (IM.pag < 1) IM.pag = 1;
    var desde = (IM.pag - 1) * IM_POR_PAG, pagina = lista.slice(desde, desde + IM_POR_PAG);
    if (!lista.length) {
      $('#imLista').innerHTML = '<div class="prog-vacio"><i class="fa-regular fa-folder-open"></i><span>' +
        (acts.length ? 'No hay actividades con este estado.' : 'Este miembro aún no ha creado actividades internas.') + '</span></div>';
    } else {
      $('#imLista').innerHTML = '<ol class="ia-acts im-acts">' + pagina.map(function (a, i) {
        var d = diasHasta(a.Fecha_Limite), venc = a.Estado !== 'Finalizado' && d !== null && d < 0;
        return '<li class="ia-act">' +
          '<span class="im-num">' + (desde + i + 1) + '</span>' +
          '<span class="ia-act-b"><b>' + esc(a.Titulo) + '</b>' +
            '<span class="ia-act-meta">' + estadoBadge(a.Estado) +
              '<span class="' + (venc ? 'ia-venc' : '') + '"><i class="fa-regular fa-calendar"></i> ' + esc(a.Fecha_Limite || '—') + (venc ? ' · vencida' : '') + '</span>' +
              (String(a.Responsable_ID) !== String(IM.uid) ? '<span><i class="fa-solid fa-user-tie"></i> ' + esc(a.ResponsableNombre) + '</span>' : '') +
              (a.CompartidosNombres ? '<span><i class="fa-solid fa-share-nodes"></i> ' + esc(a.CompartidosNombres) + '</span>' : '') +
            '</span>' +
            (a.UltimoAvance ? '<span class="ia-ult">Último avance: ' + esc(a.UltimoAvance.Nombre) + ' · <span class="mono">' + esc(String(a.UltimoAvance.Fecha || '').slice(0, 16)) + '</span></span>' : '<span class="ia-ult">Sin avances registrados</span>') +
          '</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-intavances="' + esc(a.ID) + '"><i class="fa-solid fa-list-check"></i> Avances' +
            (a.NumAvances ? ' <span class="ia-cnt">' + a.NumAvances + '</span>' : '') + '</button></li>';
      }).join('') + '</ol>';
    }
    $('#imPag').innerHTML = lista.length ? '<span class="im-rango">Mostrando ' + (desde + 1) + '–' + (desde + pagina.length) + ' de ' + lista.length + '</span>' + paginadorIM(paginas) : '';
    // El historial de avances de esta página se trae en una sola llamada: al tocar "Avances" se ve sin esperar.
    precargarAvancesInt(pagina);
  }
  function paginadorIM(paginas) {
    if (paginas <= 1) return '';
    var p = IM.pag, nums = [], i;
    for (i = 1; i <= paginas; i++) if (i === 1 || i === paginas || Math.abs(i - p) <= 1) nums.push(i);
    var html = '<span class="im-pags"><button type="button" class="im-p" data-impag="' + (p - 1) + '"' + (p === 1 ? ' disabled' : '') + ' aria-label="Página anterior"><i class="fa-solid fa-chevron-left"></i></button>';
    nums.forEach(function (n, k) {
      if (k && n - nums[k - 1] > 1) html += '<span class="im-gap">…</span>';
      html += '<button type="button" class="im-p' + (n === p ? ' on' : '') + '" data-impag="' + n + '"' + (n === p ? ' aria-current="page"' : '') + '>' + n + '</button>';
    });
    return html + '<button type="button" class="im-p" data-impag="' + (p + 1) + '"' + (p === paginas ? ' disabled' : '') + ' aria-label="Página siguiente"><i class="fa-solid fa-chevron-right"></i></button></span>';
  }
  function conectarIntMiembro() {
    var ov = $('#ovIntMiembro'); if (!ov) return;
    ov.addEventListener('click', function (e) {
      var f = e.target.closest('[data-imfiltro]'); if (f) { IM.filtro = f.getAttribute('data-imfiltro'); IM.pag = 1; pintarIntMiembro(); return; }
      var pg = e.target.closest('[data-impag]');
      if (pg) { if (pg.disabled) return; IM.pag = parseInt(pg.getAttribute('data-impag'), 10) || 1; pintarIntMiembro(); var b = $('#ovIntMiembro .mbody'); if (b) b.scrollTop = 0; return; }
      var av = e.target.closest('[data-intavances]'); if (av) abrirAvancesInt(av.getAttribute('data-intavances'));
    });
    // Al acercarse al botón, se asegura su historial (por si la precarga aún no llegó).
    ov.addEventListener('pointerover', function (e) {
      var av = e.target.closest && e.target.closest('[data-intavances]'); if (!av) return;
      var a = actIntPorId(av.getAttribute('data-intavances')); if (a && !avIntAlDia(a)) precargarAvancesInt([a]);
    });
  }

  function wSolicitudes(S) {
    var mias = S.filter(function (s) { return s._participa !== false; });
    if (!mias.length) return wVacio('inbox', 'Sin solicitudes por ahora.');
    var c = { Solicitado: 0, Pendiente: 0, Atendido: 0 };
    mias.forEach(function (s) { c[s.Estado] = (c[s.Estado] || 0) + 1; });
    var rec = S.filter(function (s) { return (s._paraMi || String(s.Para_ID) === String(PERFIL.id)) && s.Estado !== 'Atendido'; }).length;
    return donutHtml([
      { l: 'Solicitadas', v: c.Solicitado || 0, c: 'var(--info)' },
      { l: 'Reabiertas', v: c.Pendiente || 0, c: 'var(--warn)' },
      { l: 'Atendidas', v: c.Atendido || 0, c: 'var(--ok)' }
    ], String(rec), rec === 1 ? 'por atender' : 'por atender');
  }
  function wCarga(T) {
    var m = {};
    T.forEach(function (t) { if (t.Estado_Tarea === 'Publicado' || !t.Disenador) return; m[t.Disenador] = (m[t.Disenador] || 0) + 1; });
    var arr = Object.keys(m).map(function (k) { return { l: k, v: m[k], c: 'var(--info)' }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 6);
    return arr.length ? hbarsHtml(arr) : wVacio('user-pen', 'Ningún diseñador tiene producciones abiertas.');
  }
  function wClientes(T) {
    var m = {};
    T.forEach(function (t) { var k = t.Cliente || '—'; m[k] = (m[k] || 0) + 1; });
    var arr = Object.keys(m).map(function (k) { return { l: k, v: m[k], c: 'var(--key)' }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 6);
    return arr.length ? hbarsHtml(arr) : wVacio('building', 'Sin producciones por cliente todavía.');
  }
  function wRitmo(T) {
    // Producciones con actividad por semana (últimas 8 semanas, lunes a domingo).
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    var cols = [];
    for (var i = 7; i >= 0; i--) { var d = new Date(lunes); d.setDate(lunes.getDate() - i * 7); cols.push({ ini: d, l: ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2), vals: [0] }); }
    var hay = 0;
    T.forEach(function (t) {
      var f = _fechaDe(t.Fecha_Actualizacion); if (!f) return;
      // Busca la semana cuyo inicio <= f < inicio + 7 días.
      var idx = -1;
      for (var k = 0; k < cols.length; k++) { var fin = new Date(cols[k].ini); fin.setDate(fin.getDate() + 7); if (f >= cols[k].ini && f < fin) { idx = k; break; } }
      if (idx >= 0) { cols[idx].vals[0]++; hay++; }
    });
    if (!hay) return wVacio('chart-column', 'Sin actividad en las últimas 8 semanas.');
    return vbarsHtml(cols, [{ l: 'Producciones', c: 'var(--fill)' }]);
  }
  function wPublicacionesMes(T) {
    var hoy = new Date(), cols = [], hay = 0;
    for (var i = 5; i >= 0; i--) { var d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); cols.push({ y: d.getFullYear(), m: d.getMonth(), l: MESES_C[d.getMonth()], vals: [0] }); }
    T.forEach(function (t) {
      var f = _fechaDe(t.Fecha_Actualizacion); if (!f) return;
      cols.forEach(function (c) { if (c.y === f.getFullYear() && c.m === f.getMonth()) { c.vals[0]++; hay++; } });
    });
    if (!hay) return wVacio('chart-column', 'Aún no hay publicaciones en los últimos 6 meses.');
    return vbarsHtml(cols, [{ l: 'Publicaciones', c: 'var(--fill)' }]);
  }
  function wMisActividades(acts) {
    var mias = acts.filter(function (a) { return a._esResponsable; });
    if (!acts.length) return wVacio('list-check', 'No tienes actividades internas.');
    var c = { 'Pendiente': 0, 'En Progreso': 0, 'Finalizado': 0 };
    mias.forEach(function (a) { c[a.Estado] = (c[a.Estado] || 0) + 1; });
    var compartidas = acts.length - mias.length;
    var prox = mias.filter(function (a) { return a.Estado !== 'Finalizado' && diasHasta(a.Fecha_Limite) !== null; })
      .sort(function (a, b) { return diasHasta(a.Fecha_Limite) - diasHasta(b.Fecha_Limite); })[0];
    var html = miniStats([{ v: c['Pendiente'], l: 'Pendientes' }, { v: c['En Progreso'], l: 'En progreso' }, { v: c['Finalizado'], l: 'Finalizadas' }]);
    html += '<ul class="mini-list">';
    if (prox) html += '<li class="ml" data-go="vistaMisActividades"><span class="ml-ic"><i class="fa-regular fa-calendar"></i></span><span class="ml-b"><b>' + esc(prox.Titulo) + '</b><span>Próxima · vence ' + esc(prox.Fecha_Limite) + '</span></span></li>';
    if (compartidas) html += '<li class="ml" data-go="vistaMisActividades"><span class="ml-ic"><i class="fa-solid fa-share-nodes"></i></span><span class="ml-b"><b>' + compartidas + (compartidas === 1 ? ' actividad compartida contigo' : ' actividades compartidas contigo') + '</b><span>De tu equipo</span></span></li>';
    return html + '</ul>';
  }
  function wGrupales(G) {
    var abiertas = G.filter(function (g) { return g.Estado === 'Abierta'; })
      .sort(function (a, b) { return String(b.Fecha_Actualizacion).localeCompare(String(a.Fecha_Actualizacion)); }).slice(0, 4);
    if (!abiertas.length) return wVacio('comments', 'No hay chats de trabajo abiertos.');
    return '<ul class="mini-list">' + abiertas.map(function (g) {
      return '<li class="ml" data-grup="' + esc(g.ID) + '"><span class="ml-ic"><i class="fa-solid fa-comments"></i></span><span class="ml-b"><b>' + esc(g.Titulo) + '</b><span>' +
        ((g.ParticipantesNombres || []).length + 1) + ' participantes · ' + esc(String(g.Fecha_Actualizacion || '').slice(0, 10)) + '</span></span>' +
        (noLeidosDe(g) ? '<span class="ml-n ml-nl" title="Mensajes sin leer">' + noLeidosDe(g) + ' nuevos</span>' : '<span class="ml-n"><i class="fa-regular fa-message"></i> ' + (g.NumMensajes || 0) + '</span>') + '</li>';
    }).join('') + '</ul>';
  }
  function wEquipo(U) {
    var activos = U.filter(function (u) { return u.Estado !== 'Inactivo'; });
    if (!activos.length) return wVacio('users', 'Aún no hay usuarios registrados.');
    var roles = {}, areas = {};
    activos.forEach(function (u) { roles[u.Rol] = (roles[u.Rol] || 0) + 1; var a = (u.Area && !esSinAreaUI(u.Area)) ? u.Area : 'Sin área'; areas[a] = (areas[a] || 0) + 1; });
    var ms = miniStats(['Administrador', 'Coordinador', 'Diseñador'].filter(function (r) { return roles[r]; }).map(function (r) {
      return { v: roles[r], l: r === 'Diseñador' ? 'Diseñadores' : r === 'Coordinador' ? 'Coordinadores' : 'Administradores' };
    }));
    var arr = Object.keys(areas).map(function (k) { return { l: k, v: areas[k], c: 'var(--violet)' }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
    return ms + hbarsHtml(arr);
  }
  function wContabilidad(cIn) {
    var c = cIn || (DASH_MOD && DASH_MOD.conta);
    if (!c) return null;
    var a = c.actual;
    var cols = c.meses.map(function (m) { var p = String(m.mes).split('-'); return { l: MESES_C[(+p[1] || 1) - 1], vals: [m.ingresos, m.egresos + m.impuestos] }; });
    var hay = c.meses.some(function (m) { return m.ingresos || m.egresos || m.impuestos; });
    return miniStats([
      { v: money(a.ingresos), l: 'Ingresos del mes' },
      { v: money(a.egresos + a.impuestos), l: 'Egresos + impuestos' },
      { v: money(a.utilidad), l: 'Utilidad del mes', cls: a.utilidad >= 0 ? 'pos' : 'neg' },
      { v: money(c.porCobrar.monto), l: c.porCobrar.n + (c.porCobrar.n === 1 ? ' factura por cobrar' : ' facturas por cobrar') }
    ]) + (hay ? vbarsHtml(cols, [{ l: 'Ingresos', c: 'var(--ok)' }, { l: 'Egresos + impuestos', c: 'var(--danger)' }], function (v) { return money(v); })
              : wVacio('calculator', 'Registra compras, gastos o facturas para ver la evolución mensual.'));
  }
  function wRH() {
    if (!DASH_MOD) return null;
    var r = DASH_MOD.rh;
    if (!r) return wVacio('id-card', 'Disponible para administradores.');
    if (!r.activos && !r.inactivos) return wVacio('id-card', 'Aún no hay empleados registrados.');
    return miniStats([{ v: r.activos, l: 'Activos' }, { v: money(r.planilla), l: 'Planilla mensual' }]) +
      (r.porArea.length ? hbarsHtml(r.porArea.slice(0, 5).map(function (x) { return { l: x.area, v: x.n, c: 'var(--gold)' }; })) : '');
  }
  function wRedes(T) {
    var redes = [
      { k: 'Link_TikTok', l: 'TikTok', c: '#e9eef9' }, { k: 'Link_Instagram', l: 'Instagram', c: '#e1306c' },
      { k: 'Link_Facebook', l: 'Facebook', c: '#1877F2' }, { k: 'Link_YouTube', l: 'YouTube', c: '#FF0000' }
    ];
    var arr = redes.map(function (r) { return { l: r.l, c: r.c, v: T.filter(function (t) { return t[r.k]; }).length }; });
    return arr.some(function (x) { return x.v; }) ? hbarsHtml(arr) : wVacio('share-nodes', 'Tus publicaciones aparecerán aquí por red social.');
  }
  function wPublicaciones(T) {
    var arr = T.slice().sort(function (a, b) { return String(b.Fecha_Actualizacion || '').localeCompare(String(a.Fecha_Actualizacion || '')); }).slice(0, 6);
    if (!arr.length) return wVacio('images', 'Cuando el estudio te reporte publicaciones, las verás aquí.');
    return '<div class="pub-strip">' + arr.map(function (t) {
      return '<div class="pub" data-tarea="' + esc(t.ID_Tarea) + '" tabindex="0"' + (t.URL_Portada ? ' style="background-image:url(\'' + esc(t.URL_Portada) + '\')"' : '') + '>' +
        (t.URL_Portada ? '' : '<span class="ph"><i class="fa-solid fa-image"></i></span>') + '<b>' + esc(t.Titulo) + '</b></div>';
    }).join('') + '</div>';
  }
  // Accesos rápidos: los módulos visibles en el menú para este rol (con su contador si lo tienen).
  function wAccesos() {
    var items = $all('#navMenu .navlink[data-view]').filter(function (a) {
      if (a.classList.contains('hide')) return false;
      var g = a.closest('.navgroup'); if (g && g.classList.contains('hide')) return false;
      return a.getAttribute('data-view') !== 'vistaResumen';
    }).map(function (a) {
      var cl = a.cloneNode(true);
      var n = 0;
      $all('.badge-n', cl).forEach(function (b) { if (b.style.display !== 'none') n += parseInt(b.textContent, 10) || 0; });
      $all('.nav-badges,.badge-n,.badge-super,i', cl).forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
      var ic = a.querySelector('i');
      return { v: a.getAttribute('data-view'), l: cl.textContent.replace(/\s+/g, ' ').trim(), ic: ic ? ic.className : 'fa-solid fa-circle', n: n };
    });
    return '<div class="quick">' + items.map(function (x) {
      return '<button type="button" class="qk" data-go="' + esc(x.v) + '"><i class="' + esc(x.ic) + '"></i><span>' + esc(x.l) + '</span>' + (x.n ? '<em>' + x.n + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }

  /* ---------- Modelo por rol ---------- */
  function modeloDashboard() {
    var rol = PERFIL.rol, T = DATA.tareas || [], S = DATA.solicitudes || [], A = DATA.misActividades || [], G = DATA.grupales || [];
    var c = contarPorEstado(T);
    var enCurso = c['Pendiente'] + c['En Progreso'];
    var vencidas = T.filter(function (t) { var d = diasHasta(t.Fecha_Limite); return CERRADOS.indexOf(t.Estado_Tarea) === -1 && d !== null && d < 0; }).length;
    var porAtender = S.filter(function (s) { return (s._paraMi || String(s.Para_ID) === String(PERFIL.id)) && s.Estado !== 'Atendido'; }).length;
    var actPend = A.filter(function (a) { return a._esResponsable && a.Estado !== 'Finalizado'; }).length;
    var footVenc = vencidas ? { t: vencidas + (vencidas === 1 ? ' vencida' : ' vencidas'), cls: 'down' } : { t: 'Ninguna vencida', cls: 'up' };
    var K = [], W = [];
    function kpi(k, ic, n, l, go, foot, fmt) { K.push({ k: k, ic: ic, n: n, l: l, go: go || '', foot: foot ? foot.t : '', fcls: foot ? foot.cls || '' : '', fmt: fmt || 'int' }); }
    function wid(k, span, titulo, sub, ic, color, html, link) { if (html == null) html = '<div class="skeleton"></div>'; W.push({ k: k, span: span, t: titulo, sub: sub || '', ic: ic, c: color || '', html: html, link: link || '' }); }

    var hora = new Date().getHours();
    var saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
    var nombre = String(PERFIL.nombre || '').trim().split(/\s+/)[0] || '';
    var subs = {
      'SuperAdmin': 'Así va la operación completa del estudio.',
      'Administrador': 'Así va la operación del estudio: producción, equipo y finanzas.',
      'Coordinador': 'Tus producciones, tu equipo y lo que espera revisión.',
      'Diseñador': 'Tu cola de trabajo y lo que vence pronto.',
      'Contabilidad': 'Las finanzas del estudio y tus actividades del área.',
      'Cliente': 'Los resultados de tus campañas, al día.'
    };

    if (rol === 'Cliente') {
      var mesAct = new Date();
      var esteMes = T.filter(function (t) { var f = _fechaDe(t.Fecha_Actualizacion); return f && f.getMonth() === mesAct.getMonth() && f.getFullYear() === mesAct.getFullYear(); }).length;
      var redesCon = ['Link_TikTok', 'Link_Instagram', 'Link_Facebook', 'Link_YouTube'].filter(function (k) { return T.some(function (t) { return t[k]; }); }).length;
      var ult = T.map(function (t) { return String(t.Fecha_Actualizacion || '').slice(0, 10); }).filter(String).sort().pop();
      var TP = T.filter(function (t) { return t.Estado_Tarea === 'Publicado'; }), porAprobC = porAprobarCli();
      kpi('k5', 'fa-stamp', porAprobC.length, 'Esperan tu aprobación', 'vistaPosts', porAprobC.length ? { t: 'Revísalas y apruébalas', cls: 'up' } : null);
      kpi('k1', 'fa-photo-film', TP.length, 'Publicaciones', 'vistaPosts');
      kpi('k3', 'fa-share-nodes', redesCon, 'Redes con presencia');
      kpi('k4', 'fa-clock-rotate-left', ult ? ult.split('-').reverse().join('/') : '—', 'Última actualización', '', null, 'text');
      wid('aprob', 7, 'Esperan tu aprobación', 'Producciones terminadas que el estudio te reportó', 'fa-stamp', 'c-violet', wAprobCli(porAprobC), 'vistaPosts');
      wid('cliprog', 5, 'Tus programaciones', 'Lo que agendaste con el estudio', 'fa-calendar-days', 'c-gold', wCliProg(), 'vistaCliProg');
      wid('redes', 5, 'Publicaciones por red', 'Dónde se publicó tu contenido', 'fa-share-nodes', 'c-fill', wRedes(TP));
      wid('mes', 7, 'Ritmo de publicación', 'Últimos 6 meses', 'fa-chart-column', 'c-info', wPublicacionesMes(TP));
      wid('pubs', 12, 'Últimas publicaciones', 'Toca una para ver el detalle', 'fa-images', '', wPublicaciones(TP), 'vistaPosts');
      wid('accesos', 12, 'Accesos rápidos', '', 'fa-grip', 'c-violet', wAccesos());
    } else if (rol === 'Contabilidad') {
      var cm = DASH_MOD ? DASH_MOD.conta : null;
      kpi('k6', 'fa-arrow-trend-up', cm ? cm.actual.ingresos : 0, 'Ingresos del mes', 'vistaContFacturas', null, 'money');
      kpi('k1', 'fa-arrow-trend-down', cm ? cm.actual.egresos + cm.actual.impuestos : 0, 'Egresos e impuestos del mes', 'vistaContCalculos', null, 'money');
      kpi('k3', 'fa-sack-dollar', cm ? cm.actual.utilidad : 0, 'Utilidad del mes', 'vistaContCalculos', cm ? { t: cm.actual.utilidad >= 0 ? 'Resultado positivo' : 'Resultado negativo', cls: cm.actual.utilidad >= 0 ? 'up' : 'down' } : null, 'money');
      kpi('k4', 'fa-file-invoice-dollar', cm ? cm.porCobrar.n : 0, 'Facturas por cobrar', 'vistaContFacturas', cm ? { t: money(cm.porCobrar.monto) + ' pendientes', cls: '' } : null);
      kpi('k5', 'fa-list-check', actPend, 'Mis actividades abiertas', 'vistaMisActividades');
      wid('conta', 8, 'Finanzas', 'Ingresos y egresos de los últimos 6 meses', 'fa-sack-dollar', 'c-ok', wContabilidad(), 'vistaContCalculos');
      wid('agenda', 4, 'Próximos vencimientos', 'Tus actividades internas', 'fa-calendar-days', 'c-gold', wAgenda([], A));
      wid('misact', 6, 'Mis actividades', 'Internas del área', 'fa-list-check', 'c-violet', wMisActividades(A), 'vistaMisActividades');
      wid('accesos', 6, 'Accesos rápidos', 'Módulos disponibles para tu área', 'fa-grip', 'c-violet', wAccesos());
    } else {
      if (rol === 'Diseñador') {
        var semana = T.filter(function (t) { var d = diasHasta(t.Fecha_Limite); return CERRADOS.indexOf(t.Estado_Tarea) === -1 && d !== null && d >= 0 && d <= 7; }).length;
        kpi('k1', 'fa-layer-group', enCurso, 'Mi cola de trabajo', 'vistaPosts', footVenc);
        kpi('k4', 'fa-hourglass-half', semana, 'Vencen en 7 días', 'vistaPosts');
        kpi('k3', 'fa-circle-check', c['Finalizado'] + c['Aprobado'] + c['Publicado'], 'Entregadas', 'vistaPosts', { t: c['Publicado'] + ' publicadas', cls: '' });
        kpi('k2', 'fa-inbox', porAtender, 'Solicitudes por atender', 'vistaSolicitudes');
        kpi('k5', 'fa-list-check', actPend, 'Mis actividades abiertas', 'vistaMisActividades');
      } else {
        var aprobador = esAdminRol() || !!PERFIL.puedeAprobar;
        kpi('k1', 'fa-clapperboard', enCurso, 'Producciones en curso', 'vistaPosts', footVenc);
        kpi('k3', 'fa-clipboard-check', c['Finalizado'], aprobador ? 'Esperan aprobación' : 'Finalizadas', 'vistaPosts', { t: c['Aprobado'] + ' aprobadas', cls: '' });
        kpi('k2', 'fa-bullhorn', c['Publicado'], 'Publicadas', 'vistaPosts', { t: T.filter(function (t) { return t.Estado_Reportado === 'Si'; }).length + ' reportadas al cliente', cls: '' });
        kpi('k4', 'fa-inbox', porAtender, 'Solicitudes por atender', 'vistaSolicitudes');
        if (esAdminRol()) {
          var cl = DATA.clientes || [], us = DATA.usuarios || [];
          kpi('k5', 'fa-building', cl.filter(function (x) { return x.Estado !== 'Inactivo'; }).length, 'Clientes activos', 'vistaClientes', { t: 'de ' + cl.length + ' registrados', cls: '' });
          kpi('k6', 'fa-users', us.filter(function (x) { return x.Estado !== 'Inactivo'; }).length, 'Equipo activo', 'vistaUsuarios', { t: us.filter(function (x) { return x.Rol === 'Diseñador'; }).length + ' diseñadores', cls: '' });
        } else {
          kpi('k5', 'fa-user-group', (DATA.disenadores || []).length, 'Mi equipo de área', PERFIL.area ? 'area:' + PERFIL.area : 'vistaAsignaciones');
          kpi('k6', 'fa-list-check', actPend, 'Mis actividades abiertas', 'vistaMisActividades');
        }
      }

      wid('flujo', 8, 'Flujo de producción', T.length + (T.length === 1 ? ' producción' : ' producciones') + ' en total', 'fa-diagram-next', '', wFlujo(T), 'vistaPosts');
      wid('agenda', 4, 'Próximos vencimientos', 'Primero las vencidas en proceso', 'fa-calendar-days', 'c-gold', wAgenda(T, A));
      // Cronograma de clientes: administradores ven todas las programaciones; el resto, las compartidas de sus clientes.
      var PR = DATA.programaciones || [];
      if (esGestorCrono() || PR.length) {
        wid('crono', 12, 'Cronograma de clientes', esAdminRol() ? 'Actividades programadas de todos los clientes y su equipo asignado'
          : rol === 'Coordinador' ? 'Actividades programadas de todos los clientes y su equipo asignado' : 'Actividades programadas de tus clientes asignados',
          'fa-timeline', 'c-info', wCronograma(PR), esAdminRol() ? 'vistaClientes' : '');
      }
      if (esAdminRol()) {
        wid('internas', 12, 'Actividades internas por área', 'Lo que creó cada miembro: pendientes, en progreso y finalizadas', 'fa-list-check', 'c-violet', wInternasArea());
        wid('conta', 8, 'Finanzas', 'Ingresos y egresos de los últimos 6 meses', 'fa-sack-dollar', 'c-ok', wContabilidad(), 'vistaContCalculos');
        wid('rh', 4, 'Personal', 'Recursos Humanos', 'fa-id-card', 'c-gold', wRH(), 'vistaRH');
      }
      wid('solic', 4, 'Solicitudes', 'En las que participas', 'fa-inbox', 'c-info', wSolicitudes(S), 'vistaSolicitudes');
      if (rol === 'Diseñador') {
        wid('misact', 4, 'Mis actividades', 'Internas del equipo', 'fa-list-check', 'c-violet', wMisActividades(A), 'vistaMisActividades');
        wid('grup', 4, 'Chats de trabajo', 'Actividades grupales abiertas', 'fa-comments', 'c-fill', wGrupales(G), 'vistaGrupales');
        wid('ritmo', 6, 'Ritmo semanal', 'Producciones con avance por semana', 'fa-chart-column', 'c-fill', wRitmo(T));
        wid('cli', 6, 'Mis producciones por cliente', 'Todas las etapas', 'fa-building', '', wClientes(T));
      } else {
        wid('carga', 4, 'Carga por responsable', 'Producciones abiertas', 'fa-user-pen', 'c-info', wCarga(T), esAdminRol() || rol === 'Coordinador' ? 'vistaAsignaciones' : '');
        wid('cli', 4, 'Producciones por cliente', 'Top 6', 'fa-building', '', wClientes(T), esAdminRol() ? 'vistaClientes' : '');
        wid('ritmo', 4, 'Ritmo semanal', 'Producciones con avance por semana', 'fa-chart-column', 'c-fill', wRitmo(T));
        wid('grup', 4, 'Chats de trabajo', 'Actividades grupales abiertas', 'fa-comments', 'c-fill', wGrupales(G), 'vistaGrupales');
        if (esAdminRol()) wid('equipo', 4, 'Equipo', 'Usuarios activos por rol y área', 'fa-users', 'c-violet', wEquipo(DATA.usuarios || []), 'vistaUsuarios');
        else wid('misact', 4, 'Mis actividades', 'Internas del equipo', 'fa-list-check', 'c-violet', wMisActividades(A), 'vistaMisActividades');
      }
      wid('accesos', 12, 'Accesos rápidos', 'Módulos disponibles para tu rol', 'fa-grip', 'c-violet', wAccesos());
    }

    var nPorAprob = rol === 'Cliente' ? 0 : porAprobarDelJefe().length;
    var fecha = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
    var hero = '<div class="dash-hello"><small><span class="dot-live"></span>' + esc(fecha.charAt(0).toUpperCase() + fecha.slice(1)) + '</small>' +
      '<h2>' + esc(saludo + (nombre ? ', ' + nombre : '')) + '</h2><p>' + esc(subs[rol] || '') + '</p></div>' +
      '<div class="dash-meta"><span class="dash-chip"><i class="fa-solid fa-id-badge"></i>' + esc(rol === 'Cliente' ? 'Cliente' : (PERFIL.cargo || rol)) + '</span>' +
      (PERFIL.area ? '<span class="dash-chip"><i class="' + esc((areaDefUI(PERFIL.area) || {}).icono ? 'fa-solid ' + areaDefUI(PERFIL.area).icono : 'fa-solid fa-sitemap') + '"></i>' + esc((areaDefUI(PERFIL.area) || {}).etiqueta || PERFIL.area) + '</span>' : '') +
      (vencidas && rol !== 'Cliente' ? '<span class="dash-chip"><i class="fa-solid fa-triangle-exclamation" style="color:var(--danger)"></i>' + vencidas + (vencidas === 1 ? ' producción vencida' : ' producciones vencidas') + '</span>' : '') +
      (porAtender ? '<span class="dash-chip"><i class="fa-solid fa-inbox"></i>' + porAtender + ' por atender</span>' : '') +
      (nPorAprob ? '<span class="dash-chip dash-chip-go" data-fpost-go="Por Aprobar" role="button" tabindex="0"><i class="fa-solid fa-stamp" style="color:var(--violet)"></i>' + nPorAprob + (nPorAprob === 1 ? ' producción por aprobar' : ' producciones por aprobar') + '</span>' : '') + '</div>';
    return { hero: hero, kpis: K, widgets: W };
  }

  function pintarDashSkeleton() {
    var k = $('#kpis'), g = $('#dashGrid'), h = $('#dashHero');
    if (!k || !g) return;
    dashSig = '';
    if (h) h.innerHTML = '<div class="dash-hello"><small><span class="dot-live"></span>Cargando…</small><h2>' + esc(PERFIL ? 'Hola, ' + String(PERFIL.nombre || '').split(/\s+/)[0] : 'Hola') + '</h2></div>';
    k.innerHTML = [1, 2, 3, 4].map(function () { return '<div class="kpi sk"><div class="skeleton" style="height:100%"></div></div>'; }).join('');
    g.innerHTML = [8, 4, 4, 4, 4].map(function (s) { return '<div class="w s' + s + ' sk"><div class="skeleton"></div></div>'; }).join('');
  }

  function pedirResumenModulos() {
    if (!(esAdminRol() || (PERFIL && PERFIL.rol === 'Contabilidad')) || dashModCargando || !SESSION) return;
    if (!DASH_MOD) { var g = swrDato('mod'); if (g) { DASH_MOD = g; dashModTs = 0; } }
    if (DASH_MOD && (Date.now() - dashModTs) < 60000) return;
    var vista = $('#vistaResumen');
    if (DASH_MOD && !(vista && vista.classList.contains('show'))) return;
    dashModCargando = true;
    gr('resumenModulos', SESSION).then(function (r) {
      if (r && r.ok) { var cambio = JSON.stringify(r) !== JSON.stringify(DASH_MOD); DASH_MOD = r; dashModTs = Date.now(); swrPoner('mod', r); if (cambio) pintarDashboard(); }
    }).catch(function () {}).then(function () { dashModCargando = false; });
  }

  function pintarDashboard() {
    if (!PERFIL || !$('#dashGrid')) return;
    if (!DATA || !DATA.tareas) { pintarDashSkeleton(); return; }
    pedirResumenModulos();
    var m = modeloDashboard();
    var sig = JSON.stringify(m);
    if (sig === dashSig) return;
    dashSig = sig;
    var vista = $('#vistaResumen');
    var anim = animPanelOn() && !!vista && vista.classList.contains('show');

    $('#dashHero').innerHTML = m.hero;

    var animarKpis = anim && !dashKpiAnimado;
    $('#kpis').innerHTML = m.kpis.map(function (k) {
      var txt = k.fmt === 'text' ? k.n : k.fmt === 'money' ? money(k.n) : _int(k.n);
      return '<div class="kpi ' + k.k + (k.go ? ' go' : '') + (animarKpis ? ' w-anim' : '') + '"' + (k.go ? ' data-go="' + esc(k.go) + '" tabindex="0" role="button"' : '') + '>' +
        '<div class="ic"><i class="fa-solid ' + k.ic + '"></i></div><b' + (k.fmt === 'int' ? ' data-n="' + (Number(k.n) || 0) + '"' : '') + '>' + esc(txt) + '</b><span>' + esc(k.l) + '</span>' +
        (k.foot ? '<span class="kpi-foot ' + k.fcls + '">' + esc(k.foot) + '</span>' : '') + '</div>';
    }).join('');
    if (animarKpis) {
      dashKpiAnimado = true;
      $all('#kpis [data-n]').forEach(function (b) { contar(b, parseFloat(b.getAttribute('data-n')), function (v) { return _int(v); }, 850); });
    }

    var d = 0;
    $('#dashGrid').innerHTML = m.widgets.map(function (w) {
      var listo = w.html.indexOf('class="skeleton"') === -1;
      var a = anim && listo && !dashAnimados[w.k];
      if (a) dashAnimados[w.k] = true;
      return '<section class="w s' + w.span + (a ? ' w-anim' : '') + (listo ? '' : ' sk') + '" style="--d:' + (a ? d++ : 0) + '" data-w="' + esc(w.k) + '">' +
        '<header class="w-head"><span class="w-ic ' + w.c + '"><i class="fa-solid ' + w.ic + '"></i></span>' +
        '<h3>' + esc(w.t) + (w.sub ? '<span class="w-sub">' + esc(w.sub) + '</span>' : '') + '</h3>' +
        (w.link ? '<button type="button" class="w-link" data-go="' + esc(w.link) + '">Ver todo <i class="fa-solid fa-chevron-right" style="font-size:.6rem"></i></button>' : '') +
        '</header>' + w.html + '</section>';
    }).join('');
  }

  function fijarIntArea(k) {
    intAreaFiltro = k || '';
    try { sessionStorage.setItem('estudio.intArea', intAreaFiltro); } catch (e) {}
    pintarDashboard();
  }
  // Interacciones del dashboard (delegación: sobreviven a cada repintado).
  function conectarDashboard() {
    var vista = $('#vistaResumen'); if (!vista) return;
    function activar(t) {
      var fp = t.closest('[data-fpost-go]');
      if (fp) {
        fltr.post = fp.getAttribute('data-fpost-go');
        $all('[data-fpost]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-fpost') === fltr.post); });
        irAVista('vistaPosts'); pintarPosts(); return true;
      }
      var agt = t.closest('[data-agtab]');
      if (agt) {
        agendaTab = agt.getAttribute('data-agtab'); pintarDashboard();
        var b2 = $('#dashGrid [data-agtab="' + agendaTab + '"]'); if (b2) try { b2.focus(); } catch (er) {}
        return true;
      }
      var tar = t.closest('[data-tarea]'); if (tar) { abrirDetalle(tar.getAttribute('data-tarea')); return true; }
      var gp = t.closest('[data-grup]'); if (gp) { abrirChatGrupal(gp.getAttribute('data-grup')); return true; }
      var iav = t.closest('[data-intavances]'); if (iav) { abrirAvancesInt(iav.getAttribute('data-intavances')); return true; }
      if (t.closest('[data-intarea]')) return true;
      var ias = t.closest('[data-intareasel]'); if (ias) { fijarIntArea(ias.getAttribute('data-intareasel')); return true; }
      var imb = t.closest('[data-intmiembro]'); if (imb) { abrirIntMiembro(imb.getAttribute('data-intmiembro')); return true; }
      if (t.closest('.reu-btn')) return true;          // enlace de reunión: se abre en otra pestaña
      var pc = t.closest('[data-progcli]'); if (pc) { abrirProgDetalle(pc.getAttribute('data-progcli')); return true; }
      if (t.closest('[data-cronograma]')) { abrirCronograma(cronoFiltroCli); return true; }
      if (t.closest('[data-nuevaprog]')) { abrirProgramacion(null, cronoFiltroCli); return true; }
      if (t.closest('[data-cliprognueva]')) { abrirProgramacion(null); return true; }
      var pfv = t.closest('[data-pfver]'); if (pfv) { abrirDetalle(pfv.getAttribute('data-pfver')); return true; }
      if (t.closest('[data-cronofiltro]')) return true;
      var go = t.closest('[data-go]'); if (go) { irAVista(go.getAttribute('data-go')); window.scrollTo(0, 0); return true; }
      return false;
    }
    vista.addEventListener('click', function (e) { if (e.target.closest('#dashHero,#kpis,#dashGrid')) activar(e.target); });
    // Filtro del cronograma por cliente (se conserva entre repintados).
    vista.addEventListener('change', function (e) {
      if (e.target.matches('[data-intarea]')) { fijarIntArea(e.target.value); var s3 = $('#dashGrid [data-intarea]'); if (s3) try { s3.focus(); } catch (er) {} return; }
      if (e.target.matches('[data-cronofiltro]')) { cronoFiltroCli = e.target.value; pintarDashboard(); var s2 = $('#dashGrid [data-cronofiltro]'); if (s2) try { s2.focus(); } catch (er) {} }
    });
    vista.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.kpi.go,.ag,.pub,.pf-card,.crono-node,[data-intareasel],[data-intmiembro],.dash-chip-go')) { e.preventDefault(); activar(e.target); }
    });
  }

  /* ============================ ÁREAS / DEPARTAMENTOS ============================
   * Catálogo espejo del servidor (Code.gs · AREAS): cada área con sus cargos y el rol del sistema que da cada cargo.
   * Módulo de área: jefe y asistente (designables por administradores), equipo, cargos, producciones y clientes
   * del área. Los datos llegan de resumenArea (permisos validados en el servidor).
   * ============================================================================== */
  var AREAS_UI = [
    { k: 'Administración', etiqueta: 'Administración', tipo: 'admin', icono: 'fa-building-shield',
      cargos: ['Administrador', 'Asistente de Administración'], descripcion: 'Administra toda la información del sistema; visualiza y accede a todos los módulos.' },
    { k: 'Contabilidad', etiqueta: 'Contabilidad', tipo: 'conta', icono: 'fa-calculator',
      cargos: ['Contador', 'Asistente Contable'], descripcion: 'Accede al módulo de Contabilidad y a sus actividades internas.' },
    { k: 'Pre-Producción', etiqueta: 'Pre-Producción (Realización)', tipo: 'prod', icono: 'fa-video',
      cargos: ['Coordinador', 'Camarógrafo', 'Fotógrafo', 'Escenógrafo', 'Director de Casting', 'Técnico de luces', 'Técnico de sonido', 'Guionista'],
      descripcion: 'Grabación y realización: producciones propias y compartidas, actividades internas y grupales.' },
    { k: 'Post-Producción', etiqueta: 'Post-Producción', tipo: 'prod', icono: 'fa-film',
      cargos: ['Coordinador', 'Editor', 'Montaje', 'Supervisor'], descripcion: 'Edición y montaje: producciones propias y compartidas, actividades internas y grupales.' },
    { k: 'Marketing y Social Media', etiqueta: 'Marketing y Social Media', tipo: 'prod', icono: 'fa-bullhorn',
      cargos: ['Coordinador', 'Diseñador gráfico', 'Social Media Manager', 'Community Manager', 'Creador de Contenidos'],
      descripcion: 'Diseño y redes: producciones propias y compartidas, actividades internas y grupales.' }
  ];
  var AREAS_LEGADO_UI = { marketing: 'Marketing y Social Media', produccion: 'Pre-Producción', realizacion: 'Pre-Producción', preproduccion: 'Pre-Producción',
    preproduccionrealizacion: 'Pre-Producción', postproduccion: 'Post-Producción', administracion: 'Administración', contabilidad: 'Contabilidad', marketingysocialmedia: 'Marketing y Social Media' };
  function _nk(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function areaCanonUI(a) {
    var n = _nk(a); if (!n) return '';
    for (var i = 0; i < AREAS_UI.length; i++) if (_nk(AREAS_UI[i].k) === n) return AREAS_UI[i].k;
    return AREAS_LEGADO_UI[n] || '';
  }
  function areaDefUI(a) { var k = areaCanonUI(a); return AREAS_UI.filter(function (x) { return x.k === k; })[0] || null; }
  // "Sin Área" (Recursos Humanos): Coordinadores que no pertenecen a ningún área de producción. No es un área del sistema.
  var SIN_AREA_UI = { k: 'Sin Área', etiqueta: 'Sin Área', tipo: 'sinarea', cargos: ['Coordinador'] };
  function esSinAreaUI(a) { return _nk(a) === 'sinarea'; }
  // Para el formulario de empleados: el área elegida o "Sin Área".
  function areaEmpDefUI(a) { return areaDefUI(a) || (esSinAreaUI(a) ? SIN_AREA_UI : null); }
  function cargoEnAreaUI(area, cargo) { var d = areaEmpDefUI(area); return !!d && d.cargos.indexOf(cargo) !== -1; }
  function rolDeCargoUI(area, cargo) {
    if (esSinAreaUI(area) && SIN_AREA_UI.cargos.indexOf(cargo) !== -1) return 'Coordinador';
    var d = areaDefUI(area);
    if (d && d.cargos.indexOf(cargo) !== -1) return d.tipo === 'admin' ? 'Administrador' : d.tipo === 'conta' ? 'Contabilidad' : (cargo === 'Coordinador' ? 'Coordinador' : 'Diseñador');
    return ['Administrador', 'Coordinador', 'Diseñador'].indexOf(cargo) !== -1 ? cargo : '';
  }
  function pintarRolSidebar() {
    var el = $('#uRol'); if (!el || !PERFIL) return;
    var def = areaEmpDefUI(PERFIL.area);
    el.textContent = PERFIL.cargo ? PERFIL.cargo + (def ? ' · ' + def.etiqueta : '') : PERFIL.rol;
  }

  /* ===================== CARGA INSTANTÁNEA DE SECCIONES (memoria + actualización en segundo plano) =====================
   * Áreas, Contabilidad, Recursos Humanos, SuperAdmin, la clave de una cuenta y el historial de solicitudes de una producción:
   * - Lo último cargado se muestra AL INSTANTE (memoria de la pestaña, también tras recargar la página).
   * - Si los datos del sistema no cambiaron desde entonces (misma versión del panel) no se vuelve a pedir nada;
   *   si cambiaron (o pasaron más de 2 min), se actualiza en segundo plano y se repinta solo si hay diferencias.
   * - Tras ingresar se precargan en segundo plano, en pocas llamadas, las secciones a las que tiene acceso el usuario. */
  var SWR = {}, SWR_KEY = 'estudio.swr', SWR_VUELO = {}, swrGuardarTimer = 0, swrLeido = false, SWR_EDAD = 15000;
  function swrLeerLocal() {
    if (swrLeido) return; swrLeido = true;
    try { var j = JSON.parse(sessionStorage.getItem(SWR_KEY) || 'null'); if (j && j.token === SESSION && j.d) SWR = j.d; } catch (e) {}
  }
  function swrGuardarLocal() {
    clearTimeout(swrGuardarTimer);
    swrGuardarTimer = setTimeout(function () {
      try { sessionStorage.setItem(SWR_KEY, JSON.stringify({ token: SESSION, d: SWR })); }
      catch (e) { try { sessionStorage.removeItem(SWR_KEY); } catch (e2) {} }
    }, 400);
  }
  function swrBorrar() { SWR = {}; SWR_VUELO = {}; swrLeido = false; try { sessionStorage.removeItem(SWR_KEY); } catch (e) {} }
  function swrDato(key) { swrLeerLocal(); var c = SWR[key]; return c ? c.data : null; }
  function swrAlDia(key) { var c = SWR[key]; return !!(c && DATA && DATA.ver && c.ver === DATA.ver && Date.now() - c.t < SWR_EDAD); }
  function swrPoner(key, data, ver) { SWR[key] = { data: data, ver: ver || (DATA && DATA.ver) || '', t: Date.now() }; swrGuardarLocal(); }
  function swrInvalidar(prefijo) { Object.keys(SWR).forEach(function (k) { if (k.indexOf(prefijo) === 0) SWR[k].ver = ''; }); }
  /**
   * Muestra lo guardado (si hay) y, si hace falta, lo actualiza en segundo plano.
   * pedir() devuelve la promesa de la llamada al servidor; pintar(data, desdeMemoria) dibuja.
   */
  function swr(key, pedir, pintar, forzar) {
    swrLeerLocal();
    var c = SWR[key], sig = c ? JSON.stringify(c.data) : '';
    if (c) { try { pintar(c.data, true); } catch (e) { if (window.console) console.error(e); } }
    if (c && !forzar && swrAlDia(key)) return Promise.resolve(c.data);
    if (SWR_VUELO[key]) return SWR_VUELO[key];
    var ver = (DATA && DATA.ver) || '';
    var p = pedir().then(function (r) {
      delete SWR_VUELO[key];
      if (!r || r.ok === false) { if (!c) pintar(r, false); return r; }
      swrPoner(key, r, r.ver || ver);
      if (JSON.stringify(r) !== sig) pintar(r, false);
      return r;
    }, function (e) { delete SWR_VUELO[key]; throw e; });
    SWR_VUELO[key] = p;
    return p;
  }
  // Precarga en segundo plano de las secciones del usuario (al ingresar y luego como máximo cada 3 min).
  var precargaSecTs = 0, precargaSecTimer = 0;
  function areasAccesibles() {
    return $all('#navMenu .navlink[data-area]').filter(function (a) { return !a.classList.contains('hide') && !(a.closest('.navgroup') || {}).classList.contains('hide'); })
      .map(function (a) { return a.getAttribute('data-area'); });
  }
  function programarPrecargaSecciones() {
    if (!PERFIL || PERFIL.rol === 'Cliente') return;
    clearTimeout(precargaSecTimer);
    precargaSecTimer = setTimeout(precargarSecciones, precargaSecTs ? 2500 : 900);
  }
  function precargarSecciones() {
    if (!SESSION || !PERFIL) return;
    if (precargaSecTs && Date.now() - precargaSecTs < 180000) return;
    precargaSecTs = Date.now();
    var ver = (DATA && DATA.ver) || '', tareas = [];
    var areas = areasAccesibles().filter(function (a) { return !swrAlDia('area:' + a); });
    if (areas.length) tareas.push(function () {
      return gr('resumenAreasLote', SESSION, areas).then(function (r) {
        if (r && r.ok && r.areas) Object.keys(r.areas).forEach(function (a) { swrPoner('area:' + a, r.areas[a], r.areas[a].ver || ver); });
      });
    });
    var adm = esAdminRol();
    if ((adm || PERFIL.rol === 'Contabilidad') && !swrAlDia('cont')) tareas.push(function () { return gr('cargarContabilidad', SESSION).then(function (r) { if (r && r.ok) swrPoner('cont', r, ver); }); });
    if (adm && !swrAlDia('rh')) tareas.push(function () { return gr('cargarRH', SESSION).then(function (r) { if (r && r.ok) swrPoner('rh', r, ver); }); });
    if (PERFIL.rol === 'SuperAdmin') {
      if (!swrAlDia('lic')) tareas.push(function () { return gr('obtenerLicencia', SESSION).then(function (r) { if (r && r.ok) swrPoner('lic', r, ver); }); });
      if (!swrAlDia('link')) tareas.push(function () { return gr('obtenerLinkAcceso', SESSION).then(function (r) { if (r && r.ok) swrPoner('link', r, ver); }); });
    }
    // Historial de avances de mis actividades internas (una sola llamada).
    if ((DATA.misActividades || []).some(function (a) { return !avIntAlDia(a); })) tareas.push(function () { return precargarAvancesInt(DATA.misActividades); });
    // Una tras otra, para no competir con lo que el usuario esté haciendo.
    tareas.reduce(function (p, t) { return p.then(function () { return t().catch(function () {}); }); }, Promise.resolve());
  }

  var areaActual = '', areaAnimados = {}, areaSig = '', areaTs = 0;

  function cargarArea(area, conSpinner) {
    if (!SESSION) return;
    var hay = !!swrDato('area:' + area);
    if (conSpinner && !hay) {
      $('#areaHead').innerHTML = '<div class="w sk" style="min-height:150px"><div class="skeleton"></div></div>';
      $('#areaKpis').innerHTML = [1, 2, 3, 4].map(function () { return '<div class="kpi sk"><div class="skeleton" style="height:100%"></div></div>'; }).join('');
      $('#areaGrid').innerHTML = [7, 5].map(function (s) { return '<div class="w s' + s + ' sk"><div class="skeleton"></div></div>'; }).join('');
    }
    swr('area:' + area, function () { return gr('resumenArea', SESSION, area); }, function (r) {
      if (area !== areaActual) return;
      if (!r || !r.ok) { $('#areaHead').innerHTML = ''; $('#areaKpis').innerHTML = ''; $('#areaGrid').innerHTML = vacio('lock', (r && r.msg) || 'No se pudo cargar el área.'); return; }
      pintarArea(r);
    }, !conSpinner).then(function () { areaTs = Date.now(); }).catch(errToast);
  }
  // Durante el polling: si los datos cambiaron, el módulo abierto se actualiza en segundo plano (máx. cada 30 s).
  function refrescarAreaAbierta() {
    if (areaActual && $('#vistaArea').classList.contains('show') && !swrAlDia('area:' + areaActual)) cargarArea(areaActual, false);
  }

  function _leadCard(rotulo, u, icono) {
    if (!u) return '<div class="area-lead vacio"><span class="al-ic"><i class="fa-solid ' + icono + '"></i></span><div><small>' + esc(rotulo) + '</small><b>Sin designar</b></div></div>';
    return '<div class="area-lead">' + miniAv(u.Foto, u.Nombre) + '<div><small>' + esc(rotulo) + '</small><b>' + esc(u.Nombre) + '</b><span>' + esc(u.Cargo || u.Rol || '') + '</span></div></div>';
  }
  function _optsUsuarios(lista, sel, vacioTxt) {
    return '<option value="">' + esc(vacioTxt) + '</option>' + (lista || []).map(function (u) {
      return '<option value="' + esc(u.ID) + '"' + (String(u.ID) === String(sel || '') ? ' selected' : '') + '>' + esc(u.Nombre) + ' · ' + esc(u.Cargo || u.Rol) + '</option>';
    }).join('');
  }

  function pintarArea(r) {
    var sig = JSON.stringify(r);
    if (sig === areaSig) return;
    areaSig = sig;
    var a = r.area, anim = animPanelOn();
    var esProd = a.tipo === 'prod';
    var d = 0;
    function w(k, span, titulo, sub, icono, color, html, link) {
      var an = anim && !areaAnimados[k]; if (an) areaAnimados[k] = true;
      return '<section class="w s' + span + (an ? ' w-anim' : '') + '" style="--d:' + (an ? d++ : 0) + '" data-w="' + esc(k) + '">' +
        '<header class="w-head"><span class="w-ic ' + (color || '') + '"><i class="fa-solid ' + icono + '"></i></span><h3>' + esc(titulo) + (sub ? '<span class="w-sub">' + esc(sub) + '</span>' : '') + '</h3>' +
        (link ? '<button type="button" class="w-link" data-go="' + esc(link) + '">Ver todo <i class="fa-solid fa-chevron-right" style="font-size:.6rem"></i></button>' : '') + '</header>' + html + '</section>';
    }

    // ---- Cabecera: identidad del área + jefe y asistente (+ designación para administradores) ----
    var rotJefe = a.tipo === 'prod' ? 'Jefe del área · Coordinador' : 'Jefe del área';
    var head = '<div class="area-hero' + (anim && !areaAnimados._head ? ' w-anim' : '') + '">' +
      '<span class="area-ic"><i class="fa-solid ' + esc(a.icono) + '"></i></span>' +
      '<div class="area-tit"><small>Área / Departamento</small><h2>' + esc(a.etiqueta) + '</h2><p>' + esc(a.descripcion) + '</p>' +
        (r.esJefe ? '<span class="dash-chip"><i class="fa-solid fa-crown"></i>Eres el jefe del área</span>' : r.esAsistente ? '<span class="dash-chip"><i class="fa-solid fa-user-gear"></i>Eres el asistente del área</span>' : '') + '</div>' +
      '<div class="area-leads">' + _leadCard(rotJefe, r.jefe, 'fa-crown') + _leadCard('Asistente del área', r.asistente, 'fa-user-gear') + '</div>' +
    '</div>';
    if (anim) areaAnimados._head = true;
    if (r.puedeDesignar && r.candidatos) {
      var cj = r.candidatos.jefe || [], ca = r.candidatos.asistente || [];
      head += '<div class="area-designar">' +
        '<div class="fl"><label for="selAreaJefe">Jefe del área</label><select id="selAreaJefe">' + _optsUsuarios(cj, r.jefe && r.jefe.ID, cj.length ? '— Sin designar —' : '— Sin candidatos —') + '</select>' +
          (cj.length ? '' : '<span class="field-hint warn"><i class="fa-solid fa-circle-info"></i> Registra en Recursos Humanos un ' + esc(a.tipo === 'admin' ? 'Administrador' : a.tipo === 'conta' ? 'Contador' : 'Coordinador') + ' de esta área con acceso.</span>') + '</div>' +
        '<div class="fl"><label for="selAreaAsis">Asistente del área</label><select id="selAreaAsis">' + _optsUsuarios(ca, r.asistente && r.asistente.ID, ca.length ? '— Sin designar —' : '— Sin candidatos —') + '</select>' +
          (ca.length ? '' : '<span class="field-hint warn"><i class="fa-solid fa-circle-info"></i> ' + esc(a.tipo === 'admin' ? 'Registra un Asistente de Administración con acceso.' : a.tipo === 'conta' ? 'Registra un Asistente Contable con acceso.' : 'Registra integrantes del área con acceso.') + '</span>') + '</div>' +
        '<button class="btn btn-primary" id="btnDesignarArea" data-area="' + esc(a.k) + '"><i class="fa-solid fa-user-check"></i> Guardar designaciones</button>' +
      '</div>';
    }
    $('#areaHead').innerHTML = head;

    // ---- KPIs ----
    var k = r.kpis, kp = [
      { k: 'k1', ic: 'fa-users', n: k.integrantes, l: 'Integrantes', f: k.conAcceso + ' con acceso activo' }
    ];
    if (esProd) {
      kp.push({ k: 'k5', ic: 'fa-clapperboard', n: k.prodAbiertas, l: 'Producciones abiertas', go: 'vistaPosts' });
      kp.push({ k: 'k2', ic: 'fa-bullhorn', n: k.prodPublicadas, l: 'Publicadas', go: 'vistaPosts' });
    } else if (a.tipo === 'conta' && r.conta) {
      kp.push({ k: 'k6', ic: 'fa-arrow-trend-up', n: r.conta.actual.ingresos, l: 'Ingresos del mes', money: true, go: 'vistaContFacturas' });
      kp.push({ k: 'k4', ic: 'fa-file-invoice-dollar', n: r.conta.porCobrar.n, l: 'Facturas por cobrar', f: money(r.conta.porCobrar.monto), go: 'vistaContFacturas' });
    } else if (a.tipo === 'admin' && r.areas) {
      kp.push({ k: 'k5', ic: 'fa-sitemap', n: r.areas.length, l: 'Áreas del estudio' });
      kp.push({ k: 'k2', ic: 'fa-crown', n: r.areas.filter(function (x) { return x.jefe; }).length, l: 'Áreas con jefe designado', f: 'de ' + r.areas.length });
    }
    kp.push({ k: 'k3', ic: 'fa-list-check', n: k.internasAbiertas, l: 'Actividades internas abiertas' });
    var animK = anim && !areaAnimados._kpis; if (animK) areaAnimados._kpis = true;
    $('#areaKpis').innerHTML = kp.map(function (x) {
      return '<div class="kpi ' + x.k + (x.go ? ' go' : '') + (animK ? ' w-anim' : '') + '"' + (x.go ? ' data-go="' + esc(x.go) + '" tabindex="0" role="button"' : '') + '><div class="ic"><i class="fa-solid ' + x.ic + '"></i></div>' +
        '<b>' + esc(x.money ? money(x.n) : _int(x.n)) + '</b><span>' + esc(x.l) + '</span>' + (x.f ? '<span class="kpi-foot">' + esc(x.f) + '</span>' : '') + '</div>';
    }).join('');

    // ---- Widgets ----
    var equipo = r.miembros.length ? '<ul class="team">' + r.miembros.map(function (m) {
      var tags = (m.EsJefe ? '<span class="tm-tag jefe"><i class="fa-solid fa-crown"></i> Jefe</span>' : '') + (m.EsAsistente ? '<span class="tm-tag asis"><i class="fa-solid fa-user-gear"></i> Asistente</span>' : '');
      // Permiso "Puede crear producciones": el administrador lo activa por integrante, sin importar su cargo.
      var editable = r.puedePermisos && m.Acceso && m.Rol === 'Diseñador' && !m.EsAsistente && m.Estado !== 'Inactivo';
      if (editable) {
        tags += '<label class="tm-perm' + (m.PermisoCrearProd ? ' on' : '') + '" title="Puede crear producciones"><input type="checkbox" data-crearprod="' + esc(m.ID) + '"' + (m.PermisoCrearProd ? ' checked' : '') +
          ' aria-label="' + esc(m.Nombre) + ' puede crear producciones" /><span class="tm-perm-ui" aria-hidden="true"></span><span class="tm-perm-txt">Crea producciones</span></label>';
      } else if (esProd && m.PuedeCrearProd) {
        tags += '<span class="tm-tag crea" title="' + (m.Rol === 'Coordinador' ? 'Coordinador del área' : m.EsAsistente ? 'Asistente del área: funciones de coordinador' : 'Permiso otorgado por un administrador') + '"><i class="fa-solid fa-clapperboard"></i><span class="tm-crea-txt"> Crea producciones</span></span>';
      }
      var acceso = !m.Acceso ? '<span class="acc-chip none" title="Sin acceso al sistema"><i class="fa-solid fa-user-slash"></i></span>'
        : m.Estado === 'Inactivo' ? '<span class="acc-chip off" title="Acceso desactivado"><i class="fa-solid fa-lock"></i></span>' : '';
      return '<li class="tm">' + miniAv(m.Foto, m.Nombre) + '<div class="tm-b"><b>' + esc(m.Nombre) + '</b><span>' + esc(m.Cargo || '—') + '</span></div>' + tags +
        (esProd && m.ProdAbiertas ? '<span class="tm-n" title="Producciones abiertas"><i class="fa-solid fa-clapperboard"></i> ' + m.ProdAbiertas + '</span>' : '') + acceso + '</li>';
    }).join('') + '</ul>' : wVacio('users', 'Aún no hay integrantes. Regístralos desde Recursos Humanos.');
    var cuentaCargo = {};
    r.miembros.forEach(function (m) { cuentaCargo[m.Cargo] = (cuentaCargo[m.Cargo] || 0) + 1; });
    var cargos = hbarsHtml(a.cargos.map(function (c) { return { l: c, v: cuentaCargo[c] || 0, c: 'var(--violet)' }; }));
    if (esProd && r.puedePermisos) equipo = '<p class="tm-ayuda"><i class="fa-solid fa-circle-info"></i><span>Activa <b>Crea producciones</b> para que un integrante pueda crear producciones (sin importar su cargo) y recibir las consultas de los coordinadores sin área de los clientes que tenga asignados.</span></p>' + equipo;
    if (esProd && (r.coordsExtra || []).length && (r.puedeDesignar || r.esJefe)) {
      equipo = '<div class="area-aviso"><i class="fa-solid fa-triangle-exclamation"></i><span>Solo se permite <b>un coordinador por área</b> (su Jefe). También figuran como coordinadores: <b>' +
        r.coordsExtra.map(function (u) { return esc(u.Nombre); }).join('</b>, <b>') + '</b>. Cámbiales el cargo en Recursos Humanos; para apoyar al Jefe, designa un Asistente.</span></div>' + equipo;
    }
    var html = w('equipo', 7, 'Equipo del área', r.miembros.length + (r.miembros.length === 1 ? ' integrante' : ' integrantes'), 'fa-users', 'c-violet', equipo, esAdminRol() ? 'vistaRH' : '') +
      w('cargos', 5, 'Cargos del área', 'Integrantes por cargo', 'fa-id-badge', 'c-gold', cargos);
    if (esProd) {
      var prods = (r.producciones || []).length ? '<ul class="mini-list">' + r.producciones.map(function (t) {
        return '<li class="ml" data-tarea="' + esc(t.ID_Tarea) + '"><span class="ml-ic"><i class="fa-solid fa-photo-film"></i></span><span class="ml-b"><b>' + esc(t.Titulo) + '</b><span>' +
          esc(t.Cliente + ' · ' + t.Responsable + (t.Fecha_Limite ? ' · vence ' + t.Fecha_Limite : '')) + '</span></span>' + estadoBadge(t.Estado_Tarea) + '</li>';
      }).join('') + '</ul>' : wVacio('photo-film', 'Sin producciones del área por ahora.');
      html += w('prods', r.clientes ? 7 : 12, 'Producciones del área', 'Últimas actualizadas', 'fa-clapperboard', '', prods, 'vistaPosts');
      if (r.clientes) {
        var clis = r.clientes.length ? '<ul class="mini-list">' + r.clientes.map(function (c) {
          return '<li class="ml"><span class="ml-ic"><i class="fa-solid fa-building"></i></span><span class="ml-b"><b>' + esc(c.Cliente) + '</b><span>' +
            esc(c.integrantes.map(function (x) { return x.Nombre + (x.Cargo ? ' (' + x.Cargo + ')' : ''); }).join(', ')) + '</span></span><span class="ml-n">' + c.integrantes.length + '</span></li>';
        }).join('') + '</ul>' : wVacio('building', 'Ningún cliente asignado a integrantes del área.');
        html += w('clientes', 5, 'Clientes asignados', 'Integrantes que atienden a cada cliente', 'fa-building', 'c-info', clis, 'vistaAsignaciones');
      }
    }
    if (a.tipo === 'conta' && r.conta) html += w('finanzas', 12, 'Finanzas', 'Ingresos y egresos de los últimos 6 meses', 'fa-sack-dollar', 'c-ok', wContabilidad(r.conta), 'vistaContCalculos');
    if (a.tipo === 'admin' && r.areas) {
      html += w('estructura', 12, 'Estructura del estudio', 'Toca un área para abrir su módulo', 'fa-sitemap', '',
        '<div class="org">' + r.areas.map(function (x) {
          return '<button type="button" class="org-c" data-area-go="' + esc(x.k) + '"><span class="org-ic"><i class="fa-solid ' + esc(x.icono) + '"></i></span><b>' + esc(x.etiqueta) + '</b>' +
            '<span>' + x.integrantes + (x.integrantes === 1 ? ' integrante' : ' integrantes') + '</span>' +
            '<span class="org-l"><i class="fa-solid fa-crown"></i> ' + esc(x.jefe || 'Sin jefe') + '</span><span class="org-l"><i class="fa-solid fa-user-gear"></i> ' + esc(x.asistente || 'Sin asistente') + '</span></button>';
        }).join('') + '</div>');
    }
    $('#areaGrid').innerHTML = html;
  }

  function designarAreaUI(area) {
    var j = $('#selAreaJefe') ? $('#selAreaJefe').value : '', as = $('#selAreaAsis') ? $('#selAreaAsis').value : '';
    if (j && j === as) { toast('El jefe y el asistente deben ser personas distintas.', 'warn'); return; }
    bloquear('#btnDesignarArea', gr('designarArea', SESSION, area, j, as)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) { swrInvalidar('area:'); areaSig = ''; cargarArea(area, false); refrescarPanel(false); }
    }).catch(errToast);
  }

  function permisoCrearProdUI(chk) {
    var id = chk.getAttribute('data-crearprod'), on = chk.checked, lbl = chk.closest('.tm-perm');
    chk.disabled = true;
    gr('permitirCrearProducciones', SESSION, id, on).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      chk.disabled = false;
      if (!r.ok) { chk.checked = !on; return; }
      if (lbl) lbl.classList.toggle('on', on);
      swrInvalidar('area:'); areaSig = ''; refrescarPanel(false);
    }).catch(function (e) { chk.disabled = false; chk.checked = !on; errToast(e); });
  }
  function conectarArea() {
    var v = $('#vistaArea'); if (!v) return;
    v.addEventListener('change', function (e) { if (e.target.matches('[data-crearprod]')) permisoCrearProdUI(e.target); });
    v.addEventListener('click', function (e) {
      var t = e.target;
      var b = t.closest('#btnDesignarArea'); if (b) { designarAreaUI(b.getAttribute('data-area')); return; }
      var ag = t.closest('[data-area-go]'); if (ag) { irAVista('area:' + ag.getAttribute('data-area-go')); window.scrollTo(0, 0); return; }
      var tar = t.closest('[data-tarea]'); if (tar) { abrirDetalle(tar.getAttribute('data-tarea')); return; }
      var go = t.closest('[data-go]'); if (go) { irAVista(go.getAttribute('data-go')); window.scrollTo(0, 0); }
    });
    v.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.kpi.go')) { e.preventDefault(); irAVista(e.target.getAttribute('data-go')); }
    });
  }

  // Fecha de licencia como dd/mm/aaaa (ignora cualquier hora que venga de la hoja: "2026-10-31 00:00:00").
  function fechaLicencia(v) {
    var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || '');
  }

  /* ============================ HELPERS DE RENDER ============================ */
  function opt(idKey, txtKey) {
    return function (o) { return '<option value="' + esc(o[idKey]) + '">' + esc(o[txtKey]) + '</option>'; };
  }
  function miniAv(foto, nombre) {
    if (foto) return '<span class="mini-av" style="background-image:url(\'' + esc(foto) + '\')"></span>';
    return '<span class="mini-av">' + esc(ini(nombre)) + '</span>';
  }
  function vacio(icono, txt) {
    return '<div class="empty" style="grid-column:1/-1"><i class="fa-solid fa-' + icono + '"></i>' + esc(txt) + '</div>';
  }
  function filaVacia(cols, txt) {
    return '<tr><td colspan="' + cols + '"><div class="empty" style="border:none;background:none;padding:34px">' +
           '<i class="fa-solid fa-inbox"></i>' + esc(txt) + '</div></td></tr>';
  }
  function errToast(err) { toast((err && err.message) || 'Ocurrió un error.', 'err'); }

  // Bloquea un botón mientras corre una promesa y restaura su contenido al terminar
  function bloquear(sel, promesa) {
    var b = typeof sel === 'string' ? $(sel) : sel, html = b.innerHTML; b.disabled = true;
    b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando…';
    return promesa.then(function (r) { b.disabled = false; b.innerHTML = html; return r; })
                  .catch(function (e) { b.disabled = false; b.innerHTML = html; throw e; });
  }

  /* ============================ MENÚ MÓVIL ============================ */
  function abrirMenuMovil() { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); }
  /* ================= CONTABILIDAD ================= */
  var CONT = { productos: [], compras: [], gastos: [], facturas: [], calculos: { meses: [], total: {} } };

  function money(n) { return 'S/ ' + (Number(n) || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function mesLargo(m) {
    var p = String(m).split('-'); if (p.length < 2) return m;
    var ms = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return (ms[parseInt(p[1], 10) - 1] || p[1]) + ' ' + p[0];
  }
  function hoyISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  function cargarCont(forzar) {
    swr('cont', function () { return gr('cargarContabilidad', SESSION); }, function (r) {
      if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo cargar la contabilidad.', 'err'); return; }
      CONT.productos = r.productos || []; CONT.compras = r.compras || []; CONT.gastos = r.gastos || [];
      CONT.facturas = r.facturas || []; CONT.calculos = r.calculos || { meses: [], total: {} };
      llenarSelectsCont();
      pintarContProductos(); pintarContCompras(); pintarContGastos(); pintarContFacturas(); pintarContCalculos();
    }, forzar).catch(errToast);
  }
  function llenarSelectsCont() {
    // Facturación: solo clientes registrados en Clientes.
    if ($('#fCfacturaCliente')) {
      var cls = (DATA.clientes || []).slice().sort(function (a, b) { return String(a.Nombre_Empresa).localeCompare(String(b.Nombre_Empresa)); });
      $('#fCfacturaCliente').innerHTML = '<option value="">— Seleccionar —</option>' +
        cls.map(function (c) { return '<option value="' + esc(c.ID) + '">' + esc(c.Nombre_Empresa) + '</option>'; }).join('');
    }
  }
  function opcionesProd(cat, sel) {
    var arr = CONT.productos.filter(function (p) { return p.Categoria === cat; });
    return '<option value="">— ' + (cat === 'Servicio' ? 'Servicio' : 'Producto') + ' —</option>' +
      arr.map(function (p) { return '<option value="' + esc(p.ID) + '"' + (p.ID === sel ? ' selected' : '') + '>' + esc(p.Descripcion) + '</option>'; }).join('');
  }

  /* ---- Productos y servicios ---- */
  function pintarContProductos() {
    var arr = CONT.productos.slice();
    if (fltr.cprod !== 'todos') arr = arr.filter(function (p) { return p.Categoria === fltr.cprod; });
    var q = fltr.cprodQ.toLowerCase();
    if (q) arr = arr.filter(function (p) { return (p.Descripcion + ' ' + p.Uso).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyContProductos'); if (!tb) return;
    if (!arr.length) { tb.innerHTML = filaVacia(5, 'Sin productos o servicios registrados.'); return; }
    tb.innerHTML = arr.map(function (p) {
      var badge = p.Categoria === 'Servicio' ? '<span class="badge b-info">Servicio</span>' : '<span class="badge b-key">Producto</span>';
      return '<tr>' +
        '<td data-label="Descripción" class="strong">' + esc(p.Descripcion) + '</td>' +
        '<td data-label="Uso">' + esc(p.Uso || '—') + '</td>' +
        '<td data-label="Categoría">' + badge + '</td>' +
        '<td data-label="Costo base" class="num mono">' + money(p.Costo) + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editcprod="' + esc(p.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delcprod="' + esc(p.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td></tr>';
    }).join('');
    $all('[data-editcprod]', tb).forEach(function (b) { b.onclick = function () { abrirContProducto(b.getAttribute('data-editcprod')); }; });
    $all('[data-delcprod]', tb).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar', '¿Eliminar este producto/servicio?', 'Eliminar').then(function (ok) { if (!ok) return;
        gr('eliminarContProducto', SESSION, b.getAttribute('data-delcprod')).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); cargarCont(true); }).catch(errToast); });
    }; });
  }
  function abrirContProducto(id) {
    var p = id ? CONT.productos.filter(function (x) { return x.ID === id; })[0] : null;
    $('#cprodId').value = p ? p.ID : '';
    $('#tlContProducto').textContent = p ? 'Editar producto/servicio' : 'Nuevo producto/servicio';
    $('#fCprodDesc').value = p ? p.Descripcion : '';
    $('#fCprodUso').value = p ? p.Uso : '';
    $('#fCprodCat').value = p ? p.Categoria : 'Producto';
    $('#fCprodCosto').value = p ? p.Costo : '';
    abrir('ovContProducto');
  }
  function guardarContProductoUI() {
    var data = { ID: $('#cprodId').value || '', Descripcion: $('#fCprodDesc').value, Uso: $('#fCprodUso').value, Categoria: $('#fCprodCat').value, Costo: $('#fCprodCosto').value };
    if (!data.Descripcion.trim()) { toast('La descripción es obligatoria.', 'err'); return; }
    bloquear('#btnGuardarContProducto', gr('guardarContProducto', SESSION, data).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { cerrar('ovContProducto'); cargarCont(true); }
    }).catch(errToast));
  }

  /* ---- Compras ---- */
  function pintarContCompras() {
    var arr = CONT.compras.slice();
    var q = fltr.ccompraQ.toLowerCase();
    if (q) arr = arr.filter(function (c) { return (c.ItemsResumen + ' ' + c.Documento_Referencia + ' ' + c.Proveedor + ' ' + c.Nota).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyContCompras'); if (!tb) return;
    if (!arr.length) { tb.innerHTML = filaVacia(6, 'Sin compras registradas.'); return; }
    tb.innerHTML = arr.map(function (c) {
      return '<tr>' +
        '<td data-label="Fecha" class="mono">' + esc(c.Fecha) + '</td>' +
        '<td data-label="Doc. Ref." class="mono">' + esc(c.Documento_Referencia || '—') + '</td>' +
        '<td data-label="Productos" class="strong">' + esc(c.ItemsResumen || '—') + '</td>' +
        '<td data-label="Total" class="num mono">' + money(c.Total) + '</td>' +
        '<td data-label="Proveedor">' + esc(c.Proveedor || '—') + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editccompra="' + esc(c.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delccompra="' + esc(c.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td></tr>';
    }).join('');
    $all('[data-editccompra]', tb).forEach(function (b) { b.onclick = function () { abrirContCompra(b.getAttribute('data-editccompra')); }; });
    $all('[data-delccompra]', tb).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar', '¿Eliminar esta compra?', 'Eliminar').then(function (ok) { if (!ok) return;
        gr('eliminarContCompra', SESSION, b.getAttribute('data-delccompra')).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); cargarCont(true); }).catch(errToast); });
    }; });
  }
  // Lista de ítems de la compra (varios productos).
  var compraItems = [];
  function renderCompraItems() {
    var cont = $('#ccompraItems'); if (!cont) return;
    if (!compraItems.length) { cont.innerHTML = '<p class="muted items-empty">Agrega uno o más productos.</p>'; recalcCompraTotal(); return; }
    cont.innerHTML = compraItems.map(function (it, i) {
      var sub = (parseFloat(it.Cantidad) || 0) * (parseFloat(it.Costo_Unitario) || 0);
      return '<div class="item-row" data-i="' + i + '">' +
        '<select class="it-prod">' + opcionesProd('Producto', it.ID_Producto) + '</select>' +
        '<input class="it-desc" type="text" placeholder="Detalle (opcional)" value="' + esc(it.Descripcion || '') + '" />' +
        '<input class="it-cant" type="number" min="0" step="1" placeholder="Cant." value="' + esc(it.Cantidad) + '" />' +
        '<input class="it-cu" type="number" min="0" step="0.01" placeholder="C. unit." value="' + esc(it.Costo_Unitario) + '" />' +
        '<span class="it-sub mono">' + money(sub) + '</span>' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon it-del" title="Quitar"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
    $all('.item-row', cont).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      row.querySelector('.it-prod').addEventListener('change', function (e) { compraItems[i].ID_Producto = e.target.value; });
      row.querySelector('.it-desc').addEventListener('input', function (e) { compraItems[i].Descripcion = e.target.value; });
      row.querySelector('.it-cant').addEventListener('input', function (e) { compraItems[i].Cantidad = e.target.value; row.querySelector('.it-sub').textContent = money((parseFloat(e.target.value) || 0) * (parseFloat(compraItems[i].Costo_Unitario) || 0)); recalcCompraTotal(); });
      row.querySelector('.it-cu').addEventListener('input', function (e) { compraItems[i].Costo_Unitario = e.target.value; row.querySelector('.it-sub').textContent = money((parseFloat(compraItems[i].Cantidad) || 0) * (parseFloat(e.target.value) || 0)); recalcCompraTotal(); });
      row.querySelector('.it-del').addEventListener('click', function () { compraItems.splice(i, 1); renderCompraItems(); });
    });
    recalcCompraTotal();
  }
  function recalcCompraTotal() {
    var t = compraItems.reduce(function (a, it) { return a + (parseFloat(it.Cantidad) || 0) * (parseFloat(it.Costo_Unitario) || 0); }, 0);
    if ($('#fCcompraTotal')) $('#fCcompraTotal').value = money(t);
  }
  function abrirContCompra(id) {
    var c = id ? CONT.compras.filter(function (x) { return x.ID === id; })[0] : null;
    $('#ccompraId').value = c ? c.ID : '';
    $('#tlContCompra').textContent = c ? 'Editar compra' : 'Nueva compra';
    $('#fCcompraFecha').value = c ? c.Fecha : hoyISO();
    $('#fCcompraDoc').value = c ? c.Documento_Referencia : '';
    $('#fCcompraProv').value = c ? c.Proveedor : '';
    $('#fCcompraNota').value = c ? c.Nota : '';
    compraItems = c ? c.Items.map(function (it) { return { ID_Producto: it.ID_Producto, Descripcion: it.Descripcion, Cantidad: it.Cantidad, Costo_Unitario: it.Costo_Unitario }; })
                    : [{ ID_Producto: '', Descripcion: '', Cantidad: 1, Costo_Unitario: '' }];
    renderCompraItems();
    abrir('ovContCompra');
  }
  function guardarContCompraUI() {
    var data = { ID: $('#ccompraId').value || '', Fecha: $('#fCcompraFecha').value, Documento_Referencia: $('#fCcompraDoc').value,
      Proveedor: $('#fCcompraProv').value, Nota: $('#fCcompraNota').value, Items: compraItems };
    var validos = compraItems.filter(function (it) { return it.ID_Producto || (it.Descripcion || '').trim(); });
    if (!validos.length) { toast('Agrega al menos un producto.', 'err'); return; }
    bloquear('#btnGuardarContCompra', gr('guardarContCompra', SESSION, data).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { cerrar('ovContCompra'); cargarCont(true); }
    }).catch(errToast));
  }

  /* ---- Gastos ---- */
  function pintarContGastos() {
    var arr = CONT.gastos.slice();
    var q = fltr.cgastoQ.toLowerCase();
    if (q) arr = arr.filter(function (g) { return (g.ItemsResumen + ' ' + g.Documento_Referencia + ' ' + g.Proveedor + ' ' + g.Nota).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyContGastos'); if (!tb) return;
    if (!arr.length) { tb.innerHTML = filaVacia(6, 'Sin gastos registrados.'); return; }
    tb.innerHTML = arr.map(function (g) {
      return '<tr>' +
        '<td data-label="Fecha" class="mono">' + esc(g.Fecha) + '</td>' +
        '<td data-label="Doc. Ref." class="mono">' + esc(g.Documento_Referencia || '—') + '</td>' +
        '<td data-label="Servicios" class="strong">' + esc(g.ItemsResumen || '—') + '</td>' +
        '<td data-label="Total" class="num mono">' + money(g.Monto) + '</td>' +
        '<td data-label="Proveedor">' + esc(g.Proveedor || '—') + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editcgasto="' + esc(g.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delcgasto="' + esc(g.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td></tr>';
    }).join('');
    $all('[data-editcgasto]', tb).forEach(function (b) { b.onclick = function () { abrirContGasto(b.getAttribute('data-editcgasto')); }; });
    $all('[data-delcgasto]', tb).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar', '¿Eliminar este gasto?', 'Eliminar').then(function (ok) { if (!ok) return;
        gr('eliminarContGasto', SESSION, b.getAttribute('data-delcgasto')).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); cargarCont(true); }).catch(errToast); });
    }; });
  }
  // Lista de ítems del gasto (varios servicios).
  var gastoItems = [];
  function renderGastoItems() {
    var cont = $('#cgastoItems'); if (!cont) return;
    if (!gastoItems.length) { cont.innerHTML = '<p class="muted items-empty">Agrega uno o más servicios.</p>'; recalcGastoTotal(); return; }
    cont.innerHTML = gastoItems.map(function (it, i) {
      return '<div class="item-row gasto" data-i="' + i + '">' +
        '<select class="it-prod">' + opcionesProd('Servicio', it.ID_Producto) + '</select>' +
        '<input class="it-desc" type="text" placeholder="Detalle (opcional)" value="' + esc(it.Descripcion || '') + '" />' +
        '<input class="it-monto" type="number" min="0" step="0.01" placeholder="Monto" value="' + esc(it.Monto) + '" />' +
        '<button type="button" class="btn btn-danger btn-sm btn-icon it-del" title="Quitar"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
    $all('.item-row', cont).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      row.querySelector('.it-prod').addEventListener('change', function (e) { gastoItems[i].ID_Producto = e.target.value; });
      row.querySelector('.it-desc').addEventListener('input', function (e) { gastoItems[i].Descripcion = e.target.value; });
      row.querySelector('.it-monto').addEventListener('input', function (e) { gastoItems[i].Monto = e.target.value; recalcGastoTotal(); });
      row.querySelector('.it-del').addEventListener('click', function () { gastoItems.splice(i, 1); renderGastoItems(); });
    });
    recalcGastoTotal();
  }
  function recalcGastoTotal() {
    var t = gastoItems.reduce(function (a, it) { return a + (parseFloat(it.Monto) || 0); }, 0);
    if ($('#fCgastoTotal')) $('#fCgastoTotal').value = money(t);
  }
  function abrirContGasto(id) {
    var g = id ? CONT.gastos.filter(function (x) { return x.ID === id; })[0] : null;
    $('#cgastoId').value = g ? g.ID : '';
    $('#tlContGasto').textContent = g ? 'Editar gasto' : 'Nuevo gasto';
    $('#fCgastoFecha').value = g ? g.Fecha : hoyISO();
    $('#fCgastoDoc').value = g ? g.Documento_Referencia : '';
    $('#fCgastoProv').value = g ? g.Proveedor : '';
    $('#fCgastoNota').value = g ? g.Nota : '';
    gastoItems = g ? g.Items.map(function (it) { return { ID_Producto: it.ID_Producto, Descripcion: it.Descripcion, Monto: it.Monto }; })
                  : [{ ID_Producto: '', Descripcion: '', Monto: '' }];
    renderGastoItems();
    abrir('ovContGasto');
  }
  function guardarContGastoUI() {
    var data = { ID: $('#cgastoId').value || '', Fecha: $('#fCgastoFecha').value, Documento_Referencia: $('#fCgastoDoc').value,
      Proveedor: $('#fCgastoProv').value, Nota: $('#fCgastoNota').value, Items: gastoItems };
    var validos = gastoItems.filter(function (it) { return it.ID_Producto || (it.Descripcion || '').trim(); });
    if (!validos.length) { toast('Agrega al menos un servicio.', 'err'); return; }
    bloquear('#btnGuardarContGasto', gr('guardarContGasto', SESSION, data).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { cerrar('ovContGasto'); cargarCont(true); }
    }).catch(errToast));
  }

  /* ---- Facturación ---- */
  function pintarContFacturas() {
    var arr = CONT.facturas.slice();
    if (fltr.fact !== 'todos') arr = arr.filter(function (f) { return f.Estado === fltr.fact; });
    var q = fltr.cfacturaQ.toLowerCase();
    if (q) arr = arr.filter(function (f) { return (f.Cliente + ' ' + f.Descripcion).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyContFacturas'); if (!tb) return;
    if (!arr.length) { tb.innerHTML = filaVacia(9, 'Sin facturas registradas.'); return; }
    tb.innerHTML = arr.map(function (f) {
      var badge = f.Estado === 'Pagada' ? '<span class="badge b-ok">Pagada</span>' : '<span class="badge b-warn">Emitida</span>';
      return '<tr>' +
        '<td data-label="Fecha" class="mono">' + esc(f.Fecha) + '</td>' +
        '<td data-label="Cliente" class="strong">' + esc(f.Cliente) + '</td>' +
        '<td data-label="Doc. Ref." class="mono">' + esc(f.Documento_Referencia || '—') + '</td>' +
        '<td data-label="Descripción">' + esc(f.Descripcion || '—') + '</td>' +
        '<td data-label="Monto" class="num mono">' + money(f.Monto) + '</td>' +
        '<td data-label="Impuestos" class="num mono">' + money(f.Impuestos) + '</td>' +
        '<td data-label="Total" class="num mono strong">' + money(f.Total) + '</td>' +
        '<td data-label="Estado">' + badge + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editcfactura="' + esc(f.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delcfactura="' + esc(f.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td></tr>';
    }).join('');
    $all('[data-editcfactura]', tb).forEach(function (b) { b.onclick = function () { abrirContFactura(b.getAttribute('data-editcfactura')); }; });
    $all('[data-delcfactura]', tb).forEach(function (b) { b.onclick = function () {
      confirmar('Eliminar', '¿Eliminar esta factura?', 'Eliminar').then(function (ok) { if (!ok) return;
        gr('eliminarContFactura', SESSION, b.getAttribute('data-delcfactura')).then(function (r) { toast(r.msg, r.ok ? 'ok' : 'err'); cargarCont(true); }).catch(errToast); });
    }; });
  }
  function calcTotalFactura() {
    var m = parseFloat($('#fCfacturaMonto').value) || 0, i = parseFloat($('#fCfacturaImp').value) || 0;
    $('#fCfacturaTotal').value = money(m + i);
  }
  function abrirContFactura(id) {
    var f = id ? CONT.facturas.filter(function (x) { return x.ID === id; })[0] : null;
    llenarSelectsCont();
    $('#cfacturaId').value = f ? f.ID : '';
    $('#tlContFactura').textContent = f ? 'Editar factura' : 'Nueva factura';
    $('#fCfacturaFecha').value = f ? f.Fecha : hoyISO();
    $('#fCfacturaEstado').value = f ? f.Estado : 'Emitida';
    $('#fCfacturaCliente').value = f ? f.ID_Cliente : '';
    $('#fCfacturaDoc').value = f ? f.Documento_Referencia : '';
    $('#fCfacturaDesc').value = f ? f.Descripcion : '';
    $('#fCfacturaMonto').value = f ? f.Monto : '';
    $('#fCfacturaImp').value = f ? f.Impuestos : '';
    calcTotalFactura();
    abrir('ovContFactura');
  }
  function guardarContFacturaUI() {
    var data = { ID: $('#cfacturaId').value || '', Fecha: $('#fCfacturaFecha').value, Estado: $('#fCfacturaEstado').value,
      ID_Cliente: $('#fCfacturaCliente').value, Documento_Referencia: $('#fCfacturaDoc').value, Descripcion: $('#fCfacturaDesc').value,
      Monto: $('#fCfacturaMonto').value, Impuestos: $('#fCfacturaImp').value };
    if (!data.ID_Cliente) { toast('Selecciona un cliente registrado.', 'err'); return; }
    bloquear('#btnGuardarContFactura', gr('guardarContFactura', SESSION, data).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { cerrar('ovContFactura'); cargarCont(true); }
    }).catch(errToast));
  }

  /* ---- Cálculos contables ---- */
  function pintarContCalculos() {
    var c = CONT.calculos || { meses: [], total: {} }; var t = c.total || {};
    var k = $('#contKpis');
    if (k) {
      var cards = [
        { ic: 'fa-arrow-trend-down', col: 'var(--danger)', n: money(t.egresos), l: 'Egresos totales' },
        { ic: 'fa-file-invoice-dollar', col: 'var(--warn)', n: money(t.impuestos), l: 'Impuestos totales' },
        { ic: 'fa-arrow-trend-up', col: 'var(--ok)', n: money(t.ingresos), l: 'Ingresos totales' },
        { ic: 'fa-sack-dollar', col: ((t.utilidad || 0) >= 0 ? 'var(--ok)' : 'var(--danger)'), n: money(t.utilidad), l: 'Utilidad' }
      ];
      k.innerHTML = cards.map(function (x) {
        return '<div class="kpi"><div class="ic" style="background:' + x.col + '22;color:' + x.col + '"><i class="fa-solid ' + x.ic + '"></i></div>' +
          '<b>' + esc(x.n) + '</b><span>' + esc(x.l) + '</span></div>';
      }).join('');
    }
    var tb = $('#tbodyContCalculos'); if (!tb) return;
    if (!c.meses.length) { tb.innerHTML = filaVacia(7, 'Sin movimientos registrados todavía.'); return; }
    var filas = c.meses.map(function (m) {
      return '<tr>' +
        '<td data-label="Mes" class="strong">' + esc(mesLargo(m.mes)) + '</td>' +
        '<td data-label="Compras" class="num mono">' + money(m.compras) + '</td>' +
        '<td data-label="Gastos" class="num mono">' + money(m.gastos) + '</td>' +
        '<td data-label="Egresos" class="num mono">' + money(m.egresos) + '</td>' +
        '<td data-label="Impuestos" class="num mono">' + money(m.impuestos) + '</td>' +
        '<td data-label="Ingresos" class="num mono">' + money(m.ingresos) + '</td>' +
        '<td data-label="Utilidad" class="num mono ' + (m.utilidad >= 0 ? 'val-pos' : 'val-neg') + '">' + money(m.utilidad) + '</td>' +
      '</tr>';
    }).join('');
    filas += '<tr class="tr-total">' +
      '<td class="strong">Total</td>' +
      '<td class="num mono">' + money(t.compras) + '</td>' +
      '<td class="num mono">' + money(t.gastos) + '</td>' +
      '<td class="num mono">' + money(t.egresos) + '</td>' +
      '<td class="num mono">' + money(t.impuestos) + '</td>' +
      '<td class="num mono">' + money(t.ingresos) + '</td>' +
      '<td class="num mono ' + ((t.utilidad || 0) >= 0 ? 'val-pos' : 'val-neg') + '">' + money(t.utilidad) + '</td>' +
    '</tr>';
    tb.innerHTML = filas;
  }

  /* ================= RECURSOS HUMANOS ================= */
  var RH = { empleados: [] };
  var empEstudios = [], empCursos = [], empExperiencia = [];
  var empFotoPend = null, empQuitarFoto = false, empFotoActual = '';

  function cargarRHUI(forzar) {
    swr('rh', function () { return gr('cargarRH', SESSION); }, function (r) {
      if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo cargar Recursos Humanos.', 'err'); return; }
      RH.empleados = r.empleados || [];
      pintarEmpleados();
    }, forzar).catch(errToast);
  }
  function pintarEmpleados() {
    var arr = RH.empleados.slice();
    if (fltr.emp !== 'todos') arr = arr.filter(function (e) { return e.Estado === fltr.emp; });
    var q = fltr.empQ.toLowerCase();
    if (q) arr = arr.filter(function (e) { return (e.Nombre + ' ' + e.Documento + ' ' + e.Area + ' ' + e.Cargo).toLowerCase().indexOf(q) !== -1; });
    var tb = $('#tbodyEmpleados'); if (!tb) return;
    if (!arr.length) { tb.innerHTML = filaVacia(8, 'Sin empleados registrados.'); return; }
    tb.innerHTML = arr.map(function (e) {
      var foto = e.Foto_URL ? '<span class="emp-avatar" style="background-image:url(' + esc(e.Foto_URL) + ')"></span>' : '<span class="emp-avatar emp-avatar-none"><i class="fa-solid fa-user"></i></span>';
      var badge = e.Estado === 'Inactivo' ? '<span class="badge b-mute">Inactivo</span>' : '<span class="badge b-ok">Activo</span>';
      return '<tr>' +
        '<td data-label="Empleado"><div class="emp-cell">' + foto + '<span class="strong">' + esc(e.Nombre) + '</span></div></td>' +
        '<td data-label="Documento" class="mono">' + esc(e.Documento || '—') + '</td>' +
        '<td data-label="Área">' + esc(e.Area || '—') + '</td>' +
        '<td data-label="Cargo">' + esc(e.Cargo || '—') + '</td>' +
        '<td data-label="Teléfono" class="mono">' + esc(e.Telefono || '—') + '</td>' +
        '<td data-label="Acceso al sistema">' + chipAcceso(e.Acceso) + '</td>' +
        '<td data-label="Estado">' + badge + '</td>' +
        '<td data-label="Acciones"><div class="acts">' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-veremp="' + esc(e.ID) + '" title="Ver ficha"><i class="fa-solid fa-eye"></i></button>' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-editemp="' + esc(e.ID) + '" title="Editar"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-sm btn-icon" data-delemp="' + esc(e.ID) + '" title="Eliminar"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td></tr>';
    }).join('');
    $all('[data-veremp]', tb).forEach(function (b) { b.onclick = function () { verEmpleado(b.getAttribute('data-veremp')); }; });
    $all('[data-editemp]', tb).forEach(function (b) { b.onclick = function () { abrirEmpleado(b.getAttribute('data-editemp')); }; });
    $all('[data-delemp]', tb).forEach(function (b) { b.onclick = function () {
      var emp = RH.empleados.filter(function (x) { return x.ID === b.getAttribute('data-delemp'); })[0];
      var txt = (emp && emp.Acceso)
        ? '¿Eliminar este empleado del registro? Su usuario "' + emp.Acceso.Usuario + '" quedará desactivado (no se borra).'
        : '¿Eliminar este empleado del registro?';
      confirmar('Eliminar', txt, 'Eliminar').then(function (ok) { if (!ok) return;
        gr('eliminarEmpleado', SESSION, b.getAttribute('data-delemp')).then(function (r) {
          toast(r.msg, r.ok ? 'ok' : 'err'); cargarRHUI(true); if (r.ok && emp && emp.Acceso) refrescarPanel(false);
        }).catch(errToast); });
    }; });
  }

  // --- Sub-listas dinámicas (estudios, cursos, experiencia) ---
  function inputItem(cls, ph, val) { return '<input class="' + cls + '" type="text" placeholder="' + ph + '" value="' + esc(val || '') + '" />'; }
  function renderEmpLista(cont, arr, campos, clsRow) {
    var c = $(cont); if (!c) return;
    if (!arr.length) { c.innerHTML = '<p class="muted items-empty">Sin registros. Usa “Agregar”.</p>'; return; }
    c.innerHTML = arr.map(function (it, i) {
      return '<div class="item-row ' + clsRow + '" data-i="' + i + '">' +
        campos.map(function (cp) { return inputItem('it-' + cp.k, cp.ph, it[cp.k]); }).join('') +
        '<button type="button" class="btn btn-danger btn-sm btn-icon it-del" title="Quitar"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
    $all('.item-row', c).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      campos.forEach(function (cp) { var el = row.querySelector('.it-' + cp.k); if (el) el.addEventListener('input', function (e) { arr[i][cp.k] = e.target.value; }); });
      row.querySelector('.it-del').addEventListener('click', function () { arr.splice(i, 1); renderEmpLista(cont, arr, campos, clsRow); });
    });
  }
  var CAMPOS_EST = [{ k: 'Titulo', ph: 'Título' }, { k: 'Institucion', ph: 'Institución' }, { k: 'Anio', ph: 'Año' }];
  var CAMPOS_CUR = [{ k: 'Nombre', ph: 'Nombre del curso' }, { k: 'Institucion', ph: 'Institución' }, { k: 'Anio', ph: 'Año' }, { k: 'Duracion', ph: 'Duración' }];
  var CAMPOS_EXP = [{ k: 'Puesto', ph: 'Puesto ocupado' }, { k: 'Empresa', ph: 'Empresa' }, { k: 'Anio', ph: 'Año' }, { k: 'Duracion', ph: 'Duración' }];
  function renderEstudios() { renderEmpLista('#empEstudios', empEstudios, CAMPOS_EST, 'r3'); }
  function renderCursos() { renderEmpLista('#empCursos', empCursos, CAMPOS_CUR, 'r4'); }
  function renderExperiencia() { renderEmpLista('#empExperiencia', empExperiencia, CAMPOS_EXP, 'r4'); }

  function pintarFotoEmp() {
    var prev = $('#empFotoPrev');
    var url = empFotoPend ? empFotoPend.dataUrl : (empQuitarFoto ? '' : empFotoActual);
    if (url) { prev.style.backgroundImage = 'url(' + url + ')'; prev.classList.add('has'); prev.innerHTML = ''; }
    else { prev.style.backgroundImage = ''; prev.classList.remove('has'); prev.innerHTML = '<i class="fa-solid fa-user"></i>'; }
  }
  function abrirEmpleado(id) {
    var e = id ? RH.empleados.filter(function (x) { return x.ID === id; })[0] : null;
    $('#empId').value = e ? e.ID : '';
    $('#tlEmpleado').textContent = e ? 'Editar empleado' : 'Nuevo empleado';
    $('#fEmpDoc').value = e ? e.Documento : '';
    $('#fEmpNombre').value = e ? e.Nombre : '';
    $('#fEmpDir').value = e ? e.Direccion : '';
    $('#fEmpTel').value = e ? e.Telefono : '';
    $('#fEmpCorreo').value = e ? (e.Correo || '') : '';
    selectConAnterior('#fEmpArea', e ? (esSinAreaUI(e.Area) ? 'Sin Área' : (areaCanonUI(e.Area) || e.Area)) : '');
    llenarCargos(e ? e.Cargo : '');
    llenarJefes(e);
    $('#fEmpIngreso').value = e ? e.Fecha_Ingreso : '';
    $('#fEmpSueldo').value = e ? e.Sueldo : '';
    $('#fEmpEstado').value = e ? e.Estado : 'Activo';
    $('#fEmpObs').value = e ? e.Observaciones : '';
    empEstudios = e ? e.Estudios.map(function (x) { return { Titulo: x.Titulo, Institucion: x.Institucion, Anio: x.Anio }; }) : [];
    empCursos = e ? e.Cursos.map(function (x) { return { Nombre: x.Nombre, Institucion: x.Institucion, Anio: x.Anio, Duracion: x.Duracion }; }) : [];
    empExperiencia = e ? e.Experiencia.map(function (x) { return { Puesto: x.Puesto, Empresa: x.Empresa, Anio: x.Anio, Duracion: x.Duracion }; }) : [];
    empFotoPend = null; empQuitarFoto = false; empFotoActual = e ? e.Foto_URL : '';
    renderEstudios(); renderCursos(); renderExperiencia(); pintarFotoEmp();
    prepararAccesoEmpleado(e);
    tabEmpleado('datos');
    abrir('ovEmpleado');
  }
  function elegirFotoEmp(file) {
    if (!file) return;
    if (!/image\//i.test(file.type || '')) { toast('Selecciona una imagen.', 'err'); return; }
    if (file.size > 5 * 1024 * 1024) { toast('La imagen supera los 5 MB.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (ev) { empFotoPend = { dataUrl: ev.target.result, nombre: file.name, mime: file.type }; empQuitarFoto = false; pintarFotoEmp(); };
    reader.readAsDataURL(file);
  }
  function guardarEmpleadoUI() {
    var nombre = $('#fEmpNombre').value.trim();
    if (!nombre) { tabEmpleado('datos'); marcarInvalido('#fEmpNombre'); toast('El nombre y apellido es obligatorio.', 'err'); return; }
    var correo = $('#fEmpCorreo').value.trim().toLowerCase();
    if (correo && !RE_CORREO_UI.test(correo)) { tabEmpleado('datos'); marcarInvalido('#fEmpCorreo'); toast('El correo electrónico no es válido.', 'err'); return; }
    var acceso = leerAccesoEmpleado();
    if (acceso && acceso.error) { tabEmpleado(acceso.tab || 'acceso'); if (acceso.campo) marcarInvalido(acceso.campo); toast(acceso.error, 'err'); return; }
    var jefeSel = $('#fEmpJefe').value;
    var data = {
      ID: $('#empId').value || '', Documento: $('#fEmpDoc').value, Nombre: nombre, Correo: correo, Direccion: $('#fEmpDir').value,
      Telefono: $('#fEmpTel').value, Area: $('#fEmpArea').value, Cargo: $('#fEmpCargo').value,
      ID_Jefe: (jefeSel && jefeSel !== '__anterior__') ? jefeSel : '',
      Jefe_Inmediato: jefeSel === '__anterior__' ? ($('#fEmpJefe').getAttribute('data-anterior') || '') : '',
      Fecha_Ingreso: $('#fEmpIngreso').value, Sueldo: $('#fEmpSueldo').value, Estado: $('#fEmpEstado').value,
      Estudios: empEstudios, Cursos: empCursos, Experiencia: empExperiencia, Observaciones: $('#fEmpObs').value
    };
    if (empFotoPend) { data.FotoBase64 = empFotoPend.dataUrl; data.FotoNombre = empFotoPend.nombre; data.FotoMime = empFotoPend.mime; }
    else if (empQuitarFoto) { data.QuitarFoto = true; }
    else { data.Foto_URL = empFotoActual; }
    if (acceso) data.Acceso = acceso;
    var passEntregar = (acceso && acceso.Crear) ? acceso.Contrasena : '';
    bloquear('#btnGuardarEmpleado', gr('guardarEmpleado', SESSION, data)).then(function (r) {
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (!r.ok) {
        if (r.tab) tabEmpleado(r.tab);
        var campos = { nombre: '#fEmpNombre', correo: '#fEmpCorreo', area: '#fEmpArea', cargo: '#fEmpCargo', jefe: '#fEmpJefe', pass: empAccesoActual ? '#fAccPassEd' : '#fAccPass' };
        if (r.campo && campos[r.campo]) marcarInvalido(campos[r.campo]);
        return;
      }
      cerrar('ovEmpleado'); cargarRHUI(true);
      refrescarPanel(false);   // Usuarios y el selector de jefes reflejan la cuenta nueva o actualizada
      if (r.cuenta) mostrarCredenciales(nombre, r.cuenta, passEntregar, r.correo);
    }).catch(errToast);
  }

  /* ---------- Clave de acceso (Usuarios ▸ Acciones · solo administradores) ----------
   * Las claves se guardan como hash: la actual no se puede leer. Se muestra la cuenta y la fecha del último
   * cambio, y se asigna una clave nueva visible (generada o escrita), opcionalmente enviada por correo. */
  var claveUsrId = '', claveUsrInfo = null;
  function _fechaHora(v) {
    var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' · ' + m[4] + ':' + m[5] : '') : '';
  }
  function abrirClaveUsuario(id) {
    claveUsrId = id; claveUsrInfo = null;
    // La misma ventana sirve para usuarios del equipo y para clientes.
    var u = (DATA.usuarios || []).filter(function (x) { return String(x.ID) === String(id); })[0];
    var c = u ? null : (DATA.clientes || []).filter(function (x) { return String(x.ID) === String(id); })[0];
    if (!u && !c) { toast('No se encontró la cuenta.', 'err'); return; }
    var vista = u ? { Nombre: u.Nombre, Usuario: u.Usuario, Rol: u.Rol, Cargo: u.Cargo, Area: u.Area, Estado: u.Estado, Foto_URL: u.Foto_URL }
                  : { Nombre: c.Nombre_Empresa, Usuario: c.Usuario, Rol: 'Cliente', Cargo: 'Cliente', Area: '', Contacto: c.Contacto, Estado: c.Estado, Foto_URL: c.Foto_URL };
    pintarClaveUsuario({ usuario: vista, correo: '', claveActualizada: null });
    $('#claveForm').style.display = ''; $('#claveResultado').style.display = 'none';
    $('#claveFootForm').style.display = ''; $('#claveFootOk').style.display = 'none';
    var inp = $('#fClaveNueva'); inp.value = ''; inp.type = 'text'; inp.classList.remove('inv');
    $('#btnClaveVer i').className = 'fa-solid fa-eye-slash';
    $('#fClaveCorreo').checked = false; $('#fClaveCorreo').disabled = true;
    $('#claveCorreoTxt').textContent = 'Buscando el correo de la cuenta…';
    validarClaveUI();
    abrir('ovClave');
    swr('clave:' + id, function () { return gr('infoClaveUsuario', SESSION, id); }, function (r) {
      if (claveUsrId !== id) return;
      if (!r || !r.ok) { toast((r && r.msg) || 'No se pudo cargar la cuenta.', 'err'); return; }
      claveUsrInfo = r; pintarClaveUsuario(r);
    }).catch(errToast);
  }
  function pintarClaveUsuario(r) {
    var u = r.usuario, act = u.Estado !== 'Inactivo';
    var area = (areaDefUI(u.Area) || {}).etiqueta || u.Area || '';
    $('#claveUser').innerHTML = miniAv(u.Foto_URL, u.Nombre) +
      '<div class="acc-b"><b style="font-family:var(--body)">' + esc(u.Nombre) + '</b><span class="mono" style="font-family:var(--mono)">' + esc(u.Usuario) + '</span>' +
      '<span>' + esc([u.Cargo || u.Rol, area, u.Contacto].filter(Boolean).join(' · ')) + '</span></div>' +
      '<span class="acc-chip' + (act ? '' : ' off') + '">' + (act ? 'Acceso activo' : 'Acceso desactivado') + '</span>';
    var meta = $('#claveMeta');
    if (r.claveActualizada === null) meta.innerHTML = '<span class="muted">Cargando historial de la clave…</span>';
    else if (r.claveActualizada) meta.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i> Última actualización de la clave: <b>' + esc(_fechaHora(r.claveActualizada)) + '</b>' + (r.claveActualizadaPor ? ' · por ' + esc(r.claveActualizadaPor) : '');
    else meta.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i> Sin cambios de clave registrados desde que existe este historial.';
    if (r.claveActualizada !== null) {
      var c = $('#fClaveCorreo');
      if (r.correo) { c.disabled = false; c.checked = true; $('#claveCorreoTxt').innerHTML = 'Enviar la nueva clave a <b>' + esc(r.correo) + '</b>'; }
      else { c.disabled = true; c.checked = false; $('#claveCorreoTxt').textContent = 'Sin correo registrado: entrega la clave manualmente'; }
      $('#claveCorreoLbl').classList.toggle('off', !r.correo);
    }
    if (!act) meta.innerHTML += '<div class="clave-warn"><i class="fa-solid fa-user-lock"></i> El acceso está desactivado: aunque restablezcas la clave, no podrá ingresar hasta que lo actives.</div>';
  }
  function validarClaveUI() {
    var v = $('#fClaveNueva').value, h = $('#claveHint');
    var err = !v ? '' : v.length < 6 ? 'Faltan ' + (6 - v.length) + (6 - v.length === 1 ? ' carácter.' : ' caracteres.') : /\s/.test(v) ? 'Quita los espacios.' : v.length > 64 ? 'Máximo 64 caracteres.' : '';
    h.classList.toggle('warn', !!err);
    h.innerHTML = '<i class="fa-solid ' + (err ? 'fa-triangle-exclamation' : v ? 'fa-circle-check' : 'fa-circle-info') + '"></i> ' + esc(err || (v ? 'Clave válida.' : 'Mínimo 6 caracteres, sin espacios.'));
    $('#btnClaveRestablecer').disabled = !v || !!err;
    return !err && !!v;
  }
  function restablecerClaveUI() {
    if (!validarClaveUI()) { marcarInvalido('#fClaveNueva'); return; }
    var nueva = $('#fClaveNueva').value, enviar = $('#fClaveCorreo').checked && !$('#fClaveCorreo').disabled;
    var u = (claveUsrInfo && claveUsrInfo.usuario) || {};
    confirmar('Restablecer clave', 'Se reemplazará la clave de ' + (u.Nombre || 'este usuario') + ' y se cerrarán sus sesiones abiertas.' + (enviar ? ' Le enviaremos la nueva clave por correo.' : ''), 'Restablecer')
      .then(function (ok) {
        if (!ok) return;
        bloquear('#btnClaveRestablecer', gr('restablecerClaveUsuario', SESSION, claveUsrId, nueva, enviar)).then(function (r) {
          delete SWR['clave:' + claveUsrId]; swrGuardarLocal();
          toast(r.msg, r.ok ? 'ok' : 'err');
          if (!r.ok) { marcarInvalido('#fClaveNueva'); return; }
          var m = $('#claveMail');
          if (r.correo && r.correo.enviado) { m.className = 'cred-mail ok'; m.innerHTML = '<i class="fa-solid fa-envelope-circle-check"></i><div><b>Correo enviado a ' + esc(claveUsrInfo ? claveUsrInfo.correo : '') + '</b><br><span>Incluye su usuario, la nueva clave y el botón para ingresar.</span></div>'; }
          else if (r.correo) { m.className = 'cred-mail err'; m.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i><div><b>No se pudo enviar el correo</b><br><span>' + esc(r.correo.msg || '') + ' Entrégale la clave manualmente.</span></div>'; }
          else { m.className = 'cred-mail ok'; m.innerHTML = '<i class="fa-solid fa-circle-check"></i><div><b>Clave restablecida</b><br><span>Entrégale estas credenciales de forma segura.</span></div>'; }
          $('#claveBox').innerHTML = '<dt>Usuario</dt><dd>' + esc(r.usuario) + '</dd><dt>Nueva clave</dt><dd>' + esc(nueva) + '</dd>';
          credTexto = 'Usuario: ' + r.usuario + '\nClave: ' + nueva;
          $('#claveForm').style.display = 'none'; $('#claveResultado').style.display = '';
          $('#claveFootForm').style.display = 'none'; $('#claveFootOk').style.display = '';
          $('#fClaveNueva').value = '';
          infoClaveUsuario_refrescar();
        }).catch(errToast);
      });
  }
  function infoClaveUsuario_refrescar() {
    var id = claveUsrId;
    gr('infoClaveUsuario', SESSION, id).then(function (r) { if (r && r.ok && claveUsrId === id) { claveUsrInfo = r; pintarClaveUsuario(r); } }).catch(function () {});
  }

  /* ---------- RH ↔ Usuarios ----------
   * Datos del empleado: "Cargo que ocupa" = rol en el sistema, "Área de la empresa" = área en el sistema,
   * "Correo electrónico" = usuario de acceso. La pestaña Acceso solo define la contraseña. */
  var empAccesoActual = null;
  var RE_CORREO_UI = /^[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,}$/;
  function cargoValidoUI() { return !!rolDeCargoUI($('#fEmpArea').value, $('#fEmpCargo').value) && cargoEnAreaUI($('#fEmpArea').value, $('#fEmpCargo').value); }
  // Rellena "Cargo que ocupa" con los cargos del área elegida (conserva un cargo anterior de texto libre).
  function llenarCargos(valor) {
    var def = areaEmpDefUI($('#fEmpArea').value), s = $('#fEmpCargo');
    s.innerHTML = def ? '<option value="">— Seleccionar cargo —</option>' + def.cargos.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('')
                      : '<option value="">— Selecciona primero el área —</option>';
    selectConAnterior('#fEmpCargo', valor || '');
    pintarHintCargo();
  }
  function pintarHintCargo() {
    var h = $('#cargoHint'), rol = rolDeCargoUI($('#fEmpArea').value, $('#fEmpCargo').value);
    var txt = { 'Administrador': 'Acceso total: todos los módulos del sistema.', 'Contabilidad': 'Acceso a Contabilidad y a sus actividades.',
      'Coordinador': esSinAreaUI($('#fEmpArea').value) ? 'Coordinador sin área: crea producciones de sus clientes asignados y las envía a un Jefe de Área o a un integrante con permiso.' : 'Coordina su área: producciones, clientes y asignaciones de su equipo.', 'Diseñador': 'Producciones asignadas o compartidas, actividades y chats.' }[rol];
    h.innerHTML = '<i class="fa-solid fa-user-shield"></i> ' + esc(txt || 'Define su rol y sus accesos en el sistema.');
  }
  // Al cambiar de área: cargos del área y, si no hay jefe elegido, el Jefe designado del área.
  function cambioAreaEmpleado() {
    llenarCargos('');
    var cfg = (DATA.areasConfig || []).filter(function (c) { return c.k === $('#fEmpArea').value; })[0];
    var sel = $('#fEmpJefe');
    if (cfg && cfg.ID_Jefe && (!sel.value || sel.value === '__anterior__') && $all('option', sel).some(function (o) { return o.value === cfg.ID_Jefe; })
        && !(empAccesoActual && String(empAccesoActual.ID) === cfg.ID_Jefe)) sel.value = cfg.ID_Jefe;
    pintarHintJefe(); pintarIdentAcceso(); estadoTabAcceso();
  }

  function tabEmpleado(t) {
    $all('#empTabs [data-emptab]').forEach(function (b) {
      var on = b.getAttribute('data-emptab') === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $all('#ovEmpleado [data-emppane]').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-emppane') === t); });
    if (t === 'acceso') pintarIdentAcceso();
  }
  function marcarInvalido(sel) {
    var el = typeof sel === 'string' ? $(sel) : sel; if (!el) return;
    el.classList.add('inv'); try { el.focus(); } catch (e) {}
    var quitar = function () { el.classList.remove('inv'); el.removeEventListener('input', quitar); el.removeEventListener('change', quitar); };
    el.addEventListener('input', quitar); el.addEventListener('change', quitar);
  }
  // Selector con lista cerrada que conserva un valor anterior de texto libre (registros previos a esta versión).
  function selectConAnterior(sel, valor) {
    var s = $(sel);
    $all('option[data-anterior]', s).forEach(function (o) { o.remove(); });
    valor = String(valor || '');
    var existe = $all('option', s).some(function (o) { return o.value === valor; });
    if (valor && !existe) {
      var o = document.createElement('option');
      o.value = valor; o.textContent = valor + ' (registro anterior)'; o.setAttribute('data-anterior', '1');
      s.appendChild(o);
    }
    s.value = valor;
  }
  // Jefe inmediato: coordinadores y administradores activos (sin incluir la propia cuenta del empleado).
  function llenarJefes(e) {
    var s = $('#fEmpJefe');
    var propio = (e && e.Acceso) ? String(e.Acceso.ID) : '';
    var lista = (DATA.usuarios || []).filter(function (u) {
      return (u.Rol === 'Coordinador' || u.Rol === 'Administrador' || u.Rol === 'Contabilidad') && u.Estado !== 'Inactivo' && String(u.ID) !== propio;
    }).sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre)); });
    var html = '<option value="">— Sin jefe asignado —</option>';
    var grupos = { 'Coordinador': 'Coordinadores', 'Contabilidad': 'Contabilidad', 'Administrador': 'Administradores' };
    ['Coordinador', 'Contabilidad', 'Administrador'].forEach(function (r) {
      var del = lista.filter(function (u) { return u.Rol === r; });
      if (del.length) html += '<optgroup label="' + grupos[r] + '">' + del.map(function (u) {
        return '<option value="' + esc(u.ID) + '">' + esc(u.Nombre) + (u.Cargo || u.Area ? ' · ' + esc([u.Cargo, (areaDefUI(u.Area) || {}).etiqueta].filter(Boolean).join(' · ')) : '') + '</option>';
      }).join('') + '</optgroup>';
    });
    var idJefe = e ? String(e.ID_Jefe || '') : '';
    var anterior = e ? String(e.Jefe_Inmediato || '') : '';
    var hayId = idJefe && lista.some(function (u) { return String(u.ID) === idJefe; });
    if (!hayId && anterior) html += '<option value="__anterior__">' + esc(anterior) + ' (registro anterior)</option>';
    s.innerHTML = html;
    s.setAttribute('data-anterior', anterior);
    s.value = hayId ? idJefe : (anterior ? '__anterior__' : '');
    pintarHintJefe();
  }
  function pintarHintJefe() {
    var h = $('#jefeHint'), sel = $('#fEmpJefe');
    var rol = rolDeCargoUI($('#fEmpArea').value, $('#fEmpCargo').value);
    var opt = sel.options[sel.selectedIndex], grupo = opt && opt.parentNode && opt.parentNode.label;
    if (rol === 'Diseñador' && grupo === 'Coordinadores') {
      h.innerHTML = '<i class="fa-solid fa-sitemap"></i> Su coordinador de área gestionará sus producciones.'; h.classList.remove('warn');
    } else if (rol === 'Diseñador') {
      h.innerHTML = '<i class="fa-solid fa-sitemap"></i> Los coordinadores de su área gestionarán sus producciones.'; h.classList.remove('warn');
    } else {
      h.innerHTML = '<i class="fa-solid fa-sitemap"></i> Jefes de área con acceso al sistema.'; h.classList.remove('warn');
    }
  }
  function generarClave() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', out = '';
    var buf = new Uint32Array(10);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf); else for (var k = 0; k < 10; k++) buf[k] = Math.floor(Math.random() * 1e9);
    for (var i = 0; i < 10; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  // Resumen de cómo quedará la cuenta: usuario (correo), rol (cargo) y área. Indica qué falta y dónde completarlo.
  function pintarIdentAcceso() {
    var correo = $('#fEmpCorreo').value.trim().toLowerCase(), cargo = $('#fEmpCargo').value, area = $('#fEmpArea').value;
    function item(lbl, val, falta, mono) {
      return '<div class="ai' + (mono ? ' mono' : '') + (val ? '' : ' falta') + '"><span>' + lbl + '</span><b>' + esc(val || falta) + '</b>' +
        (val ? '' : '<button type="button" data-ir-datos="1">Completar en Datos del empleado</button>') + '</div>';
    }
    var html = item('Usuario (correo)', RE_CORREO_UI.test(correo) ? correo : '', correo ? 'Correo no válido' : 'Falta el correo', true) +
      item('Área', areaEmpDefUI(area) ? areaEmpDefUI(area).etiqueta : '', 'Falta el área') +
      item('Cargo (rol)', cargoValidoUI() ? cargo : '', 'Falta el cargo');
    var box = empAccesoActual ? $('#accIdentEd') : $('#accIdent');
    if (box) box.innerHTML = html;
  }
  function estadoTabAcceso() {
    var st = $('#empTabEstado');
    if (empAccesoActual) {
      var activo = empAccesoActual.Estado !== 'Inactivo' && $('#fEmpEstado').value !== 'Inactivo';
      st.textContent = activo ? (cargoValidoUI() ? $('#fEmpCargo').value : (empAccesoActual.Cargo || empAccesoActual.Rol)) : 'Desactivado';
      st.className = 'mtab-state' + (activo ? ' on' : '');
    } else if ($('#fAccCrear').checked) {
      st.textContent = 'Se creará'; st.className = 'mtab-state nuevo';
    } else {
      st.textContent = 'Sin acceso'; st.className = 'mtab-state';
    }
  }
  function prepararAccesoEmpleado(e) {
    empAccesoActual = (e && e.Acceso) ? e.Acceso : null;
    $all('#ovEmpleado .inv').forEach(function (x) { x.classList.remove('inv'); });
    $('#accNuevo').style.display = empAccesoActual ? 'none' : '';
    $('#accVinculado').style.display = empAccesoActual ? '' : 'none';
    if (empAccesoActual) {
      var a = empAccesoActual, activa = a.Estado !== 'Inactivo';
      $('#accResumen').innerHTML = '<span class="acc-ic' + (activa ? '' : ' off') + '"><i class="fa-solid ' + (activa ? 'fa-user-check' : 'fa-user-lock') + '"></i></span>' +
        '<div class="acc-b"><b>' + esc(a.Usuario) + '</b><span>Cuenta actual · ' + esc(a.Rol) + (a.Area ? ' · ' + esc(a.Area) : '') + (a.Fecha_Registro ? ' · desde ' + esc(String(a.Fecha_Registro).slice(0, 10)) : '') + '</span></div>' +
        '<span class="acc-chip' + (activa ? '' : ' off') + '">' + (activa ? 'Acceso activo' : 'Acceso desactivado') + '</span>';
      $('#fAccPassEd').value = ''; $('#fAccPassEd').type = 'password';
    } else {
      $('#fAccCrear').checked = false;
      $('#accFormNuevo').classList.remove('on');
      $('#fAccPass').value = ''; $('#fAccPass2').value = '';
      $('#fAccPass').type = 'password'; $('#fAccPass2').type = 'password';
    }
    pintarIdentAcceso();
    estadoTabAcceso();
  }
  function alternarCrearAcceso() {
    var on = $('#fAccCrear').checked;
    $('#accFormNuevo').classList.toggle('on', on);
    pintarIdentAcceso();
    if (on) setTimeout(function () { try { $('#fAccPass').focus(); } catch (e) {} }, 30);
    estadoTabAcceso();
  }
  // null = nada que hacer con el acceso · {error, campo, tab} = falta algo · objeto a enviar al servidor.
  function leerAccesoEmpleado() {
    if (empAccesoActual) {
      var pe = $('#fAccPassEd').value;
      if (pe && pe.length < 6) return { error: 'La nueva contraseña debe tener al menos 6 caracteres.', campo: '#fAccPassEd', tab: 'acceso' };
      return pe ? { Editar: true, Contrasena: pe } : null;
    }
    if (!$('#fAccCrear').checked) return null;
    var correo = $('#fEmpCorreo').value.trim();
    if (!correo) return { error: 'Agrega el correo electrónico del empleado: será su usuario de acceso.', campo: '#fEmpCorreo', tab: 'datos' };
    if (!RE_CORREO_UI.test(correo)) return { error: 'El correo electrónico no es válido.', campo: '#fEmpCorreo', tab: 'datos' };
    if (!areaEmpDefUI($('#fEmpArea').value)) return { error: 'Selecciona el área de la empresa del empleado.', campo: '#fEmpArea', tab: 'datos' };
    if (!cargoValidoUI()) return { error: 'Selecciona el cargo que ocupa en su área: define su rol en el sistema.', campo: '#fEmpCargo', tab: 'datos' };
    var p1 = $('#fAccPass').value, p2 = $('#fAccPass2').value;
    if (p1.length < 6) return { error: 'La contraseña debe tener al menos 6 caracteres.', campo: '#fAccPass', tab: 'acceso' };
    if (p1 !== p2) return { error: 'La contraseña y su confirmación no coinciden.', campo: '#fAccPass2', tab: 'acceso' };
    return { Crear: true, Contrasena: p1 };
  }
  function chipAcceso(a) {
    if (!a) return '<span class="acc-chip none"><i class="fa-solid fa-user-slash"></i> Sin acceso</span>';
    var on = a.Estado !== 'Inactivo';
    return '<span class="acc-chip' + (on ? '' : ' off') + '" title="' + esc((on ? 'Acceso activo' : 'Acceso desactivado') + ' · ' + a.Usuario) + '"><i class="fa-solid ' + (on ? 'fa-key' : 'fa-lock') + '"></i> ' + esc(on ? 'Activo' : 'Desactivado') + '</span>';
  }
  var credTexto = '';
  function mostrarCredenciales(nombre, cuenta, pass, envio) {
    $('#credIntro').textContent = 'Se creó el acceso de ' + nombre + '.';
    var m = $('#credMail');
    if (envio && envio.enviado) {
      m.className = 'cred-mail ok';
      m.innerHTML = '<i class="fa-solid fa-envelope-circle-check"></i><div><b>Correo enviado a ' + esc(cuenta.Usuario) + '</b><br><span>Incluye sus datos registrados, sus credenciales y el botón para ingresar.</span></div>';
    } else {
      m.className = 'cred-mail err';
      m.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i><div><b>No se pudo enviar el correo</b><br><span>' + esc((envio && envio.msg) || 'Revisa los permisos de correo del script.') + ' Entrégale estas credenciales manualmente.</span></div>';
    }
    $('#credBox').innerHTML = '<dt>Usuario</dt><dd>' + esc(cuenta.Usuario) + '</dd><dt>Contraseña</dt><dd>' + esc(pass) + '</dd><dt>Rol</dt><dd>' + esc(cuenta.Rol) + '</dd>';
    credTexto = 'Usuario: ' + cuenta.Usuario + '\nContraseña: ' + pass + '\nRol: ' + cuenta.Rol;
    abrir('ovCredenciales');
  }
  function copiarCredenciales() {
    function ok() { toast('Credenciales copiadas.', 'ok'); }
    function respaldo() {
      var ta = document.createElement('textarea'); ta.value = credTexto; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('Selecciona y copia las credenciales manualmente.', 'warn'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(credTexto).then(ok).catch(respaldo);
    else respaldo();
  }
  function verEmpleado(id) {
    var e = RH.empleados.filter(function (x) { return x.ID === id; })[0]; if (!e) return;
    function bloqueLista(titulo, arr, filas) {
      if (!arr.length) return '';
      return '<div class="det-block"><h4>' + titulo + '</h4>' + arr.map(filas).join('') + '</div>';
    }
    var foto = e.Foto_URL ? '<span class="emp-avatar lg" style="background-image:url(' + esc(e.Foto_URL) + ')"></span>' : '<span class="emp-avatar lg emp-avatar-none"><i class="fa-solid fa-user"></i></span>';
    var kv = function (l, v) { return v ? ('<dt>' + l + '</dt><dd>' + esc(v) + '</dd>') : ''; };
    var html = '<div class="emp-det-head">' + foto + '<div><h3 style="margin:0">' + esc(e.Nombre) + '</h3><span class="muted">' + esc(e.Cargo || '') + (e.Area ? ' · ' + esc(e.Area) : '') + '</span></div></div>' +
      '<dl class="kv">' +
        kv('Documento', e.Documento) + kv('Correo', e.Correo) + kv('Teléfono', e.Telefono) + kv('Dirección', e.Direccion) +
        kv('Jefe inmediato', e.Jefe_Inmediato) + kv('Fecha de ingreso', e.Fecha_Ingreso) +
        (e.Sueldo ? '<dt>Sueldo</dt><dd class="mono">' + money(e.Sueldo) + '</dd>' : '') +
        '<dt>Estado</dt><dd>' + esc(e.Estado) + '</dd>' +
      '</dl>' +
      bloqueLista('Estudios realizados', e.Estudios, function (x) { return '<div class="det-item"><b>' + esc(x.Titulo || '—') + '</b><span>' + esc([x.Institucion, x.Anio].filter(String).join(' · ')) + '</span></div>'; }) +
      bloqueLista('Cursos realizados', e.Cursos, function (x) { return '<div class="det-item"><b>' + esc(x.Nombre || '—') + '</b><span>' + esc([x.Institucion, x.Anio, x.Duracion].filter(String).join(' · ')) + '</span></div>'; }) +
      bloqueLista('Experiencia laboral', e.Experiencia, function (x) { return '<div class="det-item"><b>' + esc(x.Puesto || '—') + '</b><span>' + esc([x.Empresa, x.Anio, x.Duracion].filter(String).join(' · ')) + '</span></div>'; }) +
      (e.Observaciones ? '<div class="det-block"><h4>Observaciones</h4><p style="color:var(--ink-soft);font-size:.9rem;white-space:pre-wrap">' + esc(e.Observaciones) + '</p></div>' : '') +
      '<div class="det-block"><h4>Acceso al sistema</h4>' + (e.Acceso
        ? '<dl class="kv"><dt>Usuario</dt><dd class="mono">' + esc(e.Acceso.Usuario) + '</dd><dt>Rol</dt><dd>' + esc(e.Acceso.Rol) + '</dd>' +
          (e.Acceso.Area ? '<dt>Área</dt><dd>' + esc(e.Acceso.Area) + '</dd>' : '') + '<dt>Estado</dt><dd>' + chipAcceso(e.Acceso) + '</dd></dl>'
        : '<p style="color:var(--muted);font-size:.88rem">Este empleado no tiene acceso a la plataforma. Puedes crearlo desde Editar ▸ Acceso al sistema.</p>') + '</div>';
    $('#bodyEmpleadoDet').innerHTML = html;
    abrir('ovEmpleadoDet');
  }

  function cerrarMenuMovil() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); }

  /* ============================ SUBIDA DE VIDEO (mp4) ============================ */
  // El video se sube directo a Drive (subida resumible), por eso admite hasta 150 MB.
  function elegirVideo(file) {
    if (!file) return;
    if (!/mp4|video\//i.test(file.type || '') && !/\.mp4$/i.test(file.name || '')) { toast('El archivo debe ser un video mp4.', 'err'); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { toast('El video supera los ' + MAX_VIDEO_MB + ' MB.', 'err'); return; }
    videoPend = file; // se sube directo a Drive al guardar
    $('#previewVideo').innerHTML = '<span class="vid-ok"><i class="fa-solid fa-circle-check"></i> ' + esc(file.name) + ' (' + (file.size / 1048576).toFixed(1) + ' MB)</span>';
  }
  // ¿El usuario gestiona los avances completos? (Administrador, SuperAdmin y Coordinador)
  function esGestorAvance() {
    return PERFIL.rol === 'Administrador' || PERFIL.rol === 'SuperAdmin' || PERFIL.rol === 'Coordinador';
  }
  // Enlaces por red social, Enlace del post y Video del post: solo para coordinadores y administradores
  // y cuando el estado elegido es Finalizado (los enlaces se mantienen visibles en Aprobado y Publicado).
  function actualizarVisibilidadVideo() {
    var wrap = $('#wrapVideoProg'); if (!wrap) return;
    var est = $('#fProgEstado') ? $('#fProgEstado').value : '';
    var gestor = esGestorAvance();
    var verEnlaces = gestor && ['Finalizado', 'Aprobado', 'Publicado'].indexOf(est) !== -1;
    wrap.style.display = (gestor && est === 'Finalizado') ? '' : 'none';
    if ($('#wrapRedesProg')) $('#wrapRedesProg').style.display = verEnlaces ? '' : 'none';
    if ($('#wrapLinkProg')) $('#wrapLinkProg').style.display = verEnlaces ? '' : 'none';
  }

  /* ============================ SUBIDA DE PORTADA ============================ */
  function elegirPortada(file) {
    if (!file) return;
    if (file.size > MAX_PORTADA_MB * 1024 * 1024) { toast('La imagen supera los ' + MAX_PORTADA_MB + ' MB.', 'err'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var dataUrl = e.target.result;
      var base64 = String(dataUrl).split(',')[1];
      portadaPend = { base64: base64, nombre: file.name, mime: file.type || 'image/jpeg', dataUrl: dataUrl };
      $('#previewPortada').innerHTML = '<img src="' + dataUrl + '" alt="nueva portada" />';
    };
    reader.readAsDataURL(file);
  }

  /* ============================ ENLAZADO DE EVENTOS (una sola vez) ============================ */
  function conectarEventos() {
    // Login
    $('#btnLogin').addEventListener('click', hacerLogin);
    $('#password').addEventListener('keydown', function (e) { if (e.key === 'Enter') hacerLogin(); });
    $('#usuario').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#password').focus(); });
    $('#togglePass').addEventListener('click', function () {
      var inp = $('#password'); var ic = $('#togglePass i');
      if (inp.type === 'password') { inp.type = 'text'; ic.className = 'fa-solid fa-eye-slash'; }
      else { inp.type = 'password'; ic.className = 'fa-solid fa-eye'; }
    });

    // Logout
    $('#btnLogout').addEventListener('click', cerrarSesion);

    // Navegación
    $all('#navMenu .navlink').forEach(function (a) {
      if (a.classList.contains('navgroup-toggle')) {
        a.addEventListener('click', function (e) { e.preventDefault(); var g = a.closest('.navgroup'); if (g) g.classList.toggle('open'); });
      } else {
        a.addEventListener('click', function (e) { e.preventDefault(); irAVista(a.getAttribute('data-view')); });
      }
    });
    $('#hburger').addEventListener('click', abrirMenuMovil);
    $('#scrim').addEventListener('click', cerrarMenuMovil);
    // Desbloqueo de audio para que el sonido de notificaciones pueda reproducirse (política de autoplay).
    document.addEventListener('pointerdown', desbloquearAudio, true);
    document.addEventListener('keydown', desbloquearAudio, true);

    // Botones "Nuevo …"
    $all('[data-go-view]').forEach(function (b) { b.addEventListener('click', function () { irAVista(b.getAttribute('data-go-view')); }); });
    $('#btnNuevoCliente').addEventListener('click', function () { abrirCliente(null); });
    if ($('#btnGuardarInfoCli')) $('#btnGuardarInfoCli').addEventListener('click', guardarInfoClienteUI);
    if ($('#btnAddInfoCampo')) $('#btnAddInfoCampo').addEventListener('click', function () { infoCliExtra.push({ Campo: '', Valor: '' }); renderInfoCliExtra(); });

    // --- Recursos Humanos ---
    if ($('#btnNuevoEmpleado')) $('#btnNuevoEmpleado').addEventListener('click', function () { abrirEmpleado(null); });
    if ($('#btnGuardarEmpleado')) $('#btnGuardarEmpleado').addEventListener('click', guardarEmpleadoUI);
    // Pestaña "Acceso al sistema" del empleado
    $all('#empTabs [data-emptab]').forEach(function (b) { b.addEventListener('click', function () { tabEmpleado(b.getAttribute('data-emptab')); }); });
    $('#fAccCrear').addEventListener('change', alternarCrearAcceso);
    $('#fEmpCorreo').addEventListener('input', pintarIdentAcceso);
    $('#fEmpCargo').addEventListener('change', function () { pintarIdentAcceso(); pintarHintJefe(); pintarHintCargo(); estadoTabAcceso(); });
    $('#fEmpArea').addEventListener('change', cambioAreaEmpleado);
    conectarArea();
    $('#fEmpJefe').addEventListener('change', pintarHintJefe);
    $('#fEmpEstado').addEventListener('change', estadoTabAcceso);
    $('#ovEmpleado').addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-ir-datos]');
      if (!b) return;
      tabEmpleado('datos');
      var falta = !RE_CORREO_UI.test($('#fEmpCorreo').value.trim()) ? '#fEmpCorreo' : (!areaEmpDefUI($('#fEmpArea').value) ? '#fEmpArea' : '#fEmpCargo');
      try { $(falta).focus(); } catch (e) {}
    });
    $('#btnAccGenerar').addEventListener('click', function () {
      var c = generarClave();
      $('#fAccPass').value = c; $('#fAccPass2').value = c; $('#fAccPass').type = 'text'; $('#fAccPass2').type = 'text';
    });
    $all('#ovEmpleado [data-verpass]').forEach(function (b) { b.addEventListener('click', function () {
      var inp = $('#' + b.getAttribute('data-verpass')), ver = inp.type === 'password';
      inp.type = ver ? 'text' : 'password';
      if (b.getAttribute('data-verpass') === 'fAccPass') $('#fAccPass2').type = inp.type;
      b.querySelector('i').className = 'fa-solid ' + (ver ? 'fa-eye-slash' : 'fa-eye');
    }); });
    $('#btnCopiarCred').addEventListener('click', copiarCredenciales);
    // Clave de acceso (Usuarios)
    $('#fClaveNueva').addEventListener('input', validarClaveUI);
    $('#fClaveNueva').addEventListener('keydown', function (e) { if (e.key === 'Enter') restablecerClaveUI(); });
    $('#btnClaveGenerar').addEventListener('click', function () {
      var i = $('#fClaveNueva'); i.value = generarClave(); i.type = 'text'; $('#btnClaveVer i').className = 'fa-solid fa-eye-slash'; validarClaveUI();
    });
    $('#btnClaveVer').addEventListener('click', function () {
      var i = $('#fClaveNueva'), ver = i.type === 'password';
      i.type = ver ? 'text' : 'password'; this.querySelector('i').className = 'fa-solid ' + (ver ? 'fa-eye-slash' : 'fa-eye');
    });
    $('#btnClaveRestablecer').addEventListener('click', restablecerClaveUI);
    $('#btnClaveCopiar').addEventListener('click', copiarCredenciales);
    if ($('#btnAddEstudio')) $('#btnAddEstudio').addEventListener('click', function () { empEstudios.push({ Titulo: '', Institucion: '', Anio: '' }); renderEstudios(); });
    if ($('#btnAddCurso')) $('#btnAddCurso').addEventListener('click', function () { empCursos.push({ Nombre: '', Institucion: '', Anio: '', Duracion: '' }); renderCursos(); });
    if ($('#btnAddExp')) $('#btnAddExp').addEventListener('click', function () { empExperiencia.push({ Puesto: '', Empresa: '', Anio: '', Duracion: '' }); renderExperiencia(); });
    if ($('#btnEmpFoto')) $('#btnEmpFoto').addEventListener('click', function () { $('#empFotoFile').click(); });
    if ($('#empFotoFile')) $('#empFotoFile').addEventListener('change', function (e) { elegirFotoEmp(e.target.files[0]); e.target.value = ''; });
    if ($('#btnEmpFotoQuitar')) $('#btnEmpFotoQuitar').addEventListener('click', function () { empFotoPend = null; empQuitarFoto = true; pintarFotoEmp(); });
    if ($('#buscarEmpleado')) $('#buscarEmpleado').addEventListener('input', function (e) { fltr.empQ = e.target.value; pintarEmpleados(); });
    $all('[data-femp]').forEach(function (ch) { ch.addEventListener('click', function () {
      $all('[data-femp]').forEach(function (x) { x.classList.remove('on'); }); ch.classList.add('on');
      fltr.emp = ch.getAttribute('data-femp'); pintarEmpleados();
    }); });

    // --- Contabilidad ---
    if ($('#btnNuevoContProducto')) $('#btnNuevoContProducto').addEventListener('click', function () { abrirContProducto(null); });
    if ($('#btnGuardarContProducto')) $('#btnGuardarContProducto').addEventListener('click', guardarContProductoUI);
    if ($('#btnNuevaContCompra')) $('#btnNuevaContCompra').addEventListener('click', function () { abrirContCompra(null); });
    if ($('#btnGuardarContCompra')) $('#btnGuardarContCompra').addEventListener('click', guardarContCompraUI);
    if ($('#btnAddCompraItem')) $('#btnAddCompraItem').addEventListener('click', function () { compraItems.push({ ID_Producto: '', Descripcion: '', Cantidad: 1, Costo_Unitario: '' }); renderCompraItems(); });
    if ($('#btnNuevoContGasto')) $('#btnNuevoContGasto').addEventListener('click', function () { abrirContGasto(null); });
    if ($('#btnGuardarContGasto')) $('#btnGuardarContGasto').addEventListener('click', guardarContGastoUI);
    if ($('#btnAddGastoItem')) $('#btnAddGastoItem').addEventListener('click', function () { gastoItems.push({ ID_Producto: '', Descripcion: '', Monto: '' }); renderGastoItems(); });
    if ($('#btnNuevaContFactura')) $('#btnNuevaContFactura').addEventListener('click', function () { abrirContFactura(null); });
    if ($('#btnGuardarContFactura')) $('#btnGuardarContFactura').addEventListener('click', guardarContFacturaUI);
    if ($('#fCfacturaMonto')) $('#fCfacturaMonto').addEventListener('input', calcTotalFactura);
    if ($('#fCfacturaImp')) $('#fCfacturaImp').addEventListener('input', calcTotalFactura);
    if ($('#buscarContProducto')) $('#buscarContProducto').addEventListener('input', function (e) { fltr.cprodQ = e.target.value; pintarContProductos(); });
    if ($('#buscarContCompra')) $('#buscarContCompra').addEventListener('input', function (e) { fltr.ccompraQ = e.target.value; pintarContCompras(); });
    if ($('#buscarContGasto')) $('#buscarContGasto').addEventListener('input', function (e) { fltr.cgastoQ = e.target.value; pintarContGastos(); });
    if ($('#buscarContFactura')) $('#buscarContFactura').addEventListener('input', function (e) { fltr.cfacturaQ = e.target.value; pintarContFacturas(); });
    $all('[data-fcprod]').forEach(function (ch) { ch.addEventListener('click', function () {
      $all('[data-fcprod]').forEach(function (x) { x.classList.remove('on'); }); ch.classList.add('on');
      fltr.cprod = ch.getAttribute('data-fcprod'); pintarContProductos();
    }); });
    $all('[data-ffact]').forEach(function (ch) { ch.addEventListener('click', function () {
      $all('[data-ffact]').forEach(function (x) { x.classList.remove('on'); }); ch.classList.add('on');
      fltr.fact = ch.getAttribute('data-ffact'); pintarContFacturas();
    }); });
    $('#btnNuevaTarea').addEventListener('click', function () { if (esCoordSinArea()) abrirTareaAprob('crear'); else abrirTarea(); });
    $('#fTareaCliente').addEventListener('change', llenarDisenadoresTarea);
    $('#btnTareaAsignar').addEventListener('click', asignarRapidoTarea);
    $('#fTareaTodos').addEventListener('change', tareaTodosCambio);
    $('#btnNuevaAsignacion').addEventListener('click', abrirAsignar);
    $('#btnNuevaSolicitud').addEventListener('click', function () { abrirSolicitud(''); });
    if ($('#btnNuevaMiActividad')) $('#btnNuevaMiActividad').addEventListener('click', function () { abrirMiActividad(null); });
    if ($('#btnGuardarMiActividad')) $('#btnGuardarMiActividad').addEventListener('click', guardarMiActividad);
    if ($('#fMiActResp')) $('#fMiActResp').addEventListener('change', function () {
      renderCompartirInternos($('#fMiActResp').value, []);
    });

    // Guardados
    $('#btnGuardarCliente').addEventListener('click', guardarCliente);
    $('#btnAvIntAddLink').addEventListener('click', agregarLinkAvInt);
    $('#btnAvIntGuardar').addEventListener('click', guardarAvanceInt);
    $all('input[name="margenInf"]').forEach(function (r) {
      r.addEventListener('change', function () {
        guardarMargenExtra(r.value);
        toast(parseInt(r.value, 10) ? 'Margen inferior ampliado en este dispositivo.' : 'Margen inferior automático.', 'ok');
      });
    });
    if ($('#btnGuardarLinkAcceso')) {
      $('#btnGuardarLinkAcceso').addEventListener('click', guardarLinkAccesoUI);
      $('#btnProbarLinkAcceso').addEventListener('click', probarLinkAcceso);
      $('#saLinkAcceso').addEventListener('input', pintarLinkAcceso);
    }
    $all('#cliTabs [data-clitab]').forEach(function (b) { b.addEventListener('click', function () { tabCliente(b.getAttribute('data-clitab')); }); });
    $('#btnAddContactoCli').addEventListener('click', agregarContactoCli);
    $('#btnProgCliGuardar').addEventListener('click', guardarProgCliUI);
    $('#btnProgCliCancelar').addEventListener('click', limpiarFormProgCli);
    $('#fProgCliVerReal').addEventListener('change', pintarProgCli);
    $('#fCronoCliente').addEventListener('change', pintarCronogramaCompleto);
    $('#fCronoArea').addEventListener('change', function () { llenarMiembrosCrono(); pintarCronogramaCompleto(); });
    $('#fCronoMiembro').addEventListener('change', pintarCronogramaCompleto);
    $('#btnCronoNueva').addEventListener('click', function () { abrirProgramacion(null, $('#fCronoCliente').value); });
    $('#btnGuardarProgramacion').addEventListener('click', guardarProgramacionUI);
    $('#btnCliAccion').addEventListener('click', enviarCliAccion);
    $('#btnCliProgNueva').addEventListener('click', function () { abrirProgramacion(null); });
    $all('#vistaCliProg [data-cpf]').forEach(function (b) { b.addEventListener('click', function () { cpFiltro = b.getAttribute('data-cpf'); pintarCliProg(); }); });
    // Acciones del cliente en el detalle (delegadas: sobreviven a los repintados del detalle).
    $('#bodyDetalle').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cliacc]'); if (!b) return;
      abrirCliAccion(b.getAttribute('data-cliacc'), detalleAbierto, b.getAttribute('data-sol') || '');
    });
    conectarCampoReunion('fProg', function () { var s = $('#fProgCliente'); return { cliente: s.value ? s.options[s.selectedIndex].text : '', titulo: $('#fProgTitulo').value }; });
    conectarCampoReunion('fProgCli', function () { return { cliente: $('#fClienteEmpresa').value, titulo: $('#fProgCliTitulo').value }; });
    $('#fProgCliente').addEventListener('change', pintarEquipoProg);
    $('#fCronoReal').addEventListener('change', pintarCronogramaCompleto);
    $('#btnGuardarTarea').addEventListener('click', guardarTarea);
    $('#btnGuardarProgreso').addEventListener('click', guardarProgreso);
    $('#btnGuardarAsignacion').addEventListener('click', guardarAsignacion);
    $('#btnGuardarSolicitud').addEventListener('click', guardarSolicitud);
    conectarDestinosSol();
    $('#btnSolActNueva').addEventListener('click', function () { if (idActSolAct) abrirSolicitud(idActSolAct); });
    $('#bodySolAct').addEventListener('click', function (e) {
      var f = e.target.closest('[data-safiltro]'); if (!f) return;
      SOLACT.filtro = f.getAttribute('data-safiltro'); pintarSolsActividad(SOLACT.sols);
    });
    // Color de fondo POR FICHA (preferencia individual): delegación en cada grid.
    ['#postsGrid', '#solicitudesGrid'].forEach(function (gid) {
      var g = $(gid); if (!g) return;
      g.addEventListener('input', function (e) {
        if (!e.target.matches || !e.target.matches('[data-colorcard]')) return;
        var card = e.target.closest('[data-ficha]'); if (card) pintarFicha(card, e.target.value);
      });
      g.addEventListener('change', function (e) {
        if (!e.target.matches || !e.target.matches('[data-colorcard]')) return;
        guardarColorFichaUI(e.target.getAttribute('data-colorcard'), e.target.value);
      });
      g.addEventListener('click', function (e) {
        var btn = e.target.closest && e.target.closest('[data-resetcard]');
        if (!btn) return;
        e.stopPropagation();
        var card = btn.closest('[data-ficha]');
        guardarColorFichaUI(btn.getAttribute('data-resetcard'), '');
        if (card) pintarFicha(card, '');
      });
    });
    $('#dropSolImg').addEventListener('click', function () { $('#fileSolImg').click(); });
    $('#fileSolImg').addEventListener('change', function (e) { agregarImagenesA(imgsSolPend, e.target.files, 'galSolImg'); e.target.value = ''; });
    $('#dropSolVid').addEventListener('click', function () { $('#fileSolVid').click(); });
    $('#fileSolVid').addEventListener('change', function (e) { elegirVideoSol(e.target.files[0]); });
    $('#dropAtImg').addEventListener('click', function () { $('#fileAtImg').click(); });
    $('#fileAtImg').addEventListener('change', function (e) { agregarImagenesA(imgsAtPend, e.target.files, 'galAtImg'); e.target.value = ''; });
    $('#dropAtVid').addEventListener('click', function () { $('#fileAtVid').click(); });
    $('#fileAtVid').addEventListener('change', function (e) { elegirVideoAt(e.target.files[0]); });
    $('#btnConfirmarAtender').addEventListener('click', confirmarAtender);
    $('#dropReabImg').addEventListener('click', function () { $('#fileReabImg').click(); });
    $('#fileReabImg').addEventListener('change', function (e) { agregarImagenesA(imgsReabPend, e.target.files, 'galReabImg'); e.target.value = ''; });
    $('#dropReabVid').addEventListener('click', function () { $('#fileReabVid').click(); });
    $('#fileReabVid').addEventListener('change', function (e) { elegirVideoReab(e.target.files[0]); });
    $('#btnGuardarReabrir').addEventListener('click', guardarReabrir);

    // Confirmación
    $('#btnConfirmOk').addEventListener('click', function () { cerrar('ovConfirm'); if (confirmCb) { confirmCb(true); confirmCb = null; } });

    // Cierre de modales (botón x, botón cancelar y clic en el fondo)
    $all('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-close');
        cerrar(id);
        if (id === 'ovConfirm' && confirmCb) { confirmCb(false); confirmCb = null; }
        if (id === 'ovVisor') { $('#bodyVisor').innerHTML = ''; $('#footVisor').innerHTML = ''; }
      });
    });
    $all('.overlay').forEach(function (ov) {
      ov.addEventListener('click', function (e) {
        if (e.target === ov) {
          ov.classList.remove('show');
          if (ov.id === 'ovConfirm' && confirmCb) { confirmCb(false); confirmCb = null; }
          if (ov.id === 'ovVisor') { $('#bodyVisor').innerHTML = ''; $('#footVisor').innerHTML = ''; }
        }
      });
    });

    // Portada (dropzone + input file)
    $('#dropPortada').addEventListener('click', function () { $('#filePortada').click(); });
    $('#filePortada').addEventListener('change', function (e) { elegirPortada(e.target.files[0]); });
    $('#dropVideo').addEventListener('click', function () { $('#fileVideo').click(); });
    $('#fileVideo').addEventListener('change', function (e) { elegirVideo(e.target.files[0]); e.target.value = ''; });
    $('#fProgEstado').addEventListener('change', actualizarVisibilidadVideo);

    // Perfil propio
    $('#dropFoto').addEventListener('click', function () { $('#fileFoto').click(); });
    $('#fileFoto').addEventListener('change', function (e) { elegirFotoPerfil(e.target.files[0]); });
    $('#btnGuardarFoto').addEventListener('click', guardarFotoPerfil);
    $('#btnQuitarFoto').addEventListener('click', quitarFoto);
    $('#btnGuardarCredenciales').addEventListener('click', guardarCredenciales);

    // Configuración de la empresa
    $('#dropLogo').addEventListener('click', function () { $('#fileLogo').click(); });
    $('#fileLogo').addEventListener('change', function (e) { elegirLogo(e.target.files[0]); });
    $('#btnQuitarLogo').addEventListener('click', quitarLogoEmpresa);
    $('#btnGuardarConfig').addEventListener('click', guardarConfig);
    $('#cfgNombre').addEventListener('input', pintarConfigPreview);
    $('#cfgRuc').addEventListener('input', pintarConfigPreview);
    // Sonidos de notificación
    $('#btnSubirSonidoAct').addEventListener('click', function () { $('#fileSonidoAct').click(); });
    $('#fileSonidoAct').addEventListener('change', function (e) { subirSonidoCfg('act', e.target.files[0]); e.target.value = ''; });
    $('#btnProbarSonidoAct').addEventListener('click', function () { probarSonido('act'); });
    $('#btnQuitarSonidoAct').addEventListener('click', function () { $('#cfgSonidoActUrl').value = ''; });
    $('#btnSubirSonidoSol').addEventListener('click', function () { $('#fileSonidoSol').click(); });
    $('#fileSonidoSol').addEventListener('change', function (e) { subirSonidoCfg('sol', e.target.files[0]); e.target.value = ''; });
    $('#btnProbarSonidoSol').addEventListener('click', function () { probarSonido('sol'); });
    $('#btnQuitarSonidoSol').addEventListener('click', function () { $('#cfgSonidoSolUrl').value = ''; });
    if ($('#btnSubirSonidoGrup')) $('#btnSubirSonidoGrup').addEventListener('click', function () { $('#fileSonidoGrup').click(); });
    if ($('#fileSonidoGrup')) $('#fileSonidoGrup').addEventListener('change', function (e) { subirSonidoCfg('grup', e.target.files[0]); e.target.value = ''; });
    if ($('#btnProbarSonidoGrup')) $('#btnProbarSonidoGrup').addEventListener('click', function () { probarSonido('grup'); });
    if ($('#btnQuitarSonidoGrup')) $('#btnQuitarSonidoGrup').addEventListener('click', function () { $('#cfgSonidoGrupUrl').value = ''; });
    [['Venc', 'venc'], ['Obs', 'obs']].forEach(function (x) {
      var n = x[0], t = x[1];
      $('#btnSubirSonido' + n).addEventListener('click', function () { $('#fileSonido' + n).click(); });
      $('#fileSonido' + n).addEventListener('change', function (e) { subirSonidoCfg(t, e.target.files[0]); e.target.value = ''; });
      $('#btnProbarSonido' + n).addEventListener('click', function () { probarSonido(t); });
      $('#btnQuitarSonido' + n).addEventListener('click', function () { $(SND_MAP[t].url).value = ''; });
    });
    // Vista Inicio
    $('#dropHero').addEventListener('click', function () { $('#fileHero').click(); });
    $('#fileHero').addEventListener('change', function (e) { elegirImagenesHero(e.target.files); e.target.value = ''; });
    $('#btnAddHeroUrl').addEventListener('click', agregarHeroUrl);
    $('#fInicioImgUrl').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); agregarHeroUrl(); } });
    $('#btnGuardarInicio').addEventListener('click', guardarInicioUI);
    $('#btnGuardarLicencia').addEventListener('click', guardarLicenciaUI);
    conectarAlmacen();
    // Efectos visuales (Configuración): la vista previa se actualiza al instante.
    $all('#vistaEfectos input[type=radio], #fxCapas input').forEach(function (i) {
      i.addEventListener('change', function () { actualizarPreviewEfectos(i.name === 'fxTexto'); });
    });
    $('#fxVelo').addEventListener('input', function () {
      $('#fxVeloVal').textContent = this.value + '%';
      var h = $('#fxPrevHero'); if (h) h.style.setProperty('--veil', (this.value / 100).toFixed(2));
    });
    $('#fxIntervalo').addEventListener('input', function () { $('#fxIntervaloVal').textContent = this.value + ' s'; });
    $('#fxIntervalo').addEventListener('change', function () { actualizarPreviewEfectos(false); });
    $('#fxVelo').addEventListener('change', function () { actualizarPreviewEfectos(false); });
    $('#fxVideoUrl').addEventListener('change', function () { actualizarPreviewEfectos(false); });
    $('#btnFxSubirVideo').addEventListener('click', function () { $('#fileFxVideo').click(); });
    $('#fileFxVideo').addEventListener('change', function (e) { subirVideoEfectos(e.target.files[0]); e.target.value = ''; });
    $('#btnFxQuitarVideo').addEventListener('click', function () { $('#fxVideoUrl').value = ''; _marcar('fxModo', 'imagenes'); actualizarPreviewEfectos(false); });
    $('#btnFxReplay').addEventListener('click', function () { actualizarPreviewEfectos(true); });
    $('#btnGuardarEfectos').addEventListener('click', guardarEfectosUI);
    // Dashboard por rol
    conectarDashboard();
    conectarIntMiembro();
    conectarTareaAprob();
    conectarReasignar();
    conectarLinksYVideo();
    if ($('#btnGuardarSonidos')) $('#btnGuardarSonidos').addEventListener('click', guardarSonidos);

    // Búsquedas y filtros
    $('#buscarPost').addEventListener('input', function (e) { fltr.postQ = e.target.value; pintarPosts(); });
    $('#buscarCliente').addEventListener('input', function (e) { fltr.cliQ = e.target.value; pintarClientes(); });
    $all('[data-fcli]').forEach(function (c) { c.addEventListener('click', function () { fltr.cli = c.getAttribute('data-fcli'); pintarClientes(); }); });
    $('#buscarUsuario').addEventListener('input', function (e) { fltr.usrQ = e.target.value; pintarUsuarios(); });

    $all('[data-fpost]').forEach(function (c) { c.addEventListener('click', function () {
      $all('[data-fpost]').forEach(function (x) { x.classList.remove('on'); }); c.classList.add('on');
      fltr.post = c.getAttribute('data-fpost'); pintarPosts();
    }); });
    $all('[data-fsol]').forEach(function (c) { c.addEventListener('click', function () {
      $all('[data-fsol]').forEach(function (x) { x.classList.remove('on'); }); c.classList.add('on');
      fltr.sol = c.getAttribute('data-fsol'); pintarSolicitudes();
    }); });
    $all('[data-fmiact]').forEach(function (c) { c.addEventListener('click', function () {
      $all('[data-fmiact]').forEach(function (x) { x.classList.remove('on'); }); c.classList.add('on');
      fltr.miact = c.getAttribute('data-fmiact'); pintarMisActividades();
    }); });
    // --- Actividades grupales ---
    $all('[data-fgrup]').forEach(function (c) { c.addEventListener('click', function () {
      $all('[data-fgrup]').forEach(function (x) { x.classList.remove('on'); }); c.classList.add('on');
      fltr.grup = c.getAttribute('data-fgrup'); pintarGrupales();
    }); });
    $('#btnNuevaGrupal').addEventListener('click', abrirNuevaGrupal);
    $('#btnCrearGrupal').addEventListener('click', crearGrupalUI);
    $('#fGrupBuscar').addEventListener('input', function (e) { renderParticipantesGrupal(e.target.value); });
    $('#btnGrupEnviar').addEventListener('click', enviarTextoGrupal);
    $('#fGrupMsg').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); enviarTextoGrupal(); } });
    $('#btnGrupImagen').addEventListener('click', function () { $('#fileGrupImagen').click(); });
    $('#fileGrupImagen').addEventListener('change', function (e) { enviarImagenGrupal(e.target.files[0]); e.target.value = ''; });
    $('#btnGrupVoz').addEventListener('click', grabarVozGrupal);
    $('#fileGrupVoz').addEventListener('change', function (e) { enviarAudioGrupal(e.target.files[0]); e.target.value = ''; });
    $('#btnGrupRecCancel').addEventListener('click', cancelarGrabacion);
    $('#btnGrupRecSend').addEventListener('click', function () { detenerGrabacion(true); });
    $('#btnFinalizarGrupal').addEventListener('click', finalizarGrupalUI);
    $('#btnReabrirGrupal').addEventListener('click', reabrirGrupalUI);
    $all('[data-close="ovChatGrupal"]').forEach(function (b) { b.addEventListener('click', function () { cancelarGrabacion(); chatGrupAbierto = null; }); });

    // Cerrar con tecla Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var ab = $('.overlay.show');
        if (ab) { ab.classList.remove('show'); if (ab.id === 'ovConfirm' && confirmCb) { confirmCb(false); confirmCb = null; } }
      }
    });
  }

  /* ============================ ARRANQUE ============================ */
  // Aplica el logo y el nombre de la empresa al inicio de sesión, con los datos que el
  // servidor inyectó en window.__CFG__ (disponibles de inmediato, sin esperar al login).
  function aplicarBrandingLanding() {
    var cfg = (typeof window !== 'undefined' && window.__CFG__) ? window.__CFG__ : {};
    var logo = $('#landingLogo');
    if (logo && cfg.Logo_URL) { logo.style.backgroundImage = 'url("' + cfg.Logo_URL + '")'; logo.innerHTML = ''; }
    var nom = $('#landingNombre');
    if (nom && cfg.Nombre_Empresa) nom.textContent = cfg.Nombre_Empresa;
    var ht = document.querySelector('.hero-title');
    if (ht && cfg.Inicio_Titulo && ht.getAttribute('data-src') !== cfg.Inicio_Titulo) {
      ht.textContent = cfg.Inicio_Titulo;
      ht.setAttribute('data-src', cfg.Inicio_Titulo); // invalida el texto guardado por animarTitulo
    }
    var hs = document.querySelector('.hero-sub');
    if (hs && cfg.Inicio_Subtitulo) hs.textContent = cfg.Inicio_Subtitulo;
    if (cfg.Logo_URL || cfg.Nombre_Empresa) {
      var lb = $('#loginBrand'); if (lb) lb.style.display = 'flex';
      var llogo = $('#loginLogo');
      if (llogo && cfg.Logo_URL) { llogo.style.backgroundImage = 'url("' + cfg.Logo_URL + '")'; llogo.style.display = 'block'; }
      var lnom = $('#loginNombre');
      if (lnom && cfg.Nombre_Empresa) lnom.textContent = cfg.Nombre_Empresa;
    }
    // Fecha de vencimiento de la licencia, visible debajo del logo en el acceso.
    var lic = $('#loginLicencia');
    if (lic && cfg.Licencia_Vencimiento) {
      var bonita = fechaLicencia(cfg.Licencia_Vencimiento);
      lic.innerHTML = '<i class="fa-solid fa-calendar-check"></i> Vencimiento de licencia: ' + esc(bonita);
      lic.style.display = '';
    } else if (lic) {
      lic.style.display = 'none';
    }
  }

  // Ajusta la altura real visible (Android Chrome cambia el alto al mostrar/ocultar
  // la barra de direcciones o el teclado; 100vh no lo refleja y descuadra el layout).
  function fijarAlturaVisual() {
    // Se usa el alto realmente visible (el menor entre la ventana y el área visual).
    var h = window.innerHeight || document.documentElement.clientHeight;
    if (window.visualViewport && window.visualViewport.height) h = Math.min(h, window.visualViewport.height);
    document.documentElement.style.setProperty('--app-vh', (h * 0.01) + 'px');
  }

  /* ---------- Margen inferior en teléfonos (Android) ----------
   * La Web App de Apps Script corre dentro de iframes de Google: Chrome puede dejar la parte baja de la página
   * debajo de su barra inferior o de la barra de navegación del teléfono, y env(safe-area-inset-bottom) vale 0.
   * 1) Una franja invisible fija al fondo se observa con IntersectionObserver: el navegador informa qué parte
   *    queda realmente visible en la pantalla (aunque sea dentro de iframes). Lo tapado se guarda en --hid-b.
   * 2) Cada usuario puede sumar un margen extra en "Mi perfil → Pantalla en este dispositivo" (--extra-b). */
  var MARGEN_KEY = 'estudio.margenInf', SENTINELA_ALTO = 180, zonaOculta = 0;
  function aplicarMargenExtra(px) {
    px = Math.max(0, Math.min(160, parseInt(px, 10) || 0));
    document.documentElement.style.setProperty('--extra-b', px + 'px');
    return px;
  }
  function leerMargenExtra() { try { return parseInt(localStorage.getItem(MARGEN_KEY), 10) || 0; } catch (e) { return 0; } }
  function guardarMargenExtra(px) {
    px = aplicarMargenExtra(px);
    try { localStorage.setItem(MARGEN_KEY, String(px)); } catch (e) {}
    pintarAjustePantalla();
  }
  function pintarAjustePantalla() {
    var extra = leerMargenExtra();
    $all('input[name="margenInf"]').forEach(function (r) { r.checked = parseInt(r.value, 10) === extra; });
    var prev = $('#dispPrev'); if (!prev) return;
    var tactil = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    prev.innerHTML = tactil
      ? '<i class="fa-solid fa-ruler-vertical"></i> Espacio reservado al final de las ventanas: <b>' + Math.round(64 + zonaOculta + extra) + ' px</b>' +
        (zonaOculta ? ' <span class="muted">(incluye ' + Math.round(zonaOculta) + ' px que tapa el navegador)</span>' : '')
      : '<i class="fa-solid fa-display"></i> En computadoras no hace falta: el ajuste se aplica en teléfonos y tablets.';
  }
  function medirZonaOculta() {
    if (!window.IntersectionObserver) return;
    if (!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) return;
    var s = document.createElement('div');
    s.id = 'sentinelaInferior'; s.setAttribute('aria-hidden', 'true');
    s.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:' + SENTINELA_ALTO + 'px;opacity:0;pointer-events:none;z-index:-1';
    document.body.appendChild(s);
    var umbrales = []; for (var i = 0; i <= 60; i++) umbrales.push(i / 60);
    var io = new IntersectionObserver(function (entradas) {
      var e = entradas[entradas.length - 1];
      var visible = e.intersectionRect ? e.intersectionRect.height : 0;
      var total = e.boundingClientRect ? e.boundingClientRect.height : SENTINELA_ALTO;
      if (!visible || !total) return;                   // fuera de pantalla / pestaña oculta: no se toca
      var oculto = Math.max(0, Math.min(140, total - visible));
      if (Math.abs(oculto - zonaOculta) < 2) return;
      zonaOculta = oculto;
      document.documentElement.style.setProperty('--hid-b', Math.round(oculto) + 'px');
      pintarAjustePantalla();
    }, { threshold: umbrales });
    io.observe(s);
  }

  /* ---------- Ajustes táctiles (Android / móviles) ----------
   * - Con una ventana abierta, la página de fondo no se desplaza (html.modal-open).
   * - Al enfocar un campo dentro de una ventana, se centra en el área visible cuando aparece el teclado. */
  function prepararMovil() {
    var html = document.documentElement;
    function sincronizar() { try { html.classList.toggle('modal-open', !!html.querySelector('.overlay.show')); } catch (e) {} }
    if (window.MutationObserver) {
      var mo = new MutationObserver(sincronizar);
      $all('.overlay').forEach(function (o) { mo.observe(o, { attributes: true, attributeFilter: ['class'] }); });
    }
    var tactil = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (!tactil) return;
    document.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),textarea,select')) return;
      var cont = t.closest('.mbody,.chat-composer');
      if (!cont) return;
      setTimeout(function () { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {} }, 320);
    });
  }

  function boot() {
    fijarAlturaVisual();
    aplicarMargenExtra(leerMargenExtra());
    medirZonaOculta();
    prepararMovil();
    conectarEventos();
    relojTimecode();
    introLanding();

    // Oculta el loader
    setTimeout(function () { $('#loader').classList.add('hide'); }, 350);

    // ¿Hay token guardado de una sesión anterior? Intenta restaurarla.
    var saved = '';
    try { saved = sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}
    if (saved) {
      // Si este navegador tiene el último panel de la sesión, se muestra de inmediato mientras se valida.
      var previo = leerPanelLocal(saved);
      if (previo && previo.perfil) { SESSION = saved; PERFIL = previo.perfil; entrarAlPanel(previo.panel, true); }
      gr('sesionConPanel', saved).then(function (r) {
        if (r && r.ok) {
          SESSION = saved; PERFIL = r.perfil;
          if (previo && previo.perfil) { if (r.panel) { aplicarPanel(r.panel); ultimaSync = Date.now(); estadoSync('ok'); } }
          else entrarAlPanel(r.panel);
        } else {
          try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
          borrarPanelLocal();
          if (previo && previo.perfil) sesionExpirada();
        }
      }).catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Recalcula la altura visible ante cambios de orientación, teclado o barra de direcciones (Android).
  window.addEventListener('resize', fijarAlturaVisual);
  window.addEventListener('orientationchange', function () { setTimeout(fijarAlturaVisual, 250); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fijarAlturaVisual);
    window.visualViewport.addEventListener('scroll', fijarAlturaVisual);
  }
})();
