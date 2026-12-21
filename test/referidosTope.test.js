/**
 * Referidos: el tope mensual de invitaciones pagadas se respeta aunque varias personas verifiquen su email a la vez
 * (antes cada verificación contaba los pagados por separado y todas pagaban). MongoDB en memoria.
 * Autónomo: `node test/referidosTope.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('referidos'));
    try {
        const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, monedas: Number, ucPromo: Number, cosmeticos: [String], listaNegraAdmin: Boolean, suspendido: Boolean,
            referidoPor: String, referidoEstado: String, referidoEn: Date, referidoPagadoEn: Date, refMes: String, refMesN: Number }, { collection: 'usuarios' }));
        mongoose.model('LiveTx', new mongoose.Schema({}, { strict: false, collection: 'live_transacciones' }));
        await mongoose.connection.collection('config_extras').insertOne({ _id: 'extras', precios: { refInvitador: 20, refInvitado: 10, refMaxMes: 3 } });
        const R = require('../modulos/referidos');
        await Usuario.create({ usuario: 'ana', monedas: 0, ucPromo: 0 });
        const nuevos = Array.from({ length: 8 }, (_, i) => 'n' + i);
        await Usuario.create(nuevos.map(u => ({ usuario: u, monedas: 0, ucPromo: 0, referidoPor: 'ana', referidoEstado: 'pendiente', referidoEn: new Date() })));
        const r = await Promise.all(nuevos.map(u => R.alVerificar(Usuario, u, {})));
        const ana = await Usuario.findOne({ usuario: 'ana' }).lean();
        assert.equal(r.filter(x => x?.pagaInv).length, 3, 'solo 3 verificaciones pagan a quien invita');
        assert.equal(ana.monedas, 60, 'quien invita recibe 3 × 20 Lurs');
        assert.equal(ana.ucPromo, 60, 'como Lurs de regalo');
        assert.equal(await Usuario.countDocuments({ referidoEstado: 'pagado' }), 3);
        assert.equal(await Usuario.countDocuments({ referidoEstado: 'tope' }), 5);
        assert.equal((await Usuario.find({ usuario: { $in: nuevos } }).lean()).every(u => u.monedas === 10), true, 'cada invitado recibe su bienvenida');
        console.log('  ✓ 8 verificaciones a la vez con tope 3: quien invita cobra 3 veces y cada invitado su bienvenida');
        // Lo ya pagado este mes antes del contador cuenta para el tope
        await Usuario.create({ usuario: 'beto', monedas: 0, ucPromo: 0 });
        await Usuario.create([{ usuario: 'p1', referidoPor: 'beto', referidoEstado: 'pagado', referidoPagadoEn: new Date() }, { usuario: 'p2', referidoPor: 'beto', referidoEstado: 'pagado', referidoPagadoEn: new Date() },
            { usuario: 'q1', monedas: 0, referidoPor: 'beto', referidoEstado: 'pendiente' }, { usuario: 'q2', monedas: 0, referidoPor: 'beto', referidoEstado: 'pendiente' }]);
        await R.alVerificar(Usuario, 'q1', {}); await R.alVerificar(Usuario, 'q2', {});
        assert.equal((await Usuario.findOne({ usuario: 'beto' }).lean()).monedas, 20, 'con 2 pagados este mes y tope 3, solo una más paga');
        console.log('  ✓ los pagados del mes antes del contador cuentan para el tope');
        console.log('Referidos (tope mensual atómico): OK');
    } finally { await mongoose.disconnect(); await m.stop(); }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
