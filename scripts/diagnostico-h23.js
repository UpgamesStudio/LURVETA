#!/usr/bin/env node
/**
 * Shield H23 · diagnóstico de datos históricos (SOLO LECTURA, dry-run). No escribe nada ni tiene modo «aplicar»:
 * cualquier reclasificación de saldos existentes exige aprobación expresa del propietario y revisión legal/financiera
 * (docs/shield/h23-economia.md). Solo cifras agregadas: no imprime usuarios, correos ni importes por persona.
 *
 * Qué responde:
 *  - Cuánto de lo abonado a creadores viene de pagos entre usuarios (regalos, Super Chat, apoyos, accesos, pase) por
 *    tipo y por método, y cuánto de eso tiene procedencia registrada (pagoUc, desde H23) o es de origen no atribuible.
 *  - Cuántas cuentas tienen saldo retirable y una cota superior de la parte de ese saldo que vino de fuentes no
 *    publicitarias ya liberadas (no se puede saber cuánto de eso sigue en el saldo y cuánto ya se gastó o retiró).
 *  - Impacto de una hipotética reclasificación (cota superior) y su reversión: no se ejecuta.
 *
 * Uso (contra una copia o staging, nunca como prueba intrusiva en producción):
 *   MONGODB_URI=mongodb://… node scripts/diagnostico-h23.js [--json salida.json]
 */
'use strict';

const NO_PUBLICIDAD = { tipo: { $in: ['regalo', 'acceso'] }, estado: { $ne: 'revertida' } };
const r2 = n => Math.round((n || 0) * 100) / 100;
const CONOCIDOS = ['pase', 'tarjeta_mp', 'tarjeta_paypal', 'paypal'];

async function diagnostico(db) {
    const T = db.collection('live_transacciones'), U = db.collection('usuarios');
    const porOrigen = await T.aggregate([
        { $match: NO_PUBLICIDAD },
        { $group: {
            _id: { tipo: '$tipo', metodo: { $ifNull: ['$metodo', ''] }, regalo: { $cond: [{ $in: ['$regaloId', ['apoyo', 'apoyo-blog', 'superchat']] }, '$regaloId', { $cond: [{ $eq: ['$tipo', 'regalo'] }, 'regalo', ''] }] } },
            n: { $sum: 1 }, creadorUsd: { $sum: '$creadorUsd' },
            // Procedencia conocida: registrada desde H23 (pagoUc) o implícita en el método (pase = suscripción; tarjeta)
            conProcedencia: { $sum: { $cond: [{ $or: [{ $ifNull: ['$pagoUc', false] }, { $in: ['$metodo', CONOCIDOS] }] }, 1, 0] } },
            retirableUsd: { $sum: { $ifNull: ['$retirableUsd', '$creadorUsd'] } },
            noRetirableUc: { $sum: { $ifNull: ['$creadorUc', 0] } },
            liberadoUsd: { $sum: { $cond: [{ $eq: ['$estado', 'liberada'] }, { $ifNull: ['$retirableUsd', '$creadorUsd'] }, 0] } },
            retenidoUsd: { $sum: { $cond: [{ $eq: ['$estado', 'retenida'] }, { $ifNull: ['$retirableUsd', '$creadorUsd'] }, 0] } },
        } },
        { $sort: { '_id.tipo': 1, '_id.metodo': 1 } },
    ]).toArray();
    // Por cuenta (sin identificarla): ingresos no publicitarios liberados frente a su saldo actual
    const porCuenta = await T.aggregate([
        { $match: { ...NO_PUBLICIDAD, estado: 'liberada' } },
        { $group: { _id: '$destinatario', liberadoUsd: { $sum: { $ifNull: ['$retirableUsd', '$creadorUsd'] } } } },
        { $lookup: { from: 'usuarios', localField: '_id', foreignField: 'usuario', as: 'u', pipeline: [{ $project: { _id: 0, saldo: 1 } }] } },
        { $project: { _id: 0, liberadoUsd: 1, saldo: { $ifNull: [{ $first: '$u.saldo' }, 0] } } },
        { $project: { liberadoUsd: 1, saldo: 1, cota: { $min: ['$liberadoUsd', '$saldo'] } } },
        { $group: { _id: null, cuentas: { $sum: 1 }, conSaldo: { $sum: { $cond: [{ $gt: ['$saldo', 0] }, 1, 0] } }, cotaUsd: { $sum: '$cota' }, liberadoUsd: { $sum: '$liberadoUsd' } } },
    ]).toArray();
    const [saldos] = await U.aggregate([{ $group: { _id: null, cuentasConSaldo: { $sum: { $cond: [{ $gt: ['$saldo', 0] }, 1, 0] } }, saldoUsd: { $sum: { $ifNull: ['$saldo', 0] } }, retenidoUsd: { $sum: { $ifNull: ['$saldoRetenido', 0] } } } }]).toArray();
    const c = porCuenta[0] || { cuentas: 0, conSaldo: 0, cotaUsd: 0, liberadoUsd: 0 };
    const total = porOrigen.reduce((a, x) => ({ n: a.n + x.n, con: a.con + x.conProcedencia }), { n: 0, con: 0 });
    return {
        generado: new Date().toISOString(),
        soloLectura: true,
        origenes: porOrigen.map(x => ({ ...x._id, n: x.n, creadorUsd: r2(x.creadorUsd), retirableUsd: r2(x.retirableUsd), noRetirableUc: r2(x.noRetirableUc), liberadoUsd: r2(x.liberadoUsd), retenidoUsd: r2(x.retenidoUsd), conProcedencia: x.conProcedencia })),
        procedencia: { registros: total.n, conProcedencia: total.con, sinProcedencia: total.n - total.con },
        saldos: { cuentasConSaldo: saldos?.cuentasConSaldo || 0, saldoUsd: r2(saldos?.saldoUsd), retenidoUsd: r2(saldos?.retenidoUsd) },
        cotaNoPublicitaria: { cuentas: c.cuentas, cuentasConSaldo: c.conSaldo, liberadoUsd: r2(c.liberadoUsd), cotaEnSaldoUsd: r2(c.cotaUsd) },
        reclasificacion: {
            ejecutada: false,
            nota: 'Cota superior: el saldo es un solo número y no registra qué parte vino de cada fuente; lo liberado pudo gastarse o retirarse. Una reclasificación necesitaría un criterio aprobado (p. ej. FIFO), aviso a los creadores y revisión legal. Reversión: guardar antes, por cuenta, saldo y monedas, y restaurarlos con la misma clave de operación.',
        },
    };
}

if (require.main === module) {
    (async () => {
        const uri = process.env.MONGODB_URI;
        if (!uri) { console.error('Falta MONGODB_URI'); process.exit(2); }
        const { MongoClient } = require('mongodb');
        const cli = await MongoClient.connect(uri, { readPreference: 'secondaryPreferred' });
        try {
            const r = await diagnostico(cli.db());
            const i = process.argv.indexOf('--json');
            if (i > 0) require('fs').writeFileSync(process.argv[i + 1], JSON.stringify(r, null, 2));
            console.log(JSON.stringify(r, null, 2));
        } finally { await cli.close(); }
    })().catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { diagnostico };
