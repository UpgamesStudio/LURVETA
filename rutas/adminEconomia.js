/**
 * Panel admin → Economía: Lurs, ventas, Premium, Nexa y publicaciones destacadas.
 *
 *   GET  /admin/finanzas/economia                 resumen completo (finanzas o estadísticas)
 *   PUT  /admin/finanzas/usuarios/:id/upcoins     fija los Lurs comprados/regalo de una cuenta
 *   PUT  /admin/finanzas/usuarios/:id/premium     suma días de Premium (o lo quita con dias = 0)
 *   GET  /admin/finanzas/antifraude               abonos retenidos a la espera de revisión (F3)
 *   POST /admin/finanzas/antifraude/:id/aprobar   los deja madurar hasta su fecha
 *
 * Un sub-admin no puede usarlos sobre el dueño, otros admins ni su propia cuenta (adminPanel.objetivoProtegido).
 *
 * Las ventas se leen de live_transacciones (LiveTx). "Con dinero" = tarjeta o PayPal;
 * lo pagado con Lurs es consumo de la moneda, no un ingreso nuevo.
 */
'use strict';

const L = require('../modulos/live');
const Publicidad = require('../modulos/publicidad');
const REPARTO = require('../modulos/reparto');
const { PLANES, PAQUETES_IA, IMPULSO, BONO_PAQUETE } = require('./tienda');

const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const PAGO_UC = ['upcoins', 'monedas', 'saldo', 'pase'];

/** Clasifica una transacción: producto vendido y si se pagó con dinero real. */
function clasificar(tx) {
    const conUC = PAGO_UC.includes(tx.metodo) || (tx.tipo === 'acceso' && tx.monedas > 0);
    let producto;
    if (tx.tipo === 'mision') producto = 'mision';
    else if (tx.tipo === 'regalo') producto = ['superchat', 'apoyo'].includes(tx.regaloId) ? tx.regaloId : 'regalo';
    else if (tx.tipo === 'plan') producto = 'premium';
    else if (tx.tipo === 'acceso') producto = tx.metodo === 'pase' ? 'apertura_premium' : 'acceso';
    else if (/^ia/.test(tx.planId || '')) producto = 'nexus';
    else if (/^impulso/.test(tx.planId || '')) producto = 'destacar';
    else if (/^(cosmetico|pack):/.test(tx.planId || '')) producto = 'estilo';
    else if (/^prioridad:/.test(tx.planId || '')) producto = 'prioridad';
    else if (tx.planId === 'nombre') producto = 'nombre';
    else if (/^promolive:/.test(tx.planId || '')) producto = 'promolive';
    else if (tx.tipo === 'curso') producto = 'curso';   // Lurveta Academy
    else producto = 'paquete';
    return { producto, conDinero: !['regalo', 'mision'].includes(tx.tipo) && !conUC };
}

// Expresión de agregación equivalente a clasificar() (para sumar en MongoDB)
const EXPR_PRODUCTO = { $switch: { branches: [
    { case: { $eq: ['$tipo', 'mision'] }, then: 'mision' },
    { case: { $and: [{ $eq: ['$tipo', 'regalo'] }, { $in: ['$regaloId', ['superchat', 'apoyo']] }] }, then: '$regaloId' },
    { case: { $eq: ['$tipo', 'regalo'] }, then: 'regalo' },
    { case: { $eq: ['$tipo', 'plan'] }, then: 'premium' },
    { case: { $and: [{ $eq: ['$tipo', 'acceso'] }, { $eq: ['$metodo', 'pase'] }] }, then: 'apertura_premium' },
    { case: { $eq: ['$tipo', 'acceso'] }, then: 'acceso' },
    { case: { $regexMatch: { input: { $ifNull: ['$planId', ''] }, regex: /^ia/ } }, then: 'nexus' },
    { case: { $regexMatch: { input: { $ifNull: ['$planId', ''] }, regex: /^impulso/ } }, then: 'destacar' },
    { case: { $regexMatch: { input: { $ifNull: ['$planId', ''] }, regex: /^(cosmetico|pack):/ } }, then: 'estilo' },
    { case: { $regexMatch: { input: { $ifNull: ['$planId', ''] }, regex: /^prioridad:/ } }, then: 'prioridad' },
    { case: { $eq: ['$planId', 'nombre'] }, then: 'nombre' },
    { case: { $regexMatch: { input: { $ifNull: ['$planId', ''] }, regex: /^promolive:/ } }, then: 'promolive' },
    { case: { $eq: ['$tipo', 'curso'] }, then: 'curso' },
], default: 'paquete' } };
const EXPR_DINERO = { $and: [
    { $not: [{ $in: ['$tipo', ['regalo', 'mision']] }] },
    { $not: [{ $in: [{ $ifNull: ['$metodo', ''] }, PAGO_UC] }] },
    { $not: [{ $and: [{ $eq: ['$tipo', 'acceso'] }, { $gt: ['$monedas', 0] }] }] },
] };

function registrar(app, deps) {
    const { verificarAdmin, Usuario, Juego, LiveTx, Pago, Notificacion, logger, limpiarCache, olvidarPerfil } = deps;
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error) => res.status(code).json({ success: false, error });
    const hoyCol = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);   // día en hora de Colombia
    const avisar = (destinatario, itemTitle, mensaje) => Notificacion?.create?.({ destinatario, tipo: 'sistema', emisor: 'Lurveta', itemTitle, mensaje, leida: false, fecha: new Date() }).catch(() => {});

    // F3 antifraude: abonos retenidos a la espera de un admin (cuentas vinculadas, tope diario, pagador nuevo)
    app.get('/admin/finanzas/antifraude', verificarAdmin, async (req, res) => {
        try {
            const filas = await LiveTx.find({ estado: 'retenida', 'antifraude.revision': 'pendiente' }).sort({ fecha: 1 }).limit(200)
                .select('usuario destinatario tipo regaloId monedas creadorUsd retirableUsd pagoUc antifraude fecha').lean();
            ok(res, { pendientes: filas });
        } catch (e) { logger.error(`[admin] antifraude: ${e.message}`); err(res, 500, 'No se pudo cargar la revisión'); }
    });
    // Aprobar: el abono madura como cualquier otro (no antes de su fecha de maduración)
    app.post('/admin/finanzas/antifraude/:id/aprobar', verificarAdmin, async (req, res) => {
        try {
            if (!/^[a-f0-9]{24}$/.test(String(req.params.id))) return err(res, 400, 'ID inválido');
            const tx = await LiveTx.findOne({ _id: req.params.id, estado: 'retenida', 'antifraude.revision': 'pendiente' }).select('antifraude').lean();
            if (!tx) return err(res, 404, 'No hay nada pendiente con ese ID');
            const liberarEn = new Date(Math.max(Date.now(), new Date(tx.antifraude.maduraEn || 0).getTime()));
            const r = await LiveTx.updateOne({ _id: tx._id, estado: 'retenida', 'antifraude.revision': 'pendiente' },
                { $set: { liberarEn, 'antifraude.revision': 'aprobada', 'antifraude.revisadoPor': String(req.admin?.usuario || ''), 'antifraude.revisadoEn': new Date() } });
            if (!r.modifiedCount) return err(res, 409, 'Otro administrador ya lo revisó');
            ok(res, { liberarEn });
        } catch (e) { logger.error(`[admin] antifraude aprobar: ${e.message}`); err(res, 500, 'No se pudo aprobar'); }
    });

    app.get('/admin/finanzas/economia', verificarAdmin, async (req, res) => {
        try {
            const ahora = new Date();
            const dia = new Date(ahora - 864e5), mes = new Date(ahora - 30 * 864e5), semanaSig = new Date(+ahora + 7 * 864e5);
            const valido = { estado: { $ne: 'revertida' } };
            const ventasDesde = desde => LiveTx.aggregate([
                { $match: { ...valido, fecha: { $gte: desde } } },
                { $group: { _id: { producto: EXPR_PRODUCTO, dinero: EXPR_DINERO, metodo: '$metodo' }, n: { $sum: 1 }, usd: { $sum: '$usd' }, uc: { $sum: '$monedas' }, creador: { $sum: '$creadorUsd' } } },
            ]);
            const [circ, ventasTodo, ventas30, ventas24, revertidas, premium, porPlan, vencen, iaHoy, iaCred, destacadas, ultimas, pagos] = await Promise.all([
                Usuario.aggregate([{ $group: { _id: null, compradas: { $sum: '$monedas' }, ganadasUsd: { $sum: '$saldo' }, retenidoUsd: { $sum: '$saldoRetenido' } } }]),
                ventasDesde(new Date(0)), ventasDesde(mes), ventasDesde(dia),
                LiveTx.aggregate([{ $match: { estado: 'revertida' } }, { $group: { _id: null, n: { $sum: 1 }, usd: { $sum: '$usd' } } }]),
                Usuario.find({ planHasta: { $gt: ahora } }).select('usuario planId planHasta').sort({ planHasta: 1 }).limit(300).lean(),
                Usuario.aggregate([{ $match: { planHasta: { $gt: ahora } } }, { $group: { _id: '$planId', n: { $sum: 1 } } }]),
                Usuario.countDocuments({ planHasta: { $gt: ahora, $lte: semanaSig } }),
                Usuario.aggregate([{ $match: { 'iaUso.dia': hoyCol() } }, { $group: { _id: null, usuarios: { $sum: 1 }, mensajes: { $sum: { $add: [{ $ifNull: ['$iaUso.usados', 0] }, { $ifNull: ['$iaUso.premium', 0] }] } } } }]),
                Usuario.aggregate([{ $match: { iaCreditos: { $gt: 0 } } }, { $group: { _id: null, usuarios: { $sum: 1 }, creditos: { $sum: '$iaCreditos' } } }]),
                Juego.find({ destacadoHasta: { $gt: ahora } }).select('title usuario destacadoHasta').sort({ destacadoHasta: 1 }).limit(100).lean(),
                LiveTx.find({ tipo: { $ne: 'regalo' } }).sort({ fecha: -1 }).limit(60).select('tipo usuario destinatario monedas usd metodo planId juegoId estado fecha bonoMonedas').lean(),
                Pago ? Pago.aggregate([{ $group: { _id: '$estado', n: { $sum: 1 }, usd: { $sum: '$monto' } } }]) : [],
            ]);

            // Resumen de un periodo: ingresos con dinero por producto y consumo de Lurs
            const resumir = filas => {
                const r = { ingresosUsd: 0, ventas: 0, porProducto: {}, porMetodo: {}, ucGastados: 0, ucRegalados: 0, ucMisiones: 0, paraCreadoresUsd: 0 };
                for (const f of filas) {
                    const { producto, dinero, metodo } = f._id;
                    if (dinero) {
                        r.ingresosUsd += f.usd; r.ventas += f.n;
                        const p = (r.porProducto[producto] ||= { n: 0, usd: 0 }); p.n += f.n; p.usd += f.usd;
                        const m = { tarjeta_mp: 'Tarjeta (Mercado Pago)', paypal: 'PayPal', tarjeta_paypal: 'Tarjeta (PayPal)' }[metodo] || 'PayPal';
                        const pm = (r.porMetodo[m] ||= { n: 0, usd: 0 }); pm.n += f.n; pm.usd += f.usd;
                    } else if (producto === 'regalo') r.ucRegalados += f.uc;
                    else if (producto === 'mision') r.ucMisiones += f.uc;   // Lurs de regalo entregados, no un gasto
                    else if (producto !== 'apertura_premium') {
                        r.ucGastados += f.uc;
                        const p = (r.porProducto['uc_' + producto] ||= { n: 0, uc: 0 }); p.n += f.n; p.uc += f.uc;
                    }
                    r.paraCreadoresUsd += f.creador || 0;
                }
                r.ingresosUsd = r2(r.ingresosUsd); r.paraCreadoresUsd = r2(r.paraCreadoresUsd);
                for (const v of Object.values(r.porProducto)) if (v.usd != null) v.usd = r2(v.usd);
                for (const v of Object.values(r.porMetodo)) v.usd = r2(v.usd);
                return r;
            };
            const c = circ[0] || {};
            const ucUsd = L.MONEDA_USD;
            const pagosPor = Object.fromEntries((pagos || []).map(p => [p._id, { n: p.n, usd: r2(p.usd) }]));

            ok(res, {
                ucUsd,
                circulacion: {
                    compradas: Math.floor(c.compradas || 0),
                    ganadas: Math.floor((c.ganadasUsd || 0) / ucUsd),
                    ganadasUsd: r2(c.ganadasUsd), retenidasUsd: Math.round((c.retenidoUsd || 0) * 10000) / 10000,
                    // Lo comprado no se retira: solo lo ganado es deuda real en dinero con los creadores
                    deudaRetirableUsd: r2((c.ganadasUsd || 0) + (c.retenidoUsd || 0)),
                },
                periodos: { hoy: resumir(ventas24), mes: resumir(ventas30), total: resumir(ventasTodo) },
                revertidas: { n: revertidas[0]?.n || 0, usd: r2(revertidas[0]?.usd) },
                premium: {
                    activos: premium.length, vencen7dias: vencen,
                    porPlan: Object.fromEntries(porPlan.map(p => [p._id || 'otro', p.n])),
                    lista: premium.map(u => ({ usuario: u.usuario, planId: u.planId, hasta: u.planHasta })),
                },
                nexus: {
                    gratisDia: Math.max(0, parseInt(process.env.IA_GRATIS_DIA, 10) || 10), premium: require('../modulos/derechos').nexaPremiumPublico(),
                    usuariosHoy: iaHoy[0]?.usuarios || 0, mensajesHoy: iaHoy[0]?.mensajes || 0,
                    creditosCirculando: iaCred[0]?.creditos || 0, usuariosConCreditos: iaCred[0]?.usuarios || 0,
                },
                destacadas: destacadas.map(j => ({ id: j._id, titulo: j.title, usuario: j.usuario, hasta: j.destacadoHasta })),
                ultimas: ultimas.map(t => ({ ...clasificar(t), usuario: t.usuario, destinatario: t.destinatario, uc: t.monedas, usd: r2(t.usd), metodo: t.metodo, planId: t.planId, estado: t.estado, fecha: t.fecha, bono: t.bonoMonedas || 0 })),
                retiros: pagosPor,
                catalogo: {
                    paquetes: L.PAQUETES, premium: PLANES, nexus: PAQUETES_IA, destacar: IMPULSO, bonoPremium: BONO_PAQUETE,
                    regalos: L.REGALOS, accesoDirecto: { usd: 1, uc: Math.round(1 / ucUsd) },
                    cpmUsd: 0,   // sin publicidad
                },
                reparto: REPARTO.publico(),
            });
        } catch (e) {
            logger.error(`[admin] economía: ${e.message}`);
            err(res, 500, 'No se pudo cargar la economía');
        }
    });

    // Publicidad pendiente: días sin conciliar y registro del informe del proveedor (modulos/publicidad.js)
    app.get('/admin/finanzas/publicidad', verificarAdmin, async (req, res) => {
        try { ok(res, await Publicidad.resumen()); } catch (e) { logger.error(`[admin] publicidad: ${e.message}`); err(res, 500, 'No se pudo cargar la publicidad pendiente'); }
    });
    app.post('/admin/finanzas/publicidad/conciliar', verificarAdmin, async (req, res) => {
        const b = req.body || {};
        try {
            const r = await Publicidad.conciliar(Usuario, { dia: String(b.dia || ''), impresiones: Number(b.impresiones), ingresoUsd: b.ingresoUsd === '' || b.ingresoUsd == null ? null : Number(b.ingresoUsd), fuente: b.fuente, admin: req.admin?.usuario });
            logger.info(`ADMIN @${req.admin?.usuario || '?'}: publicidad del ${r.dia} conciliada · ${r.impresiones} impresiones / ${r.visualizaciones} visualizaciones · US$${r.liberadoUsd} liberados, US$${r.anuladoUsd} anulados`);
            require('../modulos/shield/auditoria').evento('publicidad conciliada', req.admin?.usuario || '?', req.ip, `${r.dia} · factor ${r.factor} · US$${r.liberadoUsd} liberados`);
            ok(res, r);
        } catch (e) { err(res, 400, e.message); }
    });
    setTimeout(() => Publicidad.reanudar(Usuario, logger).catch(e => logger.error(`[publicidad] reanudar: ${e.message}`)), 8000).unref();   // liberaciones que un reinicio dejó a medias

    // Lurs comprados/regalo (no retirables). Lo ganado se ajusta con "Ajustar saldo".
    app.put('/admin/finanzas/usuarios/:id/upcoins', verificarAdmin, async (req, res) => {
        const uc = Number(req.body?.upcoins), motivo = String(req.body?.motivo || '').trim().slice(0, 200);
        if (!/^[a-f\d]{24}$/i.test(req.params.id)) return err(res, 400, 'ID no válido');
        if (!Number.isInteger(uc) || uc < 0 || uc > 10_000_000) return err(res, 400, 'Cantidad de Lurs no válida');
        if (!motivo) return err(res, 400, 'Escribe el motivo del ajuste');
        try {
            // Lo que el panel suma es cortesía (promo): se gasta en Lurveta, pero nunca llega como dinero a un creador
            const antes = await Usuario.findByIdAndUpdate(req.params.id, [{ $set: { monedas: uc,
                ucPromo: { $min: [uc, { $add: [{ $ifNull: ['$ucPromo', 0] }, { $max: [0, { $subtract: [uc, { $ifNull: ['$monedas', 0] }] }] }] }] } } }],
                { returnDocument: 'before', updatePipeline: true }).select('usuario monedas').lean();
            if (!antes) return err(res, 404, 'Usuario no encontrado');
            const dif = uc - (antes.monedas || 0);
            logger.info(`ADMIN @${String(req.admin?.usuario || '?').replace(/[\r\n\u2028\u2029]/g, '')}: Lurs de @${String(antes.usuario).replace(/[\r\n\u2028\u2029]/g, '')} ${Math.trunc(Number(antes.monedas) || 0)} → ${Math.trunc(uc)} (${motivo.replace(/[\r\n\u2028\u2029]/g, ' ')})`);   // texto del panel en una sola línea del registro
            require('../modulos/shield/auditoria').registrar({ admin: req.admin?.usuario || '', rol: req.admin?.rol || '', accion: 'Lurs ajustados', objetivo: '@' + antes.usuario,
                detalle: `${Math.trunc(Number(antes.monedas) || 0)} → ${Math.trunc(uc)} Lurs · ${motivo}`, ip: req.ip || '' });
            if (dif > 0) avisar(antes.usuario, 'Lurs', `🪙 Lurveta te acreditó ${dif.toLocaleString('es-CO')} Lurs. Motivo: ${motivo}`);
            ok(res, { usuario: antes.usuario, monedas: uc });
        } catch (e) { logger.error(`[admin] upcoins: ${e.message}`); err(res, 500, 'No se pudo ajustar'); }
    });

    // Premium de cortesía o corrección: suma días desde el vencimiento actual; dias = 0 lo quita.
    app.put('/admin/finanzas/usuarios/:id/premium', verificarAdmin, async (req, res) => {
        const dias = Number(req.body?.dias), motivo = String(req.body?.motivo || '').trim().slice(0, 200);
        if (!/^[a-f\d]{24}$/i.test(req.params.id)) return err(res, 400, 'ID no válido');
        if (!Number.isInteger(dias) || dias < 0 || dias > 3650) return err(res, 400, 'Días no válidos (0 a 3650)');
        if (!motivo) return err(res, 400, 'Escribe el motivo');
        try {
            const set = dias === 0
                ? { planHasta: null, planId: '', academyHasta: null, avanzadoHasta: null }   // quitar Premium quita también Avanzado (20 GB)
                : { planId: { $cond: [{ $gt: [{ $ifNull: ['$planHasta', new Date(0)] }, '$$NOW'] }, '$planId', 'cortesia'] },
                    planHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$planHasta', '$$NOW'] }] }, dias * 864e5] }, planAvisadoHasta: null,
                    // Premium de cortesía incluye Academy (decisión del dueño, F3): sus días se suman a lo que ya tuviera
                    academyHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$academyHasta', '$$NOW'] }] }, dias * 864e5] } };
            const u = await Usuario.findByIdAndUpdate(req.params.id, [{ $set: set }], { updatePipeline: true, returnDocument: 'after' }).select('usuario planId planHasta academyHasta').lean();
            if (!u) return err(res, 404, 'Usuario no encontrado');
            olvidarPerfil?.(u.usuario);
            await Juego.updateMany({ usuario: u.usuario }, { $set: { impulsoHasta: u.planHasta || null } }).catch(() => {});
            limpiarCache?.();
            logger.info(`ADMIN @${req.admin?.usuario || '?'}: Premium de @${u.usuario} ${dias ? `+${dias} días → ${u.planHasta?.toISOString?.().slice(0, 10)}` : 'retirado'} (${motivo})`);
            if (dias) avisar(u.usuario, 'Premium', `⭐ Lurveta te regaló ${dias} día(s) de Premium. Activo hasta el ${new Date(u.planHasta).toLocaleDateString('es-CO')}.`);
            ok(res, { usuario: u.usuario, planId: u.planId, planHasta: u.planHasta });
        } catch (e) { logger.error(`[admin] premium: ${e.message}`); err(res, 500, 'No se pudo cambiar Premium'); }
    });
}

module.exports = { registrar, clasificar, EXPR_PRODUCTO, EXPR_DINERO };
