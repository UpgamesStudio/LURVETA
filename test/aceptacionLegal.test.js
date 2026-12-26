/**
 * Aceptación de Términos y Privacidad (banner «Antes de continuar»): versiones en sincronía con los
 * documentos, constancia por cuenta y sesión (la web pregunta por sesión; la app, por cuenta) contra MongoDB en memoria y el HTML de la biblioteca.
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
        assert.equal(/const TERMINOS_VERSION = '([^']+)'/.exec(leer('login.html'))?.[1], Version.VERSION, 'login.html al día');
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
        assert.ok(/Si tienes cuenta y no aceptas, tu cuenta, tus Lurs y tu saldo ganado quedan iguales\..*mailto:/.test(tpl), 'dice qué pasa si no acepta y cómo pedir sus datos y su saldo');
        assert.ok(html.includes('lurveta-legal.css'));
        const js = leer('public/js/11-bienvenida.js');
        assert.ok(!/ugBienvAnim|UG_AB|\/ab\/evento/.test(js), 'sin la animación ni la prueba A/B');
        for (const x of [js, leer('public/script.js')]) assert.ok(/r\.ok && d\.enSesion && d\.version === TERMINOS_VERSION/.test(x) && !/d\.aceptada/.test(x), 'la biblioteca mira la sesión, no la cuenta');
        assert.ok(!/UG_INVITADO\s*\|\|/.test(js), 'los invitados no quedan excluidos');
    });

    // El guion del navegador (public/js/11-bienvenida.js) con una página de mentira: cuándo sale el banner y qué hace cada botón
    async function navegador({ marcas = {}, sesion = true, servidor }) {
        const tienda = { ...marcas }, pedidos = [], eventos = {}, r = { abierto: false, cerroSesion: false, ruta: '' };
        const nodo = nombre => { const oyentes = {}; return { nombre, oyentes, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, addEventListener: (e, f) => { oyentes[e] = f; }, focus() {}, scrollBy() {},
            scrollHeight: 100, clientHeight: 100, scrollTop: 0, hijos: {}, querySelector(q) { return this.hijos[q] ||= nodo(q); }, querySelectorAll: () => [], remove() { r.abierto = false; } }; };
        const raizB = nodo('ug-legal'), html = nodo('html');
        const document = { documentElement: html, activeElement: null, contains: () => false, addEventListener() {}, removeEventListener() {},
            getElementById: id => id === 'ug-legal-tpl' ? { content: { cloneNode: () => ({}) } } : id === 'ug-legal' && r.abierto ? raizB : null, body: { children: [], appendChild() { r.abierto = true; } } };
        const LS = { get: k => tienda[k] ?? null, set: (k, v) => { tienda[k] = v; }, getJSON: k => tienda[k] ?? null, setJSON: (k, v) => { tienda[k] = v; } };
        if (sesion) { LS.set('token', 'x'.repeat(40)); LS.set('user_admin', 'ana'); }
        const ventana = { crypto: globalThis.crypto, TextEncoder, navigator: { userAgent: 'Mozilla/5.0' }, matchMedia: () => ({ matches: true }), CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o.detail; } }, API_URL: '', LS, document, setTimeout, Date, console,
            location: { reload() { r.ruta = 'recarga'; }, replace: x => { r.ruta = x; } }, requestAnimationFrame: f => f(), addEventListener: (e, f) => { eventos[e] = f; }, removeEventListener() {}, dispatchEvent: e => { r.aceptado = e.detail; }, ugCerrarSesionLocal: () => { r.cerroSesion = true; },
            fetch: async (u, o = {}) => { pedidos.push(o.method || 'GET'); const d = servidor(o); return { ok: d.success, json: async () => d }; } };
        ventana.window = ventana;
        require('vm').runInNewContext(leer('public/js/11-bienvenida.js'), ventana);
        await new Promise(f => setTimeout(f, 400));
        const tocar = async q => { raizB.querySelector(q).oyentes.click(); await new Promise(f => setTimeout(f, 60)); };
        return { r, tienda, pedidos, tocar };
    }
    const vieja = { ug_legal_ses: { v: 'T9.2-P4.7', u: 'ana', s: 'x', f: '' }, ug_legal_inv: { v: 'T9.2-P4.7' } };
    await test('al salir una versión nueva, a quien ya tenía la sesión abierta le sale el banner y su «sí» queda en el servidor', async () => {
        const n = await navegador({ marcas: vieja, servidor: o => o.method === 'POST' ? (JSON.parse(o.body).acepto === true && JSON.parse(o.body).version === Version.VERSION ? { success: true, fecha: 'hoy' } : { success: false }) : { success: true, aceptada: false, version: Version.VERSION } });
        assert.equal(n.r.abierto, true, 'sale');
        await n.tocar('.ugl-si');
        assert.deepEqual([n.pedidos.join(), n.r.abierto, n.tienda.ug_legal_ses.v, n.r.cerroSesion], ['GET,POST', false, Version.VERSION, false]);
    });
    await test('quien no acepta sale de su sesión y va a la portada, sin que se registre nada', async () => {
        const n = await navegador({ marcas: vieja, servidor: () => ({ success: true, aceptada: false, version: Version.VERSION }) });
        await n.tocar('.ugl-no');
        assert.deepEqual([n.pedidos.join(), n.r.cerroSesion, n.r.ruta, n.tienda.ug_legal_ses.v], ['GET', true, '/', 'T9.2-P4.7']);
    });
    await test('a quien ya aceptó esta versión en esta sesión no se le repite; sin cuenta, solo se recuerda en el navegador', async () => {
        assert.equal((await navegador({ servidor: () => ({ success: true, aceptada: true, enSesion: true, version: Version.VERSION }) })).r.abierto, false);
        assert.equal((await navegador({ servidor: () => ({ success: true, aceptada: true, enSesion: false, version: Version.VERSION }) })).r.abierto, true, 'la cuenta aceptó en otra sesión: la biblioteca lo pide otra vez');
        const inv = await navegador({ marcas: vieja, sesion: false, servidor: () => ({ success: false }) });
        assert.equal(inv.r.abierto, true); await inv.tocar('.ugl-si');
        assert.deepEqual([inv.pedidos.length, inv.tienda.ug_legal_inv.v], [0, Version.VERSION]);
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
    // Cada cuenta con su identificador, como en la base: los primeros 8 dígitos son la fecha de creación
    let serie = 0; const cuentas = new Map(), idDeHace = dias => Math.floor((Date.now() - dias * 864e5) / 1000).toString(16).padStart(8, '0') + String(++serie).padStart(16, '0');
    const idDe = u => cuentas.get(u) || cuentas.set(u, idDeHace(1)).get(u);
    const { Modelo } = require('../rutas/legal').registrar(app, { verificarToken, tokenDePeticion, cuentaDe: async u => cuentas.has(u) ? { _id: cuentas.get(u) } : null, mongoose, logger: { error() {} } });
    await Modelo.init();
    const server = app.listen(0); await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    const pedir = (token, metodo = 'GET', cuerpo) => fetch(`${base}/legal/aceptacion`, { method: metodo, headers: { 'Content-Type': 'application/json', 'User-Agent': 'prueba/1.0', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo && JSON.stringify(cuerpo) })
        .then(async r => ({ status: r.status, d: await r.json(), cc: r.headers.get('cache-control') }));
    const sesion = (usuario, extra = {}) => jwt.sign({ usuario, uid: idDe(usuario), ...extra }, secreto, { expiresIn: '1h' });

    try {
        const t1 = sesion('ana', { n: 1 });
        await test('sin sesión no se registra nada', async () => {
            assert.equal((await pedir(null, 'POST', { version: Version.VERSION, acepto: true })).status, 401);
        });
        await test('una sesión nueva todavía no aceptó', async () => {
            const r = await pedir(t1);
            assert.equal(r.status, 200); assert.deepEqual([r.d.aceptada, r.d.enSesion, r.d.anterior], [false, false, null], 'cuenta nueva: nunca aceptó nada'); assert.equal(r.d.version, Version.VERSION);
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
            assert.deepEqual([(await pedir(t1)).d.aceptada, (await pedir(t1)).d.enSesion], [true, true]);
        });
        await test('repetir en la misma sesión (o en dos pestañas a la vez) no duplica ni cambia la primera fecha', async () => {
            const antes = (await Modelo.findOne({ usuario: 'ana' }).lean()).fecha.getTime();
            await Promise.all([1, 2, 3].map(() => pedir(t1, 'POST', { version: Version.VERSION, acepto: true })));
            assert.equal(await Modelo.countDocuments({ usuario: 'ana' }), 1);
            assert.equal((await Modelo.findOne({ usuario: 'ana' }).lean()).fecha.getTime(), antes);
        });
        await test('en otra sesión de la misma cuenta: la app no la repite y la biblioteca sí, como siempre', async () => {
            const t2 = sesion('ana', { n: 2 }), r = await pedir(t2);
            assert.deepEqual([r.d.aceptada, r.d.enSesion, r.d.anterior], [true, false, null]); assert.ok(r.d.fecha);
            await pedir(t2, 'POST', { version: Version.VERSION, acepto: true });
            assert.equal(await Modelo.countDocuments({ usuario: 'ana' }), 2);
            for (const t of [t1, t2]) assert.equal((await pedir(t)).d.enSesion, true, 'cada sesión conserva su constancia');
        });
        await test('otra cuenta no hereda nada, ni aunque mande el nombre de quien ya aceptó', async () => {
            const beto = sesion('beto'), r = await pedir(beto);
            assert.deepEqual([r.d.aceptada, r.d.enSesion, r.d.anterior], [false, false, null]);
            await pedir(beto, 'POST', { version: Version.VERSION, acepto: true, usuario: 'caro' });
            assert.equal((await pedir(sesion('caro'))).d.aceptada, false);
        });
        await test('quien aceptó una versión anterior vuelve a aceptar, y se sabe cuál fue', async () => {
            const vieja = (version, dias) => ({ usuario: 'dani', version, terminos: '9', privacidad: '4', sesion: 'x' + dias, uid: idDe('dani'), fecha: new Date(Date.now() - dias * 864e5) });
            await Modelo.create([vieja('T9.1-P4.6', 40), vieja('T9.2-P4.7', 9)]);
            const t = sesion('dani'), r = await pedir(t);
            assert.deepEqual([r.d.aceptada, r.d.enSesion, r.d.anterior, r.d.fecha], [false, false, 'T9.2-P4.7', null]);
            await pedir(t, 'POST', { version: Version.VERSION, acepto: true });
            const d = (await pedir(sesion('dani', { n: 2 }))).d; assert.deepEqual([d.aceptada, d.anterior], [true, null]);
            assert.equal(await Modelo.countDocuments({ usuario: 'dani' }), 3, 'las constancias viejas se quedan');
        });
        await test('un nombre que fue de otra cuenta no trae lo que aceptó esa, aunque la nueva dueña sea más vieja', async () => {
            const primera = sesion('eva'), acepta = { version: Version.VERSION, acepto: true }; await pedir(primera, 'POST', acepta);
            const suya = await Modelo.findOne({ usuario: 'eva' }).lean(); assert.equal(suya.uid, idDe('eva'), 'la constancia dice de qué cuenta es');
            assert.equal((await pedir(sesion('eva', { n: 2 }))).d.aceptada, true);
            for (const dias of [900, 0]) {   // eliminan la cuenta de eva y el nombre lo toma otra: una vieja que se renombra, o una nueva
                const otra = sesion('eva', { uid: idDeHace(dias), n: dias }), d = (await pedir(otra)).d;
                assert.deepEqual([d.aceptada, d.enSesion, d.anterior], [false, false, null], `cuenta de hace ${dias} días`);
                await pedir(otra, 'POST', acepta); assert.equal((await pedir(otra)).d.aceptada, true, 'y puede aceptar la suya');
            }
            assert.deepEqual(await Modelo.findOne({ _id: suya._id }).lean(), suya, 'la de antes se conserva igual');
        });
        await test('al cambiar de nombre, lo aceptado sigue con su cuenta', async () => {
            const uid = idDe('gema'); await pedir(sesion('gema'), 'POST', { version: Version.VERSION, acepto: true });
            await Modelo.updateMany({ usuario: 'gema' }, { $set: { usuario: 'gema2' } });   // lo que hace el cambio de nombre
            assert.equal((await pedir(sesion('gema2', { uid }))).d.aceptada, true);
            assert.equal((await pedir(sesion('gema', { uid: idDeHace(500) }))).d.aceptada, false, 'quien tome el nombre libre no');
        });
        await test('un pase viejo sin identificador: se busca el de la cuenta, y sin cuenta no se supone nada', async () => {
            idDe('hugo'); await pedir(sesion('hugo'), 'POST', { version: Version.VERSION, acepto: true });
            assert.equal((await pedir(sesion('hugo', { uid: undefined, n: 2 }))).d.aceptada, true);
            const raro = jwt.sign({ usuario: 'nadie' }, secreto, { expiresIn: '1h' }); assert.equal((await pedir(raro)).d.aceptada, false);
        });
        await test('las constancias de antes, sin identificador: cada cuenta conserva la suya y nadie hereda una ajena', async () => {
            const hace = dias => new Date(Date.now() - dias * 864e5), vieja = (usuario, dias, version = Version.VERSION) => ({ usuario, version, terminos: '9', privacidad: '4', sesion: `v${usuario}${dias}`, fecha: hace(dias) });
            cuentas.set('iris', idDeHace(300)); cuentas.set('juno', idDeHace(2)); cuentas.set('lola', idDeHace(300)); cuentas.set('nico', idDeHace(300));
            const cambios = { lola: hace(2), nico: hace(6) };   // los dos se cambiaron a ese nombre: lola después de lo aceptado, nico antes
            await Modelo.insertMany([vieja('iris', 3), vieja('iris', 5, 'T9.2-P4.7'), vieja('juno', 4), vieja('kira', 4), vieja('lola', 4), vieja('nico', 4)]);   // juno se creó después; kira ya no existe
            assert.equal((await pedir(sesion('iris'))).d.aceptada, false, 'sin marcar no se supone de quién es');
            const Usuario = { find: f => ({ select: () => ({ lean: async () => f.usuario.$in.filter(u => cuentas.has(u)).map(u => ({ _id: cuentas.get(u), usuario: u, lastUsernameChange: cambios[u] || null })) }) }) }, antes = await Modelo.countDocuments();
            assert.deepEqual(await Aceptacion.marcarCuentas(Modelo, Usuario), { puestas: 3, sinDueno: 3 });
            assert.equal((await pedir(sesion('iris', { n: 2 }))).d.aceptada, true, 'nadie pierde la suya');
            assert.equal((await pedir(sesion('juno'))).d.aceptada, false, 'con la duda, se vuelve a pedir');
            assert.equal((await pedir(sesion('lola'))).d.aceptada, false, 'tomó el nombre después: esa aceptación era de otra cuenta');
            assert.equal((await pedir(sesion('nico'))).d.aceptada, true, 'ya tenía el nombre cuando aceptó');
            cuentas.set('kira', idDeHace(800));   // una cuenta vieja toma el nombre libre y el servidor se reinicia
            assert.deepEqual(await Aceptacion.marcarCuentas(Modelo, Usuario), { puestas: 0, sinDueno: 0 }, 'repetirlo no cambia nada');
            assert.equal((await pedir(sesion('kira'))).d.aceptada, false);
            assert.equal(await Modelo.countDocuments(), antes, 'no se borra ninguna');
        });
        await test('si no se pudo guardar, no responde bien', async () => {
            const t = sesion('fabio'), original = Modelo.findOneAndUpdate, cuerpo = { version: Version.VERSION, acepto: true };
            const con = devuelve => { Modelo.findOneAndUpdate = () => ({ select: () => ({ lean: devuelve }) }); };
            try {
                for (const falla of [async () => { throw new Error('sin base'); }, async () => null]) { con(falla); const r = await pedir(t, 'POST', cuerpo); assert.equal(r.status, 500); assert.equal(r.d.success, false); }
            } finally { Modelo.findOneAndUpdate = original; }
            assert.equal((await pedir(t)).d.aceptada, false);
            assert.equal((await pedir(t, 'POST', cuerpo)).status, 200); assert.equal((await pedir(t)).d.aceptada, true);
        });
        await test('la app recibe qué leer en voz alta y qué abrir, y su «sí» queda como de la app', async () => {
            const t = sesion('ciega'), con = (metodo, cuerpo) => fetch(`${base}/legal/aceptacion?nexa_v=20&nexa_c=publica`, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, Origin: 'https://localhost' }, body: cuerpo && JSON.stringify(cuerpo) }).then(r => r.json());
            const d = await con('GET');
            assert.deepEqual(d.documentos.map(x => [x.id, x.version]), [['terminos', Version.TERMINOS], ['privacidad', Version.PRIVACIDAD]]);
            assert.ok(d.documentos.every(x => x.url.startsWith('https://lurveta.com/public/') && fs.existsSync(path.join(raiz, new URL(x.url).pathname))), 'los documentos existen');
            assert.ok(d.resumen.length >= 5 && d.resumen.every(x => x.length <= 260 && /[.]$/.test(x) && !/[*<>_]/.test(x)), 'frases cortas y sin símbolos, para oírlas');
            assert.ok(/18 años/.test(d.resumen.join(' ')) && /emergencia/.test(d.resumen.join(' ')));
            for (const x of ['terminos_condiciones.html', 'politica-privacidad.html']) assert.ok(leer('public/' + x).includes(d.contacto), 'el mismo correo de los documentos');
            assert.equal((await con('POST', { version: d.version, acepto: true })).success, true);
            assert.equal((await Modelo.findOne({ usuario: 'ciega' }).lean()).origen, 'app Nexa 20');
        });
        await test('crear la cuenta exige aceptar, y no vale cualquier cosa', () => {
            for (const b of [undefined, null, {}, { acepto: true }, { acepto: 'true', version: Version.VERSION }, { acepto: false, version: Version.VERSION }, { acepto: true, version: { $ne: '' } }, { acepto: true, version: 'T9.3-P4.8<x>' }]) assert.equal(Aceptacion.deRegistro(b), null, JSON.stringify(b));
            const l = Aceptacion.deRegistro({ acepto: true, version: Version.VERSION }, { ip: '1.2.3.4', navegador: 'prueba/1.0' });
            assert.deepEqual([l.version, l.terminos, l.privacidad, l.ip, l.navegador], [Version.VERSION, Version.TERMINOS, Version.PRIVACIDAD, '1.2.3.4', 'prueba/1.0']);
            const html = leer('login.html'), nota = /id="lg-legal">([\s\S]*?)<\/div>/.exec(html)?.[1] || '';
            assert.ok(/Al crear tu cuenta aceptas/.test(nota) && nota.includes('terminos_condiciones.html') && nota.includes('politica-privacidad.html') && /18 años/.test(nota), 'la pantalla dice qué se acepta, con los dos enlaces');
            assert.ok(html.includes('legal: { acepto: true, version: TERMINOS_VERSION }'), 'y el formulario lo manda');
        });
        await test('al activarse la cuenta queda la constancia, con la fecha en que aceptó', async () => {
            const l = { ...Aceptacion.deRegistro({ acepto: true, version: Version.VERSION }), fecha: new Date(Date.now() - 3600e3) };
            await Aceptacion.guardarRegistro(Modelo, { _id: idDe('nueva'), usuario: 'nueva' }, l); await Aceptacion.guardarRegistro(Modelo, { _id: idDe('nueva'), usuario: 'nueva' }, { ...l, fecha: new Date() });
            const cs = await Modelo.find({ usuario: 'nueva' }).lean();
            assert.equal(cs.length, 1); assert.deepEqual([cs[0].uid, cs[0].sesion], [idDe('nueva'), `registro:${idDe('nueva')}`]); assert.equal(cs[0].origen, 'registro'); assert.equal(cs[0].terminos, Version.TERMINOS);
            assert.equal(cs[0].fecha.getTime(), l.fecha.getTime());
            await Aceptacion.guardarRegistro(Modelo, { _id: idDe('vieja'), usuario: 'vieja' }, undefined);
            assert.equal(await Modelo.countDocuments({ usuario: 'vieja' }), 0);
            const d = (await pedir(sesion('nueva'))).d; assert.deepEqual([d.aceptada, d.enSesion], [true, false], 'la app ya no se lo pide; la biblioteca sí, al entrar');
        });
        await test('con una versión nueva, a quien ya había aceptado se le pide otra vez y queda la anterior', async () => {
            const t = sesion('mudanza'); await Modelo.create({ usuario: 'mudanza', version: 'T9.2-P4.7', terminos: '9.2', privacidad: '4.7', sesion: Aceptacion.huella(t), fecha: new Date(0) });
            assert.equal((await pedir(t)).d.aceptada, false);
            assert.equal((await pedir(t, 'POST', { version: Version.VERSION, acepto: true })).status, 200);
            assert.equal((await pedir(t)).d.aceptada, true);
            assert.deepEqual((await Modelo.find({ usuario: 'mudanza' }).sort({ fecha: 1 }).lean()).map(c => c.version), ['T9.2-P4.7', Version.VERSION]);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
        await mongo.stop();
    }
    console.log(`\naceptacionLegal: ${passed} pruebas OK`);
})().catch(e => { console.error(e); process.exitCode = 1; });
