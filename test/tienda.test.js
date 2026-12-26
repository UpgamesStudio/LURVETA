/**
 * Tests de la tienda: productos (parsear/precioUsd) y cobro con Mercado Pago
 * (modulos/mercadopago.js) con un transporte simulado.
 * Autónomo: `node test/tienda.test.js` (o `npm test`).
 */
'use strict';

const assert = require('assert');
const MP = require('../modulos/mercadopago');
const { parsear, precioUsd, PLANES } = require('../rutas/tienda');

let passed = 0;
async function test(name, fn) {
    try { await fn(); passed++; console.log(`  ✓ ${name}`); }
    catch (e) { console.error(`  ✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}
const env = { MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x', MERCADOPAGO_PUBLIC_KEY: 'APP_USR-pk', MERCADOPAGO_TASA_USD: '3900' };
function cliente(respuestas, e = env) {
    const llamadas = [];
    const mp = MP.crear({ env: e, transporte: async (m, path, body, extra) => {
        llamadas.push({ m, path, body, extra });
        return respuestas[`${m} ${path}`] || { status: 404, data: {} };
    } });
    return { mp, llamadas };
}
const yo = { 'GET /users/me': { status: 200, data: { site_id: 'MCO' } } };

(async () => {
    await test('parsear: productos válidos', () => {
        assert.strictEqual(parsear('monedas:p500').tipo, 'monedas');
        assert.strictEqual(parsear('acceso:' + 'a'.repeat(24)).tipo, 'acceso');
        assert.strictEqual(parsear('plan:pase30').plan.dias, 30);
    });
    await test('parsear: productos inventados → null', () => {
        for (const p of ['', 'plan:gratis', 'monedas:p999', 'acceso:123', 'acceso:' + 'z'.repeat(24), 'plan:pase30;x', null]) assert.strictEqual(parsear(p), null, p);
    });
    await test('precios nuevos: apagados sin fecha; con ella cambian todos en el mismo instante', () => {
        const P = require('../modulos/preciosPlanes'), t = Date.parse('2027-01-10T05:00:00Z'), env = { PRECIOS_PLANES_DESDE: '2027-01-10T05:00:00Z' }, ver = (en, e) => Object.keys(P.HOY).map(id => P.de(id, en, e).usd);
        const hoy = [5.99, 13.99, 99.99, 18.99, 139.99], nuevos = [6.29, 14.29, 99.99, 19.99, 146.99];
        for (const e of [{}, { PRECIOS_PLANES_DESDE: '' }, { PRECIOS_PLANES_DESDE: 'mañana' }]) assert.deepStrictEqual(ver(t + 9e9, e), hoy);
        assert.deepStrictEqual(ver(t - 1, env), hoy); assert.deepStrictEqual(ver(t, env), nuevos);
        assert.strictEqual(P.minimo('avanzado30'), 18.99);
        assert.deepStrictEqual([t - 1, t, t + 7 * 864e5 - 1, t + 7 * 864e5].map(en => P.antes('pase30', en, env)?.usd), [undefined, 13.99, 13.99, undefined], 'el precio anterior se recuerda siete días');
    });
    await test('la fecha de los precios nuevos: solo completa, con hora y zona; con cualquier otra cosa siguen los de hoy y se avisa', () => {
        const P = require('../modulos/preciosPlanes'), lee = v => { const dice = []; const env = { PRECIOS_PLANES_DESDE: v }; P.revisar({ warn: x => dice.push(['mal', x]), info: x => dice.push(['bien', x]) }, env); return [P.desde(env), dice]; };
        for (const v of ['2027-01-10T05:00:00Z', '2027-01-10T00:00:00-05:00', ' 2027-01-10T05:00:00Z ']) { const [d, dice] = lee(v); assert.strictEqual(d, Date.parse('2027-01-10T05:00:00Z'), v); assert.strictEqual(dice.length, 1); assert.match(dice[0].join(' '), /^bien .*10 de enero de 2027.*12:00/); }
        for (const v of ['0', '1', '2026', '2027', 'mañana 10', 'desde el 10', '2027-01-10', '10/01/2027', '2027-01-10T05:00:00', '2027-01-10 05:00:00Z', '2027-02-30T05:00:00Z', '2027-01-10T05:00Z', '2026-01-10T05:00:00Z', 'Sun, 10 Jan 2027 05:00:00 GMT']) {
            const [d, dice] = lee(v); assert.strictEqual(d, Infinity, v); assert.strictEqual(P.de('pase30', Date.parse('2030-01-01'), { PRECIOS_PLANES_DESDE: v }).usd, 13.99, v); assert.strictEqual(dice.length, 1); assert.match(dice[0].join(' '), /^mal .*siguen los precios de hoy/); 
        }
        assert.deepStrictEqual(lee(''), [Infinity, []]); assert.ok(!lee('otra cosa pegada aquí')[1][0][1].includes('pegada'), 'no copia lo escrito');
    });
    await test('precioUsd: acceso US$1, planes a su precio', () => {
        assert.strictEqual(precioUsd(parsear('acceso:' + 'b'.repeat(24)), 'tarjeta'), 1);
        for (const p of PLANES) assert.strictEqual(precioUsd(parsear(`plan:${p.id}`), 'tarjeta'), p.usd);
    });
    await test('planes F3: precios aprobados, Lurs a US$0,02 y regalo proporcional; Avanzado = Premium + GB', () => {
        const v = Object.fromEntries(PLANES.map(p => [p.id, [p.usd, p.monedas, p.monedasRegalo, !!p.academy, !!p.avanzado]]));
        assert.deepStrictEqual(v, {
            pase7: [5.99, 300, 75, false, false], pase30: [13.99, 700, 140, true, false], pase365: [99.99, 5000, 2085, true, false],
            avanzado30: [18.99, 950, 190, true, true], avanzado365: [139.99, 7000, 2915, true, true],
        });
        for (const p of PLANES) assert.ok(Math.abs(p.monedas * 0.02 - p.usd) < 0.02, `${p.id}: precio en Lurs = USD / 0,02`);
        // academyDesde: un pago al precio anterior (aprobado después) conserva Academy
        assert.deepStrictEqual(PLANES.filter(p => p.academyDesde).map(p => [p.id, p.academyDesde]), [['pase30', 9.99], ['pase365', 59.99]]);
        assert.strictEqual(parsear('plan:avanzado365').plan.dias, 365);
    });
    await test('precioUsd: monedas con saldo cuestan su valor nominal (sin comisión)', () => {
        const p = parsear('monedas:p500');
        assert.ok(precioUsd(p, 'saldo') <= precioUsd(p, 'tarjeta'));
    });
    await test('recargo: la comisión de la pasarela la paga el cliente; tras descontarla llega el precio nominal', () => {
        const R = require('../modulos/recargo');
        for (const metodo of ['paypal', 'tarjeta_mp']) for (const p of require('../modulos/live').PAQUETES) {
            const t = R.tarifa(metodo), usd = precioUsd(parsear(`monedas:${p.id}`), metodo);
            assert.ok(usd > p.usd, `${metodo} ${p.id}: lleva recargo`);
            assert.ok(usd - (usd * t.pct + t.fijo) >= p.usd - 1e-9, `${metodo} ${p.id}: neto ≥ nominal`);
            assert.ok(usd - (usd * t.pct + t.fijo) < p.usd + 0.011, `${metodo} ${p.id}: sin cobrar de más`);
        }
        assert.strictEqual(precioUsd(parsear('monedas:p500'), 'paypal'), 5.61);
        assert.strictEqual(precioUsd(parsear('plan:pase30'), 'paypal'), 13.99, 'Premium: la comisión ya va en el precio, sin recargo');
        assert.strictEqual(precioUsd({ tipo: 'business', usd: 14.99 }, 'tarjeta_mp'), R.total(14.99, 'tarjeta_mp'));
        assert.strictEqual(R.total(5, 'paypal', { RECARGO_PASARELA: '0' }), 5, 'apagado: precio nominal');
        assert.strictEqual(R.total(5, 'paypal', { RECARGO_PAYPAL_PCT: '90' }), 5, 'un % absurdo no dispara el precio');
    });
    await test('sin configurar → sin_configurar e inactivo', async () => {
        const { mp } = cliente(yo, {});
        assert.strictEqual((await mp.verificar()).motivo, 'sin_configurar');
        assert.strictEqual(mp.activo(), false);
    });
    await test('credenciales válidas → activo en COP', async () => {
        const { mp } = cliente(yo);
        const e = await mp.verificar();
        assert.ok(e.ok); assert.strictEqual(e.moneda, 'COP'); assert.ok(mp.activo());
    });
    await test('token rechazado → credenciales_invalidas', async () => {
        const { mp } = cliente({ 'GET /users/me': { status: 401, data: {} } });
        assert.strictEqual((await mp.verificar()).motivo, 'credenciales_invalidas');
        assert.strictEqual(mp.activo(), false);
    });
    await test('montoLocal: COP redondeado hacia arriba a la centena', async () => {
        const { mp } = cliente(yo); await mp.verificar();
        assert.strictEqual(mp.montoLocal(1), 3900);
        assert.strictEqual(mp.montoLocal(4.99), 19500);   // 19461 → 19500
    });
    await test('pagar: envía monto del servidor y clave de idempotencia', async () => {
        const { mp, llamadas } = cliente({ ...yo, 'POST /v1/payments': { status: 201, data: { id: 77, status: 'approved', transaction_amount: 3900, external_reference: 'ref1' } } });
        await mp.verificar();
        const r = await mp.pagar({ formData: { token: 't', payment_method_id: 'visa', transaction_amount: 1 }, monto: 3900, descripcion: 'x', referencia: 'ref1', idempotencia: 'k1' });
        assert.strictEqual(r.status, 'approved'); assert.strictEqual(r.id, '77');
        const c = llamadas.find(l => l.path === '/v1/payments');
        assert.strictEqual(c.body.transaction_amount, 3900);
        assert.strictEqual(c.extra['X-Idempotency-Key'], 'k1');
    });
    await test('pagar sin token de tarjeta → 400 sin llamar a Mercado Pago', async () => {
        const { mp, llamadas } = cliente(yo);
        await assert.rejects(mp.pagar({ formData: {}, monto: 1 }), e => e.status === 400);
        assert.ok(!llamadas.some(l => l.path === '/v1/payments'));
    });
    await test('error de la API → 402 con mensaje claro', async () => {
        const { mp } = cliente({ 'POST /v1/payments': { status: 400, data: { cause: [{ code: 2006 }] } } });
        await assert.rejects(mp.pagar({ formData: { token: 't', payment_method_id: 'visa' }, monto: 1, descripcion: 'x' }), e => e.status === 402 && /vencieron/.test(e.message));
    });
    await test('traducirRechazo: motivos conocidos y desconocidos', () => {
        assert.match(MP.traducirRechazo('cc_rejected_insufficient_amount'), /fondos/);
        assert.match(MP.traducirRechazo('otra_cosa'), /rechazado/);
    });

    console.log(`\n${passed} pruebas OK`);
})();
