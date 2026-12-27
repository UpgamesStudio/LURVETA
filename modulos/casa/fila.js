/**
 * casa/fila.js — La fila de encargos de «la casa de Nexa».
 *
 * Una persona deja un encargo largo desde su celular; un equipo aparte (la casa) lo toma, lo trabaja paso a paso y cuenta
 * cómo va. Todo vive aquí, en la base: si la casa se reinicia o se cae, el encargo sigue donde iba.
 *
 *  · Cada casa entra con su propia clave, que se puede anular. Se guarda solo su huella SHA-256.
 *  · Un encargo a la vez por cuenta (índice único). La casa lo tiene «prestado» y renueva el préstamo con cada señal.
 *  · Los topes (minutos, consultas, dinero) los cuenta el servidor, no la casa.
 *  · Una casa común trabaja para muchas personas: por turnos entre cuentas, con límites por persona al mes y un tope de gasto al
 *    día entre todas. Su clave solo recibe el encargo que le toca: no lista personas ni encargos de antes.
 *  · Lo que sale hacia otra persona necesita un «sí» dado con la sesión de la persona, para ese contenido exacto, una vez y
 *    con vencimiento. La casa no puede dárselo: su clave no sirve en la ruta que responde permisos.
 *  · Pagar, mover dinero, claves y bancos no se pueden pedir ni con permiso.
 */
'use strict';
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Vetadas = require('../nexus/vetadas');
const Fuentes = require('./fuentes');

const PRESTAMO = 90_000, PERMISO_VIVE = 24 * 3600_000, GUARDA_DIAS = 30, OLVIDO_DIAS = 90, INTENTOS = 4;
const TOPES = { minutos: { base: 30, max: 120 }, consultas: { base: 40, max: 120 }, centavos: { base: 10, max: 30 } };   // centavos de dólar
const MAX = { orden: 600, activos: 10, pasos: 40, notas: 8000, texto: 12000, archivos: 12, archivo: 700_000, casas: 3, vistas: 600 };
const VIVOS = ['fila', 'trabajando', 'espera_si', 'pausa'];
const CON_PERMISO = ['enviar', 'publicar', 'aceptar_terminos', 'crear_cuenta', 'borrar', 'compartir', 'reservar', 'instalar'];
const corta = (s, n) => { s = String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const hoy = () => new Date();
class Fallo extends Error { constructor(status, code, error, encargo) { super(error); this.status = status; this.code = code; this.encargo = encargo; } }

// ── Modelos ──
const { Schema } = mongoose;
const modelo = (n, e) => mongoose.models[n] || mongoose.model(n, e);
const Casa = modelo('CasaEquipo', new Schema({ usuario: { type: String, required: function () { return !this.comun; }, index: true }, comun: Boolean, ip: String, carriles: Number, nombre: String, huella: { type: String, required: true, unique: true }, creada: { type: Date, default: hoy }, vista: Date, anulada: Date }, { collection: 'casa_equipos', versionKey: false }));
const Interruptor = modelo('CasaInterruptor', new Schema({ _id: String, apagada: Boolean, cambiado: Date }, { collection: 'casa_interruptor', versionKey: false }));
const Turno = modelo('CasaTurno', new Schema({ _id: String, turno: Date }, { collection: 'casa_turnos', versionKey: false }));
// Cuántos encargos lleva cada persona en el mes, y cuánto se gastó entre todas en el día. Solo números
const Cuenta = modelo('CasaCuenta', new Schema({ _id: String, n: { type: Number, default: 0 }, microUsd: { type: Number, default: 0 }, expira: { type: Date, index: { expireAfterSeconds: 0 } } }, { collection: 'casa_cuentas', versionKey: false }));
const encargo = new Schema({
    usuario: { type: String, required: true }, pedido: { type: String, required: true }, orden: { type: String, required: true },
    estado: { type: String, enum: [...VIVOS, 'listo', 'fallo', 'cancelado'], default: 'fila' }, motivo: String,
    pasos: [{ _id: false, n: Number, texto: String, detalle: String, estado: { type: String, enum: ['va', 'ok', 'fallo'] }, fuera: Boolean, inicio: Date, fin: Date }],
    plan: [String],   // los pasos que se propuso al empezar: la persona ve también los que faltan
    notas: { type: String, default: '' }, vistas: { type: [String], select: false, default: [] },
    topes: { minutos: Number, consultas: Number, centavos: Number }, maximos: { minutos: Number, consultas: Number, centavos: Number }, usado: { ms: { type: Number, default: 0 }, consultas: { type: Number, default: 0 }, microUsd: { type: Number, default: 0 } },
    leidas: [{ _id: false, url: String, titulo: String, anotada: Boolean, usada: Boolean, dice: String, cifras: { type: [Number], default: undefined } }],   // las páginas que de verdad se abrieron y se leyeron, y qué palabras y cifras traían
    datos: [{ _id: false, n: Number, que: String, precio: String, v: Number, url: String, titulo: String, cuando: Date }],   // cada precio, con la página donde está escrito
    busquedas: { type: Number, default: 0 }, tercas: { type: Number, default: 0 }, mudas: { type: Number, default: 0 }, gastos: { type: [Schema.Types.Mixed], default: [] },
    resultado: { texto: String, fuentes: [{ _id: false, que: String, precio: String, sitio: String, url: String }] }, permiso: { type: Schema.Types.Mixed, default: null }, permisos: { type: [Schema.Types.Mixed], default: [] },
    casa: Schema.Types.ObjectId, contado: Boolean, prestamo: { ficha: String, hasta: Date, senal: Date }, intentos: { type: Number, default: 0 },
    creado: { type: Date, default: hoy }, cambiado: { type: Date, default: hoy }, terminado: Date, expira: { type: Date, default: () => new Date(Date.now() + OLVIDO_DIAS * 864e5) },   // uno olvidado en pausa tampoco se queda para siempre
}, { collection: 'casa_encargos', versionKey: false });
encargo.index({ usuario: 1 }, { unique: true, partialFilterExpression: { estado: 'trabajando' }, name: 'uno_a_la_vez' });
encargo.index({ usuario: 1, pedido: 1 }, { unique: true });
encargo.index({ usuario: 1, cambiado: -1 }); encargo.index({ estado: 1, creado: 1 }); encargo.index({ expira: 1 }, { expireAfterSeconds: 0 });
const Encargo = modelo('CasaEncargo', encargo);
const archivo = new Schema({ encargo: { type: Schema.Types.ObjectId, required: true }, usuario: { type: String, required: true }, nombre: String, tipo: String, bytes: Number, datos: Buffer, creado: { type: Date, default: hoy }, expira: Date }, { collection: 'casa_archivos', versionKey: false });
archivo.index({ encargo: 1, nombre: 1 }, { unique: true }); archivo.index({ expira: 1 }, { expireAfterSeconds: 0 });
const Archivo = modelo('CasaArchivo', archivo);
const indices = () => Promise.all([Casa, Encargo, Archivo, Cuenta].map(m => m.init()));

// ── Lo que no se hace ──
const PAGAR = /\b(?:pag(?:a|ar|alo|ala|ame|ale|ue|uen)|transfer(?:ir|encia)|transfiere(?:le|me)?|consign(?:a|ar|ale|ame)|gir(?:ale|ame) (?:plata|dinero)|compr(?:a(?! de\b)|ar|alo|ala|ame|ale|amelo|amela)\b|invierte|invertir|apuest(?:a|ale)|apostar|retir(?:a|ar) (?:plata|dinero|saldo))\b/;
const CLAVES = /\b(?:contrasena|clave|pin|token|cvv|codigo de (?:verificacion|seguridad))\s*(?:es|:|=)?\s*[^\s,.]*\d|\b(?:mi|la) (?:contrasena|clave|pin) (?:es|:)\s*\S|(?:\d[ -]?){13,19}/;
const plano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Por qué no se acepta esa orden, o null. Hablar de precios, pagos o bancos como tema sí se puede: «compara cuentas de ahorro». */
function rechazo(orden) {
    const t = plano(orden), m = PAGAR.exec(t);
    // «cuánto toca pagar», «formas de pagar», «la opción que compra la gente»: el verbo no es la orden
    if (m && !/(?:\bcuanto|\bcomo|\bdonde|\bformas? de|\bpara|\bantes de|\bque|\bquien|\bsi|\bsin|\bhay que|\btoca|\bpuedo|\ba|\bde|\bvoy a|\bquiero)\s+(?:se\s+|me\s+)?$/.test(t.slice(0, m.index))) return ['PAGOS_NO', 'Pagar, comprar o mover plata lo haces tú. Sí puedo buscar, comparar y dejarte el enlace.'];
    if (/\b(?:entra|entrar|ingresa|abre|abrir|revisa|mira)\b[^.]{0,40}/.test(t) && Vetadas.nombreVetado(t)) return ['BANCOS_NO', Vetadas.AVISO];
    if (CLAVES.test(t)) return ['CLAVES_NO', 'No escribas claves, códigos ni números de tarjeta en un encargo. No los necesito.'];
    return null;
}

// ── Casas (equipos) y su clave ──
async function crearCasa(usuario, nombre) {
    if (await Casa.countDocuments({ usuario, anulada: null }) >= MAX.casas) throw new Fallo(409, 'MUCHAS_CASAS', 'Ya tienes tres casas. Quita una primero.');
    const clave = 'casa_' + crypto.randomBytes(32).toString('base64url');
    const c = await Casa.create({ usuario, nombre: corta(nombre, 40) || 'Casa de Nexa', huella: sha(clave) });
    return { id: String(c._id), nombre: c.nombre, clave };   // la clave se muestra solo esta vez
}
/** Una casa para muchas personas: la crea solo el dueño. `ip`: si se da, la clave no sirve desde ninguna otra dirección. `carriles`: cuántos encargos a la vez. `unica`: anula todas las comunes de antes. */
async function crearComun({ nombre, ip, carriles, unica } = {}) {
    if (unica !== true && await Casa.countDocuments({ comun: true, anulada: null }) >= 20) throw new Fallo(409, 'MUCHAS_CASAS', 'Ya hay veinte casas comunes.');
    if (ip != null && !require('node:net').isIP(String(ip))) throw new Fallo(400, 'DATOS', 'Esa dirección no es válida.');
    const clave = 'casa_' + crypto.randomBytes(32).toString('base64url'), c = await Casa.create({ comun: true, nombre: corta(nombre, 40) || 'Casa común', huella: sha(clave), ...(ip ? { ip: String(ip) } : {}), carriles: Math.max(1, Math.min(50, Math.round(Number(carriles)) || 1)) });
    if (unica === true) for (const v of await Casa.find({ comun: true, anulada: null, _id: { $lt: c._id } }).select('_id').lean()) await anularCasa(null, v._id).catch(e => { if (!(e instanceof Fallo)) throw e; });   // solo las de antes: dos clics a la vez dejan viva la última
    return { id: String(c._id), nombre: c.nombre, carriles: c.carriles, clave };
}
const dir = ip => String(ip || '').replace(/^::ffff:/, '');
async function entrar(clave, ip) {
    if (!/^casa_[\w-]{43}$/.test(String(clave || ''))) return null;
    const f = { huella: sha(clave), anulada: null }, c = await Casa.findOne(f).lean(); if (!c || (c.ip && dir(c.ip) !== dir(ip))) return null;
    return Casa.findOneAndUpdate(f, { $set: { vista: hoy() } }, { returnDocument: 'after' }).lean();
}
/** `usuario` null: una casa común. */
async function anularCasa(usuario, id) {
    const r = await Casa.findOneAndUpdate({ _id: id, ...(usuario === null ? { comun: true } : { usuario }), anulada: null }, { $set: { anulada: hoy() } }).lean(); if (!r) throw new Fallo(404, 'NO_ESTA', 'Esa casa no está.');
    await Encargo.updateMany({ casa: r._id, estado: 'trabajando' }, { $set: { estado: 'fila', prestamo: null, cambiado: hoy() } });
}
const casas = async usuario => (await Casa.find({ ...(usuario === null ? { comun: true } : { usuario }), anulada: null }).sort({ creada: 1 }).lean()).map(c => ({ id: String(c._id), nombre: c.nombre, creada: c.creada, vista: c.vista || null, enLinea: !!c.vista && Date.now() - c.vista < 60_000, ...(c.comun ? { ip: c.ip || null, carriles: c.carriles } : {}) }));
const apagada = async usuario => !!(await Interruptor.findById(usuario).lean())?.apagada;
async function apagar(usuario, si) { await Interruptor.updateOne({ _id: usuario }, { $set: { apagada: !!si, cambiado: hoy() } }, { upsert: true }); }

// ── Lo que se gasta: por persona en el mes, y entre todas en el día ──
const DEVOLVER = Symbol('gastos');   // lo que hay que devolver de «Tu uso de Nexa»; no sale en la respuesta
const TODAS = '*';   // el interruptor general; ninguna cuenta puede llamarse así
const mesDe = (usuario, d = hoy()) => `m:${d.toISOString().slice(0, 7)}:${usuario}`, diaDe = (d = hoy()) => `d:${d.toISOString().slice(0, 10)}`;
const topeDia = (env = process.env) => { const n = Number(env.NEXA_CASA_TOPE_DIA); return (Number.isFinite(n) && n >= 0 && env.NEXA_CASA_TOPE_DIA !== '' && env.NEXA_CASA_TOPE_DIA != null ? n : 200) * 10_000; };   // centavos de dólar
const gastoHoy = async () => (await Cuenta.findById(diaDe()).lean())?.microUsd || 0;
async function contarMes(usuario, mes) {
    try { await Cuenta.updateOne({ _id: mesDe(usuario), n: { $lt: mes } }, { $inc: { n: 1 }, $setOnInsert: { expira: new Date(Date.now() + 70 * 864e5) } }, { upsert: true }); }
    catch (e) { if (e.code === 11000) throw new Fallo(429, 'MES_LLENO', `Ya usaste tus ${mes} encargos de este mes. El otro mes vuelves a tener ${mes}.`); throw e; }
}
const devolverMes = (usuario, creado) => Cuenta.updateOne({ _id: mesDe(usuario, creado), n: { $gt: 0 } }, { $inc: { n: -1 } });
const llevaMes = async usuario => (await Cuenta.findById(mesDe(usuario)).lean())?.n || 0;

// ── La persona ──
/** `limites`: los de su plan { mes, espera, minutos, consultas, centavos }. Sin ellos, los de siempre. */
const tope = (v, t, l) => { const n = Math.round(Number(v)), max = Math.min(t.max, l > 0 ? l : t.max); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : Math.min(t.base, max); };
/** Los pasos del plan que aún no empiezan. */
const faltan = e => (e.plan || []).slice((e.pasos || []).length);
const publico = (e, archivos) => e && ({ id: String(e._id), orden: e.orden, estado: e.estado, motivo: e.motivo || null, pasos: [...(e.pasos || []).map(p => ({ n: p.n, texto: p.texto, detalle: p.detalle || '', estado: p.estado })), ...(VIVOS.includes(e.estado) ? faltan(e) : []).map((texto, i) => ({ n: (e.pasos || []).length + i + 1, texto, detalle: '', estado: 'falta' }))],
    topes: e.topes, usado: { minutos: Math.round((e.usado?.ms || 0) / 6000) / 10, consultas: e.usado?.consultas || 0, centavos: Math.round((e.usado?.microUsd || 0) / 1000) / 10 }, resultado: e.resultado?.texto ? { texto: e.resultado.texto, fuentes: (e.resultado.fuentes || []).map(f => ({ que: f.que || '', precio: f.precio || '', sitio: f.sitio, url: f.url })) } : null,
    permiso: e.estado === 'espera_si' && e.permiso ? { id: e.permiso.id, huella: e.permiso.huella, tipo: e.permiso.tipo, texto: e.permiso.texto, detalle: e.permiso.detalle, vence: e.permiso.vence } : null,
    creado: e.creado, cambiado: e.cambiado, terminado: e.terminado || null, ...(archivos ? { archivos: archivos.map(a => ({ id: String(a._id), nombre: a.nombre, tipo: a.tipo, bytes: a.bytes })) } : {}) });
async function encargar(usuario, { orden, pedido, topes } = {}, limites = {}) {
    topes = topes && typeof topes === 'object' ? topes : {};
    const o = corta(orden, MAX.orden); if (o.length < 4) throw new Fallo(400, 'SIN_ORDEN', 'Dime qué quieres que haga.');
    if (typeof pedido !== 'string' || !/^[\w-]{8,64}$/.test(pedido)) throw new Fallo(400, 'SIN_PEDIDO', 'Falta el número del pedido.');
    const no = rechazo(o); if (no) throw new Fallo(422, ...no);
    const ya = await Encargo.findOne({ usuario, pedido: { $eq: pedido } }).lean(); if (ya) return publico(ya);   // el celular reintentó: es el mismo
    if (await Encargo.countDocuments({ usuario, estado: { $in: VIVOS } }) >= (limites.espera > 0 ? limites.espera + 1 : MAX.activos)) throw new Fallo(409, 'FILA_LLENA', 'La fila está llena. Espera a que termine uno o quita alguno.');
    if (limites.mes > 0) await contarMes(usuario, limites.mes);
    const cada = f => Object.fromEntries(Object.keys(TOPES).map(k => [k, f(k)]));
    try { return publico(await Encargo.create({ usuario, pedido, orden: o, contado: limites.mes > 0, topes: cada(k => tope(topes[k], TOPES[k], limites[k])), maximos: cada(k => Math.min(TOPES[k].max, limites[k] > 0 ? limites[k] : TOPES[k].max)) })); }
    catch (e) { if (limites.mes > 0) await devolverMes(usuario); if (e.code === 11000) return publico(await Encargo.findOne({ usuario, pedido: { $eq: pedido } }).lean()); throw e; }
}
async function lista(usuario, desde) {
    const d = desde ? new Date(desde) : null, f = { usuario, ...(d && !isNaN(d) ? { cambiado: { $gt: d } } : {}) };
    return (await Encargo.find(f).sort({ cambiado: -1 }).limit(50).lean()).map(e => publico(e));
}
/** En cuántos segundos le conviene al celular volver a preguntar: con la pantalla a la vista y sin ella. null si no hay nada andando. */
async function mirar(usuario) {
    const e = await Encargo.findOne({ usuario, estado: { $in: ['fila', 'trabajando'] } }).sort({ creado: -1 }).select('creado').lean(); if (!e) return null;
    const min = (Date.now() - new Date(e.creado)) / 60_000; return { aLaVista: 15, deFondo: min < 5 ? 120 : min < 15 ? 300 : min < 45 ? 600 : 900 };
}
async function ver(usuario, id) {
    const e = await Encargo.findOne({ _id: id, usuario }).lean(); if (!e) throw new Fallo(404, 'NO_ESTA', 'Ese encargo no está.');
    return publico(e, await Archivo.find({ encargo: e._id }).select('-datos').sort({ creado: 1 }).lean());
}
/** Se quedó en pausa por algo nuestro, no de la persona, y no trajo nada: si lo cancela, no le cuenta. */
const enVano = e => e.estado === 'pausa' && !['PERSONA', 'SIN_PLAN', 'NO_SE_SI_SALIO'].includes(e.motivo) && !(e.datos || []).length && !(e.leidas || []).some(x => x.anotada);
/** Pausar, seguir o cancelar. Seguir después de un tope (los de antes quedaban en pausa) da otro tanto igual, sin pasar del máximo. */
async function mover(usuario, id, que) {
    const e = await Encargo.findOne({ _id: id, usuario }).lean(); if (!e) throw new Fallo(404, 'NO_ESTA', 'Ese encargo no está.');
    let de, a;
    if (que === 'pausar') { de = ['fila', 'trabajando']; a = { estado: 'pausa', motivo: 'PERSONA', prestamo: null }; }
    else if (que === 'cancelar') { de = VIVOS; a = { estado: 'cancelado', motivo: 'PERSONA', prestamo: null, permiso: null, terminado: hoy(), expira: caduca() }; }
    else if (que === 'seguir') {
        de = ['pausa']; a = { estado: 'fila', motivo: null, intentos: 0 };
        const mas = { TOPE_MINUTOS: 'minutos', TOPE_CONSULTAS: 'consultas', TOPE_CENTAVOS: 'centavos' }[e.motivo];
        if (mas) { const max = e.maximos?.[mas] || TOPES[mas].max; if (e.topes[mas] >= max) throw new Fallo(409, 'TOPE_MAXIMO', 'Este encargo ya llegó a lo máximo. Te dejo lo que alcancé a hacer.'); a[`topes.${mas}`] = Math.min(max, e.topes[mas] + TOPES[mas].base); }
    } else throw new Fallo(400, 'NO_SE_QUE', 'No conozco esa acción.');
    const r = await Encargo.findOneAndUpdate({ _id: id, usuario, estado: { $in: de } }, { $set: { ...a, cambiado: hoy() } }, { returnDocument: 'after' }).lean();
    if (!r) throw new Fallo(409, 'YA_CAMBIO', 'Ese encargo ya cambió.');
    if (que === 'cancelar' && (!r.casa || !r.usado?.consultas || enVano(e)) && r.contado) await devolverMes(usuario, r.creado);   // nunca empezó: no le cuenta (si gastaba de la bolsa, tampoco se había contado)
    return que === 'cancelar' && enVano(e) && e.gastos?.length ? { ...publico(r), [DEVOLVER]: e.gastos } : publico(r);
}
async function borrar(usuario, id) { const r = await Encargo.deleteOne({ _id: id, usuario }); if (!r.deletedCount) throw new Fallo(404, 'NO_ESTA', 'Ese encargo no está.'); await Archivo.deleteMany({ encargo: id, usuario }); }
async function borrarTodo(usuario) { await Promise.all([Encargo.deleteMany({ usuario }), Archivo.deleteMany({ usuario }), Casa.deleteMany({ usuario }), Interruptor.deleteOne({ _id: usuario }), Turno.deleteOne({ _id: usuario })]); }   // queda solo cuántos encargos lleva en el mes, para que borrar no los devuelva
/** Al cerrar la cuenta: también ese número. */
async function olvidar(usuario) { await borrarTodo(usuario); await Cuenta.deleteMany({ _id: { $in: [0, 1, 2, 3].map(k => { const d = hoy(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - k); return mesDe(usuario, d); }) } }); }
/** El «sí» o el «no»: solo con la sesión de la persona, para ese permiso y ese contenido exacto. */
async function responder(usuario, id, { permiso, huella, respuesta } = {}) {
    if (!['si', 'no'].includes(respuesta)) throw new Fallo(400, 'SI_O_NO', 'Responde sí o no.');
    const r = await Encargo.findOneAndUpdate({ _id: id, usuario, estado: 'espera_si', 'permiso.id': String(permiso || ''), 'permiso.huella': String(huella || ''), 'permiso.respuesta': null, 'permiso.vence': { $gt: hoy() } },
        { $set: { 'permiso.respuesta': respuesta, 'permiso.respondido': hoy(), estado: 'fila', motivo: null, cambiado: hoy() } }, { returnDocument: 'after' }).lean();
    if (!r) throw new Fallo(409, 'PERMISO_VIEJO', 'Ese permiso ya no vale. Mira el encargo otra vez.'); return publico(r);
}
const archivoDe = async (usuario, id) => { const a = await Archivo.findOne({ _id: id, usuario }).lean(); if (!a) throw new Fallo(404, 'NO_ESTA', 'Ese archivo no está.'); return a; };

// ── La casa ──
const caduca = () => new Date(Date.now() + GUARDA_DIAS * 864e5);
/** El siguiente de la fila, prestado a esta casa; null si no hay. Recoge antes lo que otra vida de la casa dejó a medias. */
async function tomar(casa, puede = async () => true) {
    if (await apagada(TODAS) || (!casa.comun && await apagada(casa.usuario))) return null;
    await recoger(casa.comun ? {} : { usuario: casa.usuario }); if (await gastoHoy() >= topeDia()) return null;
    if (iaVuelve()) { await Encargo.updateMany({ estado: 'fila', motivo: { $in: [null, 'CASA_APAGADA', 'SE_CORTO'] } }, { $set: { motivo: 'TOPE_DIA', cambiado: hoy() } }); return null; }
    // El plan se mira otra vez aquí: pudo vencerse mientras esperaba. Vale para la casa propia y para la común
    const sinPlan = async usuario => { if (await puede(usuario)) return false; await Encargo.updateMany({ usuario, estado: 'fila' }, { $set: { estado: 'pausa', motivo: 'SIN_PLAN', cambiado: hoy() } }); return true; };
    if (!casa.comun) return await sinPlan(casa.usuario) ? null : prestar(casa, casa.usuario);
    if (await Encargo.countDocuments({ casa: casa._id, estado: 'trabajando' }) >= casa.carriles) return null;
    // Por turnos: primero la cuenta que hace más tiempo no pasa, no la que más encargos tiene
    const no = [...await Encargo.distinct('usuario', { estado: 'trabajando' }), ...await Interruptor.distinct('_id', { apagada: true })];
    const cola = await Encargo.aggregate([{ $match: { estado: 'fila', usuario: { $nin: no } } }, { $group: { _id: '$usuario', creado: { $min: '$creado' } } }, { $lookup: { from: 'casa_turnos', localField: '_id', foreignField: '_id', as: 't' } }, { $set: { turno: { $ifNull: [{ $first: '$t.turno' }, new Date(0)] } } }, { $sort: { turno: 1, creado: 1 } }, { $limit: 25 }]);
    for (const { _id: usuario } of cola) {
        if (await sinPlan(usuario)) continue;
        const e = await prestar(casa, usuario); if (e) { await Turno.updateOne({ _id: usuario }, { $set: { turno: hoy() } }, { upsert: true }); return e; }
    }
    return null;
}
/** Permisos vencidos y encargos que otra vida de una casa dejó a medias. */
async function recoger(de) {
    const ahora = hoy();
    await Encargo.updateMany({ ...de, estado: 'espera_si', 'permiso.vence': { $lte: ahora } }, { $set: { estado: 'pausa', motivo: 'PERMISO_VENCIDO', permiso: null, cambiado: ahora } });
    for (const e of await Encargo.find({ ...de, estado: 'trabajando', 'prestamo.hasta': { $lte: ahora } }).limit(50).lean()) await soltar(e, 'SE_CORTO');
}
async function prestar(casa, usuario) {
    const ahora = hoy(), ficha = crypto.randomBytes(18).toString('base64url');
    try {
        return await Encargo.findOneAndUpdate({ usuario, estado: 'fila' }, { $set: { estado: 'trabajando', motivo: null, casa: casa._id, prestamo: { ficha, hasta: new Date(+ahora + PRESTAMO), senal: ahora }, cambiado: ahora }, $inc: { intentos: 1 } }, { sort: { creado: 1 }, returnDocument: 'after' }).lean();
    } catch (e) { if (e.code === 11000) return null; throw e; }   // ya hay uno trabajando en esta cuenta
}
/** Devuelve a la fila un encargo que se cortó. Si iba en un paso que sale hacia alguien, no lo repite: pregunta. */
async function soltar(e, motivo) {
    const p = (e.pasos || []).at(-1), f = { _id: e._id, estado: 'trabajando', 'prestamo.ficha': e.prestamo.ficha };
    const a = p?.estado === 'va' && p.fuera ? { estado: 'pausa', motivo: 'NO_SE_SI_SALIO' } : e.intentos >= INTENTOS ? { estado: 'pausa', motivo: 'SE_CORTO_VARIAS' } : { estado: 'fila', motivo };
    return Encargo.updateOne(f, { $set: { ...a, prestamo: null, cambiado: hoy() } });
}
/**
 * Cada llamada de la casa pasa por aquí: comprueba la ficha, suma lo gastado y corta si se pidió parar. Al llegar a un tope lanza TOPE_* con el
 * encargo, y quien llama lo cierra: con lo comprobado, o sin cobrar si no hay nada. Si algo se cae justo ahí, el préstamo vence y se cierra después.
 */
async function seguir(casa, id, ficha, uso = {}, { entrega = false } = {}) {
    const f = { _id: id, ...(casa.comun ? {} : { usuario: casa.usuario }), casa: casa._id, estado: 'trabajando', 'prestamo.ficha': String(ficha || '') }, e = await Encargo.findOne(f).select('+vistas').lean();
    if (!e) throw new Fallo(409, 'YA_NO_ES_TUYO', 'Este encargo se pausó, se canceló o lo tiene otra casa.');
    if (await apagada(TODAS) || await apagada(e.usuario)) { await Encargo.updateOne(f, { $set: { estado: 'fila', prestamo: null, cambiado: hoy() } }); throw new Fallo(409, 'APAGADA', 'La persona apagó la casa.'); }
    const ahora = hoy(), ms = e.mudas ? 0 : Math.max(0, Math.min(PRESTAMO, ahora - e.prestamo.senal));   // mientras la IA no contesta, el tiempo no le corre
    const u = { ms: e.usado.ms + ms, consultas: e.usado.consultas + (uso.consultas || 0), microUsd: e.usado.microUsd + (uso.microUsd || 0) };
    // Si ya está entregando, el tope no le bota el resultado
    const motivo = entrega ? null : u.ms >= e.topes.minutos * 60_000 ? 'TOPE_MINUTOS' : u.consultas > e.topes.consultas ? 'TOPE_CONSULTAS' : u.microUsd >= e.topes.centavos * 10_000 ? 'TOPE_CENTAVOS' : null;
    const r = await Encargo.findOneAndUpdate({ ...f, 'prestamo.senal': e.prestamo.senal }, { $inc: { 'usado.ms': ms, 'usado.consultas': uso.consultas || 0, 'usado.microUsd': uso.microUsd || 0 }, $set: { 'prestamo.hasta': new Date(+ahora + PRESTAMO), 'prestamo.senal': ahora, ...(uso.gastado ? { gastos: [...(e.gastos || []), uso.gastado] } : {}) } }, { returnDocument: 'after' }).select('+vistas').lean();
    if (!r) return seguir(casa, id, ficha, uso, { entrega });   // dos señales a la vez: se cuenta otra vez sobre lo último
    if (uso.microUsd > 0) {
        const d = await Cuenta.findOneAndUpdate({ _id: diaDe() }, { $inc: { microUsd: uso.microUsd }, $setOnInsert: { expira: new Date(Date.now() + 40 * 864e5) } }, { upsert: true, returnDocument: 'after' }).lean();
        if (d.microUsd >= topeDia() && !entrega && !motivo) { await Encargo.updateOne({ ...f, estado: 'trabajando' }, { $set: { estado: 'fila', motivo: 'TOPE_DIA', prestamo: null, cambiado: ahora } }); throw new Fallo(409, 'TOPE_DIA', 'Por hoy se llegó al gasto máximo. Mañana sigue solo.'); }
    }
    if (motivo) throw new Fallo(409, motivo, 'Este encargo llegó a su tope.', r);
    return r;
}
// ── La IA sin cupo ── Lo que no da el proveedor hoy no se arregla insistiendo: el encargo vuelve a la fila donde iba, sin gastar minutos ni
// intentos, y nadie toma otro hasta que toque probar. La app ya sabe decir ese motivo: «Hoy hay mucho trabajo. Mañana sigue solo.»
let iaHasta = 0;
const iaVuelve = () => iaHasta > Date.now() ? new Date(iaHasta) : null;
async function sinIA(e, ms, texto = 'Se acabó la IA por hoy. Sigo solo cuando vuelva.') {
    iaHasta = Date.now() + ms; await detalle(e, texto);
    await Encargo.updateOne(mio(e), { $set: { estado: 'fila', motivo: 'TOPE_DIA', mudas: 0, prestamo: null, cambiado: hoy() }, $inc: { intentos: -1 } });
}
/** La IA no contestó esta vez. → segundos que hay que esperar, cada vez más; 0 si ya van muchas seguidas y es mejor soltarlo. */
async function muda(e) { const n = (e.mudas || 0) + 1; await cambiar(e, { $set: { mudas: n } }); return n > 6 ? 0 : Math.min(120, 20 * 2 ** (n - 1)); }
const mio = e => ({ _id: e._id, estado: 'trabajando', 'prestamo.ficha': e.prestamo.ficha });
async function cambiar(e, c) { const r = await Encargo.findOneAndUpdate(mio(e), { ...c, $set: { ...c.$set, cambiado: hoy() } }, { returnDocument: 'after' }).select('+vistas').lean(); if (!r) throw new Fallo(409, 'YA_NO_ES_TUYO', 'Este encargo ya no es de esta casa.'); return r; }
/** Empieza un paso (y da por hecho el anterior). `fuera`: le llega a alguien; ese nunca se repite solo. */
async function paso(e, texto, { fuera = false } = {}) {
    const p = [...(e.pasos || [])]; if (p.length >= MAX.pasos) throw new Fallo(409, 'MUCHOS_PASOS', 'Son demasiados pasos.');
    if (p.at(-1)?.estado === 'va') Object.assign(p.at(-1), { estado: 'ok', fin: hoy() });
    p.push({ n: p.length + 1, texto: corta(texto, 90) || 'Sigo', detalle: '', estado: 'va', fuera: !!fuera, inicio: hoy() }); return cambiar(e, { $set: { pasos: p } });
}
/** El plan entero, de una vez: queda guardado y empieza el primero. */
const planear = (e, pasos) => cambiar(e, { $set: { plan: pasos.map(x => corta(x, 90)) } }).then(x => paso(x, pasos[0]));
const detalle = (e, t) => e.pasos?.length ? cambiar(e, { $set: { [`pasos.${e.pasos.length - 1}.detalle`]: corta(t, 90) } }) : e;
const anotar = (e, t) => cambiar(e, { $set: { notas: (e.notas ? e.notas + '\n' : '').concat(corta(t, 2500)).slice(-MAX.notas) } });
/** La misma página, más abajo: suma lo que trae. */
const sigueLeyendo = (e, v) => { const l = (e.leidas || []).map(x => x.url !== v.url ? x : { ...x, dice: Fuentes.dice(`${x.dice || ''} ${v.texto}`), cifras: [...new Set([...(x.cifras || []), ...Fuentes.cifras(v.texto)])].slice(0, 400) }); return JSON.stringify(l) === JSON.stringify(e.leidas) ? e : cambiar(e, { $set: { leidas: l } }); };
/** Una página que se abrió y se leyó. Lo que no está aquí no cuenta como fuente. */
const leyo = (e, v) => (e.leidas || []).some(x => x.url === v.url) ? sigueLeyendo(e, v) : cambiar(e, { $set: { leidas: [...(e.leidas || []), { url: v.url, titulo: corta(v.titulo, 160), dice: Fuentes.dice(`${v.titulo} ${v.texto}`), cifras: [...new Set(Fuentes.cifras(v.texto))].slice(0, 200) }].slice(-60) } });
/** De esa página salió una nota: lo que dice la nota también cuenta como dicho ahí. */
const anotada = (e, url, texto = '') => cambiar(e, { $set: { leidas: (e.leidas || []).map(x => x.url === url ? { ...x, anotada: true, dice: Fuentes.dice(`${texto} ${x.dice || ''}`) } : x) } });
const usadas = (e, urls = []) => urls.length ? cambiar(e, { $set: { leidas: (e.leidas || []).map(x => urls.includes(x.url) ? { ...x, usada: true } : x) } }) : e;
/** Un precio comprobado en su página. El mismo producto en la misma página se corrige, no se repite. */
async function dato(e, { que, precio, v, url, titulo }) {
    const l = [...(e.datos || [])], i = l.findIndex(x => x.url === url && Fuentes.plano(x.que) === Fuentes.plano(que)), d = { que: corta(que, 120), precio: corta(precio, 40), v, url, titulo: corta(titulo, 160), cuando: hoy() };
    if (i >= 0) l[i] = { ...d, n: l[i].n }; else { if (l.length >= 60) throw new Fallo(409, 'MUCHOS_DATOS', 'Son demasiados datos.'); l.push({ ...d, n: l.length + 1 }); } return cambiar(e, { $set: { datos: l } });
}
/** No sirvió para nada: no le cuenta en el mes. Lo de «Tu uso de Nexa» lo devuelve quien lo cobró. */
const noCuenta = e => e.contado ? devolverMes(e.usuario, e.creado) : null;
const vio = (e, urls) => cambiar(e, { $set: { vistas: [...new Set([...(e.vistas || []), ...urls])].slice(-MAX.vistas) } });
async function guardar(e, { nombre, tipo, datos }) {
    if (datos.length > MAX.archivo) throw new Fallo(413, 'ARCHIVO_GRANDE', 'Ese archivo pesa demasiado.');
    const otros = await Archivo.countDocuments({ encargo: e._id, nombre: { $ne: nombre } }); if (otros >= MAX.archivos) throw new Fallo(409, 'MUCHOS_ARCHIVOS', 'Son demasiados archivos.');
    await cambiar(e, { $set: {} });
    return Archivo.findOneAndUpdate({ encargo: e._id, nombre }, { $set: { usuario: e.usuario, tipo, datos, bytes: datos.length, expira: e.expira } }, { upsert: true, returnDocument: 'after' }).select('-datos').lean();
}
/** Pide un «sí». El encargo sale de la casa y espera; la huella ata el permiso a ese contenido exacto. */
async function pedir(e, { tipo, texto, detalle: d } = {}) {
    if (!CON_PERMISO.includes(tipo)) throw new Fallo(422, 'NI_CON_PERMISO', 'Eso no se hace desde la casa, ni con permiso.');
    const t = corta(texto, 300), x = corta(d, 2000); if (!t || !x) throw new Fallo(400, 'SIN_DETALLE', 'Falta decir qué se haría exactamente.');
    if (PAGAR.test(plano(t + ' ' + x)) && tipo !== 'enviar') throw new Fallo(422, 'PAGOS_NO', 'Pagar lo hace la persona.');
    const p = { id: crypto.randomUUID(), tipo, texto: t, detalle: x, huella: sha(JSON.stringify([String(e._id), tipo, x])), pedido: hoy(), vence: new Date(Date.now() + PERMISO_VIVE), respuesta: null };
    await cambiar(e, { $set: { estado: 'espera_si', permiso: p, prestamo: null } }); return p;
}
/** Gasta el «sí» una sola vez, justo antes de hacerlo y solo si lo que se va a hacer es idéntico a lo aprobado. */
async function gastar(e, { tipo, detalle: d } = {}) {
    const h = sha(JSON.stringify([String(e._id), tipo, corta(d, 2000)]));
    const r = await Encargo.findOneAndUpdate({ ...mio(e), 'permiso.huella': h, 'permiso.respuesta': 'si', 'permiso.vence': { $gt: hoy() } }, [{ $set: { permisos: { $slice: [{ $concatArrays: ['$permisos', [{ $mergeObjects: ['$permiso', { usado: '$$NOW' }] }]] }, -20] }, permiso: null, cambiado: '$$NOW' } }], { returnDocument: 'after', updatePipeline: true }).select('+vistas').lean();
    if (!r) throw new Fallo(403, 'SIN_PERMISO', 'No hay un sí para eso.'); return r;
}
async function terminar(e, { ok, texto, motivo, fuentes = [] }) {
    const p = [...(e.pasos || [])]; if (p.at(-1)?.estado === 'va') Object.assign(p.at(-1), { estado: ok ? 'ok' : 'fallo', fin: hoy() });
    const r = await cambiar(e, { $set: { estado: ok ? 'listo' : 'fallo', motivo: ok ? null : corta(motivo || 'NO_PUDE', 60), resultado: { texto: corta(texto, MAX.texto), fuentes }, pasos: p, prestamo: null, permiso: null, terminado: hoy(), expira: caduca() } });
    await Archivo.updateMany({ encargo: e._id }, { $set: { expira: caduca() } }); return r;
}

/** Para el dueño: cuánto hay y cuánto va, sin nombres ni contenidos. */
async function comoVa() { const n = Object.fromEntries((await Encargo.aggregate([{ $match: { estado: { $in: VIVOS } } }, { $group: { _id: '$estado', n: { $sum: 1 } } }])).map(x => [x._id, x.n])); return { apagada: await apagada(TODAS), iaVuelve: iaVuelve(), encargos: n, hoy: { centavos: Math.round(await gastoHoy() / 1000) / 10, tope: topeDia() / 10_000 } }; }

module.exports = { Fallo, DEVOLVER, usadas, Casa, Encargo, Archivo, Cuenta, TODAS, indices, rechazo, crearCasa, crearComun, comoVa, llevaMes, olvidar, entrar, anularCasa, casas, apagada, apagar, encargar, lista, mirar, ver, mover, borrar, borrarTodo, responder, archivoDe, tomar, soltar, sinIA, muda, leyo, anotada, dato, noCuenta, cambiar, iaVuelve, seguir, planear, faltan, paso, detalle, anotar, vio, guardar, pedir, gastar, terminar, publico, corta, sha, TOPES, MAX, CON_PERMISO, PRESTAMO };
