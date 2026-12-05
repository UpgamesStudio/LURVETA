/**
 * Lurveta Shield — restablecimiento de contraseña con el servidor REAL (index.js) y MongoDB en memoria:
 * el token del enlace solo se guarda como hash, el hash guardado no sirve como token, el código de 6
 * dígitos entrega un permiso nuevo de un solo uso (también en paralelo) y los enlaces en claro emitidos
 * antes del cambio siguen valiendo hasta caducar. Sin correo real. Autónomo: `node test/shieldReset.test.js`.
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
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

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
        const { insertedId: id } = await U.insertOne({ usuario: 'rita', email: 'rita@ejemplo.test', password: await bcrypt.hash('vieja-clave', 4), sesionVer: 0, emailVerificado: true });
        const post = async (ruta, body) => { const r = await fetch(A + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
        const reset = (token, password = 'nueva-clave-1') => post('/auth/reset-password', { token, password });

        // 1. El enlace del correo solo queda como hash
        assert.equal((await post('/auth/forgot-password', { email: 'rita@ejemplo.test' })).s, 200);
        let u = await U.findOne({ _id: id });
        assert.match(u.resetPasswordToken, /^h1:[0-9a-f]{64}$/, 'token guardado como hash');
        assert.equal((await reset(u.resetPasswordToken)).s, 400, 'el valor guardado no sirve como token');
        assert.equal((await reset(u.resetPasswordToken.slice(3))).s, 400, 'tampoco su parte hexadecimal');
        console.log('  ✓ forgot-password guarda solo el hash; lo guardado no restablece nada');

        // 2. Código de 6 dígitos → permiso nuevo, de un solo uso aunque lleguen dos a la vez
        await U.updateOne({ _id: id }, { $set: { resetCodigoHash: sha(`${id}:123456:${JWT}`), resetCodigoExpires: new Date(Date.now() + 6e5), resetCodigoIntentos: 0 } });
        const dos = await Promise.all([1, 2].map(() => post('/auth/reset-codigo', { email: 'rita@ejemplo.test', codigo: '123456' })));
        const buenos = dos.filter(r => r.s === 200);
        assert.equal(buenos.length, 1, 'el mismo código en paralelo: un solo permiso');
        const permiso = buenos[0].d.token;
        assert.match(permiso, /^[0-9a-f]{64}$/);
        u = await U.findOne({ _id: id });
        assert.equal(u.resetPasswordToken, 'h1:' + sha(permiso), 'el permiso entregado tampoco se guarda en claro');
        let r = await reset(permiso);
        assert.equal(r.s, 200, r.d.error);
        u = await U.findOne({ _id: id });
        assert.ok(await bcrypt.compare('nueva-clave-1', u.password)); assert.equal(u.sesionVer, 1, 'cierra las sesiones anteriores');
        assert.equal(u.resetPasswordToken, null);
        assert.equal((await reset(permiso, 'otra-clave-2')).s, 400, 'un solo uso');
        console.log('  ✓ reset-codigo: permiso nuevo hasheado y de un solo uso; reset cambia la clave y revoca sesiones');

        // 3. Enlace en claro emitido antes del cambio: vale hasta su caducidad, después no
        const viejo = crypto.randomBytes(32).toString('hex');
        await U.updateOne({ _id: id }, { $set: { resetPasswordToken: viejo, resetPasswordExpires: new Date(Date.now() + 6e5) } });
        assert.equal((await reset(viejo, 'clave-legado-3')).s, 200, 'enlace anterior todavía vigente');
        await U.updateOne({ _id: id }, { $set: { resetPasswordToken: viejo, resetPasswordExpires: new Date(Date.now() - 1000) } });
        assert.equal((await reset(viejo, 'clave-legado-4')).s, 400, 'caducado');
        for (const raro of [{ $ne: null }, ['a'], 'x'.repeat(64)]) assert.equal((await reset(raro)).s, 400, 'tokens con forma inválida');
        console.log('  ✓ compatibilidad: enlaces anteriores hasta caducar; entradas no hexadecimales rechazadas');

        // 4. H20 · verificación de email: se guarda el hash; el hash guardado no verifica; enlaces anteriores en claro valen
        const { insertedId: idV } = await U.insertOne({ usuario: 'vera', email: 'vera@ejemplo.test', password: await bcrypt.hash('clave-vera-1', 4), sesionVer: 0, emailVerificado: false });
        const tokV = (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'vera', password: 'clave-vera-1' }) })).json()).token;
        await fetch(A + '/auth/email-reenviar', { method: 'POST', headers: { Authorization: 'Bearer ' + tokV } });   // sin proveedor de correo: 503, pero ya guardó
        const guardado = (await U.findOne({ _id: idV })).emailVerifToken;
        assert.match(guardado, /^h1:[a-f0-9]{64}$/, 'solo el hash queda en la BD');
        const verificar = t => fetch(A + '/auth/verify-email/' + encodeURIComponent(t), { redirect: 'manual' });
        await verificar(guardado); await verificar(guardado.slice(3));
        assert.equal((await U.findOne({ _id: idV })).emailVerificado, false, 'lo guardado (con o sin prefijo) no verifica');
        const tV = crypto.randomBytes(32).toString('hex');
        await U.updateOne({ _id: idV }, { $set: { emailVerifToken: 'h1:' + sha(tV), emailVerifExpires: new Date(Date.now() + 6e5) } });
        await verificar(tV);
        let v = await U.findOne({ _id: idV });
        assert.deepEqual([v.emailVerificado, v.emailVerifToken], [true, null], 'el enlace verifica y se consume');
        const vLegado = crypto.randomBytes(32).toString('hex');
        await U.updateOne({ _id: idV }, { $set: { emailVerificado: false, emailVerifToken: vLegado, emailVerifExpires: new Date(Date.now() + 6e5) } });
        await verificar(vLegado);
        assert.equal((await U.findOne({ _id: idV })).emailVerificado, true, 'enlace anterior en claro vigente');
        console.log('  ✓ H20: verificación de email con hash guardado; lo guardado no verifica; enlaces anteriores hasta caducar');
        console.log('shieldReset: pruebas OK');
    } catch (e) { console.error(log.slice(-3000)); throw e; }
    finally { srv.kill(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
