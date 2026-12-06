#!/usr/bin/env node
/**
 * Lurveta Shield H08 — recifra los datos de cobro guardados con el formato anterior (clave COBROS_CLAVE o derivada
 * de JWT_SECRET) a sobres sh1 de Shield, y rota los sobres escritos con una clave que ya no es la activa.
 * Campos: usuarios.cobro.cifrado, usuarios.solicitudPagoCreacion.datosCobro y pagos.datosCobro.
 *
 * Por defecto NO escribe (dry-run). Modos:
 *   --apply      formato anterior → sh1 (y rotación de kid)
 *   --revertir   sh1 → formato anterior con COBROS_CLAVE (nunca con la clave derivada de JWT). Rollback.
 * Uso (contra una copia o staging primero): MONGODB_URI=… SHIELD_KEYS=… SHIELD_HMAC_KEYS=… node scripts/shield/migrar-cobros.js [--apply|--revertir] [--lote=200]
 *
 * Reanudable e idempotente: solo toca lo que aún está en el formato de origen. Cada escritura compara el texto
 * anterior (CAS): si el usuario cambió su método entretanto, cuenta un conflicto. Antes de escribir comprueba en
 * memoria que el nuevo texto se descifra a los mismos datos. Lo que no se puede abrir se deja intacto y se cuenta.
 * El informe solo tiene conteos: nunca imprime datos de cobro ni usuarios.
 * Requisito previo: copia de seguridad verificada (docs/shield/runbook-migraciones.md).
 */
'use strict';

const CAMPOS = [
    { col: 'usuarios', campo: 'cobro.cifrado' },
    { col: 'usuarios', campo: 'solicitudPagoCreacion.datosCobro' },
    { col: 'pagos', campo: 'datosCobro' },
];
const leer = (d, ruta) => ruta.split('.').reduce((o, k) => o?.[k], d);

async function migrar(db, { modo = 'dry-run', lote = 200, env = process.env } = {}) {
    const shield = require('../../modulos/shield/cripto');
    const cobros = require('../../rutas/cobros');
    const s = shield();
    const revertir = modo === 'revertir', aplicar = modo === 'apply' || revertir;
    if (!revertir && !s.activo) throw new Error('Shield no está configurado: no se migra nada');
    const claveDestino = revertir && cobros._legado.claveCobros(env);
    if (revertir && !claveDestino) throw new Error('Revertir exige COBROS_CLAVE (no se vuelve a la clave derivada de JWT)');

    const r = { modo, revisados: 0, aConvertir: 0, escritos: 0, conflictos: 0, ilegibles: 0, errores: 0 };
    for (const { col, campo } of CAMPOS) {
        const filtro = revertir ? { [campo]: /^sh1\./ } : { [campo]: { $type: 'string', $nin: ['', null] } };
        for await (const d of db.collection(col).find(filtro, { projection: { [campo]: 1 }, batchSize: lote })) {
            const antes = leer(d, campo);
            const sobre = s.esSobre(antes);
            if (!revertir && sobre && !s.necesitaRotar(antes)) continue;   // ya está en sh1 con la clave activa
            r.revisados++;
            try {
                const datos = cobros.descifrar(antes, env);
                if (!datos) { r.ilegibles++; continue; }   // corrupto o clave ausente: no se toca
                const nuevo = revertir ? cobros._legado.cifrarLegado(datos, claveDestino) : cobros.cifrar(datos, env);
                const vuelta = revertir ? cobros._legado.descifrarLegado(nuevo, claveDestino) : cobros.descifrar(nuevo, env);
                if (JSON.stringify(vuelta) !== JSON.stringify(datos) || (!revertir && !s.esSobre(nuevo))) throw new Error('verificación');
                r.aConvertir++;
                if (!aplicar) continue;
                const w = await db.collection(col).updateOne({ _id: d._id, [campo]: antes }, { $set: { [campo]: nuevo } });
                if (w.modifiedCount) r.escritos++; else r.conflictos++;
            } catch (_) { r.errores++; }   // sin detalle: el mensaje podría contener datos del registro
        }
    }
    return r;
}

if (require.main === module) {
    require('dotenv').config();
    const args = process.argv.slice(2);
    const modo = args.includes('--revertir') ? 'revertir' : args.includes('--apply') ? 'apply' : 'dry-run';
    const lote = Math.max(1, Math.min(1000, parseInt((args.find(a => a.startsWith('--lote=')) || '').slice(7), 10) || 200));
    (async () => {
        if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI');
        await require('../../modulos/shield/cripto').iniciar();
        const { MongoClient } = require('mongodb');
        const cli = await MongoClient.connect(process.env.MONGODB_URI);
        try { console.log(JSON.stringify(await migrar(cli.db(), { modo, lote }), null, 2)); }
        finally { await cli.close(); }
    })().catch(e => { console.error('migrar-cobros: ' + e.message); process.exit(1); });
}

module.exports = migrar;
