/* Cliente de la API JSON de Apps Script.
   - POST con Content-Type text/plain: es una "petición simple" y el navegador no hace la consulta previa
     de CORS (OPTIONS), que Apps Script no responde. Apps Script redirige a googleusercontent.com y fetch
     sigue la redirección; la respuesta final permite cualquier origen.
   - Cuerpo: {accion:'api', fn, args} · Respuesta: {r: resultado} o {e: 'mensaje de error'}. */
(function () {
  var TIEMPO_MAX_MS = 120000;   // Apps Script corta una ejecución a los 6 min; la interfaz no espera más de 2

  function llamar(fn, args) {
    var url = window.API_URL;
    if (!url) return Promise.reject(new Error('Falta configurar la URL de la API (js/config.js).'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var reloj = ctrl ? setTimeout(function () { ctrl.abort(); }, TIEMPO_MAX_MS) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'api', fn: fn, args: args || [] }),
      redirect: 'follow',
      cache: 'no-store',
      credentials: 'omit',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error('El servidor respondió con un error (' + res.status + '). Inténtalo de nuevo.');
      return res.text();
    }).then(function (txt) {
      var j;
      try { j = JSON.parse(txt); }
      catch (e) { throw new Error('Respuesta no válida del servidor. Revisa que la implementación de Apps Script esté publicada para "Cualquier persona".'); }
      if (j && typeof j === 'object' && !Array.isArray(j)) {
        if (typeof j.e === 'string') throw new Error(j.e);
        if (Object.prototype.hasOwnProperty.call(j, 'r')) return j.r;
        if (j.ok === false && j.msg === 'Acción no válida.') throw new Error('La API todavía no está activa: publica una nueva versión de la implementación de Apps Script.');
      }
      return j;
    }, function (err) {
      if (err && err.name === 'AbortError') throw new Error('El servidor tardó demasiado en responder. Inténtalo de nuevo.');
      if (err instanceof TypeError) throw new Error('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
      throw err;
    }).then(function (r) { if (reloj) clearTimeout(reloj); return r; },
            function (e) { if (reloj) clearTimeout(reloj); throw e; });
  }

  window.API = { llamar: llamar };
})();
