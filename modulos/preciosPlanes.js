/**
 * preciosPlanes.js — Los precios de Premium y Avanzado, en un solo sitio. De aquí los toman la web, la app de Nexa, PayPal, Mercado Pago,
 * Academy, el panel y lo que Nexa sabe de Lurveta (todos por rutas/tienda.js), así que cambian juntos y en el mismo instante.
 *
 * PRECIOS_PLANES_DESDE (opcional): la fecha y hora en que empiezan los nuevos, por ejemplo 2027-01-10T05:00:00Z. Vacía, siguen los de hoy.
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
const desde = (env = process.env) => { const t = Date.parse(String(env.PRECIOS_PLANES_DESDE || '').trim()); return Number.isFinite(t) ? t : Infinity; };
/** El precio de un plan en un momento dado (por defecto, ahora). */
const de = (id, en = Date.now(), env = process.env) => (en >= desde(env) ? NUEVOS : HOY)[id];
/** Lo menos que se ha cobrado por ese plan entre los dos precios: quien pagó eso compró el plan completo. */
const minimo = id => Math.min(HOY[id].usd, NUEVOS[id].usd);
/** Los precios en dólares con los que pudo empezar un pago creado en `en`. Dos minutos de margen: el reloj del proveedor no es el nuestro. */
const posibles = (id, en) => [...new Set([de(id, en).usd, de(id, en - 120e3).usd])];
/** El precio anterior, mientras pueda quedar un pago en revisión hecho con él (hasta 7 días); si no, null. */
const anterior = (id, en = Date.now(), env = process.env) => { const d = desde(env); return en >= d && en - d < 7 * 864e5 && HOY[id].usd !== NUEVOS[id].usd ? HOY[id].usd : null; };

module.exports = { HOY, NUEVOS, desde, de, minimo, posibles, anterior };
