require('dotenv').config();
const express = require('express');
const cloudinary = require('cloudinary').v2;
const mongoose = require('mongoose');
// Mongoose 9 rechaza por defecto las actualizaciones con pipeline ([{ $set: … }]); aquí se usan a propósito (operaciones atómicas de saldo)
mongoose.set('updatePipeline', true);
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult, param } = require('express-validator');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const nodemailer = require('nodemailer');
const crypto = require('crypto');

// ========== NORMALIZACIÓN DE EMAIL (CONSISTENTE) ==========
// Solo pasa a minúsculas. NO elimina puntos ni subdirecciones (+tag).
// Motivo: por defecto normalizeEmail() borra los puntos de Gmail, así que
// "maria.gonzalez@gmail.com" se guardaba como "mariagonzalez@gmail.com" en el
// registro, pero el login solo hace toLowerCase() y buscaba el email tal cual
// lo escribió la persona → no lo encontraba y no podía entrar. Preservando el
// email evitamos ese desajuste (y pagos de PayPal a una dirección equivocada).
const EMAIL_NORMALIZE_OPTS = {
    gmail_remove_dots: false,
    gmail_remove_subaddress: false,
    outlookdotcom_remove_subaddress: false,
    yahoo_remove_subaddress: false,
    icloud_remove_subaddress: false
};

// Variante "sin puntos" de un email de Gmail, tal como lo guardaba el
// normalizeEmail anterior. Sirve como fallback en el login para que las cuentas
// creadas ANTES de este arreglo (guardadas sin puntos) sigan pudiendo entrar
// escribiendo su email real. Devuelve null si no aplica o si no cambia nada.
function gmailLegacyEmail(email) {
    const m = /^([^@]+)@(gmail\.com|googlemail\.com)$/i.exec(String(email || '').trim());
    if (!m) return null;
    const local = m[1].split('+')[0].replace(/\./g, '');
    const legacy = `${local}@gmail.com`;
    return legacy !== email.toLowerCase() ? legacy : null;
}

// ========== MÓDULOS CENTRALIZADOS ==========
const config       = require('./modulos/config');
const logger       = require('./modulos/logger');
const fraudDetector = require('./modulos/fraudDetector.js');
const { crearIndices } = require('./modulos/crearIndices');
const {
    calcularScoreRecomendacion,
    recalcularScoresUsuario,
    recalcularTodosLosScores,
} = require('./modulos/scoreHelpers');

// ========== ERRORES GLOBALES DEL PROCESO ==========
// Node 22 termina el proceso ante una promesa rechazada sin catch: un solo descuido en
// cualquier módulo reiniciaba el servidor y cortaba todos los lives. Ahora se registra.
process.on('unhandledRejection', err => {
    logger.error(`[proceso] Promesa rechazada sin manejar: ${err?.stack || err}`);
});
// Una excepción síncrona deja el proceso en estado dudoso: registrar y reiniciar ordenadamente
process.on('uncaughtException', err => {
    logger.error(`[proceso] Excepción no capturada, reiniciando: ${err?.stack || err}`);
    setTimeout(() => process.exit(1), 1000).unref();
});

// ========== MÓDULOS DE MEJORAS v2 ==========
const gamification    = require('./modulos/gamification');
const recommendations = require('./modulos/recommendations');
const twoFactor       = require('./modulos/twoFactor');
const nexusLLM        = require('./modulos/nexus/llm');
const nexusMemoria    = require('./modulos/nexus/memoria');
const nexusMentor     = require('./modulos/nexus/mentor');
const gameDetector    = require('./modulos/gameDetector');
const series          = require('./modulos/series');
const push            = require('./modulos/push');
const memCache        = require('./modulos/cache');
const Limites         = require('./modulos/limites');
const StatsItems      = require('./modulos/statsItems');
const Ranking         = require('./public/upgames-ranking');   // misma fórmula en la web
const Sospecha        = require('./modulos/sospecha');
const Referidos       = require('./modulos/referidos');
const Seo             = require('./modulos/seo');
const ContenidoLegal  = require('./modulos/contenidoLegal');
const Moderacion      = require('./modulos/moderacion');
const CeroTolerancia  = require('./modulos/ceroTolerancia');

// Moderación de una publicación (texto + portada): la lógica vive en modulos/moderacion.js (publicacion)
const moderarPublicacion = id => Moderacion.publicacion(id, { Juego, crearNotif, invalidar: () => recommendations.invalidateTrending?.(), logger });
Moderacion.alReintentar('publicacion', d => moderarPublicacion(d.ref));
// Lo que quedó sin analizar se reintenta cada 5 minutos, de poco en poco (no compite con el uso normal de la IA)
setInterval(() => Moderacion.reintentarPendientes(8).then(r => { if (r.revisados) logger.info(`[moderacion] re-analizados ${r.revisados} pendientes`); }).catch(() => {}), 5 * 60e3).unref();
const Extras          = require('./modulos/extras');     // usos extra de los Lurs y misiones
const UCmod           = require('./modulos/upcoins');
const searchModule    = require('./modulos/search');
// ==========================================

const https = require('https');

// ========================================
// 💳 PAYPAL PAYOUTS API - PAGOS AUTOMÁTICOS
// ========================================

async function getPayPalAccessToken() {
    const clientId     = config.PAYPAL_CLIENT_ID;
    const clientSecret = config.PAYPAL_CLIENT_SECRET;
    const baseUrl      = config.PAYPAL_MODE === 'live'
        ? 'api-m.paypal.com'
        : 'api-m.sandbox.paypal.com';

    if (!clientId || !clientSecret) {
        throw new Error('PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET son requeridos para pagos automáticos');
    }

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const postData = 'grant_type=client_credentials';

    return new Promise((resolve, reject) => {
        const options = {
            hostname: baseUrl,
            path: '/v1/oauth2/token',
            method: 'POST',
            headers: {
                'Authorization': `Basic ${credentials}`,
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(postData)
            }
        };
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    if (parsed.access_token) resolve(parsed.access_token);
                    else reject(new Error(`PayPal token error: ${JSON.stringify(parsed)}`));
                } catch (e) { reject(e); }
            });
        });
        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

// Payouts a creadores: cliente compartido (timeout, lote idempotente por retiro). Ver modulos/paypal.js
const paypalPayouts = require('./modulos/paypal').crear(config, getPayPalAccessToken);


const app = express();
// Consultas ?a[b]=c ya no se convierten en objetos: así ningún req.query llega como {$regex: …} a Mongo.
app.set('query parser', 'simple');
if (config.NODE_ENV === 'development' && process.env.LURVETA_PREVIA_LOCAL === '1') {
    const path = require('node:path');
    // El navegador sube las partes directo al almacenamiento: su origen entra en la política de la vista previa
    let origenR2 = '';
    try { origenR2 = ' ' + new URL(process.env.R2_ENDPOINT).origin; } catch (_) { /* sin almacenamiento */ }
    const publicar = { setHeaders(res, ruta = '') {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        // Academy: el entorno aislado de Python descarga Pyodide del CDN (public/academy/ejecutor.js)
        res.setHeader('Content-Security-Policy', `connect-src 'self' https://unpkg.com${origenR2}${/academy/.test(ruta) ? ' https://cdn.jsdelivr.net' : ''}`);
    } };
    app.get('/', (req, res) => res.redirect(302, '/public/biblioteca.html?tab=new'));
    app.get('/login.html', (req, res) => {
        publicar.setHeaders(res);
        res.sendFile(path.join(__dirname, 'login.html'));
    });
    app.use('/public', express.static(path.join(__dirname, 'public'), publicar));
    app.use('/academy', express.static(path.join(__dirname, 'academy'), publicar));   // lurveta.com/academy/ → public/academy.html
    app.use('/admin', express.static(path.join(__dirname, 'admin'), publicar));       // panel: /admin/?api=http://localhost:PUERTO
    if (process.env.LURVETA_PREVIA_DIR) {
        app.use('/__demo', express.static(path.resolve(process.env.LURVETA_PREVIA_DIR), publicar));
    }
}

// Railway pone UN proxy delante: confiar solo en ese salto. Así req.ip es la IP real
// del visitante (la que agrega Railway) y no la primera de X-Forwarded-For, que el
// cliente puede inventar. Sin esto los límites de peticiones se compartían entre
// todos los usuarios y el anti-fraude de descargas se podía burlar.
app.set('trust proxy', parseInt(process.env.TRUST_PROXY_HOPS || '1', 10));
// Todas las rutas con :id esperan un ObjectId de Mongo: uno mal formado era un 500 (CastError)
app.param('id', (req, res, next, id) => mongoose.isValidObjectId(id) ? next() : res.status(404).json({ success: false, error: 'No encontrado' }));

// ========== PROXY PLAZMA BURST 2 (TÁCTIL) ==========
// Reservir el juego original H5 same-origin + inyectar controles táctiles.
// Se monta ANTES de helmet/rate-limit: el juego carga ~90 archivos y no debe
// consumir el límite de peticiones ni verse afectado por políticas de la API.
const pb2proxy = require('./modulos/pb2proxy');
pb2proxy.registrar(app);
// ===================================================

// ========== CONFIGURACIÓN DE SEGURIDAD ==========
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

const allowedOrigins = config.ALLOWED_ORIGINS;
const cookiesSesion = require('./modulos/cookiesSesion');
const Auditoria = require('./modulos/shield/auditoria');

const opcionesCors = {
    origin: (origin, callback) => {
        if (!origin || origin === API_URL_SELF) return callback(null, true);
        if (allowedOrigins.includes(origin)) {   // coincidencia exacta: un Origin nunca lleva ruta
            callback(null, true);
        } else {
            // Se sigue rechazando (la petición ni se procesa), pero no es un fallo del servidor: ver el manejador de errores
            callback(Object.assign(new Error(`CORS: Origen no permitido → ${origin}`), { cors: true, origen: origin }));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-token', cookiesSesion.HEADER, 'x-lurveta-session-id', 'x-nexa-equipo']
};
// El preflight usa la misma lista (antes respondía «*» a cualquier origen)
app.options('*', cors(opcionesCors));
app.use(cors(opcionesCors));
app.use(cookiesSesion.proteger(cookiesSesion.origenesWeb(allowedOrigins, config.NODE_ENV === 'production')));

// Los listados públicos no llevan el enlace de descarga (lo entrega GET /descargas/:id): modulos/sinEnlace.js
// La antigua categoría de copias de consola («ROM») ya no existe: no se puede publicar ni pasar una publicación a ella
const esCategoriaRom = c => /^\s*roms?\s*$/i.test(String(c ?? ''));


// ========== ENLACES DE DESCARGA PROTEGIDOS ==========
// El enlace real solo se entrega por POST /economia/validar-descarga (página
// puente: anuncio + contador de descargas = ingresos del creador). Antes /items,
// /items/:id, la búsqueda y el feed lo devolvían en claro y se podía saltar el
// puente. Excepciones: videos (el enlace ES el video) y el propio autor.
// También oculta campos internos (análisis de Nexa, motivo de rechazo).
const CAMPOS_INTERNOS = ['analisisIA', 'nexusMentor', 'motivoRechazo'];
function limpiarPublico(v, yo, prof) {
    if (prof > 6 || !v || typeof v !== 'object' || v instanceof Date) return v;
    if (typeof v.toJSON === 'function' && !Array.isArray(v) && v.constructor?.name !== 'Object') v = v.toJSON();
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(x => limpiarPublico(x, yo, prof + 1));
    const esItem = 'title' in v && 'usuario' in v;
    const out = {};
    for (const [k, val] of Object.entries(v)) {
        if (esItem && v.usuario !== yo) {
            if (k === 'link' && v.category !== 'Video') continue;
            if (CAMPOS_INTERNOS.includes(k)) continue;
        }
        out[k] = limpiarPublico(val, yo, prof + 1);
    }
    return out;
}

// ========== RATE LIMITING ==========
// El general queda en memoria a propósito: es grueso y en Mongo sumaría una escritura a CADA petición.
// Antes eran 200 peticiones / 15 min POR IP: una sola persona usando la web con sesión (avisos, chats,
// fichas, ajustes de cuenta…) lo agotaba, y también varias personas tras la misma IP (datos móviles).
// A partir de ahí TODO respondía 429 hasta reiniciar el servidor (el contador vive en memoria): parecía
// que producción se había caído. Ahora el tope es amplio y, con sesión, se cuenta por usuario y no por IP.
const Ayuda = require('./modulos/nexus/ayuda');   // la respuesta de ayuda de Nexa pasa aunque haya un límite o la app sea vieja
const DEMASIADAS = { success: false, error: "Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.", code: 'RATE_LIMIT' };
const generalLimiter = rateLimit({
    windowMs: config.RATE_LIMIT.GENERAL.windowMs,
    max: config.RATE_LIMIT.GENERAL.max,
    keyGenerator: req => {
        const t = req.headers.authorization?.split(' ')[1];
        if (t && t.length > 20) { try { return 'u:' + jwt.verify(t, JWT_SECRET).usuario; } catch (_) {} }
        return req.ip;
    },
    // Un mensaje corto al chat de Nexa o al tutor de Academy se lee antes de rechazarlo: si es de ayuda, se contesta (ver «req.limitado»)
    handler: (req, res, next) => {
        const largo = Number(req.headers['content-length']);
        if (req.method === 'POST' && /^\/(?:nexus\/chat|academy\/tutor)\/?$/i.test(req.path) && largo > 0 && largo <= 16384) { req.limitado = true; return next(); }
        res.status(429).json(DEMASIADAS);
    },
    standardHeaders: true,
    legacyHeaders: false,
    skip: req => config.NODE_ENV === 'development' || req.path === '/salud'
});

const authLimiter = rateLimit({
    store: new Limites.MongoStore('rl-authLimiter'),
    windowMs: config.RATE_LIMIT.AUTH.windowMs,
    max: config.RATE_LIMIT.AUTH.max,
    message: { error: "Demasiados intentos de login, espera 15 minutos" },
    skipSuccessfulRequests: true,
    // Pedir el código 2FA tras una contraseña correcta no es un intento fallido
    requestWasSuccessful: (req, res) => res.statusCode < 400 || !!res.locals.credencialesOk,
    skip: () => config.NODE_ENV === 'development'
});

const createLimiter = rateLimit({
    store: new Limites.MongoStore('rl-createLimiter'),
    windowMs: config.RATE_LIMIT.CREATE.windowMs,
    max: config.RATE_LIMIT.CREATE.max,
    message: { error: "Has alcanzado el límite de creación por hora" },
    skip: () => config.NODE_ENV === 'development'
});

const downloadValidationLimiter = rateLimit({
    store: new Limites.MongoStore('rl-downloadValidationLimiter'),
    windowMs: config.RATE_LIMIT.DOWNLOAD_VALIDATION.windowMs,
    max: config.RATE_LIMIT.DOWNLOAD_VALIDATION.max,
    message: { error: "Demasiadas validaciones de descarga. Espera un minuto." },
    skip: () => config.NODE_ENV === 'development'
});

app.use('/auth/login', authLimiter);
app.use('/auth/register', rateLimit({
    store: new Limites.MongoStore('rl-registro'),
    windowMs: config.RATE_LIMIT.AUTH.windowMs,
    max: config.RATE_LIMIT.AUTH.max,
    message: { success: false, error: 'Demasiadas solicitudes de registro. Inténtalo más tarde.' },
    skip: () => config.NODE_ENV === 'development'
}));
// Correos de recuperación y reenvío de verificación: tope por IP (cada uno gasta cuota de envío)
app.use(['/auth/forgot-password', '/auth/resend-verification', '/auth/reenviar-verificacion'], rateLimit({
    store: new Limites.MongoStore('rl-correos'),
    windowMs: 60 * 60 * 1000,
    max: 10,
    message: { success: false, error: 'Demasiadas solicitudes de correo. Inténtalo en una hora.' },
    skip: () => config.NODE_ENV === 'development'
}));
app.use('/items/add', createLimiter);
app.use(['/economia/validar-descarga', '/descargas', '/nexus/app/apk'], downloadValidationLimiter);
app.use(generalLimiter);
cookiesSesion.registrarPrueba(app);

app.use((req, res, next) => {
    const token = tokenDePeticion(req);
    if (!token) return next();
    validarSesion(token).then(sesion => {
        req.sesion = sesion;
        next();
    }, next);
});
const limiteCarga = rateLimit({
    windowMs: 60000, max: 20,
    message: { success: false, error: 'Demasiadas cargas seguidas. Inténtalo en un minuto.' },
});
const jsonNormal = express.json({ limit: '1mb' });
const jsonWebhook = express.json({ limit: '32kb' });
const limiteWebhookMP = rateLimit({
    windowMs: 60000, max: 120, standardHeaders: true, legacyHeaders: false,
});

const cargasJSON = [
    ['POST', /^\/chat\/imagen\/?$/i, express.json({ limit: '6mb' })],
    ['POST', /^\/nexus\/pantalla\/?$/i, express.json({ limit: '4500kb' })],   // captura de pantalla (máx. 3 MB en base64)
    ['POST', /^\/grupos\/[^/]+\/mensajes\/?$/i, express.json({ limit: '5mb' })],
    ['POST', /^\/stories\/crear\/?$/i, express.json({ limit: '25mb' })],
];
// Lurveta Academy (panel): importación JSON grande, sesiones y archivos en bruto. Su ruta lee el cuerpo
// DESPUÉS de comprobar la sesión del panel (rutas/adminAcademy.js), con su propio límite.
const ACADEMY_CUERPO_PROPIO = /^\/admin\/academy\/(importar|cursos\/[^/]+\/(media|sesiones\/[^/]+))\/?$/i;
app.use((req, res, next) => {
    if (ACADEMY_CUERPO_PROPIO.test(req.path) && (req.method === 'POST' || req.method === 'PUT')) return next();
    if (req.method === 'POST' && /^\/pagos\/mercadopago\/webhook\/?$/i.test(req.path))
        return limiteWebhookMP(req, res, () => jsonWebhook(req, res, next));
    const carga = cargasJSON.find(([metodo, ruta]) => req.method === metodo && ruta.test(req.path));
    if (!carga || !req.is('application/json')) return jsonNormal(req, res, next);
    if (!req.sesion?.datos) return verificarToken(req, res, next);
    return limiteCarga(req, res, () => carga[2](req, res, next));
});
app.use(express.urlencoded({ extended: true, limit: '128kb' }));
// Una emergencia escrita en el chat de Nexa o en el tutor recibe el número aunque haya un límite, la app sea vieja o no haya cupo. Va antes de lo que rechaza
app.use((req, res, next) => { if (req.method === 'POST' && /^\/(?:nexus\/chat|academy\/tutor)\/?$/i.test(req.path)) try { Ayuda.cuidar(req, res, usuarioOpcional(req)); } catch (e) { logger.warn(`[nexa] ${e.message}`); } next(); });
app.use((req, res, next) => req.limitado && !Ayuda.toca(req, usuarioOpcional(req)) ? res.status(429).json(DEMASIADAS) : next());
app.use((req, res, next) => {
    if ((req.method === 'POST' || req.method === 'PUT') && /^\/(admin\/)?items(\/|$)/.test(req.path) && req.body && esCategoriaRom(req.body.category))
        return res.status(400).json({ success: false, error: 'Esa categoría ya no existe en Lurveta. Elige otra categoría.', code: 'SIN_ROMS' });
    next();
});
app.use(require('./modulos/sinEnlace').middleware({ usuarioOpcional }));
app.use((req, res, next) => {
    if (req.method !== 'GET' || /^\/(admin|auth|economia|nexus)\b/.test(req.path)) return next();
    const yo = usuarioOpcional(req);
    const json = res.json.bind(res);
    res.json = body => json(limpiarPublico(body, yo, 0));
    next();
});
// Lurveta Blogs con dominio propio: en el dominio de un creador TODAS las rutas son de su blog,
// así que se decide aquí, por el encabezado Host, antes que cualquier otra ruta (rutas/blogs.js)
let blogsPorHost = null;
app.use((req, res, next) => blogsPorHost ? blogsPorHost(req, res, next) : next());

// ========== LOGGING DE REQUESTS ==========
const monitor = require('./modulos/monitor');
const { paraRegistro } = require('./modulos/rutaSegura');   // tapa las claves que van dentro de la dirección
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        const msg = `[${req.method}] ${paraRegistro(req.path)} - ${res.statusCode} (${duration}ms)`;
        monitor.anotar(res.statusCode, duration);   // panel → Empresa → Operación (modulos/monitor.js)
        if (res.statusCode >= 400) logger.warn(msg);
        else logger.info(msg);
    });
    next();
});

// ========== CONEXIÓN MONGODB ==========
const MONGODB_URI = config.MONGODB_URI;
const JWT_SECRET  = config.JWT_SECRET;

// Caché corta de lecturas públicas (perfil, ficha, favoritos, comentarios, rankings…):
// cada consulta a Mongo cuesta ~200 ms; las escrituras la vacían al momento (modulos/cacheRespuestas.js)
const cacheRespuestas = require('./modulos/cacheRespuestas').crear({ usuarioOpcional });
app.use(cacheRespuestas.middleware);

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dd4w2plxn',
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
});
// Subidas con o sin credenciales de servidor + copia de portadas externas (modulos/imagenes.js)
const imagenes = require('./modulos/imagenes').crear({ cloudinary, logger });

const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (process.env.NODE_ENV === 'production' && (!JWT_REFRESH_SECRET || JWT_REFRESH_SECRET === JWT_SECRET)) {
    logger.error('❌ JWT_REFRESH_SECRET debe ser un secreto INDEPENDIENTE en producción');
    process.exit(1);
}

const { APP_URL } = config;
// La URL pública estable de producción no depende del hostname interno del proveedor.
const API_URL_SELF = config.NODE_ENV === 'production' && APP_URL === 'https://lurveta.com'
    ? 'https://api.lurveta.com'
    : process.env.RAILWAY_PUBLIC_DOMAIN
        ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
        : `http://localhost:${process.env.PORT || 10000}`;

// ── EMAIL ──────────────────────────────────────────────────────────
// Railway bloquea el SMTP (Gmail) en el plan Hobby: se envía por la API HTTPS de
// Resend (RESEND_API_KEY + EMAIL_FROM) o Brevo. Detalles en modulos/correo.js.
const correo = require('./modulos/correo').crear({ nodemailer, logger });
correo.verificar().then(e => {
    if (e.ok) logger.info(`📧 Email listo (${e.proveedor})`);
    else logger.error(`📧 EMAIL NO FUNCIONA — ${e.detalle}`);
}).catch(() => {});
const sendEmail = correo.enviar;
// Errores en tiempo real: cada logger.error se agrupa y un error nuevo o un pico avisa por correo (y a Sentry si hay SENTRY_DSN)
const Alertas = require('./modulos/alertas');
Alertas.instalar(logger, { sendEmail });

// ── TEMPLATES DE EMAIL ────────────────────────────────────────────────
function emailVerifTemplate(usuario, link) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0a0a0f;color:#f0f0f8;border-radius:12px;overflow:hidden">
      <div style="background:linear-gradient(135deg,#1a1a24,#0f0f18);padding:32px 28px;text-align:center;border-bottom:1px solid rgba(94,255,67,.15)">
        <div style="line-height:1">
          <img src="https://lurveta.com/public/icons/logo-lurveta-correo.png" alt="lurveta" width="176" height="36" style="display:inline-block;border:0;outline:none;width:176px;height:auto;color:#F4F1EC;font-family:Arial,sans-serif;font-size:29px;font-weight:700;letter-spacing:-.01em">
        </div>
        <div style="color:#60607a;font-size:12px;margin-top:4px;letter-spacing:.1em">VERIFICACIÓN DE CUENTA</div>
      </div>
      <div style="padding:32px 28px">
        <h2 style="font-size:20px;margin:0 0 12px;font-weight:700">Hola, @${usuario} 👋</h2>
        <p style="color:#a0a0b8;line-height:1.6;margin:0 0 24px">
          Gracias por registrarte en Lurveta. Confirma tu email para activar tu cuenta y empezar a publicar, descargar y ganar dinero.
        </p>
        <div style="text-align:center;margin:28px 0">
          <a href="${link}" style="display:inline-block;padding:14px 32px;background:#5EFF43;color:#000;font-weight:800;font-size:15px;border-radius:8px;text-decoration:none;letter-spacing:.02em">
            ✅ Verificar mi email
          </a>
        </div>
        <p style="color:#60607a;font-size:12px;text-align:center;margin:0">
          Este link expira en <strong>24 horas</strong>. Si no creaste esta cuenta, ignora este mensaje.
        </p>
      </div>
    </div>`;
}

function emailAvisoTemplate(usuario, mensajeHtml) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0a0a0f;color:#f0f0f8;border-radius:12px;overflow:hidden">
      <div style="padding:24px 28px;text-align:center;border-bottom:1px solid rgba(94,255,67,.15)"><img src="https://lurveta.com/public/icons/logo-lurveta-correo.png" alt="lurveta" width="150" height="31" style="display:inline-block;border:0;outline:none;width:150px;height:auto;color:#F4F1EC;font-family:Arial,sans-serif;font-size:25px;font-weight:700;letter-spacing:-.01em"></div>
      <div style="padding:28px">
        <h2 style="font-size:18px;margin:0 0 12px">Hola, @${usuario}</h2>
        <p style="color:#c0c0d0;line-height:1.6;margin:0">${mensajeHtml}</p>
      </div>
    </div>`;
}

function emailResetTemplate(usuario, link, codigo) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0a0a0f;color:#f0f0f8;border-radius:12px;overflow:hidden">
      <div style="background:linear-gradient(135deg,#1a1a24,#0f0f18);padding:32px 28px;text-align:center;border-bottom:1px solid rgba(94,255,67,.15)">
        <div style="line-height:1">
          <img src="https://lurveta.com/public/icons/logo-lurveta-correo.png" alt="lurveta" width="176" height="36" style="display:inline-block;border:0;outline:none;width:176px;height:auto;color:#F4F1EC;font-family:Arial,sans-serif;font-size:29px;font-weight:700;letter-spacing:-.01em">
        </div>
        <div style="color:#60607a;font-size:12px;margin-top:4px;letter-spacing:.1em">RECUPERACIÓN DE CONTRASEÑA</div>
      </div>
      <div style="padding:32px 28px">
        <h2 style="font-size:20px;margin:0 0 12px;font-weight:700">Hola, @${usuario} 🔐</h2>
        <p style="color:#a0a0b8;line-height:1.6;margin:0 0 24px">
          Recibimos una solicitud para restablecer tu contraseña. ${codigo ? 'Escribe este código en la página de Lurveta:' : 'Haz clic en el botón de abajo para crear una nueva.'}
        </p>
        ${codigo ? `<div style="text-align:center;margin:8px 0 22px"><div style="display:inline-block;padding:16px 26px;background:#12121c;border:1px solid rgba(94,255,67,.35);border-radius:12px;font-size:34px;font-weight:900;letter-spacing:10px;color:#5EFF43;font-family:'Courier New',monospace">${codigo}</div>
          <p style="color:#60607a;font-size:12px;margin:10px 0 0">El código vence en <strong>15 minutos</strong>. Nunca lo compartas: nadie de Lurveta te lo pedirá.</p></div>
        <p style="color:#a0a0b8;line-height:1.6;margin:0 0 8px;text-align:center;font-size:13px">¿Prefieres un clic? También puedes usar el botón:</p>` : ''}
        <div style="text-align:center;margin:28px 0">
          <a href="${link}" style="display:inline-block;padding:14px 32px;background:#5EFF43;color:#000;font-weight:800;font-size:15px;border-radius:8px;text-decoration:none;letter-spacing:.02em">
            🔑 Restablecer contraseña
          </a>
        </div>
        <p style="color:#60607a;font-size:12px;text-align:center;margin:0">
          Este link expira en <strong>1 hora</strong>. Si no solicitaste esto, ignora este mensaje.
        </p>
      </div>
    </div>`;
}

mongoose.connect(MONGODB_URI, config.MONGODB_OPTIONS)
// Las publicaciones que quedaban en la antigua categoría de copias de consola se retiran del catálogo (no se borran:
// su dueño puede pasarlas a otra categoría). El motivo que ve el autor no nombra esa palabra (también se corrige en las ya retiradas).
.then(() => {
    const J = mongoose.model('Juego'), MOTIVO = 'Esta categoría se eliminó de Lurveta. Si tu publicación no es una copia de un juego de consola, edítala y elige otra categoría.';
    J.updateMany({ category: { $regex: /^roms?$/i }, status: { $ne: 'rechazado' } }, { $set: { status: 'rechazado', motivoRechazo: MOTIVO } })
        .then(r => { if (r.modifiedCount) logger.info(`[copias] ${r.modifiedCount} publicaciones retiradas del catálogo`); })
        .then(() => J.updateMany({ motivoRechazo: { $regex: /\broms?\b/i } }, { $set: { motivoRechazo: MOTIVO } }))
        .catch(e => logger.warn(`[copias] ${e.message}`));
})
.then(() => { logger.info('MONGODB CONECTADO EXITOSAMENTE'); require('./modulos/dueno').resolver(mongoose.model('Usuario'), logger); require('./modulos/upcoins').migrar(mongoose.model('Usuario'), logger).catch(e => logger.error(`[upcoins] migración: ${e.message}`)); require('./modulos/descargaIP').asegurarIndice(mongoose.model('DescargaIP'), logger).catch(e => logger.error(`[descargas] índice: ${e.message}`)); AceptacionLegal.marcarCuentas(AceptacionLegal.modelo(mongoose), mongoose.model('Usuario'), logger).catch(e => logger.error(`[legal] cuentas de las constancias: ${e.message}`)); })
.catch(err => {
    logger.error(`ERROR CONEXIÓN MONGODB: ${err.message}`);
    process.exit(1);
});

mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB desconectado. Intentando reconectar...');
});

// ========== SCHEMAS ==========

const DescargaIP = require('./modulos/descargaIP').modelo(mongoose);   // tope diario por IP (índice único, conteo atómico)

const ReporteSchema = new mongoose.Schema({
    juegoId:          { type: mongoose.Schema.Types.ObjectId, ref: 'Juego', required: true, index: true },
    motivo:           { type: String, enum: ['caido', 'viejo', 'malware'], required: true },
    usuarioReportante:{ type: String, default: 'Anónimo' },
    detalle:          { type: String, maxlength: 500, default: '' },   // «Detalles (opcional)» del formulario de reporte
    ip:               { type: String, required: true },
    fecha:            { type: Date, default: Date.now, index: true }
});
ReporteSchema.index({ juegoId: 1, ip: 1, fecha: -1 });
const Reporte = mongoose.model('Reporte', ReporteSchema);

const JuegoSchema = new mongoose.Schema({
    usuario:    { type: String, required: true, trim: true, default: "Cloud User" },
    title:      { type: String, required: true, maxlength: 200, trim: true },
    description:{ type: String, maxlength: 1000, default: '' },
    image:      { type: String, default: '' },
    images:     { type: [String], default: [], validate: { validator: arr => arr.length <= 4, message: 'Máximo 4 medias adicionales' } },
    link:       { type: String, required: true },
    status:     { type: String, enum: ["pendiente", "aprobado", "rechazado", "pending", "privado"], default: "pendiente" },
    linkStatus: { type: String, enum: ["online", "revision", "caido"], default: "online" },
    visibility: { type: String, enum: ["public", "private"], default: "public" },
    reportes:   { type: Number, default: 0, min: 0 },
    reportesDesglose: {
        caido:   { type: Number, default: 0 },
        viejo:   { type: Number, default: 0 },
        malware: { type: Number, default: 0 }
    },
    category:           { type: String, default: "General", trim: true },
    tags:               [String],
    descargasEfectivas: { type: Number, default: 0, min: 0 },   // aperturas de descarga (métrica; hasta el corte publicitario contaba visualizaciones de publicidad)
    vistas:             { type: Number, default: 0, min: 0 },   // reproducciones de videos: no generan ganancia ni cuentan como descarga
    likesCount:         { type: Number, default: 0, min: 0 },
    scoreRecomendacion: { type: Number, default: 0 },
    videoType:          { type: String, default: '' },
    featuredItemId:     { type: String, default: '' },
    extraData:          { type: mongoose.Schema.Types.Mixed, default: {} },
    nexusMentor:        { type: mongoose.Schema.Types.Mixed, default: null },
    // Publicaciones divididas en partes (modulos/series.js)
    serie: { clave: { type: String }, base: String, parte: Number, total: Number }
}, { timestamps: true, strict: false });
JuegoSchema.index({ 'serie.clave': 1, 'serie.parte': 1 });

JuegoSchema.index({ usuario: 1, status: 1 });
JuegoSchema.index({ createdAt: -1 });
JuegoSchema.index({ linkStatus: 1 });
JuegoSchema.index({ descargasEfectivas: -1 });
JuegoSchema.index({ likesCount: -1 });
JuegoSchema.index({ status: 1 });
JuegoSchema.index({ scoreRecomendacion: -1 });
JuegoSchema.index({ usuario: 1, descargasEfectivas: -1 }); // ⭐ Para topUploaders en dashboard

JuegoSchema.pre('save', function () {
    if (this.reportes >= 3) this.linkStatus = 'revision';
});
// Cambios en publicaciones invalidan el catálogo cacheado (ver cacheado()). Los que
// solo suben contadores (cada descarga, like o vista) no: vaciarían la caché a cada
// descarga y el TTL de 30 s ya los refresca.
const CONTADORES_JUEGO = new Set(['descargasEfectivas', 'likesCount', 'meGustaCount', 'vistas', 'scoreRecomendacion', 'reportes', 'resenas', 'enlaceRevisado', 'enlaceMuertoDesde', 'compat']);
const soloContadores = u => !!u && !Array.isArray(u) && Object.keys(u).length > 0 &&
    Object.entries(u).every(([op, campos]) => (op === '$inc' || op === '$set') && campos && Object.keys(campos).every(f => CONTADORES_JUEGO.has(f)));
let avisarPaginas = () => {};   // rutas/seo.js: pide a GitHub rehacer las páginas estáticas (se enlaza al registrar ese módulo)
JuegoSchema.post(['save', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne'], function () {
    if (typeof this?.getUpdate === 'function' && soloContadores(this.getUpdate())) return;
    memCache.invalidate('items:*');
    if (typeof this?.getUpdate === 'function' && Seo.cambiaPaginas(this.op, this.getUpdate())) avisarPaginas();
});
JuegoSchema.add({ imageOrigen: { type: String, default: '' }, portadaMigrada: { type: Boolean, default: false } });
// Visibilidad: impulsoHasta = el autor tiene Premium (sube en el inicio); destacadoHasta = lo
// destacó pagando Lurs (aparece arriba marcado como "Promocionado")
JuegoSchema.add({ impulsoHasta: { type: Date, default: null }, destacadoHasta: { type: Date, default: null } });
// Alertas de actualización a quien la guardó en favoritos (modulos/avisosVersion.js)
JuegoSchema.add({ actualizacionPendiente: { type: Boolean, default: false }, avisoActualizacionEn: { type: Date, default: null } });
JuegoSchema.index({ actualizacionPendiente: 1 }, { partialFilterExpression: { actualizacionPendiente: true } });
JuegoSchema.add({ comprasAplicadas: { type: [String], default: undefined, select: false } });   // refs de promociones ya aplicadas (entrega única, modulos/upcoins.js)
// Nivel de la promoción pagada (estandar | plus | max): más Lurs, más peso en el feed (upgames-ranking.js)
JuegoSchema.add({ promoNivel: { type: String, default: null } });
// Lurs por día de la promoción vigente: cuanto más invierte el creador, más pesa (upgames-ranking.js)
JuegoSchema.add({ promoUCDia: { type: Number, default: 0 } });
// Me gusta (distinto de guardar en favoritos): contador para las tarjetas y el feed de videos
JuegoSchema.add({ meGustaCount: { type: Number, default: 0, min: 0 } });
// Revisión prioritaria pagada con Lurs (rutas/extrasUC.js): va primero en la cola; si no se revisa en 24 h se devuelve
// Posible juego comercial completo (modulos/sospecha.js): se publica, sigue con anuncios,
// pero no genera pagos al creador mientras el equipo lo verifica
JuegoSchema.add({ pagoPausado: { type: Boolean, default: false }, sospecha: { type: mongoose.Schema.Types.Mixed, default: null },
    declaracion: { type: mongoose.Schema.Types.Mixed, default: null } });
// Revisión diaria de enlaces: cuándo se comprobó y desde cuándo parece caído
JuegoSchema.add({ enlaceRevisado: { type: Date, default: null }, enlaceMuertoDesde: { type: Date, default: null } });
// Guía de instalación opcional escrita por el autor (texto) y/o un video tutorial suyo en Lurveta
JuegoSchema.add({ guiaInstalacion: { type: String, default: '', maxlength: 3000 }, tutorialId: { type: String, default: '' } });
JuegoSchema.add({ prioridadDesde: { type: Date, default: null }, prioridadReembolso: { type: Boolean, default: false } });
const Juego = mongoose.model('Juego', JuegoSchema);

// ── Caché de lecturas públicas calientes ──
// TTL corto + invalidación por hooks del modelo. Las peticiones simultáneas con
// la misma clave comparten UNA consulta (sin estampida al expirar). El resultado
// se sirve igual que antes: limpiarPublico() sigue filtrando enlaces por usuario.
const enVuelo = new Map();
function cacheado(clave, ttlSeg, cargar) {
    const hit = memCache.get(clave);
    if (hit !== null) return Promise.resolve(hit);
    if (enVuelo.has(clave)) return enVuelo.get(clave);
    const p = Promise.resolve().then(cargar)
        .then(v => { if (v !== null && v !== undefined) memCache.set(clave, v, ttlSeg); return v; })
        .finally(() => enVuelo.delete(clave));
    enVuelo.set(clave, p);
    return p;
}

const UsuarioSchema = new mongoose.Schema({
    usuario:    { type: String, required: true, unique: true, index: true, minlength: 3, maxlength: 20, trim: true, lowercase: true },
    email:      { type: String, required: true, unique: true, lowercase: true, trim: true, index: true, match: [/^\S+@\S+\.\S+$/, 'Email inválido'] },
    password:   { type: String, required: true, minlength: 6 },
    paypalEmail:{ type: String, default: '', lowercase: true, trim: true, match: [/^(\S+@\S+\.\S+)?$/, 'Email de PayPal inválido'] },
    saldo:      { type: Number, default: 0, min: 0 },
    // Live: monedas compradas (para regalar) y ganancias de regalos aún en retención
    monedas:       { type: Number, default: 0, min: 0 },
    ucPromo:       { type: Number, min: 0 },   // F3: parte de `monedas` sin dinero detrás (modulos/upcoins.js)
    ucv:           { type: Number, default: 2 },   // versión de Lurs de `monedas` (2 = 1 Lur vale US$0,02)
    saldoRetenido: { type: Number, default: 0, min: 0 },
    // Referidos (modulos/referidos.js): quién lo invitó y si ya se pagó la invitación
    referidoPor:     { type: String, default: '', index: true },
    referidoEstado:  { type: String, default: '' },   // pendiente · procesando · pagado · tope · misma_red · bloqueado
    referidoEn:      { type: Date, default: null },
    referidoPagadoEn:{ type: Date, default: null },
    refMes:          { type: String },   // mes (AAAA-MM, Bogotá) del contador de invitados pagados: tope mensual atómico (modulos/referidos.js)
    refMesN:         { type: Number },
    strikesModeracion: { type: Number, default: 0 },   // veces que la moderación automática quitó algo suyo
    ultimoStrike:    { type: Date, default: null },
    liveKey:       { type: String, default: null, select: false },   // clave de transmisión (OBS)
    sesionVer:     { type: Number, default: 0 },
    avisoVerifEnviado: { type: Boolean, default: false },   // notificación "verifica tu email" ya enviada
    // Premium (prepago, sin cobros automáticos). planId: pase7 | pase30 | pase365 | cortesia
    planId:           { type: String, default: '' },
    planHasta:        { type: Date, default: null },
    academyHasta:     { type: Date, default: null },   // Lurveta Academy incluido hasta (solo Premium mensual y anual; rutas/academy.js)
    avanzadoHasta:    { type: Date, default: null },   // Avanzado (F3): espacio de Business hasta STORAGE_AVANZADO_GB (modulos/archivos.js)
    planRecordatorio: { type: Boolean, default: true },   // avisar 2 días antes de que venza
    paseFondoUsd:     { type: Number, default: 0 },   // fondo para creadores de sus Premium (≤ 25 % de lo pagado)
    // Nexa: mensajes gratis usados hoy y créditos comprados con Lurs
    iaUso:            { dia: { type: String, default: '' }, usados: { type: Number, default: 0 }, premium: { type: Number, default: 0 } },   // premium: solo estadística
    iaCreditos:       { type: Number, default: 0, min: 0 },
    iaPagoLurs:       { type: Boolean, default: undefined },          // Nexa: seguir con Lurs cuando no queda cupo (lo activa el usuario)
    iaLursAcum:       { type: Number, default: undefined, min: 0 },   // Nexa con Lurs: fracción de Lur aún sin cobrar (modulos/nexus/tarifa.js)
    iaLursGastados:   { type: Number, default: undefined },           // Nexa con Lurs: total gastado (estadística)
    iaReservas:       { type: [{ _id: false, id: String, via: String, dia: String, fecha: Date }], default: undefined, select: false },
    // Estilo comprado con Lurs o ganado en misiones (modulos/extras.js)
    cosmeticos:       { type: [String], default: [] },
    estilo:           { marco: { type: String, default: '' }, color: { type: String, default: '' }, fondo: { type: String, default: '' }, tarjeta: { type: String, default: '' }, insignias: { type: [String], default: [] } },
    // Dónde recibe sus retiros (rutas/cobros.js). Los datos van cifrados; resumen = versión enmascarada
    cobro: { tipo: { type: String, default: '' }, cifrado: { type: String, default: '' }, resumen: { type: String, default: '' }, actualizado: Date, esperaHasta: Date },
    planAvisadoHasta: { type: Date, default: null },      // vencimiento ya avisado (un aviso por periodo)
    descargasTotales:      { type: Number, default: 0, min: 0 },
    isVerificado:          { type: Boolean, default: false, index: true },
    solicitudPagoPendiente:{ type: Boolean, default: false },
    solicitudPagoCreacion: { type: mongoose.Schema.Types.Mixed, select: false, default: undefined }, // snapshot durable hasta crear el retiro
    retirosAplicados: { type: [String], default: undefined, select: false },   // ids de retiros ya descontados (idempotencia, modulos/retiros.js)
    planesRevertidos: { type: [String], default: undefined, select: false }, // conciliación idempotente de vigencias
    academyCobros: { type: [{ _id: false, ref: String, cancelado: Boolean, deCompradas: Number, deGanadas: Number }], default: undefined, select: false },
    academyReembolsos: { type: [String], default: undefined, select: false }, // referencias de reembolso aplicadas atómicamente
    creadorOperacion: { type: mongoose.Schema.Types.Mixed, default: undefined, select: false }, // slot durable de un abono de creador
    comprasAplicadas: { type: [String], default: undefined, select: false },   // refs de compras ya entregadas (entrega única, modulos/upcoins.js)
    ucAbiertos: { type: [mongoose.Schema.Types.Mixed], default: undefined, select: false },   // diario de cobros de Lurs en curso (modulos/upcoins.js)
    retirosDevueltos: { type: [String], default: undefined, select: false },   // retiros devueltos al saldo tras una incidencia (una sola vez, modulos/retiros.js)
    reputacion: { type: Number, default: 0 },
    listaSeguidores: [String],
    siguiendo:       [String],
    verificadoNivel: { type: Number, default: 0, min: 0, max: 3, index: true },
    avatar:   { type: String, default: "" },
    banner:   { type: String, default: "" },   // portada del perfil (detrás del avatar)
    bio:      { type: String, maxlength: 200, default: '' },
    fecha:    { type: Date, default: Date.now },
    registrationIP:  { type: String, default: '' },
    // Seguridad (modulos/ceroTolerancia.js): IPs recientes para reportes a las autoridades y restricción preventiva
    ultimaIp:        { type: String, default: '', select: false },
    ipsVistas:       { type: [String], default: [], select: false },
    restriccionSeguridad: { type: Boolean, default: false, index: true },
    restriccionMotivo:    { type: String, default: '' },
    restriccionFecha:     { type: Date, default: null },
    listaNegraAdmin: { type: Boolean, default: false, index: true },
    notasAdmin:      { type: String, default: '', maxlength: 500 },
    fechaListaNegra: { type: Date, default: null },
    ultimoLogin:     { type: Date, default: Date.now, index: true },
    emailVerificado:     { type: Boolean, default: false, index: true },
    emailVerifToken:     { type: String, default: null },
    emailVerifExpires:   { type: Date, default: null },
    resetPasswordToken:  { type: String, default: null },
    resetPasswordExpires:{ type: Date, default: null },
    // Recuperación con código de 6 dígitos (se guarda solo su hash; 15 min y 5 intentos)
    resetCodigoHash:    { type: String, default: null },
    resetCodigoExpires: { type: Date, default: null },
    resetCodigoIntentos:{ type: Number, default: 0 },
    // Código para cambiar contraseña o correo (modulos/codigoCuenta.js): solo el hash, nunca el código
    cuentaCodigoHash:      { type: String, default: null, select: false },
    cuentaCodigoProposito: { type: String, default: null, select: false },
    cuentaCodigoExpires:   { type: Date, default: null, select: false },
    cuentaCodigoIntentos:  { type: Number, default: 0, select: false },
    bloqueados:  { type: [String], default: [] },   // usuarios bloqueados en el chat
    // Panel admin: '' = usuario normal. El dueño se reconoce por OWNER_EMAIL (rutas/adminPanel.js)
    adminRol:      { type: String, default: '', index: true },   // clave de ROLES en rutas/adminPanel.js
    adminPermisos: { type: [String], default: [] },
    adminPermisosV:{ type: Number, default: 0 },    // 2 = permisos granulares (roles exclusivos)
    adminDesde:    { type: Date, default: null },
    adminPor:      { type: String, default: '' },
    adminPausado:  { type: Boolean, default: false },
    adminHasta:    { type: Date, default: null },   // acceso temporal
    adminSesionVer:{ type: Number, default: 0 },    // +1 = cierra todas sus sesiones del panel
    // Lurveta Business: experiencia de interfaz elegida (rutas/business.js). Ausente = nunca eligió → Personal.
    // No concede capacidades, planes ni permisos.
    experiencia: { modo: { type: String, enum: ['personal', 'business'] }, version: Number, actualizado: Date, rev: Number },
    // Qué avisos push quiere recibir en el móvil (Revisión/Equipo se envían siempre)
    notifPrefs: {
        publicaciones: { type: Boolean, default: true },   // creadores que sigo publican algo
        mensajes:      { type: Boolean, default: true },
        social:        { type: Boolean, default: true },   // seguidores, likes, comentarios, logros
        anuncios:      { type: Boolean, default: true },
    },
    suspendido:       { type: Boolean, default: false, index: true },   // no puede iniciar sesión ni usar su token
    motivoSuspension: { type: String, default: '', maxlength: 300 },
    fechaSuspension:  { type: Date, default: null },
    socialLinks: { type: [String], default: [], validate: { validator: v => v.length <= 4, message: 'Máximo 4 links sociales' } },
    lastUsernameChange: { type: Date, default: null },
    lastEmailChange:    { type: Date, default: null },
    tarjetas: [{
        alias:         { type: String, maxlength: 40, default: '' },
        titular:       { type: String, required: true, maxlength: 100 },
        ultimos4:      { type: String, required: true, match: /^\d{4}$/ },
        mesExp:        { type: String, required: true },
        anioExp:       { type: String, required: true },
        tipo:          { type: String, enum: ['visa', 'mastercard', 'amex', 'otro'], default: 'otro' },
        proposito:     { type: String, enum: ['cobros', 'pagos', 'ambos'], default: 'ambos' },
        esPrincipal:   { type: Boolean, default: false },
        fechaAgregada: { type: Date, default: Date.now }
    }]
}, { collection: 'usuarios', timestamps: true });

UsuarioSchema.pre('save', function () {
    if (this.verificadoNivel >= 1 && !this.isVerificado) this.isVerificado = true;
});
UsuarioSchema.index({ 'creadorOperacion.token': 1 }, { sparse: true });
const Usuario = mongoose.model('Usuario', UsuarioSchema);

const Pago = require('./modulos/retiros').modelo(mongoose);   // retiros de creadores (estados y reconciliación en modulos/retiros.js)

const CommentSchema = new mongoose.Schema({
    usuario: String,
    texto:   String,
    itemId:  String,
    padre:   mongoose.Schema.Types.ObjectId,
    fecha:   { type: Date, default: Date.now }
});
CommentSchema.index({ itemId: 1, fecha: -1 });
const Comentario = mongoose.model('Comentario', CommentSchema);

// ⭐ FavoritosSchema con índices (corrige COLLSCAN en GET /favoritos/:usuario)
const FavoritosSchema = new mongoose.Schema({
    usuario: { type: String, required: true, index: true },
    itemId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Juego' }
});
FavoritosSchema.index({ usuario: 1, itemId: 1 }, { unique: true });
const Favorito = mongoose.model('Favoritos', FavoritosSchema);

const NotificacionSchema = new mongoose.Schema({
    destinatario: { type: String, required: true, index: true },
    tipo:     { type: String, enum: ['nueva_publicacion', 'nueva_entrada', 'actualizacion', 'favorito', 'descarga', 'sistema', 'comentario', 'seguidor', 'logro', 'republicacion'], required: true },
    emisor:   { type: String, required: true },
    itemId:   { type: String, default: '' },
    itemTitle:{ type: String, default: '' },
    itemImage:{ type: String, default: '' },
    mensaje:  { type: String, default: '' },
    leida:    { type: Boolean, default: false, index: true },
    fecha:    { type: Date, default: Date.now, index: true, expires: 30 * 24 * 60 * 60 }
}, { collection: 'notificaciones', timestamps: false });
NotificacionSchema.index({ destinatario: 1, leida: 1, fecha: -1 });
// Push real al móvil: cada notificación NUEVA dispara su push (modulos/push.js)
NotificacionSchema.pre('save', function () { this.$locals.nueva = this.isNew; });
NotificacionSchema.post('save', function (doc) { if (doc.$locals?.nueva) push.alCrear([doc]); });
NotificacionSchema.post('insertMany', function (docs) { push.alCrear(Array.isArray(docs) ? docs : [docs]); });
const Notificacion = mongoose.model('Notificacion', NotificacionSchema);

/**
 * Helper unificado para crear notificaciones de forma segura (fire-and-forget).
 * Evita auto-notificarse y nunca lanza errores que rompan la petición principal.
 */
function crearNotif({ destinatario, tipo, emisor = '', itemId = '', itemTitle = '', itemImage = '', mensaje = '' }) {
    try {
        if (!destinatario || !tipo) return;
        if (emisor && destinatario.toLowerCase() === emisor.toLowerCase()) return; // no auto-notificar
        new Notificacion({
            destinatario: destinatario.toLowerCase(),
            tipo, emisor, itemId: itemId || '', itemTitle: itemTitle || '',
            itemImage: itemImage || '', mensaje: mensaje || '',
            leida: false, fecha: new Date()
        }).save().catch(err => logger.debug(`[crearNotif] ${err.message}`));
    } catch (err) {
        logger.debug(`[crearNotif] ${err.message}`);
    }
}

const MensajeSchema = new mongoose.Schema({
    de:     { type: String, required: true, index: true },
    para:   { type: String, required: true, index: true },
    texto:  { type: String, default: '', maxlength: 12000 },   // 2000 caracteres visibles (lo valida la ruta); cifrado en reposo ocupa más (Shield H11)
    imagen: { type: String, default: '' },
    leido:  { type: Boolean, default: false, index: true },
    fecha:  { type: Date, default: Date.now, index: true, expires: 90 * 24 * 60 * 60 },
    // Chat v2
    actualizado: { type: Date, default: Date.now, index: true },   // cambia al leer/editar/reaccionar/borrar
    editado:     { type: Boolean, default: false },
    borrado:     { type: Boolean, default: false },                 // eliminado para todos
    ocultoPara:  { type: [String], default: [] },                   // eliminado/vaciado solo para esos usuarios
    replyTo:     { id: String, de: String, texto: String, imagen: Boolean },
    reacciones:  { type: [{ u: String, e: String, _id: false }], default: [] },
    deNexa:      { type: Boolean }                                  // lo escribió Nexa por el dueño mientras estaba ocupado (punto 41)
}, { collection: 'mensajes', timestamps: false });
MensajeSchema.index({ de: 1, para: 1, fecha: 1 });
MensajeSchema.index({ para: 1, leido: 1 });
const Mensaje = mongoose.model('Mensaje', MensajeSchema);

const StorySchema = new mongoose.Schema({
    usuario: { type: String, required: true, index: true },
    imagen:  { type: String, default: '' },
    texto:   { type: String, default: '', maxlength: 200 },
    vistos:  { type: [String], default: [] },
    fecha:   { type: Date, default: Date.now, index: true, expires: 24 * 60 * 60 }
}, { collection: 'stories', timestamps: false });
const Story = mongoose.model('Story', StorySchema);

// ========== SESIONES ==========
// Todo token lleva la versión de sesión del usuario (sv). Al cambiar o restablecer la
// contraseña la versión sube y los tokens anteriores dejan de valer (antes un token
// robado seguía sirviendo 30 días aunque cambiaras la contraseña).
const origenWeb = new URL(config.APP_URL).origin;
const firmarToken = (u, req) => {
    const web = cookiesSesion.solicita(req) || req?.userTokenData?.web === true || [origenWeb, 'https://lurveta.com', 'https://www.lurveta.com'].includes(req?.get('origin'));
    return jwt.sign({ usuario: u.usuario, ...(u._id ? { uid: String(u._id) } : {}), sv: u.sesionVer || 0, ...(web ? { web: true } : {}), jti: crypto.randomBytes(16).toString('hex'), ...(cookiesSesion.solicita(req) ? { cookie: true } : {}) }, JWT_SECRET, { expiresIn: web ? '24h' : '30d' });
};
const SesionWebRevocada = mongoose.models.SesionWebRevocada || mongoose.model('SesionWebRevocada', new mongoose.Schema({ _id: String, expira: { type: Date, expires: 0 } }, { collection: 'web_sesiones_revocadas' }));
const { crear: crearSesiones, salir } = require('./modulos/sesiones');
const validarSesion = crearSesiones({
    revocada: id => SesionWebRevocada.exists({ _id: id }),
    secreto: JWT_SECRET,
    buscarCuenta: usuario => Usuario.findOne({ usuario }).select('sesionVer suspendido createdAt').lean(),
    estaSuspendido: usuario => adminPanel.estaSuspendido(usuario),
});
function tokenDePeticion(req) {
    const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1];
    if (bearer) return bearer;
    if (!cookiesSesion.solicita(req)) return undefined;
    // Shield H01: el cliente web dice qué sesión cree tener; si la cookie es de otra, no hay sesión
    const token = cookiesSesion.leer(req, 'web'), esperado = req.get('x-lurveta-session-id');
    if (token && esperado && jwt.decode(token)?.jti !== esperado) return undefined;
    return token;
}

// ========== MIDDLEWARE JWT ==========
const presenciaEscrita = new Map();   // usuario → ms de la última escritura de ultimoLogin
const verificarToken = (req, res, next) => {
    const { datos, status = 401, error = 'Sesión no iniciada', code = 'NO_TOKEN' } = req.sesion || {};
    if (!datos) return res.status(status).json({ success: false, error, code });

    req.usuario = datos.usuario;
    req.userTokenData = datos;
    const ahoraMs = Date.now();
    if ((presenciaEscrita.get(datos.usuario) || 0) < ahoraMs - 60000) {
        presenciaEscrita.set(datos.usuario, ahoraMs);
        if (presenciaEscrita.size > 50000) presenciaEscrita.clear();
        const ip = CeroTolerancia.ipDe(req);
        Usuario.updateOne({ usuario: datos.usuario }, ip
            ? [{ $set: { ultimoLogin: '$$NOW', ultimaIp: ip, ipsVistas: { $slice: [{ $setUnion: [[ip], { $ifNull: ['$ipsVistas', []] }] }, 40] } } }]
            : { $set: { ultimoLogin: new Date() } }).catch(() => {});
    }
    next();
};

function usuarioOpcional(req) {
    return req.sesion?.datos?.usuario || null;
}

// ========== CONSTANTES DE ECONOMÍA ==========

const MIN_WITHDRAWAL           = config.MIN_WITHDRAWAL;
const MAX_DOWNLOADS_PER_IP_PER_DAY = config.MAX_DOWNLOADS_PER_IP_PER_DAY;

// ══════════════════════════════════════════════════════════════
//  EMAIL VERIFICACIÓN
// ══════════════════════════════════════════════════════════════

const RegistroPendiente = mongoose.model('RegistroPendiente', new mongoose.Schema({
    usuario: { type: String, required: true },
    email: { type: String, required: true },
    password: { type: String, required: true },
    registrationIP: String,
    referido: String,
    legal: { type: Object, default: undefined },   // qué versión de los Términos y la Privacidad aceptó, y cuándo
    tokenHash: { type: String, required: true, unique: true },
    vence: { type: Date, required: true, expires: 0 },
}));

const AceptacionLegal = require('./modulos/aceptacionLegal');
function buscarRegistro(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    return RegistroPendiente.findOne({ tokenHash, vence: { $gt: new Date() } }).lean();
}

async function activarRegistro(pendiente) {
    const { usuario, email, password, registrationIP, referido, legal, _id } = pendiente;
    const cuenta = await Usuario.create({ usuario, email, password, registrationIP, emailVerificado: true });
    await AceptacionLegal.guardarRegistro(AceptacionLegal.modelo(mongoose), cuenta, legal).catch(e => logger.error(`[legal] constancia del registro: ${e.name}`));
    await RegistroPendiente.deleteOne({ _id }).catch(() => {});
    if (referido) {
        await Referidos.alRegistrar(Usuario, usuario, referido, registrationIP).catch(() => {});
        require('./modulos/socialFeed').registrarReferido(referido, usuario).catch(() => {});
    }
    return cuenta;
}

app.get('/auth/verify-email/:token', async (req, res) => {
    try {
        const { token } = req.params;
        const usuario = await Usuario.findOneAndUpdate({
            emailVerifToken: { $in: tokenResetGuardado(token) },   // H20: guardado como hash; enlaces anteriores en claro hasta caducar
            emailVerifExpires: { $gt: new Date() }
        }, { $set: { emailVerificado: true, emailVerifToken: null, emailVerifExpires: null } }, { returnDocument: 'after' });
        if (!usuario) {
            if (!(await buscarRegistro(token))) return res.redirect(`${APP_URL}?verif=error`);
            // Los escáneres de correo pueden abrir el enlace GET. Solo el formulario activa el alta.
            return res.set({
                'Cache-Control': 'no-store',
                'Referrer-Policy': 'same-origin',   // con «no-referrer» el navegador manda «Origin: null» al confirmar y el CORS lo rechaza; así el enlace tampoco sale de este sitio
                'Content-Security-Policy': `default-src 'none'; form-action 'self' ${origenWeb}; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'`,
            }).type('html').send(`<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Confirma tu cuenta de Lurveta</title>
<style>body{font:1rem system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem}button{font:inherit;padding:.6rem 1rem}</style>
<h1>Confirma tu cuenta</h1><p>Si solicitaste una cuenta de Lurveta con este correo, confirma el registro.</p>
<form method="post" action="/auth/activar-registro"><input type="hidden" name="token" value="${token}"><button>Confirmar registro</button></form></html>`);
        }
        logger.info(`Email verificado: @${usuario.usuario}`);
        Referidos.alVerificar(Usuario, usuario.usuario, { crearNotif, logger }).catch(() => {});
        res.redirect(`${APP_URL}?verif=ok&u=${encodeURIComponent(usuario.usuario)}`);
    } catch (err) {
        if (err.code !== 11000) logger.error(`Error verificando email: ${err.name} (${err.code || "sin código"})`);
        res.redirect(`${APP_URL}?verif=error`);
    }
});

app.post('/auth/activar-registro', async (req, res) => {
    try {
        const pendiente = await buscarRegistro(req.body?.token);
        if (!pendiente) return res.redirect(`${APP_URL}?verif=error`);
        const usuario = await activarRegistro(pendiente);
        logger.info(`Registro verificado: @${usuario.usuario}`);
        Referidos.alVerificar(Usuario, usuario.usuario, { crearNotif, logger }).catch(() => {});
        return res.redirect(303, `${APP_URL}?verif=ok&u=${encodeURIComponent(usuario.usuario)}`);
    } catch (err) {
        if (err.code !== 11000) logger.error(`Error activando registro: ${err.name} (${err.code || "sin código"})`);
        return res.redirect(303, `${APP_URL}?verif=error`);
    }
});

// Correos que cualquiera puede pedir escribiendo un email: máx. 1 cada 2 min y 5 al día por dirección
// (sin esto se podía bombardear una bandeja ajena y agotar el cupo diario de Resend). Respuesta idéntica.
// Contadores en Mongo (modulos/limites.js): sobreviven despliegues y se comparten entre copias.
const correoPermitido = (tipo, email) => Limites.permitir(`correo:${tipo}:${String(email).toLowerCase()}`, [[2 * Limites.MIN, 1], [Limites.DIA, 5]]);

/** Manda otra vez el correo para confirmar la cuenta, con su tope. No dice a quién: la respuesta de la ruta es la misma siempre. */
async function reenviarConfirmacion(normalizado, usuario) {
    if (!(await correoPermitido('verif', normalizado)) || usuario?.emailVerificado) return;
    const verifToken = crypto.randomBytes(32).toString('hex');
    const vence = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pendiente = usuario ? null : await RegistroPendiente.findOne({ email: normalizado, vence: { $gt: new Date() } }).sort({ _id: -1 }).lean();
    const cuenta = usuario || pendiente;
    if (cuenta) {
        const hash = crypto.createHash('sha256').update(verifToken).digest('hex');
        const Modelo = usuario ? Usuario : RegistroPendiente;
        const filtro = usuario ? { _id: usuario._id, emailVerificado: { $ne: true }, emailVerifToken: usuario.emailVerifToken ?? null } : { _id: pendiente._id, tokenHash: pendiente.tokenHash };
        const cambio = usuario ? { emailVerifToken: hashReset(verifToken), emailVerifExpires: vence } : { tokenHash: hash, vence };
        const escrito = await Modelo.updateOne(filtro, { $set: cambio });
        if (escrito.matchedCount) {
            const verifLink = `${API_URL_SELF}/auth/verify-email/${verifToken}`;
            let enviado = false;
            try { enviado = await sendEmail({ to: normalizado, subject: '✅ Verifica tu email en Lurveta', html: emailVerifTemplate(cuenta.usuario, verifLink) }); }
            catch (e) { logger.warn('[verificacion] proveedor no disponible'); }
            if (!enviado) {
                // Recupera el enlace anterior solo si nadie cambió el token entretanto.
                const previo = usuario ? { emailVerifToken: usuario.emailVerifToken ?? null, emailVerifExpires: usuario.emailVerifExpires ?? null } : { tokenHash: pendiente.tokenHash, vence: pendiente.vence };
                const actual = usuario ? { _id: usuario._id, emailVerificado: { $ne: true }, emailVerifToken: hashReset(verifToken) } : { _id: pendiente._id, tokenHash: hash };
                await Modelo.updateOne(actual, { $set: previo });
                logger.warn('[verificacion] reenvío pendiente');
            }
        }
    }
}

app.post('/auth/resend-verification', [body('email').isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTS)], async (req, res) => {
    try {
        if (!validationResult(req).isEmpty()) return res.status(400).json({ success: false, error: 'Email inválido' });
        const normalizado = req.body.email.toLowerCase();
        await reenviarConfirmacion(normalizado, await Usuario.findOne({ email: normalizado }));
        res.json({ success: true, mensaje: 'Si el email existe y no está verificado, recibirás el link.' });
    } catch (err) {
        logger.error(`Error reenviando verificación: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// Estado y reenvío para la sesión iniciada (el aviso de la biblioteca y la notificación)
const enmascarar = e => String(e || '').replace(/^(.{1,2})[^@]*(@.*)$/, (_, a, b) => a + '•••' + b);
app.get('/auth/email-estado', verificarToken, async (req, res) => {
    const u = await Usuario.findOne({ usuario: req.usuario }).select('email emailVerificado').lean().catch(() => null);
    if (!u) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    res.json({ success: true, verificado: !!u.emailVerificado, email: enmascarar(u.email) });
});
app.post('/auth/email-reenviar', verificarToken, async (req, res) => {
    try {
        const ahora = Date.now(), kR = `reenvio:${req.usuario}`;
        if (await Limites.lleno(kR, 2 * Limites.MIN, 1)) return res.status(429).json({ success: false, error: 'Ya te enviamos el correo. Espera 2 minutos para pedir otro.' });
        if (await Limites.lleno(kR, Limites.DIA, 5)) return res.status(429).json({ success: false, error: 'Llegaste al límite de reenvíos de hoy. Revisa tu carpeta de spam.' });
        const usuario = await Usuario.findOne({ usuario: req.usuario });
        if (!usuario) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        if (usuario.emailVerificado) return res.json({ success: true, yaVerificado: true });
        const verifToken = crypto.randomBytes(32).toString('hex');
        await Usuario.updateOne({ _id: usuario._id }, { $set: { emailVerifToken: hashReset(verifToken), emailVerifExpires: new Date(ahora + 24 * 60 * 60 * 1000) } });
        const enviado = await sendEmail({ to: usuario.email, subject: '✅ Verifica tu email en Lurveta', html: emailVerifTemplate(usuario.usuario, `${API_URL_SELF}/auth/verify-email/${verifToken}`) });
        if (!enviado) return res.status(503).json({ success: false, error: 'No pudimos enviar el correo ahora mismo. Inténtalo en unos minutos.' });
        await Promise.all([Limites.sumar(kR, 2 * Limites.MIN), Limites.sumar(kR, Limites.DIA)]);
        res.json({ success: true, email: enmascarar(usuario.email) });
    } catch (err) {
        logger.error(`Error en email-reenviar: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// ══════════════════════════════════════════════════════════════
//  RECUPERACIÓN DE CONTRASEÑA
// ══════════════════════════════════════════════════════════════

app.post('/auth/forgot-password', [body('email').isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTS)], async (req, res) => {
    try {
        const { email } = req.body;
        const usuario = await Usuario.findOne({ email: email.toLowerCase() });
        // Se registró y no ha confirmado: todavía no hay contraseña que cambiar, le falta el correo para confirmar
        if (!usuario) await reenviarConfirmacion(email.toLowerCase(), null);
        if (!usuario || !(await correoPermitido('reset', email)))
            return res.json({ success: true, mensaje: 'Si el email está registrado, recibirás un link para restablecer tu contraseña.' });
        const resetToken = crypto.randomBytes(32).toString('hex');
        const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        await Usuario.updateOne({ _id: usuario._id }, { $set: { resetPasswordToken: hashReset(resetToken), resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000),
            resetCodigoHash: hashCodigo(usuario._id, codigo), resetCodigoExpires: new Date(Date.now() + 15 * 60 * 1000), resetCodigoIntentos: 0 } });
        const resetLink = `${APP_URL}?reset_token=${resetToken}`;
        await sendEmail({ to: email, subject: `🔑 ${codigo} es tu código para restablecer la contraseña de Lurveta`, html: emailResetTemplate(usuario.usuario, resetLink, codigo) });
        logger.info(`Reset de contraseña solicitado: @${usuario.usuario}`);
        res.json({ success: true, mensaje: 'Si el email está registrado, recibirás un link para restablecer tu contraseña.' });
    } catch (err) {
        logger.error(`Error en forgot-password: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// Lurveta Shield: el token del enlace solo se guarda como hash ("h1:" + SHA-256; tiene 256 bits de azar,
// no necesita sal ni coste). Quien lea la BD no puede restablecer contraseñas. Los enlaces en claro
// emitidos antes de este cambio siguen valiendo hasta su caducidad (1 h): un hash guardado no se
// acepta como token porque empieza por "h1:" y el token debe ser hexadecimal puro.
const { guardar: hashReset, buscar: tokenResetGuardado } = require('./modulos/shield/tokens');   // también para verificar email (H20)

// Código de 6 dígitos: se compara su hash (nunca se guarda el código); 5 intentos por código y 20 por IP/hora
const hashCodigo = (id, codigo) => crypto.createHash('sha256').update(`${id}:${codigo}:${JWT_SECRET}`).digest('hex');
app.post('/auth/reset-codigo', [body('email').isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTS), body('codigo').isString()], async (req, res) => {
    try {
        const errors = validationResult(req);
        const codigo = String(req.body.codigo || '').replace(/\D/g, '');
        if (!errors.isEmpty() || codigo.length !== 6) return res.status(400).json({ success: false, error: 'Escribe el código de 6 dígitos que te enviamos' });
        if (!(await Limites.permitir(`reset-codigo:${req.ip || ''}`, [[Limites.HORA, 20]]))) return res.status(429).json({ success: false, error: 'Demasiados intentos. Espera un rato y pide un código nuevo.' });
        const malo = { success: false, error: 'El código no es correcto o ya venció. Revisa tu correo o pide uno nuevo.' };
        const u = await Usuario.findOne({ email: req.body.email.toLowerCase() }).select('_id usuario resetCodigoHash resetCodigoExpires resetCodigoIntentos resetPasswordToken resetPasswordExpires').lean();
        if (!u || !u.resetCodigoHash || !u.resetCodigoExpires || u.resetCodigoExpires < new Date() || !u.resetPasswordToken || u.resetPasswordExpires < new Date()) return res.status(400).json(malo);
        // Shield D-02: el intento se reserva ANTES de comparar y en una sola operación: con «leer → comparar → sumar»
        // muchas peticiones en paralelo probaban más de 5 códigos.
        const turno = await Usuario.findOneAndUpdate({ _id: u._id, resetCodigoHash: u.resetCodigoHash, resetCodigoIntentos: { $not: { $gte: 5 } } }, { $inc: { resetCodigoIntentos: 1 } }, { returnDocument: 'after' }).select('resetCodigoIntentos').lean();
        if (!turno) return Auditoria.evento('código de recuperación agotado', u.usuario, req.ip, '', 400), res.status(400).json({ success: false, error: 'Superaste los intentos para este código. Pide uno nuevo.' });
        const a = Buffer.from(hashCodigo(u._id, codigo)), b = Buffer.from(u.resetCodigoHash);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            const quedan = Math.max(0, 5 - turno.resetCodigoIntentos);
            return res.status(400).json({ ...malo, quedan, error: quedan ? `El código no es correcto. Te quedan ${quedan} intento${quedan === 1 ? '' : 's'}.` : 'Superaste los intentos para este código. Pide uno nuevo.' });
        }
        // Un solo uso: el código se borra y se entrega un permiso NUEVO para elegir la contraseña
        // (en la BD solo está el hash del anterior; el enlace del correo deja de valer)
        const permiso = crypto.randomBytes(32).toString('hex');
        const w = await Usuario.updateOne({ _id: u._id, resetCodigoHash: u.resetCodigoHash }, { $set: { resetPasswordToken: hashReset(permiso), resetCodigoHash: null, resetCodigoExpires: null, resetCodigoIntentos: 0 } });
        if (!w.modifiedCount) return res.status(400).json(malo);
        res.json({ success: true, token: permiso, usuario: u.usuario });
    } catch (err) {
        logger.error(`Error en reset-codigo: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

app.post('/auth/reset-password', [body('token').notEmpty(), body('password').isLength({ min: 6 })], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ success: false, error: 'Token o contraseña inválidos' });
        const { token, password } = req.body;
        const candidatos = tokenResetGuardado(String(token));
        const usuario = candidatos.length ? await Usuario.findOne({ resetPasswordToken: { $in: candidatos }, resetPasswordExpires: { $gt: new Date() } }) : null;
        if (!usuario) return res.status(400).json({ success: false, error: 'El link es inválido o ya expiró. Solicita uno nuevo.' });
        // updateOne (no save): una cuenta antigua que no cumpla alguna validación actual no debe quedar sin poder recuperar su contraseña
        const hashed = await bcrypt.hash(password, 10);
        const resultado = await Usuario.updateOne(
            { _id: usuario._id, resetPasswordToken: usuario.resetPasswordToken, resetPasswordExpires: { $gt: new Date() } },
            { $set: { password: hashed, resetPasswordToken: null, resetPasswordExpires: null, resetCodigoHash: null, resetCodigoExpires: null, resetCodigoIntentos: 0 }, $inc: { sesionVer: 1, adminSesionVer: 1 } }
        );
        if (!resultado.modifiedCount) return res.status(400).json({ success: false, error: 'El link es inválido o ya expiró. Solicita uno nuevo.' });
        logger.info(`Contraseña restablecida: @${usuario.usuario}`);
        Auditoria.evento('contraseña restablecida', usuario.usuario, req.ip, 'sesiones anteriores cerradas');
        res.json({ success: true, mensaje: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
    } catch (err) {
        logger.error(`Error en reset-password: ${err.message}`);
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// ========== ADMIN AUTH ==========
// Roles (dueño + sub-admins), login con la cuenta, permisos, auditoría,
// anuncios y diagnóstico → rutas/adminPanel.js
const adminPanel = require('./rutas/adminPanel').registrar(app, {
    Usuario, Juego, Comentario, Notificacion, Pago, JWT_SECRET, logger, twoFactor, authLimiter,
});
const verificarAdmin = adminPanel.verificarAdmin;

// ── Cero tolerancia: aviso inmediato al equipo (app + push + correo) y panel de incidentes ──
const escH = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
CeroTolerancia.configurar({
    logger,
    avisar: async inc => {
        const dueños = require('./modulos/dueno').correos();
        const dest = (await Usuario.find({ $or: [{ email: { $in: dueños } }, { adminRol: { $nin: ['', null] }, adminPausado: { $ne: true } }] }).select('usuario').lean()).map(u => u.usuario);
        const cat = CeroTolerancia.MOTIVO[inc.categoria] || inc.categoria;
        const txt = `🚨 Nexa · Incidente de seguridad: @${inc.usuario} · ${cat} (${inc.donde}). Revísalo en el panel admin → Moderación → Incidentes.`;
        if (dest.length) {
            await Notificacion.insertMany(dest.map(d => ({ destinatario: d, tipo: 'sistema', emisor: 'NEXUS', itemTitle: 'Seguridad', mensaje: escH(txt), leida: false, fecha: new Date() })));
            push.alCrear(dest.map(d => ({ destinatario: d, emisor: 'NEXUS', tipo: 'sistema', itemTitle: '🚨 Incidente de seguridad', mensaje: `@${inc.usuario} · ${cat}` })));
        }
        const para = String(process.env.ALERTAS_EMAIL || '').split(',')[0].trim() || require('./modulos/dueno').correos()[0] || '';
        if (para) Promise.resolve(sendEmail({ to: para, subject: `🚨 Lurveta · Incidente de seguridad: ${cat}`,
            html: `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>🚨 Incidente de seguridad</h2><p><b>Usuario:</b> @${escH(inc.usuario)}<br><b>Categoría:</b> ${escH(cat)}<br><b>Dónde:</b> ${escH(inc.donde)}<br><b>Detectado por:</b> ${escH(inc.fuente)}${inc.confianza != null ? ` (${Math.round(inc.confianza * 100)} %)` : ''}<br><b>Cuenta restringida:</b> ${inc.restringida ? 'sí' : 'no'}</p><p>El contenido ya se bloqueó. La evidencia y el expediente completo (correo, IPs, cobros y pagos) están en el panel admin → Moderación → Incidentes, listos para entregarlos a las autoridades.</p></div>` })).catch(() => {});
    },
});
const incidenteVista = (x, completo) => ({
    id: x._id, fecha: x.fecha, estado: x.estado, usuario: x.usuario, categoria: x.categoria, motivo: x.motivo, fuente: x.fuente, confianza: x.confianza,
    donde: x.donde, ref: x.ref, restringida: !!x.restringida, notas: x.notas || '', reportadoEn: x.reportadoEn || null,
    evidencia: x.evidencia, conexion: x.conexion, ...(completo ? { expediente: x.expediente } : { email: x.expediente?.email || '' }),
});
app.get('/admin/seguridad/incidentes', verificarAdmin, async (req, res) => {
    try {
        const lista = await CeroTolerancia.listar({ limite: parseInt(req.query.limit, 10) || 150, estado: ['abierto', 'reportado', 'descartado'].includes(req.query.estado) ? req.query.estado : undefined });
        const abiertos = await CeroTolerancia.col().countDocuments({ estado: 'abierto' });
        res.json({ success: true, abiertos, lista: lista.map(x => incidenteVista(x, false)) });
    } catch (e) { logger.error(`admin/seguridad: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo cargar' }); }
});
// Expediente completo para las autoridades (incluye los datos de cobro descifrados y el historial reciente)
app.get('/admin/seguridad/incidentes/:id/expediente', verificarAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
        const x = await CeroTolerancia.col().findOne({ _id: new mongoose.Types.ObjectId(req.params.id) });
        if (!x) return res.status(404).json({ success: false, error: 'No existe' });
        const u = await Usuario.findOne({ usuario: x.usuario }).select('cobro').lean();
        // Los datos de cobro descifrados solo los ven el dueño o quien tiene permiso de finanzas
        const veCobro = req.admin?.rol === 'owner' || (Array.isArray(req.admin?.permisos) && req.admin.permisos.includes('finanzas'));
        const cobro = veCobro && u?.cobro?.cifrado ? require('./rutas/cobros').descifrar(u.cobro.cifrado) : null;
        const [actual, otros, mensajes, publicaciones] = await Promise.all([
            CeroTolerancia.expediente(x.usuario),
            CeroTolerancia.col().find({ usuario: x.usuario }).project({ fecha: 1, categoria: 1, donde: 1, estado: 1 }).sort({ fecha: -1 }).limit(50).toArray(),
            Mensaje.find({ $or: [{ de: x.usuario }, { para: x.usuario }] }).select('de para texto imagen fecha').sort({ fecha: -1 }).limit(200).lean().then(ms => ms.map(m => ({ ...m, texto: require('./modulos/shield/chat').abrir(m._id, 'texto', m.texto) }))),
            Juego.find({ usuario: x.usuario }).select('title link category status createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        ]);
        logger.warn(`[cero-tolerancia] expediente de @${x.usuario} generado por @${req.admin?.usuario || '?'}`);
        // Lectura sensible (datos de cobro y mensajes privados): queda en la auditoría aunque sea un GET
        Auditoria.registrar({ admin: req.admin?.usuario, rol: req.admin?.rol, accion: 'GET /admin/seguridad/incidentes/expediente', objetivo: x.usuario, ip: req.ip });
        res.json({ success: true, generado: new Date(), plataforma: 'LURVETA · lurveta.com · mr.m0onster@protonmail.com', incidente: incidenteVista(x, true),
            cuentaActual: { ...actual, datosCobroCompletos: veCobro ? cobro : 'Solo el dueño o finanzas' }, otrosIncidentes: otros, historial: { mensajesPrivados: mensajes, publicaciones } });
    } catch (e) { logger.error(`admin/seguridad expediente: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo generar' }); }
});
app.post('/admin/seguridad/incidentes/:id', verificarAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
        const estado = ['abierto', 'reportado', 'descartado'].includes(req.body.estado) ? req.body.estado : null;
        const set = { ...(estado ? { estado } : {}), ...(typeof req.body.notas === 'string' ? { notas: req.body.notas.slice(0, 1000) } : {}), ...(estado === 'reportado' ? { reportadoEn: new Date() } : {}), revisadoPor: req.admin?.usuario || '' };
        const x = await CeroTolerancia.col().findOneAndUpdate({ _id: new mongoose.Types.ObjectId(req.params.id) }, { $set: set }, { returnDocument: 'after' });
        const doc = x?.value !== undefined ? x.value : x;
        if (!doc) return res.status(404).json({ success: false, error: 'No existe' });
        if (req.body.quitarRestriccion) await Usuario.updateOne({ usuario: doc.usuario }, { $set: { restriccionSeguridad: false, restriccionMotivo: '' } });
        res.json({ success: true, incidente: incidenteVista(doc, false) });
    } catch (e) { res.status(500).json({ success: false, error: 'No se pudo guardar' }); }
});
// Nexa como asistente del panel: briefing priorizado + chat con los datos del admin
require('./rutas/adminNexus').registrar(app, { verificarAdmin, Juego, Usuario, Comentario, Pago, logger });
require('./rutas/nexaAgente').registrar(app, { verificarAdmin, logger });   // Nexa como agente (etapa 1: observador)

// ==========================================
// ⭐ RUTAS DE ECONOMÍA
// ==========================================

// Descarga directa (GET /descargas/:id), saldo, referidos y retiros
const _economia = require('./rutas/economia')({ APP_URL, Archivos: require('./modulos/archivos'), DescargaIP, EMAIL_NORMALIZE_OPTS, JWT_SECRET, Juego, Limites, MAX_DOWNLOADS_PER_IP_PER_DAY, MIN_WITHDRAWAL, Moderacion, Pago, Referidos, StatsItems, Usuario, app, body, calcularScoreRecomendacion, crearNotif, fraudDetector, gamification, logger, mongoose, recommendations, usuarioOpcional, validationResult, verificarAdmin, verificarToken });   // Economía: visualizaciones de publicidad, saldo, referidos y retiros

// ── TARJETAS ──────────────────────────────────────────────────────────────────

// GET /economia/mis-tarjetas — listar tarjetas del usuario
require('./rutas/tarjetas')({ Juego, Pago, Usuario, app, body, config, paypalPayouts, gamification, logger, mongoose, param, validationResult, verificarAdmin, verificarToken });   // Tarjetas de pago guardadas y procesamiento de retiros (finanzas)

// ==========================================
// ⭐ AUTENTICACIÓN
// ==========================================

// ── Identidad única: nombre de usuario y email ─────────────────────────
// El nombre se guarda en minúsculas, así "Pepe" y "pepe" son la MISMA cuenta.
// Solo a-z, 0-9 y _ (evita nombres casi idénticos con espacios, puntos o
// letras de otros alfabetos que se ven iguales, ej. "pеpe" con е cirílica).
// Sesión web opcional. Los clientes heredados conservan Bearer hasta migrar su transporte completo.
app.get('/auth/cookie-session', verificarToken, (req, res) => res.json({ success: true, usuario: req.usuario }));
app.post('/auth/cookie-logout', verificarToken, async (req, res, next) => {
    if (!cookiesSesion.solicita(req) || !req.userTokenData.cookie || !req.userTokenData.jti) return res.status(400).json({ success: false, error: 'Se requiere sesión de cookie' });
    try { await SesionWebRevocada.updateOne({ _id: req.userTokenData.jti }, { $setOnInsert: { expira: new Date(req.userTokenData.exp * 1000) } }, { upsert: true }); cookiesSesion.borrar(req, res, 'web'); Auditoria.evento('sesión cerrada', req.usuario, req.ip, 'cookie revocada'); res.json({ success: true }); } catch (e) { next(e); }
});
// Cerrar solo ESTA sesión de una app instalada (token Bearer): deja de valer en el servidor, no solo en el teléfono.
app.post('/auth/logout', verificarToken, salir({
    tokenDePeticion, auditar: req => Auditoria.evento('sesión cerrada', req.usuario, req.ip, 'token revocado'),
    revocar: (id, expira) => SesionWebRevocada.updateOne({ _id: id }, { $setOnInsert: { expira } }, { upsert: true }),
}));
// Shield D-14: cerrar la sesión en TODOS los dispositivos sin cambiar la contraseña (un Bearer de 30 días no se podía
// revocar de otra forma). Sube sesionVer: todos los tokens y cookies anteriores, y las sesiones del panel, dejan de valer.
app.post('/auth/logout-all', verificarToken, async (req, res, next) => {
    try {
        await Usuario.updateOne({ usuario: req.usuario }, { $inc: { sesionVer: 1, adminSesionVer: 1 } });
        if (cookiesSesion.solicita(req)) cookiesSesion.borrar(req, res, 'web');
        Auditoria.evento('sesiones cerradas en todos los dispositivos', req.usuario, req.ip);
        res.json({ success: true, mensaje: 'Se cerró tu sesión en todos los dispositivos. Vuelve a entrar.' });
    } catch (e) { next(e); }
});
require('./rutas/legal').registrar(app, { verificarToken, tokenDePeticion, ipDe: req => CeroTolerancia.ipDe(req), cuentaDe: usuario => Usuario.findOne({ usuario }).select('_id').lean(), mongoose, logger });   // Constancia de aceptación de Términos y Privacidad (por cuenta y sesión)
const { errorNombreUsuario, mensajeDuplicado } = require('./rutas/auth')({ API_URL_SELF, EMAIL_NORMALIZE_OPTS, Limites, RegistroPendiente, Usuario, app, bcrypt, body, crypto, correoPermitido, emailVerifTemplate, firmarToken, gamification, gmailLegacyEmail, logger, sendEmail, twoFactor, validationResult });   // Autenticación: registro, login y sesión

// ==========================================
// ⭐ ADMIN DASHBOARD
// ==========================================

const _admin = require('./rutas/admin')({ Comentario, DescargaIP, Juego, Notificacion, Pago, Usuario, app, body, gameDetector, logger, param, series, validationResult, verificarAdmin });   // Panel admin: estadísticas, usuarios, pagos y contenido
const { revisionIA } = _admin;


const _items = require('./rutas/items')({ CeroTolerancia, ContenidoLegal, Juego, Limites, Moderacion, Notificacion, Ranking, Reporte, Sospecha, StatsItems, Usuario, app, body, cacheado, calcularScoreRecomendacion, cloudinary, crearNotif, esCategoriaRom, gameDetector, gamification, logger, moderarPublicacion, mongoose, nexusLLM, nexusMentor, param, recommendations, revisionIA, series, usuarioOpcional, validationResult, verificarAdmin, verificarToken });   // Publicaciones: catálogo, publicar, editar y reportes
const { LINKS_PERMITIDOS, errorLinkPublicacion } = _items;
_admin.vincularTarde({ errorLinkPublicacion });   // rutas/admin.js usa estas dependencias, creadas después de registrar el módulo

// ==========================================
// ⭐ USUARIOS — con paginación en /auth/users/public
// ==========================================

// ⭐ OPTIMIZADO: paginación para evitar traer todos los usuarios
require('./rutas/usuarios')({ Juego, Usuario, adminPanel, app, body, cacheado, logger, mongoose, recalcularScoresUsuario, verificarAdmin });   // Usuarios: listado público y gestión en el panel admin

// ========== PERFIL ==========

// Endpoint dedicado para Nexa — devuelve solo las stats que necesita, sin bajar lista completa
const CodigoCuenta = require('./modulos/codigoCuenta')({ Usuario, secreto: JWT_SECRET, sendEmail, enmascarar, logger });
const { urlImagenSegura } = require('./rutas/perfil')({ CodigoCuenta, API_URL_SELF, EMAIL_NORMALIZE_OPTS, Extras, Juego, UCmod, Usuario, adminPanel, app, bcrypt, body, cacheado, cloudinary, crearNotif, crypto, emailVerifTemplate, errorNombreUsuario, firmarToken, logger, mensajeDuplicado, mongoose, sendEmail, validationResult, verificarToken });   // Perfil: datos, seguidores, ajustes y subida directa a Cloudinary

// ========== COMENTARIOS ==========

require('./rutas/comentarios')({ CeroTolerancia, Comentario, Extras, Juego, Limites, Moderacion, app, body, crearNotif, gamification, logger, validationResult, verificarAdmin, verificarToken });   // Comentarios

// ========== FAVORITOS ==========

// GET /publicar/sospecha?titulo=&categoria= → aviso en vivo al escribir el nombre en Publicar
require('./rutas/interacciones')({ Extras, Favorito, Juego, Limites, Sospecha, app, body, calcularScoreRecomendacion, crearNotif, gamification, logger, mongoose, nexusMemoria, param, recommendations, validationResult, verificarAdmin, verificarToken });   // Favoritos, me gusta y verificación de títulos comerciales

// ========== FRAUDE ==========

require('./rutas/fraude')({ app, body, fraudDetector, logger, param, validationResult, verificarAdmin });   // Anti-fraude (panel admin)

// ========== NOTIFICACIONES ==========

require('./rutas/notificaciones')({ Juego, Notificacion, Usuario, app, logger, mongoose, nexusMemoria, push, verificarToken, APP_URL });   // Notificaciones y push

// ========== CHAT ==========

// ══════════════════════════════════════════════════════════════════
//  CHAT v2 — mensajes privados entre seguidores mutuos
//  · Últimos N mensajes + paginación hacia atrás (antes se devolvían los
//    200 MÁS ANTIGUOS: en chats largos los nuevos nunca aparecían).
//  · Cursor del SERVIDOR (no del reloj del móvil) y cambios incrementales:
//    leído, editado, reacciones y borrados llegan en el polling.
//  · Responder, reaccionar, editar (15 min), borrar para todos (24 h) o
//    solo para mí, "escribiendo…", bloqueo y vaciar chat solo para mí.
// ══════════════════════════════════════════════════════════════════
require('./rutas/chat')({ CeroTolerancia, Limites, Mensaje, Moderacion, Notificacion, Usuario, app, imagenes, logger, push, urlImagenSegura, verificarToken });   // Chat privado

// ========== STORIES ==========

require('./rutas/stories')({ CeroTolerancia, Story, Usuario, app, imagenes, logger, verificarToken });   // Stories

// ========== HEALTHCHECK ==========
const commit = require('./modulos/versionDespliegue').commitDesplegado();
// Salud para Railway y el monitor de caídas: 503 si la base no responde.
app.get('/salud', async (req, res) => {
    const db = mongoose.connection.readyState === 1 && await mongoose.connection.db.admin().ping().then(() => true).catch(() => false);
    res.status(db ? 200 : 503).set('Cache-Control', 'no-store').json({ ok: db, db, uptime: Math.round(process.uptime()), hora: new Date().toISOString(),
        commit, version: commit?.slice(0, 7) || null });
});

// Errores de JavaScript de los visitantes (public/upgames-errores.js)
const RUIDO_JS = /ResizeObserver loop|Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|Non-Error promise rejection|Load failed|Failed to fetch|NetworkError|AbortError|cancelad|The operation was aborted/i;
app.post('/errores/cliente', async (req, res) => {
    res.status(204).end();
    try {
        const b = req.body || {}, mensaje = String(b.mensaje || '').slice(0, 500);
        if (!mensaje || RUIDO_JS.test(mensaje) || RUIDO_JS.test(String(b.stack || ''))) return;
        if (!(await Limites.permitir(`err-js:${req.ip || ''}`, [[Limites.HORA, 30]]))) return;
        Alertas.registrar({ origen: 'navegador', mensaje, stack: String(b.stack || '').slice(0, 4000), pagina: String(b.pagina || '').slice(0, 200), navegador: String(req.headers['user-agent'] || '').slice(0, 200) });
    } catch (_) {}
});
app.get('/admin/sistema/errores', verificarAdmin, async (req, res) => {
    try { res.json({ success: true, errores: await Alertas.recientes(parseInt(req.query.limit, 10) || 60), sentry: !!process.env.SENTRY_DSN, correo: (process.env.ALERTAS_EMAIL || process.env.OWNER_EMAIL || '').split(',')[0].replace(/^(.{2})[^@]*/, '$1•••') }); }
    catch (e) { res.status(500).json({ success: false, error: 'No se pudo cargar' }); }
});

app.get('/', (req, res) => {
    res.json({
        status: 'UP',
        version: '4.0 - OPTIMIZADO',
        timestamp: new Date().toISOString(),
        features: [
            'Descarga directa sin publicidad (GET /descargas/:id)',
            'Control de IPs anti-bots (TTL 24h)',
            'Login dual (usuario/email)',
            'Pagos PayPal automatizados',
            'Panel Admin de Finanzas completo',
            'Sistema de links caídos',
            'Verificación de usuarios multi-nivel',
            'Detección automática de fraude',
            'Auto-marcación en lista negra',
            '⚡ Score calculado con 1 aggregation + $lookup',
            '⚡ Chat/conversaciones via aggregate (no carga en RAM)',
            '⚡ Favoritos con índice COLLSCAN eliminado',
            '⚡ JOB 7 usa bulkWrite (2 ops sin importar n° juegos)',
            '⚡ Score es fire & forget en likes/descargas',
        ]
    });
});

// ============================================================
// ⚙️ JOBS AUTOMÁTICOS
// ============================================================

const { iniciarJobsAutomaticos } = require('./modulos/tareas')({ Comentario, Juego, Notificacion, Sospecha, Usuario, crearNotif, imagenes, logger, memCache, recalcularScoresUsuario, recalcularTodosLosScores, revisionIA, series });   // Tareas automáticas del servidor

// ========== 🎮 DETECCIÓN DE JUEGOS ==========

// POST /items/detect-game — detecta juego a partir de título (usado en frontend al escribir)
require('./rutas/deteccionJuegos')({ Juego, Limites, app, body, gameDetector, logger, param, validationResult });   // Detección de juegos e intención de compra

// =============================================

// ─── Búsqueda avanzada ───────────────────────────────────────────────────────

require('./rutas/busqueda')({ app, logger, nexusMemoria, searchModule, usuarioOpcional });   // Búsqueda avanzada

// ─────────────────────────────────────────────────────────────────────────────

// ========== Nexa: publicación de proyectos (zona de Proyectos → categoría software) ==========
// Debe registrarse ANTES del handler 404 para que sus rutas y el hosting /u sean alcanzables.
const nexusPublish = require('./modulos/nexusPublish');
nexusPublish.registrar(app, { Juego, logger, soloHosting: true });   // la Nexa externa ya no publica: solo se sirven los proyectos existentes

// ========== Nexa: la IA nativa de Lurveta (Groq, misma BD y servidor) ==========
const nexusDeps = {
    verificarToken, usuarioOpcional, logger, config, LINKS_PERMITIDOS,
    Juego, Usuario, Favorito, series, search: searchModule, recommendations,
    academy: null,   // se enlaza más abajo, cuando Academy ya está registrada (Nexa consulta su catálogo)
};
// Nexa 0.6.7: versiones de la app Android. Las rutas de Nexa que usa la APP rechazan (426) una versión menor a la mínima;
// la web de Nexa no se toca. Va antes de las rutas para que el bloqueo corra primero. NEXA_APP_SIN_BLOQUEO=1 lo apaga.
const VersionApp = require('./modulos/nexus/versionApp');
let almacenApp = null;
const versionApp = VersionApp.crear({ repo: VersionApp.repoMongo(mongoose), almacen: () => (almacenApp = almacenApp || require('./modulos/almacenamiento').crear()), logger });
app.use(VersionApp.RUTAS_APP, (req, res, next) => Ayuda.toca(req, usuarioOpcional(req)) ? next() : versionApp.exigir(req, res, next));
const nexusRutas = require('./rutas/nexus').registrar(app, nexusDeps);
require('./rutas/nexusManos').registrar(app, { verificarToken, Usuario, logger, versionApp });   // app Android de Nexa: manos y órdenes al agente (solo el dueño en la fase de prueba)
require('./rutas/nexaLurveta').registrar(app, { ...nexusDeps, Comentario, Mensaje, Notificacion });   // Nexa 0.7: asistente dentro de Lurveta (solo la cuenta que pregunta)
require('./rutas/nexaCreador').registrar(app, { ...nexusDeps, Comentario });   // Nexa 0.7: su día, comparar, alertas y su semana (según el plan)
require('./rutas/nexaVarios').registrar(app, nexusDeps);   // Nexa 0.7: las mismas rutinas en varios celulares, cifradas
require('./rutas/nexaReportes').registrar(app, { verificarToken, verificarAdmin, Usuario, logger });   // Nexa 0.7, beta: «reporta un fallo»; en el panel, solo el dueño
require('./rutas/casa').registrar(app, { verificarToken, verificarAdmin, Usuario, logger, puede: require('./modulos/nexus/planApp').encargos({ esDueno: u => require('./modulos/dueno').es(Usuario, u), cuenta: u => Usuario.findOne({ usuario: u }).select(require('./modulos/nexus/planApp').CAMPOS).lean() }) });   // La casa de Nexa (encargos largos): apagada mientras NEXA_CASA no sea 1
require('./rutas/creaciones').registrar(app, { verificarToken, Usuario, logger, mongoose, baseUrl: API_URL_SELF });   // Nexa 0.7: páginas, modelos 3D y documentos; apagado mientras NEXA_CREACIONES no sea 1
// ================================================================================================

// ========== MEJORAS v2 ==========
// Búsqueda, recomendaciones, gamificación, 2FA, analíticas, social y referidos.
// Antes se registraba DESPUÉS del handler 404 → sus 37 rutas respondían "Endpoint no encontrado".
const rutasMejoras = require('./rutas/rutasMejoras');
rutasMejoras.registrar(app, { verificarToken, verificarAdmin });
// ================================

// ========== LIVE: transmisiones, chat en tiempo real, monedas y regalos ==========
const server = require('http').createServer(app);
const live = require('./rutas/live').registrar(app, server, {
    verificarToken, verificarAdmin, Usuario, Notificacion, logger, config, validarSesion, usuarioOpcional,
    estaSuspendido: u => adminPanel.estaSuspendido(u), getPayPalAccessToken,
});
// Lurveta RACING (games/monoplaza): mejoras y cosméticos con Lurs y salas multijugador (Socket.IO /apexgp)
require('./rutas/apexgp').registrar(app, { verificarToken, Usuario, LiveTx: live.LiveTx, io: live.io, logger, JWT_SECRET, estaSuspendido: u => adminPanel.estaSuspendido(u) });

// Acceso directo (legado): la descarga ya es directa para todos; se conservan los accesos comprados y sus pagos
const mercadoPago = require('./modulos/mercadopago').crear();
const accesoDirecto = require('./rutas/accesoDirecto').registrar(app, { verificarToken, Juego, Usuario, LiveTx: live.LiveTx, logger });
// Tienda: Premium, "Mi plan", tarjeta con Mercado Pago, PayPal, saldo y monedas
const tienda = require('./rutas/tienda').registrar(app, {
    verificarToken, Usuario, Juego, LiveTx: live.LiveTx, Notificacion, paypal: live.paypal, mp: mercadoPago,
    acceso: accesoDirecto, logger, apiUrlSelf: API_URL_SELF, olvidarPerfil: live.olvidarPerfil,
});
live.alRevertir((captureId, sancionar) => tienda.revertir(captureId, 'PayPal', sancionar));
live.alCompletar((orderID, usuario) => tienda.completarPayPal(orderID, usuario));
// Comprar un plan en la ventana de Mercado Pago o PayPal, desde la app de Nexa o la web (mismo precio y misma entrega que la tienda)
require('./rutas/compras').registrar(app, { verificarToken, Usuario, tienda, paypal: live.paypal, mongoose, urlApi: () => API_URL_SELF, notificacionMP: tienda.notificacionMP, logger });
// Usos extra de los Lurs: estilo, apoyar, revisión prioritaria, misiones (Super Chat está en live)
require('./rutas/business').registrar(app, { verificarToken, verificarAdmin, Usuario, Juego, logger });
// Números en tiempo real: panel admin (GET /admin/panel/vivo) y MCP de solo lectura para Claude (/mcp/<LURVETA_MCP_TOKEN>)
{
    const PV = require('./modulos/panelVivo'), depsVivo = { Archivos: require('./modulos/archivos'), AutoP: require('./modulos/autopruebaAlmacenamiento') };
    app.get('/admin/panel/vivo', verificarAdmin, async (req, res) => {
        try { res.set('Cache-Control', 'private, no-store').json({ success: true, vivo: await PV.resumen(depsVivo) }); }
        catch (e) { logger.warn(`[panel/vivo] ${e.message}`); res.status(500).json({ success: false, error: 'No se pudieron leer las cifras en vivo' }); }
    });
    require('./modulos/mcpLurveta').registrar(app, { mongoose, logger, ...depsVivo });
}   // Lurveta Business: experiencia Personal/Business (bandera BUSINESS_EXPERIENCE_ENABLED)
require('./rutas/extrasUC').registrar(app, { verificarToken, verificarAdmin, Usuario, Juego, LiveTx: live.LiveTx, Notificacion, logger, olvidarPerfil: live.olvidarPerfil });
// Lurveta Academy: cursos (650 Lurs o Premium mensual/anual), aprendizaje, evaluaciones, certificados y tutor Nexa
// En producción las URLs firmadas de los archivos apuntan al dominio de la API; en local, al propio servidor.
const academy = require('./rutas/academy').registrar(app, {
    verificarToken, usuarioOpcional, Usuario, LiveTx: live.LiveTx, Notificacion, logger,
    llm: nexusLLM, nexusCuota: nexusRutas, apiUrl: config.NODE_ENV === 'production' ? API_URL_SELF : '', cloudinary,
});
nexusDeps.academy = academy;
tienda.vincular({ alRevertirCompra: academy.alRevertirCompra });   // contracargo de Lurs → cursos pagados con ellos en revisión
require('./rutas/adminAcademy').registrar(app, { verificarAdmin, Usuario, LiveTx: live.LiveTx, Notificacion, logger, academy });
// Reseñas con estrellas y colecciones de publicaciones
// Métricas de producto (eventos anónimos + panel admin)
require('./rutas/metricas').registrar(app, { verificarAdmin, Usuario, Juego, Limites, logger });
// Informe mensual de actividad (descarga en CSV/JSON y aviso al dueño al empezar cada mes)
require('./rutas/informes').registrar(app, { verificarAdmin, Usuario, Juego, Comentario, Pago, Reporte, sendEmail, logger, ownerEmails: require('./rutas/adminPanel').ownerEmails });
// Compatibilidad real por dispositivo ("funcionó en mi Snapdragon a 45 FPS")
require('./rutas/compat').registrar(app, { verificarToken, Juego, Moderacion, Limites, logger });
require('./rutas/social').registrar(app, { verificarToken, verificarAdmin, usuarioOpcional, Usuario, Juego, Moderacion, Limites, crearNotif, logger });
// Grupos y comunidades del chat (rutas/grupos.js): cero tolerancia y +18 incluidos
require('./rutas/grupos').registrar(app, { verificarToken, Usuario, Notificacion, push, imagenes, urlImagenSegura, Moderacion, CeroTolerancia, Limites, logger });
// Panel admin → Economía (Lurs, ventas, Premium, Nexa, destacadas)
require('./rutas/adminEconomia').registrar(app, { verificarAdmin, Usuario, Juego, LiveTx: live.LiveTx, Pago, Notificacion, logger, olvidarPerfil: live.olvidarPerfil });
// Panel admin → Empresa (solo el dueño): estado de resultados, costos, caja, operación, crecimiento y respaldo
require('./rutas/empresa').registrar(app, { verificarAdmin, Usuario, Juego, Pago, LiveTx: live.LiveTx, logger, correo, mercadoPago, getPayPalAccessToken, cloudinary, puerto: config.PORT, sitioUrl: APP_URL });
// Estado del correo y envío de prueba (panel admin → Sistema)
app.get('/admin/sistema/email', verificarAdmin, async (req, res) => res.json({ success: true, ...(await correo.verificar()), ...correo.estado() }));
app.post('/admin/sistema/email-prueba', verificarAdmin, async (req, res) => {
    const para = String(req.body?.para || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(para)) return res.status(400).json({ success: false, error: 'Escribe un email válido' });
    const ok = await sendEmail({ to: para, subject: '✅ Prueba de correo de Lurveta', html: emailAvisoTemplate('equipo', 'Si lees esto, los correos de Lurveta (verificación de email, recuperar contraseña y avisos) ya funcionan.') });
    res.status(ok ? 200 : 502).json({ success: ok, ...correo.estado(), error: ok ? undefined : (correo.estado().detalle || 'No se pudo enviar') });
});
// Métodos de cobro de los creadores: PayPal o Mercado Pago (cifrados)
const cobros = require('./rutas/cobros').registrar(app, { verificarToken, verificarAdmin, Usuario, logger, sendEmail, plantillaAviso: emailAvisoTemplate });
// contracargos de pases pagados con PayPal
_economia.vincularTarde({ cobros, live });   // rutas/economia.js usa estas dependencias, creadas después de registrar el módulo
// =================================================================================

// ========== SEO: SITEMAP ==========
// Lista pública de todo lo indexable (publicaciones aprobadas y perfiles con aportes).
// Una acción de GitHub la copia a diario a public/sitemap.xml del sitio (mismo dominio
// que las páginas, como exige Google).
const { paginasSeoPronto } = require('./rutas/seo')({ Juego, Seo, Usuario, app, cacheado, gameDetector, logger, memCache });   // SEO: sitemap y datos de páginas estáticas
avisarPaginas = paginasSeoPronto;   // también al aprobar, editar, rechazar o borrar
_items.vincularTarde({ paginasSeoPronto });   // rutas/items.js usa estas dependencias, creadas después de registrar el módulo

// Lurveta Blogs: el creador arma su sitio (temas, entradas, páginas) y se sirve en /b/<direccion> o en su dominio
blogsPorHost = require('./rutas/blogs').registrar(app, { verificarToken, verificarAdmin, Usuario, Juego, Limites, Moderacion, CeroTolerancia, fraudDetector, logger, mongoose, APP_URL, API_URL_SELF, JWT_SECRET, Comentario, Notificacion, crearNotif, gamification }).porHost;

// ========== MANEJO DE ERRORES ==========
app.use((req, res) => {
    res.status(404).json({ error: "Endpoint no encontrado" });
});

const corsAvisado = new Map();   // origen → ms del último aviso (un origen insistente no llena el registro)
app.use((err, req, res, next) => {
    if (err?.cors) {
        // Origen no permitido: un programa ajeno consultando la API. No es un error del servidor (no alerta ni cuenta como error)
        if (Date.now() - (corsAvisado.get(err.origen) || 0) > 10 * 60e3) {
            if (corsAvisado.size > 200) corsAvisado.clear();
            corsAvisado.set(err.origen, Date.now());
            logger.warn(`[cors] origen no permitido: ${String(err.origen).slice(0, 120)} (se avisa una vez cada 10 min por origen)`);
        }
        return res.status(403).json({ error: 'Origen no permitido' });
    }
    if (err?.type === 'entity.too.large')
        return res.status(413).json({ success: false, error: 'La solicitud supera el tamaño permitido.', code: 'BODY_TOO_LARGE' });
    if (err?.type === 'entity.parse.failed')
        return res.status(400).json({ success: false, error: 'El cuerpo de la solicitud no es válido.' });
    logger.error(`Error: ${err?.message || "unknown"}`);
    res.status(500).json({ error: "Error interno del servidor" });
});

// ========== APAGADO ORDENADO (cada deploy de Railway envía SIGTERM) ==========
let apagando = false;
function apagar(senal) {
    if (apagando) return;
    apagando = true;
    logger.info(`[proceso] ${senal} recibido: cerrando conexiones…`);
    live.io.close();                      // los clientes de Socket.IO se reconectan solos al nuevo proceso
    server.close(() => mongoose.connection.close(false).finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8000).unref();
}
process.on('SIGTERM', () => apagar('SIGTERM'));
process.on('SIGINT', () => apagar('SIGINT'));

// ========== INICIAR SERVIDOR ==========
const PORT = config.PORT;
// Shield con KMS (SHIELD_KMS): no se atiende ninguna petición hasta desenvolver las claves; si falla, no arranca.
// Sin KMS (lo normal hoy) arranca igual que antes.
// Shield D-13: la configuración de claves se valida SIEMPRE antes de escuchar. Antes solo con KMS: una clave mal escrita
// (longitud, kid activo inexistente) se descubría en la primera petición y los datos de cobro volvían en silencio a la
// clave derivada de JWT_SECRET. Ahora el proceso no arranca y el motivo queda en el log (sin valores).
require('./modulos/shield/cripto').iniciar().then(s => { logger.info(`[shield] cifrado de campos: ${s.activo ? `ACTIVO · proveedor ${s.proveedor} · clave activa ${s.kidActiva}` : 'inactivo (sin claves configuradas o sin SHIELD_ENV_EN_PRODUCCION=1)'}`); }).then(() => server.listen(PORT, () => {
    logger.info(`SERVIDOR CORRIENDO EN PUERTO ${PORT}`);
    logger.info(`Endpoint: http://localhost:${PORT}`);
    logger.info('Sin publicidad: descarga directa; abrir un enlace es una métrica, no dinero');
    logger.info(`Métrica de descargas: máx ${MAX_DOWNLOADS_PER_IP_PER_DAY} por visitante, publicación y día`);
    logger.info(`Detección de fraude: ACTIVA | Auto-lista negra: HABILITADA`);

    const alConectar = () => {
        // Crear índices faltantes al arrancar (idempotente)
        crearIndices().catch(err => logger.warn(`crearIndices: ${err.message}`));
        auditarIdentidades().catch(err => logger.warn(`auditarIdentidades: ${err.message}`));
        // Iniciar jobs automáticos
        iniciarJobsAutomaticos();
        push.iniciar({ logger });   // claves VAPID (generadas y guardadas en Mongo si no hay variables)
    };
    // Si Mongo conectó ANTES de que el servidor escuchara, 'open' ya ocurrió y
    // nunca se dispararía: índices y jobs (verificación, links caídos…) no correrían.
    if (mongoose.connection.readyState === 1) alConectar();
    else mongoose.connection.once('open', alConectar);
}), e => { logger.error(`[shield] arranque con KMS: ${e.message}`); process.exit(1); });   // también claves de entorno mal escritas (D-13)

/**
 * Garantiza nombres y emails únicos a nivel de base de datos. Si ya existen
 * duplicados (cuentas creadas antes de las validaciones), el índice único no
 * puede crearse: se registran en el log para que el admin los resuelva.
 */
async function auditarIdentidades() {
    try {
        await Usuario.createIndexes();
    } catch (err) {
        logger.error(`[identidad] No se pudo asegurar el índice único de usuarios: ${err.message}`);
    }
    for (const campo of ['usuario', 'email']) {
        const dups = await Usuario.aggregate([
            { $group: { _id: { $toLower: `$${campo}` }, n: { $sum: 1 }, cuentas: { $push: '$usuario' } } },
            { $match: { n: { $gt: 1 } } },
            { $limit: 50 }
        ]);
        if (dups.length) logger.warn(`[identidad] ${dups.length} ${campo}(s) duplicado(s): ` + dups.map(d => campo === 'email' ? `[${d.cuentas.join(', ')}]` : `${d._id} → [${d.cuentas.join(', ')}]`).join(' | '));
        else logger.info(`[identidad] Sin ${campo}s duplicados ✓`);
    }
}
