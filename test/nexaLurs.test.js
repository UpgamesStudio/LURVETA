/**
 * Nexa cobrada en Lurs según los tokens (modulos/nexus/tarifa.js): tarifa configurable, Lurs enteros con la
 * fracción acumulada, concurrencia y saldo insuficiente sobre MongoDB real en memoria.
 * Autónomo: `node test/nexaLurs.test.js`.
 */
'use strict';
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const T = require('../modulos/nexus/tarifa');

const ok = t => console.log('  ✓ ' + t);
(async () => {
    // ── Tarifa (sin base de datos) ──
    const def = T.tarifa({});
    assert.deepEqual([def.entrada, def.salida, def.minimo], [200, 400, 1], 'tarifa por defecto (la que eligió Jhonatan: 200 de entrada y 400 de salida)');
    assert.equal(T.costo({ entrada: 1e6, salida: 0 }, def), 200);
    assert.equal(T.costo({ entrada: 0, salida: 1e6 }, def), 400);
    assert.equal(T.costo({ entrada: 6500, salida: 500 }, def), 1.5, 'una respuesta típica cuesta 1,5 Lurs');
    const env = { NEXA_LURS_M_ENTRADA: '50', NEXA_LURS_M_SALIDA: '150', NEXA_LURS_MIN: '2' };
    assert.deepEqual([T.tarifa(env).entrada, T.tarifa(env).salida, T.tarifa(env).minimo], [50, 150, 2], 'la tarifa sale de las variables');
    assert.deepEqual([T.tarifa({ NEXA_LURS_M_ENTRADA: 'x', NEXA_LURS_M_SALIDA: '-3' }).entrada, T.tarifa({ NEXA_LURS_M_SALIDA: '-3' }).salida], [200, 400], 'un valor inválido usa el de defecto');
    assert.equal(T.costo({ entrada: -5, salida: 'a' }, def), 0, 'tokens inválidos no cuestan');
    ok('tarifa configurable: 200 Lurs/M de entrada y 400/M de salida por defecto; una respuesta típica, 1,5 Lurs');
    // Rentabilidad mínima: con el modelo más caro de la cadena (qwen3.8-27b, US$0,80/4,00 por M) sigue cubriendo el costo
    const usdM = (lurs) => lurs * def.lurUsd;
    assert.ok(usdM(def.entrada) > 0.80 && usdM(def.salida) > 4.00, 'cubre el costo de Groq en entrada y salida');
    ok('la tarifa cubre el costo del modelo más caro de Nexa en entrada y en salida');
    assert.equal(T.disponible({ monedas: 10, saldo: 0.1, iaLursAcum: 0.6 }), 14.4, 'disponible = comprados + ganados − lo que se debe');
    assert.equal(T.disponible({ monedas: 10, saldo: 1, solicitudPagoPendiente: true }), 10, 'lo reservado para un retiro no cuenta');

    // ── Cobro sobre MongoDB ──
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexaLurs'));
    try {
        const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, monedas: Number, saldo: Number, listaNegraAdmin: Boolean, solicitudPagoPendiente: Boolean,
            saldoRetenido: Number, ucPromo: Number, comprasAplicadas: { type: [String], default: undefined, select: false } }));
        require('../rutas/live'); const LiveTx = mongoose.model('LiveTx'); await LiveTx.init();
        const ver = u => Usuario.collection.findOne({ usuario: u });
        const silencio = { warn() {}, error() {} };
        const uso = { entrada: 6500, salida: 500 };   // 1,5 Lurs

        // 1. La fracción se acumula y se cobra en Lurs enteros
        await Usuario.create({ usuario: 'ana', monedas: 10, saldo: 0 });
        let r = await T.cobrarUso({ Usuario, LiveTx, usuario: 'ana', uso, logger: silencio, env: {} });
        assert.deepEqual([r.costo, r.cobrados, r.pendiente], [1.5, 1, 0.5]);
        r = await T.cobrarUso({ Usuario, LiveTx, usuario: 'ana', uso, logger: silencio, env: {} });
        assert.equal(r.cobrados, 2); assert.ok(Math.abs(r.pendiente) < 1e-9, 'no queda nada pendiente ' + r.pendiente);
        let a = await ver('ana');
        assert.equal(a.monedas, 7); assert.ok(Math.abs(a.iaLursGastados - 3) < 1e-9);
        const tx = await LiveTx.find({ usuario: 'ana', planId: 'ia:tokens' }).sort({ monedas: 1 }).lean();
        assert.deepEqual(tx.map(t => t.monedas), [1, 2]); assert.equal(tx[0].metodo, 'upcoins'); assert.equal(tx[0].pagoUc.compradas, 1);
        assert.equal((a.ucAbiertos || []).length, 0, 'el cobro queda cerrado');
        ok('dos respuestas de 1,5 → se cobran 1 y luego 2 Lurs enteros, cada uno con su registro (ia:tokens), sin pendiente');

        // 2. Concurrencia: 20 respuestas a la vez no cobran ningún Lur dos veces
        await Usuario.create({ usuario: 'beto', monedas: 100, saldo: 0 });
        await Promise.all(Array.from({ length: 20 }, () => T.cobrarUso({ Usuario, LiveTx, usuario: 'beto', uso, logger: silencio, env: {} })));
        const b = await ver('beto');
        const cobradoTx = (await LiveTx.find({ usuario: 'beto' }).lean()).reduce((n, t) => n + t.monedas, 0);
        assert.equal(100 - b.monedas, cobradoTx, 'lo descontado coincide con los registros');
        assert.ok(Math.abs((100 - b.monedas) + (b.iaLursAcum || 0) - 30) < 1e-6, `cobrado ${100 - b.monedas} + pendiente ${b.iaLursAcum} = 30 (20 × 1,5)`);
        ok('20 respuestas simultáneas: lo cobrado + lo pendiente = exactamente 20 × 1,5 Lurs');

        // 3. Sin saldo para el entero: nada se pierde ni falla, queda como deuda que bloquea el siguiente mensaje con Lurs
        await Usuario.create({ usuario: 'caro', monedas: 0, saldo: 0 });
        r = await T.cobrarUso({ Usuario, LiveTx, usuario: 'caro', uso: { entrada: 0, salida: 1e4 }, logger: silencio, env: {} });   // 4 Lurs
        assert.equal(r.cobrados, 0); assert.equal(r.pendiente, 4);
        const c = await ver('caro');
        assert.equal(c.monedas, 0); assert.ok(T.disponible(c) < 0, 'disponible negativo: no puede empezar otro mensaje con Lurs');
        ok('sin saldo: la respuesta no falla y su costo queda pendiente (bloquea el siguiente mensaje con Lurs)');

        // 4. Los ganados se usan después de los comprados, como cualquier pago con Lurs
        await Usuario.create({ usuario: 'dani', monedas: 0, saldo: 0.1 });   // 5 Lurs ganados
        r = await T.cobrarUso({ Usuario, LiveTx, usuario: 'dani', uso: { entrada: 2e4, salida: 0 }, logger: silencio, env: {} });   // 4 Lurs
        const d = await ver('dani');
        assert.equal(r.cobrados, 4); assert.ok(Math.abs(d.saldo - 0.02) < 1e-9, 'saldo ' + d.saldo);
        ok('con solo Lurs ganados, se cobran de lo ganado (US$0,10 → US$0,02)');
    } finally {
        await mongoose.disconnect(); await m.stop();
    }
    console.log('nexaLurs: todo bien');
})().catch(e => { console.error(e); process.exit(1); });
