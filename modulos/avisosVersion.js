/**
 * Alertas de actualización (gratis para todos): cuando el creador cambia el enlace de una publicación, quienes la
 * guardaron en favoritos reciben UN aviso, pero solo cuando el enlace nuevo ya pasó la revisión (aprobada y `online`).
 * Así el aviso nunca lleva a un enlace sin revisar. Como mucho, un aviso por publicación cada `ESPERA_MS`.
 * Quien no quiera recibirlos lo desactiva en Notificaciones → «Publicaciones», o quita la publicación de favoritos.
 *
 * Al editar: `marcar(updates)` añade `actualizacionPendiente`. Un trabajo periódico llama a `procesar()`.
 */
'use strict';

const ESPERA_MS = 24 * 3600e3;
const LOTE = 50;

/** Pone la marca en el $set de la edición si el enlace cambió. */
const marcar = (updates, item) => {
    if (updates.link !== undefined && String(updates.link).trim() !== String(item.link || '').trim() && item.category !== 'Video') updates.actualizacionPendiente = true;
    return updates;
};

/** Avisa de las actualizaciones ya revisadas. → nº de publicaciones avisadas. */
async function procesar({ Juego, Favorito, Notificacion, ahora = new Date() }) {
    const listos = await Juego.find({ actualizacionPendiente: true, status: 'aprobado', linkStatus: 'online' }).select('_id').limit(LOTE).lean();
    let n = 0;
    for (const { _id } of listos) {
        // Reclamo atómico: dos servidores no avisan dos veces, y respeta la espera entre avisos
        const j = await Juego.findOneAndUpdate(
            { _id, actualizacionPendiente: true, status: 'aprobado', linkStatus: 'online', $or: [{ avisoActualizacionEn: null }, { avisoActualizacionEn: { $lte: new Date(+ahora - ESPERA_MS) } }] },
            { $set: { actualizacionPendiente: false, avisoActualizacionEn: ahora } }, { returnDocument: 'after' }).select('usuario title image').lean();
        if (!j) continue;
        const quienes = (await Favorito.distinct('usuario', { itemId: _id })).filter(u => u && u !== j.usuario);
        if (quienes.length) await Notificacion.insertMany(quienes.map(destinatario => ({ destinatario, tipo: 'actualizacion', emisor: j.usuario,
            itemId: String(_id), itemTitle: j.title || '', itemImage: j.image || '', leida: false, fecha: ahora })), { ordered: false });
        n++;
    }
    return n;
}

module.exports = { marcar, procesar, ESPERA_MS };
