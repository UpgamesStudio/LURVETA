/**
 * Retiro de la tienda de estilo del perfil (rutas/extrasUC.js · devolverEstilo) con MongoDB en memoria:
 *  - cada compra de estilo pagada con Lurs (cosmetico:* y pack:*) se devuelve como Lurs comprados y queda «revertida»;
 *  - repetir el proceso no paga dos veces, ni siquiera si una caída dejó la compra sin marcar;
 *  - las demás compras con Lurs no se tocan; lo equipado (marco, color, fondo, insignias) se quita de todas las cuentas;
 *  - el resumen queda para el panel; la tienda no vende aunque el panel la tenga encendida.
 * Autónomo: `node test/devolucionEstilo.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { TxSchema } = require('../rutas/live');

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('estilo'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, monedas: Number, saldo: Number, cosmeticos: [String],
        estilo: { marco: String, color: String, fondo: String, insignias: [String] }, comprasAplicadas: [String] }, { collection: 'usuarios' }));
    const LiveTx = mongoose.model('LiveTx', TxSchema);
    const nada = () => {};
    const rutas = {}, app = new Proxy({}, { get: (_, metodo) => (ruta, ...fns) => { rutas[`${String(metodo).toUpperCase()} ${ruta}`] = fns[fns.length - 1]; } });
    const deps = { verificarToken: nada, verificarAdmin: nada, Usuario, Juego: mongoose.model('Juego', new mongoose.Schema({}, { strict: false })), LiveTx,
        Notificacion: { create: async () => {} }, logger: { info: nada, warn: nada, error: nada }, olvidarPerfil: nada };
    try {
        await Usuario.create([
            { usuario: 'ana', monedas: 10, saldo: 0, cosmeticos: ['marco_oro', 'ins_gamer'], estilo: { marco: 'marco_oro', color: '', fondo: '', insignias: ['ins_gamer'] } },
            { usuario: 'beto', monedas: 0, saldo: 1, cosmeticos: ['marco_neon'], estilo: { marco: 'marco_neon', color: 'c_fuego', fondo: 'f_x', insignias: [] } },
            { usuario: 'cata', monedas: 5, saldo: 0, estilo: { marco: '', color: '', fondo: '', insignias: [] } },
        ]);
        const tx = (usuario, monedas, planId, extra = {}) => LiveTx.create({ tipo: 'compra', usuario, monedas, usd: monedas * 0.02, metodo: 'upcoins', planId, ref: `${planId}:${usuario}:${Math.random()}`, estado: 'completada', ...extra });
        await tx('ana', 200, 'cosmetico:marco_oro'); await tx('ana', 80, 'cosmetico:ins_gamer');
        await tx('beto', 340, 'pack:fuego');
        await tx('cata', 50, 'prioridad:abc');                              // otra compra con Lurs: no se toca
        await tx('cata', 100, 'cosmetico:marco_x', { estado: 'revertida' });   // ya devuelta antes: no se paga otra vez
        // Una caída dejó a beto con la devolución sumada pero la compra sin marcar: no debe pagarse dos veces
        const tb = await LiveTx.findOne({ usuario: 'beto' }).lean();
        await Usuario.updateOne({ usuario: 'beto' }, { $inc: { monedas: 340 }, $push: { comprasAplicadas: 'devestilo:' + tb._id } });

        const { devolverEstilo } = require('../rutas/extrasUC').registrar(app, deps);
        await devolverEstilo();
        const u = Object.fromEntries((await Usuario.find().lean()).map(x => [x.usuario, x]));
        assert.equal(u.ana.monedas, 10 + 280, 'ana recupera 280 Lurs como comprados');
        assert.equal(u.beto.monedas, 340, 'beto no cobra dos veces');
        assert.equal(u.cata.monedas, 5, 'cata no recibe nada');
        assert.equal(u.beto.saldo, 1, 'lo ganado (retirable) no cambia');
        console.log('  ✓ devuelve cada compra de estilo una sola vez, como Lurs comprados');
        assert.equal(await LiveTx.countDocuments({ planId: /^(cosmetico|pack):/, estado: { $ne: 'revertida' } }), 0);
        assert.equal((await LiveTx.findOne({ planId: 'prioridad:abc' }).lean()).estado, 'completada');
        assert.ok((await LiveTx.findOne({ planId: 'cosmetico:marco_oro' }).lean()).motivoReversion.includes('estilo'));
        console.log('  ✓ el movimiento queda «revertida» con el motivo; las demás compras no se tocan');
        for (const x of Object.values(u)) assert.deepEqual([x.estilo.marco, x.estilo.color, x.estilo.fondo, x.estilo.insignias.length], ['', '', '', 0], x.usuario);
        console.log('  ✓ ninguna cuenta conserva marco, color, fondo ni insignias equipadas');
        await devolverEstilo();
        assert.equal((await Usuario.findOne({ usuario: 'ana' }).lean()).monedas, 290, 'repetir no paga otra vez');
        const resumen = await mongoose.connection.collection('config_extras').findOne({ _id: 'devolucionEstilo' });
        assert.deepEqual([resumen.compras, resumen.cuentas, resumen.lurs], [2, 1, 280]);
        console.log('  ✓ repetir no paga otra vez y el resumen queda para el panel');
        const X = require('../modulos/extras');
        await mongoose.connection.collection('config_extras').updateOne({ _id: 'extras' }, { $set: { activo: { cosmeticos: true, packs: true } } }, { upsert: true });
        const c = await X.config(true);
        assert.equal(c.activo.cosmeticos, false); assert.equal(c.activo.packs, false);
        console.log('  ✓ la tienda no vende aunque el panel la tenga encendida');
        console.log('Devolución del estilo del perfil: OK');
    } finally { await mongoose.disconnect(); await m.stop(); }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
