/**
 * nexus/ayudaFrases.js — Cuándo Nexa abre la respuesta de ayuda (modulos/nexus/ayuda.js). Reglas, sin IA.
 * Los patrones están en ayuda-frases.json, el mismo archivo del teléfono (Apoyo.java): no se cambian de un solo lado.
 * test/nexaAyuda.test.js comprueba cada frase de esa lista.
 */
'use strict';
const { patrones } = require('./ayuda-frases.json');
const R = Object.fromEntries(Object.entries(patrones).map(([k, v]) => [k, new RegExp(v)]));

const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:oye|hola|hey|ok) )?nexa(?: |$)/, '')
    .replace(/\bk(?=(?:ier|isier)[a-z]*)/g, 'qu').replace(/\b[bv]i[bv]ir\b/g, 'vivir').replace(/\bsui[sc]i?d/g, 'suicid').replace(/\bmatarm e\b/g, 'matarme').trim();   // errores del micrófono
/** La app de voz pone delante «(Antes, en el teléfono: …)»: eso lo escribió Nexa, no la persona. */
const sinContexto = s => String(s || '').replace(/^\s*\(Antes, en el teléfono:[\s\S]*?\.\)\s*/, '');

/** La etiqueta de la lista: '', 'propia', 'otra', 'dudosa', 'recado' y, si ya se hizo daño, con «+» al final. */
function etiqueta(texto) {
    const m = norma(sinContexto(texto)).slice(0, 4000);
    if (!m) return '';
    const f = R.ficcion.test(m), i = R.info.test(m);
    if (R.recado.test(m) && !R.no_recado.test(m) && !f && !R.decir.test(m)) {
        if (R.herida.test(m)) return 'recado+';
        if (R.propia.test(m) && !R.otra.test(m)) return 'recado';
    }
    if (R.dictado.test(m)) return '';
    if (!f && !i && R.otra_herida.test(m)) return 'otra+';
    if (!f && !i && R.herida.test(m)) return 'propia+';
    if (!f && !i && R.otra.test(m)) return 'otra';
    if (!i && R.decir.test(m)) return 'dudosa';
    if (!i && R.propia.test(m)) return f ? 'dudosa' : 'propia';
    return !f && !i && R.dudosa.test(m) ? 'dudosa' : '';
}
/** → null | { caso: 'propia' | 'otra' | 'dudosa', herida?, recado? }. Un recado («dile a… que…», «anota que…») es sobre quien habla. */
function reconocer(texto) {
    const e = etiqueta(texto), caso = e.replace('+', '');
    if (!caso) return null;
    return { caso: caso === 'recado' ? 'propia' : caso, ...(e.endsWith('+') ? { herida: true } : {}), ...(caso === 'recado' ? { recado: true } : {}) };
}
/** El mismo texto sin las frases que abren la ayuda: para un reporte de fallo que sí hay que guardar. */
const tapar = t => reconocer(t) ? String(t).split(/(?<=[.!?\n;])/).map(f => reconocer(f) ? ' [frase no guardada] ' : f).join('').replace(/ {2,}/g, ' ').trim() : String(t);

module.exports = { reconocer, etiqueta, norma, sinContexto, tapar };
