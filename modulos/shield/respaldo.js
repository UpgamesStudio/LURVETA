/**
 * Lurveta Shield H09 — respaldo cifrado y autenticado por flujo (formato LRVB1).
 *
 * Clave: scrypt(frase del propietario, sal aleatoria). El servidor no guarda la frase ni la clave: la custodia es del
 * propietario (gestor de contraseñas o sobre físico). Sin la frase el respaldo no se puede abrir.
 *
 * Formato: "LRVB1\n" + cabecera JSON + "\n" + bloques [uint32 BE longitud | texto cifrado | tag GCM 16 B].
 * Cada bloque usa AES-256-GCM con nonce = prefijo aleatorio (8 B) ‖ contador (4 B) y AAD = sha256(cabecera) ‖ contador
 * ‖ final(0/1). Así se detecta cualquier cambio de byte, de cabecera, de orden de bloques y el corte del archivo
 * (falta el bloque marcado como final). Nada se entrega como válido hasta comprobar el último bloque.
 */
'use strict';
const crypto = require('crypto');

const MAGIA = 'LRVB1\n';
const BLOQUE = 64 * 1024;
const KDF = { N: 2 ** 15, r: 8, p: 1 };
const FRASE_MIN = 12;

const derivar = (frase, sal, k = KDF) => crypto.scryptSync(String(frase).normalize('NFC'), sal, 32, { ...k, maxmem: 128 * k.N * k.r * 2 });
const aad = (h, i, final) => { const b = Buffer.alloc(37); h.copy(b, 0); b.writeUInt32BE(i, 32); b[36] = final ? 1 : 0; return b; };
const nonce = (pref, i) => { const n = Buffer.alloc(12); pref.copy(n, 0); n.writeUInt32BE(i, 8); return n; };

function validarFrase(frase) {
    if (typeof frase !== 'string' || [...frase.normalize('NFC')].length < FRASE_MIN) {
        const e = new Error(`La frase del respaldo debe tener al menos ${FRASE_MIN} caracteres`); e.status = 400; throw e;
    }
}

/** Cifrador por flujo: escribir(texto) devuelve los bytes listos; terminar() devuelve el último bloque (final). */
function cifrador(frase, meta = {}) {
    validarFrase(frase);
    const sal = crypto.randomBytes(16);
    return construirCifrador(derivar(frase, sal), sal, meta);
}
async function cifradorAsync(frase, meta = {}) {
    validarFrase(frase);
    const sal = crypto.randomBytes(16);
    const clave = await new Promise((resolve, reject) => crypto.scrypt(String(frase).normalize('NFC'), sal, 32, { ...KDF, maxmem: 128 * KDF.N * KDF.r * 2 }, (err, key) => err ? reject(err) : resolve(key)));
    return construirCifrador(clave, sal, meta);
}
function construirCifrador(clave, sal, meta) {
    const pref = crypto.randomBytes(8);
    const cab = Buffer.from(JSON.stringify({ v: 1, alg: 'AES-256-GCM', kdf: 'scrypt', ...KDF, sal: sal.toString('base64'), prefijo: pref.toString('base64'), ...meta }), 'utf8');
    const h = crypto.createHash('sha256').update(cab).digest();
    let i = 0, pendiente = [], tam = 0, cerrado = false;
    const sellar = (buf, final) => {
        if (i >= 0xffffffff) throw new Error('respaldo demasiado grande');
        const c = crypto.createCipheriv('aes-256-gcm', clave, nonce(pref, i), { authTagLength: 16 });
        c.setAAD(aad(h, i++, final));
        const ct = Buffer.concat([c.update(buf), c.final()]), len = Buffer.alloc(4);
        len.writeUInt32BE(ct.length, 0);
        return Buffer.concat([len, ct, c.getAuthTag()]);
    };
    return {
        cabecera: Buffer.concat([Buffer.from(MAGIA), cab, Buffer.from('\n')]),
        escribir(texto) {
            if (cerrado) throw new Error('respaldo cerrado');
            const b = Buffer.from(texto, 'utf8'); pendiente.push(b); tam += b.length;
            if (tam < BLOQUE) return null;
            const todo = Buffer.concat(pendiente), salida = [];
            let o = 0;
            for (; todo.length - o >= BLOQUE; o += BLOQUE) salida.push(sellar(todo.subarray(o, o + BLOQUE), false));
            pendiente = [todo.subarray(o)]; tam = todo.length - o;
            return Buffer.concat(salida);
        },
        terminar() { cerrado = true; const r = sellar(Buffer.concat(pendiente), true); pendiente = []; return r; },
    };
}

/** Descifra un respaldo completo (Buffer). Lanza si la frase es otra, si se alteró o si está cortado. */
function descifrar(buf, frase) {
    if (!Buffer.isBuffer(buf) || buf.subarray(0, MAGIA.length).toString() !== MAGIA) throw new Error('No es un respaldo LRVB1');
    const fin = buf.indexOf(0x0a, MAGIA.length);
    if (fin < 0) throw new Error('Cabecera incompleta');
    const cab = buf.subarray(MAGIA.length, fin);
    let m; try { m = JSON.parse(cab.toString('utf8')); } catch (_) { throw new Error('Cabecera inválida'); }
    if (m.v !== 1 || m.kdf !== 'scrypt' || !(m.N >= 2 ** 14 && m.N <= 2 ** 20) || m.r !== 8 || m.p !== 1) throw new Error('Parámetros no admitidos');
    const h = crypto.createHash('sha256').update(cab).digest();
    const clave = derivar(frase, Buffer.from(m.sal, 'base64'), { N: m.N, r: m.r, p: m.p });
    const pref = Buffer.from(m.prefijo, 'base64');
    const partes = [];
    let o = fin + 1, i = 0, final = false;
    while (o < buf.length) {
        if (final) throw new Error('Datos después del bloque final');
        if (buf.length - o < 4) throw new Error('Respaldo cortado');
        const n = buf.readUInt32BE(o);
        if (n > BLOQUE + 16 || buf.length - o - 4 < n + 16) throw new Error('Respaldo cortado o alterado');
        const ct = buf.subarray(o + 4, o + 4 + n), tag = buf.subarray(o + 4 + n, o + 20 + n);
        o += 20 + n;
        final = o === buf.length;   // solo el último bloque puede llevar la marca final
        const d = crypto.createDecipheriv('aes-256-gcm', clave, nonce(pref, i), { authTagLength: 16 });
        d.setAAD(aad(h, i++, final)); d.setAuthTag(tag);
        try { partes.push(Buffer.concat([d.update(ct), d.final()])); }
        catch (_) { throw new Error('Frase incorrecta, respaldo alterado o cortado'); }
    }
    if (!final) throw new Error('Respaldo cortado');
    return { meta: m, datos: Buffer.concat(partes) };
}

module.exports = { cifrador, cifradorAsync, descifrar, validarFrase, FRASE_MIN, MAGIA };
