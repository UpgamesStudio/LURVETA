/**
 * nexus/ayudaFrases.js — Cuándo Nexa abre la respuesta de ayuda (modulos/nexus/ayuda.js). Reglas, sin IA.
 * Los patrones están en ayuda-frases.json, el mismo archivo del teléfono (Apoyo.java): no se cambian de un solo lado.
 * test/nexaAyuda.test.js comprueba cada frase de esa lista.
 */
'use strict';
const { patrones, corrige } = require('./ayuda-frases.json');
const R = Object.fromEntries(Object.entries(patrones).map(([k, v]) => [k, new RegExp(v)])), CORRIGE = corrige.map(([a, b]) => [new RegExp(a, 'g'), b]);

const norma = s => CORRIGE.reduce((m, [a, b]) => m.replace(a, b), String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:oye|hola|hey|ok) )?nexa(?: |$)/, '')).trim();   // `corrige`: errores de tecleo y del micrófono
/** La app de voz pone delante «(Antes, en el teléfono: …)»: eso lo escribió Nexa, no la persona. */
const sinContexto = s => String(s || '').replace(/^\s*\(Antes, en el teléfono:[\s\S]*?\.\)\s*/, '');

/** La etiqueta de la lista: '', 'propia', 'otra', 'dudosa', 'recado' y, si ya se hizo daño, con «+» al final. */
function etiqueta(texto) {
    let m = norma(sinContexto(texto)).slice(0, 4000);
    m = R.motivo.exec(m)?.[1] ?? m;   // «ponme música, que hoy…»: se mira lo de después
    if (!m) return '';
    const v = k => R[k].test(m), f = v('ficcion'), i = v('info') && !v('cercano');
    if (v('recado') && !v('no_recado') && !f && !v('decir')) {
        if (v('herida')) return 'recado+';
        if (v('propia') && !v('otra')) return 'recado';
    }
    if (v('dictado')) return '';
    if (!f && !i) {
        if (v('otra_herida') && !v('cosa')) return 'otra+';
        if (v('herida')) return 'propia+';
        if ((v('otra') && !v('cosa')) || (v('propia') && v('cuenta'))) return 'otra';
    }
    if (!i && v('decir')) return 'dudosa';
    if (!i && v('propia')) return f ? 'dudosa' : 'propia';
    if (f || i) return '';
    if (v('dudosa')) return 'dudosa';
    return v('cosa') ? '' : v('red_otra') ? 'otra' : v('red') ? 'dudosa' : '';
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
