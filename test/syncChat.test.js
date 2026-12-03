'use strict';
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { cambios, historial } = require('../modulos/syncChat');
(async () => {
    const server = await MongoMemoryServer.create();
    try {
        await mongoose.connect(server.getUri('chat'));
        const M = mongoose.model('SyncChatPrueba', new mongoose.Schema({ grupo: String, fecha: Date, actualizado: Date }));
        const now = Date.now(), fecha = new Date(now - 500);
        await M.insertMany(Array.from({ length: 605 }, () => ({ grupo: 'a', fecha, actualizado: fecha })));
        await M.create({ grupo: 'b', fecha, actualizado: fecha });
        const viejo = await M.create({ grupo: 'a', fecha: new Date(now - 60000), actualizado: fecha });
        const legacy = await M.create({ grupo: 'a', fecha });
        const query = { desde: now - 1000 };
        const ids = new Set(); let q = query, paginas = 0;
        do {
            const r = await cambios(M, { grupo: 'a' }, q, now + paginas);
            assert.ok(r.mensajes.length <= 300);
            for (const m of r.mensajes) { assert.equal(m.grupo, 'a'); assert.ok(!ids.has(String(m._id))); ids.add(String(m._id)); }
            paginas++;
            q = r.pagina ? { ...query, ...r.pagina } : null;
            assert.ok(paginas <= 3);
        } while (q);
        assert.equal(ids.size, 607);
        assert.ok(ids.has(String(viejo._id)) && ids.has(String(legacy._id)));
        const antiguos = new Set(); let antes = 0, id = '';
        for (;;) {
            const lote = await M.find(historial({grupo:'a'}, antes, id)).sort({fecha:-1,_id:-1}).limit(40).lean();
            if (!lote.length) break;
            for (const m of lote) { assert.ok(!antiguos.has(String(m._id))); antiguos.add(String(m._id)); }
            const fin = lote.at(-1); antes = +fin.fecha; id = String(fin._id);
        }
        assert.equal(antiguos.size,607);
        console.log('Chat: 607 mensajes en sincronización e historial, sin pérdidas ni duplicados.');
    } finally { await mongoose.disconnect(); await server.stop(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
