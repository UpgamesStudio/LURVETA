'use strict';

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const invalida = (code, error, status = 401) => ({ code, error, status });

/** Con qué id se cierra UNA sesión: su jti o, en los tokens emitidos antes de que todos lo llevaran, la huella del token. */
const idSesion = (datos, token) => datos?.jti ? String(datos.jti) : 'h:' + crypto.createHash('sha256').update(String(token)).digest('hex');

function crear({ secreto, buscarCuenta, estaSuspendido, revocada = async () => false }) {
    return async function validarSesion(token) {
        if (typeof token !== 'string' || token === 'undefined' || token === 'null' || token.length < 20)
            return invalida('NO_TOKEN', 'Sesión no iniciada');

        let datos;
        try {
            datos = jwt.verify(token, secreto, { algorithms: ['HS256'] });
        } catch (error) {
            return error.name === 'TokenExpiredError'
                ? invalida('TOKEN_EXPIRED', 'Tu sesión expiró, vuelve a iniciar sesión')
                : invalida('TOKEN_INVALID', 'Sesión inválida, vuelve a iniciar sesión');
        }
        if (typeof datos.usuario !== 'string' || !datos.usuario)
            return invalida('TOKEN_INVALID', 'Sesión inválida, vuelve a iniciar sesión');

        let cuenta;
        try {
            // Toda sesión se puede cerrar por separado (antes solo las de cookie): un token de la app cerrado deja de valer
            const [cerrada, encontrada] = await Promise.all([datos.cookie && !datos.jti ? true : revocada(idSesion(datos, token)), buscarCuenta(datos.usuario)]);
            if (cerrada) return invalida('SESSION_REVOKED', 'Tu sesión fue cerrada. Vuelve a entrar.');
            cuenta = encontrada;
        } catch (_) {
            return invalida('SESSION_UNAVAILABLE', 'No se pudo comprobar la sesión. Reintenta en unos instantes.', 503);
        }
        if (!cuenta) return invalida('TOKEN_INVALID', 'La cuenta ya no existe');
        if (cuenta.suspendido || estaSuspendido(datos.usuario))
            return invalida('SUSPENDIDO', 'Tu cuenta está suspendida. Contacta a soporte.', 403);
        // Un nombre liberado y registrado de nuevo es otra cuenta: el token debe ser de esta misma cuenta.
        if (datos.uid && cuenta._id && String(cuenta._id) !== String(datos.uid))
            return invalida('TOKEN_INVALID', 'Sesión inválida, vuelve a iniciar sesión');
        // Tokens antiguos sin uid: si se emitieron antes de que existiera esta cuenta, no son suyos.
        if (!datos.uid && datos.iat && cuenta.createdAt && datos.iat * 1000 < new Date(cuenta.createdAt).getTime() - 60000)
            return invalida('TOKEN_INVALID', 'Sesión inválida, vuelve a iniciar sesión');
        if ((datos.sv ?? 0) !== (cuenta.sesionVer ?? 0))
            return invalida('SESSION_REVOKED', 'Tu contraseña cambió. Vuelve a iniciar sesión.');
        return { datos };
    };
}

/** POST /auth/logout: cierra en el servidor la sesión Bearer con la que se pide (una app instalada). La de cookie tiene la suya. */
function salir({ tokenDePeticion, revocar, auditar = () => {} }) {
    return async (req, res, next) => {
        const token = tokenDePeticion(req), datos = req.userTokenData || {};
        if (datos.cookie || !token) return res.status(400).json({ success: false, error: 'Esta sesión se cierra desde la web' });
        try {
            await revocar(idSesion(datos, token), new Date(datos.exp ? datos.exp * 1000 : Date.now() + 30 * 864e5));
            auditar(req);
            res.json({ success: true });
        } catch (e) { next(e); }
    };
}

module.exports = { crear, idSesion, salir };
