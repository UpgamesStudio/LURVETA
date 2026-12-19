/**
 * Reparto del dinero entre Lurveta y los creadores: ÚNICA fuente de verdad.
 *
 * Regla (F3, decisión del dueño): en regalos, Super Chat y apoyos el creador recibe el 90 % del valor de los UpCoins
 * y Lurveta el 10 %. Los UpCoins se venden a su valor nominal (US$0,02) y la comisión de la pasarela la paga el
 * cliente aparte (modulos/recargo.js), así que el 90 % nunca supera lo que pagó el comprador. Los porcentajes se
 * pueden ajustar con variables de entorno, pero nunca por encima del tope.
 *
 *   Regalos, Super Chat y apoyos ... 90 % del valor de los UpCoins (antes de la v8.7: 50 %; lo abonado no cambia)
 *   Acceso directo (US$1) ... 25 % (solo accesos vendidos antes de la v7.0 de los Términos:
 *                             ya no se vende por publicación)
 *   Premium ................. sin fondo para creadores desde la v8.6 de los Términos (el pase
 *                             solo da beneficios al usuario); paseFondoUsd queda como histórico
 *   Publicidad .............. retirada: descargar no paga; lo histórico pendiente se concilia (modulos/publicidad.js)
 */
'use strict';

const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const TOPE_CREADOR = 0.90;
const parte = (v, d) => Math.min(TOPE_CREADOR, Math.max(0, num(v, d)));

const MONEDA_USD = 0.02;   // 1 UpCoin

// Compatibilidad: LIVE_COMISION era la parte de Lurveta en los regalos
const REGALO_CREADOR = process.env.LIVE_PARTE_CREADOR != null ? parte(process.env.LIVE_PARTE_CREADOR, 0.9)
    : process.env.LIVE_COMISION != null ? parte(1 - num(process.env.LIVE_COMISION, 0.1), 0.9) : 0.9;
const ACCESO_CREADOR = parte(process.env.ACCESO_CREADOR, 0.25);


/**
 * Monedas extra del pase (+10 %) en un paquete, recortadas para que, si se regalan
 * todas, el creador no reciba más del tope de lo pagado por el paquete. Con precio nominal da 0 (F3: sin bono).
 */
function bonoPaquete(monedas, usd, bono = 0.10) {
    const maxMonedas = Math.floor(usd * TOPE_CREADOR / (MONEDA_USD * REGALO_CREADOR) + 1e-9);
    return Math.max(0, Math.min(Math.floor(monedas * bono), maxMonedas - monedas));
}

module.exports = {
    TOPE_CREADOR, MONEDA_USD, REGALO_CREADOR, ACCESO_CREADOR,
    bonoPaquete,
    /** Resumen público (lo muestran la app, los términos y Nexa). */
    publico: () => ({ regalos: REGALO_CREADOR, accesoDirecto: ACCESO_CREADOR, tope: TOPE_CREADOR }),
};
