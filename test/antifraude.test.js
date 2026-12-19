/**
 * F3 · antifraude de Lurs (modulos/antifraude.js + hook de LiveTx en rutas/live.js) con MongoDB en memoria.
 *  - Apagada (sin UC_ANTIFRAUDE): los abonos no cambian.
 *  - Lo pagado con Lurs comprados madura 120 días desde la última compra con dinero del pagador.
 *  - Cuentas vinculadas, tope diario y pagador nuevo → revisión humana (sin fecha de liberación).
 *  - Pagado solo con Lurs ganados: retención normal.
 *  - Retiro con más del 50 % de Lurs comprados de 1–2 pagadores → señales; incidencia abierta → bloqueo.
 * Autónomo: `node test/antifraude.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const AF = require('../modulos/antifraude');
const { TxSchema } = require('../rutas/live');

const DIA = 864e5;
const cerca = (a, b, msg, tol = 60e3) => assert.ok(Math.abs(new Date(a).getTime() - b) < tol, `${msg}: ${new Date(a).toISOString()} ≠ ${new Date(b).toISOString()}`);

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('antifraude'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String, paypalEmail: String, registrationIP: String,
        ipsVistas: { type: [String], select: false }, fecha: Date }, { collection: 'usuarios', timestamps: true }));
    const LiveTx = mongoose.model('LiveTx', TxSchema);
    const viejo = new Date(Date.now() - 400 * DIA);
    await Usuario.collection.insertMany([
        { usuario: 'ana', email: 'ana@x.test', registrationIP: '10.0.0.1', ipsVistas: ['10.0.0.1'], createdAt: viejo },
        { usuario: 'beto', email: 'beto@x.test', registrationIP: '10.0.0.2', ipsVistas: ['10.0.0.2'], createdAt: viejo },
        { usuario: 'cata', email: 'cata@x.test', registrationIP: '10.0.0.3', ipsVistas: ['10.0.0.3', '10.0.0.2'], createdAt: viejo },   // comparte IP con beto
        { usuario: 'nuevo', email: 'nuevo@x.test', registrationIP: '10.0.0.9', createdAt: new Date() },
        { usuario: 'creadora', email: 'cr@x.test', paypalEmail: 'cobros@x.test', registrationIP: '10.0.0.2', ipsVistas: ['10.0.0.2'], createdAt: viejo },
    ]);
    let n = 0;
    const abono = (usuario, compradas, ganadas = 0, extra = {}) => LiveTx.create({ tipo: 'regalo', usuario, destinatario: 'creadora', monedas: compradas + ganadas,
        creadorUsd: (compradas + ganadas) * 0.01, ref: `t${++n}`, pagoUc: { compradas, ganadas }, estado: 'retenida', liberarEn: new Date(Date.now() + 7 * DIA), ...extra });
    try {
        // Apagada: nada cambia
        delete process.env.UC_ANTIFRAUDE;
        let t = await abono('ana', 100);
        cerca(t.liberarEn, Date.now() + 7 * DIA, 'apagada: retención normal'); assert.equal(t.antifraude, undefined);
        console.log('  ✓ apagada: los abonos no cambian');

        process.env.UC_ANTIFRAUDE = '1';
        // Maduración desde la última compra con dinero (10 días atrás → 110 días desde hoy)
        await LiveTx.create({ tipo: 'compra', usuario: 'ana', monedas: 500, usd: 10, metodo: 'paypal', ref: 'compra-ana', estado: 'completada', fecha: new Date(Date.now() - 10 * DIA) });
        await LiveTx.create({ tipo: 'compra', usuario: 'ana', monedas: 50, usd: 1, metodo: 'upcoins', ref: 'cosmetico-ana', estado: 'completada', fecha: new Date() });   // pagada con Lurs: no cuenta
        t = await abono('ana', 100);
        cerca(t.liberarEn, Date.now() + 110 * DIA, 'madura 120 días desde la compra'); assert.deepEqual(t.antifraude.motivos, []);
        assert.equal(t.estado, 'retenida');
        console.log('  ✓ lo pagado con Lurs comprados madura 120 días desde la última compra con dinero');

        // Sin compra registrada: 120 días desde hoy; liberación inmediata (RETENCION 0) también se retiene
        t = await abono('beto', 50, 0, { estado: 'liberada', liberarEn: null, destinatario: 'ana' });
        assert.equal(t.estado, 'retenida'); cerca(t.liberarEn, Date.now() + 120 * DIA, 'sin compra: desde hoy');

        // Solo Lurs ganados: retención normal, sin marca
        t = await abono('beto', 0, 80);
        cerca(t.liberarEn, Date.now() + 7 * DIA, 'ganados: retención normal'); assert.equal(t.antifraude, undefined);
        console.log('  ✓ pagado con ganados o sin creador: sin cambios');

        // Vinculadas: beto y la creadora comparten IP → revisión humana
        t = await abono('beto', 100);
        assert.equal(t.liberarEn, null); assert.deepEqual(t.antifraude.motivos, ['vinculadas']); assert.equal(t.antifraude.revision, 'pendiente');
        // También por correo de cobro
        await Usuario.collection.updateOne({ usuario: 'ana' }, { $set: { email: 'COBROS@x.test' } });
        assert.ok(AF.vinculadas(await Usuario.findOne({ usuario: 'ana' }).lean(), await Usuario.findOne({ usuario: 'creadora' }).lean()), 'correo de cobro en común');
        await Usuario.collection.updateOne({ usuario: 'ana' }, { $set: { email: 'ana@x.test' } });
        // Pagador nuevo
        t = await abono('nuevo', 10);
        assert.deepEqual(t.antifraude.motivos, ['cuenta_nueva']);
        // Tope diario: 1.000 + 2.000 de ana a la creadora hoy (más los 100 de antes) → el segundo pasa a revisión
        t = await abono('ana', 1000); assert.deepEqual(t.antifraude.motivos, []);
        t = await abono('ana', 2000); assert.deepEqual(t.antifraude.motivos, ['tope_diario']); assert.equal(t.liberarEn, null);
        console.log('  ✓ vinculadas, pagador nuevo y tope diario → revisión humana sin fecha de liberación');

        // Retiro: lo liberado a la creadora viene sobre todo de Lurs comprados de un solo pagador
        await LiveTx.updateMany({ destinatario: 'creadora' }, { $set: { estado: 'liberada' } });
        let r = await AF.evaluarRetiro('creadora', { Usuario, LiveTx });
        assert.ok(r && r.parteComprados > 0.5, JSON.stringify(r)); assert.ok(r.motivos.includes('cuentas_nuevas'));
        r = await AF.evaluarRetiro('cata', { Usuario, LiveTx });
        assert.equal(r, null, 'sin ingresos: nada que revisar');
        // Mayoría de ganados → nada
        await abono('cata', 0, 100000, { destinatario: 'ana', estado: 'liberada' });
        await LiveTx.updateMany({ destinatario: 'ana' }, { $set: { estado: 'liberada' } });
        assert.equal(await AF.evaluarRetiro('ana', { Usuario, LiveTx }), null, 'casi todo de ganados');
        // Incidencia abierta bloquea
        assert.ok(!(await AF.tieneIncidencia('creadora', LiveTx)));
        await LiveTx.updateOne({ ref: 't2' }, { $set: { creadorIncidencia: { estado: 'abierta', usd: 1 } } });
        assert.ok(await AF.tieneIncidencia('creadora', LiveTx));
        delete process.env.UC_ANTIFRAUDE;
        assert.equal(await AF.evaluarRetiro('creadora', { Usuario, LiveTx }), null, 'apagada: sin señales');
        // Términos v8.7: encendido por defecto en producción; UC_ANTIFRAUDE=0 lo apaga
        assert.deepEqual([AF.activo({ NODE_ENV: 'production' }), AF.activo({ NODE_ENV: 'production', UC_ANTIFRAUDE: '0' }), AF.activo({}), AF.activo({ UC_ANTIFRAUDE: '1' })], [true, false, false, true]);
        console.log('  ✓ retiros: señales con más del 50 % de Lurs comprados; incidencia abierta bloquea; apagada no marca');
        console.log('antifraude: pruebas OK');
    } finally { await mongoose.disconnect(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
