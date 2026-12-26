/**
 * Comprar un plan en la ventana de Mercado Pago o PayPal (modulos/compras.js). Proveedores SIMULADOS: ningún cobro real.
 * Aprobado, pendiente (PSE), rechazado, cancelado, doble toque, cambio de medio, aviso que no llega y pago doble.
 * Autónomo: `node test/compras.test.js`.
 */
'use strict';
const assert = require('assert');
const Compras = require('../modulos/compras');
const MP = require('../modulos/mercadopago');
const PayPal = require('../modulos/paypal');

let bien = 0;
async function test(n, fn) { try { await fn(); bien++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.stack}`); process.exitCode = 1; } }
const PLAN = { 'plan:pase30': { nombre: 'Premium 30 días', usd: 13.99, dias: 30, monedasRegalo: 140 }, 'plan:avanzado30': { nombre: 'Avanzado 30 días', usd: 18.99, dias: 30, monedasRegalo: 190 } };

async function mundo({ mpApagado = false } = {}) {
    let t = Date.parse('2026-12-25T20:00:00Z');
    const prefs = new Map(), pagos = [], ordenes = new Map(), entregas = [], dobles = [], llamadas = [];
    let caido = false, n = 0;
    const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'APP_USR-pk', MERCADOPAGO_TASA_USD: '4000' }, transporte: async (m, ruta, cuerpo, extra) => {
        llamadas.push([m, ruta, cuerpo, extra]);
        if (ruta === '/users/me') return { status: mpApagado ? 401 : 200, data: { site_id: 'MCO' } };
        if (caido) throw new Error('sin red');
        if (m === 'POST' && ruta === '/checkout/preferences') { const id = `pref-${++n}abcdef`; prefs.set(id, { ...cuerpo, id }); return { status: 201, data: { id, init_point: `https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=${id}` } }; }
        if (m === 'PUT') { Object.assign(prefs.get(ruta.split('/').pop()), cuerpo); return { status: 200, data: {} }; }
        if (ruta.startsWith('/v1/payments/search')) { const ref = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: pagos.filter(p => p.external_reference === ref).slice().reverse() } }; }
        return { status: 404, data: {} };
    } });
    await mp.verificar();
    const paypal = PayPal.crear({ PAYPAL_CLIENT_ID: 'i', PAYPAL_CLIENT_SECRET: 's', PAYPAL_MODE: 'sandbox' }, null, { transporte: async (m, ruta, cuerpo) => {
        if (caido) throw new Error('sin red');
        if (m === 'POST' && ruta === '/v2/checkout/orders') { const id = `ORDEN${String(++n).padStart(8, '0')}`; ordenes.set(id, { status: 'CREATED', purchase_units: cuerpo.purchase_units, app: cuerpo.application_context }); return { status: 201, data: { id, links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }] } }; }
        const o = ordenes.get(ruta.split('/')[4]);
        return o ? { status: 200, data: o } : { status: 404, data: {} };
    } });
    await paypal.verificar();
    const vistos = new Set();
    const entregar = (ref, usuario, producto) => { if (vistos.has(ref)) return; vistos.add(ref); entregas.push({ ref, usuario, producto }); };
    const repo = Compras.repoMemoria();
    const d = {
        repo, mp, paypal, logger: { info() {}, warn() {}, error() {} }, ahora: () => new Date(t), urlApi: () => 'https://api.prueba',
        parsear: s => PLAN[s] ? { tipo: 'plan', plan: PLAN[s], id: s } : /^monedas:/.test(s) ? { tipo: 'monedas', id: s } : null,
        precioUsd: p => p.plan.usd, descripcion: p => p.plan.nombre, validar: async () => null, traducirRechazo: MP.traducirRechazo,
        puedePagar: async u => u === 'sancionada' ? null : 'persona@example.com',
        aplicarPagoMP: async p => { const [u, prod, monto] = p.referencia.split('|'); if (Math.abs(p.monto - Number(monto)) > 1) return { estado: 'revision' }; entregar(`mp:${p.id}`, u, prod); return { estado: 'aprobada' }; },
        confirmarPayPal: async (id, u, { cobrar } = {}) => { const o = await paypal.consultarOrden(id); if (!o) throw new Error('nada'); if (o.captura === 'PENDING') return { estado: 'pendiente' }; if (o.captura === 'DECLINED') return { estado: 'rechazada', motivo: 'PayPal no aprobó el pago.' }; if (o.estado !== 'APPROVED' || !cobrar) return { estado: 'abierta' }; entregar(`paypal:${id}`, u, ordenes.get(id).purchase_units[0].reference_id); return { estado: 'aprobada', pago: `paypal:${id}` }; },
        alDoble: (c, ids) => dobles.push(ids),
    };
    return { C: Compras.crear(d), d, repo, prefs, pagos, ordenes, entregas, dobles, llamadas, pasar: ms => { t += ms; }, caer: v => { caido = v; },
        pagar: (c, status = 'approved', detalle = 'accredited') => pagos.push({ id: 900000 + pagos.length, status, status_detail: detalle, transaction_amount: c.monto, currency_id: 'COP', external_reference: repo._todas.get(c.id).referencia }) };
}
const falla = async (p, code) => { try { await p; } catch (e) { assert.strictEqual(e.code, code, e.stack); return e; } assert.fail(`debía fallar con ${code}`); };

(async () => {
    console.log('\nCompras en la ventana del proveedor');
    await test('Mercado Pago: precio del servidor, una cuota, sin efectivo, vuelta y vencimiento', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago', canal: 'publica', monto: 1, usd: 0.01 });
        const p = [...w.prefs.values()][0];
        assert.strictEqual(c.monto, 56000); assert.strictEqual(c.moneda, 'COP'); assert.strictEqual(c.regalo, 140);
        assert.strictEqual(p.items[0].unit_price, 56000); assert.strictEqual(p.payment_methods.installments, 1);
        assert.deepStrictEqual(p.payment_methods.excluded_payment_types.map(x => x.id), ['ticket', 'atm']);
        assert.strictEqual(p.back_urls.success, `https://api.prueba/pagos/vuelta/${c.id}`);
        assert.strictEqual(p.external_reference, `ana|plan:pase30|56000|13.99||${c.id}`);
        assert.ok(/^https:\/\/www\.mercadopago\.com\.co\//.test(c.url)); assert.strictEqual(p.expiration_date_to, '2026-12-25T21:00:00.000Z');
    });
    await test('PayPal: mismo precio en dólares y vuelta a la app', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal', canal: 'publica' });
        const o = [...w.ordenes.values()][0];
        assert.strictEqual(c.monto, 13.99); assert.strictEqual(o.purchase_units[0].amount.value, '13.99'); assert.strictEqual(o.purchase_units[0].custom_id, 'ana');
        assert.strictEqual(o.app.return_url, `https://api.prueba/pagos/vuelta/${c.id}`); assert.strictEqual(new URL(c.url).host, 'www.sandbox.paypal.com');
    });
    await test('volver sin pagar no enciende nada, aunque la app diga que pagó', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'abierta'); assert.strictEqual(w.entregas.length, 0);
        assert.strictEqual((await w.C.cancelar('ana', c.id)).estado, 'cancelada');
        assert.ok(Date.parse([...w.prefs.values()][0].expiration_date_to) < Date.now() + 1000, 'la ventana queda cerrada en Mercado Pago');
    });
    await test('aprobado: entrega una sola vez aunque se pregunte muchas veces a la vez', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c);
        const r = await Promise.all(Array.from({ length: 8 }, () => w.C.estado('ana', c.id)));
        assert.ok(r.every(x => x.estado === 'aprobada')); assert.strictEqual(w.entregas.length, 1);
        await w.C.revisar(); assert.strictEqual(w.entregas.length, 1);
    });
    await test('dos toques seguidos abren la misma ventana, no dos', async () => {
        const w = await mundo(), [a, b] = await Promise.all([w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }), w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' })]);
        assert.strictEqual(a.id, b.id); assert.strictEqual(a.url, b.url); assert.strictEqual(w.prefs.size, 1);
    });
    await test('dos copias del servidor a la vez: una sola compra viva', async () => {
        const w = await mundo(), C2 = Compras.crear(w.d);
        const r = await Promise.allSettled([w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }), C2.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' })]);
        assert.ok(r.some(x => x.status === 'fulfilled')); assert.strictEqual([...w.repo._todas.values()].filter(x => x.viva).length, 1);
    });
    await test('PSE en revisión: no deja pagar otra vez y se enciende sola cuando aprueban', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c, 'pending', 'pending_waiting_transfer');
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'pendiente');
        const e = await falla(w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }), 'PAGO_PENDIENTE');
        assert.strictEqual(e.status, 409); assert.strictEqual(e.extra.compra.id, c.id); assert.strictEqual(w.ordenes.size, 0);
        assert.strictEqual((await w.C.cancelar('ana', c.id)).estado, 'pendiente', 'un pago en revisión no se cancela desde la app');
        w.pasar(3 * 3600e3); w.pagos[0].status = 'approved';
        assert.strictEqual(await w.C.revisar(), 1); assert.strictEqual(w.entregas.length, 1);
    });
    await test('PSE que el banco niega: se puede intentar de nuevo', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c, 'pending'); await w.C.estado('ana', c.id);
        w.pagos[0].status = 'cancelled'; w.pasar(20 * 60e3);
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'rechazada');
        const d = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }); assert.notStrictEqual(d.id, c.id);
    });
    await test('rechazado: dice el motivo claro y otro intento en la misma ventana entrega', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c, 'rejected', 'cc_rejected_insufficient_amount');
        const r = await w.C.estado('ana', c.id); assert.strictEqual(r.estado, 'rechazada'); assert.strictEqual(r.motivo, 'La tarjeta no tiene fondos suficientes.');
        assert.strictEqual((await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' })).id, c.id);
        w.pagar(c); assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'aprobada'); assert.strictEqual(w.entregas.length, 1);
    });
    await test('cambiar de medio cierra la ventana anterior; si ya había pagado, lo dice y no cobra otra vez', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
        await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' });
        assert.ok(Date.parse([...w.prefs.values()][0].expiration_date_to) < Date.now() + 1000); assert.strictEqual(w.repo._todas.get(c.id).estado, 'cancelada');
        const x = await mundo(), k = await x.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); x.pagar(k);
        const e = await falla(x.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }), 'YA_PAGADA'); assert.strictEqual(e.extra.compra.estado, 'aprobada'); assert.strictEqual(x.entregas.length, 1); assert.strictEqual(x.ordenes.size, 0);
    });
    await test('pagó en una ventana ya cancelada: igual se le entrega', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); await w.C.cancelar('ana', c.id); w.pagar(c);
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'aprobada'); assert.strictEqual(w.entregas.length, 1);
    });
    await test('PayPal: el aviso no llega, la revisión lo cobra y lo entrega', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:avanzado30', medio: 'paypal' }); [...w.ordenes.values()][0].status = 'APPROVED';
        w.pasar(6 * 60e3); assert.strictEqual(await w.C.revisar(), 1); assert.strictEqual(w.entregas[0].producto, 'plan:avanzado30'); assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'aprobada');
    });
    await test('PayPal: una compra cancelada o cambiada por otro medio ya no se cobra, aunque la persona la apruebe después', async () => {
        const w = await mundo(), a = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }); await w.C.antesDePagar('ana', 'plan:pase30');   // pagó con tarjeta en la web
        [...w.ordenes.values()][0].status = 'APPROVED';
        assert.strictEqual((await w.C.estado('ana', a.id)).estado, 'cancelada'); w.pasar(10 * 60e3); assert.strictEqual(await w.C.revisar(), 0); assert.strictEqual(w.entregas.length, 0);
    });
    await test('una compra que siempre falla no tapa a las demás en la revisión, ni queda viva para siempre', async () => {
        const w = await mundo(), a = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }), b = await w.C.iniciar('beto', { producto: 'plan:pase30', medio: 'mercadopago' });
        w.ordenes.clear(); w.pagar(b); w.pasar(6 * 60e3);   // PayPal ya no conoce la orden de ana
        await w.C.revisar(1); assert.strictEqual(await w.C.revisar(1), 1, 'le toca a beto'); assert.strictEqual(w.entregas.length, 1);
        w.pasar(8 * 864e5); await w.C.revisar(); assert.strictEqual(w.repo._todas.get(a.id).estado, 'vencida');
    });
    await test('dos pagos aprobados en la misma ventana: avisa para devolver uno', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c); w.pagar(c);
        await w.C.estado('ana', c.id); assert.strictEqual(w.dobles.length, 1); assert.strictEqual(w.dobles[0].length, 2);
    });
    await test('un pago por otro monto no enciende el plan', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c); w.pagos[0].transaction_amount = 1000;
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'pendiente'); assert.strictEqual(w.entregas.length, 0);
    });
    await test('el proveedor se cae: no cambia nada y se reintenta', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c); w.caer(true);
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'abierta'); w.caer(false); assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'aprobada');
    });
    await test('si no abre la ventana, la cuenta no queda trabada', async () => {
        const w = await mundo(); w.caer(true); const e = await falla(w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }), 'PROVEEDOR'); assert.strictEqual(e.status, 502);
        w.caer(false); assert.ok((await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' })).url);
    });
    await test('vencida al pasar una hora sin pagar', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pasar(61 * 60e3);
        assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'vencida'); assert.strictEqual(await w.C.actual('ana'), null);
    });
    await test('nadie ve ni cancela la compra de otra cuenta; una cuenta sancionada no paga; solo planes', async () => {
        const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
        await falla(w.C.estado('beto', c.id), 'NO_ENCONTRADA'); await falla(w.C.cancelar('beto', c.id), 'NO_ENCONTRADA'); await falla(w.C.estado('ana', '../x'), 'NO_ENCONTRADA');
        await falla(w.C.iniciar('sancionada', { producto: 'plan:pase30', medio: 'paypal' }), 'CUENTA');
        await falla(w.C.iniciar('ana', { producto: 'monedas:p1', medio: 'paypal' }), 'PRODUCTO'); await falla(w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'efectivo' }), 'MEDIO'); await falla(w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'constructor' }), 'MEDIO');
        const x = await mundo({ mpApagado: true }); await falla(x.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }), 'MEDIO_APAGADO');
    });
    await test('pagar por otro camino: con PSE en revisión no se cobra; abierta se cierra antes; pagada lo dice', async () => {
        const w = await mundo(), D = { producto: 'plan:pase30', medio: 'mercadopago' };
        await w.C.antesDePagar('ana', 'plan:pase30'); await w.C.antesDePagar('ana', 'monedas:p1');
        const a = await w.C.iniciar('ana', D); await w.C.antesDePagar('ana', 'plan:avanzado30');
        assert.strictEqual((await w.C.estado('ana', a.id)).estado, 'cancelada'); assert.strictEqual(w.llamadas.some(l => l[0] === 'PUT'), true, 'la ventana se cerró en Mercado Pago');
        const b = await w.C.iniciar('ana', D); w.pagar(b, 'pending', 'pending_waiting_transfer');
        const e = await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'PAGO_PENDIENTE'); assert.strictEqual(e.extra.compra.id, b.id);
        await w.C.antesDePagar('ana', 'monedas:p1');   // comprar Lurs no se frena
        w.pagos[0].status = 'approved'; await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'YA_PAGADA');
        await w.C.antesDePagar('ana', 'plan:pase30'); assert.strictEqual(w.entregas.length, 1);
    });
    await test('tarjeta de la web en revisión en el banco: no se abre la ventana ni se cobra otra vez, hasta que responda', async () => {
        const w = await mundo(), D = { producto: 'plan:pase30', medio: 'paypal' }, p = { id: 1, status: 'in_process', transaction_amount: 56000, currency_id: 'COP', external_reference: 'ana|plan:pase30|56000|13.99', date_created: '2026-12-25T19:55:00Z' };
        w.pagos.push(p); await falla(w.C.iniciar('ana', D), 'PAGO_PENDIENTE'); await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'PAGO_PENDIENTE');
        await w.C.iniciar('beto', D); p.status = 'rejected'; assert.ok((await w.C.iniciar('ana', D)).url);
        p.status = 'in_process'; w.caer(true); await falla(w.C.iniciar('caro', D), 'PROVEEDOR');   // sin respuesta de la búsqueda no se inventa un pago
    });
    await test('una dirección que no es de Mercado Pago no se abre', async () => {
        const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'k' }, transporte: async (m, r) => r === '/users/me' ? { status: 200, data: { site_id: 'MCO' } } : { status: 201, data: { id: 'prefabcdef', init_point: 'https://mercadopago.com.co.malo.example/x' } } });
        await mp.verificar(); await assert.rejects(mp.crearPreferencia({ producto: 'p', titulo: 't', monto: 1, referencia: 'r', vuelta: 'https://a', expira: Date.now(), idempotencia: 'x' }));
    });
    await test('la vuelta: a la app con su paquete, a la web con su compra, y nunca dice si se pagó', async () => {
        const id = 'a'.repeat(24), v = Compras.paginaVuelta({ _id: id, canal: 'publica', estado: 'aprobada' });
        assert.ok(v.enlace === `intent://compra/${id}#Intent;scheme=lurvetanexa;package=com.lurveta.nexa.app;end`); assert.ok(!/aprobad|pagad/i.test(v.html));
        assert.ok(Compras.paginaVuelta({ _id: id, canal: 'publica' }, true).html.includes(`intent://compra/${id}?no=1#Intent`)); assert.ok(!v.html.includes('?no=1'));
        assert.strictEqual(Compras.paginaVuelta({ _id: id, canal: 'web' }).redirigir, `https://lurveta.com/public/biblioteca.html?compra=${id}`); assert.ok(Compras.paginaVuelta(null).redirigir);
    });
    console.log(`\n${bien} pruebas de compras bien\n`);
})();
