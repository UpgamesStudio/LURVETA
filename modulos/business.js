/**
 * Lurveta Business — dominio: espacio Business, proyectos y ciclo de vida.
 * Las rutas (rutas/business.js) solo traducen HTTP; aquí viven modelos y reglas.
 *
 * Reglas:
 *  - El espacio pertenece al _id del usuario (estable ante cambios de nombre). Uno por usuario.
 *  - Editar el espacio o un proyecto exige `rev` (control optimista): dos pestañas no se pisan.
 *  - Nada aquí toca saldo, UpCoins, plan, rol admin, verificación ni publicaciones.
 *  - Eliminar es idempotente y recuperable: primero se marca `eliminando`; `reconciliar()` termina
 *    lo que un corte dejó a medias y borra espacios cuyo dueño ya no existe.
 *  - Espacio desactivado (en pausa) = solo lectura: se consultan proyectos y datos, no se crean ni editan.
 *  - Organización (miembros, equipos, roles): modulos/businessEquipos.js. Planes y límites: modulos/businessPlanes.js.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');

const ACTIVIDADES = ['', 'creador', 'desarrollador', 'startup', 'empresa'];
const ESTADOS_WS = ['activo', 'desactivado', 'suspendido', 'eliminando'];
const MAX_PROYECTOS = 100;          // tope técnico anti-abuso (no es un límite comercial)
const MAX_RECURSOS = 100;           // publicaciones por proyecto

const id = pre => () => pre + crypto.randomBytes(12).toString('hex');   // opaco: no revela orden ni cantidad

const Workspace = mongoose.models.BusinessWorkspace || mongoose.model('BusinessWorkspace', new mongoose.Schema({
    _id:       { type: String, default: id('ws_') },
    duenoId:   { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },   // unique = idempotencia
    nombre:    { type: String, required: true, maxlength: 60 },
    actividad: { type: String, enum: ACTIVIDADES, default: '' },
    estado:    { type: String, enum: ESTADOS_WS, default: 'activo' },
    perfil: {
        descripcion: { type: String, maxlength: 280, default: '' },
        sitioWeb:    { type: String, maxlength: 200, default: '' },
    },
    rev:       { type: Number, default: 0 },
    suspension: { motivo: { type: String, maxlength: 300 }, por: String, fecha: Date },   // solo moderación (panel admin)
    // Contadores atómicos de consumo (businessPlanes.reservar/liberar). Sin default: los espacios anteriores se inicializan con el conteo real.
    uso:       { proyectos: Number, miembros: Number, equipos: Number },
    usoRev:    Number, // generación monotónica del contador; protege de cambios ABA
    usoAt:     Date,   // último cambio de contadores (la reconciliación no los toca si hay altas recientes)
    usoBytes:  Number, // bytes alojados o reservados en R2 (modulos/archivos.js); compartido por todo el espacio, no por miembro
    transferencia: { a: mongoose.Schema.Types.ObjectId, fecha: Date, expira: Date },   // propuesta de cambio de propietario pendiente
    // Recuperación de una transferencia aceptada: se escribe en el MISMO update que el cambio de dueño (a = nuevo, de = anterior)
    transferenciaLimpieza: { a: mongoose.Schema.Types.ObjectId, de: mongoose.Schema.Types.ObjectId, fecha: Date },
    invitacionesDia: { dia: String, n: Number },   // límite diario atómico de invitaciones (día UTC AAAA-MM-DD)
    cerco:     Number, // lo sube cada escritura transaccional del espacio (cerco()): serializa operaciones simultáneas
}, { collection: 'business_workspaces', timestamps: true }));

const Proyecto = mongoose.models.BusinessProyecto || mongoose.model('BusinessProyecto', new mongoose.Schema({
    _id:         { type: String, default: id('prj_') },
    workspaceId: { type: String, required: true, index: true },
    nombre:      { type: String, required: true, maxlength: 80 },
    descripcion: { type: String, maxlength: 500, default: '' },
    estado:      { type: String, enum: ['activo', 'archivado'], default: 'activo' },
    recursos:    { type: [mongoose.Schema.Types.ObjectId], default: [] },   // publicaciones (Juego) del dueño
    creadoPor:   { type: mongoose.Schema.Types.ObjectId },                  // Usuario._id (alcance de desarrolladores)
    rev:         { type: Number, default: 0 },
}, { collection: 'business_proyectos', timestamps: true }));
// Listado paginado por espacio, estado y orden. Con la misma intercalación que la consulta (es, nivel 1):
// con otra, MongoDB no puede usar el índice para las igualdades de texto y recorre la colección entera.
const ES = { locale: 'es', strength: 1 };
for (const orden of [{ updatedAt: -1, _id: -1 }, { createdAt: -1, _id: -1 }, { nombre: 1, _id: 1 }])
    Proyecto.schema.index({ workspaceId: 1, estado: 1, ...orden }, { collation: ES });

// ── Saneado de entrada (lo visible se pinta como texto; tampoco se guarda marcado) ──
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const limpiarNombre = v => texto(v, 60);
function limpiarUrl(v) {
    const s = String(v ?? '').trim();
    if (!s) return '';
    try { const u = new URL(s); return u.protocol === 'https:' && s.length <= 200 ? u.href : null; } catch (_) { return null; }
}

const vistaWs = w => w && { id: w._id, nombre: w.nombre, actividad: w.actividad, estado: w.estado, perfil: { descripcion: w.perfil?.descripcion || '', sitioWeb: w.perfil?.sitioWeb || '' }, rev: w.rev || 0, creado: w.createdAt };
const vistaProyecto = p => ({ id: p._id, nombre: p.nombre, descripcion: p.descripcion, estado: p.estado, recursos: (p.recursos || []).map(String), rev: p.rev || 0, creado: p.createdAt, actualizado: p.updatedAt });

class ErrorNegocio extends Error {
    constructor(status, code, mensaje) { super(mensaje); this.status = status; this.code = code; }
}

// No degradar a escrituras no atómicas: las operaciones sensibles necesitan un replica set o mongos.
// Solo afecta a Business; Personal y las rutas no relacionadas conservan su comportamiento.
async function comprobarTransacciones() {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') throw new ErrorNegocio(503, 'BUSINESS_BD_NO_ATOMICA', 'Esta operación Business requiere una base de datos con transacciones');
}
/**
 * Cerco de una escritura (auditoría Fase C, hallazgos 03/04/06/10–13): dentro de la transacción, la operación toca el
 * documento del espacio con una condición sobre su estado. Dos operaciones simultáneas sobre el mismo espacio (cambio
 * de rol, revocación, pausa, eliminación, plan, alta) chocan en este documento: MongoDB aborta una y withTransaction
 * la repite leyendo lo ya confirmado. No cambia `rev` (las ediciones del espacio con rev no se invalidan).
 */
const cerco = (wsId, filtro, session) => Workspace.findOneAndUpdate({ _id: wsId, ...filtro }, { $inc: { cerco: 1 } }, { session, returnDocument: 'after', timestamps: false }).lean();
/** Por qué no pasó el cerco, con el mismo código que daría una petición nueva. */
async function motivoCerco(wsId, session) {
    const w = await Workspace.findById(wsId).select('estado transferenciaLimpieza').session(session || null).lean();
    if (!w || w.estado === 'eliminando') return new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    if (w.estado === 'suspendido') return new ErrorNegocio(403, 'SUSPENDIDO', 'Este espacio Business está suspendido');
    if (w.transferenciaLimpieza?.a) return new ErrorNegocio(409, 'TRANSFERENCIA_EN_CURSO', 'Estamos terminando la transferencia de propiedad de este espacio. Vuelve a intentarlo en unos segundos.');
    return new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio está en pausa: solo lectura');
}

/**
 * Cursor compuesto «fecha ISO|id» (hallazgos 25–28): dos registros con la misma fecha no se pierden ni se repiten
 * entre páginas. Una fecha sola (clientes anteriores) sigue funcionando. `esId` valida el id antes de consultarlo.
 */
function filtroCursor(antes, campo, esId = x => /^[\w-]{1,40}$/.test(x)) {
    if (typeof antes !== 'string' || antes.length > 80) return null;
    const [f, id] = antes.split('|'), d = new Date(f);
    if (isNaN(d)) return null;
    return id && esId(id) ? { $or: [{ [campo]: { $lt: d } }, { [campo]: d, _id: { $lt: id } }] } : { [campo]: { $lt: d } };
}

async function transaccion(fn) {
    await comprobarTransacciones();
    const session = await mongoose.startSession();
    try { return await session.withTransaction(() => fn(session), { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }); }
    finally { await session.endSession(); }
}

/**
 * Crea el espacio si no existe (un desactivado se reactiva; uno suspendido por moderación no). `info` indica qué
 * cambió (creado/reactivado) para poder deshacerlo si la operación que lo pidió termina rechazada (hallazgo 11).
 */
async function asegurarWorkspace(u, nombre, actividad, info = {}) {
    const nuevo = { nombre: nombre || `Espacio de @${u.usuario}`.slice(0, 60), actividad, uso: { proyectos: 0, miembros: 0, equipos: 0 } };
    let w;
    try {
        const r = await Workspace.findOneAndUpdate({ duenoId: u._id }, { $setOnInsert: nuevo }, { upsert: true, returnDocument: 'after', includeResultMetadata: true });
        w = r.value?.toObject ? r.value.toObject() : r.value;
        if (!r.lastErrorObject?.updatedExisting) info.creado = w._id;
    } catch (e) {
        if (e.code !== 11000) throw e;   // dos peticiones a la vez: el índice único deja una
        w = await Workspace.findOne({ duenoId: u._id }).lean();
    }
    if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Tu espacio Business está suspendido. Escríbenos a soporte.');
    if (w.estado === 'eliminando') throw new ErrorNegocio(409, 'ELIMINANDO', 'Tu espacio se está eliminando. Inténtalo en unos minutos.');
    if (w.estado === 'desactivado') {
        const r = await Workspace.findOneAndUpdate({ _id: w._id, estado: 'desactivado' }, { $set: { estado: 'activo' }, $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
        if (r) info.reactivado = { id: r._id, rev: r.rev };
        w = r || await Workspace.findById(w._id).lean();
    }
    return w;
}

/** Deshace asegurarWorkspace() solo si nadie tocó el espacio desde entonces (condición por rev y uso). */
async function deshacerAsegurar(info) {
    if (info.creado) await Workspace.deleteOne({ _id: info.creado, rev: 0, 'uso.proyectos': 0, 'uso.miembros': 0, 'uso.equipos': 0 });
    if (info.reactivado) await Workspace.updateOne({ _id: info.reactivado.id, rev: info.reactivado.rev, estado: 'activo' }, { $set: { estado: 'desactivado' }, $inc: { rev: 1 } });
}

const deDueno = duenoId => Workspace.findOne({ duenoId, estado: { $ne: 'eliminando' } }).lean();

/** Cambios del espacio con rev: si otra pestaña guardó antes, 409 con el estado actual. Solo con el espacio activo. */
async function editarWorkspace(w, cambios, session = null) {
    if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Tu espacio Business está suspendido');
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio está en pausa: solo lectura');
    if (!Number.isInteger(cambios.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del espacio');
    const set = {};
    if ('nombre' in cambios) { const n = limpiarNombre(cambios.nombre); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'El nombre no puede quedar vacío'); set.nombre = n; }
    if ('actividad' in cambios) { if (!ACTIVIDADES.includes(cambios.actividad)) throw new ErrorNegocio(400, 'ACTIVIDAD', 'Actividad no válida'); set.actividad = cambios.actividad; }
    if (cambios.perfil && typeof cambios.perfil === 'object') {
        if ('descripcion' in cambios.perfil) set['perfil.descripcion'] = texto(cambios.perfil.descripcion, 280);
        if ('sitioWeb' in cambios.perfil) { const u = limpiarUrl(cambios.perfil.sitioWeb); if (u === null) throw new ErrorNegocio(400, 'SITIO', 'El sitio web debe ser una dirección https://'); set['perfil.sitioWeb'] = u; }
    }
    if (!Object.keys(set).length) return w;
    const r = await Workspace.findOneAndUpdate({ _id: w._id, rev: cambios.rev, estado: 'activo' }, { $set: set, $inc: { rev: 1 } }, { returnDocument: 'after', session }).lean();
    if (!r) throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'Tu espacio cambió en otra pestaña o dispositivo. Revisa los datos actuales.'), { actual: vistaWs(await Workspace.findById(w._id).session(session).lean()) });
    return r;
}

// Colecciones que cuelgan del espacio (se registran al cargar sus módulos)
// Suscripción y facturación las trata businessPlanes.alEliminarEspacio (retención de evidencia financiera)
const HIJOS = ['BusinessMiembro', 'BusinessEquipo', 'BusinessActividad'];

/** Marca el espacio para eliminar. Desde el propietario solo si está activo o en pausa (no suspendido ni ya eliminándose). */
async function marcarEliminacion(w, { propietario = false } = {}) {
    const filtro = { _id: w._id, ...(propietario ? { duenoId: w.duenoId, rev: w.rev, 'transferenciaLimpieza.a': { $exists: false }, estado: { $in: ['activo', 'desactivado'] } } : {}) };
    const r = await Workspace.updateOne(filtro, { $set: { estado: 'eliminando' }, $unset: { transferencia: 1 }, $inc: { rev: 1 } });
    if (propietario && !r.matchedCount) throw new ErrorNegocio(409, 'ESTADO', 'El espacio cambió de estado mientras tanto. Recarga e inténtalo de nuevo.');
}

/** Elimina el espacio y todo lo que cuelga de él. Marca primero: un corte a mitad lo termina reconciliar(). */
async function eliminarWorkspace(w, { marcado = false } = {}) {
    if (!marcado) await marcarEliminacion(w);
    await Proyecto.deleteMany({ workspaceId: w._id });
    await require('./businessPlanes').alEliminarEspacio(w._id);
    await require('./archivos').alEliminarEspacio(w._id);   // dejan de entregarse ya; el mantenimiento borra los objetos de R2
    for (const m of HIJOS) if (mongoose.models[m]) await mongoose.models[m].deleteMany({ workspaceId: w._id });
    await Workspace.deleteOne({ _id: w._id, estado: 'eliminando' });
}

/** Cuentas eliminadas (admin o purga por inactividad): sin datos Business que retener. */
async function alEliminarCuentas(duenoIds) {
    const ws = await Workspace.find({ duenoId: { $in: duenoIds } }).select('_id').lean();
    for (const w of ws) await eliminarWorkspace(w);
    await require('./businessEquipos').alEliminarCuentas(duenoIds);   // también sus membresías en espacios ajenos
    return ws.length;
}

/**
 * Termina eliminaciones interrumpidas, borra espacios huérfanos (dueño inexistente) y proyectos sin espacio, y
 * corrige contadores que un corte dejó altos. Recorre TODO por páginas de `lote` (memoria acotada). Idempotente.
 */
async function reconciliar(Usuario, { lote = 500 } = {}) {
    const P = require('./businessPlanes');
    let n = 0;
    for (;;) {
        const ws = await Workspace.find({ estado: 'eliminando' }).select('_id').limit(lote).lean();
        for (const w of ws) { await eliminarWorkspace(w, { marcado: true }); n++; }
        if (ws.length < lote) break;
    }
    let ultimo = '';
    for (;;) {
        const ws = await Workspace.find(ultimo ? { _id: { $gt: ultimo } } : {}).select('_id duenoId uso estado').sort({ _id: 1 }).limit(lote).lean();
        if (!ws.length) break;
        ultimo = ws[ws.length - 1]._id;
        const vivos = new Set((await Usuario.find({ _id: { $in: ws.map(w => w.duenoId) } }).select('_id').lean()).map(u => String(u._id)));
        for (const w of ws) {
            if (!vivos.has(String(w.duenoId))) { await eliminarWorkspace(w); n++; }
            else if (await P.recalcularUso(w)) n++;
        }
        if (ws.length < lote) break;
    }
    // Proyectos sin espacio: el servidor de base de datos cruza ambas colecciones; solo viajan los ids huérfanos.
    const sueltos = await Proyecto.aggregate([
        { $group: { _id: '$workspaceId' } },
        { $lookup: { from: Workspace.collection.name, localField: '_id', foreignField: '_id', as: 'w' } },
        { $match: { w: { $size: 0 } } }, { $limit: lote },
    ]);
    if (sueltos.length) n += (await Proyecto.deleteMany({ workspaceId: { $in: sueltos.map(x => x._id) } })).deletedCount || 0;
    // Suscripciones sin espacio (hallazgo 04: un cambio de plan anterior al cerco pudo llegar tras la eliminación):
    // se tratan como al eliminar el espacio, conservando la evidencia financiera.
    const subsSueltas = await P.Suscripcion.aggregate([
        { $lookup: { from: Workspace.collection.name, localField: 'workspaceId', foreignField: '_id', as: 'w' } },
        { $match: { w: { $size: 0 } } }, { $project: { workspaceId: 1 } }, { $limit: lote },
    ]);
    for (const s of subsSueltas) { await P.alEliminarEspacio(s.workspaceId); n++; }
    return n;
}

// ── Proyectos ──
/** Solo publicaciones del propio usuario (por nombre: Juego guarda `usuario`). Lo ajeno se descarta. */
async function recursosPropios(Juego, usuario, ids, session = null) {
    if (!Array.isArray(ids)) return [];
    const validos = [...new Set(ids.map(String))].filter(x => mongoose.isValidObjectId(x));
    // Hallazgo 05: antes se recortaba en silencio a 100 y un proyecto perdía publicaciones al guardar
    if (validos.length > MAX_RECURSOS) throw new ErrorNegocio(400, 'RECURSOS', `Un proyecto admite hasta ${MAX_RECURSOS} publicaciones`);
    if (!validos.length) return [];
    return (await Juego.find({ _id: { $in: validos }, usuario }).select('_id').session(session).lean()).map(j => j._id);
}

/** Con `session` (operación con cerco de businessEquipos.operar) se reserva y crea en ella; sin ella, en su propia transacción. */
async function crearProyecto(w, Juego, usuario, datos, creadoPor, session = null) {
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'Activa tu espacio Business para crear proyectos');
    const nombre = texto(datos.nombre, 80);
    if (!nombre) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al proyecto');
    const P = require('./businessPlanes');
    // La reserva y el alta se confirman juntas, o ninguna. No queda una reserva temporal abandonada.
    const alta = async s => {
        const recursos = await recursosPropios(Juego, usuario, datos.recursos, s);
        await P.reservar(w, 'proyectos', 1, { session: s });
        return (await Proyecto.create([{ workspaceId: w._id, nombre, descripcion: texto(datos.descripcion, 500), recursos, creadoPor }], { session: s }))[0].toObject();
    };
    return session ? alta(session) : transaccion(alta);
}

async function editarProyecto(w, Juego, usuario, proyectoId, datos, session = null) {
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio está en pausa: sus proyectos son de solo lectura');
    if (!Number.isInteger(datos.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del proyecto');
    const set = {};
    if ('nombre' in datos) { const n = texto(datos.nombre, 80); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al proyecto'); set.nombre = n; }
    if ('descripcion' in datos) set.descripcion = texto(datos.descripcion, 500);
    if ('recursos' in datos) set.recursos = await recursosPropios(Juego, usuario, datos.recursos, session);
    if ('estado' in datos) { if (!['activo', 'archivado'].includes(datos.estado)) throw new ErrorNegocio(400, 'ESTADO', 'Estado no válido'); set.estado = datos.estado; }
    const filtro = { _id: String(proyectoId), workspaceId: w._id };   // el espacio del dueño: un proyecto ajeno no existe para él
    const r = await Proyecto.findOneAndUpdate({ ...filtro, rev: datos.rev }, { $set: set, $inc: { rev: 1 } }, { returnDocument: 'after', session }).lean();
    if (r) return r;
    const actual = await Proyecto.findOne(filtro).session(session).lean();
    if (!actual) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Proyecto no encontrado');
    throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'El proyecto cambió en otra pestaña o dispositivo'), { actual: vistaProyecto(actual) });
}

/** Resumen con datos reales del dueño. Lo que no existe aún se informa como no disponible, sin cifras.
 *  El estado de los cobros lo añade la ruta desde businessPlanes.estadoCobros() (única fuente; este módulo no lo conoce). */
async function resumen(w, Juego, usuario) {
    const [porEstado, alertas, proyectos] = await Promise.all([
        Juego.aggregate([{ $match: { usuario } }, { $group: { _id: '$status', n: { $sum: 1 }, descargas: { $sum: '$descargasEfectivas' }, likes: { $sum: '$likesCount' } } }]),
        Juego.find({ usuario, $or: [{ linkStatus: { $in: ['caido', 'revision'] } }, { reportes: { $gt: 0 } }] }).select('_id title linkStatus reportes').limit(20).lean(),
        Proyecto.aggregate([{ $match: { workspaceId: w._id } }, { $group: { _id: '$estado', n: { $sum: 1 } } }]),
    ]);
    const pub = { total: 0, aprobadas: 0, pendientes: 0, rechazadas: 0, privadas: 0, descargas: 0, likes: 0 };
    for (const g of porEstado) {
        pub.total += g.n; pub.descargas += g.descargas || 0; pub.likes += g.likes || 0;
        if (g._id === 'aprobado') pub.aprobadas += g.n; else if (g._id === 'pendiente' || g._id === 'pending') pub.pendientes += g.n;
        else if (g._id === 'rechazado') pub.rechazadas += g.n; else if (g._id === 'privado') pub.privadas += g.n;
    }
    const prj = { activos: 0, archivados: 0 };
    for (const g of proyectos) prj[g._id === 'archivado' ? 'archivados' : 'activos'] = g.n;
    return {
        proyectos: prj,
        publicaciones: pub,
        alertas: alertas.map(j => ({ tipo: j.linkStatus === 'caido' ? 'enlace_caido' : j.linkStatus === 'revision' ? 'enlace_revision' : 'reportes', publicacion: { id: String(j._id), titulo: j.title }, reportes: j.reportes || 0 })),
        servicios: {
            shieldCloud: { estado: 'no_disponible', motivo: 'Faltan requisitos de seguridad previos; aún no protege proyectos' },
            equipos: { estado: 'disponible', motivo: 'Invita a personas con su cuenta de Lurveta y asígnales un rol' },
        },
    };
}

// ── Administración (panel admin; permisos y auditoría los pone verificarAdmin) ──
async function estadoGlobal() {
    const [porEstado, proyectos] = await Promise.all([Workspace.aggregate([{ $group: { _id: '$estado', n: { $sum: 1 } } }]), Proyecto.estimatedDocumentCount()]);
    const espacios = Object.fromEntries(ESTADOS_WS.map(e => [e, 0]));
    for (const g of porEstado) espacios[g._id] = g.n;
    return { espacios, proyectos };
}

/** Lista para moderación: sin datos de contacto ni perfil privado; dueño por nombre de usuario. */
async function listarAdmin(Usuario, { q = '', estado = '', antes = '' } = {}) {
    const f = {};
    if (typeof estado === 'string' && ESTADOS_WS.includes(estado)) f.estado = estado;
    // Solo textos: `?antes[]=ws_…` llega como array y String(array) pasaría la expresión regular
    if (typeof antes === 'string' && /^ws_[0-9a-f]{24}$/.test(antes)) f._id = { $lt: antes };
    const busca = texto(q, 60);
    if (busca) {
        const re = new RegExp(busca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const duenos = await Usuario.find({ usuario: re }).select('_id').limit(50).lean();
        f.$or = [{ nombre: re }, { duenoId: { $in: duenos.map(u => u._id) } }];
    }
    const ws = await Workspace.find(f).sort({ _id: -1 }).limit(50).lean();
    const [users, conteos] = await Promise.all([
        Usuario.find({ _id: { $in: ws.map(w => w.duenoId) } }).select('usuario').lean(),
        Proyecto.aggregate([{ $match: { workspaceId: { $in: ws.map(w => w._id) } } }, { $group: { _id: '$workspaceId', n: { $sum: 1 } } }]),
    ]);
    const nombre = new Map(users.map(u => [String(u._id), u.usuario])), n = new Map(conteos.map(c => [c._id, c.n]));
    return ws.map(w => ({ id: w._id, nombre: w.nombre, actividad: w.actividad, estado: w.estado, dueno: nombre.get(String(w.duenoId)) || null, proyectos: n.get(w._id) || 0, suspension: w.suspension?.fecha ? w.suspension : null, creado: w.createdAt }));
}

/** Ficha para moderación: datos del espacio, organización, plan y actividad reciente (sin datos de contacto). */
async function detalleAdmin(Usuario, wsId) {
    if (!/^ws_[0-9a-f]{24}$/.test(String(wsId))) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const w = await Workspace.findById(wsId).lean();
    if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const E = require('./businessEquipos'), P = require('./businessPlanes');
    const [dueno, roles, equipos, proyectos, cap, act, mov, suscripcion] = await Promise.all([
        Usuario.findById(w.duenoId).select('usuario').lean(),
        E.Miembro.aggregate([{ $match: { workspaceId: w._id } }, { $group: { _id: { rol: '$rol', estado: '$estado' }, n: { $sum: 1 } } }]),
        E.Equipo.countDocuments({ workspaceId: w._id }),
        Proyecto.aggregate([{ $match: { workspaceId: w._id } }, { $group: { _id: '$estado', n: { $sum: 1 } } }]),
        P.capacidades(w),
        E.Actividad.find({ workspaceId: w._id }).sort({ fecha: -1 }).limit(20).lean(),
        P.historial(w._id, null, { admin: true }),
        P.registro(w._id),
    ]);
    const actores = new Map((await Usuario.find({ _id: { $in: act.map(a => a.actorId).filter(Boolean) } }).select('usuario').lean()).map(u => [String(u._id), u.usuario]));
    return {
        ...vistaWs(w), dueno: dueno?.usuario || null, suspension: w.suspension?.fecha ? w.suspension : null, finalizandoTransferencia: !!w.transferenciaLimpieza?.a,
        miembros: roles.map(r => ({ rol: r._id.rol, estado: r._id.estado, n: r.n })), equipos,
        proyectos: Object.fromEntries(proyectos.map(p => [p._id, p.n])),
        capacidades: cap, facturacion: mov, suscripcion,   // `suscripcion` lleva rev para asignar/revocar con control de concurrencia
        actividad: act.map(a => ({ accion: a.accion, actor: actores.get(String(a.actorId)) || null, objetivo: a.objetivo?.nombre || '', detalle: a.detalle || '', fecha: a.fecha })),
    };
}

async function moderar(wsId, accion, { motivo, por }) {
    if (!/^ws_[0-9a-f]{24}$/.test(String(wsId))) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const desde = accion === 'suspender' ? ['activo', 'desactivado'] : ['suspendido'];
    const cambio = accion === 'suspender'
        ? { $set: { estado: 'suspendido', suspension: { motivo: texto(motivo, 300), por, fecha: new Date() } }, $inc: { rev: 1 } }
        : { $set: { estado: 'activo' }, $unset: { suspension: 1 }, $inc: { rev: 1 } };
    if (accion === 'suspender' && !texto(motivo, 300)) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo de la suspensión');
    const r = await Workspace.findOneAndUpdate({ _id: wsId, estado: { $in: desde } }, cambio, { returnDocument: 'after' }).lean();
    if (r) return r;
    if (!(await Workspace.exists({ _id: wsId }))) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    throw new ErrorNegocio(409, 'ESTADO', accion === 'suspender' ? 'El espacio ya está suspendido o eliminándose' : 'El espacio no está suspendido');
}

module.exports = {
    estadoGlobal, listarAdmin, detalleAdmin, moderar,
    Workspace, Proyecto, ErrorNegocio, comprobarTransacciones, transaccion, cerco, motivoCerco, filtroCursor, ACTIVIDADES, MAX_PROYECTOS, MAX_RECURSOS,
    limpiarNombre, limpiarUrl, vistaWs, vistaProyecto, asegurarWorkspace, deshacerAsegurar, deDueno, editarWorkspace,
    marcarEliminacion, eliminarWorkspace, alEliminarCuentas, reconciliar, crearProyecto, editarProyecto, resumen,
};
// Después de exportar (dependencia circular resuelta): registra los modelos hijos para cascada y reconciliación.
require('./businessPlanes');
require('./businessEquipos');
