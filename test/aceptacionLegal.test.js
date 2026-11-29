/**
 * Aceptación de Términos y Privacidad (banner «Antes de continuar»): versiones en sincronía con los
 * documentos, constancia por cuenta y sesión contra MongoDB en memoria y el HTML de la biblioteca.
 * Autónomo: `node test/aceptacionLegal.test.js` (o `npm test`).
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { once } = require('events');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Version = require('../modulos/versionLegal');
const Aceptacion = require('../modulos/aceptacionLegal');

const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, f), 'utf8');
let passed = 0;
async function test(n, fn) { try { await fn(); passed++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.stack || e.message}`); process.exitCode = 1; } }

(async () => {
    console.log('aceptacionLegal');

    await test('la versión es la que muestran los documentos y la misma en el navegador', () => {
        assert.match(leer('public/terminos_condiciones.html'), new RegExp(`<span>Versión ${Version.TERMINOS.replace('.', '\\.')}</span>`));
        assert.match(leer('public/politica-privacidad.html'), new RegExp(`<span>Versión ${Version.PRIVACIDAD.replace('.', '\\.')}</span>`));
        const cliente = /const TERMINOS_VERSION = '([^']+)'/.exec(leer('public/js/11-bienvenida.js'))?.[1];
        assert.equal(cliente, Version.VERSION);
        assert.ok(leer('public/script.js').includes(`const TERMINOS_VERSION = '${Version.VERSION}'`), 'script.js al día');
    });

    await test('la biblioteca trae el banner como plantilla y sin la bienvenida animada', () => {
        const html = leer('public/biblioteca.html');
        assert.ok(!html.includes('onboarding-modal'), 'sin la bienvenida antigua');
        const tpl = /<template id="ug-legal-tpl">([\s\S]*?)<\/template>/.exec(html)?.[1];
        assert.ok(tpl, 'plantilla del banner');
        assert.ok(tpl.includes('>Antes de continuar<') && tpl.includes('Conoce las reglas que hacen de Lurveta una comunidad segura'));
        assert.ok(tpl.includes('href="/public/terminos_condiciones.html"') && tpl.includes('href="/public/politica-privacidad.html"'));
        assert.ok(tpl.includes('>Aceptar y continuar<') && tpl.includes('>No acepto<'));
        assert.equal((tpl.match(/<li><h3>/g) || []).length, 6, 'seis secciones del resumen');
        assert.ok(html.includes('lurveta-legal.css'));
        const js = leer('public/js/11-bienvenida.js');
        assert.ok(!/ugBienvAnim|UG_AB|\/ab\/evento/.test(js), 'sin la animación ni la prueba A/B');
        assert.ok(!/UG_INVITADO\s*\|\|/.test(js), 'los invitados no quedan excluidos');
    });

    await test('login dirige destinos internos a la biblioteca antes de volver y la API tiene plazo', () => {
        const login = leer('login.html'), js = leer('public/js/11-bienvenida.js');
        assert.ok(login.includes("legal_destino=' + encodeURIComponent(destino)"));
        assert.ok(js.includes("url.origin === location.origin"));
        assert.ok(js.includes('controller.abort()') && js.includes('10000'));
        assert.ok(leer('index.js').includes("jti: crypto.randomBytes(16).toString('hex')"));
    });

    const mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('legal'));
    const secreto = 'secreto-de-pruebas-legal';
    const app = express();
    app.use(express.json());
    const tokenDePeticion = req => /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1];
    const verificarToken = (req, res, next) => {
        try { req.userTokenData = jwt.verify(tokenDePeticion(req), secreto); req.usuario = req.userTokenData.usuario; next(); }
        catch (_) { res.status(401).json({ success: false, code: 'TOKEN_INVALID' }); }
    };
    const { Modelo } = require('../rutas/legal').registrar(app, { verificarToken, tokenDePeticion, mongoose, logger: { error() {} } });
    await Modelo.init();
    await test('la constancia expira automáticamente a los cinco años', async () => {
        const indices = await Modelo.collection.indexes();
        assert.ok(indices.some(i => i.key.fecha === 1 && i.expireAfterSeconds === 5 * 365 * 24 * 60 * 60));
    });
    const server = app.listen(0); await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    const pedir = (token, metodo = 'GET', cuerpo) => fetch(`${base}/legal/aceptacion`, { method: metodo, headers: { 'Content-Type': 'application/json', 'User-Agent': 'prueba/1.0', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo && JSON.stringify(cuerpo) })
        .then(async r => ({ status: r.status, d: await r.json(), cc: r.headers.get('cache-control') }));
    const sesion = (usuario, extra = {}) => jwt.sign({ usuario, ...extra }, secreto, { expiresIn: '1h' });

    try {
        const t1 = sesion('ana', { n: 1 });
        await test('sin sesión no se registra nada', async () => {
            assert.equal((await pedir(null, 'POST', { version: Version.VERSION, acepto: true })).status, 401);
        });
        await test('una sesión nueva todavía no aceptó', async () => {
            const r = await pedir(t1);
            assert.equal(r.status, 200); assert.equal(r.d.aceptada, false); assert.equal(r.d.version, Version.VERSION);
            assert.match(r.cc, /no-store/);
        });
        await test('sin aceptación explícita o con otra versión no cuenta', async () => {
            assert.equal((await pedir(t1, 'POST', { version: Version.VERSION })).d.code, 'ACEPTACION_EXPLICITA');
            assert.equal((await pedir(t1, 'POST', { version: Version.VERSION, acepto: 'true' })).status, 400);
            const r = await pedir(t1, 'POST', { version: 'T1.0-P1.0', acepto: true });
            assert.equal(r.status, 409); assert.equal(r.d.code, 'VERSION_DESACTUALIZADA'); assert.equal(r.d.version, Version.VERSION);
            assert.equal(await Modelo.countDocuments(), 0);
        });
        await test('guarda la constancia con cuenta, sesión, versión y fecha (nunca el token)', async () => {
            const r = await pedir(t1, 'POST', { version: Version.VERSION, acepto: true });
            assert.equal(r.status, 200); assert.ok(r.d.success && r.d.fecha);
            const c = await Modelo.findOne({ usuario: 'ana' }).lean();
            assert.equal(c.version, Version.VERSION); assert.equal(c.terminos, Version.TERMINOS); assert.equal(c.privacidad, Version.PRIVACIDAD);
            assert.equal(c.sesion, Aceptacion.huella(t1)); assert.ok(!JSON.stringify(c).includes(t1), 'el token no se guarda');
            assert.ok(c.fecha instanceof Date && c.emitida instanceof Date); assert.equal(c.navegador, 'prueba/1.0');
            assert.equal((await pedir(t1)).d.aceptada, true);
        });
        await test('repetir en la misma sesión (o en dos pestañas a la vez) no duplica ni cambia la primera fecha', async () => {
            const antes = (await Modelo.findOne({ usuario: 'ana' }).lean()).fecha.getTime();
            await Promise.all([1, 2, 3].map(() => pedir(t1, 'POST', { version: Version.VERSION, acepto: true })));
            assert.equal(await Modelo.countDocuments({ usuario: 'ana' }), 1);
            assert.equal((await Modelo.findOne({ usuario: 'ana' }).lean()).fecha.getTime(), antes);
        });
        await test('cada inicio de sesión (y cada cuenta) pide su propia aceptación', async () => {
            const t2 = sesion('ana', { n: 2 }), otra = sesion('beto');
            assert.equal((await pedir(t2)).d.aceptada, false, 'nuevo login de la misma cuenta');
            assert.equal((await pedir(otra)).d.aceptada, false, 'otra cuenta');
            await pedir(t2, 'POST', { version: Version.VERSION, acepto: true });
            assert.equal(await Modelo.countDocuments({ usuario: 'ana' }), 2);
            assert.equal((await pedir(t1)).d.aceptada, true, 'la sesión anterior conserva su constancia');
        });
    } finally {
        server.close();
        await mongoose.disconnect();
        await mongo.stop();
    }
    console.log(`\naceptacionLegal: ${passed} pruebas OK`);
})().catch(e => { console.error(e); process.exitCode = 1; });
