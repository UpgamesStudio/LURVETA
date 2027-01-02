/* ═══════════════════════════════════════════════════════════════
   Lurveta · Volver al lugar de origen (Chats y Videos)
   ───────────────────────────────────────────────────────────────
   Recuerda desde qué página interna se llegó (Biblioteca, un perfil,
   Live…) y vuelve a ella con el historial del navegador, sin crear
   entradas nuevas: así se conservan la pestaña, el scroll y los filtros,
   y el botón «atrás» de Android hace lo mismo que el de la interfaz.
   Sin un origen interno válido se usa la biblioteca como respaldo.
   La landing (/) y el login nunca son origen: solo son pasos intermedios.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const RESPALDO = '/public/biblioteca.html';
  const K_ULTIMA = 'lv_ultima_pagina';
  const aqui = location.pathname;
  const leer = k => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const guardar = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const interna = u => { try { const x = new URL(u, location.href); return x.origin === location.origin ? x : null; } catch (_) { return null; } };
  const esLanding = x => x.pathname === '/' || x.pathname === '/index.html';
  const valida = x => !!x && !esLanding(x) && !/\/login\.html$/.test(x.pathname) && x.pathname !== aqui;
  const tipoNav = (() => { try { return performance.getEntriesByType('navigation')[0]?.type || 'navigate'; } catch (_) { return 'navigate'; } })();

  // Origen de esta página: se calcula al llegar y se conserva al recargar o volver con «adelante»
  const clave = 'lv_origen:' + aqui;
  let origen = null;
  if (tipoNav === 'navigate') {
    let c = interna(document.referrer);
    // Las fichas pasan por la landing (/?id=…), que redirige sin dejar entrada: el origen es la página anterior a ella
    if (c && esLanding(c) && c.search) {
      const u = leer(K_ULTIMA);
      c = u && Date.now() - u.t < 120000 ? interna(u.url) : null;
    }
    origen = valida(c) ? c.href : null;
    guardar(clave, origen);
  } else {
    origen = leer(clave);
  }

  // Esta página puede ser el origen de la siguiente
  addEventListener('pagehide', () => guardar(K_ULTIMA, { url: location.href, t: Date.now() }));

  /** Vuelve al origen. `pasos`: entradas que esta página añadió al historial (pushState). */
  function volver({ pasos = 0, respaldo = RESPALDO } = {}) {
    if (origen && history.length > 1) {
      let salio = false;
      const fuera = () => { salio = true; };
      ['pagehide', 'beforeunload'].forEach(ev => addEventListener(ev, fuera, { once: true }));
      history.go(-(pasos + 1));
      // Si la entrada anterior ya no existe, se navega al origen sin duplicar el historial
      const t = setTimeout(() => { if (!salio && document.visibilityState === 'visible') location.replace(origen); }, 2500);
      addEventListener('pagehide', () => clearTimeout(t), { once: true });
      return;
    }
    location.replace(respaldo);
  }

  window.LurvetaRetorno = { origen: () => origen, tieneOrigen: () => !!origen, volver, RESPALDO };
})();
