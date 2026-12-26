'use strict';
// Manías de la IA que arregla el código, sin gastar otra vuelta (vistas en la prueba real del 26 dic 2026): huecos como {{fecha_inicio}},
// fechas como 1810-07-20 en medio de un texto y columnas de Excel como CantidadComprada.
const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const fecha = s => s.replace(/(?<![\d-])(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?![\d-])/g, (_, a, m, d) => `${+d} de ${MES[m - 1]} de ${a}`);
const hueco = s => s.replace(/\{\{\s*([^{}]{1,60}?)\s*\}\}/g, (_, x) => `[[${x.replace(/_/g, ' ')}]]`);
/** «CantidadComprada», «precio_unitario», «Nota1» → como se escribe en una tabla. */
const nombre = s => /^[A-ZÁÉÍÓÚÑ]?[a-záéíóúñ]+(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)+$|^[A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:_[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+)+$|^[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}\d$/.test(s)
    ? (t => t.charAt(0).toUpperCase() + t.slice(1))(s.replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ0-9])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()) : s;
const recorre = (v, f, k = '') => typeof v === 'string' ? f(v, k) : Array.isArray(v) ? v.map(x => recorre(x, f, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([q, x]) => [q, recorre(x, f, q)])) : v;
function ordenar(clase, j) {
    if (clase === 'modelo') return j;
    if (clase === 'excel') { const de = new Set((j?.hojas || []).flatMap(h => (h?.columnas || []).map(c => c?.nombre)).filter(x => typeof x === 'string')); return recorre(j, s => hueco(de.has(s) ? nombre(s) : s)); }
    return recorre(j, (s, k) => ['fecha', 'tipo', 'color', 'clase'].includes(k) ? s : clase === 'pagina' ? fecha(s) : fecha(hueco(s)));
}
module.exports = { ordenar };
