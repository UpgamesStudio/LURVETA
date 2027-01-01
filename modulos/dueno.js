/**
 * Correo(s) del dueño de Lurveta: salen de OWNER_EMAIL (Railway). El código ya no lleva el correo escrito (el repositorio
 * es público). Si OWNER_EMAIL falta, al conectar con la base se busca la cuenta cuyo correo coincide con esta huella
 * SHA-256 y se usa ese correo en memoria, para que el panel del dueño y las alertas sigan funcionando como antes.
 */
'use strict';
const crypto = require('crypto');
const HUELLA_DUENO = '473f943f98888874f011deae9475469157e613d4b820e5d2474c532750f77118';
const huella = e => crypto.createHash('sha256').update(String(e || '').trim().toLowerCase()).digest('hex');
let porHuella = [];

/** Lista de correos del dueño (en minúsculas). */
const correos = () => {
    const env = String(process.env.OWNER_EMAIL || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
    return env.length ? env : porHuella;
};

/** Sin OWNER_EMAIL: recorre los correos de las cuentas y se queda con el que coincide con la huella. Nunca lanza. */
async function resolver(Usuario, logger = console) {
    try {
        if (String(process.env.OWNER_EMAIL || '').trim()) return;
        for await (const u of Usuario.find({ email: { $type: 'string' } }).select('email').lean().cursor())
            if (huella(u.email) === HUELLA_DUENO) { porHuella = [String(u.email).trim().toLowerCase()]; break; }
        logger.warn?.(porHuella.length ? '[dueño] OWNER_EMAIL no está configurado: se usa la cuenta del dueño por su huella. Configúralo en Railway.'
            : '[dueño] OWNER_EMAIL no está configurado y no se encontró la cuenta del dueño: el panel no tiene dueño.');
    } catch (e) { logger.error?.(`[dueño] ${e.message}`); }
}

/** ¿Esta cuenta es la del dueño? Con la base caída responde que no. */
async function es(Usuario, usuario) {
    const l = correos();
    if (!l.length || !usuario) return false;
    const u = await Usuario.findOne({ usuario }).select('email').lean().catch(() => null);
    return !!u?.email && l.includes(String(u.email).trim().toLowerCase());
}

module.exports = { correos, resolver, huella, es };
