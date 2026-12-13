#!/usr/bin/env node
/**
 * Lurveta Shield — ¿qué clave (kid) protege cada dato cifrado? Solo lectura, solo conteos.
 * Antes de retirar una clave antigua de SHIELD_KEYS tras una rotación, su conteo debe ser 0 en todos los campos
 * (recifrar con scripts/shield/migrar-2fa.js --apply y migrar-cobros.js --apply; los mensajes caducan solos a los 90 días).
 * Uso: MONGODB_URI=… node scripts/shield/claves-en-uso.js
 */
'use strict';
const CAMPOS = [['two_factor', 'secret'], ['usuarios', 'cobro.cifrado'], ['usuarios', 'solicitudPagoCreacion.datosCobro'], ['pagos', 'datosCobro'], ['mensajes', 'texto'], ['mensajes', 'replyTo.texto']];

async function contar(db) {
    const r = {};
    for (const [col, campo] of CAMPOS) {
        const filas = await db.collection(col).aggregate([
            { $match: { [campo]: { $type: 'string', $ne: '' } } },
            { $group: { _id: { $cond: [{ $regexMatch: { input: `$${campo}`, regex: /^sh1\./ } }, { $arrayElemAt: [{ $split: [`$${campo}`, '.'] }, 1] }, '(sin Shield: en claro o formato anterior)'] }, n: { $sum: 1 } } },
        ]).toArray();
        r[`${col}.${campo}`] = Object.fromEntries(filas.map(f => [f._id, f.n]));
    }
    return r;
}

if (require.main === module) {
    require('dotenv').config();
    (async () => {
        if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI');
        const cli = await require('mongodb').MongoClient.connect(process.env.MONGODB_URI);
        try { console.log(JSON.stringify(await contar(cli.db()), null, 2)); } finally { await cli.close(); }
    })().catch(e => { console.error('claves-en-uso: ' + e.message); process.exit(1); });
}
module.exports = contar;
