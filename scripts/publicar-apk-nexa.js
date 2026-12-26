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
 */
'use strict';
const fs = require('fs'), crypto = require('crypto');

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

module.exports = { publicar, versionDe };

if (require.main === module) {
    const [apkRuta, gradleRuta, cambios = ''] = process.argv.slice(2);
    if (!apkRuta || !gradleRuta) { console.error('Uso: node scripts/publicar-apk-nexa.js <ruta.apk> <build.gradle> ["cambios"]'); process.exit(2); }
    publicar({ apk: fs.readFileSync(apkRuta), gradle: fs.readFileSync(gradleRuta, 'utf8'), cambios, canal: process.env.NEXA_CANAL || 'prueba', api: process.env.NEXA_API || 'https://api.lurveta.com', clave: process.env.NEXA_APP_PUBLICAR_CLAVE })
        .catch(e => { console.error(`No se publicó: ${e.message}`); process.exit(1); });
}
