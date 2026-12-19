/**
 * Lurveta Business — planes, capacidades (entitlements), suscripciones, consumo e historial de facturación.
 *
 * Reglas:
 *  - Las capacidades se resuelven SIEMPRE en el servidor a partir del espacio (su suscripción vigente o el plan
 *    base). La experiencia Personal/Business no autoriza nada; el navegador no envía plan ni límites.
 *  - Ningún precio es comercial hasta que el propietario lo apruebe: un plan con importe solo puede quedar en
 *    borrador mientras los cobros no estén habilitados (cobrosHabilitados). Con ellos, un plan activo en USD se paga
 *    con Mercado Pago, el mismo motor de Premium y UpCoins (rutas/tienda.js, producto business:<espacio>:<plan>):
 *    prepago por periodos, sin renovación automática; cotizar/aplicarPago/revertirPago son su lado Business.
 *  - Nada aquí toca saldo, UpCoins, Premium ni pases. La función `academy` de un plan la consulta Academy
 *    (businessEquipos.academyDe); solo cuenta en una suscripción de pago o asignada por Lurveta, nunca en el base.
 *  - Límites atómicos: el contador `uso.<recurso>` del espacio se incrementa con un filtro condicional, así que dos
 *    altas simultáneas no superan el límite. Un corte entre la reserva y el alta deja el contador alto (nunca bajo);
 *    `recalcularUso()` lo corrige en la reconciliación.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const B = require('./business');
const { ErrorNegocio, Workspace } = B;

/**
 * Retención de movimientos con importe al eliminar un espacio (hallazgo 09). El plazo es una decisión jurídica del
 * propietario: no hay valor por defecto. Sin él, los cobros NO se pueden activar aunque la bandera esté encendida.
 */
const diasRetencion = (env = process.env) => { const n = parseInt(env.BUSINESS_RETENCION_FACTURACION_DIAS, 10); return Number.isInteger(n) && n > 0 && n <= 3650 ? n : null; };
const cobrosHabilitados = (env = process.env) => env.BUSINESS_BILLING_ENABLED === '1' && diasRetencion(env) !== null;
// Shield Cloud no es un servicio operativo: ningún plan lo activa hasta cumplir docs/shield/cloud-amenazas.md.
const SHIELD_CLOUD_OPERATIVO = false;

const RECURSOS = ['proyectos', 'miembros', 'equipos'];
const FUNCIONES = {
    analiticaAvanzada: 'Analítica avanzada',
    herramientasPro: 'Herramientas profesionales',
    shieldCloud: 'Shield Cloud (cuando exista el servicio)',
    academy: 'Lurveta Academy para los miembros',
};
// Funciones que un plan puede marcar pero que hoy no cambian nada en el producto (ningún módulo las consulta). Se
// conservan en el catálogo para el panel admin, pero al cliente nunca se le presentan como incluidas: van como «próximas».
const FUNCIONES_SIN_EFECTO = ['analiticaAvanzada', 'herramientasPro'];
const efectiva = k => !FUNCIONES_SIN_EFECTO.includes(k) && (k !== 'shieldCloud' || SHIELD_CLOUD_OPERATIVO);
/** Lo que el panel puede anunciar: `funciones` son beneficios reales de un plan; `proximas` aún no existen. */
const funcionesPublicas = () => ({
    funciones: Object.fromEntries(Object.entries(FUNCIONES).filter(([k]) => efectiva(k))),
    proximas: Object.keys(FUNCIONES).filter(k => !efectiva(k)).map(k => k === 'shieldCloud' ? 'Shield Cloud' : FUNCIONES[k]),
});
/** Estado real de los cobros para el panel (Inicio, Servicios y Planes leen lo mismo). */
const estadoCobros = () => cobrosHabilitados()
    ? { estado: 'disponible', motivo: 'Los planes de pago se cobran con tarjeta (Mercado Pago), por periodos y sin renovación automática' }
    : { estado: 'sin_cobros', motivo: 'Los planes de pago no están activos; nada se cobra' };
// almacenamientoGb: cuota de archivos alojados del espacio (1 GB = 1.000.000.000 bytes; modulos/archivos.js). No es un contador de RECURSOS.
const RANGOS = { proyectos: [1, 1000], miembros: [0, 500], equipos: [0, 200], analiticaDias: [7, 365], almacenamientoGb: [0, 10000] };
// Plan base: sin precio, siempre disponible. Sus límites son topes técnicos anti-abuso, configurables desde el
// panel admin; no son una decisión comercial (ver docs/business/PROGRESO.md → decisiones pendientes).
const BASE = Object.freeze({
    _id: 'base', nombre: 'Business base', descripcion: 'Incluido con tu cuenta, sin costo.', estado: 'activo', precio: null,
    limites: { proyectos: B.MAX_PROYECTOS, miembros: 10, equipos: 10, analiticaDias: 90, almacenamientoGb: 2 },
    funciones: { analiticaAvanzada: false, herramientasPro: false, shieldCloud: false, academy: false },
});

const Plan = mongoose.models.BusinessPlan || mongoose.model('BusinessPlan', new mongoose.Schema({
    _id:         { type: String },                       // slug legible: base, equipo-anual…
    nombre:      { type: String, required: true, maxlength: 60 },
    descripcion: { type: String, maxlength: 300, default: '' },
    estado:      { type: String, enum: ['borrador', 'activo', 'retirado'], default: 'borrador' },
    precio:      { importe: { type: Number, default: null }, moneda: { type: String, enum: ['USD', 'UC'], default: 'USD' }, periodo: { type: String, enum: ['mes', 'año'], default: 'mes' } },
    limites:     { proyectos: Number, miembros: Number, equipos: Number, analiticaDias: Number, almacenamientoGb: Number },
    funciones:   { analiticaAvanzada: Boolean, herramientasPro: Boolean, shieldCloud: Boolean, academy: Boolean },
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
    prueba:         { type: Boolean, default: false },    // asignación privada de un plan en borrador (solo panel admin, explícita)
    // Bandeja de salida: cada cambio guarda su movimiento en la MISMA escritura atómica; volcar() lo copia a
    // business_facturacion de forma idempotente (id de evento único) y lo retira. Un corte entre ambos pasos
    // no pierde ni duplica el movimiento: la reconciliación termina el volcado.
    pendientes:     { type: [new mongoose.Schema({
        _id: String, tipo: String, planId: String, importe: Number, moneda: String, por: String, admin: String, detalle: String, fecha: Date,
    }, { _id: false })], default: [] },
    // Pagos del proveedor (Mercado Pago, rutas/tienda.js) aplicados a esta suscripción: la ref única hace la
    // entrega idempotente y guarda el tramo comprado, para revertir lo justo ante un reembolso o contracargo.
    pagos:          { type: [new mongoose.Schema({ ref: String, planId: String, usd: Number, periodo: String, desde: Date, hasta: Date }, { _id: false })], default: undefined },
    pagosRevertidos:{ type: [String], default: undefined },
    rev:            { type: Number, default: 0 },
}, { collection: 'business_suscripciones', timestamps: true }));
Suscripcion.schema.index({ estado: 1, fin: 1 });
Suscripcion.schema.index({ 'pendientes._id': 1 }, { sparse: true });

// Historial de facturación: solo eventos reales. Sin cobros activos, `importe` es null o 0.
const Movimiento = mongoose.models.BusinessMovimiento || mongoose.model('BusinessMovimiento', new mongoose.Schema({
    workspaceId: { type: String, required: true },
    tipo:        { type: String, enum: ['alta', 'cambio', 'renovacion', 'cancelacion', 'reanudacion', 'vencimiento', 'asignacion', 'revocacion', 'reembolso'], required: true },
    planId:      { type: String, required: true },
    importe:     { type: Number, default: null },
    moneda:      { type: String, default: '' },
    por:         { type: String, default: '' },          // visible para el espacio: '@usuario', 'Lurveta' o 'sistema'
    admin:       { type: String, default: '' },          // autoría administrativa interna: solo el panel admin la ve
    detalle:     { type: String, maxlength: 300, default: '' },
    fecha:       { type: Date, default: Date.now },
    evento:      { type: String },                       // id del evento de la bandeja de salida (idempotencia)
    // Retención (hallazgo 09): un movimiento con importe es evidencia financiera; al eliminar el espacio se
    // seudonimiza (sin autoría ni detalle libre; conserva workspaceId) y se conserva hasta `purgarEn` (null = plazo pendiente de decisión jurídica, ver PROGRESO.md).
    retenido:    { type: Boolean, default: false },
    purgarEn:    { type: Date, default: null },
}, { collection: 'business_facturacion' }));
Movimiento.schema.index({ workspaceId: 1, fecha: -1 });
Movimiento.schema.index({ evento: 1 }, { unique: true, partialFilterExpression: { evento: { $type: 'string' } } });
Movimiento.schema.index({ purgarEn: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { purgarEn: { $type: 'date' } } });

const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const conPrecio = p => !!(p?.precio && Number(p.precio.importe) > 0);

async function asegurarBase() {
    await Plan.updateOne({ _id: 'base' }, { $setOnInsert: { ...BASE, rev: 0 } }, { upsert: true }).catch(e => { if (e.code !== 11000) throw e; });
}
/**
 * F3 · Planes de almacenamiento aprobados por el propietario (dic-2026): precio NETO por mes; la comisión de la pasarela
 * la paga el cliente aparte (modulos/recargo.js). Se crean una sola vez ($setOnInsert: el panel admin manda después).
 * Con los cobros apagados quedan en borrador; al encenderlos se activan, salvo que el panel ya los haya tocado (rev > 0).
 */
const CATALOGO = Object.freeze([
    { _id: 'profesional', nombre: 'Profesional', descripcion: '50 GB de alojamiento de archivos para tu espacio.', precio: { importe: 14.99, moneda: 'USD', periodo: 'mes' }, gb: 50 },
    { _id: 'business', nombre: 'Business', descripcion: '200 GB de alojamiento de archivos para tu espacio.', precio: { importe: 39.99, moneda: 'USD', periodo: 'mes' }, gb: 200 },
]);
const POR_CATALOGO = 'sistema:f3';
async function asegurarCatalogo(env = process.env) {
    const estado = cobrosHabilitados(env) ? 'activo' : 'borrador';
    for (const { gb, ...p } of CATALOGO) {
        await Plan.updateOne({ _id: p._id }, { $setOnInsert: { ...p, estado, limites: { ...BASE.limites, almacenamientoGb: gb }, funciones: { ...BASE.funciones }, rev: 0, actualizadoPor: POR_CATALOGO } }, { upsert: true })
            .catch(e => { if (e.code !== 11000) throw e; });
        if (estado === 'activo') await Plan.updateOne({ _id: p._id, estado: 'borrador', rev: 0, actualizadoPor: POR_CATALOGO }, { $set: { estado: 'activo' } });
    }
}
async function planBase(session = null) { return (await Plan.findById('base').session(session).lean()) || BASE; }

function vistaPlan(p, { admin = false } = {}) {
    if (!p) return null;
    const v = {
        id: p._id, nombre: p.nombre, descripcion: p.descripcion || '', estado: p.estado,
        precio: conPrecio(p) ? { importe: p.precio.importe, moneda: p.precio.moneda, periodo: p.precio.periodo } : null,
        limites: { ...BASE.limites, ...(p.limites || {}) },
        // Fuera del panel admin, una función sin efecto nunca figura como incluida
        funciones: Object.fromEntries(Object.keys(FUNCIONES).map(k => [k, !!p.funciones?.[k] && (admin || efectiva(k))])),
    };
    if (admin) Object.assign(v, { rev: p.rev || 0, actualizadoPor: p.actualizadoPor || '', actualizado: p.updatedAt });
    return v;
}

/**
 * ¿Da beneficios esta suscripción ahora? Una sola regla para el panel, el admin y la autorización (hallazgos 01/04):
 *  - activa o cancelada con `fin` futuro o sin `fin`;
 *  - ya pasada de `fin`, solo un plan SIN precio, del propietario, con renovación automática y plan activo: su
 *    renovación es segura y la tarea periódica solo la registra (un retraso no quita beneficios). Lo de pago, lo
 *    cancelado, lo asignado por Lurveta y lo retirado vence exactamente en `fin`.
 *  - el plan: del propietario, cualquiera menos borrador (retirado conserva a sus suscriptores hasta `fin`);
 *    asignado por Lurveta, también un borrador si la asignación se marcó explícitamente como prueba.
 */
function renuevaSola(sub, plan) {
    return sub.estado === 'activa' && sub.renovacionAuto && sub.origen === 'propietario' && plan?.estado === 'activo' && !conPrecio(plan);
}
function estadosPermitidos(sub) {
    return sub.origen === 'admin' ? (sub.prueba ? ['activo', 'retirado', 'borrador'] : ['activo', 'retirado']) : ['activo', 'retirado'];
}
function finEfectivo(sub, plan, ahora = new Date()) {
    if (!sub.fin || sub.fin > ahora || !renuevaSola(sub, plan)) return sub.fin;
    let f = new Date(sub.fin);
    for (let i = 0; i < 1200 && f <= ahora; i++) f = sumarPeriodo(f, plan.precio?.periodo || 'mes');
    return f;
}

/** Plan vigente del espacio: su suscripción si está en vigor y el plan lo permite; si no, el base. */
async function vigente(wsId, ahora = new Date(), session = null) {
    const sub = await Suscripcion.findOne({ workspaceId: wsId }).session(session).lean();
    let plan = null;
    if (sub && ['activa', 'cancelada'].includes(sub.estado)) {
        const p = await Plan.findOne({ _id: sub.planId, estado: { $in: estadosPermitidos(sub) } }).session(session).lean();
        if (p && (!sub.fin || sub.fin > ahora || renuevaSola(sub, p))) plan = p;
    }
    return { plan: plan || await planBase(session), sub: plan ? { ...sub, fin: finEfectivo(sub, plan, ahora) } : null, ultima: sub || null };
}

const vistaSub = s => s && { plan: s.planId, estado: s.estado, origen: s.origen, inicio: s.inicio, fin: s.fin, renovacionAuto: !!s.renovacionAuto, prueba: !!s.prueba };
/** Registro tal cual (panel admin): incluye `rev` para asignar/revocar con control de concurrencia. */
const vistaRegistro = s => s ? { ...vistaSub(s), rev: s.rev || 0, motivo: s.motivo || '' } : null;
async function registro(wsId) { return vistaRegistro(await Suscripcion.findOne({ workspaceId: String(wsId) }).lean()); }

/**
 * Academy da cursos de pago: solo cuenta en una suscripción vigente (nunca en el plan base, que es gratis para todos)
 * que Lurveta asignó o que llegó de un cobro del proveedor de pagos sobre un plan con precio. Una suscripción del
 * propietario nunca cuenta: se tomó sin pagar aunque luego el plan reciba precio.
 */
const academyEfectiva = (sub, plan) => !!sub && plan?._id !== 'base' && (sub.origen === 'admin' || (sub.origen === 'proveedor' && conPrecio(plan)));

/** Capacidades del espacio (lo que el backend permite). `uso` sale del contador atómico. */
async function capacidades(w, { session = null } = {}) {
    const { plan, sub } = await vigente(w._id, new Date(), session);
    const v = vistaPlan(plan);
    v.funciones.shieldCloud = v.funciones.shieldCloud && SHIELD_CLOUD_OPERATIVO;
    v.funciones.academy = v.funciones.academy && academyEfectiva(sub, plan);
    const uso = await asegurarUso(w, session);
    return { plan: { id: v.id, nombre: v.nombre }, suscripcion: vistaSub(sub), limites: v.limites, funciones: v.funciones, uso, vigencia: { desde: sub?.inicio || null, hasta: sub?.fin || null } };
}

/** ¿El plan vigente del espacio incluye Academy ahora? → { hasta } (null = sin vencimiento) o null. Sin escrituras. */
async function academyVigente(wsId, ahora = new Date()) {
    const { plan, sub } = await vigente(wsId, ahora);
    return plan?.funciones?.academy && academyEfectiva(sub, plan) ? { hasta: sub.fin || null } : null;
}

async function contarReal(wsId, session = null) {
    const M = mongoose.models.BusinessMiembro, E = mongoose.models.BusinessEquipo;
    // En secuencia: una sesión de transacción no admite operaciones en paralelo
    const proyectos = await B.Proyecto.countDocuments({ workspaceId: wsId }).session(session);
    const miembros = M ? await M.countDocuments({ workspaceId: wsId }).session(session) : 0;   // activos + invitaciones pendientes: ambos ocupan plaza
    const equipos = E ? await E.countDocuments({ workspaceId: wsId }).session(session) : 0;
    return { proyectos, miembros, equipos };
}

/** Espacios creados antes de los contadores: se inicializan una vez con el conteo real. */
async function asegurarUso(w, session = null) {
    if (RECURSOS.every(r => Number.isInteger(w.uso?.[r]))) return { ...w.uso };
    const real = await contarReal(w._id, session);
    await Workspace.updateOne({ _id: w._id, 'uso.proyectos': { $exists: false } }, { $set: { uso: real } }, { session });
    const fresco = await Workspace.findById(w._id).select('uso').session(session).lean();
    return { ...real, ...(fresco?.uso || {}) };
}

const MENSAJE_LIMITE = { proyectos: 'Llegaste al máximo de proyectos de tu plan', miembros: 'Llegaste al máximo de miembros e invitaciones de tu plan', equipos: 'Llegaste al máximo de equipos de tu plan' };

/** Reserva n unidades de un recurso con un único update condicional (atómico frente a altas simultáneas). */
async function reservar(w, recurso, n = 1, { session, limite } = {}) {
    // Hallazgo 13: el límite se lee en la MISMA transacción que la reserva (un cambio de plan simultáneo choca en el cerco)
    const lim = limite ?? (await capacidades(w, { session })).limites[recurso];
    const r = await Workspace.updateOne({ _id: w._id, duenoId: w.duenoId, estado: 'activo', 'transferenciaLimpieza.a': { $exists: false }, [`uso.${recurso}`]: { $lte: lim - n } }, { $inc: { [`uso.${recurso}`]: n, usoRev: 1 }, $set: { usoAt: new Date() } }, { timestamps: false, ...(session ? { session } : {}) });
    if (r.modifiedCount) return;
    const actual = await Workspace.findById(w._id).select('estado duenoId transferenciaLimpieza').session(session || null).lean();
    if (!actual || actual.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo; no se pueden hacer cambios');
    if (actual.transferenciaLimpieza?.a || String(actual.duenoId) !== String(w.duenoId)) throw new ErrorNegocio(409, 'TRANSFERENCIA_EN_CURSO', 'El espacio cambió de propietario; actualiza el contexto');
    throw Object.assign(new ErrorNegocio(409, 'LIMITE', `${MENSAJE_LIMITE[recurso]} (${lim}).`), { limite: lim });
}

/** Reserva y documento hijo en la misma transacción; abortar no deja cupo fantasma. */
async function altaAtomica(w, recurso, crear) {
    return B.transaccion(async session => {
        await reservar(w, recurso, 1, { session });
        return crear(session);
    });
}

/** Suma sin comprobar el límite: solo para intercambios que el mismo flujo devuelve (transferencia de propiedad). */
async function sumar(wsId, recurso, n = 1, { session } = {}) {
    await Workspace.updateOne({ _id: wsId, [`uso.${recurso}`]: { $exists: true } }, { $inc: { [`uso.${recurso}`]: n, usoRev: 1 }, $set: { usoAt: new Date() } }, { timestamps: false, ...(session ? { session } : {}) });
}

async function liberar(wsId, recurso, n = 1, { session } = {}) {
    if (n > 0) await Workspace.updateOne({ _id: wsId, [`uso.${recurso}`]: { $gte: n } }, { $inc: { [`uso.${recurso}`]: -n, usoRev: 1 }, $set: { usoAt: new Date() } }, { timestamps: false, ...(session ? { session } : {}) });
}

/**
 * Reconciliación bidireccional de contadores (hallazgo 06). Lee el contador ANTES de contar y escribe con una
 * comparación exacta (CAS): si algo cambió entre medias, no toca nada y lo retoma la próxima pasada.
 *  - Contador BAJO el real: ninguna operación en curso lo produce (todas reservan antes de crear y liberan después
 *    de borrar), así que se sube de inmediato. Subir nunca permite superar un límite.
 *  - Contador ALTO: puede ser una reserva en curso (alta aún no escrita) o un corte. Solo se baja si el contador lleva
 *    5 min sin cambios (`usoAt`), para no confundir una reserva activa con un error.
 * Idempotente: una segunda pasada no encuentra diferencias.
 */
async function recalcularUso(w, { quieto = 5 * 60e3 } = {}) {
    const fresco = await Workspace.findById(w._id).select('uso usoAt usoRev transferenciaLimpieza').lean();
    if (!fresco?.uso || fresco.transferenciaLimpieza?.a) return false;
    const real = await contarReal(w._id);
    const guarda = { _id: w._id, usoRev: fresco.usoRev ?? null, 'transferenciaLimpieza.a': { $exists: false } };
    const sube = {}, baja = {}, fSube = { ...guarda }, fBaja = { ...guarda, $or: [{ usoAt: { $exists: false } }, { usoAt: { $lte: new Date(Date.now() - quieto) } }] };
    for (const r of RECURSOS) {
        const v = fresco.uso[r];
        if (!Number.isInteger(v) || v === real[r]) continue;
        if (v < real[r]) { sube[`uso.${r}`] = real[r]; fSube[`uso.${r}`] = v; }
        else { baja[`uso.${r}`] = real[r]; fBaja[`uso.${r}`] = v; }
    }
    let cambio = false;
    if (Object.keys(sube).length) cambio = (await Workspace.updateOne(fSube, { $set: { ...sube, usoAt: new Date() }, $inc: { usoRev: 1 } }, { timestamps: false })).modifiedCount > 0 || cambio;
    if (Object.keys(baja).length) cambio = (await Workspace.updateOne(fBaja, { $set: baja, $inc: { usoRev: 1 } }, { timestamps: false })).modifiedCount > 0 || cambio;
    return cambio;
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
    const r = await Plan.findOneAndUpdate({ _id: p._id, rev: Number(datos.rev) }, { $set: { ...set, actualizadoPor: por }, $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
    if (!r) throw Object.assign(new ErrorNegocio(409, 'CONFLICTO', 'Otro administrador cambió este plan. Revisa los datos actuales.'), { actual: vistaPlan(await Plan.findById(p._id).lean(), { admin: true }) });
    return r;
}

// ── Suscripciones ──
function sumarPeriodo(d, periodo) { const x = new Date(d); if (periodo === 'año') x.setFullYear(x.getFullYear() + 1); else x.setMonth(x.getMonth() + 1); return x; }
const conflicto = async (wsId, msg) => Object.assign(new ErrorNegocio(409, 'CONFLICTO', msg), { actual: await registro(wsId) });

/** Movimiento como evento de la bandeja de salida (se guarda con el cambio, en la misma escritura). */
function evento(tipo, planId, por, extra = {}) {
    return { _id: 'mov_' + crypto.randomBytes(12).toString('hex'), tipo, planId, por: por || '', admin: extra.admin || '', detalle: texto(extra.detalle, 300),
        importe: extra.importe ?? null, moneda: extra.moneda || '', fecha: new Date() };
}

/** Copia los movimientos pendientes de una suscripción a la colección de facturación. Idempotente y reintentable. */
async function volcar(sub) {
    let n = 0;
    for (const ev of sub?.pendientes || []) {
        try {
            await Movimiento.updateOne({ evento: ev._id }, { $setOnInsert: { workspaceId: sub.workspaceId, tipo: ev.tipo, planId: ev.planId, importe: ev.importe ?? null,
                moneda: ev.moneda || '', por: ev.por || '', admin: ev.admin || '', detalle: ev.detalle || '', fecha: ev.fecha, evento: ev._id } }, { upsert: true });
        } catch (e) { if (e.code !== 11000) throw e; }   // otro volcado simultáneo ya lo insertó
        await Suscripcion.updateOne({ _id: sub._id }, { $pull: { pendientes: { _id: ev._id } } }, { timestamps: false });
        n++;
    }
    return n;
}
/** Tras confirmar el cambio: volcar ya; si falla, la reconciliación lo termina (el cambio no se deshace). */
async function volcarDe(wsId) {
    try { await volcar(await Suscripcion.findOne({ workspaceId: String(wsId), 'pendientes.0': { $exists: true } }).lean()); }
    catch (_) { /* queda en la bandeja: volcarPendientes() */ }
}
async function volcarPendientes({ lote = 200 } = {}) {
    let n = 0, ultimo = '';
    for (;;) {
        const subs = await Suscripcion.find({ 'pendientes.0': { $exists: true }, ...(ultimo ? { _id: { $gt: ultimo } } : {}) }).sort({ _id: 1 }).limit(lote).lean();
        for (const s of subs) n += await volcar(s);
        if (subs.length < lote) return n;
        ultimo = subs[subs.length - 1]._id;
    }
}

/** Actualización condicional (rev) que lleva su movimiento; false si otro cambio llegó antes. */
async function cambiar(filtro, set, ev, session = null) {
    const r = await Suscripcion.updateOne(filtro, { $set: set, $inc: { rev: 1 }, ...(ev ? { $push: { pendientes: ev } } : {}) }, { session });
    return r.modifiedCount > 0;
}

/**
 * Cambio de plan con cerco del espacio (hallazgo 04): dentro de `session` (la de businessEquipos.operar, que ya pasó
 * el cerco) o en una transacción propia que lo pasa aquí. Una eliminación o pausa simultánea y el cambio de plan no
 * pueden confirmarse ambos: una suscripción nunca queda creada después de borrar su espacio.
 */
async function enCerco(wsId, estados, session, fn) {
    if (session) return fn(session);
    const r = await B.transaccion(async s => {
        if (!(await B.cerco(wsId, { estado: { $in: estados } }, s))) throw await B.motivoCerco(wsId, s);
        return fn(s);
    });
    await volcarDe(wsId);
    return r;
}

/** Alta por el propietario. Planes con precio: rechazados mientras no haya cobro aprobado y conectado. */
async function suscribir(w, planId, por, { session } = {}) {
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo');
    return enCerco(w._id, ['activo'], session, s => suscribirEn(w, planId, por, s));
}
async function suscribirEn(w, planId, por, session) {
    const p = await Plan.findOne({ _id: String(planId || ''), estado: 'activo' }).session(session).lean();
    if (!p) throw new ErrorNegocio(404, 'PLAN', 'Ese plan no está disponible');
    if (p._id === 'base') return cancelarEn(w, por, session);
    if (conPrecio(p)) {
        if (!cobrosHabilitados()) throw new ErrorNegocio(409, 'COBROS_DESACTIVADOS', 'Los planes de pago aún no están disponibles. No se ha cobrado nada.');
        // Un plan de pago se activa solo con el pago aprobado (rutas/tienda.js → aplicarPago), nunca desde aquí
        throw new ErrorNegocio(402, 'PAGO_REQUERIDO', 'Este plan se activa al pagarlo con tarjeta. No se ha cobrado nada.');
    }
    const actual = await Suscripcion.findOne({ workspaceId: w._id }).session(session).lean();
    if (actual?.origen === 'proveedor' && enVigor(actual)) throw prepago(actual);
    const fin = p.precio?.periodo ? sumarPeriodo(Date.now(), p.precio.periodo) : null;
    const datos = { planId: p._id, estado: 'activa', origen: 'propietario', inicio: new Date(), fin, renovacionAuto: true, motivo: '', prueba: false };
    const ev = evento(actual ? 'cambio' : 'alta', p._id, por, { importe: 0, moneda: p.precio?.moneda || '' });
    if (actual) {
        if (actual.origen === 'admin' && ['activa', 'cancelada'].includes(actual.estado) && (!actual.fin || actual.fin > new Date()))
            throw new ErrorNegocio(409, 'ASIGNADO', 'Tu plan actual lo asignó Lurveta; escríbenos a soporte para cambiarlo');
        if (!(await cambiar({ _id: actual._id, rev: actual.rev }, datos, ev, session))) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
    } else {
        try { await Suscripcion.create([{ workspaceId: w._id, ...datos, pendientes: [ev] }], { session }); }
        catch (e) { if (e.code === 11000) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.'); throw e; }
    }
}

/** Cancelar: deja de renovarse y sigue hasta `fin`; sin `fin`, termina ya (vuelve al plan base). */
async function cancelar(w, por, { session } = {}) {
    return enCerco(w._id, ['activo', 'desactivado'], session, s => cancelarEn(w, por, s));
}
async function cancelarEn(w, por, session) {
    const s = await Suscripcion.findOne({ workspaceId: w._id, estado: 'activa' }).session(session).lean();
    if (!s) throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'Ya estás en el plan base');
    if (s.origen === 'admin') throw new ErrorNegocio(409, 'ASIGNADO', 'Tu plan lo asignó Lurveta; escríbenos a soporte para cambiarlo');
    if (s.origen === 'proveedor' && enVigor(s)) throw prepago(s);
    const p = await Plan.findById(s.planId).session(session).lean();
    const fin = finEfectivo(s, p);   // un gratuito pasado de fecha pero renovado de hecho conserva su periodo en curso
    const set = fin && fin > new Date() ? { estado: 'cancelada', renovacionAuto: false, fin } : { estado: 'vencida', renovacionAuto: false, fin: new Date() };
    if (!(await cambiar({ _id: s._id, rev: s.rev }, set, evento('cancelacion', s.planId, por), session))) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
}

async function reanudar(w, por, { session } = {}) {
    return enCerco(w._id, ['activo'], session, async ses => {
        const s = await Suscripcion.findOne({ workspaceId: w._id, estado: 'cancelada', fin: { $gt: new Date() } }).session(ses).lean();
        if (!s) throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'No hay una suscripción cancelada que reanudar');
        if (!(await cambiar({ _id: s._id, rev: s.rev }, { estado: 'activa', renovacionAuto: true }, evento('reanudacion', s.planId, por), ses))) throw new ErrorNegocio(409, 'CONFLICTO', 'Tu plan cambió mientras tanto. Vuelve a intentarlo.');
    });
}

// ── Pagos del proveedor: Mercado Pago, el mismo motor de Premium y UpCoins (rutas/tienda.js) ──
const MONEDA_PAGO = 'USD';
const MAX_PAGOS = 100;
const enVigor = (s, ahora = new Date()) => !!s && ['activa', 'cancelada'].includes(s.estado) && (!s.fin || s.fin > ahora);
const prepago = s => new ErrorNegocio(409, 'PREPAGO', `Tu plan está pagado hasta el ${new Date(s.fin).toISOString().slice(0, 10)} y no se renueva solo. Al terminar vuelves al plan base.`);
// Tiempo pagado: no lo pisa una asignación ni lo borra una revocación; se retira reembolsando el pago en Mercado Pago
const prepagoAdmin = s => new ErrorNegocio(409, 'PREPAGO', `El espacio tiene tiempo pagado hasta el ${new Date(s.fin).toISOString().slice(0, 10)}. Reembolsa el pago en Mercado Pago (el plan se retira solo) o espera a que termine.`);
const idEvento = (pre, ref) => `${pre}_${crypto.createHash('sha256').update(String(ref)).digest('hex').slice(0, 24)}`;
/** USD por milisegundo del tramo pagado (para convertir tiempo entre planes de distinto precio). */
const tasa = t => t && t.usd > 0 && t.hasta > t.desde ? t.usd / (new Date(t.hasta) - new Date(t.desde)) : 0;

/**
 * Precio de un periodo de `planId` para el espacio `w`: lo fija el servidor con el plan configurado en el panel admin.
 * Solo planes activos con precio en USD, con los cobros habilitados y el espacio activo. Un plan que asignó Lurveta
 * y sigue en vigor se cambia con soporte (no se vende encima).
 */
async function cotizar(w, planId) {
    if (!cobrosHabilitados()) throw new ErrorNegocio(409, 'COBROS_DESACTIVADOS', 'Los planes de pago aún no están disponibles. No se ha cobrado nada.');
    if (w.estado !== 'activo') throw new ErrorNegocio(409, 'ESPACIO_INACTIVO', 'El espacio no está activo');
    const p = await Plan.findOne({ _id: String(planId || ''), estado: 'activo' }).lean();
    if (!p || p._id === 'base') throw new ErrorNegocio(404, 'PLAN', 'Ese plan no está disponible');
    if (!conPrecio(p)) throw new ErrorNegocio(409, 'SIN_PRECIO', 'Este plan no tiene costo: actívalo directamente');
    if (p.precio.moneda !== MONEDA_PAGO) throw new ErrorNegocio(409, 'MONEDA', 'Este plan no se puede pagar con tarjeta');
    const s = await Suscripcion.findOne({ workspaceId: w._id }).lean();
    if (s?.origen === 'admin' && enVigor(s)) throw new ErrorNegocio(409, 'ASIGNADO', 'Tu plan actual lo asignó Lurveta; escríbenos a soporte para cambiarlo');
    return { plan: p, usd: p.precio.importe, periodo: p.precio.periodo };
}

/**
 * Aplica un pago aprobado (una sola vez por `ref`): un periodo del plan pagado, con su movimiento en el historial.
 *  - Mismo plan pagado y en vigor: el periodo se suma al final (renovación anticipada).
 *  - Otro plan pagado en vigor: lo que quedaba se convierte en tiempo del nuevo según lo pagado (no se pierde).
 *  - Sin plan pagado (base, gratuito, vencido): empieza ahora.
 * Con cerco del espacio (también pausado o suspendido: lo pagado se conserva) y control de versión; repetible.
 */
async function aplicarPago(wsId, { planId, ref, usd, por }) {
    for (let intento = 0; intento < 8; intento++) {
        const r = await enCerco(String(wsId), ['activo', 'desactivado', 'suspendido'], null, async session => {
            const ahora = new Date();
            const s = await Suscripcion.findOne({ workspaceId: String(wsId) }).session(session).lean();
            const previo = s?.pagos?.find(x => x.ref === ref);
            if (previo || s?.pagosRevertidos?.includes(ref)) return { repetida: true, ...previo };
            const p = await Plan.findById(String(planId || '')).session(session).lean();
            if (!p || p._id === 'base' || !conPrecio(p) || p.precio.moneda !== MONEDA_PAGO || !['activo', 'retirado'].includes(p.estado)) throw new ErrorNegocio(409, 'PLAN', 'El plan pagado ya no admite pagos');
            const periodo = p.precio.periodo;
            const pagado = s && s.origen === 'proveedor' && s.fin && enVigor(s, ahora) ? s : null;
            let desde = ahora, tipo = s ? 'cambio' : 'alta';
            if (pagado && pagado.planId === p._id) { desde = new Date(pagado.fin); tipo = 'renovacion'; }
            else if (pagado) {
                const nueva = usd / (sumarPeriodo(ahora, periodo) - ahora);
                const anterior = tasa(pagado.pagos?.[pagado.pagos.length - 1]);
                if (nueva > 0 && anterior > 0) desde = new Date(+ahora + Math.round((pagado.fin - ahora) * anterior / nueva));
            }
            const tramo = { ref, planId: p._id, usd, periodo, desde, hasta: sumarPeriodo(desde, periodo) };
            const set = { planId: p._id, estado: 'activa', origen: 'proveedor', inicio: tipo === 'renovacion' ? pagado.inicio : ahora, fin: tramo.hasta, renovacionAuto: false, motivo: '', prueba: false };
            const ev = { ...evento(tipo, p._id, por, { importe: usd, moneda: MONEDA_PAGO, detalle: `Pago con tarjeta (Mercado Pago) · 1 ${periodo}` }), _id: idEvento('pago', ref) };
            if (s) {
                const u = await Suscripcion.updateOne({ _id: s._id, rev: s.rev, 'pagos.ref': { $ne: ref } },
                    { $set: set, $inc: { rev: 1 }, $push: { pendientes: ev, pagos: { $each: [tramo], $slice: -MAX_PAGOS } } }, { session });
                if (!u.modifiedCount) return null;   // otro cambio llegó antes: se repite sobre lo confirmado
            } else await Suscripcion.create([{ workspaceId: String(wsId), ...set, pagos: [tramo], pendientes: [ev] }], { session });
            return { repetida: false, tipo, ...tramo };
        }).catch(e => { if (e.code === 11000) return null; throw e; });
        if (r) return r;
    }
    throw new Error('La suscripción cambió durante el pago; se reintentará');
}

/**
 * Reembolso o contracargo de un pago: Mercado Pago devuelve el importe entero, así que se retira el periodo entero
 * que ese pago compró (si el espacio cambió de plan después, su valor en tiempo del plan actual), venga del periodo
 * en curso o de uno ya sumado. Si no queda tiempo, vence ya. El movimiento queda con importe negativo. Idempotente;
 * un pago que nunca se aplicó no retira nada y ya no se podrá aplicar.
 */
/** Reembolso de un pago cuyo espacio ya se eliminó: no queda tiempo que retirar, pero el historial retenido lo registra. */
async function reembolsoSinEspacio(wsId, ref, { usd, planId, motivo = '' }) {
    const dias = diasRetencion();
    await Movimiento.updateOne({ evento: idEvento('reembolso', ref) }, { $setOnInsert: { workspaceId: String(wsId), tipo: 'reembolso', planId: String(planId || ''), importe: -Math.abs(usd || 0), moneda: MONEDA_PAGO,
        por: '', detalle: texto(motivo, 300), fecha: new Date(), evento: idEvento('reembolso', ref), retenido: true, purgarEn: dias ? new Date(Date.now() + dias * 864e5) : null } }, { upsert: true })
        .catch(e => { if (e.code !== 11000) throw e; });
}
async function revertirPago(wsId, ref, { motivo = '' } = {}) {
    for (let intento = 0; intento < 8; intento++) {
        const r = await enCerco(String(wsId), ['activo', 'desactivado', 'suspendido'], null, async session => {
            const ahora = new Date();
            const s = await Suscripcion.findOne({ workspaceId: String(wsId) }).session(session).lean();
            if (s?.pagosRevertidos?.includes(ref)) return { repetida: true };
            const tramo = s?.pagos?.find(x => x.ref === ref);
            if (!tramo) {
                // Reembolsado antes de aplicarse: la marca queda en la suscripción (o en un registro vencido sin plan) en
                // la misma transacción, así una activación que llegue tarde o vaya en paralelo choca y no lo aplica.
                if (s) {
                    const u = await Suscripcion.updateOne({ _id: s._id, rev: s.rev }, { $inc: { rev: 1 }, $push: { pagosRevertidos: { $each: [ref], $slice: -MAX_PAGOS } } }, { session });
                    return u.modifiedCount ? { sinEfecto: true } : null;
                }
                await Suscripcion.create([{ workspaceId: String(wsId), planId: 'base', estado: 'vencida', origen: 'proveedor', fin: ahora, pagosRevertidos: [ref] }], { session });
                return { sinEfecto: true };
            }
            const set = {};
            if (s.origen === 'proveedor' && enVigor(s, ahora) && s.fin) {
                const dur = new Date(tramo.hasta) - new Date(tramo.desde), actual = tasa(s.pagos[s.pagos.length - 1]);
                const quitar = s.planId === tramo.planId || !actual ? dur : Math.round(tramo.usd / actual);
                const fin = new Date(+s.fin - quitar);
                Object.assign(set, fin > ahora ? { fin } : { estado: 'vencida', fin: ahora, renovacionAuto: false });
            }
            const ev = { ...evento('reembolso', tramo.planId, 'sistema', { importe: -tramo.usd, moneda: MONEDA_PAGO, detalle: motivo || 'Reembolso del pago' }), _id: idEvento('reembolso', ref) };
            const u = await Suscripcion.updateOne({ _id: s._id, rev: s.rev, pagosRevertidos: { $ne: ref } },
                { ...(Object.keys(set).length ? { $set: set } : {}), $inc: { rev: 1 }, $push: { pendientes: ev, pagosRevertidos: { $each: [ref], $slice: -MAX_PAGOS } } }, { session });
            return u.modifiedCount ? { repetida: false, fin: set.fin || s.fin, estado: set.estado || s.estado } : null;
        }).catch(e => { if (e.code === 11000) return null; throw e; });
        if (r) return r;
    }
    throw new Error('La suscripción cambió durante el reembolso; se reintentará');
}

/** `rev` del registro de suscripción que vio el admin: entero, o null si esperaba que no hubiera ninguno. */
function revAdmin(rev) {
    if (rev === null || Number.isInteger(rev)) return rev;
    throw new ErrorNegocio(400, 'REV', 'Falta la versión de la suscripción (null si el espacio no tiene)');
}

/**
 * Panel admin: asignar un plan (alianzas, pruebas, soporte) con vigencia opcional. No cobra.
 * Un borrador solo se asigna con `prueba: true` explícito (asignación privada; se ve como tal en el panel y en el
 * historial). Control de concurrencia con `rev`: si otro cambio llegó antes, 409 con el registro vigente.
 */
async function asignar(wsId, planId, { hasta, motivo, por, admin, prueba = false, rev }) {
    const esperado = revAdmin(rev);
    const w = await Workspace.findOne({ _id: String(wsId), estado: { $in: ['activo', 'desactivado', 'suspendido'] } }).lean();
    if (!w) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Espacio no encontrado');
    const p = await Plan.findOne({ _id: String(planId || ''), estado: { $in: prueba === true ? ['activo', 'borrador'] : ['activo'] } }).lean();
    if (!p || p._id === 'base') {
        const borrador = !prueba && await Plan.exists({ _id: String(planId || ''), estado: 'borrador' });
        throw new ErrorNegocio(borrador ? 409 : 404, borrador ? 'BORRADOR' : 'PLAN', borrador ? 'Ese plan está en borrador: solo se asigna como prueba privada (marca «prueba»)' : 'Plan no encontrado (para volver al base, revoca el plan)');
    }
    const fin = hasta ? new Date(hasta) : null;
    if (fin && (isNaN(fin) || fin <= new Date())) throw new ErrorNegocio(400, 'HASTA', 'La fecha de fin debe ser futura');
    const m = texto(motivo, 300);
    if (!m) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo de la asignación');
    const actual = await Suscripcion.findOne({ workspaceId: w._id }).lean();
    if (actual?.origen === 'proveedor' && enVigor(actual)) throw prepagoAdmin(actual);
    const esPrueba = p.estado === 'borrador';
    const set = { planId: p._id, estado: 'activa', origen: 'admin', inicio: new Date(), fin, renovacionAuto: false, motivo: m, prueba: esPrueba };
    const ev = evento('asignacion', p._id, por, { admin, detalle: (esPrueba ? '[prueba] ' : '') + m });
    try {
        await enCerco(w._id, ['activo', 'desactivado', 'suspendido'], null, async session => {
            if (esperado === null) await Suscripcion.create([{ workspaceId: w._id, ...set, pendientes: [ev] }], { session });
            else if (!(await cambiar({ workspaceId: w._id, rev: esperado }, set, ev, session))) throw Object.assign(new Error('conflicto'), { code: 11000 });
        });
    } catch (e) { if (e.code === 11000) throw await conflicto(w._id, 'El plan de este espacio cambió mientras tanto. Revisa el estado actual.'); throw e; }
    return w;
}

async function revocar(wsId, { motivo, por, admin, rev }) {
    const esperado = revAdmin(rev);
    const m = texto(motivo, 300);
    if (!m) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo');
    const s = await Suscripcion.findOne({ workspaceId: String(wsId) }).lean();
    if (s?.origen === 'proveedor' && enVigor(s)) throw prepagoAdmin(s);
    if (!s || !['activa', 'cancelada'].includes(s.estado)) {
        if (esperado !== (s ? s.rev : null)) throw await conflicto(wsId, 'El plan de este espacio cambió mientras tanto. Revisa el estado actual.');
        throw new ErrorNegocio(409, 'SIN_SUSCRIPCION', 'El espacio ya está en el plan base');
    }
    const ok = esperado !== null && await enCerco(s.workspaceId, ['activo', 'desactivado', 'suspendido'], null, session => cambiar({ _id: s._id, rev: esperado, estado: { $in: ['activa', 'cancelada'] } },
        { estado: 'vencida', fin: new Date(), renovacionAuto: false }, evento('revocacion', s.planId, por, { admin, detalle: m }), session));
    if (!ok) throw await conflicto(wsId, 'El plan de este espacio cambió mientras tanto. Revisa el estado actual.');
}

/**
 * Vencimientos y renovaciones (tarea periódica). Solo renueva planes sin precio del propietario (sin cobro no hay
 * renovación de pago). Recorre por lotes hasta terminar; cada cambio es condicional (rev) y lleva su movimiento.
 */
async function procesarVencimientos({ lote = 200, ahora = new Date() } = {}) {
    let n = 0;
    for (;;) {
        const vencidas = await Suscripcion.find({ estado: { $in: ['activa', 'cancelada'] }, fin: { $ne: null, $lte: ahora } }).limit(lote).lean();
        let hechos = 0;
        for (const s of vencidas) {
            const p = await Plan.findById(s.planId).lean();
            const ok = renuevaSola(s, p)
                ? await cambiar({ _id: s._id, rev: s.rev }, { fin: finEfectivo(s, p, ahora) }, evento('renovacion', s.planId, 'sistema', { importe: 0 }))
                : await cambiar({ _id: s._id, rev: s.rev }, { estado: 'vencida', renovacionAuto: false }, evento('vencimiento', s.planId, 'sistema'));
            if (ok) { hechos++; await volcarDe(s.workspaceId); }
        }
        n += hechos;
        if (vencidas.length < lote || !hechos) return n;   // sin progreso (conflictos): lo retoma la próxima pasada
    }
}

/**
 * Antes de borrar un espacio: vuelca su bandeja de salida y separa el historial.
 *  - Movimientos con importe (cobros y reembolsos): evidencia financiera. Se seudonimizan (sin autoría del usuario ni detalle libre; el workspaceId sigue enlazable)
 *    y se conservan con `retenido` hasta `purgarEn` (TTL); sin plazo configurado, `purgarEn` queda null y el
 *    caso figura como decisión pendiente. Solo el panel admin con permiso «finanzas» los consulta.
 *  - Movimientos sin importe (todos hoy, sin cobros): datos operativos; se eliminan con el espacio. La autoría
 *    administrativa de asignaciones y revocaciones sigue en la auditoría del panel admin.
 * Idempotente: una eliminación interrumpida y reintentada no duplica ni pierde nada.
 */
async function alEliminarEspacio(wsId) {
    await volcar(await Suscripcion.findOne({ workspaceId: wsId, 'pendientes.0': { $exists: true } }).lean());
    const dias = diasRetencion();
    await Movimiento.updateMany({ workspaceId: wsId, importe: { $nin: [null, 0] }, retenido: { $ne: true } },   // cobros y reembolsos
        { $set: { retenido: true, por: '', detalle: '', purgarEn: dias ? new Date(Date.now() + dias * 864e5) : null } });
    await Movimiento.deleteMany({ workspaceId: wsId, retenido: { $ne: true } });
    await Suscripcion.deleteMany({ workspaceId: wsId });
}

/** Panel admin (finanzas): movimientos retenidos de espacios eliminados. Paginado; sin datos de usuario. */
async function retenidos(antes) {
    const f = { retenido: true };
    if (antes && !isNaN(new Date(antes))) f.fecha = { $lt: new Date(antes) };
    return (await Movimiento.find(f).sort({ fecha: -1, _id: -1 }).limit(50).lean())
        .map(m => ({ espacio: m.workspaceId, tipo: m.tipo, plan: m.planId, importe: m.importe, moneda: m.moneda, fecha: m.fecha, admin: m.admin || '', purgarEn: m.purgarEn }));
}

const POR_PAGINA_MOV = 50;
async function historial(wsId, antes, { admin = false } = {}) {
    await volcarDe(wsId);   // el historial refleja ya los cambios confirmados aunque un volcado anterior fallara
    const f = { workspaceId: wsId, ...(B.filtroCursor(antes, 'fecha', x => mongoose.isValidObjectId(x)) || {}) };
    return (await Movimiento.find(f).sort({ fecha: -1, _id: -1 }).limit(POR_PAGINA_MOV).lean())
        .map(m => ({ id: String(m._id), tipo: m.tipo, plan: m.planId, importe: m.importe, moneda: m.moneda || '', detalle: m.detalle || '', fecha: m.fecha, por: m.por,   // '@usuario', 'Lurveta' o 'sistema'
            ...(admin ? { admin: m.admin || '' } : {}) }));
}

module.exports = {
    cobrosHabilitados, estadoCobros, SHIELD_CLOUD_OPERATIVO, FUNCIONES, FUNCIONES_SIN_EFECTO, funcionesPublicas, RECURSOS, BASE, Plan, Suscripcion, Movimiento,
    asegurarBase, asegurarCatalogo, CATALOGO, vistaPlan, vigente, capacidades, academyVigente, asegurarUso, reservar, altaAtomica, sumar, liberar, recalcularUso, contarReal,
    listarPlanes, crearPlan, editarPlan, suscribir, cancelar, reanudar, asignar, revocar, procesarVencimientos, historial, volcarDe, POR_PAGINA_MOV,
    cotizar, aplicarPago, revertirPago, reembolsoSinEspacio,
    registro, volcar, volcarPendientes, alEliminarEspacio, retenidos, diasRetencion,
};
