/**
 * Autoprueba del alojamiento de archivos EN PRODUCCIÓN (R2 + ClamAV), de punta a punta y sin tocar datos de nadie.
 *
 * Lurveta solo acepta archivos alojados: si la subida falla, nadie puede publicar. Esta prueba recorre el mismo camino
 * que un archivo real, con un archivo propio de unos KB que se borra al terminar:
 *   1. abre una subida multiparte en CUARENTENA y pide la URL firmada de la parte (lo que recibe el navegador);
 *   2. comprueba el CORS de esa URL como lo haría el navegador desde APP_URL (preflight PUT);
 *   3. sube la parte con esa URL (PUT, igual que el navegador), cuenta lo recibido y cierra la subida;
 *   4. el antivirus analiza el objeto de cuarentena (debe salir sin detecciones) y la firma de prueba EICAR, que va
 *      solo en memoria (debe detectarla: confirma que el antivirus de verdad bloquea);
 *   5. copia el objeto al destino definitivo, firma la URL de descarga y la descarga comparando su SHA-256;
 *   6. borra los dos objetos.
 * No crea registros de Archivo ni toca cuotas, espacios ni publicaciones. El resultado se guarda en `config_extras`
 * (_id 'autoprueba_almacenamiento'), se ve en el panel admin y en el MCP, y se registra en el log.
 */
'use strict';

const crypto = require('crypto');
const { Readable } = require('stream');
const A = require('./almacenamiento');
const AV = require('./antivirus');

const ID = 'autoprueba_almacenamiento';
// Firma de prueba estándar de EICAR (no es malware: todos los antivirus la detectan a propósito). Solo en memoria.
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
let ultima = null, enCurso = null;

const col = mongoose => mongoose.connection.collection('config_extras');

/** Ejecuta la prueba. deps: { env, appUrl, fetch, adaptador?, analizador? } (las pruebas inyectan dobles). */
async function ejecutar({ env = process.env, appUrl = env.APP_URL || 'https://lurveta.com', fetch: f = globalThis.fetch, adaptador = null, analizador = null } = {}) {
    const inicio = Date.now(), pasos = [];
    const paso = async (nombre, fn) => {
        const t = Date.now();
        try { const detalle = await fn(); pasos.push({ nombre, ok: true, ms: Date.now() - t, ...(detalle ? { detalle: String(detalle).slice(0, 200) } : {}) }); return true; }
        catch (e) { pasos.push({ nombre, ok: false, ms: Date.now() - t, error: String(e?.message || e?.name || e).slice(0, 200) }); return false; }
    };
    const c = A.config(env);
    const av = analizador || { config: AV.config(env), escanear: (s, o) => AV.escanear(s, o), version: o => AV.version(o) };
    const fin = extra => ({ ok: pasos.every(p => p.ok) && pasos.length > 0, fecha: new Date(), ms: Date.now() - inicio, entorno: c.produccion ? 'produccion' : 'staging', subidasActivas: c.subidas, descargasActivas: c.descargas, pasos, ...extra });

    if (!c.configurado) { pasos.push({ nombre: 'configuración', ok: false, error: c.faltan.length ? `faltan ${c.faltan.join(', ')}` : 'R2_ENDPOINT no válido' }); return fin(); }
    let alm;
    try { alm = adaptador || A.crear(env); } catch (e) { pasos.push({ nombre: 'configuración', ok: false, error: e.message }); return fin(); }

    const clave = `autoprueba/${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
    const contenido = Buffer.concat([Buffer.from(`Autoprueba de Lurveta ${new Date().toISOString()}\n`), crypto.randomBytes(32 * 1024)]);
    const huella = crypto.createHash('sha256').update(contenido).digest('hex');
    let subida = null, url = null, etag = null, enDefinitivo = false;

    try {
        if (!await paso('abrir subida en cuarentena', async () => { subida = await alm.iniciar(clave, 'application/octet-stream'); })) return fin();
        if (!await paso('firmar URL de la parte', async () => { url = await alm.urlParte(clave, subida, 1, 120); if (!/^https:\/\//.test(url)) throw new Error('URL sin https'); })) return fin();
        await paso('CORS para el navegador', async () => {
            if (adaptador) return 'omitido (doble de pruebas)';
            const origen = new URL(appUrl).origin;
            const r = await f(url, { method: 'OPTIONS', headers: { Origin: origen, 'Access-Control-Request-Method': 'PUT' } });
            const permitido = r.headers.get('access-control-allow-origin');
            if (!(r.ok && (permitido === origen || permitido === '*'))) throw new Error(`el almacenamiento no permite subidas desde ${origen} (HTTP ${r.status}, allow-origin ${permitido || 'ninguno'})`);
            return origen;
        });
        if (!await paso('subir la parte con la URL firmada', async () => {
            if (adaptador?.subir) { adaptador.subir(clave, subida, 1, contenido.length); return; }
            const r = await f(url, { method: 'PUT', body: contenido });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
        })) return fin();
        if (!await paso('contar lo recibido y cerrar', async () => {
            const partes = await alm.partes(clave, subida);
            if (partes.length !== 1 || partes[0].bytes !== contenido.length) throw new Error(`se recibieron ${partes.reduce((t, p) => t + p.bytes, 0)} de ${contenido.length} bytes`);
            await alm.cerrar(clave, subida, partes); subida = null;
            const h = await alm.cabecera('cuarentena', clave);
            if (!h || h.bytes !== contenido.length) throw new Error('el objeto cerrado no tiene el tamaño esperado');
            etag = h.etag;
        })) return fin();
        await paso('antivirus: archivo limpio sin detecciones', async () => {
            if (!av.config.activo) throw new Error('antivirus apagado');
            const flujo = await alm.leer('cuarentena', clave, etag);
            const r = await av.escanear(flujo, av.config);
            if (r?.resultado !== 'limpio') throw new Error(`resultado ${r?.resultado}${r?.firma ? ' ' + r.firma : ''}`);
            return await av.version(av.config).catch(() => '');
        });
        await paso('antivirus: detecta la firma de prueba EICAR', async () => {
            if (!av.config.activo) throw new Error('antivirus apagado');
            const r = await av.escanear(Readable.from([Buffer.from(EICAR)]), av.config);
            if (r?.resultado !== 'infectado') throw new Error(`no la detectó (resultado ${r?.resultado})`);
            return r.firma;
        });
        const claveFinal = `${clave}-final`;
        if (!await paso('copiar al destino definitivo', async () => { await alm.promover(clave, claveFinal, etag); enDefinitivo = true; })) return fin();
        await paso('descargar con URL firmada y comparar', async () => {
            const u = await alm.urlDescarga(claveFinal, { nombre: 'autoprueba.bin', ttl: 120 });
            if (adaptador) return 'omitido (doble de pruebas)';
            const r = await f(u);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const recibido = Buffer.from(await r.arrayBuffer());
            if (crypto.createHash('sha256').update(recibido).digest('hex') !== huella) throw new Error('el archivo descargado no coincide con el subido');
            return `${recibido.length} bytes`;
        });
        await paso('borrar los objetos de prueba', async () => {
            await alm.borrar('cuarentena', clave);
            if (enDefinitivo) await alm.borrar('definitivo', claveFinal);
            enDefinitivo = false;
        });
        return fin();
    } finally {
        if (subida) await alm.abortar(clave, subida).catch(() => {});
        await alm.borrar('cuarentena', clave).catch(() => {});
        if (enDefinitivo) await alm.borrar('definitivo', `${clave}-final`).catch(() => {});
    }
}

/** Ejecuta, guarda y registra. Dos llamadas a la vez comparten la misma ejecución. */
function correr({ mongoose, logger = console, ...deps } = {}) {
    if (enCurso) return enCurso;
    enCurso = (async () => {
        const r = await ejecutar(deps).catch(e => ({ ok: false, fecha: new Date(), pasos: [{ nombre: 'autoprueba', ok: false, error: e.message }] }));
        ultima = r;
        if (mongoose?.connection?.readyState === 1) await col(mongoose).updateOne({ _id: ID }, { $set: { ...r, _id: ID } }, { upsert: true }).catch(() => {});
        const resumen = r.pasos.map(p => `${p.ok ? '✓' : '✗'} ${p.nombre}${p.error ? ` (${p.error})` : ''}`).join(' · ');
        (r.ok ? logger.info : logger.error).call(logger, `[archivos] autoprueba de subida ${r.ok ? 'OK' : 'FALLÓ'} en ${r.ms || 0} ms: ${resumen}`);
        return r;
    })().finally(() => { enCurso = null; });
    return enCurso;
}

/** Último resultado (memoria o base). */
async function ultimo(mongoose) {
    if (ultima) return ultima;
    if (mongoose?.connection?.readyState === 1) { const d = await col(mongoose).findOne({ _id: ID }); if (d) { delete d._id; ultima = d; } }
    return ultima;
}

module.exports = { ejecutar, correr, ultimo, EICAR, ID };
