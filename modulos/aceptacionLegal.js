/**
 * Constancia de aceptación de los Términos y la Política de privacidad (colección aceptaciones_legales).
 *
 * Una cuenta acepta en cada inicio de sesión: la constancia guarda la cuenta, la sesión
 * (huella SHA-256 del token con el que se aceptó, nunca el token), la versión, la fecha,
 * la IP y el navegador. Repetir la aceptación en la misma sesión no reemplaza la primera.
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
    // Conservación limitada de constancias: también cubre los registros existentes.
    s.index({ fecha: 1 }, { expireAfterSeconds: 5 * 365 * 24 * 60 * 60 });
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
        return await Modelo.findOneAndUpdate(filtro, { $setOnInsert: nueva }, { upsert: true, new: true, setDefaultsOnInsert: true }).select('fecha version').lean();
    } catch (e) {
        if (e && e.code === 11000) return buscar(Modelo, usuario, token);   // dos pestañas a la vez: ya quedó la primera
        throw e;
    }
}

module.exports = { huella, modelo, buscar, registrar, Version };
