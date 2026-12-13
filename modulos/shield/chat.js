/**
 * Lurveta Shield H11 — cifrado EN REPOSO del texto de los mensajes privados (colección `mensajes`).
 *
 * No es cifrado de extremo a extremo: el servidor cifra al guardar y descifra al entregar a los dos participantes
 * (y a moderación ante un reporte o un expediente). Protege frente a quien lea la base de datos o un respaldo sin las
 * claves de Shield. El transporte ya va por HTTPS.
 *
 * Se escribe cifrado solo con Shield activo Y SHIELD_CHAT=1 (decisión del propietario, como el resto de banderas).
 * La lectura abre cualquier sobre sh1 y deja pasar el texto en claro anterior: activar o apagar la bandera no rompe el
 * historial. Sin las claves, un mensaje cifrado se entrega vacío (fallo cerrado), nunca como sobre ni en claro.
 * Cada sobre queda ligado al id del mensaje y al campo (AAD): no se puede copiar a otro mensaje.
 * Fuera de alcance: imágenes (URL de Cloudinary), mensajes de grupos y comunidades.
 */
'use strict';
const shield = () => { try { return require('./cripto')(); } catch (_) { return null; } };
const ctx = (id, campo) => ({ proposito: 'chat', coleccion: 'mensajes', doc: String(id), campo });
const escribe = () => process.env.SHIELD_CHAT === '1' && !!shield()?.activo;

/** Texto → sobre (si procede). */
const sellar = (id, campo, texto) => texto && escribe() ? shield().encryptField(texto, ctx(id, campo)) : texto;
/** Sobre → texto; lo que no es un sobre se devuelve tal cual. */
function abrir(id, campo, valor) {
    const s = shield() || require('./cripto').crear({});   // sin claves aún se reconoce la forma del sobre
    if (!s.esSobre(valor)) return valor;
    try { return s.decryptField(valor, ctx(id, campo)); } catch (_) { return ''; }
}

module.exports = { sellar, abrir, escribe };
