#!/usr/bin/env node
/**
 * Lurveta Shield — migra los registros 2FA anteriores a Shield:
 *   - semilla TOTP Base32 en claro → sobre AES-256-GCM (la MISMA semilla: los autenticadores siguen valiendo)
 *   - códigos de respaldo en claro → HMAC, conservando cuáles ya se usaron (no se reemiten)
 *   - rotación: semillas cifradas con una clave anterior → clave activa (después se puede retirar la anterior de SHIELD_KEYS).
 *     Los HMAC de los códigos de respaldo no se pueden recalcular (no se guarda el código): la clave HMAC anterior debe
 *     seguir en SHIELD_HMAC_KEYS hasta que esos usuarios regeneren sus códigos.
 *
 * Por defecto NO escribe (dry-run). Escribe solo con --apply. Uso:
 *   MONGODB_URI=… SHIELD_KEYS=… SHIELD_HMAC_KEYS=… node scripts/shield/migrar-2fa.js [--apply] [--lote=200]
 *
 * Reanudable e idempotente: solo toca registros que aún tienen algo en claro. Cada escritura
 * compara updatedAt y la semilla anterior (CAS): si el usuario usó su 2FA entretanto, ese
 * registro se cuenta como conflicto y se reintenta en la siguiente pasada. Antes de escribir
 * comprueba en memoria que el sobre se descifra a la misma semilla. El informe solo tiene
 * conteos: nunca imprime semillas, códigos ni usuarios.
 * Requisito previo: copia de seguridad verificada (docs/shield/runbook.md).
 */
'use strict';

async function migrar({ aplicar = false, lote = 200 } = {}) {
    const shield = require('../../modulos/shield/cripto');
    const tfa = require('../../modulos/twoFactor');
    const s = shield();
    if (!s.activo) throw new Error('Shield no está configurado (SHIELD_KEYS y SHIELD_HMAC_KEYS): no se migra nada');

    const r = { modo: aplicar ? 'apply' : 'dry-run', revisados: 0, semillas: 0, rotadas: 0, codigos: 0, escritos: 0, conflictos: 0, errores: 0 };
    // En claro O cifrado con una clave que ya no es la activa (rotación): todo lo que no empiece por «sh1.<kid activo>.»
    const pendientes = { $or: [{ secret: { $not: new RegExp(`^sh1\\.${s.kidActiva}\\.`) } }, { 'backupCodes.code': { $exists: true, $nin: [null, ''] } }] };
    for await (const d of tfa.TwoFactor.find(pendientes).lean().cursor({ batchSize: lote })) {
        r.revisados++;
        try {
            const base32 = tfa.semilla(d);   // en claro tal cual; si ya era sobre, comprueba que se abre
            const set = {};
            if (!s.esSobre(d.secret) || s.necesitaRotar(d.secret)) {
                set.secret = tfa.guardarSemilla(d._id, base32);
                if (tfa.semilla({ _id: d._id, secret: set.secret }) !== base32) throw new Error('la verificación del sobre no coincide');
                s.esSobre(d.secret) ? r.rotadas++ : r.semillas++;
            }
            const claros = (d.backupCodes || []).filter(b => b.code);
            if (claros.length) {
                set.backupCodes = d.backupCodes.map(b => b.code ? { ...tfa.codigoGuardado(d._id, b.code), usado: !!b.usado } : { h: b.h, usado: !!b.usado });
                r.codigos += claros.length;
            }
            if (!aplicar) continue;
            const w = await tfa.TwoFactor.updateOne({ _id: d._id, secret: d.secret, updatedAt: d.updatedAt ?? null }, { $set: set });
            if (w.modifiedCount) r.escritos++; else r.conflictos++;
        } catch (_) { r.errores++; }   // sin detalle: el mensaje podría contener datos del registro
    }
    return r;
}

if (require.main === module) {
    require('dotenv').config();
    const mongoose = require('mongoose');
    const args = process.argv.slice(2);
    const lote = Math.max(1, Math.min(1000, parseInt((args.find(a => a.startsWith('--lote=')) || '').slice(7), 10) || 200));
    (async () => {
        if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI');
        await mongoose.connect(process.env.MONGODB_URI);
        try { console.log(JSON.stringify(await migrar({ aplicar: args.includes('--apply'), lote }), null, 2)); }
        finally { await mongoose.disconnect(); }
    })().catch(e => { console.error('migrar-2fa: ' + e.message); process.exit(1); });
}

module.exports = migrar;
