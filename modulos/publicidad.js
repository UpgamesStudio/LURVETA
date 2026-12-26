/**
 * Ingresos por publicidad PENDIENTES de conciliar (Shield Fase D) — solo histórico.
 *
 * La red de anuncios que se usó no enviaba a
 * Lurveta ninguna confirmación de servidor por impresión: lo único que sabe el servidor es que el navegador pasó la
 * espera de la página puente (o del blog) con un ticket válido. Eso NO es un ingreso confirmado. Por eso lo que un
 * creador gana por publicidad ya no entra directo a `saldo` (retirable): se apunta aquí, por creador y día (UTC), y
 * solo pasa a `saldo` cuando un administrador concilia ese día con el informe del proveedor.
 *
 *   publicidad_pendiente  { usuario, dia, usd, n, estado: 'pendiente'|'conciliado', liberadoUsd, anuladoUsd }
 *   publicidad_informes   { _id: 'AAAA-MM-DD', impresiones, ingresoUsd, fuente, admin, fecha, visualizaciones, factor, completo }
 *
 * Conciliar un día: factor = min(1, impresiones del proveedor / visualizaciones apuntadas). Cada creador recibe
 * usd × factor; el resto se anula (publicidad que el proveedor no registró). Un día se concilia una sola vez y cada
 * abono es de entrega única (marca `pub:<id del apunte>` en comprasAplicadas), así que reintentar tras un corte no duplica.
 *
 * CORTE PUBLICITARIO: Lurveta ya no muestra publicidad, así que no se apunta nada nuevo (se retiró `abonar`).
 * Este módulo queda solo para consultar y conciliar las obligaciones HISTÓRICAS ya apuntadas; no se borran.
 */
'use strict';
const mongoose = require('mongoose');
const UC = require('./upcoins');

const r6 = n => Math.round(n * 1e6) / 1e6;   // una visualización vale fracciones de centavo: 6 decimales
const pendientes = () => mongoose.connection.collection('publicidad_pendiente');
const informes = () => mongoose.connection.collection('publicidad_informes');
// Último día en que un anuncio generó dinero. Después, las estadísticas siguen contando descargas y apoyos, que no son publicidad
const ULTIMO_DIA = '2026-12-18';
const activa = (env = process.env) => env.PUBLICIDAD_PENDIENTE !== '0';
const hoy = () => new Date().toISOString().slice(0, 10);

/** US$ de publicidad que el creador tiene sin conciliar. */
async function pendienteDe(usuario) {
    const [t] = await pendientes().aggregate([{ $match: { usuario, estado: 'pendiente' } }, { $group: { _id: null, usd: { $sum: '$usd' } } }]).toArray();
    return r6(t?.usd || 0);
}

/** Días con importes pendientes (para el panel) y los últimos informes registrados. */
async function resumen() {
    const [dias, ultimos] = await Promise.all([
        pendientes().aggregate([{ $match: { estado: 'pendiente' } }, { $group: { _id: '$dia', visualizaciones: { $sum: '$n' }, usd: { $sum: '$usd' }, creadores: { $sum: 1 } } }, { $sort: { _id: 1 } }, { $limit: 120 }]).toArray(),
        informes().find({}).sort({ _id: -1 }).limit(15).toArray(),
    ]);
    return { activa: activa(), hoy: hoy(), dias: dias.map(d => ({ dia: d._id, visualizaciones: d.visualizaciones, usd: r6(d.usd), creadores: d.creadores })), informes: ultimos.map(({ _id, ...i }) => ({ dia: _id, ...i })) };
}

/** Libera lo pendiente de un día ya informado. Reanudable: cada creador se abona una sola vez. */
async function liberar(Usuario, dia) {
    // El factor se fija una vez (con las visualizaciones de ese momento) para que un reintento reparta lo mismo
    if (!(await informes().findOne({ _id: dia, factor: { $exists: true } }))) {
        const inf = await informes().findOne({ _id: dia });
        if (!inf) return null;
        const [t] = await pendientes().aggregate([{ $match: { dia } }, { $group: { _id: null, n: { $sum: '$n' } } }]).toArray();
        const n = t?.n || 0;
        await informes().updateOne({ _id: dia, factor: { $exists: false } }, { $set: { visualizaciones: n, factor: n ? Math.min(1, inf.impresiones / n) : 0 } });
    }
    const inf = await informes().findOne({ _id: dia });
    let liberadoUsd = 0, anuladoUsd = 0, creadores = 0;
    for await (const p of pendientes().find({ dia, estado: 'pendiente' })) {
        // Cuenta borrada o en lista negra por fraude: no cobra lo pendiente, se anula
        const cuenta = await Usuario.findOne({ usuario: p.usuario }).select('listaNegraAdmin').lean();
        const paga = cuenta && !cuenta.listaNegraAdmin ? r6(p.usd * inf.factor) : 0;
        const marca = `pub:${p._id}`;   // entrega única por apunte
        // shortcut: la marca vive en las últimas 50 de comprasAplicadas; un reintento meses después de un corte podría no verla. Pasar a un apunte propio si se concilia con mucho retraso.
        if (paga > 0) await Usuario.updateOne({ usuario: p.usuario, comprasAplicadas: { $ne: marca } }, { $inc: { saldo: paga }, $push: UC.pushCompra(marca) });
        await pendientes().updateOne({ _id: p._id, estado: 'pendiente' }, { $set: { estado: 'conciliado', liberadoUsd: paga, anuladoUsd: r6(p.usd - paga) } });
        liberadoUsd += paga; anuladoUsd += p.usd - paga; creadores++;
    }
    await informes().updateOne({ _id: dia }, { $set: { completo: true } });
    return { dia, factor: inf.factor, visualizaciones: inf.visualizaciones, impresiones: inf.impresiones, creadores, liberadoUsd: r6(liberadoUsd), anuladoUsd: r6(anuladoUsd) };
}

/**
 * Registra el informe del proveedor para un día cerrado y libera lo pendiente. Un día ya informado no se vuelve a
 * informar con otras cifras: repetir la llamada solo termina una liberación que quedó a medias.
 */
async function conciliar(Usuario, { dia, impresiones, ingresoUsd, fuente, admin }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) throw new Error('Día no válido (AAAA-MM-DD)');
    if (dia >= hoy()) throw new Error('Solo se concilian días ya cerrados (UTC)');
    if (!Number.isInteger(impresiones) || impresiones < 0) throw new Error('Impresiones no válidas');
    if (ingresoUsd != null && !(Number(ingresoUsd) >= 0)) throw new Error('Ingreso no válido');
    let repetido = false;
    try {
        await informes().insertOne({ _id: dia, impresiones, ingresoUsd: ingresoUsd == null ? null : Number(ingresoUsd), fuente: String(fuente || '').slice(0, 200), admin: admin || null, fecha: new Date() });
    } catch (e) { if (e.code !== 11000) throw e; repetido = true; }
    return { ...(await liberar(Usuario, dia)), repetido };
}

/** Al arrancar: termina las liberaciones que un reinicio dejó a medias. */
async function reanudar(Usuario, logger) {
    for (const i of await informes().find({ completo: { $ne: true } }).toArray()) {
        const r = await liberar(Usuario, i._id);
        logger?.warn?.(`[publicidad] conciliación del ${i._id} reanudada: US$${r.liberadoUsd} liberados a ${r.creadores} creadores`);
    }
}

module.exports = { ULTIMO_DIA, activa, pendienteDe, resumen, conciliar, liberar, reanudar };
