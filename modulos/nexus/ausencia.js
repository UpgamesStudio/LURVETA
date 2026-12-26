/**
 * nexus/ausencia.js — «Contesto por ti» (punto 41 de la 0.6): mientras el dueño está ocupado, Nexa contesta los chats
 * privados de Lurveta que le escriban, con las voces de modulos/nexus/atender.js. WhatsApp Business lo vigila el
 * teléfono (POST /nexus/atender); este módulo vigila el chat de Lurveta desde el servidor, así funciona con el
 * celular apagado.
 *
 * Cuidados (aprobados por él; contrato-0.6.md, sección 6):
 * - Solo la cuenta que lo encendió y solo mientras está encendido (`hasta`, se apaga sola). Solo chats de uno a uno.
 * - Respeta bloqueos (y el «se siguen mutuamente» del chat) y no contesta a quien él reportó.
 * - Nunca empieza un chat: solo contesta a lo último que escribió la otra persona. Si él escribe en ese chat, se calla ahí.
 * - Nunca dos Nexas en bucle: lo que manda Nexa no vuelve a pasar por aquí, y no contesta a otra respuesta automática.
 * - Tope: 5 mensajes por persona en cada ausencia y 30 por hora en total.
 * - El mensaje se guarda en la conversación como cualquier otro (es la conversación entre las dos personas), marcado
 *   `deNexa: true`. Lo que Nexa procesa no se guarda: el resumen vive en memoria y se borra al entregarse. En la base solo
 *   queda el encendido (cuándo, hasta cuándo, la familia que él nombró, a quién no volver a escribir), que se borra al apagar.
 *   Si un aviso urgente al dueño no se pudo crear, queda pendiente hasta que salga (6 horas como mucho): la cuenta, el tipo,
 *   los intentos y cuándo vence. Ni quién escribió ni qué dijo.
 * - Nada de lo que dicen va a los registros.
 */
'use strict';
const mongoose = require('mongoose');
const Atender = require('./atender');
const Limites = require('../limites');

const POR_HORA = 30;
const MAX_HORAS = 24;
const ESPERA = { ms: 4000 };   // junta los mensajes seguidos en una sola respuesta (las pruebas lo bajan)
const DUENO_DEFECTO = 'Jhonatan';

const Esquema = new mongoose.Schema({
    usuario: { type: String, required: true, unique: true },
    desde:   { type: Date, default: Date.now },
    hasta:   { type: Date, required: true },
    canales: { business: { type: Boolean, default: false }, lurveta: { type: Boolean, default: false } },
    familia: { type: [{ usuario: String, nombre: String, _id: false }], default: [] },
    nombre:  { type: String, default: DUENO_DEFECTO },        // cómo lo llama Nexa («Jhonatan»)
    neutro:  { type: Boolean, default: false },               // app pública: sin suponer si es hombre o mujer ni el país
    // 0.7, Avanzado: cómo le habla a cada quien. `*` es la gente nueva. Lo dictó el dueño y se borra al apagar, como lo demás
    fino:    { type: Boolean, default: false },
    tratos:  { type: [{ usuario: String, nombre: String, usted: Boolean, corto: Boolean, carino: Boolean, recado: Boolean, dato: String, _id: false }], default: [] },
    callados:{ type: [String], default: [] },                 // pidieron que Nexa no les escriba más
    avisados:{ type: [String], default: [] },                 // ya se le avisó de su urgencia
}, { collection: 'nexa_ausencias', timestamps: false });
Esquema.index({ hasta: 1 }, { expireAfterSeconds: 0 });
const NexaAusencia = () => mongoose.models.NexaAusencia || mongoose.model('NexaAusencia', Esquema);

let deps = null;                       // { Mensaje, Notificacion, Cifra, relacion, enviarComoNexa, logger }
const activas = new Map();             // dueño → hasta (ms); se llena desde la base la primera vez
let cargadas = null;
const resumenes = new Map();           // dueño → Map(persona → { canal, quien, quiso, lediji, urgente })
const timers = new Map(), ocupados = new Map();
// Si el aviso urgente al dueño no se pudo crear, se intenta otra vez, aunque la persona no escriba más o el servidor se reinicie.
// El pendiente y la notificación llevan el mismo _id: si dos servidores lo intentan a la vez, sale uno solo
const EsquemaPendiente = new mongoose.Schema({ usuario: { type: String, required: true }, tipo: { type: String, default: 'urgente' }, intentos: { type: Number, default: 0 }, vence: { type: Date, required: true } },
    { collection: 'nexa_avisos_pendientes', timestamps: false });
EsquemaPendiente.index({ vence: 1 }, { expireAfterSeconds: 0 });
const Pendiente = () => mongoose.models.NexaAvisoPendiente || mongoose.model('NexaAvisoPendiente', EsquemaPendiente);
const REINTENTOS = { ms: [5e3, 30e3, 2 * 60e3, 10 * 60e3, 30 * 60e3], vence: 6 * 3600e3 }, ESPERA_AVISO = { ms: 2000 }, enMarcha = new Set();   // un solo intento en marcha por persona
const soloUno = p => p.catch(e => { if (e?.code !== 11000) throw e; });
async function reintentar({ k, _id, usuario, avisar, yaSalio = () => false, i = 0, ya = false }) {
    if (enMarcha.has(k)) return;
    enMarcha.add(k).add(String(_id));   // el _id también, para que retomar() no repita uno que ya está en marcha
    if (!ya) await Pendiente().create({ _id, usuario, tipo: 'urgente', intentos: 0, vence: new Date(Date.now() + REINTENTOS.vence) }).catch(() => {});
    const fin = () => { enMarcha.delete(k); enMarcha.delete(String(_id)); return Pendiente().deleteOne({ _id }).catch(() => {}); };
    const otra = (n, ms) => setTimeout(async () => {
        if (yaSalio()) return fin();
        try { await avisar(); return fin(); } catch (_) { /* sigue */ }
        if (n + 1 >= REINTENTOS.ms.length) { deps.logger?.error?.('[nexa ausencia] un aviso urgente no se pudo crear'); return fin(); }
        await Pendiente().updateOne({ _id }, { $set: { intentos: n + 1 } }).catch(() => {});
        otra(n + 1, REINTENTOS.ms[n + 1]);
    }, ms).unref?.();
    otra(i, REINTENTOS.ms[ya ? 0 : i]);
}
/** Al arrancar: los avisos que quedaron pendientes. Ya no se sabe de quién eran, así que el aviso no lo dice. */
async function retomar() {
    const l = await Pendiente().find({ vence: { $gt: new Date() } }).lean().catch(() => []);
    for (const { _id, usuario, intentos } of l) reintentar({ k: String(_id), _id, usuario, i: Math.min(intentos || 0, REINTENTOS.ms.length - 1), ya: true, avisar: () => soloUno(deps.Notificacion.create({ _id, destinatario: usuario, emisor: 'Lurveta', tipo: 'sistema', itemId: 'nexa-ausencia:urgente', itemTitle: 'Nexa: alguien dice que es urgente', mensaje: '' })) });
    return l.length;
}
// Las frases de ayuda avisan siempre, como mucho una vez cada 10 minutos por persona. Solo en memoria: nada de esto va a la base
const avisosAyuda = new Map(), CADA_AYUDA = { ms: 10 * 60e3 };   // «dueño|persona» → cuándo se avisó

function configurar(d) { deps = d; setTimeout(retomar, 10e3).unref?.(); }
async function cargar() {
    if (!cargadas) cargadas = NexaAusencia().find({ hasta: { $gt: new Date() }, 'canales.lurveta': true }).select('usuario hasta').lean()
        .then(l => l.forEach(a => activas.set(a.usuario, +new Date(a.hasta)))).catch(() => { cargadas = null; });
    return cargadas;
}
const limpiarNombre = s => String(s ?? '').replace(/[^\p{L} '.-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
const handle = s => String(s ?? '').toLowerCase().trim().replace(/^@/, '').slice(0, 40);

/** Encender o apagar. → el estado como lo ve la app */
async function poner(usuario, b = {}, { dueno = true, fino = false } = {}) {
    if (b.encendida === false) return apagar(usuario);
    const ahora = Date.now();
    let hasta = typeof b.hasta === 'number' ? b.hasta : Date.parse(b.hasta || '');
    if (!Number.isFinite(hasta)) hasta = ahora + 3 * 3600e3;
    hasta = Math.max(ahora + 60e3, Math.min(ahora + MAX_HORAS * 3600e3, hasta));
    const canales = { business: b.canales?.business === true, lurveta: b.canales?.lurveta === true };
    if (!canales.business && !canales.lurveta) return { ok: false, status: 400, code: 'SIN_CANAL', error: 'Dime qué contesto: Business, Lurveta o los dos.' };
    const familia = (Array.isArray(b.familia) ? b.familia : []).slice(0, 30).map(f => typeof f === 'string' ? { usuario: handle(f), nombre: '' } : { usuario: handle(f?.usuario), nombre: limpiarNombre(f?.nombre) })
        .filter(f => /^[a-z0-9._-]{2,40}$/.test(f.usuario));
    // Cada quien con su nombre: el del dueño de Lurveta nunca sale en la cuenta de otra persona
    const nombre = limpiarNombre(b.nombre) || (dueno ? DUENO_DEFECTO : limpiarNombre(usuario.replace(/[._\d-]+/g, ' ')) || 'la persona a la que le escribes');
    const tratos = !fino ? [] : (Array.isArray(b.tratos) ? b.tratos : []).slice(0, 40).map(x => { const c = Atender.tratoLimpio(x); return c && { ...c, usuario: x?.usuario === '*' ? '*' : handle(x?.usuario), nombre: limpiarNombre(x?.nombre) }; })
        .filter(x => x && (x.usuario === '*' || /^[a-z0-9._-]{2,40}$/.test(x.usuario)));
    const previa = await NexaAusencia().findOne({ usuario }).lean();
    const sigue = previa && +new Date(previa.hasta) > ahora;
    await NexaAusencia().updateOne({ usuario }, { $set: { hasta: new Date(hasta), canales, familia, nombre, fino, tratos, neutro: !dueno, ...(sigue ? {} : { desde: new Date(ahora), callados: [], avisados: [] }) } }, { upsert: true });
    if (canales.lurveta) activas.set(usuario, hasta); else activas.delete(usuario);
    return estado(usuario);
}
async function apagar(usuario) {
    await NexaAusencia().deleteOne({ usuario });
    activas.delete(usuario);
    for (const [k, t] of timers) if (k.startsWith(usuario + '|')) { clearTimeout(t); timers.delete(k); }
    return { ok: true, encendida: false };
}
async function estado(usuario) {
    const a = await NexaAusencia().findOne({ usuario, hasta: { $gt: new Date() } }).lean();
    if (!a) return { ok: true, encendida: false };
    return { ok: true, encendida: true, desde: a.desde, hasta: a.hasta, canales: a.canales, familia: a.familia.map(f => f.usuario), nombre: a.nombre, fino: a.fino === true, tratos: (a.tratos || []).length };
}
/** ¿Está encendido para este canal? (para /nexus/atender) */
async function encendida(usuario, canal) {
    const a = await NexaAusencia().findOne({ usuario, hasta: { $gt: new Date() } }).lean();
    return a && a.canales?.[canal] ? a : null;
}
/** El resumen por persona de lo que pasó en Lurveta. Se borra al entregarse. */
function entregarResumen(usuario) {
    const r = resumenes.get(usuario);
    resumenes.delete(usuario);
    return r ? [...r.values()] : [];
}
function anotar(dueno, persona, cambio) {
    if (!resumenes.has(dueno)) resumenes.set(dueno, new Map());
    const m = resumenes.get(dueno), prev = m.get(persona) || { canal: 'lurveta', quien: persona, quiso: '', lediji: '', urgente: false };
    m.set(persona, { ...prev, ...Object.fromEntries(Object.entries(cambio).filter(([, v]) => v !== '' && v != null)), urgente: prev.urgente || !!cambio.urgente });
}

/** Lo llama /chat/enviar después de guardar un mensaje normal (nunca uno de Nexa). No bloquea la respuesta. */
function alRecibir({ de, para }) {
    if (!deps) return;
    cargar().then(() => {
        const hasta = activas.get(para);
        if (!hasta) return;
        if (hasta <= Date.now()) { activas.delete(para); return; }
        const k = `${para}|${de}`;
        clearTimeout(timers.get(k));
        timers.set(k, setTimeout(() => { timers.delete(k); turno(para, de); }, ESPERA.ms));
    }).catch(() => {});
}

async function reportado(dueno, persona) {
    const re = new RegExp(`@${dueno.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    const db = mongoose.connection;
    const [a, b] = await Promise.all([
        db.collection('moderacion_log').findOne({ tipo: 'chat', usuario: persona, motivo: re }, { projection: { _id: 1 } }).catch(() => null),
        db.collection('incidentes_seguridad').findOne({ usuario: persona, motivo: re }, { projection: { _id: 1 } }).catch(() => null),
    ]);
    return !!(a || b);
}

/** Un turno de Nexa en el chat dueño ↔ persona. Si llega otro mensaje mientras trabaja, vuelve a mirar al terminar. */
async function turno(dueno, persona) {
    const k = `${dueno}|${persona}`;
    if (ocupados.get(k)) { ocupados.set(k, 'otra'); return; }
    ocupados.set(k, true);
    try { await responder(dueno, persona); }
    catch (e) { deps.logger?.warn?.(`[nexa ausencia] no contestó: ${e.message}`); }
    finally { const otra = ocupados.get(k) === 'otra'; ocupados.delete(k); if (otra) turno(dueno, persona); }
}

async function responder(dueno, persona) {
    const { Mensaje, Notificacion, Cifra, relacion, enviarComoNexa } = deps;
    const a = await encendida(dueno, 'lurveta');
    if (!a) { activas.delete(dueno); return; }
    const callado = a.callados.includes(persona);
    const rel = await relacion(dueno, persona);
    if (!rel?.puedeChatear) return;                                   // bloqueos en cualquier sentido, o ya no se siguen
    if (await reportado(dueno, persona)) return;
    const desde = new Date(a.desde);
    // Si él mismo escribió en este chat durante la ausencia, el chat es suyo: Nexa no se mete
    if (await Mensaje.exists({ de: dueno, para: persona, deNexa: { $ne: true }, fecha: { $gte: desde } })) return;
    const filas = await Mensaje.find({ $or: [{ de: dueno, para: persona }, { de: persona, para: dueno }], borrado: { $ne: true }, ocultoPara: { $ne: dueno } })
        .sort({ fecha: -1, _id: -1 }).limit(Atender.TURNOS).lean();
    filas.reverse();
    const ultimo = filas[filas.length - 1];
    if (!ultimo || ultimo.de !== persona || new Date(ultimo.fecha) < desde) return;   // nunca empieza ni contesta lo viejo
    // Lo que Nexa dijo en otra ausencia no cuenta: cada vez se presenta de nuevo, para que sepan quién les contesta
    const conversacion = filas.filter(m => !m.deNexa || new Date(m.fecha) >= desde).map(m => ({ quien: m.de === persona ? 'ellos' : m.deNexa ? 'nexa' : 'dueno',
        texto: Cifra.abrir(m._id, 'texto', m.texto) || (m.imagen ? '(mandó una foto)' : ''), fecha: +new Date(m.fecha) }));
    const deNexa = await Mensaje.countDocuments({ de: dueno, para: persona, deNexa: true, fecha: { $gte: desde } });
    const fam = a.familia.find(f => f.usuario === persona);
    const trato = (a.tratos || []).find(x => x.usuario === persona) || (fam ? null : (a.tratos || []).find(x => x.usuario === '*')) || null;
    const v = Atender.validar({ trato, voz: fam ? 'familia' : 'clientes', nombre: fam ? (fam.nombre || persona) : trato && trato.usuario !== '*' ? (trato.nombre || '') : '', dueno: a.nombre, conversacion, deNexa, neutro: a.neutro === true });
    if (!v) return;
    // Pidió que Nexa no le escriba: solo se mira si es una frase de ayuda, para avisarle al dueño. A esa persona no se le escribe
    const k = `${dueno}|${persona}`, avisada = avisosAyuda.get(k) || 0;
    // Ni la que ya se avisó ni una de antes de esta ausencia vuelven a contar
    const ayuda = Atender.esAyuda(conversacion.filter(t => t.quien !== 'ellos' || (t.fecha > avisada && t.fecha >= +desde))) || null;
    if (callado && !ayuda) return;
    const r = await Atender.atender({ ...v, ayuda });
    let respuesta = callado ? null : r.respuesta;
    // Con una frase de ayuda clara, el texto aprobado no cambia: «Le estoy avisando a… ahora mismo»
    const yaAvisado = r.fijo ? r.respuesta : `${Atender.AVISADO[v.voz](v.dueno, v.voz === 'familia' ? v.nombre : '')} ${Atender.emergenciaTxt(v.neutro)}`;
    const avisado = a.avisados.includes(persona);
    // Quien escribe solo lee que se le está avisando al dueño si ese aviso ya quedó hecho
    if (respuesta && r.urgente && (avisado || (r.ayuda && avisada))) respuesta = yaAvisado;
    else if (respuesta && avisado && r.sinAviso) respuesta = r.sinAviso;
    if (r.ayuda ? Date.now() - avisada >= CADA_AYUDA.ms : r.aviso && !avisado) {
        const urgente = !!r.urgente, _id = new mongoose.Types.ObjectId();
        let salio = false;
        const avisar = async () => {
            await soloUno(Notificacion.create({ _id, destinatario: dueno, emisor: persona, tipo: 'sistema', itemId: urgente ? 'nexa-ausencia:urgente' : 'nexa-ausencia:hablar',
                itemTitle: urgente ? `Nexa: @${persona} dice que es urgente` : `Nexa: @${persona} quiere hablar contigo`, mensaje: '' }));
            salio = true;
            if (r.ayuda) { if (avisosAyuda.size > 5000) avisosAyuda.clear(); avisosAyuda.set(k, Date.now()); }
            await NexaAusencia().updateOne({ usuario: dueno }, { $addToSet: { avisados: persona } }).catch(() => {});
        };
        // Primero el aviso y después la respuesta. Si el aviso falla o tarda, la persona no espera: se le contesta sin prometerlo
        let reloj; await Promise.race([avisar().catch(() => {}), new Promise(ok => { reloj = setTimeout(ok, ESPERA_AVISO.ms); })]); clearTimeout(reloj);
        if (!salio && urgente) reintentar({ k, _id, usuario: dueno, avisar, yaSalio: () => salio || (avisosAyuda.get(k) || 0) > avisada });
        if (respuesta && !salio) respuesta = r.sinAviso || r.respuesta;
        else if (respuesta && urgente) respuesta = yaAvisado;   // «Ya le avisé» solo cuando el aviso quedó creado
    }
    if (r.calla || r.motivo === 'pidió que no le escriban') await NexaAusencia().updateOne({ usuario: dueno }, { $addToSet: { callados: persona } });
    if (respuesta) {
        if (!(await Limites.permitir(`nexa-ausencia:${dueno}`, [[Limites.HORA, POR_HORA]]))) { anotar(dueno, persona, { quiso: r.motivo || r.resumen, urgente: r.urgente }); return; }
        await enviarComoNexa(dueno, persona, respuesta);
    }
    anotar(dueno, persona, { quiso: r.motivo || r.resumen, lediji: respuesta || '', urgente: r.urgente });
}

module.exports = { configurar, poner, apagar, estado, encendida, entregarResumen, alRecibir, turno, ESPERA, CADA_AYUDA, REINTENTOS, ESPERA_AVISO, retomar, Pendiente, POR_HORA, NexaAusencia, _activas: activas, _resumenes: resumenes };
