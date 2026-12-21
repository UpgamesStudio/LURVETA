/**
 * Lurveta Business — rutas HTTP. El dominio está en modulos/business*.js. Contrato: docs/business/openapi.yaml.
 *
 * Cuenta:
 *   GET    /business/me                                { modo, rev, workspace, espacios[], invitaciones }
 *   PATCH  /business/me/experience                     { modo, rev?, nombre?, actividad? }
 *   GET    /business/invitaciones                      invitaciones y transferencias recibidas
 *   POST   /business/invitaciones/:mbr/(aceptar|rechazar)
 *   POST   /business/transferencias/:ws/(aceptar|rechazar)
 * Espacio propio (atajos del propietario, compatibles con la Fase B):
 *   PATCH /business/me/workspace · POST /business/me/workspace/desactivar · DELETE /business/me/workspace
 *   GET /business/me/resumen · GET|POST /business/me/proyectos · PATCH /business/me/proyectos/:proyecto
 * Cualquier espacio con acceso (permisos por rol, modulos/businessEquipos.js):
 *   GET|PATCH /business/ws/:ws · GET resumen · GET analitica · GET publicaciones
 *   GET|POST proyectos · PATCH proyectos/:proyecto
 *   GET|POST miembros · PATCH|DELETE miembros/:mbr · POST salir
 *   GET|POST equipos · PATCH|DELETE equipos/:eq
 *   POST|DELETE transferencia · GET actividad
 *   GET plan · POST plan/(suscribir|cancelar|reanudar) · GET facturacion
 *   Archivos alojados en R2 (modulos/archivos.js; contrato en docs/almacenamiento-r2.md):
 *   GET archivos · POST archivos · GET archivos/:arc · POST archivos/:arc/(partes|completar|cancelar)
 *   PATCH archivos/:arc · DELETE archivos/:arc
 *
 * Experiencia ≠ capacidades ≠ suscripción ≠ rol admin. La experiencia no autoriza nada; los permisos y límites
 * se resuelven aquí en cada petición. Nada toca saldo, Lurs, Premium, Academy ni publicaciones. Los planes de pago
 * se cobran con Mercado Pago desde rutas/tienda.js (producto business:<ws>:<plan>), no desde estas rutas.
 * Misma sesión que el resto (verificarToken: Bearer o cookie HttpOnly opt-in); Business no tiene cuentas propias.
 *
 * Bandera BUSINESS_EXPERIENCE_ENABLED: habilitada por defecto; un valor explícito distinto de '1' la apaga. Apagada → 404 en el servidor. Apagarla no borra nada.
 */
'use strict';

const B = require('../modulos/business');
const E = require('../modulos/businessEquipos');
const P = require('../modulos/businessPlanes');
const StatsItems = require('../modulos/statsItems');
const Archivos = require('../modulos/archivos');
const AutoP = require('../modulos/autopruebaAlmacenamiento');
const mongoose = require('mongoose');

const MODOS = ['personal', 'business'];
const VERSION_ONBOARDING = 1;
const habilitado = (env = process.env) => env.BUSINESS_EXPERIENCE_ENABLED == null || env.BUSINESS_EXPERIENCE_ENABLED === '1';

function registrar(app, { verificarToken, verificarAdmin, Usuario, Juego, logger }) {
    const err = (res, status, code, error, extra) => res.status(status).json({ success: false, code, error, ...extra });
    const ok = (res, datos) => res.set('Cache-Control', 'private, no-store').json({ success: true, ...datos });
    const puerta = (req, res, next) => habilitado() ? next() : err(res, 404, 'NO_DISPONIBLE', 'No disponible');
    const yo = usuario => Usuario.findOne({ usuario }).select('_id usuario experiencia').lean();
    const extras = e => { const x = {}; if (e.actual) x.actual = e.actual; if (e.limite !== undefined) x.limite = e.limite; return Object.keys(x).length ? x : undefined; };

    async function estado(u) {
        const [w, org] = await Promise.all([B.deDueno(u._id), E.espaciosDe(u)]);
        // modo null = nunca eligió: la interfaz lo trata como Personal y puede ofrecer el onboarding
        return { modo: MODOS.includes(u.experiencia?.modo) ? u.experiencia.modo : null, rev: u.experiencia?.rev || 0, workspace: B.vistaWs(w), espacios: org.espacios, invitaciones: org.invitaciones };
    }
    const releer = async u => estado(await Usuario.findById(u._id).select('_id usuario experiencia').lean());

    /**
     * Cambio de experiencia con versión (hallazgo 11). La versión sube SIEMPRE en el servidor ($add atómico): nunca
     * baja ni se repite aunque lleguen peticiones simultáneas o viejas. Con `rev` (cliente actual) solo se aplica si
     * nadie cambió el modo desde que la pestaña lo leyó; si el modo ya es el pedido, es idempotente.
     * Sin `rev` (bundles anteriores en caché o Service Worker viejo): se acepta durante la transición y se cuenta
     * (`/admin/business/estado` → experienciaSinRev). Retirada segura: cuando ese contador quede en 0 tras renovar
     * la caché, BUSINESS_EXPERIENCIA_REV_OBLIGATORIA=1 responde 428 REV_REQUERIDA con el estado vigente, sin cerrar
     * sesiones: el cliente relee y reintenta. Ver docs/business/PROGRESO.md.
     */
    const revObligatoria = () => process.env.BUSINESS_EXPERIENCIA_REV_OBLIGATORIA === '1';
    const metricas = { experienciaSinRev: 0 };
    const conflictoModo = async u => Object.assign(new B.ErrorNegocio(409, 'CONFLICTO_MODO', 'Cambiaste de experiencia en otra pestaña o dispositivo'), { actual: await estado(u) });
    async function fijarModo(u, modo, rev) {
        const conRev = Number.isInteger(rev);
        const filtro = { _id: u._id };
        if (conRev) filtro['experiencia.rev'] = rev === 0 ? { $in: [0, null] } : rev;
        const r = await Usuario.updateOne(filtro, [{ $set: { experiencia: { modo, version: VERSION_ONBOARDING, actualizado: '$$NOW', rev: { $add: [{ $ifNull: ['$experiencia.rev', 0] }, 1] } } } }], { updatePipeline: true });
        if (r.matchedCount) return;
        const fresco = await Usuario.findById(u._id).select('_id usuario experiencia').lean();
        if (fresco?.experiencia?.modo === modo) return;
        throw await conflictoModo(fresco);
    }
    /** Sin `rev`: 428 con el estado vigente si ya es obligatoria; si no, se acepta y se cuenta. */
    async function revisarRev(u, rev) {
        if (Number.isInteger(rev)) return;
        if (revObligatoria()) throw Object.assign(new B.ErrorNegocio(428, 'REV_REQUERIDA', 'Actualiza la página para cambiar de experiencia'), { actual: await estado(u) });
        metricas.experienciaSinRev++;
    }

    /** Envuelve una ruta: cuenta del token, errores de negocio → su código, el resto → 500 sin detalles. */
    const ruta = (nombre, fn) => async (req, res) => {
        try {
            const u = await yo(req.usuario);
            if (!u) return err(res, 404, 'NO_ENCONTRADO', 'Cuenta no encontrada');
            await fn(req, res, u);
        } catch (e) {
            if (e instanceof B.ErrorNegocio && e.status === 403) require('../modulos/shield/auditoria').evento('business: acceso denegado', req.usuario, req.ip, `${nombre} · ${e.code}`, 403);
            if (e instanceof B.ErrorNegocio) return err(res, e.status, e.code, e.message, extras(e));
            logger.error(`[business] ${nombre}: ${e.message}`);
            err(res, 500, 'ERROR', 'No se pudo completar la operación. Inténtalo de nuevo.');
        }
    };
    const propio = async u => {
        const w = await B.deDueno(u._id);
        if (!w) throw new B.ErrorNegocio(404, 'SIN_ESPACIO', 'Aún no tienes un espacio Business');
        return E.contexto(w._id, u);
    };
    const base = [puerta, verificarToken];
    // Rutas de espacio: el contexto (rol y permisos) se resuelve en cada petición
    const enWs = (nombre, fn) => ruta(nombre, async (req, res, u) => fn(req, res, req.params.ws ? await E.contexto(req.params.ws, u) : await propio(u)));

    // ── Cuenta ──
    app.get('/business/me', ...base, ruta('me', async (req, res, u) => ok(res, await estado(u))));

    app.patch('/business/me/experience', ...base, ruta('experience', async (req, res, u) => {
        const { modo } = req.body || {};
        if (!MODOS.includes(modo)) return err(res, 400, 'MODO_INVALIDO', 'Elige Personal o Business');
        const actividad = typeof req.body.actividad === 'string' && B.ACTIVIDADES.includes(req.body.actividad) ? req.body.actividad : '';
        const rev = req.body.rev;
        await revisarRev(u, rev);
        // Una versión vieja se rechaza ANTES de crear o reactivar el espacio
        if (Number.isInteger(rev) && (u.experiencia?.rev || 0) !== rev && u.experiencia?.modo !== modo) throw await conflictoModo(u);
        // Orden recuperable: primero el espacio (idempotente), después el modo. Si el modo se rechaza por una
        // carrera, se deshace lo que esta petición creó o reactivó (solo si nadie lo tocó desde entonces).
        const info = {};
        if (modo === 'business') await B.asegurarWorkspace(u, B.limpiarNombre(req.body.nombre), actividad, info);
        try { await fijarModo(u, modo, rev); }   // solo el subdocumento de experiencia
        catch (e) { await B.deshacerAsegurar(info).catch(() => {}); throw e; }
        ok(res, await releer(u));
    }));

    // Alojamiento para publicar (Lurveta solo acepta archivos alojados): asegura el espacio propio con su cuota base sin
    // cambiar la experiencia (Personal sigue siendo Personal). Idempotente; un espacio desactivado se reactiva.
    app.post('/business/me/almacenamiento', ...base, ruta('almacenamiento', async (req, res, u) => {
        await B.asegurarWorkspace(u, '', '');
        ok(res, await releer(u));
    }));

    // Por páginas: ?antes=<cursor de invitaciones> · ?antesTra=<cursor de transferencias> (null = no hay más)
    app.get('/business/invitaciones', ...base, ruta('invitaciones', async (req, res, u) => {
        const [inv, tra] = await Promise.all([E.misInvitaciones(u, req.query.antes), E.misTransferencias(u, req.query.antesTra)]);
        ok(res, { invitaciones: inv.lista, transferencias: tra.lista, siguiente: { invitaciones: inv.siguiente, transferencias: tra.siguiente } });
    }));
    for (const accion of ['aceptar', 'rechazar']) {
        app.post(`/business/invitaciones/:mbr/${accion}`, ...base, ruta(`invitacion-${accion}`, async (req, res, u) => {
            const ws = await E.responderInvitacion(u, req.params.mbr, accion === 'aceptar');
            ok(res, { espacio: ws, ...(await estado(u)) });
        }));
        app.post(`/business/transferencias/:ws/${accion}`, ...base, ruta(`transferencia-${accion}`, async (req, res, u) => {
            const ws = await E.responderTransferencia(u, req.params.ws, accion === 'aceptar');
            ok(res, { espacio: ws, ...(await estado(u)) });
        }));
    }

    // ── Espacio propio: pausar y eliminar (solo el propietario) ──
    app.patch('/business/me/workspace', ...base, enWs('workspace', async (req, res, ctx) => {
        await editarEspacio(ctx, req.body || {});
        ok(res, await estado(ctx.u));
    }));
    async function editarEspacio(ctx, b) {
        const cambios = { rev: b.rev };
        for (const k of ['nombre', 'actividad', 'perfil']) if (k in b) cambios[k] = b[k];
        return E.operar(ctx, 'espacio.editar', async (c, session) => {
            const w = await B.editarWorkspace(c.w, cambios, session);
            await E.anotar(c, 'espacio.editar', { tipo: 'espacio', id: w._id, nombre: w.nombre }, Object.keys(cambios).filter(k => k !== 'rev').join(', '), session);
            return w;
        });
    }

    app.post('/business/me/workspace/desactivar', ...base, enWs('desactivar', async (req, res, ctx) => {
        E.exigir(ctx, 'espacio.eliminar', { escritura: false });
        if (ctx.finalizando) throw new B.ErrorNegocio(409, 'TRANSFERENCIA_EN_CURSO', 'Finaliza la transferencia antes de pausar el espacio');
        await revisarRev(ctx.u, req.body?.rev);
        await fijarModo(ctx.u, 'personal', req.body?.rev);   // primero el modo: un corte deja Personal con espacio activo (inofensivo)
        const pausa = await B.Workspace.updateOne({ _id: ctx.w._id, duenoId: ctx.u._id, rev: ctx.w.rev, 'transferenciaLimpieza.a': { $exists: false }, estado: { $in: ['activo', 'desactivado'] } }, { $set: { estado: 'desactivado' }, $inc: { rev: 1 } });
        if (!pausa.matchedCount) throw new B.ErrorNegocio(409, 'CONFLICTO', 'El espacio cambió mientras tanto. Recarga e inténtalo de nuevo.');
        if (ctx.w.estado === 'activo') await E.anotar(ctx, 'espacio.pausar', { tipo: 'espacio', id: ctx.w._id, nombre: ctx.w.nombre });
        ok(res, await releer(ctx.u));
    }));

    app.delete('/business/me/workspace', ...base, enWs('eliminar', async (req, res, ctx) => {
        E.exigir(ctx, 'espacio.eliminar', { escritura: false });
        if (ctx.finalizando) throw new B.ErrorNegocio(409, 'TRANSFERENCIA_EN_CURSO', 'Finaliza la transferencia antes de eliminar el espacio');
        if (String(req.body?.confirmar ?? '').trim() !== ctx.w.nombre) return err(res, 400, 'CONFIRMAR', 'Escribe el nombre exacto del espacio para confirmar');
        await B.marcarEliminacion(ctx.w, { propietario: true });   // atómico: una suspensión o eliminación simultánea gana y esto da 409
        await fijarModo(ctx.u, 'personal');
        await B.eliminarWorkspace(ctx.w, { marcado: true });
        logger.info(`[business] espacio ${ctx.w._id} eliminado por su dueño`);
        ok(res, await releer(ctx.u));
    }));

    // ── Espacio (propio o compartido) ──
    const ws = '/business/ws/:ws';
    app.get(ws, ...base, enWs('espacio', async (req, res, ctx) => {
        const [capacidades, transferencia] = await Promise.all([P.capacidades(ctx.w), E.transferenciaPendiente(ctx)]);
        ok(res, {
            workspace: B.vistaWs(ctx.w), usuario: ctx.u.usuario, rol: ctx.rol, permisos: E.permisosDe(ctx.rol), soloLectura: ctx.w.estado !== 'activo' || ctx.finalizando, finalizando: ctx.finalizando,
            capacidades: ctx.puede('plan.ver') ? capacidades : { plan: capacidades.plan, funciones: capacidades.funciones },
            transferencia, cobros: P.cobrosHabilitados(),
            almacenamiento: { activo: Archivos.disponibilidad().subidas },   // la interfaz solo anuncia la cuota de archivos si el servicio funciona
            roles: Object.entries(E.ROLES).map(([id, r]) => ({ id, nombre: r.nombre, descripcion: r.descripcion })),
            matriz: Object.entries(E.PERMISOS).map(([id, p]) => ({ id, nombre: p.nombre, roles: p.roles })),
        });
    }));
    app.patch(ws, ...base, enWs('editar-espacio', async (req, res, ctx) => ok(res, { workspace: B.vistaWs(await editarEspacio(ctx, req.body || {})) })));

    for (const pre of ['/business/me', ws]) {
        app.get(`${pre}/resumen`, ...base, enWs('resumen', async (req, res, ctx) => {
            const d = await B.resumen(ctx.w, Juego, await E.duenoUsuario(ctx.w));
            d.servicios.facturacion = P.estadoCobros();   // misma fuente que /plan y /facturacion: Inicio no puede contradecir a Planes
            ok(res, d);
        }));
        app.get(`${pre}/proyectos`, ...base, enWs('proyectos', async (req, res, ctx) => {
            const { estado, q, orden, pagina, limite } = req.query;
            const r = await E.listarProyectos(ctx, { estado, q, orden, pagina, limite });
            ok(res, { ...r, proyectos: r.proyectos.map(B.vistaProyecto) });
        }));
        app.post(`${pre}/proyectos`, ...base, enWs('crear-proyecto', async (req, res, ctx) => {
            const p = await E.crearProyecto(ctx, Juego, req.body || {});
            res.status(201); ok(res, { proyecto: B.vistaProyecto(p) });
        }));
        app.patch(`${pre}/proyectos/:proyecto`, ...base, enWs('editar-proyecto', async (req, res, ctx) => ok(res, { proyecto: B.vistaProyecto(await E.editarProyecto(ctx, Juego, req.params.proyecto, req.body || {})) })));
    }

    // Analítica del espacio: publicaciones del propietario. Los ingresos solo con permiso; el periodo, según el plan.
    // Hallazgo 29: los periodos ofrecidos salen del límite del plan (7 a 365 días; stats_items conserva 400 días).
    const PERIODOS = [7, 30, 90, 180, 365];
    const periodosDe = lim => [...new Set([...PERIODOS.filter(d => d <= lim), lim])].sort((a, b) => a - b);
    app.get(`${ws}/analitica`, ...base, enWs('analitica', async (req, res, ctx) => {
        E.exigir(ctx, 'analitica.ver', { escritura: false });
        const { limites } = await P.capacidades(ctx.w);
        const opciones = periodosDe(limites.analiticaDias), pedido = parseInt(req.query.dias, 10);
        if (Number.isInteger(pedido) && pedido > limites.analiticaDias) return err(res, 403, 'PLAN', `Tu plan incluye analítica de hasta ${limites.analiticaDias} días`);
        const dias = opciones.includes(pedido) ? pedido : opciones.includes(30) ? 30 : opciones[opciones.length - 1];
        const autor = await E.duenoUsuario(ctx.w), ingresos = ctx.puede('ingresos.ver');
        const st = await StatsItems.delAutor(autor, dias);
        // Hallazgo 22: los totales salen de TODAS las publicaciones con actividad en el periodo, no de las 300 listadas;
        // la lista incluye siempre las que tuvieron actividad, además de las más descargadas.
        const conActividad = Object.keys(st.items).filter(id => /^[0-9a-f]{24}$/.test(id));
        const items = await Juego.find({ usuario: autor, $or: [{ _id: { $in: conActividad } }, { _id: { $in: (await Juego.find({ usuario: autor }).select('_id').sort({ descargasEfectivas: -1 }).limit(300).lean()).map(j => j._id) } }] })
            .select('title status descargasEfectivas likesCount').sort({ descargasEfectivas: -1 }).lean();
        const vacio = { v: 0, d: 0, a: 0, g: 0 };
        const publicaciones = items.map(j => {
            const x = st.items[String(j._id)] || vacio;
            return { id: String(j._id), title: j.title || '', status: j.status, totalDescargas: j.descargasEfectivas || 0, likes: j.likesCount || 0, vistas: x.v, descargas: x.d, apoyos: x.a, ...(ingresos ? { gananciaUsd: Math.round(x.g * 10000) / 10000 } : {}) };
        });
        const totales = Object.values(st.items).reduce((t, x) => ({ vistas: t.vistas + (x.v || 0), descargas: t.descargas + (x.d || 0), apoyos: t.apoyos + (x.a || 0), gananciaUsd: t.gananciaUsd + (x.g || 0) }), { vistas: 0, descargas: 0, apoyos: 0, gananciaUsd: 0 });
        totales.gananciaUsd = ingresos ? Math.round(totales.gananciaUsd * 10000) / 10000 : undefined;
        ok(res, { dias, opciones, desde: st.desde, totales, serie: st.serie.map(s => ingresos ? s : { dia: s.dia, v: s.v, d: s.d }), publicaciones, ingresos });
    }));

    app.get(`${ws}/publicaciones`, ...base, enWs('publicaciones', async (req, res, ctx) => {
        if (!ctx.puede('proyectos.crear') && !ctx.puede('proyectos.editar')) return err(res, 403, 'SIN_PERMISO', 'Tu rol en este espacio no permite esta acción');
        const autor = await E.duenoUsuario(ctx.w);
        ok(res, { publicaciones: (await Juego.find({ usuario: autor }).select('title status').sort({ createdAt: -1 }).limit(300).lean()).map(j => ({ id: String(j._id), title: j.title || '', status: j.status })) });
    }));

    // Miembros e invitaciones
    app.get(`${ws}/miembros`, ...base, enWs('miembros', async (req, res, ctx) => { E.exigir(ctx, 'miembros.ver', { escritura: false }); ok(res, { miembros: await E.listarMiembros(ctx) }); }));
    app.post(`${ws}/miembros`, ...base, enWs('invitar', async (req, res, ctx) => {
        const m = await E.invitar(ctx, req.body || {});
        res.status(201); ok(res, { miembro: { id: m._id, rol: m.rol, estado: m.estado, expira: m.expira } });
    }));
    app.patch(`${ws}/miembros/:mbr`, ...base, enWs('rol', async (req, res, ctx) => {
        const m = await E.cambiarRol(ctx, req.params.mbr, req.body || {});
        ok(res, { miembro: { id: m._id, rol: m.rol, estado: m.estado, rev: m.rev } });
    }));
    app.delete(`${ws}/miembros/:mbr`, ...base, enWs('quitar', async (req, res, ctx) => { await E.quitar(ctx, req.params.mbr); ok(res, {}); }));
    app.post(`${ws}/salir`, ...base, enWs('salir', async (req, res, ctx) => { await E.salir(ctx); ok(res, await estado(ctx.u)); }));

    // Equipos
    app.get(`${ws}/equipos`, ...base, enWs('equipos', async (req, res, ctx) => ok(res, { equipos: await E.listarEquipos(ctx) })));
    app.post(`${ws}/equipos`, ...base, enWs('crear-equipo', async (req, res, ctx) => { const e = await E.crearEquipo(ctx, req.body || {}); res.status(201); ok(res, { equipo: e }); }));
    app.patch(`${ws}/equipos/:eq`, ...base, enWs('editar-equipo', async (req, res, ctx) => ok(res, { equipo: await E.editarEquipo(ctx, req.params.eq, req.body || {}) })));
    app.delete(`${ws}/equipos/:eq`, ...base, enWs('eliminar-equipo', async (req, res, ctx) => { await E.eliminarEquipo(ctx, req.params.eq); ok(res, {}); }));

    // Transferencia de propiedad y actividad
    app.post(`${ws}/transferencia`, ...base, enWs('transferir', async (req, res, ctx) => { await E.proponerTransferencia(ctx, req.body || {}); ok(res, {}); }));
    app.delete(`${ws}/transferencia`, ...base, enWs('cancelar-transferencia', async (req, res, ctx) => { await E.cancelarTransferencia(ctx); ok(res, {}); }));
    app.get(`${ws}/actividad`, ...base, enWs('actividad', async (req, res, ctx) => ok(res, { actividad: await E.actividad(ctx, req.query.antes) })));

    // Plan, consumo y facturación (los planes de pago se cobran en rutas/tienda.js con Mercado Pago)
    app.get(`${ws}/plan`, ...base, enWs('plan', async (req, res, ctx) => {
        E.exigir(ctx, 'plan.ver', { escritura: false });
        const [capacidades, planes] = await Promise.all([P.capacidades(ctx.w), P.listarPlanes()]);
        ok(res, { capacidades, planes, cobros: P.cobrosHabilitados(), ...P.funcionesPublicas() });
    }));
    // Cambio de plan, cerco del espacio e historial en una transacción (hallazgos 04 y 20); el movimiento se vuelca después
    const plan = { suscribir: (c, b, session) => P.suscribir(c.w, b.planId, '@' + c.u.usuario, { session }), cancelar: (c, b, session) => P.cancelar(c.w, '@' + c.u.usuario, { session }), reanudar: (c, b, session) => P.reanudar(c.w, '@' + c.u.usuario, { session }) };
    for (const [accion, fn] of Object.entries(plan))
        app.post(`${ws}/plan/${accion}`, ...base, enWs(`plan-${accion}`, async (req, res, ctx) => {
            await E.operar(ctx, 'plan.gestionar', async (c, session) => {
                await fn(c, req.body || {}, session);
                await E.anotar(c, `plan.${accion}`, { tipo: 'plan', nombre: accion === 'suscribir' ? String(req.body?.planId || '').slice(0, 30) : '' }, '', session);
            }, { escritura: accion !== 'cancelar' });
            await P.volcarDe(ctx.w._id);
            ok(res, { capacidades: await P.capacidades(ctx.w) });
        }));
    app.get(`${ws}/facturacion`, ...base, enWs('facturacion', async (req, res, ctx) => {
        E.exigir(ctx, 'plan.ver', { escritura: false });
        ok(res, { movimientos: await P.historial(ctx.w._id, req.query.antes), cobros: P.cobrosHabilitados() });
    }));

    // ── Archivos alojados (R2). Sin almacenamiento activo, listar y ver la cuota funcionan; subir responde 503 con el motivo.
    const arc = `${ws}/archivos`;
    app.get(arc, ...base, enWs('archivos', async (req, res, ctx) => ok(res, { ...(await Archivos.listar(ctx, req.query)), almacenamiento: await Archivos.resumen(ctx) })));
    app.post(arc, ...base, enWs('archivo-subir', async (req, res, ctx) => {
        const b = req.body || {};
        const a = await Archivos.iniciar(ctx, { nombre: b.nombre, bytes: b.bytes, tipo: b.tipo, juegoId: b.juegoId, idem: b.idem });
        res.status(201); ok(res, { archivo: Archivos.vista(a) });
    }));
    app.get(`${arc}/:arc`, ...base, enWs('archivo', async (req, res, ctx) => ok(res, await Archivos.progreso(ctx, req.params.arc))));
    app.post(`${arc}/:arc/partes`, ...base, enWs('archivo-partes', async (req, res, ctx) => ok(res, await Archivos.urlsPartes(ctx, req.params.arc, req.body?.partes))));
    app.post(`${arc}/:arc/completar`, ...base, enWs('archivo-completar', async (req, res, ctx) => {
        const a = await Archivos.completar(ctx, req.params.arc);
        ok(res, { archivo: Archivos.vista(a) });
        // El antivirus empieza en cuanto llega el archivo (sin esperar al ciclo); si falla, lo retoma el ciclo
        setImmediate(() => Archivos.analizar(a._id).catch(e => logger.warn(`[archivos] análisis ${a._id}: ${e.code || e.message}`)));
    }));
    app.post(`${arc}/:arc/cancelar`, ...base, enWs('archivo-cancelar', async (req, res, ctx) => ok(res, { archivo: Archivos.vista(await Archivos.cancelar(ctx, req.params.arc)) })));
    app.patch(`${arc}/:arc`, ...base, enWs('archivo-asignar', async (req, res, ctx) => ok(res, { archivo: Archivos.vista(await Archivos.asignar(ctx, req.params.arc, req.body?.juegoId ?? null)) })));
    app.delete(`${arc}/:arc`, ...base, enWs('archivo-eliminar', async (req, res, ctx) => ok(res, await Archivos.eliminar(ctx, req.params.arc))));

    // ── Panel admin: permisos (rutas/adminPanel.js → /admin/business) y auditoría automática en verificarAdmin.
    // No dependen de la bandera: los espacios existentes se pueden revisar aunque la función esté apagada.
    if (verificarAdmin) {
        const adm = (nombre, fn) => async (req, res) => {
            try { await fn(req, res); }
            catch (e) {
                if (e instanceof B.ErrorNegocio) return err(res, e.status, e.code, e.message, extras(e));
                logger.error(`[business] admin ${nombre}: ${e.message}`); err(res, 500, 'ERROR', 'No se pudo completar la operación');
            }
        };
        const quien = req => req.admin?.usuario || 'admin';
        app.get('/admin/business/estado', verificarAdmin, adm('estado', async (req, res) => ok(res, { bandera: habilitado(), cobros: P.cobrosHabilitados(), experienciaSinRev: metricas.experienciaSinRev, revObligatoria: revObligatoria(), ...(await B.estadoGlobal()) })));
        app.get('/admin/business/espacios', verificarAdmin, adm('espacios', async (req, res) => ok(res, { espacios: await B.listarAdmin(Usuario, { q: req.query.q, estado: req.query.estado, antes: req.query.antes }) })));
        app.get('/admin/business/espacios/:ws', verificarAdmin, adm('detalle', async (req, res) => ok(res, { espacio: await B.detalleAdmin(Usuario, req.params.ws) })));
        for (const accion of ['suspender', 'reactivar'])
            app.post(`/admin/business/espacios/:ws/${accion}`, verificarAdmin, adm(accion, async (req, res) => {
                const w = await B.moderar(req.params.ws, accion, { motivo: req.body?.motivo, por: quien(req) });
                logger.info(`[business] espacio ${w._id} → ${w.estado} por @${quien(req)}`);
                ok(res, { espacio: { id: w._id, estado: w.estado } });
            }));
        app.post('/admin/business/espacios/:ws/plan', verificarAdmin, adm('asignar-plan', async (req, res) => {
            const b = req.body || {};
            await P.asignar(req.params.ws, b.planId, { hasta: b.hasta, motivo: b.motivo, prueba: b.prueba === true, rev: b.rev, por: 'Lurveta', admin: quien(req) });
            ok(res, { espacio: await B.detalleAdmin(Usuario, req.params.ws) });
        }));
        app.delete('/admin/business/espacios/:ws/plan', verificarAdmin, adm('revocar-plan', async (req, res) => {
            await P.revocar(req.params.ws, { motivo: req.body?.motivo, rev: req.body?.rev, por: 'Lurveta', admin: quien(req) });
            ok(res, { espacio: await B.detalleAdmin(Usuario, req.params.ws) });
        }));
        // POST (como /admin/finanzas/datos-cobro): la consulta de evidencia financiera queda en la auditoría del panel
        app.post('/admin/business/facturacion-retenida', verificarAdmin, adm('retenidos', async (req, res) => ok(res, { movimientos: await P.retenidos(req.body?.antes), plazoDias: P.diasRetencion() })));
        app.get('/admin/business/planes', verificarAdmin, adm('planes', async (req, res) => ok(res, { planes: await P.listarPlanes({ admin: true }), cobros: P.cobrosHabilitados(), funciones: P.FUNCIONES })));
        app.post('/admin/business/planes', verificarAdmin, adm('crear-plan', async (req, res) => { res.status(201); ok(res, { plan: P.vistaPlan(await P.crearPlan(req.body || {}, quien(req)), { admin: true }) }); }));
        // Archivos alojados: ver = quien ve espacios; aprobar, rechazar y retirar = moderación (no finanzas)
        app.get('/admin/business/archivos/estado', verificarAdmin, adm('archivos-estado', async (req, res) => ok(res, await Archivos.estadoAdmin())));
        app.get('/admin/business/archivos', verificarAdmin, adm('archivos', async (req, res) => ok(res, await Archivos.listarAdmin(req.query))));
        // F3: la aprobación es automática (antivirus). Nada se publica sin analizar, ni siquiera desde el panel.
        app.post('/admin/business/archivos/:arc/aprobar', verificarAdmin, adm('archivo-aprobar', async (req, res) => {
            err(res, 409, 'APROBACION_AUTOMATICA', 'Los archivos se publican solo si el antivirus no detecta nada. Desde el panel solo se puede rechazar o retirar.');
        }));
        // POST (no GET): exige el permiso «Sanciones» y queda en la auditoría quién descargó qué
        app.post('/admin/business/archivos/:arc/muestra', verificarAdmin, adm('archivo-muestra', async (req, res) => {
            res.set('Cache-Control', 'no-store');
            ok(res, await Archivos.muestraAdmin(req.params.arc));
        }));
        app.post('/admin/business/archivos/:arc/rechazar', verificarAdmin, adm('archivo-rechazar', async (req, res) => {
            const a = await Archivos.rechazar(req.params.arc, { admin: quien(req), motivo: req.body?.motivo });
            logger.info(`[archivos] ${a._id} rechazado o retirado por @${quien(req)}`);
            ok(res, { archivo: Archivos.vista(a, { admin: true }) });
        }));
        // Autoprueba real de la subida (R2 + CORS + antivirus + descarga): último resultado y ejecutar ahora
        app.get('/admin/business/archivos/autoprueba', verificarAdmin, adm('archivos-autoprueba', async (req, res) => ok(res, { autoprueba: await AutoP.ultimo(mongoose) })));
        app.post('/admin/business/archivos/autoprueba', verificarAdmin, adm('archivos-autoprueba-correr', async (req, res) => ok(res, { autoprueba: await AutoP.correr({ mongoose, logger }) })));
        app.patch('/admin/business/planes/:plan', verificarAdmin, adm('editar-plan', async (req, res) => ok(res, { plan: P.vistaPlan(await P.editarPlan(req.params.plan, req.body || {}, quien(req)), { admin: true }) })));
    }

    for (const M of [B.Workspace, B.Proyecto, E.Miembro, E.Equipo, E.Actividad, P.Plan, P.Suscripcion, P.Movimiento, Archivos.Archivo, Archivos.Uso])
        M.init().catch(e => logger.warn(`[business] índices ${M.modelName}: ${e.message}`));
    P.asegurarBase().then(() => P.asegurarCatalogo()).catch(e => logger.warn(`[business] planes: ${e.message}`));
    Archivos.asegurarUso().catch(e => logger.warn(`[archivos] contador global: ${e.message}`));
    {   // Estado del almacenamiento al arrancar, sin secretos. Si falta algo, solo R2 queda apagado: el resto sigue igual.
        const al = require('../modulos/almacenamiento').config();
        if (al.configurado) logger.info(`[archivos] R2 configurado (${al.produccion ? 'producción' : 'staging'}) · subidas ${al.subidas && al.limiteGlobal ? 'activas' : 'apagadas'} · descargas ${al.descargas ? 'activas' : 'apagadas'} · antivirus ${al.analisis.activo ? `ClamAV en ${al.analisis.host}:${al.analisis.puerto}` : 'apagado'}`);
        else if (al.faltan.length < require('../modulos/almacenamiento').VARIABLES.length) logger.warn(`[archivos] R2 a medio configurar: ${al.faltan.length ? 'faltan ' + al.faltan.join(', ') : 'R2_ENDPOINT no es una URL https válida'}. El alojamiento de archivos queda apagado.`);
        if (al.subidasPedidas && !al.analisis.activo) logger.warn('[archivos] STORAGE_UPLOAD_ENABLED=1 sin antivirus (STORAGE_SCAN_ENABLED=1, STORAGE_SCAN_PROVIDER=clamav, CLAMAV_HOST): las subidas siguen apagadas.');
        // Comprobación de conexión con ClamAV: el registro dice si el backend llega al servicio y con qué firmas
        if (al.analisis.activo) {
            const AV = require('../modulos/antivirus'), op = AV.config();
            AV.version(op).then(async v => logger[await AV.comprobar(op) ? 'info' : 'warn'](await AV.comprobar(op)
                ? `[archivos] antivirus conectado: ${v} · configuración verificada`
                : `[archivos] antivirus conectado (${v}) pero SIN la configuración de Lurveta: deja pasar ZIP con contraseña. Nada se publica hasta desplegar infra/clamav.`))
                .catch(e => logger.warn(`[archivos] antivirus sin conexión (${e.code || e.message}): lo subido espera en cuarentena y se reintenta.`));
        }
    }
    // Autoprueba de la subida en el almacenamiento real: al arrancar y cada 6 h (Lurveta solo acepta archivos alojados,
    // así que una subida rota se ve aquí antes que por un creador). Usa un archivo propio de unos KB que se borra al terminar.
    if (require('../modulos/almacenamiento').config().configurado && process.env.NODE_ENV !== 'test') {
        const probar = () => AutoP.correr({ mongoose, logger }).catch(e => logger.warn(`[archivos] autoprueba: ${e.message}`));
        setTimeout(probar, 45e3).unref();
        setInterval(probar, 6 * 3600e3).unref();
    }
    // Ciclo de vida: eliminaciones interrumpidas, huérfanos, contadores, invitaciones vencidas y vencimientos de plan
    const rec = async () => {
        try {
            const n = await B.reconciliar(Usuario) + await E.reconciliar(Usuario) + await P.procesarVencimientos() + await P.volcarPendientes() + await Archivos.mantenimiento();
            if (n) logger.info(`[business] reconciliación: ${n} cambio(s)`);
        } catch (e) { logger.warn(`[business] reconciliación: ${e.message}`); }
    };
    setTimeout(rec, 90e3).unref();
    setInterval(rec, 6 * 3600e3).unref();
    // Antivirus: lo que espera en cuarentena (reintentos, arranques, análisis interrumpidos). No hace nada si está apagado.
    let analizando = false;
    setInterval(() => {
        if (analizando) return;
        analizando = true;
        Archivos.analizarPendientes().then(n => { if (n) logger.info(`[archivos] antivirus: ${n} archivo(s) analizado(s)`); })
            .catch(e => logger.warn(`[archivos] antivirus: ${e.message}`)).finally(() => { analizando = false; });
    }, 60e3).unref();
    return { habilitado };
}

module.exports = { registrar, habilitado, MODOS, Workspace: B.Workspace, limpiarNombre: B.limpiarNombre, ACTIVIDADES: B.ACTIVIDADES };
