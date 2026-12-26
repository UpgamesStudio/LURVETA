/**
 * Panel admin: estadísticas, usuarios, pagos y contenido
 *
 * Dashboard, ajustes de saldo, acciones masivas, pagos pendientes y gestión de publicaciones.
 * Extraído de index.js: recibe sus dependencias explícitas (ver la llamada en index.js).
 */
module.exports = function admin({ Comentario, DescargaIP, Juego, Notificacion, Pago, Usuario, app, body, gameDetector, logger, param, series, validationResult, verificarAdmin }) {
// Creadas en index.js después de registrar este módulo: llegan con vincularTarde()
let errorLinkPublicacion;
// Al decidir una publicación se cierra lo que Nexa había dejado pendiente de ella. Si falla, la decisión de la persona ya quedó
const cerrarNexa = (ids, resultado, req) => require('../modulos/nexus/agente').cerrar(ids, resultado, req.admin?.usuario || 'admin').catch(e => logger.warn(`[nexa agente] cerrar: ${e.message}`));
app.get('/admin/stats/dashboard', verificarAdmin, async (req, res) => {
    try {
        const ahora = new Date();
        const hoy   = require('./informes').inicioDia(ahora);   // Colombia, igual que el resto del panel
        const semana = new Date(ahora.getTime() - 7 * 24 * 60 * 60 * 1000);

        const [
            totalUsers, usersHoy, usersSemana,
            totalItems, itemsPendientes, itemsAprobados, itemsHoy,
            descargasAggregate, descargasHoy,
            saldoTotal, saldoPendientePago,
            totalComentarios, comentariosHoy,
            topUploaders, usuariosListaNegra,
            itemsMasDescargados
        ] = await Promise.all([
            Usuario.countDocuments(),
            Usuario.countDocuments({ createdAt: { $gte: hoy } }),
            Usuario.countDocuments({ createdAt: { $gte: semana } }),
            Juego.countDocuments(),
            Juego.countDocuments({ status: { $in: ['pendiente', 'pending'] } }),
            Juego.countDocuments({ status: 'aprobado' }),
            Juego.countDocuments({ createdAt: { $gte: hoy } }),
            Juego.aggregate([{ $group: { _id: null, total: { $sum: '$descargasEfectivas' } } }]),
            DescargaIP.countDocuments({ fecha: { $gte: hoy } }),
            Usuario.aggregate([{ $group: { _id: null, total: { $sum: '$saldo' } } }]),
            Pago.aggregate([{ $match: { estado: 'pendiente' } }, { $group: { _id: null, total: { $sum: '$monto' } } }]),
            Comentario.countDocuments(),
            Comentario.countDocuments({ fecha: { $gte: hoy } }),
            // ⭐ topUploaders — usa el índice compuesto (usuario, descargasEfectivas)
            Juego.aggregate([
                { $match: { status: 'aprobado' } },
                { $group: { _id: '$usuario', totalDescargas: { $sum: '$descargasEfectivas' }, totalItems: { $sum: 1 } } },
                { $sort: { totalDescargas: -1 } },
                { $limit: 5 }
            ]),
            Usuario.countDocuments({ listaNegraAdmin: true }),
            Juego.find({ status: 'aprobado' }).sort({ descargasEfectivas: -1, likesCount: -1 }).limit(5).select('title usuario likesCount descargasEfectivas').lean()
        ]);

        res.json({ success: true, dashboard: {
            usuarios: { total: totalUsers, hoy: usersHoy, semana: usersSemana, listaNegra: usuariosListaNegra },
            items:    { total: totalItems, pendientes: itemsPendientes, aprobados: itemsAprobados, hoy: itemsHoy },
            descargas:{ total: descargasAggregate[0]?.total || 0, hoy: descargasHoy },
            finanzas: { saldoEnCirculacion: parseFloat((saldoTotal[0]?.total || 0).toFixed(2)), pendienteDePago: parseFloat((saldoPendientePago[0]?.total || 0).toFixed(2)) },
            comentarios: { total: totalComentarios, hoy: comentariosHoy },
            topUploaders, itemsMasDescargados
        }});
    } catch (error) {
        logger.error(`Error en dashboard: ${error.message}`);
        res.status(500).json({ success: false, error: "Error al cargar dashboard" });
    }
});

app.put('/admin/users/ajustar-saldo/:id', verificarAdmin, [param('id').isMongoId(), body('saldo').isFloat({ min: 0 }), body('motivo').optional().trim()], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ success: false, error: "Datos inválidos" });
        const { saldo, motivo } = req.body;
        // Shield D-10: con un retiro pendiente el monto ya está comprometido; cambiar el saldo debajo descuadraba el pago
        const antes = await Usuario.findOneAndUpdate({ _id: req.params.id, solicitudPagoPendiente: { $ne: true } }, { $set: { saldo: parseFloat(saldo) } }).select('usuario saldo').lean();
        if (!antes) return res.status(await Usuario.exists({ _id: req.params.id }) ? 409 : 404).json({ success: false, error: "Usuario no encontrado o con un retiro pendiente: resuelve el retiro antes de ajustar el saldo" });
        const user = { usuario: antes.usuario, saldo: parseFloat(saldo) };
        logger.warn(`ADMIN @${req.admin?.usuario || '?'}: saldo de @${user.usuario} ajustado de $${antes.saldo || 0} a $${user.saldo} (${String(motivo || 'Sin motivo').replace(/[\r\n]/g, '').slice(0, 200)})`);
        // Queda en la auditoría del panel con el valor anterior (el registro de la petición solo guardaba el nuevo)
        require('../modulos/shield/auditoria').registrar({ admin: req.admin?.usuario || '', rol: req.admin?.rol || '', accion: 'saldo ajustado', objetivo: '@' + user.usuario,
            detalle: `US$${antes.saldo || 0} → US$${user.saldo} · ${String(motivo || 'Sin motivo').slice(0, 200)}`, ip: req.ip || '' });
        res.json({ success: true, usuario: user.usuario, nuevoSaldo: user.saldo });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al ajustar saldo" });
    }
});

// Los reportes de malware no revisados bloquean las rutas rápidas, incluidas las masivas.
const sinMalwarePendiente = () => ({ $expr: { $lte: [{ $ifNull: ['$reportesDesglose.malware', 0] }, { $ifNull: ['$revisionReportes.malware', 0] }] } });
app.put('/admin/items/bulk-action', verificarAdmin, [body('ids').isArray({ min: 1, max: 500 }), body('ids.*').isMongoId(), body('action').isIn(['aprobar', 'rechazar', 'eliminar', 'online', 'caido'])], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ success: false, error: "Datos inválidos" });
        const { ids, action } = req.body;
        let resultado;
        const sensibles = ['aprobar', 'online'].includes(action);
        const filtro = { _id: { $in: ids }, ...(sensibles ? sinMalwarePendiente() : {}) };
        if (sensibles && await Juego.exists({ _id: { $in: ids }, $expr: { $gt: [{ $ifNull: ['$reportesDesglose.malware', 0] }, { $ifNull: ['$revisionReportes.malware', 0] }] } }))
            return res.status(422).json({ success: false, code: 'MALWARE_SIN_REVISAR', error: 'Hay publicaciones con reportes de malware sin revisar. Resuélvelas individualmente antes de continuar.' });
        if (action === 'aprobar')    resultado = await Juego.updateMany(filtro, { $set: { status: 'aprobado', revisadoPor: req.admin?.usuario || 'admin', revisadoEn: new Date() } });
        else if (action === 'rechazar') resultado = await Juego.updateMany({ _id: { $in: ids } }, { $set: { status: 'rechazado' } });
        else if (action === 'eliminar') resultado = await Juego.deleteMany({ _id: { $in: ids } });
        else if (action === 'online') resultado = await Juego.updateMany(filtro, { $set: { linkStatus: 'online' } });
        else if (action === 'caido')  resultado = await Juego.updateMany({ _id: { $in: ids } }, { $set: { linkStatus: 'caido' } });
        const afectados = resultado?.modifiedCount || resultado?.deletedCount || 0;
        if (!sensibles || resultado?.matchedCount === new Set(ids).size) await cerrarNexa(ids, action === 'aprobar' ? 'aprobar' : action === 'rechazar' ? 'rechazar' : 'otra', req);
        logger.info(`ADMIN BULK: ${action} en ${afectados} items`);
        res.json({ success: true, afectados, action, omitidos: sensibles ? Math.max(0, new Set(ids).size - (resultado?.matchedCount || 0)) : 0 });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error en acción en lote" });
    }
});

app.post('/admin/finanzas/rechazar-pago-admin/:id', verificarAdmin, [param('id').isMongoId(), body('motivo').optional().trim()], async (req, res) => {
    try {
        // Shield D-16: si el saldo de este retiro ya se descontó, rechazarlo aquí lo dejaría cobrado al creador y sin pagar
        const previo = await Pago.findOne({ _id: req.params.id, estado: 'pendiente' }).select('usuario').lean();
        if (previo && await require('../modulos/retiros').yaDescontado(Usuario, previo)) return res.status(409).json({ success: false, error: "El saldo de este retiro ya se descontó: resuélvelo desde Finanzas → Retiros en revisión" });
        const pago = await Pago.findOneAndUpdate({ _id: req.params.id, estado: 'pendiente' },
            { $set: { estado: 'rechazado', notas: req.body.motivo || 'Rechazado por el administrador' }, $push: { historial: { $each: [{ fecha: new Date(), accion: 'rechazado', por: req.admin?.usuario || 'admin', detalle: String(req.body.motivo || '').slice(0, 300) }], $slice: -100 } } }, { returnDocument: 'after' });
        if (!pago) {
            const existe = await Pago.exists({ _id: req.params.id });
            return res.status(existe ? 409 : 404).json({ success: false, error: existe ? "El pago ya fue procesado" : "Pago no encontrado" });
        }
        await Usuario.updateOne({ usuario: pago.usuario }, { $set: { solicitudPagoPendiente: false } });
        logger.warn(`ADMIN: Pago rechazado @${pago.usuario}`);
        res.json({ success: true, mensaje: "Pago rechazado" });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al rechazar pago" });
    }
});

app.get('/admin/finanzas/historial-completo', verificarAdmin, async (req, res) => {
    try {
        const { estado, limite = 100 } = req.query;
        const filtro = estado ? { estado } : {};
        const historial = await Pago.find(filtro).sort({ fecha: -1 }).limit(parseInt(limite)).lean();
        res.json({ success: true, historial, total: historial.length });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al cargar historial" });
    }
});

app.get('/admin/stats/top-usuarios', verificarAdmin, async (req, res) => {
    try {
        const { por = 'saldo', limite = 10 } = req.query;
        const sortField = por === 'descargas' ? { descargasTotales: -1 } : { saldo: -1 };
        const users = await Usuario.find({ [por === 'descargas' ? 'descargasTotales' : 'saldo']: { $gt: 0 } }).sort(sortField).limit(parseInt(limite)).select('usuario email saldo descargasTotales verificadoNivel paypalEmail').lean();
        res.json({ success: true, users, criterio: por });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al cargar top usuarios" });
    }
});

app.delete('/admin/users/:id/items', verificarAdmin, [param('id').isMongoId()], async (req, res) => {
    try {
        const user = await Usuario.findById(req.params.id).select('usuario');
        if (!user) return res.status(404).json({ success: false, error: "Usuario no encontrado" });
        const resultado = await Juego.deleteMany({ usuario: user.usuario });
        logger.info(`ADMIN: ${resultado.deletedCount} items de @${user.usuario} eliminados`);
        res.json({ success: true, eliminados: resultado.deletedCount, usuario: user.usuario });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al eliminar items" });
    }
});

app.put('/admin/users/:id/reset-saldo', verificarAdmin, [param('id').isMongoId()], async (req, res) => {
    try {
        // Shield D-10: no se toca con un retiro pendiente (antes borraba la marca y dejaba el Pago vivo: el usuario podía
        // pedir un segundo retiro y cobrar los dos). Primero se rechaza o procesa el retiro.
        const user = await Usuario.findOneAndUpdate({ _id: req.params.id, solicitudPagoPendiente: { $ne: true } }, { $set: { saldo: 0 } }).select('usuario saldo').lean();
        if (!user) return res.status(await Usuario.exists({ _id: req.params.id }) ? 409 : 404).json({ success: false, error: "Usuario no encontrado o con un retiro pendiente: resuelve el retiro antes de reiniciar el saldo" });
        logger.warn(`ADMIN @${req.admin?.usuario || '?'}: saldo de @${user.usuario} reiniciado a 0 (tenía $${user.saldo || 0})`);
        require('../modulos/shield/auditoria').registrar({ admin: req.admin?.usuario || '', rol: req.admin?.rol || '', accion: 'saldo reiniciado', objetivo: '@' + user.usuario,
            detalle: `US$${user.saldo || 0} → US$0`, ip: req.ip || '' });
        res.json({ success: true, usuario: user.usuario });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al resetear saldo" });
    }
});

app.get('/admin/payments-pending', verificarAdmin, async (req, res) => {
    try {
        const usuariosParaPagar = await Usuario.find({ saldo: { $gte: 10 }, isVerificado: true, verificadoNivel: { $gte: 1 } }).select('usuario email paypalEmail saldo descargasTotales verificadoNivel');
        res.json(usuariosParaPagar);
    } catch (error) {
        res.status(500).json({ error: "Error al obtener pagos" });
    }
});

// Precondiciones del control optimista: solo campos de estado conocidos, con valores simples
function condicionesEsperadas(e) {
    const c = {};
    if (!e || typeof e !== 'object') return c;
    if (['pendiente', 'aprobado', 'rechazado', 'pending', 'privado'].includes(e.status)) c.status = e.status;
    if (['online', 'revision', 'caido'].includes(e.linkStatus)) c.linkStatus = e.linkStatus;
    if (Number.isInteger(e.reportes) && e.reportes >= 0) c.reportes = e.reportes;
    return c;
}

// GET /admin/items/:id/analisis-ia — recomendación de Nexa para revisar (caché 6 h; ?forzar=1 rehace)
const revisionIA = require('../modulos/revisionIA');
app.get('/admin/items/:id/analisis-ia', verificarAdmin, [param('id').isMongoId()], async (req, res) => {
    try {
        if (!validationResult(req).isEmpty()) return res.status(400).json({ success: false, error: 'ID inválido' });
        const item = await Juego.findById(req.params.id).lean();
        if (!item) return res.status(404).json({ success: false, error: 'Publicación no encontrada' });
        const previo = item.analisisIA;
        if (previo && previo.version === revisionIA.VERSION_REVISION && previo.contenido === revisionIA.firmaContenido(item) && req.query.forzar !== '1' && Date.now() - new Date(previo.fecha) < 6 * 3600e3) return res.json({ success: true, analisis: previo, cache: true });
        const analisis = await revisionIA.analizar(item, { Juego, Usuario, errorLinkPublicacion, gameDetector, logger });
        // timestamps:false → no reinicia el plazo de revisión (JOB 4 usa updatedAt)
        await Juego.updateOne({ _id: item._id }, { $set: { analisisIA: analisis } }, { timestamps: false });
        logger.info(`[revisionIA] "${item.title}" → ${analisis.decision} (${analisis.puntos} pts, IA: ${analisis.ia?.fuente || 'no'})`);
        res.json({ success: true, analisis, cache: false });
    } catch (e) {
        logger.error(`[revisionIA] ${e.message}`);
        res.status(500).json({ success: false, error: 'No se pudo analizar la publicación' });
    }
});

app.put("/admin/items/:id", verificarAdmin, [
    param('id').isMongoId(), body('title').optional().trim().isLength({ max: 200 }),
    body('description').optional().trim().isLength({ max: 1000 }), body('link').optional().trim(),
    body('image').optional().trim(), body('images').optional().isArray({ max: 4 }),
    body('category').optional().trim(), body('status').optional().isIn(['pendiente', 'aprobado', 'rechazado', 'pending']),
    body('linkStatus').optional().isIn(['online', 'revision', 'caido']), body('reportes').optional().isInt({ min: 0 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ success: false, error: "Datos inválidos", details: errors.array() });
        const updates = {};
        ['title', 'description', 'link', 'image', 'images', 'category', 'status', 'linkStatus', 'reportes'].forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
        if (updates.status === 'rechazado') updates.motivoRechazo = String(req.body.motivo || '').trim().slice(0, 300);
        const antes = await Juego.findById(req.params.id).select('status usuario linkStatus reportes reportesDesglose').lean();
        if (!antes) return res.status(404).json({ success: false, error: "Item no encontrado" });
        if (updates.title !== undefined) updates.serie = series.serieDe(updates.title, antes.usuario);
        // El flujo guiado tiene un contrato estricto; las ediciones tradicionales sin metadatos conservan su API.
        const guiado = ['esperado', 'comprobaciones', 'resolverReportes'].some(k => Object.prototype.hasOwnProperty.call(req.body, k));
        if (guiado) {
            if (updates.status === 'aprobado' &&
                (!Array.isArray(req.body.comprobaciones) || req.body.comprobaciones.length !== 4 || req.body.comprobaciones.some(v => v !== true)))
                return res.status(422).json({ success: false, code: 'CONTRADICCION', error: 'Confirma las cuatro comprobaciones antes de aprobar.' });
            const e = req.body.esperado;
            const campos = condicionesEsperadas(e);
            if (!e || typeof e !== 'object' || Array.isArray(e) || !Object.keys(campos).length ||
                ((updates.status === 'aprobado' || req.body.resolverReportes === true) && (!campos.status || !campos.linkStatus)) ||
                Object.keys(e).some(k => !Object.prototype.hasOwnProperty.call(campos, k)))
                return res.status(422).json({ success: false, code: 'ESTADO_REQUERIDO', error: 'Recarga la tarea antes de decidir: falta su estado anterior válido.' });
            if (req.body.resolverReportes !== undefined && (req.body.resolverReportes !== true ||
                (updates.status !== 'rechazado' && updates.linkStatus !== 'caido') ||
                updates.status === 'aprobado' || updates.linkStatus === 'online' || updates.reportes !== undefined))
                return res.status(422).json({ success: false, code: 'RESOLUCION_INVALIDA', error: 'Solo se pueden cerrar reportes sin borrarlos al rechazar o marcar como caído.' });
        }
        const quien = req.admin?.usuario || req.admin?.email || 'admin';
        if (updates.status && updates.status !== antes.status) Object.assign(updates, { revisadoPor: quien, revisadoEn: new Date() });
        // Cerrar la tarea de reportes sin borrar los reportes (son la evidencia): vuelve si llega uno nuevo
        if (req.body.resolverReportes === true) updates.revisionReportes = { estado: 'resuelta', accion: updates.status === 'rechazado' ? 'rechazado' : (updates.linkStatus || antes.linkStatus),
            por: quien, en: new Date(), reportes: antes.reportes || 0, malware: antes.reportesDesglose?.malware || 0 };
        // Control optimista: lo que el panel vio debe seguir igual; si otro admin decidió antes, no se pisa
        const filtro = { _id: req.params.id, ...condicionesEsperadas(req.body.esperado) };
        if (updates.revisionReportes) (filtro.$and ||= []).push({ reportes: antes.reportes || 0 });
        if (updates.status === 'aprobado' || updates.linkStatus === 'online' || updates.reportes === 0 || updates.reportes === '0') Object.assign(filtro, sinMalwarePendiente());
        const item = await Juego.findOneAndUpdate(filtro, { $set: updates }, { returnDocument: 'after', runValidators: true });
        if (!item) {
            const actual = await Juego.findById(req.params.id).select('status linkStatus reportes reportesDesglose revisadoPor revisionReportes').lean();
            if (!actual) return res.status(404).json({ success: false, error: "Item no encontrado" });
            return res.status(409).json({ success: false, code: 'CONFLICTO', error: 'Otro administrador cambió esta publicación mientras la revisabas. Se actualizó la tarea.', item: actual });
        }
        // Avisar al autor cuando su publicación se rechaza (antes desaparecía sin explicación)
        if (updates.status === 'rechazado' && antes?.status !== 'rechazado') {
            const motivo = updates.motivoRechazo ? `: ${updates.motivoRechazo}` : '. Revisa las normas de publicación y vuelve a intentarlo.';
            Notificacion.create({ destinatario: item.usuario, tipo: 'sistema', emisor: 'Lurveta', itemId: item._id.toString(), itemTitle: 'Revisión',
                mensaje: `❌ Tu publicación “${String(item.title).replace(/[<>&"']/g, '')}” no fue aprobada${motivo.replace(/[<>&"']/g, '')}` }).catch(() => {});
        }
        if (['aprobado', 'rechazado'].includes(updates.status) || ['online', 'caido'].includes(updates.linkStatus))
            await cerrarNexa([item._id], updates.status === 'aprobado' ? 'aprobar' : updates.status === 'rechazado' ? 'rechazar' : 'otra', req);
        logger.info(`ADMIN: Item ${item._id} actualizado`);
        res.json({ success: true, item });
    } catch (error) {
        logger.error(`Error: ${error?.message}`);
        res.status(500).json({ success: false, error: "Error al actualizar item" });
    }
});

app.get("/admin/items", verificarAdmin, async (req, res) => {
    try {
        const page  = Math.max(1, parseInt(req.query.page)  || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 100));
        const skip  = (page - 1) * limit;
        const filtro = {};
        if (req.query.status)     filtro.status     = req.query.status;
        if (req.query.linkStatus) filtro.linkStatus = req.query.linkStatus;
        const [total, items] = await Promise.all([
            Juego.countDocuments(filtro),
            Juego.find(filtro).sort({ createdAt: -1 }).skip(skip).limit(limit).lean()
        ]);
        const now = Date.now();
        const itemsWithInfo = items.map(item => ({ ...item, diasDesdeCreacion: Math.floor((now - new Date(item.createdAt).getTime()) / (1000 * 60 * 60 * 24)), necesitaRevision: item.reportes >= 3 || item.linkStatus === 'revision' }));
        res.json({ success: true, total, page, limit, pages: Math.ceil(total / limit), count: items.length, items: itemsWithInfo });
    } catch (error) {
        logger.error(`Error: ${error?.message}`);
        res.status(500).json({ success: false, error: "Error al obtener items" });
    }
});

app.put("/admin/items/:id/reset-reports", verificarAdmin, [param('id').isMongoId()], async (req, res) => {
    try {
        const antes = await Juego.findById(req.params.id).select('reportes reportesDesglose revisionReportes').lean();
        if (!antes) return res.status(404).json({ success: false, error: "Item no encontrado" });
        // Que el enlace funcione no dice nada del malware: los reportes de malware nuevos exigen haberlo revisado
        const malware = antes.reportesDesglose?.malware || 0;
        if (malware > (antes.revisionReportes?.malware || 0) && req.body?.confirmaMalware !== true)
            return res.status(422).json({ success: false, code: 'MALWARE_SIN_REVISAR', error: `Tiene ${malware} reporte(s) de malware: revisa el archivo y confírmalo antes de dejarla online.` });
        const filtro = { _id: req.params.id, ...condicionesEsperadas(req.body?.esperado), $and: [{ reportes: antes.reportes || 0 }] };
        const item = await Juego.findOneAndUpdate(filtro, { $set: { reportes: 0, linkStatus: 'online',
            revisionReportes: { estado: 'resuelta', accion: 'online', por: req.admin?.usuario || 'admin', en: new Date(), reportes: 0, malware, previos: antes.reportes || 0 } } }, { returnDocument: 'after' });
        if (!item) return res.status(409).json({ success: false, code: 'CONFLICTO', error: 'Llegaron reportes nuevos u otro administrador ya la revisó. Se actualizó la tarea.' });
        await cerrarNexa([item._id], 'aprobar', req);
        logger.info(`ADMIN: Reportes reseteados para ${item.title}`);
        res.json({ success: true, item });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al resetear reportes" });
    }
});

app.put("/admin/items/:id/link-status", verificarAdmin, [param('id').isMongoId(), body('linkStatus').isIn(['online', 'revision', 'caido'])], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ success: false, error: "Estado inválido" });
        const item = await Juego.findOneAndUpdate({ _id: req.params.id, ...(req.body.linkStatus === 'online' ? sinMalwarePendiente() : {}) }, { $set: { linkStatus: req.body.linkStatus } }, { returnDocument: 'after' });
        if (!item) return (await Juego.exists({ _id: req.params.id })) ? res.status(422).json({ success: false, code: 'MALWARE_SIN_REVISAR', error: 'Revisa los reportes de malware antes de marcar online.' }) : res.status(404).json({ success: false, error: "Item no encontrado" });
        if (req.body.linkStatus !== 'revision') await cerrarNexa([item._id], 'otra', req);
        logger.info(`ADMIN: Link status → ${req.body.linkStatus} para ${item.title}`);
        res.json({ success: true, item });
    } catch (error) {
        res.status(500).json({ success: false, error: "Error al actualizar estado del link" });
    }
});

    return { revisionIA, vincularTarde(d) { ({ errorLinkPublicacion } = d); } };
};
