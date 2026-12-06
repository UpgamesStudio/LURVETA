'use strict';
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const L = require('../modulos/creadorLedger');

(async () => {
    const mongo = await MongoMemoryServer.create();
    try {
        await mongoose.connect(mongo.getUri('ledger'));
        const U = mongoose.model('LedgerCuentaTest', new mongoose.Schema({ usuario: String, saldo: Number, saldoRetenido: Number, monedas: Number, creadorOperacion: mongoose.Schema.Types.Mixed }));
        const T = mongoose.model('LedgerTxTest', new mongoose.Schema({
            destinatario: String, creadorUsd: Number, retirableUsd: Number, creadorUc: Number,
            estado: String, creadorEstado: String, creadorPendiente: Boolean, creadorIncidencia: mongoose.Schema.Types.Mixed
        }));
        await U.create({ usuario: 'creador', saldo: 0, saldoRetenido: 0, monedas: 0 });
        const cuenta = () => U.findOne({ usuario: 'creador' }).lean();
        const crear = (estado = 'retenida', extra = {}) => T.create({ destinatario: 'creador', creadorUsd: 1, retirableUsd: 0.4, creadorUc: 30, estado, creadorEstado: 'pendiente', creadorPendiente: true, ...extra });
        // Corte entre la actualización atómica del saldo y el acuse en la transacción.
        const tx = await crear();
        const update = T.updateOne;
        T.updateOne = async function (...args) {
            if (Array.isArray(args[1])) { delete T.updateOne; throw new Error('corte después del abono'); }
            return update.apply(this, args);
        };
        try { await assert.rejects(L.conciliar(U, T, tx), /corte después/); }
        finally { delete T.updateOne; }
        let c = await cuenta();
        assert.equal(c.saldoRetenido, 0.4); assert.equal(c.monedas, 30);
        assert.equal(c.creadorOperacion.etapa, 'aplicada');
        assert.equal((await T.findById(tx._id).lean()).creadorEstado, 'pendiente');
        await Promise.all(Array.from({ length: 4 }, () => L.conciliar(U, T, tx)));
        c = await cuenta();
        assert.equal(c.saldoRetenido, 0.4); assert.equal(c.monedas, 30); assert.ok(!c.creadorOperacion);
        assert.equal((await T.findById(tx._id).lean()).creadorPendiente, false);
        // Liberación exactamente una vez; no retirar la parte comprada.
        await Promise.all(Array.from({ length: 4 }, () => L.cambiarEstado(U, T, { _id: tx._id, estado: 'retenida' }, 'liberada')));
        c = await cuenta(); assert.equal(c.saldo, 0.4); assert.equal(c.saldoRetenido, 0); assert.equal(c.monedas, 30);
        // Contracargo posterior: no quitar ingresos consolidados sin una decisión financiera.
        await L.cambiarEstado(U, T, { _id: tx._id, estado: 'liberada' }, 'revertida');
        const t = await T.findById(tx._id).lean();
        c = await cuenta(); assert.equal(c.saldo, 0.4); assert.equal(c.monedas, 30);
        assert.equal(t.creadorEstado, 'revertida'); assert.equal(t.creadorPendiente, false);
        assert.equal(t.creadorIncidencia.estado, 'abierta'); assert.equal(t.creadorIncidencia.usd, 0.4); assert.equal(t.creadorIncidencia.uc, 30);
        // Reversión antes del abono no acredita nada.
        const cancelado = await crear();
        await L.cambiarEstado(U, T, { _id: cancelado._id, estado: 'retenida' }, 'revertida');
        await L.conciliar(U, T, cancelado);
        c = await cuenta(); assert.equal(c.saldoRetenido, 0); assert.equal(c.monedas, 30);
        // Reversión de una retención ya abonada.
        const retenido = await crear();
        await L.conciliar(U, T, retenido);
        await L.cambiarEstado(U, T, { _id: retenido._id, estado: 'retenida' }, 'revertida');
        c = await cuenta(); assert.equal(c.saldoRetenido, 0); assert.equal(c.monedas, 30);
        // Registro antiguo: la liberación no acredita dos veces las monedas históricas.
        await U.updateOne({ usuario: 'creador' }, { $set: { saldoRetenido: 0.5 } });
        const historico = await T.create({ destinatario: 'creador', creadorUsd: 0.5, estado: 'retenida' });
        await L.cambiarEstado(U, T, { _id: historico._id, estado: 'retenida' }, 'liberada');
        c = await cuenta(); assert.ok(Math.abs(c.saldo - 0.9) < 1e-9); assert.equal(c.saldoRetenido, 0); assert.equal(c.monedas, 30);
        console.log('  ✓ ledger creador: corte, concurrencia, liberación, contracargo, legado y conservación');
    } finally { await mongoose.disconnect(); await mongo.stop(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
