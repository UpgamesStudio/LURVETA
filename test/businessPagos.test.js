/**
 * Lurveta Business — pagos de planes con Mercado Pago (el mismo motor de Premium y Lurs, rutas/tienda.js).
 * MongoDB real en memoria (réplica: transacciones y cerco del espacio) y Mercado Pago SIMULADO (transporte propio):
 * ningún cobro real. Cubre compra, precio fijado por el servidor, permisos, webhooks duplicados y concurrentes,
 * pendientes, rechazos, renovación, cambio de plan, reembolsos y contracargos proporcionales, recuperación tras
 * cortes, vencimiento, Academy por Business y que Premium y Lurs siguen igual.
 * Autónomo: `node test/businessPagos.test.js` (o `npm test`).
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.BUSINESS_BILLING_ENABLED = '1';
process.env.BUSINESS_RETENCION_FACTURACION_DIAS = '3650';
process.env.RECARGO_PASARELA = '0';   // la mecánica de pagos se prueba con el precio del plan; el recargo tiene su propia prueba al final

mongoose.model('Usuario', new mongoose.Schema({
    usuario: { type: String, unique: true }, email: String, monedas: { type: Number, default: 0 }, saldo: { type: Number, default: 0 },
    listaNegraAdmin: Boolean, notasAdmin: String, fechaListaNegra: Date, planId: String, planHasta: Date, academyHasta: Date,
    comprasAplicadas: { type: [String], default: undefined, select: false }, planesRevertidos: { type: [String], select: false },
}, { collection: 'usuarios', strict: false }));
mongoose.model('Juego', new mongoose.Schema({ usuario: String, title: String }, { collection: 'juegos', strict: false }));
const B = require('../modulos/business');
const E = require('../modulos/businessEquipos');
const P = require('../modulos/businessPlanes');
const MP = require('../modulos/mercadopago');
require('../rutas/live');   // modelo real LiveTx (ref única, tipo business)
const Usuario = mongoose.model('Usuario'), LiveTx = mongoose.model('LiveTx');

let passed = 0;
async function test(nombre, fn) {
    try { await fn(); passed++; console.log(`  ✓ ${nombre}`); }
    catch (e) { console.error(`  ✗ ${nombre}\n    ${e.stack || e.message}`); process.exitCode = 1; }
}
const silencio = { info() {}, warn() {}, error() {} };
const MES = (d = new Date()) => { const x = new Date(d); x.setMonth(x.getMonth() + 1); return x; };
const cerca = (a, b, ms = 5000, msg = '') => assert.ok(Math.abs(new Date(a) - new Date(b)) <= ms, `${msg} ${new Date(a).toISOString()} ≠ ${new Date(b).toISOString()}`);

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('pagosbusiness'));
    for (const M of [B.Workspace, E.Miembro, P.Plan, P.Suscripcion, P.Movimiento, LiveTx, Usuario]) await M.init();
    await P.asegurarBase();
    let http;
    try {
        // ── Mercado Pago simulado: guarda cada pago con lo que el servidor envió ──
        const pagos = new Map();
        let siguiente = 'approved', idPago = 700000, llamadasPago = [];
        const mpEnv = { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'APP_USR-pk', MERCADOPAGO_TASA_USD: '4000', MERCADOPAGO_WEBHOOK_SECRET: 'secreto-webhook-de-prueba' };
        const mp = MP.crear({ env: mpEnv, transporte: async (metodo, ruta, cuerpo) => {
            if (ruta === '/users/me') return { status: 200, data: { site_id: 'MCO' } };
            if (metodo === 'POST' && ruta === '/v1/payments') {
                llamadasPago.push(cuerpo);
                const pg = { id: ++idPago, status: siguiente, status_detail: siguiente === 'rejected' ? 'cc_rejected_insufficient_amount' : 'accredited', transaction_amount: cuerpo.transaction_amount, currency_id: 'COP', external_reference: cuerpo.external_reference };
                pagos.set(String(pg.id), pg);
                return { status: 201, data: pg };
            }
            if (ruta.startsWith('/v1/payments/search')) { const ref = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: [...pagos.values()].filter(x => x.external_reference === ref) } }; }
            const pg = pagos.get(ruta.split('/').pop());
            return pg ? { status: 200, data: pg } : { status: 404, data: {} };
        } });
        await mp.verificar();

        const app = express();
        app.use(express.json());
        const conUsuario = (req, res, next) => { req.usuario = req.headers['x-usuario']; req.usuario ? next() : res.status(401).json({ success: false }); };
        const Tienda = require('../rutas/tienda');
        const avisos = [];
        const Notificacion = { create: async d => { avisos.push(d); return d; } };
        const tienda = Tienda.registrar(app, { verificarToken: conUsuario, Usuario, LiveTx, Notificacion, paypal: { activo: () => false, estado: () => ({}) }, acceso: {}, logger: silencio, apiUrlSelf: '', Juego: null, mp });
        http = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
        const base = `http://127.0.0.1:${http.address().port}`;
        const pedir = (ruta, usuario, cuerpo) => fetch(base + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-usuario': usuario }, body: cuerpo ? JSON.stringify(cuerpo) : undefined })
            .then(async r => ({ status: r.status, d: await r.json().catch(() => ({})) }));
        const tarjeta = { token: 'tok_prueba', payment_method_id: 'visa', transaction_amount: 1, payer: { email: 'x@example.com' } };
        // Comprar lo mismo otra vez a los pocos minutos pide un sí (rutas/tienda.js): se contesta como la web
        const pagar = async (usuario, producto, extra = {}) => {
            const enviar = si => pedir('/pagos/mp/pagar', usuario, { producto, formData: tarjeta, clave: crypto.randomBytes(8).toString('hex'), si, ...extra }), r = await enviar();
            return r.d.pregunta ? enviar([r.d.pregunta.si]) : r;
        };
        const webhook = id => {
            const ts = String(Math.floor(Date.now() / 1000)), requestId = 'aviso-' + crypto.randomBytes(4).toString('hex');
            const v1 = crypto.createHmac('sha256', mpEnv.MERCADOPAGO_WEBHOOK_SECRET).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
            return fetch(`${base}/pagos/mercadopago/webhook?data.id=${id}&type=payment`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${v1}` }, body: JSON.stringify({ type: 'payment', data: { id } }) }).then(r => r.status);
        };
        const estadoMP = (id, status) => { pagos.get(String(id)).status = status; };

        // Planes configurados en el panel admin (los precios NO están en el código)
        const funciones = { analiticaAvanzada: true, herramientasPro: true, shieldCloud: false, academy: true };
        await P.Plan.create({ _id: 'equipo', nombre: 'Equipo', estado: 'activo', precio: { importe: 20, moneda: 'USD', periodo: 'mes' }, limites: { ...P.BASE.limites, miembros: 50 }, funciones });
        await P.Plan.create({ _id: 'empresa', nombre: 'Empresa', estado: 'activo', precio: { importe: 40, moneda: 'USD', periodo: 'mes' }, limites: { ...P.BASE.limites, miembros: 200 }, funciones });
        await P.Plan.create({ _id: 'gratis', nombre: 'Gratis', estado: 'activo', precio: { importe: null, periodo: 'mes' }, limites: P.BASE.limites, funciones: P.BASE.funciones });
        await P.Plan.create({ _id: 'en-uc', nombre: 'En Lurs', estado: 'activo', precio: { importe: 500, moneda: 'UC', periodo: 'mes' }, limites: P.BASE.limites, funciones: P.BASE.funciones });

        let n = 0;
        const cuenta = async pre => (await Usuario.create({ usuario: `${pre}${++n}`, email: `${pre}${n}@example.com` })).toObject();
        const espacio = async u => B.asegurarWorkspace(u, 'Estudio', '');
        const sub = wsId => P.Suscripcion.findOne({ workspaceId: wsId }).lean();
        const movs = async wsId => { await P.volcarDe(wsId); return P.Movimiento.find({ workspaceId: wsId }).sort({ fecha: 1, _id: 1 }).lean(); };

        const dueno = await cuenta('dueno'), w = await espacio(dueno);
        const producto = `business:${w._id}:equipo`;

        await test('cotizar: el servidor fija el precio del plan del panel admin (US$20 → COP 80.000)', async () => {
            const r = await pedir('/tienda/cotizar?producto=' + encodeURIComponent(producto), dueno.usuario);
            assert.equal(r.status, 200, JSON.stringify(r.d));
            assert.deepEqual([r.d.usd, r.d.local, r.d.nombre, r.d.periodo], [20, 80000, 'Equipo', 'mes']);
        });

        await test('permisos: solo el propietario compra; un admin del espacio o un extraño no', async () => {
            const adminWs = await cuenta('adminws'), extrano = await cuenta('extrano');
            await E.Miembro.create({ workspaceId: w._id, usuarioId: adminWs._id, rol: 'admin', estado: 'activo' });
            const antes = llamadasPago.length;
            for (const u of [adminWs, extrano]) {
                const r = await pagar(u.usuario, producto);
                assert.equal(r.status, 409, JSON.stringify(r.d));
                assert.ok(/permite|no encontrado/i.test(r.d.error), r.d.error);
            }
            assert.equal(llamadasPago.length, antes, 'no se llamó a Mercado Pago');
        });

        await test('productos inválidos: plan en Lurs, gratuito, base, inexistente o espacio con formato falso → sin cobro', async () => {
            const antes = llamadasPago.length;
            for (const p of [`business:${w._id}:en-uc`, `business:${w._id}:gratis`, `business:${w._id}:base`, `business:${w._id}:noexiste`]) {
                const r = await pagar(dueno.usuario, p);
                assert.equal(r.status, 409, p + ' ' + JSON.stringify(r.d));
            }
            for (const p of ['business:ws_x:equipo', `business:${w._id}:EQUIPO`, `business:${w._id}:equipo;x`]) assert.equal(Tienda.parsear(p), null, p);
            assert.equal(llamadasPago.length, antes);
        });

        await test('Business solo con tarjeta de Mercado Pago: Lurs y PayPal lo rechazan', async () => {
            const r = await pedir('/tienda/pagar', dueno.usuario, { producto, metodo: 'upcoins', clave: 'clave-uc-123' });
            assert.equal(r.status, 409); assert.match(r.d.error, /tarjeta/);
        });

        let pagoAlta;
        await test('compra aprobada: el navegador no fija el monto; se activa el plan con Academy y su historial', async () => {
            const r = await pagar(dueno.usuario, producto);
            assert.equal(r.status, 200, JSON.stringify(r.d));
            assert.equal(r.d.estado, 'aprobado');
            const cuerpo = llamadasPago[llamadasPago.length - 1];
            assert.equal(cuerpo.transaction_amount, 80000, 'monto del servidor, no el transaction_amount del navegador');
            assert.match(cuerpo.external_reference.replace(`${dueno.usuario}|${producto}|80000|20||`, 'ok|'), /^ok\|[a-f\d]{24}$/, 'usuario, producto, monto, usd y el intento');
            pagoAlta = idPago;
            const c = await P.capacidades(w);
            assert.deepEqual([c.plan.id, c.suscripcion.origen, c.limites.miembros, c.funciones.academy], ['equipo', 'proveedor', 50, true]);
            cerca(c.vigencia.hasta, MES(), 10000, 'un mes');
            // PR #81 · hallazgo 3: el plan marca «analítica avanzada» y «herramientas profesionales», pero no tienen efecto:
            // ni las capacidades ni el catálogo del cliente las dan por incluidas; el panel admin sí ve lo configurado.
            assert.deepEqual([c.funciones.analiticaAvanzada, c.funciones.herramientasPro, c.funciones.shieldCloud], [false, false, false]);
            const pub = (await P.listarPlanes()).find(x => x.id === 'equipo'), adm = (await P.listarPlanes({ admin: true })).find(x => x.id === 'equipo');
            assert.deepEqual(pub.funciones, { analiticaAvanzada: false, herramientasPro: false, shieldCloud: false, academy: true });
            assert.equal(adm.funciones.analiticaAvanzada, true);
            assert.deepEqual(P.funcionesPublicas(), { funciones: { academy: P.FUNCIONES.academy }, proximas: ['Analítica avanzada', 'Herramientas profesionales', 'Shield Cloud'] });
            cerca(r.d.business.hasta, c.vigencia.hasta, 0);
            const tx = await LiveTx.findOne({ ref: `mp:${pagoAlta}` }).lean();
            assert.deepEqual([tx.tipo, tx.acreditada, tx.usd, tx.planId, tx.metodo], ['business', true, 20, producto, 'tarjeta_mp']);
            const ms = await movs(w._id);
            assert.deepEqual(ms.map(x => [x.tipo, x.importe, x.moneda]), [['alta', 20, 'USD']]);
            assert.ok((await E.academyDe(dueno._id))?.espacio === w._id, 'Academy por Business para el propietario');
        });

        await test('webhooks duplicados y simultáneos del mismo pago: una sola activación', async () => {
            const finAntes = (await sub(w._id)).fin;
            const r = await Promise.all(Array.from({ length: 6 }, () => webhook(pagoAlta)));
            assert.deepEqual(r, Array(6).fill(200));
            const s = await sub(w._id);
            assert.equal(+s.fin, +finAntes, 'no suma tiempo');
            assert.equal(s.pagos.length, 1);
            assert.equal((await movs(w._id)).length, 1);
            assert.equal(await LiveTx.countDocuments({ ref: `mp:${pagoAlta}` }), 1);
        });

        let pagoRenov;
        await test('renovación: un nuevo pago del mismo plan suma un periodo al final', async () => {
            const finAntes = (await sub(w._id)).fin;
            const r = await pagar(dueno.usuario, producto);
            assert.equal(r.status, 200); assert.equal(r.d.business.renovacion, true);
            pagoRenov = idPago;
            const s = await sub(w._id);
            assert.equal(+s.fin, +MES(finAntes));
            assert.deepEqual((await movs(w._id)).map(x => x.tipo), ['alta', 'renovacion']);
        });

        await test('pendiente: no da nada hasta que el webhook confirma la aprobación', async () => {
            const u = await cuenta('pend'), w2 = await espacio(u);
            siguiente = 'in_process';
            const r = await pagar(u.usuario, `business:${w2._id}:equipo`);
            siguiente = 'approved';
            assert.equal(r.d.estado, 'pendiente');
            assert.equal((await P.capacidades(w2)).plan.id, 'base');
            assert.equal(await webhook(idPago), 200, 'pendiente: el aviso no entrega');
            assert.equal((await P.capacidades(w2)).plan.id, 'base');
            estadoMP(idPago, 'approved');
            assert.equal(await webhook(idPago), 200);
            assert.equal((await P.capacidades(w2)).plan.id, 'equipo');
        });

        await test('rechazado: 402 con motivo claro y nada aplicado', async () => {
            const u = await cuenta('rech'), w3 = await espacio(u);
            siguiente = 'rejected';
            const r = await pagar(u.usuario, `business:${w3._id}:equipo`);
            siguiente = 'approved';
            assert.equal(r.status, 402);
            assert.equal(await sub(w3._id), null);
            assert.equal(await LiveTx.countDocuments({ ref: `mp:${idPago}` }), 0);
        });

        await test('webhook con monto o moneda alterados, o sin monto en la referencia: no activa', async () => {
            const u = await cuenta('alt'), w4 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w4._id}:equipo`);
            siguiente = 'approved';
            const pg = pagos.get(String(idPago));
            Object.assign(pg, { status: 'approved', transaction_amount: 4000 });
            assert.equal(await webhook(idPago), 200);
            Object.assign(pg, { transaction_amount: 80000, currency_id: 'USD' });
            assert.equal(await webhook(idPago), 200);
            Object.assign(pg, { currency_id: 'COP', external_reference: `${u.usuario}|business:${w4._id}:equipo` });
            assert.equal(await webhook(idPago), 200);
            assert.equal(await sub(w4._id), null, 'nada activado');
        });

        await test('concurrencia: dos pagos distintos aprobados a la vez suman dos periodos exactos', async () => {
            const u = await cuenta('conc'), w5 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w5._id}:equipo`); const a = idPago;
            // Mientras el primero está en revisión no se abre otro por aquí; el segundo llega como lo haría uno anterior a esa regla
            const otra = await pagar(u.usuario, `business:${w5._id}:equipo`);
            assert.deepEqual([otra.status, otra.d.code, idPago], [409, 'PAGO_PENDIENTE', a]); assert.match(otra.d.error, /sigue en revisión/);
            const b = ++idPago; pagos.set(String(b), { ...pagos.get(String(a)), id: b });
            siguiente = 'approved';
            estadoMP(a, 'approved'); estadoMP(b, 'approved');
            const inicio = new Date();
            assert.deepEqual(await Promise.all([webhook(a), webhook(b), webhook(a), webhook(b)]), [200, 200, 200, 200]);
            const s = await sub(w5._id);
            assert.equal(s.pagos.length, 2);
            cerca(s.fin, MES(MES(inicio)), 15000, 'dos meses');
            assert.equal((await movs(w5._id)).length, 2);
        });

        await test('reembolso de la renovación: retira exactamente su periodo; repetido no retira más', async () => {
            const s0 = await sub(w._id), tramo = s0.pagos.find(x => x.ref === `mp:${pagoRenov}`);
            estadoMP(pagoRenov, 'refunded');
            assert.equal(await webhook(pagoRenov), 200);
            assert.equal(await webhook(pagoRenov), 200);
            const s = await sub(w._id);
            assert.equal(+s.fin, +s0.fin - (tramo.hasta - tramo.desde));
            assert.equal(s.estado, 'activa');
            assert.equal((await LiveTx.findOne({ ref: `mp:${pagoRenov}` }).lean()).estado, 'revertida');
            const ms = await movs(w._id);
            assert.deepEqual(ms.map(x => [x.tipo, x.importe]), [['alta', 20], ['renovacion', 20], ['reembolso', -20]], 'el historial conserva cobro y reembolso');
            assert.equal((await Usuario.findOne({ usuario: dueno.usuario }).lean()).listaNegraAdmin, undefined, 'un reembolso no sanciona');
        });

        await test('contracargo del alta: sin tiempo pagado, vence ya (base, sin Academy) y se restringe la cuenta', async () => {
            estadoMP(pagoAlta, 'charged_back');
            assert.equal(await webhook(pagoAlta), 200);
            const c = await P.capacidades(w);
            assert.deepEqual([c.plan.id, c.funciones.academy], ['base', false]);
            assert.equal((await sub(w._id)).estado, 'vencida');
            assert.equal(await E.academyDe(dueno._id), null);
            assert.equal((await Usuario.findOne({ usuario: dueno.usuario }).lean()).listaNegraAdmin, true);
            const r = await pagar(dueno.usuario, producto);
            assert.equal(r.status, 403, 'la cuenta restringida ya no paga');
        });

        await test('recuperación: un corte durante el reembolso queda pendiente y la conciliación lo termina', async () => {
            const u = await cuenta('rec'), w6 = await espacio(u);
            const r = await pagar(u.usuario, `business:${w6._id}:equipo`); assert.equal(r.status, 200);
            const id = idPago;
            const orig = P.Suscripcion.updateOne;
            P.Suscripcion.updateOne = function (...a) { if (a[1]?.$push?.pagosRevertidos) { P.Suscripcion.updateOne = orig; throw new Error('corte simulado'); } return orig.apply(this, a); };
            estadoMP(id, 'refunded');
            assert.equal(await webhook(id), 500, 'fallo: Mercado Pago reintentará');
            P.Suscripcion.updateOne = orig;
            assert.equal((await LiveTx.findOne({ ref: `mp:${id}` }).lean()).reversionPendiente, true);
            assert.equal((await P.capacidades(w6)).plan.id, 'equipo', 'aún sin revertir');
            await tienda.recuperarPlanes();
            assert.equal((await P.capacidades(w6)).plan.id, 'base');
            const tx = await LiveTx.findOne({ ref: `mp:${id}` }).lean();
            assert.deepEqual([tx.estado, tx.reversionPendiente], ['revertida', false]);
        });

        await test('recuperación: un corte al activar deja el pago sin acreditar y el reintento lo aplica una vez', async () => {
            const u = await cuenta('corte'), w7 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w7._id}:equipo`);
            siguiente = 'approved';
            estadoMP(idPago, 'approved');
            const orig = P.Suscripcion.create;
            P.Suscripcion.create = function () { P.Suscripcion.create = orig; throw new Error('corte simulado'); };
            assert.equal(await webhook(idPago), 500);
            P.Suscripcion.create = orig;
            assert.equal((await LiveTx.findOne({ ref: `mp:${idPago}` }).lean()).acreditada, false);
            assert.equal(await webhook(idPago), 200);
            const s = await sub(w7._id);
            assert.equal(s.pagos.length, 1);
            assert.equal((await LiveTx.findOne({ ref: `mp:${idPago}` }).lean()).acreditada, true);
        });

        await test('cambio de plan pagado: lo que quedaba se convierte en tiempo del nuevo (no se pierde)', async () => {
            const u = await cuenta('cambio'), w8 = await espacio(u);
            await pagar(u.usuario, `business:${w8._id}:equipo`);
            const ahora = new Date();
            const r = await pagar(u.usuario, `business:${w8._id}:empresa`);
            assert.equal(r.status, 200, JSON.stringify(r.d));
            const s = await sub(w8._id), tramo = s.pagos[1];
            // ~1 mes de Equipo (US$20) vale ~medio mes de Empresa (US$40)
            const restante = MES(ahora) - ahora, esperado = new Date(+ahora + restante * (20 / restante) / (40 / (MES(ahora) - ahora)));
            cerca(tramo.desde, esperado, 15000, 'crédito proporcional');
            assert.equal(s.planId, 'empresa');
            assert.equal(+s.fin, +MES(tramo.desde));
        });

        await test('un plan de pago no se activa sin pagar ni se pisa con uno gratuito; cancelar no aplica al prepago', async () => {
            const u = await cuenta('reglas'), w9 = await espacio(u);
            await assert.rejects(P.suscribir(w9, 'equipo', '@' + u.usuario), e => e.code === 'PAGO_REQUERIDO' && e.status === 402);
            await pagar(u.usuario, `business:${w9._id}:equipo`);
            const fresco = await B.Workspace.findById(w9._id).lean();
            await assert.rejects(P.suscribir(fresco, 'gratis', '@' + u.usuario), e => e.code === 'PREPAGO');
            await assert.rejects(P.cancelar(fresco, '@' + u.usuario), e => e.code === 'PREPAGO');
            assert.equal((await P.capacidades(fresco)).plan.id, 'equipo');
        });

        await test('vencimiento: el plan pagado vence exactamente en su fin (sin cobros automáticos)', async () => {
            const u = await cuenta('vence'), w10 = await espacio(u);
            await pagar(u.usuario, `business:${w10._id}:equipo`);
            const fin = (await sub(w10._id)).fin;
            await P.procesarVencimientos({ ahora: new Date(+fin + 1000) });
            const s = await sub(w10._id);
            assert.equal(s.estado, 'vencida');
            assert.equal(+s.fin, +fin);
            assert.equal((await P.vigente(w10._id, new Date(+fin + 1000))).plan._id, 'base');
        });

        await test('Academy para miembros con academy.usar mientras el plan pagado está vigente', async () => {
            const u = await cuenta('acad'), w11 = await espacio(u), miembro = await cuenta('miembro');
            await E.Miembro.create({ workspaceId: w11._id, usuarioId: miembro._id, rol: 'desarrollador', estado: 'activo' });
            assert.equal(await E.academyDe(miembro._id), null);
            await pagar(u.usuario, `business:${w11._id}:equipo`);
            const a = await E.academyDe(miembro._id);
            assert.equal(a?.espacio, w11._id);
            cerca(a.hasta, (await sub(w11._id)).fin, 0);
        });

        await test('espacio eliminado antes de la aprobación: el pago queda registrado sin activar para su reembolso', async () => {
            const u = await cuenta('borrado'), w12 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w12._id}:equipo`);
            siguiente = 'approved';
            await B.Workspace.updateOne({ _id: w12._id }, { $set: { estado: 'eliminando' } });
            estadoMP(idPago, 'approved');
            assert.equal(await webhook(idPago), 200, 'definitivo: no se reintenta sin fin');
            const tx = await LiveTx.findOne({ ref: `mp:${idPago}` }).lean();
            assert.deepEqual([tx.tipo, tx.acreditada], ['business', false]);
            assert.equal(await sub(w12._id), null);
        });

        await test('cobros desactivados: ni cotiza ni cobra', async () => {
            process.env.BUSINESS_BILLING_ENABLED = '0';
            const u = await cuenta('off'), w13 = await espacio(u), antes = llamadasPago.length;
            const r = await pagar(u.usuario, `business:${w13._id}:equipo`);
            process.env.BUSINESS_BILLING_ENABLED = '1';
            assert.equal(r.status, 409); assert.match(r.d.error, /aún no están disponibles/);
            assert.equal(llamadasPago.length, antes);
        });

        await test('aviso de activación una sola vez aunque lleguen la respuesta y el webhook a la vez', async () => {
            const u = await cuenta('aviso'), w14 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w14._id}:equipo`);
            siguiente = 'approved';
            estadoMP(idPago, 'approved');
            await Promise.all([webhook(idPago), webhook(idPago), webhook(idPago)]);
            assert.equal(avisos.filter(a => a.destinatario === u.usuario && /activado/.test(a.mensaje)).length, 1);
        });

        await test('carrera reembolso → activación: un pago reembolsado antes de aplicarse ya no se aplica (con y sin suscripción)', async () => {
            for (const conSub of [false, true]) {
                const u = await cuenta('carrera'), w15 = await espacio(u);
                if (conSub) await pagar(u.usuario, `business:${w15._id}:equipo`);
                const finAntes = (await sub(w15._id))?.fin || null;
                const ref = 'mp:carrera-' + conSub;
                assert.deepEqual(await P.revertirPago(w15._id, ref, { motivo: 'prueba' }), { sinEfecto: true });
                const r = await P.aplicarPago(w15._id, { planId: 'equipo', ref, usd: 20, por: '@' + u.usuario });
                assert.equal(r.repetida, true, 'la activación tardía choca con la marca del reembolso');
                const s = await sub(w15._id);
                assert.ok(!s.pagos?.some(x => x.ref === ref));
                assert.equal(+(s.estado === 'vencida' ? null : s.fin), +finAntes, 'no suma tiempo');
                if (!conSub) assert.equal((await P.capacidades(w15)).plan.id, 'base');
            }
        });

        await test('panel admin: asignar o revocar no pisa ni borra tiempo pagado', async () => {
            const u = await cuenta('admin'), w16 = await espacio(u);
            await pagar(u.usuario, `business:${w16._id}:equipo`);
            const rev = (await P.registro(w16._id)).rev;
            await assert.rejects(P.asignar(w16._id, 'empresa', { por: 'Lurveta', admin: 'auditora', motivo: 'alianza', rev }), e => e.code === 'PREPAGO');
            await assert.rejects(P.revocar(w16._id, { por: 'Lurveta', admin: 'auditora', motivo: 'x', rev }), e => e.code === 'PREPAGO');
            assert.equal((await P.capacidades(w16)).plan.id, 'equipo');
        });

        await test('incidencia (plan devuelto a borrador): registrada y avisada una sola vez; reembolso tras eliminar el espacio queda en el historial retenido', async () => {
            const u = await cuenta('incid'), w17 = await espacio(u);
            siguiente = 'in_process';
            await pagar(u.usuario, `business:${w17._id}:empresa`);
            siguiente = 'approved';
            await P.Plan.updateOne({ _id: 'empresa' }, { $set: { estado: 'borrador' } });
            estadoMP(idPago, 'approved');
            assert.equal(await webhook(idPago), 200); assert.equal(await webhook(idPago), 200);
            await P.Plan.updateOne({ _id: 'empresa' }, { $set: { estado: 'activo' } });
            const tx = await LiveTx.findOne({ ref: `mp:${idPago}` }).lean();
            assert.equal(tx.acreditada, false); assert.match(tx.incidencia, /^PLAN/);
            assert.equal(avisos.filter(a => a.destinatario === u.usuario && /reembolso/.test(a.mensaje)).length, 1);
            // Pago entregado y después reembolsado con el espacio ya eliminado: el historial retenido lo registra
            const u2 = await cuenta('elim'), w18 = await espacio(u2);
            await pagar(u2.usuario, `business:${w18._id}:equipo`);
            const id = idPago;
            await P.alEliminarEspacio(w18._id);
            await B.Workspace.deleteOne({ _id: w18._id });
            estadoMP(id, 'refunded');
            assert.equal(await webhook(id), 200);
            const ret = await P.Movimiento.find({ workspaceId: w18._id, retenido: true }).sort({ fecha: 1 }).lean();
            assert.deepEqual(ret.map(x => [x.tipo, x.importe]), [['alta', 20], ['reembolso', -20]]);
            assert.equal((await LiveTx.findOne({ ref: `mp:${id}` }).lean()).estado, 'revertida');
        });

        await test('Premium y Lurs siguen igual con el mismo motor', async () => {
            const u = await cuenta('premium');
            let r = await pagar(u.usuario, 'plan:pase30');
            assert.equal(r.status, 200, JSON.stringify(r.d));
            assert.equal(llamadasPago[llamadasPago.length - 1].transaction_amount, mp.montoLocal(Tienda.PLANES.find(p => p.id === 'pase30').usd));
            const yo = await Usuario.findOne({ usuario: u.usuario }).lean();
            assert.equal(yo.planId, 'pase30'); assert.ok(yo.planHasta > new Date());
            r = await pagar(u.usuario, 'monedas:p500');
            assert.equal(r.status, 200, JSON.stringify(r.d));
            assert.ok((await Usuario.findOne({ usuario: u.usuario }).lean()).monedas > 0);
            assert.equal(await LiveTx.countDocuments({ usuario: u.usuario, tipo: 'business' }), 0);
        });
        await test('catálogo F3: Profesional 50 GB (US$14,99) y Business 200 GB (US$39,99); borrador sin cobros, activo con ellos; el panel manda', async () => {
            await P.asegurarCatalogo({});   // cobros apagados
            let [pro, biz] = await Promise.all(['profesional', 'business'].map(id => P.Plan.findById(id).lean()));
            assert.deepEqual([pro.estado, pro.precio.importe, pro.limites.almacenamientoGb, biz.estado, biz.precio.importe, biz.limites.almacenamientoGb], ['borrador', 14.99, 50, 'borrador', 39.99, 200]);
            assert.equal(pro.funciones.academy, false, 'sin funciones que no se aprobaron');
            await P.asegurarCatalogo();     // cobros encendidos (entorno de esta prueba)
            [pro, biz] = await Promise.all(['profesional', 'business'].map(id => P.Plan.findById(id).lean()));
            assert.deepEqual([pro.estado, biz.estado], ['activo', 'activo']);
            await P.Plan.updateOne({ _id: 'business' }, { $set: { estado: 'retirado', 'precio.importe': 45 }, $inc: { rev: 1 } });   // lo edita el panel
            await P.asegurarCatalogo();
            biz = await P.Plan.findById('business').lean();
            assert.deepEqual([biz.estado, biz.precio.importe], ['retirado', 45], 'no pisa lo que cambió el panel');
            const u = await cuenta('cat'), ws = await espacio(u);
            const c = await P.cotizar(ws, 'profesional');
            assert.equal(c.usd, 14.99, 'neto del plan');
            assert.equal(Tienda.precioUsd({ tipo: 'business', usd: c.usd }, 'tarjeta_mp'), require('../modulos/recargo').total(14.99, 'tarjeta_mp'), 'el cliente paga además la comisión');
            await P.aplicarPago(ws._id, { planId: 'profesional', ref: 'mp:cat-1', usd: 14.99, por: '@' + u.usuario });
            assert.equal((await P.capacidades(ws)).limites.almacenamientoGb, 50, 'el espacio pasa a 50 GB');
        });
        await test('comisión de la pasarela (F3): el cliente paga plan + comisión; la suscripción cuenta solo el precio del plan', async () => {
            process.env.RECARGO_PASARELA = '1';
            try {
                const u = await cuenta('recargo'), ws = await espacio(u), prod = `business:${ws._id}:equipo`;
                const total = require('../modulos/recargo').total(20, 'tarjeta_mp'), local = Math.ceil(total * 4000 / 100) * 100;
                const cot = await pedir('/tienda/cotizar?producto=' + encodeURIComponent(prod), u.usuario);
                assert.deepEqual([cot.d.usd, cot.d.neto, cot.d.local], [total, 20, local], JSON.stringify(cot.d));
                const r = await pagar(u.usuario, prod);
                assert.equal(r.status, 200, JSON.stringify(r.d));
                const cuerpo = llamadasPago[llamadasPago.length - 1];
                assert.equal(cuerpo.transaction_amount, local);
                assert.match(cuerpo.external_reference.replace(`${u.usuario}|${prod}|${local}|${total}|20|`, 'ok|'), /^ok\|[a-f\d]{24}$/, 'el neto viaja en la referencia');
                assert.equal((await LiveTx.findOne({ usuario: u.usuario, tipo: 'business' }).lean()).usd, total, 'el registro guarda lo cobrado');
                assert.deepEqual((await sub(ws._id)).pagos.map(x => x.usd), [20], 'la suscripción cuenta el precio del plan');
            } finally { process.env.RECARGO_PASARELA = '0'; }
        });
    } finally {
        if (http) http.close();
        await mongoose.disconnect();
        await m.stop();
    }
    console.log(`\n${passed} pruebas de pagos Business OK${process.exitCode ? ' (con fallos)' : ''}`);
    process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
