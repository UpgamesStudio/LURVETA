/**
 * ══════════════════════════════════════════════════════════════════
 *  nexus/memoria.js — Lo que Nexa recuerda de cada usuario
 *
 *  Una colección (nexus_memoria), un documento por usuario:
 *    • historial  → últimos mensajes del chat (continúa en cualquier dispositivo)
 *    • gustos     → peso por categoría y por tag, aprendido de lo que el
 *                   usuario mira, busca, guarda en favoritos y descarga
 *    • recientes  → últimos contenidos vistos (para no repetirlos)
 *  Los invitados no se guardan: su historial vive en su navegador.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const mongoose = require('mongoose');
const { CATEGORIAS } = require('./herramientas');

const MAX_HISTORIAL = 24, MAX_RECIENTES = 40, MAX_TAGS = 60;
// La Política de Privacidad promete guardar las preguntas a Nexa 30 días: lo más viejo no se lee ni se conserva
const DIAS_HISTORIAL = 30;
const limiteHistorial = (ahora = Date.now()) => new Date(ahora - DIAS_HISTORIAL * 864e5);
const VIEJO = () => ({ $or: [{ fecha: { $lt: limiteHistorial() } }, { fecha: { $exists: false } }, { fecha: null }] });

const NexusMemoria = mongoose.models.NexusMemoria || mongoose.model('NexusMemoria', new mongoose.Schema({
    _id:        { type: String },                     // nombre de usuario
    historial:  [{ _id: false, rol: { type: String, enum: ['user', 'assistant'] }, texto: String, items: [mongoose.Schema.Types.Mixed], acciones: [mongoose.Schema.Types.Mixed], fecha: { type: Date, default: Date.now } }],
    categorias: { type: Map, of: Number, default: {} },
    tags:       { type: Map, of: Number, default: {} },
    recientes:  { type: [String], default: [] },
    actualizado:{ type: Date, default: Date.now },
}, { collection: 'nexus_memoria', versionKey: false }));

// Peso de cada señal: descargar o guardar dice más que mirar
const PESO = { view: 1, search: 0.5, category: 0.7, like: 2, unlike: -1.5, favorite: 3, unfavorite: -2, download: 4 };
// Las claves de Map no admiten "." ni "$"
const clave = s => String(s || '').trim().toLowerCase().replace(/[.$]/g, '').slice(0, 40);

async function historial(usuario) {
    const m = await NexusMemoria.findById(usuario).select('historial').lean();
    const desde = +limiteHistorial();
    return (m?.historial || []).filter(h => h?.fecha && +new Date(h.fecha) >= desde);
}

const PAUSA_CONVERSACION = 3 * 3600e3;
/** Los mensajes de la conversación de ahora: los últimos, sin pausas de más de 3 h entre ellos ni desde el último.
 *  Lo de antes sigue guardado (Historial y gustos) pero Nexa no lo usa como si siguieran hablando. */
function conversacionActual(historial, ahora = Date.now()) {
    let i = historial.length, ref = ahora;
    while (i > 0) { const f = +new Date(historial[i - 1]?.fecha || 0); if (!f || ref - f > PAUSA_CONVERSACION) break; ref = f; i--; }
    return historial.slice(i);
}

async function guardarTurno(usuario, pregunta, respuesta) {
    const ahora = new Date();
    await NexusMemoria.updateOne({ _id: usuario }, {
        $push: { historial: { $each: [{ rol: 'user', texto: pregunta, fecha: ahora }, { rol: 'assistant', texto: respuesta.texto, items: respuesta.items || [], acciones: respuesta.acciones || [], fecha: ahora }], $slice: -MAX_HISTORIAL } },
        $set: { actualizado: ahora },
    }, { upsert: true });
    await NexusMemoria.updateOne({ _id: usuario }, { $pull: { historial: VIEJO() } });
}

/** Borra de todas las cuentas los mensajes de más de 30 días (también de quien no vuelve a escribir). → nº de cuentas tocadas */
async function purgarHistorialViejo() {
    const r = await NexusMemoria.updateMany({ historial: { $elemMatch: VIEJO() } }, { $pull: { historial: VIEJO() } });
    return r.modifiedCount || 0;
}

/** Todo lo que Nexa sabe de la cuenta: conversaciones, gustos y recientes. */
const olvidar = usuario => NexusMemoria.deleteOne({ _id: usuario });
const borrarHistorial = usuario => NexusMemoria.updateOne({ _id: usuario }, { $set: { historial: [] } });

/** Registra una señal de gusto. item: { _id, category, tags } (opcional) */
async function aprender(usuario, tipo, { item, categoria } = {}) {
    const p = PESO[tipo];
    if (!p || !usuario) return;
    const inc = {};
    const cat = clave(item?.category || categoria);
    if (cat) inc[`categorias.${cat}`] = p;
    for (const t of (item?.tags || []).slice(0, 6)) { const k = clave(t); if (k) inc[`tags.${k}`] = p / 2; }
    const upd = { $set: { actualizado: new Date() } };
    if (Object.keys(inc).length) upd.$inc = inc;
    if (item?._id && (tipo === 'view' || tipo === 'download')) upd.$push = { recientes: { $each: [String(item._id)], $slice: -MAX_RECIENTES } };
    await NexusMemoria.updateOne({ _id: usuario }, upd, { upsert: true });
}

/** Perfil de gustos ordenado: { categorias:[{nombre,peso}], tags:[{tag,peso}], recientes:[id] } */
async function gustos(usuario) {
    const m = await NexusMemoria.findById(usuario).select('categorias tags recientes').lean();
    if (!m) return { categorias: [], tags: [], recientes: [] };
    const orden = o => Object.entries(o || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const tags = orden(m.tags);
    // Poda: que el documento no crezca sin límite
    if (tags.length > MAX_TAGS) NexusMemoria.updateOne({ _id: usuario }, { $unset: Object.fromEntries(tags.slice(MAX_TAGS).map(([k]) => [`tags.${k}`, ''])) }).catch(() => {});
    return {
        categorias: orden(m.categorias).slice(0, 8).map(([nombre, peso]) => ({ nombre: CATEGORIAS.find(c => c.toLowerCase() === nombre) || nombre, peso: +peso.toFixed(2) })),
        tags: tags.slice(0, 15).map(([tag, peso]) => ({ tag, peso: +peso.toFixed(2) })),
        recientes: [...new Set((m.recientes || []).slice().reverse())].slice(0, 20),
    };
}

module.exports = { NexusMemoria, historial, conversacionActual, PAUSA_CONVERSACION, guardarTurno, borrarHistorial, olvidar, purgarHistorialViejo, aprender, gustos, PESO, DIAS_HISTORIAL };
