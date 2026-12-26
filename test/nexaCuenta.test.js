/**
 * Todo lo que Nexa guarda de una cuenta (modulos/nexus/cuentaNexa.js): borrarlo entero, que la siga al cambiar de nombre y que no
 * quede nada al cerrarla. MongoDB en memoria. Autónomo: `node test/nexaCuenta.test.js`.
 */
'use strict';
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, t, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); await mongoose.connect(m.getUri('nexacuenta'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String }, { strict: false, collection: 'usuarios' }));
    const C = require('../modulos/nexus/cuentaNexa'), db = mongoose.connection;
    await C.borrar('nadie', { cierre: true });
    nota(!(await db.db.listCollections().toArray()).some(x => /^(casa_|nexa_creaciones)/.test(x.name)), 'con la casa y las creaciones apagadas, borrar no crea sus colecciones');

    const memoria = require('../modulos/nexus/memoria'), Ausencia = require('../modulos/nexus/ausencia'), Varios = require('../rutas/nexaVarios'), F = require('../modulos/casa/fila'), G = require('../modulos/creaciones/guardado'), { Reporte } = require('../rutas/nexaReportes');
    const R = G.repoMongo(mongoose); await Promise.all([F.indices(), R.indices(), Varios.Bloque.init()]);
    const llenar = async u => {
        await Usuario.create({ usuario: u, email: `${u}@x.test` });
        await memoria.guardarTurno(u, 'hola', { texto: 'hola' });
        await Ausencia.poner(u, { encendida: true, canales: { business: true } });
        await Varios.Bloque.create({ _id: u, version: 4, bloque: 'YmxvcXVl' }); await Varios.Pareja.create({ _id: u, compromiso: 'x', expira: new Date(Date.now() + 6e5) });
        const e = await F.encargar(u, { orden: 'averigua becas de música', pedido: 'pedido-1-abc' }, { mes: 30 });
        await F.Archivo.create({ encargo: e.id, usuario: u, nombre: 'a.csv', tipo: 'text/csv', datos: Buffer.from('x'), expira: new Date(Date.now() + 6e5) });
        await F.crearCasa(u, 'Casa'); await F.apagar(u, true); await db.collection('casa_turnos').insertOne({ _id: u, turno: new Date() });
        const c = { _id: G.id(), usuario: u, pedidoId: 'p1', clase: 'pagina', estado: 'lista', pedido: 'el agua', json: { x: 1 }, creado: new Date(), cambiado: new Date(), vence: G.dentro(7) };
        await R.nueva(c); await R.suma(u, 'pagina', 3);
        await Reporte.create({ _id: `reporte-de-${u}`, usuario: u, texto: 'no me oyó', tipo: 'otro', creado: new Date(), expira: G.dentro(7) }); return c._id;
    };
    /** Dónde aparece ese nombre, en toda la base. */
    const donde = async u => { const r = []; for (const { name } of await db.db.listCollections().toArray()) { const n = (await db.collection(name).find().toArray()).filter(d => new RegExp(`"${u}"|:${u}"|"${u}\\|`).test(JSON.stringify(d))).length; if (n) r.push(name); } return r.sort(); };
    await llenar('ana'); const suya = await llenar('beto');
    nota((await donde('ana')).length === 14, 'la prueba llena todo lo que Nexa guarda', await donde('ana'));

    console.log('\n«Borra todo lo que sabes de mí»');
    const rutas = {}, app = {}; for (const v of ['get', 'put', 'post', 'delete']) app[v] = (p, ...f) => { rutas[v + ' ' + p] = f; };
    require('../rutas/nexus').registrar(app, { verificarToken: (q, s, n) => n(), usuarioOpcional: () => null, Juego: null, Usuario, logger: { info() {}, warn() {}, error(x) { console.log('    log:', x); } } });
    const res = { c: 200, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } }; await rutas['delete /nexus/datos'].at(-1)({ usuario: 'ana', headers: {}, body: {} }, res);
    nota(res.c === 200 && res.b.ok, 'responde que sí', res.b);
    nota((await donde('ana')).join() === 'casa_cuentas,nexa_creaciones_mes,usuarios', 'solo quedan la cuenta y cuántos lleva en el mes (borrar no devuelve el cupo)', await donde('ana'));
    nota((await donde('beto')).length === 14, 'lo de otra persona no se toca', await donde('beto'));

    console.log('\nCambiar de nombre');
    await db.transaction(async s => { await Usuario.updateOne({ usuario: 'beto' }, { $set: { usuario: 'bea' } }, { session: s }); await db.collection('nexa_ausencias').updateMany({ usuario: 'beto' }, { $set: { usuario: 'bea' } }, { session: s }); await C.renombrar('beto', 'bea', s); });
    nota((await donde('beto')).length === 0, 'no queda nada con el nombre viejo', await donde('beto'));
    nota((await Varios.Bloque.findById('bea').lean())?.version === 4 && (await R.una('bea', suya))?.pedido === 'el agua' && (await F.lista('bea')).length === 1 && (await memoria.historial('bea')).length === 2, 'rutinas, creaciones, encargos y conversación siguen siendo suyos');
    nota(await F.apagada('bea') && await F.llevaMes('bea') === 1 && (await R.cuenta('bea')).pagina === 3, 'la casa que apagó sigue apagada, y cambiar de nombre no devuelve el cupo del mes', [await F.llevaMes('bea'), await R.cuenta('bea')]);
    nota(!await Varios.Pareja.findById('bea').lean(), 'un saludo a medias entre dos celulares se empieza de nuevo');

    console.log('\nCerrar la cuenta');
    await C.borrar(['ana', 'bea'], { cierre: true }); nota((await donde('bea')).join() === 'usuarios' && (await donde('ana')).join() === 'usuarios', 'no queda nada de Nexa, tampoco los números del mes', [await donde('bea'), await donde('ana')]);
    const lee = f => require('fs').readFileSync(require.resolve(f), 'utf8');
    nota(/cuentaNexa'\)\.borrar\([^)]*cierre: true/.test(lee('../rutas/usuarios')) && /cuentaNexa'\)\.borrar\([^)]*cierre: true/.test(lee('../modulos/tareas')) && /cuentaNexa'\)\.renombrar\(oldName, newName, session\)/.test(lee('../rutas/perfil')), 'lo usan borrar una cuenta, la purga de inactivas y el cambio de nombre');
    await mongoose.disconnect(); await m.stop(); console.log(`\nNEXA, LA CUENTA: ${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
