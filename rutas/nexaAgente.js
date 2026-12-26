/**
 * ══════════════════════════════════════════════════════════════════
 *  nexaAgente.js — Panel admin · Nexa como agente (etapa 1: observador)
 *
 *  GET  /admin/nexa/agente                 estado, reglamento, datos que pueden usar las reglas y resumen de 7 días
 *  PUT  /admin/nexa/agente                 guarda el reglamento o enciende/apaga (solo el dueño)
 *  GET  /admin/nexa/decisiones             registro (?filtro=pendientes|todas|acuerdo|desacuerdo&evento=&limite=)
 *  POST /admin/nexa/decisiones/:id/revisar { acuerdo: true|false, nota } → cómo de bien acierta Nexa
 *  POST /admin/nexa/decisiones/:id/deshacer  devuelve la publicación a como estaba antes de la acción de Nexa
 *
 *  Nexa solo ejecuta en modo «actuar», con NEXA_AGENTE_ACCIONES=1 en el servidor y lo que el dueño permitió.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const A = require('../modulos/nexus/agente');

function registrar(app, { verificarAdmin, logger }) {
    const puede = (adm, ps) => adm.rol === 'owner' || ps.some(p => (adm.permisos || []).includes(p));
    const PERMISOS = ['revision', 'contenido'];
    const negar = res => res.status(403).json({ success: false, error: 'No tienes permiso para ver a Nexa' });

    app.get('/admin/nexa/agente', verificarAdmin, async (req, res) => {
        if (!puede(req.admin, PERMISOS)) return negar(res);
        try {
            const [r, resumen] = await Promise.all([A.reglamento(), A.resumen(7)]);
            res.json({ success: true, encendido: A.encendido(r), apagadoEnServidor: process.env.NEXA_AGENTE === '0', modo: r.modo || 'observador', actua: A.actua(r), accionesEnServidor: A.accionesEnServidor(), reglamento: r, resumen,
                campos: A.CAMPOS, decisiones: A.DECISIONES, operadores: A.OPERADORES, eventos: A.EVENTOS, modos: A.MODOS, ejecutables: A.EJECUTABLES, puedeEditar: req.admin.rol === 'owner' });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo leer a Nexa' }); }
    });

    app.put('/admin/nexa/agente', verificarAdmin, async (req, res) => {
        if (req.admin.rol !== 'owner') return res.status(403).json({ success: false, error: 'Solo el dueño cambia el reglamento de Nexa' });
        try {
            const actual = await A.reglamento();
            // Encender o apagar sin tocar las reglas
            const cuerpo = typeof req.body?.activo === 'boolean' && !req.body.reglas ? { ...actual, activo: req.body.activo } : req.body || {};
            const r = await A.guardarReglamento(cuerpo, req.admin.usuario);
            if (!r.ok) return res.status(400).json({ success: false, error: 'Revisa el reglamento', errores: r.errores });
            logger.info(`[nexa agente] reglamento guardado por @${req.admin.usuario} · ${r.reglamento.activo ? 'encendida' : 'apagada'} · modo ${r.reglamento.modo} [${(r.reglamento.acciones || []).join(',')}] · ${r.reglamento.reglas.length} reglas`);
            res.json({ success: true, reglamento: r.reglamento, encendido: A.encendido(r.reglamento), evaluacion: A.evaluar(r.reglamento) });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo guardar' }); }
    });

    app.get('/admin/nexa/decisiones', verificarAdmin, async (req, res) => {
        if (!puede(req.admin, PERMISOS)) return negar(res);
        try {
            const f = {};
            if (req.query.filtro === 'pendientes') Object.assign(f, A.PENDIENTE);
            else if (req.query.filtro === 'acuerdo') f['revision.acuerdo'] = true;
            else if (req.query.filtro === 'desacuerdo') f['revision.acuerdo'] = false;
            else if (req.query.filtro === 'ejecutadas') f.ejecutada = true;
            else if (req.query.filtro === 'escaladas') Object.assign(f, A.PENDIENTE, { escalada: true });
            const evento = A.EVENTOS.find(e => e === String(req.query.evento || ''));   // solo un valor de la lista, nunca lo que llegó
            if (evento) f.evento = evento;
            const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 50, 1), 200);
            let lista = await A.Decision.find(f).sort({ fecha: -1 }).limit(limite).lean();
            if (['pendientes', 'escaladas'].includes(req.query.filtro)) lista = await A.sinAtender(lista);
            res.json({ success: true, decisiones: lista });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo leer el registro' }); }
    });

    app.post('/admin/nexa/decisiones/:id/revisar', verificarAdmin, async (req, res) => {
        if (!puede(req.admin, PERMISOS)) return negar(res);
        if (!/^[a-f\d]{24}$/i.test(req.params.id) || typeof req.body?.acuerdo !== 'boolean') return res.status(400).json({ success: false, error: 'Datos inválidos' });
        try {
            const r = await A.revisar(req.params.id, { acuerdo: req.body.acuerdo, correcta: req.body.correcta, nota: req.body.nota, por: req.admin.usuario });
            if (!r.ok) return res.status(r.status).json({ success: false, error: r.error });
            res.json({ success: true, decision: r.decision });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo guardar' }); }
    });

    // Casos de prueba fijos: el reglamento guardado o uno propuesto (sin guardarlo). Solo reglas, sin costo de modelo.
    app.post('/admin/nexa/agente/evaluar', verificarAdmin, async (req, res) => {
        if (!puede(req.admin, PERMISOS)) return negar(res);
        try {
            let r = await A.reglamento();
            if (req.body?.reglas) { const v = A.validarReglamento(req.body); if (!v.ok) return res.status(400).json({ success: false, error: 'Revisa el reglamento', errores: v.errores }); r = v.reglamento; }
            res.json({ success: true, evaluacion: A.evaluar(r) });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo evaluar' }); }
    });

    app.post('/admin/nexa/decisiones/:id/deshacer', verificarAdmin, async (req, res) => {
        if (!puede(req.admin, PERMISOS)) return negar(res);
        if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ success: false, error: 'Datos inválidos' });
        try {
            const r = await A.deshacer(req.params.id, req.admin.usuario);
            if (!r.ok) return res.status(r.status).json({ success: false, error: r.error });
            logger.info(`[nexa agente] @${req.admin.usuario} deshizo la acción de la decisión ${req.params.id}`);
            res.json({ success: true });
        } catch (e) { logger.error(`[nexa agente] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo deshacer' }); }
    });
}

module.exports = { registrar };
