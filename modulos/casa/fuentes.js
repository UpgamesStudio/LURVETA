/**
 * casa/fuentes.js — De dónde salió cada cosa que entrega un encargo.
 *
 * El modelo propone y aquí se comprueba, sin preguntarle: un precio solo vale si está escrito en la página abierta, al lado de lo que
 * nombra; un enlace, si esa página se leyó; y sin ninguna página leída no hay entrega. Son funciones puras: ni base ni red.
 */
'use strict';
const plano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── ¿Este encargo necesita leer? ── Por defecto sí. No, si es escribir o armar algo con lo que la persona ya dio.
const CREAR = /^(?:(?:oye|hola|nexa|por favor|quiero que|necesito que|me)\s+)*(?:me\s+)?(?:escrib|redact|traduc|corrig|corrij|reescrib|invent|dibuj|cre[ae]|haz|hagas|dise[nñ]|arm[ae]|prepar|organi[zc]|orden[ae]|calcul|reparte)\w*/;
const CONSULTA = /\b(?:preci\w*|cuest\w+|cuant[oa]s? (?:vale|cuesta)|barat\w+|economic\w+|compar\w+|busc\w+|busq\w+|averig\w+|investig\w+|encuentr\w+|consult\w+|cotiz\w+|ofertas?|descuentos?|tiendas?|venden?|noticias?|actual\w*|hoy|ultim[oa]s|mejor(?:es)?|recomiend\w+|recomend\w+|hotel\w*|vuelos?|tiquetes?|horarios?|donde|direccion(?:es)?|telefonos?|internet|resumen|resum\w+|informe|historia de|biografia|datos|reales|quien(?:es)?|https?|www)\b/;
const PROPIO = /\b(?:este texto|lo siguiente|lo que (?:te )?(?:escribi|pegue|dije))\b|:\s*\S.{80,}/;
const necesita = orden => { const o = plano(orden).trim(); return PROPIO.test(o) && CREAR.test(o) ? false : !CREAR.test(o) || CONSULTA.test(o); };
/** ¿Pide precios? Entonces no se entrega sin al menos uno leído. */
const PRECIO = /\b(?:preci\w*|cuest\w+|vale[n]?|barat\w+|economic\w+|cotiz\w+|ofertas?|descuentos?|presupuesto|compr\w+)\b|(?:menos|mas|hasta|maximo|entre|por|de)\s+(?:de\s+)?(?:\$|\d|un |dos |tres |cuatro |cinco )[^.]{0,20}(?:mil|millon|pesos|dolares|usd|cop)|\$\s*\d/;
const dePrecios = orden => PRECIO.test(plano(orden));
const NUMEROS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
/** Cuántas cosas pidió: «tres portátiles» → 3. 0 si no lo dijo. */
function cuantos(orden) {
    const m = /(?:^|\s)(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|[2-9]|10)\s+(?!mil|millon|peso|dolar|dia|hora|minuto|mes|ano|semana|persona|noche|gb|tb|gigas?|teras?|pulgada|nucleo|kilo|metro|litro|por\b|o\b|de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|sept|oct|nov|dic))[a-z]{3,}/.exec(plano(orden).replace(/^/, ' '));
    return m ? NUMEROS[m[1]] || Number(m[1]) : 0;
}

// ── Montos ──
const MONEDA = '(?:us\\$|cop\\$?|usd|eur|\\$|€|£)';
const MONTO = new RegExp(`(${MONEDA}\\s*)?(?<![\\w.,])(\\d{1,3}(?:[.,'\u00a0\u202f]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d+)?|(?:un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)(?=\\s+(?:mil\\b|millon)))(?![\\d])(\\s*(?:millones|millon|mill\\b|mil\\b|k\\b|m\\b(?!\\s*²)))?( y medio)?(\\s*(?:de\\s+)?(?:pesos|dolares|euros|cop\\b|usd\\b|€))?`, 'g');
function valor(n) {
    if (NUMEROS[n]) return NUMEROS[n];
    if (/^\d{1,3}(?:[.,'\u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(n)) { const c = /[.,](\d{1,2})$/.exec(n); return Number((c ? n.slice(0, -c[0].length) : n).replace(/\D/g, '') + (c ? '.' + c[1] : '')); }
    return Number(n.replace(',', '.'));
}
/** Todos los números de un texto, con lo que valen. `plata`: tiene pinta de precio. `margen`: cuánto se puede redondear al decirlo. */
function montos(texto) {
    const t = plano(texto), l = [];
    for (const m of t.matchAll(MONTO)) {
        const [todo, antes, n, por = '', medio, despues] = m, x = por.trim(), k = /^(?:millon|mill|m$)/.test(x) ? 1e6 : x ? 1e3 : 1, base = valor(n), dec = /^\d+[.,](\d+)$/.exec(n);
        if (!Number.isFinite(base)) continue; const v = base * k + (medio ? k / 2 : 0), junto = /^\d{1,3}(?:[.,'\u00a0\u202f]\d{3})+/.test(n);
        l.push({ v, i: m.index, crudo: String(texto).slice(m.index, m.index + todo.length).trim(), plata: !!(antes || despues || (x && !/^[km]$/.test(x)) || junto || (k === 1 && /^\d{5,9}$/.test(n))), margen: k === 1 ? .99 : medio ? k / 20 : k === 1e6 && !dec ? v * .1 : k / 2 / 10 ** (junto ? 0 : dec?.[1].length || 0) });
    }
    return l;
}
const cifras = texto => montos(texto).map(x => x.v);
const cerca = (x, valores) => valores.some(v => Math.abs(v - x.v) <= x.margen);
/** Una cuenta con dos precios leídos también vale: la diferencia, la suma o comprar varios. */
const cuenta = (x, valores) => { const l = [...new Set(valores)].filter(v => v >= 1000).slice(-40); return l.some((a, i) => [2, 3, 4, 5, 6, 10, 12].some(k => Math.abs(a * k - x.v) <= x.margen) || l.some((b, j) => j > i && (Math.abs(Math.abs(a - b) - x.v) <= x.margen || Math.abs(a + b - x.v) <= x.margen))); };

// ── Enlaces ──
const llano = u => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search; } catch (_) { return ''; } };
const sitio = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
const enlaces = texto => [...String(texto ?? '').matchAll(/(?:https?:\/\/|www\.)[^\s<>"'«»)\]]+/gi)].map(m => m[0].replace(/[.,;:!?]+$/, ''));

/** Lo que dice ese texto y no salió de ninguna parte. `sabe`: { valores, urls }. → lista de trozos, vacía si todo está bien. */
function sinFuente(texto, { valores = [], urls = [] } = {}) {
    const leidas = new Set(urls.map(llano)), t = String(texto ?? ''), malos = enlaces(t).filter(u => !leidas.has(llano(u)));
    for (const m of montos(t.replace(/(?:https?:\/\/|www\.)[^\s<>"'«»)\]]+/gi, ' '))) if (m.plata && m.v >= 1 && !cerca(m, valores) && !cuenta(m, valores)) malos.push(m.crudo);
    return [...new Set(malos)];
}
const frases = r => String(r ?? '').split(/(?<=[.!?…;])\s+/);
/** Frases que le ponen a un producto el precio de otro. `datos`: los comprobados. */
function cruzadas(texto, datos = []) {
    if (datos.length < 2) return []; const nombra = (f, d) => { const l = claves(d.que); return hay(f, l) >= Math.max(1, Math.ceil(l.length * .6)); };
    return String(texto ?? '').split(/\n+/).flatMap(frases).filter(f => { const m = montos(f).filter(x => x.plata); if (m.length !== 1) return false; const suyos = datos.filter(d => Math.abs(d.v - m[0].v) <= m[0].margen); return suyos.length > 0 && !suyos.some(d => nombra(f, d)) && datos.some(d => !suyos.includes(d) && nombra(f, d)); });
}
/** El mismo texto sin las frases que traen algo sin fuente. */
function limpia(texto, sabe) { const x = new Set(cruzadas(texto, sabe.datos)); return String(texto ?? '').split(/\n+/).map(r => frases(r).filter(f => !x.has(f) && !sinFuente(f, sabe).length).join(' ')).filter(r => r.trim()).join('\n').trim(); }

// ── Un dato: esto cuesta tanto, y lo dice esta página ──
const COMUNES = new Set('de del la las el los un una con para por sin en y o a al the and with for color nuevo nueva'.split(' '));
const claves = s => [...new Set(plano(s).split(/[^a-z0-9]+/).filter(w => w.length > 1 && !COMUNES.has(w)))];
const hay = (texto, l) => { const t = ' ' + plano(texto).replace(/[^a-z0-9]+/g, ' ') + ' '; return l.filter(w => t.includes(` ${w} `) || (w.length > 4 && t.includes(w))).length; };
/** ¿Esa página dice que eso cuesta eso? → null si sí, o por qué no. */
function comprueba({ que, precio }, v) {
    const p = montos(precio).filter(x => x.v > 0).sort((a, b) => b.plata - a.plata)[0]; if (!p) return 'falta el precio, tal como está en la página';
    const t = v.texto || '', l = claves(que), basta = Math.max(1, Math.ceil(l.length * .6)); if (!l.length) return 'falta el nombre';
    const donde = montos(t).filter(x => Math.abs(x.v - p.v) < 1); if (!donde.length) return `«${p.crudo}» no está escrito en la página abierta`;
    const suelto = donde.filter(x => !/(?:cuotas?(?: \w+){0,2}|ahorra\w*|mensual\w*)[\s:$]*(?:de|desde)?[\s:$]*$/.test(plano(t.slice(Math.max(0, x.i - 28), x.i)))); if (!suelto.length) return `«${p.crudo}» es una cuota o un descuento, no el precio`;
    // Si la tienda declara la ficha de ese producto, manda su precio: los demás son de otros productos o de cuotas
    const ficha = t.split('\n').filter(r => r.startsWith('Ficha: ')).map(r => { const i = r.lastIndexOf(' · '); return { n: r.slice(7, i), p: cifras(r.slice(i + 3)).filter(x => x > 0) }; }).find(f => f.p.length && hay(f.n, l) >= basta);
    if (ficha && ficha.p.some(x => Math.abs(x - p.v) < 1)) return null;
    // El nombre tiene que estar al lado de ese precio; o, si no hay ficha, ser el título y el precio estar arriba
    if (suelto.some(x => hay(t.slice(Math.max(0, x.i - 450), x.i + 300), l) >= basta) || (!ficha && suelto.some(x => x.i < 2500) && hay(v.titulo, l) >= basta)) return null;
    return `en la página abierta, «${p.crudo}» no está junto a «${String(que).slice(0, 60)}»`;
}

// ── Páginas que no dejaron leer ──
const PUERTA = /\b(?:access denied|acceso denegado|forbidden|are you a (?:human|robot)|no eres un robot|no soy un robot|eres (?:humano|un robot)|verify you are (?:a )?human|verifica(?:ndo)? que eres|captcha|unusual traffic|trafico inusual|checking your browser|just a moment|enable javascript and cookies|request (?:was )?blocked|pardon our interruption|error 40[13]|too many requests)\b/;
/** Una página corta que solo pide comprobar algo no es una página leída. */
const bloqueada = v => (v.texto || '').length < 1500 && PUERTA.test(plano(`${v.titulo} ${v.texto}`));
const leida = v => !!v && !!v.url && !v.error && (v.texto || '').length >= 40;

module.exports = { cruzadas, necesita, dePrecios, cuantos, montos, cifras, sinFuente, limpia, comprueba, bloqueada, leida, enlaces, sitio, plano };
