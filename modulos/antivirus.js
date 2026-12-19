/**
 * Cliente de ClamAV (clamd) por TCP, sin dependencias: protocolo INSTREAM (https://docs.clamav.net/manual/Usage/Scanning.html).
 *
 * Contrato con modulos/archivos.js:
 *   - `limpio`     clamd respondió «stream: OK». Significa «sin detecciones de ClamAV», nunca «seguro» ni «libre de malware».
 *   - `infectado`  clamd respondió «… FOUND» (incluye comprimidos cifrados con AlertEncrypted y lo que supera los
 *                  límites con AlertExceedsMax: la configuración del servicio los convierte en detección).
 *   - `error`      clamd respondió con un error de análisis («… ERROR», p. ej. tamaño máximo del stream): no se pudo analizar.
 *   - lanza        no se pudo hablar con clamd (red, tiempo, respuesta rota): fallo de infraestructura, se reintenta.
 */
'use strict';
const net = require('net');

const TROZO = 64 * 1024;   // clamd acepta trozos de hasta StreamMaxLength; 64 KiB es lo habitual

/** Configuración sin secretos. Activo solo con las tres variables: si falta algo, no se analiza (y no se publica nada). */
function config(env = process.env) {
    const host = String(env.CLAMAV_HOST || '').trim();
    const puerto = Number(env.CLAMAV_PORT || 3310);
    const valido = /^[a-z0-9.-]{1,253}$/i.test(host) && Number.isInteger(puerto) && puerto > 0 && puerto < 65536;
    const pedido = env.STORAGE_SCAN_ENABLED === '1', proveedor = String(env.STORAGE_SCAN_PROVIDER || '').trim().toLowerCase() || null;
    return {
        activo: pedido && proveedor === 'clamav' && valido, pedido, proveedor, host: valido ? host : null, puerto,
        // Tiempo máximo sin noticias de clamd (no del análisis entero: un archivo grande tarda)
        inactividadMs: Math.min(600e3, Math.max(5e3, Number(env.CLAMAV_TIMEOUT_MS) || 360e3)),
    };
}

/** Abre una conexión y devuelve la respuesta completa de clamd (hasta el \0 o el cierre). */
function conversar({ host, puerto, inactividadMs = 360e3 }, escribir) {
    return new Promise((ok, mal) => {
        const s = net.createConnection({ host, port: puerto });
        const trozos = []; let fin = false;
        const terminar = (e, v) => { if (fin) return; fin = true; s.destroy(); e ? mal(e) : ok(v); };
        s.setTimeout(inactividadMs, () => terminar(Object.assign(new Error('clamd no respondió a tiempo'), { code: 'CLAMAV_TIEMPO' })));
        s.on('error', e => terminar(Object.assign(new Error(`clamd: ${e.code || e.message}`), { code: 'CLAMAV_RED' })));
        s.on('data', d => { trozos.push(d); if (d.includes(0)) terminar(null, Buffer.concat(trozos).toString('utf8').replace(/\0[\s\S]*$/, '').trim()); });
        s.on('end', () => terminar(trozos.length ? null : Object.assign(new Error('clamd cerró sin responder'), { code: 'CLAMAV_RED' }), Buffer.concat(trozos).toString('utf8').replace(/\0[\s\S]*$/, '').trim()));
        s.on('connect', () => escribir(s).catch(e => terminar(e)));
    });
}

/** Interpreta la respuesta de INSTREAM. */
function leerRespuesta(r) {
    const m = /^(?:stream|\d+): (.+?) FOUND$/.exec(r);
    if (m) return { resultado: 'infectado', firma: m[1].slice(0, 120) };
    if (/^(?:stream|\d+): OK$/.test(r)) return { resultado: 'limpio' };
    if (/ERROR$/.test(r)) return { resultado: 'error', detalle: r.replace(/^(?:stream|\d+): /, '').slice(0, 160) };
    throw Object.assign(new Error('Respuesta de clamd desconocida'), { code: 'CLAMAV_RESPUESTA' });
}

/**
 * Analiza un stream legible (el objeto de cuarentena). Respeta la contrapresión del socket.
 * → { resultado: 'limpio' | 'infectado' | 'error', firma?, detalle?, bytes }
 */
async function escanear(flujo, opciones) {
    let bytes = 0;
    const r = await conversar(opciones, async s => {
        const enviar = b => new Promise((ok, mal) => { if (s.destroyed) return mal(Object.assign(new Error('clamd cerró la conexión'), { code: 'CLAMAV_RED' })); s.write(b) ? ok() : s.once('drain', ok); });
        await enviar(Buffer.from('zINSTREAM\0'));
        for await (const dato of flujo) {
            const buf = Buffer.isBuffer(dato) ? dato : Buffer.from(dato);
            for (let i = 0; i < buf.length; i += TROZO) {
                const t = buf.subarray(i, i + TROZO), largo = Buffer.alloc(4);
                largo.writeUInt32BE(t.length);
                await enviar(Buffer.concat([largo, t]));
                bytes += t.length;
            }
        }
        await enviar(Buffer.alloc(4));   // trozo de longitud 0 = fin del stream
    });
    return { ...leerRespuesta(r), bytes };
}

/** «ClamAV 1.4.1/27490/fecha»: motor y versión de las firmas, para registrar con qué se analizó. */
async function version(opciones) {
    const r = await conversar({ ...opciones, inactividadMs: 10e3 }, async s => { s.write('zVERSION\0'); });
    if (!/^ClamAV /.test(r)) throw Object.assign(new Error('Respuesta de clamd desconocida'), { code: 'CLAMAV_RESPUESTA' });
    return r.slice(0, 120);
}

/*
 * Autocomprobación de la configuración: la imagen estándar de ClamAV deja pasar como «OK» un ZIP con contraseña
 * (AlertEncrypted no) y lo que supera sus límites. Con la de infra/clamav, un ZIP cifrado es detección. Si el servicio
 * conectado no lo detecta, no tiene la configuración de Lurveta y no se publica nada (fallo de infraestructura, se reintenta).
 */
const ZIP_CIFRADO = Buffer.from('UEsDBAoACQAAACxbk114rdvREQAAAAUAAAAFABwAaC50eHRVVAkAA6RpJmukaSZrdXgLAAEEAAAAAAQAAAAA659L2JfljY5PjL1k5xMNgdhQSwcIeK3b0REAAAAFAAAAUEsBAh4DCgAJAAAALFuTXXit29ERAAAABQAAAAUAGAAAAAAAAQAAAKSBAAAAAGgudHh0VVQFAAOkaSZrdXgLAAEEAAAAAAQAAAAAUEsFBgAAAAABAAEASwAAAGAAAAAAAA==', 'base64');
let verificado = { hasta: 0, ok: false };
async function comprobar(opciones, ahora = Date.now()) {
    if (verificado.hasta > ahora) return verificado.ok;
    const r = await escanear(require('stream').Readable.from([ZIP_CIFRADO]), opciones);
    const ok = r.resultado === 'infectado';
    verificado = { ok, hasta: ahora + (ok ? 3600e3 : 60e3) };   // bien: 1 h; mal: se vuelve a mirar al minuto
    return ok;
}
/** Lanza CLAMAV_CONFIG si el ClamAV conectado no tiene la configuración de Lurveta. */
async function exigirConfiguracion(opciones) {
    if (!await comprobar(opciones)) throw Object.assign(new Error('ClamAV sin la configuración de Lurveta (deja pasar ZIP con contraseña): usa infra/clamav'), { code: 'CLAMAV_CONFIG' });
}

async function ping(opciones) {
    return (await conversar({ ...opciones, inactividadMs: 5e3 }, async s => { s.write('zPING\0'); })) === 'PONG';
}

module.exports = { config, escanear, version, ping, comprobar, exigirConfiguracion, leerRespuesta, TROZO, _reiniciar: () => { verificado = { hasta: 0, ok: false }; } };
