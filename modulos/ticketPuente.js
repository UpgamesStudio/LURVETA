/**
 * Clave por visitante para topes y contadores (antes vivía junto al ticket de la página puente, ya retirada).
 */
'use strict';
const net = require('net');
// La red (IPv4 /24, IPv6 /48), no la IP exacta: en datos móviles y redes con NAT compartido la IP cambia entre conexiones.
function redIp(ip) {
    const v = String(ip || '').replace(/^::ffff:(?=\d+\.)/i, '');
    if (net.isIPv4(v)) return v.split('.').slice(0, 3).join('.');
    if (!net.isIPv6(v)) return v;
    const [a, b = ''] = v.split('::'), izq = a ? a.split(':') : [], der = b ? b.split(':') : [];
    const todo = v.includes('::') ? [...izq, ...Array(8 - izq.length - der.length).fill('0'), ...der] : izq;
    return todo.slice(0, 3).map(h => parseInt(h, 16).toString(16)).join(':');
}
// Shield D-08: IPv4: la IP exacta. IPv6: la red /48, porque una sola línea doméstica reparte millones de direcciones
// y cada una estrenaba su propio tope.
const claveIp = ip => net.isIPv6(String(ip || '')) && !/^::ffff:\d+\./i.test(ip) ? redIp(ip) + '::/48' : String(ip || '');

module.exports = { claveIp };
