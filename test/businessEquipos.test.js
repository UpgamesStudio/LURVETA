/**
 * Lurveta Business — Fase C con el servidor REAL (index.js) y MongoDB en memoria: miembros, invitaciones, roles,
 * permisos, equipos, alcance de proyectos, transferencia de propiedad, revocación, actividad, notificaciones,
 * capacidades por plan, planes/facturación sin cobros, concurrencia y reconciliación. Cuentas sintéticas.
 * Autónomo: `node test/businessEquipos.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { MongoClient, ObjectId } = require('mongodb');
const E = require('../modulos/businessEquipos');

// Matriz de permisos: separada del rol admin interno, propietario con todo, lector sin escrituras
for (const p of Object.keys(E.PERMISOS)) assert.ok(E.tiene('propietario', p), `propietario: ${p}`);
assert.deepEqual(E.permisosDe('lector').sort(), ['academy.usar', 'espacio.ver', 'miembros.ver', 'proyectos.ver']);   // academy.usar: consumir cursos del plan, no escribe en el espacio
assert.ok(E.ASIGNABLES.every(r => E.tiene(r, 'academy.usar')), 'todo miembro activo usa la Academy del plan');
assert.ok(!E.tiene('analista', 'proyectos.editar') && E.tiene('analista', 'analitica.ver') && !E.tiene('analista', 'ingresos.ver'));
assert.ok(!E.tiene('admin', 'propiedad.transferir') && !E.tiene('admin', 'plan.gestionar') && !E.tiene('admin', 'espacio.eliminar'));
assert.ok(!E.tiene('owner', 'espacio.ver') && !E.tiene('sistema', 'espacio.ver'), 'los roles admin internos no existen aquí');
assert.ok(!E.ASIGNABLES.includes('propietario'));
console.log('  ✓ matriz de roles y permisos (propietario, admin, desarrollador, colaborador, analista, solo lectura)');

const espera = ms => new Promise(r => setTimeout(r, ms));
const PIN = 'llave-de-prueba-business-2';
(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', BUSINESS_BILLING_ENABLED: '', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    const cli = await MongoClient.connect(m.getUri());
    try {
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        const db = cli.db('upgames'), U = db.collection('usuarios'), W = db.collection('business_workspaces'), M = db.collection('business_miembros'), N = db.collection('notificaciones');
        const pass = await bcrypt.hash('clave-de-prueba', 4);
        const base = { password: pass, emailVerificado: true, sesionVer: 0, saldo: 3.25, upcoins: { compradas: 10, ganadas: 4 }, planHasta: new Date(Date.now() + 864e5), adminRol: '', verificadoNivel: 1 };
        const nombres = ['olga', 'adri', 'dev', 'cola', 'ana', 'lee', 'zed', 'staff'];
        await U.insertMany(nombres.map(u => ({ usuario: u, email: `${u}@ejemplo.test`, ...base, ...(u === 'staff' ? { adminRol: 'admin' } : {}) })));
        const antes = Object.fromEntries((await U.find({}).toArray()).map(u => [u.usuario, u]));
        const entrar = async u => (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
        const T = {}; for (const u of nombres) T[u] = await entrar(u);
        assert.ok(nombres.every(u => T[u]), 'login de prueba');
        const llamar = async (u, metodo, ruta, body) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(u ? { Authorization: 'Bearer ' + T[u] } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };

        // ── Espacio de olga; zed tiene el suyo (aislamiento entre organizaciones) ──
        let r = await llamar('olga', 'PATCH', '/business/me/experience', { modo: 'business', nombre: 'Olga Labs', rev: 0 });
        assert.equal(r.s, 200, JSON.stringify(r.d)); const ws = r.d.workspace.id; assert.equal(r.d.rev, 1);
        const wsZ = (await llamar('zed', 'PATCH', '/business/me/experience', { modo: 'business', nombre: 'Zed Co' })).d.workspace.id;
        const W_ = `/business/ws/${ws}`;
        r = await llamar('olga', 'GET', W_);
        assert.deepEqual([r.s, r.d.rol, r.d.capacidades.plan.id], [200, 'propietario', 'base'], JSON.stringify(r.d));
        assert.deepEqual(r.d.capacidades.uso, { proyectos: 0, miembros: 0, equipos: 0 });
        assert.equal(r.d.capacidades.funciones.shieldCloud, false);
        console.log('  ✓ el espacio expone rol, permisos y capacidades del plan base resueltos en el servidor');

        // ── Versión de la experiencia: dos pestañas con la misma versión → la segunda recibe 409 ──
        r = await llamar('olga', 'PATCH', '/business/me/experience', { modo: 'personal', rev: 1 });
        assert.deepEqual([r.s, r.d.modo, r.d.rev], [200, 'personal', 2]);
        r = await llamar('olga', 'PATCH', '/business/me/experience', { modo: 'business', rev: 1 });
        assert.deepEqual([r.s, r.d.code, r.d.actual.modo], [409, 'CONFLICTO_MODO', 'personal'], 'versión vieja');
        r = await llamar('olga', 'PATCH', '/business/me/experience', { modo: 'personal', rev: 1 });
        assert.equal(r.s, 200, 'mismo modo ya aplicado: idempotente');
        r = await llamar('olga', 'PATCH', '/business/me/experience', { modo: 'business', rev: 2 });
        assert.deepEqual([r.s, r.d.modo], [200, 'business']);
        console.log('  ✓ cambio Personal/Business con versión: conflicto entre pestañas detectado, idempotente');

        // ── Invitaciones ──
        assert.equal((await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'nadie', rol: 'lector' })).d.code, 'USUARIO');
        assert.equal((await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'adri', rol: 'propietario' })).d.code, 'ROL');
        assert.equal((await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'olga', rol: 'lector' })).d.code, 'YA_MIEMBRO');
        const inv = {};
        for (const [u, rol] of [['adri', 'admin'], ['dev', 'desarrollador'], ['cola', 'colaborador'], ['ana', 'analista'], ['lee', 'lector']]) {
            r = await llamar('olga', 'POST', `${W_}/miembros`, { usuario: '@' + u.toUpperCase(), rol });
            assert.equal(r.s, 201, JSON.stringify(r.d)); inv[u] = r.d.miembro.id;
        }
        assert.equal((await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'adri', rol: 'lector' })).d.code, 'YA_MIEMBRO');
        // la invitación no da acceso hasta aceptarla
        assert.equal((await llamar('adri', 'GET', W_)).s, 404);
        r = await llamar('adri', 'GET', '/business/me');
        assert.equal(r.d.invitaciones, 1); assert.deepEqual(r.d.espacios, []);
        r = await llamar('adri', 'GET', '/business/invitaciones');
        assert.deepEqual(r.d.invitaciones.map(i => [i.espacio.nombre, i.rol, i.invitadoPor]), [['Olga Labs', 'admin', 'olga']]);
        const nAdri = await N.findOne({ destinatario: 'adri', itemTitle: 'Business' });
        assert.ok(nAdri && /Olga Labs/.test(nAdri.mensaje) && nAdri.emisor === 'olga', 'notificación integrada');
        // otra cuenta no puede responder invitaciones ajenas
        assert.equal((await llamar('zed', 'POST', `/business/invitaciones/${inv.adri}/aceptar`)).s, 404);
        for (const u of ['adri', 'dev', 'cola', 'ana']) assert.equal((await llamar(u, 'POST', `/business/invitaciones/${inv[u]}/aceptar`)).s, 200);
        assert.equal((await llamar('adri', 'POST', `/business/invitaciones/${inv.adri}/aceptar`)).s, 404, 'no se acepta dos veces');
        r = await llamar('lee', 'POST', `/business/invitaciones/${inv.lee}/rechazar`);
        assert.equal(r.s, 200); assert.equal(await M.countDocuments({ _id: inv.lee }), 0);
        r = await llamar('adri', 'GET', '/business/me');
        assert.deepEqual(r.d.espacios.map(e => [e.id, e.rol]), [[ws, 'admin']]);
        assert.equal(r.d.modo, null, 'ser miembro no cambia la experiencia de la cuenta');
        assert.ok(await N.findOne({ destinatario: 'olga', mensaje: /Rechazó/ }), 'quien invitó recibe la respuesta');
        r = await llamar('olga', 'GET', W_);
        assert.equal(r.d.capacidades.uso.miembros, 4, 'la invitación rechazada libera su plaza');
        // invitar de nuevo y cancelar (gestor)
        const invLee = (await llamar('adri', 'POST', `${W_}/miembros`, { usuario: 'lee', rol: 'lector' })).d.miembro.id;
        assert.equal((await llamar('adri', 'DELETE', `${W_}/miembros/${invLee}`)).s, 200);
        assert.equal((await llamar('lee', 'POST', `/business/invitaciones/${invLee}/aceptar`)).s, 404, 'cancelada');
        const invLee2 = (await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'lee', rol: 'lector' })).d.miembro.id;
        assert.equal((await llamar('lee', 'POST', `/business/invitaciones/${invLee2}/aceptar`)).s, 200);
        console.log('  ✓ invitar a cuentas existentes, aceptar, rechazar y cancelar; notificaciones en Lurveta; una sola identidad');

        // ── Roles y permisos (backend) ──
        const rolDe = async u => (await llamar(u, 'GET', W_)).d;
        assert.deepEqual([(await rolDe('adri')).rol, (await rolDe('lee')).rol], ['admin', 'lector']);
        assert.equal((await llamar('adri', 'POST', `${W_}/miembros`, { usuario: 'zed', rol: 'admin' })).d.code, 'SIN_PERMISO', 'admin no asigna admin');
        assert.equal((await llamar('dev', 'POST', `${W_}/miembros`, { usuario: 'zed', rol: 'lector' })).d.code, 'SIN_PERMISO');
        assert.equal((await llamar('lee', 'PATCH', W_, { rev: 0, nombre: 'Hack' })).d.code, 'SIN_PERMISO');
        assert.equal((await llamar('ana', 'POST', `${W_}/proyectos`, { nombre: 'x' })).d.code, 'SIN_PERMISO');
        assert.equal((await llamar('lee', 'GET', `${W_}/analitica`)).d.code, 'SIN_PERMISO');
        assert.equal((await llamar('ana', 'GET', `${W_}/actividad`)).d.code, 'SIN_PERMISO');
        assert.equal((await llamar('adri', 'POST', `${W_}/plan/cancelar`)).d.code, 'SIN_PERMISO', 'solo el propietario gestiona el plan');
        assert.equal((await llamar('adri', 'DELETE', '/business/me/workspace', { confirmar: 'Olga Labs' })).d.code, 'SIN_ESPACIO', 'el atajo /me es solo del propio espacio');
        r = await llamar('staff', 'GET', W_);
        assert.equal(r.s, 404, 'un admin interno de Lurveta no entra a espacios ajenos por su rol');
        const miembros = (await llamar('lee', 'GET', `${W_}/miembros`)).d.miembros;
        assert.deepEqual(miembros.map(x => x.rol), ['propietario', 'admin', 'desarrollador', 'colaborador', 'analista', 'lector']);
        assert.ok(miembros.every(x => !('expira' in x) && !('email' in x)), 'sin datos privados');
        // cambio de rol con versión y jerarquía
        const mDev = miembros.find(x => x.usuario === 'dev'), mAdri = miembros.find(x => x.usuario === 'adri');
        assert.equal((await llamar('adri', 'PATCH', `${W_}/miembros/${mAdri.id}`, { rol: 'lector', rev: mAdri.rev })).d.code, 'SIN_PERMISO', 'nadie cambia su propio rol');
        assert.equal((await llamar('adri', 'PATCH', `${W_}/miembros/${mDev.id}`, { rol: 'admin', rev: mDev.rev })).d.code, 'SIN_PERMISO');
        r = await llamar('adri', 'PATCH', `${W_}/miembros/${mDev.id}`, { rol: 'colaborador', rev: mDev.rev });
        assert.equal(r.d.miembro.rol, 'colaborador');
        assert.equal((await llamar('olga', 'PATCH', `${W_}/miembros/${mDev.id}`, { rol: 'desarrollador', rev: mDev.rev })).d.code, 'CONFLICTO', 'versión vieja');
        assert.equal((await llamar('olga', 'PATCH', `${W_}/miembros/${mDev.id}`, { rol: 'desarrollador', rev: mDev.rev + 1 })).d.miembro.rol, 'desarrollador');
        console.log('  ✓ permisos validados en el backend; jerarquía de roles; sin acceso por rol admin interno');

        // ── Aislamiento entre organizaciones ──
        assert.equal((await llamar('zed', 'GET', W_)).s, 404);
        assert.equal((await llamar('zed', 'GET', `${W_}/proyectos`)).s, 404);
        assert.equal((await llamar('olga', 'GET', `/business/ws/${wsZ}/miembros`)).s, 404);
        assert.equal((await llamar('olga', 'GET', '/business/ws/ws_' + 'f'.repeat(24))).s, 404);
        assert.equal((await llamar('olga', 'GET', '/business/ws/ws_x')).s, 404);
        console.log('  ✓ aislamiento: un espacio ajeno responde 404 a todo (no revela que existe)');

        // ── Proyectos: alcance por equipos; desarrollador crea; colaborador solo los asignados ──
        const J = db.collection('juegos');
        const [jA, jB] = Object.values((await J.insertMany([{ title: 'Juego de Olga', usuario: 'olga', status: 'aprobado', descargasEfectivas: 5, likesCount: 1 }, { title: 'Juego de Zed', usuario: 'zed', status: 'aprobado' }])).insertedIds).map(String);
        r = await llamar('olga', 'POST', `${W_}/proyectos`, { nombre: 'Motor', recursos: [jA, jB] });
        assert.equal(r.s, 201); const prjMotor = r.d.proyecto; assert.deepEqual(prjMotor.recursos, [jA], 'solo publicaciones del propietario');
        r = await llamar('dev', 'POST', `${W_}/proyectos`, { nombre: 'Del dev', recursos: [jA] });
        assert.equal(r.s, 201, JSON.stringify(r.d)); const prjDev = r.d.proyecto;
        assert.deepEqual(prjDev.recursos, [jA], 'el desarrollador agrupa publicaciones del espacio, no las suyas');
        assert.deepEqual((await llamar('dev', 'GET', `${W_}/proyectos`)).d.proyectos.map(p => p.nombre), ['Del dev'], 'solo lo suyo y lo asignado');
        assert.deepEqual((await llamar('cola', 'GET', `${W_}/proyectos`)).d.proyectos, []);
        assert.equal((await llamar('cola', 'PATCH', `${W_}/proyectos/${prjMotor.id}`, { rev: 0, descripcion: 'x' })).d.code, 'NO_ENCONTRADO', 'fuera de su alcance');
        assert.equal((await llamar('lee', 'GET', `${W_}/proyectos`)).d.proyectos.length, 2, 'el lector ve todo');
        assert.equal((await llamar('lee', 'PATCH', `${W_}/proyectos/${prjMotor.id}`, { rev: 0, nombre: 'x' })).d.code, 'SIN_PERMISO');
        // equipo: asigna el proyecto al colaborador
        assert.equal((await llamar('dev', 'POST', `${W_}/equipos`, { nombre: 'x' })).d.code, 'SIN_PERMISO');
        const uid = async u => String((await U.findOne({ usuario: u }))._id);
        assert.equal((await llamar('adri', 'POST', `${W_}/equipos`, { nombre: 'Core', miembros: [await uid('zed')] })).d.code, 'MIEMBROS', 'solo membresías, no ids de cuenta');
        assert.equal((await llamar('adri', 'POST', `${W_}/equipos`, { nombre: 'Core', miembros: [(await M.findOne({ workspaceId: wsZ }) || { _id: 'mbr_' + '0'.repeat(24) })._id] })).d.code, 'MIEMBROS', 'solo miembros activos de este espacio');
        r = await llamar('adri', 'POST', `${W_}/equipos`, { nombre: 'Core', miembros: [miembros.find(x => x.usuario === 'cola').id], proyectos: [prjMotor.id] });
        assert.equal(r.s, 201, JSON.stringify(r.d)); let eq = r.d.equipo;
        assert.deepEqual([eq.miembros.map(x => x.usuario), eq.proyectos.map(x => x.nombre)], [['cola'], ['Motor']]);
        assert.match(eq.miembros[0].id, /^mbr_/, 'las personas del equipo se identifican por su membresía');
        const prjZ = (await llamar('zed', 'POST', `/business/ws/${wsZ}/proyectos`, { nombre: 'Secreto' })).d.proyecto;
        assert.equal((await llamar('adri', 'PATCH', `${W_}/equipos/${eq.id}`, { rev: eq.rev, proyectos: [prjZ.id] })).d.code, 'PROYECTOS', 'proyectos de otra organización rechazados');
        assert.deepEqual((await llamar('cola', 'GET', `${W_}/proyectos`)).d.proyectos.map(p => p.nombre), ['Motor']);
        r = await llamar('cola', 'PATCH', `${W_}/proyectos/${prjMotor.id}`, { rev: prjMotor.rev, descripcion: 'Por cola' });
        assert.equal(r.d.proyecto.descripcion, 'Por cola');
        assert.equal((await llamar('cola', 'PATCH', `${W_}/proyectos/${prjMotor.id}`, { rev: r.d.proyecto.rev, estado: 'archivado' })).d.code, 'SIN_PERMISO', 'archivar es de admin');
        assert.equal((await llamar('cola', 'GET', `${W_}/publicaciones`)).d.publicaciones.length, 1);
        console.log('  ✓ proyectos: alcance por equipos, el desarrollador ve lo suyo, colaborador edita lo asignado; nada de otra organización');

        // ── Analítica: ingresos solo para propietario/admin ──
        r = await llamar('dev', 'GET', `${W_}/analitica?dias=30`);
        assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.ingresos, false);
        assert.ok(r.d.publicaciones.every(p => !('gananciaUsd' in p)) && r.d.totales.gananciaUsd === undefined, 'sin ingresos para el desarrollador');
        r = await llamar('olga', 'GET', `${W_}/analitica?dias=7`);
        assert.equal(r.d.ingresos, true); assert.deepEqual(r.d.publicaciones.map(p => p.title), ['Juego de Olga']);
        console.log('  ✓ analítica del espacio con datos reales; ingresos visibles solo con permiso');

        // ── Revocación inmediata ──
        assert.equal((await llamar('adri', 'DELETE', `${W_}/miembros/${mAdri.id}`)).d.code, 'PROPIO');
        r = await llamar('adri', 'DELETE', `${W_}/miembros/${miembros.find(x => x.usuario === 'cola').id}`);
        assert.equal(r.s, 200);
        assert.equal((await llamar('cola', 'GET', `${W_}/proyectos`)).s, 404, 'sin acceso en la petición siguiente');
        eq = (await llamar('olga', 'GET', `${W_}/equipos`)).d.equipos[0];
        assert.deepEqual(eq.miembros, [], 'sale también de sus equipos');
        assert.ok(await N.findOne({ destinatario: 'cola', mensaje: /Ya no tienes acceso/ }));
        r = await llamar('lee', 'POST', `${W_}/salir`);
        assert.equal(r.s, 200); assert.equal((await llamar('lee', 'GET', W_)).s, 404);
        assert.equal((await llamar('olga', 'POST', `${W_}/salir`)).d.code, 'PROPIETARIO');
        console.log('  ✓ revocar acceso y salir del espacio: efecto inmediato, sale de los equipos, aviso al afectado');

        // ── Capacidades: límite atómico de miembros y proyectos con altas simultáneas ──
        const ADM = async (metodo, ruta, body) => { const x = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'x-admin-token': tAdm }, body: body && JSON.stringify(body) }); return { s: x.status, d: await x.json() }; };
        const tAdm = (await (await fetch(A + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) })).json()).adminToken;
        assert.ok(tAdm);
        r = await ADM('POST', '/admin/business/planes', { id: 'piloto', nombre: 'Piloto', limites: { proyectos: 3, miembros: 4, equipos: 1 }, estado: 'activo' });
        assert.equal(r.s, 201, JSON.stringify(r.d));
        assert.equal((await ADM('POST', `/admin/business/espacios/${ws}/plan`, { planId: 'piloto', motivo: 'x' })).d.code, 'REV', 'asignar exige la versión vista');
        assert.equal((await ADM('POST', `/admin/business/espacios/${ws}/plan`, { planId: 'piloto', rev: null })).d.code, 'MOTIVO');
        r = await ADM('POST', `/admin/business/espacios/${ws}/plan`, { planId: 'piloto', rev: null, motivo: 'Prueba de límites', hasta: new Date(Date.now() + 864e5).toISOString() });
        assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.espacio.capacidades.plan.id, 'piloto');
        let cap = (await llamar('olga', 'GET', W_)).d.capacidades;
        assert.deepEqual([cap.limites.proyectos, cap.uso.proyectos, cap.uso.miembros], [3, 2, 3]);
        const altas = await Promise.all([1, 2, 3, 4, 5].map(i => llamar('olga', 'POST', `${W_}/proyectos`, { nombre: 'P' + i })));
        assert.deepEqual(altas.map(x => x.s).sort(), [201, 409, 409, 409, 409], 'una sola plaza libre aunque lleguen 5 a la vez');
        assert.ok(altas.filter(x => x.s === 409).every(x => x.d.code === 'LIMITE' && x.d.limite === 3));
        assert.equal(await db.collection('business_proyectos').countDocuments({ workspaceId: ws }), 3);
        const invs = await Promise.all(['lee', 'cola', 'staff'].map(u => llamar('olga', 'POST', `${W_}/miembros`, { usuario: u, rol: 'lector' })));
        assert.deepEqual(invs.map(x => x.s).sort(), [201, 409, 409], 'una plaza de miembro libre');
        assert.equal(await M.countDocuments({ workspaceId: ws }), 4);
        assert.equal((await llamar('olga', 'POST', `${W_}/equipos`, { nombre: 'Otro' })).d.code, 'LIMITE');
        assert.equal((await llamar('olga', 'GET', `${W_}/analitica?dias=90`)).s, 200);
        console.log('  ✓ capacidades por plan: límites de proyectos, miembros y equipos atómicos ante altas simultáneas');

        // ── Planes y facturación: sin cobros; un precio no se activa sin aprobación ──
        r = await ADM('POST', '/admin/business/planes', { id: 'pro', nombre: 'Pro', precio: { importe: 9.99, moneda: 'USD', periodo: 'mes' }, estado: 'activo' });
        assert.deepEqual([r.s, r.d.code], [409, 'COBROS_DESACTIVADOS']);
        r = await ADM('POST', '/admin/business/planes', { id: 'pro', nombre: 'Pro', precio: { importe: 9.99, moneda: 'USD', periodo: 'mes' } });
        assert.deepEqual([r.s, r.d.plan.estado], [201, 'borrador']);
        assert.equal((await ADM('PATCH', '/admin/business/planes/pro', { rev: 0, estado: 'activo' })).d.code, 'COBROS_DESACTIVADOS');
        assert.equal((await ADM('PATCH', '/admin/business/planes/base', { rev: 0, estado: 'retirado' })).d.code, 'BASE');
        assert.equal((await ADM('PATCH', '/admin/business/planes/base', { rev: 99, nombre: 'x' })).d.code, 'CONFLICTO');
        r = await ADM('POST', '/admin/business/planes', { id: 'comunidad', nombre: 'Comunidad', limites: { miembros: 20 }, precio: { importe: null, periodo: 'mes' }, estado: 'activo' });
        assert.equal(r.s, 201);
        r = await llamar('zed', 'GET', `/business/ws/${wsZ}/plan`);
        assert.deepEqual(r.d.planes.map(p => p.id).sort(), ['base', 'comunidad', 'piloto'], 'los borradores no se ofrecen');
        assert.equal(r.d.cobros, false);
        assert.equal((await llamar('zed', 'POST', `/business/ws/${wsZ}/plan/suscribir`, { planId: 'pro' })).d.code, 'PLAN', 'un borrador no se contrata');
        r = await llamar('zed', 'POST', `/business/ws/${wsZ}/plan/suscribir`, { planId: 'comunidad' });
        assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.capacidades.limites.miembros, 20);
        assert.ok(r.d.capacidades.suscripcion.fin && r.d.capacidades.suscripcion.renovacionAuto);
        assert.equal((await llamar('zed', 'POST', `/business/ws/${wsZ}/plan/cancelar`)).s, 200);
        r = await llamar('zed', 'GET', `/business/ws/${wsZ}/plan`);
        assert.deepEqual([r.d.capacidades.plan.id, r.d.capacidades.suscripcion.estado], ['comunidad', 'cancelada'], 'sigue hasta el fin del periodo');
        assert.equal((await llamar('zed', 'POST', `/business/ws/${wsZ}/plan/reanudar`)).s, 200);
        assert.equal((await llamar('olga', 'POST', `${W_}/plan/suscribir`, { planId: 'comunidad' })).d.code, 'ASIGNADO', 'un plan asignado por Lurveta no se cambia solo');
        r = await llamar('zed', 'GET', `/business/ws/${wsZ}/facturacion`);
        assert.deepEqual(r.d.movimientos.map(x => x.tipo), ['reanudacion', 'cancelacion', 'alta']);
        assert.ok(r.d.movimientos.every(x => !x.importe), 'ningún importe cobrado');
        for (const u of nombres) {
            const d = await U.findOne({ usuario: u });
            for (const k of ['saldo', 'upcoins', 'planHasta', 'adminRol', 'verificadoNivel']) assert.deepEqual(d[k], antes[u][k], `${u}.${k} intacto`);
        }
        console.log('  ✓ catálogo configurable, suscripción, cancelación y reanudación; precios bloqueados; saldo/UpCoins/Premium intactos');

        // ── Transferencia de propiedad (dos pasos) ──
        assert.equal((await llamar('olga', 'POST', `${W_}/transferencia`, { a: mDev.id, confirmar: 'otro' })).d.code, 'CONFIRMAR');
        assert.equal((await llamar('adri', 'POST', `${W_}/transferencia`, { a: mDev.id, confirmar: 'Olga Labs' })).d.code, 'SIN_PERMISO');
        r = await llamar('olga', 'POST', `${W_}/transferencia`, { a: mAdri.id, confirmar: 'Olga Labs' });
        assert.equal(r.s, 200, JSON.stringify(r.d));
        assert.equal((await llamar('dev', 'POST', `/business/transferencias/${ws}/aceptar`)).s, 404, 'solo el destinatario');
        assert.deepEqual((await llamar('adri', 'GET', '/business/invitaciones')).d.transferencias.map(t => t.de), ['olga']);
        assert.equal((await llamar('adri', 'GET', W_)).d.transferencia.paraMi, true);
        r = await llamar('adri', 'POST', `/business/transferencias/${ws}/aceptar`);
        assert.equal(r.s, 200, JSON.stringify(r.d));
        assert.deepEqual([(await rolDe('adri')).rol, (await rolDe('olga')).rol], ['propietario', 'admin']);
        assert.equal(String((await W.findOne({ _id: ws })).duenoId), await uid('adri'));
        assert.equal(await M.countDocuments({ workspaceId: ws, usuarioId: new ObjectId(await uid('adri')) }), 0, 'el nuevo dueño no queda como miembro');
        assert.equal((await llamar('olga', 'GET', '/business/me')).d.workspace, null, 'olga ya no es dueña');
        assert.equal((await llamar('olga', 'POST', `${W_}/plan/cancelar`)).d.code, 'SIN_PERMISO');
        // quien ya tiene un espacio CON contenido no puede recibir otro (uno vacío ya no bloquea: hallazgo 21 de la Fase C)
        const mDev2 = (await llamar('adri', 'GET', `${W_}/miembros`)).d.miembros.find(x => x.usuario === 'dev');
        await llamar('dev', 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.equal((await llamar('dev', 'POST', '/business/me/proyectos', { nombre: 'Propio de dev' })).s, 201);
        assert.equal((await llamar('adri', 'POST', `${W_}/transferencia`, { a: mDev2.id, confirmar: 'Olga Labs' })).d.code, 'YA_TIENE_ESPACIO');
        console.log('  ✓ transferencia de propiedad: confirmación, solo el destinatario acepta, el anterior queda como admin');

        // ── Actividad ──
        r = await llamar('adri', 'GET', `${W_}/actividad`);
        const acciones = r.d.actividad.map(a => a.accion);
        for (const a of ['miembro.invitar', 'miembro.unirse', 'miembro.rechazar', 'miembro.rol', 'miembro.revocar', 'miembro.salir', 'equipo.crear', 'proyecto.crear', 'propiedad.proponer', 'propiedad.aceptar'])
            assert.ok(acciones.includes(a), `actividad ${a}`);
        assert.ok(r.d.actividad.every(a => !('actorId' in a)), 'sin ids internos');
        console.log('  ✓ historial de actividad del espacio');

        // ── Pausa (solo lectura) y estados simultáneos ──
        const ctxW = () => llamar('adri', 'GET', W_);
        assert.equal((await llamar('adri', 'POST', '/business/me/workspace/desactivar')).s, 200);
        assert.equal((await ctxW()).d.soloLectura, true);
        assert.equal((await llamar('olga', 'GET', `${W_}/proyectos`)).s, 200, 'en pausa se puede consultar');
        assert.equal((await llamar('olga', 'PATCH', `${W_}/proyectos/${prjMotor.id}`, { rev: 1, descripcion: 'y' })).d.code, 'ESPACIO_INACTIVO');
        assert.equal((await llamar('olga', 'POST', `${W_}/miembros`, { usuario: 'lee', rol: 'lector' })).d.code, 'ESPACIO_INACTIVO');
        assert.equal((await llamar('adri', 'PATCH', W_, { rev: (await ctxW()).d.workspace.rev, nombre: 'x' })).d.code, 'ESPACIO_INACTIVO');
        r = await llamar('adri', 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.equal(r.d.workspace.estado, 'activo', 'elegir Business lo reactiva');
        // eliminar a la vez que se suspende: gana uno y el otro recibe un error claro
        const [del, sus] = await Promise.all([
            llamar('adri', 'DELETE', '/business/me/workspace', { confirmar: 'Olga Labs' }),
            ADM('POST', `/admin/business/espacios/${ws}/suspender`, { motivo: 'Prueba simultánea' }),
        ]);
        assert.ok((del.s === 200) !== (sus.s === 200), `exactamente uno gana: ${del.s}/${sus.s}`);
        assert.ok([403, 404, 409].includes(del.s === 200 ? sus.s : del.s));
        if (sus.s === 200) {
            assert.equal((await W.findOne({ _id: ws })).estado, 'suspendido');
            assert.equal((await llamar('olga', 'GET', W_)).d.code, 'SUSPENDIDO', 'suspendido: los miembros tampoco entran');
            await ADM('POST', `/admin/business/espacios/${ws}/reactivar`);
            assert.equal((await llamar('adri', 'DELETE', '/business/me/workspace', { confirmar: 'Olga Labs' })).s, 200);
        }
        assert.equal(await W.countDocuments({ _id: ws }), 0);
        for (const c of ['business_miembros', 'business_equipos', 'business_suscripciones', 'business_facturacion', 'business_actividad', 'business_proyectos'])
            assert.equal(await db.collection(c).countDocuments({ workspaceId: ws }), 0, `${c} en cascada`);
        assert.equal((await llamar('olga', 'GET', W_)).s, 404, 'los miembros pierden el acceso');
        assert.deepEqual((await llamar('olga', 'GET', '/business/me')).d.espacios, []);
        console.log(`  ✓ pausa = solo lectura; eliminar y suspender a la vez: gana uno (${del.s === 200 ? 'eliminación' : 'suspensión'}); eliminar borra en cascada miembros, equipos, plan, actividad y proyectos`);

        // ── Panel admin: ficha del espacio y permisos ──
        r = await ADM('GET', `/admin/business/espacios/${wsZ}`);
        assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.espacio.dueno, 'zed'); assert.equal(r.d.espacio.capacidades.plan.id, 'comunidad');
        assert.ok(!JSON.stringify(r.d).includes('@ejemplo.test'), 'sin correos');
        await espera(300);
        assert.ok(await db.collection('adminlogs').findOne({ accion: { $regex: '^POST /admin/business/planes' }, estado: 201 }), 'cambios de planes auditados');
        assert.equal((await llamar('olga', 'GET', '/admin/business/planes')).s, 401);
        console.log('  ✓ panel admin: ficha del espacio con plan y actividad, catálogo auditado');

        // ── Shield Cloud (preparación) y reconciliación, en proceso con la misma BD ──
        const mongoose = require('mongoose'); await mongoose.connect(uri);
        try {
            const Usuario = mongoose.models.Usuario || mongoose.model('Usuario', new mongoose.Schema({ usuario: String }, { strict: false }), 'usuarios');
            const Bm = require('../modulos/business'), Pm = require('../modulos/businessPlanes');
            const zed = await Usuario.findOne({ usuario: 'zed' }).lean();
            assert.deepEqual(await E.autorizarShieldCloud({ wsId: wsZ, proyectoId: prjZ.id, usuario: zed }), { permitido: false, motivo: 'SERVICIO_NO_DISPONIBLE' });
            assert.deepEqual(await E.autorizarShieldCloud({ wsId: wsZ, usuario: await Usuario.findOne({ usuario: 'olga' }).lean() }), { permitido: false, motivo: 'SIN_ACCESO' });
            // invitación vencida, membresía del propio dueño (corte en transferencia) y contador alto (corte entre reserva y alta)
            const zid = zed._id, wsZdoc = await W.findOne({ _id: wsZ });
            await M.insertMany([
                { _id: 'mbr_' + 'a'.repeat(24), workspaceId: wsZ, usuarioId: (await U.findOne({ usuario: 'lee' }))._id, rol: 'lector', estado: 'invitado', expira: new Date(Date.now() - 1000), rev: 0 },
                { _id: 'mbr_' + 'b'.repeat(24), workspaceId: wsZ, usuarioId: zid, rol: 'admin', estado: 'activo', rev: 0 },
            ]);
            const viejo = () => W.updateOne({ _id: wsZ }, { $set: { usoAt: new Date(Date.now() - 10 * 60e3) } });   // simula que pasaron 10 min
            await W.updateOne({ _id: wsZ }, { $set: { 'uso.miembros': (wsZdoc.uso?.miembros || 0) + 2 + 3, 'uso.proyectos': 7 } });
            const m1 = await E.reconciliar(Usuario);
            assert.equal(await Bm.reconciliar(Usuario), 0, 'contadores tocados hace poco: no se recalculan (puede haber altas en curso)');
            await viejo();
            const n = m1 + await Bm.reconciliar(Usuario);
            assert.ok(n >= 3, `reconciliados ${n}`);
            assert.equal(await M.countDocuments({ workspaceId: wsZ }), 0);
            const real = await Pm.contarReal(wsZ), uso = (await W.findOne({ _id: wsZ })).uso;
            assert.deepEqual({ p: uso.proyectos, m: uso.miembros }, { p: real.proyectos, m: real.miembros }, 'contadores corregidos al conteo real');
            assert.equal(await E.reconciliar(Usuario) + await Bm.reconciliar(Usuario), 0, 'idempotente');
            // vencimiento: plan gratuito con renovación se renueva; el asignado con fin pasado vence
            await db.collection('business_suscripciones').updateOne({ workspaceId: wsZ }, { $set: { fin: new Date(Date.now() - 1000) } });
            assert.equal(await Pm.procesarVencimientos(), 1);
            assert.ok((await db.collection('business_suscripciones').findOne({ workspaceId: wsZ })).fin > new Date(), 'renovado sin cobro');
            // cuenta eliminada: sus membresías desaparecen y liberan plaza
            const wsDev = (await W.findOne({ duenoId: (await U.findOne({ usuario: 'dev' }))._id }))._id;
            const devId = (await U.findOne({ usuario: 'dev' }))._id;
            await M.insertOne({ _id: 'mbr_' + 'd'.repeat(24), workspaceId: wsZ, usuarioId: devId, rol: 'lector', estado: 'activo', rev: 0 });
            await W.updateOne({ _id: wsZ }, { $inc: { 'uso.miembros': 1 } });
            await Bm.alEliminarCuentas([devId]);
            assert.equal(await W.countDocuments({ _id: wsDev }), 0);
            assert.equal(await M.countDocuments({ usuarioId: devId }), 0);
            assert.equal((await W.findOne({ _id: wsZ })).uso.miembros, real.miembros);
        } finally { await mongoose.disconnect(); }
        console.log('  ✓ Shield Cloud: autorización preparada y cerrada (servicio no disponible); reconciliación de invitaciones, membresías y contadores');
        console.log('businessEquipos: pruebas OK');
    } catch (e) { console.error(log.slice(-3000)); throw e; }
    finally { srv.kill(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
