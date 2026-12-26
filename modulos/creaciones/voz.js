/**
 * creaciones/voz.js — Lo que Nexa dice al terminar lo arma el código con lo que de verdad quedó. En la prueba real (26 dic 2026) la IA
 * contaba cambios que no hizo: «el IVA solo de los materiales», «con el mismo fondo». De ella solo se deja una pregunta, si hizo alguna.
 */
'use strict';
const cant = n => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(n), llano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PLATA = { COP: 'pesos', USD: 'dólares', EUR: 'euros', PEN: 'soles' }, y = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + (/^h?i(?!e)/i.test(llano(l.at(-1)).replace(/^[^a-z]+/, '')) ? ' e ' : ' y ') + l.at(-1), s = (n, uno, dos) => `${n === 1 ? (uno.endsWith('a') || /^(lámina|fecha|pregunta|fila|hoja)/.test(uno) ? 'una' : 'un') : cant(n)} ${n === 1 ? uno : dos}`;
const limpio = t => String(t || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim();
/** Una pregunta que de verdad necesita respuesta: «¿eran 650 mil?». */
const pregunta = v => (String(v || '').match(/¿[^?]{4,120}\?/g) || []).filter(q => !/quieres|te gustar|algo m[aá]s|necesitas|te parece/i.test(q))[0] || '';
const faltan = l => { const u = [...new Set((l || []).map(limpio).filter(x => x && !/^confirma:/i.test(x)))]; return u.length ? `Falta que me digas ${y(u.slice(0, 4).map(x => x[0].toLowerCase() + x.slice(1)))}${u.length > 4 ? ' y otros datos marcados' : ''}.` : ''; };
const COLOR = [['negro', c => c.v < .22], ['blanco', c => c.v > .88 && c.s < .12], ['gris', c => c.s < .14], ['café', c => c.h >= 12 && c.h < 42 && c.v < .72], ['naranja', c => c.h >= 16 && c.h < 41], ['amarillo', c => c.h >= 41 && c.h < 68], ['verde', c => c.h >= 68 && c.h < 170], ['azul', c => c.h >= 170 && c.h < 252], ['morado', c => c.h >= 252 && c.h < 312], ['rosado', c => c.h >= 312 && c.h < 344 || c.s < .5], ['rojo', () => true]];
function nombreColor(hex) { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b), c = { v: M, s: M ? d / M : 0, h: !d ? 0 : ((M === r ? (g - b) / d : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 }; return COLOR.find(x => x[1](c))[0]; }

function depagina(p) {
    const r = [], de = t => p.bloques.filter(b => b.tipo === t); const cu = de('cuentas')[0], ev = de('evento')[0], q = p.bloques.reduce((a, b) => a + (b.preguntas?.length || 0), 0), pa = p.bloques.reduce((a, b) => a + (b.pasos?.length || 0), 0), mo = p.bloques.flatMap(b => b.momentos || []), partes = p.bloques.filter(b => b.titulo && b.tipo !== 'nota').map(b => limpio(b.titulo));
    if (cu) r.push(`El total es ${cant(cu.total)} ${PLATA[cu.moneda] || 'pesos'}${cu.dp ? `, con el descuento del ${cant(cu.dp)} por ciento` : ''}${cu.ip ? `${cu.dp ? ' y' : ', con'} el IVA del ${cant(cu.ip)} por ciento sobre todo` : ''}.`);
    if (ev) r.push('Tiene la fecha, la hora y el lugar.'.replace(/la fecha, la hora y el lugar/, y([ev.fecha && 'la fecha', ev.hora && 'la hora', ev.lugar && 'el lugar'].filter(Boolean)) || 'los datos'));
    if (pa) r.push(`Son ${s(pa, 'paso', 'pasos')}, en orden.`); if (mo.length) r.push(`Tiene ${s(mo.length, 'fecha', 'fechas')}${mo.length > 1 ? `, desde ${limpio(mo[0].cuando)} hasta ${limpio(mo.at(-1).cuando)}` : ''}.`); if (q) r.push(`Tiene ${s(q, 'pregunta', 'preguntas')} con su respuesta.`);
    if (!r.length && partes.length) r.push(`Habla de ${y(partes.slice(0, 4).map(x => x[0].toLowerCase() + x.slice(1)))}.`); return r;
}
/** → lo que dice. `x` es lo que devuelve hacer.leido. */
function decir(clase, { x, json, pagina, limpio: L, anterior = null, ajuste = null, base = null }) {
    const listo = anterior ? 'Listo, ya hice el cambio.' : { pagina: `Listo, ya quedó tu página «${limpio(x.titulo)}».`, modelo: `Listo, ya quedó tu modelo: ${limpio(x.titulo).replace(/^./, c => c.toLowerCase())}.`, word: `Listo, ya quedó tu Word «${limpio(x.titulo)}».`, pdf: `Listo, ya quedó tu PDF «${limpio(x.titulo)}».`, excel: `Listo, ya quedó tu Excel «${limpio(x.titulo)}».`, presentacion: `Listo, ya quedó tu presentación «${limpio(x.titulo)}».` }[clase], r = [listo];
    if (clase === 'pagina' && pagina) r.push(...depagina(pagina));
    if (clase === 'presentacion') r.push(`Tiene ${s(x.laminas, 'lámina', 'láminas')} con la portada, y en cada una te dejé qué decir.`);
    if (clase === 'excel' && L) { const h = L.hojas || [], n = h.reduce((a, q) => a + q.filas.filter(f => f.some(x => x && (x.t || x.n != null && !x.f))).length, 0), vac = h.reduce((a, q) => a + (q.vac || 0), 0), c = h.flatMap(q => q.col.filter(k => k.f || k.total).map(k => k.nombre)); r.push(`Tiene ${h.length > 1 ? `${h.length} hojas y ` : ''}${n ? s(n, 'fila', 'filas') + ' con tus datos' + (vac ? ` y ${s(vac, 'fila vacía', 'filas vacías')} para seguir llenando` : '') : 'las columnas listas para llenar'}${c.length ? `, y calcula sola ${y([...new Set(c)].slice(0, 3).map(q => '«' + limpio(q) + '»'))}` : ''}.`); }
    if ((clase === 'word' || clase === 'pdf') && L) { const t = (L.bloques || []).filter(b => b.titulo).map(b => limpio(b.titulo)); if (t.length > 1) r.push(`Lleva ${y(t.slice(0, 4).map(q => q[0].toLowerCase() + q.slice(1)))}.`); }
    if (clase === 'modelo') {
        const c = []; if (ajuste && base) { const B = new Map(base.piezas.map(p => [p.id, p])), pint = [...new Set(json.piezas.filter(p => B.get(p.id) && B.get(p.id).color !== p.color && nombreColor(p.color) !== nombreColor(B.get(p.id).color)).map(p => nombreColor(p.color)))]; const nombres = l => y([...new Set(l.map(p => limpio(p.nombre).toLowerCase()))].slice(0, 3));
            if (pint.length) c.push(`lleva ${y(pint.slice(0, 3))}`); const q = base.piezas.filter(p => !json.piezas.some(z => z.id === p.id)), n = json.piezas.filter(p => !B.has(p.id)); if (q.length) c.push(`sin ${nombres(q)}`); if (n.length) c.push(`le agregué ${nombres(n)}`); }
        r.push(`Mide ${x.mide}${c.length ? `; ${c.join(', ')}` : ''}. Tiene ${s(x.total, 'pieza', 'piezas')} que puedes separar y oír una por una.`.replace(/pieza que puedes separar y oír una por una/, 'pieza'));
    }
    r.push(faltan(x.faltan), !anterior && /por confirmar/i.test(x.leer || '') ? 'Revisa lo que dejé por confirmar: eso no me lo dijiste.' : '', pregunta(json.voz)); return r.filter(Boolean).join(' ');
}
module.exports = { decir, pregunta, nombreColor, faltan };
