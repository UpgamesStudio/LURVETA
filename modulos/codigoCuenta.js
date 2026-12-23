/**
 * Código de verificación para cambios sensibles de la cuenta (cambiar la contraseña o el correo).
 *
 * Funciona igual que el código de «recuperar contraseña»: 6 dígitos, vence a los 15 minutos, 5 intentos por código,
 * un solo uso y en la base solo se guarda su hash (HMAC con el secreto del servidor). El código va SIEMPRE al correo
 * ACTUAL de la cuenta: así, quien tenga una sesión abierta ajena no puede cambiar ni la contraseña ni el correo sin
 * acceso al buzón del dueño. El código de un propósito no sirve para el otro.
 */
'use strict';

const crypto = require('crypto');
const Limites = require('./limites');

const PROPOSITOS = { password: 'cambiar tu contraseña', email: 'cambiar tu correo' };
const VIGENCIA_MS = 15 * 60 * 1000;
const INTENTOS = 5;
const MALO = 'El código no es correcto o ya venció. Pide uno nuevo.';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function plantilla(usuario, codigo, proposito) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0B0A0E;color:#F4F1EC;border-radius:14px;overflow:hidden">
      <div style="padding:30px 28px 18px;text-align:center;border-bottom:1px solid rgba(255,255,255,.08)">
        <div style="line-height:1"><img src="https://lurveta.com/public/icons/logo-lurveta-correo.png" alt="lurveta" width="150" height="31" style="display:inline-block;border:0;outline:none;width:150px;height:auto;color:#F4F1EC;font-family:Arial,sans-serif;font-size:25px;font-weight:700;letter-spacing:-.01em"></div>
        <div style="color:#8C8792;font-size:11px;margin-top:6px;letter-spacing:.14em">CÓDIGO DE VERIFICACIÓN</div>
      </div>
      <div style="padding:28px">
        <h2 style="font-size:20px;margin:0 0 12px;font-weight:600">Hola, @${esc(usuario)}</h2>
        <p style="color:#B9B3BF;line-height:1.6;margin:0 0 22px">Pediste ${PROPOSITOS[proposito]}. Escribe este código en Lurveta para confirmarlo:</p>
        <div style="text-align:center;margin:0 0 22px"><div style="display:inline-block;padding:16px 26px;background:#16141B;border:1px solid rgba(242,166,90,.45);border-radius:14px;font-size:30px;font-weight:700;letter-spacing:.32em;color:#F2A65A">${codigo}</div></div>
        <p style="color:#8C8792;font-size:12.5px;line-height:1.6;margin:0">El código vence en <strong>15 minutos</strong> y solo sirve una vez. Nunca lo compartas: nadie de Lurveta te lo pedirá.
        Si no fuiste tú, no hagas nada y cambia tu contraseña: sin este código nadie puede cambiar tu contraseña ni tu correo.</p>
      </div>
    </div>`;
}

module.exports = function crear({ Usuario, secreto, sendEmail, enmascarar = e => e, logger = console }) {
    const hash = (id, proposito, codigo) => crypto.createHmac('sha256', String(secreto || '')).update(`cuenta:${id}:${proposito}:${codigo}`).digest('hex');

    /** Genera y envía un código al correo actual. → { ok, email } | { status, error } */
    async function emitir(usuario, proposito) {
        if (!PROPOSITOS[proposito]) return { status: 400, error: 'Acción no válida' };
        const u = await Usuario.findOne({ usuario: String(usuario || '').toLowerCase() }).select('_id usuario email').lean();
        if (!u) return { status: 404, error: 'Usuario no encontrado' };
        if (!u.email) return { status: 400, error: 'Tu cuenta no tiene un correo al que enviar el código' };
        const reglas = [[Limites.MIN, 1], [Limites.HORA, 6]];
        if (!(await Limites.permitir(`codigo-cuenta:${u._id}`, reglas))) return { status: 429, error: 'Ya te enviamos un código. Espera un minuto antes de pedir otro.' };
        const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        await Usuario.updateOne({ _id: u._id }, { $set: { cuentaCodigoHash: hash(u._id, proposito, codigo), cuentaCodigoProposito: proposito, cuentaCodigoExpires: new Date(Date.now() + VIGENCIA_MS), cuentaCodigoIntentos: 0 } });
        const enviado = await sendEmail({ to: u.email, subject: `🔑 ${codigo} es tu código para ${PROPOSITOS[proposito]} en Lurveta`, html: plantilla(u.usuario, codigo, proposito) });
        if (!enviado) {
            await Limites.devolver(`codigo-cuenta:${u._id}`, reglas).catch(() => {});
            return { status: 503, error: 'No pudimos enviar el correo ahora mismo. Inténtalo en unos minutos.' };
        }
        logger.info?.(`[codigo-cuenta] código para ${proposito} enviado a @${u.usuario}`);
        return { ok: true, email: enmascarar(u.email) };
    }

    /**
     * Comprueba y CONSUME el código (un solo uso). El intento se reserva antes de comparar y en una sola operación,
     * como en recuperar contraseña: muchas peticiones en paralelo no prueban más de 5 códigos.
     * → { ok: true } | { status, error, code }
     */
    async function consumir(userId, proposito, codigoRaw) {
        const codigo = String(codigoRaw ?? '').replace(/\D/g, '');
        if (codigo.length !== 6) return { status: 400, code: 'CODIGO_REQUERIDO', error: 'Escribe el código de 6 dígitos que te enviamos a tu correo' };
        const u = await Usuario.findOne({ _id: userId }).select('+cuentaCodigoHash +cuentaCodigoProposito +cuentaCodigoExpires +cuentaCodigoIntentos').lean();
        if (!u || !u.cuentaCodigoHash || u.cuentaCodigoProposito !== proposito || !u.cuentaCodigoExpires || u.cuentaCodigoExpires < new Date())
            return { status: 400, code: 'CODIGO_INVALIDO', error: MALO };
        const turno = await Usuario.findOneAndUpdate(
            { _id: u._id, cuentaCodigoHash: u.cuentaCodigoHash, cuentaCodigoIntentos: { $not: { $gte: INTENTOS } } },
            { $inc: { cuentaCodigoIntentos: 1 } }, { returnDocument: 'after' }).select('+cuentaCodigoIntentos').lean();
        if (!turno) return { status: 400, code: 'CODIGO_AGOTADO', error: 'Superaste los intentos para este código. Pide uno nuevo.' };
        const a = Buffer.from(hash(u._id, proposito, codigo)), b = Buffer.from(u.cuentaCodigoHash);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            const quedan = Math.max(0, INTENTOS - turno.cuentaCodigoIntentos);
            return { status: 400, code: quedan ? 'CODIGO_INVALIDO' : 'CODIGO_AGOTADO', quedan, error: quedan ? `El código no es correcto. Te quedan ${quedan} intento${quedan === 1 ? '' : 's'}.` : 'Superaste los intentos para este código. Pide uno nuevo.' };
        }
        const w = await Usuario.updateOne({ _id: u._id, cuentaCodigoHash: u.cuentaCodigoHash }, { $set: { cuentaCodigoHash: null, cuentaCodigoProposito: null, cuentaCodigoExpires: null, cuentaCodigoIntentos: 0 } });
        if (!w.modifiedCount) return { status: 400, code: 'CODIGO_INVALIDO', error: MALO };
        return { ok: true };
    }

    return { emitir, consumir, PROPOSITOS };
};
module.exports.PROPOSITOS = PROPOSITOS;
