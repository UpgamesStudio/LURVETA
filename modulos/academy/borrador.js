'use strict';
const crypto = require('node:crypto');
const DURACION = 10 * 60e3;
async function conBorrador(M, slug, trabajo) {
    const id = crypto.randomUUID(), ahora = new Date();
    const curso = await M.Curso.findOneAndUpdate({ slug, $or: [{ borradorLock: { $in: ['', null] } }, { borradorLockHasta: { $lte: ahora } }] },
        { $set: { borradorLock: id, borradorLockHasta: new Date(+ahora + DURACION) } }, { returnDocument: 'after' }).lean();
    if (!curso) throw Object.assign(new Error('El curso está ocupado o no existe. Reintenta.'), { status: 409 });
    let perdido = false;
    const renovar = async () => {
        const r = await M.Curso.updateOne({ _id: curso._id, borradorLock: id, borradorLockHasta: { $gt: new Date() } }, { $set: { borradorLockHasta: new Date(Date.now() + DURACION) } });
        if (!r.matchedCount) perdido = true;
    };
    const timer = setInterval(() => renovar().catch(() => { perdido = true; }), 30e3); timer.unref?.();
    const comprobar = async () => {
        if (perdido || !(await M.Curso.exists({ _id: curso._id, borradorLock: id, borradorLockHasta: { $gt: new Date() } })))
            throw Object.assign(new Error('Se perdió el bloqueo del borrador. Reintenta.'), { status: 409 });
    };
    try { await comprobar(); return await trabajo({ id, comprobar, curso }); }
    finally { clearInterval(timer); await M.Curso.updateOne({ _id: curso._id, borradorLock: id }, { $unset: { borradorLock: '', borradorLockHasta: '' } }); }
}
module.exports = { conBorrador };
