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
    const rutas = {}, app = { get() {}, post(r, ...f) { rutas[r] = f.at(-1); }, delete() {}, put() {} };
    const nada = () => {};
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: nada, usuarioOpcional: q => q.quien, Juego: null, Usuario, logger: { info: nada, warn: nada, error: nada } });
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
    await prueba('si falla ya en el bloque siguiente, vuelve al bloque que lo gastó y no regala uno en el nuevo', async () => {
        const [h3] = D.NEXA_PREMIUM, antes = Date.now() - h3.ms, reglas = [[h3.ms, h3.max, h3.desfase]], k = 'nexa-premium:cruce';
        await Limites.permitir(k, reglas, antes);
        await Limites.devolver(k, reglas, antes);
        const docs = await mongoose.connection.collection('limites').find({ _id: { $regex: `^${k}` } }).toArray();
        assert.deepStrictEqual(docs.map(d => [d._id, d.n]), [[Limites.balde(k, h3.ms, antes, h3.desfase).id, 0]]);
        const r = await Q.consumir('prem');
        assert.ok(r.via === 'premium' && Math.abs(Date.now() - r.en) < 60e3, 'la reserva recuerda cuándo se gastó');
        await Q.reembolsar('prem', r); await Q.reembolsar('prem', r);
        assert.deepStrictEqual((await Q.cuota('prem')).premiumLimites.map(l => l.quedan), [1, 651], 'devolver dos veces la misma cuenta una');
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

    // ── POST /nexus/chat sin IA (aquí no hay clave del proveedor): contesta el respaldo y no se gasta nada ──
    const cerebro = require('../modulos/nexus/cerebro'), deVerdad = cerebro.responder;
    const chat = async usuario => {
        const res = { c: 200, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } };
        await rutas['/nexus/chat']({ quien: usuario, body: { mensaje: 'explícame qué es la fotosíntesis' }, query: {}, headers: {} }, res);
        return res;
    };
    const guardada = u => Usuario.findOne({ usuario: u }).select('+iaReservas').lean();
    const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
    await prueba('sin IA, Gratis conserva sus mensajes del día, también con dos a la vez', async () => {
        await Usuario.create({ usuario: 'nuevo', iaCreditos: 0, iaUso: { dia: hoy, usados: 3 } });
        for (const r of [await chat('nuevo'), ...(await Promise.all([chat('nuevo'), chat('nuevo')]))]) assert.ok(r.c === 200 && r.b.limitada === true, JSON.stringify(r.b));
        const u = await guardada('nuevo');
        assert.deepStrictEqual([u.iaUso.usados, (u.iaReservas || []).length], [3, 0]);
    });
    await prueba('sin IA, el mensaje extra comprado vuelve', async () => {
        await Usuario.create({ usuario: 'extra', iaCreditos: 2, iaUso: { dia: hoy, usados: 10 } });
        assert.strictEqual((await chat('extra')).b.limitada, true);
        const u = await guardada('extra');
        assert.deepStrictEqual([u.iaCreditos, u.iaUso.usados, (u.iaReservas || []).length], [2, 10, 0]);
    });
    await prueba('sin IA, Premium no gasta ni en las 3 horas ni en la semana', async () => {
        await Usuario.create({ usuario: 'prem2', planHasta: new Date(Date.now() + 864e5) });
        const r = await chat('prem2');
        assert.ok(r.b.limitada === true && r.b.cuota.premiumLimites.every(l => l.usados === 0), JSON.stringify(r.b.cuota));
    });
    await prueba('cuando la IA sí contesta, el mensaje se gasta como siempre', async () => {
        cerebro.responder = async () => ({ texto: 'Hola', items: [], acciones: [], fuente: 'Nexa', limitada: false, uso: { entrada: 900, salida: 20 } });
        try { for (const u of ['nuevo', 'extra', 'prem2']) assert.strictEqual((await chat(u)).b.limitada, false); } finally { cerebro.responder = deVerdad; }
        const [n1, e1] = [await guardada('nuevo'), await guardada('extra')];
        assert.deepStrictEqual([n1.iaUso.usados, (n1.iaReservas || []).length, e1.iaCreditos, (e1.iaReservas || []).length], [4, 0, 1, 0]);
        assert.deepStrictEqual((await Q.cuota('prem2')).premiumLimites.map(l => l.usados), [1, 1]);
    });

    await mongoose.disconnect(); await m.stop();
    console.log(`\nNexa Premium: ${n} pruebas bien`);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
