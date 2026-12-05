/**
 * Lurveta Shield — motor criptográfico interno (Fase 2, núcleo mínimo).
 *
 * No es un endpoint: solo lo usan módulos del servidor. AES-256-GCM (node:crypto), nonce
 * aleatorio de 12 bytes por cifrado, tag de 16 bytes y AAD canónico que liga el texto
 * cifrado a entorno, propósito, colección, documento y campo: un sobre copiado a otro
 * usuario o a otro campo no se descifra. Todo error falla cerrado (lanza), nunca devuelve
 * texto en claro "por si acaso".
 *
 * Claves (proveedor "env", solo un paso hacia KMS; ver docs/shield/adr-001-cripto.md):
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

/** Lee la configuración; lanza si está mal escrita (mejor no arrancar que cifrar con algo raro). */
function crear(env = process.env) {
    const cifrado = leerLlavero(env.SHIELD_KEYS, 'SHIELD_KEYS');
    const hmac = leerLlavero(env.SHIELD_HMAC_KEYS, 'SHIELD_HMAC_KEYS');
    const activa = env.SHIELD_KEY_ACTIVA || [...cifrado.keys()][0];
    const hmacActiva = env.SHIELD_HMAC_KEY_ACTIVA || [...hmac.keys()][0];
    if (cifrado.size && !cifrado.has(activa)) throw new Error('shield: SHIELD_KEY_ACTIVA no está en SHIELD_KEYS');
    if (hmac.size && !hmac.has(hmacActiva)) throw new Error('shield: SHIELD_HMAC_KEY_ACTIVA no está en SHIELD_HMAC_KEYS');
    for (const [kid, k] of hmac) for (const c of cifrado.values()) if (c.equals(k)) throw new Error(`shield: la clave HMAC ${kid} repite una clave de cifrado`);
    const entorno = String(env.SHIELD_ENTORNO || env.NODE_ENV || 'development');
    const produccionSinPermiso = env.NODE_ENV === 'production' && env.SHIELD_ENV_EN_PRODUCCION !== '1';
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
        activo, entorno, kidActiva: activo ? activa : null, proveedor: activo ? 'env' : 'ninguno',
        esSobre: v => !!validateEnvelope(v), validateEnvelope, encryptField, decryptField,
        lookupIndex, lookupCandidatos, hashRecoveryCode: (proposito, codigo) => lookupIndex(proposito, codigo),
        /** ¿El sobre se escribió con una clave que ya no es la activa? (para recifrar en una rotación) */
        necesitaRotar: v => { const s = validateEnvelope(v); return !!s && s.kid !== activa; },
    };
}

let unico = null;
/** Instancia del proceso (lee process.env una vez). */
const shield = () => unico || (unico = crear());
shield.crear = crear;
shield.reiniciar = () => { unico = null; };   // solo pruebas
module.exports = shield;
