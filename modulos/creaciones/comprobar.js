/**
 * creaciones/comprobar.js — Nexa revisa sola lo que hizo. Todo lo de aquí lo mira el código, sin gastar IA: que abra, que los totales
 * y las fórmulas cuadren, que no se haya cortado ningún texto, que no queden piezas sueltas y que esté lo que la persona dijo.
 * Devuelve las fallas en palabras, listas para mandarlas a corregir o para contárselas a la persona. Sin fallas = [].
 */
'use strict';
const JSZip = () => require('jszip'), Pagina = require('./nucleo/pagina'), Datos = require('./datos');
const llano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const NUM = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20 };
const cuantas = (pedido, que) => { const m = new RegExp(`\\b(\\d{1,2}|${Object.keys(NUM).join('|')})\\s+(?:${que})`).exec(llano(pedido)); return m ? NUM[m[1]] || +m[1] : 0; };
const f = (que, peso = 1) => ({ que, peso });

/** Los números que la persona dictó con cifras tienen que estar, en lo que se lee o en los datos: «450 mil» vale como 450 o 450.000. */
function numeros(pedido, json, leer) {
    const de = t => (String(t).replace(/(\d)[.](?=\d{3}\b)/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []), hay = new Set([...de(leer), ...(JSON.stringify(json).match(/\d+(?:\.\d+)?/g) || []), ...de(JSON.stringify(json))].map(x => +x.replace(',', '.')));
    return [...new Set(de(pedido))].filter(x => x.replace(/\D/g, '').length > 1 && ![1, 1e3, 1e6].some(k => hay.has(+(+x.replace(',', '.') * k).toFixed(4)))).slice(0, 4).map(x => f(`Falta el dato «${x}» que dijo la persona.`, 2));
}
/** Un texto que el formato recortó: su final no llegó a lo que se ve. */
function cortados(json, visto) {
    const t = llano(visto), r = []; const ve = (v, k) => { if (r.length > 3 || ['voz', 'id', 'color', 'para_que', 'porque'].includes(k)) return; if (typeof v === 'string') { const l = llano(v.replace(/\[\[\s*/g, 'falta ').replace(/\]\]/g, '')); if (l.length > 60 && !t.includes(l.slice(-24).trim())) r.push(f(`Un texto quedó cortado porque es muy largo: «${v.slice(0, 50).trim()}…». Acórtalo o pártelo en dos.`, 2)); } else if (v && typeof v === 'object') for (const [q, x] of Object.entries(v)) ve(x, Array.isArray(v) ? k : q); };
    ve(json, ''); return r;
}
const comunes = (json, x) => { const r = []; if (/https?:\/\/|www\./i.test(x.leer)) r.push(f('Hay una dirección web escrita. Quítala: no la puedes comprobar.', 2)); if (x.voz.split(/\s+/).length > 75) r.push(f('Lo que dices al terminar es muy largo. Máximo 45 palabras.')); if (/lorem ipsum|texto de ejemplo|\bxxx+\b|undefined|\bnull\b/i.test(x.leer)) r.push(f('Quedó texto de relleno.', 3)); const inv = /\b(?:XYZ|ABC S\.?A\.?S?|Fulan[oa]|Pepito P[eé]rez|Juan P[eé]rez)\b/.exec(x.leer); if (inv) r.push(f(`«${inv[0]}» es un nombre inventado. Quítalo o márcalo como dato que falta.`, 3)); return r; };

async function deArchivo(clase, json, x, doc) {
    const r = await doc.documento(clase, json); if (!r.ok) return [f('El archivo no se pudo armar.', 10)]; const L = r.limpio, res = []; for (const c of L.caidos || []) res.push(f(`Una parte de tipo «${c}» quedó vacía o mal llenada. Llénala bien o quítala.`, 2)); for (const a of L.avisos || []) res.push(f(`En la hoja: ${a}. Usa los nombres exactos de las columnas.`, 3));
    if (clase === 'pdf') { const s = r.datos.toString('latin1'); if (!s.startsWith('%PDF') || !/%%EOF\s*$/.test(s) || !/\/Type \/Page\b/.test(s)) res.push(f('El PDF no abre bien.', 10)); return res; }
    let z; try { z = await JSZip().loadAsync(r.datos); } catch (_) { return [f('El archivo no abre.', 10)]; }
    const lee = async n => (z.file(n) ? z.file(n).async('string') : '');
    if (clase === 'word') { const t = await lee('word/document.xml'); if (!t.includes('</w:document>')) res.push(f('El Word no abre bien.', 10)); }
    if (clase === 'excel') {
        for (let i = 1; i <= L.hojas.length; i++) { const t = await lee(`xl/worksheets/sheet${i}.xml`), h = L.hojas[i - 1], calc = h.col.filter(c => c.f).length * h.filas.length + h.col.filter(c => c.total).length, hay = (t.match(/<f>/g) || []).length; if (!t.includes('</worksheet>')) res.push(f('El Excel no abre bien.', 10)); else if (hay !== calc) res.push(f(`En «${h.nombre}» faltan fórmulas.`, 3));
            if (/#(REF|NAME|VALUE|DIV)/.test(t)) res.push(f(`En «${h.nombre}» hay una fórmula con error.`, 5)); const llenas = h.filas.filter(q => q.some(c => c && !c.f && (c.t || c.n != null))); h.col.forEach((c, k) => { if (['numero', 'plata', 'porcentaje'].includes(c.clase) && !c.f && llenas.some(q => q[k]?.t && !/\[\[/.test(q[k].t))) res.push(f(`En la columna «${c.nombre}» hay texto donde van números.`, 2)); if (!c.f && llenas.length > 1 && llenas.every(q => !q[k])) res.push(f(`La columna «${c.nombre}» quedó vacía.`)); }); }
    }
    if (clase === 'presentacion') { const n = Object.keys(z.files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).length; if (n !== L.laminas.length + 1) res.push(f('Faltan láminas en el archivo.', 10)); L.laminas.forEach((l, i) => { const n = [...(l.puntos || []), l.texto || '', ...(l.izquierda ? [...l.izquierda.puntos, ...l.derecha.puntos] : [])].join(' ').length; if (n > 460) res.push(f(`La lámina ${i + 2} tiene mucho texto. Acórtala.`, 2)); if (!l.decir) res.push(f(`La lámina ${i + 2} no tiene lo que se dice.`)); }); }
    return res;
}

/** → [{ que, peso }] ordenadas de la más grave a la menos. `x` es lo que devuelve hacer.leido. */
async function comprobar(clase, json, x, pedido, { doc, vivo = true, cambio = '' } = {}) {
    const r = [];
    if (clase === 'modelo') { for (const a of x.sueltas || []) r.push(f(/^suelta/.test(a) ? `La pieza «${a.split(': ')[1]}» queda en el aire, no toca nada. Apóyala en otra.` : a, 3)); if (x.piezas.length < 2) r.push(f('Tiene una sola pieza. Sepárala en sus partes.', 1)); if (x.piezas.some(p => !p.dice.trim())) r.push(f('Hay piezas sin decir para qué sirven.')); r.push(...comunes(json, x)); }
    else {
        r.push(...comunes(json, x), ...cortados(json, x.leer + '\n' + (x.decir || ''))); if (vivo) r.push(...numeros(pedido, json, x.leer));
        if (clase === 'pagina') {
            const p = Pagina.limpiar(json); for (const c of p.caidos) r.push(f(`Una parte de tipo «${c}» quedó vacía o mal llenada. Llénala bien o quítala.`, 2)); if (p.bloques.length < 2 && x.leer.length < 260 && !p.bloques.some(b => ['cuentas', 'evento', 'tabla', 'marcar', 'formula'].includes(b.tipo))) r.push(f('Quedó muy corta. Desarróllala más.', 2));
            const n = vivo ? cuantas(pedido, 'preguntas') : 0, hay = p.bloques.reduce((a, b) => a + (b.preguntas?.length || 0), 0); if (n && hay < Math.min(n, 12)) r.push(f(`Pidió ${n} preguntas y hay ${hay}.`, 3));
            if (vivo && /\biva\b/.test(llano(pedido)) && !/\bsin (?:el )?iva\b/.test(llano(pedido)) && p.bloques.some(b => b.tipo === 'cuentas') && !p.bloques.some(b => b.tipo === 'cuentas' && b.ip)) r.push(f('Pidió IVA y no está en la cuenta. Pon iva_pct: 19 si no dijo otro.', 3));
            for (const b of p.bloques) if (b.tipo === 'tabla' && b.filas.flat().filter(c => c === '—').length > b.filas.length) r.push(f('La tabla tiene muchas casillas vacías.', 2));
        } else {
            r.push(...await deArchivo(clase, json, x, doc)); if (clase === 'presentacion' && vivo) { const n = cuantas(pedido, 'laminas|diapositivas|hojas|slides'); if (n && Math.abs(x.laminas - n) > 1) r.push(f(`Pidió ${n} láminas y hay ${x.laminas}.`, 2)); } }
    }
    // Fechas, cuentas y promesas: lo que sigue mal después de corregir se quita (lo que trae `frase`)
    if (!['modelo', 'excel'].includes(clase)) {
        const todo = x.leer + (x.decir ? '\n' + x.decir : ''), dijo = [pedido, cambio].filter(Boolean).join('. '); r.push(...Datos.diasMal(todo), ...Datos.cuentas(json, todo, dijo));
        if (Datos.esSuyo(clase, json, pedido)) {
            r.push(...Datos.promesas(todo, dijo)); const cta = (json.bloques || []).filter(b => b?.tipo === 'cuentas'), saca = cta.length ? Pagina.enTexto(Pagina.limpiar({ bloques: cta })) : '';
            for (const q of Datos.sinSustento(todo, [dijo, ...Datos.resueltas(dijo), saca, ...Datos.series(json).flat().map(s => String(s.valor))].join('\n'), { mas: Datos.dichos(dijo), libre: l => /%/.test(l) })) if (vivo) r.push({ que: `La persona no dijo «${q.cifra}». Quítalo o déjalo como dato que falta.`, peso: 2, ...q });
        }
    }
    return r.sort((a, b) => b.peso - a.peso);
}
module.exports = { comprobar, cuantas };
