/**
 * scripts/limpiar-lives.js con MongoDB en memoria: el modo prueba no escribe, la copia queda completa antes de borrar,
 * se borra solo lo de los directos y NUNCA live_transacciones (compras, Premium, apoyos ni regalos), ni otras
 * notificaciones o datos de las cuentas. Autónomo: `node test/limpiarLives.test.js`.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const L = require('../scripts/limpiar-lives');

(async () => {
    const m = await MongoMemoryServer.create();
    const cli = await MongoClient.connect(m.getUri());
    try {
        const db = cli.db('upgames');
        await db.collection('lives').insertMany([{ creador: 'ana', estado: 'finalizado' }, { creador: 'beto', estado: 'en_vivo' }]);
        await db.collection('usuarios').insertMany([{ usuario: 'ana', liveKey: 'secreta', saldo: 12 }, { usuario: 'beto', saldo: 3 }]);
        await db.collection('notificaciones').insertMany([{ tipo: 'sistema', itemTitle: 'En vivo', destinatario: 'beto' }, { tipo: 'sistema', itemTitle: 'Seguridad', destinatario: 'beto' }, { tipo: 'comentario', destinatario: 'ana' }]);
        await db.collection('live_transacciones').insertMany([{ tipo: 'compra', usuario: 'ana', monedas: 250, usd: 5, ref: 'c1' }, { tipo: 'regalo', usuario: 'beto', destinatario: 'ana', liveId: 'x', monedas: 10, usd: 0.2, creadorUsd: 0.18, estado: 'retenida', ref: 'r1' }]);

        // Prueba: solo cuenta
        const c = await L.contar(db);
        assert.deepStrictEqual([c.lives, c.usuarios, c.notificaciones, c.livesEnVivo], [2, 1, 1, 1]);
        assert.equal(c.dineroDeDirectosNoSeBorra.retenida.filas, 1);
        assert.equal(await db.collection('lives').countDocuments(), 2, 'contar no borra');
        console.log('  ✓ modo prueba: cuenta por colección y no escribe nada');

        // Copia antes de borrar (sin claves de transmisión)
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lives-'));
        const copia = await L.exportar(db, dir);
        assert.equal(copia.lives.documentos, 2); assert.equal(copia.usuarios.documentos, 1); assert.equal(copia.notificaciones.documentos, 1);
        assert.ok(!fs.readFileSync(copia.usuarios.archivo, 'utf8').includes('secreta'), 'la copia no guarda la clave');
        console.log('  ✓ la copia queda completa en disco y no incluye las claves de transmisión');

        // Borrar: solo lo de los directos
        const r = await L.borrar(db);
        assert.deepStrictEqual(r, { lives: 2, usuarios: 1, notificaciones: 1 });
        assert.equal(await db.collection('lives').countDocuments(), 0);
        const ana = await db.collection('usuarios').findOne({ usuario: 'ana' });
        assert.ok(!('liveKey' in ana)); assert.equal(ana.saldo, 12, 'la cuenta y su saldo no cambian');
        assert.equal(await db.collection('notificaciones').countDocuments(), 2, 'las demás notificaciones siguen');
        assert.equal(await db.collection('live_transacciones').countDocuments(), 2, 'el dinero no se toca');
        console.log('  ✓ borra solo directos, claves y avisos «En vivo»; compras, regalos, saldos y otras notificaciones siguen');
        console.log('\nlimpiarLives: pruebas OK');
    } finally { await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
