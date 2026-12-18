/**
 * Lurveta Academy · archivos multimedia privados (audio, video, subtítulos, imágenes).
 *
 * - Nunca hay un enlace público permanente. Cada sesión entrega URLs firmadas que caducan
 *   (ACADEMY_MEDIA_MIN minutos, 20 por defecto) y van atadas al estudiante.
 * - El servidor solo firma una URL después de comprobar que esa persona puede ver la sesión.
 * - Almacén por defecto: GridFS en la misma MongoDB (bucket academy_media), con soporte de
 *   Range para que el audio y el video se puedan adelantar. Opcional: Cloudinary con
 *   `type: authenticated` (ACADEMY_MEDIA_ALMACEN=cloudinary); se entrega con una URL privada
 *   de descarga que también caduca.
 */
'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');

const MIME = {
    audio: /^audio\/(mpeg|mp4|aac|ogg|wav|webm|x-m4a)$/,
    video: /^video\/(mp4|webm|ogg)$/,
    subtitulos: /^text\/vtt$/,
    imagen: /^image\/(png|jpeg|webp|gif|svg\+xml)$/,
    archivo: /^(application\/(pdf|zip|json)|text\/(plain|csv|markdown|x-python|javascript))$/,
};
const POR_EXT = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', vtt: 'text/vtt', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip', json: 'application/json', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', py: 'text/x-python', js: 'text/javascript' };
const TAMANO_MAX = { audio: 60e6, video: 300e6, subtitulos: 2e6, imagen: 10e6, archivo: 50e6 };

function tipoDe(mime) { return Object.keys(MIME).find(t => MIME[t].test(mime)) || null; }
function mimeDe(nombre, declarado) {
    const ext = String(nombre).toLowerCase().split('.').pop();
    return (declarado && tipoDe(declarado)) ? declarado : (POR_EXT[ext] || declarado || '');
}

function crear({ M, env = process.env, cloudinary = null, logger = console }) {
    const almacen = env.ACADEMY_MEDIA_ALMACEN === 'cloudinary' && cloudinary ? 'cloudinary' : 'gridfs';
    const minutos = Math.max(2, Math.min(240, parseInt(env.ACADEMY_MEDIA_MIN, 10) || 20));
    const clave = crypto.createHmac('sha256', env.ACADEMY_MEDIA_SECRET || env.JWT_SECRET || 'dev').update('lurveta-academy-media-v1').digest();
    let bucket = null;
    const gfs = () => bucket || (bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'academy_media' }));

    const b64 = s => Buffer.from(s).toString('base64url');
    const firmarTexto = s => crypto.createHmac('sha256', clave).update(s).digest('base64url');

    /** Token de acceso a un archivo para un usuario (o 'anon' en sesiones gratuitas sin cuenta). */
    function token(mediaId, usuario, vinculo = '') {
        const carga = b64(JSON.stringify({ m: String(mediaId), u: usuario || 'anon', b: vinculo, e: Date.now() + minutos * 60e3 }));
        return `${carga}.${firmarTexto(carga)}`;
    }
    function leerToken(t) {
        const [carga, firma] = String(t || '').split('.');
        if (!carga || !firma) return null;
        const a = Buffer.from(firmarTexto(carga)), b = Buffer.from(firma);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
        try { const d = JSON.parse(Buffer.from(carga, 'base64url').toString()); return d.e > Date.now() ? d : null; } catch (_) { return null; }
    }

    // Los recursos de pago se ligan a una cookie HttpOnly del navegador que obtuvo
    // la sesión. Las sesiones gratuitas conservan URLs transferibles por diseño.
    const cookieNombre = req => req.secure ? '__Host-lurveta_media' : 'lurveta_media';
    const cookie = req => String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieNombre(req) + '='))?.split('=')[1] || '';
    function vincular(req, res, usuario) {
        const anterior = cookie(req);
        const d = leerToken(anterior);
        const nonce = d?.u === usuario && d?.m === 'browser' ? d.b : crypto.randomBytes(24).toString('hex');
        res.append('Set-Cookie', cookieNombre(req) + '=' + token('browser', usuario, nonce) + '; Path=/; HttpOnly; Max-Age=' + minutos * 60 + (req.secure ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax'));
        res.setHeader('Cache-Control', 'private, no-store');
        return nonce;
    }
    async function referenciado(m) {
        const curso = await M.Curso.findOne({ slug: m.cursoSlug }).select('_id').lean();
        if (!curso) return false;
        const ref = 'media:' + String(m._id);
        const { referencias } = require('./importar');
        const contiene = p => p && referencias(p).some(([o,k]) => o[k] === ref);
        // No borrar un recurso de ningún borrador o generación histórica.
        for await (const l of M.Leccion.find({ cursoId: curso._id }).select('b p').lean().cursor())
            if (contiene(l.b) || contiene(l.p)) return true;
        for await (const l of M.Publicacion.find({ cursoId: curso._id, tipo: 'leccion' }).select('p').lean().cursor())
            if (contiene(l.p)) return true;
        return false;
    }

    /** Guarda un archivo. → documento de AcademyMedia. */
    async function guardar({ cursoSlug, nombre, mime, datos, por }) {
        nombre = String(nombre || '').replace(/\\/g, '/').replace(/^\/+/, '').slice(0, 160);
        if (!nombre || nombre.includes('..') || !/^[\w.\-/ ]+$/.test(nombre)) throw Object.assign(new Error('Nombre de archivo no válido'), { status: 400 });
        mime = mimeDe(nombre, mime);
        const tipo = tipoDe(mime);
        if (!tipo) throw Object.assign(new Error(`Tipo de archivo no permitido (${mime || 'desconocido'})`), { status: 415 });
        if (!datos?.length) throw Object.assign(new Error('Archivo vacío'), { status: 400 });
        if (datos.length > TAMANO_MAX[tipo]) throw Object.assign(new Error(`Archivo demasiado grande para ${tipo} (máx. ${Math.round(TAMANO_MAX[tipo] / 1e6)} MB)`), { status: 413 });
        if (tipo === 'imagen' && mime === 'image/svg+xml' && /<script|on\w+\s*=|javascript:/i.test(datos.toString('utf8'))) throw Object.assign(new Error('SVG con scripts no permitido'), { status: 415 });
        const sha256 = crypto.createHash('sha256').update(datos).digest('hex');
        const nombreOriginal = nombre;
        let previo = await M.Media.findOne({ cursoSlug, $or: [{ nombre }, { nombreOriginal: nombre }] }).sort({ fecha: -1, _id: -1 }).lean();
        if (previo?.sha256 === sha256) return previo;
        // Nunca sobrescribir bytes bajo un ID existente. La nueva versión recibe su propio nombre e ID.
        if (previo) { const punto = nombre.lastIndexOf('.'), sufijo = '-v' + crypto.randomBytes(6).toString('hex'); nombre = punto > nombre.lastIndexOf('/') ? nombre.slice(0,punto).slice(0,130) + sufijo + nombre.slice(punto) : nombre.slice(0,130) + sufijo; previo = null; }
        let archivoId = null, publicId = '';
        if (almacen === 'cloudinary') {
            const r = await new Promise((ok, mal) => cloudinary.uploader.upload_stream({ resource_type: tipo === 'imagen' ? 'image' : (tipo === 'audio' || tipo === 'video') ? 'video' : 'raw', type: 'authenticated', folder: `academy/${cursoSlug || 'general'}` }, (e, x) => e ? mal(e) : ok(x)).end(datos));
            publicId = r.public_id;
        } else {
            archivoId = await new Promise((ok, mal) => { const up = gfs().openUploadStream(nombre, { contentType: mime, metadata: { cursoSlug } }); up.on('error', mal); up.on('finish', () => ok(up.id)); up.end(datos); });
        }
        let doc;
        try { doc = await M.Media.findOneAndUpdate({ cursoSlug, nombre }, { $set: { nombreOriginal, tipo, mime, tamano: datos.length, almacen, archivoId, publicId, sha256, subidoPor: por || '', fecha: new Date() } }, { upsert: true, returnDocument: 'after' }).lean(); }
        catch (e) {
            // No borrar un archivo cuyo resultado de escritura sea ambiguo.
            if (e.code === 11000 || e.name === 'ValidationError') {
                const filtro = archivoId ? { archivoId } : { publicId, almacen: 'cloudinary' };
                const existente = await M.Media.findOne(filtro).lean().catch(() => undefined);
                if (existente) return existente;
                if (existente === null) {
                    if (archivoId) await gfs().delete(archivoId).catch(err => logger.warn?.('[academy] limpiar subida: '+err.message));
                    if (publicId && cloudinary) await cloudinary.uploader.destroy(publicId, { type: 'authenticated', resource_type: tipo === 'imagen' ? 'image' : (tipo === 'audio' || tipo === 'video') ? 'video' : 'raw' }).catch(err => logger.warn?.('[academy] limpiar subida: '+err.message));
                }
            }
            throw e;
        }
        if (previo?.archivoId && String(previo.archivoId) !== String(archivoId)) gfs().delete(previo.archivoId).catch(() => {});   // reemplazo: el archivo anterior sobra
        return doc;
    }

    async function borrar(id) {
        const anterior = await M.Media.findById(id).lean();
        if (!anterior) return null;
        if (await referenciado(anterior)) throw Object.assign(new Error('Este archivo pertenece a una sesión o borrador. Conserva la versión original.'), { status: 409 });
        const m = await M.Media.findByIdAndDelete(id).lean();
        if (m?.archivoId) await gfs().delete(m.archivoId).catch(() => {});
        if (m?.publicId && cloudinary) await cloudinary.uploader.destroy(m.publicId, { type: 'authenticated', resource_type: m.tipo === 'imagen' ? 'image' : (m.tipo === 'audio' || m.tipo === 'video') ? 'video' : 'raw' }).catch(() => {});
        return m;
    }

    /** Responde con el archivo (Range incluido) o redirige a la URL privada temporal de Cloudinary. */
    async function servir(req, res, permitir = null) {
        const d = leerToken(req.query.t);
        if (!d || d.m !== req.params.id) return res.status(403).json({ success: false, error: 'Enlace caducado o no válido. Vuelve a abrir la sesión.' });
        if (d.b) { const navegador = leerToken(cookie(req)); if (navegador?.m !== 'browser' || navegador.u !== d.u || navegador.b !== d.b) return res.status(403).json({ success: false, error: 'Abre la sesión desde este navegador para obtener acceso al archivo.' }); }
        const m = await M.Media.findById(d.m).lean().catch(() => null);
        if (!m) return res.status(404).json({ success: false, error: 'Archivo no encontrado' });
        if (d.b && permitir && !(await permitir(d, m))) return res.status(403).json({ success: false, error: 'El acceso a este recurso ya no está vigente.' });
        res.setHeader('Cache-Control', d.b ? 'private, no-store' : 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Content-Disposition', m.tipo === 'archivo' ? `attachment; filename="${encodeURIComponent(m.nombre.split('/').pop())}"` : 'inline');
        if (m.mime === 'image/svg+xml') res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        if (m.almacen === 'cloudinary') {
            const ext = m.nombre.split('.').pop();
            const url = cloudinary.utils.private_download_url(m.publicId, ext, { resource_type: m.tipo === 'imagen' ? 'image' : (m.tipo === 'audio' || m.tipo === 'video') ? 'video' : 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 300 });
            if (m.tipo === 'subtitulos') {
                const upstream = await fetch(url, { signal: AbortSignal.timeout(15000) });
                if (!upstream.ok) return res.status(502).end();
                const datos = Buffer.from(await upstream.arrayBuffer());
                if (datos.length > TAMANO_MAX.subtitulos) return res.status(502).end();
                return res.type(m.mime).send(datos);
            }
            return res.redirect(302, url);
        }
        const total = m.tamano;
        const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', m.mime);
        let ini = 0, fin = total - 1;
        if (rango) {
            ini = rango[1] ? parseInt(rango[1], 10) : Math.max(0, total - parseInt(rango[2], 10));
            fin = rango[1] && rango[2] ? Math.min(parseInt(rango[2], 10), total - 1) : total - 1;
            if (!(ini <= fin) || ini >= total) { res.setHeader('Content-Range', `bytes */${total}`); return res.status(416).end(); }
            res.status(206).setHeader('Content-Range', `bytes ${ini}-${fin}/${total}`);
        }
        res.setHeader('Content-Length', fin - ini + 1);
        const s = gfs().openDownloadStream(m.archivoId, { start: ini, end: fin + 1 });
        s.on('error', e => { logger.warn?.(`[academy] media ${m._id}: ${e.message}`); if (!res.headersSent) res.status(500).end(); else res.destroy(); });
        s.pipe(res);
    }

    return { token, leerToken, vincular, guardar, borrar, servir, almacen, minutos, tipoDe, mimeDe };
}

module.exports = { crear, MIME, TAMANO_MAX };
