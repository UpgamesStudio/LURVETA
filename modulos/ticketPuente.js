/**
 * Ticket de la página puente: la espera y los anuncios ya no dependen solo del navegador.
 *
 * Al abrirse, puente.html pide POST /economia/ticket → el servidor firma (HMAC) el id de la
 * publicación, la hora y la red de la IP (/24 o /48). Al pedir el enlace (POST /economia/validar-descarga) hay que
 * devolver ese ticket y haber esperado al menos ESPERA_MS. Un script que llame directo a
 * validar-descarga ya no se lleva el enlace ni cuenta descargas.
 *
 * Transición: hasta OBLIGATORIO_DESDE (o PUENTE_TICKET_OBLIGATORIO=1) una petición SIN ticket
 * recibe el enlace pero NO cuenta la descarga, para no romper puentes viejos en caché.
 */
'use strict';
const crypto = require('crypto');

const ESPERA_MS = 25e3;          // la página muestra 30 s; 5 s de margen por la red
const VIGENCIA_MS = 30 * 60e3;   // un ticket sirve 30 min
const OBLIGATORIO_DESDE = Date.parse('2026-11-14T00:00:00Z');

const net = require('net');
// La red (IPv4 /24, IPv6 /48), no la IP exacta: en datos móviles y redes con NAT compartido la IP cambia
// entre una conexión y otra, y el puente se quedaba renovando el ticket sin fin.
function redIp(ip) {
    const v = String(ip || '').replace(/^::ffff:(?=\d+\.)/i, '');
    if (net.isIPv4(v)) return v.split('.').slice(0, 3).join('.');
    if (!net.isIPv6(v)) return v;
    const [a, b = ''] = v.split('::'), izq = a ? a.split(':') : [], der = b ? b.split(':') : [];
    const todo = v.includes('::') ? [...izq, ...Array(8 - izq.length - der.length).fill('0'), ...der] : izq;
    return todo.slice(0, 3).map(h => parseInt(h, 16).toString(16)).join(':');
}
// Shield D-08: clave para topes y contadores por visitante. IPv4: la IP exacta (como siempre). IPv6: la red /48, porque
// una sola línea doméstica reparte millones de direcciones y cada una estrenaba su propio tope de anuncios pagados.
const claveIp = ip => net.isIPv6(String(ip || '')) && !/^::ffff:\d+\./i.test(ip) ? redIp(ip) + '::/48' : String(ip || '');
const huellaIp = ip => crypto.createHash('sha256').update(redIp(ip)).digest('base64url').slice(0, 10);
// `via` (id de la entrada de blog desde la que llegó la persona) va dentro de la firma: no se puede cambiar
// ni añadir después de emitido el ticket. Sin `via` la firma es idéntica a la de siempre (tickets ya emitidos siguen valiendo).
const firma = (secreto, id, t, ip, via = '') => crypto.createHmac('sha256', secreto).update(`${id}|${t}|${huellaIp(ip)}${via ? `|via:${via}` : ''}`).digest('base64url').slice(0, 32);

function emitir(secreto, juegoId, ip, ahora = Date.now(), via = '') {
    return { ticket: `${ahora.toString(36)}.${firma(secreto, String(juegoId), ahora, ip, via)}`, esperaMs: ESPERA_MS };
}

/** → { ok:true } | { ok:false, motivo:'falta'|'invalido'|'vencido'|'pronto', esperaRestante?: s } */
function verificar(secreto, ticket, juegoId, ip, ahora = Date.now(), via = '') {
    if (!ticket || typeof ticket !== 'string') return { ok: false, motivo: 'falta' };
    const [t36, f] = ticket.split('.');
    const t = parseInt(t36, 36);
    if (!Number.isFinite(t) || !f) return { ok: false, motivo: 'invalido' };
    const esperada = firma(secreto, String(juegoId), t, ip, via);
    if (f.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperada))) return { ok: false, motivo: 'invalido' };
    if (t > ahora + 5e3 || ahora - t > VIGENCIA_MS) return { ok: false, motivo: 'vencido' };
    if (ahora - t < ESPERA_MS) return { ok: false, motivo: 'pronto', esperaRestante: Math.ceil((ESPERA_MS - (ahora - t)) / 1000) };
    return { ok: true };
}

const obligatorio = (ahora = Date.now()) => process.env.PUENTE_TICKET_OBLIGATORIO === '1' || ahora >= OBLIGATORIO_DESDE;

module.exports = { emitir, verificar, obligatorio, claveIp, ESPERA_MS };
