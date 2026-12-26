/**
 * nexus/topeDia.js — Tope diario de gasto en IA, sumando a todas las cuentas (docs/nexa.md).
 *
 * APAGADO mientras NEXA_TOPE_DIA_USD esté vacía: no se cuenta, no se lee ni se corta nada.
 *
 *  - Cuenta en dólares todo lo que contesta el proveedor (llm.js), con los tokens que él informa y los precios de bolsa.js.
 *  - Al llegar corta solo lo que es comodidad: conversar (chat y tutor), las ayudas de Blogs y publicaciones y la IA de las búsquedas. La
 *    asistencia, la moderación y todo lo demás siguen, y siguen sumando. Nunca se ofrece un plan por esto: el tope es de todos.
 *  - Avisa una vez al día al dueño, por el correo de alertas de siempre, al 80 %.
 *  - La cuenta vive en `limites` (una suma atómica por día): aguanta reinicios y varias copias del servidor. Vuelve a cero a las 12 de la
 *    noche en Colombia y se borra sola a los dos días. Son totales: no dice de quién es el gasto.
 *
 * Lo que ya iba en camino al llegar termina, así que puede pasarse un poco. Si la base falla, no corta.
 */
'use strict';
const Limites = require('../limites');

const DESFASE = 5 * 3600e3, GASTO = 'nexa-gasto-dia', AVISO = [[Limites.DIA, 1, DESFASE]], PARTE = 0.8;
const usd = micro => `US$${(micro / 1e6).toFixed(2).replace('.', ',')}`;
/** El tope en millonésimas de dólar, o 0 si está apagado. Vale «5», «2.50» y «2,50». */
const tope = (env = process.env) => { const n = Number(String(env.NEXA_TOPE_DIA_USD ?? '').trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 1e6) : 0; };
const gastado = () => Limites.leer(GASTO, Limites.DIA, DESFASE);
const reinicio = () => Limites.balde(GASTO, Limites.DIA, Date.now(), DESFASE).reinicio;
/** ¿Ya se llegó al tope de hoy? */
async function lleno() { const t = tope(); if (!t) return false; try { return await gastado() >= t; } catch (_) { return false; } }
/** Para el panel: null si está apagado. */
async function estado() { const t = tope(); if (!t) return null; const g = await gastado(); return { tope: t / 1e6, gastado: g / 1e6, parte: g / t, lleno: g >= t, reinicio: reinicio() }; }

let probado = 0;   // si el correo no sale, se intenta otra vez a los 10 minutos
async function avisar(total, t) {
    if (probado > Date.now() - 10 * 60e3) return;
    probado = Date.now();
    if (!(await Limites.permitir('nexa-gasto-aviso', AVISO))) return;   // ya avisó hoy, quizá otra copia
    const ya = total >= t;
    const salio = await require('../alertas').avisarDueno({
        asunto: ya ? 'La IA de Nexa llegó al tope de hoy' : `La IA de Nexa va en ${Math.floor(100 * total / t)} % del tope de hoy`,
        parrafos: [`Hoy se han gastado ${usd(total)} de ${usd(t)} en inteligencia artificial, sumando todas las cuentas.`,
            `${ya ? 'Ya se pausaron' : 'Si llega al tope se pausan'} la conversación con Nexa, las ayudas de Blogs y publicaciones y la IA de las búsquedas. La asistencia, llamar, los recordatorios y la emergencia siguen.`,
            'La cuenta vuelve a cero a las 12 de la noche, hora de Colombia. El tope se cambia en Railway: NEXA_TOPE_DIA_USD.'],
    });
    if (!salio) await Limites.devolver('nexa-gasto-aviso', AVISO);
}
/** Suma lo que costó una respuesta del proveedor. Nunca lanza ni hace esperar a quien pregunta. */
async function anotar(modelo, uso) {
    const t = tope(); if (!t) return;
    try {
        const total = await Limites.sumar(GASTO, Limites.DIA, require('./bolsa').microUsd(modelo, uso), DESFASE);
        if (total >= t * PARTE) await avisar(total, t);
    } catch (_) {}
}

module.exports = { tope, lleno, estado, anotar, reinicio };
