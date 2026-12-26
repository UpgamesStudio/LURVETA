/**
 * La compra en ventana con la tienda REAL (rutas/tienda.js, rutas/compras.js) y MongoDB en memoria. Mercado Pago y PayPal
 * SIMULADOS: ningún cobro real. Lo que se prueba: el mismo plan y el mismo regalo que con tarjeta en la web, una sola
 * entrega aunque el aviso y la app lleguen a la vez, y que el aviso solo ya enciende el plan.
 * Autónomo: `node test/comprasTienda.test.js`.
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
process.env.RECARGO_PASARELA = '0';
mongoose.model('Usuario', new mongoose.Schema({
    usuario: { type: String, unique: true }, email: String, monedas: { type: Number, default: 0 }, saldo: { type: Number, default: 0 },
    listaNegraAdmin: Boolean, planId: String, planHasta: Date, academyHasta: Date, avanzadoHasta: Date,
    comprasAplicadas: { type: [String], default: undefined, select: false }, planesRevertidos: { type: [String], select: false },
}, { collection: 'usuarios', strict: false }));
mongoose.model('Juego', new mongoose.Schema({ usuario: String, title: String }, { collection: 'juegos', strict: false }));
const MP = require('../modulos/mercadopago'), PayPal = require('../modulos/paypal'), Compras = require('../modulos/compras');
require('../rutas/live');
const Usuario = mongoose.model('Usuario'), LiveTx = mongoose.model('LiveTx'), Juego = mongoose.model('Juego');
let bien = 0;
async function test(n, fn) { try { await fn(); bien++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.stack}`); process.exitCode = 1; } }
const nada = { info() {}, warn() {}, error() {} };

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('comprasventana'));
    await LiveTx.init(); await Usuario.init();
    const SECRETO = 'secreto-de-prueba', prefs = new Map(), pagos = new Map(), ordenes = new Map(); let n = 880000;
    const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'k', MERCADOPAGO_TASA_USD: '4000', MERCADOPAGO_WEBHOOK_SECRET: SECRETO }, transporte: async (met, ruta, cuerpo) => {
        if (ruta === '/users/me') return { status: 200, data: { site_id: 'MCO' } };
        if (ruta === '/checkout/preferences') { const id = `pref-${++n}`; prefs.set(id, cuerpo); return { status: 201, data: { id, init_point: `https://www.mercadopago.com.co/checkout?pref_id=${id}` } }; }
        if (met === 'PUT') return { status: 200, data: {} };
        if (ruta.startsWith('/v1/payments/search')) { const r = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: [...pagos.values()].filter(p => p.external_reference === r) } }; }
        const p = pagos.get(ruta.split('/').pop()); return p ? { status: 200, data: p } : { status: 404, data: {} };
    } });
    await mp.verificar();
    const paypal = PayPal.crear({ PAYPAL_CLIENT_ID: 'i', PAYPAL_CLIENT_SECRET: 's', PAYPAL_MODE: 'sandbox' }, null, { transporte: async (met, ruta, cuerpo) => {
        if (met === 'POST' && ruta === '/v2/checkout/orders') { const id = `ORDENPRUEBA${++n}`; ordenes.set(id, { id, status: 'CREATED', create_time: new Date().toISOString(), purchase_units: cuerpo.purchase_units }); return { status: 201, data: { id, links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }] } }; }
        const o = ordenes.get(ruta.split('/')[4]);
        if (!o) return { status: 404, data: {} };
        if (ruta.endsWith('/capture')) { o.status = 'COMPLETED'; o.purchase_units[0].payments = { captures: [{ id: 'CAP' + o.id, status: 'COMPLETED', amount: o.purchase_units[0].amount }] }; return { status: 201, data: o }; }
        return { status: 200, data: o };
    } });
    await paypal.verificar();
    const app = express(); app.use(express.json());
    const verificarToken = (req, res, next) => { req.usuario = String(req.headers['x-usuario'] || ''); req.usuario ? next() : res.status(401).end(); };
    const tienda = require('../rutas/tienda').registrar(app, { verificarToken, Usuario, LiveTx, Notificacion: null, paypal, acceso: {}, logger: nada, apiUrlSelf: 'https://api.prueba', Juego, mp });
    require('../rutas/compras').registrar(app, { verificarToken, Usuario, tienda, paypal, mongoose, urlApi: () => 'https://api.prueba', notificacionMP: tienda.notificacionMP, logger: nada, sinReloj: true });
    await Compras.repoMongo(mongoose).listo();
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
            const x = await ir('POST', '/tienda/paypal/orden', 'gina2', { producto: 'plan:pase30' }); assert.strictEqual(x.c, 409, JSON.stringify(x.b));
            pagos.get(id).status = 'approved'; assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'gina2')).b.compra.estado, 'aprobada');
            assert.ok((await Usuario.findOne({ usuario: 'gina2' }).lean()).planHasta > new Date());
        });
        await test('una cuenta sancionada no paga, y nadie ve la compra de otra', async () => {
            assert.strictEqual((await ir('POST', '/tienda/ventana', 'mala', { producto: 'plan:pase30', medio: 'paypal' }, APP)).c, 403);
            const r = await ir('POST', '/tienda/ventana', 'ana', { producto: 'plan:pase30', medio: 'paypal' }, APP); assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto')).c, 404);
        });
        await test('en la web: con PSE en revisión, ni tarjeta ni PayPal ni Lurs vuelven a cobrar el plan; comprar Lurs sigue libre', async () => {
            await Usuario.create({ usuario: 'eva', email: 'eva@example.com', monedas: 5000 });
            assert.strictEqual((await ir('GET', '/tienda/catalogo', '')).b.metodos.ventana, true);
            const r = await ir('POST', '/tienda/ventana', 'eva', { producto: 'plan:pase30', medio: 'mercadopago', canal: 'web' }); const id = pagar(r.b.compra, 'pending');
            const v = await ir('GET', `/pagos/vuelta/${r.b.compra.id}`, ''); assert.strictEqual(v.h.get('location'), `https://lurveta.com/public/biblioteca.html?compra=${r.b.compra.id}`);
            for (const [ruta, cuerpo] of [['/pagos/mp/pagar', { producto: 'plan:pase30', clave: 'clave-0001', formData: {} }], ['/tienda/paypal/orden', { producto: 'plan:pase30' }], ['/tienda/pagar', { producto: 'plan:pase30', metodo: 'upcoins', clave: 'clave-0002' }]]) {
                const x = await ir('POST', ruta, 'eva', cuerpo); assert.strictEqual(x.c, 409, ruta); assert.ok(/en revisión/.test(x.b.error), ruta);
            }
            assert.strictEqual((await ir('POST', '/tienda/paypal/orden', 'eva', { producto: `monedas:${(await ir('GET', '/tienda/catalogo', '')).b.paquetes[0].id}` })).c, 200);
            assert.strictEqual((await Usuario.findOne({ usuario: 'eva' }).lean()).monedas, 5000, 'no se gastaron Lurs');
            pagos.get(id).status = 'approved'; assert.strictEqual((await aviso(id)).c, 200);
            assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'eva')).b.compra.estado, 'aprobada'); assert.strictEqual(await LiveTx.countDocuments({ usuario: 'eva', tipo: 'plan' }), 1);
        });
        await test('cambia el precio con compras a medias: nadie paga otro del que vio y todos reciben lo que compraron', async () => {
            const A = require('../modulos/archivos'), disponible = A.disponibilidad; A.disponibilidad = () => ({ subidas: true });   // Avanzado solo se vende con el alojamiento encendido
            for (const u of ['gil', 'hugo', 'iris', 'juana', 'kira', 'leo']) await Usuario.create({ usuario: u, email: `${u}@example.com`, monedas: u === 'kira' ? 950 : 0 });
            const cuenta = u => Usuario.findOne({ usuario: u }).lean(), cobrado = async u => (await LiveTx.findOne({ usuario: u, tipo: 'plan' }).lean())?.usd;
            // Antes del cambio: una ventana de Mercado Pago, una de PayPal y un PSE en revisión, los tres de Avanzado
            const g = await ir('POST', '/tienda/ventana', 'gil', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 18.99 }, APP), h = await ir('POST', '/tienda/ventana', 'hugo', { producto: 'plan:avanzado30', medio: 'paypal', visto: 18.99 }, APP), oh = [...ordenes.values()].pop();
            assert.strictEqual(g.c + h.c, 400, JSON.stringify([g.b, h.b]));
            pagos.set('77', { id: '77', status: 'in_process', status_detail: '', transaction_amount: 76000, currency_id: 'COP', external_reference: 'leo|plan:avanzado30|76000|18.99' });
            oh.create_time = new Date(Date.now() - 10 * 60e3).toISOString(); process.env.PRECIOS_PLANES_DESDE = new Date(Date.now() - 5 * 60e3).toISOString();
            const cat = (await ir('GET', '/tienda/catalogo', '')).b; assert.deepStrictEqual(cat.planes.map(p => p.usd), [6.29, 14.29, 99.99, 19.99, 146.99]); assert.strictEqual(cat.local['plan:avanzado30'], 80000, 'dólares y pesos cambian juntos');
            await aviso(pagar(g.b.compra)); let u = await cuenta('gil'); assert.ok(u.avanzadoHasta > new Date() && u.academyHasta > new Date(), 'pagó el precio anterior y recibe Avanzado con Academy'); assert.strictEqual(await cobrado('gil'), 18.99);
            oh.status = 'APPROVED'; assert.strictEqual((await ir('GET', `/tienda/ventana/${h.b.compra.id}`, 'hugo')).b.compra.estado, 'aprobada'); assert.ok((await cuenta('hugo')).avanzadoHasta > new Date()); assert.strictEqual(await cobrado('hugo'), 18.99, 'queda registrado lo que pagó de verdad');
            assert.strictEqual((await ir('POST', '/tienda/ventana', 'leo', { producto: 'plan:avanzado30', medio: 'paypal' }, APP)).b.code, 'PAGO_PENDIENTE', 'un pago en revisión con el precio anterior también se encuentra');
            // Después: quien tenía la tienda abierta no paga un precio que no vio
            let r = await ir('POST', '/tienda/ventana', 'iris', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 18.99 }, APP); assert.strictEqual(r.c, 409); assert.strictEqual(r.b.code, 'PRECIO_CAMBIO');
            for (const ruta of ['/tienda/paypal/orden', '/pagos/mp/pagar']) { r = await ir('POST', ruta, 'iris', { producto: 'plan:avanzado30', visto: 18.99, clave: 'clave-de-prueba' }); assert.strictEqual(r.c, 409, ruta); assert.match(r.b.error, /cambió/); }
            r = await ir('POST', '/tienda/ventana', 'iris', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 19.99 }, APP); assert.strictEqual(r.b.compra.monto, 80000); await aviso(pagar(r.b.compra)); assert.ok((await cuenta('iris')).avanzadoHasta > new Date()); assert.strictEqual(await cobrado('iris'), 19.99);
            // Una orden hecha después con el precio anterior no se cobra
            r = await ir('POST', '/tienda/ventana', 'juana', { producto: 'plan:avanzado30', medio: 'paypal' }, APP); const oj = [...ordenes.values()].pop(); oj.purchase_units[0].amount.value = '18.99'; oj.status = 'APPROVED'; await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'juana'); assert.ok(!(await cuenta('juana')).planHasta); assert.strictEqual(oj.status, 'APPROVED', 'nadie la cobró');
            // Con Lurs sigue el precio de hoy, y es el plan completo
            r = await ir('POST', '/tienda/pagar', 'kira', { producto: 'plan:avanzado30', metodo: 'upcoins', clave: 'clave-de-kira', visto: 950 }); assert.strictEqual(r.c, 200, JSON.stringify(r.b)); assert.ok((await cuenta('kira')).avanzadoHasta > new Date());
            // Renovar con el precio nuevo suma los días; reembolsar la compra vieja quita solo los suyos
            r = await ir('POST', '/tienda/ventana', 'gil', { producto: 'plan:avanzado30', medio: 'mercadopago', visto: 19.99 }, APP); await aviso(pagar(r.b.compra)); u = await cuenta('gil'); assert.ok(Math.abs(u.avanzadoHasta - Date.now() - 60 * 864e5) < 60e3);
            const vieja = await LiveTx.findOne({ usuario: 'gil', usd: 18.99 }).lean(); await tienda.revertir(vieja.captureId, 'reembolso de prueba', false); u = await cuenta('gil'); assert.ok(Math.abs(u.avanzadoHasta - Date.now() - 30 * 864e5) < 60e3, 'conserva la renovación'); assert.strictEqual(u.monedas, 190);
            A.disponibilidad = disponible; delete process.env.PRECIOS_PLANES_DESDE; assert.strictEqual(tienda.PLANES.find(p => p.id === 'avanzado30').usd, 18.99, 'vaciar la variable devuelve los de hoy');
        });
        await test('la dirección de vuelta devuelve a la app y no cambia nada', async () => {
            const r = await ir('POST', '/tienda/ventana', 'beto', { producto: 'plan:pase30', medio: 'mercadopago' }, APP), v = await ir('GET', `/pagos/vuelta/${r.b.compra.id}?status=approved&collection_status=approved`, '');
            assert.strictEqual(v.c, 200); assert.ok(/intent:\/\/compra\//.test(v.b)); assert.strictEqual((await ir('GET', `/tienda/ventana/${r.b.compra.id}`, 'beto')).b.compra.estado, 'abierta');
            const w = await ir('GET', '/pagos/vuelta/no-existe', ''); assert.strictEqual(w.c, 302); assert.ok(w.h.get("location").startsWith("https://lurveta.com/public/biblioteca.html"));
        });
    } finally { srv.close(); await mongoose.disconnect(); await m.stop(); }
    console.log(`\n${bien} pruebas de compra con la tienda real bien\n`);
    setTimeout(() => process.exit(process.exitCode || 0), 50);
})().catch(e => { console.error(e); process.exit(1); });
