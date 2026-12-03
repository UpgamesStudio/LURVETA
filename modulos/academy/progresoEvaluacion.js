'use strict';
// Resultado y actualización de progreso pueden confirmarse por separado. La
// marca de intento se escribe junto con el contador para permitir reintentos.
async function aplicar(M, i) {
    if (!i || i.estado !== 'enviado' || !i.progresoPendiente) return;
    const base = { usuario: i.usuario, cursoId: i.cursoId };
    const marca = String(i._id), k = 'evaluaciones.' + i.moduloClave;
    const fecha = i.enviadoEn || new Date();
    try { await M.Progreso.updateOne(base, { $setOnInsert: { iniciado: fecha } }, { upsert: true }); }
    catch (e) { if (e.code !== 11000) throw e; }
    const r = await M.Progreso.updateOne({ ...base, intentosAplicados: { $ne: marca } }, {
        $max: { [k+'.mejor']: i.nota, [k+'.ultimo']: fecha, actualizado: fecha },
        $inc: { [k+'.intentos']: 1 }, $addToSet: { intentosAplicados: marca },
        ...(i.aprobado ? { $set: { [k+'.aprobado']: true } } : {})
    });
    if (!r.matchedCount && !(await M.Progreso.exists({ ...base, intentosAplicados: marca }))) throw new Error('Progreso no actualizado');
    await M.Intento.updateOne({ _id: i._id, progresoPendiente: true }, { $set: { progresoPendiente: false, progresoReintento: null } });
}
async function recuperar(M, logger = console) {
    const filas = await M.Intento.find({ estado: 'enviado', progresoPendiente: true, $or: [{ progresoReintento: null }, { progresoReintento: { $lte: new Date() } }] }).sort({ progresoReintento: 1, _id: 1 }).limit(100).lean();
    for (const i of filas) {
        try { await aplicar(M, i); }
        catch (e) {
            logger.warn?.('[academy] progreso pendiente '+i._id+': '+e.message);
            await M.Intento.updateOne({ _id: i._id, progresoPendiente: true }, { $set: { progresoReintento: new Date(Date.now()+5*60000) } });
        }
    }
}
module.exports = { aplicar, recuperar };
