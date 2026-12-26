'use strict';

// Transporte de sesión opt-in. La cabecera no es un secreto: exige una petición
// deliberada desde el frontend autorizado y evita formularios CSRF. La credencial
// vive exclusivamente en una cookie HttpOnly de host, nunca en JSON.
const HEADER = 'x-lurveta-session';
const nombres = { admin: 'lurveta_admin', web: 'lurveta_web', probe: 'lurveta_probe' };
const solicita = req => req?.get?.(HEADER) === 'cookie';
const local = req => process.env.NODE_ENV !== 'production' && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(req.hostname || '');
function permitido(req, origenes = []) {
    const origin = req.get('origin');
    if (origin) return origenes.includes(origin);
    // Las peticiones fetch del mismo origen pueden omitir Origin en GET.
    return req.get('sec-fetch-site') === 'same-origin';
}
/**
 * Orígenes que pueden usar la sesión por cookie: solo la web, por https. En producción quedan fuera los de las apps
 * (https://localhost): usan Bearer, y ese origen lo puede servir cualquier programa instalado en el equipo de la persona.
 */
function origenesWeb(origenes, produccion = process.env.NODE_ENV === 'production') {
    return (origenes || []).filter(o => {
        const esLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(o);
        return esLocal ? !produccion : /^https:\/\//i.test(o);
    });
}
function nombre(req, tipo) { return (req.secure ? '__Host-' : '') + nombres[tipo]; }
function leer(req, tipo) {
    const clave = nombre(req, tipo) + '=';
    const partes = String(req.headers.cookie || '').split(';').map(x => x.trim()).filter(x => x.startsWith(clave));
    return partes.length === 1 ? partes[0].slice(clave.length) : undefined;
}
function escribir(req, res, tipo, valor, segundos, persistir = true) {
    if (!req.secure && !local(req)) throw new Error('Las cookies de sesión requieren HTTPS');
    if (!/^[A-Za-z0-9_.-]*$/.test(valor)) throw new Error('Valor de cookie inválido');
    const atributos = req.secure ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax';
    res.append('Set-Cookie', nombre(req, tipo) + '=' + valor + '; Path=/; HttpOnly; ' + atributos + (persistir ? '; Max-Age=' + Math.max(0, Math.floor(segundos)) : ''));
    res.set('Cache-Control', 'private, no-store');
}
function borrar(req, res, tipo) { escribir(req, res, tipo, '', 0); }
function proteger(origenes) {
    return (req, res, next) => {
        if (!solicita(req)) return next();
        if ((!req.secure && !local(req)) || !permitido(req, origenes))
            return res.status(403).json({ success: false, code: 'COOKIE_ORIGEN', error: 'Origen no autorizado para sesión web' });
        res.set('Cache-Control', 'private, no-store');
        next();
    };
}
// Shield H01: la sesión web va en la cookie HttpOnly por defecto; el servidor lo anuncia (versionWeb 2) y el
// cliente solo la usa si el navegador guarda la cookie. Reversión: SHIELD_SESION_WEB=bearer → los inicios de sesión
// nuevos vuelven a Bearer; las sesiones de cookie abiertas siguen hasta caducar (24 h).
const webActiva = () => process.env.SHIELD_SESION_WEB !== 'bearer';
function registrarPrueba(app) {
    app.post('/auth/cookie-probe', (req, res) => {
        if (!solicita(req)) return res.status(400).json({ success: false });
        const version = webActiva() ? { versionWeb: 2 } : {};
        if (leer(req, 'probe') === '1') { borrar(req, res, 'probe'); return res.json({ success: true, disponible: true, ...version }); }
        escribir(req, res, 'probe', '1', 30);
        res.json({ success: true, disponible: false, ...version });
    });
}
/** Cookie de sesión web en el handshake de Socket.IO: solo desde un origen permitido (no hay CORS en WebSocket). */
function leerSocket(req, origenes = []) {
    const origin = req.headers.origin;
    if (!origin || !origenes.includes(origin)) return undefined;
    const validos = process.env.NODE_ENV === 'production' ? ['__Host-' + nombres.web] : [nombres.web, '__Host-' + nombres.web];
    const partes = String(req.headers.cookie || '').split(';').map(x => x.trim()).filter(x => validos.some(n => x.startsWith(n + '=')));
    return partes.length === 1 ? partes[0].slice(partes[0].indexOf('=') + 1) : undefined;
}
module.exports = { HEADER, solicita, leer, escribir, borrar, origenesWeb, proteger, registrarPrueba, leerSocket, webActiva };
