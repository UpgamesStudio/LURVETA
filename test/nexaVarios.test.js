/**
 * Nexa 0.7, las mismas rutinas en varios celulares (rutas/nexaVarios.js). El servidor solo guarda lo que no puede leer.
 * MongoDB en memoria. Autónomo: `node test/nexaVarios.test.js`.
 */
'use strict';
const crypto = require('crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
require('../modulos/limites').permitir = async () => true;
const PlanApp = require('../modulos/nexus/planApp');
const Varios = require('../rutas/nexaVarios');
let bien = 0, mal = 0;
const nota = (ok, t, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || !det ? '' : `\n      ${typeof det === 'string' ? det : JSON.stringify(det)}`}`); };
const b = n => crypto.randomBytes(n).toString('base64');

(async () => {
    nota(Varios.b64(b(32), 32) && !Varios.b64(b(31), 32) && !Varios.b64('hola', 32) && !Varios.b64({ $gt: '' }, 32) && !Varios.b64(b(65 * 1024), [29, 64 * 1024]), 'solo acepta base64 del tamaño justo');
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexavarios')); await Promise.all([Varios.Bloque.init(), Varios.Pareja.init()]);
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String, planHasta: Date, avanzadoHasta: Date, isPremium: Boolean }, { strict: false }));
    process.env.OWNER_EMAIL = 'duena@ejemplo.test'; process.env.NEXA_PUBLICA = '1'; const lejos = new Date(Date.now() + 30 * 864e5);
    await Usuario.create([{ usuario: 'daniel', email: 'duena@ejemplo.test' }, { usuario: 'ana' }, { usuario: 'avan', isPremium: true, planHasta: lejos, avanzadoHasta: lejos }]);
    const rutas = {}, registros = [], app = {}; for (const v of ['get', 'put', 'post', 'delete']) app[v] = (p, ...f) => { rutas[v + ' ' + p] = f; };
    Varios.registrar(app, { verificarToken: (q, r, next) => next(), Usuario, logger: { info() {}, warn() {}, error: x => registros.push(x) } });
    const pide = async (ruta, usuario, body = {}, canal = '') => { const res = { c: 200, b: null, set() {}, status(c) { this.c = c; return this; }, json(x) { this.b = x; return this; } }, f = rutas[ruta], req = { usuario, body, query: {}, headers: canal ? { 'x-nexa-canal': canal } : {} }; let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); }; await f[0](req, res, next); return { ...res.b, _c: res.c }; };
    const R = 'get /nexus/rutinas', P = 'put /nexus/rutinas', D = 'delete /nexus/rutinas', G = 'get /nexus/rutinas/pareja', S = 'post /nexus/rutinas/pareja';

    let r = await pide(R, 'daniel'); nota(r._c === 200 && r.version === 0 && r.bloque === '', 'al principio no hay nada', r);
    const uno = b(300), dos = b(400); r = await pide(P, 'daniel', { version: 0, bloque: uno }); nota(r.version === 1, 'guarda el primero', r);
    r = await pide(P, 'daniel', { version: 0, bloque: dos }); nota(r._c === 409 && r.code === 'VIEJA', 'si otro celular guardó antes, no lo pisa', r); nota((await pide(R, 'daniel')).bloque === uno, 'y queda lo que estaba');
    r = await pide(P, 'daniel', { version: 1, bloque: dos }); nota(r.version === 2 && (await pide(R, 'daniel')).bloque === dos, 'con la versión buena sí', r);
    const js = await Promise.all([1, 2, 3, 4, 5].map(() => pide(P, 'daniel', { version: 2, bloque: b(100) }))); nota(js.filter(x => x._c === 200).length === 1 && js.filter(x => x._c === 409).length === 4, 'cinco a la vez: entra uno', js.map(x => x._c));
    for (const malo of [{ version: 3 }, { version: 3, bloque: 'no es base64!' }, { version: 3, bloque: b(70 * 1024) }, { version: '3', bloque: uno }, { version: 3, bloque: { $gt: '' } }, { version: -1, bloque: uno }]) nota((await pide(P, 'daniel', malo))._c === 400, 'no guarda lo que no es un bloque');

    // El saludo entre los dos celulares, en su orden
    const c = b(32), pub = b(65), az = b(16), env = b(60); nota((await pide(S, 'daniel', { paso: 'llega', pub, azar: az }))._c === 409, 'nadie llega antes de abrir'); nota((await pide(S, 'daniel', { paso: 'abre', compromiso: c }))._c === 200, 'el primero se compromete');
    nota((await pide(S, 'daniel', { paso: 'muestra', pub, azar: az }))._c === 409, 'no puede mostrar lo suyo antes de que llegue el otro'); nota((await pide(S, 'daniel', { paso: 'llega', pub, azar: az }))._c === 200, 'llega el otro'); nota((await pide(S, 'daniel', { paso: 'llega', pub: b(65), azar: az }))._c === 409, 'un tercero ya no entra');
    nota((await pide(S, 'daniel', { paso: 'pasa', envuelta: env }))._c === 409, 'la llave no va antes del número'); nota((await pide(S, 'daniel', { paso: 'muestra', pub, azar: az }))._c === 200, 'muestra lo suyo'); nota((await pide(S, 'daniel', { paso: 'muestra', pub: b(65), azar: az }))._c === 409, 'y ya no lo cambia');
    nota((await pide(S, 'daniel', { paso: 'pasa', envuelta: env }))._c === 200, 'pasa la llave, cerrada'); r = await pide(G, 'daniel'); nota(r.compromiso === c && r.envuelta === env && r.pubA === pub && !('_id' in r) && !('expira' in r), 'el otro la recoge', r);
    nota(!(await pide(G, 'avan', {}, 'publica')).compromiso, 'cada cuenta ve solo lo suyo'); await Varios.Pareja.updateOne({ _id: 'daniel' }, { $set: { expira: new Date(Date.now() - 1000) } }); nota(!(await pide(G, 'daniel')).compromiso && (await pide(S, 'daniel', { paso: 'pasa', envuelta: env }))._c === 409, 'a los diez minutos ya no sirve');
    await pide(S, 'daniel', { paso: 'abre', compromiso: c }); await pide(S, 'daniel', { paso: 'cierra' }); nota(!(await pide(G, 'daniel')).compromiso, 'cerrar lo borra'); nota((await pide(S, 'daniel', { paso: 'otra' }))._c === 400, 'un paso raro no existe');

    // Quién puede
    nota((await pide(R, 'ana', {}, 'publica'))._c !== 200 && (await pide(R, 'ana'))._c === 403, 'sin el plan no'); r = await pide(R, 'avan', {}, 'publica'); nota(r._c === (PlanApp.FUNCIONES.find(f => f.id === 'varios_equipos').existe ? 200 : 404), 'con Avanzado, cuando exista', r);
    nota((await pide(D, 'ana', {}, 'publica'))._c === 200, 'dejar de compartir nunca pide plan'); await pide(P, 'daniel', { version: 3, bloque: uno }); await pide(D, 'daniel'); nota((await pide(R, 'daniel')).version === 0 && await Varios.Bloque.countDocuments({ _id: 'daniel' }) === 0, 'borrar lo borra de verdad');
    await pide(P, 'daniel', { version: 0, bloque: uno }); await Varios.olvidar(['daniel', 'otra']); nota(await Varios.Bloque.countDocuments() === 0, 'al cerrar la cuenta también'); nota(!registros.some(x => x.includes(uno.slice(0, 20)) || x.includes(c)), 'nada de esto queda en los registros');
    const ix = await Varios.Pareja.collection.indexes(); nota(ix.some(i => i.key.expira && i.expireAfterSeconds === 0), 'MongoDB borra solo el saludo vencido');
    await mongoose.disconnect(); await m.stop(); console.log(`\nNEXA EN VARIOS CELULARES: ${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
