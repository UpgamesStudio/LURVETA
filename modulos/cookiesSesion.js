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
function nombre(req, tipo) { return (req.secure ? '__Host-' : '') + nombres[tipo]; }
function leer(req, tipo) {
    const clave = nombre(req, tipo) + '=';
    const partes = String(req.headers.cookie || '').split(';').map(x => x.trim()).filter(x => x.startsWith(clave));
    return partes.length === 1 ? partes[0].slice(clave.length) : undefined;
}
function escribir(req, res, tipo, valor, segundos, persistir = true) {
    if (!req.secure && !local(req)) throw new Error('Las cookies de sesión requieren HTTPS');
    if (!/^[A-Za-z0-9_.-]*$/.test(valor)) throw new Error('Valor de cookie inválido');
    const canonico = req.hostname === 'api.lurveta.com';
    const atributos = req.secure ? (canonico ? 'Secure; SameSite=Lax' : 'Secure; SameSite=None; Partitioned') : 'SameSite=Lax';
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
function registrarPrueba(app) {
    app.post('/auth/cookie-probe', (req, res) => {
        if (!solicita(req)) return res.status(400).json({ success: false });
        if (leer(req, 'probe') === '1') { borrar(req, res, 'probe'); return res.json({ success: true, disponible: true, versionWeb: 2 }); }
        escribir(req, res, 'probe', '1', 30);
        res.json({ success: true, disponible: false, versionWeb: 2 });
    });
}
function leerSocket(req) {
    // Solo la interfaz oficial (y el desarrollo local) puede usar una cookie en el handshake.
    const origin = req.headers.origin;
    const local = process.env.NODE_ENV !== 'production' && (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '') ||
        (!origin && req.headers['sec-fetch-site'] === 'same-origin' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')));
    if (!local && !['https://lurveta.com','https://www.lurveta.com'].includes(origin)) return undefined;
    const nombresValidos = local ? ['lurveta_web', '__Host-lurveta_web'] : ['__Host-lurveta_web'];
    const partes = String(req.headers.cookie || '').split(';').map(x => x.trim()).filter(x => nombresValidos.some(n => x.startsWith(n + '=')));
    return partes.length === 1 ? partes[0].slice(partes[0].indexOf('=') + 1) : undefined;
}
module.exports = { HEADER, solicita, leer, escribir, borrar, proteger, registrarPrueba, leerSocket };
