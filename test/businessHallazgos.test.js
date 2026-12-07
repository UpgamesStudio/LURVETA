/**
 * Lurveta Business — regresiones de los 12 hallazgos de la auditoría de la Fase C (commit auditado 3a95700).
 * Parte 1: módulos reales contra MongoDB en memoria (réplica), con fallos inyectados, reloj controlado y
 * operaciones simultáneas. Parte 2: servidor real (index.js) para rutas y contratos HTTP. Datos sintéticos.
 * Autónomo: `node test/businessHallazgos.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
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
const dias = n => new Date(Date.now() + n * 864e5);
const ok = m => console.log('  ✓ ' + m);
let seq = 0;
const cuenta = async nombre => (await Usuario.create({ usuario: `${nombre}${++seq}` })).toObject();
const espacio = async (u, nombre = 'Espacio') => B.asegurarWorkspace(u, nombre, '');
const ctxDe = (w, u) => E.contexto(w._id, u);
const usoReal = async wsId => [(await B.Workspace.findById(wsId).lean()).uso, await P.contarReal(wsId)];
/** Sustituye un método del modelo una sola vez (corte simulado) y lo restaura. */
function cortar(Modelo, metodo, cuando) {
    const orig = Modelo[metodo];
    Modelo[metodo] = function (...a) { if (cuando(...a)) { delete Modelo[metodo]; throw new Error('corte simulado'); } return orig.apply(this, a); };
    return () => { delete Modelo[metodo]; };
}
const conflicto = async (p, code = 'CONFLICTO') => { try { await p; } catch (e) { assert.equal(e.code, code, e.message); return e; } assert.fail('se esperaba ' + code); };

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('hallazgos'));
    for (const M of [B.Workspace, B.Proyecto, E.Miembro, E.Equipo, E.Actividad, P.Plan, P.Suscripcion, P.Movimiento]) await M.init();
    await P.asegurarBase();
    const admin = { por: 'Lurveta', admin: 'auditora' };
    try {
        // ═════ 01 · Planes en borrador, retirados y asignaciones ═════
        {
            const u = await cuenta('h01'), w = await espacio(u);
            await P.Plan.create({ _id: 'borr', nombre: 'Borrador', estado: 'borrador', limites: { ...P.BASE.limites, miembros: 25 }, funciones: P.BASE.funciones });
            await conflicto(P.asignar(w._id, 'borr', { ...admin, motivo: 'x', rev: null }), 'BORRADOR');
            assert.equal(await P.Suscripcion.countDocuments({ workspaceId: w._id }), 0, 'nada asignado por accidente');
            await P.asignar(w._id, 'borr', { ...admin, motivo: 'Prueba interna', prueba: true, rev: null });
            let c = await P.capacidades(w);
            assert.deepEqual([c.plan.id, c.limites.miembros, c.suscripcion.prueba], ['borr', 25, true], 'la asignación explícita concede exactamente el borrador');
            assert.equal((await P.registro(w._id)).prueba, true);
            assert.ok(!(await P.listarPlanes()).some(p => p.id === 'borr'), 'el borrador no se ofrece');
            // Plan del propietario que vuelve a borrador: el backend y el panel muestran el base (misma fuente)
            const u2 = await cuenta('h01b'), w2 = await espacio(u2);
            await P.Plan.create({ _id: 'libre', nombre: 'Libre', estado: 'activo', precio: { importe: null, periodo: 'mes' }, limites: { ...P.BASE.limites, equipos: 30 }, funciones: P.BASE.funciones });
            await P.suscribir(w2, 'libre', '@' + u2.usuario);
            assert.equal((await P.capacidades(w2)).plan.id, 'libre');
            await P.Plan.updateOne({ _id: 'libre' }, { $set: { estado: 'borrador' } });
            c = await P.capacidades(w2);
            assert.deepEqual([c.plan.id, c.suscripcion], ['base', null], 'un borrador no da beneficios a suscripciones del propietario');
            // Retirado: conserva a sus suscriptores hasta el fin; después, base
            await P.Plan.updateOne({ _id: 'libre' }, { $set: { estado: 'retirado' } });
            assert.equal((await P.vigente(w2._id)).plan._id, 'libre', 'retirado: sigue hasta fin');
            const fin = (await P.Suscripcion.findOne({ workspaceId: w2._id }).lean()).fin;
            assert.equal((await P.vigente(w2._id, new Date(fin.getTime() + 1000))).plan._id, 'base', 'retirado y vencido: base (no renueva)');
            ok('01 · borradores solo como prueba privada explícita; retirados y borradores no conceden beneficios por accidente; panel = backend');
        }

        // ═════ 02 · Historial de facturación consistente (bandeja de salida) ═════
        {
            const u = await cuenta('h02'), w = await espacio(u);
            await P.Plan.create({ _id: 'gratis', nombre: 'Gratis', estado: 'activo', precio: { importe: null, periodo: 'mes' }, limites: P.BASE.limites, funciones: P.BASE.funciones });
            // Corte entre el cambio confirmado y el volcado del movimiento
            const restaurar = cortar(P.Movimiento, 'updateOne', () => true);
            await P.suscribir(w, 'gratis', '@' + u.usuario);
            restaurar();
            let sub = await P.Suscripcion.findOne({ workspaceId: w._id }).lean();
            assert.deepEqual([sub.planId, sub.pendientes.length, await P.Movimiento.countDocuments({ workspaceId: w._id })], ['gratis', 1, 0], 'cambio confirmado con su movimiento pendiente');
            // Dos volcados simultáneos + reconciliación: exactamente un movimiento
            await Promise.all([P.volcar(sub), P.volcar(sub), P.volcarPendientes()]);
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: w._id }), 1);
            assert.equal((await P.Suscripcion.findById(sub._id).lean()).pendientes.length, 0);
            assert.equal(await P.volcarPendientes(), 0, 'idempotente');
            // Corte DESPUÉS de insertar y ANTES de retirar de la bandeja: el reintento no duplica
            await P.cancelar(w, '@' + u.usuario);
            sub = await P.Suscripcion.findOne({ workspaceId: w._id }).lean();
            const ev = (await P.Movimiento.find({ workspaceId: w._id }).lean()).find(x => x.tipo === 'cancelacion');
            assert.ok(ev && sub.pendientes.length === 0);
            await P.Suscripcion.updateOne({ _id: sub._id }, { $push: { pendientes: { _id: ev.evento, tipo: 'cancelacion', planId: 'gratis', por: '@' + u.usuario, fecha: ev.fecha } } });
            await P.volcarPendientes();
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: w._id, tipo: 'cancelacion' }), 1, 'sin duplicados tras reintento');
            // Una operación rechazada no deja movimiento
            const antes = await P.Movimiento.countDocuments({ workspaceId: w._id });
            await conflicto(P.reanudar({ ...w, _id: 'ws_' + '0'.repeat(24) }, 'x'), 'NO_ENCONTRADO');   // con cerco: el espacio no existe (Fase C, hallazgo 04)
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: w._id }), antes);
            // Autoría administrativa: el espacio ve «Lurveta», el panel admin ve quién
            await P.asignar(w._id, 'gratis', { ...admin, motivo: 'Soporte', rev: (await P.registro(w._id)).rev });
            const h = await P.historial(w._id), ha = await P.historial(w._id, null, { admin: true });
            assert.equal(h[0].por, 'Lurveta'); assert.ok(!('admin' in h[0]));
            assert.equal(ha[0].admin, 'auditora');
            ok('02 · movimiento guardado con el cambio (atómico), volcado idempotente, recuperable tras cortes, sin duplicados, con autoría admin');
        }

        // ═════ 03 · Asignar y revocar con control de versiones ═════
        {
            const u = await cuenta('h03'), w = await espacio(u);
            await P.Plan.create({ _id: 'socio', nombre: 'Socio', estado: 'activo', precio: { importe: null }, limites: P.BASE.limites, funciones: P.BASE.funciones });
            await conflicto(P.asignar(w._id, 'socio', { ...admin, motivo: 'x' }), 'REV');
            const r = await Promise.allSettled([1, 2, 3].map(i => P.asignar(w._id, 'socio', { ...admin, motivo: 'Alianza ' + i, rev: null })));
            assert.deepEqual(r.map(x => x.status).sort(), ['fulfilled', 'rejected', 'rejected'], 'tres admins a la vez: gana uno');
            assert.ok(r.filter(x => x.status === 'rejected').every(x => x.reason.code === 'CONFLICTO' && x.reason.actual.plan === 'socio'), 'el perdedor recibe el estado vigente');
            await P.volcarPendientes();
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: w._id, tipo: 'asignacion' }), 1, 'solo se registra lo realizado');
            const reg = await P.registro(w._id);
            await conflicto(P.revocar(w._id, { ...admin, motivo: 'x', rev: reg.rev - 1 }));
            // Revocar y reasignar a la vez con la misma versión vista: gana uno
            const rr = await Promise.allSettled([P.revocar(w._id, { ...admin, motivo: 'Fin', rev: reg.rev }), P.asignar(w._id, 'socio', { ...admin, motivo: 'Renovar', rev: reg.rev })]);
            assert.equal(rr.filter(x => x.status === 'fulfilled').length, 1);
            await P.volcarPendientes();
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: w._id, tipo: { $in: ['revocacion', 'asignacion'] } }), 2);
            // Vencimiento procesado mientras el admin edita: el admin recibe 409, no pisa el cambio
            const u2 = await cuenta('h03b'), w2 = await espacio(u2);
            await P.asignar(w2._id, 'socio', { ...admin, motivo: 'Temporal', hasta: dias(1).toISOString(), rev: null });
            const visto = (await P.registro(w2._id)).rev;
            await P.procesarVencimientos({ ahora: dias(2) });
            assert.equal((await P.registro(w2._id)).estado, 'vencida');
            await conflicto(P.revocar(w2._id, { ...admin, motivo: 'tarde', rev: visto }));
            ok('03 · asignar/revocar exigen versión; simultáneos → uno gana, 409 con el estado vigente; solo se registra lo realizado');
        }

        // ═════ 04 · Vigencia sin huecos y sin extender lo que no se renueva ═════
        {
            await P.Plan.create({ _id: 'free', nombre: 'Free', estado: 'activo', precio: { importe: null, periodo: 'mes' }, limites: { ...P.BASE.limites, equipos: 15 }, funciones: P.BASE.funciones });
            await P.Plan.collection.insertOne({ _id: 'pago', nombre: 'Pago', estado: 'activo', precio: { importe: 9, moneda: 'USD', periodo: 'mes' }, limites: { ...P.BASE.limites, equipos: 40 }, funciones: P.BASE.funciones, rev: 0 });
            const mk = async (planId, extra) => { const u = await cuenta('h04'), w = await espacio(u); await P.Suscripcion.create({ workspaceId: w._id, planId, origen: 'propietario', estado: 'activa', renovacionAuto: true, fin: dias(-40), ...extra }); return w; };
            const gratis = await mk('free'), pago = await mk('pago'), cancelada = await mk('free', { estado: 'cancelada', renovacionAuto: false });
            const u4 = await cuenta('h04a'), asign = await espacio(u4);
            await P.Suscripcion.create({ workspaceId: asign._id, planId: 'free', origen: 'admin', estado: 'activa', renovacionAuto: false, fin: dias(-1) });
            // Tarea periódica retrasada 40 días
            let v = await P.vigente(gratis._id);
            assert.equal(v.plan._id, 'free', 'gratis con renovación: sin interrupción aunque la tarea no haya corrido');
            assert.ok(v.sub.fin > new Date(), 'el panel muestra el próximo vencimiento real');
            assert.equal((await P.vigente(pago._id)).plan._id, 'base', 'de pago: nunca se extiende sin renovación confirmada');
            assert.equal((await P.vigente(cancelada._id)).plan._id, 'base', 'cancelada: vence en fin');
            assert.equal((await P.vigente(asign._id)).plan._id, 'base', 'asignación de Lurveta: vence en fin');
            // Límites de fecha
            const u5 = await cuenta('h04b'), lim = await espacio(u5), justo = new Date();
            await P.Suscripcion.create({ workspaceId: lim._id, planId: 'free', origen: 'admin', estado: 'activa', fin: justo });
            assert.equal((await P.vigente(lim._id, new Date(justo.getTime() - 1))).plan._id, 'free');
            assert.equal((await P.vigente(lim._id, justo)).plan._id, 'base', 'en el instante de fin ya no está vigente');
            // El proceso periódico: una renovación (varios periodos de una vez) y vencimientos
            await P.procesarVencimientos();
            const sg = await P.Suscripcion.findOne({ workspaceId: gratis._id }).lean();
            assert.ok(sg.fin > new Date() && sg.estado === 'activa');
            assert.equal(await P.Movimiento.countDocuments({ workspaceId: gratis._id, tipo: 'renovacion' }), 1);
            assert.equal((await P.Suscripcion.findOne({ workspaceId: pago._id }).lean()).estado, 'vencida');
            assert.equal(await P.procesarVencimientos(), 0, 'idempotente');
            ok('04 · gratuitos con renovación sin cortes por retrasos; pago, cancelados, asignados y retirados vencen exactamente en fin');
        }

        // ═════ 05 + 07 · Transferencia: contadores, cortes, concurrencia y publicaciones ═════
        {
            await P.Plan.create({ _id: 'tres', nombre: 'Tres', estado: 'activo', precio: { importe: null }, limites: { ...P.BASE.limites, miembros: 2 }, funciones: P.BASE.funciones });
            const prepara = async () => {
                const d = await cuenta('dueno'), x = await cuenta('dest'), y = await cuenta('otro'), w = await espacio(d, 'T');
                await P.asignar(w._id, 'tres', { ...admin, motivo: 'límite 2', rev: null });
                for (const [z, rol] of [[x, 'admin'], [y, 'lector']]) {
                    const mm = await E.invitar(await ctxDe(w, d), { usuario: z.usuario, rol });
                    await E.responderInvitacion(z, mm._id, true);
                }
                const fresco = await B.Workspace.findById(w._id).lean();
                await E.proponerTransferencia(await ctxDe(fresco, d), { a: (await E.Miembro.findOne({ workspaceId: w._id, usuarioId: x._id }).lean())._id, confirmar: 'T' });
                return { d, x, y, w };
            };
            // Camino normal con el espacio lleno (2 de 2): no consume plazas extra; roles correctos
            let { d, x, y, w } = await prepara();
            const pub = await Juego.create({ usuario: d.usuario, title: 'Juego personal' });
            await B.Proyecto.create({ workspaceId: w._id, nombre: 'Con juego', recursos: [pub._id] });
            await P.recalcularUso(w);
            await E.responderTransferencia(x, w._id, true);
            let ws = await B.Workspace.findById(w._id).lean();
            assert.equal(String(ws.duenoId), String(x._id), 'un único propietario efectivo');
            let [uso, real] = await usoReal(w._id);
            assert.deepEqual([uso.miembros, real.miembros], [2, 2], 'contador = membresías reales');
            assert.equal((await E.Miembro.findOne({ workspaceId: w._id, usuarioId: d._id }).lean()).rol, 'admin');
            assert.ok(!(await E.Miembro.exists({ workspaceId: w._id, usuarioId: x._id })), 'el nuevo dueño no duplica membresía');
            assert.equal((await ctxDe(ws, d)).puede('propiedad.transferir'), false, 'el anterior pierde los privilegios de propietario');
            assert.deepEqual((await B.Proyecto.findOne({ workspaceId: w._id, nombre: 'Con juego' }).lean()).recursos, [], 'las publicaciones personales no pasan al nuevo dueño');
            assert.equal((await Juego.findById(pub._id).lean()).usuario, d.usuario, 'la publicación sigue siendo de su autor');
            assert.equal((await P.capacidades(ws)).plan.id, 'tres', 'la suscripción sigue con el espacio');

            // Corte tras el cambio de dueño (paso 3): contador coherente y la reconciliación lo termina
            ({ d, x, y, w } = await prepara());
            const restaurar = cortar(E.Miembro, 'deleteOne', f => f && String(f.usuarioId) === String(x._id));
            await E.responderTransferencia(x, w._id, true);   // la propiedad cambió: no se presenta como fallo
            restaurar();
            assert.ok((await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a, 'queda la marca de recuperación');
            [uso, real] = await usoReal(w._id);
            assert.equal(uso.miembros, real.miembros, 'tras el corte el contador sigue igual al real');
            await E.reconciliar(Usuario);
            assert.ok(!(await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a, 'la reconciliación la termina');
            [uso, real] = await usoReal(w._id);
            assert.deepEqual([uso.miembros, real.miembros, String((await B.Workspace.findById(w._id).lean()).duenoId)], [2, 2, String(x._id)]);

            // Dos aceptaciones: la primera crea la membresía y la segunda gana el CAS de propietario.
            ({ d, x, y, w } = await prepara());
            const actualizar = B.Workspace.updateOne;
            let segunda;
            B.Workspace.updateOne = async function (f, op, ...rest) {
                if (op?.$set?.duenoId && !segunda) {
                    delete B.Workspace.updateOne;
                    segunda = E.responderTransferencia(x, w._id, true);
                    await segunda;
                }
                return actualizar.call(this, f, op, ...rest);
            };
            try { await conflicto(E.responderTransferencia(x, w._id, true)); }
            finally { delete B.Workspace.updateOne; }
            assert.equal(String((await B.Workspace.findById(w._id).lean()).duenoId), String(x._id));
            assert.equal((await E.Miembro.findOne({ workspaceId: w._id, usuarioId: d._id }).lean()).rol, 'admin');
            [uso, real] = await usoReal(w._id); assert.equal(uso.miembros, real.miembros);

            // Corte antes de limpiar publicaciones: la marca debe permitir que reconciliar complete el cambio.
            ({ d, x, y, w } = await prepara());
            const personal = await Juego.create({ usuario: d.usuario, title: 'Publicación privada del autor' });
            const proyecto = await B.Proyecto.create({ workspaceId: w._id, nombre: 'Pendiente', recursos: [personal._id] });
            const restaurarLimpieza = cortar(B.Proyecto, 'find', f => f?.workspaceId === w._id && f['recursos.0']);
            try { await E.responderTransferencia(x, w._id, true); }
            finally { restaurarLimpieza(); }
            assert.ok((await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a);
            await E.reconciliar(Usuario);
            assert.deepEqual((await B.Proyecto.findById(proyecto._id).lean()).recursos, []);
            assert.ok(!(await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a);
            assert.equal((await ctxDe(w, d)).rol, 'admin');

            // ── Revisión del PR #71: intercalaciones y fallos que su parche no cubría ──
            const unaVez = (Modelo, metodo, cuando, antes) => {   // ejecuta `antes` justo antes de la llamada indicada
                const orig = Modelo[metodo];
                Modelo[metodo] = async function (...a) { if (cuando(...a)) { delete Modelo[metodo]; await antes(); } return orig.apply(this, a); };
                return () => { delete Modelo[metodo]; };
            };
            const esCAS = (f, op) => !!op?.$set?.duenoId;
            const coherente = async (w, msg) => { const [u2, r2] = await usoReal(w._id); assert.equal(u2.miembros, r2.miembros, msg); };
            const membresiasDe = async (w, u) => E.Miembro.find({ workspaceId: w._id, usuarioId: u._id }).lean();

            // (a) Reconciliación con datos viejos que borra la membresía provisional entre el paso 1 y el cambio de dueño:
            //     el anterior dueño no puede quedar fuera (con el PR #71 quedaba sin acceso)
            ({ d, x, y, w } = await prepara());
            let rst = unaVez(B.Workspace, 'updateOne', esCAS, async () => {
                if ((await E.Miembro.deleteOne({ workspaceId: w._id, usuarioId: d._id })).deletedCount) await P.liberar(w._id, 'miembros');
            });
            try { await E.responderTransferencia(x, w._id, true); } finally { rst(); }
            assert.equal((await ctxDe(w, d)).rol, 'admin', '(a) el anterior dueño conserva el acceso como admin');
            await coherente(w, '(a) contador');

            // (b) Reconciliación vieja contra una membresía que una aceptación acaba de tocar: el rev la protege
            ({ d, x, y, w } = await prepara());
            await E.Miembro.create({ workspaceId: w._id, usuarioId: d._id, rol: 'admin', estado: 'activo' }); await P.sumar(w._id, 'miembros');   // sobrante de una aceptación perdida
            await B.Workspace.updateOne({ _id: w._id }, { $unset: { transferencia: 1 }, $inc: { rev: 1 } });   // cancelada: la sobrante ya no hace falta
            const leerWs = B.Workspace.find;
            let tocada = false;
            B.Workspace.find = function (...a) {   // la reconciliación ya leyó membresías y espacios (sin propuesta); entonces se propone y se acepta
                const q = leerWs.apply(this, a);
                if (!tocada && a[0]?._id?.$in) {
                    tocada = true; delete B.Workspace.find;
                    const ex = q.exec.bind(q);
                    q.exec = async (...z) => {
                        const r = await ex(...z);
                        const fr = await B.Workspace.findById(w._id).lean();
                        await E.proponerTransferencia(await ctxDe(fr, d), { a: (await E.Miembro.findOne({ workspaceId: w._id, usuarioId: x._id }).lean())._id, confirmar: 'T' });
                        await E.Miembro.updateOne({ workspaceId: w._id, usuarioId: d._id }, { $inc: { rev: 1 } });   // paso 1 de la aceptación
                        return r;
                    };
                }
                return q;
            };
            try { await E.reconciliar(Usuario); } finally { delete B.Workspace.find; }
            assert.ok(tocada, '(b) la intercalación ocurrió');
            assert.equal((await membresiasDe(w, d)).length, 1, '(b) la membresía tocada después de la lectura no se borra');
            await E.responderTransferencia(x, w._id, true);
            assert.equal((await ctxDe(w, d)).rol, 'admin'); await coherente(w, '(b) contador');

            // (c) Limpieza que falla de forma persistente: se puede consultar; escrituras, salir, quitar y otra transferencia → 409; al volver la BD se recupera sola
            ({ d, x, y, w } = await prepara());
            const pubC = await Juego.create({ usuario: d.usuario, title: 'Personal C' });
            const prC = await B.Proyecto.create({ workspaceId: w._id, nombre: 'C', recursos: [pubC._id] });
            const findP = B.Proyecto.find; let caida = true;
            B.Proyecto.find = function (f, ...a) { if (caida && f?.workspaceId === w._id && f['recursos.0']) throw Object.assign(new Error('BD no disponible'), { name: 'MongoNetworkError' }); return findP.call(this, f, ...a); };
            try {
                await E.responderTransferencia(x, w._id, true);
                E._reintentosLectura.clear();
                const externo = await cuenta('externo');
                await conflicto(E.contexto(w._id, externo), 'NO_ENCONTRADO');
                assert.equal(E._reintentosLectura.has(w._id), false, 'una cuenta ajena no dispara recuperación');
                const cx = await ctxDe(w, x);
                assert.deepEqual([cx.rol, cx.finalizando], ['propietario', true], '(c) lectura permitida mientras termina');
                assert.ok((await E.listarMiembros(cx)).length >= 2);
                await conflicto(B.marcarEliminacion(cx.w, { propietario: true }), 'ESTADO');
                await conflicto(B.marcarEliminacion(w, { propietario: true }), 'ESTADO'); // contexto del dueño anterior
                assert.equal((await B.Workspace.findById(w._id).lean()).estado, 'activo');
                await conflicto(E.crearEquipo(cx, { nombre: 'Nuevo' }), 'TRANSFERENCIA_EN_CURSO');
                const cd = await ctxDe(w, d);
                await conflicto(E.salir(cd), 'TRANSFERENCIA_EN_CURSO');
                await conflicto(E.quitar(cx, cd.miembro._id), 'TRANSFERENCIA_EN_CURSO');
                await conflicto(E.proponerTransferencia(cx, { a: cd.miembro._id, confirmar: 'T' }), 'TRANSFERENCIA_EN_CURSO');
                assert.ok(await E.reconciliar(Usuario) >= 0, '(c) un espacio que falla no rompe la reconciliación');
                assert.ok((await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a);
                assert.equal((await ctxDe(w, x)).finalizando, true, '(c) reintento limitado: no se repite antes de 15 s');
            } finally { B.Proyecto.find = findP; delete B.Proyecto.find; caida = false; }
            E._reintentosLectura.clear();
            assert.equal((await ctxDe(w, x)).finalizando, false, '(c) la siguiente consulta termina la limpieza');
            assert.deepEqual((await B.Proyecto.findById(prC._id).lean()).recursos, []);
            assert.equal((await Juego.findById(pubC._id).lean()).usuario, d.usuario, '(c) la publicación sigue siendo de su autor');
            assert.equal((await ctxDe(w, d)).rol, 'admin'); await coherente(w, '(c) contador');

            // (d) Respuesta perdida: el cambio se aplica y la petición falla; el reintento no duplica nada y la consulta lo termina
            ({ d, x, y, w } = await prepara());
            const updW = B.Workspace.updateOne;
            B.Workspace.updateOne = async function (f, op, ...a) { const r = await updW.call(this, f, op, ...a); if (esCAS(f, op)) { delete B.Workspace.updateOne; throw Object.assign(new Error('conexión cerrada'), { name: 'MongoNetworkError' }); } return r; };
            try { await assert.rejects(E.responderTransferencia(x, w._id, true), /conexión cerrada/); } finally { delete B.Workspace.updateOne; }
            // Fase C: el cambio de dueño va en una transacción (hallazgo 21), así que el corte la deshizo; el reintento la completa
            assert.equal(String((await B.Workspace.findById(w._id).lean()).duenoId), String(d._id), '(d) el corte dentro de la transacción no deja nada a medias');
            await E.responderTransferencia(x, w._id, true);
            await conflicto(E.responderTransferencia(x, w._id, true), 'NO_ENCONTRADO');
            E._reintentosLectura.clear();
            const cxd = await ctxDe(w, x);
            assert.deepEqual([cxd.rol, cxd.finalizando], ['propietario', false]);
            assert.deepEqual([(await membresiasDe(w, d)).length, (await membresiasDe(w, x)).length], [1, 0], '(d) una membresía de admin del anterior, ninguna del nuevo');
            await coherente(w, '(d) contador');

            // (e) BD caída en el cambio de dueño: nada cambia; la provisional se limpia cuando ya no hay propuesta
            ({ d, x, y, w } = await prepara());
            rst = cortar(B.Workspace, 'updateOne', esCAS);
            try { await assert.rejects(E.responderTransferencia(x, w._id, true), /corte simulado/); } finally { rst(); }
            assert.equal(String((await B.Workspace.findById(w._id).lean()).duenoId), String(d._id));
            await E.reconciliar(Usuario);
            assert.equal((await membresiasDe(w, d)).length, 1, '(e) con la propuesta vigente la provisional se conserva');
            await E.cancelarTransferencia(await ctxDe(await B.Workspace.findById(w._id).lean(), d));
            await E.reconciliar(Usuario);
            assert.equal((await membresiasDe(w, d)).length, 0, '(e) cancelada: se borra');
            assert.equal((await ctxDe(w, d)).rol, 'propietario'); await coherente(w, '(e) contador');

            // (f) Dos reconciliaciones y una consulta a la vez sobre una limpieza pendiente
            ({ d, x, y, w } = await prepara());
            const pubF = await Juego.create({ usuario: d.usuario, title: 'Personal F' });
            await B.Proyecto.create({ workspaceId: w._id, nombre: 'F', recursos: [pubF._id] });
            rst = cortar(E.Miembro, 'deleteOne', f => f && String(f.usuarioId) === String(x._id));
            try { await E.responderTransferencia(x, w._id, true); } finally { rst(); }
            E._reintentosLectura.clear();
            await Promise.all([E.reconciliar(Usuario), E.reconciliar(Usuario), ctxDe(w, x), E.finalizarLimpiezaTransferencia(w._id)]);
            assert.ok(!(await B.Workspace.findById(w._id).lean()).transferenciaLimpieza?.a);
            assert.deepEqual([(await membresiasDe(w, d)).length, (await membresiasDe(w, x)).length], [1, 0], '(f) sin duplicados ni pérdidas');
            await coherente(w, '(f) contador');

            // (g) Rechazo antiguo: no anula una propuesta nueva
            ({ d, x, y, w } = await prepara());
            rst = unaVez(B.Workspace, 'updateOne', (f, op) => !!op?.$unset?.transferencia && f['transferencia.a'], async () => {
                const fr = await B.Workspace.findById(w._id).lean();
                await E.cancelarTransferencia(await ctxDe(fr, d));
                await E.proponerTransferencia(await ctxDe(await B.Workspace.findById(w._id).lean(), d), { a: (await E.Miembro.findOne({ workspaceId: w._id, usuarioId: x._id }).lean())._id, confirmar: 'T' });
            });
            try { await conflicto(E.responderTransferencia(x, w._id, false), 'NO_ENCONTRADO'); } finally { rst(); }
            assert.ok((await B.Workspace.findById(w._id).lean()).transferencia?.a, '(g) la propuesta posterior sigue pendiente');

            // (h) Cuenta del anterior dueño eliminada antes de terminar: no se recrea su membresía
            ({ d, x, y, w } = await prepara());
            rst = cortar(E.Miembro, 'deleteOne', f => f && String(f.usuarioId) === String(x._id));
            try { await E.responderTransferencia(x, w._id, true); } finally { rst(); }
            await Usuario.deleteOne({ _id: d._id }); await E.alEliminarCuentas([d._id]);
            await E.reconciliar(Usuario);
            assert.equal((await membresiasDe(w, d)).length, 0, '(h) sin membresía para una cuenta eliminada');
            await coherente(w, '(h) contador');

            // (i) Vista: el dueño aparece una sola vez aunque quede una membresía sobrante (miembros y selector)
            ({ d, x, y, w } = await prepara());
            await E.Miembro.updateOne({ workspaceId: w._id, usuarioId: d._id }, { $setOnInsert: { _id: 'mbr_' + crypto.randomBytes(12).toString('hex'), rol: 'admin', estado: 'activo' } }, { upsert: true });
            const lista = await E.listarMiembros(await ctxDe(w, d));
            assert.equal(lista.filter(z => z.usuario === d.usuario).length, 1, '(i) el propietario una sola vez');
            assert.equal((await E.espaciosDe(d)).espacios.filter(z => z.id === w._id).length, 1, '(i) el selector no duplica el espacio propio');
            ok('07 (rev. PR #71) · doble aceptación, reconciliación vieja, BD caída, respuesta perdida, rechazo antiguo y dos reconciliadores: un dueño, el anterior admin, contadores reales');

            // Aceptar y quitar al destinatario a la vez: nunca queda un dueño fuera del espacio ni dos dueños
            for (let i = 0; i < 4; i++) {
                ({ d, x, y, w } = await prepara());
                const mx = await E.Miembro.findOne({ workspaceId: w._id, usuarioId: x._id }).lean();
                const fresco = await B.Workspace.findById(w._id).lean();
                await Promise.allSettled([E.responderTransferencia(x, w._id, true), E.quitar(await ctxDe(fresco, d), mx._id)]);
                ws = await B.Workspace.findById(w._id).lean();
                const dueno = String(ws.duenoId);
                assert.ok([String(d._id), String(x._id)].includes(dueno));
                await E.reconciliar(Usuario);
                [uso, real] = await usoReal(w._id);
                assert.equal(uso.miembros, real.miembros, 'contadores coherentes tras la carrera ' + i);
                assert.ok(!(await E.Miembro.exists({ workspaceId: w._id, usuarioId: ws.duenoId })), 'el dueño no es a la vez miembro');
            }
            // Aceptar y suspender a la vez: gana uno; un espacio suspendido no cambia de dueño
            ({ d, x, y, w } = await prepara());
            await Promise.allSettled([E.responderTransferencia(x, w._id, true), B.moderar(w._id, 'suspender', { motivo: 'prueba', por: 'auditora' })]);
            ws = await B.Workspace.findById(w._id).lean();
            assert.ok(ws.estado === 'suspendido' || String(ws.duenoId) === String(x._id));
            [uso, real] = await usoReal(w._id); assert.equal(uso.miembros, real.miembros);
            // Vencida, cancelada o con el destinatario eliminado: no se completa
            ({ d, x, y, w } = await prepara());
            await B.Workspace.updateOne({ _id: w._id }, { $set: { 'transferencia.expira': dias(-1) } });
            await conflicto(E.responderTransferencia(x, w._id, true), 'NO_ENCONTRADO');
            ({ d, x, y, w } = await prepara());
            await E.alEliminarCuentas([x._id]);
            assert.ok(!(await B.Workspace.findById(w._id).lean()).transferencia?.a, 'cuenta eliminada: la transferencia se anula');
            ok('05 · transferir no consume plazas extra; contador = membresías reales en cada paso, corte y reconciliación');
            ok('07 · un solo dueño efectivo; carreras con quitar/suspender/vencer/eliminar resueltas; privilegios revocados; publicaciones no transferidas');
        }

        // ═════ 06 · Reconciliación bidireccional de contadores ═════
        {
            const u = await cuenta('h06'), w = await espacio(u);
            await B.Proyecto.insertMany([1, 2, 3].map(i => ({ workspaceId: w._id, nombre: 'p' + i })));   // altas sin contador (datos antiguos o error)
            await B.Workspace.updateOne({ _id: w._id }, { $set: { 'uso.proyectos': 1, usoAt: new Date() } });
            assert.equal(await P.recalcularUso(w), true);
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, 3, 'contador bajo: se sube al momento (nunca permite exceder)');
            // Reserva en curso: contador alto y reciente → no se toca
            await B.Workspace.updateOne({ _id: w._id }, { $set: { 'uso.proyectos': 5, usoAt: new Date() } });
            assert.equal(await P.recalcularUso(w), false);
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, 5, 'no confunde una reserva activa con un error');
            // Reserva interrumpida hace más de 5 min → se baja
            await B.Workspace.updateOne({ _id: w._id }, { $set: { usoAt: new Date(Date.now() - 6 * 60e3) } });
            assert.equal(await P.recalcularUso(w), true);
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, 3);
            assert.equal(await P.recalcularUso(w), false, 'idempotente');
            // Alta simultánea con la reconciliación: el contador nunca queda por debajo del real
            await B.Workspace.updateOne({ _id: w._id }, { $set: { usoAt: new Date(Date.now() - 6 * 60e3) } });
            const ctx = await ctxDe(await B.Workspace.findById(w._id).lean(), u);
            await Promise.all([E.crearProyecto(ctx, Juego, { nombre: 'nuevo' }), P.recalcularUso(w), P.recalcularUso(w)]);
            const [uso, real] = await usoReal(w._id);
            assert.ok(uso.proyectos >= real.proyectos, 'nunca por debajo del real');
            await B.Workspace.updateOne({ _id: w._id }, { $set: { usoAt: new Date(Date.now() - 6 * 60e3) } });
            await P.recalcularUso(w);
            const [u2, r2] = await usoReal(w._id);
            assert.equal(u2.proyectos, r2.proyectos, 'tras la pasada siguiente, igual al real');
            // Corte tras reservar pero antes de insertar: el contador se revierte junto a la transacción.
            const antesCorte = await B.Workspace.findById(w._id).lean();
            const crearOriginal = B.Proyecto.create;
            B.Proyecto.create = async function () { throw new Error('corte antes de alta'); };
            try { await assert.rejects(E.crearProyecto(await ctxDe(antesCorte, u), Juego, { nombre: 'abortado' }), /corte antes de alta/); }
            finally { delete B.Proyecto.create; }
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, antesCorte.uso.proyectos);
            assert.equal(await B.Proyecto.countDocuments({ workspaceId: w._id, nombre: 'abortado' }), 0);
            // Un ciclo reserva/liberación deja el mismo valor numérico, pero cambia la generación.
            await B.Workspace.updateOne({ _id: w._id }, { $set: { 'uso.proyectos': r2.proyectos + 1, usoAt: new Date(Date.now() - 6 * 60e3) } });
            const previo = B.Proyecto.countDocuments;
            let intercalado = false;
            B.Proyecto.countDocuments = function (f, ...args) {
                const q = previo.call(this, f, ...args);
                if (f?.workspaceId === w._id && !intercalado) {
                    intercalado = true;
                    const exec = q.exec.bind(q);
                    q.exec = async (...z) => {
                        const n = await exec(...z);
                        await P.sumar(w._id, 'proyectos'); await P.liberar(w._id, 'proyectos');
                        return n;
                    };
                }
                return q;
            };
            try { assert.equal(await P.recalcularUso(w), false, 'la generación invalida el conteo anterior'); }
            finally { delete B.Proyecto.countDocuments; }
            assert.ok(intercalado);
            assert.equal((await B.Workspace.findById(w._id).lean()).uso.proyectos, r2.proyectos + 1);
            ok('06 · reconciliación sube y baja con comparación exacta; respeta reservas en curso; idempotente');
        }

        // ═════ 08 · Proyectos paginados en el servidor ═════
        {
            const u = await cuenta('h08'), w = await espacio(u);
            const dev = await cuenta('dev');
            await B.Proyecto.insertMany(Array.from({ length: 230 }, (_, i) => ({ workspaceId: w._id, nombre: 'Proyecto ' + String(i).padStart(3, '0'), estado: i % 10 === 9 ? 'archivado' : 'activo', creadoPor: i < 5 ? dev._id : u._id })));
            const ctx = await ctxDe(w, u);
            let r = await E.listarProyectos(ctx, {});
            assert.deepEqual([r.proyectos.length, r.total, r.paginas, r.limite], [100, 230, 3, 100], 'sin parámetros: primera página de 100 (compatible)');
            const ids = new Set();
            for (let p = 1; p <= 3; p++) for (const x of (await E.listarProyectos(ctx, { orden: 'nombre', pagina: p })).proyectos) ids.add(x._id);
            assert.equal(ids.size, 230, 'recorriendo páginas se ven todos, sin duplicados ni omisiones');
            r = await E.listarProyectos(ctx, { estado: 'archivado', limite: 500 });
            assert.deepEqual([r.total, r.limite], [23, 100], 'filtro por estado y tope de 100 por página');
            r = await E.listarProyectos(ctx, { q: 'proyecto 01', orden: 'nombre', limite: 5 });
            assert.deepEqual([r.total, r.proyectos[0].nombre, r.paginas], [10, 'Proyecto 010', 2], 'búsqueda');
            r = await E.listarProyectos(ctx, { q: '.*(', limite: 5 });
            assert.equal(r.total, 0, 'la búsqueda no interpreta expresiones regulares');
            r = await E.listarProyectos(ctx, { pagina: 99 });
            assert.equal(r.pagina, 3, 'página fuera de rango → la última');
            // Alcance por rol: el desarrollador cuenta solo lo suyo
            const mm = await E.invitar(ctx, { usuario: dev.usuario, rol: 'desarrollador' });
            await E.responderInvitacion(dev, mm._id, true);
            r = await E.listarProyectos(await ctxDe(w, dev), {});
            assert.deepEqual([r.total, r.proyectos.length], [5, 5]);
            const otro = await cuenta('h08x'), wo = await espacio(otro);
            assert.equal((await E.listarProyectos(await ctxDe(wo, otro), {})).total, 0, 'aislamiento entre espacios');
            // La consulta de listarProyectos usa índice (la intercalación debe coincidir; sin ello: COLLSCAN)
            await B.Proyecto.init();
            for (const orden of [{ updatedAt: -1, _id: -1 }, { nombre: 1, _id: 1 }]) {
                const e = await B.Proyecto.find({ workspaceId: w._id, estado: 'activo' }).sort(orden).collation({ locale: 'es', strength: 1 }).skip(100).limit(20).explain('executionStats');
                const etapas = []; for (let s = e.queryPlanner.winningPlan; s; s = s.inputStage) etapas.push(s.stage);
                assert.ok(etapas.includes('IXSCAN') && !etapas.includes('SORT'), 'índice sin ordenar en memoria: ' + etapas.join('←'));
                assert.equal(e.executionStats.totalDocsExamined, 20, 'solo lee los documentos de la página');
            }
            ok('08 · paginación real con total, búsqueda, filtro, orden estable y tope; respeta alcance y aislamiento; usa índice');
        }

        // ═════ 09 · Eliminación con retención de evidencia financiera ═════
        {
            const u = await cuenta('h09'), w = await espacio(u);
            await P.Movimiento.insertMany([
                { workspaceId: w._id, tipo: 'alta', planId: 'x', importe: 0, por: '@' + u.usuario },
                { workspaceId: w._id, tipo: 'renovacion', planId: 'x', importe: 12.5, moneda: 'USD', por: '@' + u.usuario, detalle: 'nota libre', admin: 'auditora' },
            ]);
            await E.Actividad.create({ workspaceId: w._id, accion: 'espacio.editar' });
            // Corte a mitad de la eliminación y reintento
            const restaurar = cortar(E.Miembro, 'deleteMany', () => true);
            await assert.rejects(B.eliminarWorkspace(w), /corte simulado/);
            restaurar();
            await B.reconciliar(Usuario);
            await B.reconciliar(Usuario);
            assert.ok(!(await B.Workspace.exists({ _id: w._id })));
            const quedan = await P.Movimiento.find({ workspaceId: w._id }).lean();
            assert.equal(quedan.length, 1, 'solo se conserva el movimiento con importe');
            assert.deepEqual([quedan[0].retenido, quedan[0].importe, quedan[0].por, quedan[0].detalle, quedan[0].purgarEn], [true, 12.5, '', '', null], 'seudonimizado; plazo pendiente de decisión');
            assert.equal(await E.Actividad.countDocuments({ workspaceId: w._id }), 0, 'la actividad operativa se elimina');
            const nuevo = await espacio(u);
            assert.equal((await P.historial(nuevo._id)).length, 0, 'el dueño no ve el historial retenido');
            assert.ok((await P.retenidos()).some(x => x.espacio === w._id && x.importe === 12.5));
            // Con plazo configurado, el TTL lo purgará en esa fecha
            process.env.BUSINESS_RETENCION_FACTURACION_DIAS = '30';
            const u2 = await cuenta('h09b'), w2 = await espacio(u2);
            await P.Movimiento.create({ workspaceId: w2._id, tipo: 'alta', planId: 'x', importe: 3 });
            await B.eliminarWorkspace(w2);
            const ret = await P.Movimiento.findOne({ workspaceId: w2._id }).lean();
            assert.ok(Math.abs(ret.purgarEn - dias(30)) < 60e3);
            // Cobros: la bandera sola no basta sin plazo de retención
            assert.equal(P.cobrosHabilitados({ BUSINESS_BILLING_ENABLED: '1' }), false);
            assert.equal(P.cobrosHabilitados({ BUSINESS_BILLING_ENABLED: '1', BUSINESS_RETENCION_FACTURACION_DIAS: '30' }), true);
            assert.equal(P.cobrosHabilitados({ BUSINESS_RETENCION_FACTURACION_DIAS: '30' }), false);
            delete process.env.BUSINESS_RETENCION_FACTURACION_DIAS;
            ok('09 · eliminar conserva y seudonimiza la evidencia con importe; reintento idempotente; sin acceso del usuario; cobros exigen plazo');
        }

        // ═════ 10 · Límite diario de invitaciones atómico ═════
        {
            const u = await cuenta('h10'), w = await espacio(u);
            const r = await Promise.allSettled(Array.from({ length: 45 }, () => E.tomarCupoInvitacion(w._id)));
            assert.equal(r.filter(x => x.status === 'fulfilled').length, E.MAX_INVITACIONES_DIA, '45 simultáneas → exactamente el máximo');
            assert.ok(r.filter(x => x.status === 'rejected').every(x => x.reason.code === 'DEMASIADAS'));
            assert.equal(await E.tomarCupoInvitacion(w._id, dias(1)), dias(1).toISOString().slice(0, 10), 'al cambiar el día UTC vuelve a contar');
            assert.equal((await B.Workspace.findById(w._id).lean()).invitacionesDia.n, 1);
            // Una invitación que falla no consume cupo
            const u2 = await cuenta('h10b'), w2 = await espacio(u2), t = await cuenta('h10t');
            await B.Workspace.updateOne({ _id: w2._id }, { $set: { 'uso.miembros': 10 } });   // sin plazas
            await conflicto(E.invitar(await ctxDe(await B.Workspace.findById(w2._id).lean(), u2), { usuario: t.usuario, rol: 'lector' }), 'LIMITE');
            assert.equal((await B.Workspace.findById(w2._id).lean()).invitacionesDia.n, 0, 'cupo devuelto');
            ok('10 · cupo diario persistente y atómico (45 simultáneas → 30), cambio de día UTC, se devuelve si la invitación falla');
        }

        // ═════ 11 · deshacer lo creado/reactivado si el cambio de experiencia se rechaza ═════
        {
            const u = await cuenta('h11'), info = {};
            const w = await B.asegurarWorkspace(u, 'Nuevo', '', info);
            assert.equal(info.creado, w._id);
            await B.deshacerAsegurar(info);
            assert.ok(!(await B.Workspace.exists({ _id: w._id })), 'creado por una petición rechazada: se deshace');
            const w2 = await B.asegurarWorkspace(u, 'Otro', '');
            await B.Workspace.updateOne({ _id: w2._id }, { $set: { estado: 'desactivado' } });
            const info2 = {};
            await B.asegurarWorkspace(u, '', '', info2);
            assert.ok(info2.reactivado);
            await B.deshacerAsegurar(info2);
            assert.equal((await B.Workspace.findById(w2._id).lean()).estado, 'desactivado', 'reactivado por una petición rechazada: vuelve a pausa');
            const info3 = {};
            await B.asegurarWorkspace(u, '', '', info3);
            await B.Workspace.updateOne({ _id: w2._id }, { $inc: { rev: 1 } });   // alguien lo tocó después
            await B.deshacerAsegurar(info3);
            assert.equal((await B.Workspace.findById(w2._id).lean()).estado, 'activo', 'no deshace cambios posteriores de otros');
            ok('11 · (módulo) lo creado o reactivado por una petición rechazada se deshace solo si nadie lo tocó');
        }
    } finally {
        await mongoose.disconnect();
    }

    // ═════ Parte 2: servidor real ═════
    const PIN = 'llave-hallazgos-business';
    const arrancar = async extraEnv => {
        const PORT = await require('./puerto').puertoLibre();
        const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: m.getUri('hallazgos_http'), JWT_SECRET: 'h'.repeat(40),
            PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', BUSINESS_BILLING_ENABLED: '', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '', ...extraEnv } });
        let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
        const A = `http://127.0.0.1:${PORT}`;
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        return { srv, A, log: () => log };
    };
    const { MongoClient } = require('mongodb');
    const cli = await MongoClient.connect(m.getUri());
    let s1, s2;
    try {
        s1 = await arrancar({});
        const db = cli.db('hallazgos_http'), U = db.collection('usuarios'), W = db.collection('business_workspaces');
        const pass = await bcrypt.hash('clave-de-prueba', 4);
        await U.insertMany(['eva', 'leo'].map(u => ({ usuario: u, email: `${u}@ejemplo.test`, password: pass, emailVerificado: true, sesionVer: 0, saldo: 0 })));
        const entrar = async (A, u) => (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
        const T = { eva: await entrar(s1.A, 'eva'), leo: await entrar(s1.A, 'leo') };
        const llamar = async (A, u, metodo, ruta, body) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + T[u] }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };

        // 11 · versión: nunca baja; una versión vieja no crea ni reactiva el espacio
        let r = await llamar(s1.A, 'eva', 'PATCH', '/business/me/experience', { modo: 'business', nombre: 'Eva', rev: 0 });
        assert.deepEqual([r.s, r.d.rev], [200, 1]);
        r = await llamar(s1.A, 'eva', 'POST', '/business/me/workspace/desactivar', { rev: 1 });
        assert.deepEqual([r.s, r.d.modo, r.d.rev], [200, 'personal', 2]);
        r = await llamar(s1.A, 'eva', 'PATCH', '/business/me/experience', { modo: 'business', rev: 1 });
        assert.deepEqual([r.s, r.d.code], [409, 'CONFLICTO_MODO']);
        assert.equal((await W.findOne({})).estado, 'desactivado', 'la petición rechazada no reactivó el espacio');
        r = await llamar(s1.A, 'leo', 'PATCH', '/business/me/experience', { modo: 'business', rev: 5 });
        assert.equal(r.s, 409); assert.equal(await W.countDocuments({}), 1, 'ni lo creó');
        await U.updateOne({ usuario: 'eva' }, { $set: { 'experiencia.rev': 7 } });
        const sin = await Promise.all([1, 2, 3, 4, 5].map(i => llamar(s1.A, 'eva', 'PATCH', '/business/me/experience', { modo: i % 2 ? 'personal' : 'business' })));
        assert.ok(sin.every(x => x.s === 200));
        assert.equal((await U.findOne({ usuario: 'eva' })).experiencia.rev, 12, 'sin rev: cada cambio sube la versión una vez, nunca la baja');
        // 08 · contrato HTTP de proyectos
        const ws = (await llamar(s1.A, 'leo', 'PATCH', '/business/me/experience', { modo: 'business', nombre: 'Leo', rev: 0 })).d.workspace.id;
        await db.collection('business_proyectos').insertMany(Array.from({ length: 120 }, (_, i) => ({ _id: 'prj_' + crypto.randomBytes(12).toString('hex'), workspaceId: ws, nombre: 'P' + i, estado: 'activo', recursos: [], rev: 0, createdAt: new Date(), updatedAt: new Date() })));
        r = await llamar(s1.A, 'leo', 'GET', `/business/ws/${ws}/proyectos?pagina=2&limite=50&orden=nombre`);
        assert.deepEqual([r.s, r.d.proyectos.length, r.d.total, r.d.pagina, r.d.paginas], [200, 50, 120, 2, 3]);
        r = await llamar(s1.A, 'leo', 'GET', '/business/me/proyectos');
        assert.deepEqual([r.d.proyectos.length, r.d.total], [100, 120], 'atajo antiguo: misma paginación');
        // 03 · contrato HTTP del admin: rev obligatorio y 409 con estado vigente
        const tAdm = (await (await fetch(s1.A + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) })).json()).adminToken;
        const ADM = async (metodo, ruta, body) => { const x = await fetch(s1.A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'x-admin-token': tAdm }, body: body && JSON.stringify(body) }); return { s: x.status, d: await x.json() }; };
        await ADM('POST', '/admin/business/planes', { id: 'aliado', nombre: 'Aliado', estado: 'activo' });
        r = await ADM('POST', `/admin/business/espacios/${ws}/plan`, { planId: 'aliado', motivo: 'Alianza' });
        assert.deepEqual([r.s, r.d.code], [400, 'REV']);
        r = await ADM('POST', `/admin/business/espacios/${ws}/plan`, { planId: 'aliado', motivo: 'Alianza', rev: null });
        assert.equal(r.s, 200); const revSub = r.d.espacio.suscripcion.rev;
        r = await ADM('DELETE', `/admin/business/espacios/${ws}/plan`, { motivo: 'Fin', rev: revSub + 3 });
        assert.deepEqual([r.s, r.d.code, r.d.actual.plan], [409, 'CONFLICTO', 'aliado']);
        r = await ADM('POST', '/admin/business/facturacion-retenida', {});
        assert.deepEqual([r.s, r.d.plazoDias], [200, null]);
        assert.equal((await ADM('GET', '/admin/business/estado')).d.experienciaSinRev, 5);
        ok('11 · (HTTP) versión atómica: nunca baja; una versión vieja no crea ni reactiva el espacio; clientes sin rev contados');
        ok('08/03/09 · (HTTP) proyectos paginados también en el atajo antiguo; admin exige rev y devuelve el vigente; retenidos solo por POST auditado');

        // 11 · retirada de la compatibilidad: con la bandera, sin rev → 428 con el estado vigente (sin cerrar sesión)
        s2 = await arrancar({ BUSINESS_EXPERIENCIA_REV_OBLIGATORIA: '1' });
        T.eva = await entrar(s2.A, 'eva');
        r = await llamar(s2.A, 'eva', 'PATCH', '/business/me/experience', { modo: 'business' });
        assert.deepEqual([r.s, r.d.code, typeof r.d.actual.rev], [428, 'REV_REQUERIDA', 'number']);
        r = await llamar(s2.A, 'eva', 'PATCH', '/business/me/experience', { modo: 'business', rev: r.d.actual.rev });
        assert.equal(r.s, 200, 'el cliente relee y reintenta sin perder la sesión');
        ok('11 · bandera BUSINESS_EXPERIENCIA_REV_OBLIGATORIA: 428 con el estado vigente y reintento correcto');
        console.log('businessHallazgos: pruebas OK');
    } catch (e) {
        console.error(s1 ? s1.log().slice(-3000) : '');
        throw e;
    } finally {
        s1?.srv.kill(); s2?.srv.kill(); await cli.close(); await m.stop();
    }
})().catch(e => { console.error(e); process.exit(1); });
