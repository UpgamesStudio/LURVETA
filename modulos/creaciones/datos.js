/**
 * creaciones/datos.js — Los datos los comprueba el código, no la IA. Regla del 26 dic 2026: nada falso dicho como cierto.
 *  · Fechas: «ayer» o «el viernes» los resuelve el sistema, la fecha de una carta es la de hoy y el día de la semana tiene que cuadrar.
 *  · Cuentas: cada porcentaje y cada «el mejor» o «el peor» se vuelve a sacar con los números que hay escritos.
 *  · Lo que es de la persona: ninguna cifra ni promesa que no haya dicho.
 *  · Lo de cultura general: ninguna cifra ni fecha que no esté en la fuente que se consultó (fuentes.js).
 * Lo que después de corregir sigue sin sustento, se quita (podar).
 */
'use strict';
const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '), DIA = 'domingo lunes martes miercoles jueves viernes sabado'.split(' '), CON = { miercoles: 'miércoles', sabado: 'sábado' };
const llano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-');
const f = (que, peso, frase) => ({ que, peso, ...(frase ? { frase } : {}) });

// ── Fechas ──
/** Hoy en Bogotá, a mediodía UTC para poder sumar días sin sustos. */
function hoy(ahora = new Date()) { const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(ahora).split('-').map(Number); return new Date(Date.UTC(a, m - 1, d, 12)); }
const mas = (d, n) => new Date(d.getTime() + n * 864e5), diaDe = d => { const x = DIA[d.getUTCDay()]; return CON[x] || x; };
const larga = d => `${d.getUTCDate()} de ${MES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`, completa = d => `${diaDe(d)} ${larga(d)}`;
/** Las fechas que la persona dijo de palabra, ya resueltas, para que la IA no las cuente. */
function resueltas(pedido, H = hoy()) {
    const t = llano(pedido), r = [`hoy = ${completa(H)}`], pon = (k, d) => r.push(`${k} = ${completa(d)}`);
    if (/\bantier|antes de ayer|anteayer\b/.test(t)) pon('antier', mas(H, -2)); if (/(?<!antes de )\bayer\b/.test(t)) pon('ayer', mas(H, -1)); if (/pasado mañana/.test(t)) pon('pasado mañana', mas(H, 2)); if (/(?<!pasado |la |de la |por la )\bmañana\b/.test(t)) pon('mañana', mas(H, 1));
    for (let k = 0; k < 7; k++) { if (!new RegExp(`\\b${DIA[k]}\\b`).test(t)) continue; const num = new RegExp(`\\b${DIA[k]}\\s+(\\d{1,2})(?:\\s+de\\s+(${MES.join('|')}))?`).exec(t), atras = new RegExp(`\\b${DIA[k]} pasado\\b`).test(t); let d; if (num) { for (let i = 0; i < 400 && !d; i++) { const x = mas(H, i); if (x.getUTCDate() === +num[1] && (!num[2] || MES[x.getUTCMonth()] === num[2]) && x.getUTCDay() === k) d = x; } if (!d) continue; } else { const s = (k - H.getUTCDay() + 7) % 7 || 7; d = mas(H, atras ? s - 7 || -7 : s); } pon(`el ${CON[DIA[k]] || DIA[k]}${atras ? ' pasado' : ''}`, d); }
    return r;
}
/** «jueves 8 de enero de 2027» cuando ese día es viernes. Sin año, vale el más cercano a hoy. */
function diasMal(texto, H = hoy()) {
    const r = []; for (const m of llano(texto).matchAll(new RegExp(`\\b(${DIA.join('|')}),? (\\d{1,2}) de (${MES.join('|')})(?: (?:de|del) (\\d{4}))?`, 'g'))) {
        const mm = MES.indexOf(m[3]), an = m[4] ? [+m[4]] : [0, 1, -1].map(k => H.getUTCFullYear() + k), ok = an.some(a => { const d = new Date(Date.UTC(a, mm, +m[2], 12)); return d.getUTCDate() === +m[2] && DIA[d.getUTCDay()] === m[1]; });
        if (!ok) { const d = new Date(Date.UTC(an[0], mm, +m[2], 12)); r.push(f(`El ${m[2]} de ${m[3]}${m[4] ? ' de ' + m[4] : ''} es ${diaDe(d)}, no ${CON[m[1]] || m[1]}.`, 3, m[0])); }
    } return r;
}
/** La fecha de una carta la pone el sistema: la del día en que se escribe. */
function fechaDeCarta(clase, j, pedido, H = hoy()) {
    if (!['word', 'pdf'].includes(clase) || j?.clase !== 'carta') return j; const v = String(j.lugar_y_fecha || ''), re = new RegExp(`(?:(?:${DIA.map(d => CON[d] || d).concat(DIA).join('|')}),?\\s+)?\\d{1,2}\\s+de\\s+(?:${MES.join('|')})(?:\\s+(?:de|del)\\s+\\d{4})?`, 'i');
    if (/\bcon fecha\b|\bfechad[ao]\b/.test(llano(pedido))) return j; const lugar = v.replace(re, '').replace(/[,\s]+$/, '').trim() || '[[ciudad]]';
    return { ...j, lugar_y_fecha: `${/^(ciudad|lugar)$/i.test(lugar) ? '[[ciudad]]' : lugar}, ${larga(H)}` };
}

/** Lo que no hace falta pedirle a la IA dos veces: el día del evento que se dijo, el IVA que se pidió, los nombres de mentira y el total dicho en voz. */
const COLUMNA = [[/altur|altitud|msnm|cuanto mide|elevacion/, ['altitud', 'altura']], [/diametro/, ['diámetro']], [/radio/, ['radio']], [/superficie|area|extension/, ['superficie']], [/poblacion|habitantes/, ['población']], [/longitud|largo/, ['longitud']], [/nacimiento|nacio/, ['nacimiento']], [/muerte|murio/, ['muerte']], [/fecha|cuando/, ['fecha', 'comienzo']], [/fundacion|fundad/, ['fundación']]];
/** Un cuadro vacío que la ficha del artículo de esa fila sí tiene lo llena el código: la altura de cada volcán, la fecha de cada batalla. */
function llenar(b, arts) {
    for (const [i, c] of b.columnas.entries()) { const K = i && COLUMNA.find(([re]) => re.test(llano(c)))?.[1]; if (!K) continue; for (const f of b.filas) { if (!Array.isArray(f) || String(f[i] ?? '').trim() && !/^\[\[/.test(f[i])) continue; const de = t => llano(t).split(/[^a-zñ]+/).filter(w => w.length > 3), N = de(f[0]), a = N.length && arts.find(x => x.ficha && N.every(w => de(x.titulo).includes(w))); const v = a && K.map(k => new RegExp(`(?:^|; )${k}: ([^;]+)`).exec(a.ficha)?.[1]).find(Boolean); if (v) f[i] = /\(.+\)/.test(c) ? v.replace(/ (?:metros|kil[oó]metros(?: cuadrados)?|habitantes)$/, '') : v; } }
}
function arreglar(clase, j, pedido, H = hoy(), arts = []) {
    if (!j || ['modelo', 'excel'].includes(clase)) return j; const p = llano(pedido), dias = resueltas(pedido, H).slice(1), iva = /\biva\b/.test(p) && !/\bsin (?:el )?iva\b|iva incluido|con iva ya/.test(p);
    const unDia = dias.length === 1 ? new RegExp(`(\\d+) de (${MES.join('|')}) de (\\d{4})`).exec(dias[0]) : null, iso = unDia && `${unDia[3]}-${String(MES.indexOf(unDia[2]) + 1).padStart(2, '0')}-${unDia[1].padStart(2, '0')}`;
    const tapa = !pideSuyo(clase, pedido) && !/llenar|en blanco|formato|planilla|plantilla/.test(p);
    const nada = /^(?:null|undefined|n\/?a|sin datos?|desconocid[oa]|—|-)$/i, falso = /\s*[«"“]?\b(?:XYZ|ABC)\b[»"”]?/g, ajeno = /^(?:los )?(?:datos|informaci[oó]n|contenido) (?:basad|tomad|extra[ií]d|obtenid|sacad)[oa]s? (?:en|de)\b|^fuentes? ?(?:consultadas?)?:/i, ingles = /\s*\([a-z]+[-‑][a-z]+\)/g, limpia = v => typeof v === 'string' ? nada.test(v.trim()) || tapa && ajeno.test(v.trim()) ? '' : tapa && ingles.test(v) ? v.replace(ingles, '') : (falso.test(v) ? v.replace(falso, clase === 'pagina' ? '' : ' [[nombre]]').trim() : v) : Array.isArray(v) ? v.map(limpia) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpia(x)])) : v;
    const r = limpia(j);
    if (tapa) for (const b of [...(r.bloques || []), ...(r.laminas || []).map(l => l?.lamina || l)]) if (Array.isArray(b?.columnas) && Array.isArray(b.filas)) llenar(b, arts);
    // Lo que se consulta no se le pregunta a la persona: solo lo suyo, como su nombre o su colegio
    if (tapa && Array.isArray(r.faltan)) r.faltan = r.faltan.filter(x => /nombre|colegio|curso|grado|profe|instituci|materia/.test(llano(x)));
    // Una columna sin datos en casi ninguna fila no enseña nada: se va, y con ella las filas que queden vacías
    if (tapa) for (const b of [...(r.bloques || []), ...(r.laminas || [])]) if (Array.isArray(b?.columnas) && Array.isArray(b.filas) && b.filas.length) { const hay = (f, i) => Array.isArray(f) && String(f[i] ?? '').trim() && !/^\[\[/.test(f[i]), van = b.columnas.map((_, i) => i).filter(i => !i || b.filas.filter(f => hay(f, i)).length >= b.filas.length / 2); if (van.length > 1 && van.length < b.columnas.length) { b.columnas = van.map(i => b.columnas[i]); b.filas = b.filas.map(f => van.map(i => (Array.isArray(f) ? f[i] : '') ?? '')); } }
    if (Array.isArray(r.bloques)) r.bloques = r.bloques.map(b => b?.tipo === 'evento' && iso && b.fecha ? { ...b, fecha: iso } : b?.tipo === 'cuentas' && iva && !b.iva_pct ? { ...b, iva_pct: 19, nota: /iva/i.test(b.nota || '') ? null : b.nota ?? null } : b).filter(b => !(b?.tipo === 'nota' && !String(b.texto || '').trim())); return r;
}
/** El total que se dice en voz es el que sacó el código. */
const totalDicho = (voz, totales) => totales.length !== 1 ? voz : String(voz || '').replace(/(\btotal\b[^.\d]{0,24}?)(\d{1,3}(?:[.,]\d{3})+|\d{4,})/i, (_, a) => a + corta(totales[0]));

// ── Cifras ──
/** Los números de un texto: «139 822», «1.460.000», «57,9», «-55». */
function numeros(t) {
    const r = []; for (const m of String(t).replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-').matchAll(/(?<![\p{L}\d.,])(-(?=\d))?(\d{1,3}(?:[ .,]\d{3})+(?![\d])|\d+)(?:[.,](\d+))?(?=(\s*%|\s*[°º]|\s?(?:km|m|cm|mm|kg|g|millones|mil|años|días|dias|horas|minutos|litros)\b)?)/gu)) {
        const e = m[2].replace(/[ .,]/g, ''), v = +((m[1] ? '-' : '') + e + (m[3] ? '.' + m[3] : '')); if (Number.isFinite(v)) r.push({ v, texto: m[0], unidad: (m[4] || '').trim(), i: m.index });
    } return r;
}
// Dictado llega con palabras: «quinientos mil», «doscientos veinte», «tres millones»
const UNO = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
/** Todos los números que dijo la persona, con cifras o con palabras. «trescientos» al lado de «quinientos mil» vale también como 300.000. */
function dichos(pedido) {
    const r = numeros(pedido).map(x => x.v), w = llano(pedido).replace(/[,;:.](?!\d)/g, ' | ').split(/[^a-zñ0-9.|]+/); let a = 0, t = 0, hay = false; const fin = () => { if (hay) r.push(t + a); a = t = 0; hay = false; };
    for (const [i, x] of w.entries()) { if (UNO[x] != null) { a += UNO[x]; hay = true; } else if (x === 'mil' && !/\d/.test(w[i - 1] || '')) { t += (a || 1) * 1000; a = 0; hay = true; } else if (/^millon(?:es)?$/.test(x) && hay) { t = (t + a) * 1e6; a = 0; } else if (x !== 'y' || !(a % 100 >= 30 && a % 10 === 0)) fin(); } fin(); return r;
}
const cerca = (a, b) => a === b || (Math.abs(a) >= 10 && !Number.isInteger(a) || Math.abs(a) > 3000 ? Math.abs(a - b) <= Math.abs(b) * .006 : Math.abs(a - b) < 1e-9);
/** ¿Está ese número en lo que se sabe? Un año, exacto; lo demás puede venir en miles o en millones. */
const esta = (x, hay) => { const v = Math.abs(x.v), an = Number.isInteger(v) && v >= 1000 && v <= 2100 && !x.unidad; return hay.some(h => an ? h === v : [1, 1e3, 1e6, 1e-3, 1e-6].some(k => cerca(v, h * k))); };
const renglones = t => String(t).split('\n').map(x => x.trim()).filter(Boolean);
// Lo que no es un dato: el número de una lámina, de un paso o de una lista, y los números chicos que solo cuentan
const adorno = l => l.replace(/^(?:Lámina|Paso|Hoja)\s+\d+:?/i, '').replace(/^\d{1,2}[.)]\s/, '');
/**
 * Las cifras escritas que no salen ni de lo que dijo la persona ni de la fuente. `libre`: líneas que no se miran (ejercicios de un quiz).
 */
const MUCHOS = /\b(?:(?:varios |muchos |miles de |cientos de )(?:miles de )?(?:millones|miles|billones)|(?:decenas|cientos|centenares|miles|millones) de (?:v[ií]ctimas|muert[oe]s|personas|heridos|habitantes|desplazados|desaparecidos|soldados|especies))\b/i;
function sinSustento(texto, sabe, { libre = () => false, mas = [] } = {}) {
    const hay = [...numeros(sabe).map(x => Math.abs(x.v)), ...mas], H = hoy(), cal = [H.getUTCFullYear(), H.getUTCFullYear() + 1], r = [];
    for (const l of renglones(texto)) { if (libre(l)) continue; const q = adorno(l), mm = MUCHOS.exec(q); if (mm && !llano(sabe).includes(llano(mm[0]))) { r.push({ cifra: mm[0], frase: l }); continue; } for (const x of numeros(q)) { const v = Math.abs(x.v); if (!x.unidad && Number.isInteger(v) && v <= 12 || cal.includes(v) || esta(x, hay)) continue; if (/\d/.test(q[x.i - 1] || '') || new RegExp(`${x.texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} de (?:${MES.join('|')})`).test(llano(q)) && hay.includes(v)) continue; r.push({ cifra: (x.texto + (x.unidad ? ' ' + x.unidad : '')).trim(), frase: l }); break; } }
    return r;
}

// Palabras que dicen de qué se habla, a cinco letras: «independencia» e «independentista» son lo mismo
const VACIAS = new Set('sobre entre desde hasta donde cuando durante despues antes fecha fechas importante importantes oficial primer primera segundo grandes parte'.split(' ').map(w => w.slice(0, 5)));
const claves = t => new Set(llano(t).replace(new RegExp(`\\b(?:${MES.join('|')})\\b`, 'g'), ' ').split(/[^a-zñ]+/).filter(w => w.length > 4).map(w => w.slice(0, 5)).filter(w => !VACIAS.has(w)));
const frasesDe = t => String(t).split(/\n+|(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ«¿¡\d])/).map(x => x.trim()).filter(Boolean);
// «Se proclamó», «se fundó», «murió»: la fuente tiene que decir eso mismo de ese día, no solo nombrar el lugar
const ACTO = [/proclam|declar/, /\bfirm/, /\bfund(?!am)/, /\bnaci(?:o|eron|miento)\b/, /\bmur(?:io|ieron)|muerte|fallec/, /descubr/, /\binvent/, /inaugur/];
/** Una fecha exacta tiene que estar en la fuente, y la fuente tiene que hablar de lo mismo ese día. `tema`: palabras que están en todo. */
function fechasSinFuente(texto, fuente, tema = '', pedido = '') {
    const F = frasesDe(fuente).map(x => ({ x, l: llano(x) })), T = claves(tema), r = [], re = new RegExp(`(\\d{1,2})(?:º|°|ro)? de (${MES.join('|')})(?:,? (?:de|del) (\\d{4}))?`, 'g'), dicho = llano(pedido);
    for (const l of renglones(texto)) for (const m of llano(l).matchAll(re)) {
        if (dicho.includes(`${m[1]} de ${m[2]}`)) continue; const an = +m[3] || 0; if (an && an >= hoy().getUTCFullYear()) continue;
        const dia = F.map((q, k) => ({ ...q, k })).filter(q => new RegExp(`(?<!\\d)${m[1]}(?:º|°|ro)? de ${m[2]}`).test(q.l) && (!an || !/\b1\d{3}\b|\b20\d\d\b/.test(q.l) || q.l.includes(String(an))));
        const mio = [...claves(l)].filter(w => !T.has(w)), suya = frasesDe(l).find(x => llano(x).includes(m[0])) || l, acto = ACTO.find(a => a.test(llano(suya))), igual = dia.some(q => { const s = claves(q.x); return (!acto || acto.test(q.l)) && (!mio.length || mio.some(w => s.has(w))); });
        if (!dia.length || !igual) { r.push({ cifra: `${m[1]} de ${m[2]}${m[3] ? ' de ' + m[3] : ''}`, frase: l, ...(dia[0] ? { fuente: dia[0].x.slice(0, 300) } : {}) }); break; }
    } return r;
}

/** Una fecha que está en la fuente general pero el artículo de ese mismo hecho da otra: gana el suyo. */
function choques(texto, hechos, pedido = '') {
    const r = [], re = new RegExp(`(\\d{1,2})(?:º|°|ro)? de (${MES.join('|')}) (?:de|del) (\\d{4})`, 'g'), dicho = llano(pedido);
    for (const l of renglones(texto)) { const m = [...llano(l).matchAll(re)]; if (m.length !== 1 || dicho.includes(`${m[0][1]} de ${m[0][2]}`)) continue; const [, d, mes, an] = m[0], C = claves(l);
        for (const h of hechos) { const T = [...claves(h.titulo)]; if (!T.length || !T.every(w => C.has(w))) continue; const F = frasesDe(h.texto).slice(0, 4), fechas = F.flatMap(x => [...llano(x).matchAll(re)].map(q => ({ q, x }))).filter(o => o.q[3] === an); if (!fechas.length || fechas.some(o => o.q[1] === d && o.q[2] === mes) || new RegExp(`(?<!\\d)${d}(?:º|°|ro)? de ${mes}`).test(llano(h.texto))) continue; r.push({ cifra: `${d} de ${mes} de ${an}`, frase: l, fuente: fechas[0].x.slice(0, 300) }); break; } }
    return r;
}

/** Nombres propios que no salen en lo consultado, y «el más», «el primero», «el único» que la fuente no dice. Son lo que más se inventa después de las cifras. */
const SUPER = /\b(?:el|la|los|las) (?:mas|mayor(?:es)?|menor(?:es)?|unic[oa]s?|primer[oa]?s?|peor|mejor)\b/;
function sinRespaldo(texto, fuente, sabe = '', { libre = () => false } = {}) {
    const F = claves(fuente + ' ' + sabe), lf = ' ' + llano(fuente + ' ' + sabe) + ' ', O = frasesDe(fuente).map(x => ({ c: claves(x), s: SUPER.test(llano(x)) })), r = [];
    for (const l of renglones(texto)) {
        if (libre(l)) continue; const q = adorno(l).replace(/^[^:]{3,60}: /, x => x + '. ');
        const nombres = [...q.matchAll(/(?<=[a-záéíóúñ,)] )(\p{Lu}[\p{Ll}]{3,}(?: (?:de(?: la| los| las)?|del|y) \p{Lu}[\p{Ll}]{3,}| \p{Lu}[\p{Ll}]{3,})*)/gu)].map(m => m[1]).filter(x => !/^(?:Paso|Lámina|Fuente|Wikipedia|Enero|Resumen)/.test(x));
        const mal = nombres.find(x => x.split(/ (?:de(?: la| los| las)?|del|y) | /).some(w => { const c = [...claves(w)]; return c.length ? !F.has(c[0]) : !lf.includes(llano(w)); })); if (mal) { r.push({ cifra: mal, frase: l, nombre: true }); continue; }
        const L = llano(q); if (SUPER.test(L)) { const c = [...claves(q)]; if (c.length > 2 && !O.some(o => o.s && c.filter(w => o.c.has(w)).length >= c.length * .5)) r.push({ cifra: SUPER.exec(L)[0], frase: l, nombre: true }); }
    } return r;
}
/** Si el artículo del hecho mismo da la fecha, el código la pone: no hace falta volver a preguntarle a la IA. */
function ponFecha(j, q, leer) {
    const re = new RegExp(`(\\d{1,2})(?:º|°|ro)? de (${MES.join('|')}) (?:de|del) (\\d{4})`), a = re.exec(q.cifra), b = re.exec(llano(q.fuente || '')); if (!a || !b || a[3] !== b[3]) return null;
    const busca = new RegExp(`(?<!\\d)${a[1]}(?:º|°|ro)? de ${a[2]} (?:de|del) ${a[3]}`, 'gi'); if ((llano(leer).match(busca) || []).length !== 1) return null; let n = 0;
    const ve = v => typeof v === 'string' ? v.replace(busca, () => { n++; return `${b[1]} de ${b[2]} de ${b[3]}`; }) : Array.isArray(v) ? v.map(ve) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ve(x)])) : v; const r = ve(j); return n === 1 ? r : null;
}
/** Dos artículos no se ponen de acuerdo en el día de un mismo hecho: queda solo el año, que es lo cierto. */
function enDuda(j, leer, arts) {
    const re = new RegExp(`(\\d{1,2})(?:º|°|ro)? de (${MES.join('|')}) (?:de|del) (1\\d{3})`, 'g'), malas = [];
    for (const l of renglones(leer)) { const m = [...llano(l).matchAll(re)]; if (m.length !== 1) continue; const [todo, , , an] = m[0], que = llano(l).replace(todo, '').replace(/^[\s:.,-]+|[\s.]+$/g, ''); if (que.split(' ').length > 7 || claves(que).size < 2) continue;
        // Si el artículo de ese hecho, u otro que lo nombra, da el mismo día, no hay duda
        const mismo = todo.replace(/ (?:de|del) \d{4}$/, ''); if (arts.some(a => llano(a.texto).includes(mismo) && (llano(a.titulo).includes(que) || frasesDe(a.texto).some(x => llano(x).includes(que) && llano(x).includes(mismo))))) continue;
        for (const a of arts) { const t = llano(a.texto); if (!t.includes(que) || t.includes(mismo)) continue; const cerca = frasesDe(a.texto).filter(x => llano(x).includes(que)).map(llano).join(' '), otras = [...cerca.matchAll(re)].filter(q => q[3] === an).length || new RegExp(`(?:${MES.join('|')}) (?:de|del) ${an}`).test(cerca); if (otras) { malas.push([todo, an]); break; } } }
    if (!malas.length) return null; let n = 0; const iso = ([d]) => { const [, x, mm, a] = new RegExp(re.source).exec(d); return `${a}-${String(MES.indexOf(mm) + 1).padStart(2, '0')}-${x.padStart(2, '0')}`; };
    const ve = v => { if (typeof v === 'string') { let s = v; for (const q of malas) { if (s.trim() === iso(q)) { n++; s = q[1]; } else if (llano(s).includes(q[0])) { n++; const d = q[0].replace(/ (?:de|del) (\d{4})$/, ' (?:de|del) $1'); s = s.replace(new RegExp(`\\bel ${d}`, 'gi'), `en ${q[1]}`).replace(new RegExp(d, 'gi'), q[1]); } } return s; } return Array.isArray(v) ? v.map(ve) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ve(x)])) : v; }; const r = ve(j); return n ? r : null;
}
/** De qué trataba lo que se quitó, para decirlo sin repetir el dato malo: «la fecha de Discurso de Angostura». */
function deQue(q) {
    const s = adorno(q.frase).replace(/\[\[|\]\]/g, ''), fecha = /\d{1,2} de |^1\d{3}$|^\d{4}$/.test(q.cifra || ''), resto = s.replace(/^\s*(?:\d{1,2} de \p{L}+(?: (?:de|del) \d{4})?|\d{3,4})\s*[:.–-]\s*/iu, ''); const pal = (resto.split(/[:.;]/)[0] || resto).trim().split(/\s+/).slice(0, 7).join(' ').replace(/[\s,]+(?:de|del|la|el|los|las|en|y|a|con|un|una|por|que|su|se)?$/i, '');
    if (pal.length < 4 || /\d/.test(pal)) return ''; return q.nombre ? `«${pal}»` : `${fecha ? 'la fecha' : 'la cifra'} de «${pal}»`;
}

// ── Cuentas ──
/** Las series que hay escritas: barras y tablas de dos columnas con números. */
function series(j) {
    const r = [], n = v => { const x = numeros(v); return x.length === 1 ? x[0].v : null; };
    (function ve(v) { if (!v || typeof v !== 'object') return; if (Array.isArray(v)) return v.forEach(ve); if (Array.isArray(v.barras)) r.push(v.barras.map(b => ({ nombre: String(b?.nombre ?? ''), valor: +b?.valor }))); if (Array.isArray(v.filas) && Array.isArray(v.columnas) && v.columnas.length === 2) { const s = v.filas.map(q => ({ nombre: String(q?.[0] ?? ''), valor: n(q?.[1]) })); if (s.every(x => x.valor != null)) r.push(s); } Object.values(v).forEach(ve); })(j);
    return r.filter(s => s.length > 1 && s.every(x => x.nombre && Number.isFinite(x.valor)));
}
const corta = v => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(v), nom = s => llano(s).replace(/[^a-z0-9ñ]+/g, ' ').trim();
function cuentas(j, texto, pedido) {
    const S = series(j); if (!S.length) return []; const r = [], dichos = numeros(pedido).filter(x => /%/.test(x.unidad)).map(x => Math.abs(x.v)), pct = [];
    for (const s of S) { const tot = s.reduce((a, x) => a + x.valor, 0); for (const a of s) { pct.push(a.valor / tot * 100); for (const b of s) if (a !== b && a.valor) pct.push(Math.abs((b.valor - a.valor) / a.valor * 100), b.valor / a.valor * 100); } }
    for (const l of renglones(texto)) {
        for (const x of numeros(l)) if (/%/.test(x.unidad) && !dichos.includes(Math.abs(x.v)) && !pct.some(p => Math.abs(p - Math.abs(x.v)) <= 1)) { r.push(f(`El porcentaje «${x.texto} %» no sale de los números que hay. Vuelve a sacarlo o quita esa frase.`, 3, l)); break; }
        const q = ` ${nom(l)} `, alto = /\b(?:mejor|mayor|mas alt[oa]|maximo|lider|mas vend\w+)\b/.test(q), bajo = /\b(?:peor|menor|mas baj[oa]|minimo|mas flojo)\b/.test(q); if (alto === bajo) continue;
        for (const s of S) { const n = s.filter(x => nom(x.nombre).length > 1 && q.includes(` ${nom(x.nombre)} `)); if (n.length !== 1) continue; const v = s.map(x => x.valor), m = alto ? Math.max(...v) : Math.min(...v); if (n[0].valor !== m) { const w = s.find(x => x.valor === m); r.push(f(`${alto ? 'El más alto' : 'El más bajo'} es ${w.nombre}, con ${corta(m)}; no ${n[0].nombre}.`, 3, l)); break; } }
    } return r;
}

// ── Lo que es de la persona ──
const SUYO = /\b(?:hoja de vida|curricul\w*|cotizacion|presupuesto|invitacion|cuenta de cobro|mi|mis|nuestr[oa]s?|vendo|vendi|vendimos|arreglo|ofrezco|hago|alquilo|presto|cobro|trabaje|estudie)\b/, PERSONAL = ['carta', 'hoja_de_vida', 'cotizacion', 'acta'];
/** ¿Trata de la persona y sus cosas (lo sabe ella) o de algo que se puede consultar? */
function esSuyo(clase, j, pedido) {
    if (clase === 'excel' || PERSONAL.includes(j?.clase)) return true; if (clase === 'pagina' && (j?.bloques || []).every(b => ['evento', 'cuentas', 'marcar', 'nota'].includes(b?.tipo) || b?.tipo === 'texto') && (j?.bloques || []).some(b => ['evento', 'cuentas'].includes(b?.tipo))) return true;
    return SUYO.test(llano(pedido).replace(/\b(?:para|pa|a|de|con) (?:mi|mis) (?:hij|herman|sobrin|prim|ti|abuel|mama|papa|profe|jefe|soci|novi|espos|amig|clase|cole|tarea|expo|trabajo)\w*/g, ''));
}
/** Antes de escribir: ¿pide algo suyo (una carta, su hoja de vida, una cuenta) o algo que se consulta? */
const pideSuyo = (clase, pedido) => clase === 'excel' || /\b(?:carta|acta|permiso|renuncia|hoja de vida|curriculum|cotiza\w*|presupuesto|cobro|factura|recibo|invitacion|invita|cumple\w*|lista del|lista de|mercado|contrato|rutina|receta|partido|grado de|mas iva)\b/.test(llano(pedido)) || esSuyo(clase, { clase: '', bloques: [{ tipo: 'texto' }, { tipo: 'x' }] }, pedido);
const PROMESAS = [[/garant[ií]a\w*|garantizad\w+/i, /garant/], [/(?:en )?menos de (?:una|\d+) (?:hora|minuto|d[ií]a)s?/i, /menos de/], [/24 ?horas|24\/7|todos los d[ií]as/i, /24|todos los dias/], [/env[ií]o gratis|domicilio gratis|sin costo|gratis/i, /gratis|sin costo/], [/certificad[oa]s?/i, /certific/], [/precios? (?:justos?|transparentes?|bajos?|econ[oó]micos?)/i, /preci|econom|barat/], [/repuestos? originales?/i, /original/], [/clientes satisfechos|miles de clientes/i, /clientes/], [/licenciad[oa]s?|titulad[oa]s?/i, /licencia|titul/], [/entrega (?:inmediata|el mismo d[ií]a)/i, /entrega|mismo dia/]];
function promesas(texto, pedido) { const p = llano(pedido), r = []; for (const l of renglones(texto)) for (const [ve, dijo] of PROMESAS) { const m = ve.exec(l); if (m && !dijo.test(p)) { r.push(f(`La persona no dijo «${m[0]}». Quítalo: no le inventes promesas a su negocio.`, 2, l)); break; } } return r; }

/** En una hoja de vida, lo que la persona no dijo que hacía o sabía queda para confirmar, nunca como cierto. */
function confirma(j, pedido) {
    if (j?.clase !== 'hoja_de_vida' && !(j && !j.clase && /hoja de vida|curricul/.test(llano(pedido))) || !Array.isArray(j.bloques)) return j; const P4 = new Set([...claves(pedido)].map(w => w.slice(0, 4))), OK = claves('bachiller mesero vendedor restaurante tienda experiencia laboral trabajo cargo empresa busco deseo aplicar años meses formacion academica estudios idioma aprovechando clientes servicio pedidos ventas cobro'); let hubo = false;
    const ve = t => { const s = String(t || ''); if (s.length < 5 || /\[\[|\(por confirmar\)/.test(s)) return s; const c = [...claves(s)], nuevas = c.filter(w => !P4.has(w.slice(0, 4)) && !OK.has(w)); if (!c.length || nuevas.length < Math.max(1, c.length * .4)) return s; hubo = true; const q = s.replace(/[.\s]+$/, ''); return j.clase ? `[[confirma: ${q}]]` : `${q} (por confirmar).`; };
    const bloques = j.bloques.map(b => b?.tipo === 'texto' && !/formaci|estudi|educa/.test(llano(b.titulo)) ? { ...b, parrafos: (b.parrafos || []).filter(x => String(x).trim()).map(ve) } : b?.tipo === 'lista' || Array.isArray(b?.puntos) ? { ...b, puntos: (b.puntos || []).map(x => typeof x === 'string' ? ve(x) : x) } : b);
    return { ...j, ...('lugar_y_fecha' in j ? { lugar_y_fecha: null } : {}), bloques, faltan: hubo ? [...new Set([...(j.faltan || []).filter(x => !/^foto/i.test(x)).slice(0, 5)])] : j.faltan };
}

// ── Quitar lo que quedó sin sustento ──
const junta = s => llano(s).replace(/\[\[|\]\]/g, '').replace(/[^a-z0-9ñ%]+/g, ' ').trim();
/** Saca del JSON las frases, puntos, fechas o filas donde sale cada texto. Una frase dentro de un párrafo se va sola; un renglón, entero. */
function podar(j, frases) {
    const F = frases.map(x => ({ n: numeros(adorno(x.frase)).filter(y => !x.cifra || x.cifra.startsWith(y.texto.trim())).map(y => y.v), t: junta(adorno(x.frase)) })).filter(x => x.t); let quite = 0;
    const toca = s => { const q = junta(s); return q.length > 3 && F.some(x => (x.t === q || x.t.includes(q) && q.length > 14 || q.includes(x.t)) && (!x.n.length || numeros(s).some(y => x.n.includes(y.v)))); };
    const frasesDe = s => { if (!toca(s)) return s; const p = s.split(/(?<=[.!?])\s+/), k = p.filter(q => !(F.some(x => x.n.length ? numeros(q).some(y => x.n.includes(y.v)) : junta(q).includes(x.t) || x.t.includes(junta(q))))); if (k.length === p.length) return s; quite++;
        // «Esto garantiza…» se queda sin su «esto» si la frase de antes se fue
        const cojas = k.filter(q => !(/^(?:Esto|Eso|Por (?:eso|ello|esto)|As[ií]|Gracias a (?:esto|ello|eso)),? /.test(q) && !k.includes(p[p.indexOf(q) - 1]))); if (cojas[0] && cojas[0] !== p[0]) cojas[0] = cojas[0].replace(/^(?:Adem[aá]s|Tambi[eé]n|Sin embargo|Luego|Despu[eé]s),? (.)/, (_, x) => x.toUpperCase()); return cojas.join(' '); };
    const texto = o => typeof o === 'string' ? o : Array.isArray(o) ? o.map(texto).join('. ') : o && typeof o === 'object' ? Object.entries(o).filter(([k]) => !['tipo', 'porque'].includes(k)).map(([, v]) => texto(v)).filter(Boolean).join(': ') : o == null ? '' : String(o);
    const fila = o => { const t = junta(texto(o)); return F.some(x => x.n.length && x.n.some(v => numeros(texto(o)).some(y => y.v === v)) && (x.t.split(' ').filter(w => w.length > 3 && t.includes(w)).length >= 1)); };
    const ve = (v, k) => {
        if (Array.isArray(v)) { if (['momentos', 'filas', 'barras', 'cifras', 'puntos', 'etapas', 'datos', 'pasos'].includes(k)) { const q = v.filter(x => typeof x === 'string' ? !toca(x) : !fila(x)); quite += v.length - q.length; return q; } return v.map(x => ve(x, k)).filter(x => x !== ''); }
        if (v && typeof v === 'object') { if (v.lamina) { const l = v.lamina; if (l.tipo === 'cifra' && fila({ v: l.valor, e: l.explica })) { quite++; return ''; } return { ...v, lamina: ve(l, ''), para_decir: frasesDe(String(v.para_decir ?? '')) }; } return Object.fromEntries(Object.entries(v).map(([q, x]) => [q, ve(x, q)])); }
        return typeof v === 'string' && !['tipo', 'color', 'clase', 'titulo', 'cuando', 'nombre', 'formula'].includes(k) ? frasesDe(v) : v;
    };
    let r = ve(j, ''); const vacio = b => ['momentos', 'filas', 'barras', 'cifras', 'puntos', 'etapas', 'pasos', 'parrafos'].some(k => Array.isArray(b?.[k]) && !b[k].length);
    if (r.bloques) r = { ...r, bloques: r.bloques.filter(b => !vacio(b)) }; if (r.laminas) r = { ...r, laminas: r.laminas.filter(l => l && !vacio(l.lamina)) };
    return { json: r, quite };
}
module.exports = { enDuda, llenar, sinRespaldo, ponFecha, deQue, pideSuyo, confirma, choques, arreglar, totalDicho, adorno, dichos, hoy, larga, completa, resueltas, diasMal, fechaDeCarta, numeros, sinSustento, fechasSinFuente, claves, frasesDe, renglones, series, cuentas, esSuyo, promesas, podar, llano };
