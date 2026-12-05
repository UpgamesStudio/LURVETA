/**
 * Lurveta Business — Fase 1: experiencia Personal/Business y espacio Business.
 *
 *   GET   /business/me              estado: { modo, workspace }
 *   PATCH /business/me/experience   { modo: 'personal'|'business', nombre?, actividad? }
 *
 * Experiencia ≠ capacidades ≠ suscripción ≠ rol admin: cambiar de modo solo cambia la interfaz.
 * No toca saldo, compras, Premium, publicaciones, verificación ni permisos; no cobra nada.
 * Pasar a Business crea (una sola vez, idempotente) el espacio del usuario; volver a Personal lo
 * conserva. El espacio se liga al _id del usuario (estable aunque cambie el nombre de usuario).
 *
 * Bandera BUSINESS_EXPERIENCE_ENABLED: en producción solo con '1'; fuera de producción activa salvo '0'.
 * Apagada → 404 en el servidor (no es un control de la interfaz). Apagarla no borra nada.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');

const MODOS = ['personal', 'business'];
const ACTIVIDADES = ['', 'creador', 'desarrollador', 'startup', 'empresa'];
const VERSION_ONBOARDING = 1;

const habilitado = (env = process.env) => env.BUSINESS_EXPERIENCE_ENABLED === '1'
    || (env.BUSINESS_EXPERIENCE_ENABLED !== '0' && (env.NODE_ENV || 'development') !== 'production');

const Workspace = mongoose.models.BusinessWorkspace || mongoose.model('BusinessWorkspace', new mongoose.Schema({
    _id:       { type: String, default: () => 'ws_' + crypto.randomBytes(12).toString('hex') },   // opaco: no revela orden ni cantidad
    duenoId:   { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },   // un espacio por usuario (MVP); unique = idempotencia
    nombre:    { type: String, required: true, maxlength: 60 },
    actividad: { type: String, enum: ACTIVIDADES, default: '' },
    estado:    { type: String, enum: ['activo', 'suspendido'], default: 'activo' },
}, { collection: 'business_workspaces', timestamps: true }));

// Texto visible: sin controles, sin < > (se pinta como texto, pero tampoco se guarda marcado), 60 máx.
const limpiarNombre = v => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const vista = w => w && { id: w._id, nombre: w.nombre, actividad: w.actividad, estado: w.estado, creado: w.createdAt };

function registrar(app, { verificarToken, Usuario, logger }) {
    const err = (res, status, code, error) => res.status(status).json({ success: false, code, error });
    const puerta = (req, res, next) => habilitado() ? next() : err(res, 404, 'NO_DISPONIBLE', 'No disponible');

    async function estado(usuarioId) {
        const [u, w] = await Promise.all([
            Usuario.findById(usuarioId).select('experiencia').lean(),
            Workspace.findOne({ duenoId: usuarioId }).lean(),
        ]);
        // modo null = nunca eligió: la interfaz lo trata como Personal y puede ofrecer el onboarding
        return { modo: MODOS.includes(u?.experiencia?.modo) ? u.experiencia.modo : null, workspace: vista(w) };
    }

    /** Crea el espacio si no existe; si dos peticiones llegan a la vez, el índice único deja uno. */
    async function asegurarWorkspace(u, nombre, actividad) {
        const nuevo = { nombre: nombre || `Espacio de @${u.usuario}`.slice(0, 60), actividad };
        try {
            return await Workspace.findOneAndUpdate({ duenoId: u._id }, { $setOnInsert: nuevo }, { upsert: true, new: true }).lean();
        } catch (e) {
            if (e.code !== 11000) throw e;
            return Workspace.findOne({ duenoId: u._id }).lean();
        }
    }

    app.get('/business/me', puerta, verificarToken, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: req.usuario }).select('_id').lean();
            if (!u) return err(res, 404, 'NO_ENCONTRADO', 'Cuenta no encontrada');
            res.set('Cache-Control', 'private, no-store').json({ success: true, ...(await estado(u._id)) });
        } catch (e) {
            logger.error(`[business] me: ${e.message}`);
            err(res, 500, 'ERROR', 'No se pudo cargar tu experiencia');
        }
    });

    app.patch('/business/me/experience', puerta, verificarToken, async (req, res) => {
        try {
            const { modo } = req.body || {};
            if (!MODOS.includes(modo)) return err(res, 400, 'MODO_INVALIDO', 'Elige Personal o Business');
            const actividad = typeof req.body.actividad === 'string' && ACTIVIDADES.includes(req.body.actividad) ? req.body.actividad : '';
            const u = await Usuario.findOne({ usuario: req.usuario }).select('_id usuario').lean();
            if (!u) return err(res, 404, 'NO_ENCONTRADO', 'Cuenta no encontrada');
            if (modo === 'business') await asegurarWorkspace(u, limpiarNombre(req.body.nombre), actividad);
            // Solo el subdocumento de experiencia: nada de saldo, plan, rol ni perfil público
            await Usuario.updateOne({ _id: u._id }, { $set: { experiencia: { modo, version: VERSION_ONBOARDING, actualizado: new Date() } } });
            res.set('Cache-Control', 'private, no-store').json({ success: true, ...(await estado(u._id)) });
        } catch (e) {
            logger.error(`[business] experience: ${e.message}`);
            err(res, 500, 'ERROR', 'No se pudo guardar tu experiencia');
        }
    });

    Workspace.init().catch(e => logger.warn(`[business] índices: ${e.message}`));
    return { Workspace, habilitado };
}

module.exports = { registrar, Workspace, habilitado, limpiarNombre, MODOS, ACTIVIDADES };
