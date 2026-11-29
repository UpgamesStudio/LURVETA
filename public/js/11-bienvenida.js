// ── ACEPTACIÓN LEGAL · banner «Antes de continuar» ───────────────────────────
// La landing (/) presenta Lurveta; aquí solo se pide aceptar los Términos y la Privacidad.
//   · Invitado: la primera vez (y con cada versión nueva). Se recuerda en este navegador.
//   · Con cuenta: después de CADA inicio de sesión, aunque haya aceptado como invitado.
//     La constancia (cuenta, sesión, versión y fecha) queda en el servidor: /legal/aceptacion.
//   · Recargar, cambiar de pestaña o navegar en la misma sesión no lo vuelve a mostrar.
//   · Solo cuenta «Aceptar y continuar», habilitado al llegar al final del resumen.
//     Hacer scroll, navegar o tocar fuera no acepta nada. «No acepto» lleva a la landing
//     (y cierra la sesión si la hay).
(function ugAceptacionLegal() {
  // Súbela al publicar una versión nueva de los Términos o de la Privacidad (igual que modulos/versionLegal.js)
  const TERMINOS_VERSION = 'T8.4-P4.4';
  const [, VT, VP] = /^T([\d.]+)-P([\d.]+)$/.exec(TERMINOS_VERSION);
  const K_INV = 'ug_legal_inv', K_SES = 'ug_legal_ses';
  const LANDING = '/';
  const destino = (() => {
    const v = new URLSearchParams(location.search).get('legal_destino') || '';
    if (!/^\.\/((public\/[\w.-]+\.html)?(\?[\w=&%.~+-]*)?)$/.test(v) || /[?&](volver|login|registro|reset_token|verif|legal_destino)(=|&|$)/.test(v)) return null;
    const url = new URL(v, location.origin + '/');
    return url.origin === location.origin && url.pathname !== '/public/biblioteca.html' ? url.href : null;
  })();
  const continuar = () => { if (destino && sesion()) location.replace(destino); };
  window.ugAbrirBienvenida = () => { location.href = LANDING; };   // «Descubre Lurveta» (guía) abre la landing
  window.UG_LEGAL_ABIERTO = false;
  if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent || '')) return;

  const tpl = document.getElementById('ug-legal-tpl');
  if (!tpl) return;

  // Huella de la sesión: SHA-256 del token (la misma que guarda el servidor). Nunca se guarda el token.
  async function huella(token) {
    try {
      const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) {   // sin crypto.subtle (http): huella local FNV-1a, solo para no repetir el banner en este navegador
      let h = 0x811c9dc5; for (let i = 0; i < token.length; i++) { h ^= token.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return 'f' + h.toString(16) + token.length;
    }
  }
  const sesion = () => { const token = LS.get('token'), usuario = LS.get('user_admin'); return token && usuario ? { token, usuario } : null; };
  const marcaInvitado = () => LS.getJSON(K_INV)?.v === TERMINOS_VERSION;
  const marcaSesion = (s, h) => { const m = LS.getJSON(K_SES); return !!m && m.v === TERMINOS_VERSION && m.u === s.usuario && m.s === h; };
  // Incluye la lectura de la respuesta en el plazo; no dejar la interfaz ocupada indefinidamente.
  const api = async (s, opts = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const r = await fetch(`${API_URL}/legal/aceptacion`, { ...opts, cache: 'no-store', signal: controller.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}`, ...(opts.headers || {}) } });
      return { r, d: await r.json().catch(() => ({})) };
    } finally { clearTimeout(timer); }
  };

  async function decidir() {
    const s = sesion();
    if (!s) { if (!marcaInvitado()) mostrar(null, ''); return; }
    const h = await huella(s.token);
    if (marcaSesion(s, h)) { continuar(); return; }
    // Sin marca en este navegador (datos borrados, otra pestaña…): el servidor sabe si esta sesión ya aceptó
    try {
      const { r, d } = await api(s);
      if (r.ok && d.aceptada && d.version === TERMINOS_VERSION && sesion()?.token === s.token) { LS.setJSON(K_SES, { v: TERMINOS_VERSION, u: s.usuario, s: h, f: d.fecha }); continuar(); return; }
    } catch (_) {}
    if (sesion()?.token === s.token) mostrar(s, h);
  }

  function mostrar(s, h) {
    if (document.getElementById('ug-legal')) return;
    document.body.appendChild(tpl.content.cloneNode(true));
    const raiz = document.getElementById('ug-legal');
    const caja = raiz.querySelector('.ugl'), cuerpo = raiz.querySelector('.ugl-cuerpo');
    const barra = raiz.querySelector('.ugl-prog'), relleno = barra.querySelector('i');
    const estado = raiz.querySelector('.ugl-estado'), si = raiz.querySelector('.ugl-si'), no = raiz.querySelector('.ugl-no');
    raiz.querySelector('[data-ugl="vt"]').textContent = 'v' + VT;
    raiz.querySelector('[data-ugl="vp"]').textContent = 'v' + VP;
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previo = document.activeElement;
    let listo = false, ocupado = false, cerrado = false;

    // El resto de la página queda inactiva (sin tapar la pantalla): ni el teclado ni los toques la alcanzan
    const inertes = [...document.body.children].filter(el => el !== raiz && !el.inert && !/^(SCRIPT|TEMPLATE|STYLE|LINK)$/.test(el.tagName));
    inertes.forEach(el => { el.inert = true; });
    document.documentElement.classList.add('ugl-abierto');
    window.UG_LEGAL_ABIERTO = true;

    const avisar = (txt, tipo = '') => { estado.textContent = txt; estado.className = 'ugl-estado' + (tipo ? ' ' + tipo : ''); };
    avisar('Desliza hasta el final del resumen para aceptar.');
    function medir() {
      const max = cuerpo.scrollHeight - cuerpo.clientHeight;
      const pct = max <= 4 ? 1 : Math.min(1, Math.max(0, cuerpo.scrollTop / max));
      relleno.style.transform = `scaleX(${pct})`;
      barra.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
      // Todo visible sin desplazar (pantallas grandes) o llegó al final: se habilita y ya no se vuelve a bloquear
      if (!listo && (max <= 4 || max - cuerpo.scrollTop <= 6)) {
        listo = true;
        si.setAttribute('aria-disabled', 'false');
        cuerpo.classList.add('fin');
        avisar('Listo. Ya puedes aceptar.', 'listo');
      }
    }
    cuerpo.addEventListener('scroll', medir, { passive: true });
    const ro = 'ResizeObserver' in window ? new ResizeObserver(medir) : null;
    if (ro) { ro.observe(cuerpo); ro.observe(raiz.querySelector('.ugl-secs')); } else addEventListener('resize', medir);

    function cerrar(alTerminar) {
      if (cerrado) return; cerrado = true;
      ro?.disconnect(); removeEventListener('resize', medir); removeEventListener('storage', otraPestana); document.removeEventListener('keydown', teclado, true);
      inertes.forEach(el => { el.inert = false; });
      document.documentElement.classList.remove('ugl-abierto');
      window.UG_LEGAL_ABIERTO = false;
      raiz.classList.add('sale');
      setTimeout(() => { raiz.remove(); alTerminar && alTerminar(); }, reducido ? 0 : 280);
      try { if (previo && previo.focus && document.contains(previo)) previo.focus({ preventScroll: true }); } catch (_) {}
    }
    const llamar = () => { if (reducido) return; caja.classList.remove('llama'); void caja.offsetWidth; caja.classList.add('llama'); };

    async function aceptar() {
      if (ocupado) return;
      if (!listo) { llamar(); cuerpo.focus({ preventScroll: true }); cuerpo.scrollBy({ top: cuerpo.clientHeight * .8, behavior: reducido ? 'auto' : 'smooth' }); avisar('Primero lee el resumen hasta el final.'); return; }
      const fecha = new Date().toISOString();
      if (!s) {
        LS.setJSON(K_INV, { v: TERMINOS_VERSION, f: fecha });
      } else {
        if (sesion()?.token !== s.token) { location.reload(); return; }   // la sesión cambió en otra pestaña
        ocupado = true; si.setAttribute('aria-busy', 'true'); avisar('Registrando tu aceptación…');
        try {
          const { r, d } = await api(s, { method: 'POST', body: JSON.stringify({ version: TERMINOS_VERSION, acepto: true }) });
          if (!r.ok || !d.success) {
            ocupado = false; si.removeAttribute('aria-busy');
            if (d.code === 'VERSION_DESACTUALIZADA') { avisar('Los documentos se actualizaron. Recargando…', 'error'); setTimeout(() => location.reload(), 1200); return; }
            avisar(d.error || 'No pudimos registrar tu aceptación. Reintenta.', 'error'); return;
          }
          if (sesion()?.token !== s.token) { location.reload(); return; }
          LS.setJSON(K_SES, { v: TERMINOS_VERSION, u: s.usuario, s: h, f: d.fecha || fecha });
        } catch (_) {
          ocupado = false; si.removeAttribute('aria-busy');
          avisar('No se pudo conectar a tiempo. Vuelve a tocar «Aceptar y continuar».', 'error'); return;
        }
      }
      LS.set('upgames_terms_v', TERMINOS_VERSION);   // compatibilidad: la guía de inicio lo usa como «ya pasó la bienvenida»
      cerrar(() => { window.dispatchEvent(new CustomEvent('ug:legal-aceptado', { detail: { version: TERMINOS_VERSION, cuenta: !!s } })); if (s) continuar(); });
    }
    function rechazar() {
      if (ocupado) return;
      ocupado = true;   // se va de la biblioteca: el banner se queda hasta que cargue la landing
      if (s && typeof ugCerrarSesionLocal === 'function') ugCerrarSesionLocal();
      location.replace(LANDING);
    }
    si.addEventListener('click', aceptar);
    no.addEventListener('click', rechazar);
    raiz.querySelector('.ugl-velo').addEventListener('click', () => { llamar(); avisar(listo ? 'Elige «Aceptar y continuar» o «No acepto».' : 'Desliza hasta el final del resumen para aceptar.', listo ? 'listo' : ''); });

    // Teclado: el foco no sale del banner; Escape no cierra (cerrar no es aceptar)
    function teclado(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); llamar(); avisar('Para continuar elige «Aceptar y continuar» o «No acepto».'); return; }
      if (e.key !== 'Tab') return;
      const f = [...caja.querySelectorAll('a[href],button,[tabindex="0"]')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
    document.addEventListener('keydown', teclado, true);

    // Aceptó en otra pestaña con la misma sesión: este banner sobra
    function otraPestana(e) {
      if (e.key !== K_SES && e.key !== K_INV) return;
      if (s && sesion()?.token !== s.token) { location.reload(); return; }
      if (s ? marcaSesion(s, h) : marcaInvitado()) cerrar(() => { window.dispatchEvent(new CustomEvent('ug:legal-aceptado', { detail: { version: TERMINOS_VERSION, cuenta: !!s } })); if (s) continuar(); });
    }
    addEventListener('storage', otraPestana);

    requestAnimationFrame(() => {
      raiz.classList.add('on');
      medir();
      cuerpo.focus({ preventScroll: true });
    });
  }

  // Después de la pantalla de carga (se cierra sola en ~0,5 s), para no aparecer encima de ella
  const iniciar = () => {
    const t0 = Date.now();
    (function esperar() {
      const pl = document.getElementById('preloader');
      if (!pl || pl.classList.contains('hide') || Date.now() - t0 > 4000) setTimeout(() => decidir().catch(() => {}), 250);
      else setTimeout(esperar, 100);
    })();
  };
  if (window.UG_INTRO_ACTIVA) addEventListener('ug:intro-fin', iniciar, { once: true }); else iniciar();
})();
