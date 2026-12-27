/**
 * casa/fuentes.js — De dónde salió cada cosa que entrega un encargo.
 *
 * El modelo propone y aquí se comprueba, sin preguntarle: un precio solo vale si está escrito en la página abierta, junto a lo que
 * nombra; un enlace, si esa página se leyó o lo dio la persona. Lo que se entrega se comprueba siempre, sea cual sea el encargo.
 * Son funciones puras: ni base ni red.
 */
'use strict';
const plano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── Montos ──
const PALABRAS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
for (const [k, v] of Object.entries(PALABRAS)) if (/cientos$|^quinientos$/.test(k)) PALABRAS[k.replace(/os$/, 'as')] = v;
const POR = { mil: 1e3, k: 1e3, luca: 1e3, lucas: 1e3, millon: 1e6, millones: 1e6, mill: 1e6, m: 1e6, palo: 1e6, palos: 1e6 };
const MONEDA = '(?:us\\$|cop\\$?|usd|eur|\\$|€|£)', DINERO = /^\s*(?:de\s+)?(?:pesos?|dolares|dolar|euros?|cop|usd|eur|€)(?![a-z])/, SEP = "[.,'\u00a0\u202f]";
const MONTO = new RegExp(`(${MONEDA}\\s*)?(?<![\\w.,])(\\d{1,3}(?:${SEP}\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d+)?)(?!\\d)(?:\\s*(${Object.keys(POR).sort((a, b) => b.length - a.length).join('|')})(?![a-z²]))?`, 'g'), JUNTO = new RegExp(`^\\d{1,3}(?:${SEP}\\d{3})+(?:[.,]\\d{1,2})?$`);
const valor = n => { if (!JUNTO.test(n)) return Number(n.replace(',', '.')); const c = /[.,](\d{1,2})$/.exec(n); return Number((c ? n.slice(0, -c[0].length) : n).replace(/\D/g, '') + (c ? '.' + c[1] : '')); };
// «cuesta», «vale», «por», «a»…: lo que sigue es plata aunque no diga pesos. Después de la cifra: si sigue un sustantivo, no lo es («mil estrellas»)
const COBRA = /(?:cuest\w*|cost\w*|val[ei]\w*|valor|precio\w*|sal[ei]\w*|queda\w*|pag\w*|cobr\w*|vend\w*|total|oferta|consig\w*|rebajad\w*)\W+(?:\w+\W+){0,4}$/, SIGUE = /^\s*(?:$|[.,;:!?)\]»"\n·|/-]|(?:en|y|o|con|por|para|el|la|los|las|barras|barat[oa]s?|mas|menos|cada|que|pero|si|al|a|hasta|aprox\w*|mensual\w*|colombian\w*|de contado|contra|incluid\w*|ya|hoy|segun|como|cuando|es|esta)\b)/;
// «7.181.469 habitantes», «1.234 reseñas», «te quiero un millón»
const CUENTA = /^\s*(?:de\s+)?(?:habitantes|personas|seguidores|estudiantes|espectadores|kilometros|km|metros|m2|hectareas|anos|votos|casos|palabras|pasos|calorias|resenas|opiniones|calificaciones|valoraciones|visitas|descargas)\b/, CARINO = /(?:quier\w*|amo|adoro|extran\w+|gracias)\W+$/;
const esPlata = (t, i, fin, v, letras) => !CUENTA.test(t.slice(fin, fin + 20)) && !CARINO.test(t.slice(Math.max(0, i - 14), i)) && (DINERO.test(t.slice(fin, fin + 16)) || COBRA.test(t.slice(Math.max(0, i - 45), i)) && !/^\s*(?:gb|tb|hz|mah)\b/.test(t.slice(fin, fin + 6)) || SIGUE.test(t.slice(fin, fin + 14)) && !(letras && v >= 1900 && v <= 2100));
/** Las cifras escritas en letras: «ochocientos mil», «un millón novecientos mil», «millón y medio». */
function enLetras(t) {
    const w = [...t.matchAll(/[a-z]+|\d[\d.,]*/g)], l = []; let i = 0;
    while (i < w.length) {
        let total = 0, cur = 0, ultimo = 1, j = i, fin = 0, grande = false; const pega = k => k === i || /^\s+$/.test(t.slice(w[k - 1].index + w[k - 1][0].length, w[k].index));
        for (; j < w.length && pega(j); j++) {
            const x = w[j][0], y = w[j + 1]?.[0], junta = j > i && x === 'y' && j + 1 < w.length && pega(j + 1);
            if (junta && /^medi[oa]$/.test(y) && grande) { total += ultimo / 2; j++; } else if (junta && y in PALABRAS && cur >= 20) continue;
            else if (x in PALABRAS) cur += PALABRAS[x]; else if (/^medio$/.test(x) && /^millon$/.test(y || '')) cur = .5;
            else if (/^(?:mil|lucas?)$/.test(x) && (cur || x === 'mil')) { total += (cur || 1) * 1e3; cur = 0; ultimo = 1e3; grande = true; } else if (/^(?:millon(?:es)?|palos?)$/.test(x) && (cur || total || x === 'millon')) { total = (total + cur || 1) * 1e6; cur = 0; ultimo = 1e6; grande = true; } else break;
            fin = w[j].index + w[j][0].length;
        }
        const v = total + cur; if (v && fin) { const i0 = w[i].index; if (grande || DINERO.test(t.slice(fin, fin + 16))) l.push({ v, i: i0, fin, grande, margen: v % 1e6 === 0 ? v * .1 : Math.max(.99, v * .01) }); i = Math.max(j, i + 1); } else i++;
    }
    return l;
}
/** Todos los números de un texto, con lo que valen. `plata`: tiene pinta de precio. `margen`: cuánto se puede redondear al decirlo. */
function montos(texto) {
    const crudo = String(texto ?? ''), llano = plano(crudo), t = (llano.length === crudo.length ? llano : plano(crudo.normalize('NFC'))).replace(/(\d{1,3})((?: \d{3}){2,}|(?: \d{3})(?=\s*(?:pesos|cop|usd|dolares)))(?!\d)/g, x => x.replace(/ /g, '.')).replace(/([$€£]\s?\d{1,3})((?: \d{3})+)(?!\d)/g, x => x.replace(/(\d) (?=\d)/g, '$1.')), l = [];
    for (const m of t.matchAll(MONTO)) {
        const [todo, antes, n, por] = m, k = POR[por] || 1, base = valor(n), dec = /^\d+[.,](\d+)$/.exec(n), junto = JUNTO.test(n); if (!Number.isFinite(base)) continue;
        let fin = m.index + todo.length, v = base * k; const medio = k > 1 && /^\s+y medi[oa]\b/.exec(t.slice(fin, fin + 9)); if (medio) { v += k / 2; fin += medio[0].length; }
        const corto = /^[km]$/.test(por || ''), plata = !!antes || DINERO.test(t.slice(fin, fin + 16)) || (k === 1 ? (junto || /^\d{5,9}$/.test(n)) && !CUENTA.test(t.slice(fin, fin + 20)) || v >= 100 && COBRA.test(t.slice(Math.max(0, m.index - 45), m.index)) && SIGUE.test(t.slice(fin, fin + 14)) : (!corto || COBRA.test(t.slice(Math.max(0, m.index - 45), m.index))) && esPlata(t, m.index, fin, v, false));
        l.push({ v, i: m.index, fin, k, plata, margen: k === 1 ? .99 : medio ? k / 20 : k === 1e6 && !dec ? v * .1 : Math.max(v * .01, k / 2 / 10 ** (junto ? 0 : dec?.[1].length || 0)) });
    }
    for (const x of enLetras(t)) { if (l.some(y => x.i < y.fin && y.i < x.fin)) continue; const p = l.find(y => y.k === 1e6 && /^\s+$/.test(t.slice(y.fin, x.i))); if (p && x.v < 1e6) { p.v += x.v; p.fin = x.fin; p.margen = Math.max(.99, p.v * .01); p.plata ||= esPlata(t, p.i, p.fin, p.v, true); } else l.push({ ...x, k: 1, plata: DINERO.test(t.slice(x.fin, x.fin + 16)) || x.v >= 1000 && !(x.v === 1000 && !COBRA.test(t.slice(Math.max(0, x.i - 45), x.i))) && esPlata(t, x.i, x.fin, x.v, true) }); }
    l.sort((a, b) => a.i - b.i); for (let i = l.length - 1; i > 0; i--) { const a = l[i - 1], b = l[i]; if (a.k === 1e6 && b.k === 1e3 && b.v < 1e6 && /^\s+$/.test(t.slice(a.fin, b.i))) { l.splice(i - 1, 2, { ...a, v: a.v + b.v, fin: b.fin, plata: a.plata || b.plata, margen: (a.v + b.v) * .01 }); } }
    return l.map(({ v, i, fin, plata, margen }) => ({ v, i, fin, plata, margen, crudo: crudo.slice(i, fin).trim() }));
}
const cifras = texto => montos(texto).map(x => x.v);
const cerca = (x, valores) => valores.some(v => Math.abs(v - x.v) <= x.margen);
/** Una cuenta con dos precios leídos también vale: la diferencia, la suma o comprar varios. */
const cuenta = (x, valores) => { const l = [...new Set(valores)].filter(v => v >= 1000).slice(-40); return l.some((a, i) => [2, 3, 4, 5, 6, 10, 12].some(k => Math.abs(a * k - x.v) <= x.margen) || l.some((b, j) => j > i && (Math.abs(Math.abs(a - b) - x.v) <= x.margen || Math.abs(a + b - x.v) <= x.margen))); };

// ── ¿Este encargo necesita leer? ── Por defecto sí. No, si es escribir algo o dar ideas. De esto depende cómo trabaja, nunca si se comprueba
const CORTES = '(?:(?:oye|hola|nexa|por favor|porfa|quiero que|necesito que|puedes|podrias|me|te encargo|ayudame a|ayudame con)[\\s,]+)*';
const PREGUNTA = new RegExp(`^${CORTES}(?:busc|averig|investig|encuentr|compar|cotiz|consult|revis|mira|cual|cuant|donde|quien|cuando)\\w*|\\by (?:busca|averigua|investiga|compara|cotiza)\\w*|\\ben internet\\b|\\b(?:datos|precios|cifras|noticias) (?:reales|actuales|de hoy)\\b|\\b(?:los|con|sus) precios de\\b`);
const ESCRITO = /\b(?:cuentos?|cuentico|fabula|poemas?|poesias?|versos?|rimas?|acrostico|cartas?|cartica|cancion(?:es)?|coplas?|rap|una historia|historias? (?:corta|de amor|de terror|para dormir)|novela|guion|chistes?|adivinanzas?|trabalenguas|discurso|brindis|dedicatoria|felicitacion|saludos?|invitacion|oracion|correo|mensajes?|frases?|eslogan|slogan|lema|sermon|monologo|despedida|disculpa)\b/;
const IDEAS = /\b(?:ideas?|nombres? (?:para|de|bonitos?|originales?)|apodos?|titulos? para|temas? para|lluvia de ideas)\b/;
const CREAR = new RegExp(`^${CORTES}(?:escrib|redact|traduc|corrig|corrij|reescrib|invent|dibuj|cre[ae]|haz|hacer|hagas|dise[nñ]|arm[ae]|prepar|organi[zc]|orden[ae]|calcul|repart|divid|distribu|componm?|cuent[ae]|resuelv|resum)\\w*`);
const CONSULTA = /\b(?:preci\w*|cuest\w+|cuant[oa]s? (?:vale|cuesta)|barat\w+|economic\w+|compar\w+|busc\w+|busq\w+|averig\w+|investig\w+|encuentr\w+|consult\w+|cotiz\w+|ofertas?|descuentos?|tiendas?|venden?|noticias?|actual\w*|hoy|ultim[oa]s|mejor(?:es)?|recomiend\w+|recomend\w+|hotel\w*|vuelos?|tiquetes?|viajes?|horarios?|donde|direccion(?:es)?|telefonos?|internet|resumen|resum\w+|informe|guia|ranking|catalogo|top|comparativ\w+|historia de|biografia|datos|reales|quien(?:es)?|https?|www|portatil(?:es)?|computador(?:es|a|as)?|pc|celular(?:es)?|tablets?|televisor(?:es)?|audifonos|consolas?|carros?|motos?|bicicletas?|neveras?|lavadoras?|tenis|relojes|camaras?|libros|peliculas|series|videojuegos|juegos|restaurantes?|cursos?|becas?|empleos?|apartamentos?|en arriendo|marcas?|modelos)\b/;
const PROPIO = /\b(?:este texto|lo siguiente|lo que (?:te )?(?:escribi|pegue|dije))\b|:\s*\S.{80,}/;
/** ¿Pide precios? Entonces no se entrega sin al menos uno leído. */
const PRECIO = /\b(?:preci\w*|cuest\w+|vale[n]?|barat\w+|economic\w+|cotiz\w+|ofertas?|descuentos?|presupuesto|compr\w+)\b/;
const REPARTE = /\b(?:repart\w+|divid\w+|distribu\w+|calcul\w+|porcentaje|cuanto (?:es|da|queda)|ahorr\w+)\b/;
const dePrecios = orden => { const o = plano(orden); return PRECIO.test(o) || montos(o).some(x => x.plata); };
function necesita(orden) {
    const o = plano(orden).trim(); if (PREGUNTA.test(o) || /\b(?:barat\w+|economic\w+|cotiz\w+)\b/.test(o)) return true; if (ESCRITO.test(o) || (PROPIO.test(o) && CREAR.test(o))) return false;
    if (IDEAS.test(o)) return dePrecios(o); if (REPARTE.test(o) && !PRECIO.test(o) && !CONSULTA.test(o)) return false;
    return !CREAR.test(o) || CONSULTA.test(o.replace(/\bhorarios? (?:de (?:estudio|trabajo|clases)|para)\b/g, '')) || dePrecios(o);
}
/** Cuántas cosas pidió: «tres portátiles» → 3. 0 si no lo dijo. */
function cuantos(orden) {
    const m = /(?:^|\s)(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|[2-9]|10)\s+(?!mil|millon|peso|dolar|dia|hora|minuto|mes|ano|semana|persona|noche|gb|tb|gigas?|teras?|pulgada|nucleo|kilo|metro|litro|por\b|o\b|de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|sept|oct|nov|dic))[a-z]{3,}/.exec(' ' + plano(orden));
    return m ? PALABRAS[m[1]] || Number(m[1]) : 0;
}

// ── Enlaces ── También sin https ni www: «alkosto.com/x», «alkosto punto com»
const llano = u => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return x.hostname.toLowerCase().replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search; } catch (_) { return ''; } };
const sitio = u => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase().replace(/^www\./, ''); } catch (_) { return ''; } };
const DOMINIO = '(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+', ENLACE = new RegExp(`(?:https?:\\/\\/|www\\.)[^\\s<>"'«»)\\]|]+|(?<![\\w@.-])${DOMINIO}(?:(?:com|net|org|co|edu|gov|gob|shop|store|io|tv|biz|mx|cl|ec|br)(?:\\.[a-z]{2})?(?![\\w-])(?:\\/[^\\s<>"'«»)\\]|]*)?|[a-z]{2,10}\\/[^\\s<>"'«»)\\]|]+)`, 'gi');
const enlaces = texto => [...String(texto ?? '').matchAll(ENLACE)].map(m => m[0].replace(/[.,;:!?]+$/, '')).filter(x => x.length > 4);
const hablados = texto => [...plano(texto).matchAll(/\b([a-z0-9-]{3,})(?: punto | \. ?)(com|co|net|org)(?: punto (co))?\b/g)].map(m => [m[1], m[2], m[3]].filter(Boolean).join('.'));
const EJEMPLO = /(?:^|\.)(?:ejemplo|example)\.(?:com|org|net)$/;

/**
 * Lo que dice ese texto y no salió de ninguna parte. `sabe`: { valores, urls, orden }. → lista de trozos, vacía si todo está bien.
 * Un sitio se puede nombrar si se leyó una página suya; con más que el sitio, tiene que ser esa página.
 */
function sinFuente(texto, { valores = [], urls = [], orden = '' } = {}) {
    const leidas = new Set(urls.map(llano)), sitios = new Set(urls.map(sitio)), t = String(texto ?? ''), malos = enlaces(t).filter(u => !leidas.has(llano(u)) && !EJEMPLO.test(sitio(u)) && !(llano(u) === sitio(u) && sitios.has(sitio(u))));
    malos.push(...hablados(t).filter(h => !sitios.has(h)));
    const m = montos(t.replace(ENLACE, x => ' '.repeat(x.length))).filter(x => x.plata && x.v >= 1), raros = m.filter(x => !cerca(x, valores) && !cuenta(x, valores));
    // Hacer una cuenta con las cifras que dio la persona no es inventar precios; con reparto, las partes tienen que cuadrar con lo que dio
    const o = plano(orden), dadas = cifras(orden).filter(v => v >= 1000), suma = raros.reduce((a, x) => a + x.v, 0), cuentas = REPARTE.test(o) && !necesita(orden) && dadas.length > 0;
    const vale = cuentas && (/\b(?:calcul\w*|porcentaje|interes(?:es)?|cuotas?)\b/.test(o) && cifras(orden).length > 1 || dadas.some(v => Math.abs(v - suma) <= v * .01)), parte = x => cuentas && dadas.some(v => Array.from({ length: 59 }, (_, k) => v / (k + 2)).some(y => Math.abs(y - x.v) <= Math.max(1, y * .01)));
    if (!vale) malos.push(...raros.filter(x => !parte(x)).map(x => x.crudo));
    return [...new Set(malos)];
}
const frases = r => String(r ?? '').split(/(?<=[.!?…;])\s+/);
/** Frases que le ponen a un producto el precio de otro. `datos`: los comprobados. */
function cruzadas(texto, datos = []) {
    if (datos.length < 2) return []; const nombra = (f, d) => { const l = claves(d.que); return hay(f, l) >= Math.max(1, Math.ceil(l.length * .6)); };
    return String(texto ?? '').split(/\n+/).flatMap(frases).filter(f => { const m = montos(f).filter(x => x.plata); if (m.length !== 1) return false; const suyos = datos.filter(d => Math.abs(d.v - m[0].v) <= m[0].margen); return suyos.length > 0 && !suyos.some(d => nombra(f, d)) && datos.some(d => !suyos.includes(d) && nombra(f, d)); });
}
/** El mismo texto sin las frases que traen algo sin fuente. Los renglones que están bien quedan como estaban. */
function limpia(texto, sabe) {
    const x = new Set(cruzadas(texto, sabe.datos)), mal = f => x.has(f) || sinFuente(f, sabe).length > 0;
    return String(texto ?? '').split('\n').map(r => { const l = frases(r); return l.some(mal) ? l.filter(f => !mal(f)).join(' ') || null : r; }).filter(r => r !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Para un archivo que no se puede partir en frases: cada cosa sin fuente queda tachada. */
const tacha = (texto, malos) => [...malos].sort((a, b) => b.length - a.length).reduce((t, x) => t.split(x).join(/^(?:https?:|www\.)|\.[a-z]{2,}/i.test(x) ? '#' : '[por confirmar]'), String(texto));

// ── Un dato: esto cuesta tanto, y lo dice esta página ──
const COMUNES = new Set('de del la las el los un una con para por sin en y o a al the and with for que es se su sus lo le mas color nuevo nueva'.split(' '));
const claves = s => [...new Set(plano(s).split(/[^a-z0-9]+/).filter(w => w.length > 1 && !COMUNES.has(w)))];
const hay = (texto, l) => { const t = ' ' + plano(texto).replace(/[^a-z0-9]+/g, ' ') + ' '; return l.filter(w => t.includes(` ${w} `) || (w.length > 4 && t.includes(w))).length; };
// Lo que va pegado a una cifra que no es el precio de hoy: el de antes, una cuota, el envío, lo que se ahorra
const NO_ES = [[/(?:cuotas?(?: \w+){0,2}|mensual\w*|mes(?:es)?)\W*(?:de|desde)?\W*$|\d\s*x\s*(?:de)?\W*$/, 'una cuota'], [/(?:antes|anterior|normal|regular|de lista|era|costaba|sin descuento)\W*(?:de|desde|a)?\W*$/, 'el precio de antes'], [/(?:envios?|domicilio|despacho|flete|instalacion|garantia extendida)(?: (?:a todo el pais|estandar|normal|express|nacional|gratis))?\W*(?:de|desde|por|x|a|en compras (?:superiores a|desde)|mayores a)?\W*$/, 'el envío, no el producto'], [/(?:ahorr\w+|descuento|dcto|bono|cupon|abono|cashback)\W*(?:de|hasta)?\W*$/, 'un descuento, no el precio']];
const DESPUES = [[/^\s*(?:\/\s*mes|al mes|mensual\w*|cada (?:cuota|mes)|x\s*\d|(?:en|por|x)\s*\d+\s*(?:cuotas|meses))/, 'una cuota'], [/^\s*(?:de|por|el|x)?\s*(?:envio|domicilio|despacho|flete)/, 'el envío, no el producto'], [/^\s*(?:de )?(?:descuento|ahorro|dcto|menos)\b/, 'un descuento, no el precio'], [/^\s*(?:antes|precio (?:normal|anterior|regular))\b/, 'el precio de antes']];
const queEs = (t, x) => { const a = plano(t.slice(Math.max(0, x.i - 48), x.i)), d = plano(t.slice(x.fin, x.fin + 24)); return (NO_ES.find(([r]) => r.test(a)) || (/[\n·|]/.test(t.slice(x.fin, x.fin + 1)) ? null : DESPUES.find(([r]) => r.test(d))))?.[1] || null; };
const RUIDO = /\b(?:hoy|ahora|precio|oferta|internet|tarjeta|agregar|anadir|carrito|envio|gratis|llega|manana|vendido|por|disponible|unidades|quedan|pocas|nuevo|exclusivo|desde|cop|antes|cuotas?|descuento|estrellas?|resenas?|calificacion|ver|producto|comprar|comparar|favoritos|patrocinado)\b|[^a-z0-9 ]/g;
/** ¿Esa página dice que eso cuesta eso? → null si sí, o por qué no. */
function comprueba({ que, precio }, v) {
    const p = montos(precio).filter(x => x.v > 0).sort((a, b) => b.plata - a.plata)[0]; if (!p) return 'falta el precio, tal como está en la página';
    const t = String(v.texto || '').normalize('NFC'), l = claves(que), basta = Math.max(1, Math.ceil(l.length * .6)), es = s => hay(s, l) >= basta; if (!l.length) return 'falta el nombre';
    const todos = montos(t), donde = todos.filter(x => Math.abs(x.v - p.v) < 1); if (!donde.length) return `«${p.crudo}» no está escrito en la página abierta`;
    const enFicha = [...t.matchAll(/^Ficha: .*$/gm)].map(m => [m.index, m.index + m[0].length]), suelta = x => !enFicha.some(([a, b]) => x.i >= a && x.i < b);
    // Si la tienda declara la ficha de ese producto, ese es su precio; uno mayor es el de antes o de otra cosa
    const ficha = t.split('\n').filter(r => r.startsWith('Ficha: ')).map(r => { const i = r.lastIndexOf(' · '); return { n: r.slice(7, i), p: cifras(r.slice(i + 3)).filter(x => x > 0) }; }).find(f => f.p.length && es(f.n));
    if (ficha && ficha.p.some(x => Math.abs(x - p.v) < 1)) return null;
    if (ficha && (p.v > Math.max(...ficha.p) || p.v < Math.min(...ficha.p) / 2)) return `la tienda dice que «${String(que).slice(0, 60)}» cuesta ${ficha.p[0]}`;
    const buenos = todos.filter(x => x.plata && suelta(x) && !queEs(t, x)), mios = donde.filter(x => suelta(x) && !queEs(t, x)); if (!mios.length) return `«${p.crudo}» es ${queEs(t, donde.find(suelta) || donde[0]) || 'de otro producto'}`;
    const mudo = z => plano(z).replace(RUIDO, ' ').replace(/ +/g, '').length < 6;
    /** De quién es ese precio: lo escrito entre el precio anterior y este. Si ahí no hay un nombre, se mira un poco más atrás. */
    const letrero = x => { let hasta = x.i; for (const y of [...buenos.filter(b => b.i < x.i).reverse(), { fin: 0 }]) { const s = t.slice(Math.max(y.fin, x.i - 450), hasta); if (!mudo(s) || y.fin === 0 || y.fin < x.i - 450) return s; hasta = y.i; } return ''; };
    const primero = buenos[0], despues = x => t.slice(x.fin, Math.min(x.fin + 200, buenos.find(b => b.i > x.i)?.i ?? x.fin + 200));
    if (mios.some(x => es(letrero(x)) || (x.i === primero?.i && (mudo(letrero(x)) && es(despues(x)) || (x.i < 2500 && es(v.titulo)))) || (!ficha && x.i < 2500 && es(v.titulo) && !buenos.some(b => b.i < x.i && es(letrero(b))) && x.i === primero?.i))) return null;
    return `en la página abierta, «${p.crudo}» no está junto a «${String(que).slice(0, 60)}»`;
}

// ── ¿Esto salió de aquí? ──
/** Si un texto comparte palabras propias con otro, sin contar las que ya puso la persona en su orden. */
const HUECAS = new Set('esto este esta estos estas eso ese esa como pero muy tiene tienen hay son ser esta estan fue era segun sobre entre desde hasta donde cuando porque tambien solo cada todo toda todos todas otro otra aqui ahi cual cuales quien puede pueden pagina paginas sitio informacion datos dato encontre lei leido leer hola'.split(' '));
const propias = s => claves(s).filter(w => !HUECAS.has(w)), dice = texto => [...new Set(propias(texto))].slice(0, 700).join(' ');
const sale = (texto, de, orden = '') => { const ya = new Set(claves(orden)), l = propias(texto).filter(w => !ya.has(w)); return l.length > 0 && hay(de, l) >= (l.length <= 3 ? 1 : 2); };
const NADA = /\bno (?:pude|logre|consegui|alcance a|fue posible) (?:\w+ ){0,2}?(?:encontrar(?:lo|la|los|las)?|escribir\w*|hacer\w*|terminar\w*|hallar|leer|abrir|confirmar|comprobar|ver|dar|conseguir|obtener|acceder|entrar)|\bno (?:encontre|halle|hay|aparece\w*|existe\w*|tengo|obtuve|vi|trae|dice) (?:\w+ ){0,3}?(?:nada|informacion|datos?|resultados?|paginas?|respuesta|ningun\w*)|\b(?:nada|ningun resultado) (?:sobre|de|que)\b|^\W*(?:nada|sin resultados|lo siento)\b|^\W*no (?:lo |se |me )?(?:logre|pude|pudo|fue posible)\W*$/;
/** Un precio anotado que en su página es el de antes, una cuota, el envío o un descuento, sin decirlo. → por qué, o null. */
function enganoso(texto, pagina) {
    const t = String(pagina || '').normalize('NFC'), todos = montos(t); for (const f of String(texto ?? '').split(/\n+/).flatMap(frases)) for (const x of montos(f).filter(y => y.plata)) {
        const l = todos.filter(y => Math.abs(y.v - x.v) < 1); if (!l.length || /\b(?:antes|anterior|normal|regular|envios?|domicilio|cuotas?|mensual\w*|mes|descuento|ahorr\w+|bono|abono)\b/.test(plano(f))) continue;
        const q = l.map(y => queEs(t, y)); if (q.every(Boolean)) return `«${x.crudo}» es ${q[0]}`;
    } return null;
}
/** «No encontré nada sobre eso» no es un resultado, por más páginas que se hayan abierto. */
const vacio = texto => { const l = String(texto ?? '').split(/\n+|,?\s+(?=pero\s)/).flatMap(frases).map(f => f.replace(/^pero\s+/, '')), r = l.filter(f => !NADA.test(plano(f)) && !/^\W*(?:intenta|prueba|puedes|te recomiendo|te sugiero|si quieres|dime|consulta|visita|lamento|disculpa)/.test(plano(f))); return r.length < l.length && r.join(' ').trim().length < 25 || !l.join('').trim(); };
/** «Aquí está tu cuento», sin el cuento. */
const promete = texto => /^\W*(?:aqui (?:esta|estan|tienes|te dejo|va)|te deje|ya (?:esta|quedo) list[oa])\b/.test(plano(texto)) && String(texto).trim().length < 90;

// ── Páginas que no dejaron leer ──
const PUERTA = /\b(?:access denied|acceso denegado|forbidden|are you a (?:human|robot)|no eres un robot|no soy un robot|eres (?:humano|un robot)|verify you are (?:a )?human|verifica(?:ndo)? que eres|captcha|unusual traffic|trafico inusual|checking your browser|just a moment|enable javascript and cookies|request (?:was )?blocked|pardon our interruption|error 40[13]|too many requests)\b/;
/** Una página corta que solo pide comprobar algo no es una página leída. */
const bloqueada = v => (v.texto || '').length < 1500 && PUERTA.test(plano(`${v.titulo} ${v.texto}`));
const leida = v => !!v && !!v.url && !v.error && (v.texto || '').length >= 40;

module.exports = { cruzadas, necesita, dePrecios, cuantos, montos, cifras, sinFuente, limpia, tacha, comprueba, enganoso, sale, dice, vacio, promete, bloqueada, leida, enlaces, sitio, plano };
