/**
 * La compra en ventana con la tienda REAL (rutas/tienda.js, rutas/compras.js) y MongoDB en memoria. Mercado Pago y PayPal
 * SIMULADOS: ningún cobro real. Lo que se prueba: el mismo plan y el mismo regalo que con tarjeta en la web, una sola
 * entrega aunque el aviso y la app lleguen a la vez, que el aviso solo ya enciende el plan, que un plan no se cobra dos veces
 * en el mismo intento (en los dos órdenes) y que sin TIENDA_PSE no se abre la ventana de Mercado Pago.
 * Autónomo: `node test/comprasTienda.test.js`.
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
process.env.RECARGO_PASARELA = '0'; process.env.TIENDA_PSE = '1'; process.env.OWNER_EMAIL = 'dueno@example.com';
mongoose.model('Usuario', new mongoose.Schema({
    usuario: { type: String, unique: true }, email: String, monedas: { type: Number, default: 0 }, saldo: { type: Number, default: 0 },
    listaNegraAdmin: Boolean, planId: String, planHasta: Date, academyHasta: Date, avanzadoHasta: Date,
    comprasAplicadas: { type: [String], default: undefined, select: false }, planesRevertidos: { type: [String], select: false },
}, { collection: 'usuarios', strict: false }));
mongoose.model('Juego', new mongoose.Schema({ usuario: String, title: String }, { collection: 'juegos', strict: false }));
const MP = require('../modulos/mercadopago'), PayPal = require('../modulos/paypal'), Compras = require('../modulos/compras'), Por = require('../modulos/pagosPorConfirmar');
require('../rutas/live');
const Usuario = mongoose.model('Usuario'), LiveTx = mongoose.model('LiveTx'), Juego = mongoose.model('Juego');
let bien = 0;
async function test(n, fn) { try { await fn(); bien++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.stack}`); process.exitCode = 1; } }
const nada = { info() {}, warn() {}, error() {} };

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('comprasventana'));
    await LiveTx.init(); await Usuario.init();
    const SECRETO = 'secreto-de-prueba', prefs = new Map(), pagos = new Map(), ordenes = new Map(), vencidas = new Set(); let n = 880000, lento = 0; const modo = { mp: 'approved', buscar: true, pp: 'bien' };
    const pausa = ms => new Promise(r => setTimeout(r, ms));
    const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'k', MERCADOPAGO_TASA_USD: '4000', MERCADOPAGO_WEBHOOK_SECRET: SECRETO }, transporte: async (met, ruta, cuerpo) => {
        if (ruta === '/users/me') return { status: 200, data: { site_id: 'MCO' } };
        if (ruta === '/checkout/preferences') { const id = `pref-${++n}`; prefs.set(id, cuerpo); return { status: 201, data: { id, init_point: `https://www.mercadopago.com.co/checkout?pref_id=${id}` } }; }
        if (met === 'PUT') { vencidas.add(ruta.split('/').pop()); return { status: 200, data: {} }; }
        if (met === 'POST' && ruta === '/v1/payments') { await pausa(lento); const id = String(++n) + '00', x = { id, status: modo.mp, status_detail: 'accredited', transaction_amount: cuerpo.transaction_amount, currency_id: 'COP', external_reference: cuerpo.external_reference, date_created: new Date().toISOString() }; pagos.set(id, x); return { status: 201, data: x }; }
        if (!modo.buscar) throw new Error('sin respuesta');
        if (ruta.startsWith('/v1/payments/search')) { const r = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: [...pagos.values()].filter(p => p.external_reference === r) } }; }
        const p = pagos.get(ruta.split('/').pop()); return p ? { status: 200, data: p } : { status: 404, data: {} };
    } });
    await mp.verificar();
    const paypal = PayPal.crear({ PAYPAL_CLIENT_ID: 'i', PAYPAL_CLIENT_SECRET: 's', PAYPAL_MODE: 'sandbox' }, null, { transporte: async (met, ruta, cuerpo) => {
        if (met === 'POST' && ruta === '/v2/checkout/orders') { const id = `ORDENPRUEBA${++n}`; ordenes.set(id, { id, status: 'CREATED', create_time: new Date().toISOString(), purchase_units: cuerpo.purchase_units }); return { status: 201, data: { id, links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }] } }; }
        if (ruta === '/v1/notifications/verify-webhook-signature') return { status: 200, data: { verification_status: cuerpo.transmission_sig === 'buena' && cuerpo.webhook_id === 'WH-PRUEBA' ? 'SUCCESS' : 'FAILURE' } };
        const o = ordenes.get(ruta.split('/')[4]);
        if (!o) return { status: 404, data: {} };
        if (ruta.endsWith('/capture')) { o.status = 'COMPLETED'; o.purchase_units[0].payments = { captures: [{ id: 'CAP' + o.id, status: 'COMPLETED', amount: o.purchase_units[0].amount }] }; if (modo.pp !== 'bien') { modo.pp = 'bien'; throw new Error('sin respuesta'); } return { status: 201, data: o }; }
        return { status: 200, data: o };
    } });
    await paypal.verificar();
    const app = express(); app.use(express.json());
    const verificarToken = (req, res, next) => { req.usuario = String(req.headers['x-usuario'] || ''); req.usuario ? next() : res.status(401).end(); };
    const tienda = require('../rutas/tienda').registrar(app, { verificarToken, Usuario, LiveTx, Notificacion: { create: async d => { avisos.push(d); } }, paypal, acceso: { Acceso: { countDocuments: async () => 0 } }, logger: nada, apiUrlSelf: 'https://api.prueba', Juego, mp }), avisos = [];
    const C = require('../rutas/compras').registrar(app, { verificarToken, Usuario, tienda, paypal, mongoose, urlApi: () => 'https://api.prueba', notificacionMP: tienda.notificacionMP, logger: nada, sinReloj: true });
    await Compras.repoMongo(mongoose).listo();
    // El aviso de PayPal vive en rutas/live.js: se conecta a la tienda como en index.js
    process.env.PAYPAL_WEBHOOK_ID = 'WH-PRUEBA'; const revisados = []; tienda.vincular({ alRevertirCompra: async tx => { revisados.push(tx.ref); } });
    const live = require('../rutas/live').registrar(app, require('http').createServer(), { verificarToken, verificarAdmin: (req, res) => res.sendStatus(403), Usuario, Notificacion: null, logger: nada, config: { ALLOWED_ORIGINS: [] }, validarSesion: async () => ({}), usuarioOpcional: () => null, estaSuspendido: () => false, paypal });
    live.alRevertir((captura, sancionar) => tienda.revertir(captura, 'PayPal', sancionar));
    const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); }), base = `http://127.0.0.1:${srv.address().port}`;
    const ir = async (met, ruta, quien, cuerpo, extra = {}) => { const r = await fetch(base + ruta, { method: met, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...(quien ? { 'x-usuario': quien } : {}), ...extra }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t; } return { c: r.status, b, h: r.headers }; };
    const pagar = (compra, status = 'approved') => { const pref = [...prefs.values()].find(p => p.external_reference.endsWith(compra.id)), id = String(++n) + '00'; pagos.set(id, { id, status, status_detail: 'accredited', transaction_amount: pref.items[0].unit_price, currency_id: 'COP', external_reference: pref.external_reference }); return id; };
    const aviso = id => { const ts = Date.now(), rid = 'req-1', v1 = crypto.createHmac('sha256', SECRETO).update(`id:${id};request-id:${rid};ts:${ts};`).digest('hex'); return ir('POST', `/pagos/mercadopago/webhook?data.id=${id}&type=payment`, '', { type: 'payment', data: { id } }, { 'x-request-id': rid, 'x-signature': `ts=${ts},v1=${v1}` }); };
    const APP = { 'x-nexa-canal': 'publica' };
    try {
        console.log('\nCompra en ventana con la tienda real');
        for (const u of ['ana', 'beto', 'caro', 'dora', 'mala']) await Usuario.create({ usuario: u, email: `${u}@example.com`, ...(u === 'mala' ? { listaNegraAdmin: true } : {}) });
        await test('Mercado Pago desde la app: precio de la tienda, plan, Academy y regalo de Lurs iguales a la web', async () => {
            const r = await ir('POST', '/tienda/ventana', 'ana', { producto: 'plan:pase30', medio: 'mercadopago', monto: 1 }, APP);
            assert.strictEqual(r.c, 200, JSON.stringify(r.b)); assert.strictEqual(r.b.compra.monto, 56000); assert.ok(r.b.url.startsWith('https://www.mercadopago.com.co/'));
            const id = pagar(r.b.compra), x = await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'ana');
            assert.strictEqual(x.b.compra.estado, 'aprobada', JSON.stringify(x.b));
            const u = await Usuario.findOne({ usuario: 'ana' }).lean();
            assert.strictEqual(u.planId, 'pase30'); assert.ok(Math.abs(u.planHasta - Date.now() - 30 * 864e5) < 60e3); assert.ok(u.academyHasta > new Date()); assert.strictEqual(u.monedas, 140);
            assert.strictEqual((await aviso(id)).c, 200); assert.strictEqual((await Usuario.findOne({ usuario: 'ana' }).lean()).monedas, 140, 'el aviso repetido no suma otra vez');
        });
        await test('el aviso de Mercado Pago y la app llegan a la vez: una sola entrega', async () => {
            const r = await ir('POST', '/tienda/ventana', 'beto', { producto: 'plan:pase7', medio: 'mercadopago' }, APP), id = pagar(r.b.compra);
            await Promise.all([aviso(id), ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto'), aviso(id), ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto')]);
            const u = await Usuario.findOne({ usuario: 'beto' }).lean(); assert.strictEqual(u.monedas, 75); assert.ok(u.planHasta - Date.now() < 7 * 864e5 + 60e3);
            assert.strictEqual(await LiveTx.countDocuments({ usuario: 'beto', tipo: 'plan' }), 1);
        });
        await test('el aviso solo, con la app cerrada, ya enciende el plan', async () => {
            const r = await ir('POST', '/tienda/ventana', 'caro', { producto: 'plan:pase30', medio: 'mercadopago' }, APP);
            assert.strictEqual((await aviso(pagar(r.b.compra))).c, 200); assert.ok((await Usuario.findOne({ usuario: 'caro' }).lean()).planHasta > new Date());
        });
        await test('PayPal desde la app: se cobra al aprobar, no antes, y entrega lo mismo', async () => {
            const r = await ir('POST', '/tienda/ventana', 'dora', { producto: 'plan:pase30', medio: 'paypal' }, APP);
            assert.strictEqual(r.b.compra.monto, 13.99); const id = `/tienda/ventana/${r.b.compra.id}`;
            assert.strictEqual((await ir('GET', id, 'dora')).b.compra.estado, 'abierta'); const o = [...ordenes.values()].pop(); assert.strictEqual(o.status, 'CREATED');
            o.status = 'APPROVED'; assert.strictEqual((await ir('GET', id, 'dora')).b.compra.estado, 'aprobada');
            const u = await Usuario.findOne({ usuario: 'dora' }).lean(); assert.strictEqual(u.planId, 'pase30'); assert.strictEqual(u.monedas, 140);
        });
        await test('PayPal: si la canceló, aprobarla después no le cobra', async () => {
            await Usuario.create({ usuario: 'fabi', email: 'fabi@example.com' });
            const r = await ir('POST', '/tienda/ventana', 'fabi', { producto: 'plan:pase30', medio: 'paypal' }, APP), id = `/tienda/ventana/${r.b.compra.id}`, o = [...ordenes.values()].pop();
            assert.strictEqual((await ir('POST', id + '/cancelar', 'fabi', {})).b.compra.estado, 'cancelada'); o.status = 'APPROVED';
            assert.strictEqual((await ir('GET', id, 'fabi')).b.compra.estado, 'cancelada'); assert.strictEqual(o.status, 'APPROVED', 'nadie la cobró');
            assert.ok(!(await Usuario.findOne({ usuario: 'fabi' }).lean()).planHasta);
        });
        await test('si se cambia de nombre con un PSE en revisión, la compra lo sigue y no se puede pagar dos veces', async () => {
            await Usuario.create({ usuario: 'gina', email: 'gina@example.com' });
            const r = await ir('POST', '/tienda/ventana', 'gina', { producto: 'plan:pase30', medio: 'mercadopago' }, APP), id = pagar(r.b.compra, 'pending');
            await mongoose.connection.transaction(async s => {
                await Usuario.updateOne({ usuario: 'gina' }, { $set: { usuario: 'gina2' } }, { session: s }); await mongoose.models.CompraVentana.updateMany({ usuario: 'gina' }, { $set: { usuario: 'gina2' } }, { session: s });
                await require('../modulos/nexus/cuentaNexa').renombrar('gina', 'gina2', s);
                await require('../modulos/nombresReservados').reservar('gina', (await Usuario.findOne({ usuario: 'gina2' }).session(s).lean())._id, { session: s });
            });
            const x = await ir('POST', '/tienda/paypal/orden', 'gina2', { producto: 'plan:pase30', abierta: Date.now() }); assert.strictEqual(x.c, 409, JSON.stringify(x.b));
            pagos.get(id).status = 'approved'; assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'gina2')).b.compra.estado, 'aprobada');
            assert.ok((await Usuario.findOne({ usuario: 'gina2' }).lean()).planHasta > new Date());
        });
        await test('una cuenta sancionada no paga, y nadie ve la compra de otra', async () => {
            assert.strictEqual((await ir('POST', '/tienda/ventana', 'mala', { producto: 'plan:pase30', medio: 'paypal' }, APP)).c, 403);
            const r = await ir('POST', '/tienda/ventana', 'ana', { producto: 'plan:pase7', medio: 'paypal' }, APP); assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto')).c, 404);
        });
        await test('en la web: con PSE en revisión, ni tarjeta ni PayPal ni Lurs vuelven a cobrar el plan; comprar Lurs sigue libre', async () => {
            await Usuario.create({ usuario: 'eva', email: 'eva@example.com', monedas: 5000 });
            assert.strictEqual((await ir('GET', '/tienda/catalogo', '')).b.metodos.ventana, true);
            const r = await ir('POST', '/tienda/ventana', 'eva', { producto: 'plan:pase30', medio: 'mercadopago', canal: 'web' }); const id = pagar(r.b.compra, 'pending');
            const v = await ir('GET', `/pagos/vuelta/${r.b.compra.id}`, ''); assert.strictEqual(v.h.get('location'), `https://lurveta.com/public/biblioteca.html?compra=${r.b.compra.id}`);
            for (const [ruta, cuerpo] of [['/pagos/mp/pagar', { producto: 'plan:pase30', clave: 'clave-0001', formData: {} }], ['/tienda/paypal/orden', { producto: 'plan:pase30', abierta: Date.now() }], ['/tienda/pagar', { producto: 'plan:pase30', metodo: 'upcoins', clave: 'clave-0002' }]]) {
                const x = await ir('POST', ruta, 'eva', cuerpo); assert.strictEqual(x.c, 409, ruta); assert.ok(/en revisión/.test(x.b.error), ruta);
            }
            assert.strictEqual((await ir('POST', '/tienda/paypal/orden', 'eva', { producto: `monedas:${(await ir('GET', '/tienda/catalogo', '')).b.paquetes[0].id}` })).c, 200);
            assert.strictEqual((await Usuario.findOne({ usuario: 'eva' }).lean()).monedas, 5000, 'no se gastaron Lurs');
            pagos.get(id).status = 'approved'; assert.strictEqual((await aviso(id)).c, 200);
            assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'eva')).b.compra.estado, 'aprobada'); assert.strictEqual(await LiveTx.countDocuments({ usuario: 'eva', tipo: 'plan' }), 1);
        });
        await test('cambia el precio con compras a medias: nadie paga otro del que vio y todos reciben lo que compraron', async () => {
            const A = require('../modulos/archivos'), disponible = A.disponibilidad; A.disponibilidad = () => ({ subidas: true });   // Avanzado solo se vende con el alojamiento encendido
            for (const u of ['gil', 'hilda', 'irene', 'juana', 'karen']) await Usuario.create({ usuario: u, email: `${u}@example.com`, monedas: u === 'karen' ? 950 : 0 });
            const cuenta = u => Usuario.findOne({ usuario: u }).lean(), cobrado = async u => (await LiveTx.findOne({ usuario: u, tipo: 'plan' }).lean())?.usd;
            // Antes del cambio: una ventana de Mercado Pago y una de PayPal, las dos de Avanzado
            const g = await ir('POST', '/tienda/ventana', 'gil', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 18.99 }, APP), h = await ir('POST', '/tienda/ventana', 'hilda', { producto: 'plan:avanzado30', medio: 'paypal', visto: 18.99 }, APP), oh = [...ordenes.values()].pop();
            assert.strictEqual(g.c + h.c, 400, JSON.stringify([g.b, h.b]));
            oh.create_time = new Date(Date.now() - 10 * 60e3).toISOString(); process.env.PRECIOS_PLANES_DESDE = new Date(Date.now() - 5 * 60e3).toISOString();
            const cat = (await ir('GET', '/tienda/catalogo', '')).b; assert.deepStrictEqual(cat.planes.map(p => p.usd), [6.29, 14.29, 99.99, 19.99, 146.99]); assert.strictEqual(cat.local['plan:avanzado30'], 80000, 'dólares y pesos cambian juntos');
            await aviso(pagar(g.b.compra)); let u = await cuenta('gil'); assert.ok(u.avanzadoHasta > new Date() && u.academyHasta > new Date(), 'pagó el precio anterior y recibe Avanzado con Academy'); assert.strictEqual(await cobrado('gil'), 18.99);
            oh.status = 'APPROVED'; assert.strictEqual((await ir('GET', `/tienda/ventana/${h.b.compra.id}`, 'hilda')).b.compra.estado, 'aprobada'); assert.ok((await cuenta('hilda')).avanzadoHasta > new Date()); assert.strictEqual(await cobrado('hilda'), 18.99, 'queda registrado lo que pagó de verdad');
            // Después: quien tenía la tienda abierta no paga un precio que no vio
            let r = await ir('POST', '/tienda/ventana', 'irene', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 18.99 }, APP); assert.strictEqual(r.c, 409); assert.strictEqual(r.b.code, 'PRECIO_CAMBIO'); assert.match(r.b.error, /no se te cobró nada.*Vuelve a abrir los planes/);
            for (const ruta of ['/tienda/paypal/orden', '/pagos/mp/pagar']) { r = await ir('POST', ruta, 'irene', { producto: 'plan:avanzado30', visto: 18.99, clave: 'clave-de-prueba' }); assert.strictEqual(r.c, 409, ruta); assert.match(r.b.error, /cambió/); }
            r = await ir('POST', '/tienda/ventana', 'irene', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 19.99 }, APP); assert.strictEqual(r.b.compra.monto, 80000); await aviso(pagar(r.b.compra)); assert.ok((await cuenta('irene')).avanzadoHasta > new Date()); assert.strictEqual(await cobrado('irene'), 19.99);
            // En la ventana salen las dos cosas, una detrás de otra: primero el precio, y con el de hoy ya visto, la pregunta por lo que acaba de comprar
            const otra = (visto, si) => ir('POST', '/tienda/ventana', 'irene', { producto: 'plan:avanzado30', medio: 'mercadopago', visto, si }, APP);
            r = await otra(18.99); assert.deepStrictEqual([r.c, r.b.code, r.b.pregunta, r.b.url], [409, 'PRECIO_CAMBIO', undefined, undefined]);
            r = await otra(19.99); assert.deepStrictEqual([r.c, r.b.code, !!r.b.pregunta], [409, 'OTRA_VEZ', true]);
            const deHilda = (medio, si) => ir('POST', '/tienda/ventana', 'hilda', { producto: 'plan:avanzado30', medio, visto: 19.99, si }, APP), dePP = (await deHilda('paypal')).b.pregunta.si;
            assert.strictEqual((await deHilda('mercadopago', [dePP])).b.code, 'OTRA_VEZ', 'el sí para PayPal no abre la de Mercado Pago');
            const di = [r.b.pregunta.si]; assert.strictEqual((await ir('POST', '/pagos/mp/pagar', 'irene', { producto: 'plan:avanzado30', visto: 19.99, clave: 'clave-de-prueba', si: di })).b.code, 'OTRA_VEZ', 'ni el de la ventana paga con tarjeta');
            r = await otra(18.99, di); assert.strictEqual(r.b.code, 'PRECIO_CAMBIO', 'un sí no vale por un precio que no vio');
            r = await otra(19.99, di); assert.deepStrictEqual([r.c, r.b.compra?.monto], [200, 80000]); await ir('POST', `/tienda/ventana/${r.b.compra.id}/cancelar`, 'irene', {});
            // Una orden hecha después con el precio anterior no se cobra
            r = await ir('POST', '/tienda/ventana', 'juana', { producto: 'plan:avanzado30', medio: 'paypal', visto: 19.99 }, APP); const oj = [...ordenes.values()].pop(); oj.purchase_units[0].amount.value = '18.99'; oj.status = 'APPROVED'; await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'juana'); assert.ok(!(await cuenta('juana')).planHasta); assert.strictEqual(oj.status, 'APPROVED', 'nadie la cobró');
            // Con Lurs sigue el precio de hoy, y es el plan completo
            r = await ir('POST', '/tienda/pagar', 'karen', { producto: 'plan:avanzado30', metodo: 'upcoins', clave: 'clave-de-karen', visto: 950 }); assert.strictEqual(r.c, 200, JSON.stringify(r.b)); assert.ok((await cuenta('karen')).avanzadoHasta > new Date());
            // Renovar con el precio nuevo suma los días; reembolsar la compra vieja quita solo los suyos
            const renovar = si => ir('POST', '/tienda/ventana', 'gil', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 19.99, si }, APP); r = await renovar([(await renovar()).b.pregunta.si]); await aviso(pagar(r.b.compra)); u = await cuenta('gil'); assert.ok(Math.abs(u.avanzadoHasta - Date.now() - 60 * 864e5) < 60e3);
            const vieja = await LiveTx.findOne({ usuario: 'gil', usd: 18.99 }).lean(); await tienda.revertir(vieja.captureId, 'reembolso de prueba', false); u = await cuenta('gil'); assert.ok(Math.abs(u.avanzadoHasta - Date.now() - 30 * 864e5) < 60e3, 'conserva la renovación'); assert.strictEqual(u.monedas, 190);
            A.disponibilidad = disponible; delete process.env.PRECIOS_PLANES_DESDE; assert.strictEqual(tienda.PLANES.find(p => p.id === 'avanzado30').usd, 18.99, 'vaciar la variable devuelve los de hoy');
        });
        await test('una app que no dice qué precio mostró: la primera vez se entera del nuevo, la segunda paga, y lo ya abierto sigue igual', async () => {
            for (const u of ['lola', 'mario']) await Usuario.create({ usuario: u, email: `${u}@example.com` });
            const abre = (u, medio) => ir('POST', '/tienda/ventana', u, { producto: 'plan:pase30', medio }, APP), ya = await abre('mario', 'mercadopago'); assert.strictEqual(ya.c, 200);
            try {
                process.env.PRECIOS_PLANES_DESDE = new Date(Date.now() - 60e3).toISOString();
                let r = await abre('lola', 'mercadopago'); assert.deepStrictEqual([r.c, r.b.code, r.b.url, r.b.compra, r.b.pregunta], [409, 'PRECIO_NUEVO', undefined, undefined, undefined]);
                assert.strictEqual(r.b.error, 'Premium 30 días ahora vale US$14,29 (57.200 pesos). Antes valía US$13,99. No se te cobró nada. Si estás de acuerdo, toca pagar otra vez.');
                await pausa(4100); r = await abre('lola', 'mercadopago'); assert.deepStrictEqual([r.c, r.b.compra.monto], [200, 57200]);
                r = await abre('lola', 'paypal'); assert.strictEqual(r.c, 200, 'cambiar de medio no lo pregunta otra vez'); await ir('POST', `/tienda/ventana/${r.b.compra.id}/cancelar`, 'lola', {});
                await aviso(pagar(ya.b.compra)); assert.strictEqual((await LiveTx.findOne({ usuario: 'mario', tipo: 'plan' }).lean()).usd, 13.99, 'quien ya estaba pagando paga lo que vio');
            } finally { delete process.env.PRECIOS_PLANES_DESDE; }
        });
        await test('la dirección de vuelta devuelve a la app y no cambia nada', async () => {
            const r = await ir('POST', '/tienda/ventana', 'beto', { producto: 'plan:pase30', medio: 'mercadopago' }, APP), v = await ir('GET', `/pagos/vuelta/${r.b.compra.id}?status=approved&collection_status=approved`, '');
            assert.strictEqual(v.c, 200); assert.ok(/intent:\/\/compra\//.test(v.b)); assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto')).b.compra.estado, 'abierta');
            const w = await ir('GET', '/pagos/vuelta/no-existe', ''); assert.strictEqual(w.c, 302); assert.ok(w.h.get("location").startsWith("https://lurveta.com/public/biblioteca.html"));
        });

        // ── Un plan no se paga dos veces en el mismo intento ──
        const P30 = { producto: 'plan:pase30' };
        // Con `si: true`, contesta que sí a lo que pregunte el servidor, como la web; con `abierta`, la hora del servidor en que abrió la pantalla
        const conSi = async (si, pedir) => { const r = await pedir([]); return si && r.b.pregunta ? pedir([r.b.pregunta.si]) : r; };
        const tarjeta = (quien, { abierta, si } = {}, producto = 'plan:pase30') => conSi(si, s => ir('POST', '/pagos/mp/pagar', quien, { producto, clave: `clave-${++n}`, formData: { token: 'tok_prueba', payment_method_id: 'visa', installments: 1 }, abierta, si: s }));
        const ordenWeb = async (quien, { abierta = Date.now(), si } = {}) => { const r = await conSi(si, s => ir('POST', '/tienda/paypal/orden', quien, { ...P30, abierta, si: s })); if (r.c === 200) ordenes.get(r.b.orderID).status = 'APPROVED'; await pausa(15); return r; };
        const capturar = (quien, r) => ir('POST', '/tienda/paypal/capturar', quien, { orderID: r.b.orderID, abierta: Date.now() });
        const dias = async quien => Math.round(((await Usuario.findOne({ usuario: quien }).lean()).planHasta - Date.now()) / 864e5), cuantos = quien => LiveTx.countDocuments({ usuario: quien, tipo: 'plan' });
        const persona = (usuario, extra = {}) => Usuario.create({ usuario, email: `${usuario}@example.com`, ...extra }), cobradosMP = () => pagos.size;
        await test('tarjeta primero: la orden de PayPal del mismo intento no se cobra, y el plan llega una vez', async () => {
            await persona('hugo'); const o = await ordenWeb('hugo');
            const t = await tarjeta('hugo'); assert.strictEqual(t.c, 200, JSON.stringify(t.b)); assert.strictEqual(t.b.estado, 'aprobado');
            const x = await capturar('hugo', o); assert.strictEqual(x.c, 409, JSON.stringify(x.b)); assert.strictEqual(x.b.code, 'OTRA_VEZ'); assert.strictEqual(ordenes.get(o.b.orderID).status, 'APPROVED', 'no se cobró');
            assert.strictEqual(await cuantos('hugo'), 1); assert.strictEqual(await dias('hugo'), 30);
        });
        await test('PayPal primero: la tarjeta y los Lurs de la otra pantalla ya no cobran', async () => {
            await persona('iris', { monedas: 5000 }); const abierta = Date.now(); await pausa(15);
            const x = await capturar('iris', await ordenWeb('iris')); assert.strictEqual(x.c, 200, JSON.stringify(x.b)); await pausa(15);
            const k = cobradosMP(), t = await tarjeta('iris', { abierta }); assert.strictEqual(t.c, 409, JSON.stringify(t.b)); assert.strictEqual(t.b.code, 'OTRA_VEZ'); assert.strictEqual(cobradosMP(), k, 'no se cobró la tarjeta');
            const l = await ir('POST', '/tienda/pagar', 'iris', { ...P30, metodo: 'upcoins', clave: 'clave-lurs-1', abierta }); assert.strictEqual(l.c, 409);
            assert.strictEqual((await ordenWeb('iris', { abierta })).c, 409);
            const v = await ir('POST', '/tienda/ventana', 'iris', { ...P30, medio: 'mercadopago', abierta }); assert.deepStrictEqual([v.c, v.b.code, v.b.pregunta.boton], [409, 'OTRA_VEZ', 'Sí, comprarlo otra vez']); assert.match(v.b.error, /recarga la página/);
            const enApp = await ir('POST', '/tienda/ventana', 'iris', { ...P30, medio: 'paypal' }, APP); assert.strictEqual(enApp.b.error, 'Ya lo compraste hace un momento. No se te cobró nada.');
            assert.strictEqual(await cuantos('iris'), 1); assert.strictEqual(await dias('iris'), 30); assert.strictEqual((await Usuario.findOne({ usuario: 'iris' }).lean()).monedas, 5140);
        });
        await test('comprar más días a propósito sigue funcionando, con cualquier medio', async () => {
            assert.strictEqual((await tarjeta('iris', { si: true })).c, 200); assert.strictEqual(await dias('iris'), 60); await pausa(15);
            assert.strictEqual((await capturar('iris', await ordenWeb('iris', { si: true }))).c, 200); assert.strictEqual(await dias('iris'), 90); await pausa(15);
            const r = await conSi(true, si => ir('POST', '/tienda/ventana', 'iris', { ...P30, medio: 'mercadopago', si })); assert.strictEqual(r.c, 200); assert.strictEqual((await aviso(pagar(r.b.compra))).c, 200); assert.strictEqual(await dias('iris'), 120);
            assert.strictEqual(await LiveTx.countDocuments({ usuario: 'iris', dobleDe: { $exists: true } }), 0, 'nada de eso es un pago doble');
            await capturar('hugo', await ordenWeb('hugo', { si: true })); assert.strictEqual(await dias('hugo'), 60);
            const o = await ordenWeb('hugo', { si: true }); assert.strictEqual((await tarjeta('hugo', {}, 'plan:pase7')).c, 200); assert.strictEqual((await capturar('hugo', o)).c, 200, 'otro plan no es la misma compra');
        });
        await test('la app no manda la hora: pregunta por lo de los últimos 10 minutos, nunca pide recargar, y el sí es de un solo medio', async () => {
            await Usuario.create({ usuario: 'nora7', email: 'nora7@example.com' }); assert.strictEqual((await tarjeta('nora7')).c, 200);
            const hace = min => LiveTx.updateOne({ usuario: 'nora7' }, { $set: { fecha: new Date(Date.now() - min * 60e3) } }), abrir = (medio, si) => ir('POST', '/tienda/ventana', 'nora7', { ...P30, medio, si }, APP);
            await hace(9); const r = await abrir('paypal'); assert.deepStrictEqual([r.c, r.b.code, r.b.pregunta.boton], [409, 'OTRA_VEZ', 'Sí, comprarlo otra vez']); assert.ok(!/recarga/.test(r.b.error + r.b.pregunta.texto), r.b.error);
            assert.strictEqual((await abrir('mercadopago', [r.b.pregunta.si])).b.code, 'OTRA_VEZ', 'el sí de PayPal no abre la de Mercado Pago');
            const x = await abrir('paypal', [r.b.pregunta.si]); assert.strictEqual(x.c, 200, JSON.stringify(x.b)); await ir('POST', `/tienda/ventana/${x.b.compra.id}/cancelar`, 'nora7', {});
            await hace(11); const y = await abrir('paypal'); assert.strictEqual(y.c, 200, JSON.stringify(y.b)); await ir('POST', `/tienda/ventana/${y.b.compra.id}/cancelar`, 'nora7', {});
        });
        await test('tarjeta y PayPal en el mismo instante: solo se cobra uno', async () => {
            await persona('juan'); const o = await ordenWeb('juan'), k = cobradosMP(); lento = 300;
            const [t, x] = await Promise.all([tarjeta('juan'), pausa(40).then(() => capturar('juan', o))]); lento = 0;
            assert.deepStrictEqual([t.c, x.c], [200, 409], JSON.stringify([t.b, x.b])); assert.strictEqual(cobradosMP(), k + 1); assert.strictEqual(ordenes.get(o.b.orderID).status, 'APPROVED'); assert.strictEqual(await cuantos('juan'), 1);
            assert.strictEqual(await Por.Modelo.countDocuments({ usuario: 'juan' }), 0, 'no queda nada anotado');
        });
        await test('con un PSE en revisión, la orden de PayPal de antes no se cobra; si el banco lo rechaza, sí se puede pagar', async () => {
            await persona('kira'); const o = await ordenWeb('kira'), r = await ir('POST', '/tienda/ventana', 'kira', { ...P30, medio: 'mercadopago' }), id = pagar(r.b.compra, 'pending');
            const x = await capturar('kira', o); assert.strictEqual(x.c, 409); assert.strictEqual(x.b.code, 'PAGO_PENDIENTE'); assert.strictEqual(ordenes.get(o.b.orderID).status, 'APPROVED');
            pagos.get(id).status = 'rejected'; const y = await capturar('kira', o); assert.strictEqual(y.c, 200, JSON.stringify(y.b)); assert.strictEqual(await dias('kira'), 30); assert.strictEqual(await cuantos('kira'), 1);
        });
        await test('lo que quedó abierto en la app se cierra al pagar en la web, también con PayPal en la app', async () => {
            await persona('luis'); const o = await ordenWeb('luis'), r = await ir('POST', '/tienda/ventana', 'luis', { ...P30, medio: 'mercadopago' }, APP), pref = [...prefs.entries()].pop()[0]; await pausa(15);
            await tienda.entregar('luis', tienda.parsear('plan:pase30'), { ref: 'mp:prueba-luis', metodo: 'tarjeta_mp', usd: 13.99 }); await pausa(60);
            const v = (await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'luis')).b.compra; assert.strictEqual(v.estado, 'cancelada'); assert.ok(/ya pagaste/i.test(v.motivo)); assert.ok(vencidas.has(pref), 'Mercado Pago ya no la deja pagar');
            assert.strictEqual((await capturar('luis', o)).c, 409);
            await persona('mara'); const w = await ir('POST', '/tienda/ventana', 'mara', { ...P30, medio: 'paypal' }, APP), ow = [...ordenes.values()].pop(); await pausa(15);
            await tienda.entregar('mara', tienda.parsear('plan:pase30'), { ref: 'mp:prueba-mara', metodo: 'tarjeta_mp', usd: 13.99 }); ow.status = 'APPROVED'; await pausa(60);
            assert.strictEqual((await ir('GET', `/tienda/ventana/${w.b.compra.id}`, 'mara')).b.compra.estado, 'cancelada'); assert.strictEqual(ow.status, 'APPROVED', 'no se cobró'); assert.strictEqual(await cuantos('mara'), 1);
        });
        await test('si aun así entran dos pagos: los dos se entregan una vez, el panel lo avisa y nada se devuelve solo', async () => {
            const { pagosDobles, generarAlertas } = require('../rutas/empresa');
            await persona('nora'); const r = await ir('POST', '/tienda/ventana', 'nora', { ...P30, medio: 'mercadopago' }), id = pagar(r.b.compra, 'pending'); await pausa(15);
            await tienda.entregar('nora', tienda.parsear('plan:pase30'), { ref: 'paypal:ORDENNORA01', captureId: 'CAPNORA01', metodo: 'paypal', usd: 13.99 });
            pagos.get(id).status = 'approved'; await Promise.all([aviso(id), aviso(id), ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'nora')]);
            assert.strictEqual(await cuantos('nora'), 2); assert.strictEqual(await dias('nora'), 60, 'recibió lo que pagó');
            const d = (await pagosDobles(LiveTx)).filter(x => x.usuario === 'nora'); assert.strictEqual(d.length, 1); assert.deepStrictEqual(d[0].pagos.map(p => p.ref).sort(), [`mp:${id}`, 'paypal:ORDENNORA01'].sort());
            const a = generarAlertas({ dobles: d }).find(x => /pagó dos veces/.test(x.texto)); assert.ok(a && a.nivel === 'alta' && a.texto.includes('CAPNORA01') && a.texto.includes(id) && a.texto.includes('@nora'), JSON.stringify(a));
            assert.strictEqual(await LiveTx.countDocuments({ usuario: 'nora', estado: 'revertida' }), 0);
            pagos.get(id).status = 'refunded'; assert.strictEqual((await aviso(id)).c, 200); assert.strictEqual(await dias('nora'), 30, 'al devolver uno en la pasarela se quitan sus días'); assert.strictEqual((await pagosDobles(LiveTx)).filter(x => x.usuario === 'nora').length, 0);
        });

        await test('una tarjeta en revisión y la ventana de pago se respetan en los dos sentidos; otro plan se pregunta', async () => {
            await persona('raul'); modo.mp = 'in_process'; assert.strictEqual((await tarjeta('raul')).b.estado, 'pendiente'); modo.mp = 'approved';
            const abrir = (producto, medio, si) => ir('POST', '/tienda/ventana', 'raul', { producto, medio, si }, APP);
            for (const medio of ['mercadopago', 'paypal']) assert.strictEqual((await abrir('plan:pase30', medio)).b.code, 'PAGO_PENDIENTE');
            const q = await abrir('plan:pase365', 'mercadopago'); assert.deepStrictEqual([q.c, q.b.code, q.b.pregunta.texto], [409, 'OTRO_PLAN', 'Tu pago de Premium 30 días sigue en revisión. Si se aprueba, tendrás los dos planes. ¿Quieres comprar también Premium 1 año?']);
            const v = await abrir('plan:pase365', 'mercadopago', [q.b.pregunta.si]); assert.strictEqual(v.c, 200, JSON.stringify(v.b)); const id = pagar(v.b.compra, 'pending'); await ir('GET', `/tienda/ventana/${v.b.compra.id}`, 'raul');
            // Ahora hay dos planes en revisión: los dos frenan lo suyo y un tercero pregunta por cada uno
            for (const p of ['plan:pase30', 'plan:pase365']) assert.strictEqual((await tarjeta('raul', {}, p)).b.code, 'PAGO_PENDIENTE', p);
            const si = [], vio = []; for (let i = 0; i < 3; i++) { const x = await ir('POST', '/tienda/paypal/orden', 'raul', { producto: 'plan:pase7', abierta: Date.now(), si }); if (!x.b.pregunta) { assert.strictEqual(x.c, 200); break; } vio.push(x.b.pregunta.texto.match(/Premium (30 días|1 año) sigue/)[1]); si.push(x.b.pregunta.si); }
            assert.deepStrictEqual(vio, ['30 días', '1 año']);
            for (const p of pagos.values()) if (p.status !== 'approved' && p.external_reference.startsWith('raul|')) p.status = 'approved';
            assert.strictEqual((await ir('GET', `/tienda/ventana/${v.b.compra.id}`, 'raul')).b.compra.estado, 'aprobada'); await Por.Modelo.updateMany({ usuario: 'raul' }, { $set: { revisarEn: new Date(0) } }); await tienda.revisarPagos();
            assert.strictEqual(await cuantos('raul'), 2); assert.ok(id);
        });
        await test('PayPal en la app sin respuesta al cobrar: no se cobra otra vez por ningún medio y se entrega solo, una vez', async () => {
            await persona('sara', { monedas: 5000 }); const r = await ir('POST', '/tienda/ventana', 'sara', { ...P30, medio: 'paypal' }, APP), o = [...ordenes.values()].pop(); o.status = 'APPROVED';
            modo.pp = 'sin respuesta'; assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'sara')).b.compra.estado, 'abierta');
            const reg = await Por.Modelo.findOne({ usuario: 'sara' }).lean(); assert.deepStrictEqual([reg._id, reg.bloquea], [`paypal:${o.id}`, true]);
            assert.strictEqual((await ir('POST', '/tienda/ventana', 'sara', { ...P30, medio: 'mercadopago' }, APP)).b.code, 'YA_PAGADA', 'al preguntar ya se sabe que pasó');
            await Promise.all([ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'sara'), tienda.revisarPagos()]);
            assert.deepStrictEqual([await cuantos('sara'), await dias('sara')], [1, 30]); assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'sara')).b.compra.estado, 'aprobada');
        });
        await test('una ventana sin confirmar sale en el panel pasado el tope, y la tarjeta pregunta antes de cobrar lo mismo', async () => {
            await persona('tito'); const r = await ir('POST', '/tienda/ventana', 'tito', { ...P30, medio: 'mercadopago' }), V = mongoose.models.CompraVentana, ver = () => ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'tito');
            modo.buscar = false; await ver(); assert.strictEqual((await tarjeta('tito')).b.code, 'PAGO_POR_CONFIRMAR');
            await V.updateOne({ _id: r.b.compra.id }, { $set: { duda: new Date(Date.now() - 61 * 60e3) } }); await ver();
            const enPanel = async () => (await Compras.sinConfirmar(mongoose)).filter(x => x.usuario === 'tito'); assert.deepStrictEqual((await enPanel()).map(x => [x.producto, x.via, x.referencia.split('|').pop()]), [['plan:pase30', 'mp', r.b.compra.id]]);
            assert.strictEqual((await tarjeta('tito')).b.code, 'SIN_RESOLVER'); assert.strictEqual((await tarjeta('tito', { si: true })).c, 200); assert.strictEqual(await cuantos('tito'), 1);
            modo.buscar = true; await ver(); assert.strictEqual((await enPanel()).length, 0, 'ya se supo que nadie la pagó');
        });

        // ── Desde la app, con cada medio de Mercado Pago: el plan llega una vez y se cobra una vez ──
        for (const [medio, tipo] of [['tarjeta', 'credit_card'], ['saldo', 'account_money'], ['pse', 'bank_transfer']]) {
            const abre = async (q, status) => {
                const r = await ir('POST', '/tienda/ventana', q, { ...P30, medio: 'mercadopago' }, APP); assert.strictEqual(r.c, 200, JSON.stringify(r.b));
                const id = status ? pagar(r.b.compra, status) : ''; if (id) pagos.get(id).payment_type_id = tipo;
                return { id, compra: r.b.compra, url: r.b.url, ver: async () => (await ir('GET', `/tienda/ventana/${r.b.compra.id}`, q, null, APP)).b.compra };
            };
            await test(`${medio}: aprobado al momento, con el aviso antes de volver, repetido y a la vez`, async () => {
                const q = `${medio}uno`; await persona(q); const x = await abre(q, 'approved');
                assert.strictEqual((await aviso(x.id)).c, 200); assert.strictEqual(await dias(q), 30, 'antes de volver a la app ya tiene el plan');
                await Promise.all([aviso(x.id), aviso(x.id), x.ver(), x.ver(), C.revisar()]); assert.strictEqual((await x.ver()).estado, 'aprobada');
                assert.deepStrictEqual([await cuantos(q), await dias(q)], [1, 30]);
            });
            await test(`${medio}: pendiente y aprobado horas después, con la app cerrada y sin aviso`, async () => {
                const q = `${medio}dos`; await persona(q); const x = await abre(q, 'pending'); assert.strictEqual((await x.ver()).estado, 'pendiente'); assert.strictEqual(await cuantos(q), 0);
                assert.strictEqual((await ir('POST', '/tienda/ventana', q, { ...P30, medio: 'mercadopago' }, APP)).b.code, 'PAGO_PENDIENTE', 'mientras tanto no se cobra otra vez');
                pagos.get(x.id).status = 'approved'; await mongoose.models.CompraVentana.updateOne({ _id: x.compra.id }, { $set: { creada: new Date(Date.now() - 9 * 3600e3), revisarEn: new Date(0) } }); await C.revisar();
                assert.deepStrictEqual([await cuantos(q), await dias(q)], [1, 30]); await aviso(x.id); assert.strictEqual(await cuantos(q), 1, 'el aviso tardío no suma');
            });
            await test(`${medio}: rechazado no da nada y deja intentar otra vez; al pasar, llega una vez`, async () => {
                const q = `${medio}tres`; await persona(q); const x = await abre(q, 'rejected'); const c = await x.ver(); assert.strictEqual(c.estado, 'rechazada'); assert.ok(c.motivo); assert.strictEqual(await cuantos(q), 0);
                const y = await abre(q, 'approved'); await y.ver(); await aviso(y.id); assert.deepStrictEqual([await cuantos(q), await dias(q)], [1, 30]);
            });
            await test(`${medio}: abandonado se cancela sin cobrar; dos toques abren la misma ventana`, async () => {
                const q = `${medio}cuatro`; await persona(q); const antes = prefs.size;
                const [a, b] = await Promise.all([abre(q), abre(q)]); assert.strictEqual(a.compra.id, b.compra.id); assert.strictEqual(a.url, b.url); assert.strictEqual(prefs.size, antes + 1);
                assert.strictEqual((await ir('POST', `/tienda/ventana/${a.compra.id}/cancelar`, q, {}, APP)).b.compra.estado, 'cancelada'); assert.strictEqual(await cuantos(q), 0);
                assert.ok(vencidas.has([...prefs].find(([, p]) => p.external_reference.endsWith(a.compra.id))[0]), 'la ventana se cierra también en Mercado Pago');
            });
        }

        // ── Devolver el dinero desde el panel de cada pasarela ──
        const avisoPP = (tipo, captura, usd, firma = 'buena') => ir('POST', '/monedas/paypal-webhook', '', { event_type: tipo, resource: { id: 'DEV1', amount: { value: String(usd), currency_code: 'USD' }, links: [{ rel: 'up', href: `https://api.paypal.com/v2/payments/captures/${captura}` }] } }, { 'paypal-transmission-sig': firma });
        for (const medio of ['mercadopago', 'paypal']) await test(`${medio}: al devolver el pago se van el plan y los Lurs de regalo, una sola vez, sin castigar la cuenta y con aviso`, async () => {
            const q = `devuelve${medio}`; await persona(q); await Usuario.updateOne({ usuario: q }, { $set: { monedas: 500, ucPromo: 20 } });
            const r = await ir('POST', '/tienda/ventana', q, { producto: 'plan:pase7', medio }, APP); let devolver;
            if (medio === 'mercadopago') { const id = pagar(r.b.compra); assert.strictEqual((await aviso(id)).c, 200); devolver = async () => { pagos.get(id).status = 'refunded'; return (await aviso(id)).c; }; }
            else { const o = [...ordenes.values()].pop(); o.status = 'APPROVED'; await ir('GET', `/tienda/ventana/${r.b.compra.id}`, q); devolver = async () => (await avisoPP('PAYMENT.CAPTURE.REFUNDED', 'CAP' + o.id, o.purchase_units[0].amount.value)).c;
                assert.strictEqual((await avisoPP('PAYMENT.CAPTURE.REFUNDED', 'CAP' + o.id, 5.99, 'mala')).c, 400); assert.strictEqual((await avisoPP('PAYMENT.CAPTURE.REFUNDED', 'CAP' + o.id, 1)).c, 200); assert.strictEqual(await dias(q), 7, 'ni una firma falsa ni una parte devuelta quitan el plan'); }
            let u = await Usuario.findOne({ usuario: q }).lean(); assert.deepStrictEqual([await dias(q), u.monedas, u.ucPromo], [7, 575, 95]);
            avisos.length = 0; assert.deepStrictEqual(await Promise.all([devolver(), devolver()]), [200, 200]); assert.strictEqual(await devolver(), 200);
            u = await Usuario.findOne({ usuario: q }).lean(); assert.ok(!u.planHasta || u.planHasta <= new Date(), 'el plan terminó'); assert.deepStrictEqual([u.monedas, u.ucPromo], [500, 20], 'solo se va el regalo'); assert.ok(!u.listaNegraAdmin);
            assert.deepStrictEqual(avisos.filter(a => a.destinatario === q && a.itemTitle === 'Devolución').map(a => a.mensaje), ['↩️ Se devolvió tu pago de Premium 7 días. Los días que compraste con él y los 75 Lurs de regalo ya no están en tu cuenta.']);
            assert.strictEqual((await ir('GET', '/tienda/mi-plan', q)).b.plan, null, 'app y web lo ven sin plan');
        });
        await test('PayPal: al devolver un paquete se van esos Lurs y los cursos pagados con ellos quedan en revisión; una disputa sí frena la cuenta', async () => {
            await persona('paca'); const comprar = ref => tienda.entregar('paca', tienda.parsear('monedas:p500'), { ref: `paypal:${ref}`, captureId: `CAP${ref}`, metodo: 'paypal', usd: 5.61 });
            await comprar('PACA1'); await comprar('PACA2'); avisos.length = 0; assert.strictEqual((await avisoPP('PAYMENT.CAPTURE.REFUNDED', 'CAPPACA1', 5.61)).c, 200);
            let u = await Usuario.findOne({ usuario: 'paca' }).lean(); assert.strictEqual(u.monedas, 250); assert.ok(!u.listaNegraAdmin); assert.ok(revisados.includes('paypal:PACA1')); assert.strictEqual(avisos.length, 1);
            assert.strictEqual((await avisoPP('PAYMENT.CAPTURE.REVERSED', 'CAPPACA2', 5.61)).c, 200); u = await Usuario.findOne({ usuario: 'paca' }).lean(); assert.strictEqual(u.monedas, 0); assert.strictEqual(u.listaNegraAdmin, true);
        });

        // ── El interruptor de PSE y saldo de Mercado Pago ──
        await test('sin TIENDA_PSE: no se ofrece ni se abre; lo ya empezado termina y se entrega; el dueño puede probar', async () => {
            await persona('olga'); await persona('pia'); await persona('jefe', { email: 'dueno@example.com' });
            const r = await ir('POST', '/tienda/ventana', 'olga', { ...P30, medio: 'mercadopago' }), id = pagar(r.b.compra, 'pending'); delete process.env.TIENDA_PSE;
            try {
                const m = (await ir('GET', '/tienda/catalogo', '')).b.metodos; assert.strictEqual(m.ventana, false); assert.strictEqual(m.tarjeta, 'mercadopago', 'la tarjeta de siempre sigue igual');
                for (const extra of [{}, APP]) { const x = await ir('POST', '/tienda/ventana', 'pia', { ...P30, medio: 'mercadopago' }, extra); assert.strictEqual(x.c, 503); assert.strictEqual(x.b.code, 'MEDIO_APAGADO'); }
                assert.strictEqual((await tarjeta('olga')).c, 409, 'con el PSE en revisión no se cobra otra vez');
                pagos.get(id).status = 'approved'; assert.strictEqual((await aviso(id)).c, 200); assert.strictEqual(await dias('olga'), 30);
                assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'olga')).b.compra.estado, 'aprobada');
                assert.strictEqual((await ir('POST', '/tienda/ventana', 'jefe', { ...P30, medio: 'mercadopago' })).c, 200);
                assert.strictEqual((await tarjeta('pia')).c, 200); assert.strictEqual((await ir('POST', '/tienda/ventana', 'pia', { producto: 'plan:pase7', medio: 'paypal' }, APP)).c, 200, 'PayPal en la app no depende de este interruptor');
            } finally { process.env.TIENDA_PSE = '1'; }
        });
    } finally { srv.close(); await mongoose.disconnect(); await m.stop(); }
    console.log(`\n${bien} pruebas de compra con la tienda real bien\n`);
    setTimeout(() => process.exit(process.exitCode || 0), 50);
})().catch(e => { console.error(e); process.exit(1); });
