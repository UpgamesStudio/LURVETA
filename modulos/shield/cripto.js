/**
 * Lurveta Shield — motor criptográfico interno (Fase 2, núcleo mínimo).
 *
 * No es un endpoint: solo lo usan módulos del servidor. AES-256-GCM (node:crypto), nonce
 * aleatorio de 12 bytes por cifrado, tag de 16 bytes y AAD canónico que liga el texto
 * cifrado a entorno, propósito, colección, documento y campo: un sobre copiado a otro
 * usuario o a otro campo no se descifra. Todo error falla cerrado (lanza), nunca devuelve
 * texto en claro "por si acaso".
 *
 * Claves (proveedor "env", o envueltas por un KMS con modulos/shield/kms.js; ver docs/shield/adr-001 y adr-002):
 *   SHIELD_KEYS        kid:base64(32 bytes)[,kid:base64…]   cifrado de campos
 *   SHIELD_KEY_ACTIVA  kid con el que se escribe (por defecto, el primero)
 *   SHIELD_HMAC_KEYS   igual formato, claves SEPARADAS para HMAC (códigos de recuperación, índices)
 *   SHIELD_ENTORNO     parte del AAD (por defecto NODE_ENV)
 * Las claves antiguas se dejan en la lista solo para leer/migrar; se escribe con la activa.
 * En producción el proveedor de entorno exige SHIELD_ENV_EN_PRODUCCION=1 (decisión explícita
 * del propietario): sin ella el modo protegido no se activa y los llamadores conservan su
 * comportamiento anterior.
 */
'use strict';

const crypto = require('crypto');

const VERSION = 'sh1';                      // sh1 = AES-256-GCM, nonce 12, tag 16
const KID = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_SOBRE = 64 * 1024;

const b64u = b => b.toString('base64url');
const desB64u = s => { if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('shield: sobre mal formado'); return Buffer.from(s, 'base64url'); };

function leerLlavero(texto, nombre) {
    const llaves = new Map();
    for (const par of String(texto || '').split(',').map(s => s.trim()).filter(Boolean)) {
        const i = par.indexOf(':');
        const kid = par.slice(0, i), clave = Buffer.from(par.slice(i + 1), 'base64');
        if (i < 1 || !KID.test(kid)) throw new Error(`shield: ${nombre} tiene un kid inválido`);
        if (clave.length !== 32) throw new Error(`shield: ${nombre}[${kid}] debe tener 32 bytes en base64`);
        if (llaves.has(kid)) throw new Error(`shield: ${nombre} repite el kid ${kid}`);
        llaves.set(kid, clave);
    }
    return llaves;
}

function unir(nombre, deEntorno, envueltas) {
    for (const [kid, k] of envueltas || []) {
        if (deEntorno.has(kid)) throw new Error(`shield: ${nombre} y su versión envuelta repiten el kid ${kid}`);
        deEntorno.set(kid, k);
    }
    return deEntorno;
}

/**
 * Lee la configuración; lanza si está mal escrita (mejor no arrancar que cifrar con algo raro).
 * `llaves` = { cifrado, hmac }: Map(kid → clave) ya desenvueltas por un KMS (modulos/shield/kms.js).
 * Conviven con las de entorno durante una migración (se leen ambas; se escribe con la activa).
 */
function crear(env = process.env, { llaves = {} } = {}) {
    const usaEntorno = !!(String(env.SHIELD_KEYS || '').trim() || String(env.SHIELD_HMAC_KEYS || '').trim());
    const deKms = !!(llaves.cifrado?.size || llaves.hmac?.size);
    const cifrado = unir('SHIELD_KEYS', leerLlavero(env.SHIELD_KEYS, 'SHIELD_KEYS'), llaves.cifrado);
    const hmac = unir('SHIELD_HMAC_KEYS', leerLlavero(env.SHIELD_HMAC_KEYS, 'SHIELD_HMAC_KEYS'), llaves.hmac);
    const activa = env.SHIELD_KEY_ACTIVA || [...cifrado.keys()][0];
    const hmacActiva = env.SHIELD_HMAC_KEY_ACTIVA || [...hmac.keys()][0];
    if (cifrado.size && !cifrado.has(activa)) throw new Error('shield: SHIELD_KEY_ACTIVA no está en SHIELD_KEYS');
    if (hmac.size && !hmac.has(hmacActiva)) throw new Error('shield: SHIELD_HMAC_KEY_ACTIVA no está en SHIELD_HMAC_KEYS');
    for (const [kid, k] of hmac) for (const c of cifrado.values()) if (c.equals(k)) throw new Error(`shield: la clave HMAC ${kid} repite una clave de cifrado`);
    const entorno = String(env.SHIELD_ENTORNO || env.NODE_ENV || 'development');
    // Claves en claro en variables: en producción solo con la decisión explícita del propietario.
    const produccionSinPermiso = env.NODE_ENV === 'production' && usaEntorno && env.SHIELD_ENV_EN_PRODUCCION !== '1';
    const activo = cifrado.size > 0 && hmac.size > 0 && !produccionSinPermiso;

    // AAD canónico: JSON de un array (sin concatenaciones ambiguas). Ids siempre como texto.
    function aad(kid, ctx) {
        const { proposito, coleccion, doc, campo } = ctx || {};
        for (const [k, v] of Object.entries({ proposito, coleccion, campo }))
            if (typeof v !== 'string' || !v) throw new Error(`shield: falta ${k} en el contexto`);
        const id = doc == null ? '' : String(doc);   // ObjectId → hex
        if (!id || id === '[object Object]') throw new Error('shield: falta doc en el contexto');
        return Buffer.from(JSON.stringify([VERSION, kid, entorno, proposito, coleccion, id, campo]), 'utf8');   // entorno: un sobre de producción no se abre en staging con otra configuración
    }

    /** Cifra un texto. Devuelve "sh1.kid.nonce.ct.tag" (base64url). */
    function encryptField(texto, ctx) {
        if (!activo) throw new Error('shield: modo protegido no configurado');
        if (typeof texto !== 'string') throw new Error('shield: solo se cifran textos');
        const nonce = crypto.randomBytes(12);
        const c = crypto.createCipheriv('aes-256-gcm', cifrado.get(activa), nonce, { authTagLength: 16 });
        c.setAAD(aad(activa, ctx));
        const ct = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
        return [VERSION, activa, b64u(nonce), b64u(ct), b64u(c.getAuthTag())].join('.');
    }

    /** ¿Tiene forma de sobre sh1? (no comprueba la autenticidad: eso solo lo hace decryptField) */
    function validateEnvelope(sobre) {
        if (typeof sobre !== 'string' || sobre.length > MAX_SOBRE) return null;
        const p = sobre.split('.');
        if (p.length !== 5 || p[0] !== VERSION || !KID.test(p[1])) return null;
        try {
            const [nonce, ct, tag] = p.slice(2).map(desB64u);
            if (nonce.length !== 12 || tag.length !== 16) return null;
            return { v: p[0], alg: 'AES-256-GCM', kid: p[1], nonce, ct, tag };
        } catch (_) { return null; }
    }

    /** Descifra o lanza (tag/AAD incorrecto, clave inexistente, formato raro). */
    function decryptField(sobre, ctx) {
        const s = validateEnvelope(sobre);
        if (!s) throw new Error('shield: sobre inválido');
        const k = cifrado.get(s.kid);
        if (!k) throw new Error(`shield: clave ${s.kid} no disponible`);
        const d = crypto.createDecipheriv('aes-256-gcm', k, s.nonce, { authTagLength: 16 });
        d.setAAD(aad(s.kid, ctx));
        d.setAuthTag(s.tag);
        return Buffer.concat([d.update(s.ct), d.final()]).toString('utf8');
    }

    /** HMAC-SHA256 con clave separada: "kid:hex". Para comparar códigos sin guardarlos. */
    function hmacCon(kid, proposito, valor) {
        const k = hmac.get(kid);
        if (!k) throw new Error(`shield: clave HMAC ${kid} no disponible`);
        return kid + ':' + crypto.createHmac('sha256', k).update(JSON.stringify([entorno, proposito, String(valor)])).digest('hex');
    }
    const lookupIndex = (proposito, valor) => { if (!activo) throw new Error('shield: modo protegido no configurado'); return hmacCon(hmacActiva, proposito, valor); };
    /** Todos los HMAC posibles (clave activa y antiguas), para buscar durante una rotación. */
    const lookupCandidatos = (proposito, valor) => activo ? [...hmac.keys()].map(kid => hmacCon(kid, proposito, valor)) : [];

    return {
        activo, entorno, kidActiva: activo ? activa : null, proveedor: !activo ? 'ninguno' : deKms ? (usaEntorno ? 'mixto' : 'kms') : 'env',
        esSobre: v => !!validateEnvelope(v), validateEnvelope, encryptField, decryptField,
        lookupIndex, lookupCandidatos, hashRecoveryCode: (proposito, codigo) => lookupIndex(proposito, codigo),
        /** ¿El sobre se escribió con una clave que ya no es la activa? (para recifrar en una rotación) */
        necesitaRotar: v => { const s = validateEnvelope(v); return !!s && s.kid !== activa; },
    };
}

let unico = null;
/** Instancia del proceso (lee process.env una vez). Con un KMS configurado exige `iniciar()` antes. */
const shield = () => {
    if (unico) return unico;
    if (require('./kms').proveedorDeEntorno(process.env)) throw new Error('shield: falta shield.iniciar() (claves envueltas sin desenvolver)');
    return (unico = crear());
};
/**
 * Arranque con KMS: desenvuelve SHIELD_KEYS_ENVUELTAS y SHIELD_HMAC_KEYS_ENVUELTAS una vez y deja la
 * instancia lista. Sin KMS (SHIELD_KMS ausente o `ninguno`) equivale a shield(). Lanza ante cualquier fallo.
 */
shield.iniciar = async (env = process.env, proveedor = require('./kms').proveedorDeEntorno(env)) => {
    if (!proveedor) return (unico = crear(env));
    const kms = require('./kms');
    const llaves = { cifrado: await kms.desenvolver(env.SHIELD_KEYS_ENVUELTAS, proveedor, env), hmac: await kms.desenvolver(env.SHIELD_HMAC_KEYS_ENVUELTAS, proveedor, env) };
    return (unico = crear(env, { llaves }));
};
shield.crear = crear;
shield.reiniciar = () => { unico = null; };   // solo pruebas
module.exports = shield;
