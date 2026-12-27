/**
 * guardia.js — Cuida el navegador donde no se puede poner un muro de red ni otro contenedor por encargo (Railway).
 *
 *  · Chromium solo existe mientras hay un encargo: nace cuando el trabajador se conecta y muere cuando se desconecta o se cae.
 *    Entre uno y otro se acaban todos sus procesos y se borra todo lo que pudo escribir. En reposo no hay navegador.
 *  · Chromium no tiene otra salida que salida.js, que solo deja ir a internet.
 *  · El control (9222) atiende solo a la red privada y solo a una conexión. Una nueva reemplaza a la anterior, con otro navegador.
 *  · Si la memoria se llena, se cierra el navegador, no el contenedor.
 *
 *   PUERTO=9222   PORT=(lo pone Railway: solo contesta /vida)   LIMITE_MB=1200   AL_TERMINAR=reabrir|salir
 */
'use strict';
const http = require('node:http'), net = require('node:net'), fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process');
const Salida = require('./salida');
const { PUERTO = '9222', PORT, LIMITE_MB = '1200', AL_TERMINAR = 'reabrir', CHROMIUM = '/usr/bin/chromium-headless-shell', TEMPORAL = '/tmp', BARRER = '', EXTRA = '' } = process.env;
const ADENTRO = 9221, PROCESOS = 400, LIMITE = Number(LIMITE_MB) || 1200, espera = ms => new Promise(r => setTimeout(r, ms));
const di = (...x) => console.log(new Date().toISOString().slice(0, 19), ...x);   // nunca una dirección ni lo que dice una página

const privadas = new net.BlockList(); for (const [r, n, t] of [['10.0.0.0', 8, 'ipv4'], ['172.16.0.0', 12, 'ipv4'], ['192.168.0.0', 16, 'ipv4'], ['127.0.0.0', 8, 'ipv4'], ['fc00::', 7, 'ipv6'], ['::1', 128, 'ipv6']]) privadas.addSubnet(r, n, t);
const deCasa = ip => { const x = String(ip || '').replace(/^::ffff:(?=\d+\.)/i, ''); return net.isIP(x) > 0 && privadas.check(x, net.isIPv4(x) ? 'ipv4' : 'ipv6'); };

let puerta, chrome = null, sesion = null, turno = Promise.resolve(), encierro = null, negadas = {}, saliendo = false;

// ── Sus procesos y sus archivos ──
const procesos = () => { const l = []; for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { l.push({ pid: +d, st: fs.readFileSync(`/proc/${d}/status`, 'utf8') }); } catch (_) { /* ya terminó */ } return l; };
const suyos = () => { const l = procesos().filter(p => p.pid !== process.pid && !/^State:\s+Z/m.test(p.st)); if (BARRER) return l.filter(p => p.pid !== 1); const hijos = new Set([chrome?.pid]); for (let n = -1; n !== hijos.size;) { n = hijos.size; for (const p of l) if (hijos.has(+/^PPid:\s+(\d+)/m.exec(p.st)?.[1])) hijos.add(p.pid); } return l.filter(p => hijos.has(p.pid)); };
const megas = l => l.reduce((a, p) => a + ['RssAnon', 'RssShmem'].reduce((b, k) => b + +(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(p.st)?.[1] || 0), 0), 0) / 1024;
/** En el contenedor no hay nada más que esto: lo que no sea la guardia es del navegador, y se va. */
async function acabar() {
    for (let k = 0; k < 40; k++) { const l = suyos(); if (!l.length) break; for (const p of l) try { process.kill(p.pid, 'SIGKILL'); } catch (_) { /* ya */ } await espera(50); }
    chrome = null; puerta.cortar();
    // Fuera del contenedor (pruebas) solo se toca lo propio: ahí la carpeta temporal es de todos
    const restos = BARRER ? [TEMPORAL, '/var/tmp', '/dev/shm'].flatMap(d => fs.existsSync(d) ? fs.readdirSync(d).map(f => path.join(d, f)) : []) : ['casa', 'perfil'].map(f => path.join(TEMPORAL, f));
    for (const f of restos) try { fs.rmSync(f, { recursive: true, force: true }); } catch (_) { di('no pude borrar algo del encargo anterior'); process.exit(1); }   // mejor empezar de cero que seguir con restos
}

// ── Nacer ──
const puedeEncerrar = () => spawnSync('unshare', ['--user', '--pid', '--net', '--fork', 'true'], { timeout: 5000 }).status === 0;
async function contesta(ms) { for (const t = Date.now(); Date.now() - t < ms && chrome; await espera(100)) try { const r = await fetch(`http://127.0.0.1:${ADENTRO}/json/version`, { signal: AbortSignal.timeout(2000) }); if (r.ok) return await r.json(); } catch (_) { /* arrancando */ } return null; }
function lanza() {
    const casa = path.join(TEMPORAL, 'casa'); fs.mkdirSync(casa, { recursive: true, mode: 0o700 });
    const h = chrome = spawn(CHROMIUM, ['--headless', ...(encierro ? [] : ['--no-sandbox']), '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-extensions', '--disable-sync', '--mute-audio', '--lang=es-CO',
        '--disable-background-networking', '--disable-component-update', '--disable-breakpad', '--deny-permission-prompts', '--disk-cache-size=52428800', '--js-flags=--max-old-space-size=512',
        // Una sola salida: también para 127.0.0.1, y sin preguntar nombres por su cuenta
        `--proxy-server=http://127.0.0.1:${puerta.puerto}`, '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--webrtc-ip-handling-policy=disable_non_proxied_udp',
        `--user-data-dir=${path.join(TEMPORAL, 'perfil')}`, '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${ADENTRO}`, ...EXTRA.split(' ').filter(Boolean), 'about:blank'],
    { stdio: 'ignore', env: { PATH: process.env.PATH, HOME: casa, TMPDIR: TEMPORAL, LANG: 'C.UTF-8' } });
    h.on('error', () => { if (chrome === h) chrome = null; }); h.on('exit', () => { if (chrome === h) { chrome = null; sesion?.fin('se cerró'); } });
}
/** Un navegador recién nacido. Lo que hubiera antes desaparece primero. */
async function nuevo() {
    sesion?.fin('llegó otra conexión'); await acabar(); encierro ??= puedeEncerrar(); lanza(); let v = await contesta(encierro ? 15_000 : 40_000);
    if (!v && encierro) { encierro = false; di('con el encierro propio Chromium no arrancó; sigo sin él'); await acabar(); lanza(); v = await contesta(40_000); }
    if (!v) { await acabar(); throw new Error('Chromium no arrancó'); }
    return v;
}
const enFila = f => { const r = turno.then(f); turno = r.catch(() => {}); return r; };   // nacer y morir, de a uno

// ── La puerta de control ──
/** Cierra la conexión con un motivo que el trabajador entiende («memoria»). */
const cierre = m => { const t = Buffer.from(m); return Buffer.concat([Buffer.from([0x88, t.length + 2, 0x0f, 0xa0]), t]); };
function abreSesion(c, resto, q) {
    const s = net.connect(ADENTRO, '127.0.0.1'), t0 = Date.now(); let lleno = 0, pico = 0, acabada = false;
    const ojo = setInterval(() => { const l = suyos(), m = megas(l); pico = Math.max(pico, m); if (m > LIMITE || l.length > PROCESOS) { if (++lleno >= 2 || m > LIMITE * 1.15) { di(`memoria llena: ${Math.round(m)} MB en ${l.length} procesos; cierro el navegador`); yo.fin('memoria'); } } else lleno = 0; }, 250);
    const yo = sesion = { fin(motivo) {
        if (acabada) return; acabada = true; clearInterval(ojo); if (sesion === yo) sesion = null; s.destroy(); if (!c.destroyed) { try { c.end(cierre(motivo === 'memoria' ? 'memoria' : 'cerrado')); } catch (_) { /* ya */ } setTimeout(() => c.destroy(), 500); }
        const n = Object.entries(negadas).map(([k, v]) => `${v} ${k}`).join(', '); negadas = {}; di(`navegador cerrado (${motivo}) tras ${Math.round((Date.now() - t0) / 1000)} s, pico ${Math.round(pico)} MB${n ? `; salidas negadas: ${n}` : ''}`);
        if (motivo !== 'llegó otra conexión') enFila(async () => { if (sesion) return; await acabar(); if (AL_TERMINAR === 'salir' && !saliendo) { di('salgo para que el contenedor empiece de cero'); process.exit(0); } });
    } };
    s.on('connect', () => { s.write(`GET ${q.url} HTTP/1.1\r\nHost: 127.0.0.1:${ADENTRO}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${q.headers['sec-websocket-key']}\r\n\r\n`); if (resto.length) s.write(resto); s.pipe(c, { end: false }); c.pipe(s); });
    c.setKeepAlive(true, 15_000); c.setNoDelay(true); for (const x of [s, c]) { x.on('error', () => {}); x.on('close', () => yo.fin(x === c ? 'terminó' : 'se cerró')); }
}
let citado = null;
const control = http.createServer(async (q, r) => {
    const j = (n, o) => r.writeHead(n, { 'Content-Type': 'application/json' }).end(JSON.stringify(o));
    if (q.url === '/vida') return j(saliendo ? 503 : 200, { bien: !saliendo });
    if (q.method !== 'GET' || q.url !== '/json/version') return j(404, {});
    try {
        const v = await enFila(nuevo), ruta = new URL(v.webSocketDebuggerUrl).pathname; citado = { ruta, hasta: Date.now() + 30_000 };
        setTimeout(() => { if (citado?.ruta === ruta) { citado = null; enFila(async () => { if (!sesion) await acabar(); }); } }, 30_000).unref();   // pidió un navegador y no vino
        j(200, { 'User-Agent': v['User-Agent'], webSocketDebuggerUrl: `ws://navegador${ruta}` });
    } catch (e) { di(e.message); j(503, {}); }
});
control.on('connection', s => { if (!deCasa(s.remoteAddress)) { di('no atiendo una conexión de fuera de la red privada'); s.destroy(); } });
control.on('upgrade', (q, c, resto) => { c.on('error', () => {}); if (!citado || q.url !== citado.ruta || !/^[\w+/=]{16,40}$/.test(q.headers['sec-websocket-key'] || '')) return c.destroy(); citado = null; abreSesion(c, resto, q); });
control.on('clientError', (_, s) => s.destroy());

(async () => {
    puerta = await Salida.abrir({ alNegar: m => { negadas[m] = (negadas[m] || 0) + 1; } }); await acabar();
    control.listen(+PUERTO, () => { encierro = puedeEncerrar(); di(`navegador listo en ${control.address().address}:${PUERTO} · encierro propio de Chromium: ${encierro ? 'sí' : 'no, este sitio no lo permite'} · límite ${LIMITE} MB · al terminar: ${AL_TERMINAR}`); });
    if (PORT && PORT !== PUERTO) http.createServer((q, r) => r.writeHead(q.url === '/vida' && !saliendo ? 200 : 404).end()).listen(+PORT);
})();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { saliendo = true; di('me apagan'); sesion?.fin('me apagan'); enFila(acabar).finally(() => process.exit(0)); });
