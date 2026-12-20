#!/usr/bin/env node
/**
 * Limpieza de los datos de Lurveta Live (los directos se retiraron en diciembre de 2026).
 *
 * Qué borra (solo lo que es de los directos):
 *   - lives ............... todos los directos (historial, títulos, picos, likes; ninguno tiene dinero propio)
 *   - usuarios.liveKey .... la clave de transmisión de OBS de cada cuenta (se quita el campo, la cuenta no se toca)
 *   - notificaciones ....... los avisos «En vivo» (tipo sistema, itemTitle 'En vivo')
 *
 * Qué NO toca nunca:
 *   - live_transacciones: aunque se llama así, guarda TODO el dinero de Lurveta (compras de Lurs, Premium, Academy,
 *     Business, apoyos, accesos y también los regalos y Super Chats de los directos). Los regalos de directos son
 *     dinero que pagaron usuarios y que se abonó (o se va a abonar) a creadores: el saldo retenido se libera leyendo
 *     esas filas, y la contabilidad y el antifraude las necesitan. El modo prueba solo las CUENTA para informar.
 *   - saldos, pagos, retiros, publicaciones (las repeticiones publicadas son videos normales) ni ninguna otra colección.
 *
 * Modos:
 *   MONGODB_URI=… node scripts/limpiar-lives.js                    → PRUEBA: solo cuenta qué borraría (no escribe nada)
 *   MONGODB_URI=… node scripts/limpiar-lives.js --exportar DIR     → además guarda una copia JSON de lo que borraría
 *   MONGODB_URI=… node scripts/limpiar-lives.js --exportar -        → la copia sale por la salida estándar (para guardarla fuera del servidor)
 *   MONGODB_URI=… node scripts/limpiar-lives.js --borrar --exportar DIR --confirmar BORRAR-LIVES
 *        → exporta primero y SOLO si la copia se escribió completa, borra. Sin las tres opciones no borra nada.
 *
 * La copia no incluye las claves de transmisión (son secretos y dejan de servir): solo qué cuentas tenían una.
 * No imprime usuarios ni correos: solo cifras.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { MongoClient, BSON } = require('mongodb');

const FILTROS = {
    lives: {},
    usuarios: { liveKey: { $exists: true } },
    notificaciones: { tipo: 'sistema', itemTitle: 'En vivo' },
};

function args(argv) {
    const o = { borrar: false, exportar: '', confirmar: '' };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--borrar') o.borrar = true;
        else if (argv[i] === '--exportar') o.exportar = argv[++i] || '';
        else if (argv[i] === '--confirmar') o.confirmar = argv[++i] || '';
    }
    return o;
}

async function contar(db) {
    const c = {};
    for (const [col, f] of Object.entries(FILTROS)) c[col] = await db.collection(col).countDocuments(f);
    c.livesEnVivo = await db.collection('lives').countDocuments({ estado: 'en_vivo' });
    // Solo informativo: dinero de los directos dentro de live_transacciones (NO se borra)
    const tx = await db.collection('live_transacciones').aggregate([
        { $match: { liveId: { $nin: ['', null] } } },
        { $group: { _id: '$estado', n: { $sum: 1 }, usd: { $sum: '$usd' }, creadorUsd: { $sum: '$creadorUsd' } } },
    ]).toArray();
    c.dineroDeDirectosNoSeBorra = Object.fromEntries(tx.map(x => [x._id || 'sin_estado', { filas: x.n, usd: Math.round(x.usd * 100) / 100, paraCreadoresUsd: Math.round(x.creadorUsd * 100) / 100 }]));
    return c;
}

async function exportar(db, dir) {
    // «-»: la copia sale por la salida estándar (p. ej. railway ssh … > copia-lives.json) y el resumen por la de errores
    if (dir === '-') {
        const todo = {};
        for (const [col, f] of Object.entries(FILTROS)) todo[col] = await db.collection(col).find(f, col === 'usuarios' ? { projection: { _id: 1, usuario: 1 } } : {}).toArray();
        const texto = BSON.EJSON.stringify(todo, { relaxed: false });
        const leido = BSON.EJSON.parse(texto);
        for (const col of Object.keys(FILTROS)) if (leido[col].length !== todo[col].length) throw new Error(`La copia de ${col} no quedó completa`);
        await new Promise((ok, mal) => process.stdout.write(texto + '\n', e => e ? mal(e) : ok()));
        return Object.fromEntries(Object.entries(todo).map(([c, d]) => [c, { documentos: d.length, archivo: 'salida estándar' }]));
    }
    fs.mkdirSync(dir, { recursive: true });
    const sello = new Date().toISOString().replace(/[:.]/g, '-');
    const hechos = {};
    for (const [col, f] of Object.entries(FILTROS)) {
        const proy = col === 'usuarios' ? { projection: { _id: 1, usuario: 1 } } : {};
        const docs = await db.collection(col).find(f, proy).toArray();
        const archivo = path.join(dir, `lives-${col}-${sello}.json`);
        fs.writeFileSync(archivo, BSON.EJSON.stringify(docs, { relaxed: false }, 1));
        const leido = BSON.EJSON.parse(fs.readFileSync(archivo, 'utf8'));
        if (!Array.isArray(leido) || leido.length !== docs.length) throw new Error(`La copia de ${col} no quedó completa`);
        hechos[col] = { documentos: docs.length, archivo };
    }
    return hechos;
}

async function borrar(db) {
    const r = {};
    r.lives = (await db.collection('lives').deleteMany(FILTROS.lives)).deletedCount;
    r.usuarios = (await db.collection('usuarios').updateMany(FILTROS.usuarios, { $unset: { liveKey: '' } })).modifiedCount;
    r.notificaciones = (await db.collection('notificaciones').deleteMany(FILTROS.notificaciones)).deletedCount;
    return r;
}

async function main() {
    const o = args(process.argv.slice(2));
    const uri = process.env.MONGODB_URI;
    if (!uri) { console.error('Falta MONGODB_URI'); process.exit(2); }
    if (o.borrar && (!o.exportar || o.confirmar !== 'BORRAR-LIVES')) {
        console.error('Para borrar hacen falta --exportar DIR y --confirmar BORRAR-LIVES. No se borró nada.');
        process.exit(2);
    }
    const cli = new MongoClient(uri);
    await cli.connect();
    try {
        const db = cli.db();
        const salida = { modo: o.borrar ? 'borrar' : 'prueba', baseDeDatos: db.databaseName, antes: await contar(db) };
        // Seguridad: una URI sin base apunta a «test»; sin cuentas no es la base de Lurveta y no se borra nada
        if (o.borrar && !(await db.collection('usuarios').estimatedDocumentCount())) throw new Error(`La base «${db.databaseName}» no tiene cuentas: no es la de Lurveta. No se borró nada.`);
        if (o.exportar) salida.copia = await exportar(db, o.exportar);
        if (o.borrar) { salida.borrado = await borrar(db); salida.despues = await contar(db); }
        (o.exportar === '-' ? console.error : console.log)(JSON.stringify(salida, null, 2));
    } finally { await cli.close(); }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { FILTROS, contar, exportar, borrar };
