const Derechos = require('../modulos/derechos');
const cookieSesion = require('../modulos/cookiesSesion');
const Limites = require('../modulos/limites');
const NombresReservados = require('../modulos/nombresReservados');
const Auditoria = require('../modulos/shield/auditoria');
// Shield D-04: 10 comprobaciones de contraseña por cuenta cada 15 min (un token robado no sirve para adivinarla)
const intentoPass = u => Limites.reservar(`pass:${u._id}`, 15 * Limites.MIN, 10);
function entregarSesion(req, res, token, campo) {
    if (!cookieSesion.solicita(req)) return { [campo]: token };
    cookieSesion.escribir(req, res, 'web', token, 24 * 3600);
    // Marcador no autenticante (Shield H01): el cliente lo guarda en lugar del token y el interceptor usa la cookie
    const id = require('jsonwebtoken').decode(token).jti;
    return { sesionCookie: true, sesionId: id, [campo]: 'cookie:' + id };
}
/**
 * Perfil: datos, seguidores, ajustes y subida directa a Cloudinary
 *
 * Perfil público, seguir/dejar de seguir, cambios de avatar/portada/bio/nombre/email/contraseña y firma para subir imágenes y videos desde el navegador.
 * Extraído de index.js: recibe sus dependencias explícitas (ver la llamada en index.js).
 */
module.exports = function perfil({ CodigoCuenta, API_URL_SELF, EMAIL_NORMALIZE_OPTS, Extras, Juego, UCmod, Usuario, adminPanel, app, bcrypt, body, cacheado, cloudinary, crearNotif, crypto, emailVerifTemplate, errorNombreUsuario, firmarToken, logger, mensajeDuplicado, mongoose, sendEmail, validationResult, verificarToken }) {
app.get('/usuarios/nexus-stats/:usuario', async (req, res) => {
    try {
        const username = req.params.usuario.toLowerCase().trim();
        const user = await Usuario.findOne({ usuario: username })
            .select('usuario verificadoNivel isVerificado descargasTotales listaSeguidores siguiendo saldo')
            .lean();
        if (!user) return res.json({ success: true, stats: null });
        res.json({
            success: true,
            stats: {
                usuario: user.usuario,
                verificadoNivel: user.verificadoNivel || 0,
                isVerificado: user.isVerificado || false,
                seguidores: (user.listaSeguidores || []).length,
                siguiendo: (user.siguiendo || []).length,
                descargasTotales: user.descargasTotales || 0,
            }
        });
    } catch (err) {
        logger.error(`[nexus-stats] ${err.message}`);
        res.status(500).json({ success: false, error: 'Error' });
    }
});

// Tarjetas de creador (avatar + estilo comprado) para el detalle y los comentarios: hasta 40 a la vez, 2 min de caché
app.get('/usuarios/tarjetas', async (req, res) => {
    try {
        const nombres = [...new Set(String(req.query.u || '').toLowerCase().split(',').map(x => x.trim()).filter(x => /^[a-z0-9_.-]{1,30}$/.test(x)))].slice(0, 40);
        if (!nombres.length) return res.json({ success: true, tarjetas: {} });
        const tarjetas = await cacheado('tarjetas:' + nombres.sort().join(','), 120, async () => {
            const us = await Usuario.find({ usuario: { $in: nombres } }).select('usuario avatar verificadoNivel estilo planHasta listaSeguidores').lean();
            return Object.fromEntries(us.map(u => [u.usuario, { avatar: u.avatar || '', verificado: u.verificadoNivel || 0, estilo: u.estilo || {}, premium: Derechos.premium(u), seguidores: (u.listaSeguidores || []).length }]));
        });
        res.set('Cache-Control', 'public, max-age=60').json({ success: true, tarjetas });
    } catch (e) { res.status(500).json({ success: false, tarjetas: {} }); }
});

app.get('/usuarios/perfil-publico/:usuario', async (req, res) => {
    try {
        const username = req.params.usuario.toLowerCase().trim();
        const [user, publicaciones] = await Promise.all([
            // LISTA BLANCA: antes se devolvía el documento entero (menos password y
            // paypalEmail) — incluía resetPasswordToken, email, IP, saldo y tarjetas.
            // (los seguidores y seguidos se cuentan en Mongo: no se traen las listas enteras)
            Usuario.aggregate([{ $match: { usuario: username } }, { $limit: 1 }, { $project: {
                usuario: 1, avatar: 1, banner: 1, bio: 1, verificadoNivel: 1, isVerificado: 1, socialLinks: 1, createdAt: 1, fecha: 1, estilo: 1, planHasta: 1, cosmeticos: 1,
                nSeguidores: { $size: { $ifNull: ['$listaSeguidores', []] } }, nSiguiendo: { $size: { $ifNull: ['$siguiendo', []] } } } }]).then(r => r[0] || null),
            Juego.countDocuments({ usuario: username, status: 'aprobado' })
        ]);
        if (!user) return res.status(404).json({ success: false, error: "Usuario no encontrado" });
        const { nSeguidores, nSiguiendo, _id, planHasta, cosmeticos, ...publico } = user;
        // Vitrina: insignias que tiene (todas, no solo las 3 que muestra) y cuántos artículos de estilo coleccionó
        const ids = new Set(require('../modulos/extras').COSMETICOS.map(c => c.id)), suyos = (cosmeticos || []).filter(c => ids.has(c));
        const coleccion = { total: suyos.length, insignias: suyos.filter(c => c.startsWith('ins_')) };
        res.json({ success: true, usuario: { ...publico, coleccion, premium: Derechos.premium({ planHasta }), publicaciones, seguidores: nSeguidores || 0, siguiendo: nSiguiendo || 0 } });
    } catch (err) {
        res.status(500).json({ success: false, error: "Error al cargar perfil" });
    }
});

app.get('/usuarios/verifica-seguimiento/:actual/:viendo', async (req, res) => {
    try {
        const actual = req.params.actual.toLowerCase().trim();
        const viendo = req.params.viendo.toLowerCase().trim();
        const user = await Usuario.findOne({ usuario: actual }).select('siguiendo').lean();
        res.json({ estaSiguiendo: !!(user?.siguiendo?.includes(viendo)) });
    } catch (err) {
        res.json({ estaSiguiendo: false });
    }
});

// Mis seguidores y a quién sigo (pantalla «Seguidores» de la v3). Solo de la propia cuenta: no se publican listas ajenas.
app.get('/usuarios/mis-seguidores', verificarToken, async (req, res) => {
    try {
        const tipo = req.query.tipo === 'siguiendo' ? 'siguiendo' : 'seguidores';
        const yo = await Usuario.findOne({ usuario: String(req.usuario).toLowerCase() }).select('listaSeguidores siguiendo').lean();
        if (!yo) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        const seguidores = (yo.listaSeguidores || []).map(String), siguiendo = (yo.siguiendo || []).map(String);
        const lista = (tipo === 'siguiendo' ? siguiendo : seguidores).slice(-200).reverse();
        const datos = lista.length ? await Usuario.find({ usuario: { $in: lista } }).select('usuario avatar isVerificado verificadoNivel').lean() : [];
        const porU = new Map(datos.map(u => [u.usuario, u]));
        const sSig = new Set(siguiendo), sSeg = new Set(seguidores);
        res.json({ success: true, tipo, total: (tipo === 'siguiendo' ? siguiendo : seguidores).length, totales: { seguidores: seguidores.length, siguiendo: siguiendo.length },
            usuarios: lista.filter(u => porU.has(u)).map(u => { const d = porU.get(u); return { usuario: u, avatar: d.avatar || '', verificado: !!(d.isVerificado && d.verificadoNivel >= 1), loSigo: sSig.has(u), meSigue: sSeg.has(u) }; }) });
    } catch (e) { logger.error(`[perfil] mis-seguidores: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo cargar' }); }
});

app.put('/usuarios/toggle-seguir/:actual/:objetivo', verificarToken, async (req, res) => {
    try {
        const actual   = req.params.actual.toLowerCase();
        const objetivo = req.params.objetivo.toLowerCase();
        // Solo puedes seguir/dejar de seguir en tu nombre (antes cualquiera podía
        // inflar seguidores ajenos → verificación → requisito para cobrar)
        if (actual !== String(req.usuario || '').toLowerCase()) return res.status(403).json({ success: false, error: "Sin permiso" });
        if (actual === objetivo) return res.status(400).json({ success: false, error: "No puedes seguirte a ti mismo" });
        const [userActual, userObjetivo] = await Promise.all([
            Usuario.findOne({ usuario: actual }).select('siguiendo').lean(),
            Usuario.findOne({ usuario: objetivo }).select('_id').lean()
        ]);
        if (!userActual || !userObjetivo) return res.status(404).json({ success: false, error: "Usuario no encontrado" });
        const yaSigue = userActual.siguiendo?.includes(objetivo);
        if (yaSigue) {
            await Promise.all([
                Usuario.updateOne({ usuario: actual }, { $pull: { siguiendo: objetivo } }),
                Usuario.updateOne({ usuario: objetivo }, { $pull: { listaSeguidores: actual } })
            ]);
            res.json({ success: true, siguiendo: false });
        } else {
            await Promise.all([
                Usuario.updateOne({ usuario: actual }, { $addToSet: { siguiendo: objetivo } }),
                Usuario.updateOne({ usuario: objetivo }, { $addToSet: { listaSeguidores: actual } })
            ]);
            res.json({ success: true, siguiendo: true });
            Extras.evento(actual, 'seguir', objetivo);   // misiones
            // Notificar al usuario seguido + registrar evento en Nexa (fire & forget)
            crearNotif({
                destinatario: objetivo, tipo: 'seguidor', emisor: actual,
                mensaje: `@${actual} empezó a seguirte`
            });
            return;
        }
    } catch (err) {
        res.status(500).json({ success: false, error: "Error al actualizar" });
    }
});

// URL de imagen segura para avatar/portada: https, sin comillas, espacios ni < >
// (antes el avatar aceptaba cualquier texto y se insertaba con innerHTML → XSS).
function urlImagenSegura(u) {
    const v = String(u || '').trim();
    return v.length <= 600 && /^https:\/\/[^\s"'<>`\\]+$/i.test(v) ? v : null;
}
app.put('/usuarios/update-avatar', [verificarToken, body('avatarUrl').optional(), body('nuevaFoto').optional()], async (req, res) => {
    try {
        const raw = req.body.avatarUrl || req.body.nuevaFoto;
        if (!raw) return res.status(400).json({ success: false, error: 'URL de avatar requerida' });
        const avatarUrl = urlImagenSegura(raw);
        if (!avatarUrl) return res.status(400).json({ success: false, error: 'La URL debe empezar por https:// y no tener espacios ni comillas' });
        await Usuario.updateOne({ usuario: req.usuario.toLowerCase() }, { $set: { avatar: avatarUrl } });
        res.json({ success: true, avatar: avatarUrl });
    } catch (err) {
        logger.error(`Error en update-avatar: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al actualizar avatar' });
    }
});
// PUT /usuarios/update-banner — poner, cambiar o quitar ("") la portada del perfil
app.put('/usuarios/update-banner', verificarToken, async (req, res) => {
    try {
        const raw = req.body?.bannerUrl;
        if (typeof raw !== 'string') return res.status(400).json({ success: false, error: 'bannerUrl requerido ("" para quitar la portada)' });
        let banner = '';
        if (raw.trim()) {
            banner = urlImagenSegura(raw);
            if (!banner) return res.status(400).json({ success: false, error: 'La URL debe empezar por https:// y no tener espacios ni comillas' });
        }
        await Usuario.updateOne({ usuario: req.usuario.toLowerCase() }, { $set: { banner } });
        res.json({ success: true, banner });
    } catch (err) {
        logger.error(`Error en update-banner: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al actualizar la portada' });
    }
});

// ── Firma unificada: imágenes Y videos suben DIRECTO desde el navegador a Cloudinary ──
// Payload mínimo (solo JSON pequeño), sin límite de tamaño, sin multer, sin dependencias extra
app.get('/upload/sign', verificarToken, async (req, res) => {
    try {
        if (!(await Limites.permitir(`firma:${req.usuario}`, [[Limites.HORA, 60]]))) return res.status(429).json({ success: false, error: 'Demasiadas subidas seguidas. Espera un momento.' });
        const validFolders = ['avatars','banners','covers','thumbnails','videos'];
        const folder    = validFolders.includes(req.query.folder) ? req.query.folder : 'covers';
        const timestamp = Math.round(Date.now() / 1000);
        // Solo imágenes: la firma valía para cualquier archivo (HTML, video, ejecutables) en la cuenta de Cloudinary
        const params    = { timestamp, folder, allowed_formats: 'jpg,jpeg,png,webp,gif,heic,heif,avif' };
        const signature = cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET);
        logger.info(`[upload/sign] @${req.usuario} firma para: ${folder}`);
        res.json({
            signature,
            timestamp,
            api_key:    process.env.CLOUDINARY_API_KEY,
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
            folder,
            allowed_formats: params.allowed_formats
        });
    } catch (err) {
        logger.error(`Error en upload/sign: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error generando firma de subida' });
    }
});


app.put('/usuarios/update-bio', [verificarToken, body('bio').isLength({ max: 200 })], async (req, res) => {
    try {
        if (!validationResult(req).isEmpty() || typeof req.body.bio !== 'string') return res.status(400).json({ success: false, error: 'Biografía inválida (máximo 200 caracteres)' });
        await Usuario.updateOne({ usuario: req.usuario.toLowerCase() }, { $set: { bio: req.body.bio.trim() } });
        res.json({ success: true });
    } catch (err) {
        logger.error(`Error en update-bio: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al actualizar bio' });
    }
});

/**
 * Renombra a un usuario en TODAS las colecciones que guardan su nombre: cualquier
 * modelo con usuario/destinatario/creador/emisor/de/para (publicaciones, comentarios,
 * pagos, regalos y accesos, lives, notificaciones, mensajes…), sus seguidores y sus
 * misiones. Antes faltaban pagos y transacciones: el dinero retenido de regalos se
 * liberaba al nombre viejo y se perdía.
 */
async function cascadaNombre(oldName, newName, session) {
    const certificados = require('../modulos/academy/certificados');
    for (const [nombre, M] of Object.entries(mongoose.models)) {
        if (nombre === 'Usuario') continue;
        if (nombre === 'AcademyCertificado') {
            const cs = await M.find({ usuario: oldName }).session(session).lean();
            for (const c of cs) {
                const firma = certificados.renombrar(c, newName);
                await M.updateOne({ _id: c._id }, { $set: { usuario: newName, ...(firma ? { firma } : {}) } }, { session });
            }
            continue;
        }
        for (const campo of ['usuario', 'destinatario', 'creador', 'emisor', 'de', 'para', 'dueno']) {
            const t = M.schema.path(campo);
            if (t && t.instance === 'String') await M.updateMany({ [campo]: oldName }, { $set: { [campo]: newName } }, { session });
        }
        for (const campo of ['replyTo.de', 'fijado.de', 'fijado.por', 'ultimo.de', 'borradoPor']) {
            if (M.schema.path(campo)?.instance === 'String') await M.updateMany({ [campo]: oldName }, { $set: { [campo]: newName } }, { session });
        }
        for (const campo of ['baneados', 'ocultoPara', 'menciones']) {
            if (M.schema.path(campo)?.instance === 'Array') await M.updateMany({ [campo]: oldName }, { $set: { [campo + '.$[v]']: newName } }, { session, arrayFilters: [{ v: oldName }] });
        }
        if (M.schema.path('reacciones.u')) await M.updateMany({ 'reacciones.u': oldName }, { $set: { 'reacciones.$[r].u': newName } }, { session, arrayFilters: [{ 'r.u': oldName }] });
        if (M.schema.path('miembros.u')) await M.updateMany({ 'miembros.u': oldName }, { $set: { 'miembros.$[m].u': newName } }, { session, arrayFilters: [{ 'm.u': oldName }] });
    }
    await mongoose.connection.collection('misiones_progreso').updateMany({ usuario: oldName }, { $set: { usuario: newName } }, { session });
    await mongoose.connection.collection('stats_items').updateMany({ autor: oldName }, { $set: { autor: newName } }, { session });
    await mongoose.connection.collection('publicidad_pendiente').updateMany({ usuario: oldName }, { $set: { usuario: newName } }, { session });   // publicidad sin conciliar
    await require('../modulos/nexus/cuentaNexa').renombrar(oldName, newName, session);
    await Usuario.updateMany({ referidoPor: oldName }, { $set: { referidoPor: newName } }, { session });
    for (const campo of ['listaSeguidores', 'siguiendo', 'bloqueados']) {
        if (Usuario.schema.path(campo)) await Usuario.updateMany({ [campo]: oldName }, { $set: { [campo + '.$[v]']: newName } }, { session, arrayFilters: [{ v: oldName }] });
    }
}

app.put('/usuarios/update-username', [verificarToken, body('nuevoUsuario').trim().isLength({ min: 3, max: 20 }).matches(/^[a-z0-9_]+$/), body('password').notEmpty()], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, error: 'Nombre inválido (3-20 chars, solo letras minúsculas, números y _)' });
    try {
        const { nuevoUsuario, password } = req.body;
        const oldName = req.usuario.toLowerCase();
        const newName = nuevoUsuario.toLowerCase();
        if (newName === oldName) return res.status(400).json({ success: false, error: 'Ese ya es tu nombre de usuario' });
        const errNombre = errorNombreUsuario(newName);
        if (errNombre) return res.status(400).json({ success: false, error: errNombre });
        const usuario = await Usuario.findOne({ usuario: oldName });
        if (!usuario) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        if (!(await intentoPass(usuario))) return res.status(429).json({ success: false, error: 'Demasiados intentos. Espera 15 minutos.' });
        const passOk = await bcrypt.compare(password, usuario.password);
        if (!passOk) return res.status(401).json({ success: false, error: 'Contraseña incorrecta' });
        // Antes de 30 días solo se puede pagando Lurs (cambio inmediato)
        let precioNombre = 0;
        if (usuario.lastUsernameChange) {
            const diffDays = (Date.now() - new Date(usuario.lastUsernameChange).getTime()) / (1000 * 60 * 60 * 24);
            if (diffDays < 30) {
                const restante = Math.ceil(30 - diffDays);
                const cfgX = await Extras.config();
                if (!req.body.pagarUC || !cfgX.activo.nombre) return res.status(429).json({ success: false, code: 'NOMBRE_ESPERA', diasRestantes: restante, precioUC: cfgX.activo.nombre ? cfgX.precios.nombre : null,
                    error: `Debes esperar ${restante} día${restante !== 1 ? 's' : ''} más para cambiar tu nombre${cfgX.activo.nombre ? ` (o cámbialo ya por ${cfgX.precios.nombre} Lurs)` : ''}` });
                precioNombre = cfgX.precios.nombre;
            }
        }
        const existe = await Usuario.findOne({ usuario: newName }).select('_id').lean();
        if (existe) return res.status(409).json({ success: false, error: `El nombre @${newName} ya está en uso. Elige otro` });
        if (await NombresReservados.reservado(newName, usuario._id)) return res.status(409).json({ success: false, error: `El nombre @${newName} no está disponible. Elige otro` });
        const ref = 'nombre:' + crypto.randomBytes(16).toString('hex');
        let actualizado;
        // Cobro, identidad, historial y referencias se confirman juntos.
        await mongoose.connection.transaction(async session => {
            const actual = await Usuario.findOne({ _id: usuario._id, usuario: oldName, password: usuario.password }).session(session).lean();
            if (!actual || (actual.sesionVer || 0) !== (usuario.sesionVer || 0)) throw Object.assign(new Error('Tu cuenta cambió. Inicia sesión de nuevo.'), { status: 409 });
            if (await Usuario.exists({ usuario: newName }).session(session)) throw Object.assign(new Error('Ese nombre ya está en uso'), { status: 409 });
            if (precioNombre && !(await UCmod.cobrar(Usuario, oldName, precioNombre, { session })))
                throw Object.assign(new Error('Saldo insuficiente o cuenta restringida'), { status: 402 });
            actualizado = await Usuario.findOneAndUpdate({ _id: actual._id, usuario: oldName },
                { $set: { usuario: newName, lastUsernameChange: new Date() }, $inc: { sesionVer: 1 } }, { session, returnDocument: 'after' }).lean();
            if (!actualizado) throw Object.assign(new Error('La cuenta cambió durante la operación'), { status: 409 });
            await cascadaNombre(oldName, newName, session);
            await NombresReservados.reservar(oldName, actual._id, { session });
            await NombresReservados.liberar(newName, { session });
            if (precioNombre) await mongoose.models.LiveTx.create([{ tipo: 'compra', usuario: newName, monedas: precioNombre, usd: Math.round(precioNombre * UCmod.UC_USD * 100) / 100, planId: 'nombre', metodo: 'upcoins', ref, estado: 'completada', acreditada: true }], { session });
        });
        const nuevoToken = firmarToken(actualizado, req);
        logger.info(`[update-username] ${oldName} → ${newName} | Cascada completada`);
        res.json({ success: true, ...entregarSesion(req, res, nuevoToken, 'nuevoToken'), nuevoUsuario: newName });
    } catch (err) {
        const dup = mensajeDuplicado(err);
        if (dup) return res.status(409).json({ success: false, error: dup });
        logger.error(`Error en update-username: ${err.message}`);
        if (err.status) return res.status(err.status).json({ success: false, error: err.message });
        if (err.code === 20 || /Transaction numbers are only allowed|replica set/i.test(err.message)) return res.status(503).json({ success: false, error: 'El cambio de nombre no está disponible temporalmente. No se realizó el cobro.' });
        res.status(500).json({ success: false, error: 'No se pudo confirmar el cambio de nombre' });
    }
});

// Código al correo actual antes de cambiar la contraseña o el correo (como en recuperar contraseña)
app.post('/usuarios/codigo-cuenta', verificarToken, async (req, res) => {
    try {
        const r = await CodigoCuenta.emitir(req.usuario, String((req.body || {}).proposito || ''));
        if (!r.ok) return res.status(r.status || 400).json({ success: false, error: r.error });
        res.json({ success: true, email: r.email });
    } catch (err) {
        logger.error(`Error en codigo-cuenta: ${err.message}`);
        res.status(500).json({ success: false, error: 'No se pudo enviar el código' });
    }
});

app.put('/usuarios/update-email', [verificarToken, body('nuevoEmail').isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTS), body('password').notEmpty()], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, error: 'Email inválido' });
    try {
        const { nuevoEmail, password } = req.body;
        const usuario = await Usuario.findOne({ usuario: req.usuario.toLowerCase() });
        if (!usuario) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        if (!(await intentoPass(usuario))) return res.status(429).json({ success: false, error: 'Demasiados intentos. Espera 15 minutos.' });
        const passOk = await bcrypt.compare(password, usuario.password);
        if (!passOk) return res.status(401).json({ success: false, error: 'Contraseña incorrecta' });
        if (usuario.lastEmailChange) {
            const diffDays = (Date.now() - new Date(usuario.lastEmailChange).getTime()) / (1000 * 60 * 60 * 24);
            if (diffDays < 30) { const restante = Math.ceil(30 - diffDays); return res.status(429).json({ success: false, error: `Debes esperar ${restante} día${restante !== 1 ? 's' : ''} más para cambiar tu email` }); }
        }
        if (nuevoEmail.toLowerCase() === String(usuario.email || '').toLowerCase()) return res.status(400).json({ success: false, error: 'Ese ya es tu email actual' });
        // El email del dueño es la llave del panel: si cambiara, otra persona podría registrarse con él y quedarse con el control
        if (adminPanel.esOwnerEmail(usuario.email)) return res.status(403).json({ success: false, error: 'Esta cuenta es la del dueño: su email está ligado al panel de administración. Para cambiarlo, actualiza primero OWNER_EMAIL en el servidor.' });
        // Shield D-06: el email del dueño da el rol owner en el panel; nadie puede adoptarlo cambiando su email (el cambio no exige probar el buzón)
        if (adminPanel.esOwnerEmail(nuevoEmail)) return res.status(409).json({ success: false, error: 'Ese email ya está registrado en otra cuenta' });
        const existe = await Usuario.findOne({ email: nuevoEmail.toLowerCase() }).select('_id').lean();
        if (existe) return res.status(409).json({ success: false, error: 'Ese email ya está registrado en otra cuenta' });
        const cod = await CodigoCuenta.consumir(usuario._id, 'email', req.body.codigo);
        if (!cod.ok) return res.status(cod.status).json({ success: false, error: cod.error, code: cod.code, quedan: cod.quedan });
        const verifToken = crypto.randomBytes(32).toString('hex');
        // Cambiar el correo cierra las demás sesiones (sube sesionVer) y avisa al correo anterior.
        const emailAnterior = usuario.email;
        const act = await Usuario.findOneAndUpdate({ _id: usuario._id }, { $set: { email: nuevoEmail.toLowerCase(), lastEmailChange: new Date(), emailVerificado: false, emailVerifToken: require('../modulos/shield/tokens').guardar(verifToken), emailVerifExpires: new Date(Date.now() + 24 * 60 * 60 * 1000) }, $inc: { sesionVer: 1 } }, { returnDocument: 'after' }).lean();
        const nuevoToken = firmarToken(act, req);
        if (emailAnterior) sendEmail({ to: emailAnterior, subject: 'Tu correo de Lurveta cambió',
            html: `<p>Hola @${String(act.usuario).replace(/[^a-z0-9_.-]/gi, '')},</p><p>El correo de tu cuenta de Lurveta se cambió hace un momento. Se cerró la sesión en los demás dispositivos.</p><p>Si no fuiste tú, recupera tu contraseña y escríbenos a mr.m0onster@protonmail.com.</p>` }).catch(() => {});
        logger.info(`Usuario ${req.usuario} cambió su email`);
        Auditoria.evento('email cambiado', req.usuario, req.ip, 'pendiente de verificar');
        const verifLink = `${API_URL_SELF}/auth/verify-email/${verifToken}`;
        sendEmail({ to: nuevoEmail, subject: '✅ Verifica tu nuevo email en Lurveta', html: emailVerifTemplate(req.usuario.toLowerCase(), verifLink) }).catch(() => {});
        res.json({ success: true, ...entregarSesion(req, res, nuevoToken, 'nuevoToken'), mensaje: 'Email actualizado. Revisa tu bandeja para verificar el nuevo email.' });
    } catch (err) {
        const dup = mensajeDuplicado(err);
        if (dup) return res.status(409).json({ success: false, error: dup });
        logger.error(`Error en update-email: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al actualizar email' });
    }
});

app.put('/usuarios/update-password', [verificarToken, body('passwordActual').notEmpty(), body('nuevaPassword').isLength({ min: 8 })], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, error: 'La nueva contraseña debe tener al menos 8 caracteres' });
    try {
        const { passwordActual, nuevaPassword } = req.body;
        const usuario = await Usuario.findOne({ usuario: req.usuario.toLowerCase() });
        if (!usuario) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        if (!(await intentoPass(usuario))) return res.status(429).json({ success: false, error: 'Demasiados intentos. Espera 15 minutos.' });
        const passOk = await bcrypt.compare(passwordActual, usuario.password);
        if (!passOk) return res.status(401).json({ success: false, error: 'La contraseña actual es incorrecta' });
        if (await bcrypt.compare(nuevaPassword, usuario.password)) return res.status(400).json({ success: false, error: 'La nueva contraseña no puede ser igual a la actual' });
        const cod = await CodigoCuenta.consumir(usuario._id, 'password', req.body.codigo);
        if (!cod.ok) return res.status(cod.status).json({ success: false, error: cod.error, code: cod.code, quedan: cod.quedan });
        const hashed = await bcrypt.hash(nuevaPassword, 10);
        const actualizado = await Usuario.findOneAndUpdate(
            { _id: usuario._id, password: usuario.password },
            { $set: { password: hashed }, $inc: { sesionVer: 1, adminSesionVer: 1 } },   // también cierra sus sesiones del panel
            { returnDocument: 'after' }
        ).select('usuario email sesionVer').lean();
        if (!actualizado) return res.status(409).json({ success: false, error: 'La contraseña cambió. Vuelve a iniciar sesión.' });
        logger.info(`Usuario ${req.usuario} cambió su contraseña (otras sesiones cerradas)`);
        Auditoria.evento('contraseña cambiada', req.usuario, req.ip, 'otras sesiones cerradas');
        res.json({ success: true, ...entregarSesion(req, res, firmarToken(actualizado, req), 'token'), mensaje: 'Contraseña actualizada. Se cerró tu sesión en los demás dispositivos.' });
    } catch (err) {
        logger.error(`Error en update-password: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al actualizar contraseña' });
    }
});

app.put('/usuarios/update-social-links', [verificarToken, body('socialLinks').isArray({ max: 4 })], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, error: 'Máximo 4 links permitidos' });
    try {
        const cleaned = (req.body.socialLinks || []).filter(l => typeof l === 'string' && l.trim().length > 0).map(l => l.trim()).slice(0, 4);
        const invalid = cleaned.find(l => { try { const u = new URL(l); return !/^https?:\/\//i.test(l) || !/^https?:$/.test(u.protocol) || !!u.username || !!u.password || /[\s"'<>`\\]/.test(l) || l.length > 600; } catch (_) { return true; } });
        if (invalid) return res.status(400).json({ success: false, error: `URL inválida: ${invalid}` });
        await Usuario.updateOne({ usuario: req.usuario.toLowerCase() }, { $set: { socialLinks: cleaned } });
        res.json({ success: true });
    } catch (err) {
        logger.error(`Error en update-social-links: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error al guardar links' });
    }
});

    return { urlImagenSegura };
};
