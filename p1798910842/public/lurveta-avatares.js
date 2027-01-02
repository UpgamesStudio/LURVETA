/* Lurveta · fotos de perfil en toda la app.
 * Cualquier círculo con la inicial que lleve data-av="usuario" muestra la foto guardada de esa cuenta en cuanto se conoce.
 * Las fotos se piden juntas a /usuarios/tarjetas (40 por petición) y se recuerdan unos minutos.
 * La foto propia sale al instante de localStorage («user_avatar», se borra al cerrar sesión) y se refresca con el servidor.
 * La letra se queda debajo: es lo que se ve si la cuenta no tiene foto o si la imagen no carga.
 */
(function () {
  'use strict';
  if (window.LurvetaAvatar) return;
  const API = () => (typeof API_URL !== 'undefined' ? API_URL : (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com');
  const ls = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const yo = () => (ls('token') && ls('user_admin').toLowerCase()) || '';
  const fotoOk = u => typeof u === 'string' && /^https:\/\/[^\s"'<>`\\]+$/i.test(u) && u.length <= 600;
  const VIDA = 10 * 60 * 1000;
  const cache = new Map();   // usuario → { url, t }  (url '' = sin foto)
  const pendientes = new Set(), enVuelo = new Set();
  const lotes = [];   // cuentas pedidas en cada petición (diagnóstico y pruebas)
  const fallidas = new Set();   // fotos que no cargaron: no se vuelven a intentar en esta visita
  let temporizador = 0;

  const norm = u => String(u || '').trim().toLowerCase().replace(/^@/, '');
  // Cloudinary: miniatura cuadrada centrada en la cara, del tamaño del círculo
  function miniatura(url, px) {
    const t = `c_fill,g_face,w_${px},h_${px},q_auto,f_auto`;
    if (typeof window.cldOpt === 'function') { try { return window.cldOpt(url, t) || url; } catch (_) {} }
    return /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) && !/\/upload\/[a-z]_[^/]*,/.test(url) ? url.replace('/image/upload/', `/image/upload/${t}/`) : url;
  }
  function conocida(u) {
    const c = cache.get(u);
    if (c && Date.now() - c.t < VIDA) return c;
    if (u && u === yo() && fotoOk(ls('user_avatar'))) return { url: ls('user_avatar'), t: 0 };   // la propia, mientras llega la del servidor
    return null;
  }

  function pintar(el) {
    const u = norm(el.getAttribute('data-av'));
    if (!u) return;
    const c = conocida(u);
    if (!c || !c.t) pedir(u);
    const url = c && fotoOk(c.url) && !fallidas.has(c.url) ? c.url : '';
    let img = el.querySelector(':scope > img.lav-foto');
    if (!url) { if (img) img.remove(); return; }
    const px = Math.min(400, Math.max(48, Math.round((el.getBoundingClientRect().width || 48) * (window.devicePixelRatio || 1))));
    const src = miniatura(url, px);
    if (img && img.dataset.orig === url) return;
    if (!img) {
      img = document.createElement('img');
      img.className = 'lav-foto'; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.draggable = false;
      img.setAttribute('aria-hidden', 'true');
      img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;object-fit:cover;pointer-events:none';
      img.addEventListener('error', () => { fallidas.add(img.dataset.orig); el.classList.remove('lav-con-foto'); img.remove(); });   // si la imagen no carga queda la letra
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      if (!el.style.borderRadius && getComputedStyle(el).borderRadius === '0px') el.style.borderRadius = '50%';
      el.style.overflow = 'hidden';
      el.appendChild(img);
    }
    img.dataset.orig = url;
    img.src = src;
    el.classList.add('lav-con-foto');
  }

  function pedir(u) {
    if (!/^[a-z0-9_.-]{1,30}$/.test(u)) return;
    const c = cache.get(u);
    if ((c && Date.now() - c.t < VIDA) || enVuelo.has(u)) return;
    pendientes.add(u);
    clearTimeout(temporizador);
    temporizador = setTimeout(traer, 60);
  }
  async function traer() {
    const lote = [...pendientes].slice(0, 40);
    lote.forEach(u => pendientes.delete(u));
    if (!lote.length) return;
    lote.forEach(u => enVuelo.add(u));   // no repetir la petición mientras va
    lotes.push(lote);
    try {
      const r = await fetch(`${API()}/usuarios/tarjetas?u=${encodeURIComponent(lote.join(','))}`);
      const d = r.ok ? await r.json() : {};
      const t = (d && d.tarjetas) || {};
      for (const u of lote) {
        const url = t[u] && fotoOk(t[u].avatar) ? t[u].avatar : '';
        cache.set(u, { url, t: Date.now() });
        if (u === yo()) { try { url ? localStorage.setItem('user_avatar', url) : localStorage.removeItem('user_avatar'); } catch (_) {} }
      }
    } catch (_) { lote.forEach(u => cache.set(u, { url: (cache.get(u) || {}).url || (u === yo() && fotoOk(ls('user_avatar')) ? ls('user_avatar') : ''), t: Date.now() - VIDA + 30000 })); }   // sin red: reintento en 30 s
    lote.forEach(u => enVuelo.delete(u));
    repintar(lote);
    if (pendientes.size) traer();
  }
  function repintar(usuarios) {
    const set = usuarios ? new Set(usuarios) : null;
    document.querySelectorAll('[data-av]').forEach(el => { if (!set || set.has(norm(el.getAttribute('data-av')))) pintar(el); });
  }

  // Cualquier círculo nuevo con data-av se pinta solo (la app vuelve a dibujar las pantallas a menudo)
  function revisar(nodos) {
    for (const n of nodos) {
      if (n.nodeType !== 1) continue;
      if (n.hasAttribute('data-av')) pintar(n);
      if (n.firstElementChild) n.querySelectorAll('[data-av]').forEach(pintar);
    }
  }
  function arrancar() {
    repintar();
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'attributes') pintar(m.target); else revisar(m.addedNodes); } })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-av'] });
  }

  window.LurvetaAvatar = {
    // Tras subir o quitar la foto propia: se ve al instante en todos los círculos de la cuenta
    poner(usuario, url) {
      const u = norm(usuario); if (!u) return;
      const v = fotoOk(url) ? url : '';
      cache.set(u, { url: v, t: Date.now() });
      if (u === yo()) { try { v ? localStorage.setItem('user_avatar', v) : localStorage.removeItem('user_avatar'); } catch (_) {} }
      repintar([u]);
    },
    url(usuario) { const c = conocida(norm(usuario)); return c ? c.url : ''; },
    repintar,
    lotes: () => lotes.map(l => l.slice()),
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
