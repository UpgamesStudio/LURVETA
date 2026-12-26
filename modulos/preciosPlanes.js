/**
 * preciosPlanes.js — Los precios de Premium y Avanzado, en un solo sitio. De aquí los toman la web, la app de Nexa, PayPal, Mercado Pago,
 * Academy, el panel y lo que Nexa sabe de Lurveta (todos por rutas/tienda.js), así que cambian juntos y en el mismo instante.
 *
 * PRECIOS_PLANES_DESDE (opcional): la fecha y hora en que empiezan los nuevos, completa y con su zona: 2027-01-10T05:00:00Z, o la misma
 * hora escrita como 2027-01-10T00:00:00-05:00. Vacía o escrita de otra forma, siguen los de hoy (y el registro lo dice al arrancar).
 * Volver atrás es vaciarla. Los Términos muestran los precios escritos: su texto tiene que cambiar el mismo día.
 *
 * Un pago que empezó con el precio anterior y se aprueba después entrega lo que se compró: Mercado Pago trae el monto en su referencia y a
 * PayPal se le compara con el precio que regía cuando se creó la orden. Nadie renueva solo: renovar es una compra nueva, con el precio del día.
 */
'use strict';
const HOY = Object.freeze({
    pase7: { usd: 5.99, monedas: 300 }, pase30: { usd: 13.99, monedas: 700 }, pase365: { usd: 99.99, monedas: 5000 },
    avanzado30: { usd: 18.99, monedas: 950 }, avanzado365: { usd: 139.99, monedas: 7000 },
});
// Aprobados por el dueño el 26 dic 2026, para salir con Nexa 0.7.0. En Lurs siguen los de hoy hasta que él decida: para que valgan lo mismo
// que en dólares (1 Lur = US$0,02) serían 315, 715, 5.000, 1.000 y 7.350.
const NUEVOS = Object.freeze({
    pase7: { usd: 6.29, monedas: 300 }, pase30: { usd: 14.29, monedas: 700 }, pase365: { usd: 99.99, monedas: 5000 },
    avanzado30: { usd: 19.99, monedas: 950 }, avanzado365: { usd: 146.99, monedas: 7000 },
});
const APROBADOS = Date.parse('2026-12-26T00:00:00Z');   // una fecha anterior es un error al escribirla: los encendería de una vez
const COMPLETA = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d{1,3})?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/;
/** El instante del cambio. Infinity = nunca: vacía, incompleta, sin zona o con un día que no existe. */
function desde(env = process.env) {
    const v = String(env.PRECIOS_PLANES_DESDE || '').trim(), m = COMPLETA.exec(v), t = m ? Date.parse(v) : NaN, local = m ? Date.parse(m[1] + 'Z') : NaN;
    return t >= APROBADOS && Number.isFinite(local) && new Date(local).toISOString().slice(0, 19) === m[1] ? t : Infinity;   // el 30 de febrero no es el 2 de marzo
}
/** Al arrancar: qué entendió. No escribe lo que tiene la variable. */
function revisar(logger, env = process.env) {
    if (!String(env.PRECIOS_PLANES_DESDE || '').trim()) return;
    const t = desde(env);
    if (t === Infinity) logger.warn('[precios] PRECIOS_PLANES_DESDE no se entiende y siguen los precios de hoy. Tiene que llevar fecha, hora y zona, así: 2027-01-10T05:00:00Z');
    else logger.info(`[precios] Los precios nuevos de los planes rigen desde el ${new Date(t).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' })}, hora de Colombia`);
}
/** El precio de un plan en un momento dado (por defecto, ahora). */
const de = (id, en = Date.now(), env = process.env) => (en >= desde(env) ? NUEVOS : HOY)[id];
const RECIENTE = 7 * 864e5;   // hasta cuándo puede quedar una pantalla abierta con el precio anterior
/** El precio anterior de un plan, si cambió hace poco; si no, null. */
const antes = (id, en = Date.now(), env = process.env) => { const d = desde(env); return en >= d && en < d + RECIENTE ? HOY[id] : null; };
/** Lo menos que se ha cobrado por ese plan entre los dos precios: quien pagó eso compró el plan completo. */
const minimo = id => Math.min(HOY[id].usd, NUEVOS[id].usd);
/** Los precios en dólares con los que pudo empezar un pago creado en `en`. Dos minutos de margen: el reloj del proveedor no es el nuestro. */
const posibles = (id, en) => [...new Set([de(id, en).usd, de(id, en - 120e3).usd])];

module.exports = { HOY, NUEVOS, desde, revisar, de, antes, minimo, posibles };
