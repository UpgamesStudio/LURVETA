/**
 * Lurveta Shield — login del panel admin (rutas/adminPanel.js) con las banderas de Fase 1:
 * ADMIN_JWT_SECRET, SHIELD_ADMIN_MFA y SHIELD_ADMIN_PIN. Sin banderas el comportamiento es el anterior.
 * MongoDB en memoria, cuentas sintéticas. Autónomo: `node test/shieldAdmin.test.js`.
 */
'use strict';
process.env.JWT_SECRET = 'secreto-de-pruebas-shield-admin-0123456789';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1/no-se-usa';
process.env.OWNER_EMAIL = 'duena@ejemplo.test';
process.env.ADMIN_PIN = 'pin-de-prueba-largo';
const assert = require('assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const tfa = require('../modulos/twoFactor');

const logger = { info() {}, warn() {}, error() {} };
const M = (n, s) => mongoose.models[n] || mongoose.model(n, new mongoose.Schema(s, { strict: false }));

(async () => {
    const mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('shieldadmin'));
    const Usuario = M('Usuario', { usuario: String, email: String, password: String, adminRol: String, adminPermisos: [String], adminPermisosV: Number });
    const pass = await bcrypt.hash('clave-de-prueba', 4);
    await Usuario.create([{ usuario: 'duena', email: 'duena@ejemplo.test', password: pass },
        { usuario: 'teso', email: 'teso@ejemplo.test', password: pass, adminRol: 'tesorero', adminPermisos: ['finanzas'], adminPermisosV: 2 }]);

    const app = express(); app.use(express.json());
    require('../rutas/adminPanel').registrar(app, { Usuario, Juego: M('Juego', {}), Comentario: M('Comentario', {}), Notificacion: M('Notificacion', {}), Pago: M('Pago', {}),
        JWT_SECRET: process.env.JWT_SECRET, logger, twoFactor: tfa, authLimiter: (q, r, n) => n() });
    const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
    const login = async body => { const r = await fetch(base + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
    const me = async t => (await fetch(base + '/admin/auth/me', { headers: { 'x-admin-token': t } })).status;
    const flags = o => { for (const k of ['SHIELD_ADMIN_MFA', 'SHIELD_ADMIN_PIN']) delete process.env[k]; Object.assign(process.env, o); };
    try {
        // Sin banderas: igual que antes (contraseña sin 2FA y PIN solo entran)
        let r = await login({ email: 'teso', password: 'clave-de-prueba' });
        assert.equal(r.s, 200); const tokTeso = r.d.adminToken;
        r = await login({ pin: process.env.ADMIN_PIN });
        assert.equal(r.s, 200); const tokPin = r.d.adminToken;
        assert.equal(await me(tokPin), 200);
        console.log('  ✓ sin banderas: comportamiento anterior intacto');

        // Algoritmo fijado: un token "none" o firmado con otra clave no sirve
        const none = jwt.sign({ adm: 'duena', rol: 'owner', jti: 'x', v: 0 }, null, { algorithm: 'none' });
        assert.equal(await me(none), 401);
        assert.equal(await me(jwt.sign({ adm: 'duena', rol: 'owner', jti: 'x', v: 0 }, process.env.JWT_SECRET)), 401, 'el JWT de usuario no abre el panel');
        console.log('  ✓ sesiones admin: solo HS256 con la clave del panel');

        // MFA obligatorio: sin 2FA no entra; con 2FA sí; el PIN solo deja de bastar
        flags({ SHIELD_ADMIN_MFA: 'obligatorio' });
        r = await login({ email: 'teso', password: 'clave-de-prueba' });
        assert.equal(r.s, 403); assert.equal(r.d.code, 'ADMIN_MFA_REQUERIDO');
        assert.equal(await me(tokPin), 401, 'la sesión de PIN solo, ya abierta, deja de valer');
        r = await login({ pin: process.env.ADMIN_PIN });
        assert.equal(r.s, 401); assert.equal(r.d.require2FA, true, 'PIN sin 2FA rechazado');
        const { secret } = await tfa.iniciarSetup('teso', 'teso');
        await tfa.confirmarActivacion('teso', tfa.generarTOTP(secret, -1));
        r = await login({ email: 'teso', password: 'clave-de-prueba', token2fa: tfa.generarTOTP(secret) });
        assert.equal(r.s, 200, 'con 2FA entra');
        console.log('  ✓ SHIELD_ADMIN_MFA=obligatorio: sin 2FA no hay panel; el PIN solo ya no basta');

        // PIN + 2FA del dueño: misma respuesta para cualquier fallo; la sesión es la del dueño real
        const malos = [{ email: 'teso@ejemplo.test', token2fa: '123456' }, { email: 'nadie@ejemplo.test', token2fa: '123456' }, { email: 'duena@ejemplo.test', token2fa: '123456' }, { email: 'duena@ejemplo.test' }];
        const respuestas = [];
        for (const m of malos) { r = await login({ pin: process.env.ADMIN_PIN, ...m }); assert.equal(r.s, 401); respuestas.push(r.d.error); }
        assert.equal(new Set(respuestas).size, 1, 'no revela qué cuenta existe ni si tiene 2FA');
        const dueno = await tfa.iniciarSetup('duena', 'duena');
        await tfa.confirmarActivacion('duena', tfa.generarTOTP(dueno.secret, -1));
        r = await login({ pin: 'otro-pin-equivocado', email: 'duena@ejemplo.test', token2fa: tfa.generarTOTP(dueno.secret) });
        assert.equal(r.s, 401, 'PIN equivocado');
        r = await login({ pin: process.env.ADMIN_PIN, email: 'duena@ejemplo.test', token2fa: tfa.generarTOTP(dueno.secret) });
        assert.equal(r.s, 200); assert.equal(r.d.admin.usuario, 'duena'); assert.equal(r.d.admin.rol, 'owner');
        assert.equal(jwt.decode(r.d.adminToken).adm, 'duena', 'sesión ligada a la cuenta dueña, no a una llave anónima');
        console.log('  ✓ llave maestra en modo 2fa: PIN + email dueño + su 2FA; errores indistinguibles');

        flags({ SHIELD_ADMIN_PIN: 'off' });
        r = await login({ pin: process.env.ADMIN_PIN });
        assert.equal(r.s, 403);
        console.log('  ✓ SHIELD_ADMIN_PIN=off desactiva la llave maestra');
        flags({});
        assert.equal(await me(tokTeso), 200, 'quitar las banderas no rompe sesiones normales');
        console.log('shieldAdmin: pruebas OK');
    } finally {
        srv.close(); await mongoose.disconnect(); await mongo.stop();
    }
})().catch(e => { console.error(e); process.exit(1); });
