/**
 * Antifraude de Lurs (F3, sustituye a la regla H23). Ver docs/f3-antifraude-uc.md.
 *
 * Riesgo: comprar Lurs con una tarjeta robada o que luego se disputa, dárselos a una cuenta cómplice
 * (regalos, apoyos, Super Chat, accesos) y retirarlos como dinero antes de que llegue el contracargo.
 *
 *   1. Maduración: la parte de un abono pagada con Lurs COMPRADOS queda retenida hasta 120 días después de la
 *      última compra de dinero del pagador (o desde hoy si no hay compra registrada). Lo pagado con Lurs ganados
 *      conserva la retención normal (LIVE_RETENCION_DIAS).
 *   2. Revisión humana (sin fecha de liberación hasta que un admin la apruebe): cuentas vinculadas (comparten
 *      IP o correo de cobro), más de 2.500 Lurs comprados al día de un mismo pagador a un mismo creador, o
 *      pagador con menos de 7 días.
 *   3. Retiros: se marcan para revisión si más del 50 % de lo liberado en la ventana viene de Lurs comprados por
 *      1–2 pagadores o por cuentas de menos de 30 días. Mientras haya una incidencia de reversión abierta
 *      (abono ya liberado que se revirtió), no se puede retirar.
 *
 * Anunciado en los Términos v8.7: encendido en producción salvo UC_ANTIFRAUDE=0; fuera de producción solo con UC_ANTIFRAUDE=1
 * (así las pruebas que no son de antifraude no cambian). Apagado, nada cambia.
 */
'use strict';

const DIA = 864e5;
const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : d; };
const activo = (env = process.env) => env.UC_ANTIFRAUDE === '1' || (env.UC_ANTIFRAUDE !== '0' && env.NODE_ENV === 'production');
const conf = (env = process.env) => ({
    maduracionDias: num(env.UC_MADURACION_DIAS, 120),
    topeDiaUc: num(env.UC_TOPE_DIA, 2500),
    cuentaNuevaDias: num(env.UC_CUENTA_NUEVA_DIAS, 7),
    retiroParte: num(env.UC_RETIRO_PARTE_COMPRADOS, 0.5),
    retiroCuentaNuevaDias: num(env.UC_RETIRO_CUENTA_NUEVA_DIAS, 30),
});
// Compras con dinero real: lo único que puede acabar en contracargo
const METODOS_UC = ['upcoins', 'monedas', 'saldo', 'pase'];
const SELECT_VINCULO = 'usuario email paypalEmail registrationIP +ipsVistas createdAt fecha';

const ipsDe = u => new Set([u?.registrationIP, ...(u?.ipsVistas || [])].filter(Boolean));
const correosDe = u => new Set([u?.email, u?.paypalEmail].map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
const altaDe = u => new Date(u?.createdAt || u?.fecha || 0).getTime();

/** ¿Dos cuentas están vinculadas? Comparten una IP vista o un correo (de la cuenta o de cobro). */
function vinculadas(a, b) {
    if (!a || !b) return false;
    const ips = ipsDe(b), correos = correosDe(b);
    return [...ipsDe(a)].some(ip => ips.has(ip)) || [...correosDe(a)].some(c => correos.has(c));
}

/**
 * Decide la retención de un abono nuevo a un creador. Devuelve null si no aplica (bandera apagada, sin
 * creador o sin Lurs comprados en el pago) o { liberarEn, antifraude } para guardar en el registro.
 */
async function evaluarAbono(tx, { Usuario, LiveTx, env = process.env, ahora = Date.now() }) {
    const compradas = Number(tx?.pagoUc?.compradas || 0);
    if (!activo(env) || !tx?.destinatario || !(tx.creadorUsd > 0) || !(compradas > 0)) return null;
    const c = conf(env);
    const [pagador, creador, ultima, hoy] = await Promise.all([
        Usuario.findOne({ usuario: tx.usuario }).select(SELECT_VINCULO).lean(),
        Usuario.findOne({ usuario: tx.destinatario }).select(SELECT_VINCULO).lean(),
        LiveTx.findOne({ usuario: tx.usuario, tipo: { $in: ['compra', 'plan'] }, metodo: { $nin: METODOS_UC }, estado: { $ne: 'revertida' }, usd: { $gt: 0 } })
            .sort({ fecha: -1 }).select('fecha').lean(),
        LiveTx.aggregate([{ $match: { usuario: tx.usuario, destinatario: tx.destinatario, fecha: { $gte: new Date(ahora - ahora % DIA) }, estado: { $ne: 'revertida' }, 'pagoUc.compradas': { $gt: 0 } } },
            { $group: { _id: null, uc: { $sum: '$pagoUc.compradas' } } }]),
    ]);
    const desde = ultima?.fecha ? new Date(ultima.fecha).getTime() : ahora;
    const normal = tx.liberarEn ? new Date(tx.liberarEn).getTime() : ahora;
    const maduraEn = new Date(Math.max(normal, desde + c.maduracionDias * DIA));
    const motivos = [];
    if (vinculadas(pagador, creador)) motivos.push('vinculadas');
    if ((hoy[0]?.uc || 0) + compradas > c.topeDiaUc) motivos.push('tope_diario');
    if (ahora - altaDe(pagador) < c.cuentaNuevaDias * DIA) motivos.push('cuenta_nueva');
    return { liberarEn: motivos.length ? null : maduraEn, antifraude: { maduraEn, motivos, revision: motivos.length ? 'pendiente' : '' } };
}

/**
 * Señales de un retiro. Mira lo liberado al creador en la ventana de maduración y estima qué parte vino de
 * Lurs comprados (proporción comprados/total de cada pago). null si no hay nada que revisar.
 * shortcut: ventana fija (maduración + 60 días) en vez de seguir cada Lurs hasta su retiro; basta para marcar casos a revisar.
 */
async function evaluarRetiro(usuario, { Usuario, LiveTx, env = process.env, ahora = Date.now() }) {
    if (!activo(env)) return null;
    const c = conf(env);
    const filas = await LiveTx.aggregate([
        { $match: { destinatario: usuario, estado: 'liberada', tipo: { $in: ['regalo', 'acceso'] }, fecha: { $gte: new Date(ahora - (c.maduracionDias + 60) * DIA) } } },
        { $project: { usuario: 1, usd: { $ifNull: ['$retirableUsd', '$creadorUsd'] }, comp: { $ifNull: ['$pagoUc.compradas', 0] }, gan: { $ifNull: ['$pagoUc.ganadas', 0] } } },
        { $project: { usuario: 1, usd: 1, compUsd: { $cond: [{ $gt: [{ $add: ['$comp', '$gan'] }, 0] }, { $multiply: ['$usd', { $divide: ['$comp', { $add: ['$comp', '$gan'] }] }] }, 0] } } },
        { $group: { _id: '$usuario', usd: { $sum: '$usd' }, compUsd: { $sum: '$compUsd' } } },
    ]);
    const total = filas.reduce((a, f) => a + f.usd, 0), comprados = filas.reduce((a, f) => a + f.compUsd, 0);
    if (!(total > 0) || comprados / total <= c.retiroParte) return null;
    const pagadores = filas.filter(f => f.compUsd > 0).sort((a, b) => b.compUsd - a.compUsd);
    const cuentas = await Usuario.find({ usuario: { $in: pagadores.slice(0, 20).map(p => p._id) } }).select('usuario createdAt fecha').lean();
    const nuevas = cuentas.filter(u => ahora - altaDe(u) < c.retiroCuentaNuevaDias * DIA).map(u => u.usuario);
    const motivos = [];
    if (pagadores.length <= 2) motivos.push('pocos_pagadores');
    if (nuevas.length) motivos.push('cuentas_nuevas');
    if (!motivos.length) return null;
    return { motivos, parteComprados: Math.round(comprados / total * 1000) / 1000, pagadores: pagadores.slice(0, 5).map(p => p._id), cuentasNuevas: nuevas.slice(0, 5), fecha: new Date(ahora) };
}

/** ¿Tiene una reversión de un abono ya liberado sin resolver? Entonces no retira (no se tocan saldos sin revisión). */
const tieneIncidencia = (usuario, LiveTx) => LiveTx.exists({ destinatario: usuario, 'creadorIncidencia.estado': 'abierta' });

module.exports = { activo, conf, vinculadas, evaluarAbono, evaluarRetiro, tieneIncidencia, METODOS_UC };
