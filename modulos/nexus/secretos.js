/**
 * nexus/secretos.js — Lo que alguien dicta o escribe sin querer y no debe quedar guardado: claves, PIN, códigos y números
 * de tarjeta. Se usa antes de guardar un turno en el historial de Nexa y antes de mandarle al modelo
 * lo que había en la pantalla. No decide nada más: solo tapa.
 */
'use strict';
const TAPADO = '[clave no guardada]', TARJETA = '[número de tarjeta no guardado]';

/** Luhn: así un teléfono o un número de guía de 16 cifras no se confunde con una tarjeta. */
function esTarjeta(n) {
    if (!/^\d{13,19}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
    let s = 0;
    for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; }
    return s % 10 === 0;
}

// Las mismas reglas de la app (Limites.java), para que lo que tapa una lo tape la otra
const NOMBRE = String.raw`(?:contrase(?:ñ|n)as?|claves?|pin|cvv|cvc|password|token|otp|c[oó]digo\s+(?:de\s+)?(?:verificaci[oó]n|seguridad|acceso|whatsapp|banco|sms))`;
const CODIGO = String.raw`(?:c[oó]digos?(?!\s+(?:postal|de\s+barras|de\s+[aá]rea|de\s+pa[ií]s|qr|de\s+descuento|promocional|fuente|penal|civil|de\s+tr[aá]nsito|de\s+polic[ií]a|de\s+vestir)))`;
const CIFRA = String.raw`(?:\d+|(?:cero|un[oa]|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil|dieci\p{L}+|veinti\p{L}+|\p{L}+cient[oa]s|quinient[oa]s)(?![\p{L}\d]))`;
const CIFRAS = String.raw`${CIFRA}(?:[\s,\-]*(?:y\s+)?${CIFRA})*`;
const ENTRE = String.raw`(?:\s+\p{L}{1,20}|\s+wi-fi){0,5}?\s*(?:(?<=\s)(?:es|son|era|fue)(?=\s)|:|=)\s*`;
// «Mi clave es el 1234», «el código es uno dos tres cuatro», «el PIN es 4 8 2 1»
const DICHA_CIFRAS = new RegExp(String.raw`((?<![\p{L}\d])(?:${NOMBRE}|${CODIGO})${ENTRE}(?:(?:el|la|los|un|este|esta|n[uú]mero)\s+){0,2}[«"']?)(${CIFRAS})(?![\p{L}\d])`, 'giu');
// «Mi contraseña es mi perro Firulais 2020»: hasta donde acaba la frase o empieza otra orden
const DICHA = new RegExp(String.raw`((?<![\p{L}\d])${NOMBRE}${ENTRE}[«"']?)([^\s«»"',.;]{3,64}|mi(?=\s))((?:\s+(?!(?:y|e|pero|para|porque)\s+(?:dile|dime|manda[\p{L}]*|escr[ií]b[\p{L}]*|gu[aá]rd[\p{L}]*|pon[\p{L}]*|abre|que|no|me|recu[eé]rd[\p{L}]*)(?!\p{L}))[^\s,.;:»"\n]+)*)`, 'giu');
const NUMERO = new RegExp(String.raw`((?<![\p{L}\d])(?:pin|cvv|cvc|clave|${CODIGO}(?:\s+(?:de\s+)?(?:verificaci[oó]n|seguridad|acceso))?)\s+)(${CIFRAS})(?![\p{L}\d])`, 'giu');
// Palabras que siguen a «la clave es…» sin ser una clave: «la clave es practicar», «mi contraseña es muy larga»
const COMUN = /^(?:que|muy|tan|m[aá]s|menos|la|el|los|las|un|una|no|s[ií]|ser|tener|\p{L}+(?:ar|er|ir)|importante|segura?|d[eé]bil|fuerte|incorrecta?|correcta?|privada?|secreta?|esta|esa|igual|vieja|nueva|larga|corta|f[aá]cil|dif[ií]cil|necesaria|obligatoria)$/iu;
// Un número de 4 a 8 cifras cerca de «código», «clave» o «PIN», venga antes o después: «G-482913 es tu código de verificación»
const CERCA = new RegExp(String.raw`(?<![\p{L}\d])(?:${NOMBRE}|${CODIGO}|verificaci[oó]n|verification|passcode|code)(?![\p{L}\d])`, 'giu');
const SUELTO = /(?<![\w$.,/*#+:-])(?<!\d )(?:[A-Z]{1,3}-)?(?:\d{3}[ -]\d{3}|\d{4,8})(?![\w/%]|[.,:]\d|-\d| \d{2}| ?(?:minutos|horas|d[ií]as|puntos|pesos|mil|megas|d[oó]lares|cop|usd))/g;
const NO_ES = /(?:terminad[ao] en|termina en|pedido|orden|gu[ií]a|factura|referencia|radicado|caso|ticket|llama(?:r|nos)? al?|l[ií]nea|nit|cc|a[nñ]o|de(?:l)?|\$)\s*(?:n[uú]mero |no\.? |#)?$/iu;

/** Los números que parecen un código o un PIN en ese texto. Nunca se escriben en el registro. */
function codigos(texto) {
    const t = String(texto ?? ''), r = new Set();
    const p = [...t.matchAll(CERCA)].map(m => [m.index, m.index + m[0].length]);
    if (!p.length) return r;
    for (const m of t.matchAll(SUELTO)) {
        const a = m.index, z = a + m[0].length;
        if (NO_ES.test(t.slice(Math.max(0, a - 40), a))) continue;
        if (p.some(x => (a >= x[1] ? a - x[1] : x[0] - z) <= 90)) r.add(m[0]);
    }
    return r;
}
const bastante = c => c.trim().split(/[\s,-]+/).reduce((n, x) => n + (/^\d+$/.test(x) ? x.length : /^y$/i.test(x) ? 0 : 1), 0) >= 3;

/** Con `vistos` (los códigos hallados en toda la pantalla) tapa también el número que va solo en su propia pieza. */
function tapar(texto, vistos) {
    let t = String(texto ?? '');
    t = t.replace(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, m => esTarjeta(m.replace(/\D/g, '')) ? TARJETA : m);
    for (const p of [DICHA_CIFRAS, NUMERO]) t = t.replace(p, (m, antes, c) => bastante(c) ? antes + TAPADO : m);
    t = t.replace(DICHA, (m, antes, valor) => COMUN.test(valor) || valor.startsWith('[clave') ? m : antes + TAPADO);
    for (const c of codigos(t)) t = t.split(c).join(TAPADO);
    if (vistos instanceof Set) for (const c of vistos) t = t.replace(new RegExp(`(?<!\\d)${c}(?!\\d)`, 'g'), TAPADO);
    return t;
}
const lleva = texto => tapar(texto) !== String(texto ?? '');

module.exports = { tapar, lleva, codigos, esTarjeta, TAPADO, TARJETA };
