/**
 * Almacenamiento de archivos de distribución en Cloudflare R2 (API S3). Solo el adaptador: quién puede subir, cuánto
 * y en qué estado queda cada archivo lo decide modulos/archivos.js.
 *
 *  - Los buckets son privados. El navegador solo recibe URLs prefirmadas de vida corta; las claves no salen de aquí.
 *  - Toda subida entra por CUARENTENA y es multiparte: el servidor firma parte a parte y, antes de cerrar, cuenta los
 *    bytes realmente subidos. El cliente nunca escribe en el destino definitivo: lo aprobado se COPIA allí.
 *  - Fuera de producción todo vive en el bucket de staging (prefijos cuarentena/ y archivos/): una prueba o un
 *    entorno de desarrollo no puede tocar los archivos reales.
 *  - Sin configuración completa nada de esto se activa y el resto de Lurveta sigue funcionando (enlaces externos).
 *
 * Variables y puesta en marcha: docs/almacenamiento-r2.md.
 */
'use strict';

const VARIABLES = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_ENDPOINT', 'R2_BUCKET_PRODUCTION', 'R2_BUCKET_QUARANTINE', 'R2_BUCKET_STAGING'];
const GB = 1e9;   // en Lurveta 1 GB = 1.000.000.000 bytes (lo que muestra la interfaz)
const MIB = 1024 * 1024;
const PARTE_MIN = 5 * MIB, PARTE_MAX = 5 * 1024 * MIB, PARTES_MAX = 10000;   // límites de S3/R2 para subidas multiparte
const COPIA_MAX = 5 * 1024 * MIB;   // CopyObject copia hasta 5 GiB en una sola llamada

const entero = (v, def, min, max) => { const n = Number(v); return Number.isSafeInteger(n) && n >= min && n <= max ? n : def; };

/**
 * Configuración sin secretos (arranque, panel admin, pruebas). Cada interruptor exige '1' explícito:
 * tener las credenciales no enciende nada por sí solo.
 */
/**
 * Nombre de bucket limpio. Si alguien pegó la URL completa del bucket (https://<cuenta>.r2.cloudflarestorage.com/<bucket>),
 * se usa el último tramo de la ruta: el SDK no acepta «/» en el nombre y la subida fallaba para todos (dic-2026).
 */
function bucket(v) {
    let b = String(v || '').trim();
    if (/^https?:\/\//i.test(b)) { try { b = new URL(b).pathname.split('/').filter(Boolean).pop() || ''; } catch (_) { b = ''; } }
    return b.includes('/') ? '' : b;
}

function config(env = process.env) {
    env = { ...env, R2_BUCKET_PRODUCTION: bucket(env.R2_BUCKET_PRODUCTION), R2_BUCKET_QUARANTINE: bucket(env.R2_BUCKET_QUARANTINE), R2_BUCKET_STAGING: bucket(env.R2_BUCKET_STAGING) };
    const faltan = VARIABLES.filter(v => !String(env[v] || '').trim());
    let endpointValido = false;
    try { const u = new URL(env.R2_ENDPOINT); endpointValido = u.protocol === 'https:' && !u.username && u.pathname === '/'; } catch (_) { /* queda en false */ }
    const configurado = !faltan.length && endpointValido;
    const produccion = env.NODE_ENV === 'production';
    const analisis = require('./antivirus').config(env);
    return {
        configurado, faltan, endpointValido: !!env.R2_ENDPOINT && endpointValido, produccion,
        // Sin antivirus funcionando no se acepta ninguna subida: no hay revisión humana que publique nada (F3)
        subidas: configurado && env.STORAGE_UPLOAD_ENABLED === '1' && analisis.activo,
        subidasPedidas: env.STORAGE_UPLOAD_ENABLED === '1',
        descargas: configurado && env.STORAGE_DOWNLOAD_ENABLED === '1',
        // Tope de TODO lo alojado (cuarentena y reservas incluidas). Sin valor aprobado no se acepta ninguna subida.
        limiteGlobal: entero(env.STORAGE_GLOBAL_LIMIT_BYTES, 0, 1, 1e15),
        maxArchivo: entero(env.STORAGE_MAX_FILE_BYTES, 2 * GB, 1, COPIA_MAX),
        ttl: entero(env.STORAGE_SIGNED_URL_TTL_SECONDS, 300, 30, 3600),
        parte: entero(env.STORAGE_PART_BYTES, 16 * MIB, PARTE_MIN, PARTE_MAX),
        // Análisis automático (ClamAV, modulos/antivirus.js): lo que no tiene detecciones se publica; lo demás se rechaza
        analisis: { activo: analisis.activo, proveedor: analisis.proveedor, pedido: analisis.pedido, host: analisis.host, puerto: analisis.puerto },
        buckets: produccion
            ? { cuarentena: env.R2_BUCKET_QUARANTINE, definitivo: env.R2_BUCKET_PRODUCTION, prefijos: { cuarentena: '', definitivo: '' } }
            : { cuarentena: env.R2_BUCKET_STAGING, definitivo: env.R2_BUCKET_STAGING, prefijos: { cuarentena: 'cuarentena/', definitivo: 'archivos/' } },
    };
}

// Las claves las genera el servidor (modulos/archivos.js); aquí solo se comprueba que no puedan salirse de su sitio.
const CLAVE = /^[a-z0-9][a-z0-9/_-]{0,255}$/;
function claveValida(clave) { if (typeof clave !== 'string' || !CLAVE.test(clave) || clave.includes('//')) throw new Error('Clave de objeto no válida'); return clave; }
const ZONAS = ['cuarentena', 'definitivo'];
const zonaValida = z => { if (!ZONAS.includes(z)) throw new Error('Zona de almacenamiento no válida'); return z; };

/** Nombre de descarga seguro para Content-Disposition (RFC 6266): sin rutas, comillas ni caracteres de control. */
function disposicion(nombre) {
    const limpio = String(nombre || 'descarga').replace(/[\u0000-\u001f\u007f"\\/]/g, '_').trim().slice(0, 150) || 'descarga';
    const ascii = limpio.replace(/[^\x20-\x7e]/g, '_');
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(limpio).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
}

/** Adaptador real. El SDK se carga aquí, no al arrancar: sin R2 configurado no cuesta nada. */
function crear(env = process.env) {
    const c = config(env);
    if (!c.configurado) throw new Error('Almacenamiento sin configurar' + (c.faltan.length ? ': faltan ' + c.faltan.join(', ') : ': R2_ENDPOINT no es una URL https válida'));
    const S3 = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
    const cliente = new S3.S3Client({
        region: 'auto', endpoint: env.R2_ENDPOINT, forcePathStyle: true,
        credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
        // R2 no acepta las sumas de comprobación que el SDK añade por defecto a las URLs prefirmadas
        requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
        maxAttempts: 3,
    });
    const en = (zona, clave) => ({ Bucket: c.buckets[zonaValida(zona)], Key: c.buckets.prefijos[zona] + claveValida(clave) });
    const ausente = e => e?.$metadata?.httpStatusCode === 404 || ['NotFound', 'NoSuchKey', 'NoSuchUpload'].includes(e?.name);

    return {
        real: true,
        async iniciar(clave, tipo) {
            const r = await cliente.send(new S3.CreateMultipartUploadCommand({ ...en('cuarentena', clave), ContentType: tipo || 'application/octet-stream' }));
            return r.UploadId;
        },
        /** URL para subir UNA parte de UNA subida concreta. No sirve para ninguna otra clave, parte ni bucket. */
        urlParte: (clave, subida, n, ttl = c.ttl) => getSignedUrl(cliente, new S3.UploadPartCommand({ ...en('cuarentena', clave), UploadId: subida, PartNumber: n }), { expiresIn: ttl }),
        /** Partes realmente recibidas → [{ n, bytes, etag }] (paginado). Es la única fuente fiable del tamaño subido. */
        async partes(clave, subida) {
            const lista = []; let marca;
            do {
                const r = await cliente.send(new S3.ListPartsCommand({ ...en('cuarentena', clave), UploadId: subida, PartNumberMarker: marca }));
                for (const p of r.Parts || []) lista.push({ n: p.PartNumber, bytes: p.Size, etag: p.ETag });
                marca = r.IsTruncated ? r.NextPartNumberMarker : undefined;
            } while (marca);
            return lista;
        },
        async cerrar(clave, subida, partes) {
            await cliente.send(new S3.CompleteMultipartUploadCommand({ ...en('cuarentena', clave), UploadId: subida, MultipartUpload: { Parts: partes.map(p => ({ PartNumber: p.n, ETag: p.etag })) } }));
        },
        /** Idempotente: abortar una subida que ya no existe no es un error. */
        async abortar(clave, subida) {
            try { await cliente.send(new S3.AbortMultipartUploadCommand({ ...en('cuarentena', clave), UploadId: subida })); } catch (e) { if (!ausente(e)) throw e; }
        },
        async cabecera(zona, clave) {
            try { const r = await cliente.send(new S3.HeadObjectCommand(en(zona, clave))); return { bytes: r.ContentLength, etag: r.ETag, tipo: r.ContentType || '' }; }
            catch (e) { if (ausente(e)) return null; throw e; }
        },
        /** Copia cuarentena → definitivo solo si el objeto sigue siendo el que se verificó (ETag): nadie lo cambia entre medias. */
        async promover(claveOrigen, claveDestino, etag) {
            const o = en('cuarentena', claveOrigen);
            await cliente.send(new S3.CopyObjectCommand({ ...en('definitivo', claveDestino), CopySource: `${o.Bucket}/${o.Key}`, CopySourceIfMatch: etag, MetadataDirective: 'COPY' }));
        },
        /** Idempotente. */
        async borrar(zona, clave) { await cliente.send(new S3.DeleteObjectCommand(en(zona, clave))); },
        /** Contenido del objeto (stream) solo si sigue siendo el verificado (ETag): lo lee el antivirus. */
        async leer(zona, clave, etag) { const r = await cliente.send(new S3.GetObjectCommand({ ...en(zona, clave), IfMatch: etag })); return r.Body; },
        urlDescarga: (clave, { nombre, ttl = c.ttl, zona = 'definitivo' } = {}) => getSignedUrl(cliente, new S3.GetObjectCommand({
            ...en(zona, clave), ResponseContentDisposition: disposicion(nombre), ResponseContentType: 'application/octet-stream',
        }), { expiresIn: ttl }),
        /** Comprobación de puesta en marcha: confirma que las credenciales alcanzan los buckets. No lee ni escribe objetos. */
        async probar() {
            const res = {};
            for (const b of [...new Set([c.buckets.cuarentena, c.buckets.definitivo])]) {
                try { await cliente.send(new S3.HeadBucketCommand({ Bucket: b })); res[b] = 'ok'; }
                catch (e) { res[b] = `error ${e?.$metadata?.httpStatusCode || ''} ${e?.name || 'desconocido'}`.trim(); }
            }
            return res;
        },
    };
}

/**
 * Doble en memoria con el MISMO contrato que crear(): lo usan las pruebas. No guarda contenido, solo tamaños.
 * `subir(clave, subida, n, bytes)` hace de navegador subiendo una parte.
 */
function memoria() {
    const objetos = { cuarentena: new Map(), definitivo: new Map() }, subidas = new Map();
    let serie = 0;
    const m = {
        real: false, objetos, subidas, fallar: {},
        _puede(op) { if (m.fallar[op]) { const e = new Error(`fallo simulado: ${op}`); if (m.fallar[op] === 'una') delete m.fallar[op]; throw e; } },
        async iniciar(clave) { m._puede('iniciar'); claveValida(clave); const id = 'sub' + (++serie); subidas.set(id, { clave, partes: new Map() }); return id; },
        async urlParte(clave, subida, n, ttl) { m._puede('urlParte'); return `https://r2.prueba/${claveValida(clave)}?uploadId=${subida}&partNumber=${n}&X-Amz-Expires=${ttl}`; },
        subir(clave, subida, n, bytes) { const s = subidas.get(subida); if (!s || s.clave !== clave) throw new Error('NoSuchUpload'); s.partes.set(n, { n, bytes, etag: `"e${subida}-${n}-${bytes}"` }); },
        async partes(clave, subida) { m._puede('partes'); const s = subidas.get(subida); if (!s || s.clave !== clave) return []; return [...s.partes.values()].sort((a, b) => a.n - b.n); },
        async cerrar(clave, subida, partes) {
            m._puede('cerrar');
            const s = subidas.get(subida); if (!s || s.clave !== clave) throw Object.assign(new Error('NoSuchUpload'), { name: 'NoSuchUpload' });
            for (const p of partes) if (s.partes.get(p.n)?.etag !== p.etag) throw Object.assign(new Error('InvalidPart'), { name: 'InvalidPart' });
            objetos.cuarentena.set(clave, { bytes: partes.reduce((t, p) => t + s.partes.get(p.n).bytes, 0), etag: `"o-${subida}"`, tipo: '' });
            subidas.delete(subida);
        },
        async abortar(clave, subida) { m._puede('abortar'); subidas.delete(subida); },
        async cabecera(zona, clave) { m._puede('cabecera'); const o = objetos[zonaValida(zona)].get(claveValida(clave)); return o ? { ...o } : null; },
        async promover(origen, destino, etag) {
            m._puede('promover');
            const o = objetos.cuarentena.get(origen);
            if (!o || o.etag !== etag) throw Object.assign(new Error('PreconditionFailed'), { name: 'PreconditionFailed' });
            objetos.definitivo.set(claveValida(destino), { ...o });
        },
        async borrar(zona, clave) { m._puede('borrar'); objetos[zonaValida(zona)].delete(claveValida(clave)); },
        // Las pruebas ponen el contenido en `contenidos` (clave → Buffer); si no, el objeto se lee como ceros (hasta 64 KiB)
        contenidos: new Map(),
        async leer(zona, clave, etag) {
            m._puede('leer');
            const o = objetos[zonaValida(zona)].get(claveValida(clave));
            if (!o || (etag && o.etag !== etag)) throw Object.assign(new Error('PreconditionFailed'), { name: 'PreconditionFailed' });
            return require('stream').Readable.from([m.contenidos.get(clave) || Buffer.alloc(Math.min(o.bytes, 65536))]);
        },
        async urlDescarga(clave, { nombre, ttl = 300, zona = 'definitivo' } = {}) { m._puede('urlDescarga'); return `https://r2.prueba/${zonaValida(zona) === 'cuarentena' ? 'cuarentena' : 'archivos'}/${claveValida(clave)}?X-Amz-Expires=${ttl}&X-Amz-Signature=prueba&rcd=${encodeURIComponent(disposicion(nombre))}`; },
        async probar() { return { memoria: 'ok' }; },
    };
    return m;
}

module.exports = { VARIABLES, GB, MIB, PARTE_MIN, PARTES_MAX, COPIA_MAX, config, crear, memoria, disposicion, claveValida, bucket };
