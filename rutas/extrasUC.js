/**
 * Usos extra de los Lurs (ver modulos/extras.js para la configuración):
 *
 *   GET  /extras/catalogo                 precios y catálogo vigentes (público)
 *   GET  /extras/mio                      lo que tengo: cosméticos, estilo equipado, misiones
 *   POST /extras/cosmetico                comprar un cosmético { id, clave }
 *   PUT  /extras/estilo                   equipar { marco, color, fondo, insignias[] }
 *   POST /items/:id/apoyar                propina a una publicación { monto, clave }
 *   POST /items/:id/prioridad             revisión prioritaria { clave }
 *   GET  /misiones                        misiones de la semana
 *   POST /misiones/evento                 { tipo: 'ver_live', liveId } (el resto se cuenta en el servidor)
 *   POST /misiones/:mision/reclamar
 *   GET  /admin/finanzas/extras           configuración + estadísticas
 *   PUT  /admin/finanzas/extras           guardar configuración
 *
 * Super Chat (rutas/live.js), regalar Premium (rutas/tienda.js) y el cambio de nombre
 * inmediato (index.js) usan la misma configuración.
 */
'use strict';

const X = require('../modulos/extras');
const L = require('../modulos/live');
const mongoose = require('mongoose');
const UC = require('../modulos/upcoins');

const esId = s => /^[a-f\d]{24}$/i.test(String(s || ''));
const claveOk = c => /^[A-Za-z0-9_-]{8,64}$/.test(String(c || ''));
const r2 = n => Math.round(n * 100) / 100;
const HORAS_PRIORIDAD = 24;   // si no se revisa en este plazo, se devuelven los Lurs

function registrar(app, deps) {
    const { verificarToken, verificarAdmin, Usuario, Juego, LiveTx, Notificacion, logger } = deps;
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });
    const avisar = (destinatario, itemTitle, mensaje, itemId = '') => Notificacion?.create?.({ destinatario, tipo: 'sistema', emisor: 'Lurveta', itemTitle, itemId, mensaje, leida: false, fecha: new Date() }).catch(() => {});
    const totalUC = async u => Math.floor(UC.saldoUC(await Usuario.findOne({ usuario: u }).select('monedas saldo solicitudPagoPendiente').lean() || {}).total);

    /** Cobra `costo` Lurs con un registro idempotente. Devuelve [status, cuerpo]. */
    async function cobrarConRegistro(usuario, costo, ref, tx) {
        const previa = await LiveTx.findOne({ ref }).lean();
        if (previa) { await UC.ledger.conciliar(Usuario, LiveTx, previa); return [200, { repetido: true, upcoins: await totalUC(usuario) }]; }
        const cobro = await UC.cobrar(Usuario, usuario, costo, { diario: ref });
        if (!cobro) {
            if (await UC.cobroRepetido(Usuario, LiveTx, usuario, ref)) return (await LiveTx.exists({ ref })) ? [200, { repetido: true, upcoins: await totalUC(usuario) }] : [409, { error: 'Ese pago se está procesando. Inténtalo de nuevo en un momento.' }];   // cobrado y aún sin registro: no se da por hecho
            const motivo = await UC.motivoSinSaldo(Usuario, usuario, costo), tengo = await totalUC(usuario);
            return [/cuenta no puede/.test(motivo) ? 403 : /retiro pendiente/.test(motivo) ? 409 : 402, { error: motivo, monedas: tengo, faltan: Math.max(0, costo - tengo) }];
        }
        // H23: si hay un creador que cobra, su parte conserva la clase del pago (retirable o no)
        const clase = tx.destinatario && tx.creadorUsd ? UC.claseCreador(tx.creadorUsd, cobro) : { retirableUsd: 0, noRetirableUc: 0 };
        let registro;
        try { registro = await LiveTx.create({ ...tx, usuario, monedas: costo, usd: r2(costo * L.MONEDA_USD), ref, metodo: 'upcoins', ...UC.trazaCreador(cobro, clase) }); }
        catch (e) { await UC.deshacerCobro(Usuario, usuario, ref); if (e.code === 11000) return [200, { repetido: true, upcoins: await totalUC(usuario) }]; throw e; }
        await UC.cerrarCobro(Usuario, usuario, ref);
        await UC.ledger.conciliar(Usuario, LiveTx, registro);
        return [200, { cobro, clase }];
    }

    // ── Catálogo ────────────────────────────────────────────────────────────
    const publicoCfg = c => ({
        activo: c.activo, precios: c.precios,
        cosmeticos: c.cosmeticos.filter(x => x.activo || x.soloMision).map(({ id, tipo, nombre, emoji, precio, soloMision, req }) => ({ id, tipo, nombre, emoji, precio, soloMision: !!soloMision, ...(req ? { req } : {}) })),
        misiones: c.activo.misiones ? c.misiones.filter(X.misionVigente).map(({ id, titulo, objetivo, uc, insignia }) => ({ id, titulo, objetivo, uc, insignia })) : [],
        prioridadHoras: HORAS_PRIORIDAD, fundadorHasta: X.FUNDADOR_HASTA.toISOString(),
        packs: c.activo.cosmeticos && c.activo.packs ? X.PACKS.filter(p => X.precioPack(c, p)) : [],
    });
    app.get('/extras/catalogo', async (req, res) => {
        try { res.set('Cache-Control', 'public, max-age=60'); ok(res, publicoCfg(await X.config())); }
        catch (e) { err(res, 500, 'No se pudo cargar el catálogo'); }
    });
    app.get('/extras/mio', verificarToken, async (req, res) => {
        try {
            const [u, c, mis] = await Promise.all([
                Usuario.findOne({ usuario: req.usuario }).select('cosmeticos estilo lastUsernameChange monedas saldo solicitudPagoPendiente fecha createdAt verificadoNivel listaSeguidores').lean(),
                X.config(), X.estado(req.usuario)]);
            // Insignia Fundador: se sigue anotando a las cuentas creadas a tiempo, pero ya no se equipa (el estilo del perfil se retiró)
            const alta = u?.fecha || u?.createdAt;
            if (u && alta && new Date(alta) <= X.FUNDADOR_HASTA && !(u.cosmeticos || []).includes('ins_fundador')) {
                await Usuario.updateOne({ usuario: req.usuario }, { $addToSet: { cosmeticos: 'ins_fundador' } });
                u.cosmeticos = [...(u.cosmeticos || []), 'ins_fundador'];
            }
            const espera = u?.lastUsernameChange ? Math.max(0, Math.ceil(30 - (Date.now() - new Date(u.lastUsernameChange)) / 864e5)) : 0;
            ok(res, { catalogo: publicoCfg(c), cosmeticos: u?.cosmeticos || [], estilo: u?.estilo || {}, misiones: mis, nombreEsperaDias: espera, upcoins: UC.saldoUC(u || {}), fundador: (u?.cosmeticos || []).includes('ins_fundador'), nivel: { verificado: u?.verificadoNivel || 0, seguidores: (u?.listaSeguidores || []).length } });
        } catch (e) { logger.error(`[extras] mio: ${e.message}`); err(res, 500, 'No se pudo cargar'); }
    });

    // ── Estilo del perfil ───────────────────────────────────────────────────
    const enCurso = new Map();
    const unaVez = (k, fn) => { if (!enCurso.has(k)) enCurso.set(k, fn().finally(() => enCurso.delete(k))); return enCurso.get(k); };

    app.post('/extras/cosmetico', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.cosmeticos) return err(res, 409, 'La tienda de estilo del perfil se retiró');
            const item = c.cosmeticos.find(x => x.id === req.body?.id);
            if (!item || !item.activo || item.soloMision) return err(res, 404, 'Ese artículo no está a la venta');
            if (!claveOk(req.body?.clave)) return err(res, 400, 'Falta la clave del pago');
            const [code, body] = await unaVez(`${req.usuario}:${item.id}`, async () => {
                const yo = await Usuario.findOne({ usuario: req.usuario }).select('cosmeticos estilo verificadoNivel listaSeguidores').lean();
                if ((yo?.cosmeticos || []).includes(item.id)) return [409, { error: 'Ya tienes este artículo' }];
                const falta = X.faltaRequisito(item, { verificado: yo?.verificadoNivel || 0, seguidores: (yo?.listaSeguidores || []).length });
                if (falta) return [403, { error: falta }];
                // La clave es la de esta compra: "ya lo tienes" (arriba) evita pagar dos veces; con una clave fija por artículo,
                // quien lo perdiera (p. ej. un ajuste del equipo) recibiría "OK" sin el artículo al volver a comprarlo
                const [st, b] = await cobrarConRegistro(req.usuario, item.precio, `cosmetico:${req.usuario}:${item.id}:${req.body.clave}`, { tipo: 'compra', planId: `cosmetico:${item.id}` });
                if (st !== 200 || b.repetido) return [st, b];
                // Se equipa de una vez (las insignias, si hay espacio: máximo 3)
                const set = item.tipo === 'insignia' ? {} : { [`estilo.${item.tipo}`]: item.id };
                const ins = yo?.estilo?.insignias || [];
                if (item.tipo === 'insignia' && ins.length < 3) set['estilo.insignias'] = [...ins, item.id];
                await Usuario.updateOne({ usuario: req.usuario }, { $addToSet: { cosmeticos: item.id }, ...(Object.keys(set).length ? { $set: set } : {}) });
                deps.olvidarPerfil?.(req.usuario);
                logger.info(`[extras] @${req.usuario} compró ${item.id} (${item.precio} Lurs)`);
                return [200, { comprado: item.id, upcoins: await totalUC(req.usuario) }];
            });
            code === 200 ? ok(res, body) : err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
        } catch (e) { logger.error(`[extras] cosmético: ${e.message}`); err(res, 500, 'No se pudo completar la compra'); }
    });

    // Pack a juego: se cobra solo lo que falta (con descuento), todo en una sola compra, y se equipa
    app.post('/extras/pack', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.cosmeticos || !c.activo.packs) return err(res, 409, 'La tienda de estilo del perfil se retiró');
            const pack = X.PACKS.find(p => p.id === req.body?.id);
            if (!pack || !X.precioPack(c, pack)) return err(res, 404, 'Ese pack no está a la venta');
            if (!claveOk(req.body?.clave)) return err(res, 400, 'Falta la clave del pago');
            const [code, body] = await unaVez(`${req.usuario}:${pack.id}`, async () => {
                const yo = await Usuario.findOne({ usuario: req.usuario }).select('cosmeticos estilo').lean();
                const pr = X.precioPack(c, pack, yo?.cosmeticos || []);
                if (pr.completo) return [409, { error: 'Ya tienes todo este pack' }];
                const [st, b] = await cobrarConRegistro(req.usuario, pr.precio, `pack:${req.usuario}:${pack.id}:${req.body.clave}`, { tipo: 'compra', planId: `pack:${pack.id}` });
                if (st !== 200 || b.repetido) return [st, b];
                const arts = pack.items.map(id => c.cosmeticos.find(x => x.id === id)), set = {};
                for (const a of arts) if (a.tipo !== 'insignia') set[`estilo.${a.tipo}`] = a.id;
                const ins = [...(yo?.estilo?.insignias || [])];
                for (const a of arts) if (a.tipo === 'insignia' && !ins.includes(a.id) && ins.length < 3) ins.push(a.id);
                set['estilo.insignias'] = ins;
                await Usuario.updateOne({ usuario: req.usuario }, { $addToSet: { cosmeticos: { $each: pack.items } }, $set: set });
                deps.olvidarPerfil?.(req.usuario);
                logger.info(`[extras] @${req.usuario} compró el pack ${pack.id} (${pr.precio} Lurs, ahorro ${pr.lleno - pr.precio})`);
                return [200, { comprado: pack.id, pagado: pr.precio, ahorro: pr.lleno - pr.precio, upcoins: await totalUC(req.usuario) }];
            });
            code === 200 ? ok(res, body) : err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
        } catch (e) { logger.error(`[extras] pack: ${e.message}`); err(res, 500, 'No se pudo completar la compra'); }
    });

    app.put('/extras/estilo', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            const yo = await Usuario.findOne({ usuario: req.usuario }).select('cosmeticos').lean();
            const mios = new Set(yo?.cosmeticos || []);
            const estilo = {};
            if (req.body?.tarjeta) return err(res, 410, 'Los diseños de publicación fueron retirados');
            // La tienda de estilo se retiró y lo comprado se devolvió: solo se puede quitar, no volver a equipar
            if (['marco', 'color', 'fondo'].some(t => req.body?.[t]) || (Array.isArray(req.body?.insignias) && req.body.insignias.length))
                return err(res, 410, 'El estilo del perfil se retiró y te devolvimos los Lurs');
            for (const tipo of ['marco', 'color', 'fondo']) {
                const v = req.body?.[tipo];
                if (v === '' || v === null) { estilo[tipo] = ''; continue; }
                if (v === undefined) continue;
                const item = c.cosmeticos.find(x => x.id === v && x.tipo === tipo);
                if (!item || !mios.has(v)) return err(res, 400, 'No tienes ese artículo');
                estilo[tipo] = v;
            }
            if (req.body?.insignias !== undefined) {
                const l = [...new Set(Array.isArray(req.body.insignias) ? req.body.insignias : [])];
                if (l.length > 3) return err(res, 400, 'Puedes mostrar hasta 3 insignias');
                if (l.some(i => !mios.has(i) || !c.cosmeticos.some(x => x.id === i && x.tipo === 'insignia'))) return err(res, 400, 'No tienes esa insignia');
                estilo.insignias = l;
            }
            const set = Object.fromEntries(Object.entries(estilo).map(([k, v]) => [`estilo.${k}`, v]));
            const u = await Usuario.findOneAndUpdate({ usuario: req.usuario }, { $set: set }, { returnDocument: 'after' }).select('estilo').lean();
            deps.olvidarPerfil?.(req.usuario);
            ok(res, { estilo: u?.estilo || {} });
        } catch (e) { logger.error(`[extras] estilo: ${e.message}`); err(res, 500, 'No se pudo guardar tu estilo'); }
    });

    // ── Apoyar una publicación ──────────────────────────────────────────────
    app.post('/items/:id/apoyar', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.apoyar) return err(res, 409, 'Los apoyos están pausados');
            const monto = parseInt(req.body?.monto, 10);
            if (!c.precios.apoyo.includes(monto)) return err(res, 400, 'Monto no válido');
            if (!esId(req.params.id) || !claveOk(req.body?.clave)) return err(res, 400, 'Datos no válidos');
            const j = await Juego.findById(req.params.id).select('usuario title status pagoPausado').lean();
            if (!j || j.status !== 'aprobado') return err(res, 404, 'Publicación no disponible');
            if (j.pagoPausado) return err(res, 409, 'Esta publicación está en revisión y por ahora no recibe apoyos');
            if (j.usuario === req.usuario) return err(res, 400, 'No puedes apoyar tu propia publicación');
            const rep = L.reparto(monto), retener = L.RETENCION_DIAS > 0;
            const [code, body] = await cobrarConRegistro(req.usuario, monto, `apoyo:${req.usuario}:${req.body.clave}`, {
                tipo: 'regalo', destinatario: j.usuario, regaloId: 'apoyo', juegoId: String(j._id), creadorUsd: rep.creador, plataformaUsd: rep.plataforma,
                estado: retener ? 'retenida' : 'liberada', liberarEn: retener ? new Date(Date.now() + L.RETENCION_DIAS * 864e5) : null });
            if (code !== 200) return err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
            if (!body.repetido) {
                require('../modulos/statsItems').sumar(String(j._id), j.usuario, { a: 1, auc: monto, g: rep.creador });
                // Mensaje opcional del formulario «Apoyar» (diseño v3): una línea corta, sin enlaces ni caracteres de control
                const msj = String(req.body?.mensaje || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, 140);
                avisar(j.usuario, j.title, `🪙 @${req.usuario} apoyó "${String(j.title).slice(0, 60)}" con ${monto} Lurs.${msj ? ` «${msj}»` : ' ¡Gracias por crear!'}`, String(j._id));
                X.evento(req.usuario, 'apoyar', String(j._id));
            }
            ok(res, { apoyado: monto, upcoins: await totalUC(req.usuario) });
        } catch (e) { logger.error(`[extras] apoyar: ${e.message}`); err(res, 500, 'No se pudo enviar tu apoyo'); }
    });
    // ── Apoyar a un blog de Lurveta Blogs (mismas reglas que apoyar una publicación) ──
    // Desde el blog (sin scripts) un botón abre Lurveta, donde el visitante tiene su sesión y sus Lurs.
    app.post('/blogs-apoyo/:blogId', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.apoyar) return err(res, 409, 'Los apoyos están pausados');
            const monto = parseInt(req.body?.monto, 10);
            if (!c.precios.apoyo.includes(monto)) return err(res, 400, 'Monto no válido');
            if (!esId(req.params.blogId) || !claveOk(req.body?.clave)) return err(res, 400, 'Datos no válidos');
            const b = await mongoose.model('Blog').findById(req.params.blogId).select('usuario titulo estado').lean();
            if (!b || b.estado !== 'activo') return err(res, 404, 'Ese blog no está disponible');
            if (b.usuario === req.usuario) return err(res, 400, 'No puedes apoyar tu propio blog');
            const rep = L.reparto(monto), retener = L.RETENCION_DIAS > 0;
            const [code, body] = await cobrarConRegistro(req.usuario, monto, `apoyo-blog:${req.usuario}:${req.body.clave}`, {
                tipo: 'regalo', destinatario: b.usuario, regaloId: 'apoyo-blog', juegoId: `blog:${b._id}`, creadorUsd: rep.creador, plataformaUsd: rep.plataforma,
                estado: retener ? 'retenida' : 'liberada', liberarEn: retener ? new Date(Date.now() + L.RETENCION_DIAS * 864e5) : null });
            if (code !== 200) return err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
            if (!body.repetido) {
                avisar(b.usuario, b.titulo, `🪙 @${req.usuario} apoyó tu blog «${String(b.titulo).slice(0, 60)}» con ${monto} Lurs. ¡Gracias por crear!`, `blog:${b._id}`);
                X.evento(req.usuario, 'apoyar', `blog:${b._id}`);
            }
            ok(res, { apoyado: monto, upcoins: await totalUC(req.usuario) });
        } catch (e) { logger.error(`[extras] apoyar blog: ${e.message}`); err(res, 500, 'No se pudo enviar tu apoyo'); }
    });
    // Datos públicos para la hoja de apoyo (nombre del blog y su creador) y contador de fans
    app.get('/blogs-apoyo/:blogId', async (req, res) => {
        if (!esId(req.params.blogId)) return err(res, 400, 'ID no válido');
        try {
            const b = await mongoose.model('Blog').findById(req.params.blogId).select('usuario titulo estado').lean();
            if (!b || b.estado !== 'activo') return err(res, 404, 'Ese blog no está disponible');
            const a = await LiveTx.aggregate([{ $match: { juegoId: `blog:${b._id}`, regaloId: 'apoyo-blog', estado: { $ne: 'revertida' } } }, { $group: { _id: null, uc: { $sum: '$monedas' }, fans: { $addToSet: '$usuario' } } }]);
            ok(res, { titulo: b.titulo, usuario: b.usuario, fans: (a[0]?.fans || []).length, uc: a[0]?.uc || 0 });
        } catch (e) { err(res, 500, 'Error'); }
    });

    // Apoyos recibidos por una publicación (contador público)
    app.get('/items/:id/apoyos', async (req, res) => {
        if (!esId(req.params.id)) return err(res, 400, 'ID no válido');
        try {
            const a = await LiveTx.aggregate([{ $match: { juegoId: req.params.id, regaloId: 'apoyo', estado: { $ne: 'revertida' } } }, { $group: { _id: null, n: { $sum: 1 }, uc: { $sum: '$monedas' }, fans: { $addToSet: '$usuario' } } }]);
            ok(res, { apoyos: a[0]?.n || 0, uc: a[0]?.uc || 0, fans: (a[0]?.fans || []).length });
        } catch (e) { err(res, 500, 'Error'); }
    });

    // ── Revisión prioritaria ────────────────────────────────────────────────
    const ENREV = { status: { $in: ['pendiente', 'pending'] } };
    app.post('/items/:id/prioridad', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.prioridad) return err(res, 409, 'La revisión prioritaria está pausada');
            if (!esId(req.params.id) || !claveOk(req.body?.clave)) return err(res, 400, 'Datos no válidos');
            const j = await Juego.findById(req.params.id).select('usuario status prioridadDesde').lean();
            if (!j || j.usuario !== req.usuario) return err(res, 404, 'Publicación no encontrada');
            if (!['pendiente', 'pending'].includes(j.status)) return err(res, 409, 'Solo las publicaciones en revisión pueden ser prioritarias');
            if (j.prioridadDesde) return err(res, 409, 'Esta publicación ya es prioritaria');
            const [code, body] = await cobrarConRegistro(req.usuario, c.precios.prioridad, `prioridad:${req.params.id}`, { tipo: 'compra', planId: `prioridad:${req.params.id}`, juegoId: req.params.id });
            if (code !== 200) return err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
            await Juego.updateOne({ _id: j._id, prioridadDesde: null }, { $set: { prioridadDesde: new Date() } });
            ok(res, { prioritaria: true, horas: HORAS_PRIORIDAD, upcoins: await totalUC(req.usuario) });
        } catch (e) { logger.error(`[extras] prioridad: ${e.message}`); err(res, 500, 'No se pudo activar la revisión prioritaria'); }
    });
    // Si el equipo no la revisó a tiempo, se devuelven los Lurs (como comprados: no retirables)
    async function reembolsarPrioridades() {
        try {
            const vencidas = await Juego.find({ ...ENREV, prioridadDesde: { $lte: new Date(Date.now() - HORAS_PRIORIDAD * 3600e3) }, prioridadReembolso: { $ne: true } }).select('_id usuario title').limit(200).lean();
            for (const j of vencidas) {
                const m = await Juego.updateOne({ _id: j._id, prioridadReembolso: { $ne: true } }, { $set: { prioridadReembolso: true } });
                if (!m.modifiedCount) continue;
                const tx = await LiveTx.findOneAndUpdate({ ref: `prioridad:${j._id}`, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida' } }).lean();
                if (!tx) continue;
                await Usuario.updateOne({ usuario: tx.usuario }, { $inc: { monedas: tx.monedas } });
                avisar(tx.usuario, j.title, `↩️ No alcanzamos a revisar "${String(j.title).slice(0, 60)}" en ${HORAS_PRIORIDAD} h: te devolvimos ${tx.monedas} Lurs. Sigue primera en la fila.`, String(j._id));
            }
            if (vencidas.length) logger.info(`[extras] ${vencidas.length} revisión(es) prioritaria(s) vencida(s): Lurs devueltos`);
        } catch (e) { logger.warn(`[extras] reembolsos de prioridad: ${e.message}`); }
    }
    setInterval(reembolsarPrioridades, 30 * 60000).unref();
    setTimeout(reembolsarPrioridades, 45000).unref();

    // ── Retiro de la tienda de estilo del perfil (decisión de Jhonatan, 20 dic 2026) ──────────────
    // Cada compra de estilo pagada con Lurs (cosmetico:* o pack:*) se devuelve como Lurs comprados (no retirables)
    // y su movimiento queda «revertida» con el motivo. Una sola vez por compra: la cuenta anota «devestilo:<id>» en la
    // misma escritura que suma los Lurs, así que repetir el proceso (o retomarlo tras una caída) no paga dos veces.
    // Después se quita lo equipado (marco, color, fondo, insignias) de todas las cuentas. El resumen queda en
    // config_extras (_id: 'devolucionEstilo') y se ve en GET /admin/finanzas/extras.
    const MOTIVO_ESTILO = 'Tienda de estilo del perfil retirada: Lurs devueltos';
    async function devolverEstilo() {
        try {
            const col = mongoose.connection.collection('config_extras');
            let compras = 0, lurs = 0; const cuentas = new Set(), vistos = new Set();
            for (;;) {
                const txs = (await LiveTx.find({ tipo: 'compra', metodo: 'upcoins', planId: /^(cosmetico|pack):/, estado: { $ne: 'revertida' } }).select('_id usuario monedas pagoUc').limit(500).lean())
                    .filter(t => !vistos.has(String(t._id)));
                if (!txs.length) break;
                for (const tx of txs) {
                    vistos.add(String(tx._id));
                    // Si le reembolsaron o contracargaron una compra de Lurs con dinero, no se devuelve automáticamente
                    // (podrían ser Lurs gratis): queda anotado en la auditoría para que el equipo lo revise.
                    if (await LiveTx.exists({ usuario: tx.usuario, tipo: 'compra', metodo: { $nin: ['upcoins', null, ''] }, estado: 'revertida' })) {
                        await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida', motivoReversion: MOTIVO_ESTILO + ' (sin devolución: compra de Lurs reembolsada)' } });
                        require('../modulos/shield/auditoria').evento('estilo: devolución omitida', tx.usuario, '', `compra de Lurs reembolsada después · ${tx.monedas} Lurs`, 409);
                        continue;
                    }
                    const marca = 'devestilo:' + tx._id, n = Math.max(0, Math.floor(+tx.monedas || 0));
                    // Cada parte vuelve a su clase: comprados → comprados, regalo → regalo (no retirable), ganados → ganados
                    const pu = tx.pagoUc || null, promo = pu ? Math.max(0, Math.min(n, Math.floor(+pu.promo || 0))) : 0;
                    const ganadas = pu ? Math.max(0, Math.min(n - promo, +pu.ganadas || 0)) : 0, aMonedas = n - ganadas;
                    const set = { monedas: { $add: [{ $ifNull: ['$monedas', 0] }, aMonedas] }, comprasAplicadas: UC.marcaCompra(marca) };
                    if (promo) set.ucPromo = { $add: [{ $ifNull: ['$ucPromo', 0] }, promo] };
                    if (ganadas) set.saldo = { $add: [{ $ifNull: ['$saldo', 0] }, Math.round(ganadas * UC.UC_USD * 1e4) / 1e4] };
                    const u = await Usuario.updateOne({ usuario: tx.usuario, ...UC.filtroCompra(marca) }, [{ $set: set }], { updatePipeline: true, strict: false });
                    await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida', motivoReversion: MOTIVO_ESTILO, correccionClase: true } });
                    if (u.modifiedCount) { compras++; lurs += n; cuentas.add(tx.usuario); deps.olvidarPerfil?.(tx.usuario); }
                }
            }
            // Corrección de las devoluciones hechas antes de este cambio (todo volvió como comprado): la parte de regalo
            // vuelve a ser de regalo y la parte ganada vuelve a ganados. Una vez por compra (marca correccionClase en el movimiento).
            let corregidas = 0; const revisadas = new Set();
            for (;;) {
                // «revisadas» evita repetir un movimiento en esta pasada aunque la marca no quedara guardada
                const hechas = (await LiveTx.find({ tipo: 'compra', metodo: 'upcoins', planId: /^(cosmetico|pack):/, estado: 'revertida', motivoReversion: MOTIVO_ESTILO,
                    correccionClase: { $ne: true }, $or: [{ 'pagoUc.promo': { $gt: 0 } }, { 'pagoUc.ganadas': { $gt: 0 } }] }).select('_id usuario monedas pagoUc').limit(200).lean())
                    .filter(t => !revisadas.has(String(t._id)));
                if (!hechas.length) break;
                for (const tx of hechas) {
                    revisadas.add(String(tx._id));
                    const tomada = await LiveTx.findOneAndUpdate({ _id: tx._id, correccionClase: { $ne: true } }, { $set: { correccionClase: true } }, { returnDocument: 'after' }).lean();
                    // Solo se corrige si la marca quedó guardada: sin ella, la próxima pasada la volvería a aplicar
                    if (!tomada || tomada.correccionClase !== true) { if (tomada) logger.warn('[extras] estilo: la marca de corrección no se guardó; no se corrige'); continue; }
                    const n = Math.max(0, Math.floor(+tx.monedas || 0)), promo = Math.max(0, Math.min(n, Math.floor(+tx.pagoUc.promo || 0)));
                    const ganadas = Math.max(0, Math.min(n - promo, +tx.pagoUc.ganadas || 0));
                    // ganados: salen de «monedas» (lo que haya) y vuelven a saldo; regalo: se marca dentro de «monedas»
                    const mov = { $min: [ganadas, { $max: [0, { $ifNull: ['$monedas', 0] }] }] };
                    await Usuario.updateOne({ usuario: tx.usuario }, [{ $set: {
                        saldo: { $add: [{ $ifNull: ['$saldo', 0] }, { $round: [{ $multiply: [mov, UC.UC_USD] }, 4] }] },
                        monedas: { $subtract: [{ $ifNull: ['$monedas', 0] }, mov] },
                        ucPromo: { $add: [{ $ifNull: ['$ucPromo', 0] }, promo] },
                    } }], { updatePipeline: true, strict: false });
                    corregidas++;
                }
            }
            if (corregidas) logger.info(`[extras] estilo: ${corregidas} devolución(es) anteriores corregidas a su clase (regalo/ganados)`);
            const q = await Usuario.updateMany({ $or: [{ 'estilo.marco': { $nin: ['', null] } }, { 'estilo.color': { $nin: ['', null] } }, { 'estilo.fondo': { $nin: ['', null] } }, { 'estilo.insignias.0': { $exists: true } }] },
                { $set: { 'estilo.marco': '', 'estilo.color': '', 'estilo.fondo': '', 'estilo.insignias': [] } });
            if (compras || q.modifiedCount) {
                await col.updateOne({ _id: 'devolucionEstilo' }, { $inc: { compras, lurs, cuentas: cuentas.size, estilosQuitados: q.modifiedCount }, $set: { ultima: new Date() }, $setOnInsert: { desde: new Date() } }, { upsert: true });
                logger.info(`[extras] estilo retirado: ${compras} compra(s) devuelta(s) a ${cuentas.size} cuenta(s), ${lurs} Lurs; ${q.modifiedCount} perfil(es) sin estilo`);
            }
        } catch (e) { logger.warn(`[extras] devolución de estilo: ${e.message}`); }
    }
    setTimeout(devolverEstilo, 60000).unref();
    setInterval(devolverEstilo, 6 * 3600e3).unref();

    // ── Misiones ────────────────────────────────────────────────────────────
    app.get('/misiones', verificarToken, async (req, res) => {
        try { ok(res, await X.estado(req.usuario)); } catch (e) { err(res, 500, 'No se pudieron cargar las misiones'); }
    });
    app.post('/misiones/evento', verificarToken, async (req, res) => {
        try {
            if (req.body?.tipo !== 'ver_live' || !esId(req.body?.liveId)) return err(res, 400, 'Evento no válido');
            const Live = require('mongoose').models.Live;
            const l = Live ? await Live.findById(req.body.liveId).select('estado creador inicio').lean() : null;
            // Solo cuenta un live en curso, ajeno y que lleve al menos 2 minutos
            if (!l || l.estado !== 'en_vivo' || l.creador === req.usuario || Date.now() - new Date(l.inicio) < 110000) return ok(res, { contado: false });
            ok(res, { contado: await X.evento(req.usuario, 'ver_live', req.body.liveId) });
        } catch (e) { err(res, 500, 'Error'); }
    });
    app.post('/misiones/:mision/reclamar', verificarToken, async (req, res) => {   // :mision (no :id: app.param('id') exige ObjectId)
        try {
            const r = await X.reclamar(Usuario, req.usuario, String(req.params.mision));
            if (r.status !== 200) return err(res, r.status, r.error, r.code ? { code: r.code } : undefined);
            if (r.insignia) deps.olvidarPerfil?.(req.usuario);
            ok(res, { uc: r.uc, insignia: r.insignia, upcoins: await totalUC(req.usuario), misiones: await X.estado(req.usuario) });
        } catch (e) { logger.error(`[extras] reclamar: ${e.message}`); err(res, 500, 'No se pudo reclamar'); }
    });

    // ── Promover mi live con Lurs: suma un plus al puntaje del directorio mientras dure ──
    app.get('/live/promo/mio', verificarToken, async (req, res) => {
        try {
            const c = await X.config(), Live = mongoose.models.Live;
            const l = Live && await Live.findOne({ creador: req.usuario, estado: 'en_vivo' }).select('_id titulo promoUC inicio').lean();
            ok(res, { activo: !!c.activo.promoLive, paquetes: c.precios.promoLive, live: l ? { id: String(l._id), titulo: l.titulo, promoUC: l.promoUC || 0, puntos: Math.round(L.puntosPromo(l.promoUC || 0)) } : null });
        } catch (e) { err(res, 500, 'No se pudo cargar'); }
    });
    app.post('/live/promover', verificarToken, async (req, res) => {
        try {
            const c = await X.config();
            if (!c.activo.promoLive) return err(res, 409, 'La promoción de lives está pausada');
            const monto = parseInt(req.body?.monto, 10);
            if (!c.precios.promoLive.includes(monto)) return err(res, 400, 'Paquete no válido');
            if (!claveOk(req.body?.clave)) return err(res, 400, 'Datos no válidos');
            const Live = mongoose.models.Live;
            const l = Live && await Live.findOne({ creador: req.usuario, estado: 'en_vivo' }).select('_id').lean();
            if (!l) return err(res, 409, 'Inicia tu live para poder promoverlo');
            const [code, body] = await cobrarConRegistro(req.usuario, monto, `promolive:${req.usuario}:${req.body.clave}`, { tipo: 'compra', planId: `promolive:${l._id}`, liveId: String(l._id) });
            if (code !== 200) return err(res, code, body.error, { monedas: body.monedas, faltan: body.faltan });
            const act = body.repetido ? await Live.findById(l._id).select('promoUC').lean() : await Live.findByIdAndUpdate(l._id, { $inc: { promoUC: monto } }, { returnDocument: 'after' }).select('promoUC').lean();
            ok(res, { promoUC: act?.promoUC || 0, puntos: Math.round(L.puntosPromo(act?.promoUC || 0)), upcoins: await totalUC(req.usuario) });
        } catch (e) { logger.error(`[extras] promover live: ${e.message}`); err(res, 500, 'No se pudo promover tu live'); }
    });

    // ── Guía de inicio: métricas ANÓNIMAS (contadores por día y paso, sin usuario ni IP) ──
    const PASOS_GUIA = new Set(['_inicio', '_fin', 'explorar', 'abrir', 'cuenta', 'email', 'favorito', 'seguir', 'nexus', 'live', 'upcoins', 'publicar']);
    const statsGuia = () => require('mongoose').connection.collection('guia_stats');
    let idxGuia = false;
    const Limites = require('../modulos/limites');   // máx. 40 eventos por IP y hora (contador en Mongo)
    app.post('/guia/evento', async (req, res) => {
        try {
            const { paso, accion, modo } = req.body || {};
            if (!PASOS_GUIA.has(paso) || !['completo', 'llevame'].includes(accion) || !['inv', 'usr'].includes(modo)) return err(res, 400, 'Evento no válido');
            const ahora = Date.now();
            if (!(await Limites.permitir(`guia:${req.ip || ''}`, [[Limites.HORA, 40]]))) return ok(res, { contado: false });
            if (!idxGuia) { idxGuia = true; statsGuia().createIndex({ fecha: 1 }, { expireAfterSeconds: 400 * 86400 }).catch(() => {}); }
            const dia = new Date(ahora - 5 * 3600e3).toISOString().slice(0, 10);
            await statsGuia().updateOne({ _id: `${dia}:${modo}:${paso}:${accion}` }, { $inc: { n: 1 }, $setOnInsert: { dia, modo, paso, accion, fecha: new Date() } }, { upsert: true });
            ok(res, { contado: true });
        } catch (e) { err(res, 500, 'Error'); }
    });
    app.get('/admin/stats/guia', verificarAdmin, async (req, res) => {
        try {
            const dias = Math.min(365, Math.max(1, parseInt(req.query.dias, 10) || 30));
            const desde = new Date(Date.now() - 5 * 3600e3 - (dias - 1) * 864e5).toISOString().slice(0, 10);
            const filas = await statsGuia().aggregate([{ $match: { dia: { $gte: desde } } }, { $group: { _id: { modo: '$modo', paso: '$paso', accion: '$accion' }, n: { $sum: '$n' } } }]).toArray();
            const r = { inv: {}, usr: {} };
            for (const f of filas) { const m = r[f._id.modo]; (m[f._id.paso] ||= { completo: 0, llevame: 0 })[f._id.accion] += f.n; }
            ok(res, { dias, guia: r });
        } catch (e) { err(res, 500, 'No se pudo cargar'); }
    });

    // ── Prueba A/B de la bienvenida: qué versión convierte más (anónimo, 1 por dispositivo) ──
    const statsAB = () => require('mongoose').connection.collection('ab_stats');
    const AB = { bienvenida: { variantes: ['A', 'B'], eventos: ['visto', 'cta', 'cuenta', 'saltar'] } };
    let idxAB = false;
    app.post('/ab/evento', async (req, res) => {
        try {
            const { exp, variante, evento, modo } = req.body || {};
            const e = AB[exp];
            if (!e || !e.variantes.includes(variante) || !e.eventos.includes(evento) || !['inv', 'usr'].includes(modo)) return err(res, 400, 'Evento no válido');
            if (!(await Limites.permitir(`ab:${req.ip || ''}`, [[Limites.HORA, 30]]))) return ok(res, { contado: false });
            if (!idxAB) { idxAB = true; statsAB().createIndex({ fecha: 1 }, { expireAfterSeconds: 400 * 86400 }).catch(() => {}); }
            const dia = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
            await statsAB().updateOne({ _id: `${dia}:${exp}:${variante}:${modo}:${evento}` }, { $inc: { n: 1 }, $setOnInsert: { dia, exp, variante, modo, evento, fecha: new Date() } }, { upsert: true });
            ok(res, { contado: true });
        } catch (e) { err(res, 500, 'Error'); }
    });
    app.get('/admin/stats/ab', verificarAdmin, async (req, res) => {
        try {
            const dias = Math.min(365, Math.max(1, parseInt(req.query.dias, 10) || 30));
            const desde = new Date(Date.now() - 5 * 3600e3 - (dias - 1) * 864e5).toISOString().slice(0, 10);
            const filas = await statsAB().aggregate([{ $match: { exp: 'bienvenida', dia: { $gte: desde } } }, { $group: { _id: { v: '$variante', e: '$evento', m: '$modo' }, n: { $sum: '$n' } } }]).toArray();
            const r = {};
            for (const f of filas) { const v = (r[f._id.v] ||= { visto: 0, cta: 0, cuenta: 0, saltar: 0, inv: { visto: 0, cta: 0, cuenta: 0, saltar: 0 } }); v[f._id.e] += f.n; if (f._id.m === 'inv') v.inv[f._id.e] += f.n; }
            ok(res, { dias, variantes: r });
        } catch (e) { err(res, 500, 'No se pudo cargar'); }
    });

    // ── Panel admin ─────────────────────────────────────────────────────────
    app.get('/admin/finanzas/extras', verificarAdmin, async (req, res) => {
        try {
            const c = await X.config();
            const desde = new Date(Date.now() - 30 * 864e5);
            const [ventas, prioridadPend, misionesSem] = await Promise.all([
                LiveTx.aggregate([{ $match: { fecha: { $gte: desde }, estado: { $ne: 'revertida' }, $or: [{ regaloId: { $in: ['superchat', 'apoyo'] } }, { planId: /^(cosmetico:|pack:|prioridad:|promolive:|nombre$)/ }, { tipo: 'mision' }, { tipo: 'plan', destinatario: { $nin: ['', null] } }] } },
                    { $group: { _id: { $switch: { branches: [
                        { case: { $in: ['$regaloId', ['superchat', 'apoyo']] }, then: '$regaloId' },
                        { case: { $eq: ['$tipo', 'mision'] }, then: 'mision' },
                        { case: { $eq: ['$tipo', 'plan'] }, then: 'regalo_premium' },
                    ], default: { $arrayElemAt: [{ $split: ['$planId', ':'] }, 0] } } }, n: { $sum: 1 }, uc: { $sum: '$monedas' } } }]),
                Juego.countDocuments({ ...ENREV, prioridadDesde: { $ne: null }, prioridadReembolso: { $ne: true } }),
                require('mongoose').connection.collection('misiones_progreso').aggregate([{ $match: { semana: X.semana() } }, { $project: { r: { $size: { $ifNull: ['$reclamadas', []] } } } }, { $group: { _id: null, usuarios: { $sum: 1 }, reclamadas: { $sum: '$r' } } }]).toArray(),
            ]);
            const porCosmetico = await LiveTx.aggregate([{ $match: { planId: /^cosmetico:/, estado: { $ne: 'revertida' } } }, { $group: { _id: '$planId', n: { $sum: 1 } } }]);
            const devolucionEstilo = await require('mongoose').connection.collection('config_extras').findOne({ _id: 'devolucionEstilo' }).catch(() => null);
            ok(res, { config: c, tiposMision: X.TIPOS_MISION, stats: {
                ventas30d: Object.fromEntries(ventas.map(v => [v._id, { n: v.n, uc: v.uc }])),
                prioridadPendientes: prioridadPend, misionesSemana: misionesSem[0] || { usuarios: 0, reclamadas: 0 },
                vendidosPorCosmetico: Object.fromEntries(porCosmetico.map(x => [x._id.split(':')[1], x.n])),
                devolucionEstilo: devolucionEstilo ? { compras: devolucionEstilo.compras || 0, cuentas: devolucionEstilo.cuentas || 0, lurs: devolucionEstilo.lurs || 0, estilosQuitados: devolucionEstilo.estilosQuitados || 0, ultima: devolucionEstilo.ultima } : null,
            } });
        } catch (e) { logger.error(`[extras] admin: ${e.message}`); err(res, 500, 'No se pudo cargar'); }
    });
    app.put('/admin/finanzas/extras', verificarAdmin, async (req, res) => {
        try {
            const c = await X.guardar(req.body || {});
            logger.info(`ADMIN @${req.admin?.usuario || '?'}: configuración de extras de Lurs actualizada`);
            ok(res, { config: c });
        } catch (e) { e.status === 400 ? err(res, 400, e.message) : (logger.error(`[extras] guardar: ${e.message}`), err(res, 500, 'No se pudo guardar')); }
    });

    return { reembolsarPrioridades, devolverEstilo };
}

module.exports = { registrar, HORAS_PRIORIDAD };
