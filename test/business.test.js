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
assert.equal(habilitado({ NODE_ENV: 'production' }), true);
assert.equal(habilitado({ NODE_ENV: 'production', BUSINESS_EXPERIENCE_ENABLED: '0' }), false);
assert.equal(habilitado({ NODE_ENV: 'production', BUSINESS_EXPERIENCE_ENABLED: '1' }), true);
assert.equal(habilitado({ NODE_ENV: 'development' }), true);
assert.equal(habilitado({ NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '' }), false);
assert.equal(habilitado({ NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1' }), true);
assert.equal(limpiarNombre('  Mi <b>estudio</b>\n\u0007 ' + 'x'.repeat(80)).length, 60);
assert.ok(!/[<>\u0007\n]/.test(limpiarNombre('a<b>\n\u0007c')));
console.log('  ✓ bandera: encendida por defecto, apagado explícito disponible; nombre saneado');

const espera = ms => new Promise(r => setTimeout(r, ms));
const PIN = 'llave-de-prueba-business-1';
(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');   // replica set: el cambio de nombre usa transacciones
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;   // libre y fuera de los que fetch bloquea
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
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
        assert.deepEqual(Object.keys(despues.experiencia).sort(), ['actualizado', 'modo', 'rev', 'version']);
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

        // ── Administración del espacio: rev evita pisar cambios de otra pestaña; perfil saneado ──
        r = await llamar(tA, 'GET', '/business/me'); const rev0 = r.d.workspace.rev;
        r = await llamar(tA, 'PATCH', '/business/me/workspace', { rev: rev0, nombre: '  Ana <Studio> ', actividad: 'startup', perfil: { descripcion: 'Juegos indie\n<script>', sitioWeb: 'https://ana.ejemplo.test/' }, estado: 'activo', duenoId: 'x', saldo: 1 });
        assert.equal(r.s, 200, JSON.stringify(r.d));
        assert.deepEqual([r.d.workspace.nombre, r.d.workspace.actividad, r.d.workspace.perfil.sitioWeb, r.d.workspace.rev], ['Ana Studio', 'startup', 'https://ana.ejemplo.test/', rev0 + 1]);
        assert.ok(!/[<>\n]/.test(r.d.workspace.perfil.descripcion));
        const viejo = await llamar(tA, 'PATCH', '/business/me/workspace', { rev: rev0, nombre: 'Pestaña vieja' });
        assert.deepEqual([viejo.s, viejo.d.code, viejo.d.actual.nombre], [409, 'CONFLICTO', 'Ana Studio'], 'la pestaña con datos viejos no pisa');
        for (const [cuerpo, code] of [[{ nombre: 'x' }, 'REV'], [{ rev: rev0 + 1, sitioWeb: 1, perfil: { sitioWeb: 'javascript:alert(1)' } }, 'SITIO'], [{ rev: rev0 + 1, perfil: { sitioWeb: 'http://inseguro.test' } }, 'SITIO'], [{ rev: rev0 + 1, nombre: '   ' }, 'NOMBRE'], [{ rev: rev0 + 1, actividad: 'admin' }, 'ACTIVIDAD']])
            assert.equal((await llamar(tA, 'PATCH', '/business/me/workspace', cuerpo)).d.code, code, JSON.stringify(cuerpo));
        assert.equal((await llamar(tB, 'GET', '/business/me')).d.workspace.nombre, 'Espacio de @beto', 'beto no ve cambios de ana');
        console.log('  ✓ editar el espacio: versión obligatoria (409 con el estado actual), https solamente, texto saneado');

        // ── Proyectos: propios, recursos solo de publicaciones del dueño, archivar, aislamiento ──
        const J = db.collection('juegos');
        const [p1, p2, ajeno] = Object.values((await J.insertMany([
            { usuario: 'ana_studio', title: 'Juego A', link: 'https://a.test', status: 'aprobado', descargasEfectivas: 10, likesCount: 3, linkStatus: 'online' },
            { usuario: 'ana_studio', title: 'App B', link: 'https://b.test', status: 'pendiente', descargasEfectivas: 0, likesCount: 0, linkStatus: 'caido' },
            { usuario: 'beto', title: 'De beto', link: 'https://c.test', status: 'aprobado', descargasEfectivas: 99, likesCount: 9, linkStatus: 'online' },
        ])).insertedIds).map(String);
        r = await llamar(tA, 'POST', '/business/me/proyectos', { nombre: 'Lanzamiento 2027', descripcion: 'Todo el lanzamiento', recursos: [p1, p2, ajeno, 'no-es-id', p1], workspaceId: 'ws_ajeno' });
        assert.equal(r.s, 201, JSON.stringify(r.d));
        const prj = r.d.proyecto;
        assert.match(prj.id, /^prj_[0-9a-f]{24}$/); assert.deepEqual(prj.recursos.sort(), [p1, p2].sort(), 'solo publicaciones propias, sin duplicados');
        assert.equal((await llamar(tA, 'POST', '/business/me/proyectos', { nombre: ' ' })).d.code, 'NOMBRE');
        assert.equal((await llamar(tB, 'PATCH', `/business/me/proyectos/${prj.id}`, { rev: 0, nombre: 'robado' })).d.code, 'NO_ENCONTRADO', 'beto no puede tocar proyectos de ana');
        assert.equal((await llamar(tB, 'GET', '/business/me/proyectos')).d.proyectos.length, 0);
        r = await llamar(tA, 'PATCH', `/business/me/proyectos/${prj.id}`, { rev: prj.rev, estado: 'archivado' });
        assert.ok(r.d.proyecto, JSON.stringify([r.s, r.d])); assert.deepEqual([r.d.proyecto.estado, r.d.proyecto.rev], ['archivado', 1]);
        assert.equal((await llamar(tA, 'PATCH', `/business/me/proyectos/${prj.id}`, { rev: 0, nombre: 'viejo' })).d.code, 'CONFLICTO');
        assert.equal((await llamar(tA, 'GET', '/business/me/proyectos?estado=activo')).d.proyectos.length, 0);
        assert.equal((await llamar(tA, 'GET', '/business/me/proyectos?estado=archivado')).d.proyectos.length, 1);
        console.log('  ✓ proyectos: crear, archivar con versión, recursos solo propios, aislados entre cuentas');

        // ── Resumen: cifras reales (las de ana, nunca las de beto) y servicios no disponibles declarados ──
        r = await llamar(tA, 'GET', '/business/me/resumen');
        assert.equal(r.s, 200, JSON.stringify(r.d));
        assert.deepEqual(r.d.publicaciones, { total: 2, aprobadas: 1, pendientes: 1, rechazadas: 0, privadas: 0, descargas: 10, likes: 3 });
        assert.deepEqual(r.d.proyectos, { activos: 0, archivados: 1 });
        assert.deepEqual(r.d.alertas.map(a => a.tipo), ['enlace_caido']);
        assert.equal(r.d.servicios.shieldCloud.estado, 'no_disponible');
        assert.equal(r.d.servicios.equipos.estado, 'disponible');
        assert.equal(r.d.servicios.facturacion.estado, 'sin_cobros', 'sin cobros: nada se factura');
        // PR #81 · hallazgo 1: el estado sale de la configuración real (la misma función que usan /plan y /facturacion)
        const Pl = require('../modulos/businessPlanes'), previo = { b: process.env.BUSINESS_BILLING_ENABLED, d: process.env.BUSINESS_RETENCION_FACTURACION_DIAS };
        try {
            delete process.env.BUSINESS_BILLING_ENABLED;
            assert.deepEqual([Pl.cobrosHabilitados(), Pl.estadoCobros().estado], [false, 'sin_cobros']);
            assert.deepEqual(r.d.servicios.facturacion, Pl.estadoCobros(), 'el resumen repite lo que dice la configuración');
            process.env.BUSINESS_BILLING_ENABLED = '1'; process.env.BUSINESS_RETENCION_FACTURACION_DIAS = '1825';
            assert.deepEqual([Pl.cobrosHabilitados(), Pl.estadoCobros().estado], [true, 'disponible']);
            assert.match(Pl.estadoCobros().motivo, /Mercado Pago/);
        } finally {
            for (const [k, v] of [['BUSINESS_BILLING_ENABLED', previo.b], ['BUSINESS_RETENCION_FACTURACION_DIAS', previo.d]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
        }
        console.log('  ✓ resumen con datos reales del dueño; Shield Cloud no disponible y facturación sin cobros declarados');

        // ── Desactivar vuelve a Personal; elegir Business lo reactiva con todo ──
        r = await llamar(tA, 'POST', '/business/me/workspace/desactivar');
        assert.deepEqual([r.d.modo, r.d.workspace.estado], ['personal', 'desactivado']);
        assert.equal((await llamar(tA, 'POST', '/business/me/proyectos', { nombre: 'x' })).d.code, 'ESPACIO_INACTIVO');
        r = await llamar(tA, 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.deepEqual([r.d.modo, r.d.workspace.estado, r.d.workspace.id], ['business', 'activo', ws.id]);
        console.log('  ✓ desactivar → Personal; volver a Business reactiva el mismo espacio y sus proyectos');

        // ── Eliminar exige confirmar con el nombre; borra espacio y proyectos; nada económico cambia ──
        assert.equal((await llamar(tA, 'DELETE', '/business/me/workspace', { confirmar: 'otro' })).d.code, 'CONFIRMAR');
        r = await llamar(tA, 'DELETE', '/business/me/workspace', { confirmar: 'Ana Studio' });
        assert.deepEqual([r.s, r.d.modo, r.d.workspace], [200, 'personal', null]);
        assert.equal(await db.collection('business_proyectos').countDocuments({ workspaceId: ws.id }), 0);
        assert.equal(await J.countDocuments({ usuario: 'ana_studio' }), 2, 'las publicaciones no se tocan');
        const final = await U.findOne({ usuario: 'ana_studio' });
        for (const k of ['saldo', 'upcoins', 'planHasta', 'adminRol', 'verificadoNivel']) assert.deepEqual(final[k], antes[k], `${k} intacto tras eliminar`);
        r = await llamar(tA, 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.notEqual(r.d.workspace.id, ws.id, 'un espacio nuevo tras eliminar');
        console.log('  ✓ eliminar el espacio: confirmación por nombre, borra proyectos, no toca publicaciones ni economía');

        // ── Panel admin: ver y suspender espacios (permisos y auditoría de verificarAdmin) ──
        assert.equal((await llamar(tA, 'GET', '/admin/business/espacios')).s, 401, 'una sesión de usuario no entra al panel admin');
        const tAdm = (await (await fetch(A + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) })).json()).adminToken;
        assert.ok(tAdm, 'sesión admin de prueba');
        const adm = async (metodo, ruta, body) => { const x = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'x-admin-token': tAdm }, body: body && JSON.stringify(body) }); return { s: x.status, d: await x.json() }; };
        r = await adm('GET', '/admin/business/estado');
        assert.equal(r.d.bandera, true); assert.equal(r.d.espacios.activo, 2, JSON.stringify(r.d));
        r = await adm('GET', '/admin/business/espacios?q=beto');
        assert.deepEqual(r.d.espacios.map(e => e.dueno), ['beto']);
        assert.ok(!('perfil' in r.d.espacios[0]) && !('email' in r.d.espacios[0]), 'sin datos privados');
        const wsB = r.d.espacios[0].id;
        assert.equal((await adm('POST', `/admin/business/espacios/${wsB}/suspender`, {})).d.code, 'MOTIVO');
        r = await adm('POST', `/admin/business/espacios/${wsB}/suspender`, { motivo: 'Prueba de moderación' });
        assert.equal(r.d.espacio.estado, 'suspendido', JSON.stringify(r.d));
        assert.equal((await adm('POST', `/admin/business/espacios/${wsB}/suspender`, { motivo: 'otra vez' })).s, 409);
        assert.equal((await adm('POST', '/admin/business/espacios/ws_noexiste/suspender', { motivo: 'x' })).s, 404);
        assert.equal((await llamar(tB, 'GET', '/business/me')).d.workspace.estado, 'suspendido');
        assert.equal((await llamar(tB, 'GET', '/business/me/proyectos')).d.code, 'SUSPENDIDO', 'suspendido: sin acceso a proyectos');
        assert.equal((await llamar(tB, 'PATCH', '/business/me/experience', { modo: 'business' })).d.code, 'SUSPENDIDO', 'el dueño no puede reactivarlo eligiendo Business');
        assert.equal((await U.findOne({ usuario: 'beto' })).saldo, 12.5, 'suspender el espacio no toca la cuenta');
        await espera(300);
        const aud = await db.collection('adminlogs').find({ accion: { $regex: '^POST /admin/business/espacios' } }).toArray();
        assert.ok(aud.some(a => a.estado === 200 && /suspender/.test(a.accion)), 'la suspensión queda en la auditoría');
        r = await adm('POST', `/admin/business/espacios/${wsB}/reactivar`);
        assert.equal(r.d.espacio.estado, 'activo');
        console.log('  ✓ panel admin: listado sin datos privados, suspender con motivo y auditoría, reactivar; usuarios sin acceso');
        await U.insertOne({ usuario: 'dora', email: 'dora@ejemplo.test', ...base });
        const tD = await entrar('dora');
        const wsD = (await llamar(tD, 'PATCH', '/business/me/experience', { modo: 'business' })).d.workspace.id;
        await llamar(tD, 'POST', '/business/me/proyectos', { nombre: 'De dora' });
        const dora = await U.findOne({ usuario: 'dora' });
        assert.equal((await adm('DELETE', `/auth/users/${dora._id}`)).s, 200);
        assert.equal(await W.countDocuments({ _id: wsD }), 0, 'eliminar la cuenta desde el panel borra su espacio');
        assert.equal(await db.collection('business_proyectos').countDocuments({ workspaceId: wsD }), 0, 'y sus proyectos');
        console.log('  ✓ eliminar una cuenta desde el panel admin borra su espacio y proyectos en el momento');

        // ── Ciclo de vida de cuentas: eliminación, huérfanos y cortes a mitad (módulo de dominio, misma BD) ──
        const mongoose = require('mongoose'); await mongoose.connect(uri);
        try {
            const Bm = require('../modulos/business');
            const Usuario = mongoose.models.UsuarioPrueba || mongoose.model('UsuarioPrueba', new mongoose.Schema({}, { strict: false }), 'usuarios');
            const beto = await U.findOne({ usuario: 'beto' });
            const wsBeto = await W.findOne({ duenoId: beto._id });
            await db.collection('business_proyectos').insertOne({ _id: 'prj_' + 'b'.repeat(24), workspaceId: wsBeto._id, nombre: 'De beto', estado: 'activo', recursos: [], rev: 0 });
            // Cuenta eliminada sin pasar por el gancho (p. ej. el proceso cayó justo después): la reconciliación limpia
            await U.deleteOne({ _id: beto._id });
            // Eliminación interrumpida: un espacio quedó en «eliminando» con un proyecto
            const otro = new (require('mongodb').ObjectId)();
            await U.insertOne({ _id: otro, usuario: 'caro', email: 'caro@ejemplo.test', ...base });
            await W.insertOne({ _id: 'ws_' + 'c'.repeat(24), duenoId: otro, nombre: 'Caro', actividad: '', estado: 'eliminando', perfil: {}, rev: 0 });
            await db.collection('business_proyectos').insertOne({ _id: 'prj_' + 'c'.repeat(24), workspaceId: 'ws_' + 'c'.repeat(24), nombre: 'x', estado: 'activo', recursos: [], rev: 0 });
            const n = await Bm.reconciliar(Usuario);
            assert.ok(n >= 2, `reconciliados ${n}`);
            assert.equal(await W.countDocuments({ duenoId: { $in: [beto._id, otro] } }), 0, 'sin espacios huérfanos ni a medio borrar');
            assert.equal(await db.collection('business_proyectos').countDocuments({ workspaceId: { $in: [wsBeto._id, 'ws_' + 'c'.repeat(24)] } }), 0);
            assert.equal(await W.countDocuments({}), 1, 'el espacio vigente de ana sigue');
            assert.equal(await Bm.reconciliar(Usuario), 0, 'idempotente');
            // Gancho de eliminación (admin y purga por inactividad llaman a alEliminarCuentas)
            const anaId = (await U.findOne({ usuario: 'ana_studio' }))._id;
            assert.equal(await Bm.alEliminarCuentas([anaId]), 1);
            assert.equal(await W.countDocuments({}), 0);
            assert.equal(await Bm.alEliminarCuentas([anaId]), 0, 'repetir no falla');
        } finally { await mongoose.disconnect(); }
        console.log('  ✓ cuentas eliminadas: sus espacios y proyectos se borran; cortes a mitad y huérfanos se reconcilian (idempotente)');
        console.log('business: pruebas OK');
    } catch (e) { console.error(log.slice(-3000)); throw e; }
    finally { srv.kill(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
