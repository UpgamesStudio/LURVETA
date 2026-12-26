/**
 * La fecha de los Términos y la Privacidad: la misma en los seis sitios, y que la de ejemplo no llegue a main.
 * En una rama solo avisa. En main, o con FECHA_DE_SALIDA=exigir, falla: `FECHA_DE_SALIDA=exigir node test/fechaSalida.test.js`
 */
'use strict';
const assert = require('assert'), fs = require('fs');
const F = require('../scripts/poner-fecha');
const exigir = process.env.FECHA_DE_SALIDA === 'exigir' || process.env.GITHUB_REF === 'refs/heads/main';
const docs = F.DOCS.map(f => fs.readFileSync(f, 'utf8')), todas = docs.flatMap(F.fechas);

assert.deepStrictEqual(docs.map(d => F.fechas(d).length), [3, 3], 'encabezado, novedades y pie en cada documento');
assert.strictEqual(new Set(todas).size, 1, `las seis fechas son la misma: ${[...new Set(todas)].join(' / ')}`);
const iso = F.enISO(todas[0]); assert.ok(iso, `se entiende la fecha: ${todas[0]}`);
console.log(`  ✓ Términos y Privacidad dicen lo mismo: ${todas[0]}`);

for (const html of docs) {
    const otro = F.poner(html, '2030-02-01'), diferentes = html.split(F.MARCA).join('').split('\n').filter((l, i) => l !== otro.split('\n')[i]).length;
    assert.deepStrictEqual(F.fechas(otro), Array(3).fill('1 de febrero de 2030')); assert.ok(!otro.includes('FECHA-DE-EJEMPLO')); assert.strictEqual(diferentes, 3, 'no toca ningún otro renglón');
}
assert.strictEqual(F.enPalabras(F.hoy(new Date('2026-12-29T04:30:00Z'))), '28 de diciembre de 2026', '«hoy» es el día de Colombia');
console.log('  ✓ el comando cambia solo las seis fechas');

const ejemplo = docs.some(d => d.includes('FECHA-DE-EJEMPLO')), futura = iso > F.hoy();
if (exigir) {
    assert.ok(!ejemplo, 'los documentos todavía traen la fecha de ejemplo. Falta: node scripts/poner-fecha.js hoy');
    assert.ok(!futura, `los documentos dicen que rigen desde el ${todas[0]}, que todavía no llega`);
    console.log('  ✓ es la fecha de verdad');
} else if (ejemplo || futura) console.log(`  · OJO: ${ejemplo ? 'es la fecha de ejemplo' : 'esa fecha todavía no llega'}. Así no se publica`);
