/**
 * Shield Fase D · publicidad pendiente y conciliación (modulos/publicidad.js) sobre MongoDB real en memoria:
 * (solo histórico: ya no se apunta publicidad nueva) lo ganado por publicidad no es retirable hasta conciliarlo; la liberación es proporcional, única y reanudable.
 * Autónomo: `node test/publicidad.test.js`.
 */
'use strict';
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const P = require('../modulos/publicidad');

const ok = t => console.log('  ✓ ' + t);
const cerca = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m}: ${a} ≠ ${b}`);
(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('publicidad'));
    try {
        const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, saldo: Number, comprasAplicadas: { type: [String], default: undefined, select: false } }));
        const pend = mongoose.connection.collection('publicidad_pendiente');
        const saldo = async u => (await Usuario.collection.findOne({ usuario: u })).saldo;
        await Usuario.create([{ usuario: 'ana', saldo: 1 }, { usuario: 'beto', saldo: 0 }]);
        const hoy = new Date().toISOString().slice(0, 10), ayer = new Date(Date.now() - 864e5).toISOString().slice(0, 10);

        // 1. Corte publicitario: ya no existe forma de apuntar publicidad nueva; lo histórico pendiente se sigue consultando
        assert.equal(P.abonar, undefined, 'no hay abonos nuevos de publicidad');
        await pend.insertOne({ usuario: 'ana', dia: hoy, usd: 0.08, n: 40, estado: 'pendiente' });
        cerca(await saldo('ana'), 1, 'saldo de ana intacto'); cerca(await P.pendienteDe('ana'), 0.08, 'pendiente de ana');
        ok('corte publicitario: sin abonos nuevos; lo histórico pendiente se conserva y no es saldo retirable');

        // 2. El día en curso y las cifras inválidas no se concilian
        await assert.rejects(P.conciliar(Usuario, { dia: hoy, impresiones: 100 }), /cerrados/);
        await assert.rejects(P.conciliar(Usuario, { dia: ayer, impresiones: -1 }), /Impresiones/);
        await assert.rejects(P.conciliar(Usuario, { dia: 'ayer', impresiones: 1 }), /Día/);
        ok('no se concilia el día en curso ni con cifras inválidas');

        // 3. Conciliación proporcional: el proveedor informa 20 impresiones para 41 visualizaciones apuntadas
        await pend.deleteMany({});
        await pend.insertMany([{ _id: 'apunte-ana', usuario: 'ana', dia: ayer, usd: 0.08, n: 40, estado: 'pendiente' }, { usuario: 'beto', dia: ayer, usd: 0.002, n: 1, estado: 'pendiente' }, { usuario: 'renombrada', dia: ayer, usd: 0.5, n: 0, estado: 'pendiente' }]);
        // Caída a medias: informe registrado y ana abonada, pero su apunte sigue pendiente y beto sin abonar
        await mongoose.connection.collection('publicidad_informes').insertOne({ _id: ayer, impresiones: 20, fecha: new Date(), visualizaciones: 41, factor: 20 / 41 });
        const pagaAna = Math.round(0.08 * 20 / 41 * 1e6) / 1e6;
        await Usuario.updateOne({ usuario: 'ana' }, { $inc: { saldo: pagaAna }, $push: { comprasAplicadas: 'pub:apunte-ana' } });
        // Reintentos simultáneos (arranque + admin repitiendo con OTRAS cifras): un solo abono y las cifras originales
        const rs = await Promise.all([P.reanudar(Usuario), P.conciliar(Usuario, { dia: ayer, impresiones: 9999 }), P.conciliar(Usuario, { dia: ayer, impresiones: 9999 })]);
        assert.equal(rs[1].repetido, true); assert.equal(rs[1].impresiones, 20, 'un día no se re-informa con otras cifras');
        cerca(await saldo('ana'), 1 + pagaAna, 'ana cobra una sola vez');
        cerca(await saldo('beto'), Math.round(0.002 * 20 / 41 * 1e6) / 1e6, 'beto cobra su proporción');
        const huerfano = await pend.findOne({ usuario: 'renombrada' }); assert.equal(huerfano.liberadoUsd, 0, 'sin cuenta con ese nombre no se abona a nadie');
        const a = await pend.findOne({ _id: 'apunte-ana' });
        assert.equal(a.estado, 'conciliado'); cerca(a.liberadoUsd + a.anuladoUsd, 0.08, 'liberado + anulado = apuntado');
        assert.equal(await P.pendienteDe('ana'), 0);
        assert.equal((await P.resumen()).informes[0].completo, true);
        ok('caída a medias + 3 reintentos simultáneos → cada creador cobra una vez su proporción (20/41); el resto se anula');

        console.log('Publicidad pendiente: todo bien.');
    } catch (e) { console.error(e); process.exitCode = 1; }
    finally { await mongoose.disconnect(); await m.stop(); }
})();
