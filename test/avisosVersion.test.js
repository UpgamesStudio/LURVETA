'use strict';
// Alertas de actualización: solo tras la revisión del enlace, un aviso por publicación cada 24 h, sin avisar al autor.
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const AV = require('../modulos/avisosVersion');

(async () => {
    const mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    const Juego = mongoose.model('Juego', new mongoose.Schema({ usuario: String, title: String, image: String, link: String, category: String,
        status: String, linkStatus: String, actualizacionPendiente: { type: Boolean, default: false }, avisoActualizacionEn: { type: Date, default: null } }));
    const Favorito = mongoose.model('Favoritos', new mongoose.Schema({ usuario: String, itemId: mongoose.Schema.Types.ObjectId }));
    const Notificacion = mongoose.model('Notificacion', new mongoose.Schema({ destinatario: String, tipo: String, emisor: String, itemId: String, itemTitle: String, itemImage: String, leida: Boolean, fecha: Date }));
    const dep = (ahora = new Date()) => ({ Juego, Favorito, Notificacion, ahora });

    // marcar: solo si el enlace cambia, y nunca en videos
    assert.strictEqual(AV.marcar({ link: 'https://b.test' }, { link: 'https://a.test', category: 'Mod' }).actualizacionPendiente, true);
    assert.strictEqual(AV.marcar({ link: ' https://a.test ' }, { link: 'https://a.test', category: 'Mod' }).actualizacionPendiente, undefined);
    assert.strictEqual(AV.marcar({ title: 'x' }, { link: 'https://a.test', category: 'Mod' }).actualizacionPendiente, undefined);
    assert.strictEqual(AV.marcar({ link: 'https://v.test' }, { link: 'https://a.test', category: 'Video' }).actualizacionPendiente, undefined);

    const j = await Juego.create({ usuario: 'autor', title: 'Mod X', image: 'https://i.test/a.jpg', link: 'https://b.test', category: 'Mod', status: 'aprobado', linkStatus: 'revision', actualizacionPendiente: true });
    await Favorito.insertMany([{ usuario: 'ana', itemId: j._id }, { usuario: 'beto', itemId: j._id }, { usuario: 'autor', itemId: j._id }]);

    assert.strictEqual(await AV.procesar(dep()), 0, 'con el enlace en revisión no se avisa');
    assert.strictEqual(await Notificacion.countDocuments(), 0);

    await Juego.updateOne({ _id: j._id }, { linkStatus: 'online' });
    const [a, b] = await Promise.all([AV.procesar(dep()), AV.procesar(dep())]);
    assert.strictEqual(a + b, 1, 'dos procesos a la vez avisan una sola vez');
    const ns = await Notificacion.find().lean();
    assert.deepStrictEqual(ns.map(n => n.destinatario).sort(), ['ana', 'beto'], 'avisa a quien la guardó, no al autor');
    assert.ok(ns.every(n => n.tipo === 'actualizacion' && n.itemId === String(j._id) && n.emisor === 'autor'));
    assert.strictEqual((await Juego.findById(j._id)).actualizacionPendiente, false);

    // Otra edición antes de 24 h: queda pendiente y se avisa al pasar la espera
    await Juego.updateOne({ _id: j._id }, { actualizacionPendiente: true });
    assert.strictEqual(await AV.procesar(dep()), 0, 'como mucho un aviso cada 24 h');
    assert.strictEqual(await AV.procesar(dep(new Date(Date.now() + AV.ESPERA_MS + 1000))), 1, 'pasada la espera se avisa');
    assert.strictEqual(await Notificacion.countDocuments(), 4);

    // Publicación no aprobada: no se avisa
    const k = await Juego.create({ usuario: 'autor', title: 'Y', link: 'https://c.test', category: 'Mod', status: 'pendiente', linkStatus: 'online', actualizacionPendiente: true });
    await Favorito.create({ usuario: 'ana', itemId: k._id });
    assert.strictEqual(await AV.procesar(dep(new Date(Date.now() + 3 * AV.ESPERA_MS))), 0);

    await mongoose.disconnect(); await mongo.stop();
    console.log('avisosVersion: pruebas OK');
})().catch(e => { console.error(e); process.exit(1); });
