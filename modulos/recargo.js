/**
 * Comisión de la pasarela que paga el CLIENTE (F3, decisión del dueño): en regalos y apoyos el creador recibe el 90 %
 * del valor nominal de los UpCoins y Lurveta el 10 %; lo que cobran Mercado Pago o PayPal se suma al precio al pagar
 * con dinero los paquetes de UpCoins y los planes Business (los planes Premium conservan su precio).
 *
 * Por defecto, tarifas públicas estándar de Colombia: PayPal 5,40 % + US$0,30; Mercado Pago 3,29 % + COP 800
 * (≈ US$0,20) más el 19 % de IVA sobre la comisión. CONFÍRMALAS con la cuenta del dueño y ajústalas con RECARGO_*.
 * RECARGO_PASARELA=0 lo apaga (se vuelve al precio nominal).
 * shortcut: sin retenciones locales (retefuente, ICA) ni recargo por tarjeta internacional; súbelas al % si aplican.
 */
'use strict';

const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : d; };
const CON_RECARGO = new Set(['monedas', 'business']);

/** { pct (fracción), fijo (USD) } de la pasarela, o null si ese método no lleva recargo. */
function tarifa(metodo, env = process.env) {
    if (env.RECARGO_PASARELA === '0') return null;
    if (metodo === 'paypal') return { pct: num(env.RECARGO_PAYPAL_PCT, 5.4) / 100, fijo: num(env.RECARGO_PAYPAL_FIJO_USD, 0.30) };
    if (metodo === 'tarjeta_mp') {
        const iva = 1 + num(env.RECARGO_MP_IVA_PCT, 19) / 100;
        return { pct: num(env.RECARGO_MP_PCT, 3.29) / 100 * iva, fijo: num(env.RECARGO_MP_FIJO_USD, 0.20) * iva };
    }
    return null;
}

/** Precio a cobrar para que, descontada la comisión, llegue `neto`: (neto + fijo) / (1 − %), hacia arriba al centavo. */
function total(neto, metodo, env) {
    const t = tarifa(metodo, env);
    if (!t || !(neto > 0) || t.pct >= 0.5) return neto;   // un % absurdo en la variable no dispara el precio
    return Math.ceil((neto + t.fijo) / (1 - t.pct) * 100 - 1e-6) / 100;
}

module.exports = {
    tarifa, total,
    aplica: tipo => CON_RECARGO.has(tipo),
    publico: env => ({ paypal: tarifa('paypal', env), tarjeta_mp: tarifa('tarjeta_mp', env) }),
};
