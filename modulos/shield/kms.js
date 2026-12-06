/**
 * Lurveta Shield — abstracción de KMS con cifrado de sobre (envelope encryption).
 *
 * Las claves de datos (DEK, 32 bytes) que usa modulos/shield/cripto.js dejan de vivir en claro en
 * variables de entorno: se guardan ENVUELTAS por una clave maestra (KEK) que nunca sale del KMS.
 * Al arrancar se desenvuelven una vez y quedan en memoria; el formato de los sobres (`sh1.kid…`) y el
 * contrato encryptField/decryptField no cambian: el kid pasa a nombrar una DEK envuelta.
 *
 *   SHIELD_KMS                  proveedor: `ninguno` (por defecto). Hoy no hay ningún KMS contratado:
 *                               cualquier otro valor hace fallar el arranque (no se simula un KMS).
 *   SHIELD_KEYS_ENVUELTAS       kid:blob[,kid:blob…]  DEK de cifrado envueltas
 *   SHIELD_HMAC_KEYS_ENVUELTAS  igual, para las claves HMAC
 *
 * Contrato de un proveedor: { nombre, soloPruebas, wrapKey(dek, contexto) → texto,
 * unwrapKey(texto, contexto) → Buffer(32) }. `contexto` = { app, kid, entorno }: un blob envuelto para
 * otro kid o entorno no se abre (contexto de cifrado del KMS / AAD).
 * Un proveedor solo se acepta en producción si declara `soloPruebas: false` de forma explícita; el de
 * pruebas (test/soporte/kmsPrueba.js) declara `true`, no está en modulos/ y además se niega a cargarse
 * con NODE_ENV=production. Ver docs/shield/adr-002-kms.md.
 */
'use strict';

const crypto = require('crypto');

const KID = /^[A-Za-z0-9_-]{1,32}$/;
const BLOB = /^[A-Za-z0-9_\-+/=.:]{16,8192}$/;
const esProduccion = env => env.NODE_ENV === 'production' || /^prod/i.test(String(env.SHIELD_ENTORNO || ''));
const contexto = (kid, env) => ({ app: 'lurveta-shield', kid, entorno: String(env.SHIELD_ENTORNO || env.NODE_ENV || 'development') });

function validar(proveedor, env) {
    if (!proveedor || typeof proveedor.nombre !== 'string' || typeof proveedor.wrapKey !== 'function' || typeof proveedor.unwrapKey !== 'function')
        throw new Error('shield/kms: proveedor incompleto');
    // Por defecto se trata como de pruebas: solo `soloPruebas: false` explícito entra en producción.
    if (proveedor.soloPruebas !== false && esProduccion(env))
        throw new Error(`shield/kms: el proveedor "${proveedor.nombre}" es solo para pruebas y no se usa en producción`);
}

/** Proveedor configurado en el entorno, o null si no hay KMS. Nunca devuelve el de pruebas. */
function proveedorDeEntorno(env = process.env) {
    const nombre = String(env.SHIELD_KMS || 'ninguno');
    if (nombre === 'ninguno') return null;
    throw new Error(`shield/kms: el proveedor "${nombre}" no está implementado; requiere un KMS contratado (docs/shield/adr-002-kms.md)`);
}

/** Genera una DEK nueva y la devuelve envuelta como `kid:blob` (lo que se guarda en la variable). */
async function nuevaDek(proveedor, kid, env = process.env) {
    validar(proveedor, env);
    if (!KID.test(kid)) throw new Error('shield/kms: kid inválido');
    const dek = crypto.randomBytes(32);
    try {
        const blob = await proveedor.wrapKey(dek, contexto(kid, env));
        if (typeof blob !== 'string' || !BLOB.test(blob)) throw new Error('shield/kms: el proveedor devolvió un blob inválido');
        return `${kid}:${blob}`;
    } finally { dek.fill(0); }
}

/** Desenvuelve `kid:blob[,…]` → Map(kid → DEK). Cualquier fallo lanza: no se arranca a medias. */
async function desenvolver(texto, proveedor, env = process.env) {
    const llaves = new Map();
    const pares = String(texto || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!pares.length) return llaves;
    validar(proveedor, env);
    for (const par of pares) {
        const i = par.indexOf(':'), kid = par.slice(0, i), blob = par.slice(i + 1);
        if (i < 1 || !KID.test(kid) || !BLOB.test(blob)) throw new Error('shield/kms: entrada envuelta mal formada');
        if (llaves.has(kid)) throw new Error(`shield/kms: kid repetido ${kid}`);
        const dek = await proveedor.unwrapKey(blob, contexto(kid, env));
        if (!Buffer.isBuffer(dek) || dek.length !== 32) throw new Error(`shield/kms: la DEK ${kid} no tiene 32 bytes`);
        llaves.set(kid, dek);
    }
    return llaves;
}

module.exports = { proveedorDeEntorno, nuevaDek, desenvolver, esProduccion, contexto };
