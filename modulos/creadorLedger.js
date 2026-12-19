'use strict';
// Recuperación de abonos a creadores sin transacciones multi-documento.
// El saldo y la fase de la operación se escriben atómicamente en el mismo usuario.
// El registro de LiveTx confirma esa fase antes de liberar el slot. Un token nuevo por adquisición
// impide que un proceso atrasado vuelva a aplicar una operación cuyo slot ya fue reutilizado.
const crypto = require('node:crypto');
const CAMPO = 'creadorOperacion';
const saldo = campo => ({ $max: [0, { $ifNull: ['$' + campo, 0] }] });
const menos = (campo, n) => ({ $max: [0, { $subtract: [saldo(campo), n] }] });
const literal = x => ({ $literal: x });
const estados = new Set(['pendiente', 'retenida', 'liberada', 'revertida']);
const parte = tx => Math.max(0, Number(tx.retirableUsd ?? tx.creadorUsd ?? 0));
const monedas = tx => Math.max(0, Number(tx.creadorUc || 0));
const campos = tx => ({ _id: tx._id, destinatario: tx.destinatario });
const slotFiltro = (id, token, etapa) => ({ _id: id, [CAMPO + '.token']: token, [CAMPO + '.etapa']: etapa });
function cambios(tx) {
    const de = tx.creadorEstado, a = tx.estado;
    if (!estados.has(de) || !estados.has(a) || a === 'pendiente') throw new Error('Estado de abono no admitido');
    const usd = parte(tx), uc = monedas(tx), set = {}, falta = {};
    if (!Number.isFinite(usd) || !Number.isFinite(uc)) throw new Error('Importe de creador inválido');
    if (de === a || de === 'revertida' || (de === 'liberada' && a === 'retenida')) return { set, falta, a: de };
    if (de === 'pendiente' && a !== 'revertida') {
        const k = a === 'retenida' ? 'saldoRetenido' : 'saldo';
        set[k] = { $add: [saldo(k), usd] };
        set.monedas = { $add: [saldo('monedas'), uc] };
        if (uc) set.ucPromo = { $add: [saldo('ucPromo'), uc] };   // F3: lo no retirable no se vuelve dinero al regalarlo otra vez
    } else if (de === 'retenida' && a === 'liberada') {
        const disponible = { $min: [saldo('saldoRetenido'), usd] };
        set.saldoRetenido = menos('saldoRetenido', usd);
        set.saldo = { $add: [saldo('saldo'), disponible] };
        falta.usd = { $max: [0, { $subtract: [usd, disponible] }] };
    } else if (de === 'retenida' && a === 'revertida') {
        set.saldoRetenido = menos('saldoRetenido', usd);
        // La fracción no retirable se abonó de inmediato, puede estar gastada. Registrar déficit, no crear deuda.
        set.monedas = menos('monedas', uc);
        if (uc) set.ucPromo = menos('ucPromo', uc);
        falta.usd = { $max: [0, { $subtract: [usd, saldo('saldoRetenido')] }] };
        falta.uc = { $max: [0, { $subtract: [uc, saldo('monedas')] }] };
    } else if (de === 'liberada' && a === 'revertida') {
        // Un retiro pudo estar reservado o pagado. No tocar saldos consolidados sin revisión financiera.
        falta.usd = usd;
        falta.uc = uc;
    }
    return { set, falta, a };
}
async function terminar(Usuario, LiveTx, id, token) {
    const U = Usuario.collection;
    let cuenta = await U.findOne({ _id: id, [CAMPO + '.token']: token }, { projection: { [CAMPO]: 1 } });
    if (!cuenta) return;
    let op = cuenta[CAMPO];
    if (op.etapa === 'reservada') {
        const tx = await LiveTx.findById(op.txId).lean();
        if (!tx || !tx.creadorEstado) {
            // No se aplicó nada. No acreditar un registro eliminado o no gestionado.
            await U.updateOne(slotFiltro(id, token, 'reservada'), { $unset: { [CAMPO]: '' } });
            return;
        }
        const c = cambios(tx);
        await U.updateOne(slotFiltro(id, token, 'reservada'), [{ $set: {
            ...c.set,
            [CAMPO + '.etapa']: 'aplicada',
            [CAMPO + '.de']: literal(tx.creadorEstado),
            [CAMPO + '.a']: literal(c.a),
            [CAMPO + '.faltaUsd']: c.falta.usd ?? 0,
            [CAMPO + '.faltaUc']: c.falta.uc ?? 0,
        } }], { updatePipeline: true });
        cuenta = await U.findOne({ _id: id, [CAMPO + '.token']: token }, { projection: { [CAMPO]: 1 } });
        if (!cuenta) return;
        op = cuenta[CAMPO];
    }
    if (op.etapa !== 'aplicada') throw new Error('Fase de operación no admitida');
    const tx = await LiveTx.findById(op.txId).lean();
    if (!tx) throw new Error('Abono aplicado sin registro de origen; requiere conciliación');
    const set = { creadorEstado: literal(op.a), creadorPendiente: { $ne: ['$estado', literal(op.a)] } };
    if (op.faltaUsd > 0 || op.faltaUc > 0) set.creadorIncidencia = literal({ estado: 'abierta', desde: op.de, hasta: op.a, usd: op.faltaUsd || 0, uc: op.faltaUc || 0, fecha: new Date() });
    await LiveTx.updateOne({ _id: tx._id, creadorEstado: op.de }, [{ $set: set }], { updatePipeline: true });
    const confirmado = await LiveTx.findById(op.txId).select('creadorEstado').lean();
    // Si otro proceso ya confirmó y avanzó, nunca rebajar su estado ni borrar un token nuevo.
    if (!confirmado || confirmado.creadorEstado === op.de && op.de !== op.a) throw new Error('No se confirmó el abono; se reintentará');
    await U.updateOne(slotFiltro(id, token, 'aplicada'), { $unset: { [CAMPO]: '' } });
}
async function conciliar(Usuario, LiveTx, tx) {
    if (!tx?.creadorEstado) return;
    const U = Usuario.collection;
    for (let i = 0; i < 12; i++) {
        const actual = await LiveTx.findById(tx._id).lean();
        if (!actual?.creadorEstado) return;
        const cuenta = await U.findOne({ usuario: actual.destinatario }, { projection: { [CAMPO]: 1 } });
        if (!cuenta) throw new Error('Destinatario de abono no disponible');
        if (cuenta[CAMPO]?.token) { await terminar(Usuario, LiveTx, cuenta._id, cuenta[CAMPO].token); continue; }
        if (actual.estado === actual.creadorEstado) {
            await LiveTx.updateOne({ ...campos(actual), estado: actual.estado, creadorEstado: actual.estado }, { $set: { creadorPendiente: false } });
            return;
        }
        const token = crypto.randomUUID();
        const r = await U.updateOne({ _id: cuenta._id, [CAMPO + '.token']: { $exists: false } }, { $set: { [CAMPO]: { token, txId: String(actual._id), etapa: 'reservada' } } });
        if (r.modifiedCount) await terminar(Usuario, LiveTx, cuenta._id, token);
    }
    throw new Error('Abono en conciliación; se reintentará');
}
// Convertir transacciones antiguas únicamente en su transición normal. Se presupone su abono anterior,
// como antes; no se acredita retroactivamente ni se reclasifican ingresos históricos.
async function cambiarEstado(Usuario, LiveTx, filtro, estado) {
    const tx = await LiveTx.findOneAndUpdate(filtro, [{ $set: {
        creadorEstado: { $ifNull: ['$creadorEstado', '$estado'] },
        estado: literal(estado), creadorPendiente: true,
    } }], { updatePipeline: true, returnDocument: 'after' }).lean();
    if (!tx) return null;
    await conciliar(Usuario, LiveTx, tx);
    return tx;
}
module.exports = { conciliar, terminar, cambiarEstado, cambios };
