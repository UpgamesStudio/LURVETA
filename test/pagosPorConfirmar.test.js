/**
 * Pagos por confirmar (modulos/pagosPorConfirmar.js) en las rutas reales de la tienda: tarjeta, PayPal y Lurs.
 * Mercado Pago y PayPal SIMULADOS: ningún cobro, consulta ni devolución real.
 * Uso: node test/pagosPorConfirmar.test.js
 */
'use strict';
process.env.RECARGO_PASARELA = '0';
const assert = require('assert');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const MP = require('../modulos/mercadopago');
const PayPal = require('../modulos/paypal');
const PC = require('../modulos/pagosPorConfirmar');

mongoose.model('Usuario', new mongoose.Schema({ usuario: { type: String, unique: true }, email: String, monedas: { type: Number, default: 0 }, saldo: { type: Number, default: 0 }, planId: String, planHasta: Date }, { collection: 'usuarios', strict: false }));
mongoose.model('Juego', new mongoose.Schema({}, { collection: 'juegos', strict: false }));
require('../rutas/live');   // modelo real LiveTx (ref única)
const Usuario = mongoose.model('Usuario'), LiveTx = mongoose.model('LiveTx');

let bien = 0;
async function test(n, fn) { try { await fn(); bien++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.stack}`); process.exitCode = 1; } }
const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA;
const logger = { info() {}, warn() {}, error() {} };

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('porconfirmar'));
    for (const M of [Usuario, LiveTx, PC.Modelo]) await M.init();

    // ── Pasarelas simuladas. `responde`: qué contesta al cobrar; `consulta`: si contesta cuando se le pregunta cómo quedó ──
    const pagos = new Map(), porClave = new Map(), ordenes = new Map();
    const pas = { mp: 'aprobado', mpConsulta: true, pp: 'aprobado', ppConsulta: true };
    const normal = () => Object.assign(pas, { mp: 'aprobado', mpConsulta: true, pp: 'aprobado', ppConsulta: true });
    let n = 0;
    const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'APP_USR-k', MERCADOPAGO_TASA_USD: '4000' }, transporte: async (metodo, ruta, cuerpo, extra = {}) => {
        if (ruta === '/users/me') return { status: 200, data: { site_id: 'MCO' } };
        if (metodo === 'POST') {
            const clave = extra['X-Idempotency-Key'];
            if (pas.esperar) await pas.esperar;
            if (pas.mp === 'datos vencidos') return { status: 400, data: { message: 'invalid token' } };
            if (pas.mp === 'sin salir') throw new Error('sin red');
            if (!porClave.has(clave)) {
                const status = { rechazado: 'rejected', revision: 'in_process' }[pas.mp] || 'approved';
                const p = { id: 880000000 + ++n, status, status_detail: status === 'rejected' ? 'cc_rejected_insufficient_amount' : 'accredited', transaction_amount: cuerpo.transaction_amount, currency_id: 'COP', external_reference: cuerpo.external_reference, date_created: new Date().toISOString() };
                porClave.set(clave, p); pagos.set(String(p.id), p);
            }
            if (pas.mp === 'sin respuesta') throw new Error('Mercado Pago no respondió a tiempo');
            if (pas.mp === 'error 500') return { status: 500, data: {} };
            return { status: 201, data: porClave.get(clave) };
        }
        if (!pas.mpConsulta) throw new Error('Mercado Pago no respondió a tiempo');
        if (ruta.startsWith('/v1/payments/search')) { const ref = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: [...pagos.values()].filter(p => p.external_reference === ref).reverse() } }; }
        const p = pagos.get(ruta.split('/').pop());
        return p ? { status: 200, data: p } : { status: 404, data: {} };
    } });
    await mp.verificar();
    const paypal = PayPal.crear({ PAYPAL_CLIENT_ID: 'i', PAYPAL_CLIENT_SECRET: 's', PAYPAL_MODE: 'sandbox' }, null, { transporte: async (metodo, ruta, cuerpo) => {
        if (metodo === 'POST' && ruta === '/v2/checkout/orders') { const id = `ORDENPRUEBA${++n}`; ordenes.set(id, { id, status: 'APPROVED', create_time: new Date().toISOString(), purchase_units: cuerpo.purchase_units }); return { status: 201, data: { id } }; }
        const o = ordenes.get(ruta.split('/')[4]);
        if (ruta.endsWith('/capture')) {
            if (pas.pp === 'rechazado') return { status: 422, data: { details: [{ issue: 'INSTRUMENT_DECLINED' }] } };
            o.status = 'COMPLETED';
            o.purchase_units[0].payments = { captures: [{ id: 'CAP' + o.id, status: pas.pp === 'revision' ? 'PENDING' : 'COMPLETED', amount: o.purchase_units[0].amount }] };
            if (pas.pp === 'sin respuesta') { pas.ppConsulta = false; throw new Error('PayPal no respondió a tiempo'); }
            if (pas.pp === 'error 500') { pas.ppConsulta = false; return { status: 500, data: {} }; }
            return { status: 201, data: o };
        }
        if (!pas.ppConsulta) return { status: 503, data: {} };
        return o ? { status: 200, data: o } : { status: 404, data: {} };
    } });
    await paypal.verificar();

    // ── Rutas reales; `servidor()` otra vez = el servidor se reinició sobre la misma base ──
    let base = '', tienda = null; const abiertos = [];
    async function servidor() {
        const app = express(); app.use(express.json());
        const conUsuario = (req, res, next) => { req.usuario = req.headers['x-usuario']; next(); };
        tienda = require('../rutas/tienda').registrar(app, { verificarToken: conUsuario, Usuario, LiveTx, Notificacion: null, paypal, acceso: {}, logger, apiUrlSelf: '', Juego: mongoose.model('Juego'), mp });
        const s = await new Promise(r => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
        abiertos.push(s); base = `http://127.0.0.1:${s.address().port}`;
    }
    await servidor();
    const pedir = async (ruta, usuario, cuerpo) => { const r = await fetch(base + ruta, { method: 'POST', headers: { 'content-type': 'application/json', 'x-usuario': usuario }, body: JSON.stringify(cuerpo) }); return { c: r.status, d: await r.json().catch(() => ({})) }; };
    const clave = () => `clave-de-prueba-${++n}`;
    const tarjeta = (u, producto, k = clave()) => pedir('/pagos/mp/pagar', u, { producto, clave: k, formData: { token: 't', payment_method_id: 'visa' } });
    const conPayPal = async (u, producto) => { const o = await pedir('/tienda/paypal/orden', u, { producto }); return pedir('/tienda/paypal/capturar', u, { orderID: o.d.orderID }); };
    const conLurs = (u, producto) => pedir('/tienda/pagar', u, { producto, metodo: 'upcoins', clave: clave() });
    const aviso = id => fetch(`${base}/pagos/mercadopago/webhook?data.id=${id}&type=payment`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.status);
    const cuenta = async (monedas = 0) => { const usuario = `persona${++n}`; await Usuario.create({ usuario, email: `${usuario}@example.com`, monedas }); return usuario; };
    const entregas = u => LiveTx.countDocuments({ usuario: u, acreditada: { $ne: false } });
    const cobros = u => [...pagos.values()].filter(p => p.external_reference.startsWith(u + '|') && p.status !== 'rejected').length + [...ordenes.values()].filter(o => o.purchase_units[0].custom_id === u && o.status === 'COMPLETED').length;
    const registros = u => PC.Modelo.find({ usuario: u }).lean();
    /** Pasa el tiempo para lo anotado (las fechas guardadas retroceden) y corre la revisión automática. */
    async function pasar(ms, revisar = true) {
        for (const c of await PC.Modelo.find({}).lean()) { const f = {}; for (const k of ['creado', 'revisarEn', 'hasta']) if (c[k]) f[k] = new Date(+new Date(c[k]) - ms); await PC.Modelo.updateOne({ _id: c._id }, { $set: f }); }
        if (revisar) await tienda.revisarPagos();
    }
    const avisado = async u => (await PC.sinConfirmar(new Date(Date.now() - 365 * DIA))).some(x => x.usuario === u);

    console.log('\nPagos por confirmar (pasarelas simuladas)');
    try {
        for (const producto of ['plan:pase30', 'monedas:p500']) {
            for (const [como, pagar, estado] of [['tarjeta', tarjeta, { mp: 'sin respuesta', mpConsulta: false }], ['tarjeta con error de la pasarela', tarjeta, { mp: 'error 500', mpConsulta: false }], ['PayPal', conPayPal, { pp: 'sin respuesta' }], ['PayPal con error de la pasarela', conPayPal, { pp: 'error 500' }]]) {
                await test(`${producto} · ${como}: mientras se confirma no se cobra otra vez por ningún medio, y se entrega una sola vez`, async () => {
                    const u = await cuenta(5000);
                    Object.assign(pas, estado);
                    const r = await pagar(u, producto);
                    assert.deepStrictEqual([r.c, r.d.code], [503, 'PAGO_POR_CONFIRMAR'], JSON.stringify(r));
                    assert.match(r.d.error, /Estamos confirmando tu pago anterior/);
                    pas.mp = pas.pp = 'aprobado';
                    if (como.startsWith('PayPal')) { const t = await tarjeta(u, producto); assert.deepStrictEqual([t.c, t.d.code], [409, 'PAGO_POR_CONFIRMAR']); }
                    else { const p = await conPayPal(u, producto), t = await tarjeta(u, producto); assert.deepStrictEqual([p.c, p.d.code, t.c, t.d.code], [409, 'PAGO_POR_CONFIRMAR', 409, 'PAGO_POR_CONFIRMAR']); }
                    if (producto.startsWith('plan:')) { const l = await conLurs(u, producto); assert.deepStrictEqual([l.c, (await Usuario.findOne({ usuario: u }).lean()).monedas], [409, 5000], 'no gasta Lurs'); }
                    assert.deepStrictEqual([cobros(u), await entregas(u)], [1, 0]);
                    normal();
                    await pasar(3 * MIN);
                    assert.strictEqual(await entregas(u), 1, 'se entrega sin que llegue ningún aviso');
                    for (const p of [...pagos.values()].filter(x => x.external_reference.startsWith(u + '|'))) await aviso(p.id);
                    await pasar(3 * MIN);
                    assert.deepStrictEqual([cobros(u), await entregas(u)], [1, 1], 'el aviso que llega después no entrega otra vez');
                });
            }
            for (const [como, pagar, otro, estado] of [['tarjeta', tarjeta, conPayPal, { mp: 'revision' }], ['PayPal', conPayPal, tarjeta, { pp: 'revision' }]]) {
                await test(`${producto} · ${como} en revisión: lo dice, no deja pagar lo mismo otra vez y se entrega al aprobarse`, async () => {
                    const u = await cuenta();
                    Object.assign(pas, estado);
                    const r = await pagar(u, producto); assert.ok(r.d.estado === 'pendiente' || /pendiente/.test(r.d.error), JSON.stringify(r));
                    normal(); pas.mpConsulta = pas.ppConsulta = false;
                    // PayPal caído del todo: ni se intenta cobrar; con la tarjeta, el pago anterior todavía manda
                    const a = await otro(u, producto); assert.ok([409, 503].includes(a.c), JSON.stringify(a));
                    normal();
                    const b = await otro(u, producto);
                    assert.deepStrictEqual([b.c, b.d.code], [409, 'PAGO_PENDIENTE']); assert.match(b.d.error, /sigue en revisión/);
                    assert.deepStrictEqual([cobros(u), await entregas(u)], [1, 0]);
                    for (const p of pagos.values()) if (p.external_reference.startsWith(u + '|')) p.status = 'approved';
                    for (const o of ordenes.values()) if (o.purchase_units[0].custom_id === u && o.purchase_units[0].payments) o.purchase_units[0].payments.captures[0].status = 'COMPLETED';
                    await pasar(HORA);
                    assert.strictEqual(await entregas(u), 1);
                });
            }
        }

        await test('el servidor se reinicia con un pago sin confirmar: al volver lo sigue revisando y lo entrega', async () => {
            const u = await cuenta(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'plan:pase30');
            await servidor(); pas.mp = 'aprobado';
            assert.strictEqual((await conPayPal(u, 'plan:pase30')).d.code, 'PAGO_POR_CONFIRMAR');
            normal(); await pasar(3 * MIN);
            assert.deepStrictEqual([cobros(u), await entregas(u)], [1, 1]);
        });

        await test('si al volver a pagar ya se sabe que el anterior pasó: se entrega ese, se lo dice y no cobra; después puede comprar otra vez', async () => {
            const u = await cuenta(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'monedas:p500'); normal();
            const r = await conPayPal(u, 'monedas:p500');
            assert.deepStrictEqual([r.c, r.d.code, cobros(u), await entregas(u)], [409, 'YA_PAGADA', 1, 1]);
            assert.strictEqual((await conPayPal(u, 'monedas:p500')).c, 200);
            assert.deepStrictEqual([cobros(u), await entregas(u)], [2, 2]);
        });

        await test('el aviso llega diez veces y a la vez que la revisión: una entrega', async () => {
            const u = await cuenta(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'monedas:p500'); normal();
            const id = [...pagos.values()].find(p => p.external_reference.startsWith(u + '|')).id;
            await pasar(3 * MIN, false);
            await Promise.all([...Array.from({ length: 10 }, () => aviso(id)), tienda.revisarPagos(), tienda.revisarPagos()]);
            assert.strictEqual(await entregas(u), 1);
        });

        await test('reintentar el mismo pago con la misma clave termina el primero, sin otro cobro', async () => {
            const u = await cuenta(), k = clave(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'plan:pase30', k); normal();
            const r = await tarjeta(u, 'plan:pase30', k);
            assert.deepStrictEqual([r.c, r.d.estado, cobros(u), await entregas(u), (await registros(u)).length], [200, 'aprobado', 1, 1, 0]);
        });

        await test('repetir un pago en duda y que ahora conteste que no: el primero se sigue revisando', async () => {
            const u = await cuenta(), k = clave(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'plan:pase30', k);
            pas.mp = 'datos vencidos';
            assert.strictEqual((await tarjeta(u, 'plan:pase30', k)).d.code, 'PAGO_POR_CONFIRMAR');
            normal(); await pasar(3 * MIN);
            assert.deepStrictEqual([cobros(u), await entregas(u)], [1, 1]);
        });

        await test('el pago nunca llegó a la pasarela: a los pocos minutos se puede volver a pagar', async () => {
            const u = await cuenta(); pas.mp = 'sin salir'; await tarjeta(u, 'plan:pase30'); normal();
            assert.strictEqual((await conPayPal(u, 'plan:pase30')).d.code, 'PAGO_POR_CONFIRMAR');
            await pasar(PC.BUSCAR + MIN);
            assert.deepStrictEqual([(await conPayPal(u, 'plan:pase30')).c, cobros(u), await entregas(u), await avisado(u)], [200, 1, 1, false]);
        });

        await test('la pasarela no contesta nunca: pasado el tope se puede pagar, el pago queda en el panel y si aparece se entrega', async () => {
            const u = await cuenta(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'plan:pase30'); pas.mp = 'aprobado';
            await pasar(30 * MIN); assert.deepStrictEqual([(await conPayPal(u, 'plan:pase30')).d.code, await avisado(u)], ['PAGO_POR_CONFIRMAR', false]);
            await pasar(PC.TOPE.en_curso); assert.strictEqual(await avisado(u), true);
            assert.strictEqual((await conPayPal(u, 'plan:pase30')).c, 200, 'nadie queda bloqueado');
            await pasar(2 * DIA); assert.strictEqual(await avisado(u), true, 'sigue en el panel');
            normal(); await pasar(DIA);
            assert.strictEqual(await entregas(u), 2, 'los dos que pagó, entregados');
            const [x] = (await PC.sinConfirmar(new Date(0))).filter(c => c.usuario === u);
            assert.deepStrictEqual([x.doble, x.estado], [true, 'aprobada'], 'y el panel dice que pagó dos veces');
            await pasar(HORA); assert.strictEqual((await conPayPal(u, 'plan:pase30')).c, 200, 'puede seguir comprando');
            await pasar(40 * DIA); assert.strictEqual(await avisado(u), false, 'el aviso no se queda para siempre');
        });

        await test('el banco no contesta nunca: hay tope, queda en el panel, y si aprueba a los días se entrega sin aviso', async () => {
            const u = await cuenta(); pas.mp = 'revision'; await tarjeta(u, 'plan:pase30'); normal();
            await pasar(2 * DIA); assert.strictEqual((await conPayPal(u, 'plan:pase30')).d.code, 'PAGO_PENDIENTE');
            await pasar(PC.TOPE.pendiente); assert.strictEqual(await avisado(u), true);
            for (const p of pagos.values()) if (p.external_reference.startsWith(u + '|')) p.status = 'approved';
            await pasar(DIA);
            assert.deepStrictEqual([await entregas(u), await avisado(u)], [1, false]);
        });

        await test('el banco rechaza el pago que estaba revisando: se puede volver a pagar enseguida', async () => {
            const u = await cuenta(); pas.mp = 'revision'; await tarjeta(u, 'plan:pase30'); normal();
            for (const p of pagos.values()) if (p.external_reference.startsWith(u + '|')) p.status = 'rejected';
            assert.deepStrictEqual([(await conPayPal(u, 'plan:pase30')).c, cobros(u), await entregas(u)], [200, 1, 1]);
        });

        await test('varios pagos de lo mismo a la vez: lo que se cobra es exactamente lo que se entrega', async () => {
            const u = await cuenta();
            const r = await Promise.all([tarjeta(u, 'plan:pase30'), tarjeta(u, 'plan:pase30'), conPayPal(u, 'plan:pase30')]);
            assert.ok(r.some(x => x.c === 200), JSON.stringify(r));
            const listos = r.filter(x => x.c === 200).length;
            assert.deepStrictEqual([cobros(u), await entregas(u)], [listos, listos]);
        });

        await test('dos pantallas a la vez, en dos copias del servidor: mientras una cobra, la otra no', async () => {
            const u = await cuenta(1400), una = base; await servidor(); const dos = base;
            let seguir; pas.esperar = new Promise(r => { seguir = r; });
            base = una; const primera = tarjeta(u, 'plan:pase30');
            for (let i = 0; i < 200 && !(await registros(u)).length; i++) await new Promise(r => setTimeout(r, 5));
            base = dos; const r = [await conPayPal(u, 'plan:pase30'), await conLurs(u, 'plan:pase30')];
            const otra = tarjeta(u, 'plan:pase30'); await new Promise(x => setTimeout(x, 50)); seguir(); delete pas.esperar;
            assert.deepStrictEqual([...r, await otra].map(x => [x.c, x.d.code]), Array(3).fill([409, 'PAGO_POR_CONFIRMAR']));
            assert.deepStrictEqual([(await primera).c, cobros(u), await entregas(u)], [200, 1, 1]);
        });

        await test('Lurs y tarjeta a la vez: mientras uno cobra, el otro espera', async () => {
            const u = await cuenta(1400), [a, b] = await Promise.all([conLurs(u, 'plan:pase30'), tarjeta(u, 'plan:pase30')]);
            const listos = [a, b].filter(x => x.c === 200).length;
            assert.ok(listos >= 1 && [a, b].every(x => [200, 409].includes(x.c)), JSON.stringify([a, b]));
            assert.deepStrictEqual([await entregas(u), (await registros(u)).length], [listos, 0]);
        });

        await test('el candado lo pone la base: veinte intentos a la vez desde dos copias, entra uno', async () => {
            const u = await cuenta(), copias = [1, 2].map(() => PC.crear({ logger, evento() {}, buscarMP: async () => null, ordenPayPal: async () => null }));
            const r = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => copias[i % 2].abrir({ id: `mp:${u}-${i}`, usuario: u, producto: 'plan:pase30', usd: 1, via: 'mp', referencia: 'x' })));
            assert.deepStrictEqual([r.filter(x => x.status === 'fulfilled').length, r.filter(x => x.reason?.code === 'PAGO_POR_CONFIRMAR').length, (await registros(u)).length], [1, 19, 1]);
            await assert.rejects(PC.Modelo.create({ _id: `mp:${u}-directo`, usuario: u, producto: 'plan:pase30', bloquea: true }), e => e.code === 11000);
            await PC.Modelo.deleteMany({ usuario: u });
        });

        await test('si la base no puede poner el candado no se cobra, y se recupera sola', async () => {
            const u = await cuenta(), crearIndices = PC.Modelo.createIndexes; await servidor();
            PC.Modelo.createIndexes = async () => { throw new Error('la base no pudo'); };
            try { assert.deepStrictEqual([(await tarjeta(u, 'plan:pase30')).c, cobros(u)], [500, 0]); } finally { PC.Modelo.createIndexes = crearIndices; }
            assert.deepStrictEqual([(await tarjeta(u, 'plan:pase30')).c, cobros(u), await entregas(u)], [200, 1, 1]);
        });

        for (const producto of ['plan:pase30', 'monedas:p500']) await test(`${producto}: una orden de PayPal abierta antes de pagar con tarjeta no se cobra después; una nueva sí`, async () => {
            const u = await cuenta(), vieja = (await pedir('/tienda/paypal/orden', u, { producto })).d.orderID;
            await new Promise(r => setTimeout(r, 5));
            assert.strictEqual((await tarjeta(u, producto)).c, 200);
            const r = await pedir('/tienda/paypal/capturar', u, { orderID: vieja });
            assert.deepStrictEqual([r.c, r.d.code, cobros(u), await entregas(u), (await registros(u)).length], [409, 'YA_PAGADA', 1, 1, 0]); assert.match(r.d.error, /no se cobró/);
            await new Promise(r => setTimeout(r, 5));
            assert.deepStrictEqual([(await conPayPal(u, producto)).c, cobros(u), await entregas(u)], [200, 2, 2]);
        });

        await test('con la tarjeta en revisión, una orden de PayPal de antes y pagar con Lurs también esperan', async () => {
            const u = await cuenta(5000), vieja = (await pedir('/tienda/paypal/orden', u, { producto: 'plan:pase30' })).d.orderID;
            pas.mp = 'revision'; await tarjeta(u, 'plan:pase30'); normal();
            const r = [await pedir('/tienda/paypal/capturar', u, { orderID: vieja }), await conLurs(u, 'plan:pase30')];
            assert.deepStrictEqual(r.map(x => [x.c, x.d.code]), Array(2).fill([409, 'PAGO_PENDIENTE']));
            assert.deepStrictEqual([cobros(u), await entregas(u), (await Usuario.findOne({ usuario: u }).lean()).monedas], [1, 0, 5000]);
        });

        await test('la cuenta cambia de nombre con el pago sin confirmar: se entrega a la misma cuenta', async () => {
            const u = await cuenta(), nuevo = u + 'x'; Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'monedas:p500'); normal();
            const { _id } = await Usuario.findOne({ usuario: u }).lean();
            await Usuario.updateOne({ usuario: u }, { $set: { usuario: nuevo } }); await PC.Modelo.updateMany({ usuario: u }, { $set: { usuario: nuevo } });
            await require('../modulos/nombresReservados').Modelo.create({ _id: u, uid: _id });
            await pasar(3 * MIN);
            assert.strictEqual(await entregas(nuevo), 1);
        });

        await test('la orden de otra persona no se puede usar ni deja nada anotado', async () => {
            const a = await cuenta(), b = await cuenta(), o = await pedir('/tienda/paypal/orden', a, { producto: 'plan:pase30' });
            assert.deepStrictEqual([(await pedir('/tienda/paypal/capturar', b, { orderID: o.d.orderID })).c, (await registros(b)).length, cobros(a)], [403, 0, 0]);
        });

        console.log('  — compras normales —');
        for (const [como, pagar] of [['tarjeta', tarjeta], ['PayPal', conPayPal]]) for (const producto of ['plan:pase30', 'monedas:p500']) {
            await test(`${producto} con ${como}: se cobra y se entrega; comprarlo otra vez a propósito también, ese día o al siguiente`, async () => {
                const u = await cuenta();
                for (const k of [1, 2, 3]) { if (k === 3) await pasar(DIA); const r = await pagar(u, producto); assert.strictEqual(r.c, 200, JSON.stringify(r)); assert.deepStrictEqual([cobros(u), await entregas(u), (await registros(u)).length], [k, k, 0]); }
            });
            await test(`${producto} con ${como}: rechazado, no queda nada anotado y se reintenta enseguida`, async () => {
                const u = await cuenta(); pas.mp = pas.pp = 'rechazado';
                const r = await pagar(u, producto); assert.strictEqual(r.c, 402); if (como === 'PayPal') assert.strictEqual(r.d.reintentar, true);
                assert.strictEqual((await registros(u)).length, 0); normal();
                assert.deepStrictEqual([(await pagar(u, producto)).c, cobros(u), await entregas(u)], [200, 1, 1]);
            });
        }
        await test('datos de tarjeta vencidos: lo dice como siempre y se reintenta enseguida', async () => {
            const u = await cuenta(); pas.mp = 'datos vencidos'; const r = await tarjeta(u, 'plan:pase30'); normal();
            assert.strictEqual(r.c, 402); assert.match(r.d.error, /vencieron/);
            assert.strictEqual((await tarjeta(u, 'plan:pase30')).c, 200);
        });
        await test('Premium con Lurs, dos veces', async () => {
            const u = await cuenta(1400);
            for (const k of [1, 2]) { const r = await conLurs(u, 'plan:pase30'); assert.strictEqual(r.c, 200, JSON.stringify(r)); assert.strictEqual(await entregas(u), k); }
        });
        await test('con un pago sin confirmar, otro producto sí se puede comprar', async () => {
            const u = await cuenta(); Object.assign(pas, { mp: 'sin respuesta', mpConsulta: false }); await tarjeta(u, 'plan:pase30'); normal(); pas.mpConsulta = false;
            assert.deepStrictEqual([(await conPayPal(u, 'monedas:p500')).c, await entregas(u)], [200, 1]);
            normal();
        });
        await test('las promociones no se cobran con dinero: por aquí no hay nada que confirmar', async () => {
            const u = await cuenta(), producto = 'impulso:' + 'a'.repeat(24), r = await tarjeta(u, producto);
            assert.deepStrictEqual([r.c, cobros(u), (await registros(u)).length], [409, 0, 0]); assert.match(r.d.error, /Lurs/);
        });
    } finally {
        for (const s of abiertos) s.close();
        await mongoose.disconnect(); await m.stop?.();
    }
    console.log(`\n${bien} pruebas bien`);
    process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
