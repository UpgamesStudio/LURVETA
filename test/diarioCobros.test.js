/**
 * Shield Fase D · atomicidad económica sin transacciones: diario de cobros de UpCoins y reversión recuperable de
 * compras (modulos/upcoins.js). Simula caídas del proceso entre etapas, reintentos y concurrencia sobre MongoDB real
 * en memoria. Autónomo: `node test/diarioCobros.test.js`.
 */
'use strict';
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const UC = require('../modulos/upcoins');

const ok = t => console.log('  ✓ ' + t);
(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('diario'));
    try {
        // Esquema mínimo y SIN ucAbiertos: el diario no depende de que el modelo lo declare
        const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, monedas: Number, saldo: Number, listaNegraAdmin: Boolean, solicitudPagoPendiente: Boolean,
            saldoRetenido: Number, comprasAplicadas: { type: [String], default: undefined, select: false } }));
        require('../rutas/live'); const LiveTx = mongoose.model('LiveTx'); await LiveTx.init();
        const ver = async u => Usuario.collection.findOne({ usuario: u });
        const nuevo = (usuario, monedas, saldo) => Usuario.create({ usuario, monedas, saldo });
        const silencio = { warn() {}, error() {} };

        // 1. Una ref = un cobro, aunque lleguen 12 a la vez; el apunte guarda de qué clase salió cada UpCoin
        await nuevo('ana', 30, 2);   // 30 comprados + US$2 ganados (100 UC)
        const r = await Promise.all(Array.from({ length: 12 }, () => UC.cobrar(Usuario, 'ana', 50, { diario: 'regalo:ana:clave0001' })));
        assert.equal(r.filter(Boolean).length, 1, 'un solo cobro');
        let a = await ver('ana');
        assert.equal(a.monedas, 0); assert.ok(Math.abs(a.saldo - 1.6) < 1e-9, 'saldo ' + a.saldo);
        assert.equal(a.ucAbiertos.length, 1); assert.deepEqual([a.ucAbiertos[0].c, a.ucAbiertos[0].g], [30, 20]);
        assert.equal(await UC.hayCobroAbierto(Usuario, 'ana', 'regalo:ana:clave0001'), true);
        ok('12 cobros simultáneos con la misma ref → uno solo; el apunte registra 30 comprados + 20 ganados');

        // 2. Caída entre el cobro y el registro: la recuperación devuelve exactamente lo cobrado, a su clase, una vez
        assert.deepEqual(await UC.recuperarCobros(Usuario, LiveTx, { minMs: 60000, logger: silencio }), { cerrados: 0, devueltos: 0 }, 'un cobro reciente no se toca (puede estar en curso)');
        const dev = await Promise.all([1, 2, 3, 4].map(() => UC.recuperarCobros(Usuario, LiveTx, { minMs: 0, logger: silencio })));
        assert.equal(dev.reduce((n, x) => n + x.devueltos, 0), 1, 'una sola devolución aunque corran 4 recuperaciones');
        a = await ver('ana');
        assert.equal(a.monedas, 30); assert.ok(Math.abs(a.saldo - 2) < 1e-9); assert.equal(a.ucAbiertos.length, 0);
        assert.deepEqual(await UC.recuperarCobros(Usuario, LiveTx, { minMs: 0, logger: silencio }), { cerrados: 0, devueltos: 0 });
        ok('caída antes del registro → devolución exacta (comprados a comprados, ganados a ganados), una sola vez');

        // 2b. F3 · UpCoins de promoción: se gastan primero, el apunte lo registra y deshacer los devuelve marcados como promo
        await Usuario.collection.insertOne({ usuario: 'promo1', monedas: 30, ucPromo: 20, saldo: 1 });   // 10 comprados + 20 promo + 50 ganados
        const cd = await UC.cobrar(Usuario, 'promo1', 40, { diario: 'regalo:promo1:clave0009' });
        assert.deepEqual(cd, { deCompradas: 30, deGanadas: 10, dePromo: 20 });
        let dd = await ver('promo1');
        assert.deepEqual([dd.monedas, dd.ucPromo, dd.ucAbiertos[0].p], [0, 0, 20]);
        assert.equal(await UC.deshacerCobro(Usuario, 'promo1', 'regalo:promo1:clave0009'), true);
        dd = await ver('promo1'); assert.deepEqual([dd.monedas, dd.ucPromo], [30, 20]); assert.ok(Math.abs(dd.saldo - 1) < 1e-9);
        const cd2 = await UC.cobrar(Usuario, 'promo1', 15);
        assert.deepEqual(cd2, { deCompradas: 15, deGanadas: 0, dePromo: 15 });
        dd = await ver('promo1'); assert.deepEqual([dd.monedas, dd.ucPromo], [15, 5], 'sin diario también');
        await UC.devolver(Usuario, 'promo1', cd2);
        dd = await ver('promo1'); assert.deepEqual([dd.monedas, dd.ucPromo], [30, 20], 'devolver restaura cada clase');
        await nuevo('ester', 10, 0);
        assert.deepEqual(await UC.cobrar(Usuario, 'ester', 5), { deCompradas: 5, deGanadas: 0 }, 'sin promo el resultado no cambia');
        assert.equal((await ver('ester')).ucPromo, undefined, 'y no crea el campo');
        ok('promo: se gasta primero; deshacer y devolver la restauran exacta');

        // 3. Caída entre el registro y el cierre: el cobro es válido; se cierra el apunte y NO se devuelve
        await nuevo('beto', 100, 0);
        assert.ok(await UC.cobrar(Usuario, 'beto', 40, { diario: 'apoyo:beto:clave0002' }));
        await LiveTx.create({ tipo: 'regalo', usuario: 'beto', destinatario: 'crea', monedas: 40, usd: 0.8, ref: 'apoyo:beto:clave0002', estado: 'liberada' });
        assert.deepEqual(await UC.recuperarCobros(Usuario, LiveTx, { minMs: 0, logger: silencio }), { cerrados: 1, devueltos: 0 });
        let b = await ver('beto'); assert.equal(b.monedas, 60); assert.equal(b.ucAbiertos.length, 0);
        // …y tras cerrar, repetir la misma ref cobra de nuevo pero el registro único lo delata: se deshace exacto
        assert.ok(await UC.cobrar(Usuario, 'beto', 40, { diario: 'apoyo:beto:clave0002' }));
        await assert.rejects(LiveTx.create({ tipo: 'regalo', usuario: 'beto', monedas: 40, usd: 0.8, ref: 'apoyo:beto:clave0002' }), e => e.code === 11000);
        const des = await Promise.all([1, 2, 3].map(() => UC.deshacerCobro(Usuario, 'beto', 'apoyo:beto:clave0002')));
        assert.equal(des.filter(Boolean).length, 1);
        b = await ver('beto'); assert.equal(b.monedas, 60, 'ni débito duplicado ni saldo perdido');
        ok('caída después del registro → apunte cerrado sin devolver; duplicado tardío → se deshace una sola vez');

        // 3b. Entrega a medias (registro creado, `acreditada: false`): se anula el registro y se devuelve el cobro, una vez;
        //     entregarUnaVez ya no puede entregarla después (ni con otro producto en la misma clave)
        await nuevo('celia', 100, 0);
        assert.ok(await UC.cobrar(Usuario, 'celia', 70, { diario: 'upcoins:celia:clave0003' }));
        await LiveTx.create({ tipo: 'compra', usuario: 'celia', monedas: 0, usd: 1.4, ref: 'upcoins:celia:clave0003', metodo: 'upcoins', estado: 'completada', acreditada: false });
        const res = await Promise.all([1, 2, 3].map(() => UC.resolverCobro(Usuario, LiveTx, 'celia', 'upcoins:celia:clave0003')));
        assert.equal(res.filter(x => x === 'devuelto').length, 1, 'una sola devolución');
        assert.equal((await ver('celia')).monedas, 100); assert.equal((await LiveTx.findOne({ ref: 'upcoins:celia:clave0003' }).lean()).estado, 'revertida');
        let entregas = 0;
        const e2 = await UC.entregarUnaVez(LiveTx, { tipo: 'compra', usuario: 'celia', monedas: 0, usd: 99, ref: 'upcoins:celia:clave0003', metodo: 'upcoins', estado: 'completada' }, () => { entregas++; });
        assert.equal(e2.repetida, true); assert.equal(entregas, 0, 'un registro anulado no se entrega');
        ok('entrega a medias → registro anulado y cobro devuelto una sola vez; la misma clave ya no entrega nada');

        // 3c. Entrega aplicada (marca en la cuenta) pero sin anotar: se anota y se cierra; NO se devuelve
        await nuevo('dora', 100, 0);
        assert.ok(await UC.cobrar(Usuario, 'dora', 70, { diario: 'upcoins:dora:clave0004' }));
        await LiveTx.create({ tipo: 'compra', usuario: 'dora', monedas: 0, usd: 1.4, ref: 'upcoins:dora:clave0004', metodo: 'upcoins', estado: 'completada', acreditada: false });
        await Usuario.updateOne({ usuario: 'dora' }, { $push: { comprasAplicadas: 'upcoins:dora:clave0004' } });
        assert.equal(await UC.resolverCobro(Usuario, LiveTx, 'dora', 'upcoins:dora:clave0004'), 'cerrado');
        assert.equal((await ver('dora')).monedas, 30, 'el cobro se mantiene'); assert.equal((await LiveTx.findOne({ ref: 'upcoins:dora:clave0004' }).lean()).acreditada, true);
        ok('entrega aplicada pero sin anotar → se anota y se cierra, sin devolver');

        // 4. Sin saldo no hay apunte; cuenta restringida tampoco
        await nuevo('caro', 5, 0);
        assert.equal(await UC.cobrar(Usuario, 'caro', 50, { diario: 'regalo:caro:clave0003' }), null);
        assert.equal(await UC.hayCobroAbierto(Usuario, 'caro', 'regalo:caro:clave0003'), false);
        assert.equal((await ver('caro')).monedas, 5);
        ok('sin UpCoins suficientes: ni cobro ni apunte');

        // 5. Reembolso de un paquete: caída a medias → el reintento termina sin descontar dos veces
        await nuevo('dani', 300, 0);
        const compra = (await LiveTx.create({ tipo: 'compra', usuario: 'dani', monedas: 250, usd: 5.49, ref: 'mp:9001', captureId: 'mp:9001', estado: 'completada' })).toObject();
        await assert.rejects(UC.revertirCompra(Usuario, LiveTx, compra, { motivo: 'prueba', despues: async () => { throw new Error('caída simulada'); } }), /caída simulada/);
        let tx = await LiveTx.findById(compra._id).lean();
        assert.equal(tx.estado, 'completada'); assert.equal(tx.reversionPendiente, true, 'queda anotada para recuperarla');
        assert.equal((await ver('dani')).monedas, 50, 'las monedas ya se descontaron');
        await Promise.all([1, 2, 3].map(() => UC.revertirCompra(Usuario, LiveTx, compra, { motivo: 'prueba', sancionar: true })));
        tx = await LiveTx.findById(compra._id).lean();
        assert.equal(tx.estado, 'revertida'); assert.equal(tx.reversionPendiente, false);
        const d = await ver('dani'); assert.equal(d.monedas, 50, 'un solo descuento tras 4 ejecuciones'); assert.equal(d.listaNegraAdmin, true);
        ok('reembolso interrumpido → pendiente; 3 reintentos simultáneos lo cierran con un único descuento');

        console.log('Diario de cobros: todo bien.');
    } catch (e) { console.error(e); process.exitCode = 1; }
    finally { await mongoose.disconnect(); await m.stop(); }
})();
