/**
 * Lurveta Business — organización: roles, permisos, miembros, invitaciones, equipos, transferencia de propiedad,
 * historial de actividad y notificaciones.
 *
 * Reglas:
 *  - Una sola identidad: los miembros son cuentas de Lurveta (Usuario._id). No hay cuentas Business.
 *  - Los permisos se resuelven en el servidor en cada petición a partir del espacio y la membresía; revocar
 *    un acceso tiene efecto inmediato. Son independientes del rol admin interno de Lurveta (adminRol) y de la
 *    experiencia Personal/Business: ninguno de los dos da acceso a un espacio.
 *  - Aislamiento: todo se consulta con el workspaceId del contexto; quien no es miembro recibe 404 (no se revela
 *    que el espacio existe).
 *  - Espacio desactivado → solo lectura para todos; suspendido → sin acceso; eliminando → no existe.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const B = require('./business');
const P = require('./businessPlanes');
const { ErrorNegocio, Workspace, Proyecto } = B;

const ROLES = {
    propietario:   { nombre: 'Propietario', nivel: 100, descripcion: 'Control total, plan, transferencia y eliminación del espacio' },
    admin:         { nombre: 'Administrador', nivel: 80, descripcion: 'Gestiona miembros, equipos, proyectos y datos del espacio' },
    desarrollador: { nombre: 'Desarrollador', nivel: 60, descripcion: 'Crea proyectos y trabaja en los asignados; ve analítica' },
    colaborador:   { nombre: 'Colaborador', nivel: 40, descripcion: 'Edita los proyectos asignados a sus equipos' },
    analista:      { nombre: 'Analista', nivel: 30, descripcion: 'Consulta proyectos y analítica, sin editar' },
    lector:        { nombre: 'Solo lectura', nivel: 10, descripcion: 'Consulta el espacio y sus proyectos' },
};
const ASIGNABLES = Object.keys(ROLES).filter(r => r !== 'propietario');
const TODOS = Object.keys(ROLES);
const PERMISOS = {
    'espacio.ver':          { nombre: 'Ver el espacio', roles: TODOS },
    'espacio.editar':       { nombre: 'Editar datos del espacio', roles: ['propietario', 'admin'] },
    'espacio.eliminar':     { nombre: 'Pausar o eliminar el espacio', roles: ['propietario'] },
    'propiedad.transferir': { nombre: 'Transferir la propiedad', roles: ['propietario'] },
    'miembros.ver':         { nombre: 'Ver miembros y equipos', roles: TODOS },
    'miembros.gestionar':   { nombre: 'Invitar, cambiar roles y revocar accesos', roles: ['propietario', 'admin'] },
    'equipos.gestionar':    { nombre: 'Crear equipos y asignar proyectos', roles: ['propietario', 'admin'] },
    'proyectos.ver':        { nombre: 'Ver proyectos', roles: TODOS },
    'proyectos.crear':      { nombre: 'Crear proyectos', roles: ['propietario', 'admin', 'desarrollador'] },
    'proyectos.editar':     { nombre: 'Editar proyectos', roles: ['propietario', 'admin', 'desarrollador', 'colaborador'] },
    'proyectos.archivar':   { nombre: 'Archivar y restaurar proyectos', roles: ['propietario', 'admin'] },
    'archivos.ver':         { nombre: 'Ver los archivos alojados', roles: ['propietario', 'admin', 'desarrollador', 'colaborador'] },
    'archivos.subir':       { nombre: 'Subir archivos y asignarlos a publicaciones', roles: ['propietario', 'admin', 'desarrollador'] },
    'archivos.eliminar':    { nombre: 'Eliminar archivos alojados', roles: ['propietario', 'admin'] },
    'analitica.ver':        { nombre: 'Ver analítica', roles: ['propietario', 'admin', 'desarrollador', 'analista'] },
    'ingresos.ver':         { nombre: 'Ver ingresos', roles: ['propietario', 'admin'] },
    'actividad.ver':        { nombre: 'Ver el historial de actividad', roles: ['propietario', 'admin'] },
    'plan.ver':             { nombre: 'Ver plan, consumo y facturación', roles: ['propietario', 'admin'] },
    'plan.gestionar':       { nombre: 'Cambiar o cancelar el plan', roles: ['propietario'] },
    'shield.gestionar':     { nombre: 'Configurar Shield Cloud (cuando exista)', roles: ['propietario', 'admin', 'desarrollador'] },
    'academy.usar':         { nombre: 'Usar Lurveta Academy si el plan lo incluye', roles: TODOS },
};
// Ven todos los proyectos; desarrollador y colaborador solo los de sus equipos y los que crearon.
const ALCANCE_TOTAL = ['propietario', 'admin', 'analista', 'lector'];
const DIAS_INVITACION = 7;
const MAX_INVITACIONES_DIA = 30;

const tiene = (rol, permiso) => !!PERMISOS[permiso]?.roles.includes(rol);
const permisosDe = rol => Object.keys(PERMISOS).filter(p => tiene(rol, p));
const nivel = rol => ROLES[rol]?.nivel || 0;
const id = pre => () => pre + crypto.randomBytes(12).toString('hex');
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const esId = (pre, v) => new RegExp(`^${pre}_[0-9a-f]{24}$`).test(String(v ?? ''));

const Miembro = mongoose.models.BusinessMiembro || mongoose.model('BusinessMiembro', new mongoose.Schema({
    _id:         { type: String, default: id('mbr_') },
    workspaceId: { type: String, required: true },
    usuarioId:   { type: mongoose.Schema.Types.ObjectId, required: true },
    rol:         { type: String, enum: ASIGNABLES, required: true },
    estado:      { type: String, enum: ['invitado', 'activo'], default: 'invitado' },
    invitadoPor: { type: mongoose.Schema.Types.ObjectId },
    expira:      { type: Date },                // solo invitaciones
    rev:         { type: Number, default: 0 },
}, { collection: 'business_miembros', timestamps: true }));
Miembro.schema.index({ workspaceId: 1, usuarioId: 1 }, { unique: true });   // una membresía por persona y espacio
Miembro.schema.index({ usuarioId: 1, estado: 1 });

const Equipo = mongoose.models.BusinessEquipo || mongoose.model('BusinessEquipo', new mongoose.Schema({
    _id:         { type: String, default: id('eq_') },
    workspaceId: { type: String, required: true, index: true },
    nombre:      { type: String, required: true, maxlength: 60 },
    descripcion: { type: String, maxlength: 280, default: '' },
    miembros:    { type: [mongoose.Schema.Types.ObjectId], default: [] },   // Usuario._id con membresía activa
    proyectos:   { type: [String], default: [] },                            // prj_ del mismo espacio
    rev:         { type: Number, default: 0 },
}, { collection: 'business_equipos', timestamps: true }));

const Actividad = mongoose.models.BusinessActividad || mongoose.model('BusinessActividad', new mongoose.Schema({
    workspaceId: { type: String, required: true },
    actorId:     { type: mongoose.Schema.Types.ObjectId },
    accion:      { type: String, required: true },
    objetivo:    { tipo: String, id: String, nombre: String },
    detalle:     { type: String, maxlength: 200, default: '' },
    fecha:       { type: Date, default: Date.now, expires: 365 * 24 * 3600 },
}, { collection: 'business_actividad' }));
Actividad.schema.index({ workspaceId: 1, fecha: -1 });

const Usuario = () => mongoose.model('Usuario');

/**
 * Historial (hallazgo 20). Con `session` se escribe en la MISMA transacción que la operación: o quedan ambas o
 * ninguna. Sin sesión (tras un paso ya confirmado que no admite transacción) se espera con un reintento y un fallo
 * queda en el registro del servidor en lugar de perderse en silencio.
 */
async function anotar(ctx, accion, objetivo = {}, detalle = '', session = null) {
    const doc = { workspaceId: ctx.w._id, actorId: ctx.u?._id, accion, objetivo, detalle: texto(detalle, 200) };
    if (session) return void await Actividad.create([doc], { session });
    for (let i = 0; ; i++) {
        try { return void await Actividad.create(doc); }
        catch (e) { if (i) return console.warn(`[business] actividad ${accion} en ${ctx.w._id} no guardada: ${e.code || e.message}`); }
    }
}

/** Notificación dentro de Lurveta (campana + push existente). No rompe la operación principal; un fallo se registra (hallazgo 34). */
function notificar(destinatario, emisor, mensaje) {
    const N = mongoose.models.Notificacion;
    if (!N || !destinatario) return;
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    new N({ destinatario: String(destinatario).toLowerCase(), tipo: 'sistema', emisor: emisor || 'Lurveta', itemTitle: 'Business', mensaje: esc(mensaje).slice(0, 400), leida: false, fecha: new Date() }).save()
        .catch(e => console.warn(`[business] notificación para @${destinatario} no guardada: ${e.code || e.message}`));
}

// ── Contexto y autorización ──
async function contexto(wsId, u) {
    if (!esId('ws', wsId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    let w = await Workspace.findOne({ _id: wsId, estado: { $ne: 'eliminando' } }).lean();
    if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    let rol = null, miembro = null;
    if (String(w.duenoId) === String(u._id)) rol = 'propietario';
    else {
        miembro = await Miembro.findOne({ workspaceId: w._id, usuarioId: u._id, estado: 'activo' }).lean();
        rol = miembro?.rol || null;
    }
    if (!rol) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Este espacio Business está suspendido');
    // Solo una cuenta autorizada puede disparar recuperación. Revalidar identidad después de cualquier escritura.
    if (w.transferenciaLimpieza?.a) {
        w = await recuperarAlLeer(w);
        if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
        if (String(w.duenoId) === String(u._id)) { rol = 'propietario'; miembro = null; }
        else { miembro = await Miembro.findOne({ workspaceId: w._id, usuarioId: u._id, estado: 'activo' }).lean(); rol = miembro?.rol || null; }
        if (!rol) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
        if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Este espacio Business está suspendido');
    }
    // Transferencia aceptada cuya limpieza no terminó: se puede consultar; las escrituras esperan (exigir/quitar)
    return { w, u, rol, miembro, finalizando: !!w.transferenciaLimpieza?.a, puede: p => tiene(rol, p) };
}

const EN_CURSO = () => new ErrorNegocio(409, 'TRANSFERENCIA_EN_CURSO', 'Estamos terminando la transferencia de propiedad de este espacio. Puedes consultarlo; vuelve a intentar el cambio en unos segundos.');
// Reintentos limitados por proceso: como mucho uno cada 15 s por espacio desde las peticiones (la reconciliación aparte)
const REINTENTO_MS = 15e3, ultimoIntento = new Map();
async function recuperarAlLeer(w) {
    const t = ultimoIntento.get(w._id) || 0;
    if (Date.now() - t < REINTENTO_MS) return w;
    if (ultimoIntento.size > 1000) ultimoIntento.clear();
    ultimoIntento.set(w._id, Date.now());
    try { await finalizarLimpiezaTransferencia(w._id); ultimoIntento.delete(w._id); }
    catch (e) { console.warn(`[business] transferencia ${w._id}: limpieza pendiente (${e.code || e.name})`); }
    return await Workspace.findOne({ _id: w._id, estado: { $ne: 'eliminando' } }).lean();
}

/** Exige un permiso; las escrituras además exigen el espacio activo (desactivado = solo lectura). */
function exigir(ctx, permiso, { escritura = true } = {}) {
    if (!ctx.puede(permiso)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'Tu rol en este espacio no permite esta acción');
    if (escritura && ctx.w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio está en pausa: solo lectura');
    if (escritura && ctx.finalizando) throw EN_CURSO();
}

/**
 * Escritura con cerco (hallazgos 03/06/11/12/13/20): todo dentro de UNA transacción que primero toca el espacio
 * (B.cerco) con su estado exigido y vuelve a leer el rol de quien actúa. Lo que `fn` valida (miembros, proyectos,
 * límites) y lo que escribe, historial incluido, se confirma junto. Un cambio de rol, una revocación, una pausa o una
 * eliminación simultáneos chocan en el cerco: la operación se repite con lo ya confirmado o falla con su código.
 * `fn(c, session)` recibe un contexto fresco; no debe tener efectos fuera de la sesión (puede repetirse).
 */
async function operar(ctx, permiso, fn, { escritura = true } = {}) {
    exigir(ctx, permiso, { escritura });   // rechazo temprano con lo que ya se sabe
    return B.transaccion(async session => {
        const w = await B.cerco(ctx.w._id, { estado: { $in: escritura ? ['activo'] : ['activo', 'desactivado'] } }, session);
        if (!w) throw await B.motivoCerco(ctx.w._id, session);
        let rol = 'propietario', miembro = null;
        if (String(w.duenoId) !== String(ctx.u._id)) {
            miembro = await Miembro.findOne({ workspaceId: w._id, usuarioId: ctx.u._id, estado: 'activo' }).session(session).lean();
            rol = miembro?.rol || null;
        }
        if (!rol) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
        const c = { ...ctx, w, rol, miembro, finalizando: !!w.transferenciaLimpieza?.a, puede: p => tiene(rol, p) };
        exigir(c, permiso, { escritura });
        return fn(c, session);
    });
}

/** Espacios a los que la cuenta tiene acceso (propio + membresías activas) e invitaciones pendientes. */
async function espaciosDe(u) {
    const [propio, ms, invitaciones] = await Promise.all([
        Workspace.findOne({ duenoId: u._id, estado: { $ne: 'eliminando' } }).select('_id nombre estado').lean(),
        Miembro.find({ usuarioId: u._id, estado: 'activo' }).select('workspaceId rol').lean(),   // sin tope (hallazgo 18): el selector lista todos
        Miembro.countDocuments({ usuarioId: u._id, estado: 'invitado', expira: { $gt: new Date() } }),
    ]);
    const ws = ms.length ? await Workspace.find({ _id: { $in: ms.map(m => m.workspaceId) }, estado: { $ne: 'eliminando' } }).select('_id nombre estado').lean() : [];
    const rol = new Map(ms.map(m => [m.workspaceId, m.rol]));
    const espacios = [];
    if (propio) espacios.push({ id: propio._id, nombre: propio.nombre, estado: propio.estado, rol: 'propietario' });
    for (const w of ws) if (w._id !== propio?._id) espacios.push({ id: w._id, nombre: w.nombre, estado: w.estado, rol: rol.get(w._id) });
    return { espacios, invitaciones };
}

const nombres = async ids => new Map((await Usuario().find({ _id: { $in: ids } }).select('usuario').lean()).map(x => [String(x._id), x.usuario]));
const duenoUsuario = async (w, session = null) => (await Usuario().findById(w.duenoId).select('usuario').session(session).lean())?.usuario;

// ── Proyectos con permisos y alcance ──
async function alcanceProyectos(ctx, session = null) {
    if (ALCANCE_TOTAL.includes(ctx.rol)) return {};
    const eqs = await Equipo.find({ workspaceId: ctx.w._id, miembros: ctx.u._id }).select('proyectos').session(session).lean();
    return { $or: [{ _id: { $in: eqs.flatMap(e => e.proyectos) } }, { creadoPor: ctx.u._id }] };
}

// Orden estable: el _id desempata (dos proyectos con la misma fecha o nombre no cambian de página entre consultas)
const ORDENES = { reciente: { updatedAt: -1, _id: -1 }, creado: { createdAt: -1, _id: -1 }, nombre: { nombre: 1, _id: 1 } };
const POR_PAGINA = 100;   // sin `pagina` ni `limite` (clientes anteriores): la primera página de 100, el máximo del plan base

/** Proyectos visibles para el rol, paginados en el servidor (hallazgo 08). Nunca devuelve más de 100 por petición. */
async function listarProyectos(ctx, { estado, q, orden, pagina, limite } = {}) {
    const f = { workspaceId: ctx.w._id, ...(await alcanceProyectos(ctx)) };
    if (estado === 'activo' || estado === 'archivado') f.estado = estado;
    const busca = texto(q, 80);
    if (busca) f.nombre = new RegExp(busca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const lim = Math.min(Math.max(parseInt(limite, 10) || POR_PAGINA, 1), POR_PAGINA);
    const ES = { locale: 'es', strength: 1 };   // la de los índices de proyectos (modulos/business.js)
    const total = await Proyecto.countDocuments(f).collation(ES);
    const paginas = Math.max(1, Math.ceil(total / lim));
    const pag = Math.min(Math.max(parseInt(pagina, 10) || 1, 1), paginas);
    const proyectos = await Proyecto.find(f).sort(ORDENES[orden] || ORDENES.reciente).collation(ES).skip((pag - 1) * lim).limit(lim).lean();
    return { proyectos, total, pagina: pag, limite: lim, paginas };
}

async function crearProyecto(ctx, Juego, datos) {
    return operar(ctx, 'proyectos.crear', async (c, session) => {
        const p = await B.crearProyecto(c.w, Juego, await duenoUsuario(c.w, session), datos, c.u._id, session);
        await anotar(c, 'proyecto.crear', { tipo: 'proyecto', id: p._id, nombre: p.nombre }, '', session);
        return p;
    });
}

async function editarProyecto(ctx, Juego, proyectoId, datos) {
    if ('estado' in (datos || {})) exigir(ctx, 'proyectos.archivar');
    return operar(ctx, 'proyectos.editar', async (c, session) => {
        if ('estado' in (datos || {})) exigir(c, 'proyectos.archivar');
        // Fuera de su alcance el proyecto "no existe" para quien lo pide
        if (!(await Proyecto.exists({ _id: String(proyectoId), workspaceId: c.w._id, ...(await alcanceProyectos(c, session)) }).session(session)))
            throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Proyecto no encontrado');
        const p = await B.editarProyecto(c.w, Juego, await duenoUsuario(c.w, session), proyectoId, datos, session);
        await anotar(c, 'estado' in datos ? (datos.estado === 'archivado' ? 'proyecto.archivar' : 'proyecto.restaurar') : 'proyecto.editar', { tipo: 'proyecto', id: p._id, nombre: p.nombre }, '', session);
        return p;
    });
}

// ── Miembros e invitaciones ──
async function listarMiembros(ctx) {
    const gestiona = ctx.puede('miembros.gestionar');
    const ms = await Miembro.find({ workspaceId: ctx.w._id, ...(gestiona ? {} : { estado: 'activo' }) }).sort({ createdAt: 1 }).lean();
    const n = await nombres([ctx.w.duenoId, ...ms.map(m => m.usuarioId), ...ms.map(m => m.invitadoPor).filter(Boolean)]);
    const lista = [{ id: 'propietario', usuario: n.get(String(ctx.w.duenoId)) || null, rol: 'propietario', estado: 'activo', desde: ctx.w.createdAt }];
    for (const m of ms) {
        if (m.estado === 'invitado' && m.expira <= new Date()) continue;   // vencidas: la reconciliación las borra
        if (String(m.usuarioId) === String(ctx.w.duenoId)) continue;      // membresía sobrante de una transferencia: el dueño es «propietario»; la reconciliación la borra
        lista.push({ id: m._id, usuario: n.get(String(m.usuarioId)) || null, rol: m.rol, estado: m.estado, desde: m.createdAt, rev: m.rev || 0,
            ...(gestiona && m.estado === 'invitado' ? { expira: m.expira, invitadoPor: n.get(String(m.invitadoPor)) || null } : {}) });
    }
    return lista;
}

/** Quien gestiona solo actúa sobre roles por debajo del suyo (el propietario, sobre todos). */
function puedeSobre(ctx, rol) { return ctx.rol === 'propietario' || nivel(rol) < nivel(ctx.rol); }

/**
 * Cupo diario de invitaciones (hallazgo 10): un único update condicional en el espacio. El día es UTC; al cambiar de
 * día el contador empieza en 1. Atómico ante invitaciones simultáneas y sin depender del historial de actividad.
 */
const diaUtc = (d = new Date()) => d.toISOString().slice(0, 10);
async function tomarCupoInvitacion(wsId, ahora = new Date()) {
    const dia = diaUtc(ahora);
    const r = await Workspace.updateOne(
        { _id: wsId, $or: [{ 'invitacionesDia.dia': { $ne: dia } }, { 'invitacionesDia.n': { $lt: MAX_INVITACIONES_DIA } }] },
        [{ $set: { invitacionesDia: { dia, n: { $cond: [{ $eq: ['$invitacionesDia.dia', dia] }, { $add: ['$invitacionesDia.n', 1] }, 1] } } } }],
        { updatePipeline: true, timestamps: false });
    if (!r.modifiedCount) throw new ErrorNegocio(429, 'DEMASIADAS', `Máximo ${MAX_INVITACIONES_DIA} invitaciones al día por espacio`);
    return dia;
}
async function devolverCupoInvitacion(wsId, dia) {
    await Workspace.updateOne({ _id: wsId, 'invitacionesDia.dia': dia, 'invitacionesDia.n': { $gt: 0 } }, { $inc: { 'invitacionesDia.n': -1 } }, { timestamps: false });
}

async function invitar(ctx, { usuario, rol }) {
    exigir(ctx, 'miembros.gestionar');
    if (!ASIGNABLES.includes(rol)) throw new ErrorNegocio(400, 'ROL', 'Rol no válido');
    if (!puedeSobre(ctx, rol)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'No puedes asignar un rol igual o superior al tuyo');
    const nombre = String(usuario ?? '').trim().replace(/^@/, '').toLowerCase();
    if (!/^\S{2,40}$/.test(nombre)) throw new ErrorNegocio(400, 'USUARIO', 'Escribe el nombre de usuario de la persona');
    const t = await Usuario().findOne({ usuario: nombre }).select('_id usuario bloqueados').lean();
    if (!t) throw new ErrorNegocio(404, 'USUARIO', 'No existe ninguna cuenta con ese nombre de usuario');
    if (String(t._id) === String(ctx.w.duenoId)) throw new ErrorNegocio(409, 'YA_MIEMBRO', 'Esa persona es la propietaria del espacio');
    if ((t.bloqueados || []).includes(ctx.u.usuario)) throw new ErrorNegocio(403, 'NO_INVITABLE', 'No puedes invitar a esta cuenta');
    const dia = await tomarCupoInvitacion(ctx.w._id);
    let m;
    try {
        m = await operar(ctx, 'miembros.gestionar', async (c, session) => {
            if (!puedeSobre(c, rol)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'No puedes asignar un rol igual o superior al tuyo');
            // Hallazgo 24: las invitaciones vencidas del espacio dejan de ocupar plaza aquí mismo, sin esperar a la reconciliación
            const vencidas = await Miembro.deleteMany({ workspaceId: c.w._id, estado: 'invitado', expira: { $lte: new Date() } }, { session });
            if (vencidas.deletedCount) await P.liberar(c.w._id, 'miembros', vencidas.deletedCount, { session });
            await P.reservar(c.w, 'miembros', 1, { session });
            const nuevo = (await Miembro.create([{ workspaceId: c.w._id, usuarioId: t._id, rol, estado: 'invitado', invitadoPor: c.u._id, expira: new Date(Date.now() + DIAS_INVITACION * 864e5) }], { session }))[0];
            await anotar(c, 'miembro.invitar', { tipo: 'usuario', id: nuevo._id, nombre: t.usuario }, ROLES[rol].nombre, session);
            return nuevo;
        });
    } catch (e) {
        await devolverCupoInvitacion(ctx.w._id, dia);   // una invitación que no se creó no cuenta
        if (e.code === 11000) throw new ErrorNegocio(409, 'YA_MIEMBRO', 'Esa persona ya es miembro o tiene una invitación pendiente');
        throw e;
    }
    notificar(t.usuario, ctx.u.usuario, `Te invitó a «${ctx.w.nombre}» en Lurveta Business como ${ROLES[rol].nombre}. Revisa la invitación en tu panel Business.`);
    return m.toObject();
}

/**
 * Bandeja de invitaciones por páginas (hallazgo 25): cursor «creada|id». `siguiente` es null en la última página.
 * Las de espacios no activos se omiten de la vista pero cuentan para avanzar el cursor.
 */
const POR_PAGINA_BANDEJA = 50;
async function misInvitaciones(u, antes) {
    const f = { usuarioId: u._id, estado: 'invitado', expira: { $gt: new Date() }, ...(B.filtroCursor(antes, 'createdAt', x => esId('mbr', x)) || {}) };
    const ms = await Miembro.find(f).sort({ createdAt: -1, _id: -1 }).limit(POR_PAGINA_BANDEJA).lean();
    const ws = await Workspace.find({ _id: { $in: ms.map(m => m.workspaceId) }, estado: 'activo' }).select('_id nombre').lean();
    const wn = new Map(ws.map(w => [w._id, w.nombre])), n = await nombres(ms.map(m => m.invitadoPor).filter(Boolean));
    const ult = ms.length === POR_PAGINA_BANDEJA && ms[ms.length - 1];
    return { lista: ms.filter(m => wn.has(m.workspaceId)).map(m => ({ id: m._id, espacio: { id: m.workspaceId, nombre: wn.get(m.workspaceId) }, rol: m.rol, invitadoPor: n.get(String(m.invitadoPor)) || null, expira: m.expira })),
        siguiente: ult ? `${ult.createdAt.toISOString()}|${ult._id}` : null };
}

async function responderInvitacion(u, mbrId, aceptar) {
    if (!esId('mbr', mbrId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Invitación no encontrada');
    const m = await Miembro.findOne({ _id: mbrId, usuarioId: u._id, estado: 'invitado' }).lean();
    if (!m || m.expira <= new Date()) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'La invitación ya no está disponible');
    // Hallazgo 10: aceptar exige el espacio activo EN la transacción (cerco), no en una lectura previa; rechazar
    // borra la invitación y libera su plaza juntas (hallazgo 11). El historial va en la misma transacción.
    const w = await B.transaccion(async session => {
        const w = await B.cerco(m.workspaceId, aceptar ? { estado: 'activo', 'transferenciaLimpieza.a': { $exists: false } } : { 'transferenciaLimpieza.a': { $exists: false } }, session);
        if (!w) {
            const e = await B.motivoCerco(m.workspaceId, session);
            if (e.code === 'TRANSFERENCIA_EN_CURSO') throw EN_CURSO();
            if (aceptar) throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'Ese espacio no está activo ahora');
            // rechazar la invitación de un espacio que ya no existe: se borra igualmente
        }
        const ctx = { w: w || { _id: m.workspaceId }, u };
        if (aceptar) {
            const r = await Miembro.updateOne({ _id: m._id, estado: 'invitado', expira: { $gt: new Date() } }, { $set: { estado: 'activo' }, $unset: { expira: 1 }, $inc: { rev: 1 } }, { session });
            if (!r.modifiedCount) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'La invitación ya no está disponible');
            await anotar(ctx, 'miembro.unirse', { tipo: 'usuario', id: m._id, nombre: u.usuario }, ROLES[m.rol].nombre, session);
        } else {
            if (!(await Miembro.deleteOne({ _id: m._id, estado: 'invitado' }, { session })).deletedCount) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'La invitación ya no está disponible');
            await P.liberar(m.workspaceId, 'miembros', 1, { session });
            if (w) await anotar(ctx, 'miembro.rechazar', { tipo: 'usuario', id: m._id, nombre: u.usuario }, '', session);
        }
        return w;
    });
    const quien = m.invitadoPor && (await Usuario().findById(m.invitadoPor).select('usuario').lean())?.usuario;
    if (quien && w) notificar(quien, u.usuario, `${aceptar ? 'Aceptó' : 'Rechazó'} tu invitación a «${w.nombre}».`);
    return m.workspaceId;
}

async function cambiarRol(ctx, mbrId, { rol, rev }) {
    exigir(ctx, 'miembros.gestionar');
    if (!ASIGNABLES.includes(rol)) throw new ErrorNegocio(400, 'ROL', 'Rol no válido');
    if (!Number.isInteger(rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del miembro');
    if (!esId('mbr', mbrId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
    const { m, r, n } = await operar(ctx, 'miembros.gestionar', async (c, session) => {
        const m = await Miembro.findOne({ _id: mbrId, workspaceId: c.w._id }).session(session).lean();
        if (!m) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
        if (String(m.usuarioId) === String(c.u._id)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'No puedes cambiar tu propio rol');
        if (!puedeSobre(c, m.rol) || !puedeSobre(c, rol)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo puedes gestionar roles por debajo del tuyo');
        const r = await Miembro.findOneAndUpdate({ _id: m._id, workspaceId: c.w._id, rev }, { $set: { rol }, $inc: { rev: 1 } }, { returnDocument: 'after', session }).lean();
        if (!r) throw new ErrorNegocio(409, 'CONFLICTO', 'Este miembro cambió mientras tanto. Revisa los datos actuales.');
        const n = (await nombres([m.usuarioId])).get(String(m.usuarioId));
        await anotar(c, 'miembro.rol', { tipo: 'usuario', id: m._id, nombre: n }, `${ROLES[m.rol].nombre} → ${ROLES[rol].nombre}`, session);
        return { m, r, n };
    });
    if (m.estado === 'activo') notificar(n, ctx.u.usuario, `Cambió tu rol en «${ctx.w.nombre}» a ${ROLES[rol].nombre}.`);
    return r;
}

/** Quitar a alguien (o cancelar su invitación). El acceso se pierde en la petición siguiente. */
/**
 * Quitar a alguien (o cancelar su invitación). El acceso se pierde en la petición siguiente. Hallazgo 11: la
 * transferencia hacia esa persona, la membresía, su presencia en equipos, la plaza y el historial cambian en una sola
 * transacción con cerco: nunca queda un equipo con alguien sin membresía ni un contador sin liberar.
 */
async function quitar(ctx, mbrId, { propio = false } = {}) {
    if (ctx.finalizando) throw EN_CURSO();
    if (!esId('mbr', mbrId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
    const { m, n } = await operar(ctx, propio ? 'espacio.ver' : 'miembros.gestionar', async (c, session) => {
        if (c.finalizando) throw EN_CURSO();
        if (propio && c.miembro?._id !== mbrId) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
        const m = await Miembro.findOne({ _id: mbrId, workspaceId: c.w._id }).session(session).lean();
        if (!m) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
        if (!propio) {
            if (String(m.usuarioId) === String(c.u._id)) throw new ErrorNegocio(400, 'PROPIO', 'Para salir del espacio usa «Salir del espacio»');
            if (!puedeSobre(c, m.rol)) throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo puedes quitar a miembros con un rol por debajo del tuyo');
        }
        // La transferencia pendiente hacia esa persona (sube rev: una aceptación simultánea falla su condición)
        await Workspace.updateOne({ _id: c.w._id, 'transferencia.a': m.usuarioId }, { $unset: { transferencia: 1 }, $inc: { rev: 1 } }, { session });
        if (!(await Miembro.deleteOne({ _id: m._id, workspaceId: c.w._id }, { session })).deletedCount) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Miembro no encontrado');
        await Equipo.updateMany({ workspaceId: c.w._id, miembros: m.usuarioId }, { $pull: { miembros: m.usuarioId }, $inc: { rev: 1 } }, { session });
        await P.liberar(c.w._id, 'miembros', 1, { session });
        const n = (await nombres([m.usuarioId])).get(String(m.usuarioId));
        await anotar(c, propio ? 'miembro.salir' : m.estado === 'invitado' ? 'miembro.cancelar_invitacion' : 'miembro.revocar', { tipo: 'usuario', id: m._id, nombre: n }, '', session);
        return { m, n };
    }, { escritura: !propio });   // salir también con el espacio en pausa
    if (!propio && m.estado === 'activo') notificar(n, ctx.u.usuario, `Ya no tienes acceso a «${ctx.w.nombre}» en Lurveta Business.`);
    if (!propio && m.estado === 'invitado') notificar(n, ctx.u.usuario, `Canceló tu invitación a «${ctx.w.nombre}».`);
}

async function salir(ctx) {
    if (ctx.rol === 'propietario') throw new ErrorNegocio(400, 'PROPIETARIO', 'El propietario no puede salir: transfiere la propiedad o elimina el espacio');
    await quitar(ctx, ctx.miembro._id, { propio: true });
}

// ── Equipos ──
async function vistaEquipos(ctx, eqs) {
    const prs = await Proyecto.find({ workspaceId: ctx.w._id, _id: { $in: eqs.flatMap(e => e.proyectos) } }).select('_id nombre').lean();
    const cuentas = eqs.flatMap(e => e.miembros);
    const [n, ms] = await Promise.all([nombres(cuentas), Miembro.find({ workspaceId: ctx.w._id, usuarioId: { $in: cuentas } }).select('_id usuarioId').lean()]);
    const pn = new Map(prs.map(p => [p._id, p.nombre])), mbr = new Map(ms.map(m => [String(m.usuarioId), m._id]));
    // Hacia fuera, las personas se identifican por su membresía en el espacio (mbr_), no por el id interno de la cuenta
    return eqs.map(e => ({ id: e._id, nombre: e.nombre, descripcion: e.descripcion, rev: e.rev || 0,
        miembros: e.miembros.map(x => ({ id: mbr.get(String(x)) || null, usuario: n.get(String(x)) || null })),
        proyectos: e.proyectos.filter(p => pn.has(p)).map(p => ({ id: p, nombre: pn.get(p) })) }));
}

async function listarEquipos(ctx) {
    exigir(ctx, 'miembros.ver', { escritura: false });
    return vistaEquipos(ctx, await Equipo.find({ workspaceId: ctx.w._id }).sort({ createdAt: 1 }).limit(500).lean());
}

/** Solo personas con membresía activa y proyectos del mismo espacio: lo ajeno se rechaza (400), no se ignora. */
async function validarEquipo(ctx, datos, session = null) {
    const set = {};
    if ('nombre' in datos) { const n = texto(datos.nombre, 60); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al equipo'); set.nombre = n; }
    if ('descripcion' in datos) set.descripcion = texto(datos.descripcion, 280);
    if ('miembros' in datos) {
        if (!Array.isArray(datos.miembros) || datos.miembros.length > 500) throw new ErrorNegocio(400, 'MIEMBROS', 'Lista de miembros no válida');
        const ids = [...new Set(datos.miembros.map(String))];   // ids de membresía (mbr_) de este espacio
        const ms = ids.every(x => esId('mbr', x)) ? await Miembro.find({ workspaceId: ctx.w._id, estado: 'activo', _id: { $in: ids } }).select('usuarioId').session(session).lean() : [];
        if (ms.length !== ids.length) throw new ErrorNegocio(400, 'MIEMBROS', 'Solo puedes añadir miembros activos del espacio');
        set.miembros = ms.map(m => m.usuarioId);
    }
    if ('proyectos' in datos) {
        if (!Array.isArray(datos.proyectos) || datos.proyectos.length > 1000) throw new ErrorNegocio(400, 'PROYECTOS', 'Lista de proyectos no válida');
        const ids = [...new Set(datos.proyectos.map(String))];
        if (ids.some(x => !esId('prj', x)) || await Proyecto.countDocuments({ workspaceId: ctx.w._id, _id: { $in: ids } }).session(session) !== ids.length)
            throw new ErrorNegocio(400, 'PROYECTOS', 'Solo puedes asignar proyectos de este espacio');
        set.proyectos = ids;
    }
    return set;
}

// Hallazgo 06: miembros y proyectos del equipo se validan DENTRO de la transacción con cerco que escribe el equipo;
// quitar a alguien (también con cerco) no puede colarse entre la validación y la escritura.
async function crearEquipo(ctx, datos) {
    const e = await operar(ctx, 'equipos.gestionar', async (c, session) => {
        const set = await validarEquipo(c, { nombre: '', ...datos }, session);
        await P.reservar(c.w, 'equipos', 1, { session });
        const e = (await Equipo.create([{ workspaceId: c.w._id, ...set }], { session }))[0];
        await anotar(c, 'equipo.crear', { tipo: 'equipo', id: e._id, nombre: e.nombre }, '', session);
        return e;
    });
    return (await vistaEquipos(ctx, [e.toObject()]))[0];
}

async function editarEquipo(ctx, eqId, datos) {
    exigir(ctx, 'equipos.gestionar');
    if (!Number.isInteger(datos?.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del equipo');
    if (!esId('eq', eqId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Equipo no encontrado');
    const filtro = { _id: String(eqId), workspaceId: ctx.w._id };
    const { e, set, actual } = await operar(ctx, 'equipos.gestionar', async (c, session) => {
        const set = await validarEquipo(c, datos, session);
        const e = await Equipo.findOneAndUpdate({ ...filtro, rev: datos.rev }, { $set: set, $inc: { rev: 1 } }, { returnDocument: 'after', session }).lean();
        if (!e) {
            const actual = await Equipo.findOne(filtro).session(session).lean();
            if (!actual) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Equipo no encontrado');
            return { actual };
        }
        await anotar(c, 'equipo.editar', { tipo: 'equipo', id: e._id, nombre: e.nombre }, Object.keys(set).join(', '), session);
        return { e, set };
    });
    if (actual) throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'El equipo cambió en otra pestaña o dispositivo'), { actual: (await vistaEquipos(ctx, [actual]))[0] });
    return (await vistaEquipos(ctx, [e]))[0];
}

async function eliminarEquipo(ctx, eqId) {
    if (!esId('eq', eqId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Equipo no encontrado');
    await operar(ctx, 'equipos.gestionar', async (c, session) => {
        const e = await Equipo.findOneAndDelete({ _id: String(eqId), workspaceId: c.w._id }, { session }).lean();
        if (!e) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Equipo no encontrado');
        await P.liberar(c.w._id, 'equipos', 1, { session });
        await anotar(c, 'equipo.eliminar', { tipo: 'equipo', id: e._id, nombre: e.nombre }, '', session);
    });
}

// ── Transferencia de propiedad (dos pasos: el propietario propone, el destinatario acepta) ──
/**
 * Hallazgo 21: activar la cuenta profesional crea un espacio propio vacío, así que «no tener espacio» impedía recibir
 * una transferencia a casi todos. Ahora solo bloquea un espacio propio CON contenido (proyectos, miembros o
 * invitaciones, equipos, plan o facturación) o suspendido; uno vacío se descarta en la misma transacción que el
 * cambio de dueño. Devuelve el espacio descartable o null.
 */
async function espacioPropioDescartable(usuarioId, session = null, { recibido } = {}) {
    const w = await Workspace.findOne({ duenoId: usuarioId }).session(session).lean();
    if (!w) return null;
    // Ya es dueña del espacio que recibe: otra aceptación simultánea ganó
    if (recibido && w._id === recibido) throw new ErrorNegocio(409, 'CONFLICTO', 'El espacio cambió mientras tanto. Vuelve a intentarlo.');
    const ocupado = w.estado === 'suspendido' || w.estado === 'eliminando' || w.transferencia?.a || w.transferenciaLimpieza?.a
        || await Proyecto.exists({ workspaceId: w._id }).session(session) || await Miembro.exists({ workspaceId: w._id }).session(session)
        || await Equipo.exists({ workspaceId: w._id }).session(session) || await P.Suscripcion.exists({ workspaceId: w._id }).session(session)
        || await P.Movimiento.exists({ workspaceId: w._id }).session(session);
    if (ocupado) throw new ErrorNegocio(409, 'YA_TIENE_ESPACIO', 'Esa cuenta ya tiene un espacio Business con proyectos, miembros o plan; debe eliminarlo antes de recibir otro');
    return w;
}

async function proponerTransferencia(ctx, { a, confirmar }) {
    exigir(ctx, 'propiedad.transferir');
    if (String(confirmar ?? '').trim() !== ctx.w.nombre) throw new ErrorNegocio(400, 'CONFIRMAR', 'Escribe el nombre exacto del espacio para confirmar');
    if (!esId('mbr', a)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Solo puedes transferir a un miembro activo del espacio');
    const { m, n } = await operar(ctx, 'propiedad.transferir', async (c, session) => {
        const m = await Miembro.findOne({ _id: a, workspaceId: c.w._id, estado: 'activo' }).session(session).lean();
        if (!m) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Solo puedes transferir a un miembro activo del espacio');
        await espacioPropioDescartable(m.usuarioId, session);
        const r = await Workspace.updateOne({ _id: c.w._id, duenoId: c.u._id, estado: 'activo', rev: c.w.rev },
            { $set: { transferencia: { a: m.usuarioId, fecha: new Date(), expira: new Date(Date.now() + DIAS_INVITACION * 864e5) } }, $inc: { rev: 1 } }, { session });
        if (!r.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'El espacio cambió mientras tanto. Vuelve a intentarlo.');
        const n = (await nombres([m.usuarioId])).get(String(m.usuarioId));
        await anotar(c, 'propiedad.proponer', { tipo: 'usuario', id: m._id, nombre: n }, '', session);
        return { m, n };
    });
    notificar(n, ctx.u.usuario, `Quiere transferirte la propiedad de «${ctx.w.nombre}». Revísalo en tu panel Business.`);
}

async function cancelarTransferencia(ctx) {
    await operar(ctx, 'propiedad.transferir', async (c, session) => {
        const r = await Workspace.updateOne({ _id: c.w._id, duenoId: c.u._id, 'transferencia.a': { $exists: true } }, { $unset: { transferencia: 1 }, $inc: { rev: 1 } }, { session });
        if (!r.modifiedCount) throw new ErrorNegocio(409, 'SIN_TRANSFERENCIA', 'No hay ninguna transferencia pendiente');
        await anotar(c, 'propiedad.cancelar', {}, '', session);
    }, { escritura: false });
}

/**
 * Aceptar: orden recuperable con transacciones para la preparación y la limpieza. La topología de producción
 * debe verificarse antes de activar Business; no se degrada a escrituras inseguras.
 *  1) el propietario actual obtiene una membresía de admin (+1 al contador si se crea; sube su rev). Inofensiva
 *     mientras siga siendo dueño y NUNCA se borra aquí: otra aceptación simultánea puede estar usándola.
 *  2) cambio de dueño condicional (mismo dueño, mismo destinatario, vigente en este instante, mismo rev, espacio
 *     activo, sin otra limpieza pendiente) y, en el MISMO update, la marca transferenciaLimpieza {a: nuevo, de: anterior}.
 *  3) finalizarLimpiezaTransferencia(): asegura la membresía de admin del anterior, borra la del nuevo, desvincula
 *     las publicaciones del anterior y retira la marca. Idempotente; si falla, la reintentan la siguiente consulta
 *     del espacio (contexto) y reconciliar(). Mientras tanto se puede consultar el espacio; las escrituras dan 409.
 * Una aceptación que pierde el paso 2 deja su membresía del paso 1: si otra aceptación ganó, es la del anterior
 * dueño (la necesita); si no, reconciliar() la borra cuando ya no hay propuesta vigente (−1).
 */
async function responderTransferencia(u, wsId, aceptar) {
    if (!esId('ws', wsId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Transferencia no encontrada');
    const w = await Workspace.findOne({ _id: wsId, 'transferencia.a': u._id, 'transferencia.expira': { $gt: new Date() } }).lean();
    if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Transferencia no encontrada o vencida');
    const ctx = { w, u };
    const anterior = (await nombres([w.duenoId])).get(String(w.duenoId));
    if (!aceptar) {
        // Ligado a ESTA propuesta (su fecha): un rechazo antiguo no anula una propuesta posterior
        const r = await Workspace.updateOne({ _id: w._id, 'transferencia.a': u._id, 'transferencia.fecha': w.transferencia.fecha }, { $unset: { transferencia: 1 }, $inc: { rev: 1 } });
        if (!r.modifiedCount) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Transferencia no encontrada o vencida');
        await anotar(ctx, 'propiedad.rechazar');
        notificar(anterior, u.usuario, `Rechazó la propiedad de «${w.nombre}».`);
        return w._id;
    }
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo');
    if (w.transferenciaLimpieza?.a) throw EN_CURSO();
    if (!(await Miembro.exists({ workspaceId: w._id, usuarioId: u._id, estado: 'activo' }))) throw new ErrorNegocio(409, 'NO_MIEMBRO', 'Ya no eres miembro de este espacio');
    await espacioPropioDescartable(u._id).catch(e => { throw e.code === 'YA_TIENE_ESPACIO' ? new ErrorNegocio(409, 'YA_TIENE_ESPACIO', 'Ya tienes un espacio Business con proyectos, miembros o plan; elimínalo antes de aceptar') : e; });
    // La membresía provisional y el cerco del espacio se confirman juntos. Una aceptación atrasada
    // no puede modificar roles después de otra transferencia ni dejar un contador a medias.
    await B.transaccion(async session => {
        const f = { _id: w._id, duenoId: w.duenoId, rev: w.rev, estado: 'activo', 'transferencia.a': u._id, 'transferencia.fecha': w.transferencia.fecha, 'transferencia.expira': { $gt: new Date() }, 'transferenciaLimpieza.a': { $exists: false } };
        const guardia = await Workspace.updateOne(f, { $inc: { rev: 1 } }, { session, timestamps: false });
        if (!guardia.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'El espacio cambió mientras tanto. Vuelve a intentarlo.');
        if (!(await Miembro.exists({ workspaceId: w._id, usuarioId: u._id, estado: 'activo' }).session(session))) throw new ErrorNegocio(409, 'NO_MIEMBRO', 'Ya no eres miembro de este espacio');
        const creada = await Miembro.findOneAndUpdate({ workspaceId: w._id, usuarioId: w.duenoId }, { $set: { rol: 'admin', estado: 'activo' }, $unset: { expira: 1 }, $inc: { rev: 1 }, $setOnInsert: { _id: 'mbr_' + crypto.randomBytes(12).toString('hex'), invitadoPor: u._id } }, { upsert: true, returnDocument: 'after', includeResultMetadata: true, session });
        if (!creada.lastErrorObject?.updatedExisting) await P.sumar(w._id, 'miembros', 1, { session });
    });
    w.rev += 1;
    // 2) Cambio de dueño; en la misma transacción se descarta el espacio propio VACÍO de quien acepta (hallazgo 21).
    // Si el cambio no se aplica, el descarte se deshace con la transacción.
    let r;
    try {
        r = await B.transaccion(async session => {
            const propio = await espacioPropioDescartable(u._id, session, { recibido: w._id });
            if (propio) {
                if (!(await Workspace.deleteOne({ _id: propio._id, duenoId: u._id, rev: propio.rev }, { session })).deletedCount) return { modifiedCount: 0 };
                await Actividad.deleteMany({ workspaceId: propio._id }, { session });
            }
            return Workspace.updateOne({ _id: w._id, duenoId: w.duenoId, 'transferencia.a': u._id, 'transferencia.expira': { $gt: new Date() }, rev: w.rev, estado: 'activo', 'transferenciaLimpieza.a': { $exists: false } },
                { $set: { duenoId: u._id, transferenciaLimpieza: { a: u._id, de: w.duenoId, fecha: new Date() } }, $unset: { transferencia: 1 }, $inc: { rev: 1 } }, { session })
                .then(x => { if (!x.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'El espacio cambió mientras tanto. Vuelve a intentarlo.'); return x; });
        });
    } catch (e) {
        if (e.code === 11000) r = { modifiedCount: 0, duplicado: true };
        else if (e.code === 'YA_TIENE_ESPACIO') throw new ErrorNegocio(409, 'YA_TIENE_ESPACIO', 'Ya tienes un espacio Business con proyectos, miembros o plan; elimínalo antes de aceptar');
        else throw e;
    }
    if (!r.modifiedCount) throw new ErrorNegocio(409, r.duplicado ? 'YA_TIENE_ESPACIO' : 'CONFLICTO', r.duplicado ? 'Ya tienes tu propio espacio Business' : 'El espacio cambió mientras tanto. Vuelve a intentarlo.');
    // 3) La propiedad ya cambió: un fallo aquí no se presenta como transferencia fallida; la recuperación lo termina
    let desvinculadas = null;
    try { desvinculadas = await finalizarLimpiezaTransferencia(w._id); }
    catch (e) { console.warn(`[business] transferencia ${w._id}: limpieza pendiente (${e.code || e.name})`); }
    await anotar({ w, u }, 'propiedad.aceptar', { tipo: 'usuario', nombre: u.usuario }, `antes: @${anterior}` + (desvinculadas === null ? ' · finalizando' : desvinculadas ? ` · ${desvinculadas} proyecto(s) sin publicaciones del anterior dueño` : ''));
    notificar(anterior, u.usuario, `Aceptó la propiedad de «${w.nombre}». Ahora eres administrador del espacio. Tus publicaciones siguen siendo tuyas y ya no forman parte de sus proyectos.`);
    return w._id;
}

/**
 * Paso 3 de una transferencia aceptada, guiado por la marca persistida con el cambio de dueño. Idempotente y
 * seguro con varias instancias o reconciliaciones a la vez; nunca actúa con una identidad de dueño antigua.
 * Devuelve los proyectos desvinculados (0 si no había nada pendiente).
 */
async function finalizarLimpiezaTransferencia(wsId) {
    const filtro = { _id: wsId, 'transferenciaLimpieza.a': { $exists: true }, estado: { $ne: 'eliminando' } };
    if (!(await Workspace.exists(filtro))) return 0;
    return B.transaccion(async session => {
        const w = await Workspace.findOne(filtro).session(session).lean();
        if (!w) return 0;
        const t = w.transferenciaLimpieza;
        const marca = { ...filtro, duenoId: w.duenoId, 'transferenciaLimpieza.a': t.a, 'transferenciaLimpieza.fecha': t.fecha };
        // Primera escritura: todas las limpiezas de este espacio compiten por el mismo documento.
        // Un conflicto aborta toda la transacción; al reintentar se lee la marca actual.
        if (!(await Workspace.updateOne(marca, { $inc: { rev: 1 } }, { session, timestamps: false })).modifiedCount) return 0;
        const quitarMarca = () => Workspace.updateOne(marca, { $unset: { transferenciaLimpieza: 1 } }, { session, timestamps: false });
        if (String(t.a) !== String(w.duenoId)) { await quitarMarca(); return 0; }
        const usuario = (await Usuario().findById(w.duenoId).select('usuario').session(session).lean())?.usuario;
        if (!usuario) return 0;
        if (t.de && String(t.de) !== String(w.duenoId) && await Usuario().exists({ _id: t.de }).session(session)) {
            const r = await Miembro.updateOne({ workspaceId: wsId, usuarioId: t.de }, { $inc: { rev: 1 }, $setOnInsert: { _id: 'mbr_' + crypto.randomBytes(12).toString('hex'), rol: 'admin', estado: 'activo', invitadoPor: t.a } }, { upsert: true, session });
            if (r.upsertedCount) await P.sumar(wsId, 'miembros', 1, { session });
        }
        const mNuevo = await Miembro.findOne({ workspaceId: wsId, usuarioId: t.a }).select('_id rev').session(session).lean();
        if (mNuevo && (await Miembro.deleteOne({ _id: mNuevo._id, workspaceId: wsId, usuarioId: t.a, rev: mNuevo.rev ?? null }, { session })).deletedCount) await P.liberar(wsId, 'miembros', 1, { session });
        const n = await desvincularPublicacionesAjenas(wsId, usuario, async () => true, session);
        await quitarMarca();
        return n;
    });
}

/** Quita de los proyectos del espacio las publicaciones que no son del dueño actual. Idempotente. */
async function desvincularPublicacionesAjenas(wsId, usuarioDueno, vigente = async () => true, session = null) {
    const J = mongoose.models.Juego;
    if (!J) return 0;
    let n = 0;
    for (const p of await Proyecto.find({ workspaceId: wsId, 'recursos.0': { $exists: true } }).select('_id recursos rev').session(session).lean()) {
        if (!(await vigente())) break;
        const propias = new Set((await J.find({ _id: { $in: p.recursos }, usuario: usuarioDueno }).select('_id').session(session).lean()).map(j => String(j._id)));
        const ajenas = p.recursos.filter(x => !propias.has(String(x)));
        if (ajenas.length && await vigente()) {
            const res = await Proyecto.updateOne({ _id: p._id, workspaceId: wsId, rev: p.rev ?? null }, { $pull: { recursos: { $in: ajenas } }, $inc: { rev: 1 } }, { ...(session ? { session } : {}) });
            if (res.modifiedCount) n++;
            else if (await Proyecto.exists({ _id: p._id, workspaceId: wsId, recursos: { $in: ajenas } }).session(session) && await vigente()) throw EN_CURSO();
        }
    }
    return n;
}

async function transferenciaPendiente(ctx) {
    const t = ctx.w.transferencia;
    if (!t?.a || !(t.expira > new Date())) return null;
    const esDestino = String(t.a) === String(ctx.u._id);
    if (ctx.rol !== 'propietario' && !esDestino) return null;
    return { a: (await nombres([t.a])).get(String(t.a)) || null, expira: t.expira, paraMi: esDestino };
}

/** Transferencias recibidas por páginas (hallazgo 26): cursor «fecha de la propuesta|id del espacio». */
async function misTransferencias(u, antes) {
    const f = { 'transferencia.a': u._id, 'transferencia.expira': { $gt: new Date() }, estado: 'activo', ...(B.filtroCursor(antes, 'transferencia.fecha', x => esId('ws', x)) || {}) };
    const ws = await Workspace.find(f).select('_id nombre duenoId transferencia').sort({ 'transferencia.fecha': -1, _id: -1 }).limit(POR_PAGINA_BANDEJA).lean();
    const n = await nombres(ws.map(w => w.duenoId));
    const ult = ws.length === POR_PAGINA_BANDEJA && ws[ws.length - 1];
    return { lista: ws.map(w => ({ espacio: { id: w._id, nombre: w.nombre }, de: n.get(String(w.duenoId)) || null, expira: w.transferencia.expira })),
        siguiente: ult ? `${new Date(ult.transferencia.fecha).toISOString()}|${ult._id}` : null };
}

// ── Actividad ──
async function actividad(ctx, antes) {
    exigir(ctx, 'actividad.ver', { escritura: false });
    // Hallazgo 28: cursor «fecha|id» y orden estable; con la fecha sola, dos entradas del mismo instante se perdían
    const f = { workspaceId: ctx.w._id, ...(B.filtroCursor(antes, 'fecha', x => mongoose.isValidObjectId(x)) || {}) };
    const xs = await Actividad.find(f).sort({ fecha: -1, _id: -1 }).limit(50).lean();
    const n = await nombres(xs.map(x => x.actorId).filter(Boolean));
    return xs.map(x => ({ id: String(x._id), accion: x.accion, actor: n.get(String(x.actorId)) || null, objetivo: x.objetivo?.tipo ? { tipo: x.objetivo.tipo, nombre: x.objetivo.nombre || '' } : null, detalle: x.detalle || '', fecha: x.fecha }));
}

// ── Preparación Shield Cloud (sin ruta pública) ──
/**
 * Decisión de autorización que usará la pasarela de Shield Cloud: el servicio recibirá solo este resultado
 * (organización, proyecto, permiso, capacidad), nunca acceso a MongoDB principal, JWT ni claves de Shield Core.
 * Mientras el servicio no sea operativo devuelve siempre { permitido: false, motivo: 'SERVICIO_NO_DISPONIBLE' }.
 */
async function autorizarShieldCloud({ wsId, proyectoId, usuario }) {
    let ctx;
    try { ctx = await contexto(wsId, usuario); } catch (_) { return { permitido: false, motivo: 'SIN_ACCESO' }; }
    if (!ctx.puede('shield.gestionar')) return { permitido: false, motivo: 'SIN_PERMISO' };
    if (proyectoId && !(await Proyecto.exists({ _id: String(proyectoId), workspaceId: ctx.w._id, estado: 'activo', ...(await alcanceProyectos(ctx)) }))) return { permitido: false, motivo: 'SIN_ACCESO' };
    const { funciones } = await P.capacidades(ctx.w);
    if (!P.SHIELD_CLOUD_OPERATIVO) return { permitido: false, motivo: 'SERVICIO_NO_DISPONIBLE' };
    if (!funciones.shieldCloud) return { permitido: false, motivo: 'PLAN' };
    return { permitido: true, organizacion: ctx.w._id, proyecto: proyectoId || null, rol: ctx.rol };
}

// ── Ciclo de vida ──
/** Cuentas eliminadas: sus membresías y su presencia en equipos desaparecen; los contadores se corrigen. */
async function alEliminarCuentas(ids) {
    await Workspace.updateMany({ 'transferencia.a': { $in: ids } }, { $unset: { transferencia: 1 }, $inc: { rev: 1 } });
    const ms = await Miembro.find({ usuarioId: { $in: ids } }).select('workspaceId').lean();
    if (!ms.length) return 0;
    await Miembro.deleteMany({ usuarioId: { $in: ids } });
    await Equipo.updateMany({ miembros: { $in: ids } }, { $pull: { miembros: { $in: ids } }, $inc: { rev: 1 } });
    const porWs = {};
    for (const m of ms) porWs[m.workspaceId] = (porWs[m.workspaceId] || 0) + 1;
    for (const [ws, n] of Object.entries(porWs)) await P.liberar(ws, 'miembros', n);
    return ms.length;
}

/** Limpieza periódica: transferencias a medias, invitaciones vencidas, membresías del propio dueño, de cuentas inexistentes o de espacios inexistentes. */
async function reconciliar(Usuario, { lote = 500 } = {}) {
    let n = 0;
    // Transferencias aceptadas sin terminar (marca persistida): un espacio que falla no detiene a los demás
    for (const w of await Workspace.find({ 'transferenciaLimpieza.a': { $exists: true }, estado: { $ne: 'eliminando' } }).select('_id').limit(lote).lean()) {
        try { await finalizarLimpiezaTransferencia(w._id); n++; }
        catch (e) { console.warn(`[business] transferencia ${w._id}: limpieza pendiente (${e.code || e.name})`); }
    }
    for (const m of await Miembro.find({ estado: 'invitado', expira: { $lte: new Date() } }).select('_id workspaceId').limit(lote).lean())
        if (await B.transaccion(async session => {   // borrar y liberar la plaza juntos (hallazgo 11)
            if (!(await Miembro.deleteOne({ _id: m._id, estado: 'invitado', expira: { $lte: new Date() } }, { session })).deletedCount) return false;
            await P.liberar(m.workspaceId, 'miembros', 1, { session });
            return true;
        })) n++;
    let ultimo = '';
    for (;;) {   // paginado por _id: memoria acotada aunque haya muchas membresías
        const ms = await Miembro.find(ultimo ? { _id: { $gt: ultimo } } : {}).select('_id workspaceId usuarioId rev').sort({ _id: 1 }).limit(lote).lean();
        if (!ms.length) break;
        ultimo = ms[ms.length - 1]._id;
        const [ws, us] = await Promise.all([
            Workspace.find({ _id: { $in: [...new Set(ms.map(m => m.workspaceId))] } }).select('_id duenoId transferencia transferenciaLimpieza').lean(),
            Usuario.find({ _id: { $in: ms.map(m => m.usuarioId) } }).select('_id').lean(),
        ]);
        const dueno = new Map(ws.map(w => [w._id, String(w.duenoId)])), vivos = new Set(us.map(u => String(u._id)));
        // Membresía del propio dueño: se conserva mientras una transferencia la pueda necesitar
        const enCurso = new Set(ws.filter(w => (w.transferencia?.a && w.transferencia.expira > new Date()) || w.transferenciaLimpieza?.a).map(w => w._id));
        for (const m of ms) {
            const sobra = !dueno.has(m.workspaceId) || (dueno.get(m.workspaceId) === String(m.usuarioId) && !enCurso.has(m.workspaceId)) || !vivos.has(String(m.usuarioId));
            // rev: si una aceptación la tocó después de esta lectura, no se borra
            if (sobra && (await Miembro.deleteOne({ _id: m._id, rev: m.rev ?? null })).deletedCount) {
                if (dueno.has(m.workspaceId)) await P.liberar(m.workspaceId, 'miembros');
                await Equipo.updateMany({ workspaceId: m.workspaceId, miembros: m.usuarioId }, { $pull: { miembros: m.usuarioId } });
                n++;
            }
        }
        if (ms.length < lote) break;
    }
    return n;
}

/**
 * Academy por Business: el espacio activo donde la cuenta es propietaria o miembro activo con `academy.usar`, cuyo plan
 * vigente incluye `academy` (P.academyVigente exige suscripción asignada o de pago). → { espacio, hasta } o null.
 * `hasta` = fin de la suscripción (null = sin vencimiento). Lo decide el servidor en cada petición de Academy.
 */
async function academyDe(usuarioId) {
    if (!mongoose.isValidObjectId(usuarioId)) return null;
    const [propios, miembros] = await Promise.all([
        Workspace.find({ duenoId: usuarioId, estado: 'activo' }).select('_id').lean(),
        Miembro.find({ usuarioId, estado: 'activo' }).select('workspaceId rol').lean(),
    ]);
    const ids = miembros.filter(m => tiene(m.rol, 'academy.usar')).map(m => m.workspaceId);
    const espacios = [...propios, ...(ids.length ? await Workspace.find({ _id: { $in: ids }, estado: 'activo' }).select('_id').lean() : [])];
    let mejor = null;
    for (const w of espacios) {
        const a = await P.academyVigente(w._id);
        if (!a) continue;
        const hasta = a.hasta ? new Date(a.hasta) : null;
        if (!mejor || (mejor.hasta && (!hasta || hasta > mejor.hasta))) mejor = { espacio: String(w._id), hasta };
    }
    return mejor;
}

module.exports = {
    academyDe,
    ROLES, ASIGNABLES, PERMISOS, ALCANCE_TOTAL, tiene, permisosDe, Miembro, Equipo, Actividad,
    contexto, exigir, operar, espaciosDe, anotar, notificar, duenoUsuario, espacioPropioDescartable,
    listarProyectos, crearProyecto, editarProyecto,
    listarMiembros, invitar, misInvitaciones, responderInvitacion, cambiarRol, quitar, salir,
    listarEquipos, crearEquipo, editarEquipo, eliminarEquipo,
    proponerTransferencia, cancelarTransferencia, responderTransferencia, transferenciaPendiente, misTransferencias,
    actividad, autorizarShieldCloud, alEliminarCuentas, reconciliar, desvincularPublicacionesAjenas, finalizarLimpiezaTransferencia,
    _reintentosLectura: ultimoIntento,
    tomarCupoInvitacion, MAX_INVITACIONES_DIA,
};
