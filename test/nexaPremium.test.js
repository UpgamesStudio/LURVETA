/**
 * Nexa Premium (F3): 50 mensajes cada 3 horas y 700 por semana (Derechos.NEXA_PREMIUM), contados en `limites`
 * (modulos/limites.js) y compartidos por el chat y el tutor de Academy (rutas/nexus.js). MongoDB en memoria, sin red.
 * Autónomo: `node test/nexaPremium.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Limites = require('../modulos/limites');
const D = require('../modulos/derechos');

let n = 0;
const prueba = async (nombre, fn) => { await fn(); n++; console.log('  ✓ ' + nombre); };

(async () => {
    // Ventanas con desfase: el de 3 horas cambia a las 0:00, 3:00… de Colombia (UTC-5) y el semanal el lunes a las 0:00
    await prueba('ventanas alineadas a la hora de Colombia', () => {
        const [h3, sem] = D.NEXA_PREMIUM;
        const t = Date.UTC(2026, 11, 23, 7, 59);   // miércoles 02:59 en Colombia
        assert.strictEqual(new Date(Limites.balde('x', h3.ms, t, h3.desfase).reinicio).toISOString(), '2026-12-23T08:00:00.000Z');
        assert.strictEqual(new Date(Limites.balde('x', sem.ms, t, sem.desfase).reinicio).toISOString(), '2026-12-28T05:00:00.000Z', 'lunes 28 a las 0:00');
        assert.notStrictEqual(Limites.balde('x', h3.ms, t, h3.desfase).id, Limites.balde('x', h3.ms, t).id, 'el desfase separa los contadores');
    });

    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexapremium'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date, iaCreditos: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const app = { get() {}, post() {}, delete() {}, put() {} };
    const nada = () => {};
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: nada, usuarioOpcional: nada, Juego: null, Usuario, logger: { info: nada, warn: nada, error: nada } });
    await Usuario.create({ usuario: 'prem', planHasta: new Date(Date.now() + 864e5), iaCreditos: 0 });
    const clave = 'nexa-premium:prem';

    await prueba('Premium: 50 en la ventana de 3 horas; el 51 se rechaza con cuándo se reinicia', async () => {
        for (let i = 0; i < 50; i++) assert.strictEqual((await Q.consumir('prem'))?.via, 'premium', `mensaje ${i + 1}`);
        assert.strictEqual(await Q.consumir('prem'), null);
        const c = await Q.cuota('prem');
        assert.deepStrictEqual(c.premiumLimites.map(l => [l.id, l.max, l.usados, l.quedan]), [['3h', 50, 50, 0], ['semana', 700, 50, 650]]);
        assert.strictEqual(c.premiumQuedan, 0);
        assert.ok(c.premiumLimites.every(l => l.reinicio > Date.now()), 'cada límite dice cuándo se reinicia');
        assert.match(await Q.aviso('prem'), /50 mensajes de Nexa cada 3 horas \(hasta 700 por semana\)\. Se reinicia el /);
    });
    await prueba('si Nexa falla, el mensaje Premium se devuelve en las dos ventanas', async () => {
        await Q.reembolsar('prem', { via: 'premium' });
        const c = await Q.cuota('prem');
        assert.deepStrictEqual(c.premiumLimites.map(l => l.quedan), [1, 651]);
    });
    await prueba('sin cupo Premium se usan los créditos comprados; sin créditos, no', async () => {
        await Q.consumir('prem');   // agota de nuevo la ventana de 3 horas
        await Usuario.updateOne({ usuario: 'prem' }, { $set: { iaCreditos: 1 } });
        const r = await Q.consumir('prem');
        assert.strictEqual(r?.via, 'credito');
        assert.strictEqual((await Usuario.findOne({ usuario: 'prem' }).lean()).iaCreditos, 0);
        assert.strictEqual(await Q.consumir('prem'), null);
    });
    await prueba('el límite semanal también corta aunque quede cupo de 3 horas', async () => {
        await mongoose.connection.collection('limites').deleteMany({});
        const [, sem] = D.NEXA_PREMIUM;
        await Limites.sumar(clave, sem.ms, 700, sem.desfase);
        assert.strictEqual(await Q.consumir('prem'), null);
        const c = await Q.cuota('prem');
        assert.deepStrictEqual(c.premiumLimites.map(l => l.quedan), [50, 0], 'el intento rechazado no se cuenta');
    });
    await prueba('sin Premium no se toca el contador Premium (10 gratis al día)', async () => {
        await Usuario.create({ usuario: 'gratis', iaCreditos: 0 });
        for (let i = 0; i < 10; i++) assert.strictEqual((await Q.consumir('gratis'))?.via, 'gratis');
        assert.strictEqual(await Q.consumir('gratis'), null);
        const c = await Q.cuota('gratis');
        assert.strictEqual(c.premiumLimites, undefined);
        assert.match(await Q.aviso('gratis'), /Usaste tus 10 mensajes gratis de hoy.*50 mensajes de Nexa cada 3 horas/);
    });

    await mongoose.disconnect(); await m.stop();
    console.log(`\nNexa Premium: ${n} pruebas bien`);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
