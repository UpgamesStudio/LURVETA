// ========================================
// 🔐 AUTENTICACIÓN DE 2 FACTORES (2FA) - LURVETA
// ========================================
//
// Implementación TOTP (Time-based One-Time Password) compatible con:
//   - Google Authenticator
//   - Authy
//   - Microsoft Authenticator
//   - 1Password
//
// Sin dependencias externas (solo crypto nativo de Node).
// Compatible con RFC 6238 (TOTP) y RFC 4648 (Base32).
//
// Uso:
//   const tfa = require('./modulos/twoFactor');
//
//   // 1. Al activar 2FA:
//   const { secret, qrUrl, backupCodes } = tfa.generarSecret('usuario@email.com');
//   // Mostrar qrUrl al user, que lo escanee con Google Auth
//
//   // 2. Para verificar tras login:
//   const valido = tfa.verificarToken(secretGuardado, tokenUsuario);
// ========================================

const crypto = require('crypto');
const mongoose = require('mongoose');
const logger = require('./logger');
const shield = require('./shield/cripto');

// ======================================================================
// SCHEMA - Almacenar secrets y backup codes
// ======================================================================

const TwoFactorSchema = new mongoose.Schema({
    usuario:     { type: String, required: true, unique: true, index: true, lowercase: true },
    secret:      { type: String, required: true }, // sobre Shield "sh1.…" (o Base32 en claro en registros anteriores)
    activado:    { type: Boolean, default: false, index: true },
    // h = HMAC "kid:hex" (Shield); code = valor en claro solo en registros anteriores a Shield
    backupCodes: { type: [{ code: String, h: String, usado: Boolean }], default: [] },
    ultimoUso:   { type: Date, default: null },
    ultimoPaso:  { type: Number, default: 0 },   // paso TOTP ya usado: el mismo código no vale dos veces
    activadoEn:  { type: Date, default: null },
    intentosFallidos: { type: Number, default: 0 },
    bloqueadoHasta:   { type: Date, default: null }
}, { collection: 'two_factor', timestamps: true });

const TwoFactor = mongoose.model('TwoFactor', TwoFactorSchema);

// ======================================================================
// PROTECCIÓN EN REPOSO (Lurveta Shield)
// ======================================================================
// La semilla se guarda cifrada (AES-256-GCM, AAD ligado al _id del registro, que no
// cambia al renombrar al usuario) y los códigos de respaldo como HMAC con clave aparte.
// Sin Shield configurado se conserva el formato anterior; los registros antiguos se leen
// igual y scripts/shield/migrar-2fa.js los convierte sin cambiar la semilla.

const ctxSemilla = id => ({ proposito: 'totp', coleccion: 'two_factor', doc: String(id), campo: 'secret' });
const PROPOSITO_RESPALDO = '2fa-respaldo';

function guardarSemilla(id, base32) {
    const s = shield();
    return s.activo ? s.encryptField(base32, ctxSemilla(id)) : base32;
}
/** Semilla Base32 del registro. Lanza si está cifrada y no se puede abrir: nunca se acepta un código sin comprobarlo. */
function semilla(record) {
    const s = shield();
    return s.esSobre(record.secret) ? s.decryptField(record.secret, ctxSemilla(record._id)) : record.secret;
}
function codigoGuardado(id, code) {
    const s = shield();
    return s.activo ? { h: s.hashRecoveryCode(PROPOSITO_RESPALDO, `${id}:${code}`), usado: false } : { code, usado: false };
}
const candidatosRespaldo = (id, code) => shield().lookupCandidatos(PROPOSITO_RESPALDO, `${id}:${code}`);
const nuevoCodigo = () => crypto.randomBytes(4).toString('hex').toUpperCase();

// ======================================================================
// BASE32 (RFC 4648) - Para compatibilidad con apps autenticadoras
// ======================================================================

const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer) {
    let bits = 0;
    let value = 0;
    let output = '';

    for (let i = 0; i < buffer.length; i++) {
        value = (value << 8) | buffer[i];
        bits += 8;
        while (bits >= 5) {
            output += BASE32_CHARS[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) output += BASE32_CHARS[(value << (5 - bits)) & 31];
    return output;
}

function base32Decode(str) {
    str = str.toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
    let bits = 0;
    let value = 0;
    const output = [];

    for (let i = 0; i < str.length; i++) {
        const idx = BASE32_CHARS.indexOf(str[i]);
        if (idx === -1) throw new Error('Invalid base32 character');
        value = (value << 5) | idx;
        bits += 5;
        if (bits >= 8) {
            output.push((value >>> (bits - 8)) & 0xFF);
            bits -= 8;
        }
    }
    return Buffer.from(output);
}

// ======================================================================
// HOTP / TOTP (RFC 6238)
// ======================================================================

/**
 * Genera un código HOTP para un contador específico.
 */
function hotp(secret, counter) {
    const key = typeof secret === 'string' ? base32Decode(secret) : secret;
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter), 0);

    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code = (
        ((hmac[offset] & 0x7f) << 24) |
        ((hmac[offset + 1] & 0xff) << 16) |
        ((hmac[offset + 2] & 0xff) << 8) |
        (hmac[offset + 3] & 0xff)
    ) % 1000000;

    return String(code).padStart(6, '0');
}

/**
 * Genera el código TOTP actual.
 * period: 30 segundos (estándar de Google Authenticator)
 */
function generarTOTP(secret, window = 0) {
    const period = 30;
    const counter = Math.floor(Date.now() / 1000 / period) + window;
    return hotp(secret, counter);
}

/**
 * Verifica un token TOTP con ventana de ±1 período (60 segundos de tolerancia).
 */
function verificarTOTP(secret, token, windowSize = 1) {
    return pasoTOTP(secret, token, windowSize) > 0;
}

/** Paso (contador de 30 s) en que el código es válido, o 0 si no lo es. */
function pasoTOTP(secret, token, windowSize = 1) {
    if (!token || !secret) return 0;
    const clean = String(token).replace(/\s/g, '');
    if (!/^\d{6}$/.test(clean)) return 0;
    const ahora = Math.floor(Date.now() / 1000 / 30);
    for (let w = -windowSize; w <= windowSize; w++) {
        if (generarTOTP(secret, w) === clean) return ahora + w;
    }
    return 0;
}

// ======================================================================
// API PÚBLICO
// ======================================================================

/**
 * Genera un secret aleatorio + URL otpauth para QR.
 * NO lo activa todavía: hay que verificarlo primero con un token.
 */
async function iniciarSetup(usuario, emailOrLabel, appName = 'Lurveta') {
    // Con el 2FA activo, un setup nuevo lo apagaría sin pedir código: hay que desactivarlo antes (con código)
    if (await tieneActivo(usuario)) return { ok: false, error: 'El 2FA ya está activo. Desactívalo con un código antes de configurarlo de nuevo.' };
    // Generar secret aleatorio de 20 bytes (160 bits, RFC recomienda ≥128)
    const secretBuffer = crypto.randomBytes(20);
    const secretBase32 = base32Encode(secretBuffer);

    // URL otpauth compatible con Google Authenticator
    const label  = encodeURIComponent(`${appName}:${emailOrLabel}`);
    const issuer = encodeURIComponent(appName);
    const qrUrl  = `otpauth://totp/${label}?secret=${secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

    // Backup codes (10 códigos de 8 chars)
    const backupCodes = Array.from({ length: 10 }, nuevoCodigo);

    // Guardar (pero sin activar). El _id se fija antes de cifrar porque forma parte del AAD;
    // si otra petición creó el registro entretanto, el índice único de usuario lo rechaza.
    const previo = await TwoFactor.findOne({ usuario }).select('_id').lean();
    const _id = previo?._id || new mongoose.Types.ObjectId();
    await TwoFactor.findOneAndUpdate(
        { _id, usuario },
        {
            secret: guardarSemilla(_id, secretBase32),
            activado: false,
            backupCodes: backupCodes.map(c => codigoGuardado(_id, c)),
            intentosFallidos: 0,
            bloqueadoHasta: null
        },
        { upsert: true, returnDocument: 'after' }
    );

    logger.info(`2FA setup iniciado para @${usuario}`);

    return {
        secret: secretBase32,
        qrUrl,
        backupCodes, // se muestran una sola vez: en la BD solo queda su HMAC
        instrucciones: [
            '1. Escanea el código QR con Google Authenticator o similar.',
            '2. Introduce el código de 6 dígitos que te muestre la app.',
            '3. Guarda los códigos de respaldo en un lugar seguro.',
            '4. Si pierdes tu dispositivo, podrás usar un código de respaldo.'
        ]
    };
}

/**
 * Activa 2FA tras verificar que el usuario tiene bien configurado su authenticator.
 */
async function confirmarActivacion(usuario, token) {
    const record = await TwoFactor.findOne({ usuario });
    if (!record) return { ok: false, error: 'Debes iniciar el setup primero' };

    const paso = pasoTOTP(semilla(record), token);
    if (!paso) {
        return { ok: false, error: 'Código incorrecto. Verifica que la hora de tu dispositivo sea correcta.' };
    }
    record.ultimoPaso = paso;

    record.activado   = true;
    record.activadoEn = new Date();
    record.ultimoUso  = new Date();
    await record.save();

    logger.info(`✅ 2FA ACTIVADO para @${usuario}`);
    require('./shield/auditoria').evento('2FA activado', usuario, '');
    return { ok: true, mensaje: '2FA activado correctamente' };
}

/**
 * Verifica un token durante login. Maneja rate limiting.
 */
async function verificar(usuario, token) {
    const record = await TwoFactor.findOne({ usuario });
    if (!record) return { ok: true, sinConfig: true }; // No tiene 2FA, OK
    if (!record.activado) return { ok: true, sinConfig: true };

    // ¿Está bloqueado por demasiados intentos?
    if (record.bloqueadoHasta && record.bloqueadoHasta > new Date()) {
        const minutos = Math.ceil((record.bloqueadoHasta - new Date()) / 60000);
        return { ok: false, bloqueado: true, error: `Demasiados intentos. Espera ${minutos} minuto(s).` };
    }

    // Shield D-03: el intento se reserva antes de comprobar (atómico). Con «leer → sumar → guardar», N códigos
    // enviados en paralelo contaban como un solo fallo y el bloqueo no llegaba.
    // El contador NO se pone a cero al bloquear (las peticiones que ya iban en curso volverían a tener 5 intentos):
    // se reinicia una sola vez cuando el bloqueo anterior ya venció, o al acertar.
    if (record.bloqueadoHasta) await TwoFactor.updateOne({ _id: record._id, bloqueadoHasta: record.bloqueadoHasta }, { $set: { bloqueadoHasta: null, intentosFallidos: 0 } });
    const turno = await TwoFactor.findOneAndUpdate({ _id: record._id }, { $inc: { intentosFallidos: 1 } }, { returnDocument: 'after' }).select('intentosFallidos').lean();
    const bloquear = () => TwoFactor.updateOne({ _id: record._id }, { $set: { bloqueadoHasta: new Date(Date.now() + 15 * 60 * 1000) } });
    if ((turno?.intentosFallidos || 0) > 5) { await bloquear(); return { ok: false, bloqueado: true, error: 'Demasiados intentos. Espera 15 minuto(s).' }; }

    const clean = String(token || '').replace(/\s/g, '').toUpperCase();

    // ¿Es un backup code?
    if (clean.length === 8 && /^[0-9A-F]+$/.test(clean)) {
        // Atómico: un código de respaldo sirve una sola vez aunque lleguen dos peticiones a la vez
        const r = await TwoFactor.updateOne({ _id: record._id, backupCodes: { $elemMatch: { usado: false, $or: [{ code: clean }, { h: { $in: candidatosRespaldo(record._id, clean) } }] } } },
            { $set: { 'backupCodes.$.usado': true, ultimoUso: new Date(), intentosFallidos: 0 } });
        if (r.modifiedCount) {
            logger.info(`🔓 2FA: @${usuario} usó un backup code`);
            return { ok: true, backupUsado: true };
        }
    }

    // Es un TOTP normal (un código ya usado no vale otra vez: alguien que lo vio no puede repetirlo)
    const paso = pasoTOTP(semilla(record), clean);
    if (paso && paso <= (record.ultimoPaso || 0)) return { ok: false, usado: true, error: 'Ese código ya se usó. Espera a que tu app muestre el siguiente.' };
    if (paso) {
        // Atómico: dos peticiones simultáneas con el mismo código no pasan las dos
        const r = await TwoFactor.updateOne({ _id: record._id, ultimoPaso: { $not: { $gte: paso } } },
            { $set: { ultimoPaso: paso, ultimoUso: new Date(), intentosFallidos: 0 } });
        if (!r.modifiedCount) return { ok: false, usado: true, error: 'Ese código ya se usó. Espera a que tu app muestre el siguiente.' };
        return { ok: true };
    }

    // Falló
    if ((turno?.intentosFallidos || 0) >= 5) {
        await bloquear();   // 15 min
        logger.warn(`⚠️ 2FA BLOQUEO: @${usuario} 5 intentos fallidos, bloqueado 15 min`);
        require('./shield/auditoria').evento('2FA bloqueado', usuario, '', '5 intentos fallidos', 429);
    }

    return { ok: false, error: 'Código incorrecto o vencido. Los códigos cambian cada 30 segundos.' };
}

/**
 * Desactivar 2FA (requiere que el usuario verifique con token primero).
 */
async function desactivar(usuario, tokenConfirmacion) {
    const verify = await verificar(usuario, tokenConfirmacion);
    if (!verify.ok) return verify;

    await TwoFactor.deleteOne({ usuario });
    logger.info(`🔓 2FA DESACTIVADO para @${usuario}`);
    require('./shield/auditoria').evento('2FA desactivado', usuario, '');
    return { ok: true, mensaje: '2FA desactivado' };
}

/**
 * ¿El usuario tiene 2FA activo?
 */
async function tieneActivo(usuario) {
    const r = await TwoFactor.findOne({ usuario }).select('activado').lean();
    return !!(r && r.activado);
}

/**
 * Info pública del estado de 2FA.
 */
async function estado(usuario) {
    const r = await TwoFactor.findOne({ usuario }).select('activado activadoEn backupCodes ultimoUso').lean();
    if (!r || !r.activado) return { activo: false };

    const backupsDisponibles = (r.backupCodes || []).filter(b => !b.usado).length;
    return {
        activo: true,
        activadoEn: r.activadoEn,
        ultimoUso: r.ultimoUso,
        backupCodesDisponibles: backupsDisponibles,
        backupCodesTotales: (r.backupCodes || []).length
    };
}

/**
 * Regenerar backup codes (requiere token verificado).
 */
async function regenerarBackupCodes(usuario, token) {
    const verify = await verificar(usuario, token);
    if (!verify.ok) return verify;

    const record = await TwoFactor.findOne({ usuario }).select('_id').lean();
    if (!record) return { ok: false, error: 'El 2FA no está activo' };
    const nuevosCodes = Array.from({ length: 10 }, nuevoCodigo);
    await TwoFactor.updateOne({ _id: record._id }, { $set: { backupCodes: nuevosCodes.map(c => codigoGuardado(record._id, c)) } });
    return { ok: true, backupCodes: nuevosCodes };
}

module.exports = {
    iniciarSetup,
    confirmarActivacion,
    verificar,
    desactivar,
    tieneActivo,
    estado,
    regenerarBackupCodes,
    // Helpers exportados para testing
    generarTOTP,
    verificarTOTP,
    pasoTOTP,
    base32Encode,
    base32Decode,
    semilla, guardarSemilla, codigoGuardado,   // migración (scripts/shield/migrar-2fa.js)
    TwoFactor
};
