/**
 * ══════════════════════════════════════════════════════════════════
 *  nexus/tarifa.js — Nexa cobrada en Lurs según los tokens usados
 *
 *  Cuando se acaban los mensajes gratis del día, el cupo de Premium y los
 *  créditos de mensajes que alguien compró antes, Nexa puede seguir
 *  respondiendo con Lurs: cada respuesta cuesta lo que gastó en el modelo.
 *
 *  Tarifa (Lurs por millón de tokens), configurable sin desplegar código:
 *    NEXA_LURS_M_ENTRADA   tokens que se le mandan al modelo   (200 por defecto)
 *    NEXA_LURS_M_SALIDA    tokens que escribe el modelo         (400 por defecto)
 *    NEXA_LURS_MIN         saldo mínimo para empezar un mensaje (1 por defecto)
 *  1 Lur = US$0,02. Groq (dic 2026): gpt-oss-120b US$0,33/0,71, gpt-oss-20b
 *  US$0,17/0,36 y qwen3.8-27b US$0,80/4,00 por millón (entrada/salida). La
 *  salida cuesta más, por eso tiene su propia tarifa.
 *
 *  Los Lurs se cobran ENTEROS: lo de cada respuesta (p. ej. 1,5 Lurs) se suma en
 *  `iaLursAcum` y, cada vez que el acumulado pasa de un Lur entero, se cobra ese
 *  entero con el mismo cobro atómico y su registro de cualquier otra compra con
 *  Lurs (modulos/upcoins.js · diario + LiveTx). Así el saldo sigue en números
 *  enteros y la parte de un Lur que queda pendiente se cobra en la siguiente.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const { randomUUID } = require('node:crypto');
const UC = require('../upcoins');
const L = require('../live');

const num = (v, def) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : def; };
const r4 = n => Math.round(n * 10000) / 10000;

/** Tarifa vigente (se lee en cada llamada: cambiar la variable en Railway basta con reiniciar el servicio). */
function tarifa(env = process.env) {
    return {
        entrada: num(env.NEXA_LURS_M_ENTRADA, 200),
        salida: num(env.NEXA_LURS_M_SALIDA, 400),
        minimo: Math.max(0, num(env.NEXA_LURS_MIN, 1)),
        lurUsd: L.MONEDA_USD,
    };
}

/** Lurs (con decimales) que cuesta un uso { entrada, salida } en tokens. */
function costo(uso = {}, t = tarifa()) {
    const e = Math.max(0, Math.floor(Number(uso.entrada) || 0)), s = Math.max(0, Math.floor(Number(uso.salida) || 0));
    return r4((e * t.entrada + s * t.salida) / 1e6);
}

/** Lurs disponibles para gastar (comprados + ganados no reservados por un retiro) menos lo que se debe de Nexa. */
function disponible(u = {}) {
    return r4(UC.saldoUC(u).total - Math.max(0, u.iaLursAcum || 0));
}

/**
 * Suma el costo de una respuesta y cobra los Lurs enteros que ya se completaron.
 * → { costo, cobrados, pendiente }. Nunca lanza por falta de saldo: si no alcanza
 * (el usuario gastó sus Lurs mientras Nexa respondía), lo cobrado queda pendiente
 * en el acumulado y se cobra antes de su siguiente mensaje con Lurs.
 */
async function cobrarUso({ Usuario, LiveTx, usuario, uso, logger, env = process.env }) {
    const t = tarifa(env), c = costo(uso, t);
    // Suma y separa los enteros en una sola escritura atómica: dos respuestas a la vez no cobran el mismo Lur dos veces
    const suma = { $add: [{ $ifNull: ['$iaLursAcum', 0] }, c] };
    const antes = await Usuario.findOneAndUpdate({ usuario }, [{ $set: { iaLursAcum: { $subtract: [suma, { $floor: suma }] }, iaLursGastados: { $add: [{ $ifNull: ['$iaLursGastados', 0] }, c] } } }],
        { updatePipeline: true, returnDocument: 'before', strict: false }).select('iaLursAcum').lean();
    if (!antes) return { costo: c, cobrados: 0, pendiente: 0 };
    const enteros = Math.floor(Math.max(0, antes.iaLursAcum || 0) + c + 1e-9);
    let cobrados = 0;
    if (enteros > 0) {
        const ref = `ia-tokens:${usuario}:${randomUUID()}`;
        const cobro = await UC.cobrar(Usuario, usuario, enteros, { diario: ref });
        if (cobro) {
            try {
                await LiveTx.create({ tipo: 'compra', usuario, monedas: enteros, usd: Math.round(enteros * L.MONEDA_USD * 100) / 100, ref, metodo: 'upcoins', planId: 'ia:tokens', estado: 'completada', acreditada: true,
                    pagoUc: { compradas: cobro.deCompradas || 0, ganadas: cobro.deGanadas || 0, ...(cobro.dePromo ? { promo: cobro.dePromo } : {}) } });
                await UC.cerrarCobro(Usuario, usuario, ref);
                cobrados = enteros;
            } catch (e) {
                await UC.deshacerCobro(Usuario, usuario, ref).catch(() => {});
                logger?.warn?.(`[nexus/tarifa] registro del cobro de @${usuario}: ${e.message}`);
            }
        }
        // Lo que no se pudo cobrar vuelve al acumulado (queda como deuda que bloquea el siguiente mensaje con Lurs)
        if (!cobrados) await Usuario.updateOne({ usuario }, { $inc: { iaLursAcum: enteros } }, { strict: false });
    }
    const u = await Usuario.findOne({ usuario }).select('iaLursAcum').lean();
    return { costo: c, cobrados, pendiente: r4(u?.iaLursAcum || 0) };
}

/** Datos públicos de la tarifa para la app (cifras por millón y por mil tokens). */
function publico(env = process.env) {
    const t = tarifa(env);
    return { lursMillonEntrada: t.entrada, lursMillonSalida: t.salida, minimo: t.minimo, lurUsd: t.lurUsd };
}

module.exports = { tarifa, costo, disponible, cobrarUso, publico };
