/**
 * UpCoins (UC): la única moneda de Lurveta. 1 UC = US$0,02 (50 UC = US$1).
 *
 * Un usuario tiene UpCoins de dos orígenes, que en la app se ven como un solo total:
 *   - comprados o de regalo → campo `monedas` (en UC). Se gastan dentro de Lurveta,
 *     pero NO se retiran como dinero (evita lavado con tarjetas robadas y contracargos).
 *   - ganados como creador → campo `saldo` (en USD, con decimales exactos). Se gastan
 *     igual y además se pueden retirar como dinero real.
 * Al pagar se usan primero los comprados y luego los ganados. Si hay un retiro
 * pendiente, lo ganado está reservado para ese pago y no se puede gastar.
 */
'use strict';

const L = require('./live');
const ledger = require('./creadorLedger');
const UC_USD = L.MONEDA_USD;
const r4 = n => Math.round(n * 10000) / 10000;

/** Total de UpCoins y su desglose a partir del documento del usuario. */
function saldoUC(u = {}) {
    const compradas = r4(Math.max(0, u.monedas || 0));
    const ganadas = r4(Math.max(0, (u.saldo || 0) / UC_USD));
    const retenidas = r4(Math.max(0, (u.saldoRetenido || 0) / UC_USD));
    const bloqueadas = !!u.solicitudPagoPendiente;
    return { total: r4(compradas + (bloqueadas ? 0 : ganadas)), compradas, ganadas, retenidas, retirables: ganadas, bloqueadas, ucUsd: UC_USD };
}

/**
 * Cobra `uc` UpCoins de forma atómica. Devuelve { deCompradas, deGanadas } o null si
 * no alcanza (o la cuenta está restringida). `devolver` deshace el cobro exacto.
 */
async function cobrar(Usuario, usuario, uc, { ref, session } = {}) {
    uc = Math.ceil(uc);
    if (!(uc > 0)) return { deCompradas: 0, deGanadas: 0 };
    const disponibles = { $add: [{ $ifNull: ['$monedas', 0] }, { $cond: [{ $eq: ['$solicitudPagoPendiente', true] }, 0, { $divide: [{ $ifNull: ['$saldo', 0] }, UC_USD] }] }] };
    // Con `ref`, el cobro queda anotado en el usuario (comprasAplicadas) en la MISMA operación:
    // nunca se cobra dos veces la misma ref y, si el proceso cae después, se sabe que sí se cobró.
    const curso = typeof ref === 'string' && ref.startsWith('curso:');
    const compradas = { $min: [uc, { $max: [0, { $ifNull: ['$monedas', 0] }] }] };
    const antes = await Usuario.findOneAndUpdate(
        { usuario, listaNegraAdmin: { $ne: true }, $expr: { $gte: [disponibles, uc - 1e-9] }, ...(ref ? filtroCompra(ref) : {}), ...(curso ? { 'academyCobros.ref': { $ne: ref }, suspendido: { $ne: true } } : {}) },
        [{ $set: {
            // Las dos expresiones leen el documento ORIGINAL (misma etapa $set)
            saldo: { $max: [0, { $subtract: [{ $ifNull: ['$saldo', 0] }, { $multiply: [{ $max: [0, { $subtract: [uc, { $ifNull: ['$monedas', 0] }] }] }, UC_USD] }] }] },
            monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, uc] }] },
            ...(ref ? { comprasAplicadas: marcaCompra(ref) } : {}),
            ...(curso ? { academyCobros: { $concatArrays: [{ $ifNull: ['$academyCobros', []] }, [{ ref, cancelado: false, deCompradas: compradas, deGanadas: { $subtract: [uc, compradas] } }]] } } : {}),
        } }],
        { new: false, ...(session ? { session } : {}) }).select('monedas saldo').lean();
    if (!antes) return null;
    const deCompradas = Math.min(uc, Math.max(0, antes.monedas || 0));
    return { deCompradas, deGanadas: uc - deCompradas };
}
async function devolver(Usuario, usuario, cobro, { ref } = {}) {
    if (!cobro) return;
    await Usuario.updateOne({ usuario }, { $inc: { monedas: cobro.deCompradas || 0, saldo: r4((cobro.deGanadas || 0) * UC_USD) }, ...(ref ? { $pull: { comprasAplicadas: ref } } : {}) });
}
/** Mensaje claro cuando no alcanza. */
async function motivoSinSaldo(Usuario, usuario, uc) {
    const u = await Usuario.findOne({ usuario }).select('monedas saldo solicitudPagoPendiente listaNegraAdmin').lean();
    if (u?.listaNegraAdmin) return 'Tu cuenta no puede hacer pagos';
    const s = saldoUC(u || {});
    if (s.bloqueadas && s.compradas < uc && s.compradas + s.ganadas >= uc) return 'Tienes un retiro pendiente: tus UpCoins ganados están reservados para ese pago hasta que se procese.';
    return `Necesitas ${uc} UpCoins y tienes ${Math.floor(s.total)}`;
}

/**
 * Migración única: antes 1 moneda valía US$0,01; ahora 1 UC vale US$0,02. Se divide
 * a la mitad redondeando a favor del usuario. Idempotente (marca ucv = 2 por usuario).
 */
async function migrar(Usuario, logger) {
    const r = await Usuario.updateMany({ ucv: { $ne: 2 } },
        [{ $set: { monedas: { $ceil: { $divide: [{ $ifNull: ['$monedas', 0] }, 2] } }, ucv: 2 } }]);
    if (r.modifiedCount) logger?.info?.(`[upcoins] ${r.modifiedCount} cuenta(s) convertidas a UpCoins (1 UC = US$${UC_USD})`);
    return r.modifiedCount;
}

/**
 * Entrega de una compra UNA sola vez, recuperable si el proceso cae a medias (sin transacciones de Mongo).
 *
 * Antes: crear el registro (LiveTx, ref única) y luego sumar al usuario. Si la suma fallaba o el servidor
 * caía entre ambas, cada reintento chocaba con la ref única («repetida») y el comprador se quedaba sin lo
 * pagado. Ahora el registro nace con `acreditada: false`; la actualización del destinatario lleva el filtro
 * `comprasAplicadas: {$ne: ref}` y anota la ref (ver marcaCompra/pushCompra), y al final se marca
 * `acreditada: true`. Un reintento termina lo que faltaba y nunca aplica dos veces.
 * Registros anteriores a este cambio no tienen `acreditada`: se consideran ya entregados.
 *
 * aplicar(doc) recibe el registro guardado (usar sus valores, no recalcular) → resultado de la actualización.
 * → { repetida, doc, r }  (repetida = no se aplicó nada en esta llamada)
 */
const MARCAS_COMPRA = 50;
async function entregarUnaVez(LiveTx, datos, aplicar) {
    let doc;
    try { doc = (await LiveTx.create({ ...datos, acreditada: false })).toObject(); }
    catch (e) { if (e.code !== 11000) throw e; doc = await LiveTx.findOne({ ref: datos.ref }).lean(); }
    if (!doc || doc.usuario !== datos.usuario) return { repetida: true, ajena: !!doc };
    if (doc.acreditada !== false || doc.estado === 'revertida') return { repetida: true, doc };
    const r = await aplicar(doc);
    await LiveTx.updateOne({ _id: doc._id }, { $set: { acreditada: true } });
    return { repetida: false, doc, r };
}
/** Para updates normales: filtro + $push que anotan la ref en el destinatario. */
const filtroCompra = ref => ({ comprasAplicadas: { $ne: ref } });
const pushCompra = ref => ({ comprasAplicadas: { $each: [ref], $slice: -MARCAS_COMPRA } });
/** Para updates con pipeline ($set): el mismo apunte de la ref. */
const marcaCompra = ref => ({ $slice: [{ $concatArrays: [{ $ifNull: ['$comprasAplicadas', []] }, [ref]] }, -MARCAS_COMPRA] });

/**
 * Shield H23 · solo lo ganado por publicidad es retirable. Con UC_RETIRO_SOLO_PUBLICIDAD=1, lo que un creador recibe
 * de otro usuario (regalos, Super Chat, apoyos, accesos, pase Premium) conserva la clase con la que se pagó: la parte
 * que el pagador cubrió con UpCoins ganados (ya retirables) sigue siendo retirable; la cubierta con UpCoins comprados,
 * de regalo, de suscripción o con tarjeta llega como UpCoins NO retirables (monedas). El valor total no cambia.
 * Apagada (por defecto): comportamiento anterior, todo retirable tras la retención. Es prospectiva: no reclasifica
 * saldos existentes (eso exige aprobación expresa y revisión legal; ver docs/shield/h23-economia.md).
 */
const soloPublicidad = (env = process.env) => env.UC_RETIRO_SOLO_PUBLICIDAD === '1';
/** Parte del creador por clase. `cobro` = resultado de cobrar() (null si se pagó con tarjeta o con el fondo del pase). */
function claseCreador(creadorUsd, cobro, env = process.env) {
    if (!soloPublicidad(env)) return { retirableUsd: creadorUsd, noRetirableUc: 0 };
    const total = (cobro?.deCompradas || 0) + (cobro?.deGanadas || 0);
    const retirableUsd = total > 0 ? r4(creadorUsd * (cobro.deGanadas || 0) / total) : 0;
    return { retirableUsd, noRetirableUc: r4((creadorUsd - retirableUsd) / UC_USD) };
}
/** Campos de trazabilidad para el registro (LiveTx): procedencia del pago y clase de lo abonado. */
const trazaCreador = (cobro, clase) => ({
    ...(cobro ? { pagoUc: { compradas: cobro.deCompradas || 0, ganadas: cobro.deGanadas || 0 } } : {}),
    ...(clase.noRetirableUc ? { retirableUsd: clase.retirableUsd, creadorUc: clase.noRetirableUc } : {}),
    ...((clase.retirableUsd || clase.noRetirableUc) ? { creadorEstado: 'pendiente', creadorPendiente: true } : {}),
});
/** Abona al creador su parte según la clase: lo retirable, retenido o no; lo no retirable, a monedas al momento. */
async function abonarCreador(Usuario, usuario, clase, retener) {
    const inc = {};
    if (clase.retirableUsd) inc[retener ? 'saldoRetenido' : 'saldo'] = clase.retirableUsd;
    if (clase.noRetirableUc) inc.monedas = clase.noRetirableUc;
    if (Object.keys(inc).length) await Usuario.updateOne({ usuario }, { $inc: inc });
}
/** Lo que pasa de retenido a retirable al liberar o se descuenta al revertir (registros anteriores: creadorUsd). */
const retirableDe = tx => tx.retirableUsd ?? tx.creadorUsd ?? 0;
/** Etapa $set que descuenta (sin bajar de 0) los UpCoins no retirables abonados por un registro que se revierte. */
const restarNoRetirable = tx => tx.creadorUc ? { monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, tx.creadorUc] }] } } : {};

module.exports = { UC_USD, saldoUC, cobrar, devolver, motivoSinSaldo, migrar, entregarUnaVez, filtroCompra, pushCompra, marcaCompra,
    soloPublicidad, claseCreador, trazaCreador, abonarCreador, retirableDe, restarNoRetirable, ledger };
