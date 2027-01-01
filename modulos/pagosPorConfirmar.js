/**
 * modulos/pagosPorConfirmar.js — Cada cobro con dinero queda anotado ANTES de pedirlo y se borra cuando se sabe cómo terminó.
 *
 *  - Si la pasarela o el banco todavía no contestan, el servidor vuelve a preguntar por su cuenta, sin depender del aviso, también
 *    después de reiniciarse. Si el pago pasó, lo entrega; la entrega es única por referencia (LiveTx.ref).
 *  - Mientras tanto no se cobra otra vez lo mismo (misma cuenta y mismo producto). Otro producto sí se puede comprar.
 *  - Nadie queda esperando para siempre: pasado el tope se puede volver a pagar, y el pago sin respuesta queda en el panel.
 *
 * Estados: en_curso → (se borra) | pendiente (lo revisa el banco) | aprobada (se entregó y falta decírselo a la persona).
 */
'use strict';
const mongoose = require('mongoose');

const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA;
const BUSCAR = 10 * MIN;        // si la pasarela contesta que ese cobro no existe, se espera esto antes de darlo por no hecho
const TOPE = { en_curso: HORA, pendiente: 3 * DIA };   // hasta cuándo impide volver a pagar lo mismo
const DECIR = 30 * MIN;         // lo entregado por su cuenta se recuerda esto, para decirlo si vuelve a tocar pagar
const FIN = 30 * DIA;           // después ya no se pregunta más; queda en el panel

const M = mongoose.models.PagoPorConfirmar || mongoose.model('PagoPorConfirmar', new mongoose.Schema({
    _id: String,                                       // mp:<intento> | paypal:<orden>
    usuario: String, titular: String,                  // `usuario` sigue a la cuenta si cambia de nombre; `titular` es el que conoce la pasarela
    producto: String, usd: Number, via: String, referencia: String, orden: String,
    estado: { type: String, default: 'en_curso' }, bloquea: { type: Boolean }, avisar: { type: Boolean }, doble: { type: Boolean },
    creado: Date, revisarEn: Date, hasta: Date,
}, { collection: 'pagos_por_confirmar', versionKey: false })
    .index({ usuario: 1, producto: 1 }, { unique: true, partialFilterExpression: { bloquea: true } })
    .index({ revisarEn: 1 }));

const hora = f => new Date(f).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const faltan = f => { const m = Math.max(1, Math.ceil((+new Date(f) - Date.now()) / MIN)); return `${m} minuto${m === 1 ? '' : 's'}`; };
/** Lo que se le dice a la persona. `libreEn`: desde cuándo podrá volver a pagar lo mismo si no se resuelve antes. */
const FRASE = {
    ahora: () => 'Estamos confirmando tu pago. No pagues otra vez: puedes seguir con lo tuyo y, si pasó, te llega solo en unos minutos. Si no pasó, en unos 10 minutos podrás usar otro medio.',
    en_curso: f => `Estamos confirmando tu pago anterior y no te cobramos otra vez. Puedes seguir con lo tuyo: si pasó, te llega solo. Si no pasó, podrás usar otro medio en ${faltan(f)}.`,
    pendiente: f => `Tu pago anterior de esto mismo sigue en revisión y no te cobramos otra vez. Puedes seguir con lo tuyo: te llega solo apenas lo aprueben. Si no responden, podrás volver a pagarlo desde el ${hora(f)}.`,
    aprobada: () => 'Tu pago anterior sí pasó y ya lo tienes. No te cobramos otra vez. Si quieres comprar más, vuelve a tocar pagar.',
};
const fallo = (estado, libreEn) => Object.assign(new Error(FRASE[estado](libreEn)), { status: estado === 'ahora' ? 503 : 409, code: { ahora: 'PAGO_POR_CONFIRMAR', en_curso: 'PAGO_POR_CONFIRMAR', pendiente: 'PAGO_PENDIENTE', aprobada: 'YA_PAGADA' }[estado] });

/**
 * @param {object} d { buscarMP(referencia) → pagos|null, aplicarPagoMP(pago) → { estado }, ordenPayPal(id) → { estado, captura }|null,
 *   completarPayPal(id, titular), entregado(ref) → boolean, veces(usuario, producto, desde) → cuántas entregas, evento(tipo, usuario, detalle), logger, ahora? }
 */
function crear(d) {
    const ahora = d.ahora || (() => new Date());
    // El candado es el índice único de la base, no este proceso. Sin él no se cobra: se intenta crear otra vez en cada pago
    let listo = null; const indices = () => (listo = listo || M.createIndexes().catch(e => { listo = null; d.logger.error(`[pagos] sin el índice de pagos_por_confirmar no se cobra: ${e.message}`); throw e; }));
    const cerrar = id => M.deleteOne({ _id: id });
    const poner = (id, set, quitar = []) => M.updateOne({ _id: id }, { $set: set, ...(quitar.length ? { $unset: Object.fromEntries(quitar.map(k => [k, 1])) } : {}) });

    async function verMP(c) {
        const l = await d.buscarMP(c.referencia);
        if (!l) throw new Error('Mercado Pago no respondió la búsqueda');
        const pagados = l.filter(p => p.status === 'approved');
        if (pagados.length) { const r = []; for (const p of pagados) r.push((await d.aplicarPagoMP(p)).estado); return r.includes('aprobada') ? 'aprobada' : r.includes('revision') || r.includes('ajena') ? 'revision' : 'no'; }
        if (l.some(p => ['pending', 'in_process', 'authorized', 'in_mediation'].includes(p.status))) return 'pendiente';
        return l.length ? 'no' : 'nada';
    }
    async function verPayPal(c) {
        const o = await d.ordenPayPal(c.orden);
        if (!o) throw new Error('PayPal no respondió la consulta');
        if (o.captura === 'PENDING') return 'pendiente';
        if (['DECLINED', 'FAILED', 'REFUNDED'].includes(o.captura) || o.estado === 'VOIDED') return 'no';   // rechazado o ya devuelto: resuelto
        if (o.captura === 'PARTIALLY_REFUNDED') return 'revision';   // como en Mercado Pago: no se entrega y queda en el panel
        if (o.estado !== 'COMPLETED') return 'nada';   // no se llegó a cobrar
        await d.completarPayPal(c.orden, c.titular);
        if (!(await d.entregado(`paypal:${c.orden}`))) throw new Error('pagado y sin entregar todavía');
        return 'aprobada';
    }

    /** Pregunta a la pasarela cómo quedó y, si pasó, entrega. → el registro como queda (`estado: 'no'` si no hubo cobro). Nunca lanza por la pasarela. */
    async function conciliar(c) {
        const t = +ahora(), edad = t - +new Date(c.creado);
        if (c.estado === 'aprobada') { if (t > +new Date(c.hasta)) { await cerrar(c._id); return { ...c, estado: 'no', bloquea: false }; } return c; }
        let r = null;
        try { r = c.via === 'lurs' ? 'nada' : c.via === 'mp' ? await verMP(c) : await verPayPal(c); }   // los Lurs a medias los resuelve modulos/upcoins.js
        catch (e) { d.logger.warn(`[pagos] ${c._id}: sin confirmar todavía (${e.message}); se vuelve a preguntar`); }
        if (r === 'aprobada') {
            // Ya se le había dejado pagar otra vez y lo hizo: recibe los dos, y el panel lo dice por si pide devolución
            const doble = !!c.avisar && await d.veces(c.usuario, c.producto, c.creado) > 1, hasta = new Date(t + (doble ? FIN : DECIR));
            await poner(c._id, { estado: 'aprobada', hasta, revisarEn: new Date(+hasta + MIN), ...(doble ? { doble } : {}) }, doble ? [] : ['avisar']);
            d.logger.info(`[pagos] ${c._id}: confirmado y entregado sin esperar el aviso`);
            return { ...c, estado: 'aprobada', hasta };
        }
        if (r === 'no' || (r === 'nada' && edad > BUSCAR && c.estado !== 'pendiente')) { await cerrar(c._id); return { ...c, estado: 'no', bloquea: false }; }
        const estado = r === 'pendiente' ? 'pendiente' : c.estado, soltar = r === 'revision' || edad > TOPE[estado];
        const espera = edad < 20 * MIN ? MIN : edad < 6 * HORA ? 10 * MIN : edad < 7 * DIA ? HORA : 12 * HORA, sigue = r !== 'revision' && edad < FIN;
        await poner(c._id, { estado, ...(sigue ? { revisarEn: new Date(t + espera) } : {}), ...(soltar ? { avisar: true } : {}) }, [...(soltar ? ['bloquea'] : []), ...(sigue ? [] : ['revisarEn'])]);
        if (soltar && !c.avisar) { d.evento('pago: sin confirmar por la pasarela', c.usuario, `${c.producto} · ${c._id} · revisar en la pasarela`); d.logger.error(`[pagos] ${c._id}: la pasarela no confirmó a tiempo; queda en el panel`); }
        return { ...c, estado, bloquea: c.bloquea && !soltar, libreEn: new Date(t - edad + (r === 'nada' && estado === 'en_curso' ? BUSCAR : TOPE[estado])) };
    }

    /** ¿Hay un cobro anterior de esto mismo sin resolver? Lo mira ya en la pasarela y, si sigue así, lanza con lo que hay que decirle. */
    async function libre(usuario, producto, salvo = '') {
        const previa = await M.findOne({ usuario, producto, bloquea: true }).lean();
        if (!previa || previa._id === salvo) return;
        const c = await conciliar(previa);
        if (c.estado === 'aprobada') { await cerrar(c._id); throw fallo('aprobada'); }
        if (c.bloquea) throw fallo(c.estado, c.libreEn);
    }
    /** Los cobros con dinero de esta cuenta, entre esos productos, que siguen sin resolver (también los que ya no impiden pagar), preguntando ya a la pasarela. */
    async function dudas(usuario, productos, salvo = '') {
        const r = [];
        for (const c of await M.find({ usuario, producto: { $in: productos }, _id: { $ne: salvo }, estado: { $in: ['en_curso', 'pendiente'] }, revisarEn: { $exists: true }, via: { $ne: 'lurs' } }).limit(10).lean()) { const x = await conciliar(c); if (x.estado !== 'no') r.push(x); }
        return r;
    }

    /** Anota el cobro que se va a pedir. Repetir el mismo intento (misma clave o misma orden) no es otro cobro. → true si es nuevo */
    async function abrir({ id, usuario, titular = usuario, producto, usd, via, referencia = '', orden = '' }) {
        await indices();
        for (let i = 0; i < 3; i++) {
            await libre(usuario, producto, id);
            const t = ahora();
            try { await M.create({ _id: id, usuario, titular, producto, usd, via, referencia, orden, estado: 'en_curso', bloquea: true, creado: t, revisarEn: new Date(+t + 2 * MIN) }); return true; }
            catch (e) { if (e?.code !== 11000) throw e; }
            if (await M.exists({ _id: id })) return false;
        }
        throw fallo('en_curso', +ahora() + BUSCAR);
    }
    const pendiente = id => poner(id, { estado: 'pendiente', revisarEn: new Date(+ahora() + 2 * MIN) });

    /** Lo que nadie está mirando. Cada registro se aparta antes de consultarlo: dos copias del servidor no preguntan por el mismo. */
    async function revisar(n = 30) {
        let k = 0;
        for (let i = 0; i < n; i++) {
            const t = ahora(), c = await M.findOneAndUpdate({ revisarEn: { $lte: t } }, { $set: { revisarEn: new Date(+t + 2 * MIN) } }, { sort: { revisarEn: 1 } }).lean();
            if (!c) break;
            if ((await conciliar(c)).estado === 'aprobada' && c.estado !== 'aprobada') k++;
        }
        return k;
    }
    return { abrir, cerrar, pendiente, libre, dudas, conciliar, revisar };
}

/** Para el panel: pagos que la pasarela no confirmó a tiempo, y los que al final pasaron cuando la persona ya había pagado otra vez (`doble`). */
const sinConfirmar = (desde = new Date(Date.now() - 90 * DIA)) => M.find({ avisar: true, creado: { $gte: desde } }).sort({ creado: -1 }).limit(20).lean();

module.exports = { crear, sinConfirmar, fallo, hora, Modelo: M, TOPE, BUSCAR, DECIR };
