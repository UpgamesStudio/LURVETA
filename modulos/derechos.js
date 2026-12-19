/**
 * Derechos personales: ÚNICA definición de «Premium vigente» y «Academy por Premium» para la API, el panel, Nexa,
 * Academy, Blogs y el almacenamiento. Lo decide el servidor con el documento guardado, nunca lo que envía el navegador.
 * Las consultas a Mongo usan el mismo criterio (`planHasta: { $gt: ahora }`).
 */
'use strict';

// `en`: instante de referencia (p. ej. el corte de un ranking paginado); por defecto, ahora
const vigente = (hasta, en = new Date()) => !!hasta && new Date(hasta) > en;
const premium = (u, en) => vigente(u?.planHasta, en);
const academy = (u, en) => vigente(u?.academyHasta, en);
const premiumHasta = u => (premium(u) ? u.planHasta : null);
// Mensajes de Nexa al día con Premium (uso justo). Se anuncia esta cifra, no «ilimitado».
const NEXA_PREMIUM_DIA = Math.max(50, parseInt(process.env.IA_PREMIUM_DIA, 10) || 300);

module.exports = { vigente, premium, academy, premiumHasta, NEXA_PREMIUM_DIA };
