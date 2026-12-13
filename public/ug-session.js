/* Lurveta Shield (H01): sesión web en cookie HttpOnly. Ningún token de sesión al alcance de JavaScript.
 *
 * Se activa solo si el servidor lo anuncia (SHIELD_SESION_WEB=cookie → /auth/cookie-probe responde
 * versionWeb 2) y el navegador acepta la cookie. Entonces localStorage.token guarda un marcador NO
 * autenticante «cookie:<id>» (id = jti de la sesión): el código existente sigue enviando
 * «Authorization: Bearer <marcador>» y este interceptor lo cambia por la cookie (credentials: include)
 * más las cabeceras x-lurveta-session / x-lurveta-session-id, solo hacia la API de Lurveta.
 * Sin marcador no cambia nada: Bearer como siempre (navegadores sin cookies, apps nativas, bandera apagada).
 * Basado en el cliente del PR #51, sin el cambio de dominio de la API (pendiente de infraestructura).
 */
(() => {
  'use strict';
  if (window.UG_SESION) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const APIS = ['https://api.lurveta.com'];   // único dominio de la API: la sesión no se envía a ningún otro
  const original = window.fetch.bind(window);
  const marcador = v => (/^cookie:([a-f0-9]{32})$/.exec(String(v || '')) || [])[1] || '';
  const destino = input => { try { return new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); } catch (_) { return null; } };
  const autorizada = u => !!u && (APIS.includes(u.origin) || (local && u.origin === location.origin));
  const FIN = ['NO_TOKEN', 'SESSION_REVOKED', 'TOKEN_EXPIRED', 'TOKEN_INVALID'];

  window.fetch = async (input, init = {}) => {
    const h = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    const id = marcador((h.get('Authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!id) return original(input, init);
    const u = destino(input);
    if (!autorizada(u)) throw new TypeError('Lurveta: origen no autorizado para la sesión');
    h.delete('Authorization');
    h.set('x-lurveta-session', 'cookie'); h.set('x-lurveta-session-id', id);
    const r = await original(input, { ...init, headers: h, credentials: 'include', cache: 'no-store' });
    if (r.status === 401) {
      const d = await r.clone().json().catch(() => ({}));
      // La cookie caducó o se revocó: se quita el marcador para que la página muestre la sesión cerrada
      if (FIN.includes(d.code)) { try { if (localStorage.getItem('token') === 'cookie:' + id) { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); } } catch (_) {} }
    }
    return r;
  };

  /** ¿El servidor ofrece la sesión por cookie y este navegador la guarda? (dos llamadas: escribe y relee) */
  async function probar(url) {
    const u = destino(url);
    if (!autorizada(u)) return false;
    try {
      const op = { method: 'POST', headers: { 'x-lurveta-session': 'cookie' }, credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(5000) };
      const a = await original(u.origin + '/auth/cookie-probe', op);
      const da = a.ok ? await a.json() : {};
      if (da.versionWeb !== 2) return false;
      const b = await original(u.origin + '/auth/cookie-probe', op);
      const d = b.ok ? await b.json() : {};
      return d.disponible === true && d.versionWeb === 2;
    } catch (_) { return false; }
  }

  window.UG_SESION = Object.freeze({
    marcador, probar,
    /** Opciones de /auth/login cuando probar() fue verdadero. */
    login: () => ({ credentials: 'include', cache: 'no-store', headers: { 'x-lurveta-session': 'cookie' } }),
    /** Opciones de Socket.IO para un token o marcador. */
    socket: t => marcador(t) ? { withCredentials: true, auth: { sesion: marcador(t) } } : { auth: { token: t } },
    /** Cierra la sesión de cookie en el servidor (revoca el id). true si no había nada que cerrar. */
    async cerrar(api, t) {
      if (!marcador(t)) return true;
      try { const r = await window.fetch(api + '/auth/cookie-logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }); return r.ok || r.status === 401; }
      catch (_) { return false; }
    },
  });
})();
