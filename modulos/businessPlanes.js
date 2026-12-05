/**
 * Lurveta Business — planes, capacidades (entitlements), suscripciones, consumo e historial de facturación.
 *
 * Reglas:
 *  - Las capacidades se resuelven SIEMPRE en el servidor a partir del espacio (su suscripción vigente o el plan
 *    base). La experiencia Personal/Business no autoriza nada; el navegador no envía plan ni límites.
 *  - Ningún precio es comercial hasta que el propietario lo apruebe: un plan con importe solo puede quedar en
 *    borrador mientras BUSINESS_BILLING_ENABLED no sea '1', y aun así no hay cobro conectado (409/501 explícitos).
 *  - Nada aquí toca saldo, UpCoins, Premium, pases ni Academy.
 *  - Límites atómicos: el contador `uso.<recurso>` del espacio se incrementa con un filtro condicional, así que dos
 *    altas simultáneas no superan el límite. Un corte entre la reserva y el alta deja el contador alto (nunca bajo);
 *    `recalcularUso()` lo corrige en la reconciliación.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const B = require('./business');
const { ErrorNegocio, Workspace } = B;

const cobrosHabilitados = (env = process.env) => env.BUSINESS_BILLING_ENABLED === '1';
// Shield Cloud no es un servicio operativo: ningún plan lo activa hasta cumplir docs/shield/cloud-amenazas.md.
const SHIELD_CLOUD_OPERATIVO = false;

const RECURSOS = ['proyectos', 'miembros', 'equipos'];
const FUNCIONES = {
    analiticaAvanzada: 'Analítica avanzada',
    herramientasPro: 'Herramientas profesionales',
    shieldCloud: 'Shield Cloud (cuando exista el servicio)',
};
const RANGOS = { proyectos: [1, 1000], miembros: [0, 500], equipos: [0, 200], analiticaDias: [7, 365] };
// Plan base: sin precio, siempre disponible. Sus límites son topes técnicos anti-abuso, configurables desde el
// panel admin; no son una decisión comercial (ver docs/business/PROGRESO.md → decisiones pendientes).
const BASE = Object.freeze({
    _id: 'base', nombre: 'Business base', descripcion: 'Incluido con tu cuenta, sin costo.', estado: 'activo', precio: null,
    limites: { proyectos: B.MAX_PROYECTOS, miembros: 10, equipos: 10, analiticaDias: 90 },
    funciones: { analiticaAvanzada: false, herramientasPro: false, shieldCloud: false },
});

const Plan = mongoose.models.BusinessPlan || mongoose.model('BusinessPlan', new mongoose.Schema({
    _id:         { type: String },                       // slug legible: base, equipo-anual…
    nombre:      { type: String, required: true, maxlength: 60 },
    descripcion: { type: String, maxlength: 300, default: '' },
    estado:      { type: String, enum: ['borrador', 'activo', 'retirado'], default: 'borrador' },
    precio:      { importe: { type: Number, default: null }, moneda: { type: String, enum: ['USD', 'UC'], default: 'USD' }, periodo: { type: String, enum: ['mes', 'año'], default: 'mes' } },
    limites:     { proyectos: Number, miembros: Number, equipos: Number, analiticaDias: Number },
    funciones:   { analiticaAvanzada: Boolean, herramientasPro: Boolean, shieldCloud: Boolean },
    rev:         { type: Number, default: 0 },
    actualizadoPor: String,
}, { collection: 'business_planes', timestamps: true }));

const Suscripcion = mongoose.models.BusinessSuscripcion || mongoose.model('BusinessSuscripcion', new mongoose.Schema({
    _id:            { type: String, default: () => 'sub_' + crypto.randomBytes(12).toString('hex') },
    workspaceId:    { type: String, required: true, unique: true },   // una suscripción vigente por espacio; el historial va en Movimiento
    planId:         { type: String, required: true },
    estado:         { type: String, enum: ['activa', 'cancelada', 'vencida'], default: 'activa' },   // cancelada = no renueva, sigue hasta `fin`
    origen:         { type: String, enum: ['propietario', 'admin', 'proveedor'], required: true },
    inicio:         { type: Date, default: Date.now },
    fin:            { type: Date, default: null },        // null = sin vencimiento
    renovacionAuto: { type: Boolean, default: false },
    motivo:         { type: String, maxlength: 300, default: '' },
    rev:            { type: Number, default: 0 },
}, { collection: 'business_suscripciones', timestamps: true }));
Suscripcion.schema.index({ estado: 1, fin: 1 });

// Historial de facturación: solo eventos reales. Sin cobros activos, `importe` es null o 0.
const Movimiento = mongoose.models.BusinessMovimiento || mongoose.model('BusinessMovimiento', new mongoose.Schema({
    workspaceId: { type: String, required: true },
    tipo:        { type: String, enum: ['alta', 'cambio', 'renovacion', 'cancelacion', 'reanudacion', 'vencimiento', 'asignacion', 'revocacion'], required: true },
    planId:      { type: String, required: true },
    importe:     { type: Number, default: null },
    moneda:      { type: String, default: '' },
    por:         { type: String, default: '' },
    detalle:     { type: String, maxlength: 300, default: '' },
    fecha:       { type: Date, default: Date.now },
}, { collection: 'business_facturacion' }));
Movimiento.schema.index({ workspaceId: 1, fecha: -1 });

const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const conPrecio = p => !!(p?.precio && Number(p.precio.importe) > 0);

async function asegurarBase() {
    await Plan.updateOne({ _id: 'base' }, { $setOnInsert: { ...BASE, rev: 0 } }, { upsert: true }).catch(e => { if (e.code !== 11000) throw e; });
}
async function planBase() { return (await Plan.findById('base').lean()) || BASE; }

function vistaPlan(p, { admin = false } = {}) {
    if (!p) return null;
    const v = {
        id: p._id, nombre: p.nombre, descripcion: p.descripcion || '', estado: p.estado,
        precio: conPrecio(p) ? { importe: p.precio.importe, moneda: p.precio.moneda, periodo: p.precio.periodo } : null,
        limites: { ...BASE.limites, ...(p.limites || {}) },
        funciones: Object.fromEntries(Object.keys(FUNCIONES).map(k => [k, !!p.funciones?.[k]])),
    };
    if (admin) Object.assign(v, { rev: p.rev || 0, actualizadoPor: p.actualizadoPor || '', actualizado: p.updatedAt });
    return v;
}

/** Plan vigente del espacio: su suscripción si está en vigor y el plan existe; si no, el base. */
async function vigente(wsId) {
    const sub = await Suscripcion.findOne({ workspaceId: wsId }).lean();
    const enVigor = sub && ['activa', 'cancelada'].includes(sub.estado) && (!sub.fin || sub.fin > new Date());
    const plan = enVigor ? await Plan.findOne({ _id: sub.planId, estado: { $ne: 'borrador' } }).lean() : null;   // un plan retirado mantiene a sus suscriptores hasta `fin`
    return { plan: plan || await planBase(), sub: plan ? sub : null, ultima: sub || null };
}

const vistaSub = s => s && { plan: s.planId, estado: s.estado, origen: s.origen, inicio: s.inicio, fin: s.fin, renovacionAuto: !!s.renovacionAuto };

/** Capacidades del espacio (lo que el backend permite). `uso` sale del contador atómico. */
async function capacidades(w) {
    const { plan, sub } = await vigente(w._id);
    const v = vistaPlan(plan);
    v.funciones.shieldCloud = v.funciones.shieldCloud && SHIELD_CLOUD_OPERATIVO;
    const uso = await asegurarUso(w);
    return { plan: { id: v.id, nombre: v.nombre }, suscripcion: vistaSub(sub), limites: v.limites, funciones: v.funciones, uso, vigencia: { desde: sub?.inicio || null, hasta: sub?.fin || null } };
}

async function contarReal(wsId) {
    const M = mongoose.models.BusinessMiembro, E = mongoose.models.BusinessEquipo;
    const [proyectos, miembros, equipos] = await Promise.all([
        B.Proyecto.countDocuments({ workspaceId: wsId }),
        M ? M.countDocuments({ workspaceId: wsId }) : 0,   // activos + invitaciones pendientes: ambos ocupan plaza
        E ? E.countDocuments({ workspaceId: wsId }) : 0,
    ]);
    return { proyectos, miembros, equipos };
}

/** Espacios creados antes de los contadores: se inicializan una vez con el conteo real. */
async function asegurarUso(w) {
    if (RECURSOS.every(r => Number.isInteger(w.uso?.[r]))) return { ...w.uso };
    const real = await contarReal(w._id);
    await Workspace.updateOne({ _id: w._id, 'uso.proyectos': { $exists: false } }, { $set: { uso: real } });
    const fresco = await Workspace.findById(w._id).select('uso').lean();
    return { ...real, ...(fresco?.uso || {}) };
}

const MENSAJE_LIMITE = { proyectos: 'Llegaste al máximo de proyectos de tu plan', miembros: 'Llegaste al máximo de miembros e invitaciones de tu plan', equipos: 'Llegaste al máximo de equipos de tu plan' };

/** Reserva n unidades de un recurso con un único update condicional (atómico frente a altas simultáneas). */
async function reservar(w, recurso, n = 1) {
    const { limites } = await capacidades(w);
    const lim = limites[recurso];
    const r = await Workspace.updateOne({ _id: w._id, estado: 'activo', [`uso.${recurso}`]: { $lte: lim - n } }, { $inc: { [`uso.${recurso}`]: n }, $set: { usoAt: new Date() } }, { timestamps: false });
    if (r.modifiedCount) return;
    const actual = await Workspace.findById(w._id).select('estado').lean();
    if (!actual || actual.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo; no se pueden hacer cambios');
    throw Object.assign(new ErrorNegocio(409, 'LIMITE', `${MENSAJE_LIMITE[recurso]} (${lim}).`), { limite: lim });
}

async function liberar(wsId, recurso, n = 1) {
    if (n > 0) await Workspace.updateOne({ _id: wsId, [`uso.${recurso}`]: { $gte: n } }, { $inc: { [`uso.${recurso}`]: -n }, $set: { usoAt: new Date() } }, { timestamps: false });
}

/**
 * Corrige contadores que quedaron altos por un corte (reserva sin alta). Solo baja, y solo si los contadores llevan
 * 5 min sin cambios y siguen igual que al leerlos: no compite con altas en curso.
 */
async function recalcularUso(w) {
    if (!w.uso) return false;
    const real = await contarReal(w._id);
    const set = {}, filtro = { _id: w._id, $or: [{ usoAt: { $exists: false } }, { usoAt: { $lte: new Date(Date.now() - 5 * 60e3) } }] };
    for (const r of RECURSOS) if (Number.isInteger(w.uso[r]) && w.uso[r] > real[r]) { set[`uso.${r}`] = real[r]; filtro[`uso.${r}`] = w.uso[r]; }
    if (!Object.keys(set).length) return false;
    return (await Workspace.updateOne(filtro, { $set: set }, { timestamps: false })).modifiedCount > 0;
}

// ── Catálogo (panel admin) ──
function validarPlan(datos, { nuevo }) {
    const set = {};
    if (nuevo) {
        const id = String(datos.id || '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(id) || id === 'base') throw new ErrorNegocio(400, 'ID', 'El identificador debe tener 3–30 letras minúsculas, números o guiones (y no ser «base»)');
        set._id = id;
    }
    if (nuevo || 'nombre' in datos) { const n = texto(datos.nombre, 60); if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'Ponle un nombre al plan'); set.nombre = n; }
    if ('descripcion' in datos) set.descripcion = texto(datos.descripcion, 300);
    if (datos.limites && typeof datos.limites === 'object') {
        for (const [k, [min, max]] of Object.entries(RANGOS)) {
            if (!(k in datos.limites)) continue;
            const v = Number(datos.limites[k]);
            if (!Number.isInteger(v) || v < min || v > max) throw new ErrorNegocio(400, 'LIMITES', `El límite de ${k} debe ser un entero entre ${min} y ${max}`);
            set[`limites.${k}`] = v;
        }
    }
    if (datos.funciones && typeof datos.funciones === 'object')
        for (const k of Object.keys(FUNCIONES)) if (k in datos.funciones) set[`funciones.${k}`] = datos.funciones[k] === true;
    if ('precio' in datos) {
        const p = datos.precio;
        if (p === null || p === undefined || p === '') set.precio = { importe: null, moneda: 'USD', periodo: 'mes' };
        else {
            const importe = p.importe === null || p.importe === '' ? null : Number(p.importe);
            if (importe !== null && (!Number.isFinite(importe) || importe < 0 || importe > 100000)) throw new ErrorNegocio(400, 'PRECIO', 'Importe no válido');
            if (!['USD', 'UC'].includes(p.moneda || 'USD')) throw new ErrorNegocio(400, 'PRECIO', 'Moneda no válida');
            if (!['mes', 'año'].includes(p.periodo || 'mes')) throw new ErrorNegocio(400, 'PRECIO', 'Periodo no válido');
            set.precio = { importe: importe === null ? null : Math.round(importe * 100) / 100, moneda: p.moneda || 'USD', periodo: p.periodo || 'mes' };
        }
    }
    if ('estado' in datos) {
        if (!['borrador', 'activo', 'retirado'].includes(datos.estado)) throw new ErrorNegocio(400, 'ESTADO', 'Estado no válido');
        set.estado = datos.estado;
    }
    return set;
}

function comprobarEstado(final) {
    if (final.estado === 'activo' && conPrecio(final) && !cobrosHabilitados())
        throw new ErrorNegocio(409, 'COBROS_DESACTIVADOS', 'Los cobros Business están desactivados: un plan con precio solo puede quedar en borrador hasta que se aprueben las condiciones comerciales');
}

async function listarPlanes({ admin = false } = {}) {
    await asegurarBase();
    const ps = await Plan.find(admin ? {} : { estado: 'activo' }).sort({ createdAt: 1 }).lean();
    return ps.map(p => vistaPlan(p, { admin }));
}

async function crearPlan(datos, por) {
    const set = validarPlan(datos || {}, { nuevo: true });
    const final = { ...set, precio: set.precio || null, estado: set.estado || 'borrador' };
    comprobarEstado(final);
    const limites = { ...BASE.limites }, funciones = { ...BASE.funciones };
    for (const [k, v] of Object.entries(set)) { if (k.startsWith('limites.')) limites[k.slice(8)] = v; if (k.startsWith('funciones.')) funciones[k.slice(10)] = v; }
    try {
        return (await Plan.create({ _id: set._id, nombre: set.nombre, descripcion: set.descripcion || '', estado: final.estado, precio: set.precio || { importe: null }, limites, funciones, actualizadoPor: por })).toObject();
    } catch (e) {
        if (e.code === 11000) throw new ErrorNegocio(409, 'EXISTE', 'Ya existe un plan con ese identificador');
        throw e;
    }
}

async function editarPlan(id, datos, por) {
    await asegurarBase();
    const p = await Plan.findById(String(id)).lean();
    if (!p) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Plan no encontrado');
    if (!Number.isInteger(datos?.rev)) throw new ErrorNegocio(400, 'REV', 'Falta la versión del plan');
    const set = validarPlan(datos, { nuevo: false });
    if (p._id === 'base') {
        if ('estado' in set && set.estado !== 'activo') throw new ErrorNegocio(409, 'BASE', 'El plan base no se puede retirar');
        if (set.precio && set.precio.importe) throw new ErrorNegocio(409, 'BASE', 'El plan base no tiene precio');
    }
    comprobarEstado({ estado: set.estado ?? p.estado, precio: set.precio ?? p.precio });
    const r = await Plan.findOneAndUpdate({ _id: p._id, rev: datos.rev }, { $set: { ...set, actualizadoPor: por }, $inc: { rev: 1 } }, { new: true }).lean();
    if (!r) throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'Otro administrador cambió este plan. Revisa los datos actuales.'), { actual: vistaPlan(await Plan.findById(p._id).lean(), { admin: true }) });
    return r;
}

// ── Suscripciones ──
const sumarPeriodo = (d, periodo) => { const x = new Date(d); if (periodo === 'año') x.setFullYear(x.getFullYear() + 1); else x.setMonth(x.getMonth() + 1); return x; };
const registrar = (wsId, tipo, planId, por, extra = {}) => Movimiento.create({ workspaceId: wsId, tipo, planId, por, ...extra });

/** Alta por el propietario. Planes con precio: rechazados mientras no haya cobro aprobado y conectado. */
async function suscribir(w, planId, por) {
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo');
    const p = await Plan.findOne({ _id: String(planId || ''), estado: 'activo' }).lean();
    if (!p) throw new ErrorNegocio(404, 'PLAN', 'Ese plan no está disponible');
    if (p._id === 'base') return cancelar(w, por);
    if (conPrecio(p)) {
        if (!cobrosHabilitados()) throw new ErrorNegocio(409, 'COBROS_DESACTIVADOS', 'Los planes de pago aún no están disponibles. No se ha cobrado nada.');
        // shortcut: el cobro con Mercado Pago/PayPal no está conectado a Business; se conecta cuando haya precios aprobados.
        throw new ErrorNegocio(501, 'PROVEEDOR_PENDIENTE', 'El cobro de planes Business todavía no está conectado. No se ha cobrado nada.');
    }
    const actual = await Suscripcion.findOne({ workspaceId: w._id }).lean();
    const fin = p.precio?.periodo ? sumarPeriodo(Date.now(), p.precio.periodo) : null;
    const datos = { planId: p._id, estado: 'activa', origen: 'propietario', inicio: new Date(), fin, renovacionAuto: true, motivo: '' };
    if (actual) {
        if (actual.origen === 'admin' && ['activa', 'cancelada'].includes(actual.estado) && (!actual.fin || actual.fin > new Date()))
            throw new ErrorNegocio(409, 'ASIGNADO', 'Tu plan actual lo asignó Lurveta; escríbenos a soporte para cambiarlo');
        const r = await Suscripcion.updateOne({ _id: actual._id, rev: actual.rev }, { $set: datos, $inc: { rev: 1 } });
        if (!r.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
    } else {
        try { await Suscripcion.create({ workspaceId: w._id, ...datos }); }
        catch (e) { if (e.code === 11000) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.'); throw e; }
    }
    await registrar(w._id, actual ? 'cambio' : 'alta', p._id, por, { importe: 0, moneda: p.precio?.moneda || '' });
}

/** Cancelar: deja de renovarse y sigue hasta `fin`; sin `fin`, termina ya (vuelve al plan base). */
async function cancelar(w, por) {
    const s = await Suscripcion.findOne({ workspaceId: w._id, estado: 'activa' }).lean();
    if (!s) throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'Ya estás en el plan base');
    if (s.origen === 'admin') throw new ErrorNegocio(409, 'ASIGNADO', 'Tu plan lo asignó Lurveta; escríbenos a soporte para cambiarlo');
    const set = s.fin && s.fin > new Date() ? { estado: 'cancelada', renovacionAuto: false } : { estado: 'vencida', renovacionAuto: false, fin: new Date() };
    const r = await Suscripcion.updateOne({ _id: s._id, rev: s.rev }, { $set: set, $inc: { rev: 1 } });
    if (!r.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
    await registrar(w._id, 'cancelacion', s.planId, por);
}

async function reanudar(w, por) {
    const s = await Suscripcion.findOne({ workspaceId: w._id, estado: 'cancelada', fin: { $gt: new Date() } }).lean();
    if (!s) throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'No hay una suscripción cancelada que reanudar');
    const r = await Suscripcion.updateOne({ _id: s._id, rev: s.rev }, { $set: { estado: 'activa', renovacionAuto: true }, $inc: { rev: 1 } });
    if (!r.modifiedCount) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
    await registrar(w._id, 'reanudacion', s.planId, por);
}

/** Panel admin: asignar un plan (alianzas, pruebas, soporte) con vigencia opcional. No cobra. */
async function asignar(wsId, planId, { hasta, motivo, por }) {
    const w = await Workspace.findOne({ _id: String(wsId), estado: { $in: ['activo', 'desactivado', 'suspendido'] } }).lean();
    if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const p = await Plan.findOne({ _id: String(planId || ''), estado: { $in: ['activo', 'borrador'] } }).lean();
    if (!p || p._id === 'base') throw new ErrorNegocio(404, 'PLAN', 'Plan no encontrado (para volver al base, revoca el plan)');
    const fin = hasta ? new Date(hasta) : null;
    if (fin && (isNaN(fin) || fin <= new Date())) throw new ErrorNegocio(400, 'HASTA', 'La fecha de fin debe ser futura');
    const m = texto(motivo, 300);
    if (!m) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo de la asignación');
    await Suscripcion.findOneAndUpdate({ workspaceId: w._id }, { $set: { planId: p._id, estado: 'activa', origen: 'admin', inicio: new Date(), fin, renovacionAuto: false, motivo: m }, $inc: { rev: 1 } }, { upsert: true, setDefaultsOnInsert: true });
    await registrar(w._id, 'asignacion', p._id, por, { detalle: m });
    return w;
}

async function revocar(wsId, { motivo, por }) {
    const s = await Suscripcion.findOne({ workspaceId: String(wsId), estado: { $in: ['activa', 'cancelada'] } }).lean();
    if (!s) throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'El espacio ya está en el plan base');
    const m = texto(motivo, 300);
    if (!m) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo');
    await Suscripcion.updateOne({ _id: s._id }, { $set: { estado: 'vencida', fin: new Date(), renovacionAuto: false }, $inc: { rev: 1 } });
    await registrar(s.workspaceId, 'revocacion', s.planId, por, { detalle: m });
}

/** Vencimientos y renovaciones (tarea periódica). Solo renueva planes sin precio; con precio no hay cobro → vence. */
async function procesarVencimientos({ lote = 200 } = {}) {
    let n = 0;
    const vencidas = await Suscripcion.find({ estado: { $in: ['activa', 'cancelada'] }, fin: { $ne: null, $lte: new Date() } }).limit(lote).lean();
    for (const s of vencidas) {
        const p = s.estado === 'activa' && s.renovacionAuto ? await Plan.findOne({ _id: s.planId, estado: 'activo' }).lean() : null;
        if (p && !conPrecio(p)) {
            const fin = sumarPeriodo(s.fin, p.precio?.periodo || 'mes');
            if ((await Suscripcion.updateOne({ _id: s._id, rev: s.rev }, { $set: { fin }, $inc: { rev: 1 } })).modifiedCount) { await registrar(s.workspaceId, 'renovacion', s.planId, 'sistema', { importe: 0 }); n++; }
        } else if ((await Suscripcion.updateOne({ _id: s._id, rev: s.rev }, { $set: { estado: 'vencida', renovacionAuto: false }, $inc: { rev: 1 } })).modifiedCount) {
            await registrar(s.workspaceId, 'vencimiento', s.planId, 'sistema'); n++;
        }
    }
    return n;
}

async function historial(wsId, antes) {
    const f = { workspaceId: wsId };
    if (antes && !isNaN(new Date(antes))) f.fecha = { $lt: new Date(antes) };
    return (await Movimiento.find(f).sort({ fecha: -1 }).limit(50).lean())
        .map(m => ({ tipo: m.tipo, plan: m.planId, importe: m.importe, moneda: m.moneda || '', detalle: m.detalle || '', fecha: m.fecha, por: m.por }));   // '@usuario', 'Lurveta' o 'sistema'
}

module.exports = {
    cobrosHabilitados, SHIELD_CLOUD_OPERATIVO, FUNCIONES, RECURSOS, BASE, Plan, Suscripcion, Movimiento,
    asegurarBase, vistaPlan, vigente, capacidades, asegurarUso, reservar, liberar, recalcularUso, contarReal,
    listarPlanes, crearPlan, editarPlan, suscribir, cancelar, reanudar, asignar, revocar, procesarVencimientos, historial,
};
