'use strict';
// Derechos personales: una sola definición de «Premium vigente» (modulos/derechos.js) y ninguna copia suelta en el servidor.
const assert = require('assert');
const fs = require('fs'), path = require('path');
const D = require('../modulos/derechos');

const dia = 864e5, mañana = new Date(Date.now() + dia), ayer = new Date(Date.now() - dia);
assert.strictEqual(D.premium({ planHasta: mañana }), true);
assert.strictEqual(D.premium({ planHasta: ayer }), false);
assert.strictEqual(D.premium({ planHasta: null }), false);
assert.strictEqual(D.premium(null), false);
assert.strictEqual(D.premium({ planHasta: mañana.toISOString() }), true, 'acepta fechas en texto (documentos .lean() serializados)');
assert.strictEqual(D.premium({ planHasta: mañana }, new Date(Date.now() + 2 * dia)), false, 'respeta el instante de referencia');
assert.strictEqual(D.academy({ planHasta: mañana, academyHasta: ayer }), false, 'Academy va por academyHasta, no por planHasta');
assert.strictEqual(D.premiumHasta({ planHasta: ayer }), null);
assert.strictEqual(+D.premiumHasta({ planHasta: mañana }), +mañana);
assert.strictEqual(D.avanzado({ planHasta: mañana, avanzadoHasta: ayer }), false, 'Avanzado va por avanzadoHasta');
assert.strictEqual(D.avanzado({ avanzadoHasta: mañana }), true);
assert.deepStrictEqual(D.NEXA_PREMIUM.map(v => [v.id, v.max]), [['3h', 50], ['semana', 700]]);
assert.strictEqual(D.nexaPremiumTexto(), '50 mensajes de Nexa cada 3 horas (hasta 700 por semana)');

// Guarda: nadie vuelve a escribir su propio `planHasta > ahora` en JavaScript (las consultas $gt de Mongo sí están permitidas)
const raiz = path.join(__dirname, '..'), copias = [];
for (const dir of ['rutas', 'modulos']) (function rec(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) rec(p);
        else if (p.endsWith('.js') && !p.endsWith(path.join('modulos', 'derechos.js')) && !p.endsWith('vigenciasPremium.js'))
            fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/(planHasta|academyHasta|avanzadoHasta)\)?\s*>\s*(new Date|ahora|Date\.now)/.test(l)) copias.push(`${path.relative(raiz, p)}:${i + 1}`); });
    }
})(path.join(raiz, dir));
assert.deepStrictEqual(copias, [], 'usa modulos/derechos.js en lugar de comparar planHasta a mano');
console.log('derechos: pruebas OK');
