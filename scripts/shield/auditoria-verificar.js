#!/usr/bin/env node
/**
 * Lurveta Shield — comprueba el registro de auditoría (adminlogs): huecos en la numeración (registros borrados) y
 * sellos HMAC que no corresponden al contenido (registros alterados). Solo lectura.
 * Además, con --frases cuenta (y con --frases --apply limpia) las frases de respaldo que versiones anteriores dejaron
 * en claro en `detalle` (hallazgo D-12). Esos registros son anteriores al sellado: limpiarlos no rompe ningún sello.
 * Uso: MONGODB_URI=… SHIELD_KEYS=… SHIELD_HMAC_KEYS=… node scripts/shield/auditoria-verificar.js [--frases [--apply]]
 * Código de salida 1 si hay huecos o registros alterados.
 */
'use strict';
require('dotenv').config();
const mongoose = require('mongoose');

(async () => {
    if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI');
    await require('../../modulos/shield/cripto').iniciar();
    await mongoose.connect(process.env.MONGODB_URI);
    try {
        const col = mongoose.connection.collection('adminlogs');
        const r = await require('../../modulos/shield/auditoria').verificar(col);
        if (process.argv.includes('--frases')) {
            const filtro = { accion: /\/admin\/empresa\/respaldo$/, detalle: /"frase"/ };
            r.frasesEnClaro = await col.countDocuments(filtro);
            if (process.argv.includes('--apply')) r.frasesLimpiadas = (await col.updateMany(filtro, { $set: { detalle: '[frase retirada del registro]' } })).modifiedCount;
        }
        console.log(JSON.stringify(r, null, 2));
        process.exitCode = r.huecos || r.alterados ? 1 : 0;
    } finally { await mongoose.disconnect(); }
})().catch(e => { console.error('auditoria-verificar: ' + e.message); process.exit(1); });
