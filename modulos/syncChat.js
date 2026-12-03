'use strict';
const { Types } = require('mongoose');
const LIMITE = 300;
function ventana(query, ahora = Date.now()) {
    const desde = Number(query.desde), hasta = Number(query.hasta), fecha = Number(query.paginaFecha);
    const id = String(query.paginaId || '');
    const base = Number.isFinite(desde) && desde > 0 ? Math.min(desde, ahora) : ahora;
    const pagina = Number.isFinite(hasta) && hasta >= base && hasta <= ahora && Number.isFinite(fecha) && fecha >= base - 1500 && fecha <= hasta && /^[a-f0-9]{24}$/i.test(id);
    return { desde: Math.max(0, base - 1500), hasta: pagina ? hasta : ahora, fecha: pagina ? fecha : null, id: pagina ? id : null };
}
async function cambios(Modelo, filtro, query, ahora) {
    const v = ventana(query, ahora);
    // Primer match limita por fechas e identidad; el segundo ordena por fecha real
    // de modificación (incluye mensajes anteriores a la introducción de actualizado).
    const rango = { $gte: new Date(v.desde), $lte: new Date(v.hasta) };
    const pipeline = [
        { $match: { $and: [filtro, { $or: [{ actualizado: rango }, { actualizado: null, fecha: rango }] }] } },
        { $addFields: { _cursorFecha: { $ifNull: ['$actualizado', '$fecha'] } } }
    ];
    if (v.id) pipeline.push({ $match: { $or: [{ _cursorFecha: { $gt: new Date(v.fecha) } }, { _cursorFecha: new Date(v.fecha), _id: { $gt: new Types.ObjectId(v.id) } }] } });
    pipeline.push({ $sort: { _cursorFecha: 1, _id: 1 } }, { $limit: LIMITE + 1 });
    const filas = await Modelo.aggregate(pipeline);
    const mensajes = filas.slice(0, LIMITE), ultima = mensajes[mensajes.length - 1];
    return { mensajes, cursor: v.hasta, pagina: filas.length > LIMITE ? { hasta: v.hasta, paginaFecha: +ultima._cursorFecha, paginaId: String(ultima._id) } : null };
}
function historial(base, antes, id) {
    if (!Number.isFinite(antes) || antes <= 0) return base;
    const fecha = new Date(antes);
    const frontera = /^[a-f0-9]{24}$/i.test(String(id || ''))
        ? { $or: [{ fecha: { $lt: fecha } }, { fecha, _id: { $lt: new Types.ObjectId(id) } }] }
        : { fecha: { $lt: fecha } };
    return { $and: [base, frontera] };
}
module.exports = { ventana, cambios, historial, LIMITE };
