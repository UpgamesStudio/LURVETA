/**
 * ══════════════════════════════════════════════════════════════════
 *  adminPanel.js — Autenticación y gobierno del panel de administración
 *
 *  • Dueño (owner): la(s) cuenta(s) cuyo email está en OWNER_EMAIL
 *    (variable OWNER_EMAIL en Railway). Tiene todo,
 *    gestiona el equipo y ve la auditoría. Nadie puede tocar su cuenta.
 *  • Sub-administradores: el dueño les asigna un ROL EXCLUSIVO (plantilla)
 *    o permisos a medida. Cada uno solo ve y solo puede usar su área.
 *
 *  Permisos (granulares):
 *    revision · contenido · comentarios · usuarios · sanciones ·
 *    anuncios · finanzas · estadisticas · sistema
 *
 *  Controles del dueño sobre cada miembro: pausar, acceso hasta una fecha,
 *  cerrar todas sus sesiones, quitarlo, y "pausar a todo el equipo"
 *  (emergencia). Las acciones sensibles de un sub-admin le llegan al dueño
 *  como notificación.
 *
 *  Login: email/usuario + contraseña de la cuenta (+ 2FA si está activo).
 *  ADMIN_PIN (variable de entorno) es la llave maestra de emergencia.
 *
 *  Lurveta Shield (banderas; sin ellas todo funciona como antes):
 *    ADMIN_JWT_SECRET            clave propia de las sesiones del panel (≥ 32 caracteres). Al
 *                                configurarla, las sesiones abiertas caducan y hay que volver a entrar.
 *    SHIELD_ADMIN_MFA=obligatorio  ninguna cuenta entra al panel sin 2FA activo.
 *    SHIELD_ADMIN_PIN=legado|2fa|off  'legado': el PIN solo basta (actual); '2fa': PIN + email
 *                                de una cuenta dueña + su código 2FA (sustituye la contraseña, no el
 *                                segundo factor); 'off': sin llave maestra. Con MFA obligatorio,
 *                                'legado' se trata como '2fa'.
 *
 *  La sesión es un JWT de 8 h; el rol se relee de la BD en cada petición
 *  (caché 15 s). Todo cambio queda en adminlogs (180 días).
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const crypto   = require('crypto');
const os       = require('os');
const mongoose = require('mongoose');
const jwt      = require('jsonwebtoken');
const bcrypt   = require('bcryptjs');
const nexusLLM = require('../modulos/nexus/llm');

const PERMISOS = {
    revision:     { nombre: 'Revisión',      desc: 'Aprobar o rechazar entradas, marcar enlaces online/caídos y limpiar reportes' },
    contenido:    { nombre: 'Contenido',     desc: 'Editar y eliminar entradas y videos' },
    comentarios:  { nombre: 'Comentarios',   desc: 'Moderar y eliminar comentarios' },
    usuarios:     { nombre: 'Usuarios',      desc: 'Ver cuentas, verificación, lista negra y notas' },
    sanciones:    { nombre: 'Sanciones',     desc: 'Suspender y eliminar cuentas' },
    anuncios:     { nombre: 'Anuncios',      desc: 'Enviar notificaciones a la comunidad' },
    finanzas:     { nombre: 'Finanzas',      desc: 'Pagos, Lurs, Premium, ventas y tarjetas' },
    estadisticas: { nombre: 'Estadísticas',  desc: 'Inicio con métricas, gráficos y rankings' },
    sistema:      { nombre: 'Sistema',       desc: 'API Test, diagnóstico y caché' },
    academy:      { nombre: 'Academy',       desc: 'Cursos, sesiones, importación, proyectos y certificados de Lurveta Academy' },
};
const CLAVES = Object.keys(PERMISOS);

// Roles exclusivos listos para asignar. "personalizado" = permisos a mano.
const ROLES = {
    revisor:     { nombre: 'Revisor',              icono: '🔍', permisos: ['revision'] },
    editor:      { nombre: 'Editor de contenido',  icono: '✏️', permisos: ['revision', 'contenido'] },
    moderador:   { nombre: 'Moderador',            icono: '🧹', permisos: ['comentarios'] },
    soporte:     { nombre: 'Soporte de usuarios',  icono: '🎧', permisos: ['usuarios'] },
    seguridad:   { nombre: 'Seguridad',            icono: '🛡️', permisos: ['usuarios', 'sanciones'] },
    tesorero:    { nombre: 'Tesorero',             icono: '💰', permisos: ['finanzas'] },
    comunicador: { nombre: 'Comunicación',         icono: '📢', permisos: ['anuncios'] },
    analista:    { nombre: 'Analista',             icono: '📊', permisos: ['estadisticas'] },
    tecnico:     { nombre: 'Técnico',              icono: '🛠️', permisos: ['sistema'] },
    admin:       { nombre: 'Administrador general', icono: '⭐', permisos: CLAVES.slice() },
    personalizado: { nombre: 'Personalizado',      icono: '🧩', permisos: null },
};

// Permisos de la primera versión (antes de los roles exclusivos)
const LEGADO = { contenido: ['revision', 'contenido', 'comentarios'], usuarios: ['usuarios', 'sanciones', 'anuncios'], finanzas: ['finanzas'], sistema: ['sistema'] };

const SESION_MS = 8 * 60 * 60 * 1000;
const ownerEmails = () => require('../modulos/dueno').correos();   // OWNER_EMAIL (el correo ya no está escrito en el código)
const esOwnerEmail = email => ownerEmails().includes(String(email || '').toLowerCase());

/**
 * Permisos que habilitan una ruta: array = basta con tener UNO;
 * 'owner' = solo el dueño; null = cualquier admin con sesión.
 */
function permisoRequerido(method, path) {
    if (/^\/admin\/(equipo|auditoria|empresa|nexa\/reportes)/.test(path)) return 'owner';   // Empresa: finanzas reales, caja y respaldo completo · lo que escribe la gente al reportar un fallo de Nexa
    if (/^\/admin\/auth/.test(path)) return null;
    // Lurveta Academy: el contenido es de «academy»; el dinero (reembolsos, estados de compra, cortesías) de «finanzas»
    if (/^\/admin\/academy\/(compras\/|cortesia)/.test(path) && method !== 'GET') return ['finanzas'];
    if (/^\/admin\/academy\/compras/.test(path)) return ['academy', 'finanzas'];
    if (/^\/admin\/academy/.test(path)) return ['academy'];
    if (/^\/admin\/nexus\/(briefing|chat)/.test(path)) return null;   // cada admin ve solo sus áreas
    if (/^\/admin\/nexus\/(buscar|buscador)/.test(path)) return ['revision', 'contenido', 'estadisticas'];   // descubrir contenido para la comunidad
    if (/^\/admin\/nexa\/(agente|decisiones)/.test(path)) return ['revision', 'contenido'];   // Nexa · Agente; cambiar el reglamento lo limita la propia ruta al dueño
    if (/^\/admin\/sistema\/anuncio/.test(path)) return ['anuncios'];
    if (/^\/admin\/(sistema|cache)/.test(path)) return ['sistema'];
    if (/^\/admin\/informes/.test(path)) return ['estadisticas', 'finanzas'];   // el informe mensual (pagos y equipo solo salen con su permiso)
    if (/^\/(admin\/stats|analytics\/admin)/.test(path)) return ['estadisticas'];
    if (/^\/admin\/panel\/vivo$/.test(path)) return ['estadisticas'];   // cifras en vivo del Inicio (las mismas que lee el MCP)
    if (/^\/admin\/business\/archivos\/autoprueba$/.test(path)) return method === 'GET' ? ['estadisticas', 'sistema', 'sanciones'] : ['sistema', 'sanciones'];   // autoprueba de la subida: no toca datos de nadie
    if (method === 'GET' && /^\/admin\/finanzas\/economia/.test(path)) return ['finanzas', 'estadisticas'];
    if (/^\/admin\/(finanzas|payments-pending)/.test(path)) return ['finanzas'];
    if (/^\/admin\/live/.test(path)) return method === 'GET' ? ['finanzas', 'sanciones', 'estadisticas'] : ['sanciones'];
    if (/^\/admin\/users\/(ajustar-saldo|[^/]+\/reset-saldo)/.test(path)) return ['finanzas'];
    if (/^\/admin\/users\/suspender/.test(path)) return ['sanciones'];
    if (/^\/admin\/users\/[^/]+\/items$/.test(path)) return ['sanciones'];
    if (method === 'DELETE' && /^\/auth\/users\//.test(path)) return ['sanciones'];
    if (method === 'GET' && /^\/(auth\/users|admin\/users\/detalle)/.test(path)) return ['usuarios', 'sanciones', 'finanzas'];
    if (/^\/(admin\/users|auth\/users|auth\/admin|admin\/fraud|admin\/nexus)/.test(path)) return ['usuarios'];
    if (/^\/comentarios/.test(path)) return ['comentarios'];
    if (/^\/admin\/moderacion/.test(path)) return ['comentarios', 'contenido', 'sanciones'];
    if (/^\/admin\/blogs/.test(path)) return method === 'GET' ? ['revision', 'contenido', 'sanciones'] : ['contenido', 'sanciones'];   // Lurveta Blogs: reportados y suspensiones
    if (/^\/admin\/seguridad/.test(path)) return ['sanciones'];   // incidentes de cero tolerancia (datos personales para autoridades)
    if (/^\/admin\/business\/(planes|espacios\/[^/]+\/plan)/.test(path) && method !== 'GET') return ['finanzas'];   // catálogo de planes y asignaciones: condiciones comerciales
    if (/^\/admin\/business\/facturacion-retenida/.test(path)) return ['finanzas'];   // evidencia financiera retenida de espacios eliminados
    if (/^\/admin\/business/.test(path)) return method === 'GET' ? ['usuarios', 'sanciones', 'estadisticas', 'finanzas'] : ['sanciones'];   // espacios Business: ver / suspender
    if (method === 'DELETE' && /^\/items\//.test(path)) return ['contenido'];
    if (/^\/(admin\/items|items\/|admin\/links)/.test(path)) return ['revision', 'contenido'];
    return ['sistema'];
}

// Quien solo tiene "revision" no puede editar textos/enlaces ni borrar
function limiteRevision(req) {
    if (req.method === 'PUT' && /^\/admin\/items\/bulk-action$/.test(req.path))
        return req.body?.action === 'eliminar' ? 'Eliminar entradas requiere el permiso "Contenido"' : null;
    if (req.method === 'PUT' && /^\/admin\/items\/[^/]+$/.test(req.path)) {
        const extra = Object.keys(req.body || {}).filter(k => !['status', 'linkStatus', 'reportes', 'motivo', 'esperado', 'comprobaciones', 'resolverReportes'].includes(k));
        return extra.length ? 'Tu rol solo permite cambiar el estado de las entradas' : null;
    }
    return null;
}

// Acciones de un sub-admin que se notifican al dueño
const SENSIBLES = [
    [/\/admin\/business\/espacios\/[^/]+\/(suspender|reactivar)/, 'cambió el estado de un espacio Business'],
    [/\/admin\/business\/archivos\/[^/]+\/aprobar/, 'aprobó un archivo alojado'], [/\/admin\/business\/archivos\/[^/]+\/rechazar/, 'rechazó o retiró un archivo alojado'],
    [/\/admin\/business\/archivos\/[^/]+\/muestra/, 'pidió el enlace para revisar un archivo alojado'],
    [/\/admin\/business\/espacios\/[^/]+\/plan/, 'cambió el plan de un espacio Business'], [/facturacion-retenida/, 'consultó la facturación retenida de espacios Business eliminados'], [/\/admin\/business\/planes/, 'cambió el catálogo de planes Business'],
    [/DELETE \/auth\/users/, 'eliminó una cuenta'], [/DELETE \/admin\/users\/[^/]+\/items/, 'borró todas las publicaciones de un usuario'],
    [/suspender/, 'cambió la suspensión de una cuenta'], [/ajustar-saldo|reset-saldo/, 'ajustó un saldo'], [/usuarios\/[^/]+\/upcoins/, 'ajustó los Lurs de una cuenta'], [/usuarios\/[^/]+\/premium/, 'cambió el Premium de una cuenta'],
    [/PUT \/admin\/finanzas\/extras/, 'cambió precios o funciones de los extras de Lurs'],
    [/procesar-pago/, 'marcó un pago como enviado'], [/datos-cobro/, 'consultó los datos de cobro (PayPal o Mercado Pago) de un usuario'], [/rechazar-pago/, 'rechazó un pago'], [/DELETE \/admin\/finanzas\/tarjetas/, 'eliminó una tarjeta'],
    [/anuncio/, 'envió un anuncio'], [/bulk-action/, 'hizo una acción masiva'],
];

// Shield D-12: la frase del respaldo cifrado quedaba en claro en adminlogs (la clave «frase» no estaba en la lista) y
// los secretos anidados ({ datos: { password } }) también pasaban. Ahora se omite por nombre a cualquier profundidad.
const SENSIBLE = /pass|pin|token|secret|frase|clave|codigo|key|cvv|formData/i;
function redactar(v, prof = 0) {
    if (typeof v === 'string') return v.length > 120 ? v.slice(0, 120) + '…' : v;
    if (!v || typeof v !== 'object') return v;
    if (prof > 4) return '…';
    if (Array.isArray(v)) return v.slice(0, 20).map(x => redactar(x, prof + 1));
    return Object.fromEntries(Object.entries(v).filter(([k]) => !SENSIBLE.test(k)).map(([k, x]) => [k, redactar(x, prof + 1)]));
}
function limpiarBody(body) {
    if (!body || typeof body !== 'object') return '';
    const s = JSON.stringify(redactar(body));
    return s === '{}' ? '' : s.slice(0, 600);
}

const escHtml = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function normalizarPermisos(u) {
    const base = (u.adminPermisos || []);
    const lista = u.adminPermisosV >= 2 ? base : base.flatMap(p => LEGADO[p] || [p]).concat(base.length ? ['estadisticas'] : []);
    return [...new Set(lista)].filter(p => CLAVES.includes(p));
}

const Limites = require('../modulos/limites');
function registrar(app, { Usuario, Juego, Comentario, Notificacion, Pago, JWT_SECRET, logger, twoFactor, authLimiter }) {
    const ADMIN_SECRET = process.env.ADMIN_JWT_SECRET || JWT_SECRET + '_ADMIN';
    if (process.env.ADMIN_JWT_SECRET && process.env.ADMIN_JWT_SECRET.length < 32) throw new Error('ADMIN_JWT_SECRET debe tener al menos 32 caracteres');
    if (!process.env.ADMIN_JWT_SECRET && process.env.NODE_ENV === 'production') logger.warn('[shield] ADMIN_JWT_SECRET no configurado: las sesiones del panel se firman con una clave derivada de JWT_SECRET');
    const mfaObligatorio = () => process.env.SHIELD_ADMIN_MFA === 'obligatorio';
    const modoPin = () => {
        const m = ['legado', '2fa', 'off'].includes(process.env.SHIELD_ADMIN_PIN) ? process.env.SHIELD_ADMIN_PIN : 'legado';
        return m === 'legado' && mfaObligatorio() ? '2fa' : m;
    };
    const verificarJWT = token => jwt.verify(token, ADMIN_SECRET, { algorithms: ['HS256'] });
    const cookies = require('../modulos/cookiesSesion');
    const tokenAdmin = req => {
        if (req.headers['x-admin-token']) return req.headers['x-admin-token'];
        if (!cookies.solicita(req)) return undefined;
        const token = cookies.leer(req, 'admin');
        // Una cookie compartida por pestañas nunca debe cambiar la identidad administrativa
        // silenciosamente. El jti del marcador no autentica: el JWT aún se verifica normalmente.
        const esperado = req.get('x-lurveta-session-id');
        try { return token && esperado && jwt.decode(token)?.jti === esperado ? token : undefined; }
        catch (_) { return undefined; }
    };
    function entregarAdmin(req, res, sesion) {
        if (!cookies.solicita(req)) return sesion;
        cookies.escribir(req, res, 'admin', sesion.adminToken, SESION_MS / 1000, req.body?.recordar !== false);
        return { sesionCookie: true, sesionId: jwt.decode(sesion.adminToken).jti, expiraEn: sesion.expiraEn, expiresIn: sesion.expiresIn };
    }

    const AdminLog = mongoose.models.AdminLog || mongoose.model('AdminLog', new mongoose.Schema({
        admin:   { type: String, index: true },
        rol:     String,
        accion:  String,          // "PUT /admin/items/…"
        objetivo:{ type: String, default: '' },
        detalle: { type: String, default: '' },
        estado:  Number,
        ip:      String,
        fecha:   { type: Date, default: Date.now, index: true, expires: 180 * 24 * 60 * 60 },
    }, { collection: 'adminlogs' }));

    const registrarLog = require('../modulos/shield/auditoria').registrar;   // numerado y sellado (evidencia de manipulación)

    // jti de sesiones cerradas con "Salir" (las demás caducan a las 8 h o
    // al subir adminSesionVer desde "Cerrar sesiones")
    const Revocada = mongoose.models.AdminSesionRevocada || mongoose.model('AdminSesionRevocada', new mongoose.Schema({
        _id: String, expira: { type: Date, expires: 0 },
    }, { collection: 'admin_sesiones_revocadas' }));
    // La revocación se consulta en cada petición; un reinicio o una segunda instancia no recuperan un token cerrado.

    // Rol actual de una cuenta, cacheado 15 s para no ir a la BD en cada clic
    const cacheRol = new Map();
    async function rolDe(usuario) {
        const c = cacheRol.get(usuario);
        if (c && Date.now() - c.t < 15000) return c.v;
        const u = await Usuario.findOne({ usuario })
            .select('usuario email adminRol adminPermisos adminPermisosV adminPausado adminHasta adminSesionVer suspendido').lean();
        let v = null;
        if (u && esOwnerEmail(u.email)) v = { usuario: u.usuario, email: u.email, rol: 'owner', permisos: CLAVES.slice(), ver: u.adminSesionVer || 0 };
        else if (u && u.adminRol) {
            let bloqueo = null;
            if (u.suspendido) bloqueo = 'Tu cuenta está suspendida';
            else if (u.adminPausado) bloqueo = 'El dueño pausó tu acceso al panel';
            else if (u.adminHasta && new Date(u.adminHasta) < new Date()) bloqueo = 'Tu acceso temporal al panel terminó';
            v = bloqueo ? { bloqueo } : { usuario: u.usuario, email: u.email, rol: u.adminRol, permisos: normalizarPermisos(u), ver: u.adminSesionVer || 0, hasta: u.adminHasta || null };
        }
        cacheRol.set(usuario, { v, t: Date.now() });
        return v;
    }
    const olvidarRol = usuario => cacheRol.delete(usuario);

    function firmarSesion(adm) {
        const jti = crypto.randomBytes(12).toString('hex');
        const adminToken = jwt.sign({ adm: adm.usuario, rol: adm.rol, jti, v: adm.ver || 0 }, ADMIN_SECRET, { expiresIn: '8h' });
        return { adminToken, expiresIn: '8h', expiraEn: Date.now() + SESION_MS };
    }

    // Devuelve { admin } o { status, error }
    async function sesionDesdeToken(token) {
        if (!token) return { status: 401, error: 'Panel admin: inicia sesión' };
        let p;
        try { p = verificarJWT(token); }
        catch (e) { return { status: 401, error: e.name === 'TokenExpiredError' ? 'Sesión admin expirada' : 'Sesión admin inválida' }; }
        if (!p.adm || (p.jti && await Revocada.exists({ _id: p.jti }))) return { status: 401, error: 'Sesión admin cerrada' };
        if (p.adm === '__pin__' && modoPin() !== 'legado') return { status: 401, error: 'Sesión admin cerrada' };   // sesión de PIN solo vale en modo legado
        if (p.adm === '__pin__') return { admin: { usuario: 'llave-maestra', rol: 'owner', permisos: CLAVES.slice(), jti: p.jti, exp: p.exp } };
        const r = await rolDe(p.adm);
        if (!r) return { status: 401, error: 'Tu cuenta ya no tiene acceso al panel' };
        if (r.bloqueo) return { status: 401, error: r.bloqueo };
        if ((p.v || 0) !== r.ver) return { status: 401, error: 'Tu sesión fue cerrada. Vuelve a entrar.' };
        return { admin: { ...r, jti: p.jti, exp: p.exp } };
    }

    // Un sub-admin no puede tocar al dueño ni a otros administradores
    async function objetivoProtegido(req) {
        const m = req.path.match(/^\/(?:admin\/users\/(?:ajustar-saldo\/|lista-negra\/|notas\/|suspender\/)?|admin\/finanzas\/usuarios\/|auth\/users\/|auth\/admin\/verificacion\/)([^/]+)/);
        if (!m) return false;
        const id = m[1];
        const q = mongoose.isValidObjectId(id) ? { _id: id } : { usuario: String(id).toLowerCase() };
        const t = await Usuario.findOne(q).select('email adminRol').lean();
        return !!t && (esOwnerEmail(t.email) || !!t.adminRol);
    }

    // Dueños a los que avisar (caché 10 min)
    let duenos = { lista: [], t: 0 };
    async function nombresDueno() {
        if (Date.now() - duenos.t < 600000) return duenos.lista;
        const l = await Usuario.find({ email: { $in: ownerEmails() } }).select('usuario').lean();
        duenos = { lista: l.map(u => u.usuario), t: Date.now() };
        return duenos.lista;
    }
    async function avisarDueno(adm, accion, objetivo) {
        const m = SENSIBLES.find(([r]) => r.test(accion)); if (!m) return;
        const destino = await nombresDueno();
        const obj = objetivo && !/^[a-f\d]{24}(,|$)/i.test(objetivo) ? ' · ' + objetivo : '';
        const txt = escHtml(`🛡️ @${adm.usuario} (${ROLES[adm.rol]?.nombre || adm.rol}) ${m[1]}${obj}. Revísalo en Auditoría.`);
        await Notificacion.insertMany(destino.map(d => ({ destinatario: d, tipo: 'sistema', emisor: adm.usuario, itemTitle: 'Equipo', mensaje: txt, leida: false, fecha: new Date() })));
    }

    const verificarAdmin = async (req, res, next) => {
        try {
            const s = await sesionDesdeToken(tokenAdmin(req));
            if (!s.admin) return res.status(s.status).json({ success: false, error: s.error });
            const adm = s.admin;
            const negar = (error, extra = {}) => {
                if (req.method !== 'GET') registrarLog({ admin: adm.usuario, rol: adm.rol, accion: `BLOQUEADO ${req.method} ${req.path}`, detalle: error, estado: 403, ip: req.ip });
                return res.status(403).json({ success: false, error, ...extra });
            };
            const req_ = permisoRequerido(req.method, req.path);
            if (adm.rol !== 'owner') {
                if (req_ === 'owner') return negar('Solo el dueño puede hacer esto');
                if (Array.isArray(req_) && !req_.some(p => adm.permisos.includes(p)))
                    return negar(`Tu rol no incluye: ${req_.map(p => PERMISOS[p]?.nombre || p).join(' o ')}`, { permiso: req_ });
                if (!adm.permisos.includes('contenido')) { const lim = limiteRevision(req); if (lim) return negar(lim); }
                if (req.method !== 'GET' && await objetivoProtegido(req))
                    return negar('No puedes modificar al dueño ni a otros administradores');
            }

            req.admin = adm;
            if (req.method !== 'GET') {
                res.on('finish', () => {
                    const accion = `${req.method} ${req.path}`;
                    const objetivo = Object.values(req.params || {}).join(',').slice(0, 80);
                    registrarLog({ admin: adm.usuario, rol: adm.rol, accion, objetivo, detalle: limpiarBody(req.body), estado: res.statusCode, ip: req.ip });
                    if (adm.rol !== 'owner' && res.statusCode < 400) avisarDueno(adm, accion, objetivo).catch(() => {});
                });
            }
            next();
        } catch (e) {
            logger.error(`[verificarAdmin] ${e.message}`);
            res.status(500).json({ success: false, error: 'Error verificando sesión admin' });
        }
    };

    // ── Suspensión de cuentas (bloquea login y peticiones con token) ──
    const suspendidos = new Set();
    async function recargarSuspendidos() {
        try {
            const l = await Usuario.find({ suspendido: true }).select('usuario').lean();
            suspendidos.clear(); l.forEach(u => suspendidos.add(u.usuario));
        } catch (_) { /* BD aún no conectada */ }
    }
    mongoose.connection.on('connected', recargarSuspendidos);
    if (mongoose.connection.readyState === 1) recargarSuspendidos();
    setInterval(recargarSuspendidos, 5 * 60 * 1000).unref();

    // El detalle del error va al registro; al navegador, un mensaje que no describe el servidor por dentro
    const fallo = (res, req, e) => { logger.error(`[admin] ${req.method} ${String(req.path).replace(/[\r\n\u2028\u2029]/g, '')}: ${String(e.message).replace(/[\r\n\u2028\u2029]/g, ' ')}`); res.status(500).json({ success: false, error: 'No se pudo completar. Inténtalo de nuevo.' }); };
    const infoAdmin = a => ({ usuario: a.usuario, email: a.email || '', rol: a.rol, rolNombre: a.rol === 'owner' ? 'Dueño' : (ROLES[a.rol]?.nombre || a.rol), permisos: a.permisos, hasta: a.hasta || null });

    // ══════════════ AUTH ══════════════
    app.use('/admin/auth/login', authLimiter);

    app.post('/admin/auth/login', async (req, res) => {
        const ip = req.ip;
        try {
            const { email, password, pin, token2fa } = req.body || {};

            if (pin) {
                const modo = modoPin();
                if (modo === 'off') return res.status(403).json({ success: false, error: 'La llave maestra está desactivada' });
                // Tope global de la llave maestra (además del límite por IP): un ataque repartido entre muchas IP no tenía freno
                if (!(await Limites.reservar('adminpin', 15 * Limites.MIN, 10))) return res.status(429).json({ success: false, error: 'Demasiados intentos con la llave maestra. Espera 15 minutos.' });
                const PIN = (process.env.ADMIN_PIN || '').trim();
                const ok = PIN.length >= 8 && crypto.timingSafeEqual(
                    crypto.createHash('sha256').update(String(pin)).digest(),
                    crypto.createHash('sha256').update(PIN).digest());
                if (!ok) {
                    logger.warn(`Intento de PIN admin fallido - IP: ${ip}`);
                    return res.status(401).json({ success: false, error: PIN ? 'PIN incorrecto' : 'La llave maestra no está configurada (ADMIN_PIN)' });
                }
                if (modo === 'legado') {
                    registrarLog({ admin: 'llave-maestra', rol: 'owner', accion: 'LOGIN pin', estado: 200, ip });
                    return res.json({ success: true, ...entregarAdmin(req, res, firmarSesion({ usuario: '__pin__', rol: 'owner' })), admin: infoAdmin({ usuario: 'llave-maestra', rol: 'owner', permisos: CLAVES }) });
                }
                // '2fa': el PIN sustituye la contraseña de una cuenta dueña, nunca su segundo factor.
                // Un único mensaje para todo fallo: no revela qué cuentas existen ni cuáles tienen 2FA.
                const malo = () => { logger.warn(`[shield] llave maestra rechazada en el segundo paso - IP: ${ip}`); return res.status(401).json({ success: false, error: 'Llave maestra: escribe el email de una cuenta dueña y su código 2FA', require2FA: true }); };
                const correo = String(email || '').toLowerCase().trim();
                if (!esOwnerEmail(correo) || typeof token2fa !== 'string' || !token2fa.trim()) return malo();
                const dueno = await Usuario.findOne({ email: correo }).select('usuario').lean();
                if (!dueno || !(await twoFactor.tieneActivo(dueno.usuario)) || !(await twoFactor.verificar(dueno.usuario, token2fa.slice(0, 16))).ok) return malo();
                olvidarRol(dueno.usuario);
                const adm = await rolDe(dueno.usuario);
                if (!adm || adm.rol !== 'owner') return malo();
                registrarLog({ admin: adm.usuario, rol: 'owner', accion: 'LOGIN pin+2fa', estado: 200, ip });
                logger.warn(`[shield] ALERTA: acceso al panel con la llave maestra (+2FA) como @${adm.usuario} - IP: ${ip}`);
                return res.json({ success: true, ...entregarAdmin(req, res, firmarSesion(adm)), admin: infoAdmin(adm) });
            }

            const id = String(email || '').toLowerCase().trim();
            if (!id || !password) return res.status(400).json({ success: false, error: 'Escribe tu email y contraseña' });
            const u = await Usuario.findOne({ $or: [{ email: id }, { usuario: id }] }).select('usuario email password');
            if (u && !(await Limites.reservar(`adminlogin:${u._id}`, 15 * Limites.MIN, 10))) return res.status(429).json({ success: false, error: 'Demasiados intentos en esta cuenta. Espera 15 minutos.' });
            const valida = u && await bcrypt.compare(String(password), u.password);
            if (!valida) {
                logger.warn(`Login admin fallido (${id}) - IP: ${ip}`);
                return res.status(401).json({ success: false, error: 'Email o contraseña incorrectos' });
            }
            olvidarRol(u.usuario);
            const adm = await rolDe(u.usuario);
            if (!adm || adm.bloqueo) {
                registrarLog({ admin: u.usuario, rol: '', accion: 'LOGIN denegado', detalle: adm?.bloqueo || 'sin rol', estado: 403, ip });
                return res.status(403).json({ success: false, error: adm?.bloqueo || 'Tu cuenta no tiene acceso al panel de administración' });
            }
            const con2fa = await twoFactor.tieneActivo(u.usuario);
            if (!con2fa && mfaObligatorio()) {
                registrarLog({ admin: adm.usuario, rol: adm.rol, accion: 'LOGIN denegado', detalle: 'sin 2FA', estado: 403, ip });
                return res.status(403).json({ success: false, code: 'ADMIN_MFA_REQUERIDO', error: 'El panel exige verificación en dos pasos: actívala en los ajustes de tu cuenta y vuelve a entrar' });
            }
            if (!con2fa) logger.warn(`[shield] @${adm.usuario} (${adm.rol}) entró al panel sin 2FA`);
            if (con2fa) {
                if (!token2fa) return res.status(401).json({ success: false, error: 'Escribe tu código 2FA', require2FA: true });
                const chk = await twoFactor.verificar(u.usuario, token2fa);
                if (!chk.ok) return res.status(401).json({ success: false, error: chk.error || 'Código 2FA incorrecto', require2FA: true });
            }
            Limites.reiniciar(`adminlogin:${u._id}`, 15 * Limites.MIN).catch(() => {});
            registrarLog({ admin: adm.usuario, rol: adm.rol, accion: 'LOGIN', estado: 200, ip });
            logger.info(`Sesión admin: @${adm.usuario} (${adm.rol}) - IP: ${ip}`);
            res.json({ success: true, ...entregarAdmin(req, res, firmarSesion(adm)), admin: infoAdmin(adm) });
        } catch (e) {
            logger.error(`[admin login] ${e.message}`);
            res.status(500).json({ success: false, error: 'Error al iniciar sesión' });
        }
    });

    app.get('/admin/auth/verify', async (req, res) => {
        try {
            const s = await sesionDesdeToken(tokenAdmin(req));
            if (!s.admin) return res.status(s.status).json({ success: false, error: s.error });
            res.json({ success: true, message: 'Sesión activa' });
        } catch (e) { logger.error('[admin] verificar sesión: ' + e.message); res.status(503).json({ success: false, error: 'No se pudo comprobar la sesión' }); }
    });

    app.get('/admin/auth/me', verificarAdmin, (req, res) => {
        res.json({ success: true, admin: { ...infoAdmin(req.admin), expiraEn: req.admin.exp ? req.admin.exp * 1000 : null }, permisos: PERMISOS });
    });

    // ── Segundo paso (2FA) de MI cuenta, desde el panel. Voluntario: cada quien lo enciende y lo apaga. Encenderlo pide la
    // contraseña (una sesión abierta no basta para ponerle un código a la cuenta); apagarlo y renovar los códigos, un código.
    const mi2fa = fn => [verificarAdmin, async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (req.admin.usuario === 'llave-maestra') return res.status(400).json({ success: false, error: 'Entra con tu cuenta para configurar tu segundo paso' });
        try {
            const r = await fn(req, req.admin.usuario);
            res.status(r.status || (r.ok === false ? 400 : 200)).json({ success: r.ok !== false, ...r, status: undefined });
        } catch (e) { logger.error(`[admin 2fa] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo completar. Inténtalo de nuevo.' }); }
    }];
    const codigo2fa = req => String(req.body?.token2fa || '').replace(/\s/g, '').slice(0, 16);
    app.get('/admin/auth/2fa', ...mi2fa((req, u) => twoFactor.estado(u)));
    app.post('/admin/auth/2fa/iniciar', ...mi2fa(async (req, u) => {
        if (!(await Limites.reservar(`admin2fa:${u}`, 15 * Limites.MIN, 10))) return { ok: false, status: 429, error: 'Demasiados intentos. Espera 15 minutos.' };
        const cuenta = await Usuario.findOne({ usuario: u }).select('password').lean();
        if (!cuenta || !(await bcrypt.compare(String(req.body?.password || ''), cuenta.password))) return { ok: false, error: 'Esa no es tu contraseña' };
        const { ok, error, secret, qrUrl, backupCodes } = await twoFactor.iniciarSetup(u, u);
        return ok === false ? { ok, error } : { clave: secret, enlace: qrUrl, respaldo: backupCodes };
    }));
    app.post('/admin/auth/2fa/confirmar', ...mi2fa((req, u) => twoFactor.confirmarActivacion(u, codigo2fa(req))));
    app.post('/admin/auth/2fa/respaldo', ...mi2fa(async (req, u) => {
        if (!(await twoFactor.tieneActivo(u))) return { ok: false, error: 'Tu segundo paso está apagado' };
        const r = await twoFactor.regenerarBackupCodes(u, codigo2fa(req));
        return r.ok ? { respaldo: r.backupCodes } : r;
    }));
    app.post('/admin/auth/2fa/apagar', ...mi2fa((req, u) => twoFactor.desactivar(u, codigo2fa(req))));

    app.post('/admin/auth/logout', async (req, res) => {
        let p;
        if (cookies.solicita(req) && cookies.leer(req, 'admin') && !tokenAdmin(req)) return res.status(409).json({ success: false, error: 'La sesión de esta pestaña cambió; vuelve a entrar' });
        try { p = verificarJWT(tokenAdmin(req) || ''); } catch (_) { if (cookies.solicita(req)) cookies.borrar(req, res, 'admin'); return res.json({ success: true, message: 'Sesión cerrada' }); }
        try {
            if (p.jti) await Revocada.updateOne({ _id: p.jti }, { $setOnInsert: { expira: new Date(p.exp * 1000) } }, { upsert: true });
            registrarLog({ admin: p.adm === '__pin__' ? 'llave-maestra' : p.adm, rol: p.rol, accion: 'LOGOUT', estado: 200, ip: req.ip });
            if (cookies.solicita(req)) cookies.borrar(req, res, 'admin');
            res.json({ success: true, message: 'Sesión cerrada' });
        } catch (e) {
            logger.error('[admin] no se pudo persistir la revocación: ' + e.message);
            res.status(503).json({ success: false, error: 'No se pudo revocar la sesión en el servidor' });
        }
    });

    // ══════════════ EQUIPO (solo dueño) ══════════════
    app.get('/admin/equipo', verificarAdmin, async (req, res) => {
        try {
            const lista = await Usuario.find({ $or: [{ adminRol: { $nin: ['', null] } }, { email: { $in: ownerEmails() } }] })
                .select('usuario email avatar adminRol adminPermisos adminPermisosV adminDesde adminPor adminPausado adminHasta ultimoLogin suspendido').lean();
            const ultimos = await AdminLog.aggregate([
                { $match: { admin: { $in: lista.map(u => u.usuario) } } },
                { $group: { _id: '$admin', ultima: { $max: '$fecha' }, acciones: { $sum: 1 } } },
            ]);
            const act = Object.fromEntries(ultimos.map(x => [x._id, x]));
            res.json({
                success: true, permisos: PERMISOS, roles: ROLES,
                equipo: lista.map(u => {
                    const owner = esOwnerEmail(u.email);
                    return {
                        usuario: u.usuario, email: u.email, avatar: u.avatar || '',
                        rol: owner ? 'owner' : u.adminRol,
                        rolNombre: owner ? 'Dueño' : (ROLES[u.adminRol]?.nombre || u.adminRol),
                        permisos: owner ? CLAVES : normalizarPermisos(u),
                        desde: u.adminDesde || null, por: u.adminPor || '', ultimoLogin: u.ultimoLogin || null,
                        ultimaAccion: act[u.usuario]?.ultima || null, acciones: act[u.usuario]?.acciones || 0,
                        pausado: !!u.adminPausado, hasta: u.adminHasta || null,
                        vencido: !!(u.adminHasta && new Date(u.adminHasta) < new Date()), suspendido: !!u.suspendido,
                    };
                }).sort((a, b) => (a.rol === 'owner' ? -1 : b.rol === 'owner' ? 1 : a.usuario.localeCompare(b.usuario))),
            });
        } catch (e) { fallo(res, req, e); }
    });

    // Asignar rol: { rol: <clave de ROLES>, permisos?: [...] (solo "personalizado"), hasta?: fecha ISO | null }
    app.put('/admin/equipo/:usuario', verificarAdmin, async (req, res) => {
        try {
            const nombre = String(req.params.usuario || '').toLowerCase().replace(/^@/, '').trim();
            const rol = req.body?.rol;
            if (!ROLES[rol]) return res.status(400).json({ success: false, error: 'Elige un rol válido' });
            const permisos = ROLES[rol].permisos
                ? ROLES[rol].permisos.slice()
                : [...new Set((Array.isArray(req.body?.permisos) ? req.body.permisos : []).filter(p => CLAVES.includes(p)))];
            if (!permisos.length) return res.status(400).json({ success: false, error: 'Elige al menos un permiso' });
            let hasta = null;
            if (req.body?.hasta) {
                hasta = new Date(req.body.hasta);
                if (isNaN(hasta) || hasta < new Date()) return res.status(400).json({ success: false, error: 'La fecha de fin de acceso debe ser futura' });
            }
            const u = await Usuario.findOne({ $or: [{ usuario: nombre }, { email: nombre }] });
            if (!u) return res.status(404).json({ success: false, error: 'No existe ninguna cuenta con ese usuario o email' });
            if (esOwnerEmail(u.email)) return res.status(400).json({ success: false, error: 'El dueño ya tiene todos los permisos' });
            if (u.suspendido) return res.status(400).json({ success: false, error: 'La cuenta está suspendida' });
            const nuevo = !u.adminRol;
            Object.assign(u, { adminRol: rol, adminPermisos: permisos, adminPermisosV: 2, adminHasta: hasta, adminPausado: false });
            if (nuevo) { u.adminDesde = new Date(); u.adminPor = req.admin.usuario; }
            await u.save();
            olvidarRol(u.usuario);
            const rn = ROLES[rol].nombre;
            Notificacion.create({ destinatario: u.usuario, tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Equipo',
                mensaje: escHtml(nuevo ? `🛡️ Ahora formas parte del equipo de Lurveta como ${rn}. Entra al panel con tu email y contraseña.` : `🛡️ Tu rol en el panel cambió a: ${rn}`) }).catch(() => {});
            res.json({ success: true, usuario: u.usuario, rol, rolNombre: rn, permisos, hasta });
        } catch (e) { fallo(res, req, e); }
    });

    // Pausar / reanudar sin perder la configuración
    app.put('/admin/equipo/:usuario/pausa', verificarAdmin, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: String(req.params.usuario).toLowerCase() });
            if (!u || !u.adminRol || esOwnerEmail(u.email)) return res.status(404).json({ success: false, error: 'No es un sub-administrador' });
            u.adminPausado = !!req.body?.pausado;
            await u.save(); olvidarRol(u.usuario);
            res.json({ success: true, pausado: u.adminPausado });
        } catch (e) { fallo(res, req, e); }
    });

    // Cerrar todas las sesiones abiertas de un miembro (también las tuyas)
    app.post('/admin/equipo/:usuario/cerrar-sesiones', verificarAdmin, async (req, res) => {
        try {
            const u = await Usuario.findOneAndUpdate({ usuario: String(req.params.usuario).toLowerCase() }, { $inc: { adminSesionVer: 1 } }, { returnDocument: 'after' });
            if (!u) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
            olvidarRol(u.usuario);
            res.json({ success: true });
        } catch (e) { fallo(res, req, e); }
    });

    // Emergencia: pausa (o reanuda) a TODO el equipo y cierra sus sesiones
    app.post('/admin/equipo-emergencia', verificarAdmin, async (req, res) => {
        try {
            const pausar = req.body?.pausar !== false;
            const upd = pausar ? { $set: { adminPausado: true }, $inc: { adminSesionVer: 1 } } : { $set: { adminPausado: false } };
            const r = await Usuario.updateMany({ adminRol: { $nin: ['', null] }, email: { $nin: ownerEmails() } }, upd);
            cacheRol.clear();
            res.json({ success: true, afectados: r.modifiedCount || 0, pausado: pausar });
        } catch (e) { fallo(res, req, e); }
    });

    app.delete('/admin/equipo/:usuario', verificarAdmin, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: String(req.params.usuario).toLowerCase() });
            if (!u || !u.adminRol) return res.status(404).json({ success: false, error: 'No es parte del equipo' });
            if (esOwnerEmail(u.email)) return res.status(400).json({ success: false, error: 'No se puede quitar al dueño' });
            Object.assign(u, { adminRol: '', adminPermisos: [], adminPausado: false, adminHasta: null, adminSesionVer: (u.adminSesionVer || 0) + 1 });
            await u.save();
            olvidarRol(u.usuario);
            res.json({ success: true });
        } catch (e) { fallo(res, req, e); }
    });

    // ══════════════ AUDITORÍA (solo dueño) ══════════════
    app.get('/admin/auditoria', verificarAdmin, async (req, res) => {
        try {
            const q = {};
            if (req.query.admin) q.admin = String(req.query.admin).toLowerCase();
            if (req.query.soloCambios === '1') q.accion = { $not: /^(LOGIN|LOGOUT)/ };
            if (req.query.antes) q.fecha = { $lt: new Date(req.query.antes) };
            const limite = Math.min(parseInt(req.query.limite) || 100, 1000);
            const logs = await AdminLog.find(q).sort({ fecha: -1 }).limit(limite).lean();
            res.json({ success: true, logs });
        } catch (e) { fallo(res, req, e); }
    });

    // ══════════════ USUARIOS: suspender ══════════════
    app.put('/admin/users/suspender/:id', verificarAdmin, async (req, res) => {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
            const u = await Usuario.findById(req.params.id);
            if (!u) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
            if (esOwnerEmail(u.email)) return res.status(400).json({ success: false, error: 'No se puede suspender al dueño' });
            const s = !!req.body?.suspendido;
            u.suspendido = s;
            u.motivoSuspension = s ? String(req.body?.motivo || '').slice(0, 300) : '';
            u.fechaSuspension = s ? new Date() : null;
            await u.save();
            if (s) suspendidos.add(u.usuario); else suspendidos.delete(u.usuario);
            olvidarRol(u.usuario);
            res.json({ success: true, suspendido: s });
        } catch (e) { fallo(res, req, e); }
    });

    // ══════════════ ANUNCIOS ══════════════
    // { mensaje, destino: 'todos'|'verificados'|'creadores'|'usuario', usuario? }
    app.post('/admin/sistema/anuncio', verificarAdmin, async (req, res) => {
        try {
            const mensaje = String(req.body?.mensaje || '').trim().slice(0, 280);
            if (mensaje.length < 3) return res.status(400).json({ success: false, error: 'Escribe el mensaje del anuncio' });
            const destino = req.body?.destino || 'todos';
            let nombres;
            if (destino === 'usuario') {
                const u = await Usuario.findOne({ usuario: String(req.body?.usuario || '').toLowerCase().replace(/^@/, '').trim() }).select('usuario').lean();
                if (!u) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
                nombres = [u.usuario];
            } else if (destino === 'creadores') {
                nombres = await Juego.distinct('usuario');
            } else {
                const q = destino === 'verificados' ? { verificadoNivel: { $gte: 1 } } : {};
                nombres = (await Usuario.find({ ...q, suspendido: { $ne: true } }).select('usuario').lean()).map(u => u.usuario);
            }
            const texto = '📢 ' + escHtml(mensaje);
            const docs = nombres.map(d => ({ destinatario: d, tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Anuncio', mensaje: texto, leida: false, fecha: new Date() }));
            for (let i = 0; i < docs.length; i += 1000) await Notificacion.insertMany(docs.slice(i, i + 1000), { ordered: false });
            res.json({ success: true, enviados: docs.length });
        } catch (e) { fallo(res, req, e); }
    });

    // ══════════════ DIAGNÓSTICO / API TEST ══════════════
    app.get('/admin/sistema/diagnostico', verificarAdmin, async (req, res) => {
        const medir = async (fn) => { const t = Date.now(); try { const v = await fn(); return { ok: true, ms: Date.now() - t, ...v }; } catch (e) { return { ok: false, ms: Date.now() - t, error: e.message }; } };
        const estados = ['desconectada', 'conectada', 'conectando', 'desconectando'];
        const [db, conteos, nexus] = await Promise.all([
            medir(async () => { await mongoose.connection.db.admin().ping(); return { estado: estados[mongoose.connection.readyState] || '?' }; }),
            medir(async () => {
                const [usuarios, items, comentarios, pagosPend, suspendidosN, equipo] = await Promise.all([
                    Usuario.estimatedDocumentCount(), Juego.estimatedDocumentCount(), Comentario.estimatedDocumentCount(),
                    Pago.countDocuments({ estado: 'pendiente' }), Usuario.countDocuments({ suspendido: true }),
                    Usuario.countDocuments({ adminRol: { $nin: ['', null] } }),
                ]);
                return { usuarios, items, comentarios, pagosPend, suspendidos: suspendidosN, subAdmins: equipo };
            }),
            medir(async () => {
                const p = await nexusLLM.ping();
                if (!p.ok) throw new Error(p.error || 'Groq no responde');
                return { status: p.status, motor: 'Groq (nativo en Lurveta)', modelos: p.modelosDisponibles, uso: nexusLLM.estado() };
            }),
        ]);
        const mem = process.memoryUsage();
        res.json({
            success: true,
            servidor: {
                node: process.version, uptimeSeg: Math.round(process.uptime()),
                memoriaMB: Math.round(mem.rss / 1048576), heapMB: Math.round(mem.heapUsed / 1048576),
                cpus: os.cpus().length, carga: os.loadavg().map(n => +n.toFixed(2)), entorno: process.env.NODE_ENV || 'production',
            },
            db, conteos, nexus,
            config: {   // solo si existen, nunca los valores
                groq: !!process.env.GROQ_API_KEY,
                email: !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
                cloudinary: !!(process.env.CLOUDINARY_URL || process.env.CLOUDINARY_API_KEY),
                adminPin: !!process.env.ADMIN_PIN, ownerEmails: ownerEmails().length,
            },
            hora: new Date().toISOString(),
        });
    });

    return {
        verificarAdmin,
        estaSuspendido: usuario => suspendidos.has(usuario),
        esOwnerEmail,
        sesionDesdeToken,
    };
}

module.exports = { registrar, permisoRequerido, limiteRevision, normalizarPermisos, PERMISOS, ROLES, ownerEmails };
