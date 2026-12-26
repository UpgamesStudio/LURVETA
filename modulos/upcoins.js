/**
 * Lurs: la única moneda de Lurveta. 1 Lur = US$0,02 (50 Lurs = US$1).
 *
 * Un usuario tiene Lurs de dos orígenes, que en la app se ven como un solo total:
 *   - comprados o de regalo → campo `monedas` (en Lurs). Se gastan dentro de Lurveta,
 *     pero NO se retiran como dinero (evita lavado con tarjetas robadas y contracargos).
 *   - ganados como creador → campo `saldo` (en USD, con decimales exactos). Se gastan
 *     igual y además se pueden retirar como dinero real.
 * Al pagar se usan primero los comprados y luego los ganados. Si hay un retiro
 * pendiente, lo ganado está reservado para ese pago y no se puede gastar.
 *
 * F3 · `ucPromo` (en Lurs) marca la parte de `monedas` que llegó sin dinero detrás (regalo de Premium, referidos, misiones,
 * cortesías del panel). Se gasta antes que el resto de `monedas`, y lo que un creador recibe pagado con ella llega como
 * Lurs no retirables (también marcados promo): un bono nunca se convierte en una obligación de retiro.
 * Prospectivo: los saldos anteriores no tienen marca. Una `ucPromo` mayor que `monedas` se lee como `monedas`.
 * shortcut: los reembolsos de Academy y de Premium pagados con Lurs devuelven la parte promo como comprada; guardar dePromo
 * en esos recibos si los reembolsos dejan de ser excepcionales (los aprueba el equipo).
 */
'use strict';

const L = require('./live');
const ledger = require('./creadorLedger');
const UC_USD = L.MONEDA_USD;
const r4 = n => Math.round(n * 10000) / 10000;

/** Total de Lurs y su desglose a partir del documento del usuario. */
function saldoUC(u = {}) {
    const compradas = r4(Math.max(0, u.monedas || 0));
    const ganadas = r4(Math.max(0, (u.saldo || 0) / UC_USD));
    const retenidas = r4(Math.max(0, (u.saldoRetenido || 0) / UC_USD));
    const bloqueadas = !!u.solicitudPagoPendiente;
    return { total: r4(compradas + (bloqueadas ? 0 : ganadas)), compradas, ganadas, retenidas, retirables: ganadas, bloqueadas, ucUsd: UC_USD };
}

/**
 * Cobra `uc` Lurs de forma atómica. Devuelve { deCompradas, deGanadas } o null si
 * no alcanza (o la cuenta está restringida). `devolver` deshace el cobro exacto.
 */
async function cobrar(Usuario, usuario, uc, { ref, session, diario } = {}) {
    uc = Math.ceil(uc);
    if (!(uc > 0)) return { deCompradas: 0, deGanadas: 0 };
    const disponibles = { $add: [{ $ifNull: ['$monedas', 0] }, { $cond: [{ $eq: ['$solicitudPagoPendiente', true] }, 0, { $divide: [{ $ifNull: ['$saldo', 0] }, UC_USD] }] }] };
    // Con `ref`, el cobro queda anotado en el usuario (comprasAplicadas) en la MISMA operación:
    // nunca se cobra dos veces la misma ref y, si el proceso cae después, se sabe que sí se cobró.
    const curso = typeof ref === 'string' && ref.startsWith('curso:');
    const compradas = { $min: [uc, { $max: [0, { $ifNull: ['$monedas', 0] }] }] };
    const promoDe = { $min: [{ $max: [0, { $ifNull: ['$ucPromo', 0] }] }, { $max: [0, { $ifNull: ['$monedas', 0] }] }] };
    const antes = await Usuario.findOneAndUpdate(
        { usuario, listaNegraAdmin: { $ne: true }, $expr: { $gte: [disponibles, uc - 1e-9] }, ...(ref ? filtroCompra(ref) : {}), ...(diario ? { 'ucAbiertos.ref': { $ne: diario } } : {}), ...(curso ? { 'academyCobros.ref': { $ne: ref }, suspendido: { $ne: true } } : {}) },
        [{ $set: {
            // Las dos expresiones leen el documento ORIGINAL (misma etapa $set)
            saldo: { $max: [0, { $subtract: [{ $ifNull: ['$saldo', 0] }, { $multiply: [{ $max: [0, { $subtract: [uc, { $ifNull: ['$monedas', 0] }] }] }, UC_USD] }] }] },
            monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, uc] }] },
            ucPromo: { $cond: [{ $gt: [promoDe, 0] }, { $max: [0, { $subtract: [promoDe, uc] }] }, '$$REMOVE'] },   // la promo se gasta primero
            ...(ref ? { comprasAplicadas: marcaCompra(ref) } : {}),
            // Diario: el cobro y su apunte (cuánto salió de cada clase) se escriben en la MISMA operación
            ...(diario ? { ucAbiertos: { $concatArrays: [{ $ifNull: ['$ucAbiertos', []] }, [{ ref: { $literal: diario }, c: compradas, g: { $subtract: [uc, compradas] }, p: { $min: [uc, promoDe] }, t: '$$NOW' }]] } } : {}),
            ...(curso ? { academyCobros: { $concatArrays: [{ $ifNull: ['$academyCobros', []] }, [{ ref, cancelado: false, deCompradas: compradas, deGanadas: { $subtract: [uc, compradas] } }]] } } : {}),
        } }],
        { updatePipeline: true, returnDocument: 'before', ...(session ? { session } : {}), ...(diario ? { strict: false } : {}) }).select('monedas saldo ucPromo').lean();   // strict:false: el apunte se escribe aunque el esquema del modelo no declare ucAbiertos
    if (!antes) return null;
    const deCompradas = Math.min(uc, Math.max(0, antes.monedas || 0));
    const dePromo = Math.min(uc, Math.max(0, antes.ucPromo || 0), Math.max(0, antes.monedas || 0));
    return { deCompradas, deGanadas: uc - deCompradas, ...(dePromo > 0 ? { dePromo } : {}) };
}
async function devolver(Usuario, usuario, cobro, { ref } = {}) {
    if (!cobro) return;
    await Usuario.updateOne({ usuario }, { $inc: { monedas: cobro.deCompradas || 0, saldo: r4((cobro.deGanadas || 0) * UC_USD), ...(cobro.dePromo > 0 ? { ucPromo: cobro.dePromo } : {}) }, ...(ref ? { $pull: { comprasAplicadas: ref } } : {}) }, { strict: false });   // strict:false: aunque el modelo no declare ucPromo
}

/**
 * Diario de cobros (Shield Fase D · atomicidad sin transacciones multi-documento).
 *
 * Problema: «cobrar Lurs → crear el registro (LiveTx)» son dos escrituras. Si el proceso caía entre ambas, el
 * usuario quedaba cobrado y sin regalo, Super Chat, apoyo o compra, y nada lo detectaba.
 * Ahora `cobrar(..., { diario: ref })` deja en la propia cuenta, en la misma escritura que el cobro, un apunte abierto
 * `{ ref, c, g, t }` (Lurs comprados y ganados que salieron). Mientras el apunte está abierto la misma ref no se
 * vuelve a cobrar. Al terminar bien se cierra (`cerrarCobro`); si falla, `deshacerCobro` devuelve EXACTAMENTE lo cobrado,
 * a su clase original, una sola vez (el apunte se quita en la misma escritura que la devolución). `recuperarCobros`
 * (cada minuto y al arrancar) resuelve los apuntes que un proceso caído dejó abiertos (`resolverCobro`).
 */
const hayCobroAbierto = (Usuario, usuario, ref) => Usuario.collection.findOne({ usuario, 'ucAbiertos.ref': ref }, { projection: { _id: 1 } }).then(Boolean);
/** ¿La ref ya está cobrada (apunte abierto) o registrada? Para distinguir «repetido» de «no alcanza» cuando cobrar() da null. */
const cobroRepetido = async (Usuario, LiveTx, usuario, ref) => (await hayCobroAbierto(Usuario, usuario, ref)) || !!(await LiveTx.exists({ ref }));
const cerrarCobro = (Usuario, usuario, ref) => Usuario.collection.updateOne({ usuario, 'ucAbiertos.ref': ref }, { $pull: { ucAbiertos: { ref } } });
async function deshacerCobro(Usuario, usuario, ref) {
    const apunte = { $ifNull: [{ $first: { $filter: { input: '$ucAbiertos', cond: { $eq: ['$$this.ref', ref] } } } }, { c: 0, g: 0 }] };
    const promo = { $ifNull: [{ $let: { vars: { a: apunte }, in: '$$a.p' } }, 0] };
    const r = await Usuario.collection.updateOne({ usuario, 'ucAbiertos.ref': ref }, [{ $set: {
        monedas: { $add: [{ $ifNull: ['$monedas', 0] }, { $let: { vars: { a: apunte }, in: '$$a.c' } }] },
        saldo: { $add: [{ $ifNull: ['$saldo', 0] }, { $multiply: [{ $let: { vars: { a: apunte }, in: '$$a.g' } }, UC_USD] }] },
        ucPromo: { $cond: [{ $gt: [promo, 0] }, { $add: [{ $ifNull: ['$ucPromo', 0] }, promo] }, '$ucPromo'] },
        ucAbiertos: { $filter: { input: '$ucAbiertos', cond: { $ne: ['$$this.ref', ref] } } },
    } }]);
    return r.modifiedCount === 1;
}
/**
 * Decide qué pasó con un cobro abierto mirando su registro: sin registro → se devuelve; registro con la entrega sin
 * completar (`acreditada: false`) → se anula el registro (ya no se podrá entregar) y se devuelve; entregado → se cierra.
 * → 'devuelto' | 'cerrado' | null (el apunte ya no estaba).
 */
async function resolverCobro(Usuario, LiveTx, usuario, ref) {
    let tx = await LiveTx.findOne({ ref }).lean();
    // La entrega se aplicó (dejó su marca en la cuenta o en la publicación) y solo faltó anotarlo: se anota, no se devuelve
    if (tx && tx.acreditada === false && tx.estado !== 'revertida' && (await Usuario.exists({ usuario: tx.usuario, comprasAplicadas: ref })
        || (tx.juegoId && await Usuario.db.models.Juego?.exists({ _id: tx.juegoId, comprasAplicadas: ref })))) {
        await LiveTx.updateOne({ _id: tx._id }, { $set: { acreditada: true } }); tx = { ...tx, acreditada: true };
    }
    if (tx && tx.acreditada === false && tx.estado !== 'revertida')
        await LiveTx.updateOne({ _id: tx._id, acreditada: false }, { $set: { estado: 'revertida', motivoReversion: 'entrega no completada: cobro devuelto' } });
    const pendiente = tx && tx.acreditada === false && !(await LiveTx.exists({ _id: tx._id, acreditada: true }));
    if (!tx || pendiente) return (await deshacerCobro(Usuario, usuario, ref)) ? 'devuelto' : null;
    if (tx.creadorEstado) await ledger.conciliar(Usuario, LiveTx, tx);
    return (await cerrarCobro(Usuario, usuario, ref)).modifiedCount ? 'cerrado' : null;
}
/** Resuelve los apuntes abiertos hace más de `minMs`. → { cerrados, devueltos } */
async function recuperarCobros(Usuario, LiveTx, { minMs = 120000, logger, alDevolver } = {}) {
    const r = { cerrados: 0, devueltos: 0 }, limite = new Date(Date.now() - minMs);
    const cuentas = await Usuario.collection.find({ 'ucAbiertos.t': { $lt: limite } }, { projection: { usuario: 1, ucAbiertos: 1 } }).limit(200).toArray();
    for (const u of cuentas) for (const a of u.ucAbiertos || []) {
        if (!(a.t < limite)) continue;
        try {
            const que = await resolverCobro(Usuario, LiveTx, u.usuario, a.ref);
            if (que === 'cerrado') r.cerrados++;
            if (que === 'devuelto') { r.devueltos++; logger?.warn?.(`[upcoins] cobro sin entrega devuelto a @${u.usuario}: ${a.c + a.g} Lurs`); await alDevolver?.(u.usuario, a); }
        } catch (e) { logger?.error?.(`[upcoins] recuperación de un cobro abierto: ${e.message}`); }
    }
    return r;
}

/**
 * Reembolso o contracargo de un paquete de Lurs, recuperable: primero se anota la reversión pendiente en el
 * registro; el descuento lleva una marca en la cuenta (una sola vez aunque se repita); al final se cierra.
 * Un aviso repetido del proveedor o la recuperación periódica terminan lo que una caída dejó a medias.
 */
async function revertirCompra(Usuario, LiveTx, tx, { motivo = '', sancionar = false, cascada = false, despues } = {}) {
    await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { reversionPendiente: true, motivoReversion: motivo, sancionarReversion: !!sancionar } });
    const marca = 'rev:' + tx.ref;
    await Usuario.updateOne({ usuario: tx.usuario, ...filtroCompra(marca) }, [{ $set: { monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, tx.monedas || 0] }] }, comprasAplicadas: marcaCompra(marca) } }], { updatePipeline: true });
    let regalos = 0;
    if (cascada) for (const g of await LiveTx.find({ tipo: { $in: ['regalo', 'acceso'] }, usuario: tx.usuario, estado: 'retenida', captureId: '' }).lean())
        if (await ledger.cambiarEstado(Usuario, LiveTx, { _id: g._id, estado: 'retenida' }, 'revertida')) regalos++;
    await despues?.();
    if (sancionar) await Usuario.updateOne({ usuario: tx.usuario }, { $set: { listaNegraAdmin: true, notasAdmin: `Contracargo (${motivo}) de ${tx.monedas} monedas`, fechaListaNegra: new Date() } });
    const fin = await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida', reversionPendiente: false } });
    return { regalos, primera: fin.modifiedCount === 1 };
}

/** Mensaje claro cuando no alcanza. */
async function motivoSinSaldo(Usuario, usuario, uc) {
    const u = await Usuario.findOne({ usuario }).select('monedas saldo solicitudPagoPendiente listaNegraAdmin').lean();
    if (u?.listaNegraAdmin) return 'Tu cuenta no puede hacer pagos';
    const s = saldoUC(u || {});
    if (s.bloqueadas && s.compradas < uc && s.compradas + s.ganadas >= uc) return 'Tienes un retiro pendiente: tus Lurs ganados están reservados para ese pago hasta que se procese.';
    return `Necesitas ${uc} Lurs y tienes ${Math.floor(s.total)}`;
}

/**
 * Migración única: antes 1 moneda valía US$0,01; ahora 1 Lur vale US$0,02. Se divide
 * a la mitad redondeando a favor del usuario. Idempotente (marca ucv = 2 por usuario).
 */
async function migrar(Usuario, logger) {
    const r = await Usuario.updateMany({ ucv: { $ne: 2 } },
        [{ $set: { monedas: { $ceil: { $divide: [{ $ifNull: ['$monedas', 0] }, 2] } }, ucv: 2 } }], { updatePipeline: true });
    if (r.modifiedCount) logger?.info?.(`[upcoins] ${r.modifiedCount} cuenta(s) convertidas a Lurs (1 Lur = US$${UC_USD})`);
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
 * que el pagador cubrió con Lurs ganados (ya retirables) sigue siendo retirable; la cubierta con Lurs comprados,
 * de regalo, de suscripción o con tarjeta llega como Lurs NO retirables (monedas). El valor total no cambia.
 * Antes de la fecha de vigencia (o con '0'): comportamiento anterior, todo retirable tras la retención. Es prospectiva: no reclasifica
 * saldos existentes (eso exige aprobación expresa y revisión legal; ver docs/shield/h23-economia.md).
 */
/**
 * UC_RETIRO_SOLO_PUBLICIDAD: sin definir, '0' o ilegible → APAGADA · '1' ya · fecha ISO → desde esa fecha.
 * El propietario canceló la entrada en vigor del 2027-01-15 (Términos v8.6: sin publicidad no hay ingreso que la regla deje
 * retirar). Encenderla exige anunciarla antes en los Términos.
 */
function h23Desde(env = process.env) {
    const v = env.UC_RETIRO_SOLO_PUBLICIDAD;
    if (v === '1') return 0;
    if (!v || v === '0') return Infinity;   // ojo: Date.parse('0') es una fecha válida (año 2000)
    const t = Date.parse(v);
    return Number.isNaN(t) ? Infinity : t;
}
const soloPublicidad = (env = process.env, ahora = Date.now()) => ahora >= h23Desde(env);
/** Parte del creador por clase. `cobro` = resultado de cobrar() (null si se pagó con tarjeta o con el fondo del pase). */
function claseCreador(creadorUsd, cobro, env = process.env) {
    const total = (cobro?.deCompradas || 0) + (cobro?.deGanadas || 0);
    if (!soloPublicidad(env)) {
        // F3: lo pagado con Lurs de regalo o promoción llega como Lurs no retirables, nunca como dinero
        const promo = total > 0 ? Math.min(cobro.dePromo || 0, total) : 0;
        if (!promo) return { retirableUsd: creadorUsd, noRetirableUc: 0 };
        const retirableUsd = r4(creadorUsd * (total - promo) / total);
        return { retirableUsd, noRetirableUc: r4((creadorUsd - retirableUsd) / UC_USD) };
    }
    const retirableUsd = total > 0 ? r4(creadorUsd * (cobro.deGanadas || 0) / total) : 0;
    return { retirableUsd, noRetirableUc: r4((creadorUsd - retirableUsd) / UC_USD) };
}
/** Campos de trazabilidad para el registro (LiveTx): procedencia del pago y clase de lo abonado. */
const trazaCreador = (cobro, clase) => ({
    ...(cobro ? { pagoUc: { compradas: cobro.deCompradas || 0, ganadas: cobro.deGanadas || 0, ...(cobro.dePromo > 0 ? { promo: cobro.dePromo } : {}) } } : {}),
    ...(clase.noRetirableUc ? { retirableUsd: clase.retirableUsd, creadorUc: clase.noRetirableUc } : {}),
    ...((clase.retirableUsd || clase.noRetirableUc) ? { creadorEstado: 'pendiente', creadorPendiente: true } : {}),
});
/** Abona al creador su parte según la clase: lo retirable, retenido o no; lo no retirable, a monedas al momento. */
async function abonarCreador(Usuario, usuario, clase, retener) {
    const inc = {};
    if (clase.retirableUsd) inc[retener ? 'saldoRetenido' : 'saldo'] = clase.retirableUsd;
    if (clase.noRetirableUc) inc.monedas = inc.ucPromo = clase.noRetirableUc;   // no retirables: el creador tampoco puede volverlos dinero regalándolos
    if (Object.keys(inc).length) await Usuario.updateOne({ usuario }, { $inc: inc });
}
/** Lo que pasa de retenido a retirable al liberar o se descuenta al revertir (registros anteriores: creadorUsd). */
const retirableDe = tx => tx.retirableUsd ?? tx.creadorUsd ?? 0;
/** Etapa $set que descuenta (sin bajar de 0) los Lurs no retirables abonados por un registro que se revierte. */
const restarNoRetirable = tx => tx.creadorUc ? { monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, tx.creadorUc] }] }, ucPromo: { $max: [0, { $subtract: [{ $ifNull: ['$ucPromo', 0] }, tx.creadorUc] }] } } : {};

module.exports = { UC_USD, saldoUC, cobrar, devolver, hayCobroAbierto, cobroRepetido, cerrarCobro, deshacerCobro, resolverCobro, recuperarCobros, revertirCompra, motivoSinSaldo, migrar, entregarUnaVez, filtroCompra, pushCompra, marcaCompra,
    soloPublicidad, h23Desde, claseCreador, trazaCreador, abonarCreador, retirableDe, restarNoRetirable, ledger };
