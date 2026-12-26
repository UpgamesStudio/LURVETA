/**
 * Constancia de aceptación de los Términos y la Política de privacidad (colección aceptaciones_legales).
 *
 * Una cuenta acepta en cada inicio de sesión: la constancia guarda la cuenta, la sesión
 * (huella SHA-256 del token con el que se aceptó, nunca el token), la versión, la fecha,
 * la IP y el navegador. Repetir la aceptación en la misma sesión no reemplaza la primera.
 *
 * Quien crea una cuenta también acepta en ese momento: queda una constancia con sesion «registro» y la fecha en que tocó
 * «Crear cuenta», no la de cuando confirmó el correo. Al entrar, la biblioteca se lo vuelve a pedir como a todos.
 */
'use strict';

const crypto = require('crypto');
const Version = require('./versionLegal');

/** Huella de la sesión: la misma que calcula el navegador (SHA-256 del token, hex). */
const huella = token => crypto.createHash('sha256').update(String(token)).digest('hex');

function modelo(mongoose) {
    if (mongoose.models.AceptacionLegal) return mongoose.models.AceptacionLegal;
    const s = new mongoose.Schema({
        usuario:    { type: String, required: true, index: true },
        version:    { type: String, required: true },
        terminos:   { type: String, required: true },
        privacidad: { type: String, required: true },
        sesion:     { type: String, required: true },          // huella del token
        jti:        { type: String, default: '' },              // id de la sesión de cookie, si la hay
        emitida:    { type: Date, default: null },              // cuándo se inició la sesión (iat del token)
        fecha:      { type: Date, required: true },
        ip:         { type: String, default: '' },
        navegador:  { type: String, default: '' },
        origen:     { type: String, default: '' },
    }, { collection: 'aceptaciones_legales', versionKey: false });
    s.index({ usuario: 1, sesion: 1, version: 1 }, { unique: true });
    return mongoose.model('AceptacionLegal', s);
}

/** ¿Esta sesión ya aceptó la versión vigente? → la constancia o null. */
function buscar(Modelo, usuario, token) {
    return Modelo.findOne({ usuario, sesion: huella(token), version: Version.VERSION }).select('fecha version').lean();
}

/** Registra la aceptación explícita de la versión vigente (idempotente por sesión y versión). */
async function registrar(Modelo, { usuario, token, datosToken = {}, ip = '', navegador = '', origen = '' }) {
    const filtro = { usuario, sesion: huella(token), version: Version.VERSION };
    const nueva = {
        terminos: Version.TERMINOS, privacidad: Version.PRIVACIDAD, fecha: new Date(),
        jti: String(datosToken.jti || '').slice(0, 64),
        emitida: Number.isFinite(datosToken.iat) ? new Date(datosToken.iat * 1000) : null,
        ip: String(ip || '').slice(0, 64), navegador: String(navegador || '').slice(0, 300), origen: String(origen || '').slice(0, 120),
    };
    try {
        return await Modelo.findOneAndUpdate(filtro, { $setOnInsert: nueva }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).select('fecha version').lean();
    } catch (e) {
        if (e && e.code === 11000) return buscar(Modelo, usuario, token);   // dos pestañas a la vez: ya quedó la primera
        throw e;
    }
}

/**
 * Lo que la CUENTA ya aceptó, en cualquier sesión, en la web o en la app → { vigente: fecha | null, anterior: versión | null }.
 * El nombre de una cuenta eliminada puede volver a usarse: con `uid` (su ObjectId guarda cuándo se creó) no se hereda lo que
 * aceptó quien lo tuvo antes. Siete días de margen, porque al registrarse se acepta antes de que la cuenta exista.
 */
async function deLaCuenta(Modelo, usuario, uid) {
    const nacio = /^[a-f\d]{24}$/i.test(uid || '') ? parseInt(String(uid).slice(0, 8), 16) * 1000 - 7 * 864e5 : 0;
    const suyas = { usuario, fecha: { $gte: new Date(nacio) } }, ultima = v => Modelo.findOne({ ...suyas, version: v }).sort({ fecha: -1 }).select('fecha version').lean();
    const vigente = await ultima(Version.VERSION);
    return { vigente: vigente?.fecha || null, anterior: vigente ? null : (await ultima({ $ne: Version.VERSION }))?.version || null };
}

/** Lo que manda el formulario de registro → la aceptación por guardar, o null si no aceptó. La versión es la que vio la persona. */
function deRegistro(b, { ip = '', navegador = '' } = {}) {
    const v = b?.acepto === true && typeof b.version === 'string' && /^T(\d{1,3}\.\d{1,3})-P(\d{1,3}\.\d{1,3})$/.exec(b.version);
    return v ? { version: v[0], terminos: v[1], privacidad: v[2], fecha: new Date(), ip: String(ip || '').slice(0, 64), navegador: String(navegador || '').slice(0, 300) } : null;
}
/** La cuenta quedó activa: su aceptación pasa a constancia (repetirla no crea otra). */
async function guardarRegistro(Modelo, usuario, legal) {
    if (!legal?.version) return;   // alta pedida antes de este cambio: la pide la biblioteca al entrar
    const { version, ...datos } = legal;
    await Modelo.updateOne({ usuario, sesion: 'registro', version }, { $setOnInsert: { ...datos, origen: 'registro' } }, { upsert: true });
}

module.exports = { huella, modelo, buscar, registrar, deLaCuenta, deRegistro, guardarRegistro, Version };
