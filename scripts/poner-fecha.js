#!/usr/bin/env node
/**
 * Pone la fecha de salida en los Términos y la Privacidad. Un solo comando:
 *   node scripts/poner-fecha.js hoy            (la de Colombia)
 *   node scripts/poner-fecha.js 2026-12-28
 * Cambia public/terminos_condiciones.html y public/politica-privacidad.html, y quita de los dos la marca de fecha de ejemplo.
 * test/fechaSalida.test.js comprueba que los dos digan lo mismo y no deja llegar a main la de ejemplo.
 */
'use strict';
const fs = require('fs'), path = require('path');
const MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const DOCS = ['public/terminos_condiciones.html', 'public/politica-privacidad.html'].map(f => path.join(__dirname, '..', f));
const MARCA = '<!-- FECHA-DE-EJEMPLO: node scripts/poner-fecha.js hoy -->\n';
// Solo la versión vigente: el encabezado, las novedades y el pie. Las fechas de las versiones de antes no se tocan
const VIGENTE = /(Vigente desde el |Novedades de la v[\d.]+ \()(\d{1,2} de [a-z]+ de \d{4})/g;
const hoy = (d = new Date()) => new Date(+d - 5 * 3600e3).toISOString().slice(0, 10);
const enPalabras = iso => { const [a, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };
const enISO = t => { const [, d, m, a] = /^(\d{1,2}) de ([a-z]+) de (\d{4})$/.exec(t) || []; return MESES.includes(m) ? `${a}-${String(MESES.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}` : null; };
const fechas = html => [...html.matchAll(VIGENTE)].map(m => m[2]);
const poner = (html, iso) => html.split(MARCA).join('').replace(VIGENTE, (_, antes) => antes + enPalabras(iso));

module.exports = { DOCS, MARCA, hoy, enPalabras, enISO, fechas, poner };
if (require.main === module) {
    const iso = process.argv[2] === 'hoy' ? hoy() : process.argv[2] || '';
    if (!/^\d{4}-\d\d-\d\d$/.test(iso) || Number.isNaN(+new Date(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) { console.error('Escribe «hoy» o una fecha así: 2026-12-28'); process.exit(1); }
    for (const f of DOCS) { const html = poner(fs.readFileSync(f, 'utf8'), iso); if (fechas(html).length !== 3) { console.error(`${path.basename(f)}: se esperaban 3 fechas y hay ${fechas(html).length}. No cambié nada más.`); process.exit(1); } fs.writeFileSync(f, html); }
    console.log(`Términos y Privacidad: vigentes desde el ${enPalabras(iso)}.\nPRECIOS_PLANES_DESDE para ese día, desde las 12:00 a. m. de Colombia: ${iso}T05:00:00Z`);
}
