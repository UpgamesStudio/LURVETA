/**
 * Constancia de aceptación de los Términos y la Política de privacidad (colección aceptaciones_legales).
 *
 * Una cuenta acepta en cada inicio de sesión: la constancia guarda la cuenta, la sesión
 * (huella SHA-256 del token con el que se aceptó, nunca el token), la versión, la fecha,
 * la IP y el navegador. Repetir la aceptación en la misma sesión no reemplaza la primera.
 *
 * Quien crea una cuenta también acepta en ese momento: queda una constancia con sesion «registro:<cuenta>» y la fecha en que tocó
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
        uid:        { type: String },                           // identificador de la cuenta; '' = no se sabe de quién era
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
async function registrar(Modelo, { usuario, uid = '', token, datosToken = {}, ip = '', navegador = '', origen = '' }) {
    const filtro = { usuario, sesion: huella(token), version: Version.VERSION };
    const nueva = {
        uid: String(uid || ''), terminos: Version.TERMINOS, privacidad: Version.PRIVACIDAD, fecha: new Date(),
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
 * Cuenta por el nombre Y el identificador: un nombre puede pasar a otra cuenta, y esa no hereda lo que aceptó la anterior.
 */
async function deLaCuenta(Modelo, usuario, uid) {
    if (!uid) return { vigente: null, anterior: null };
    const ultima = v => Modelo.findOne({ usuario, uid: String(uid), version: v }).sort({ fecha: -1 }).select('fecha version').lean();
    const vigente = await ultima(Version.VERSION);
    return { vigente: vigente?.fecha || null, anterior: vigente ? null : (await ultima({ $ne: Version.VERSION }))?.version || null };
}

/**
 * Las constancias de antes de guardar `uid`: se les pone el de la cuenta que hoy tiene el nombre, si ya existía cuando se
 * aceptó y no ha tomado el nombre después (lastUsernameChange). Si no, quedan con uid '' (no se sabe de quién son): se
 * conservan, pero no valen para nadie y se vuelve a pedir.
 * Se hace una sola vez por constancia: así, quien tome después un nombre libre no recibe las viejas. Repetirlo no cambia nada.
 */
async function marcarCuentas(Modelo, Usuario, logger) {
    const nombres = await Modelo.distinct('usuario', { uid: { $exists: false } });
    let puestas = 0, sinDueno = 0;
    for (let i = 0; i < nombres.length; i += 500) {
        const lote = nombres.slice(i, i + 500), sin = { uid: { $exists: false } };
        for (const c of await Usuario.find({ usuario: { $in: lote } }).select('_id usuario lastUsernameChange').lean())
            puestas += (await Modelo.updateMany({ usuario: c.usuario, ...sin, fecha: { $gte: desdeCuando(c) } }, { $set: { uid: String(c._id) } })).modifiedCount;
        sinDueno += (await Modelo.updateMany({ usuario: { $in: lote }, ...sin }, { $set: { uid: '' } })).modifiedCount;
    }
    if (puestas || sinDueno) logger?.info?.(`[legal] constancias con su cuenta: ${puestas} · sin cuenta conocida: ${sinDueno}`);
    return { puestas, sinDueno };
}
/** Cuándo se creó la cuenta: lo dice su propio ObjectId. */
const nacio = id => new Date(parseInt(String(id).slice(0, 8), 16) * 1000);
/** Desde cuándo tiene el nombre de hoy: su último cambio de nombre o, si nunca lo cambió, desde que existe. */
const desdeCuando = c => { const n = nacio(c._id), cambio = new Date(c.lastUsernameChange || 0); return cambio > n ? cambio : n; };

/** Lo que manda el formulario de registro → la aceptación por guardar, o null si no aceptó. La versión es la que vio la persona. */
function deRegistro(b, { ip = '', navegador = '' } = {}) {
    const v = b?.acepto === true && typeof b.version === 'string' && /^T(\d{1,3}\.\d{1,3})-P(\d{1,3}\.\d{1,3})$/.exec(b.version);
    return v ? { version: v[0], terminos: v[1], privacidad: v[2], fecha: new Date(), ip: String(ip || '').slice(0, 64), navegador: String(navegador || '').slice(0, 300) } : null;
}
/** La cuenta { _id, usuario } quedó activa: su aceptación pasa a constancia (repetirla no crea otra). */
async function guardarRegistro(Modelo, { _id, usuario }, legal) {
    if (!legal?.version) return;   // alta pedida antes de este cambio: la pide la biblioteca al entrar
    const { version, ...datos } = legal;
    const uid = String(_id);   // va también en `sesion`: si el nombre fue de otra cuenta, la suya no estorba
    await Modelo.updateOne({ usuario, sesion: `registro:${uid}`, version }, { $setOnInsert: { ...datos, uid, origen: 'registro' } }, { upsert: true });
}

module.exports = { huella, modelo, buscar, registrar, deLaCuenta, marcarCuentas, deRegistro, guardarRegistro, Version };
