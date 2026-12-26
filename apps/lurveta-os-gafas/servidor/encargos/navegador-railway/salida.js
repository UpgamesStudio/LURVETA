/**
 * salida.js — La única puerta del navegador hacia afuera: todo lo que carga una página (imágenes, guiones, marcos, WebSocket,
 * descargas, trabajadores de servicio) pasa por aquí, y aquí solo se sale a internet.
 *
 * El nombre lo resuelve esta puerta, no Chromium, y se conecta a la misma dirección que revisó: un nombre que cambia a mitad de
 * camino no la engaña. Cada conexión y cada desvío se revisan otra vez. Ante la duda, no.
 */
'use strict';
const http = require('node:http'), net = require('node:net'), dns = require('node:dns/promises');
const PUERTOS = new Set([80, 443]), ESPERA = 10_000;

const cerradas4 = new net.BlockList(), cerradas6 = new net.BlockList(), internet6 = new net.BlockList();
for (const [r, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) cerradas4.addSubnet(r, n, 'ipv4');
// En IPv6 al revés: solo lo que es internet (2000::/3), menos lo reservado y lo que lleva una IPv4 adentro
internet6.addSubnet('2000::', 3, 'ipv6');
for (const [r, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) cerradas6.addSubnet(r, n, 'ipv6');
/** ¿Esa dirección es de internet? */
const publica = ip => net.isIPv4(ip) ? !cerradas4.check(ip, 'ipv4') : net.isIPv6(ip) && !ip.includes('%') && internet6.check(ip, 'ipv6') && !cerradas6.check(ip, 'ipv6');

/** Las direcciones de ese nombre, todas de internet. Si una sola no lo es, no se va a ninguna. */
async function destino(host, puerto, resolver = dns.lookup) {
    const h = String(host || '').replace(/^\[|\]$/g, ''), p = Number(puerto);
    if (!h || !PUERTOS.has(p)) throw new Error('puerto');
    const l = net.isIP(h) ? [{ address: h, family: net.isIP(h) }] : await resolver(h, { all: true });
    if (!l.length || !l.every(x => publica(x.address))) throw new Error('interna');
    return l.sort((a, b) => a.family - b.family).slice(0, 4).map(x => ({ host: x.address, port: p, family: x.family }));
}
/** Abre la conexión a una dirección ya revisada, nunca al nombre. */
async function conectar(l) {
    let e; for (const d of l) try {
        return await new Promise((ok, no) => { const s = net.connect({ host: d.host, port: d.port, family: d.family }), t = setTimeout(() => s.destroy(new Error('tardó')), ESPERA); s.once('connect', () => { clearTimeout(t); s.off('error', no); ok(s); }); s.once('error', x => { clearTimeout(t); no(x); }); });
    } catch (x) { e = x; }
    throw e;
}

/** Arranca la puerta en 127.0.0.1. `alNegar(motivo)` recibe solo la causa, nunca la dirección ni la página. */
function abrir({ puerto = 0, resolver, alNegar = () => {} } = {}) {
    const vivas = new Set(), cuida = s => { vivas.add(s); s.on('error', () => s.destroy()); s.on('close', () => vivas.delete(s)); return s; };
    const niega = e => alNegar(/^(?:puerto|interna)$/.test(e.message) ? e.message : 'sin respuesta');
    const srv = http.createServer(async (q, r) => {   // http:// sin cifrar
        let u; try { u = new URL(q.url); if (u.protocol !== 'http:' || u.username || u.password) throw new Error('puerto'); } catch (_) { return r.writeHead(400).end(); }
        let s; try { s = cuida(await conectar(await destino(u.hostname, u.port || 80, resolver))); } catch (e) { niega(e); return r.writeHead(e.message === 'interna' || e.message === 'puerto' ? 403 : 502).end(); }
        if (r.destroyed) return s.destroy();
        const cab = { ...q.headers, host: u.host }; for (const k of Object.keys(cab)) if (/^(?:proxy-|connection$|keep-alive$|upgrade$)/i.test(k)) delete cab[k];
        const x = http.request({ createConnection: () => s, method: q.method, path: u.pathname + u.search, headers: { ...cab, connection: 'close' }, setHost: false }, y => { r.writeHead(y.statusCode, y.headers); y.pipe(r); y.on('error', () => r.destroy()); });
        x.on('error', () => r.headersSent ? r.destroy() : r.writeHead(502).end()); r.on('close', () => s.destroy()); q.on('error', () => x.destroy()); q.pipe(x);
    });
    srv.on('connect', async (q, c, resto) => {   // https:// y WebSocket
        cuida(c); const m = /^(\[[\da-f:.]+\]|[^:\s]+):(\d{1,5})$/i.exec(q.url); let s;
        try { if (!m) throw new Error('puerto'); s = cuida(await conectar(await destino(m[1], m[2], resolver))); } catch (e) { niega(e); return c.end(`HTTP/1.1 ${e.message === 'interna' || e.message === 'puerto' ? '403 Forbidden' : '502 Bad Gateway'}\r\nConnection: close\r\n\r\n`); }
        if (c.destroyed) return s.destroy();
        c.write('HTTP/1.1 200 OK\r\n\r\n'); if (resto.length) s.write(resto); s.pipe(c); c.pipe(s); s.on('close', () => c.destroy()); c.on('close', () => s.destroy());
    });
    srv.on('clientError', (_, s) => s.destroy()); srv.on('connection', cuida);
    return new Promise((ok, no) => { srv.once('error', no); srv.listen(puerto, '127.0.0.1', () => ok({ puerto: srv.address().port, cortar: () => { for (const s of vivas) s.destroy(); }, cerrar: () => { for (const s of vivas) s.destroy(); srv.close(); } })); });
}
module.exports = { abrir, publica, destino };
