/**
 * Nexa en el editor de Blogs: si no entrega nada, el uso vuelve a la persona (Gratis y el cupo de Premium que comparte con el
 * chat). MongoDB en memoria, sin red y con la IA de mentira. Autónomo: `node test/blogsNexaCupo.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const llm = require('../modulos/nexus/llm');
const Limites = require('../modulos/limites');

let n = 0;
const prueba = async (nombre, fn) => { await fn(); n++; console.log('  ✓ ' + nombre); };

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('blogsnexa'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date }, { strict: false }));
    const rutas = {}, nada = () => {}, guarda = k => (r, ...f) => { rutas[`${k} ${r}`] = f.at(-1); };
    const app = { get: guarda('get'), post: guarda('post'), put: guarda('put'), delete: guarda('delete'), use: nada, all: nada, head: nada, options: nada };
    const Juego = { findOne: () => ({ select: () => ({ lean: async () => null }) }) };
    require('../rutas/blogs').registrar(app, { verificarToken: nada, verificarAdmin: nada, Usuario, Juego, Limites, mongoose, JWT_SECRET: 'prueba', APP_URL: 'https://lurveta.com', API_URL_SELF: 'https://api.lurveta.com',
        logger: { info: nada, warn: nada, error: nada } });
    await Usuario.create([{ usuario: 'gratis' }, { usuario: 'prem', planHasta: new Date(Date.now() + 864e5) }]);

    let contesta = null, llamadas = 0;
    llm.disponible = () => true;
    llm.json = async () => { llamadas++; if (contesta instanceof Error) throw contesta; return contesta; };
    const pedir = async (ruta, usuario, body = {}) => {
        return new Promise((si, no) => {
            const res = { statusCode: 200, locals: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.b = b; si(res); return this; } };
            rutas[ruta]({ usuario, body, query: {}, headers: {} }, res).catch(no);
        });
    };
    const mejorar = u => pedir('post /blogs/nexus/ayuda', u, { accion: 'texto', modo: MODO, texto: 'Un texto de prueba para mejorar.' });
    const MODO = Object.keys(require('../modulos/blogs/escritor').ACCIONES_TEXTO)[0];
    const quedan = async (u, a = 'texto') => (await pedir('get /blogs/nexus/cupo', u)).b.acciones[a].quedan;

    await prueba('Gratis: la IA no contesta, contesta mal o se rompe, y el uso vuelve', async () => {
        for (const c of [null, { otra: 'cosa' }, new Error('boom')]) {
            contesta = c; const r = await mejorar('gratis');
            assert.ok(r.statusCode >= 500 && r.b.success === false, String(r.statusCode));
            assert.strictEqual(await quedan('gratis'), 40);
        }
        assert.strictEqual(llamadas, 3);
    });
    await prueba('Premium: vuelve al cupo que comparte con el chat', async () => {
        contesta = null; await mejorar('prem');
        assert.strictEqual(await quedan('prem'), 50);
    });
    await prueba('pedir algo incompleto o una publicación que no existe no gasta ni llama a la IA', async () => {
        llamadas = 0;
        assert.strictEqual((await pedir('post /blogs/nexus/ayuda', 'gratis', { accion: 'texto', modo: 'no-existe', texto: 'hola' })).statusCode, 400);
        assert.strictEqual((await pedir('post /blogs/nexus/escribir', 'gratis', { juegoId: '64b000000000000000000001' })).statusCode, 404);
        assert.deepStrictEqual([await quedan('gratis'), await quedan('gratis', 'escribir'), llamadas], [40, 6, 0]);
    });
    await prueba('cuando sí entrega, gasta uno y dice cuántos quedan', async () => {
        contesta = { texto: 'Un texto mejor.' };
        const r = await mejorar('gratis');
        assert.deepStrictEqual([r.statusCode, r.b.texto, r.b.cupo, await quedan('gratis')], [200, 'Un texto mejor.', { premium: false, quedan: 39 }, 39]);
        await mejorar('prem');
        assert.strictEqual(await quedan('prem'), 49);
    });
    await prueba('hacer fallar a la IA a propósito tiene un tope: 30 devoluciones al día', async () => {
        await Usuario.create({ usuario: 'abusa' });
        await mongoose.connection.collection('limites').insertOne({ _id: Limites.balde('blog-nexus-devueltos:abusa', Limites.DIA).id, n: 30, expira: new Date(Date.now() + 2 * 864e5) });
        contesta = null; await mejorar('abusa');
        assert.strictEqual(await quedan('abusa'), 39);
    });
    await prueba('si el servicio está lleno, tampoco se gasta el uso de quien es Gratis', async () => {
        for (const t of [0, Limites.MIN]) await mongoose.connection.collection('limites').updateOne({ _id: Limites.balde('blog-nexus-global', Limites.MIN, Date.now() + t).id }, { $set: { n: 1000 } }, { upsert: true });
        const r = await mejorar('gratis');
        assert.ok(r.statusCode === 429 && await quedan('gratis') === 39, JSON.stringify(r.b));
    });
    await prueba('con el tope del día de todas las cuentas: lo dice, no gasta y no ofrece Premium', async () => {
        process.env.NEXA_TOPE_DIA_USD = '1'; llamadas = 0;
        await mongoose.connection.collection('limites').insertOne({ _id: Limites.balde('nexa-gasto-dia', Limites.DIA, Date.now(), 5 * 3600e3).id, n: 1e6, expira: new Date(Date.now() + 2 * 864e5) });
        for (const u of ['gratis', 'prem']) { const antes = await quedan(u), r = await mejorar(u); assert.deepStrictEqual([r.statusCode, r.b.code, r.b.limite, await quedan(u), llamadas], [429, 'IA_SIN_CUPO', 'tope', antes, 0]); assert.ok(/12 de la noche/.test(r.b.error) && !/premium|plan/i.test(r.b.error), r.b.error); }
        delete process.env.NEXA_TOPE_DIA_USD;
    });

    await mongoose.disconnect(); await m.stop();
    console.log(`\nNexa en Blogs: ${n} pruebas bien`);
    process.exit(0);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
