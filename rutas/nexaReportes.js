/**
 * nexaReportes.js — Nexa 0.7, beta: «reporta un fallo». Lo escribe la persona y lo lee solo el dueño.
 *
 *   POST   /nexus/reportes               guarda uno. Repetir el envío con el mismo `id` no crea otro
 *   GET    /nexus/reportes               los suyos
 *   DELETE /nexus/reportes/:id           borra uno suyo
 *   GET    /admin/nexa/reportes          ?estado= &version= &tipo=   con los repetidos agrupados (solo el dueño)
 *   PUT    /admin/nexa/reportes/:id      { estado }: nuevo | visto | resuelto
 *   DELETE /admin/nexa/reportes/:id
 *
 * Solo entra lo que está en CAMPOS: cualquier otro dato se rechaza, para que un error de la app no pueda mandar un mensaje, un
 * contacto o una pantalla. Sin audio, capturas ni archivos, y sin la IP. Lo escrito pasa por los filtros que tapan claves, tarjetas y frases de ayuda,
 * no va a los registros ni a la IA. Se borra solo a los 90 días, o a los 30 de resuelto. NEXA_REPORTES=0 cierra los nuevos.
 */
'use strict';
const mongoose = require('mongoose');
const Limites = require('../modulos/limites');
const PlanApp = require('../modulos/nexus/planApp');
const Dueno = require('../modulos/dueno');
const Secretos = require('../modulos/nexus/secretos');
const Frases = require('../modulos/nexus/ayudaFrases');

const DIA = 864e5, DURA = 90 * DIA, RESUELTO = 30 * DIA, MAX_BYTES = 8 * 1024;
const TIPOS = ['no_hizo', 'se_cerro', 'no_me_oyo', 'lectura', 'compra', 'otro'];
const ESTADOS = ['nuevo', 'visto', 'resuelto'];
const PANTALLAS = ['inicio', 'chat', 'ajustes', 'plan', 'rutinas', 'recordatorios', 'contactos', 'emergencia', 'lectura', 'camara', 'encargos', 'creaciones', 'otra'];
const CODIGOS = ['IA_SIN_CUPO', 'IA_NO_DISPONIBLE', 'IA_LIMITE', 'IA_SIN_LURS', 'ASISTENCIA_TOPE', 'ACTUALIZACION_REQUERIDA', 'APP_VETADA', 'PLAN', 'SESION', 'SIN_INTERNET', 'SIN_PERMISO', 'SERVIDOR', 'OTRO'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CINCO = 5 * Limites.HORA;   // el día empieza a la medianoche de Colombia
const POR_CUENTA = [[Limites.MIN, 1], [Limites.DIA, 5, CINCO]], TOTAL = [[Limites.DIA, 300, CINCO]];

const { Schema } = mongoose;
const Reporte = mongoose.models.NexaReporte || mongoose.model('NexaReporte', new Schema({
    _id: String, usuario: { type: String, required: true, index: true }, texto: { type: String, required: true }, tipo: String, version: String, codigo_version: Number, android: String,
    equipo: String, pantalla: String, codigo: String, hora: Date, estado: { type: String, default: 'nuevo', index: true }, creado: Date, resuelto: Date, expira: { type: Date, index: { expireAfterSeconds: 0 } },
}, { collection: 'nexa_reportes', versionKey: false }));

const letras = (v, n) => String(v).replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
const enLista = l => v => l.includes(v) ? v : undefined;
/** Cada dato que se acepta y cómo se revisa: devuelve el valor limpio, o undefined si no vale. */
const CAMPOS = {
    id: v => typeof v === 'string' && UUID.test(v) ? v : undefined,
    texto: v => { if (typeof v !== 'string' || v.length > 1000) return undefined; const t = letras(v, 1000); return t.length >= 10 ? Frases.tapar(Secretos.tapar(t)) : undefined; },
    tipo: enLista(TIPOS),
    version: v => typeof v === 'string' && /^\d{1,3}(?:\.\d{1,3}){1,3}$/.test(v) ? v : undefined,
    codigo_version: v => Number.isInteger(v) && v > 0 && v < 1e7 ? v : undefined,
    android: v => /^\d{1,2}(?:\.\d{1,2}){0,2}$/.test(String(v)) ? String(v) : undefined,
    equipo: v => typeof v === 'string' && v.length <= 60 ? letras(v.replace(/[^\p{L}\p{N} ._()+-]/gu, ''), 60) || undefined : undefined,
    pantalla: enLista(PANTALLAS),
    codigo: enLista(CODIGOS),
    hora: v => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return t > Date.now() - 30 * DIA && t < Date.now() + DIA ? new Date(t) : undefined; },
};
const OBLIGATORIOS = ['id', 'texto', 'tipo', 'version'];

/** → { datos } o { campo, error }. Un campo de más o con otra forma no se arregla: se rechaza. */
function validar(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { campo: '', error: 'Falta el reporte.' };
    const sobra = Object.keys(b).find(k => !Object.hasOwn(CAMPOS, k));
    if (sobra) return { campo: 'otro', error: 'El reporte trae un dato que no se acepta.' };
    const datos = {};
    for (const [k, revisar] of Object.entries(CAMPOS)) {
        if (b[k] === undefined || b[k] === null || b[k] === '') { if (OBLIGATORIOS.includes(k)) return { campo: k, error: k === 'texto' ? 'Cuéntame qué pasó.' : `Falta ${k}.` }; continue; }
        const v = revisar(b[k]);
        if (v === undefined) return { campo: k, error: k === 'texto' ? 'Cuéntame qué pasó, entre 10 y 1.000 letras.' : `Revisa ${k}.` };
        datos[k] = v;
    }
    return { datos };
}

const vista = r => ({ id: r._id, numero: r._id.slice(0, 8).toUpperCase(), estado: r.estado, creado: r.creado, seBorra: r.expira, ...Object.fromEntries(Object.keys(CAMPOS).filter(k => k !== 'id' && r[k] != null).map(k => [k, r[k]])) });
const abiertos = (env = process.env) => env.NEXA_REPORTES !== '0';

function registrar(app, { verificarToken, verificarAdmin, Usuario, logger }) {
    const permisos = PlanApp.permisos({ esDueno: u => Dueno.es(Usuario, u), logger });
    const h = fn => async (req, res) => { try { await fn(req, res); } catch (e) { logger.error(`[nexa reportes] ${e.name || 'Error'}${e.code ? ` ${e.code}` : ''}`); res.status(500).json({ ok: false, error: 'No pude hacerlo ahora. Inténtalo otra vez.' }); } };   // sin el mensaje: podría llevar lo escrito
    const no = (res, status, code, error, mas) => res.status(status).json({ ok: false, code, error, ...mas });

    app.post('/nexus/reportes', verificarToken, permisos.app(), h(async (req, res) => {
        const u = req.usuario;
        if (Buffer.byteLength(JSON.stringify(req.body || {})) > MAX_BYTES) return no(res, 413, 'GRANDE', 'El reporte es demasiado largo.');
        const { datos, campo, error } = validar(req.body);
        if (!datos) return no(res, 400, 'DATOS', error, { campo });
        const { id, ...resto } = datos;
        const igual = async () => {
            const r = await Reporte.findOne({ _id: id }).lean();
            if (r) r.usuario === u ? res.json({ ok: true, repetido: true, reporte: vista(r) }) : no(res, 409, 'REPETIDO', 'Ese número de reporte ya existe. Envíalo otra vez.');
            return !!r;
        };
        if (await igual()) return;
        if (!abiertos()) return no(res, 403, 'REPORTES_CERRADOS', 'Por ahora no estoy recibiendo reportes.');
        const en = Date.now(), clave = `nexa-reportes:${u}`;
        if (!(await Limites.permitir(clave, POR_CUENTA, en))) {
            const [min] = await Limites.consultar(clave, POR_CUENTA);
            return min.quedan ? no(res, 429, 'REPORTES_TOPE', 'Hoy ya enviaste 5 reportes. Mañana puedes enviar más.') : no(res, 429, 'REPORTES_RAPIDO', 'Espera un minuto antes de enviar otro reporte.');
        }
        const devolver = () => Limites.devolver(clave, POR_CUENTA, en);
        if (!(await Limites.permitir('nexa-reportes-total', TOTAL, en))) { await devolver(); return no(res, 429, 'REPORTES_LLENO', 'Hoy llegaron muchísimos reportes. Guárdalo y envíalo mañana.'); }
        const r = { _id: id, usuario: u, ...resto, estado: 'nuevo', creado: new Date(en), expira: new Date(en + DURA) };
        try { await Reporte.create(r); }
        catch (e) {
            await Promise.all([devolver(), Limites.devolver('nexa-reportes-total', TOTAL, en)]);
            if (e.code === 11000 && await igual()) return;   // el mismo envío llegó dos veces a la vez
            throw e;
        }
        logger.info(`[nexa reportes] nuevo · ${r.tipo} · ${r.version}`);   // ni quién ni qué escribió
        res.status(201).json({ ok: true, reporte: vista(r) });
    }));
    // Ver y borrar lo suyo no depende de que la beta siga abierta
    app.get('/nexus/reportes', verificarToken, h(async (req, res) => {
        res.set?.('Cache-Control', 'no-store');
        res.json({ ok: true, abiertos: abiertos(), reportes: (await Reporte.find({ usuario: req.usuario }).sort({ creado: -1 }).limit(100).lean()).map(vista) });
    }));
    app.delete('/nexus/reportes/:id', verificarToken, h(async (req, res) => {
        const r = UUID.test(req.params.id) && await Reporte.deleteOne({ _id: req.params.id, usuario: req.usuario });
        return r?.deletedCount ? res.json({ ok: true }) : no(res, 404, 'NO_ESTA', 'Ese reporte no está.');
    }));

    // ── Panel: solo el dueño (permisoRequerido en rutas/adminPanel.js) ──
    app.get('/admin/nexa/reportes', verificarAdmin, h(async (req, res) => {
        const q = req.query || {}, f = {};
        for (const [k, vale] of [['estado', enLista(ESTADOS)], ['tipo', CAMPOS.tipo], ['version', CAMPOS.version]]) if (q[k] !== undefined && q[k] !== '') { f[k] = vale(q[k]); if (f[k] === undefined) return no(res, 400, 'DATOS', `Revisa ${k}.`); }
        const l = await Reporte.find(f).sort({ creado: -1 }).limit(1000).lean(), grupos = new Map();
        for (const r of l) {
            const k = [r.tipo, r.version, r.pantalla, r.codigo].join('|'), g = grupos.get(k) || { tipo: r.tipo, version: r.version, pantalla: r.pantalla || null, codigo: r.codigo || null, reportes: 0, cuentas: new Set(), ultimo: r.creado };
            g.reportes++; g.cuentas.add(r.usuario); grupos.set(k, g);
        }
        const totales = Object.fromEntries(await Promise.all(ESTADOS.map(async e => [e, await Reporte.countDocuments({ estado: e })])));
        res.set?.('Cache-Control', 'no-store');
        res.json({ success: true, abiertos: abiertos(), totales, grupos: [...grupos.values()].map(g => ({ ...g, cuentas: g.cuentas.size })).sort((a, b) => b.reportes - a.reportes).slice(0, 50),
            reportes: l.slice(0, 200).map(r => ({ ...vista(r), usuario: r.usuario })) });
    }));
    app.put('/admin/nexa/reportes/:id', verificarAdmin, h(async (req, res) => {
        const estado = enLista(ESTADOS)(req.body?.estado);
        // Sin notas: el cuerpo queda 180 días en la auditoría del panel
        if (!estado || Object.keys(req.body).length > 1) return no(res, 400, 'DATOS', 'Solo se puede cambiar el estado: nuevo, visto o resuelto.');
        const r = UUID.test(req.params.id) && await Reporte.findOne({ _id: req.params.id }).lean();
        if (!r) return no(res, 404, 'NO_ESTA', 'Ese reporte no está.');
        const resuelto = estado === 'resuelto' ? r.resuelto || new Date() : null, fin = +r.creado + DURA;
        const cambio = { estado, resuelto, expira: new Date(resuelto ? Math.min(fin, +resuelto + RESUELTO) : fin) };
        await Reporte.updateOne({ _id: r._id }, { $set: cambio });
        res.json({ success: true, reporte: { ...vista({ ...r, ...cambio }), usuario: r.usuario } });
    }));
    app.delete('/admin/nexa/reportes/:id', verificarAdmin, h(async (req, res) => {
        const r = UUID.test(req.params.id) && await Reporte.deleteOne({ _id: req.params.id });
        return r?.deletedCount ? res.json({ success: true }) : no(res, 404, 'NO_ESTA', 'Ese reporte no está.');
    }));
}
module.exports = { registrar, validar, Reporte, TIPOS, PANTALLAS, CODIGOS, ESTADOS };
