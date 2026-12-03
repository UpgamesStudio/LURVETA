/**
 * Lurveta Academy · certificados de finalización.
 *
 * Código único legible (LVA-XXXX-XXXX-XXXX, sin letras que se confundan) y firma HMAC sobre
 * los datos que se muestran: si alguien cambia la nota o el nombre en la base de datos, la
 * verificación pública lo detecta. No son títulos académicos oficiales ni están acreditados.
 */
'use strict';

const crypto = require('crypto');

const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';   // sin 0/O, 1/I/L
const AVISO = 'Certificado de finalización emitido por Lurveta Academy. Acredita que la persona completó el curso y superó sus evaluaciones; no es un título académico oficial ni está acreditado por una autoridad educativa.';

function codigo() {
    const b = crypto.randomBytes(12);
    let s = '';
    for (let i = 0; i < 12; i++) s += ALFABETO[b[i] % ALFABETO.length];
    return `LVA-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
const valido = c => /^LVA-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(String(c || ''));

function secreto(env = process.env) {
    const base = env.ACADEMY_CERT_SECRET || env.JWT_SECRET;
    if (!base) throw new Error('Falta JWT_SECRET');
    return crypto.createHmac('sha256', base).update('lurveta-academy-certificados-v1').digest();
}
const carga = c => [c.codigo, c.usuario, String(c.cursoId), c.cursoTitulo, c.version, Number(c.nota).toFixed(1), new Date(c.emitido).toISOString()].join('|');
const firmarV1 = (c, env) => crypto.createHmac('sha256', secreto(env)).update(carga(c)).digest('base64url');
const firmar = (c, env) => 'v2.' + crypto.createHmac('sha256', secreto(env)).update(JSON.stringify([carga(c), String(c.nombre || ''), String(c.cursoSlug || ''), Number(c.horas || 0)])).digest('base64url');
function verificar(c, env) {
    if (!c?.firma) return false;
    const firma = String(c.firma);
    const a = Buffer.from(firma.startsWith('v2.') ? firmar(c, env) : firmarV1(c, env)), b = Buffer.from(firma);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Conserva la versión de firma en cambios de nombre autorizados.
function renombrar(c, usuario, env) {
    if (!verificar(c, env)) return null;
    const actualizado = { ...c, usuario };
    return String(c.firma).startsWith('v2.') ? firmar(actualizado, env) : firmarV1(actualizado, env);
}
module.exports = { codigo, valido, firmar, verificar, renombrar, AVISO };
