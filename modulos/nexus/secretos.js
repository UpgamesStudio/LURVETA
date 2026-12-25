/**
 * nexus/secretos.js — Lo que alguien dicta o escribe sin querer y no debe quedar guardado: claves, PIN, códigos y números
 * de tarjeta. Se usa antes de guardar un turno en el historial de Nexa. No decide nada más: solo tapa.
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

// «mi clave del wifi es Gato2024», «el PIN es 4 8 2 1», «contraseña: hola123», «código de verificación 482913»
const NOMBRE = String.raw`(?:contrase(?:ñ|n)as?|claves?|pin|cvv|cvc|password|token|c[oó]digo\s+(?:de\s+)?(?:verificaci[oó]n|seguridad|acceso|whatsapp|banco|sms))`;
const ENTRE = String.raw`(?:\s+(?:de|del|la|el|mi|tu|su|para|en|a|al|wifi|wi-fi|[\p{L}]{2,20})){0,5}`;
const DICHA = new RegExp(String.raw`(\b${NOMBRE}${ENTRE}\s*(?:\bes\b|\bson\b|:|=)\s*[«"']?)([^\s«»"',.;]{3,64}|\d(?:[\s-]?\d){2,11})`, 'giu');
const NUMERO = new RegExp(String.raw`(\b(?:pin|cvv|cvc|clave|c[oó]digo\s+(?:de\s+)?(?:verificaci[oó]n|seguridad))\s+)(\d(?:[\s-]?\d){2,11})\b`, 'giu');
// Palabras que siguen a «la clave es…» sin ser una clave: «la clave es practicar», «mi contraseña es muy larga»
const COMUN = /^(?:que|muy|tan|m[aá]s|menos|la|el|los|las|un|una|no|s[ií]|ser|tener|\p{L}+(?:ar|er|ir)|importante|segura?|d[eé]bil|fuerte|incorrecta?|correcta?|privada?|secreta?|esta|esa|igual|vieja|nueva|larga|corta|f[aá]cil|dif[ií]cil|necesaria|obligatoria)$/iu;

function tapar(texto) {
    let t = String(texto ?? '');
    t = t.replace(/\b\d(?:[ -]?\d){12,18}\b/g, m => esTarjeta(m.replace(/\D/g, '')) ? TARJETA : m);
    t = t.replace(DICHA, (m, antes, valor) => COMUN.test(valor) && !/\d/.test(valor) ? m : antes + TAPADO);
    t = t.replace(NUMERO, (m, antes) => antes + TAPADO);
    return t;
}
const lleva = texto => tapar(texto) !== String(texto ?? '');

module.exports = { tapar, lleva, esTarjeta, TAPADO, TARJETA };
