/**
 * Tests del reparto del dinero (modulos/reparto.js) y de los métodos de cobro
 * (rutas/cobros.js). Autónomo: `node test/reparto.test.js` (o `npm test`).
 */
'use strict';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'secreto_de_prueba_para_cifrar';
const assert = require('assert');
const R = require('../modulos/reparto');
const L = require('../modulos/live');
const { BONO_PAQUETE } = require('../rutas/tienda');
const C = require('../rutas/cobros');

let passed = 0;
function test(name, fn) {
    try { fn(); passed++; console.log(`  ✓ ${name}`); }
    catch (e) { console.error(`  ✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

test('regalos (UpCoins): el creador recibe 90 % y Lurveta 10 % (F3, Términos v8.7)', () => {
    const r = L.reparto(500);   // 💎 Diamante: 500 UpCoins = US$10
    assert.strictEqual(r.bruto, 10); assert.strictEqual(r.creador, 9); assert.strictEqual(r.plataforma, 1);
});
test('paquetes a precio nominal y sin bono Premium: si se regalan todos, el creador nunca recibe más del 90 % de lo pagado', () => {
    assert.strictEqual(BONO_PAQUETE, 0);
    for (const p of L.PAQUETES) {
        assert.ok(Math.abs(p.usd - p.monedas * L.MONEDA_USD) < 1e-9, `${p.id}: precio nominal`);
        const monedas = p.monedas + R.bonoPaquete(p.monedas, p.usd, BONO_PAQUETE);
        assert.ok(monedas * L.MONEDA_USD * R.REGALO_CREADOR / p.usd <= R.TOPE_CREADOR + 1e-9, p.id);
    }
    assert.strictEqual(R.bonoPaquete(3000, 60, 0.10), 0, 'aun con bono pedido, el tope lo recorta a 0');
});
test('acceso directo: 25 % para el creador', () => assert.strictEqual(R.ACCESO_CREADOR, 0.25));
test('Premium no genera fondo para creadores (Términos v8.6)', () => {
    assert.strictEqual(R.fondoPase, undefined);
    assert.deepStrictEqual(Object.keys(R.publico()).sort(), ['accesoDirecto', 'regalos', 'tope']);
});
test('ninguna variable de entorno puede subir al creador por encima del 90 %', () => {
    const viejo = process.env.ACCESO_CREADOR; process.env.ACCESO_CREADOR = '0.99';
    delete require.cache[require.resolve('../modulos/reparto')];
    assert.strictEqual(require('../modulos/reparto').ACCESO_CREADOR, 0.9);
    if (viejo === undefined) delete process.env.ACCESO_CREADOR; else process.env.ACCESO_CREADOR = viejo;
    delete require.cache[require.resolve('../modulos/reparto')];
});

test('cobros: cifrar y descifrar ida y vuelta; un dato alterado no se descifra', () => {
    const c = C.cifrar({ numero: '1234567890' });
    assert.deepStrictEqual(C.descifrar(c), { numero: '1234567890' });
    assert.ok(!c.includes('1234567890'));
    assert.strictEqual(C.descifrar(c.slice(0, -4) + 'AAAA'), null);
});
test('cobros: valida y enmascara cada método', () => {
    assert.strictEqual(C.validar('paypal', { email: 'Yo@Correo.com' }).paypalEmail, 'yo@correo.com');
    assert.match(C.validar('mercadopago', { cuenta: 'yo@correo.com', titular: 'Ana' }).resumen, /yo•••@correo\.com/);
});
test('cobros: rechaza datos inválidos', () => {
    for (const [t, d] of [['paypal', { email: 'no-es-email' }], ['tarjeta', { numero: '4111111111111111' }]])
        assert.throws(() => C.validar(t, d), e => e.status === 400, t);
});

console.log(`\n${passed} pruebas OK`);
