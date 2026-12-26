/**
 * Compras en ventana (modulos/compras.js) cuando todavía no se sabe cómo terminó un pago. Proveedores SIMULADOS: ningún cobro real.
 * Autónomo: `node test/comprasConfirmar.test.js`.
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
    const prefs = new Map(), pagos = [], ordenes = new Map(), entregas = [], dobles = [], panel = [], llamadas = [];
    let caido = false, n = 0, sinBuscar = false;
    const mp = MP.crear({ env: { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'APP_USR-pk', MERCADOPAGO_TASA_USD: '4000' }, transporte: async (m, ruta, cuerpo, extra) => {
        llamadas.push([m, ruta, cuerpo, extra]);
        if (ruta === '/users/me') return { status: mpApagado ? 401 : 200, data: { site_id: 'MCO' } };
        if (caido) throw new Error('sin red');
        if (m === 'POST' && ruta === '/checkout/preferences') { const id = `pref-${++n}abcdef`; prefs.set(id, { ...cuerpo, id }); return { status: 201, data: { id, init_point: `https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=${id}` } }; }
        if (m === 'PUT') { Object.assign(prefs.get(ruta.split('/').pop()), cuerpo); return { status: 200, data: {} }; }
        if (ruta.startsWith('/v1/payments/search')) { if (sinBuscar) throw new Error('sin respuesta'); const ref = new URL('https://x' + ruta).searchParams.get('external_reference'); return { status: 200, data: { results: pagos.filter(p => p.external_reference === ref).slice().reverse() } }; }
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
        alDoble: (c, ids) => dobles.push(ids), alTope: c => panel.push(c._id),
    };
    return { C: Compras.crear(d), d, panel, repo, prefs, pagos, ordenes, entregas, dobles, llamadas, pasar: ms => { t += ms; }, caer: v => { caido = v; }, sinBuscar: v => { sinBuscar = v; },
        pagar: (c, status = 'approved', detalle = 'accredited') => pagos.push({ id: 900000 + pagos.length, status, status_detail: detalle, transaction_amount: c.monto, currency_id: 'COP', external_reference: repo._todas.get(c.id).referencia }) };
}
const falla = async (p, code) => { try { await p; } catch (e) { assert.strictEqual(e.code, code, e.stack); return e; } assert.fail(`debía fallar con ${code}`); };


(async () => {
  console.log('\nCompras en ventana: pagos por confirmar (todo simulado)');
  await test('Mercado Pago por confirmar: PayPal espera', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c); w.sinBuscar(true);
    const r = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }).then(x => 'abrió otro', e => e.code);
    assert.notStrictEqual(r, 'abrió otro', r);
  });
  await test('PSE por confirmar: PayPal espera', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c, 'pending', 'pending_waiting_transfer'); w.sinBuscar(true);
    const r = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }).then(x => 'abrió otro', e => e.code);
    assert.notStrictEqual(r, 'abrió otro', r);
  });
  await test('PSE en revisión: PayPal espera', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c, 'pending', 'pending_waiting_transfer'); await w.C.estado('ana', c.id); w.sinBuscar(true);
    const r = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }).then(x => 'abrió otro', e => e.code);
    assert.notStrictEqual(r, 'abrió otro', r);
  });
  await test('por confirmar: tarjeta, Lurs y PayPal de la web también esperan', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c); w.sinBuscar(true);
    const r = await w.C.antesDePagar('ana', 'plan:pase30').then(() => 'dejó cobrar', e => e.code);
    assert.notStrictEqual(r, 'dejó cobrar', r);
  });
  await test('lo pagado se entrega solo, sin depender del aviso', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c); w.sinBuscar(true); await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }).catch(() => {}); w.sinBuscar(false);
    for (let i = 0; i < 30; i++) { w.pasar(5 * 60e3); await w.C.revisar(); }
    assert.ok(w.entregas.some(e => e.ref.startsWith('mp:')), 'se entrega: ' + JSON.stringify(w.entregas));
  });
  await test('cancelar no pierde un pago ya hecho: se entrega solo', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c); w.sinBuscar(true); await w.C.cancelar('ana', c.id); w.sinBuscar(false);
    for (let i = 0; i < 30; i++) { w.pasar(5 * 60e3); await w.C.revisar(); }
    assert.ok(w.entregas.length, 'se entrega');
  });
  await test('si la ventana no alcanza a abrirse, la cuenta puede volver a pagar', async () => {
    const w = await mundo(); const cambiar = w.repo.cambiar; let una = true;
    w.repo.cambiar = async (...a) => { if (una && a[1].url) { una = false; throw new Error('se cayó'); } return cambiar(...a); };
    await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }).catch(() => {});
    const c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }); assert.ok(c.url);
  });
  await test('una compra que quedó sin ventana no traba la cuenta', async () => {
    const w = await mundo(); await w.repo.crear({ _id: 'a'.repeat(24), usuario: 'ana', viva: 'ana', producto: 'plan:pase30', medio: 'paypal', monto: 13.99, usd: 13.99, moneda: 'USD', referencia: 'x', estado: 'abierta', creada: new Date('2026-12-25T19:59:00Z'), expira: new Date('2026-12-25T20:59:00Z'), revisarEn: new Date('2026-12-25T20:04:00Z') });
    const c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' }); assert.ok(c.url);
  });
  await test('diez consultas a la vez: una entrega', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }); w.pagar(c);
    await Promise.all(Array.from({ length: 10 }, () => w.C.estado('ana', c.id))); assert.strictEqual(w.entregas.length, 1);
  });
  await test('aprobado tres días después: se entrega solo', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' });
    w.pagar(c, 'pending', 'pending_waiting_transfer'); w.pasar(5 * 60e3); await w.C.revisar(); w.pasar(3 * 864e5); w.pagos[0].status = 'approved'; await w.C.revisar();
    assert.strictEqual(w.entregas.length, 1);
  });
  await test('interruptor apagado: no abre Mercado Pago ni cierra lo que estaba abierto en PayPal', async () => {
    const w = await mundo(); w.d.mercadoPagoAbierto = async () => false; const C = Compras.crear(w.d);
    const c = await C.iniciar('ana', { producto: 'plan:pase30', medio: 'paypal' });
    await falla(C.iniciar('ana', { producto: 'plan:pase30', medio: 'mercadopago' }), 'MEDIO_APAGADO');
    assert.strictEqual((await C.actual('ana')).id, c.id); assert.strictEqual(w.prefs.size, 0);
  });
  const P30 = { producto: 'plan:pase30', medio: 'mercadopago' }, HORA = 3600e3, DIA = 864e5;
  await test('cancelar sin respuesta: dice que se está confirmando y, si nadie pagó, se cancela sola', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', P30); w.sinBuscar(true);
    const r = await w.C.cancelar('ana', c.id); assert.strictEqual(r.estado, 'pendiente'); assert.match(r.motivo, /Estamos confirmando/);
    w.sinBuscar(false); w.pasar(6 * 60e3); await w.C.revisar(); assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'cancelada');
    assert.ok((await w.C.iniciar('ana', { ...P30, medio: 'paypal' })).url); assert.strictEqual(w.panel.length, 0);
  });
  await test('sin respuesta hay tope: pasada una hora se puede volver a pagar, sale en el panel una vez y se entrega si aparece', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', P30); w.pagar(c); w.sinBuscar(true); await w.C.estado('ana', c.id);
    for (let i = 0; i < 10; i++) { w.pasar(5 * 60e3); await w.C.revisar(); }
    const e = await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'PAGO_POR_CONFIRMAR'); assert.match(e.message, /Puedes cerrar esta página.*otro medio en \d+ minuto/); assert.strictEqual(e.status, 409);
    for (let i = 0; i < 5; i++) { w.pasar(5 * 60e3); await w.C.revisar(); }
    await w.C.antesDePagar('ana', 'plan:pase30'); assert.deepStrictEqual(w.panel, [c.id]);
    assert.deepStrictEqual((await w.C.dudas('ana', ['plan:pase30'], 'plan:pase30')).map(x => x._id), [c.id], 'antes de cobrar otra vez, la tienda pregunta');
    w.sinBuscar(false); w.pasar(HORA); await w.C.revisar(); assert.strictEqual(w.entregas.length, 1); assert.strictEqual(w.repo._todas.get(c.id).avisar, undefined);
    assert.deepStrictEqual([(await w.C.dudas('ana', ['plan:pase30'], 'plan:pase30')).length, w.panel.length], [0, 1]);
  });
  await test('el banco no responde en siete días: se suelta, sale en el panel y a los diez días todavía se entrega', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', P30); w.pagar(c, 'pending', 'pending_waiting_transfer'); await w.C.estado('ana', c.id);
    const e = await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'PAGO_PENDIENTE'); assert.match(e.message, /desde el 1 de enero/);
    w.pasar(7 * DIA + HORA); await w.C.revisar(); await w.C.antesDePagar('ana', 'plan:pase30'); assert.deepStrictEqual(w.panel, [c.id]);
    w.pasar(3 * DIA); w.pagos[0].status = 'approved'; await w.C.revisar(); assert.strictEqual(w.entregas.length, 1);
  });
  await test('una ventana ya cerrada que sí se alcanzó a pagar: se entrega sola, y mientras el banco revisa no se cobra otra vez', async () => {
    const w = await mundo(), a = await w.C.iniciar('ana', P30); await w.C.cancelar('ana', a.id); w.pagar(a); w.pasar(11 * 60e3); await w.C.revisar(); assert.strictEqual(w.entregas.length, 1);
    const b = await w.C.iniciar('beto', P30); await w.C.cancelar('beto', b.id); w.pagar(b, 'pending'); w.pasar(11 * 60e3); await w.C.revisar();
    await falla(w.C.antesDePagar('beto', 'plan:pase30'), 'PAGO_PENDIENTE'); await falla(w.C.iniciar('beto', { ...P30, medio: 'paypal' }), 'PAGO_PENDIENTE');
    w.pagos[1].status = 'cancelled'; await w.C.antesDePagar('beto', 'plan:pase30'); assert.ok((await w.C.iniciar('beto', { ...P30, medio: 'paypal' })).url);
  });
  await test('una ventana cerrada y sin pago se deja de mirar al otro día', async () => {
    const w = await mundo(), c = await w.C.iniciar('ana', P30); await w.C.cancelar('ana', c.id);
    for (let i = 0; i < 30; i++) { w.pasar(HORA); await w.C.revisar(); }
    const n = w.llamadas.length; w.pasar(5 * DIA); await w.C.revisar(); assert.strictEqual(w.llamadas.length, n); assert.strictEqual((await w.C.estado('ana', c.id)).estado, 'cancelada');
  });
  await test('otro plan con uno sin resolver: no frena, la tienda lo pregunta; el mismo sigue frenado y al final tiene los dos', async () => {
    const w = await mundo(), a = await w.C.iniciar('ana', P30); w.pagar(a, 'pending');
    await w.C.antesDePagar('ana', 'plan:avanzado30');
    assert.deepStrictEqual(await w.C.dudas('ana', ['plan:avanzado30', 'plan:pase30'], 'plan:avanzado30'), [{ _id: a.id, producto: 'plan:pase30', estado: 'pendiente' }]);
    assert.deepStrictEqual(await w.C.dudas('ana', ['plan:avanzado30', 'plan:pase30'], 'plan:pase30'), []);
    const b = await w.C.iniciar('ana', { producto: 'plan:avanzado30', medio: 'mercadopago' }); w.pagar(b); await w.C.estado('ana', b.id);
    await falla(w.C.antesDePagar('ana', 'plan:pase30'), 'PAGO_PENDIENTE'); await falla(w.C.iniciar('ana', P30), 'PAGO_PENDIENTE');
    w.pagos[0].status = 'approved'; w.pasar(2 * HORA); await w.C.revisar();
    assert.deepStrictEqual(w.entregas.map(e => e.producto).sort(), ['plan:avanzado30', 'plan:pase30']);
  });
  console.log(`${bien} bien`);
})();
