/**
 * Versiones de la app Android de Nexa (0.6.7): qué versión está publicada, la mínima que se puede usar y la descarga.
 *
 *   GET  /nexus/app/version              → { ok, version: { codigo, nombre, sha256, bytes, cambios, minimo } | null }
 *   GET  /nexus/app/apk/:codigo          → { ok, url }  (dirección firmada del almacenamiento, 10 minutos; la pública, sin sesión)
 *   POST /nexus/app/publicar/iniciar     { codigo, nombre, sha256, bytes, cambios } → { ok, subida, partes: [url] }
 *   POST /nexus/app/publicar/completar   { codigo, subida } → { ok, version }  (el servidor calcula el SHA-256 él mismo)
 *   POST /nexus/app/minimo               { codigo } → { ok, minimo }  (nunca por encima de la publicada; queda registro)
 *   POST /nexus/app/minimo/atras         → { ok, minimo }  (vuelve al mínimo anterior)
 *
 *   GET  /nexus/publica                  → { ok, abierta, permitido, pais, version } (página de descarga, sin sesión)
 *
 * Dos canales: «prueba» (el de siempre) y «publica» (cabecera X-Nexa-Canal, ?nexa_c= o `canal` al publicar). Cada uno
 * tiene sus versiones, su mínima y su APK; publicar en uno nunca toca el otro.
 * El de prueba es solo para la cuenta del dueño (OWNER_EMAIL); la APK no queda en ningún enlace público.
 * El público se abre con NEXA_PUBLICA=1: antes, solo lo ve el dueño.
 * Publicar desde GitHub (workflow «APK Nexa» con publicar=true): las DOS rutas de publicar aceptan también la cabecera
 * X-Nexa-Publicar con la clave NEXA_APP_PUBLICAR_CLAVE (variable de Railway, mínimo 32 caracteres; la misma va en un
 * secreto de GitHub). Esa clave solo inicia y completa una subida: no lee versiones, no descarga APK, no toca la mínima
 * ni sirve para nada más del servidor. Sin la variable, publicar con clave queda apagado.
 * El bloqueo del lado del servidor (exigir): las rutas de Nexa que usa la APP responden 426 ACTUALIZACION_REQUERIDA a
 * una versión menor a la mínima, o a una petición de la app sin versión o con una inválida. La web de Nexa nunca se
 * bloquea por esto. NEXA_APP_SIN_BLOQUEO=1 lo apaga del todo (volver atrás rápido desde Railway).
 * La versión que declara la app (X-Nexa-Version) se puede falsificar: esto frena a una app vieja, no a quien la imite.
 */
'use strict';
const crypto = require('crypto');

const { canalDe, abierta, beta } = require('./planApp');
const Pais = require('./paisApp');

const CANAL = 'prueba', PARTE = 10 * 1024 * 1024, TOPE = 200 * 1024 * 1024;
const CABECERA_PUBLICAR = 'x-nexa-publicar', MIN_CLAVE = 32;

/** ¿La clave que llega es la de publicar? Comparación en tiempo constante; nunca se escribe la clave en ningún lado. */
function clavePublicarValida(dada, env = process.env) {
    const real = String(env.NEXA_APP_PUBLICAR_CLAVE || '');
    if (real.length < MIN_CLAVE || typeof dada !== 'string' || !dada) return false;
    const h = s => crypto.createHash('sha256').update(s).digest();
    return crypto.timingSafeEqual(h(dada), h(real));
}
/** Las rutas de Nexa que usa la app y se bloquean con una versión vieja. Quedan abiertas: la sesión (/auth), /nexus/app/*
 *  (consultar y descargar la actualización), /nexus/status y lo de la web que la app no usa. La emergencia no pasa por el servidor. */
const RUTAS_APP = ['/nexus/plan', '/nexus/manos', '/nexus/asistir', '/nexus/datos', '/nexus/redactar', '/nexus/chat', '/nexus/pantalla', '/nexus/ausencia', '/nexus/atender', '/nexus/agente', '/nexus/github', '/nexus/publicar', '/nexus/historial', '/nexus/cuota', '/nexus/lurs', '/nexus/reportes'];
const ORIGENES_APP = new Set(['http://localhost', 'https://localhost', 'capacitor://localhost']);

/** ¿La petición viene de la app (parte nativa o su interfaz)? La web de Nexa (lurveta.com) no. */
function esApp(req) {
    const h = req.headers || {};
    if (h['x-nexa-version'] !== undefined || (req.query && req.query.nexa_v !== undefined)) return true;
    if (/\bNexaAndroid\b/.test(String(h['user-agent'] || ''))) return true;
    return ORIGENES_APP.has(String(h.origin || '').toLowerCase());
}

/** La versión que declara la app (versionCode); -1 si falta o no es un número válido. */
function versionDe(req) {
    // La parte nativa la manda en la cabecera; la interfaz de la app, en la dirección (?nexa_v=), para no tocar el CORS
    const v = String((req.headers || {})['x-nexa-version'] ?? req.query?.nexa_v ?? '').trim();
    return /^\d{1,9}$/.test(v) ? Number(v) : -1;
}

const minimoReal = est => Math.min(est?.minimo || 0, est?.publicada?.codigo || 0);
const publico = (v, minimo) => v ? { codigo: v.codigo, nombre: v.nombre, sha256: v.sha256, bytes: v.bytes, cambios: v.cambios || '', minimo } : null;
const limpio = (t, n) => String(t ?? '').replace(/[\u0000-\u001f\u007f<>`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function validar(b = {}) {
    const codigo = Number(b.codigo), bytes = Number(b.bytes), nombre = String(b.nombre || '').trim(), sha256 = String(b.sha256 || '').trim().toLowerCase();
    if (!Number.isInteger(codigo) || codigo < 1 || codigo > 2e9) return 'codigo no válido';
    if (!/^\d{1,3}(\.\d{1,3}){1,3}$/.test(nombre)) return 'nombre no válido';
    if (!/^[0-9a-f]{64}$/.test(sha256)) return 'sha256 no válido';
    if (!Number.isInteger(bytes) || bytes < 1024 || bytes > TOPE) return 'bytes no válido';
    return null;
}

/** Repositorio en Mongo: versiones publicadas y el ajuste del mínimo, con su historial. */
function repoMongo(mongoose) {
    const V = mongoose.models.NexaAppVersion || mongoose.model('NexaAppVersion', new mongoose.Schema({
        canal: String, codigo: Number, nombre: String, sha256: String, bytes: Number, cambios: String, clave: String,
        publicadaEn: Date, por: String,
    }, { collection: 'nexa_app_versiones', versionKey: false }));
    const A = mongoose.models.NexaAppAjuste || mongoose.model('NexaAppAjuste', new mongoose.Schema({
        _id: String, minimo: { type: Number, default: 0 }, historial: [{ _id: false, minimo: Number, antes: Number, por: String, en: Date }],
        pendiente: { type: Object, default: null },
    }, { collection: 'nexa_app_ajustes', versionKey: false }));
    const de = canal => ({
        publicada: () => V.findOne({ canal }).sort({ codigo: -1 }).lean(),
        version: codigo => V.findOne({ canal, codigo }).lean(),
        guardarVersion: v => V.create({ canal, ...v }),
        ajuste: async () => (await A.findById(canal).lean()) || { _id: canal, minimo: 0, historial: [] },
        guardarAjuste: a => A.updateOne({ _id: canal }, { $set: { minimo: a.minimo, historial: a.historial.slice(-50), pendiente: a.pendiente ?? null } }, { upsert: true }),
    });
    return { ...de(CANAL), canal: de };   // sin decir canal: el de prueba, como siempre
}

/** El mismo contrato en memoria: lo usan las pruebas. */
function repoMemoria() {
    const canales = new Map();
    const de = canal => {
        if (canales.has(canal)) return canales.get(canal);
        const vs = []; let aj = { _id: canal, minimo: 0, historial: [], pendiente: null };
        const r = {
            publicada: async () => vs.slice().sort((a, b) => b.codigo - a.codigo)[0] || null,
            version: async codigo => vs.find(v => v.codigo === codigo) || null,
            guardarVersion: async v => { vs.push({ ...v }); },
            ajuste: async () => JSON.parse(JSON.stringify(aj)),
            guardarAjuste: async a => { aj = JSON.parse(JSON.stringify(a)); },
        };
        canales.set(canal, r);
        return r;
    };
    return { ...de(CANAL), canal: de };
}

function crear({ repo, almacen, logger = console, ahora = () => new Date(), env = process.env }) {
    // El estado se guarda unos segundos para no ir a la base en cada petición de la app
    // La de prueba y la pública son dos salidas del mismo código, cada una con sus versiones, su mínima y su APK
    const de = canal => canal === CANAL || !repo.canal ? repo : repo.canal(canal);
    const cache = new Map();   // canal → { est, en }
    const estado = async (canal = CANAL) => {
        const c = cache.get(canal);
        if (c && Date.now() - c.en < 15000) return c.est;
        const [publicada, aj] = await Promise.all([de(canal).publicada(), de(canal).ajuste()]);
        const est = { publicada, minimo: aj.minimo || 0 };
        cache.set(canal, { est, en: Date.now() });
        return est;
    };
    const olvidar = () => cache.clear();
    /** El canal que se publica o se ajusta: el del cuerpo («publica») o el de prueba. */
    const canalPub = req => req.body?.canal === 'publica' ? 'publica' : CANAL;

    /** Middleware del bloqueo: solo la app, solo por debajo de la mínima (que nunca pasa de la publicada). */
    const exigir = async (req, res, next) => {
        try {
            if (env.NEXA_APP_SIN_BLOQUEO === '1' || !esApp(req)) return next();
            const est = await estado(canalDe(req)), min = minimoReal(est);
            if (min <= 0) return next();
            const v = versionDe(req);
            if (v >= min) return next();
            return res.status(426).json({ ok: false, code: 'ACTUALIZACION_REQUERIDA',
                error: 'Esta versión de Nexa ya no se puede usar: hay que instalar la versión nueva.', version: publico(est.publicada, min) });
        } catch (e) {
            logger.warn?.(`[nexa-app] no se pudo comprobar la versión: ${e.message}`);
            return next();   // con la base caída no se deja a nadie por fuera
        }
    };

    async function version(req, res) {
        const est = await estado(canalDe(req));
        res.json({ ok: true, version: publico(est.publicada, minimoReal(est)), ...beta(env) });
    }

    async function apk(req, res) {
        const codigo = Number(req.params.codigo);
        const v = Number.isInteger(codigo) ? await de(canalDe(req)).version(codigo) : null;
        if (!v) return res.status(404).json({ ok: false, error: 'Esa versión no está publicada.' });
        const url = await almacen().urlDescarga(v.clave, { nombre: `Nexa-${v.nombre}.apk`, ttl: 600 });
        res.json({ ok: true, url });
    }

    async function iniciar(req, res) {
        const mal = validar(req.body);
        if (mal) return res.status(400).json({ ok: false, error: mal });
        const b = req.body, codigo = Number(b.codigo), canal = canalPub(req), repo = de(canal);
        const pub = await repo.publicada();
        if (pub && codigo <= pub.codigo) return res.status(409).json({ ok: false, error: `La publicada ya es la ${pub.codigo}: la nueva tiene que ser mayor.` });
        // Sin punto ni mayúsculas: el almacenamiento solo acepta claves a-z, 0-9, / _ - (modulos/almacenamiento.js)
        const clave = `nexa-app/${canal === CANAL ? '' : canal + '/'}subida-${codigo}-${crypto.randomBytes(6).toString('hex')}`;
        const subida = await almacen().iniciar(clave, 'application/vnd.android.package-archive');
        const n = Math.ceil(Number(b.bytes) / PARTE), partes = [];
        for (let i = 1; i <= n; i++) partes.push(await almacen().urlParte(clave, subida, i));
        const aj = await repo.ajuste();
        aj.pendiente = { codigo, nombre: String(b.nombre).trim(), sha256: String(b.sha256).toLowerCase(), bytes: Number(b.bytes), cambios: limpio(b.cambios, 300), clave, subida, por: req.usuario };
        await repo.guardarAjuste(aj);
        res.json({ ok: true, subida, tamanoParte: PARTE, partes });
    }

    async function completar(req, res) {
        const canal = canalPub(req), repo = de(canal), aj = await repo.ajuste(), p = aj.pendiente;
        if (!p || p.subida !== String(req.body?.subida || '') || p.codigo !== Number(req.body?.codigo)) return res.status(409).json({ ok: false, error: 'No hay una subida pendiente con esos datos.' });
        const A = almacen();
        const partes = await A.partes(p.clave, p.subida);
        if (partes.reduce((s, x) => s + x.bytes, 0) !== p.bytes) return res.status(400).json({ ok: false, error: 'El archivo subido no tiene el tamaño anunciado.' });
        await A.cerrar(p.clave, p.subida, partes);
        const cab = await A.cabecera('cuarentena', p.clave);
        // El SHA-256 lo calcula el servidor con lo que de verdad se subió
        const h = crypto.createHash('sha256');
        for await (const trozo of await A.leer('cuarentena', p.clave, cab.etag)) h.update(trozo);
        const sha = h.digest('hex');
        if (sha !== p.sha256) { await A.borrar('cuarentena', p.clave).catch(() => {}); aj.pendiente = null; await repo.guardarAjuste(aj); return res.status(400).json({ ok: false, error: 'El SHA-256 del archivo subido no es el anunciado. Se borró.' }); }
        const final = `nexa-app/${canal === CANAL ? '' : canal + '/'}nexa-${p.codigo}`;   // el nombre «Nexa-0.6.9.apk» lo pone la descarga
        await A.promover(p.clave, final, cab.etag);
        await A.borrar('cuarentena', p.clave).catch(() => {});
        const v = { codigo: p.codigo, nombre: p.nombre, sha256: sha, bytes: p.bytes, cambios: p.cambios, clave: final, publicadaEn: ahora(), por: p.por };
        await repo.guardarVersion(v);
        aj.pendiente = null; await repo.guardarAjuste(aj); olvidar();
        logger.info?.(`[nexa-app] publicada la versión ${p.codigo} (${p.nombre}, ${canal}) por ${p.por}`);
        res.json({ ok: true, version: publico(v, Math.min(aj.minimo, v.codigo)) });
    }

    async function minimo(req, res) {
        const repo = de(canalPub(req));
        const codigo = Number(req.body?.codigo);
        if (!Number.isInteger(codigo) || codigo < 0) return res.status(400).json({ ok: false, error: 'codigo no válido' });
        const pub = await repo.publicada();
        if (codigo > (pub?.codigo || 0)) return res.status(400).json({ ok: false, error: `El mínimo no puede pasar de la versión publicada (${pub?.codigo || 0}).` });
        const aj = await repo.ajuste();
        aj.historial.push({ minimo: codigo, antes: aj.minimo || 0, por: req.usuario, en: ahora() });
        aj.minimo = codigo; await repo.guardarAjuste(aj); olvidar();
        logger.info?.(`[nexa-app] mínimo de la app: ${codigo} (antes ${aj.historial[aj.historial.length - 1].antes}) por ${req.usuario}`);
        res.json({ ok: true, minimo: codigo });
    }

    async function atras(req, res) {
        const repo = de(canalPub(req)), aj = await repo.ajuste(), ult = aj.historial[aj.historial.length - 1];
        const antes = ult ? ult.antes : 0;
        aj.historial.push({ minimo: antes, antes: aj.minimo || 0, por: req.usuario, en: ahora() });
        aj.minimo = antes; await repo.guardarAjuste(aj); olvidar();
        logger.info?.(`[nexa-app] mínimo de la app vuelve a ${antes} por ${req.usuario}`);
        res.json({ ok: true, minimo: antes });
    }

    const envolver = fn => async (req, res) => { try { await fn(req, res); } catch (e) { logger.warn?.(`[nexa-app] ${e.message}`); res.status(502).json({ ok: false, error: 'No se pudo completar. Inténtalo en unos minutos.' }); } };
    /** Publicar: con la clave de publicar (GitHub) o con la sesión del dueño. La clave no abre ninguna otra ruta. */
    const fallos = new Map();   // ip → [veces, desde]: frena a quien prueba claves
    const publicadorODueno = (verificarToken, soloDueno) => (req, res, next) => {
        const dada = (req.headers || {})[CABECERA_PUBLICAR];
        if (dada === undefined) return verificarToken(req, res, () => soloDueno(req, res, next));
        const ip = String(req.ip || '');
        const f = fallos.get(ip);
        if (f && f[0] >= 10 && Date.now() - f[1] < 3600e3) return res.status(429).json({ ok: false, error: 'Demasiados intentos con una clave equivocada. Espera una hora.' });
        if (!clavePublicarValida(String(dada), env)) {
            fallos.set(ip, f && Date.now() - f[1] < 3600e3 ? [f[0] + 1, f[1]] : [1, Date.now()]);
            logger.warn?.(`[nexa-app] intento de publicar con una clave no válida${String(env.NEXA_APP_PUBLICAR_CLAVE || '').length < MIN_CLAVE ? ' (publicar con clave está apagado)' : ''}`);
            return res.status(403).json({ ok: false, error: 'Clave de publicación no válida.' });
        }
        req.usuario = 'github';   // queda como «por» en la versión publicada
        return next();
    };
    /** Consultar y bajar: la de prueba, solo el dueño. La pública, cualquiera con la puerta abierta (NEXA_PUBLICA=1; bajarla
     *  no pide cuenta, la app la pide al abrirla) y desde Latinoamérica; actualizar una ya instalada no vuelve a preguntar el país (viene de la app, no de la web). */
    const consultar = soloDueno => async (req, res, next) => {
        if (canalDe(req) !== 'publica') return soloDueno(req, res, next);
        if (!abierta(env)) return soloDueno(req, res, next);
        if (!esApp(req) && !Pais.revisar(req, env).permitido) return res.status(451).json({ ok: false, code: 'PAIS', error: 'Por ahora, Nexa está en Latinoamérica.' });
        return next();
    };
    /** Lo que muestra la página de descarga, sin sesión: si está abierta, si el país entra y los datos REALES de la APK. */
    async function publica(req, res) {
        const est = abierta(env) ? await estado('publica') : null, v = est?.publicada;
        res.set?.('Cache-Control', 'no-store');
        res.json({ ok: true, abierta: !!v, ...Pais.revisar(req, env), version: v ? { codigo: v.codigo, nombre: v.nombre, bytes: v.bytes, sha256: v.sha256, publicadaEn: v.publicadaEn } : null, ...beta(env) });
    }
    function registrar(app, { verificarToken, soloDueno }) {
        const sesionSiHaceFalta = (req, res, next) => canalDe(req) === 'publica' && abierta(env) ? next() : verificarToken(req, res, next);
        app.get('/nexus/publica', envolver(publica));
        app.get('/nexus/app/version', verificarToken, consultar(soloDueno), envolver(version));
        app.get('/nexus/app/apk/:codigo', sesionSiHaceFalta, consultar(soloDueno), envolver(apk));
        app.post('/nexus/app/publicar/iniciar', publicadorODueno(verificarToken, soloDueno), envolver(iniciar));
        app.post('/nexus/app/publicar/completar', publicadorODueno(verificarToken, soloDueno), envolver(completar));
        app.post('/nexus/app/minimo', verificarToken, soloDueno, envolver(minimo));
        app.post('/nexus/app/minimo/atras', verificarToken, soloDueno, envolver(atras));
    }
    return { exigir, registrar, estado, olvidar, publicadorODueno, handlers: { version, publica, apk, iniciar, completar, minimo, atras } };
}

module.exports = { RUTAS_APP, crear, esApp, versionDe, minimoReal, validar, repoMongo, repoMemoria, clavePublicarValida, CABECERA_PUBLICAR, MIN_CLAVE };
