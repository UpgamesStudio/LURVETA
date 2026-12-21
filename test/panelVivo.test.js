/**
 * Cifras en tiempo real (modulos/panelVivo.js) con MongoDB en memoria: cuentas, publicaciones (alojadas, videos,
 * enlaces externos), Lurs, ventas, retiros, Nexa y alertas; las listas del MCP no llevan correos ni datos privados.
 * Autónomo: `node test/panelVivo.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const PV = require('../modulos/panelVivo');

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('vivo'));
    const db = mongoose.connection.db, ahora = new Date(), ayer = new Date(Date.now() - 3 * 86400e3);
    try {
        await db.collection('usuarios').insertMany([
            { usuario: 'ana', email: 'ana@secreto.test', createdAt: ahora, emailVerificado: true, monedas: 100, saldo: 2, planHasta: new Date(Date.now() + 86400e3), iaUso: { dia: PV.diaCo(), usados: 4 } },
            { usuario: 'beto', email: 'beto@secreto.test', createdAt: ayer, monedas: 50, saldo: 0, saldoRetenido: 1 },
        ]);
        await db.collection('juegos').insertMany([
            { usuario: 'ana', title: 'Mod alojado', link: 'lurveta:alojado', status: 'aprobado', linkStatus: 'online', category: 'Mod', descargasEfectivas: 9, createdAt: ahora },
            { usuario: 'ana', title: 'Mod en análisis', link: 'lurveta:alojado', status: 'aprobado', linkStatus: 'revision', category: 'Mod', descargasEfectivas: 0, createdAt: ahora },
            { usuario: 'beto', title: 'Viejo externo', link: 'https://www.mediafire.com/x', status: 'aprobado', linkStatus: 'online', category: 'Mod', descargasEfectivas: 1, createdAt: ayer },
            { usuario: 'beto', title: 'Proyecto de Nexa', link: 'https://api.lurveta.com/u/beto/p/', status: 'aprobado', category: 'software', extraData: { nexusProject: true }, createdAt: ayer },
            { usuario: 'beto', title: 'Video', link: 'https://res.cloudinary.com/x.mp4', status: 'aprobado', category: 'Video', createdAt: ayer },
        ]);
        await db.collection('live_transacciones').insertMany([
            { tipo: 'plan', usuario: 'ana', monedas: 0, usd: 4.99, metodo: 'tarjeta_mp', estado: 'completada', ref: 'r1', fecha: ahora },
            { tipo: 'compra', usuario: 'beto', monedas: 250, usd: 5, metodo: 'paypal', estado: 'revertida', ref: 'r2', fecha: ahora },
            { tipo: 'regalo', usuario: 'beto', monedas: 10, usd: 0.2, metodo: 'monedas', estado: 'completada', ref: 'r3', fecha: ahora },
        ]);
        await db.collection('pagos').insertOne({ usuario: 'ana', monto: 12.5, estado: 'pendiente' });
        const Archivos = { estadoAdmin: async () => ({ subidas: true, descargas: true, analisis: { activo: true }, usoGlobalBytes: 900, limiteGlobalBytes: 1000, maxArchivoBytes: 2e9, porEstado: { aprobado: { n: 2, bytes: 800 }, cuarentena: { n: 1, bytes: 100 } } }) };
        const AutoP = { ultimo: async () => ({ ok: false, fecha: ahora, pasos: [{ nombre: 'CORS para el navegador', ok: false, error: 'sin permiso' }, { nombre: 'antivirus', ok: true }] }) };
        const v = await PV.calcular({ env: { MERCADOPAGO_WEBHOOK_SECRET: 'x', ADMIN_JWT_SECRET: 'y' }, Archivos, AutoP });
        assert.deepEqual([v.usuarios.total, v.usuarios.hoy, v.usuarios.emailVerificado, v.usuarios.premium], [2, 1, 1, 1]);
        assert.deepEqual([v.publicaciones.total, v.publicaciones.alojadas, v.publicaciones.videos, v.publicaciones.enAnalisis, v.publicaciones.conEnlaceExterno], [5, 2, 1, 1, 1], 'el proyecto de Nexa y el video no cuentan como enlace externo');
        assert.equal(v.descargas.total, 10);
        assert.deepEqual([v.lurs.compradas, v.lurs.ganadas, v.lurs.retenidas], [150, 100, 50]);
        assert.deepEqual([v.ventas.hoy.n, v.ventas.hoy.usd, v.ventas.dias30.usd], [1, 4.99, 4.99], 'solo ventas con dinero y no revertidas');
        assert.deepEqual([v.retiros.pendientes, v.retiros.pendientesUsd], [1, 12.5]);
        assert.equal(v.nexa.mensajesGratisHoy, 4);
        assert.deepEqual([v.archivos.aprobados, v.archivos.enAnalisis], [2, 1]);
        const ids = v.alertas.map(a => a.id);
        assert.ok(['enlaces-externos', 'autoprueba', 'cuarentena', 'almacenamiento', 'retiros'].every(i => ids.includes(i)), ids.join(','));
        assert.ok(!ids.some(i => i.startsWith('config-')), 'con la configuración completa no hay aviso de variables');
        assert.ok(v.alertas.find(a => a.id === 'autoprueba').texto.includes('CORS'));
        assert.ok(!JSON.stringify(v).includes('secreto.test'), 'el resumen no lleva correos');
        console.log('  ✓ resumen: cuentas, publicaciones (alojadas, videos, externas), descargas, Lurs, ventas, retiros, Nexa, archivos y alertas');

        const v2 = await PV.calcular({ env: {} });
        assert.ok(v2.alertas.some(a => a.id === 'config-mercadopago_webhook_secret'));
        console.log('  ✓ avisa de la configuración que falta (sin mostrar valores)');

        const listas = JSON.stringify([await PV.publicacionesRecientes({ limite: 3 }), await PV.topPublicaciones({}), await PV.topCreadores({}), await PV.cuentasRecientes({}), await PV.serieDiaria({ dias: 7 })]);
        assert.ok(!listas.includes('secreto.test') && !listas.includes('email"') && !listas.includes('monedas'), 'las listas no llevan correos ni saldos');
        assert.equal((await PV.publicacionesRecientes({ limite: 2 })).length, 2);
        assert.equal((await PV.topCreadores({}))[0].usuario, 'ana');
        assert.ok((await PV.serieDiaria({ dias: 7 })).some(d => d.ventasUsd === 4.99));
        console.log('  ✓ listas del MCP sin datos privados; serie diaria con ventas');
        console.log('panelVivo: OK');
    } finally { await mongoose.disconnect(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
