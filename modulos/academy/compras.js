/**
 * Lurveta Academy · compra de cursos con UpCoins (650 UC, acceso permanente).
 *
 * Garantías (sin transacciones de Mongo, igual que el resto de la economía de Lurveta):
 *   1. Reserva: la adquisición nace «pendiente» con índice único (usuario, curso). Dos compras
 *      simultáneas o un doble clic chocan aquí: solo una sigue.
 *   2. Cobro atómico con ref (modulos/upcoins.cobrar): valida el saldo en la misma operación que
 *      descuenta y deja la ref anotada en el usuario. Nunca se cobra dos veces la misma ref.
 *   3. Registro en live_transacciones (tipo «curso», ref única) → historial y auditoría.
 *   4. Activación. Si el proceso cae entre 2 y 4, la siguiente petición (o la tarea de
 *      recuperación) mira si la ref quedó cobrada: si sí, termina la entrega; si no, libera la reserva.
 * Un fallo después de cobrar y antes de entregar devuelve exactamente lo cobrado.
 */
'use strict';

const mongoose = require('mongoose');
const UC = require('../upcoins');
const L = require('../live');
const { PRECIO_UC } = require('./acceso');

const r2 = n => Math.round(n * 100) / 100;
const PENDIENTE_MS = 2 * 60e3;   // una reserva más vieja que esto se considera interrumpida

function crear({ M, Usuario, LiveTx, logger = console, avisar = () => {} }) {
    const { Adquisicion } = M;

    async function recibo(usuario, ref) {
        const u = await Usuario.findOne({ usuario }).select('+academyCobros +comprasAplicadas').lean();
        return { existe: !!u, recibo: u?.academyCobros?.find(x => x.ref === ref), legado: (u?.comprasAplicadas || []).includes(ref) };
    }
    async function cancelarReserva(adq) {
        // La cancelación y el débito compiten por la MISMA referencia en el mismo documento.
        await Usuario.updateOne({ usuario: adq.usuario, 'academyCobros.ref': { $ne: adq.ref }, comprasAplicadas: { $ne: adq.ref } },
            { $push: { academyCobros: { ref: adq.ref, cancelado: true } } });
        return recibo(adq.usuario, adq.ref);
    }

    /** Termina una entrega a medias (ya cobrada). Idempotente. */
    async function completar(adq, cobro) {
        const set = { estado: 'activa', activadaEn: new Date() };
        if (cobro) set.cobro = cobro;
        else if (!adq.cobro?.deCompradas && !adq.cobro?.deGanadas) set.cobroDesconocido = true; // registro histórico: no inventar el origen del saldo
        try {
            await LiveTx.create({ tipo: 'curso', usuario: adq.usuario, monedas: adq.uc, usd: r2(adq.uc * L.MONEDA_USD), plataformaUsd: r2(adq.uc * L.MONEDA_USD), planId: `curso:${adq.cursoSlug}`, juegoId: String(adq.cursoId), metodo: 'upcoins', ref: adq.ref, estado: 'completada', acreditada: true });
        } catch (e) { if (e.code !== 11000) throw e; }
        const r = await Adquisicion.findOneAndUpdate({ _id: adq._id, estado: 'pendiente', ref: adq.ref }, { $set: set, $push: { cambios: { estado: 'activa', por: adq.usuario, nota: 'compra', fecha: new Date() } } }, { returnDocument: 'after' }).lean();
        return r || Adquisicion.findById(adq._id).lean();
    }

    /** Resuelve una reserva interrumpida: entrega si se cobró, libera si no. → adquisición resultante o null (liberada). */
    async function resolverPendiente(adq) {
        const estado = await cancelarReserva(adq);
        if (estado.recibo && !estado.recibo.cancelado) return completar(adq, { deCompradas: estado.recibo.deCompradas, deGanadas: estado.recibo.deGanadas });
        if (estado.legado) return completar(adq);
        if (!estado.recibo?.cancelado && estado.existe) throw new Error('No se pudo conciliar la reserva');
        const previo = adq.cambios?.length ? 'reembolsada' : null;
        if (previo) await Adquisicion.updateOne({ _id: adq._id, estado: 'pendiente', ref: adq.ref }, { $set: { estado: previo, ref: '', clave: '' } });
        else await Adquisicion.deleteOne({ _id: adq._id, estado: 'pendiente', ref: adq.ref });
        return null;
    }

    // Paginación rotativa: un lote de históricos no debe bloquear los demás.
    let cursorCompras = null, cursorReembolsos = null, recuperando = false;
    async function recuperar() {
        if (recuperando) return 0;
        recuperando = true;
        let n = 0;
        try {
            const viejas = await Adquisicion.find({ estado: 'pendiente', fecha: { $lt: new Date(Date.now() - PENDIENTE_MS) }, ...(cursorCompras ? { _id: { $gt: cursorCompras } } : {}) }).sort({ _id: 1 }).limit(100).lean();
            cursorCompras = viejas.length === 100 ? viejas[viejas.length-1]._id : null;
            for (const a of viejas) { await resolverPendiente(a).catch(e => logger.warn?.(`[academy] recuperar ${a._id}: ${e.message}`)); n++; }
            const reembolsos = await Adquisicion.find({ estado: 'reembolsoPendiente', ...(cursorReembolsos ? { _id: { $gt: cursorReembolsos } } : {}) }).sort({ _id: 1 }).limit(100).lean();
            cursorReembolsos = reembolsos.length === 100 ? reembolsos[reembolsos.length-1]._id : null;
            for (const a of reembolsos) { try { await finalizarReembolso(a); n++; } catch (e) { logger.warn?.(`[academy] recuperar reembolso ${a._id}: ${e.message}`); } }
            return n;
        } finally { recuperando = false; }
    }

    /**
     * Compra. → { estado: 'adquirido'|'ya_adquirido', adquisicion, upcoins } o lanza { status, message }.
     * `curso` = documento publicado del curso.
     */
    async function comprar({ usuario, curso, clave }) {
        const falla = (status, message, code) => Object.assign(new Error(message), { status, code });
        if (!curso?.p || curso.estado !== 'publicado') throw falla(404, 'Este curso no está disponible');
        const u = await Usuario.findOne({ usuario }).select('listaNegraAdmin suspendido emailVerificado').lean();
        if (!u || u.suspendido) throw falla(403, 'Tu cuenta no puede hacer compras');
        if (u.listaNegraAdmin) throw falla(403, 'Tu cuenta no puede hacer pagos');

        const ref = `curso:${new mongoose.Types.ObjectId()}`;
        let adq;
        try {
            adq = (await Adquisicion.create({ usuario, cursoId: curso._id, cursoSlug: curso.slug, estado: 'pendiente', uc: PRECIO_UC, ref, clave })).toObject();
        } catch (e) {
            if (e.code !== 11000) throw e;
            let ex = await Adquisicion.findOne({ usuario, cursoId: curso._id }).lean();
            if (ex?.estado === 'pendiente' && Date.now() - new Date(ex.fecha) > PENDIENTE_MS) ex = (await resolverPendiente(ex)) || await Adquisicion.findOne({ usuario, cursoId: curso._id }).lean();
            if (ex?.estado === 'activa') return { estado: 'ya_adquirido', adquisicion: ex };
            if (ex?.estado === 'reembolsoPendiente') throw falla(409, 'Tu reembolso está en proceso. Inténtalo más tarde.', 'REEMBOLSO_PENDIENTE');
            if (ex?.estado === 'suspendida') throw falla(409, 'Tu acceso a este curso está suspendido. Escríbenos desde «Reportar un problema».', 'SUSPENDIDA');
            if (ex?.estado === 'pendiente') throw falla(409, 'Ya hay una compra de este curso en curso. Espera unos segundos.', 'EN_CURSO');
            // Reembolsada antes (o liberada ahora): se reutiliza el mismo documento
            adq = await Adquisicion.findOneAndUpdate({ usuario, cursoId: curso._id, estado: { $in: ['reembolsada'] } },
                { $set: { estado: 'pendiente', origen: 'compra', cobroDesconocido: false, uc: PRECIO_UC, ref, clave, fecha: new Date(), cobro: { deCompradas: 0, deGanadas: 0 } } }, { returnDocument: 'after' }).lean();
            if (!adq) {
                try { adq = (await Adquisicion.create({ usuario, cursoId: curso._id, cursoSlug: curso.slug, estado: 'pendiente', uc: PRECIO_UC, ref, clave })).toObject(); }
                catch (e2) { if (e2.code === 11000) throw falla(409, 'Ya hay una compra de este curso en curso. Espera unos segundos.', 'EN_CURSO'); throw e2; }
            }
        }

        const liberar = () => resolverPendiente(adq);

        const cobro = await UC.cobrar(Usuario, usuario, PRECIO_UC, { ref });
        if (!cobro) {
            const fin = await liberar();
            if (fin?.estado === 'activa' && fin.ref === ref) return { estado: 'adquirido', adquisicion: fin };
            const motivo = await UC.motivoSinSaldo(Usuario, usuario, PRECIO_UC);
            throw falla(/cuenta no puede/.test(motivo) ? 403 : /retiro pendiente/.test(motivo) ? 409 : 402, motivo, 'SALDO');
        }
        try {
            await Adquisicion.updateOne({ _id: adq._id, ref }, { $set: { cobro } });
            const fin = await completar({ ...adq, cobro }, cobro);
            if (fin?.estado !== 'activa' || fin.ref !== ref) throw new Error('no se pudo activar');
            const yo = await Usuario.findOne({ usuario }).select('monedas saldo solicitudPagoPendiente').lean();
            logger.info?.(`[academy] @${usuario} compró «${curso.p.titulo}» por ${PRECIO_UC} UC`);
            avisar(usuario, 'Academy', `🎓 Ya tienes «${curso.p.titulo}» para siempre, con todas sus actualizaciones. ¡A aprender!`);
            return { estado: 'adquirido', adquisicion: fin, upcoins: UC.saldoUC(yo || {}) };
        } catch (e) {
            logger.error?.(`[academy] compra @${usuario} ${curso.slug}: ${e.message}`);
            // ¿Se llegó a activar? Entonces no se devuelve nada.
            const ahora = await Adquisicion.findById(adq._id).lean();
            if (ahora?.estado === 'activa' && ahora.ref === ref) return { estado: 'adquirido', adquisicion: ahora };
            // El recibo persistente permite completar el acceso tras un fallo ambiguo.
            // Nunca devolver mientras otra petición pueda estar activando la misma referencia.
            throw falla(503, 'La compra está pendiente de conciliación. No vuelvas a pagar; se recuperará el acceso.', 'EN_CURSO');
        }
    }

    /** Completar un reembolso recuperable. La marca y el crédito se escriben juntos. */
    async function finalizarReembolso(adq) {
        if (!adq.ref || adq.cobroDesconocido) throw new Error('Reembolso sin desglose verificable: requiere conciliación manual');
        const compradas = Number(adq.cobro?.deCompradas || 0), ganadas = Number(adq.cobro?.deGanadas || 0);
        if (!Number.isFinite(compradas) || !Number.isFinite(ganadas) || compradas < 0 || ganadas < 0 || Math.abs(compradas + ganadas - adq.uc) > 0.0001)
            throw new Error('Desglose de cobro incoherente: requiere conciliación manual');
        if (!(await LiveTx.exists({ ref: adq.ref, usuario: adq.usuario, tipo: 'curso' }))) throw new Error('Transacción original no encontrada: requiere conciliación');
        const marca = 'reembolso:' + adq.ref;
        const r = await Usuario.updateOne({ usuario: adq.usuario, academyReembolsos: { $ne: marca } }, {
            $inc: { monedas: compradas, saldo: Math.round(ganadas * UC.UC_USD * 10000) / 10000 },
            $addToSet: { academyReembolsos: marca }
        });
        if (!r.matchedCount && !(await Usuario.exists({ usuario: adq.usuario, academyReembolsos: marca })))
            throw new Error('No se pudo acreditar el reembolso');
        const tx = await LiveTx.updateOne({ ref: adq.ref }, { $set: { estado: 'revertida' } });
        if (!tx.matchedCount) throw new Error('No se encontró la transacción original; requiere conciliación');
        const fin = await Adquisicion.findOneAndUpdate({ _id: adq._id, ref: adq.ref, estado: 'reembolsoPendiente' },
            { $set: { estado: 'reembolsada' }, $push: { cambios: { estado: 'reembolsada', por: adq.por, nota: adq.nota, fecha: new Date() } } }, { returnDocument: 'after' }).lean();
        if (fin) {
            avisar(adq.usuario, 'Academy', `↩️ Te devolvimos ${adq.uc} UpCoins del curso «${adq.cursoSlug}». Tu progreso se conserva.`);
            logger.info?.(`[academy] reembolso ${adq.ref} completado`);
        }
        return fin || Adquisicion.findById(adq._id).lean();
    }

    async function reembolsar({ id, por, nota }) {
        if (await Adquisicion.exists({ _id:id, cobroDesconocido:true, estado:{$in:['activa','suspendida']} })) throw Object.assign(new Error('El cobro histórico requiere conciliación manual del desglose'),{status:409});
        const adq = await Adquisicion.findOneAndUpdate({ _id: id, estado: { $in: ['activa', 'suspendida'] }, origen: 'compra', cobroDesconocido: { $ne: true } },
            { $set: { estado: 'reembolsoPendiente', nota: String(nota || '').slice(0, 300), por } }, { returnDocument: 'after' }).lean()
            || await Adquisicion.findOne({ _id: id, estado: 'reembolsoPendiente', origen: 'compra' }).lean();
        return adq ? finalizarReembolso(adq) : null;
    }

    /** Suspender / reactivar (contracargos, fraude, error). No mueve dinero. */
    async function cambiarEstado({ id, estado, por, nota }) {
        const desde = estado === 'suspendida' ? 'activa' : 'suspendida';
        return Adquisicion.findOneAndUpdate({ _id: id, estado: desde }, { $set: { estado, nota: String(nota || '').slice(0, 300), por }, $push: { cambios: { estado, por, nota: String(nota || '').slice(0, 300), fecha: new Date() } } }, { returnDocument: 'after' }).lean();
    }

    /** Acceso de cortesía (admin): sin cobro, no reembolsable. */
    async function cortesia({ usuario, curso, por, nota }) {
        const ex = await Adquisicion.findOne({ usuario, cursoId: curso._id }).lean();
        if (ex?.estado === 'activa') return ex;
        if (ex && ex.estado !== 'reembolsada') throw Object.assign(new Error('Hay una compra o reembolso en curso; resuélvelo antes de conceder cortesía'), { status: 409 });
        const datos = { estado: 'activa', origen: 'cortesia', uc: 0, cobro: { deCompradas: 0, deGanadas: 0 }, ref: '', nota: String(nota || '').slice(0, 300), por, activadaEn: new Date() };
        return Adquisicion.findOneAndUpdate({ usuario, cursoId: curso._id, estado: 'reembolsada' }, { $set: { ...datos, cursoSlug: curso.slug }, $push: { cambios: { estado: 'activa', por, nota: 'cortesía', fecha: new Date() } } }, { upsert: true, returnDocument: 'after' }).lean();
    }

    /**
     * Contracargo o reembolso de un paquete de UpCoins (rutas/tienda.js → revertir): los cursos pagados
     * con UpCoins comprados quedan suspendidos hasta que el equipo lo revise. Nada se borra.
     */
    async function alRevertirCompra(tx) {
        if (!tx?.usuario || tx.tipo !== 'compra') return 0;
        const r = await Adquisicion.updateMany({ usuario: tx.usuario, estado: 'activa', origen: 'compra', 'cobro.deCompradas': { $gt: 0 } },
            { $set: { estado: 'suspendida', nota: 'Contracargo de UpCoins: pendiente de revisión', por: 'sistema' }, $push: { cambios: { estado: 'suspendida', por: 'sistema', nota: `contracargo ${tx.captureId || ''}`, fecha: new Date() } } });
        if (r.modifiedCount) logger.warn?.(`[academy] ${r.modifiedCount} curso(s) de @${tx.usuario} suspendidos por contracargo`);
        return r.modifiedCount;
    }

    return { comprar, reembolsar, cambiarEstado, cortesia, recuperar, resolverPendiente, alRevertirCompra };
}

module.exports = { crear, PENDIENTE_MS };
