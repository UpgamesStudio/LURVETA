/**
 * Archivos alojados (Cloudflare R2) de un espacio Business: cuota, ciclo de vida, revisión y entrega.
 *
 * Reglas:
 *  - El cliente nunca decide dueño, clave, bucket ni cuota: todo sale del espacio y del rol resueltos en el servidor.
 *  - La cuota se RESERVA antes de firmar nada, en la misma transacción que crea el registro (y que el cerco del
 *    espacio): dos subidas simultáneas, de la misma persona o de miembros distintos, no pueden superar el plan ni el
 *    tope global. `cuenta` marca si el archivo ocupa cuota; liberar es idempotente (condición sobre `cuenta`).
 *  - Antes de cerrar una subida se cuentan los bytes REALMENTE recibidos. Si no coinciden con lo reservado, no se
 *    cierra; si exceden, se aborta: no existe un objeto más grande que su reserva.
 *  - Un archivo en cuarentena no se entrega a nadie. Lo analiza ClamAV (modulos/antivirus.js), sin revisión humana:
 *    sin detecciones → se publica (revision.metodo 'antivirus', con motor y firmas); detección o error de análisis →
 *    se rechaza; clamd caído → se reintenta y, tras ANALISIS_INTENTOS, se rechaza. Nada sale de cuarentena sin pasar
 *    por el antivirus: el panel admin ya no aprueba a mano (solo puede rechazar o retirar).
 *    «Sin detecciones» no es «libre de malware»: nunca se muestra como «limpio» ni «seguro».
 *  - Lo aprobado se copia a una clave nueva del destino definitivo, donde el cliente no puede escribir: una URL de
 *    subida antigua no puede reemplazar un archivo aprobado.
 *
 * Estados: subiendo → cuarentena → aprobado | rechazado ; subiendo → expirado ; cualquiera → eliminando → eliminado.
 * Contrato y decisiones pendientes: docs/almacenamiento-r2.md.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const B = require('./business');
const E = require('./businessEquipos');
const P = require('./businessPlanes');
const A = require('./almacenamiento');
const { ErrorNegocio, Workspace } = B;

const ESTADOS = ['subiendo', 'cuarentena', 'aprobado', 'rechazado', 'expirado', 'eliminando', 'eliminado'];
const HORAS_SUBIDA = 24;          // plazo para terminar (y reanudar) una subida; después se aborta y se libera su reserva
const MAX_SIMULTANEAS = 3;        // subidas abiertas a la vez por espacio
const MAX_URLS = 20;              // partes firmadas por petición
const id = pre => () => pre + crypto.randomBytes(12).toString('hex');
const esId = v => /^arc_[0-9a-f]{24}$/.test(String(v ?? ''));

const Archivo = mongoose.models.Archivo || mongoose.model('Archivo', new mongoose.Schema({
    _id:         { type: String, default: id('arc_') },
    workspaceId: { type: String, required: true },
    creadoPor:   { type: mongoose.Schema.Types.ObjectId, required: true },
    juegoId:     { type: String, default: null },        // publicación a la que pertenece (del propietario del espacio); null = sin asignar
    version:     { type: Number, default: 1 },           // nº de archivo dentro de la publicación
    vigente:     { type: Boolean, default: false },      // el que entrega «Descargar» (como mucho uno por publicación)
    nombre:      { type: String, required: true, maxlength: 150 },
    bytes:       { type: Number, required: true },       // tamaño reservado; tras cerrar, tamaño real verificado (son iguales)
    tipo:        { type: String, default: 'application/octet-stream', maxlength: 100 },   // declarado por el cliente: informativo
    estado:      { type: String, enum: ESTADOS, required: true },
    cuenta:      { type: Boolean, default: true },       // ocupa cuota del espacio y del tope global
    clave:       { type: String, required: true },       // objeto en cuarentena (generada aquí; nunca sale al cliente)
    claveFinal:  { type: String, default: null },        // objeto en el destino definitivo (tras aprobar)
    subida:      { type: String, default: null },        // id de la subida multiparte abierta
    partes:      { type: Number, required: true },
    parteBytes:  { type: Number, required: true },
    etag:        { type: String, default: null },        // del objeto verificado en cuarentena (condición de la copia)
    idem:        { type: String, default: null },        // clave de idempotencia del cliente: un reintento no reserva dos veces
    expira:      { type: Date, default: null },          // límite de una subida abierta
    // `antivirus` = sin detecciones de ClamAV (motor = versión del motor y de las firmas); `manual` = decisión de una
    // persona (rechazar o retirar; antes de F3 también aprobar). Ninguno equivale a «libre de malware».
    revision:    { por: String, fecha: Date, motivo: { type: String, maxlength: 300 }, metodo: { type: String, enum: ['manual', 'antivirus'] }, motor: { type: String, maxlength: 120 } },
    // Análisis en curso o pendiente: intentos fallidos por infraestructura, bloqueo de quien analiza y último error
    analisis:    { intentos: { type: Number, default: 0 }, hasta: Date, error: { type: String, maxlength: 160 } },
    motivoFin:   { type: String, maxlength: 60, default: '' },   // por qué expiró o se eliminó (cancelado, plazo, tamaño, espacio…)
    rev:         { type: Number, default: 0 },
}, { collection: 'archivos', timestamps: true }));
Archivo.schema.index({ workspaceId: 1, createdAt: -1 });
Archivo.schema.index({ workspaceId: 1, idem: 1 }, { unique: true, partialFilterExpression: { idem: { $type: 'string' } } });
Archivo.schema.index({ juegoId: 1, vigente: 1 }, { partialFilterExpression: { vigente: true } });
Archivo.schema.index({ estado: 1, expira: 1 });
Archivo.schema.index({ estado: 1, createdAt: 1 });

// Tope global: un único contador para todo lo alojado (reservas y cuarentena incluidas).
const Uso = mongoose.models.AlmacenamientoUso || mongoose.model('AlmacenamientoUso', new mongoose.Schema({
    _id: String, bytes: { type: Number, default: 0 },
}, { collection: 'almacenamiento_uso' }));
const asegurarUso = () => Uso.updateOne({ _id: 'global' }, { $setOnInsert: { bytes: 0 } }, { upsert: true }).catch(e => { if (e.code !== 11000) throw e; });

// ── Adaptador (uno por proceso; las pruebas inyectan el doble en memoria) ──
let adaptador = null, entorno = process.env;
function usar(alm, env) { adaptador = alm; if (env) entorno = env; }
const cfg = () => A.config(entorno);
function alm() {
    if (!adaptador) adaptador = A.crear(entorno);   // lanza si falta configuración: quien llama ya comprobó cfg()
    return adaptador;
}
const NO_DISPONIBLE = motivo => new ErrorNegocio(503, 'ALMACENAMIENTO_NO_DISPONIBLE', motivo);
/** Fallo del proveedor: el detalle va al registro del servidor, nunca al cliente. */
async function proveedor(op, fn) {
    try { return await fn(); }
    catch (e) {
        console.warn(`[archivos] R2 ${op}: ${e?.name || 'Error'} ${e?.$metadata?.httpStatusCode || ''}`.trim());
        throw new ErrorNegocio(502, 'ALMACENAMIENTO_FALLO', 'El almacenamiento no respondió. Inténtalo de nuevo en unos minutos.');
    }
}

// ── Cuota ──
/**
 * Bytes que el espacio puede alojar. Sale del plan vigente del ESPACIO (límite `almacenamientoGb`); no se suma con
 * nada. Si el PROPIETARIO tiene Premium vigente, el espacio sube hasta STORAGE_PREMIUM_GB (10 por defecto, decisión del
 * dueño en F3; 0 lo desactiva), y con Avanzado vigente hasta STORAGE_AVANZADO_GB (20). No se suma: es un mínimo.
 * El Premium de un miembro nunca amplía un espacio ajeno.
 */
const gbEnv = (v, d) => ([undefined, ''].includes(v) ? d : Number(v));
const premiumGb = () => gbEnv(entorno.STORAGE_PREMIUM_GB, 10);
const avanzadoGb = () => gbEnv(entorno.STORAGE_AVANZADO_GB, 20);

async function limiteDe(w, session = null) {
    const { plan } = await P.vigente(w._id, new Date(), session);
    let gb = P.vistaPlan(plan).limites.almacenamientoGb;
    const pgb = premiumGb(), agb = avanzadoGb(), D = require('./derechos');
    if ((Number.isInteger(pgb) && pgb > gb) || (Number.isInteger(agb) && agb > gb)) {
        const dueno = await mongoose.model('Usuario').findById(w.duenoId).select('planHasta avanzadoHasta').session(session).lean();
        if (D.premium(dueno) && Number.isInteger(pgb)) gb = Math.max(gb, pgb);
        if (D.avanzado(dueno) && Number.isInteger(agb)) gb = Math.max(gb, agb);
    }
    return gb * A.GB;
}

async function reservar(w, bytes, session) {
    const limite = await limiteDe(w, session);
    const cabe = bytes <= limite ? [{ usoBytes: { $lte: limite - bytes } }, { usoBytes: { $exists: false } }] : [{ usoBytes: { $lte: limite - bytes } }];
    const r = await Workspace.updateOne({ _id: w._id, $or: cabe }, { $inc: { usoBytes: bytes } }, { session, timestamps: false });
    if (!r.modifiedCount) {
        const usado = (await Workspace.findById(w._id).select('usoBytes').session(session).lean())?.usoBytes || 0;
        throw Object.assign(new ErrorNegocio(409, 'CUOTA', 'No queda espacio suficiente en el almacenamiento de tu plan para este archivo.'), { limite, actual: usado });
    }
    const g = await Uso.updateOne({ _id: 'global', bytes: { $lte: cfg().limiteGlobal - bytes } }, { $inc: { bytes } }, { session });
    // Abortar la transacción deshace también la reserva del espacio
    if (!g.modifiedCount) throw NO_DISPONIBLE('El alojamiento de archivos está completo por ahora. Inténtalo más tarde o escríbenos a soporte.');
}

/** Devuelve la cuota de un archivo una sola vez (condición sobre `cuenta`) junto con su cambio de estado. */
async function soltar(filtro, cambios) {
    return B.transaccion(async session => {
        const a = await Archivo.findOneAndUpdate({ ...filtro, cuenta: true }, { $set: { ...cambios, cuenta: false }, $inc: { rev: 1 } }, { session, returnDocument: 'after' }).lean();
        if (!a) return null;
        await Workspace.updateOne({ _id: a.workspaceId, usoBytes: { $gte: a.bytes } }, { $inc: { usoBytes: -a.bytes } }, { session, timestamps: false });
        await Uso.updateOne({ _id: 'global', bytes: { $gte: a.bytes } }, { $inc: { bytes: -a.bytes } }, { session });
        return a;
    });
}

// ── Vistas ──
const AVISO_REVISION = 'Revisado por el equipo de Lurveta. No es un análisis antivirus.';   // aprobados antes de F3
const AVISO_ANTIVIRUS = 'Analizado con el antivirus ClamAV sin detecciones. Ningún antivirus garantiza que un archivo sea seguro.';
function vista(a, { admin = false } = {}) {
    if (!a) return null;
    const v = {
        id: a._id, nombre: a.nombre, bytes: a.bytes, tipo: a.tipo, estado: a.estado, juegoId: a.juegoId, version: a.version, vigente: !!a.vigente,
        creado: a.createdAt, actualizado: a.updatedAt, rev: a.rev || 0,
        ...(a.estado === 'subiendo' ? { partes: a.partes, parteBytes: a.parteBytes, expira: a.expira } : {}),
        ...(a.estado === 'aprobado' ? { revision: { fecha: a.revision?.fecha || null, alcance: a.revision?.metodo === 'antivirus' ? AVISO_ANTIVIRUS : AVISO_REVISION } } : {}),
        ...(a.estado === 'rechazado' ? { motivo: a.revision?.motivo || '' } : {}),
        ...(a.motivoFin ? { motivoFin: a.motivoFin } : {}),
    };
    if (admin) Object.assign(v, { workspaceId: a.workspaceId, creadoPor: String(a.creadoPor), cuenta: !!a.cuenta, revision: a.revision || null });
    return v;
}

/** Estado del servicio para el panel del espacio: qué se puede hacer hoy y por qué no, sin detalles internos. */
function disponibilidad() {
    const c = cfg();
    const subidas = c.subidas && c.limiteGlobal > 0;
    return {
        subidas, descargas: c.descargas,
        motivo: subidas ? '' : 'La subida de archivos a Lurveta no está disponible en este momento. Inténtalo de nuevo en unos minutos.',
        maxArchivoBytes: c.maxArchivo, parteBytes: c.parte, horasSubida: HORAS_SUBIDA, simultaneas: MAX_SIMULTANEAS,
        analisis: 'Cada archivo lo analiza automáticamente el antivirus ClamAV antes de poder descargarse: si detecta algo o no puede analizarlo (por ejemplo, un comprimido con contraseña), se rechaza y se borra. Ningún antivirus garantiza que un archivo sea seguro.',
    };
}

async function resumen(ctx) {
    E.exigir(ctx, 'archivos.ver', { escritura: false });
    const [limite, w] = await Promise.all([limiteDe(ctx.w), Workspace.findById(ctx.w._id).select('usoBytes').lean()]);
    return { limiteBytes: limite, usadoBytes: w?.usoBytes || 0, ...disponibilidad() };
}

// ── Validación de la petición de subida ──
function limpiarNombre(v) {
    const n = String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 150);
    if (!n) throw new ErrorNegocio(400, 'NOMBRE', 'El archivo necesita un nombre');
    return n;
}
const limpiarTipo = v => /^[a-z0-9][a-z0-9.+-]{0,40}\/[a-z0-9][a-z0-9.+-]{0,50}$/i.test(String(v || '')) ? String(v).toLowerCase() : 'application/octet-stream';

async function publicacionDe(w, juegoId, session = null) {
    if (juegoId == null || juegoId === '') return null;
    if (typeof juegoId !== 'string' || !/^[a-f0-9]{24}$/i.test(juegoId)) throw new ErrorNegocio(400, 'PUBLICACION', 'Publicación no válida');
    const autor = await E.duenoUsuario(w, session);
    const j = await mongoose.model('Juego').findOne({ _id: juegoId, usuario: autor }).select('_id category').session(session).lean();
    if (!j) throw new ErrorNegocio(404, 'PUBLICACION', 'Esa publicación no pertenece a este espacio');
    if (j.category === 'Video') throw new ErrorNegocio(400, 'PUBLICACION', 'Los videos no llevan archivo de descarga');
    return String(j._id);
}

// ── Subida ──
/**
 * Abre una subida: valida, reserva cuota y crea el registro en UNA transacción; después abre la subida multiparte.
 * Un corte entre ambos pasos deja un registro «subiendo» sin subida abierta: no se puede usar y el mantenimiento lo
 * expira y libera. Con `idem`, repetir la petición devuelve la misma subida.
 */
async function iniciar(ctx, datos = {}) {
    E.exigir(ctx, 'archivos.subir');
    const c = cfg();
    if (!c.subidas || !c.limiteGlobal) throw NO_DISPONIBLE(disponibilidad().motivo);
    const nombre = limpiarNombre(datos.nombre), tipo = limpiarTipo(datos.tipo), bytes = datos.bytes;
    if (!Number.isSafeInteger(bytes) || bytes < 1) throw new ErrorNegocio(400, 'TAMANO', 'Indica el tamaño del archivo en bytes');
    if (bytes > c.maxArchivo) throw Object.assign(new ErrorNegocio(413, 'TAMANO', 'El archivo supera el tamaño máximo por archivo.'), { limite: c.maxArchivo });
    const partes = Math.ceil(bytes / c.parte);
    if (partes > A.PARTES_MAX) throw new ErrorNegocio(413, 'TAMANO', 'El archivo es demasiado grande para subirse.');
    const idem = datos.idem == null ? null : String(datos.idem);
    if (idem !== null && !/^[A-Za-z0-9_-]{8,64}$/.test(idem)) throw new ErrorNegocio(400, 'IDEM', 'Identificador de subida no válido');

    const repetida = a => {
        if (a.bytes !== bytes || a.nombre !== nombre || a.estado !== 'subiendo') throw new ErrorNegocio(409, 'IDEM', 'Ese identificador de subida ya se usó con otro archivo');
        return a;
    };
    if (idem) { const ya = await Archivo.findOne({ workspaceId: ctx.w._id, idem }).lean(); if (ya) return abrir(repetida(ya), tipo); }

    let a;
    try {
        a = await E.operar(ctx, 'archivos.subir', async (cx, session) => {
            const juegoId = await publicacionDe(cx.w, datos.juegoId, session);
            if (await Archivo.countDocuments({ workspaceId: cx.w._id, estado: 'subiendo' }).session(session) >= MAX_SIMULTANEAS)
                throw new ErrorNegocio(429, 'SUBIDAS_SIMULTANEAS', `Termina o cancela una subida antes de empezar otra (máximo ${MAX_SIMULTANEAS} a la vez).`);
            await reservar(cx.w, bytes, session);
            const version = juegoId ? (await Archivo.countDocuments({ juegoId }).session(session)) + 1 : 1;
            const _id = id('arc_')();
            const [doc] = await Archivo.create([{
                _id, workspaceId: cx.w._id, creadoPor: cx.u._id, juegoId, version, nombre, bytes, tipo, estado: 'subiendo', cuenta: true,
                clave: `ws/${cx.w._id}/${_id}/${crypto.randomBytes(16).toString('hex')}`, partes, parteBytes: c.parte, idem,
                expira: new Date(Date.now() + HORAS_SUBIDA * 3600e3),
            }], { session });
            await E.anotar(cx, 'archivo.subir', { tipo: 'archivo', id: _id, nombre }, '', session);
            return doc.toObject();
        });
    } catch (e) {
        // Dos peticiones iguales a la vez: la segunda choca con el índice único y recibe la subida de la primera
        if (e?.code === 11000 && idem) { const ya = await Archivo.findOne({ workspaceId: ctx.w._id, idem }).lean(); if (ya) return abrir(repetida(ya), tipo); }
        throw e;
    }
    return abrir(a, tipo);
}

/** Abre la subida multiparte si aún no existe (idempotente por registro). Si R2 falla, la reserva se devuelve. */
async function abrir(a, tipo) {
    if (a.subida) return a;
    let subida;
    try { subida = await proveedor('iniciar', () => alm().iniciar(a.clave, tipo || a.tipo)); }
    catch (e) { await soltar({ _id: a._id, estado: 'subiendo', subida: null }, { estado: 'expirado', motivoFin: 'almacenamiento' }); throw e; }
    const r = await Archivo.findOneAndUpdate({ _id: a._id, estado: 'subiendo', subida: null }, { $set: { subida }, $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
    if (r) return r;
    await alm().abortar(a.clave, subida).catch(() => {});   // otra petición la abrió antes: esta sobra
    const fresco = await Archivo.findById(a._id).lean();
    if (fresco?.estado !== 'subiendo' || !fresco.subida) throw new ErrorNegocio(409, 'ESTADO', 'La subida ya no está abierta');
    return fresco;
}

async function buscar(ctx, archivoId, permiso, { escritura = true } = {}) {
    E.exigir(ctx, permiso, { escritura });
    if (!esId(archivoId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    // El espacio va en el filtro: un id de otro espacio no existe para esta petición
    const a = await Archivo.findOne({ _id: archivoId, workspaceId: ctx.w._id, estado: { $ne: 'eliminado' } }).lean();
    if (!a) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    return a;
}
function abierta(a) {
    if (a.estado !== 'subiendo' || !a.subida) throw new ErrorNegocio(409, 'ESTADO', 'La subida ya no está abierta');
    if (a.expira && a.expira <= new Date()) throw new ErrorNegocio(410, 'EXPIRADA', 'La subida caducó. Empieza de nuevo.');
    return a;
}
const tamanoParte = (a, n) => n < a.partes ? a.parteBytes : a.bytes - a.parteBytes * (a.partes - 1);

/** URLs firmadas para partes concretas de ESTA subida. Vuelven a pedirse al reanudar; no se guardan en ningún sitio. */
async function urlsPartes(ctx, archivoId, numeros) {
    const c = cfg();
    if (!c.subidas) throw NO_DISPONIBLE(disponibilidad().motivo);
    const a = abierta(await buscar(ctx, archivoId, 'archivos.subir'));
    if (!Array.isArray(numeros) || !numeros.length || numeros.length > MAX_URLS) throw new ErrorNegocio(400, 'PARTES', `Pide entre 1 y ${MAX_URLS} partes por vez`);
    const ns = [...new Set(numeros)];
    if (!ns.every(n => Number.isInteger(n) && n >= 1 && n <= a.partes)) throw new ErrorNegocio(400, 'PARTES', 'Número de parte fuera de rango');
    const urls = await proveedor('urlParte', () => Promise.all(ns.map(async n => ({ n, bytes: tamanoParte(a, n), url: await alm().urlParte(a.clave, a.subida, n, c.ttl) }))));
    return { urls, ttl: c.ttl };
}

/** Partes ya recibidas (para reanudar tras una recarga o un corte de red). */
async function progreso(ctx, archivoId) {
    const a = await buscar(ctx, archivoId, 'archivos.ver', { escritura: false });
    if (a.estado !== 'subiendo' || !a.subida) return { archivo: vista(a), recibidas: [] };
    const partes = await proveedor('partes', () => alm().partes(a.clave, a.subida));
    return { archivo: vista(a), recibidas: partes.filter(p => p.n <= a.partes && p.bytes === tamanoParte(a, p.n)).map(p => p.n) };
}

/**
 * Cierra la subida. Cuenta lo realmente recibido: si falta algo, responde qué partes faltan (se puede seguir); si hay
 * algo de más o de otro tamaño, aborta y libera (no es un error de red, es una subida que no respeta su reserva).
 * Idempotente: repetirla tras un corte devuelve el archivo ya en cuarentena.
 */
async function completar(ctx, archivoId) {
    let a = await buscar(ctx, archivoId, 'archivos.subir');
    if (a.estado === 'cuarentena') return a;
    abierta(a);
    // Otra petición (doble clic, reintento) pudo cerrarla un instante antes: entonces el objeto ya existe y la lista
    // de partes ya no. Lo decide siempre el objeto, no el error.
    const yaCerrada = () => alm().cabecera('cuarentena', a.clave).catch(() => null);
    const recibidas = await alm().partes(a.clave, a.subida).catch(e => { console.warn(`[archivos] R2 partes: ${e?.name || 'Error'}`); return null; });
    if (!recibidas) { if (!(await yaCerrada())) throw new ErrorNegocio(502, 'ALMACENAMIENTO_FALLO', 'El almacenamiento no respondió. Inténtalo de nuevo en unos minutos.'); }
    else {
        const ajena = recibidas.find(p => p.n > a.partes || p.bytes > tamanoParte(a, p.n));
        if (ajena) {
            await descartar(a, 'tamaño');
            throw new ErrorNegocio(409, 'TAMANO', 'Lo subido no coincide con el tamaño declarado. La subida se canceló.');
        }
        const buenas = new Map(recibidas.filter(p => p.bytes === tamanoParte(a, p.n)).map(p => [p.n, p]));
        const faltan = []; for (let n = 1; n <= a.partes; n++) if (!buenas.has(n)) faltan.push(n);
        if (faltan.length) { if (!(await yaCerrada())) throw Object.assign(new ErrorNegocio(409, 'INCOMPLETA', 'Faltan partes por subir.'), { faltan: faltan.slice(0, 200) }); }
        else {
            try { await alm().cerrar(a.clave, a.subida, [...buenas.values()].sort((x, y) => x.n - y.n)); }
            catch (e) { if (!(await yaCerrada())) { console.warn(`[archivos] R2 cerrar: ${e?.name || 'Error'}`); throw new ErrorNegocio(502, 'ALMACENAMIENTO_FALLO', 'No se pudo cerrar la subida. Inténtalo de nuevo.'); } }
        }
    }
    const obj = await proveedor('cabecera', () => alm().cabecera('cuarentena', a.clave));
    if (!obj || obj.bytes !== a.bytes) {
        await descartar(a, 'tamaño');
        throw new ErrorNegocio(409, 'TAMANO', 'El archivo recibido no coincide con el tamaño declarado. La subida se canceló.');
    }
    const r = await Archivo.findOneAndUpdate({ _id: a._id, estado: 'subiendo' }, { $set: { estado: 'cuarentena', etag: obj.etag, subida: null, expira: null }, $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
    a = r || await Archivo.findById(a._id).lean();
    if (a?.estado !== 'cuarentena') throw new ErrorNegocio(409, 'ESTADO', 'La subida ya no está abierta');
    return a;
}

/** Aborta la subida, borra lo que hubiera y devuelve la reserva. Idempotente. */
async function descartar(a, motivo) {
    if (a.subida) await alm().abortar(a.clave, a.subida);
    await alm().borrar('cuarentena', a.clave);
    return soltar({ _id: a._id, estado: 'subiendo' }, { estado: 'expirado', motivoFin: motivo, subida: null, expira: null });
}

async function cancelar(ctx, archivoId) {
    const a = await buscar(ctx, archivoId, 'archivos.subir');
    if (a.estado !== 'subiendo') throw new ErrorNegocio(409, 'ESTADO', 'Solo se cancela una subida en curso');
    await proveedor('abortar', () => descartar(a, 'cancelado'));
    return Archivo.findById(a._id).lean();
}

// ── Gestión ──
async function listar(ctx, { estado, juegoId, antes } = {}) {
    E.exigir(ctx, 'archivos.ver', { escritura: false });
    const f = { workspaceId: ctx.w._id, estado: ESTADOS.includes(estado) && estado !== 'eliminado' ? estado : { $nin: ['eliminado', 'expirado'] } };
    if (typeof juegoId === 'string' && /^[a-f0-9]{24}$/i.test(juegoId)) f.juegoId = juegoId.toLowerCase();
    const cursor = B.filtroCursor(antes, 'createdAt', esId);
    const lista = await Archivo.find(cursor ? { $and: [f, cursor] } : f).sort({ createdAt: -1, _id: -1 }).limit(51).lean();
    const pagina = lista.slice(0, 50), ultimo = pagina[pagina.length - 1];
    return { archivos: pagina.map(a => vista(a)), siguiente: lista.length > 50 ? `${ultimo.createdAt.toISOString()}|${ultimo._id}` : null };
}

/**
 * Elimina un archivo del espacio. Primero se marca (deja de entregarse al instante), después se borran los objetos y
 * solo entonces se devuelve la cuota: si R2 falla a mitad, queda «eliminando» y el mantenimiento lo termina.
 */
async function eliminar(ctx, archivoId) {
    const a = await buscar(ctx, archivoId, 'archivos.eliminar');
    if (a.estado === 'subiendo') throw new ErrorNegocio(409, 'ESTADO', 'Cancela la subida en lugar de eliminarla');
    await E.operar(ctx, 'archivos.eliminar', async (cx, session) => {
        const r = await Archivo.updateOne({ _id: a._id, workspaceId: cx.w._id, estado: { $in: ['cuarentena', 'aprobado', 'rechazado', 'eliminando'] } }, { $set: { estado: 'eliminando', vigente: false, motivoFin: 'usuario' }, $inc: { rev: 1 } }, { session });
        if (!r.matchedCount) throw new ErrorNegocio(409, 'ESTADO', 'El archivo cambió mientras tanto. Recarga e inténtalo de nuevo.');
        await E.anotar(cx, 'archivo.eliminar', { tipo: 'archivo', id: a._id, nombre: a.nombre }, '', session);
    });
    await terminarEliminacion(a._id).catch(e => console.warn(`[archivos] eliminación ${a._id} pendiente: ${e.code || e.name}`));
    await reflejarEnPublicacion(a.juegoId);
    return { id: a._id };
}

async function borrarObjetos(a) {
    if (a.subida) await alm().abortar(a.clave, a.subida);
    await alm().borrar('cuarentena', a.clave);
    if (a.claveFinal) await alm().borrar('definitivo', a.claveFinal);
}
async function terminarEliminacion(archivoId) {
    const a = await Archivo.findOne({ _id: archivoId, estado: 'eliminando' }).lean();
    if (!a) return false;
    await borrarObjetos(a);
    // `eliminado` conserva el registro mínimo (auditoría); si ya no ocupaba cuota, solo cambia el estado
    if (!(await soltar({ _id: a._id, estado: 'eliminando' }, { estado: 'eliminado', vigente: false })))
        await Archivo.updateOne({ _id: a._id, estado: 'eliminando' }, { $set: { estado: 'eliminado', vigente: false }, $inc: { rev: 1 } });
    return true;
}

/** Asigna (o quita) la publicación de un archivo. El aprobado pasa a ser el vigente de su publicación. */
async function asignar(ctx, archivoId, juegoId) {
    const a = await buscar(ctx, archivoId, 'archivos.subir');
    if (!['cuarentena', 'aprobado'].includes(a.estado)) throw new ErrorNegocio(409, 'ESTADO', 'Este archivo no se puede asignar ahora');
    return E.operar(ctx, 'archivos.subir', async (cx, session) => {
        const destino = await publicacionDe(cx.w, juegoId, session);
        if (destino && a.estado === 'aprobado') await Archivo.updateMany({ juegoId: destino, vigente: true, _id: { $ne: a._id } }, { $set: { vigente: false }, $inc: { rev: 1 } }, { session });
        const version = destino && destino !== a.juegoId ? (await Archivo.countDocuments({ juegoId: destino }).session(session)) + 1 : a.version;
        const r = await Archivo.findOneAndUpdate({ _id: a._id, workspaceId: cx.w._id, estado: a.estado }, { $set: { juegoId: destino, version, vigente: !!destino && a.estado === 'aprobado' }, $inc: { rev: 1 } }, { session, returnDocument: 'after' }).lean();
        if (!r) throw new ErrorNegocio(409, 'ESTADO', 'El archivo cambió mientras tanto. Recarga e inténtalo de nuevo.');
        return r;
    }).then(async r => { await reflejarEnPublicacion(a.juegoId); if (r.juegoId !== a.juegoId) await reflejarEnPublicacion(r.juegoId); return r; });
}

// ── Publicaciones sin enlace externo ──
const { ALOJADO } = require('./descargas');
/**
 * Refleja en una publicación alojada (link = ALOJADO) si su archivo se puede descargar: «online» con un archivo vigente
 * aprobado, «revision» mientras alguno está en análisis y «caido» si no queda ninguno. Las publicaciones con enlace
 * externo no se tocan. Nunca lanza: es un reflejo del estado, no parte de la operación que lo cambió.
 */
async function reflejarEnPublicacion(juegoId) {
    if (!juegoId) return;
    try {
        const listo = await Archivo.exists({ juegoId: String(juegoId), vigente: true, estado: 'aprobado' });
        const analisis = !listo && await Archivo.exists({ juegoId: String(juegoId), estado: { $in: ['subiendo', 'cuarentena'] } });
        await mongoose.model('Juego').updateOne({ _id: juegoId, link: ALOJADO }, { $set: { linkStatus: listo ? 'online' : analisis ? 'revision' : 'caido' } });
    } catch (e) { console.warn(`[archivos] estado de la publicación ${juegoId}: ${e.code || e.name}`); }
}

/**
 * Archivo que `usuario` puede usar al crear una publicación: de un espacio activo cuyo propietario es él, ya subido
 * (en análisis o disponible) y aún sin publicación. El cliente solo envía el id; dueño y estado se comprueban aquí.
 */
async function paraPublicar(usuario, archivoId) {
    // Solo un texto con forma de id llega a la consulta (nunca un objeto del cuerpo de la petición)
    if (typeof archivoId !== 'string' || !esId(archivoId)) throw new ErrorNegocio(400, 'ARCHIVO', 'El archivo no es válido. Súbelo de nuevo.');
    const a = await Archivo.findOne({ _id: { $eq: archivoId }, estado: { $in: ['cuarentena', 'aprobado'] } }).lean();
    const w = a && await Workspace.findById(a.workspaceId).select('estado duenoId').lean();
    if (!a || !w || w.estado !== 'activo' || await E.duenoUsuario(w) !== usuario) throw new ErrorNegocio(404, 'ARCHIVO', 'No encontramos ese archivo en tu espacio. Súbelo de nuevo.');
    if (a.juegoId) throw new ErrorNegocio(409, 'ARCHIVO', 'Ese archivo ya pertenece a otra publicación.');
    return a;
}

/** Enlaza el archivo a la publicación recién creada. Si estaba aprobado pasa a ser el que entrega «Descargar». */
async function vincular(archivoId, juegoId) {
    const r = await B.transaccion(async session => {
        const a = await Archivo.findOne({ _id: { $eq: String(archivoId) }, juegoId: null, estado: { $in: ['cuarentena', 'aprobado'] } }).session(session).lean();
        if (!a) throw new ErrorNegocio(409, 'ARCHIVO', 'El archivo cambió mientras se publicaba. Súbelo de nuevo.');
        const destino = String(juegoId), vigente = a.estado === 'aprobado';
        const version = (await Archivo.countDocuments({ juegoId: destino }).session(session)) + 1;
        if (vigente) await Archivo.updateMany({ juegoId: destino, vigente: true }, { $set: { vigente: false }, $inc: { rev: 1 } }, { session });
        const hecho = await Archivo.findOneAndUpdate({ _id: a._id, rev: a.rev, juegoId: null }, { $set: { juegoId: destino, version, vigente }, $inc: { rev: 1 } }, { session, returnDocument: 'after' }).lean();
        if (!hecho) throw new ErrorNegocio(409, 'ARCHIVO', 'El archivo cambió mientras se publicaba. Súbelo de nuevo.');
        return hecho;
    });
    await reflejarEnPublicacion(r.juegoId);
    return r;
}

// ── Revisión (panel admin) ──
const motivoTexto = v => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);

/**
 * Aprueba un archivo en cuarentena: comprueba que el objeto sigue siendo el verificado, lo copia a una clave nueva del
 * destino definitivo (condicionada a su ETag), confirma la copia y solo entonces cambia el estado. Si dos personas
 * aprueban a la vez, una gana y la copia de la otra se borra.
 */
async function aprobar(archivoId, { admin, metodo = 'manual', motor } = {}) {
    if (!esId(archivoId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    const a = await Archivo.findById(archivoId).lean();
    if (!a) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    if (a.estado === 'aprobado') return a;
    if (a.estado !== 'cuarentena') throw new ErrorNegocio(409, 'ESTADO', 'Solo se aprueba un archivo en cuarentena');
    const w = await Workspace.findById(a.workspaceId).select('estado').lean();
    if (!w || w.estado === 'eliminando' || w.estado === 'suspendido') throw new ErrorNegocio(409, 'ESPACIO', 'El espacio de este archivo no está disponible');
    const origen = await proveedor('cabecera', () => alm().cabecera('cuarentena', a.clave));
    if (!origen || origen.bytes !== a.bytes || origen.etag !== a.etag) throw new ErrorNegocio(409, 'OBJETO', 'El objeto en cuarentena no coincide con el archivo registrado. No se puede aprobar.');
    const claveFinal = `ws/${a.workspaceId}/${a._id}/${crypto.randomBytes(16).toString('hex')}`;
    await proveedor('promover', () => alm().promover(a.clave, claveFinal, a.etag));
    const copia = await proveedor('cabecera', () => alm().cabecera('definitivo', claveFinal));
    let r = null;
    if (copia && copia.bytes === a.bytes) r = await B.transaccion(async session => {
        const hecho = await Archivo.findOneAndUpdate({ _id: a._id, estado: 'cuarentena', rev: a.rev }, {
            $set: { estado: 'aprobado', claveFinal, vigente: !!a.juegoId, revision: { por: admin, fecha: new Date(), metodo, ...(motor ? { motor } : {}) } }, $inc: { rev: 1 },
        }, { session, returnDocument: 'after' }).lean();
        // La versión anterior sigue aprobada (y ocupando cuota) hasta que el espacio la elimine; deja de ser la que se entrega
        if (hecho?.juegoId) await Archivo.updateMany({ juegoId: hecho.juegoId, vigente: true, _id: { $ne: hecho._id } }, { $set: { vigente: false }, $inc: { rev: 1 } }, { session });
        return hecho;
    });
    if (!r) {
        await alm().borrar('definitivo', claveFinal).catch(() => {});
        const fresco = await Archivo.findById(a._id).lean();
        if (fresco?.estado === 'aprobado') return fresco;
        throw new ErrorNegocio(409, 'ESTADO', 'El archivo cambió mientras se aprobaba. Recarga e inténtalo de nuevo.');
    }
    // El original en cuarentena ya no hace falta; si este borrado falla, lo retira la regla de ciclo de vida del bucket
    await alm().borrar('cuarentena', a.clave).catch(() => {});
    await reflejarEnPublicacion(r.juegoId);
    return r;
}

// ── Análisis automático (ClamAV) ──
const AV = require('./antivirus');
const ANALISIS_INTENTOS = 6;                        // fallos de infraestructura seguidos antes de rechazar
const ANALISIS_ESPERA = n => Math.min(3600e3, 60e3 * 2 ** n);   // 2, 4, 8… min hasta 1 h entre intentos
const ANALISIS_BLOQUEO = 30 * 60e3;                 // un análisis colgado se puede retomar a los 30 min
let analizador = null;
/** Las pruebas inyectan un analizador falso: (flujo) → { resultado, firma?, detalle? } y version() → texto. */
function usarAnalizador(a) { analizador = a; }
const motorAV = () => analizador || {
    escanear: async f => { await AV.exigirConfiguracion(AV.config(entorno)); return AV.escanear(f, AV.config(entorno)); },
    version: () => AV.version(AV.config(entorno)) };

/**
 * Analiza un archivo en cuarentena. Idempotente y con bloqueo: dos procesos no analizan el mismo archivo a la vez.
 * → 'aprobado' | 'rechazado' | 'reintentar' | null (no le tocaba)
 */
async function analizar(archivoId, ahora = new Date()) {
    if (!analizador && !AV.config(entorno).activo) return null;   // sin antivirus no se publica nada
    const a = await Archivo.findOneAndUpdate(
        { _id: archivoId, estado: 'cuarentena', $or: [{ 'analisis.hasta': null }, { 'analisis.hasta': { $exists: false } }, { 'analisis.hasta': { $lte: ahora } }] },
        { $set: { 'analisis.hasta': new Date(ahora.getTime() + ANALISIS_BLOQUEO) } }, { returnDocument: 'after' }).lean();
    if (!a) return null;
    const motivo = t => `Antivirus: ${t}`;
    let r, motor = '', flujo;
    try {
        const m = motorAV();
        motor = await m.version().catch(() => '');
        flujo = await alm().leer('cuarentena', a.clave, a.etag);
        r = await m.escanear(flujo);
    } catch (e) {
        flujo?.destroy?.();   // no dejar abierta la descarga de R2 si clamd cortó a medias
        // Infraestructura (clamd o R2 caídos, tiempo): se reintenta con espera; al agotar los intentos, se rechaza
        const n = (a.analisis?.intentos || 0) + 1, error = String(e.code || e.name || 'Error').slice(0, 60);
        console.warn(`[archivos] análisis ${a._id}: intento ${n} fallido (${error})`);
        if (n >= ANALISIS_INTENTOS) {
            await rechazar(a._id, { admin: 'antivirus', metodo: 'antivirus', estados: ['cuarentena'], motivo: motivo('no se pudo analizar el archivo tras varios intentos. Vuelve a subirlo.') });
            return 'rechazado';
        }
        await Archivo.updateOne({ _id: a._id, estado: 'cuarentena' }, { $set: { 'analisis.intentos': n, 'analisis.hasta': new Date(ahora.getTime() + ANALISIS_ESPERA(n)), 'analisis.error': error } });
        return 'reintentar';
    }
    if (r?.resultado === 'limpio') {
        try { await aprobar(a._id, { admin: 'antivirus', metodo: 'antivirus', motor }); return 'aprobado'; }
        catch (e) {
            // El objeto cambió o no coincide con lo registrado: no se publica
            if (e.code === 'OBJETO') { await rechazar(a._id, { admin: 'antivirus', metodo: 'antivirus', motor, estados: ['cuarentena'], motivo: motivo('el archivo cambió durante el análisis.') }); return 'rechazado'; }
            await Archivo.updateOne({ _id: a._id, estado: 'cuarentena' }, { $set: { 'analisis.hasta': new Date(ahora.getTime() + ANALISIS_ESPERA(1)), 'analisis.error': String(e.code || e.name).slice(0, 60) } });
            return 'reintentar';
        }
    }
    const texto = r?.resultado === 'infectado'
        ? (/^Heuristics\.(Encrypted|Limits)/.test(r.firma)
            ? `no se puede analizar (${/Encrypted/.test(r.firma) ? 'está cifrado o con contraseña' : 'supera los límites de análisis'}: «${r.firma}»). Súbelo sin contraseña. El archivo se borró.`
            : `detectó «${r.firma}». El archivo se borró.`) : `no pudo analizar el archivo (${r?.detalle || 'error'}). El archivo se borró.`;
    await rechazar(a._id, { admin: 'antivirus', metodo: 'antivirus', motor, estados: ['cuarentena'], motivo: motivo(texto) });
    return 'rechazado';
}
/** Analiza lo que espera en cuarentena (los más antiguos primero). */
async function analizarPendientes({ lote = 5, ahora = new Date() } = {}) {
    if (!analizador && !AV.config(entorno).activo) return 0;
    const pend = await Archivo.find({ estado: 'cuarentena', $or: [{ 'analisis.hasta': null }, { 'analisis.hasta': { $exists: false } }, { 'analisis.hasta': { $lte: ahora } }] }).sort({ updatedAt: 1 }).limit(lote).select('_id').lean();
    let n = 0;
    for (const p of pend) if (await analizar(p._id, ahora).catch(e => { console.warn(`[archivos] análisis ${p._id}: ${e.code || e.name}`); return null; })) n++;
    return n;
}

/**
 * Rechaza (cuarentena) o retira (aprobado): deja de entregarse en el acto, se borran los objetos y se devuelve la
 * cuota. Una URL de descarga ya emitida puede seguir funcionando hasta que caduque (minutos) o se borre el objeto.
 */
async function rechazar(archivoId, { admin, motivo, metodo = 'manual', motor, estados = ['cuarentena', 'aprobado'] }) {
    if (!esId(archivoId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    const m = motivoTexto(motivo);
    if (!m) throw new ErrorNegocio(400, 'MOTIVO', 'Indica el motivo: el espacio lo verá');
    const a = await Archivo.findOneAndUpdate({ _id: archivoId, estado: { $in: estados } }, { $set: { estado: 'rechazado', vigente: false, revision: { por: admin, fecha: new Date(), motivo: m, metodo, ...(motor ? { motor } : {}) } }, $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
    if (!a) {
        const fresco = await Archivo.findById(archivoId).lean();
        if (fresco?.estado === 'rechazado') return fresco;
        throw new ErrorNegocio(fresco ? 409 : 404, fresco ? 'ESTADO' : 'NO_ENCONTRADO', fresco ? 'Este archivo ya no se puede rechazar' : 'Archivo no encontrado');
    }
    await liberarRechazado(a).catch(e => console.warn(`[archivos] rechazo ${a._id}: limpieza pendiente (${e.code || e.name})`));
    await reflejarEnPublicacion(a.juegoId);
    return Archivo.findById(a._id).lean();
}
async function liberarRechazado(a) {
    await borrarObjetos(a);
    await soltar({ _id: a._id, estado: 'rechazado' }, {});
}

/**
 * Enlace de minutos para que quien revisa descargue el archivo (en cuarentena o ya aprobado) y lo examine.
 * No depende de que la entrega pública esté encendida: la revisión va antes.
 */
async function muestraAdmin(archivoId) {
    if (!esId(archivoId)) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    if (!cfg().configurado) throw new ErrorNegocio(503, 'ALMACENAMIENTO_NO_DISPONIBLE', 'El almacenamiento no está configurado');
    const a = await Archivo.findById(archivoId).lean();
    if (!a) throw new ErrorNegocio(404, 'NO_ENCONTRADO', 'Archivo no encontrado');
    if (!['cuarentena', 'aprobado'].includes(a.estado)) throw new ErrorNegocio(409, 'ESTADO', 'Este archivo ya no tiene contenido que revisar');
    const [zona, clave] = a.estado === 'aprobado' ? ['definitivo', a.claveFinal] : ['cuarentena', a.clave];
    const ttl = Math.min(cfg().ttl, 300);
    return { url: await proveedor('urlDescarga', () => alm().urlDescarga(clave, { nombre: a.nombre, ttl, zona })), ttl };
}

async function listarAdmin({ estado = 'cuarentena', antes } = {}) {
    const f = { estado: ESTADOS.find(e => e === estado) || 'cuarentena' };   // el valor sale de la lista, nunca de la petición
    const cursor = B.filtroCursor(antes, 'createdAt', esId);
    const lista = await Archivo.find(cursor ? { $and: [f, cursor] } : f).sort({ createdAt: -1, _id: -1 }).limit(51).lean();
    const pagina = lista.slice(0, 50), ultimo = pagina[pagina.length - 1];
    const ws = await Workspace.find({ _id: { $in: [...new Set(pagina.map(a => a.workspaceId))] } }).select('nombre').lean();
    const nombre = new Map(ws.map(w => [w._id, w.nombre]));
    return { archivos: pagina.map(a => ({ ...vista(a, { admin: true }), espacio: nombre.get(a.workspaceId) || '' })), siguiente: lista.length > 50 ? `${ultimo.createdAt.toISOString()}|${ultimo._id}` : null };
}

async function estadoAdmin() {
    const c = cfg();
    const [uso, porEstado] = await Promise.all([Uso.findById('global').lean(), Archivo.aggregate([{ $group: { _id: '$estado', n: { $sum: 1 }, bytes: { $sum: '$bytes' } } }])]);
    return {
        configurado: c.configurado, faltan: c.faltan, endpointValido: c.endpointValido, entorno: c.produccion ? 'produccion' : 'staging',
        subidas: c.subidas, descargas: c.descargas, limiteGlobalBytes: c.limiteGlobal, usoGlobalBytes: uso?.bytes || 0,
        maxArchivoBytes: c.maxArchivo, ttlSegundos: c.ttl, analisis: c.analisis,
        porEstado: Object.fromEntries(porEstado.map(x => [x._id, { n: x.n, bytes: x.bytes }])),
    };
}

// ── Entrega ──
/**
 * URL de descarga del archivo vigente de una publicación ({ _id, usuario }), o null (aún no hay archivo que entregar: no se descarga nada).
 * Se revalida todo en cada petición; la URL firmada dura minutos y no se guarda ni se cachea.
 */
async function descargaDe(juego) {
    const c = cfg();
    if (!c.descargas) return null;
    const a = await Archivo.findOne({ juegoId: String(juego._id), vigente: true, estado: 'aprobado' }).select('workspaceId nombre claveFinal bytes').lean();
    if (!a?.claveFinal) return null;
    const w = await Workspace.findById(a.workspaceId).select('estado duenoId').lean();
    if (!w || !['activo', 'desactivado'].includes(w.estado)) return null;
    // Tras una transferencia de propiedad el espacio ya no es del autor de la publicación: no se entrega con su cuota
    if (await E.duenoUsuario(w) !== juego.usuario) return null;
    return { url: await alm().urlDescarga(a.claveFinal, { nombre: a.nombre, ttl: c.ttl }), nombre: a.nombre, bytes: a.bytes };
}

// ── Ciclo de vida ──
/**
 * Al eliminar una publicación: sus archivos dejan de entregarse ya y se borran (objetos y cuota). Lo que no se pueda
 * borrar ahora lo termina el mantenimiento. Idempotente.
 */
async function alEliminarPublicacion(juegoId) {
    const id = String(juegoId);
    const ids = await Archivo.distinct('_id', { juegoId: id, estado: { $in: ['cuarentena', 'aprobado', 'rechazado'] } });
    if (!ids.length) return 0;
    await Archivo.updateMany({ _id: { $in: ids } }, { $set: { estado: 'eliminando', vigente: false, motivoFin: 'publicacion' }, $inc: { rev: 1 } });
    for (const a of ids) await terminarEliminacion(a).catch(e => console.warn(`[archivos] eliminación ${a} pendiente: ${e.code || e.name}`));
    return ids.length;
}
/** Al eliminar un espacio: sus archivos dejan de entregarse ya; el mantenimiento borra los objetos y libera el tope global. */
async function alEliminarEspacio(wsId) {
    const juegos = await Archivo.distinct('juegoId', { workspaceId: String(wsId), juegoId: { $ne: null } });
    await Archivo.updateMany({ workspaceId: String(wsId), estado: { $nin: ['eliminado', 'eliminando'] } }, { $set: { estado: 'eliminando', vigente: false, motivoFin: 'espacio' }, $inc: { rev: 1 } });
    for (const j of juegos) await reflejarEnPublicacion(j);
}

/**
 * Mantenimiento idempotente y por lotes: subidas caducadas, eliminaciones y rechazos a medias, y contadores.
 * Los contadores se corrigen con comparación exacta (CAS) y solo si llevan quietos: una reserva en curso no se pisa.
 */
async function mantenimiento({ lote = 100, ahora = new Date(), quieto = 10 * 60e3 } = {}) {
    if (!cfg().configurado && !adaptador) return 0;
    let n = 0;
    for (const a of await Archivo.find({ estado: 'subiendo', expira: { $lte: ahora } }).limit(lote).lean())
        try { if (await descartar(a, 'plazo')) n++; } catch (e) { console.warn(`[archivos] expirar ${a._id}: ${e.code || e.name}`); }
    for (const a of await Archivo.find({ estado: 'eliminando' }).limit(lote).lean())
        try { if (await terminarEliminacion(a._id)) n++; } catch (e) { console.warn(`[archivos] eliminar ${a._id}: ${e.code || e.name}`); }
    for (const a of await Archivo.find({ estado: 'rechazado', cuenta: true }).limit(lote).lean())
        try { await liberarRechazado(a); n++; } catch (e) { console.warn(`[archivos] liberar ${a._id}: ${e.code || e.name}`); }
    // Archivos de publicaciones que ya no existen (borradas por el panel, en bloque o con la cuenta): se borran también
    const conPub = await Archivo.find({ juegoId: { $ne: null }, estado: { $in: ['cuarentena', 'aprobado', 'rechazado'] } }).select('juegoId').limit(lote * 5).lean();
    if (conPub.length) {
        const ids = [...new Set(conPub.map(a => a.juegoId))].filter(x => /^[a-f0-9]{24}$/i.test(x));
        const vivos = new Set((await mongoose.model('Juego').find({ _id: { $in: ids } }).select('_id').lean()).map(j => String(j._id)));
        for (const j of ids) if (!vivos.has(j)) n += await alEliminarPublicacion(j).catch(() => 0);
    }

    // Contadores: lo real es la suma de lo que ocupa cuota. Solo se toca si no hubo movimientos recientes.
    const reciente = await Archivo.exists({ updatedAt: { $gt: new Date(ahora.getTime() - quieto) } });
    if (!reciente) {
        const real = await Archivo.aggregate([{ $match: { cuenta: true } }, { $group: { _id: '$workspaceId', bytes: { $sum: '$bytes' } } }]);
        const porWs = new Map(real.map(x => [x._id, x.bytes]));
        for (const w of await Workspace.find({ usoBytes: { $exists: true } }).select('usoBytes').lean()) {
            const debe = porWs.get(w._id) || 0;
            if (w.usoBytes !== debe) n += (await Workspace.updateOne({ _id: w._id, usoBytes: w.usoBytes }, { $set: { usoBytes: debe } }, { timestamps: false })).modifiedCount;
        }
        const total = real.reduce((t, x) => t + x.bytes, 0), g = await Uso.findById('global').lean();
        if (g && g.bytes !== total) n += (await Uso.updateOne({ _id: 'global', bytes: g.bytes }, { $set: { bytes: total } })).modifiedCount;
    }
    return n;
}

module.exports = {
    Archivo, Uso, ESTADOS, HORAS_SUBIDA, MAX_SIMULTANEAS, MAX_URLS, usar, asegurarUso, disponibilidad, limiteDe, premiumGb, avanzadoGb, vista,
    resumen, iniciar, urlsPartes, progreso, completar, cancelar, listar, eliminar, asignar,
    aprobar, rechazar, muestraAdmin, listarAdmin, estadoAdmin, descargaDe, alEliminarEspacio, alEliminarPublicacion, mantenimiento,
    analizar, analizarPendientes, usarAnalizador, ANALISIS_INTENTOS, paraPublicar, vincular, reflejarEnPublicacion,
};
