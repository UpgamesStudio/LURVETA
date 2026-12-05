/**
 * Lurveta Business — Fase 1 con el servidor REAL (index.js) y MongoDB en memoria: elegir Personal/Business
 * no toca saldo, plan, rol ni publicaciones; el espacio se crea una sola vez (también en paralelo), se conserva
 * al volver a Personal y al cambiar de nombre de usuario; cada cuenta solo ve el suyo. Cuentas sintéticas.
 * Autónomo: `node test/business.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const { habilitado, limpiarNombre } = require('../rutas/business');

// La bandera la decide el servidor: producción solo con '1'
assert.equal(habilitado({ NODE_ENV: 'production' }), false);
assert.equal(habilitado({ NODE_ENV: 'production', BUSINESS_EXPERIENCE_ENABLED: '1' }), true);
assert.equal(habilitado({ NODE_ENV: 'development' }), false);
assert.equal(habilitado({ NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1' }), true);
assert.equal(limpiarNombre('  Mi <b>estudio</b>\n\u0007 ' + 'x'.repeat(80)).length, 60);
assert.ok(!/[<>\u0007\n]/.test(limpiarNombre('a<b>\n\u0007c')));
console.log('  ✓ bandera: apagada salvo BUSINESS_EXPERIENCE_ENABLED=1; nombre saneado');

const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');   // replica set: el cambio de nombre usa transacciones
    const PORT = 7000 + Math.floor(Math.random() * 400), A = `http://127.0.0.1:${PORT}`;   // fuera de los puertos que fetch bloquea (6566, 6665-6669, 6697…)
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    const cli = await MongoClient.connect(m.getUri());
    try {
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        const db = cli.db('upgames'), U = db.collection('usuarios'), W = db.collection('business_workspaces');
        const pass = await bcrypt.hash('clave-de-prueba', 4);
        const base = { password: pass, emailVerificado: true, sesionVer: 0, saldo: 12.5, upcoins: { compradas: 40, ganadas: 7 }, planHasta: new Date(Date.now() + 864e5), adminRol: '', verificadoNivel: 1, listaSeguidores: ['zoe'] };
        await U.insertMany([{ usuario: 'ana', email: 'ana@ejemplo.test', ...base }, { usuario: 'beto', email: 'beto@ejemplo.test', ...base }]);
        const antes = await U.findOne({ usuario: 'ana' });
        const entrar = async u => (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
        let tA = await entrar('ana'); const tB = await entrar('beto');
        assert.ok(tA && tB, 'login de prueba');
        const llamar = async (t, metodo, ruta, body) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json(), cc: r.headers.get('cache-control') }; };

        // Sin sesión y con datos inválidos
        assert.equal((await llamar(null, 'GET', '/business/me')).s, 401);
        assert.equal((await llamar(null, 'PATCH', '/business/me/experience', { modo: 'business' })).s, 401);
        for (const modo of ['admin', 'Business', '', null, { $ne: 1 }]) assert.equal((await llamar(tA, 'PATCH', '/business/me/experience', { modo })).s, 400, `modo ${JSON.stringify(modo)}`);
        let r = await llamar(tA, 'GET', '/business/me');
        assert.deepEqual([r.s, r.d.modo, r.d.workspace], [200, null, null], 'cuenta existente: sin elección y sin espacio');
        assert.match(r.cc, /no-store/);
        console.log('  ✓ exige sesión; solo acepta personal|business; cuenta histórica sin cambios hasta que elige');

        // Business: espacio único aunque lleguen varias peticiones; campos ajenos del body se ignoran
        const varias = await Promise.all([1, 2, 3, 4].map(i => llamar(tA, 'PATCH', '/business/me/experience', { modo: 'business', nombre: `Estudio ${i}`, actividad: 'desarrollador', duenoId: '000000000000000000000000', planId: 'pase365', adminRol: 'admin', saldo: 9999 })));
        assert.ok(varias.every(x => x.s === 200), JSON.stringify(varias.map(x => x.d)));
        assert.equal(await W.countDocuments({}), 1, 'un solo espacio');
        const ws = varias[0].d.workspace;
        assert.match(ws.id, /^ws_[0-9a-f]{24}$/); assert.equal(ws.actividad, 'desarrollador');
        assert.ok(varias.every(x => x.d.workspace.id === ws.id && x.d.modo === 'business'));
        console.log('  ✓ Personal → Business: crea un único espacio (concurrencia) con id opaco');

        // Nada económico, de rol ni de perfil cambia
        const despues = await U.findOne({ usuario: 'ana' });
        for (const k of ['saldo', 'upcoins', 'planHasta', 'adminRol', 'verificadoNivel', 'listaSeguidores', 'email', 'password', 'sesionVer'])
            assert.deepEqual(despues[k], antes[k], `${k} intacto`);
        assert.deepEqual(Object.keys(despues.experiencia).sort(), ['actualizado', 'modo', 'version']);
        console.log('  ✓ saldo, UpCoins, plan, rol, verificación, seguidores y sesión intactos');

        // Volver a Personal conserva el espacio; volver a Business lo reutiliza (sin renombrarlo)
        r = await llamar(tA, 'PATCH', '/business/me/experience', { modo: 'personal' });
        assert.equal(r.d.modo, 'personal'); assert.equal(r.d.workspace.id, ws.id, 'Personal conserva el espacio');
        r = await llamar(tA, 'PATCH', '/business/me/experience', { modo: 'business', nombre: 'Otro nombre' });
        assert.equal(r.d.workspace.id, ws.id); assert.equal(r.d.workspace.nombre, ws.nombre);
        assert.equal(await W.countDocuments({}), 1);
        console.log('  ✓ Business → Personal → Business: el espacio se conserva y se reutiliza');

        // Aislamiento: beto no ve el espacio de ana; nombre por defecto si no escribe uno
        r = await llamar(tB, 'GET', '/business/me');
        assert.deepEqual([r.d.modo, r.d.workspace], [null, null]);
        r = await llamar(tB, 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.notEqual(r.d.workspace.id, ws.id); assert.equal(r.d.workspace.nombre, 'Espacio de @beto');
        console.log('  ✓ cada cuenta solo ve y crea su propio espacio');

        // Cambio de nombre de usuario (rutas/perfil.js): el espacio sigue ligado a la cuenta
        r = await llamar(tA, 'PUT', '/usuarios/update-username', { nuevoUsuario: 'ana_studio', password: 'clave-de-prueba' });
        assert.equal(r.s, 200, JSON.stringify(r.d));
        tA = r.d.nuevoToken || r.d.token || await entrar('ana_studio');
        r = await llamar(tA, 'GET', '/business/me');
        assert.equal(r.d.modo, 'business'); assert.equal(r.d.workspace.id, ws.id);
        console.log('  ✓ tras cambiar el nombre de usuario el espacio y la elección se conservan');
        console.log('business: pruebas OK');
    } catch (e) { console.error(log.slice(-3000)); throw e; }
    finally { srv.kill(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
