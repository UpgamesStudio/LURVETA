/**
 * Lurveta Blogs · firma de la vista previa de borradores.
 * (La monetización con anuncios de los blogs se retiró junto con toda la publicidad de Lurveta.)
 */
'use strict';
const crypto = require('crypto');

/** Firma corta para la vista previa de un borrador (solo quien tiene el enlace lo ve). */
const firmaPrevia = (secreto, entradaId) => crypto.createHmac('sha256', secreto).update(`blog-previa|${entradaId}`).digest('base64url').slice(0, 22);

module.exports = { firmaPrevia };
