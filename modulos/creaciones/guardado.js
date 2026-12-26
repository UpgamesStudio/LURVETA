/**
 * creaciones/guardado.js — Dónde viven: 7 días y se borran solas (TTL de Mongo). Una colección para lo creado y otra con solo
 * números: cuántas lleva cada cuenta en el mes, para que borrar no las devuelva. `repoMemoria` es la misma puerta, para las pruebas.
 */
'use strict';
const crypto = require('node:crypto');
const DIAS = 7, dentro = d => new Date(Date.now() + d * 864e5), id = () => crypto.randomBytes(12).toString('hex');
const mesDe = (en = new Date()) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Bogota' }).format(en).slice(0, 7);

function repoMongo(mongoose) {
    const C = () => mongoose.connection.collection('nexa_creaciones'), N = () => mongoose.connection.collection('nexa_creaciones_mes');
    return {
        async indices() { await Promise.all([C().createIndex({ vence: 1 }, { expireAfterSeconds: 0 }), C().createIndex({ usuario: 1, pedidoId: 1 }, { unique: true }), C().createIndex({ usuario: 1, cambiado: -1 }), C().createIndex({ estado: 1, hasta: 1 }), C().createIndex({ 'compartida.token': 1 }, { unique: true, partialFilterExpression: { 'compartida.token': { $type: 'string' } } }), N().createIndex({ expira: 1 }, { expireAfterSeconds: 0 })]); },
        /** La guarda, o devuelve la que ya había con ese número de pedido (el celular reintentó). */
        async nueva(d) { try { await C().insertOne(d); return { nueva: true, c: d }; } catch (e) { if (e.code !== 11000) throw e; return { nueva: false, c: await C().findOne({ usuario: d.usuario, pedidoId: d.pedidoId }) }; } },
        /** Mongo borra lo vencido cada minuto: lo que ya venció no se entrega aunque siga ahí. */
        una: (usuario, _id) => C().findOne({ _id, usuario, vence: { $gt: new Date() } }),
        lista: usuario => C().find({ usuario, vence: { $gt: new Date() } }, { projection: { json: 0, antes: 0, 'trabajo.sigue': 0 } }).sort({ cambiado: -1 }).limit(60).toArray(),
        /** Solo escribe si sigue como se esperaba: dos cambios a la vez no se pisan. */
        async pon(usuario, _id, set, si = {}) { const r = await C().updateOne({ _id, usuario, ...si }, { $set: { ...set, cambiado: new Date() } }); return r.matchedCount === 1; },
        /** El siguiente de la fila que no tenga nadie, prestado por `ms`. Dos servidores nunca toman el mismo. */
        toma: ms => C().findOneAndUpdate({ estado: 'creando', hasta: { $lte: new Date() }, vence: { $gt: new Date() } }, { $set: { hasta: new Date(Date.now() + ms), turno: id() }, $inc: { intentos: 1 } }, { sort: { hasta: 1 }, returnDocument: 'after' }).then(r => (r && r.value !== undefined ? r.value : r)),
        porToken: token => C().findOne({ 'compartida.token': token, vence: { $gt: new Date() } }),
        async reporta(_id, quien) { await C().updateOne({ _id }, { $addToSet: { reportes: quien } }); const c = await C().findOne({ _id }, { projection: { reportes: 1 } }); return c?.reportes?.length || 0; },
        async borra(usuario, _id) { return (await C().deleteOne({ _id, usuario })).deletedCount === 1; },
        async borraTodo(usuario) { return (await C().deleteMany({ usuario })).deletedCount; },
        async cuenta(usuario) { const r = await N().findOne({ _id: `${usuario}|${mesDe()}` }); return r?.n || {}; },
        async suma(usuario, que, n) { await N().updateOne({ _id: `${usuario}|${mesDe()}` }, { $inc: { [`n.${que}`]: n }, $setOnInsert: { expira: dentro(70) } }, { upsert: true }); },
    };
}
function repoMemoria() {
    const L = new Map(), N = new Map(), copia = x => x && structuredClone(x), vivas = () => [...L.values()].filter(c => c.vence > new Date());
    return {
        L, async indices() {},
        async nueva(d) { const ya = vivas().find(c => c.usuario === d.usuario && c.pedidoId === d.pedidoId); if (ya) return { nueva: false, c: copia(ya) }; L.set(d._id, copia(d)); return { nueva: true, c: d }; },
        async una(u, i) { const c = L.get(i); return c && c.usuario === u && c.vence > new Date() ? copia(c) : null; },
        async lista(u) { return vivas().filter(c => c.usuario === u).sort((a, b) => b.cambiado - a.cambiado).map(copia); },
        async pon(u, i, set, si = {}) { const c = L.get(i); if (!c || c.usuario !== u || Object.entries(si).some(([k, v]) => c[k] !== v)) return false; Object.assign(c, copia(set), { cambiado: new Date() }); return true; },
        async toma(ms) { const c = vivas().filter(x => x.estado === 'creando' && x.hasta <= new Date()).sort((a, b) => a.hasta - b.hasta)[0]; if (!c) return null; Object.assign(c, { hasta: new Date(Date.now() + ms), turno: id(), intentos: (c.intentos || 0) + 1 }); return copia(c); },
        async porToken(t) { return copia(vivas().find(c => c.compartida?.token === t)); },
        async reporta(i, q) { const c = L.get(i); if (!c) return 0; c.reportes = [...new Set([...(c.reportes || []), q])]; return c.reportes.length; },
        async borra(u, i) { const c = L.get(i); return !!c && c.usuario === u && L.delete(i); },
        async borraTodo(u) { let n = 0; for (const [k, c] of L) if (c.usuario === u) { L.delete(k); n++; } return n; },
        async cuenta(u) { return { ...N.get(u) }; }, async suma(u, q, n) { const c = N.get(u) || {}; c[q] = (c[q] || 0) + n; N.set(u, c); },
    };
}
module.exports = { repoMongo, repoMemoria, DIAS, dentro, id, mesDe };
