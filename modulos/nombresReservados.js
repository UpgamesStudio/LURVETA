'use strict';
// Nombres de usuario liberados (cambio de nombre o cuenta borrada por un admin) quedan reservados 90 días.
// Así nadie hereda las publicaciones, chats ni referencias que siguen ligadas al nombre viejo.
// Quien lo liberó (mismo _id) sí puede recuperarlo.
const mongoose = require('mongoose');

const DIAS = 90;
const Modelo = mongoose.models.NombreReservado || mongoose.model('NombreReservado', new mongoose.Schema({
    _id: String,                       // nombre en minúsculas
    uid: String,                       // _id de la cuenta que lo liberó ('' si se borró)
    hasta: { type: Date, expires: 0 },
}, { collection: 'nombres_reservados', versionKey: false }));

const limpio = n => String(n || '').trim().toLowerCase();

async function reservar(nombre, uid = '', opts = {}) {
    const n = limpio(nombre);
    if (!n) return;
    await Modelo.updateOne({ _id: n }, { $set: { uid: uid ? String(uid) : '', hasta: new Date(Date.now() + DIAS * 864e5) } }, { upsert: true, ...opts });
}

// true si el nombre está reservado para otra cuenta
async function reservado(nombre, uid = '') {
    const r = await Modelo.findOne({ _id: limpio(nombre), hasta: { $gt: new Date() } }).lean();
    return !!r && !(uid && r.uid && r.uid === String(uid));
}

async function liberar(nombre, opts = {}) { await Modelo.deleteOne({ _id: limpio(nombre) }, opts); }

module.exports = { reservar, reservado, liberar, DIAS, Modelo };
