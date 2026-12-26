#!/usr/bin/env node
/**
 * Publica una APK de Nexa ya compilada y firmada en el servidor de Lurveta, para que el botón Actualizar la ofrezca.
 * Lo usa el workflow «APK Nexa» solo cuando se lanza a mano con publicar=true.
 *
 *   node scripts/publicar-apk-nexa.js <ruta.apk> <build.gradle> ["cambios"]
 *   Variables: NEXA_APP_PUBLICAR_CLAVE (secreto), NEXA_API (por defecto https://api.lurveta.com),
 *   NEXA_CANAL (prueba por defecto; «publica» publica la versión para todos)
 *
 * Pasos: lee versionCode y versionName del build.gradle, calcula el SHA-256 y el tamaño, pide las direcciones de
 * subida (POST /nexus/app/publicar/iniciar), sube las partes directo al almacenamiento y cierra con
 * POST /nexus/app/publicar/completar, donde el servidor vuelve a calcular el SHA-256. No toca la versión mínima.
 * La clave nunca se imprime.
 *
 * Antes de subir abre la APK y mira qué es de verdad (el nombre de paquete y la versión que lleva dentro): la de prueba no
 * puede salir por el canal público ni la pública por el de prueba. Para la pública, además, el servidor tiene que conocer
 * ese canal; uno viejo la pondría en el de prueba.
 *   node scripts/publicar-apk-nexa.js --revisar <ruta.apk> <build.gradle> <prueba|publica>   solo mira, no usa la red
 */
'use strict';
const fs = require('fs'), crypto = require('crypto'), zlib = require('zlib');

const PAQUETES = { prueba: 'com.lurveta.nexa', publica: 'com.lurveta.nexa.app' };

/** Un archivo de dentro de la APK (que es un zip). */
function deLaApk(apk, nombre) {
    let fin = apk.length - 22;
    while (fin >= 0 && fin > apk.length - 65558 && apk.readUInt32LE(fin) !== 0x06054b50) fin--;
    if (fin < 0 || apk.readUInt32LE(fin) !== 0x06054b50) throw new Error('Eso no es una APK');
    let p = apk.readUInt32LE(fin + 16);
    for (let n = apk.readUInt16LE(fin + 10); n > 0 && apk.readUInt32LE(p) === 0x02014b50; n--) {
        const largo = apk.readUInt16LE(p + 28), suyo = apk.toString('utf8', p + 46, p + 46 + largo);
        if (suyo === nombre) {
            const en = apk.readUInt32LE(p + 42), desde = en + 30 + apk.readUInt16LE(en + 26) + apk.readUInt16LE(en + 28), trozo = apk.subarray(desde, desde + apk.readUInt32LE(p + 20));
            return apk.readUInt16LE(p + 10) === 0 ? trozo : zlib.inflateRawSync(trozo);
        }
        p += 46 + largo + apk.readUInt16LE(p + 30) + apk.readUInt16LE(p + 32);
    }
    throw new Error(`La APK no trae ${nombre}`);
}

/** Lo que la APK dice de sí misma en su manifiesto: { paquete, codigo, nombre, depurable }. */
function identidad(apk) {
    const m = deLaApk(apk, 'AndroidManifest.xml'), textos = [], r = { paquete: '', codigo: 0, nombre: '', depurable: false };
    for (let p = m.readUInt16LE(2); p + 8 <= m.length;) {      // el manifiesto va en binario: una tabla de textos y las etiquetas
        const tipo = m.readUInt16LE(p), largo = m.readUInt32LE(p + 4);
        if (largo < 8) break;
        if (tipo === 0x0001 && !textos.length) {
            const n = m.readUInt32LE(p + 8), utf8 = !!(m.readUInt32LE(p + 16) & 0x100), base = p + m.readUInt32LE(p + 20), cab = m.readUInt16LE(p + 2);
            for (let i = 0; i < n; i++) {
                let q = base + m.readUInt32LE(p + cab + i * 4);
                if (utf8) {
                    q += m[q] & 0x80 ? 2 : 1;
                    let b = m[q++]; if (b & 0x80) b = ((b & 0x7f) << 8) | m[q++];
                    textos.push(m.toString('utf8', q, q + b));
                } else {
                    let c = m.readUInt16LE(q); q += 2; if (c & 0x8000) { c = ((c & 0x7fff) << 16) | m.readUInt16LE(q); q += 2; }
                    textos.push(m.toString('utf16le', q, q + c * 2));
                }
            }
        }
        if (tipo === 0x0102) {
            const x = p + m.readUInt16LE(p + 2), etiqueta = textos[m.readUInt32LE(x + 4)], cuantos = m.readUInt16LE(x + 12), paso = m.readUInt16LE(x + 10);
            for (let i = 0, a = x + m.readUInt16LE(x + 8); i < cuantos; i++, a += paso) {
                const de = textos[m.readUInt32LE(a + 4)], dato = m.readUInt32LE(a + 16), texto = m[a + 15] === 0x03 ? textos[dato] : '';
                if (etiqueta === 'manifest' && de === 'package') r.paquete = texto;
                if (etiqueta === 'manifest' && de === 'versionCode') r.codigo = dato;
                if (etiqueta === 'manifest' && de === 'versionName') r.nombre = texto;
                if (etiqueta === 'application' && de === 'debuggable') r.depurable = dato !== 0;
            }
        }
        p += largo;
    }
    if (!r.paquete) throw new Error('No pude leer el nombre de paquete de la APK');
    return r;
}

/** Que la APK sea la de ese canal y la versión del build.gradle. Lanza si no. */
function revisar({ apk, gradle, canal }) {
    if (!Object.hasOwn(PAQUETES, canal)) throw new Error('El canal es «prueba» o «publica»');
    const id = identidad(apk), v = versionDe(gradle);
    if (id.paquete !== PAQUETES[canal]) throw new Error(`Esta APK es «${id.paquete}» y el canal «${canal}» es de «${PAQUETES[canal]}»`);
    if (id.codigo !== v.codigo || id.nombre !== v.nombre) throw new Error(`La APK es la ${id.nombre} (${id.codigo}) y el build.gradle dice ${v.nombre} (${v.codigo})`);
    if (id.depurable) throw new Error('Esta APK está compilada para depurar (con las piezas de prueba): no se reparte');
    return id;
}

/** Un servidor que no conoce el canal público guardaría la pública en el de prueba: se le pregunta antes. */
async function conoceLaPublica({ api, fetch = globalThis.fetch }) {
    const r = await fetch(api + '/nexus/publica', { method: 'GET', headers: { 'User-Agent': 'NexaPublicar' } }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    return !!d && d.ok === true && 'abierta' in d && 'version' in d;
}

function versionDe(gradle) {
    const codigo = Number((gradle.match(/^\s*versionCode\s+(\d+)\s*$/m) || [])[1]);
    const nombre = (gradle.match(/^\s*versionName\s+["']([^"']+)["']\s*$/m) || [])[1];
    if (!Number.isInteger(codigo) || codigo < 1 || !/^\d{1,3}(\.\d{1,3}){1,3}$/.test(nombre || '')) throw new Error('No encontré versionCode y versionName válidos en el build.gradle');
    return { codigo, nombre };
}

async function publicar({ apk, gradle, cambios = '', api = 'https://api.lurveta.com', canal = 'prueba', clave, fetch = globalThis.fetch, log = console.log }) {
    if (!clave || clave.length < 32) throw new Error('Falta NEXA_APP_PUBLICAR_CLAVE (o es muy corta): no se publica nada');
    const { codigo, nombre } = versionDe(gradle);
    const sha256 = crypto.createHash('sha256').update(apk).digest('hex'), bytes = apk.length;
    const cab = { 'Content-Type': 'application/json', 'X-Nexa-Publicar': clave, 'User-Agent': 'NexaPublicar' };
    const json = async (ruta, cuerpo) => {
        const r = await fetch(api + ruta, { method: 'POST', headers: cab, body: JSON.stringify(cuerpo) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.ok === false) throw new Error(`${ruta}: ${r.status} ${d.error || ''}`.trim());
        return d;
    };
    if (!['prueba', 'publica'].includes(canal)) throw new Error('El canal es «prueba» o «publica»');
    const del = canal === 'publica' ? { canal } : {};
    log(`Publicando Nexa ${nombre} (versión ${codigo}, ${canal}), ${bytes} bytes, SHA-256 ${sha256}`);
    const ini = await json('/nexus/app/publicar/iniciar', { codigo, nombre, sha256, bytes, cambios: String(cambios).slice(0, 300), ...del });
    const parte = ini.tamanoParte || 10 * 1024 * 1024;
    for (let i = 0; i < ini.partes.length; i++) {
        const trozo = apk.subarray(i * parte, (i + 1) * parte);
        let ok = false;
        for (let intento = 1; intento <= 3 && !ok; intento++) {
            const r = await fetch(ini.partes[i], { method: 'PUT', body: trozo, headers: { 'Content-Length': String(trozo.length) } }).catch(e => ({ ok: false, status: e.message }));
            ok = r.ok;
            if (!ok) log(`Parte ${i + 1}: intento ${intento} falló (${r.status})`);
        }
        if (!ok) throw new Error(`No se pudo subir la parte ${i + 1}`);
        log(`Parte ${i + 1} de ${ini.partes.length} subida`);
    }
    const fin = await json('/nexus/app/publicar/completar', { codigo, subida: ini.subida, ...del });
    log(`Publicada: Nexa ${fin.version.nombre} (versión ${fin.version.codigo}). El servidor comprobó el SHA-256.`);
    return fin.version;
}

/** Lo que usa GitHub: primero mira qué APK es, después publica. */
async function publicarRevisada(o) {
    const canal = o.canal || 'prueba', api = o.api || 'https://api.lurveta.com';
    revisar({ apk: o.apk, gradle: o.gradle, canal });
    if (canal === 'publica' && !await conoceLaPublica({ api, fetch: o.fetch })) throw new Error('El servidor todavía no conoce el canal de la pública: no se publica nada');
    return publicar({ ...o, canal, api });
}

module.exports = { publicar, publicarRevisada, revisar, identidad, versionDe, PAQUETES };

if (require.main === module) {
    const args = process.argv.slice(2), mirar = args[0] === '--revisar';
    if (mirar) args.shift();
    const [apkRuta, gradleRuta, tercero = ''] = args;
    if (!apkRuta || !gradleRuta) { console.error('Uso: node scripts/publicar-apk-nexa.js [--revisar] <ruta.apk> <build.gradle> ["cambios" | canal]'); process.exit(2); }
    const apk = fs.readFileSync(apkRuta), gradle = fs.readFileSync(gradleRuta, 'utf8');
    if (mirar) {
        try { const id = revisar({ apk, gradle, canal: tercero }); console.log(`Es la de «${tercero}»: ${id.paquete} ${id.nombre} (${id.codigo})`); }
        catch (e) { console.error(e.message); process.exit(1); }
    } else {
        publicarRevisada({ apk, gradle, cambios: tercero, canal: process.env.NEXA_CANAL || 'prueba', api: process.env.NEXA_API || 'https://api.lurveta.com', clave: process.env.NEXA_APP_PUBLICAR_CLAVE })
            .catch(e => { console.error(`No se publicó: ${e.message}`); process.exit(1); });
    }
}
