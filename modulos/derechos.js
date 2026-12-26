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
const avanzado = (u, en) => vigente(u?.avanzadoHasta, en);   // plan Avanzado: Premium + más alojamiento
const premiumHasta = u => (premium(u) ? u.planHasta : null);

/**
 * Nexa con Premium o Avanzado (decisión del dueño, dic-2026): dos topes a la vez, compartidos por el chat, Academy y el
 * editor de Blogs. Ventanas fijas en hora de Colombia: bloques de 3 horas desde la medianoche y semanas de lunes a domingo.
 */
const ent = (v, d, min) => Math.max(min, parseInt(v, 10) || d);
const BOGOTA = 5 * 3600e3;   // UTC−5: el desfase hace que las ventanas empiecen a la medianoche de Colombia
const NEXA_PREMIUM = Object.freeze([
    Object.freeze({ id: '3h', nombre: 'cada 3 horas', ms: 3 * 3600e3, max: ent(process.env.IA_PREMIUM_3H, 50, 5), desfase: BOGOTA }),
    // 1970-01-05 era lunes: + desfase de Colombia → la semana empieza el lunes a las 00:00 (hora de Colombia)
    Object.freeze({ id: 'semana', nombre: 'por semana', ms: 7 * 864e5, max: ent(process.env.IA_PREMIUM_SEMANA, 700, 20), desfase: 4 * 864e5 + BOGOTA }),
]);
const bolsa = () => { const B = require('./nexus/bolsa'); return B.activa() ? B : null; };   // «Tu uso de Nexa» (NEXA_BOLSA=1); aquí y no arriba: se necesitan entre los dos
const nexaPremiumTexto = plan => bolsa()?.texto(plan) || `${NEXA_PREMIUM[0].max} mensajes de Nexa cada 3 horas (hasta ${NEXA_PREMIUM[1].max} por semana)`;
const nexaPremiumPublico = () => { const B = bolsa(); if (!B) return deAntes(); const cada = f => ({ gratis: f('gratis'), premium: f('premium'), avanzado: f('avanzado') }); return { bolsa: true, texto: B.texto(), textos: cada(B.renglon), veces: cada(B.veces) }; };   // sin números de mensajes: el uso se mide por consumo
const deAntes = () => ({ cada3h: NEXA_PREMIUM[0].max, semana: NEXA_PREMIUM[1].max, texto: nexaPremiumTexto() });

module.exports = { vigente, premium, academy, avanzado, premiumHasta, NEXA_PREMIUM, nexaPremiumTexto, nexaPremiumPublico };
