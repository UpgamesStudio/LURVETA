/**
 * nexus/grupos.js — Una persona con muchas cuentas nuevas no multiplica la ayuda con IA (docs/nexa.md).
 *
 * APAGADO mientras NEXA_GRUPOS no sea «1»: no se guarda, no se lee ni se limita nada.
 *
 * Solo mira cuentas nuevas (7 días), sin plan y sin compras. Nunca mira la conexión sola: en Colombia miles de celulares con datos comparten
 * la misma, y un centro para personas ciegas tiene a todos en un wifi. Hacen falta las dos cosas a la vez, el mismo día:
 *  - Mismo celular: 8 cuentas nuevas o más, que entre todas ya gastaron US$1,50 en ayuda (lo que alcanza a gastar una sola en un día).
 *  - Misma conexión: 10 cuentas nuevas o más con US$0,75 cada una (cinco veces un uso intenso) y que sean al menos la mitad de las cuentas
 *    nuevas de esa conexión. Entonces se limitan esas, no las demás.
 *
 * A las limitadas se les pausa por ese día lo que es comodidad: conversar (chat y tutor), las ayudas de Blogs y publicaciones y la IA de las
 * búsquedas. LA ASISTENCIA NUNCA SE FRENA: cuenta lo que gasta y nada más, porque entre lo que se le pide puede venir una emergencia. Antes de
 * volver a limitarla hace falta aquí la misma regla de emergencias del teléfono (Negacion.java), y en la duda dejar pasar.
 *
 * Privacidad: por cada cuenta nueva y día, un documento con tres códigos (cuenta, celular y conexión) y cuánto gastó. Los códigos salen de una
 * clave del servidor que cambia cada día: no se pueden devolver a la cuenta, al celular ni a la dirección, ni unir con los de otro día.
 * Se borra a los dos días. Si algo falla, no se limita a nadie.
 */
'use strict';
const crypto = require('node:crypto');
const PlanApp = require('./planApp');
const { claveIp } = require('../ticketPuente');

const DIA = 864e5, DESFASE = 5 * 3600e3, MAX_LISTA = 5;
const activa = (env = process.env) => env.NEXA_GRUPOS === '1';
const num = (v, d, min, max) => { const n = Number(v); return v != null && String(v).trim() !== '' && Number.isFinite(n) && n >= min && n <= max ? n : d; };
const ajustes = (env = process.env) => ({
    dias: num(env.NEXA_GRUPOS_DIAS, 7, 1, 60),                           // hasta cuándo una cuenta es nueva
    celular: num(env.NEXA_GRUPOS_CELULAR, 8, 3, 1e4),                    // cuentas nuevas en un celular…
    celularGasto: 1e6 * num(env.NEXA_GRUPOS_CELULAR_USD, 1.5, 0.1, 1e3), // …y lo que gastaron juntas
    conexion: num(env.NEXA_GRUPOS_CONEXION, 10, 3, 1e4),                 // cuentas nuevas de gasto muy alto en una conexión…
    cuentaGasto: 1e6 * num(env.NEXA_GRUPOS_CUENTA_USD, 0.75, 0.1, 1e3),  // …cuánto es muy alto, por cuenta
});

const dia = t => Math.floor((t - DESFASE) / DIA);
/** Un código de un solo sentido, distinto cada día. */
const codigo = (k, tipo, valor) => crypto.createHmac('sha256', `nexa-grupos|${process.env.JWT_SECRET || ''}`).update(`${k}|${tipo}|${valor}`).digest('base64url').slice(0, 22);
/** Lo que manda la app para reconocer el celular: un código suyo, nunca el identificador en claro. */
const celularDe = req => { const v = String(req.headers?.['x-nexa-equipo'] ?? '').trim().toLowerCase(); return /^[a-f\d]{64}$/.test(v) ? v : ''; };

function repoMongo(mongoose = require('mongoose')) {
    const C = () => mongoose.connection.collection('nexa_grupos'); let listo = false;
    const indices = () => { if (listo) return; listo = true; Promise.all([C().createIndex({ expira: 1 }, { expireAfterSeconds: 0 }), C().createIndex({ e: 1 }), C().createIndex({ c: 1, u: 1 })]).catch(() => { listo = false; }); };
    const uno = r => (r && r.value !== undefined ? r.value : r);
    return {
        async entrar(_id, expira, e, c) {
            indices();
            let d = uno(await C().findOneAndUpdate({ _id }, { $setOnInsert: { u: 0, expira } }, { upsert: true, returnDocument: 'after' }));
            // Pocos celulares y conexiones por cuenta: quien los inventa en cada petición no hace crecer esto
            for (const [k, v] of [['e', e], ['c', c]]) if (v && !d[k]?.includes(v) && (d[k]?.length || 0) < MAX_LISTA) d = uno(await C().findOneAndUpdate({ _id }, { $addToSet: { [k]: v } }, { returnDocument: 'after' }));
            return d;
        },
        sumar: (_id, u) => C().updateOne({ _id }, { $inc: { u } }),
        celular: async e => { const l = await C().find({ e }).limit(200).toArray(); return { cuentas: l.length, gasto: l.reduce((t, x) => t + (x.u || 0), 0) }; },
        conexion: async (c, min) => ({ altas: await C().countDocuments({ c, u: { $gte: min } }), todas: await C().countDocuments({ c }) }),
    };
}
let repo = null; const R = () => (repo ||= repoMongo());

/** ¿Entre qué cuentas está? 'celular' | 'conexion' | null. */
async function deQuien(d, a) {
    for (const e of d.e || []) { const g = await R().celular(e); if (g.cuentas >= a.celular && g.gasto >= a.celularGasto) return 'celular'; }
    if ((d.u || 0) >= a.cuentaGasto) for (const c of d.c || []) { const g = await R().conexion(c, a.cuentaGasto); if (g.altas >= a.conexion && g.altas * 2 >= g.todas) return 'conexion'; }
    return null;
}
const DINERO = ['tarjeta_mp', 'paypal'];

/** Anota la cuenta, si es nueva, y dice entre qué cuentas está ('celular' | 'conexion') o null. Nunca lanza. */
async function mirar(req, usuario, { Usuario, logger, solo = false } = {}) {
    if (!activa() || !usuario || req.nexa?.sinLimites) return null;
    try {
        const a = ajustes(), t = Date.now(), k = dia(t);
        const u = await Usuario.findOne({ usuario }).select(`createdAt ${PlanApp.CAMPOS}`).lean();
        const desde = u && +new Date(u.createdAt || u._id?.getTimestamp?.() || 0);
        if (!desde || t - desde > a.dias * DIA || PlanApp.planDe(u) !== 'gratis') return null;
        const e = celularDe(req), ip = claveIp(req.ip), _id = `${k}|${codigo(k, 'cuenta', u._id)}`;
        const d = await R().entrar(_id, new Date((k + 2) * DIA + DESFASE), e && codigo(k, 'celular', e), ip && codigo(k, 'conexion', ip));
        req.grupo = _id;
        const por = solo ? null : await deQuien(d, a);
        if (!por || await Usuario.db?.models?.LiveTx?.exists({ usuario, metodo: { $in: DINERO }, estado: { $ne: 'revertida' } })) return null;   // ya compró algo: es de alguien
        logger?.info?.(`[nexa grupos] una cuenta nueva quedó limitada por ${por}`);   // nunca cuál, ni el celular, ni la conexión
        return por;
    } catch (e) { logger?.warn?.(`[nexa grupos] ${e.message}`); return null; }
}
/** Antes de una ayuda de asistencia: solo anota de quién es, para sumar lo que gaste. Nunca la frena. */
const cuenta = async (req, o) => { await mirar(req, req.usuario, { ...o, solo: true }); };
/** Antes de conversar, de una ayuda de Blogs o de una búsqueda con IA: ¿esta cuenta quedó limitada hoy? */
const frena = async (req, usuario, o) => !!(await mirar(req, usuario, o));
/** Lo que costó la ayuda (lo llama Bolsa.anotar). Nunca lanza. */
const anotar = async (req, micro) => { if (req.grupo && micro > 0) try { await R().sumar(req.grupo, micro); } catch (_) {} };

module.exports = { activa, ajustes, cuenta, frena, anotar, usar: r => { repo = r; } };
