#!/usr/bin/env node
/**
 * Lurveta Shield — comprueba el registro de auditoría (adminlogs): huecos en la numeración (registros borrados) y
 * sellos HMAC que no corresponden al contenido (registros alterados). Solo lectura.
 * Además, con --frases lista en dry-run (solo metadatos, nunca el detalle) y con --frases --apply limpia las frases de respaldo que versiones anteriores dejaron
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
            // Solo registros de la ruta del respaldo, con la frase en el detalle y SIN sello (los sellados son posteriores
            // a la corrección y ya no la contienen): nunca se toca un registro sellado ni ningún otro campo.
            const filtro = { accion: /\/admin\/empresa\/respaldo$/, detalle: /"frase"/, sello: { $exists: false } };
            const afectados = await col.find(filtro).project({ fecha: 1, admin: 1, estado: 1 }).sort({ fecha: 1 }).toArray();   // metadatos: sin `detalle`
            r.frasesEnClaro = afectados.length;
            r.registros = afectados.map(a => ({ id: String(a._id), fecha: a.fecha, admin: a.admin, estado: a.estado }));
            if (process.argv.includes('--apply')) {
                r.frasesLimpiadas = (await col.updateMany(filtro, { $set: { detalle: '[frase retirada del registro]' } })).modifiedCount;
                r.frasesRestantes = await col.countDocuments(filtro);
                // Verificación de metadatos: los mismos registros siguen ahí, con su fecha, admin y estado intactos
                const tras = await col.find({ _id: { $in: afectados.map(a => a._id) } }).project({ fecha: 1, admin: 1, estado: 1 }).sort({ fecha: 1 }).toArray();
                r.metadatosIntactos = JSON.stringify(tras) === JSON.stringify(afectados);
            } else r.modo = 'dry-run (sin cambios); añade --apply para limpiar';
        }
        console.log(JSON.stringify(r, null, 2));
        process.exitCode = r.huecos || r.alterados || r.frasesRestantes || r.metadatosIntactos === false ? 1 : 0;
    } finally { await mongoose.disconnect(); }
})().catch(e => { console.error('auditoria-verificar: ' + e.message); process.exit(1); });
