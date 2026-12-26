/**
 * Lo creado, guardado en un Mongo de verdad (en memoria, no toca producción): la misma puerta que usa el servidor.
 *   node test/creaciones.mongo.test.js
 */
'use strict';
const mongoose = require('mongoose'), { MongoMemoryServer } = require('mongodb-memory-server'), G = require('../modulos/creaciones/guardado');
let bien = 0, mal = 0; const nota = (ok, que, x) => { ok ? bien++ : mal++; console.log(`${ok ? '✓' : '✗'} ${que}${ok ? '' : ' → ' + JSON.stringify(x)}`); };
const una = (usuario, pedidoId, mas = {}) => ({ _id: G.id(), usuario, pedidoId, clase: 'pagina', estado: 'creando', hasta: new Date(Date.now() - 1000), creado: new Date(), cambiado: new Date(), vence: G.dentro(G.DIAS), intentos: 0, json: { grande: 'x' }, ...mas });
(async () => {
    const srv = await MongoMemoryServer.create(); await mongoose.connect(srv.getUri());
    try {
        const M = G.repoMongo(mongoose); await M.indices(); await M.indices();
        const a = una('ana', 'p1'); nota((await M.nueva(a)).nueva, 'la guarda');
        const otra = await M.nueva(una('ana', 'p1')); nota(!otra.nueva && otra.c._id === a._id, 'el mismo pedido repetido devuelve la que ya había', otra);
        nota((await M.nueva(una('beto', 'p1', { estado: 'lista' }))).nueva, 'otra persona sí puede tener ese número');
        nota(await M.una('beto', a._id) === null, 'nadie ve la de otra persona');
        const turnos = await Promise.all(Array.from({ length: 8 }, () => M.toma(60000))), dio = turnos.filter(Boolean);
        nota(dio.length === 1 && dio[0]._id === a._id && dio[0].intentos === 1 && !!dio[0].turno, 'ocho servidores a la vez: solo uno la toma', turnos);
        nota(await M.toma(60000) === null, 'mientras está prestada nadie más la toma');
        nota(await M.pon('ana', a._id, { hasta: new Date(Date.now() - 1) }), 'si el servidor se cae, vence el préstamo'); const v = await M.toma(60000);
        nota(v?.intentos === 2 && v.turno !== dio[0].turno, 'y otro la sigue', v);
        nota(!(await M.pon('ana', a._id, { estado: 'lista' }, { turno: dio[0].turno })), 'el que se había caído ya no puede escribir encima');
        nota(await M.pon('ana', a._id, { estado: 'lista' }, { turno: v.turno }), 'el que la tiene sí');
        const l = await M.lista('ana'); nota(l.length === 1 && l[0].json === undefined, 'la lista no trae lo pesado', l);
        await M.pon('ana', a._id, { compartida: { token: 'tok1' } }); nota((await M.porToken('tok1'))?._id === a._id, 'se abre por su enlace');
        let choca = false; try { await M.pon('beto', (await M.lista('beto'))[0]._id, { compartida: { token: 'tok1' } }); } catch (e) { choca = e.code === 11000; } nota(choca, 'dos enlaces iguales no pueden existir');
        nota(await M.reporta(a._id, 'x') === 1 && await M.reporta(a._id, 'x') === 1 && await M.reporta(a._id, 'y') === 2, 'un reporte por persona');
        await M.pon('ana', a._id, { vence: new Date(Date.now() - 1000) });
        nota(await M.una('ana', a._id) === null && await M.porToken('tok1') === null && (await M.lista('ana')).length === 0, 'vencida no se entrega, aunque Mongo todavía no la haya borrado');
        await Promise.all(Array.from({ length: 10 }, () => M.suma('ana', 'pagina', 1))); nota((await M.cuenta('ana')).pagina === 10, 'la cuenta del mes no pierde ninguna', await M.cuenta('ana'));
        const ix = await mongoose.connection.collection('nexa_creaciones').indexes(); nota(ix.some(i => i.key.vence === 1 && i.expireAfterSeconds === 0), 'se borran solas al vencer', ix);
        nota(!(await M.borra('ana', (await M.lista('beto'))[0]._id)), 'nadie borra la de otra persona'); nota(await M.borraTodo('beto') === 1 && (await M.lista('beto')).length === 0, 'borrar todo');
    } finally { await mongoose.disconnect(); await srv.stop(); }
    console.log(`CREACIONES EN MONGO: ${bien} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
