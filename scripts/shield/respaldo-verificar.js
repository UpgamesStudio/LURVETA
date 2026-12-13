#!/usr/bin/env node
/**
 * Lurveta Shield — prueba de RESTAURACIÓN de un respaldo en un entorno aislado.
 * Un respaldo no es válido porque el archivo exista: aquí se abre (si es .lrvb, comprobando la autenticidad de todo el
 * archivo), se carga colección por colección en una base MongoDB nueva y vacía, y se compara lo restaurado con el
 * contenido del archivo: número de documentos y SHA-256 del EJSON canónico ordenado por _id.
 *
 * Uso:  RESPALDO_FRASE=… node scripts/shield/respaldo-verificar.js <Lurveta-respaldo.lrvb|.json> [--uri mongodb://…/base]
 * Sin --uri se levanta un MongoDB en memoria (mongodb-memory-server, dependencia de desarrollo) y se destruye al acabar.
 * Con --uri la base debe estar VACÍA (se niega si tiene alguna colección): nunca se apunta a producción.
 * Salida: informe JSON solo con nombres de colección, conteos y huellas (sin datos). Código 0 = restauración idéntica.
 */
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
const { EJSON } = require('bson');
const R = require('../../modulos/shield/respaldo');

const huella = docs => {
    const h = crypto.createHash('sha256');
    for (const t of docs.map(d => EJSON.stringify(d, { relaxed: false })).sort()) h.update(t).update('\n');
    return h.digest('hex');
};

async function verificar(archivo, { uri, frase = process.env.RESPALDO_FRASE } = {}) {
    // shortcut: carga el archivo entero en memoria (como respaldo-descifrar.js); pasar a flujo si el respaldo supera ~1 GB
    let buf = fs.readFileSync(archivo), cifrado = false;
    if (buf.subarray(0, R.MAGIA.length).toString() === R.MAGIA) {
        if (!frase) throw new Error('respaldo cifrado: la frase va en RESPALDO_FRASE');
        buf = R.descifrar(buf, frase).datos; cifrado = true;
    }
    const { generado, colecciones } = EJSON.parse(buf.toString('utf8'), { relaxed: false });
    if (!colecciones || typeof colecciones !== 'object') throw new Error('el archivo no tiene el formato de respaldo de Lurveta');

    let memoria = null;
    if (!uri) { memoria = await require('mongodb-memory-server').MongoMemoryServer.create(); uri = memoria.getUri('restauracion'); }
    const cli = await MongoClient.connect(uri);
    try {
        const db = cli.db();
        if ((await db.listCollections({}, { nameOnly: true }).toArray()).length) throw new Error('la base de destino no está vacía: usa una base nueva y aislada');
        const informe = { archivo: require('path').basename(archivo), cifrado, generado, destino: memoria ? 'MongoDB en memoria' : 'base indicada con --uri', colecciones: {}, documentos: 0, ok: true };
        for (const [nombre, docs] of Object.entries(colecciones)) {
            for (let i = 0; i < docs.length; i += 1000) await db.collection(nombre).insertMany(docs.slice(i, i + 1000), { ordered: true });
            const restaurados = await db.collection(nombre).find({}).toArray();
            const ok = restaurados.length === docs.length && huella(restaurados) === huella(docs);
            informe.colecciones[nombre] = { documentos: docs.length, restaurados: restaurados.length, sha256: huella(docs).slice(0, 16), ok };
            informe.documentos += docs.length; informe.ok &&= ok;
        }
        return informe;
    } finally { await cli.close(); if (memoria) await memoria.stop(); }
}

if (require.main === module) {
    const args = process.argv.slice(2), archivo = args.find(a => !a.startsWith('--'));
    const uri = (args.find(a => a.startsWith('--uri=')) || '').slice(6) || (args.includes('--uri') ? args[args.indexOf('--uri') + 1] : undefined);
    if (!archivo) { console.error('Uso: respaldo-verificar.js <respaldo.lrvb|.json> [--uri mongodb://…/base-vacia]'); process.exit(2); }
    verificar(archivo, { uri }).then(i => { console.log(JSON.stringify(i, null, 2)); process.exit(i.ok ? 0 : 1); })
        .catch(e => { console.error('respaldo-verificar: ' + e.message); process.exit(1); });
}
module.exports = verificar;
