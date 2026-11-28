/* Lurveta: origen API canónico y transporte de sesión web. Sin credenciales en JS. */
(() => {
  'use strict';
  const anterior = 'https://upgames-production.up.railway.app', canonica = 'https://api.lurveta.com';
  const oficial = ['https://lurveta.com', 'https://www.lurveta.com'].includes(location.origin);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const config = window.UG_CONFIG || {};
  const api = oficial ? canonica : config.API_URL || anterior;
  window.UG_CONFIG = { ...config, API_URL: api };
  const original = window.fetch.bind(window);
  const marcador = v => /^cookie:([a-f0-9]{32})$/.exec(String(v || ''))?.[1] || '';
  function destino(input) {
    try { return new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); } catch (_) { return null; }
  }
  function autorizada(u) {
    return u && (u.origin === canonica || (local && u.origin === location.origin));
  }
  window.fetch = async (input, init = {}) => {
    let u = destino(input);
    if (!u) return original(input, init);
    if (oficial && u.origin === anterior) {
      const nuevo = new URL(canonica); nuevo.pathname = u.pathname; nuevo.search = u.search; u = nuevo;
      input = input instanceof Request ? new Request(u.href, input) : u.href;
    }
    const h = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    const auth = h.get('Authorization') || '';
    const id = marcador(auth.replace(/^Bearer /i, ''));
    if (id) {
      if (!autorizada(u)) throw new Error('Origen de sesión no autorizado');
      h.delete('Authorization');
      h.set('x-lurveta-session', 'cookie'); h.set('x-lurveta-session-id', id);
      const respuesta = await original(input, { ...init, headers: h, credentials: 'include', cache: 'no-store', redirect: 'error' });
      if (respuesta.status === 401) { const d = await respuesta.clone().json().catch(() => ({})); if (['NO_TOKEN','SESSION_REVOKED','TOKEN_EXPIRED','TOKEN_INVALID'].includes(d.code)) { try { if (localStorage.getItem('token') === 'cookie:' + id) { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); } } catch (_) {} } }
      return respuesta;
    }
    return original(input, init);
  };
  async function probar(url) {
    const u = destino(url);
    if (!autorizada(u)) return false;
    try {
      const op = { method: 'POST', headers: { 'x-lurveta-session': 'cookie' }, credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) };
      const a = await original(u.origin + '/auth/cookie-probe', op);
      if (!a.ok) return false;
      const b = await original(u.origin + '/auth/cookie-probe', op);
      const d = b.ok ? await b.json() : {}; return d.disponible === true && d.versionWeb === 2;
    } catch (_) { return false; }
  }
  window.UG_SESION = Object.freeze({ marcador, probar, opciones: id => ({ credentials: 'include', cache: 'no-store', redirect: 'error', headers: { 'x-lurveta-session': 'cookie', ...(id ? { 'x-lurveta-session-id': id } : {}) } }) });
})();
