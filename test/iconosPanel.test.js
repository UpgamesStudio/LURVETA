/** Los iconos del panel salen de Lurveta: están todos los que usa y ninguna página ajena ejecuta código en él. `node test/iconosPanel.test.js` */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const I = require('../admin/iconos');
const dir = path.join(__dirname, '../admin');
const src = fs.readdirSync(dir).filter(f => f !== 'iconos.js').map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');

const usados = new Set([
    ...[...src.matchAll(/ion-icon name="([a-z0-9-]+)"/g)].map(m => m[1]),
    ...[...src.matchAll(/['"`]([a-z0-9]+(?:-[a-z0-9]+)*-outline)['"`]/g)].map(m => m[1]),
    ...[...src.matchAll(/\b(?:k|empK)\('([a-z0-9-]+)', ?'(?:var\(|#)/g)].map(m => m[1]),
    ...[...src.matchAll(/\b(?:ic|gi): ?'([a-z0-9-]+)'/g)].map(m => m[1]),
]);
assert.ok(usados.size > 80, `solo se encontraron ${usados.size} iconos`);
assert.deepStrictEqual([...usados].filter(n => !Object.hasOwn(I, n)), [], 'faltan iconos en admin/iconos.js');
console.log(`  ✓ están los ${usados.size} iconos que usa el panel`);

for (const [n, svg] of Object.entries(I)) assert.ok(!/<script|\son\w+=|href|url\(/i.test(svg), n);
console.log('  ✓ los dibujos no llevan código ni enlaces');

const externos = [...src.matchAll(/<script[^>]+src="(https?:)?\/\/[^"]+"/g)].map(m => m[0]);
assert.deepStrictEqual(externos, [], 'el panel no debe cargar código de otras páginas');
console.log('  ✓ el panel no carga código de otras páginas');
