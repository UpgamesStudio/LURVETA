/**
 * Código de verificación al cambiar la contraseña o el correo (modulos/codigoCuenta.js) con el servidor REAL y
 * MongoDB en memoria: sin código no se cambia nada, el código va al correo actual, vale para un solo propósito,
 * es de un solo uso (también en paralelo) y se agota a los 5 intentos. Sin correo real.
 * Autónomo: `node test/codigoCuenta.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');

const JWT = crypto.randomBytes(24).toString('hex');
const espera = ms => new Promise(r => setTimeout(r, ms));
const hmac = (id, p, c) => crypto.createHmac('sha256', JWT).update(`cuenta:${id}:${p}:${c}`).digest('hex');

(async () => {
    const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: JWT, PORT: String(PORT),
        NODE_ENV: 'development', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    const cli = await MongoClient.connect(m.getUri());
    try {
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        const U = cli.db('upgames').collection('usuarios');
        const { insertedId: id } = await U.insertOne({ usuario: 'rita', email: 'rita@ejemplo.test', password: await bcrypt.hash('vieja-clave-1', 4), sesionVer: 0, emailVerificado: true });
        const pedir = async (metodo, ruta, body, cab = {}) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...cab }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
        const login = await pedir('POST', '/auth/login', { usuario: 'rita', password: 'vieja-clave-1' });
        assert.equal(login.s, 200, JSON.stringify(login.d));
        const yo = { Authorization: 'Bearer ' + login.d.token };
        const poner = async (proposito, codigo, extra = {}) => U.updateOne({ _id: id }, { $set: { cuentaCodigoHash: hmac(id, proposito, codigo), cuentaCodigoProposito: proposito, cuentaCodigoExpires: new Date(Date.now() + 6e5), cuentaCodigoIntentos: 0, ...extra } });

        // 1. Sin código no cambia nada (contraseña ni correo)
        let r = await pedir('PUT', '/usuarios/update-password', { passwordActual: 'vieja-clave-1', nuevaPassword: 'nueva-clave-1' }, yo);
        assert.equal(r.s, 400); assert.equal(r.d.code, 'CODIGO_REQUERIDO');
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: 'vieja-clave-1' }, yo);
        assert.equal(r.s, 400); assert.equal(r.d.code, 'CODIGO_REQUERIDO');
        let u = await U.findOne({ _id: id });
        assert.ok(await bcrypt.compare('vieja-clave-1', u.password)); assert.equal(u.email, 'rita@ejemplo.test');
        console.log('  ✓ sin código no se cambia la contraseña ni el correo');

        // 2. Pedir el código: se guarda solo su hash (sin proveedor de correo el servidor responde 503, no finge envío)
        r = await pedir('POST', '/usuarios/codigo-cuenta', { proposito: 'password' }, yo);
        assert.equal(r.s, 503, JSON.stringify(r.d));
        u = await U.findOne({ _id: id });
        assert.match(u.cuentaCodigoHash, /^[0-9a-f]{64}$/); assert.equal(u.cuentaCodigoProposito, 'password');
        assert.equal((await pedir('POST', '/usuarios/codigo-cuenta', { proposito: 'otra' }, yo)).s, 400, 'propósito desconocido');
        assert.equal((await pedir('POST', '/usuarios/codigo-cuenta', { proposito: 'email' })).s >= 401, true, 'sin sesión');
        console.log('  ✓ codigo-cuenta guarda solo el hash y no acepta propósitos desconocidos ni peticiones sin sesión');

        // 3. El código de la contraseña no sirve para el correo
        await poner('password', '111111');
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: 'vieja-clave-1', codigo: '111111' }, yo);
        assert.equal(r.s, 400); assert.equal((await U.findOne({ _id: id })).email, 'rita@ejemplo.test');
        console.log('  ✓ un código vale solo para su propósito');

        // 4. Contraseña: código correcto, un solo uso aunque lleguen dos a la vez
        await poner('password', '222222');
        const dos = await Promise.all(['nueva-clave-1', 'nueva-clave-2'].map(n => pedir('PUT', '/usuarios/update-password', { passwordActual: 'vieja-clave-1', nuevaPassword: n, codigo: '222222' }, yo)));
        assert.equal(dos.filter(x => x.s === 200).length, 1, JSON.stringify(dos.map(x => [x.s, x.d.error])));
        u = await U.findOne({ _id: id });
        assert.ok(await bcrypt.compare('nueva-clave-1', u.password) || await bcrypt.compare('nueva-clave-2', u.password));
        assert.equal(u.cuentaCodigoHash, null, 'el código se consume');
        const nueva = (await bcrypt.compare('nueva-clave-1', u.password)) ? 'nueva-clave-1' : 'nueva-clave-2';
        const tok = dos.find(x => x.s === 200).d.token; assert.ok(tok);
        const yo2 = { Authorization: 'Bearer ' + tok };
        console.log('  ✓ contraseña: el código correcto la cambia y es de un solo uso');

        // (el tope de intentos de contraseña, 10 cada 15 min, no es lo que se prueba aquí)
        const sinTopes = () => cli.db('upgames').collection('limites').deleteMany({});
        await sinTopes();
        // 5. Cinco intentos y se agota (aunque después se escriba el correcto)
        await poner('email', '333333');
        for (let i = 0; i < 5; i++) {
            r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: nueva, codigo: '00000' + i }, yo2);
            assert.equal(r.s, 400);
        }
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: nueva, codigo: '333333' }, yo2);
        assert.equal(r.s, 400); assert.equal(r.d.code, 'CODIGO_AGOTADO');
        console.log('  ✓ el código se agota a los 5 intentos');

        await sinTopes();
        // 6. Correo: con código nuevo y correcto se cambia; vencido no
        await poner('email', '444444', { cuentaCodigoExpires: new Date(Date.now() - 1000) });
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: nueva, codigo: '444444' }, yo2);
        assert.equal(r.s, 400, 'vencido');
        await poner('email', '555555');
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'nueva@ejemplo.test', password: nueva, codigo: '555555' }, yo2);
        assert.equal(r.s, 200, JSON.stringify(r.d));
        u = await U.findOne({ _id: id });
        assert.equal(u.email, 'nueva@ejemplo.test'); assert.equal(u.cuentaCodigoHash, null);
        console.log('  ✓ correo: vencido no sirve; el correcto lo cambia y se consume');
        console.log('\ncodigoCuenta: pruebas OK');
    } catch (e) {
        console.error(log.slice(-3000));
        throw e;
    } finally {
        srv.kill(); await cli.close(); await m.stop();
    }
})().catch(e => { console.error(e); process.exit(1); });
