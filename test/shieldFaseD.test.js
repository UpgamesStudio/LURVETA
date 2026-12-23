/**
 * Lurveta Shield · Fase D — regresiones de los hallazgos D-01…D-15 con el servidor REAL (index.js), MongoDB en
 * memoria, Shield activo y SHIELD_CHAT=1. Sin red externa, sin correo y sin pagos. Autónomo: `node test/shieldFaseD.test.js`.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

const JWT = crypto.randomBytes(24).toString('hex');
const k = () => crypto.randomBytes(32).toString('base64');
const K1 = k(), K2 = k(), H1 = k();
const SHIELD = { SHIELD_KEYS: `k1:${K1}`, SHIELD_HMAC_KEYS: `h1:${H1}` };
Object.assign(process.env, SHIELD, { JWT_SECRET: JWT, MONGODB_URI: 'mongodb://127.0.0.1/sin-uso' });   // config.js exige ambas   // este proceso verifica sellos y sobres con las mismas claves
const espera = ms => new Promise(r => setTimeout(r, ms));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const ok = t => console.log('  ✓ ' + t);

(async () => {
    const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...SHIELD, SHIELD_CHAT: '1', MONGODB_URI: uri, JWT_SECRET: JWT, PORT: String(PORT),
        OWNER_EMAIL: 'duena@ejemplo.test', NODE_ENV: 'development', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    await mongoose.connect(uri);
    const db = mongoose.connection, U = db.collection('usuarios'), Msj = db.collection('mensajes'), Logs = db.collection('adminlogs');
    try {
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        const pedir = async (metodo, ruta, body, cab = {}) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...cab }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
        const pass = await bcrypt.hash('clave-de-prueba-1', 4);
        const base = { password: pass, sesionVer: 0, emailVerificado: true };
        await U.insertMany([
            { ...base, usuario: 'ana', email: 'ana@ejemplo.test', siguiendo: ['beto'] },
            { ...base, usuario: 'beto', email: 'beto@ejemplo.test', siguiendo: ['ana'] },
            { ...base, usuario: 'duena', email: 'duena@ejemplo.test' },
            { ...base, usuario: 'crea', email: 'crea@ejemplo.test', saldo: 50, solicitudPagoPendiente: true },
        ]);
        const entrar = async usuario => { const r = await pedir('POST', '/auth/login', { usuario, password: 'clave-de-prueba-1' }); assert.equal(r.s, 200, JSON.stringify(r.d)); return { Authorization: 'Bearer ' + r.d.token }; };
        const ana = await entrar('ana'), beto = await entrar('beto');

        // D-01 · la ruta que cambiaba el destino de los retiros solo con el token ya no existe
        assert.equal((await pedir('PUT', '/economia/actualizar-paypal', { paypalEmail: 'ladron@ejemplo.test' }, ana)).s, 404);
        assert.ok(!(await U.findOne({ usuario: 'ana' })).paypalEmail);
        ok('D-01 PUT /economia/actualizar-paypal retirada (404, sin cambios en la cuenta)');

        // D-02 · 12 códigos erróneos en paralelo: como mucho 5 se comparan
        const idAna = (await U.findOne({ usuario: 'ana' }))._id;
        await U.updateOne({ _id: idAna }, { $set: { resetCodigoHash: sha(`${idAna}:123456:${JWT}`), resetCodigoExpires: new Date(Date.now() + 6e5), resetCodigoIntentos: 0, resetPasswordToken: 'h1:' + sha('x'), resetPasswordExpires: new Date(Date.now() + 6e5) } });
        const rafaga = await Promise.all(Array.from({ length: 12 }, (_, i) => pedir('POST', '/auth/reset-codigo', { email: 'ana@ejemplo.test', codigo: String(200000 + i) })));
        assert.ok(rafaga.every(r => r.s === 400));
        assert.equal((await U.findOne({ _id: idAna })).resetCodigoIntentos, 5, 'el contador no pasa de 5');
        assert.equal(rafaga.filter(r => /Superaste/.test(r.d.error)).length >= 7, true, 'el resto se rechaza sin comparar');
        assert.equal((await pedir('POST', '/auth/reset-codigo', { email: 'ana@ejemplo.test', codigo: '123456' })).s, 400, 'agotado: ni el código correcto entra');
        ok('D-02 código de recuperación: 12 intentos en paralelo → 5 comparados, código bloqueado');

        // H11 · chat privado cifrado en reposo (no es extremo a extremo: el servidor descifra para los dos participantes)
        let r = await pedir('POST', '/chat/enviar', { para: 'beto', texto: 'hola beto, esto es privado' }, ana);
        assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.mensaje.texto, 'hola beto, esto es privado');
        let enBd = await Msj.findOne({ de: 'ana' });
        assert.match(enBd.texto, /^sh1\.k1\./, 'en la base queda el sobre'); assert.ok(!enBd.texto.includes('privado'));
        r = await pedir('POST', '/chat/enviar', { para: 'ana', texto: 'respuesta', replyTo: String(enBd._id) }, beto);
        assert.equal(r.s, 200); assert.equal(r.d.mensaje.replyTo.texto, 'hola beto, esto es privado');
        assert.match((await Msj.findOne({ de: 'beto' })).replyTo.texto, /^sh1\.k1\./, 'la cita también va cifrada');
        await Msj.insertOne({ de: 'beto', para: 'ana', texto: 'mensaje antiguo en claro', fecha: new Date(Date.now() - 5000), actualizado: new Date(Date.now() - 5000) });
        r = await pedir('GET', '/chat/mensajes/beto', null, ana);
        assert.deepEqual(r.d.mensajes.map(x => x.texto).sort(), ['hola beto, esto es privado', 'mensaje antiguo en claro', 'respuesta']);
        r = await pedir('PATCH', '/chat/mensaje/' + enBd._id, { texto: 'editado en privado' }, ana);
        assert.equal(r.s, 200, JSON.stringify(r.d));
        assert.match((await Msj.findOne({ _id: enBd._id })).texto, /^sh1\.k1\./);
        const todo = JSON.stringify([await pedir('GET', '/chat/mensajes/ana', null, beto), await pedir('GET', '/chat/conversaciones', null, beto), await pedir('GET', '/chat/conversaciones', null, ana)]);
        assert.ok(todo.includes('editado en privado') && !todo.includes('sh1.'), 'ninguna respuesta filtra un sobre');
        // el sobre está ligado a su mensaje: copiado a otro, no se abre
        const Cifra = require('../modulos/shield/chat');
        enBd = await Msj.findOne({ _id: enBd._id });
        assert.equal(Cifra.abrir(enBd._id, 'texto', enBd.texto), 'editado en privado');
        assert.equal(Cifra.abrir(new mongoose.Types.ObjectId(), 'texto', enBd.texto), '', 'otro id → vacío, nunca el sobre');
        assert.equal((await pedir('POST', '/chat/enviar', { para: 'beto', imagen: 'https://rastreador.ejemplo.test/p.png' }, ana)).s, 400, 'imagen de un host ajeno');
        assert.equal((await pedir('GET', '/chat/mensajes/beto', null, await entrar('crea'))).d.mensajes?.length || 0, 0, 'un tercero no lee la conversación');
        ok('H11 chat privado: sobre AES-256-GCM en la base, texto para los participantes, citas/edición/vista previa, historial en claro legible, imagen solo Cloudinary');

        // POST /auth/logout · cierra solo la sesión con la que se pide, en el servidor
        const movil = await entrar('beto');
        assert.equal((await pedir('POST', '/auth/logout', {}, movil)).s, 200);
        assert.equal((await pedir('GET', '/chat/no-leidos', null, movil)).s, 401, 'el token cerrado ya no vale');
        assert.equal((await pedir('GET', '/chat/no-leidos', null, beto)).s, 200, 'el otro dispositivo sigue dentro');
        await pedir('GET', '/auth/verify-email/' + 'ab12'.repeat(16)); await espera(200);
        assert.ok(/\/auth\/verify-email\/\[oculto\]/.test(log) && !log.includes('ab12ab12'), 'la clave de la dirección no se escribe en los registros');
        ok('logout de un solo dispositivo y claves de la dirección fuera de los registros');

        // D-14 · cerrar sesión en todos los dispositivos revoca los tokens ya emitidos
        const beto2 = await entrar('beto');
        assert.equal((await pedir('POST', '/auth/logout-all', {}, beto)).s, 200);
        assert.equal((await pedir('GET', '/chat/no-leidos', null, beto)).s, 401);
        assert.equal((await pedir('GET', '/chat/no-leidos', null, beto2)).s, 401, 'también el otro dispositivo');
        assert.equal((await pedir('GET', '/chat/no-leidos', null, await entrar('beto'))).s, 200, 'un inicio de sesión nuevo sí vale');
        ok('D-14 logout-all: los tokens anteriores dejan de valer; el nuevo inicio de sesión funciona');

        // D-10 · con un retiro pendiente el panel no puede cambiar el saldo · D-12 · la bitácora no guarda secretos
        r = await pedir('POST', '/admin/auth/login', { email: 'duena@ejemplo.test', password: 'clave-de-prueba-1' });
        assert.equal(r.s, 200, JSON.stringify(r.d)); const adm = { 'x-admin-token': r.d.adminToken };
        const crea = await U.findOne({ usuario: 'crea' });
        assert.equal((await pedir('PUT', '/admin/users/ajustar-saldo/' + crea._id, { saldo: 0, motivo: 'prueba', frase: 'frase-secreta-del-respaldo', datos: { password: 'p4ss-anidada' } }, adm)).s, 409);
        assert.equal((await pedir('PUT', `/admin/users/${crea._id}/reset-saldo`, {}, adm)).s, 409);
        let c2 = await U.findOne({ _id: crea._id }); assert.equal(c2.saldo, 50); assert.equal(c2.solicitudPagoPendiente, true);
        await U.updateOne({ _id: crea._id }, { $set: { solicitudPagoPendiente: false } });
        assert.equal((await pedir('PUT', '/admin/users/ajustar-saldo/' + crea._id, { saldo: 12.5, motivo: 'corrección' }, adm)).s, 200);
        assert.equal((await U.findOne({ _id: crea._id })).saldo, 12.5);
        await espera(400);
        const bit = JSON.stringify(await Logs.find({}).toArray());
        assert.ok(/ajustar-saldo/.test(bit), 'la acción del panel queda registrada');
        assert.ok(!/frase-secreta|p4ss-anidada|clave-de-prueba/.test(bit), 'sin frases ni contraseñas en la bitácora');
        ok('D-10 saldo intocable con retiro pendiente (409) · D-12 bitácora sin frase ni contraseñas anidadas');

        // D-12 · limpieza de frases históricas: dry-run solo con metadatos, --apply limpia solo el detalle de registros sin sello
        const viejo = { admin: 'duena', accion: 'POST /admin/empresa/respaldo', detalle: '{"frase":"frase-historica-en-claro"}', estado: 200, fecha: new Date('2026-01-05') };
        await Logs.insertOne({ ...viejo });
        const guion = (...a) => require('child_process').spawnSync('node', ['scripts/shield/auditoria-verificar.js', '--frases', ...a], { cwd: path.join(__dirname, '..'), env: { ...process.env, ...SHIELD, MONGODB_URI: uri }, encoding: 'utf8' });
        let g = guion(); let gj = JSON.parse(g.stdout.slice(g.stdout.indexOf('{')));
        assert.equal(gj.frasesEnClaro, 1); assert.ok(!/frase-historica/.test(g.stdout + g.stderr), 'el dry-run no imprime la frase');
        assert.equal((await Logs.findOne({ fecha: viejo.fecha })).detalle, viejo.detalle, 'el dry-run no cambia nada');
        const sellados = await Logs.countDocuments({ sello: { $exists: true } }), antes = JSON.stringify(await Logs.find({ sello: { $exists: true } }).sort({ n: 1 }).toArray());
        g = guion('--apply'); gj = JSON.parse(g.stdout.slice(g.stdout.indexOf('{')));
        assert.equal(gj.frasesLimpiadas, 1); assert.equal(gj.frasesRestantes, 0); assert.equal(gj.metadatosIntactos, true); assert.equal(gj.alterados, 0);
        const limpio = await Logs.findOne({ fecha: viejo.fecha });
        assert.ok(!/frase-historica/.test(JSON.stringify(limpio))); assert.equal(limpio.admin, 'duena'); assert.equal(limpio.estado, 200);
        assert.ok(sellados > 0 && JSON.stringify(await Logs.find({ sello: { $exists: true } }).sort({ n: 1 }).toArray()) === antes, 'los registros sellados no se tocan');
        ok('D-12 frases históricas: dry-run con metadatos (sin secreto) · --apply limpia solo el detalle, sin tocar registros sellados');

        // D-11 · una cuenta en lista negra no puede reclamar un retiro aunque cumpla todo lo demás
        const cr = await entrar('crea');
        await U.updateOne({ _id: crea._id }, { $set: { saldo: 500, isVerificado: true, verificadoNivel: 1, listaNegraAdmin: true, paypalEmail: 'crea@ejemplo.test' } });
        await db.collection('juegos').insertOne({ usuario: 'crea', title: 'j', category: 'Juego', descargasEfectivas: 5, status: 'aprobado' });
        r = await pedir('POST', '/economia/solicitar-pago', {}, cr);
        assert.notEqual(r.s, 200, 'lista negra: no hay retiro'); assert.ok(!(await U.findOne({ _id: crea._id })).solicitudPagoPendiente);
        assert.equal(await db.collection('pagos').countDocuments({ usuario: 'crea' }), 0);
        await U.updateOne({ _id: crea._id }, { $set: { listaNegraAdmin: false } });
        r = await pedir('POST', '/economia/solicitar-pago', {}, cr);
        assert.equal(r.s, 200, 'control: sin lista negra la misma solicitud sí entra · ' + JSON.stringify(r.d));
        ok('D-11 lista negra: la solicitud de retiro no se crea (y sin lista negra, sí)');

        // D-06 · nadie puede ponerse el email del dueño (rol owner por email)
        r = await pedir('PUT', '/usuarios/update-email', { nuevoEmail: 'duena@ejemplo.test', password: 'clave-de-prueba-1' }, ana);
        assert.ok(r.s >= 400, 'rechazado'); assert.equal((await U.findOne({ usuario: 'ana' })).email, 'ana@ejemplo.test');
        ok('D-06 el email del dueño no se puede reclamar desde otra cuenta');

        // D-08 · IPv6: los topes cuentan por red /48 (rotar direcciones dentro del mismo prefijo no los evita)
        const { claveIp } = require('../modulos/ticketPuente');
        assert.equal(claveIp('2001:db8:1:aaaa::1'), claveIp('2001:db8:1:bbbb:1:2:3:4'));
        assert.notEqual(claveIp('2001:db8:1::1'), claveIp('2001:db8:2::1'));
        assert.equal(claveIp('190.1.2.3'), '190.1.2.3'); assert.equal(claveIp('::ffff:190.1.2.3'), '::ffff:190.1.2.3');
        ok('D-08 clave de visitante: IPv4 exacta, IPv6 por red /48');

        // D-09 · muchas visitas de UNA ip repartidas entre creadores ya no ponen a ninguno en lista negra
        const fraude = require('../modulos/fraudDetector');
        const jid = new mongoose.Types.ObjectId();
        let peor = null;
        for (let i = 0; i < 60; i++) { const a = await fraude.analyzeDownloadBehavior('victima' + (i % 30), jid, '203.0.113.9', 0.01); if (a?.autoFlag) peor = a; }
        assert.equal(peor, null, 'un atacante con una IP no puede vetar a terceros');
        ok('D-09 detector de fraude: la regla de IP única cuenta por creador');

        // Auditoría: numeración correlativa + sello HMAC; alterar o borrar un registro se detecta
        const Auditoria = require('../modulos/shield/auditoria');
        let v = await Auditoria.verificar();
        assert.ok(v.total >= 4, 'hay eventos: ' + v.total); assert.deepEqual([v.huecos, v.alterados, v.sinSello], [0, 0, 0]);
        const acciones = (await Logs.find({}).toArray()).map(x => x.accion).join(' | ');
        for (const e of ['SEGURIDAD sesiones cerradas', 'SEGURIDAD código de recuperación agotado']) assert.ok(acciones.includes(e), 'falta el evento «' + e + '»: ' + acciones);
        const uno = await Logs.findOne({ n: v.primero + 1 });
        await Logs.updateOne({ _id: uno._id }, { $set: { detalle: 'reescrito por un intruso' } });
        assert.equal((await Auditoria.verificar()).alterados, 1, 'registro alterado');
        await Logs.deleteOne({ _id: uno._id });
        v = await Auditoria.verificar(); assert.equal(v.huecos, 1, 'registro borrado'); assert.equal(v.alterados, 0);
        ok(`auditoría: ${v.total + 1} registros numerados y sellados; alteración y borrado detectados`);

        // Rotación de claves: k2 activa, k1 solo para leer → migrar-2fa recifra y claves-en-uso lo refleja
        const tfa = require('../modulos/twoFactor');
        const idT = new mongoose.Types.ObjectId();
        await db.collection('two_factor').insertOne({ _id: idT, usuario: 'ana', secret: tfa.guardarSemilla(idT, 'JBSWY3DPEHPK3PXP'), enabled: true, backupCodes: [] });
        const contar = require('../scripts/shield/claves-en-uso');
        assert.deepEqual((await contar(db.db))['two_factor.secret'], { k1: 1 });
        Object.assign(process.env, { SHIELD_KEYS: `k1:${K1},k2:${K2}`, SHIELD_KEY_ACTIVA: 'k2' });
        await require('../modulos/shield/cripto').iniciar();
        const migrar = require('../scripts/shield/migrar-2fa');
        let mg = await migrar({ aplicar: false, lote: 50 });
        assert.equal(mg.rotadas, 1); assert.deepEqual((await contar(db.db))['two_factor.secret'], { k1: 1 }, 'dry-run no escribe');
        mg = await migrar({ aplicar: true, lote: 50 });
        assert.equal(mg.escritos, 1); assert.equal(mg.errores, 0);
        const usos = await contar(db.db);
        assert.deepEqual(usos['two_factor.secret'], { k2: 1 });
        assert.equal(tfa.semilla(await db.collection('two_factor').findOne({ _id: idT })), 'JBSWY3DPEHPK3PXP', 'la semilla sigue siendo la misma');
        assert.ok(usos['mensajes.texto'].k1 >= 2 && usos['mensajes.texto']['(sin Shield: en claro o formato anterior)'] === 1);
        assert.equal(Cifra.abrir(enBd._id, 'texto', enBd.texto), 'editado en privado', 'lo cifrado con k1 se sigue leyendo tras rotar');
        ok('rotación: dry-run sin cambios, recifrado de 2FA a la clave activa, lectura de lo anterior e inventario por clave');

        // Respaldo: restauración real en una base aislada y comparación con el archivo
        const R = require('../modulos/shield/respaldo'), verificar = require('../scripts/shield/respaldo-verificar');
        const { EJSON } = require('bson');
        const cols = {};
        for (const c of ['usuarios', 'mensajes', 'adminlogs']) cols[c] = await db.collection(c).find({}).toArray();
        const claro = Buffer.from(EJSON.stringify({ generado: new Date().toISOString(), colecciones: cols }, { relaxed: false }));
        const frase = 'frase larga de prueba para el respaldo 2026', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lrvb-'));
        const cf = R.cifrador(frase), f = path.join(dir, 'respaldo.lrvb');
        fs.writeFileSync(f, Buffer.concat([cf.cabecera, cf.escribir(claro.toString('utf8')), cf.terminar()].filter(Boolean)));
        const inf = await verificar(f, { frase });
        assert.equal(inf.ok, true, JSON.stringify(inf)); assert.equal(inf.cifrado, true); assert.equal(inf.colecciones.usuarios.restaurados, cols.usuarios.length);
        await assert.rejects(verificar(f, { frase: 'otra frase distinta pero igual de larga 2026' }), 'frase incorrecta');
        const roto = fs.readFileSync(f); roto[roto.length - 40] ^= 1; fs.writeFileSync(f, roto);
        await assert.rejects(verificar(f, { frase }), 'archivo manipulado');
        fs.writeFileSync(path.join(dir, 'c.json'), claro);
        await assert.rejects(verificar(path.join(dir, 'c.json'), { uri }), /no está vacía/, 'nunca restaura sobre una base con datos');
        fs.rmSync(dir, { recursive: true, force: true });
        ok(`respaldo: ${inf.documentos} documentos restaurados en una base aislada e idénticos; frase errónea, archivo manipulado y base con datos → rechazados`);

        assert.ok(/\[shield\] cifrado de campos: /.test(log), 'el arranque informa del estado de Shield');
        console.log('Shield Fase D: todo bien.');
    } catch (e) { console.error(e); console.error(log.split('\n').slice(-25).join('\n')); process.exitCode = 1; }
    finally { srv.kill(); await mongoose.disconnect(); await m.stop(); }
})();
