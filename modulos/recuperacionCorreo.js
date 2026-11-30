'use strict';
// Recuperación pública: la respuesta no revela si la cuenta existe, si se alcanzó
// su límite o si el proveedor aceptó el correo. Los diagnósticos son internos.
function crear({ Usuario, Limites, crypto, gmailLegacyEmail, hashCodigo, enviar, plantilla, appUrl, logger, ahora = Date.now }) {
    async function buscarCuenta(email, campos) {
        const exacta = await Usuario.findOne({ email }).select(campos).lean();
        if (exacta) return exacta;
        const legacy = gmailLegacyEmail(email);
        return legacy ? Usuario.findOne({ email: legacy }).select(campos).lean() : null;
    }
    async function solicitar(email) {
        const u = await buscarCuenta(email, '_id usuario email');
        if (!u) return;
        // Usar el correo almacenado: las variantes históricas de Gmail comparten cupo.
        const clave = 'correo:reset:' + u.email.toLowerCase();
        const t = ahora();
        // Tope de intentos incluso si el proveedor falla. Los fallos no agotan el cupo de envíos.
        if (!(await Limites.permitir(clave + ':intentos', [[2 * Limites.MIN, 1], [Limites.DIA, 10]], t))) return;
        if (!(await Limites.permitir(clave, [[2 * Limites.MIN, 1], [Limites.DIA, 5]], t))) return;
        let enviado = false;
        try {
            const token = crypto.randomBytes(32).toString('hex');
            const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
            const r = await Usuario.updateOne({ _id: u._id, email: u.email }, { $set: {
                resetPasswordToken: token, resetPasswordExpires: new Date(t + 3600000),
                resetCodigoHash: hashCodigo(u._id, codigo), resetCodigoExpires: new Date(t + 900000), resetCodigoIntentos: 0
            } });
            if (!r.matchedCount) return;
            enviado = await enviar({ to: u.email, subject: 'Lurveta · Restablece tu contraseña', html: plantilla(u.usuario, appUrl + '?reset_token=' + token, codigo) });
            if (!enviado) logger.warn('Recuperación: el proveedor no confirmó el envío; revisar el estado del correo.');
            else logger.info('Recuperación: correo aceptado por el proveedor.');
        } finally {
            // No borrar un código posiblemente entregado tras un timeout. Conservar el
            // enfriamiento y el tope absoluto; devolver solo el cupo diario de envío.
            if (!enviado) await Limites.sumar(clave, Limites.DIA, -1, t);
        }
    }
    return { buscarCuenta, solicitar };
}
module.exports = { crear };
