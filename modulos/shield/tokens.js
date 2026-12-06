/**
 * Lurveta Shield — tokens de un solo uso enviados por correo (restablecer contraseña H19, verificar email H20).
 * Tienen 256 bits de azar: se guardan como "h1:" + SHA-256 (sin sal ni coste: no son adivinables) y quien lea
 * la BD o un respaldo no puede usarlos. Un hash guardado no sirve como token: empieza por "h1:" y el token
 * debe ser hexadecimal puro. Los tokens en claro emitidos antes del cambio valen hasta su caducidad.
 */
'use strict';
const crypto = require('crypto');

const guardar = t => 'h1:' + crypto.createHash('sha256').update(t).digest('hex');
/** Valores guardados que corresponden a un token recibido: el hash y el formato anterior en claro. */
const buscar = t => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t) ? [guardar(t), t] : [];

module.exports = { guardar, buscar };
