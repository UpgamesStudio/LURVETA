/**
 * Almacenamiento de archivos en Cloudflare R2 (API compatible con S3). FASE F2: solo el adaptador.
 * Todavía NO hay rutas que lo usen y las subidas están apagadas por defecto (STORAGE_UPLOADS_ENABLED=1 las enciende).
 * Los buckets son privados: el navegador solo recibe URLs prefirmadas de corta duración; las claves nunca salen del servidor.
 * Flujo previsto: subida → bucket de cuarentena → análisis → copia al bucket definitivo → descarga prefirmada.
 * Ver docs/almacenamiento-r2.md (variables, lista de comprobación del propietario y lo que falta).
 */
'use strict';
const crypto = require('crypto');

const VARIABLES = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_ENDPOINT', 'R2_BUCKET_PRODUCTION', 'R2_BUCKET_QUARANTINE', 'R2_BUCKET_STAGING'];
const hmac = (clave, dato) => crypto.createHmac('sha256', clave).update(dato).digest();
const sha256 = dato => crypto.createHash('sha256').update(dato).digest('hex');
const rfc3986 = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** URL prefirmada SigV4 (firma en la query, cuerpo sin firmar). `ruta` empieza por '/'. */
function prefirmar({ metodo, host, ruta, region, accessKeyId, secretAccessKey, expira, ahora = new Date() }) {
    const fecha = ahora.toISOString().replace(/[-:]|\.\d{3}/g, '');   // 20130524T000000Z
    const ambito = `${fecha.slice(0, 8)}/${region}/s3/aws4_request`;
    const rutaCanonica = ruta.split('/').map(rfc3986).join('/');
    const query = [
        ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'], ['X-Amz-Credential', `${accessKeyId}/${ambito}`],
        ['X-Amz-Date', fecha], ['X-Amz-Expires', String(expira)], ['X-Amz-SignedHeaders', 'host'],
    ].map(([k, v]) => `${k}=${rfc3986(v)}`).join('&');
    const peticion = [metodo, rutaCanonica, query, `host:${host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const aFirmar = ['AWS4-HMAC-SHA256', fecha, ambito, sha256(peticion)].join('\n');
    const clave = ['s3', 'aws4_request'].reduce(hmac, hmac(hmac('AWS4' + secretAccessKey, fecha.slice(0, 8)), region));
    return `https://${host}${rutaCanonica}?${query}&X-Amz-Signature=${hmac(clave, aFirmar).toString('hex')}`;
}

/** Estado sin secretos: qué variables faltan y si las subidas están encendidas. Sirve para el arranque y el panel. */
function estado(env = process.env) {
    const faltan = VARIABLES.filter(v => !String(env[v] || '').trim());
    return { configurado: !faltan.length, faltan, subidas: !faltan.length && env.STORAGE_UPLOADS_ENABLED === '1' };
}

// Claves de objeto generadas por el servidor: nunca el nombre que manda el usuario (evita rutas y sobrescrituras).
const CLAVE = /^[a-z0-9][a-z0-9/_.-]{0,511}$/;

function crear(env = process.env) {
    const e = estado(env);
    if (!e.configurado) throw new Error('Almacenamiento sin configurar: faltan ' + e.faltan.join(', '));
    const host = new URL(env.R2_ENDPOINT).host;
    const produccion = env.NODE_ENV === 'production';
    // Fuera de producción el definitivo es el de staging: las pruebas no pueden tocar los archivos reales.
    const buckets = { cuarentena: env.R2_BUCKET_QUARANTINE, definitivo: produccion ? env.R2_BUCKET_PRODUCTION : env.R2_BUCKET_STAGING };
    const url = (metodo, bucket, clave, expira) => {
        if (!CLAVE.test(clave) || clave.includes('..')) throw new Error('Clave de objeto no válida');
        return prefirmar({ metodo, host, ruta: `/${bucket}/${clave}`, region: 'auto', accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, expira });
    };
    return {
        buckets,
        // shortcut: un solo PUT (máx. 5 GB por archivo en S3/R2); pasar a subida multiparte cuando haya archivos mayores.
        urlSubida(clave, expira = 900) {
            if (!e.subidas) throw new Error('Subidas desactivadas (STORAGE_UPLOADS_ENABLED)');
            return url('PUT', buckets.cuarentena, clave, expira);
        },
        urlDescarga: (clave, expira = 300) => url('GET', buckets.definitivo, clave, expira),
    };
}

module.exports = { VARIABLES, prefirmar, estado, crear };
