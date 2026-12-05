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
}, { collection: 'business_workspaces', timestamps: true }));

const Proyecto = mongoose.models.BusinessProyecto || mongoose.model('BusinessProyecto', new mongoose.Schema({
    _id:         { type: String, default: id('prj_') },
    workspaceId: { type: String, required: true, index: true },
    nombre:      { type: String, required: true, maxlength: 80 },
    descripcion: { type: String, maxlength: 500, default: '' },
    estado:      { type: String, enum: ['activo', 'archivado'], default: 'activo' },
    recursos:    { type: [mongoose.Schema.Types.ObjectId], default: [] },   // publicaciones (Juego) del dueño
    rev:         { type: Number, default: 0 },
}, { collection: 'business_proyectos', timestamps: true }));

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

/** Crea el espacio si no existe (un desactivado se reactiva; uno suspendido por moderación no). */
async function asegurarWorkspace(u, nombre, actividad) {
    const nuevo = { nombre: nombre || `Espacio de @${u.usuario}`.slice(0, 60), actividad };
    let w;
    try {
        w = await Workspace.findOneAndUpdate({ duenoId: u._id }, { $setOnInsert: nuevo }, { upsert: true, new: true }).lean();
    } catch (e) {
        if (e.code !== 11000) throw e;   // dos peticiones a la vez: el índice único deja una
        w = await Workspace.findOne({ duenoId: u._id }).lean();
    }
    if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Tu espacio Business está suspendido. Escríbenos a soporte.');
    if (w.estado === 'eliminando') throw new ErrorNegocio(409, 'ELIMINANDO', 'Tu espacio se está eliminando. Inténtalo en unos minutos.');
    if (w.estado === 'desactivado') w = await Workspace.findOneAndUpdate({ _id: w._id, estado: 'desactivado' }, { $set: { estado: 'activo' }, $inc: { rev: 1 } }, { new: true }).lean() || await Workspace.findById(w._id).lean();
    return w;
}

const deDueno = duenoId => Workspace.findOne({ duenoId, estado: { $ne: 'eliminando' } }).lean();

/** Cambios del espacio con rev: si otra pestaña guardó antes, 409 con el estado actual. */
async function editarWorkspace(duenoId, cambios) {
    const w = await deDueno(duenoId);
    if (!w) throw new ErrorNegocio(404, 'SIN_ESPACIO', 'Aún no tienes un espacio Business');
    if (w.estado === 'suspendido') throw new ErrorNegocio(403, 'SUSPENDIDO', 'Tu espacio Business está suspendido');
    if (!Number.isInteger(cambios.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del espacio');
    const set = {};
    if ('nombre' in cambios) { const n = limpiarNombre(cambios.nombre); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'El nombre no puede quedar vacío'); set.nombre = n; }
    if ('actividad' in cambios) { if (!ACTIVIDADES.includes(cambios.actividad)) throw new ErrorNegocio(400, 'ACTIVIDAD', 'Actividad no válida'); set.actividad = cambios.actividad; }
    if (cambios.perfil && typeof cambios.perfil === 'object') {
        if ('descripcion' in cambios.perfil) set['perfil.descripcion'] = texto(cambios.perfil.descripcion, 280);
        if ('sitioWeb' in cambios.perfil) { const u = limpiarUrl(cambios.perfil.sitioWeb); if (u === null) throw new ErrorNegocio(400, 'SITIO', 'El sitio web debe ser una dirección https://'); set['perfil.sitioWeb'] = u; }
    }
    if (!Object.keys(set).length) return w;
    const r = await Workspace.findOneAndUpdate({ _id: w._id, rev: cambios.rev, estado: { $in: ['activo', 'desactivado'] } }, { $set: set, $inc: { rev: 1 } }, { new: true }).lean();
    if (!r) throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'Tu espacio cambió en otra pestaña o dispositivo. Revisa los datos actuales.'), { actual: vistaWs(await Workspace.findById(w._id).lean()) });
    return r;
}

/** Elimina el espacio y sus proyectos. Marca primero: un corte a mitad lo termina reconciliar(). */
async function eliminarWorkspace(w) {
    await Workspace.updateOne({ _id: w._id }, { $set: { estado: 'eliminando' } });
    await Proyecto.deleteMany({ workspaceId: w._id });
    await Workspace.deleteOne({ _id: w._id, estado: 'eliminando' });
}

/** Cuentas eliminadas (admin o purga por inactividad): sin datos Business que retener. */
async function alEliminarCuentas(duenoIds) {
    const ws = await Workspace.find({ duenoId: { $in: duenoIds } }).select('_id').lean();
    for (const w of ws) await eliminarWorkspace(w);
    return ws.length;
}

/** Termina eliminaciones interrumpidas y borra espacios huérfanos (dueño inexistente). Idempotente. */
async function reconciliar(Usuario, { lote = 500 } = {}) {
    let n = 0;
    for (const w of await Workspace.find({ estado: 'eliminando' }).select('_id').limit(lote).lean()) { await eliminarWorkspace(w); n++; }
    const ws = await Workspace.find({}).select('_id duenoId').sort({ _id: 1 }).limit(lote * 10).lean();
    const vivos = new Set((await Usuario.find({ _id: { $in: ws.map(w => w.duenoId) } }).select('_id').lean()).map(u => String(u._id)));
    for (const w of ws) if (!vivos.has(String(w.duenoId))) { await eliminarWorkspace(w); n++; }
    // Proyectos sin espacio (corte entre el borrado del espacio y el de sus proyectos no ocurre por el orden, pero se cubre igual)
    const wsIds = await Workspace.distinct('_id');
    const sueltos = await Proyecto.deleteMany({ workspaceId: { $nin: wsIds } });
    return n + (sueltos.deletedCount || 0);
}

// ── Proyectos ──
async function proyectosDe(w, estado) {
    const q = { workspaceId: w._id };
    if (estado === 'activo' || estado === 'archivado') q.estado = estado;
    return Proyecto.find(q).sort({ updatedAt: -1 }).limit(MAX_PROYECTOS).lean();
}

/** Solo publicaciones del propio usuario (por nombre: Juego guarda `usuario`). Lo ajeno se descarta. */
async function recursosPropios(Juego, usuario, ids) {
    if (!Array.isArray(ids)) return [];
    const validos = [...new Set(ids.map(String))].filter(x => mongoose.isValidObjectId(x)).slice(0, MAX_RECURSOS);
    if (!validos.length) return [];
    return (await Juego.find({ _id: { $in: validos }, usuario }).select('_id').lean()).map(j => j._id);
}

async function crearProyecto(w, Juego, usuario, datos) {
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'Activa tu espacio Business para crear proyectos');
    const nombre = texto(datos.nombre, 80);
    if (!nombre) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al proyecto');
    // shortcut: conteo y alta no son atómicos; con muchas altas simultáneas se puede pasar del tope por pocas. Basta como freno anti-abuso.
    if (await Proyecto.countDocuments({ workspaceId: w._id }) >= MAX_PROYECTOS) throw new ErrorNegocio(409, 'LIMITE', `Máximo ${MAX_PROYECTOS} proyectos por espacio`);
    return (await Proyecto.create({ workspaceId: w._id, nombre, descripcion: texto(datos.descripcion, 500), recursos: await recursosPropios(Juego, usuario, datos.recursos) })).toObject();
}

async function editarProyecto(w, Juego, usuario, proyectoId, datos) {
    if (!Number.isInteger(datos.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del proyecto');
    const set = {};
    if ('nombre' in datos) { const n = texto(datos.nombre, 80); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al proyecto'); set.nombre = n; }
    if ('descripcion' in datos) set.descripcion = texto(datos.descripcion, 500);
    if ('recursos' in datos) set.recursos = await recursosPropios(Juego, usuario, datos.recursos);
    if ('estado' in datos) { if (!['activo', 'archivado'].includes(datos.estado)) throw new ErrorNegocio(400, 'ESTADO', 'Estado no válido'); set.estado = datos.estado; }
    const filtro = { _id: String(proyectoId), workspaceId: w._id };   // el espacio del dueño: un proyecto ajeno no existe para él
    const r = await Proyecto.findOneAndUpdate({ ...filtro, rev: datos.rev }, { $set: set, $inc: { rev: 1 } }, { new: true }).lean();
    if (r) return r;
    const actual = await Proyecto.findOne(filtro).lean();
    if (!actual) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Proyecto no encontrado');
    throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'El proyecto cambió en otra pestaña o dispositivo'), { actual: vistaProyecto(actual) });
}

/** Resumen con datos reales del dueño. Lo que no existe aún se informa como no disponible, sin cifras. */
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
            equipos: { estado: 'no_disponible', motivo: 'En desarrollo: invitaciones, roles y permisos por espacio' },
            facturacion: { estado: 'no_disponible', motivo: 'Aún no hay planes Business; nada se cobra' },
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
    if (ESTADOS_WS.includes(estado)) f.estado = estado;
    if (/^ws_[0-9a-f]{24}$/.test(antes)) f._id = { $lt: antes };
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

async function moderar(wsId, accion, { motivo, por }) {
    if (!/^ws_[0-9a-f]{24}$/.test(String(wsId))) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const desde = accion === 'suspender' ? ['activo', 'desactivado'] : ['suspendido'];
    const cambio = accion === 'suspender'
        ? { $set: { estado: 'suspendido', suspension: { motivo: texto(motivo, 300), por, fecha: new Date() } }, $inc: { rev: 1 } }
        : { $set: { estado: 'activo' }, $unset: { suspension: 1 }, $inc: { rev: 1 } };
    if (accion === 'suspender' && !texto(motivo, 300)) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo de la suspensión');
    const r = await Workspace.findOneAndUpdate({ _id: wsId, estado: { $in: desde } }, cambio, { new: true }).lean();
    if (r) return r;
    if (!(await Workspace.exists({ _id: wsId }))) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    throw new ErrorNegocio(409, 'ESTADO', accion === 'suspender' ? 'El espacio ya está suspendido o eliminándose' : 'El espacio no está suspendido');
}

module.exports = {
    estadoGlobal, listarAdmin, moderar,
    Workspace, Proyecto, ErrorNegocio, ACTIVIDADES, MAX_PROYECTOS, MAX_RECURSOS,
    limpiarNombre, limpiarUrl, vistaWs, vistaProyecto, asegurarWorkspace, deDueno, editarWorkspace,
    eliminarWorkspace, alEliminarCuentas, reconciliar, proyectosDe, crearProyecto, editarProyecto, resumen,
};
