/**
 * Economía: descargas directas, saldo, referidos y retiros
 *
 * Descarga directa (GET /descargas/:id; el campo descargasEfectivas cuenta aperturas, no dinero), vistas, referidos, saldo, solicitud de retiro y estadísticas del creador.
 * Extraído de index.js: recibe sus dependencias explícitas (ver la llamada en index.js).
 */
module.exports = function economia({ APP_URL, Archivos, DescargaIP, EMAIL_NORMALIZE_OPTS, Juego, Limites, MAX_DOWNLOADS_PER_IP_PER_DAY, MIN_WITHDRAWAL, Moderacion, Pago, Referidos, StatsItems, Usuario, app, body, calcularScoreRecomendacion, crearNotif, gamification, logger, mongoose, recommendations, usuarioOpcional, validationResult, verificarAdmin, verificarToken }) {
// Creadas en index.js después de registrar este módulo: llegan con vincularTarde()
let cobros, live;
const { claveIp } = require('../modulos/ticketPuente');
const ContadorIP = require('../modulos/descargaIP');
const Descargas = require('../modulos/descargas');
const Publicidad = require('../modulos/publicidad');
const Antifraude = require('../modulos/antifraude');   // solo consulta de lo pendiente histórico: ya no se abona publicidad

// Apertura de descarga = MÉTRICA (nunca dinero). Se cuenta como mucho MAX_DOWNLOADS_PER_IP_PER_DAY veces por
// visitante, publicación y día: recargar o reintentar no infla el contador.
async function contarApertura(req, juego) {
    const id = String(juego._id);
    if (!(await ContadorIP.contar(DescargaIP, id, claveIp(req.ip), MAX_DOWNLOADS_PER_IP_PER_DAY))) return false;
    // El total sale del propio $inc: con la suma local, dos aperturas simultáneas repetían o saltaban un hito
    const tras = await Juego.findByIdAndUpdate(id, { $inc: { descargasEfectivas: 1 } }, { returnDocument: 'after' }).select('descargasEfectivas').lean();
    const total = tras?.descargasEfectivas || 0;
    await Usuario.updateOne({ usuario: juego.usuario }, { $inc: { descargasTotales: 1 } });
    StatsItems.sumar(id, juego.usuario, { d: 1, g: 0 });
    calcularScoreRecomendacion(id).catch(() => {});
    gamification.onDescarga(juego.usuario).catch(() => {});
    recommendations.invalidateItemCache(id);
    if ([10, 50, 100, 500, 1000, 5000].includes(total)) {
        crearNotif({ destinatario: juego.usuario, tipo: 'logro', emisor: 'Lurveta', itemId: id, itemTitle: juego.title, itemImage: juego.image || '', mensaje: `🎉 ¡"${juego.title}" alcanzó ${total} descargas!` });
    }
    if (total === 100 || total === 1000) gamification.onItemViral(juego.usuario, total).catch(() => {});
    return true;
}

/** Destino de la descarga de una publicación aprobada → { url, dominio, contada, alojado? } | null. Los videos no se descargan (su enlace ES el video). */
async function abrirDescarga(req, juegoId) {
    if (typeof juegoId !== 'string' || !/^[a-f0-9]{24}$/i.test(juegoId)) return null;   // nunca un objeto del cuerpo en la consulta
    const juego = await Juego.findById(juegoId).select('link status title image usuario category extraData.nexusProject').lean();
    if (!juego || juego.status !== 'aprobado' || juego.category === 'Video') return null;
    // Solo alojamiento: la descarga sale del archivo alojado en Lurveta (R2, analizado por el antivirus), con URL firmada
    // de minutos emitida en cada petición. Un enlace externo ya no se entrega nunca. La única otra salida son los
    // proyectos que Nexa publica, que también viven en Lurveta (/u/…).
    const alojado = Archivos ? await Archivos.descargaDe(juego).catch(e => { logger.warn(`[descargas] almacenamiento: ${e.code || e.name}`); return null; }) : null;
    const d = alojado ? { url: alojado.url, dominio: 'Lurveta', alojado: true } : (juego.extraData?.nexusProject ? Descargas.destino(juego.link) : null);
    // Si la métrica falla, la descarga gratuita autorizada no se bloquea
    if (d) d.contada = await contarApertura(req, juego).catch(e => { logger.warn(`[descargas] métrica: ${e.message}`); return false; });
    return d;
}

// Flujo único de «Descargar»: catálogo, ficha, favoritos, perfiles, blogs y enlaces antiguos del puente llegan aquí.
// Sin espera, sin anuncios y sin abonos. Los archivos alojados (R2) salen por aquí mismo con su URL firmada.
app.get('/descargas/:id', async (req, res) => {
    const id = String(req.params.id || '');
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' });
    try {
        const d = mongoose.isValidObjectId(id) ? await abrirDescarga(req, id) : null;
        if (!d) return res.status(404).type('html').send(Descargas.paginaNoDisponible(APP_URL, id));
        res.redirect(302, d.url);
    } catch (error) {
        logger.error(`Error en descargas: ${error.message}`);
        res.status(503).type('html').send(Descargas.paginaNoDisponible(APP_URL, id));
    }
});

// Compatibilidad N-1: la página puente que quedó en la caché de algunos navegadores aún llama a estas dos rutas.
// Ya no hay ticket, espera, acortador ni abono; se retiran cuando el uso de /economia/validar-descarga llegue a cero.
app.post('/economia/ticket', (req, res) => res.json({ success: true, ticket: '', esperaMs: 0 }));
app.post('/economia/validar-descarga', [body('juegoId').isMongoId()], async (req, res) => {
    try {
        if (!validationResult(req).isEmpty()) return res.status(400).json({ success: false, error: 'ID de juego inválido' });
        const d = await abrirDescarga(req, req.body.juegoId);
        if (!d) return res.status(404).json({ success: false, error: 'Publicación no disponible' });
        res.set('Cache-Control', 'no-store');   // puede llevar una URL firmada
        res.json({ success: true, link: d.url, acortador: false, descargaContada: d.contada, mensaje: 'Descarga válida' });
    } catch (error) {
        logger.error(`Error en validar-descarga: ${error.message}`);
        res.status(500).json({ success: false, error: 'Error al validar descarga' });
    }
});

// Moderación automática: lo que Nexa y las reglas quitaron (panel admin)
app.get('/admin/moderacion', verificarAdmin, async (req, res) => {
    try {
        const filtro = {};
        if (['comentario', 'chat', 'publicacion', 'live'].includes(req.query.tipo)) filtro.tipo = req.query.tipo;
        const [lista, resumen7, pendientes, top] = await Promise.all([
            Moderacion.recientes(parseInt(req.query.limit, 10) || 150, filtro), Moderacion.resumen(7), Moderacion.pendientes(50),
            Usuario.find({ strikesModeracion: { $gt: 0 } }).sort({ strikesModeracion: -1 }).limit(15).select('usuario strikesModeracion ultimoStrike listaNegraAdmin suspendido').lean(),
        ]);
        res.json({ success: true, lista, resumen: resumen7, reincidentes: top, pendientes, ia: llmEstadoModeracion() });
    } catch (e) { logger.error(`admin/moderacion: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo cargar' }); }
});
const llmEstadoModeracion = () => { const l = require('../modulos/nexus/llm'), e = l.estado(); return { disponible: l.disponible(), modelosVision: e.modelosVision, fallosPorTipo: e.porTipo, ultimoError: e.ultimoError }; };

// Invita y gana: enlace, recompensas y quiénes se unieron
app.get('/referidos/mio', verificarToken, async (req, res) => {
    try { res.json({ success: true, ...(await Referidos.resumen(Usuario, req.usuario)) }); }
    catch (e) { logger.error(`referidos/mio: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo cargar' }); }
});

// Vista de una publicación (1 por persona y día) → estadísticas del creador
app.post('/items/:id/vista', async (req, res) => {
    try {
        const j = await Juego.findById(req.params.id).select('usuario status').lean();
        if (!j || j.status !== 'aprobado') return res.json({ success: true, contada: false });
        const yo = usuarioOpcional(req), quien = yo ? 'u:' + yo : 'ip:' + (req.ip || '');
        if (quien === 'u:' + j.usuario) return res.json({ success: true, contada: false });   // el autor no se cuenta a sí mismo
        res.json({ success: true, contada: await StatsItems.vista(String(j._id), j.usuario, quien) });
    } catch (e) { res.json({ success: true, contada: false }); }
});

// Rendimiento real de MIS publicaciones: vistas, descargas, apoyos y ganancias (últimos N días)
app.get('/economia/mis-estadisticas', verificarToken, async (req, res) => {
    try {
        const dias = [7, 30, 90].includes(parseInt(req.query.dias, 10)) ? parseInt(req.query.dias, 10) : 30;
        const [st, items] = await Promise.all([
            StatsItems.delAutor(req.usuario, dias),
            Juego.find({ usuario: req.usuario }).select('title category image status descargasEfectivas likesCount createdAt').sort({ descargasEfectivas: -1 }).limit(300).lean(),
        ]);
        const vacio = { v: 0, d: 0, a: 0, auc: 0, g: 0, serie: {} };
        const lista = items.map(j => {
            const x = st.items[String(j._id)] || vacio;
            return { id: String(j._id), title: j.title || '', category: j.category || '', image: j.image || '', status: j.status, totalDescargas: j.descargasEfectivas || 0, likes: j.likesCount || 0,
                vistas: x.v, descargas: x.d, apoyos: x.a, apoyosUC: x.auc, gananciaUsd: Math.round(x.g * 10000) / 10000, serie: st.dias.map(d => x.serie[d] || 0) };
        });
        const tot = lista.reduce((t, x) => ({ vistas: t.vistas + x.vistas, descargas: t.descargas + x.descargas, apoyos: t.apoyos + x.apoyos, gananciaUsd: t.gananciaUsd + x.gananciaUsd }), { vistas: 0, descargas: 0, apoyos: 0, gananciaUsd: 0 });
        tot.gananciaUsd = Math.round(tot.gananciaUsd * 10000) / 10000;
        tot.conversion = tot.vistas ? Math.round(tot.descargas / tot.vistas * 1000) / 10 : null;
        res.json({ success: true, dias, desde: st.desde, totales: tot, serie: st.serie, publicaciones: lista });
    } catch (e) {
        logger.error(`mis-estadisticas: ${e.message}`);
        res.status(500).json({ success: false, error: 'No se pudieron cargar tus estadísticas' });
    }
});

// La intención y el bloqueo se escriben juntos en el usuario. Crear por ID fijo es idempotente;
// si el proceso cae antes de crear el documento, el recuperador termina exactamente esa solicitud.
async function materializarRetiro(usuario, solicitud) {
    const { id, creadoEn, monto, metodo, resumen, datosCobro, paypalEmail } = solicitud;
    try {
        await Pago.updateOne({ _id: id }, { $setOnInsert: { usuario, monto, metodo, resumen, datosCobro, paypalEmail, estado: 'pendiente', fecha: creadoEn, historial: [{ fecha: creadoEn, accion: 'solicitado', por: usuario, detalle: resumen }] } }, { upsert: true });
    } catch (e) {
        if (e.code !== 11000 || !(await Pago.exists({ _id: id, usuario }))) throw e;
    }
    const pago = await Pago.findOne({ _id: id, usuario });
    if (!pago) throw new Error('No se pudo recuperar la solicitud de retiro');
    await Usuario.updateOne({ usuario, 'solicitudPagoCreacion.id': id }, { $unset: { solicitudPagoCreacion: 1 } });
    return pago;
}
async function recuperarSolicitudes() {
    try {
        const pendientes = await Usuario.find({ 'solicitudPagoCreacion.creadoEn': { $lte: new Date(Date.now() - 5 * 60e3) } }).select('usuario solicitudPagoCreacion').limit(100).lean();
        for (const u of pendientes) {
            try { await materializarRetiro(u.usuario, u.solicitudPagoCreacion); }
            catch (e) { logger.error('[retiros] recuperar solicitud @' + u.usuario + ': ' + e.message); }
        }
    } catch (e) { logger.error('[retiros] recuperar solicitudes: ' + e.message); }
}
setTimeout(recuperarSolicitudes, 60e3).unref();
setInterval(recuperarSolicitudes, 5 * 60e3).unref();

app.post('/economia/solicitar-pago', verificarToken, async (req, res) => {
    try {
        const usuario = await Usuario.findOne({ usuario: req.usuario });
        if (!usuario) return res.status(404).json({ success: false, error: "Usuario no encontrado" });
        if (!usuario.isVerificado || usuario.verificadoNivel < 1) return res.status(403).json({ success: false, error: "Debes ser verificado (nivel 1+) para solicitar pagos" });
        if (!usuario.emailVerificado) return res.status(403).json({ success: false, error: "Verifica tu email antes de retirar dinero (revisa tu correo o pide uno nuevo desde el aviso de la biblioteca)", code: 'EMAIL_NO_VERIFICADO' });
        if (usuario.saldo < MIN_WITHDRAWAL) return res.status(400).json({ success: false, error: `Necesitas al menos ${Math.round(MIN_WITHDRAWAL / 0.02)} Lurs ganados (US$${MIN_WITHDRAWAL}) para retirar. Tienes ${Math.floor(usuario.saldo / 0.02)} Lurs retirables.` });
        const metodo = cobros.metodoDe(usuario);
        if (!metodo) return res.status(400).json({ success: false, error: "Configura primero dónde quieres recibir tu dinero (PayPal o Mercado Pago)" });
        const espera = cobros.esperaHasta(usuario);
        if (espera) return res.status(403).json({ success: false, error: `Cambiaste tu método de cobro hace poco. Por seguridad podrás retirar desde el ${espera.toLocaleString('es-CO')}.` });
        if (usuario.solicitudPagoPendiente) return res.status(400).json({ success: false, error: "Ya tienes una solicitud de pago pendiente" });
        // F3 antifraude: un abono ya liberado que se revirtió (contracargo) deja una incidencia; hasta resolverla no se retira
        if (Antifraude.activo() && await Antifraude.tieneIncidencia(usuario.usuario, mongoose.model('LiveTx')))
            return res.status(403).json({ success: false, code: 'INCIDENCIA_ABIERTA', error: 'Un pago que recibiste fue revertido por el banco del comprador. El equipo lo está revisando; podrás retirar cuando se resuelva.' });

        const juegoElegible = await Juego.findOne({ usuario: usuario.usuario, category: { $ne: 'Video' }, descargasEfectivas: { $gt: 0 } }).select('_id').lean();
        if (!juegoElegible && !(await live.tieneIngresosLive(usuario.usuario))) return res.status(403).json({ success: false, error: "Aún no tienes ingresos por visualizaciones de publicidad ni por regalos en tus lives" });

        // Reclamo atómico de la marca, y el monto se lee EN la misma operación: un doble clic creaba dos
        // solicitudes, y gastar Lurs ganados entre la lectura y la marca dejaba un monto mayor que el saldo.
        // Con la marca puesta, upcoins.cobrar ya no toca lo ganado, así que el monto queda fijo y cubierto.
        const intencion = { id: new mongoose.Types.ObjectId().toString(), creadoEn: new Date(), metodo: metodo.tipo, resumen: metodo.resumen, datosCobro: metodo.cifrado, paypalEmail: metodo.tipo === 'paypal' ? (usuario.paypalEmail || '') : '' };
        const marcado = await Usuario.findOneAndUpdate({ _id: usuario._id, solicitudPagoPendiente: { $ne: true }, saldo: { $gte: MIN_WITHDRAWAL }, isVerificado: true, verificadoNivel: { $gte: 1 }, emailVerificado: true, suspendido: { $ne: true }, listaNegraAdmin: { $ne: true }, 'cobro.actualizado': usuario.cobro?.actualizado || null, paypalEmail: usuario.paypalEmail || { $in: ['', null] }, $or: [{ 'cobro.esperaHasta': null }, { 'cobro.esperaHasta': { $lte: new Date() } }] },
            [{ $set: { solicitudPagoPendiente: true, solicitudPagoCreacion: { ...Object.fromEntries(Object.entries(intencion).map(([k, v]) => [k, { $literal: v }])), monto: '$saldo' } } }], { updatePipeline: true, returnDocument: 'after' }).select('usuario saldo cobro paypalEmail solicitudPagoCreacion').lean();
        if (!marcado) {
            const ahora = await Usuario.findById(usuario._id).select('saldo solicitudPagoPendiente').lean();
            return res.status(400).json({ success: false, error: ahora?.solicitudPagoPendiente ? "Ya tienes una solicitud de pago pendiente" : `Necesitas al menos ${Math.round(MIN_WITHDRAWAL / 0.02)} Lurs ganados (US$${MIN_WITHDRAWAL}) para retirar.` });
        }
        const monto = marcado.saldo;
        const metodoFinal = metodo;
        let nuevoPago;
        try { nuevoPago = await materializarRetiro(usuario.usuario, marcado.solicitudPagoCreacion); }
        catch (e) {
            logger.error('[retiros] solicitud reservada, pendiente de recuperación: ' + e.message);
            return res.status(503).json({ success: false, code: 'SOLICITUD_EN_RECUPERACION', error: 'Tu solicitud está reservada. El servidor terminará de registrarla; no necesitas volver a solicitarla.' });
        }
        logger.info(`Solicitud de pago creada - @${usuario.usuario}, Monto: $${monto.toFixed(2)}`);
        // F3 antifraude: el retiro se crea igual; si hay señales, el admin las ve y debe confirmarlas al pagar
        try {
            const af = await Antifraude.evaluarRetiro(usuario.usuario, { Usuario, LiveTx: mongoose.model('LiveTx') });
            if (af && nuevoPago?._id) await Pago.updateOne({ _id: nuevoPago._id }, { $set: { antifraude: af } });
        } catch (e) { logger.error(`[antifraude] retiro @${usuario.usuario}: ${e.message}`); }
        require('../modulos/shield/auditoria').evento('retiro solicitado', usuario.usuario, req.ip, `US$${monto.toFixed(2)} · ${metodoFinal.tipo}`);
        res.json({ success: true, mensaje: `Solicitud enviada. Recibirás el dinero en ${metodoFinal.resumen} cuando el administrador la procese (24-72 h hábiles).`, solicitud: { monto, metodo: metodoFinal.tipo, resumen: metodoFinal.resumen, fecha: nuevoPago.fecha } });
    } catch (error) {
        logger.error(`Error en solicitar-pago: ${error.message}`);
        res.status(500).json({ success: false, error: "Error al procesar solicitud de pago" });
    }
});

app.get('/economia/mi-saldo', verificarToken, async (req, res) => {
    try {
        const usuario = await Usuario.findOne({ usuario: req.usuario })
            .select('saldo saldoRetenido monedas descargasTotales paypalEmail cobro isVerificado solicitudPagoPendiente verificadoNivel emailVerificado');
        if (!usuario) return res.status(404).json({ success: false, error: "Usuario no encontrado" });

        const [juegosElegibles, ingresosLive] = await Promise.all([
            Juego.countDocuments({ usuario: req.usuario, category: { $ne: 'Video' }, descargasEfectivas: { $gt: 0 } }),
            live.tieneIngresosLive(req.usuario),
        ]);
        const puedeRetirar = usuario.saldo >= MIN_WITHDRAWAL && usuario.isVerificado && usuario.verificadoNivel >= 1 && !!cobros.metodoDe(usuario) && !cobros.esperaHasta(usuario) && (juegosElegibles > 0 || ingresosLive) && !usuario.solicitudPagoPendiente && !!usuario.emailVerificado;

        // Retención: de dónde viene y cuándo se libera lo próximo (antes solo salía "en retención" sin explicar)
        const ret = (usuario.saldoRetenido || 0) > 0 ? await mongoose.connection.collection('live_transacciones').find({ destinatario: req.usuario, estado: 'retenida' })
            .project({ liberarEn: 1, creadorUsd: 1, retirableUsd: 1, regaloId: 1, tipo: 1 }).sort({ liberarEn: 1 }).limit(300).toArray().catch(() => []) : [];
        const UCm = require('../modulos/upcoins');   // lo retenido es solo la parte retirable (H23)
        const origen = {}; for (const t of ret) { const k = t.tipo === 'acceso' ? 'acceso' : t.regaloId === 'apoyo' ? 'apoyo' : t.regaloId === 'superchat' ? 'superchat' : 'regalo'; origen[k] = Math.round(((origen[k] || 0) + UCm.retirableDe(t) / 0.02) * 100) / 100; }
        // Mongo ordena primero los liberarEn null (en revisión antifraude): la próxima es la primera con fecha
        const prox = ret.find(t => t.liberarEn), uc = t => UCm.retirableDe(t) / 0.02, r2 = n => Math.round(n * 100) / 100;
        const retencion = { dias: require('../modulos/live').RETENCION_DIAS, proxima: prox?.liberarEn || null, proximaUC: prox ? r2(uc(prox)) : 0, origen, soloPublicidad: UCm.soloPublicidad(),
            maduracionDias: Antifraude.activo() ? Antifraude.conf().maduracionDias : 0, enRevisionUC: r2(ret.filter(t => !t.liberarEn).reduce((a, t) => a + uc(t), 0)) };
        res.json({ success: true, retencion, publicidadPendienteUsd: await Publicidad.pendienteDe(req.usuario), saldo: usuario.saldo, saldoRetenido: usuario.saldoRetenido || 0, monedas: usuario.monedas || 0, emailVerificado: !!usuario.emailVerificado, descargasTotales: usuario.descargasTotales, paypalEmail: usuario.paypalEmail || '', metodoCobro: (m => m ? { tipo: m.tipo, resumen: m.resumen } : null)(cobros.metodoDe(usuario)), upcoins: require('../modulos/upcoins').saldoUC(usuario), minRetiroUC: Math.round(MIN_WITHDRAWAL / require('../modulos/live').MONEDA_USD), esperaCobroHasta: cobros.esperaHasta(usuario), isVerificado: usuario.isVerificado, verificadoNivel: usuario.verificadoNivel, solicitudPagoPendiente: usuario.solicitudPagoPendiente, juegosElegibles, ingresosLive: !!ingresosLive, puedeRetirar, minRetiro: MIN_WITHDRAWAL, requisitos: { saldoMinimo: MIN_WITHDRAWAL, verificacionNecesaria: 1 } });
    } catch (error) {
        logger.error(`Error en mi-saldo: ${error.message}`);
        res.status(500).json({ success: false, error: "Error al obtener saldo" });
    }
});

// Shield D-01: PUT /economia/actualizar-paypal se retiró. Cambiaba el destino de los retiros solo con el token de
// sesión; el método de cobro se cambia en /economia/metodo-cobro (contraseña, espera y aviso por correo).

    return { vincularTarde(d) { ({ cobros, live } = d); } };
};
