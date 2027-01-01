/**
 * Lurveta Business — regresiones de la auditoría integral de la Fase C (commit auditado bae0aeb): concurrencia y
 * atomicidad del servidor (hallazgos 03, 04, 05, 06, 10, 11, 12, 13, 18, 20, 21, 22, 24–29).
 * Parte 1: módulos reales contra MongoDB en memoria (réplica) con carreras forzadas en el punto exacto entre la
 * comprobación y la escritura, y fallos inyectados. Parte 2: servidor real (index.js) para analítica y bandejas.
 * Cada caso falla con el código auditado. Datos sintéticos. Autónomo: `node test/businessFaseC.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

mongoose.model('Usuario', new mongoose.Schema({ usuario: String, bloqueados: [String] }, { collection: 'usuarios', strict: false }));
mongoose.model('Juego', new mongoose.Schema({ usuario: String, title: String }, { collection: 'juegos', strict: false }));
const B = require('../modulos/business');
const E = require('../modulos/businessEquipos');
const P = require('../modulos/businessPlanes');
const Usuario = mongoose.model('Usuario'), Juego = mongoose.model('Juego');

const espera = ms => new Promise(r => setTimeout(r, ms));
const ok = m => console.log('  ✓ ' + m);
let seq = 0;
const cuenta = async nombre => (await Usuario.create({ usuario: `${nombre}${++seq}` })).toObject();
const espacio = async (u, nombre = 'Espacio') => B.asegurarWorkspace(u, nombre, '');
const ctxDe = (w, u) => E.contexto(w._id, u);
const admin = { por: 'Lurveta', admin: 'auditora' };
const falla = async (p, code) => { try { await p; } catch (e) { assert.equal(e.code, code, e.message); return e; } assert.fail('se esperaba ' + code); };
const unir = async (w, dueno, u, rol) => { const m = await E.invitar(await ctxDe(w, dueno), { usuario: u.usuario, rol }); await E.responderInvitacion(u, m._id, true); return m; };

/**
 * Carrera en el punto exacto: la próxima consulta `metodo` de `Modelo` que cumpla `cuando` ejecuta `otra()` antes de
 * devolver su resultado y la espera como mucho `ms`. Con el código auditado `otra` termina entre la comprobación y la
 * escritura; con el cerco queda detenida por la transacción en curso y solo se confirma DESPUÉS (orden serializable).
 * Devuelve { fin } con el instante en que `otra` terminó.
 */
function carrera(Modelo, metodo, cuando, otra, { ms = 1500, antes = false } = {}) {
    const orig = Modelo[metodo], marca = { fin: null, error: null, promesa: null };
    Modelo[metodo] = function (...a) {
        const q = orig.apply(this, a);
        if (!cuando(...a)) return q;
        delete Modelo[metodo];
        const exec = q.exec.bind(q);
        const lanzar = async () => {
            marca.promesa = otra().then(() => { marca.fin = Date.now(); }, e => { marca.fin = Date.now(); marca.error = e; });
            await Promise.race([marca.promesa, espera(ms)]);
        };
        q.exec = async (...x) => { if (antes) await lanzar(); const r = await exec(...x); if (!antes) await lanzar(); return r; };
        return q;
    };
    return marca;
}
/** La operación A terminó en `finA`; la carrera B no puede haberse confirmado antes que A si A la ignoró. */
/** Cada bloque corre aunque otro falle: el informe dice qué hallazgos fallan (el primero no oculta los demás). */
const fallos = [];
async function tramo(fn) { try { await fn(); } catch (e) { fallos.push(e); console.log('  ✗ ' + (e.message || e).toString().split('\n')[0]); } }
const serializable = (finA, marca, msg) => assert.ok(marca.fin === null || marca.fin > finA, msg + ` (B terminó ${finA - marca.fin} ms antes que A)`);

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('fasec'));
    for (const M of [B.Workspace, B.Proyecto, E.Miembro, E.Equipo, E.Actividad, P.Plan, P.Suscripcion, P.Movimiento]) await M.init();
    await P.asegurarBase();
    await P.Plan.create({ _id: 'grande', nombre: 'Grande', estado: 'activo', limites: { ...P.BASE.limites, equipos: 12, analiticaDias: 365 }, funciones: P.BASE.funciones });
    await P.Plan.create({ _id: 'gratis', nombre: 'Gratis', estado: 'activo', limites: P.BASE.limites, funciones: P.BASE.funciones });
    try {
        // ═════ 03 · permisos con un rol que cambia mientras tanto ═════
        await tramo(async () => {
            const d = await cuenta('d03'), a = await cuenta('a03'), w = await espacio(d);
            await unir(w, d, a, 'admin');
            const viejo = await ctxDe(w, a);   // la petición leyó «admin»…
            await E.Miembro.updateOne({ workspaceId: w._id, usuarioId: a._id }, { $set: { rol: 'lector' }, $inc: { rev: 1 } });   // …y el rol baja antes de escribir
            await falla(E.crearProyecto(viejo, Juego, { nombre: 'No debe existir' }), 'SIN_PERMISO');
            await falla(E.crearEquipo(viejo, { nombre: 'Tampoco' }), 'SIN_PERMISO');
            assert.equal(await B.Proyecto.countDocuments({ workspaceId: w._id }), 0);
            // Revocado del todo entre la lectura y la escritura: el espacio «no existe» para él
            const otro = await ctxDe(w, d), prj = await E.crearProyecto(otro, Juego, { nombre: 'P' });
            await E.Miembro.deleteOne({ workspaceId: w._id, usuarioId: a._id });
            await falla(E.editarProyecto(viejo, Juego, prj._id, { rev: prj.rev, nombre: 'Editado por un revocado' }), 'NO_ENCONTRADO');
            assert.equal((await B.Proyecto.findById(prj._id).lean()).nombre, 'P');
            ok('03 · el rol se vuelve a leer dentro de la transacción: un rol rebajado o revocado no escribe');
        });

        // ═════ 12 · editar proyecto con el espacio pausado después de leer el contexto ═════
        await tramo(async () => {
            const d = await cuenta('d12'), w = await espacio(d), c = await ctxDe(w, d);
            const prj = await E.crearProyecto(c, Juego, { nombre: 'Antes' });
            const viejo = await ctxDe(w, d);
            await B.Workspace.updateOne({ _id: w._id }, { $set: { estado: 'desactivado' }, $inc: { rev: 1 } });
            await falla(E.editarProyecto(viejo, Juego, prj._id, { rev: prj.rev, nombre: 'Después' }), 'ESPACIO_INACTIVO');
            await falla(E.crearProyecto(viejo, Juego, { nombre: 'Nuevo' }), 'ESPACIO_INACTIVO');
            assert.equal((await B.Proyecto.findById(prj._id).lean()).nombre, 'Antes');
            ok('12 · editar o crear proyectos vuelve a comprobar el estado del espacio al escribir');
        });

        // ═════ 06 · validar miembros del equipo y quitar a esa persona a la vez ═════
        await tramo(async () => {
            const d = await cuenta('d06'), x = await cuenta('x06'), w = await espacio(d);
            const mx = await unir(w, d, x, 'colaborador');
            const c = await ctxDe(w, d), eq = await E.crearEquipo(c, { nombre: 'Eq' }), prj = await E.crearProyecto(c, Juego, { nombre: 'P' });
            // Se mira el estado y no el reloj: después de confirmar, editarEquipo todavía arma su respuesta, y quitar puede terminar en ese rato.
            let alQuitar = null;
            const marca = carrera(B.Proyecto, 'countDocuments', f => f?.workspaceId === w._id && f._id?.$in, async () => { await E.quitar(await ctxDe(w, d), mx._id); alQuitar = await E.Equipo.findById(eq.id).lean(); });
            await E.editarEquipo(await ctxDe(w, d), eq.id, { rev: eq.rev, miembros: [mx._id], proyectos: [prj._id] });
            await marca.promesa; assert.ifError(marca.error);
            const final = await E.Equipo.findById(eq.id).lean();
            assert.equal(await E.Miembro.countDocuments({ workspaceId: w._id, usuarioId: x._id }), 0, 'la persona quedó fuera del espacio');
            assert.equal(final.miembros.length, 0, 'ningún equipo conserva a alguien sin membresía');
            assert.deepEqual(alQuitar?.proyectos, [prj._id], '06 · quitar no se confirma entre la validación y la escritura del equipo (al quitar, el equipo ya estaba escrito)');
            ok('06 · los miembros del equipo se validan en la misma transacción que lo escribe');
        });

        // ═════ 10 · aceptar una invitación mientras se pausa el espacio ═════
        await tramo(async () => {
            const d = await cuenta('d10'), x = await cuenta('x10'), w = await espacio(d);
            const inv = await E.invitar(await ctxDe(w, d), { usuario: x.usuario, rol: 'lector' });
            // La pausa es una escritura suelta: termina justo al confirmarse A, así que el reloj en ms puede empatar.
            // Se observa el estado: cuando la pausa se aplicó, la aceptación ya debía estar confirmada (miembro activo).
            let alPausar = null;
            const marca = carrera(E.Miembro, 'updateOne', f => f?._id === inv._id && f.estado === 'invitado',
                async () => { await B.Workspace.updateOne({ _id: w._id, estado: 'activo' }, { $set: { estado: 'desactivado' }, $inc: { rev: 1 } }); alPausar = (await E.Miembro.findById(inv._id).lean()).estado; }, { antes: true });
            await E.responderInvitacion(x, inv._id, true);
            await marca.promesa; assert.ifError(marca.error);
            assert.equal(alPausar, 'activo', '10 · la pausa no se confirma entre la comprobación y la aceptación (al pausar, la invitación seguía pendiente)');
            assert.equal((await B.Workspace.findById(w._id).lean()).estado, 'desactivado');
            // Y con el espacio ya en pausa, aceptar falla
            const y = await cuenta('y10');
            await B.Workspace.updateOne({ _id: w._id }, { $set: { estado: 'activo' } });
            const inv2 = await E.invitar(await ctxDe(w, d), { usuario: y.usuario, rol: 'lector' });
            await B.Workspace.updateOne({ _id: w._id }, { $set: { estado: 'desactivado' } });
            await falla(E.responderInvitacion(y, inv2._id, true), 'ESPACIO_INACTIVO');
            ok('10 · aceptar una invitación y el estado del espacio se resuelven en una transacción');
        });

        // ═════ 11 · quitar a alguien: membresía, equipos y plaza juntos ═════
        await tramo(async () => {
            const d = await cuenta('d11'), x = await cuenta('x11'), w = await espacio(d);
            const mx = await unir(w, d, x, 'colaborador');
            const c = await ctxDe(w, d), eq = await E.crearEquipo(c, { nombre: 'Eq', miembros: [mx._id] });
            const usoAntes = (await B.Workspace.findById(w._id).lean()).uso.miembros;
            const orig = E.Equipo.updateMany;
            E.Equipo.updateMany = function (f, ...a) { if (f?.workspaceId === w._id) { delete E.Equipo.updateMany; throw new Error('corte simulado'); } return orig.call(this, f, ...a); };
            try { await assert.rejects(E.quitar(await ctxDe(w, d), mx._id), /corte simulado/); } finally { delete E.Equipo.updateMany; }
            assert.equal(await E.Miembro.countDocuments({ _id: mx._id }), 1, 'el corte no deja la membresía borrada a medias');
            assert.equal((await E.Equipo.findById(eq.id).lean()).miembros.length, 1);
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.miembros, usoAntes, 'ni la plaza liberada');
            await E.quitar(await ctxDe(w, d), mx._id);
            assert.deepEqual([await E.Miembro.countDocuments({ _id: mx._id }), (await E.Equipo.findById(eq.id).lean()).miembros.length, (await B.Workspace.findById(w._id).lean()).uso.miembros], [0, 0, usoAntes - 1]);
            ok('11 · quitar a alguien, sacarlo de los equipos y liberar su plaza es atómico');
        });

        // ═════ 20 · el historial se guarda con la operación o ninguna de las dos ═════
        await tramo(async () => {
            const d = await cuenta('d20'), w = await espacio(d);
            const orig = E.Actividad.create;
            E.Actividad.create = function (...a) { delete E.Actividad.create; throw new Error('historial caído'); };
            try { await assert.rejects(E.crearProyecto(await ctxDe(w, d), Juego, { nombre: 'Sin rastro' }), /historial caído/); } finally { delete E.Actividad.create; }
            assert.equal(await B.Proyecto.countDocuments({ workspaceId: w._id }), 0, 'sin historial no queda un proyecto sin registrar');
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, 0);
            await E.crearProyecto(await ctxDe(w, d), Juego, { nombre: 'Con rastro' });
            assert.equal(await E.Actividad.countDocuments({ workspaceId: w._id, accion: 'proyecto.crear' }), 1);
            void orig;
            ok('20 · el historial de actividad va en la misma transacción que la operación');
        });

        // ═════ 04 · cambiar el plan mientras se elimina el espacio ═════
        await tramo(async () => {
            const d = await cuenta('d04'), w = await espacio(d);
            const viejo = await B.Workspace.findById(w._id).lean();   // la petición de plan leyó el espacio activo…
            await B.marcarEliminacion(viejo);                          // …y la eliminación lo marca antes de escribir
            await falla(P.suscribir(viejo, 'gratis', '@' + d.usuario), 'NO_ENCONTRADO');
            await B.eliminarWorkspace(viejo, { marcado: true });
            assert.equal(await P.Suscripcion.countDocuments({ workspaceId: w._id }), 0, 'ninguna suscripción sobrevive a su espacio');
            // Asignación del panel admin a la vez que la eliminación: también con cerco
            const d2 = await cuenta('d04b'), w2 = await espacio(d2);
            // La eliminación termina entera entre la lectura del espacio y la escritura de la suscripción
            const marca = carrera(P.Plan, 'findOne', f => f?._id === 'gratis', async () => { await B.marcarEliminacion(w2); await B.eliminarWorkspace(w2, { marcado: true }); });
            await falla(P.asignar(w2._id, 'gratis', { ...admin, motivo: 'alianza', rev: null }), 'NO_ENCONTRADO');
            await marca.promesa; assert.ifError(marca.error);
            assert.equal(await P.Suscripcion.countDocuments({ workspaceId: w2._id }), 0, 'la asignación no deja una suscripción huérfana');
            // Huérfanas de antes del cerco: la reconciliación las trata como al eliminar el espacio
            await P.Suscripcion.collection.insertOne({ _id: 'sub_huerfana', workspaceId: 'ws_' + 'f'.repeat(24), planId: 'gratis', estado: 'activa', origen: 'admin', pendientes: [], rev: 0 });
            await B.reconciliar(Usuario);
            assert.equal(await P.Suscripcion.countDocuments({ _id: 'sub_huerfana' }), 0);
            ok('04 · un cambio de plan no puede confirmarse tras eliminar su espacio; las huérfanas se reconcilian');
        });

        // ═════ 13 · límites leídos dentro de la transacción ═════
        await tramo(async () => {
            const d = await cuenta('d13'), w = await espacio(d);
            await P.asignar(w._id, 'grande', { ...admin, motivo: 'pruebas', rev: null });
            const c = await ctxDe(w, d);
            for (let i = 0; i < 10; i++) await E.crearEquipo(c, { nombre: 'E' + i });
            const sub = await P.Suscripcion.findOne({ workspaceId: w._id }).lean();
            // Mientras el alta lee su límite (12, plan grande), Lurveta vuelve al plan base (10)
            // Se mira el estado y no el reloj: al terminar la bajada, el equipo nuevo ya debía estar confirmado
            let alBajar = null;
            const marca = carrera(P.Plan, 'findOne', f => f?._id === 'grande', async () => { await P.revocar(w._id, { ...admin, motivo: 'fin', rev: sub.rev }); alBajar = await E.Equipo.countDocuments({ workspaceId: w._id }); });
            await E.crearEquipo(await ctxDe(w, d), { nombre: 'E10' });
            await marca.promesa; assert.ifError(marca.error);
            assert.equal(alBajar, 11, '13 · la bajada de plan no se confirma entre la lectura del límite y la reserva (al bajar, el equipo nuevo ya estaba)');
            await falla(E.crearEquipo(await ctxDe(w, d), { nombre: 'E11' }), 'LIMITE');
            ok('13 · el límite del plan se lee en la transacción de la reserva; un cambio de plan simultáneo se serializa');
        });

        // ═════ 05 · más publicaciones de las admitidas: error explícito, no recorte silencioso ═════
        await tramo(async () => {
            const d = await cuenta('d05'), w = await espacio(d);
            const pubs = await Juego.insertMany(Array.from({ length: 101 }, (_, i) => ({ usuario: d.usuario, title: 'J' + i })));
            await falla(E.crearProyecto(await ctxDe(w, d), Juego, { nombre: 'Grande', recursos: pubs.map(j => String(j._id)) }), 'RECURSOS');
            const prj = await E.crearProyecto(await ctxDe(w, d), Juego, { nombre: 'Cien', recursos: pubs.slice(0, 100).map(j => String(j._id)) });
            assert.equal(prj.recursos.length, 100);
            ok('05 · un proyecto con más de 100 publicaciones se rechaza (antes se recortaba en silencio al guardar)');
        });

        // ═════ 21 · recibir la propiedad con el espacio vacío que creó la cuenta profesional ═════
        await tramo(async () => {
            const d = await cuenta('d21'), x = await cuenta('x21'), w = await espacio(d, 'Recibido');
            const mx = await unir(w, d, x, 'admin');
            const vacio = await espacio(x, 'Auto');   // activar la cuenta profesional crea uno vacío
            await E.proponerTransferencia(await ctxDe(await B.Workspace.findById(w._id).lean(), d), { a: mx._id, confirmar: 'Recibido' });
            await E.responderTransferencia(x, w._id, true);
            assert.equal(String((await B.Workspace.findById(w._id).lean()).duenoId), String(x._id));
            assert.equal(await B.Workspace.countDocuments({ _id: vacio._id }), 0, 'el espacio vacío se descartó en la misma transacción');
            // Con contenido sigue bloqueando
            const y = await cuenta('y21'), my = await unir(w, x, y, 'admin'), lleno = await espacio(y, 'Lleno');
            await E.crearProyecto(await ctxDe(lleno, y), Juego, { nombre: 'Mío' });
            await falla(E.proponerTransferencia(await ctxDe(await B.Workspace.findById(w._id).lean(), x), { a: my._id, confirmar: 'Recibido' }), 'YA_TIENE_ESPACIO');
            ok('21 · un espacio propio vacío no impide recibir una transferencia; uno con contenido sí');
        });

        // ═════ 24 · invitaciones vencidas dejan de ocupar plaza al invitar ═════
        await tramo(async () => {
            const d = await cuenta('d24'), w = await espacio(d);
            const ids = []; for (let i = 0; i < 10; i++) ids.push((await cuenta('v24'))._id);
            await E.Miembro.insertMany(ids.map((usuarioId, i) => ({ _id: 'mbr_' + String(i).padStart(24, 'a'), workspaceId: w._id, usuarioId, rol: 'lector', estado: 'invitado', expira: new Date(Date.now() - 1000) })));
            await B.Workspace.updateOne({ _id: w._id }, { $set: { 'uso.miembros': 10 } });
            const nuevo = await cuenta('n24');
            await E.invitar(await ctxDe(w, d), { usuario: nuevo.usuario, rol: 'lector' });
            const [uso, real] = [(await B.Workspace.findById(w._id).lean()).uso.miembros, await E.Miembro.countDocuments({ workspaceId: w._id })];
            assert.deepEqual([uso, real], [1, 1]);
            ok('24 · las invitaciones vencidas se liberan al invitar, sin esperar a la reconciliación');
        });

        // ═════ 18 · el selector lista todas las membresías ═════
        await tramo(async () => {
            const u = await cuenta('u18');
            const ws = [];
            for (let i = 0; i < 101; i++) ws.push({ _id: 'ws_' + (i + 1).toString(16).padStart(24, '0'), duenoId: new mongoose.Types.ObjectId(), nombre: 'W' + i, estado: 'activo', uso: { proyectos: 0, miembros: 1, equipos: 0 } });
            await B.Workspace.insertMany(ws);
            await E.Miembro.insertMany(ws.map((w, i) => ({ _id: 'mbr_' + (i + 1).toString(16).padStart(24, 'b'), workspaceId: w._id, usuarioId: u._id, rol: 'lector', estado: 'activo' })));
            assert.equal((await E.espaciosDe(u)).espacios.length, 101);
            ok('18 · el selector de espacios no se corta en 100 membresías');
        });

        // ═════ 25/26/27/28 · paginación con cursor compuesto (mismas fechas) ═════
        await tramo(async () => {
            const d = await cuenta('d28'), w = await espacio(d), mismo = new Date('2026-01-01T00:00:00Z');
            await E.Actividad.insertMany(Array.from({ length: 55 }, (_, i) => ({ workspaceId: w._id, accion: 'proyecto.editar', objetivo: { tipo: 'proyecto', nombre: 'P' + i }, fecha: mismo })));
            const c = await ctxDe(w, d), p1 = await E.actividad(c);
            assert.equal(p1.length, 50);
            const ult = p1[p1.length - 1], p2 = await E.actividad(c, `${new Date(ult.fecha).toISOString()}|${ult.id}`);
            assert.equal(p2.length, 5, '28 · la segunda página trae las 5 restantes con la misma fecha');
            assert.equal(new Set([...p1, ...p2].map(x => x.id)).size, 55, 'sin repetidas');
            await P.Movimiento.insertMany(Array.from({ length: 53 }, () => ({ workspaceId: w._id, tipo: 'cambio', planId: 'base', fecha: mismo })));
            const h1 = await P.historial(w._id), hu = h1[h1.length - 1], h2 = await P.historial(w._id, `${new Date(hu.fecha).toISOString()}|${hu.id}`);
            assert.deepEqual([h1.length, h2.length], [50, 3], '27 · facturación por páginas sin perder movimientos');
            // Bandeja de invitaciones y transferencias de una cuenta
            const z = await cuenta('z25');
            const espacios = []; for (let i = 0; i < 52; i++) espacios.push({ _id: 'ws_' + (1000 + i).toString(16).padStart(24, 'c'), duenoId: new mongoose.Types.ObjectId(), nombre: 'I' + i, estado: 'activo',
                transferencia: i < 22 ? { a: z._id, fecha: mismo, expira: new Date(Date.now() + 864e5) } : undefined });
            await B.Workspace.insertMany(espacios);
            await E.Miembro.insertMany(espacios.map((x, i) => ({ _id: 'mbr_' + (5000 + i).toString(16).padStart(24, 'c'), workspaceId: x._id, usuarioId: z._id, rol: 'lector', estado: 'invitado', expira: new Date(Date.now() + 864e5), createdAt: mismo, updatedAt: mismo })), { timestamps: false });
            const i1 = await E.misInvitaciones(z), i2 = await E.misInvitaciones(z, i1.siguiente);
            assert.deepEqual([i1.lista.length, i2.lista.length, i2.siguiente], [50, 2, null], '25 · invitaciones por páginas');
            const t1 = await E.misTransferencias(z);
            assert.deepEqual([t1.lista.length, t1.siguiente], [22, null], '26 · transferencias más allá de 20');
            ok('25/26/27/28 · bandejas, facturación y actividad por páginas con cursor fecha|id, sin pérdidas ni repetidos');
        });
        await mongoose.disconnect();

        // ═════ Parte 2 · servidor real: analítica (22, 29) y contrato de la bandeja ═════
        const PIN = 'llave-de-prueba-fase-c';
        const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
        const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: m.getUri('fasec_http'), JWT_SECRET: 'f'.repeat(40),
            PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', BUSINESS_BILLING_ENABLED: '', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
        let log = ''; srv.stdout.on('data', x => log += x); srv.stderr.on('data', x => log += x);
        const { MongoClient } = require('mongodb');
        const cli = await MongoClient.connect(m.getUri());
        try {
            for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
            const db = cli.db('fasec_http');
            await db.collection('usuarios').insertOne({ usuario: 'nora', email: 'nora@ejemplo.test', password: await bcrypt.hash('clave-de-prueba', 4), emailVerificado: true, sesionVer: 0, saldo: 0 });
            const T = (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'nora', password: 'clave-de-prueba' }) })).json()).token;
            const llamar = async (metodo, ruta, body) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + T }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
            const ws = (await llamar('PATCH', '/business/me/experience', { modo: 'business', rev: 0 })).d.workspace.id;
            // 301 publicaciones; la de menos descargas (fuera de las 300 listadas) es la única con actividad
            const js = Array.from({ length: 301 }, (_, i) => ({ _id: new mongoose.Types.ObjectId(), usuario: 'nora', title: 'Pub ' + i, status: 'aprobado', descargasEfectivas: 1000 - i }));
            await db.collection('juegos').insertMany(js);
            const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), ult = js[300];
            await db.collection('stats_items').insertOne({ _id: `${ult._id}:${hoy}`, itemId: String(ult._id), autor: 'nora', dia: hoy, v: 40, d: 7, a: 0, g: 0, fecha: new Date() });
            let r = await llamar('GET', `/business/ws/${ws}/analitica?dias=30`);
            assert.equal(r.s, 200, JSON.stringify(r.d));
            assert.deepEqual([r.d.totales.vistas, r.d.totales.descargas], [40, 7], '22 · los totales cuentan publicaciones fuera de las 300 listadas');
            assert.ok(r.d.publicaciones.some(x => x.id === String(ult._id) && x.descargas === 7), '22 · y la lista incluye la que tuvo actividad');
            assert.deepEqual(r.d.opciones, [7, 30, 90], '29 · el plan base ofrece hasta 90 días');
            assert.equal((await llamar('GET', `/business/ws/${ws}/analitica?dias=365`)).d.code, 'PLAN');
            await db.collection('business_suscripciones').insertOne({ _id: 'sub_grande', workspaceId: ws, planId: 'grande', estado: 'activa', origen: 'admin', inicio: new Date(), fin: null, pendientes: [], rev: 0 });
            await db.collection('business_planes').insertOne({ _id: 'grande', nombre: 'Grande', estado: 'activo', limites: { ...P.BASE.limites, analiticaDias: 365 }, funciones: P.BASE.funciones, rev: 0 });
            r = await llamar('GET', `/business/ws/${ws}/analitica?dias=365`);
            assert.deepEqual([r.s, r.d.dias, r.d.opciones], [200, 365, [7, 30, 90, 180, 365]], '29 · un plan de 365 días se puede consultar');
            r = await llamar('GET', '/business/invitaciones');
            assert.deepEqual([r.s, r.d.invitaciones, r.d.transferencias, r.d.siguiente], [200, [], [], { invitaciones: null, transferencias: null }]);
            ok('22/29 · (HTTP) analítica con totales completos y periodos según el plan; bandeja con cursores');
        } catch (e) { fallos.push(e); console.log('  ✗ ' + String(e.message).split('\n')[0]); if (process.env.VERBOSO) console.error(log.slice(-3000)); }
        finally { srv.kill(); await cli.close(); }
        if (fallos.length) throw new Error(`${fallos.length} caso(s) fallaron`);
        console.log('businessFaseC: pruebas OK');
    } finally { await mongoose.disconnect().catch(() => {}); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
