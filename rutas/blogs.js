/**
 * Lurveta Blogs
 *
 * El creador arma su sitio desde Lurveta (public/blog.html): elige un tema, escribe
 * entradas y páginas por bloques y publica. El servidor las convierte en páginas HTML:
 *
 *   /b/<direccion>/…            → dirección gratis de cada blog
 *   https://<dominio propio>/…  → si el creador conectó su dominio (CNAME + TXT de verificación)
 *   https://<direccion>.<BLOGS_DOMINIO>/… → cuando exista el dominio de blogs (variable BLOGS_DOMINIO)
 *
 * Panel (con sesión): /blogs/…   ·   Lógica pura: modulos/blogs/ (validar, render, temas).
 */
'use strict';

const dns = require('dns').promises;
const Derechos = require('../modulos/derechos');
const Bolsa = require('../modulos/nexus/bolsa');
const crypto = require('crypto');
const V = require('../modulos/blogs/validar');
const sinEtiquetas = require('../modulos/sinEtiquetas');
const R = require('../modulos/blogs/render');
const Temas = require('../modulos/blogs/temas');
const Editorial = require('../modulos/blogs/editorial');
const Anuncios = require('../modulos/blogs/anuncios');
const Escritor = require('../modulos/blogs/escritor');
const llm = require('../modulos/nexus/llm');
const Agotada = require('../modulos/nexus/iaAgotada');
const TopeDia = require('../modulos/nexus/topeDia');
const Grupos = require('../modulos/nexus/grupos');

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const ACORTADORES = /^(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|shorturl\.at|rb\.gy|ow\.ly|acortar\.link|shre\.ink|ouo\.io|adf\.ly|linkvertise\.com)$/i;
const POR_PAGINA = 12;
const TERMINOS_BLOGS = '8.0';   // versión de los Términos (sección 10B) que acepta quien crea un blog

/** Enlaces que no se permiten en un blog: acortadores (esconden el destino), IP sueltas y dominios disfrazados. */
function enlaceProhibido(urls) {
    for (const u of urls) {
        let h; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return 'Hay un enlace que no es válido.'; }
        if (ACORTADORES.test(h)) return `No se permiten enlaces acortados (${h}). Pon el enlace completo.`;
        if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes('xn--')) return `El enlace a ${h} no está permitido.`;
    }
    return '';
}

// De dónde llega una visita según el «Referer»: rd directo · rb buscadores · rs redes · ru Lurveta · ro otros · '' navegación interna
const REDES_SOCIALES = ['facebook.com', 'fb.com', 'fb.me', 'instagram.com', 't.co', 'twitter.com', 'x.com', 'tiktok.com', 'whatsapp.com', 'wa.me', 'telegram.org', 't.me', 'youtube.com', 'youtu.be', 'reddit.com', 'discord.com', 'discord.gg', 'pinterest.com', 'linkedin.com', 'lnkd.in', 'threads.net', 'twitch.tv', 'kick.com', 'snapchat.com'];
function categoriaFuente(ref, hostPropio = '', base = '') {
    let h = '', ruta = '';
    try { const u = new URL(ref); h = u.hostname.toLowerCase().replace(/^www\./, ''); ruta = u.pathname; } catch (_) { return 'rd'; }
    if (!h) return 'rd';
    // Mismo sitio: dentro del blog es navegación interna; en otra parte de lurveta.com (la biblioteca) es Lurveta
    if (h === String(hostPropio).toLowerCase().replace(/^www\./, '')) return !base || ruta === base || ruta.startsWith(base + '/') ? '' : 'ru';
    const es = d => h === d || h.endsWith('.' + d);
    if (/(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|search\.brave|baidu)\.[a-z.]{2,}$/.test(h)) return 'rb';
    if (REDES_SOCIALES.some(es)) return 'rs';
    if (es('lurveta.com') || es('upgames.games') || /upgames/.test(h)) return 'ru';
    return 'ro';
}

function registrar(app, deps) {
    const { verificarToken, verificarAdmin, Usuario, Juego, Limites, Moderacion, CeroTolerancia, fraudDetector, logger, mongoose, APP_URL, API_URL_SELF, JWT_SECRET, Comentario, Notificacion, crearNotif, gamification } = deps;
    const { Blog, Entrada, BlogVista, BlogReporte, BlogMensaje, BlogInteraccion } = require('../modulos/blogs/modelos')(mongoose);

    const HOST_API = (() => { try { return new URL(API_URL_SELF).hostname; } catch (_) { return ''; } })();
    const BLOGS_DOMINIO = String(process.env.BLOGS_DOMINIO || '').toLowerCase().replace(/^\.+|\.+$/g, '');   // p. ej. upgames.site
    const DESTINO_CNAME = String(process.env.BLOGS_CNAME || HOST_API || '').toLowerCase();                  // a dónde apunta el dominio del creador
    const idOk = v => mongoose.isValidObjectId(v);
    const premiumActivo = u => Derechos.premium(u);
    const esPremium = async usuario => premiumActivo(await Usuario.findOne({ usuario }).select('planHasta').lean());
    const fallo = (res, e, donde) => { logger.error(`[blogs] ${donde}: ${e.message}`); res.status(500).json({ success: false, error: 'No se pudo completar. Inténtalo de nuevo.' }); };

    // ── Caché en memoria (un blog se lee muchas más veces de las que cambia) ─────────────
    const cache = new Map();   // clave → { v, hasta }
    async function conCache(clave, seg, cargar) {
        const h = cache.get(clave);
        if (h && h.hasta > Date.now()) return h.v;
        const v = await cargar();
        if (cache.size > 5000) cache.clear();
        cache.set(clave, { v, hasta: Date.now() + seg * 1000 });
        return v;
    }
    const olvidar = () => cache.clear();

    const visibles = blogId => ({ blog: blogId, $or: [{ estado: 'publicada' }, { estado: 'programada', publicadaEn: { $lte: new Date() } }] });
    const urlPublica = b => b.dominio?.verificado && b.dominio.nombre ? `https://${b.dominio.nombre}/`
        : BLOGS_DOMINIO ? `https://${b.direccion}.${BLOGS_DOMINIO}/` : `${API_URL_SELF}/b/${b.direccion}/`;
    const vistaBlog = b => ({ id: String(b._id), direccion: b.direccion, titulo: b.titulo, descripcion: b.descripcion, tema: b.tema, ajustes: b.ajustes || {},
        visibilidad: b.visibilidad, estado: b.estado, vistas: b.vistas || 0, url: urlPublica(b), creado: b.createdAt,
        monetizar: !!b.monetizar, ingresos: Math.round((b.ingresos || 0) * 1e4) / 1e4, anunciosVistos: b.anunciosVistos || 0, cpm: 0, motivoEstado: b.motivoEstado || '',
        dominio: b.dominio?.nombre ? { nombre: b.dominio.nombre, verificado: !!b.dominio.verificado, registros: registrosDns(b.dominio) } : null });
    const vistaEntrada = (e, completa) => ({ id: String(e._id), tipo: e.tipo, titulo: e.titulo, slug: e.slug, estado: e.estado, publicadaEn: e.publicadaEn,
        etiquetas: e.etiquetas || [], alcance: e.alcance, portada: e.portada || V.primeraImagen(e.bloques), resumen: e.resumen || V.resumen(e.bloques, 140), vistas: e.vistas || 0, actualizada: e.updatedAt,
        ...(completa ? { bloques: e.bloques || [], portadaPropia: e.portada || '', resumenPropio: e.resumen || '', tituloSeo: e.tituloSeo || '', noindex: !!e.noindex, destacada: !!e.destacada, nVersiones: (e.versiones || []).length } : {}) });
    // Enlace privado para ver un borrador tal como quedará (solo lo conoce el autor)
    const urlPrevia = (b, e) => `${API_URL_SELF}/b/${b.direccion}/_previa/${e._id}?k=${Anuncios.firmaPrevia(JWT_SECRET, String(e._id))}`;

    function registrosDns(d) {
        const partes = d.nombre.split('.');
        const esRaiz = partes.length === 2;
        return [
            { tipo: 'CNAME', nombre: esRaiz ? '@' : partes.slice(0, -2).join('.'), valor: DESTINO_CNAME, nota: esRaiz ? 'Si tu proveedor no permite CNAME en la raíz, usa «www» o un registro ALIAS/ANAME.' : '' },
            { tipo: 'TXT', nombre: `_upgames.${esRaiz ? '' : partes.slice(0, -2).join('.')}`.replace(/\.$/, ''), valor: `upgames-blog=${d.token}`, nota: 'Demuestra que el dominio es tuyo.' },
        ];
    }

    function limpiarAjustes(a, previo = {}) {
        a = a && typeof a === 'object' ? a : {};
        const g = a.gadgets && typeof a.gadgets === 'object' ? a.gadgets : (previo.gadgets || {});
        const temas = V.etiquetas(a.temas).filter(t => Editorial.TEMATICAS.includes(t));
        return {
            proposito: Editorial.PROPOSITOS.includes(a.proposito) ? a.proposito : '',
            temas, temasSlug: temas.map(t => V.slug(t)),
            estiloEditorial: V.linea(a.estiloEditorial, 200),
            pie: V.linea(a.pie, 180),
            blogEnMenu: a.blogEnMenu !== false,
            notasEnMenu: a.notasEnMenu === true,
            paginasMenu: Array.isArray(a.paginasMenu) ? a.paginasMenu.filter(id => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)).slice(0, 20) : null,
            acento: Temas.esColor(a.acento) ? a.acento.toLowerCase() : '',
            acento2: Temas.esColor(a.acento2) ? a.acento2.toLowerCase() : '',   // kit de marca: color secundario
            fuente: Temas.FUENTES[a.fuente] ? a.fuente : '',
            fuenteTexto: Temas.FUENTES[a.fuenteTexto] ? a.fuenteTexto : '',
            portada: V.urlSegura(a.portada), logo: V.urlSegura(a.logo),
            idioma: ['es', 'en', 'pt'].includes(a.idioma) ? a.idioma : 'es',
            esquinas: Temas.ESQUINAS[a.esquinas] ? a.esquinas : '', fondo: Temas.FONDOS[a.fondo] ? a.fondo : '', portadaForma: Temas.PORTADAS.includes(a.portadaForma) ? a.portadaForma : '',
            gadgets: { perfil: g.perfil !== false, etiquetas: g.etiquetas !== false, populares: g.populares !== false },
            inicio: /^[a-f0-9]{24}$/.test(String(a.inicio || '')) ? String(a.inicio) : '',   // página de bloques que hace de inicio (landing); '' = lista de entradas
            enlaces: (Array.isArray(a.enlaces) ? a.enlaces : []).map(e => ({ texto: V.linea(e?.texto, 40), url: V.urlSegura(e?.url) })).filter(e => e.texto && e.url).slice(0, 6),
        };
    }

    /** Revisa el texto y los enlaces antes de publicar. Devuelve el mensaje de error o ''. */
    function revisar(usuario, titulo, bloques, ref) {
        const texto = `${titulo}\n${V.textoDe(bloques)}`;
        const m = Moderacion.reglas(texto, 'publicacion');
        if (m.bloquear) {
            Moderacion.registrar({ tipo: 'blog', usuario, categoria: m.categoria, motivo: m.motivo, fuente: 'reglas', texto: texto.slice(0, 600), ref, accion: 'bloqueado-antes' });
            return `No se publicó porque ${Moderacion.MENSAJE[m.categoria] || 'incumple las normas de Lurveta'}. Cámbialo e inténtalo de nuevo.`;
        }
        return enlaceProhibido(V.enlacesDe(bloques));
    }

    async function slugLibre(blogId, tipo, base, propio) {
        base = base || (tipo === 'pagina' ? 'pagina' : 'entrada');
        for (let i = 1; i < 60; i++) {
            const s = i === 1 ? base : `${base.slice(0, 74)}-${i}`;
            const otro = await Entrada.findOne({ blog: blogId, tipo, slug: s }).select('_id').lean();
            if (!otro || String(otro._id) === String(propio)) return s;
        }
        return `${base.slice(0, 60)}-${crypto.randomBytes(4).toString('hex')}`;
    }

    async function miBlog(req, res) {
        const b = await Blog.findOne({ _id: req.params.id, usuario: req.usuario });
        if (!b) res.status(404).json({ success: false, error: 'Ese blog no existe o no es tuyo.' });
        return b;
    }

    // ═══════════════ PANEL DEL CREADOR ═══════════════

    app.get('/blogs/temas', (req, res) => res.json({ success: true, temas: Temas.lista(), fuentes: Object.entries(Temas.FUENTES).map(([id, f]) => ({ id, nombre: f.nombre })), fondos: Object.entries(Temas.FONDOS).map(([id, f]) => ({ id, nombre: f.nombre })), limites: V.LIMITES, cpm: Anuncios.CPM, ...Editorial }));

    // Lo último que publican los creadores en sus blogs: alimenta la fila «Del blog de los creadores» del inicio de Lurveta
    app.get('/blogs/recientes', async (req, res) => {
        try {
            const lista = await conCache('recientes', 120, async () => {
                const entradas = await Entrada.find({ tipo: 'entrada', $or: [{ estado: 'publicada' }, { estado: 'programada', publicadaEn: { $lte: new Date() } }] })
                    .sort({ publicadaEn: -1 }).limit(80).select('blog titulo slug portada resumen bloques publicadaEn usuario').lean();
                const blogs = await Blog.find({ _id: { $in: [...new Set(entradas.map(e => String(e.blog)))] }, estado: 'activo', visibilidad: 'publico' }).lean();
                const porId = new Map(blogs.map(b => [String(b._id), b])), cuenta = new Map(), out = [];
                for (const e of entradas) {
                    const b = porId.get(String(e.blog)); if (!b) continue;
                    const n = cuenta.get(String(b._id)) || 0; if (n >= 3) continue;   // que un solo blog no llene la fila
                    cuenta.set(String(b._id), n + 1);
                    out.push({ titulo: e.titulo, resumen: e.resumen || V.resumen(e.bloques, 110), portada: e.portada || V.primeraImagen(e.bloques), url: `${urlPublica(b)}e/${e.slug}`,
                        blog: b.titulo, usuario: b.usuario, fecha: e.publicadaEn });
                    if (out.length >= 12) break;
                }
                return out;
            });
            res.set('Cache-Control', 'public, max-age=120').json({ success: true, entradas: lista });
        } catch (e) { fallo(res, e, 'recientes'); }
    });

    // NEW (pestaña de la app): entradas sueltas de la comunidad en secciones. La lista base es la misma
    // para todos (caché 2 min); «siguiendo» se arma por persona si manda su sesión (opcional).
    const Descubrir = require('../modulos/blogs/descubrir');
    const visible = () => ({ tipo: 'entrada', noindex: { $ne: true }, $or: [{ estado: 'publicada' }, { estado: 'programada', publicadaEn: { $lte: new Date() } }] });
    async function baseDescubrir() {
        return conCache('descubrir', 120, async () => {
            // Conjunto representativo: las más recientes ∪ las más leídas de la ventana (antes solo las 400 más nuevas:
            // con mucho volumen, una entrada muy leída de hace semanas no llegaba a competir en «Recomendado» ni «Populares»)
            const ventana = { ...visible(), publicadaEn: { $gte: new Date(Date.now() - 120 * 864e5) } };
            const sel = 'blog titulo slug portada resumen bloques publicadaEn usuario vistas etiquetas';
            const [nuevas, leidas] = await Promise.all([Entrada.find(ventana).sort({ publicadaEn: -1 }).limit(300).select(sel).lean(),
                Entrada.find(ventana).sort({ vistas: -1, _id: -1 }).limit(200).select(sel).lean()]);
            const entradas = [...new Map([...nuevas, ...leidas].map(e => [String(e._id), e])).values()];
            const blogs = await Blog.find({ _id: { $in: [...new Set(entradas.map(e => String(e.blog)))] }, estado: 'activo', visibilidad: 'publico' }).select('titulo usuario direccion dominio').lean();
            const porId = new Map(blogs.map(b => [String(b._id), b]));
            const validas = entradas.filter(e => porId.has(String(e.blog)));
            const autores = [...new Set(validas.map(e => e.usuario))];
            const [usuarios, coms] = await Promise.all([
                Usuario.find({ usuario: { $in: autores } }).select('usuario avatar planHasta').lean(),
                validas.length ? Comentario.aggregate([{ $match: { itemId: { $in: validas.map(e => `blog:${e._id}`) } } }, { $group: { _id: '$itemId', n: { $sum: 1 } } }]) : [],
            ]);
            const perfil = new Map(usuarios.map(u => [u.usuario, u])), nCom = new Map(coms.map(c => [c._id, c.n]));
            return validas.map(e => {
                const b = porId.get(String(e.blog)), u = perfil.get(e.usuario) || {};
                return { id: String(e._id), blogId: String(b._id), titulo: e.titulo, resumen: e.resumen || V.resumen(e.bloques, 180), portada: e.portada || V.primeraImagen(e.bloques) || '',
                    url: `${urlPublica(b)}e/${e.slug}`, blog: b.titulo, usuario: e.usuario, avatar: /^https:\/\//.test(u.avatar || '') ? u.avatar : '', fecha: e.publicadaEn,
                    vistas: e.vistas || 0, comentarios: nCom.get(`blog:${e._id}`) || 0, etiquetas: (e.etiquetas || []).slice(0, 3), premium: premiumActivo(u) };
            });
        });
    }
    app.get('/blogs/descubrir', async (req, res) => {
        try {
            if (req.query.vista) {
                res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
                return await comunidad.feed(req, res);
            }
            const yo = req.sesion?.datos?.usuario || '';
            res.vary('Authorization');
            const siguiendo = yo ? ((await Usuario.findOne({ usuario: yo }).select('siguiendo').lean())?.siguiendo || []) : [];
            const secciones = Descubrir.armar(await baseDescubrir(), { siguiendo });
            res.set('Cache-Control', yo ? 'private, max-age=60' : 'public, max-age=120').json({ success: true, conSesion: !!yo, secciones });
        } catch (e) { fallo(res, e, 'descubrir'); }
    });

    app.get('/blogs/mios', verificarToken, async (req, res) => {
        try {
            const blogs = await Blog.find({ usuario: req.usuario }).sort({ createdAt: 1 }).lean();
            const cuentas = await Entrada.aggregate([{ $match: { blog: { $in: blogs.map(b => b._id) }, tipo: 'entrada' } }, { $group: { _id: '$blog', n: { $sum: 1 } } }]);
            const n = Object.fromEntries(cuentas.map(c => [String(c._id), c.n]));
            const premium = await esPremium(req.usuario);
            res.json({ success: true, blogs: blogs.map(b => ({ ...vistaBlog(b), entradas: n[String(b._id)] || 0 })), maximo: premium ? V.LIMITES.BLOGS_PREMIUM : V.LIMITES.BLOGS_POR_CUENTA, maximoPremium: V.LIMITES.BLOGS_PREMIUM, premium });
        } catch (e) { fallo(res, e, 'mios'); }
    });

    app.get('/blogs/direccion-libre', verificarToken, async (req, res) => {
        const d = V.validarDireccion(req.query.d);
        if (d.error) return res.json({ success: true, libre: false, motivo: d.error });
        const hay = await Blog.exists({ direccion: d.valor }).catch(() => true);
        res.json({ success: true, libre: !hay, direccion: d.valor, motivo: hay ? 'Esa dirección ya está en uso.' : '' });
    });

    app.post('/blogs', verificarToken, async (req, res) => {
        try {
            const titulo = V.linea(req.body?.titulo, V.LIMITES.TITULO);
            if (titulo.length < 2) return res.status(400).json({ success: false, error: 'Ponle un nombre a tu blog.' });
            const d = V.validarDireccion(req.body?.direccion);
            if (d.error) return res.status(400).json({ success: false, error: d.error });
            if (req.body?.aceptaTerminos !== true) return res.status(400).json({ success: false, code: 'TERMINOS', error: 'Para crear un blog tienes que aceptar que eres el responsable de lo que publiques en él (Términos de Lurveta Blogs).' });
            const u = await Usuario.findOne({ usuario: req.usuario }).select('emailVerificado').lean();
            if (!u) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
            if (!u.emailVerificado) return res.status(403).json({ success: false, code: 'EMAIL_SIN_VERIFICAR', error: 'Verifica tu correo para crear un blog. Lo haces desde tu perfil en Lurveta.' });
            if (await CeroTolerancia.restringido(req.usuario)) return res.status(403).json({ success: false, code: 'RESTRINGIDO', error: 'Tu cuenta está restringida mientras el equipo de seguridad revisa un reporte.' });
            const premium = await esPremium(req.usuario), maximo = premium ? V.LIMITES.BLOGS_PREMIUM : V.LIMITES.BLOGS_POR_CUENTA;
            if (await Blog.countDocuments({ usuario: req.usuario }) >= maximo) return res.status(400).json({ success: false, code: premium ? undefined : 'PREMIUM', error: premium ? `Puedes tener hasta ${maximo} blogs.` : `Llegaste a ${maximo} blogs. Con Premium puedes tener hasta ${V.LIMITES.BLOGS_PREMIUM}.` });
            if (Temas.TEMAS[req.body?.tema]?.premium && !premium) return res.status(403).json({ success: false, code: 'PREMIUM', error: 'Ese tema es exclusivo de Premium.' });
            const descripcion = V.linea(req.body?.descripcion, V.LIMITES.DESCRIPCION);
            const malo = revisar(req.usuario, titulo, [{ tipo: 'texto', texto: descripcion }], d.valor);
            if (malo) return res.status(400).json({ success: false, error: malo });
            if (!(await Limites.permitir(`blog-crear:${req.usuario}`, [[Limites.DIA, 5]]))) return res.status(429).json({ success: false, error: 'Creaste muchos blogs hoy. Inténtalo mañana.' });
            const b = await Blog.create({ usuario: req.usuario, direccion: d.valor, titulo, descripcion, tema: Temas.TEMAS[req.body?.tema] ? req.body.tema : Temas.POR_DEFECTO, ajustes: limpiarAjustes({ proposito: req.body?.proposito, temas: req.body?.temas }), terminos: { version: TERMINOS_BLOGS, fecha: new Date(), ip: String(req.ip || '').slice(0, 64) } });
            logger.info(`[blogs] @${req.usuario} creó el blog «${d.valor}»`);
            res.json({ success: true, blog: vistaBlog(b) });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ success: false, error: 'Esa dirección ya está en uso. Elige otra.' });
            fallo(res, e, 'crear');
        }
    });

    app.get('/blogs/:id', verificarToken, async (req, res) => {
        try { const b = await miBlog(req, res); if (b) res.json({ success: true, blog: vistaBlog(b) }); } catch (e) { fallo(res, e, 'ver'); }
    });

    app.put('/blogs/:id', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const c = req.body || {};
            if (c.titulo !== undefined) { const t = V.linea(c.titulo, V.LIMITES.TITULO); if (t.length < 2) return res.status(400).json({ success: false, error: 'El nombre del blog es muy corto.' }); b.titulo = t; }
            if (c.descripcion !== undefined) b.descripcion = V.linea(c.descripcion, V.LIMITES.DESCRIPCION);
            if (c.direccion !== undefined && c.direccion !== b.direccion) { const d = V.validarDireccion(c.direccion); if (d.error) return res.status(400).json({ success: false, error: d.error }); b.direccion = d.valor; }
            if (c.tema !== undefined && Temas.TEMAS[c.tema]) {
                if (Temas.TEMAS[c.tema].premium && c.tema !== b.tema && !(await esPremium(req.usuario))) return res.status(403).json({ success: false, code: 'PREMIUM', error: 'Ese tema es exclusivo de Premium.' });
                b.tema = c.tema;
            }
            if (c.visibilidad !== undefined && ['publico', 'oculto'].includes(c.visibilidad)) b.visibilidad = c.visibilidad;
            if (c.ajustes !== undefined) {
                const ajustes = limpiarAjustes({ ...(b.ajustes || {}), ...c.ajustes }, b.ajustes);
                if (c.ajustes?.inicio && !(ajustes.inicio && await Entrada.exists({ ...visibles(b._id), _id: ajustes.inicio, tipo: 'pagina' }))) {
                    return res.status(400).json({ success: false, error: 'Selecciona una página publicada de este sitio.' });
                }
                b.ajustes = ajustes;
                b.markModified('ajustes');
            }
            const malo = revisar(req.usuario, b.titulo, [{ tipo: 'texto', texto: b.descripcion }], b.direccion);
            if (malo) return res.status(400).json({ success: false, error: malo });
            await b.save(); olvidar();
            res.json({ success: true, blog: vistaBlog(b) });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ success: false, error: 'Esa dirección ya está en uso. Elige otra.' });
            fallo(res, e, 'editar');
        }
    });

    app.delete('/blogs/:id', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            await Promise.all([Entrada.deleteMany({ blog: b._id }), BlogVista.deleteMany({ blog: b._id }), BlogReporte.deleteMany({ blog: b._id }), BlogMensaje.deleteMany({ blog: b._id }), b.deleteOne()]);
            olvidar();
            logger.info(`[blogs] @${req.usuario} borró el blog «${b.direccion}»`);
            res.json({ success: true });
        } catch (e) { fallo(res, e, 'borrar'); }
    });

    // ── Entradas y páginas ───────────────────────────────────────────────────────────────
    app.get('/blogs/:id/entradas', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const tipo = ['pagina', 'nota'].includes(req.query.tipo) ? req.query.tipo : 'entrada';
            const lista = await Entrada.find({ blog: b._id, tipo }).sort({ updatedAt: -1 }).limit(V.LIMITES.ENTRADAS_POR_BLOG).select('-versiones').lean();
            res.json({ success: true, entradas: lista.map(e => vistaEntrada(e)) });
        } catch (e) { fallo(res, e, 'entradas'); }
    });

    app.get('/blogs/:id/entradas/:eid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const e = idOk(req.params.eid) && await Entrada.findOne({ _id: req.params.eid, blog: b._id }).lean();
            if (!e) return res.status(404).json({ success: false, error: 'Esa entrada no existe.' });
            res.json({ success: true, entrada: vistaEntrada(e, true), previa: urlPrevia(b, e) });
        } catch (e) { fallo(res, e, 'entrada'); }
    });

    /** Aplica lo que llega del editor a una entrada (nueva o existente). Devuelve un error o ''. */
    async function aplicar(e, c, blog) {
        const titulo = V.linea(c.titulo, V.LIMITES.TITULO);
        if (!titulo) return 'Escribe un título.';
        const bloques = V.limpiarBloques(c.bloques);
        let estado = ['borrador', 'publicada', 'programada'].includes(c.estado) ? c.estado : 'borrador';
        let cuando = e.publicadaEn;
        if (estado === 'programada') {
            const f = new Date(c.publicadaEn);
            if (isNaN(f)) return 'Elige la fecha y la hora para programar la entrada.';
            if (f.getTime() > Date.now() + 366 * 864e5) return 'Solo se puede programar hasta con un año de antelación.';
            if (f.getTime() <= Date.now() + 60000) estado = 'publicada'; else cuando = f;
        }
        if (estado === 'publicada' && (!cuando || e.estado !== 'publicada')) cuando = new Date();
        if (estado !== 'borrador') {
            if (!bloques.length) return 'La entrada está vacía. Añade texto o una imagen antes de publicar.';
            const malo = revisar(blog.usuario, titulo, bloques, `${blog.direccion}/${e.slug || ''}`);
            if (malo) return malo;
        }
        // La URL se fija la primera vez que se publica: cambiarla después rompería los enlaces compartidos
        const yaPublica = !e.isNew && e.estado !== 'borrador';
        const pedido = c.slug !== undefined ? V.slug(c.slug) : '';
        if (!yaPublica || (pedido && pedido !== e.slug)) e.slug = await slugLibre(blog._id, e.tipo, pedido || V.slug(titulo), e._id);
        const et = e.tipo === 'pagina' ? [] : V.etiquetas(c.etiquetas);
        Object.assign(e, { titulo, bloques, etiquetas: et, etiquetasSlug: et.map(t => V.slug(t)), portada: V.urlSegura(c.portada), resumen: V.linea(c.resumen, 300), estado, publicadaEn: estado === 'borrador' ? e.publicadaEn : cuando,
            tituloSeo: V.linea(c.tituloSeo, 90), noindex: !!c.noindex, destacada: e.tipo === 'entrada' && (c.destacada === undefined ? !!e.destacada : c.destacada === true) });
        e.markModified('bloques');
        return '';
    }

    /** Avisa a los seguidores del creador (una sola vez por entrada, y solo de blogs públicos). */
    async function avisarSeguidores(e, blog) {
        if (e.tipo !== 'entrada' || e.estado !== 'publicada' || e.avisada || blog.visibilidad !== 'publico' || blog.estado !== 'activo' || !Notificacion) return;
        const marcada = await Entrada.updateOne({ _id: e._id, avisada: { $ne: true } }, { $set: { avisada: true } });
        if (!marcada.modifiedCount) return;
        if (!(await Limites.permitir(`blog-aviso:${blog._id}`, [[Limites.DIA, 3]]))) return;
        const [autor, suscritos, sinAvisos, bloqueos] = await Promise.all([
            Usuario.findOne({ usuario: blog.usuario }).select('listaSeguidores bloqueados').lean(),
            BlogInteraccion.find({ tipo: 'seguir', objetivo: blog._id, frecuencia: 'cada-articulo' }).limit(5000).select('usuario').lean(),
            BlogInteraccion.find({ tipo: 'seguir', objetivo: blog._id, frecuencia: 'sin-avisos' }).select('usuario').lean(),
            Usuario.find({ bloqueados: blog.usuario }).select('usuario').lean(),
        ]);
        const excluir = new Set([...(autor?.bloqueados || []), ...sinAvisos.map(x => x.usuario), ...bloqueos.map(x => x.usuario)]);
        const seguidores = [...new Set([...(autor?.listaSeguidores || []), ...suscritos.map(x => x.usuario)])]
            .filter(u => !excluir.has(u) && u !== blog.usuario).slice(0, 5000);
        if (!seguidores.length) return;
        const url = `${urlPublica(blog)}e/${e.slug}`, portada = e.portada || V.primeraImagen(e.bloques) || '';
        await Notificacion.insertMany(seguidores.map(s => ({ destinatario: String(s).toLowerCase(), tipo: 'nueva_entrada', emisor: blog.usuario, itemId: url, itemTitle: e.titulo, itemImage: portada, mensaje: `publicó en su blog «${blog.titulo}»`, leida: false, fecha: new Date() })), { ordered: false });
        logger.info(`[blogs] aviso de «${blog.direccion}/${e.slug}» a ${seguidores.length} seguidores`);
    }

    /** Nexa revisa lo publicado en segundo plano: si es claramente inaceptable, vuelve a borrador; si no, se avisa a los seguidores. */
    function revisarConIA(e, blog) {
        const texto = `${e.titulo}\n${V.textoDe(e.bloques)}`.slice(0, 6000);
        const seguir = () => avisarSeguidores(e, blog).catch(err => logger.error(`[blogs] aviso: ${err.message}`));
        if (texto.length < 40 || typeof Moderacion.ia !== 'function') return seguir();
        Limites.permitir('mod-ia-blog', [[Limites.MIN, 10]]).then(ok => ok && Moderacion.ia(texto, 'publicacion')).then(async v => {
            if (!v || !Moderacion.debeQuitar(v)) return seguir();
            await Entrada.updateOne({ _id: e._id, updatedAt: e.updatedAt }, { $set: { estado: 'borrador' } }); olvidar();
            Moderacion.registrar({ tipo: 'blog', usuario: blog.usuario, categoria: v.categoria, motivo: v.motivo, fuente: 'ia', texto: texto.slice(0, 600), ref: `${blog.direccion}/${e.slug}`, accion: 'quitado' });
            logger.warn(`[blogs] Nexa devolvió a borrador «${`${blog.direccion}/${e.slug}`.replace(/[\r\n]/g, '')}» (${String(v.categoria).replace(/[\r\n]/g, '')})`);
        }).catch(() => {});
    }

    app.post('/blogs/:id/entradas', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (await CeroTolerancia.restringido(req.usuario)) return res.status(403).json({ success: false, code: 'RESTRINGIDO', error: 'Tu cuenta está restringida mientras el equipo de seguridad revisa un reporte.' });
            if (await Entrada.countDocuments({ blog: b._id }) >= V.LIMITES.ENTRADAS_POR_BLOG) return res.status(400).json({ success: false, error: `Llegaste al máximo de ${V.LIMITES.ENTRADAS_POR_BLOG} entradas y páginas en este blog.` });
            if (!(await Limites.permitir(`blog-entrada:${req.usuario}`, [[Limites.HORA, 40], [Limites.DIA, 120]]))) return res.status(429).json({ success: false, error: 'Vas muy rápido. Espera un poco antes de crear otra entrada.' });
            const e = new Entrada({ blog: b._id, usuario: req.usuario, tipo: req.body?.tipo === 'pagina' ? 'pagina' : 'entrada', titulo: 'x', slug: 'x' });
            const error = await aplicar(e, req.body || {}, b);
            if (error) return res.status(400).json({ success: false, error });
            await e.save(); olvidar();
            if (e.estado !== 'borrador') revisarConIA(e, b);
            res.json({ success: true, entrada: vistaEntrada(e, true), url: `${urlPublica(b)}${e.tipo === 'pagina' ? 'p' : 'e'}/${e.slug}`, previa: urlPrevia(b, e) });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ success: false, error: 'Ya hay otra con esa misma dirección. Cambia un poco el título.' });
            fallo(res, e, 'crear entrada');
        }
    });

    app.put('/blogs/:id/entradas/:eid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const e = idOk(req.params.eid) && await Entrada.findOne({ _id: req.params.eid, blog: b._id, tipo: { $in: ['entrada', 'pagina'] } });
            if (!e) return res.status(404).json({ success: false, error: 'Esa entrada no existe.' });
            if (await CeroTolerancia.restringido(req.usuario)) return res.status(403).json({ success: false, code: 'RESTRINGIDO', error: 'Tu cuenta está restringida mientras el equipo de seguridad revisa un reporte.' });
            const antes = { fecha: e.updatedAt || new Date(), titulo: e.titulo, estado: e.estado, bloques: e.bloques || [] };
            const error = await aplicar(e, req.body || {}, b);
            if (error) return res.status(400).json({ success: false, error });
            guardarVersion(e, antes);
            await e.save(); olvidar();
            if (e.estado !== 'borrador') revisarConIA(e, b);
            res.json({ success: true, entrada: vistaEntrada(e, true), url: `${urlPublica(b)}${e.tipo === 'pagina' ? 'p' : 'e'}/${e.slug}`, previa: urlPrevia(b, e) });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ success: false, error: 'Ya hay otra con esa misma dirección. Cambia un poco el título.' });
            fallo(res, e, 'editar entrada');
        }
    });

    // ── Historial de versiones ──
    // Se guarda el estado anterior si la última versión tiene más de 10 minutos o si cambió el estado
    // (así el guardado automático no llena el historial). Máximo 15; la más nueva primero.
    function guardarVersion(e, antes) {
        const ult = e.versiones?.[0];
        const cambio = JSON.stringify(antes.bloques) !== JSON.stringify(e.bloques) || antes.titulo !== e.titulo;
        if (!cambio || !antes.bloques.length) return;
        if (ult && Date.now() - new Date(ult.creada || ult.fecha) < 10 * 60000 && antes.estado === e.estado) return;   // como mucho una cada 10 min, salvo al cambiar de estado (publicar)
        e.versiones = [{ ...antes, creada: new Date() }, ...(e.versiones || [])].slice(0, 15);
        e.markModified('versiones');
    }
    app.get('/blogs/:id/entradas/:eid/versiones', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const e = idOk(req.params.eid) && await Entrada.findOne({ _id: req.params.eid, blog: b._id }).select('versiones').lean();
            if (!e) return res.status(404).json({ success: false, error: 'Esa entrada no existe.' });
            res.json({ success: true, versiones: (e.versiones || []).map((v, i) => ({ n: i, fecha: v.fecha, titulo: v.titulo, estado: v.estado, bloques: v.bloques })) });
        } catch (err) { fallo(res, err, 'versiones'); }
    });

    // ── Duplicar una entrada o página (queda como borrador) ──
    app.post('/blogs/:id/entradas/:eid/duplicar', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const o = idOk(req.params.eid) && await Entrada.findOne({ _id: req.params.eid, blog: b._id }).lean();
            if (!o) return res.status(404).json({ success: false, error: 'Esa entrada no existe.' });
            if (await Entrada.countDocuments({ blog: b._id }) >= V.LIMITES.ENTRADAS_POR_BLOG) return res.status(400).json({ success: false, error: `Llegaste al máximo de ${V.LIMITES.ENTRADAS_POR_BLOG} entradas y páginas en este blog.` });
            if (!(await Limites.permitir(`blog-entrada:${req.usuario}`, [[Limites.HORA, 40], [Limites.DIA, 120]]))) return res.status(429).json({ success: false, error: 'Vas muy rápido. Espera un poco.' });
            const titulo = V.linea(`${o.titulo} (copia)`, V.LIMITES.TITULO);
            const e = await Entrada.create({ blog: b._id, usuario: req.usuario, tipo: o.tipo, titulo, slug: await slugLibre(b._id, o.tipo, V.slug(titulo)), bloques: o.bloques, etiquetas: o.etiquetas, etiquetasSlug: o.etiquetasSlug, portada: o.portada, resumen: o.resumen, tituloSeo: o.tituloSeo || '', estado: 'borrador' });
            olvidar();
            res.json({ success: true, entrada: vistaEntrada(e.toObject(), true) });
        } catch (err) { fallo(res, err, 'duplicar'); }
    });

    // ── Vista previa en vivo: renderiza lo que hay en el editor, sin guardarlo ──
    app.post('/blogs/:id/previa-viva', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (!(await Limites.permitir(`blog-previa:${req.usuario}`, [[Limites.MIN, 40]]))) return res.status(429).json({ success: false, error: 'Espera un momento.' });
            const c = req.body || {};
            const bloques = V.limpiarBloques(c.bloques);
            const ctx = await contexto(b.toObject ? b.toObject() : b, `/b/${b.direccion}`, API_URL_SELF);
            const e = { tipo: c.tipo === 'pagina' ? 'pagina' : 'entrada', titulo: V.linea(c.titulo, V.LIMITES.TITULO) || 'Sin título', slug: 'previa', bloques, etiquetas: V.etiquetas(c.etiquetas), portada: V.urlSegura(c.portada), resumen: V.linea(c.resumen, 300), publicadaEn: new Date() };
            const html = R.entrada({ ...ctx, juegos: await juegosDe(bloques) }, e, { previa: true });
            res.json({ success: true, html: html.replace('<head>', '<head><base target="_blank">') });
        } catch (err) { fallo(res, err, 'previa viva'); }
    });

    // ── «Mis secciones»: bloques guardados para reutilizar ──
    app.get('/blogs/:id/secciones', verificarToken, async (req, res) => {
        try { const b = await miBlog(req, res); if (!b) return; res.json({ success: true, secciones: (b.secciones || []).map(x => ({ id: String(x._id), nombre: x.nombre, bloque: x.bloque })) }); }
        catch (err) { fallo(res, err, 'secciones'); }
    });
    app.post('/blogs/:id/secciones', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const [bloque] = V.limpiarBloques([req.body?.bloque]);
            const nombre = V.linea(req.body?.nombre, 60);
            if (!bloque || !nombre) return res.status(400).json({ success: false, error: 'Ponle un nombre a la sección y revisa que tenga contenido.' });
            if ((b.secciones || []).length >= 30) return res.status(400).json({ success: false, error: 'Llegaste al máximo de 30 secciones guardadas. Borra alguna.' });
            b.secciones = [...(b.secciones || []), { nombre, bloque, fecha: new Date() }];
            await b.save();
            res.json({ success: true, secciones: b.secciones.map(x => ({ id: String(x._id), nombre: x.nombre, bloque: x.bloque })) });
        } catch (err) { fallo(res, err, 'guardar sección'); }
    });
    app.delete('/blogs/:id/secciones/:sid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            b.secciones = (b.secciones || []).filter(x => String(x._id) !== req.params.sid);
            await b.save();
            res.json({ success: true });
        } catch (err) { fallo(res, err, 'borrar sección'); }
    });

    app.delete('/blogs/:id/entradas/:eid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (idOk(req.params.eid)) await Entrada.deleteOne({ _id: req.params.eid, blog: b._id });
            olvidar();
            res.json({ success: true });
        } catch (e) { fallo(res, e, 'borrar entrada'); }
    });

    // ── Estadísticas ─────────────────────────────────────────────────────────────────────
    app.get('/blogs/:id/estadisticas', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const desde = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
            const desde90 = new Date(Date.now() - 89 * 864e5).toISOString().slice(0, 10);
            const [dias90, top, publicadas, notas, seguidores] = await Promise.all([
                BlogVista.find({ blog: b._id, dia: { $gte: desde90 } }).lean(),
                Entrada.find({ blog: b._id, tipo: { $in: ['entrada', 'pagina'] }, vistas: { $gt: 0 } }).sort({ vistas: -1 }).limit(8).select('titulo slug tipo vistas').lean(),
                Entrada.countDocuments({ blog: b._id, tipo: 'entrada', estado: { $ne: 'borrador' } }),
                Entrada.countDocuments({ blog: b._id, tipo: 'nota', estado: 'publicada' }),
                BlogInteraccion.countDocuments({ tipo: 'seguir', objetivo: b._id }),
            ]);
            const dias = dias90.filter(d => d.dia >= desde);
            const porDia = Object.fromEntries(dias90.map(d => [d.dia, d]));
            const CAMPOS = ['n', 'u', 'mo', 'pc', 'rd', 'rb', 'rs', 'ru', 'ro', 'cw', 'cr', 'cb', 'fm', 'pe'];
            // 90 días: el panel compara los últimos 7/30 días con el periodo anterior
            const serie90 = Array.from({ length: 90 }, (_, i) => { const dia = new Date(Date.now() - (89 - i) * 864e5).toISOString().slice(0, 10), d = porDia[dia] || {}; return { dia, ...Object.fromEntries(CAMPOS.map(c => [c, d[c] || 0])) }; });
            const serie = serie90.slice(60);
            const r4 = n => Math.round(n * 1e4) / 1e4;
            res.json({ success: true, monetizar: !!b.monetizar, cpm: 0, ingresos: r4(b.ingresos || 0), ingresosMes: r4(dias.reduce((s, d) => s + (d.g || 0), 0)), anunciosMes: dias.reduce((s, d) => s + (d.a || 0), 0),
                descargas: b.descargasGeneradas || 0, descargasMes: dias.reduce((s, d) => s + (d.d || 0), 0), ingresosDescargas: r4(b.ingresosDescargas || 0), ingresosDescargasMes: r4(dias.reduce((s, d) => s + (d.gd || 0), 0)), cpmDescargas: 0, total: b.vistas || 0, mes: serie.reduce((s, d) => s + d.n, 0), hoy: serie[29].n, publicadas, notas, seguidores, serie, serie90,
                top: top.map(e => ({ titulo: e.titulo, vistas: e.vistas, tipo: e.tipo, slug: e.slug })) });
        } catch (e) { fallo(res, e, 'estadisticas'); }
    });

    // ── Dominio propio ───────────────────────────────────────────────────────────────────
    // El creador apunta su dominio a Lurveta (CNAME) y demuestra que es suyo con un TXT.
    app.post('/blogs/:id/dominio', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const d = V.validarDominio(req.body?.dominio);
            if (d.error) return res.status(400).json({ success: false, error: d.error });
            if (await Blog.exists({ _id: { $ne: b._id }, 'dominio.nombre': d.valor, 'dominio.verificado': true })) return res.status(409).json({ success: false, error: 'Ese dominio ya está conectado a otro blog.' });
            if (!(await Limites.permitir(`blog-dominio:${req.usuario}`, [[Limites.HORA, 10]]))) return res.status(429).json({ success: false, error: 'Demasiados intentos. Espera un rato.' });
            if (b.dominio?.nombre !== d.valor) b.dominio = { nombre: d.valor, token: crypto.randomBytes(12).toString('hex'), verificado: false, verificadoEn: null };
            await b.save(); olvidar();
            res.json({ success: true, blog: vistaBlog(b) });
        } catch (e) { fallo(res, e, 'dominio'); }
    });

    app.post('/blogs/:id/dominio/verificar', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (!b.dominio?.nombre) return res.status(400).json({ success: false, error: 'Primero escribe tu dominio.' });
            if (!(await Limites.permitir(`blog-dns:${req.usuario}`, [[Limites.MIN, 6], [Limites.HORA, 60]]))) return res.status(429).json({ success: false, error: 'Espera un momento antes de volver a comprobar.' });
            const r = await comprobarDns(b.dominio.nombre, b.dominio.token);
            if (!r.txt) return res.json({ success: true, verificado: false, apunta: r.apunta, blog: vistaBlog(b),
                mensaje: 'Todavía no vemos el registro TXT. Los cambios de DNS pueden tardar desde unos minutos hasta 24 horas.' });
            await Blog.updateMany({ _id: { $ne: b._id }, 'dominio.nombre': b.dominio.nombre }, { $set: { dominio: { nombre: '', token: '', verificado: false, verificadoEn: null } } });
            b.dominio.verificado = true; b.dominio.verificadoEn = new Date();
            await b.save(); olvidar();
            logger.info(`[blogs] @${req.usuario} verificó el dominio ${b.dominio.nombre} para «${b.direccion}»`);
            res.json({ success: true, verificado: true, apunta: r.apunta, blog: vistaBlog(b),
                mensaje: r.apunta ? 'Dominio verificado y apuntando a Lurveta.' : 'Dominio verificado. Falta que el CNAME apunte a Lurveta para que el blog abra en tu dominio.' });
        } catch (e) { fallo(res, e, 'verificar dominio'); }
    });

    app.delete('/blogs/:id/dominio', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            b.dominio = { nombre: '', token: '', verificado: false, verificadoEn: null };
            await b.save(); olvidar();
            res.json({ success: true, blog: vistaBlog(b) });
        } catch (e) { fallo(res, e, 'quitar dominio'); }
    });

    async function comprobarDns(dominio, token) {
        const conLimite = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), 6000))]);
        const [txt, cname] = await Promise.all([
            conLimite(dns.resolveTxt(`_upgames.${dominio}`)).then(r => r.map(x => x.join('')), () => []),
            conLimite(dns.resolveCname(dominio)).catch(() => []),
        ]);
        return { txt: txt.some(t => t.trim() === `upgames-blog=${token}`), apunta: !!DESTINO_CNAME && cname.some(c => c.toLowerCase().replace(/\.$/, '') === DESTINO_CNAME) };
    }

    // ── Reportes de visitantes ───────────────────────────────────────────────────────────
    const MOTIVOS = new Set(['estafa', 'malware', 'sexual', 'odio', 'copia', 'otro']);
    app.post('/blogs/reportar', async (req, res) => {
        try {
            const d = String(req.body?.direccion || '').toLowerCase().slice(0, 40);
            const motivo = MOTIVOS.has(req.body?.motivo) ? req.body.motivo : 'otro';
            const ip = req.ip || '';
            if (!(await Limites.permitir(`blog-reporte:${ip}`, [[Limites.HORA, 5]]))) return res.status(429).json({ success: false, error: 'Ya enviaste varios reportes. Inténtalo más tarde.' });
            const b = await Blog.findOne({ direccion: d });
            if (!b) return res.status(404).json({ success: false, error: 'Ese blog no existe.' });
            if (await BlogReporte.exists({ blog: b._id, ip, createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } })) return res.json({ success: true });
            const yo = req.sesion?.datos?.usuario || '';
            if (yo && await BlogReporte.exists({ blog: b._id, usuario: yo, createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } })) return res.json({ success: true });
            await BlogReporte.create({ blog: b._id, motivo, detalle: V.linea(req.body?.detalle, 500), ip, ...(yo ? { usuario: yo } : {}) });
            b.reportes = (b.reportes || 0) + 1;
            // El equipo ve todos los reportes, pero el blog solo se oculta solo con 5 cuentas distintas (no del dueño) en 7 días:
            // antes bastaban 5 IP sin cuenta para esconder cualquier blog.
            if (b.estado === 'activo') {
                const cuentas = (await BlogReporte.distinct('usuario', { blog: b._id, usuario: { $nin: [null, '', b.usuario] }, createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } })).length;
                if (cuentas >= 5) { b.estado = 'revision'; logger.warn(`[blogs] «${b.direccion}» pasó a revisión por reportes`); }
            }
            await b.save(); olvidar();
            res.json({ success: true });
        } catch (e) { fallo(res, e, 'reportar'); }
    });

    // ═══════════════ PANEL DE ADMINISTRACIÓN ═══════════════
    // Blogs reportados o en revisión: el equipo los reactiva o los suspende (admin/index.html → Blogs)
    app.get('/admin/blogs', verificarAdmin, async (req, res) => {
        try {
            const f = req.query.filtro, q = V.linea(req.query.q, 60).toLowerCase();
            const filtro = { ...(f === 'todos' ? {} : f === 'monetizados' ? { monetizar: true } : { $or: [{ estado: { $ne: 'activo' } }, { reportes: { $gt: 0 } }] }),
                ...(q ? { $and: [{ $or: [{ direccion: { $regex: q.replace(/[^a-z0-9-]/g, '') || '^$' } }, { usuario: q.replace(/^@/, '') }] }] } : {}) };
            const [blogs, pendientes, total] = await Promise.all([
                Blog.find(filtro).sort({ reportes: -1, updatedAt: -1 }).limit(100).lean(),
                Blog.countDocuments({ estado: 'revision' }), Blog.countDocuments({}),
            ]);
            const ids = blogs.map(b => b._id);
            const [cuentas, reportes] = await Promise.all([
                Entrada.aggregate([{ $match: { blog: { $in: ids } } }, { $group: { _id: '$blog', n: { $sum: 1 } } }]),
                BlogReporte.find({ blog: { $in: ids } }).sort({ createdAt: -1 }).limit(400).select('blog motivo detalle createdAt').lean(),
            ]);
            const n = Object.fromEntries(cuentas.map(c => [String(c._id), c.n]));
            res.json({ success: true, pendientes, total, blogs: blogs.map(b => ({ id: String(b._id), direccion: b.direccion, titulo: b.titulo, usuario: b.usuario, estado: b.estado, reportes: b.reportes || 0,
                vistas: b.vistas || 0, monetizar: !!b.monetizar, ingresos: Math.round((b.ingresos || 0) * 1e4) / 1e4, anunciosVistos: b.anunciosVistos || 0, entradas: n[String(b._id)] || 0, url: urlPublica(b),
                dominio: b.dominio?.verificado ? b.dominio.nombre : '', motivoEstado: b.motivoEstado || '', creado: b.createdAt,
                ultimosReportes: reportes.filter(r => String(r.blog) === String(b._id)).slice(0, 5).map(r => ({ motivo: r.motivo, detalle: r.detalle || '', fecha: r.createdAt })) })) });
        } catch (e) { fallo(res, e, 'admin lista'); }
    });

    app.put('/admin/blogs/:id/estado', verificarAdmin, async (req, res) => {
        try {
            const estado = req.body?.estado;
            if (!['activo', 'suspendido'].includes(estado)) return res.status(400).json({ success: false, error: 'Estado inválido' });
            const b = await Blog.findById(req.params.id);
            if (!b) return res.status(404).json({ success: false, error: 'Ese blog no existe' });
            b.estado = estado; b.motivoEstado = estado === 'suspendido' ? V.linea(req.body?.motivo, 200) : '';
            if (estado === 'activo') { b.reportes = 0; await BlogReporte.deleteMany({ blog: b._id }); }
            await b.save(); olvidar();
            logger.info(`[blogs] admin: «${b.direccion}» → ${estado}`);
            res.json({ success: true, estado: b.estado });
        } catch (e) { fallo(res, e, 'admin estado'); }
    });

    // ── Nexa escritor: borrador de una entrada a partir de una publicación ─────────────────
    app.post('/blogs/nexus/escribir', verificarToken, async (req, res) => {
        try {
            const id = String(req.body?.juegoId || '');
            if (!idOk(id)) return res.status(400).json({ success: false, error: 'Elige una publicación de Lurveta.' });
            if (!llm.disponible()) return res.status(503).json({ success: false, error: 'Nexa no está disponible ahora. Usa una plantilla y escribe tú.' });
            const cu = await cupoNexus(req, 'escribir');
            if (!cu.ok) return sinCupo(res, cu);
            gastarSiSale(res, req.usuario, cu);
            const j = await Juego.findOne({ _id: id, status: 'aprobado' }).select('title description category tags image extraData').lean();
            if (!j) return res.status(404).json({ success: false, error: 'No encontramos esa publicación.' });
            const tipo = Escritor.TIPOS[req.body?.tipo] ? req.body.tipo : 'resena';
            const o = await llm.json(Escritor.SISTEMA, Escritor.pedido(j, tipo, req.body?.nota), { temperatura: 0.6, maxTokens: 2200, timeout: 40000 });
            const borrador = Escritor.armar(o, j, tipo);
            if (!borrador) return noSalio(res, 'Nexa no pudo armar el borrador esta vez. Inténtalo de nuevo o usa una plantilla.');
            res.json({ success: true, ...borrador, fuente: o._fuente || 'Nexa' });
        } catch (e) { fallo(res, e, 'nexus escribir'); }
    });

    // ✦ Nexa asistente: crea una landing, escribe una sección, mejora un texto o sugiere el SEO.
    // Lo que devuelve el modelo pasa por V.limpiarBloques igual que lo que escribe una persona.
    const Redes = require('../public/upgames-redes');
    // Cupo de Nexa: el plan gratis tiene un máximo por día (y por hora) por función; con Premium, el cupo de
    // Derechos.NEXA_PREMIUM compartido con el chat y Academy, además del límite global que protege el servicio.
    const CUPO_NEXUS = { landing: { hora: 2, dia: 3 }, editorial: { hora: 3, dia: 6 }, seccion: { hora: 10, dia: 25 }, texto: { hora: 15, dia: 40 }, seo: { hora: 6, dia: 15 }, escribir: { hora: 3, dia: 6 }, colores: { hora: 5, dia: 10 } };
    const PREMIUM = Derechos.NEXA_PREMIUM.map(v => [v.ms, v.max, v.desfase]), clavePremium = u => `nexa-premium:${u}`;
    const premiumQuedan = async u => Math.min(...(await Limites.consultar(clavePremium(u), PREMIUM)).map(e => e.quedan));
    async function cupoNexus(req, accion) {
        const usuario = req.usuario;
        if (await TopeDia.lleno()) return { ok: false, tope: 'tope' };
        if (await Grupos.frena(req, usuario, { Usuario, logger })) return { ok: false, tope: 'cuentas' };   // muchas cuentas nuevas de una misma persona
        const premium = await esPremium(usuario);
        // Con «Tu uso de Nexa» cada ayuda de Premium cuenta como un mensaje típico, y si no sale no gasta (gastarSiSale)
        if (premium && Bolsa.activa()) {
            const b = await Bolsa.conversar(usuario, await cuentaNexa(usuario)); if (!b) return { ok: false, premium, error: 'Se acabó tu uso de Nexa por ahora. Mira en el editor cuándo se renueva.' };
            if (!(await Limites.permitir('blog-nexus-global', [[Limites.MIN, 40]]))) { await Bolsa.soltar(usuario, b.id); return { ok: false, premium, error: 'Nexa está atendiendo a muchos creadores. Inténtalo en un minuto.' }; }
            return { ok: true, premium, bolsa: b.id, devolver: () => Bolsa.soltar(usuario, b.id), uso: () => usoNexa(usuario) };
        }
        const c = CUPO_NEXUS[accion], clave = premium ? clavePremium(usuario) : `blog-nexus-${accion}:${usuario}`;
        const reglas = premium ? PREMIUM : [[Limites.HORA, c.hora], [Limites.DIA, c.dia]], en = Date.now();
        const devolver = () => Limites.devolver(clave, reglas, en);   // a las ventanas que lo gastaron
        if (!(await Limites.permitir(clave, reglas, en))) return { ok: false, premium, error: premium ? `Llegaste a tu límite de Nexa Premium: ${Derechos.nexaPremiumTexto()}. Mira en el editor cuándo se reinicia.` : `Llegaste al límite de Nexa del plan gratis (${c.dia} al día, ${c.hora} por hora). Con Premium tienes ${Derechos.nexaPremiumTexto()}.` };
        if (!(await Limites.permitir('blog-nexus-global', [[Limites.MIN, 40]]))) { await devolver(); return { ok: false, premium, error: 'Nexa está atendiendo a muchos creadores. Inténtalo en un minuto.' }; }
        return { ok: true, premium, devolver, quedan: premium ? await premiumQuedan(usuario) : Math.max(0, c.dia - await Limites.leer(clave, Limites.DIA)) };
    }
    // La IA no entregó: si fue por el cupo de Lurveta se dice claro; si no, el aviso de siempre
    const noSalio = (res, error) => { const l = llm.sinCupo(); return l ? res.status(503).json({ ...Agotada.cuerpo(l), success: false }) : res.status(502).json({ success: false, error }); };
    // El uso solo se gasta si Nexa entrega algo. Un dato que falta (4xx) lo devuelve siempre, porque no llegó a la IA; un fallo
    // de la IA también, hasta 30 al día por cuenta, para que nadie la haga fallar a propósito sin límite.
    function gastarSiSale(res, usuario, cu) {
        const json = res.json.bind(res);
        res.json = async o => {
            const cobra = () => cu.bolsa && Bolsa.liquidar(usuario, cu.bolsa);   // con «Tu uso de Nexa», un mensaje típico
            if (o?.success) { try { await cobra(); } catch (e) { logger.error(`[nexa bolsa] ${e.message}`); } const uso = await cu.uso?.().catch(() => null); return json({ ...o, cupo: { premium: cu.premium, ...(cu.uso ? { uso } : { quedan: cu.quedan }) } }); }
            try { if (res.statusCode < 500 || o?.code === Agotada.CODE || await Limites.permitir(`blog-nexus-devueltos:${usuario}`, [[Limites.DIA, 30]])) await cu.devolver(); else await cobra(); }
            catch (e) { logger.warn(`[blogs] nexus devolver: ${e.message}`); }
            return json(o);
        };
    }
    const cuentaNexa = usuario => Usuario.findOne({ usuario }).select('planHasta avanzadoHasta').lean();
    const usoNexa = async usuario => Bolsa.publico(await Bolsa.estado(usuario, await cuentaNexa(usuario)));   // porcentajes y horas, sin números de mensajes
    const sinCupo = (res, cu) => cu.tope ? res.status(429).json({ ...Agotada.cuerpo(cu.tope), success: false }) : res.status(429).json({ success: false, code: cu.premium ? 'RAPIDO' : 'LIMITE', error: cu.error });
    // Cuántos usos le quedan hoy (para mostrarlo en el editor)
    app.get('/blogs/nexus/cupo', verificarToken, async (req, res) => {
        try {
            const premium = await esPremium(req.usuario);
            const acciones = {}, uso = premium && Bolsa.activa() ? await usoNexa(req.usuario) : null, limites = premium && !uso ? (await Limites.consultar(clavePremium(req.usuario), PREMIUM)).map((e, i) => ({ id: Derechos.NEXA_PREMIUM[i].id, nombre: Derechos.NEXA_PREMIUM[i].nombre, ...e })) : null;
            const quedanP = limites && Math.min(...limites.map(l => l.quedan));
            for (const [a, c] of Object.entries(CUPO_NEXUS)) acciones[a] = uso ? { max: 100, quedan: uso.queda } : premium ? { max: limites[0].max, quedan: quedanP } : { max: c.dia, quedan: Math.max(0, c.dia - await Limites.leer(`blog-nexus-${a}:${req.usuario}`, Limites.DIA)) };
            res.json({ success: true, premium, disponible: llm.disponible(), acciones, limites, ...(uso ? { uso } : {}) });
        } catch (e) { fallo(res, e, 'nexus cupo'); }
    });
    app.post('/blogs/nexus/ayuda', verificarToken, async (req, res) => {
        try {
            const c = req.body || {}, accion = String(c.accion || '');
            if (!Object.hasOwn(CUPO_NEXUS, accion) || accion === 'escribir') return res.status(400).json({ success: false, error: 'Acción de Nexa desconocida.' });
            if (!llm.disponible()) return res.status(503).json({ success: false, error: 'Nexa no está disponible ahora. Inténtalo más tarde.' });
            const cu = await cupoNexus(req, accion);
            if (!cu.ok) return sinCupo(res, cu);
            gastarSiSale(res, req.usuario, cu);
            const fallaNexus = () => noSalio(res, 'Nexa no pudo hacerlo esta vez. Inténtalo de nuevo.');

            let contextoEditorial = '';
            if (['landing', 'editorial'].includes(accion) && c.blog) {
                const sitio = idOk(c.blog) && await Blog.findOne({ _id: c.blog, usuario: req.usuario }).select('titulo ajustes').lean();
                if (!sitio) return res.status(404).json({ success: false, error: 'Selecciona uno de tus sitios.' });
                contextoEditorial = `
Sitio: ${V.linea(sitio.titulo, 140)}
Propósito: ${V.linea(sitio.ajustes?.proposito, 80)}
Temáticas: ${(sitio.ajustes?.temas || []).join(', ')}
Estilo editorial: ${V.linea(sitio.ajustes?.estiloEditorial, 200)}`;
            }
            if (accion === 'editorial') {
                const idea = V.parrafos(c.idea, 1500);
                if (idea.length < 10) return res.status(400).json({ success: false, error: 'Describe el borrador que quieres preparar.' });
                const o = await llm.json(Escritor.SISTEMA_EDITORIAL, `Encargo: ${idea}${contextoEditorial}`, { temperatura: 0.6, maxTokens: 3200, timeout: 40000 });
                const r = Escritor.armarEditorial(o);
                return r ? res.json({ success: true, ...r }) : fallaNexus();
            }
            if (accion === 'landing') {
                const idea = V.parrafos(c.idea, 800);
                if (idea.length < 10) return res.status(400).json({ success: false, error: 'Cuéntale a Nexa un poco más: qué ofreces y para quién.' });
                const u = Redes.normalizar('whatsapp', c.whatsapp);
                const contacto = u ? { items: [{ red: 'whatsapp', url: u, texto: 'Escríbenos por WhatsApp' }] } : null;
                const o = await llm.json(Escritor.SISTEMA_LANDING, `Negocio o proyecto: ${idea}\n${c.objetivo ? `Objetivo de la página (lo que debe hacer el visitante): ${V.linea(c.objetivo, 120)}\n` : ''}${c.sitio ? `Nombre del sitio: ${V.linea(c.sitio, 140)}\n` : ''}${contacto ? 'El contacto principal es WhatsApp: los botones deben invitar a escribir por WhatsApp.' : ''}${contextoEditorial}`, { temperatura: 0.75, maxTokens: 3200, timeout: 50000 });
                const r = Escritor.armarLanding(o, contacto);
                return r ? res.json({ success: true, ...r }) : fallaNexus();
            }
            if (accion === 'seccion') {
                const tipo = V.SECCIONES.has(c.tipo) ? c.tipo : '';
                if (!tipo) return res.status(400).json({ success: false, error: 'Esa sección no existe.' });
                const o = await llm.json(Escritor.SISTEMA_SECCION, `Bloque pedido: "${tipo}".\nIdea: ${V.parrafos(c.idea, 500) || 'propón un contenido útil'}\nSitio: ${V.linea(c.sitio, 140)}`, { temperatura: 0.7, maxTokens: 1200, timeout: 30000 });
                // El catálogo necesita un WhatsApp válido para pasar la validación: se usa el del creador y no se devuelve
                const b = Escritor.armarSeccion(tipo === 'catalogo' ? { ...(o || {}), whatsapp: Redes.normalizar('whatsapp', c.whatsapp) || 'https://wa.me/10000000000' } : o, tipo);
                if (b && tipo === 'catalogo') { delete b.whatsapp; delete b.moneda; }
                return b ? res.json({ success: true, bloque: b }) : fallaNexus();   // el editor conserva el estilo que ya eligió el creador
            }
            if (accion === 'texto') {
                const texto = V.parrafos(c.texto, 6000), instr = Escritor.ACCIONES_TEXTO[c.modo];
                if (!texto || !instr) return res.status(400).json({ success: false, error: 'Escribe algo primero para que Nexa lo mejore.' });
                const o = await llm.json(Escritor.SISTEMA_TEXTO, `Instrucción: ${instr}\n\nTexto:\n${texto}`, { temperatura: 0.4, maxTokens: 1800, timeout: 30000 });
                const nuevo = V.parrafos(o?.texto, V.LIMITES.TEXTO_BLOQUE);
                return nuevo ? res.json({ success: true, texto: nuevo }) : fallaNexus();
            }
            if (accion === 'colores') {
                const idea = V.parrafos(c.idea, 400);
                if (idea.length < 4) return res.status(400).json({ success: false, error: 'Cuéntale a Nexa de qué es tu marca o negocio.' });
                const ids = Object.entries(Temas.FUENTES).map(([id, f]) => `${id} (${f.nombre})`).join(', ');
                const o = await llm.json(Escritor.SISTEMA_COLORES(ids), `Marca o negocio: ${idea}\nNombre del sitio: ${V.linea(c.sitio, 140)}\nTema actual: ${Temas.TEMAS[c.tema]?.oscuro ? 'oscuro' : 'claro'}`, { temperatura: 0.8, maxTokens: 700, timeout: 25000 });
                const paletas = (Array.isArray(o?.paletas) ? o.paletas : []).map(p => ({ nombre: V.linea(p?.nombre, 40), porque: V.linea(p?.porque, 160), acento: Temas.esColor(p?.acento) ? p.acento.toLowerCase() : '', acento2: Temas.esColor(p?.acento2) ? p.acento2.toLowerCase() : '', fuente: Temas.FUENTES[p?.fuente] ? p.fuente : '', fuenteTexto: Temas.FUENTES[p?.fuenteTexto] ? p.fuenteTexto : '' })).filter(p => p.nombre && p.acento).slice(0, 3);
                return paletas.length ? res.json({ success: true, paletas }) : fallaNexus();
            }
            // seo
            const texto = V.parrafos(c.texto, 5000);
            if (texto.length < 40) return res.status(400).json({ success: false, error: 'Escribe un poco más de contenido para que Nexa sugiera el SEO.' });
            const o = await llm.json(Escritor.SISTEMA_SEO, `Título: ${V.linea(c.titulo, 140)}\n\nTexto:\n${texto}`, { temperatura: 0.4, maxTokens: 500, timeout: 25000 });
            const resumen = V.linea(o?.resumen, 300);
            return resumen ? res.json({ success: true, resumen, etiquetas: V.etiquetas(o?.etiquetas).slice(0, 6), titulo: V.linea(o?.titulo, 90) }) : fallaNexus();
        } catch (e) { fallo(res, e, 'nexus ayuda'); }
    });

    // ═══════════════ FORMULARIOS Y PEDIDOS (lo que envían los visitantes desde el blog) ═══════════════
    // Los formularios del blog no llevan scripts: llegan como POST normales y se vuelve a la página con ?f=<bloque>-<resultado>.
    async function bloqueDeVisitante(eid, i, tipo) {
        if (!idOk(eid) || !/^\d{1,2}$/.test(String(i))) return null;
        const e = await Entrada.findOne({ _id: eid, $or: [{ estado: 'publicada' }, { estado: 'programada', publicadaEn: { $lte: new Date() } }] }).select('blog tipo slug titulo bloques').lean();
        const b = e && await Blog.findById(e.blog).lean();
        const bloque = e?.bloques?.[+i];
        return b && b.estado === 'activo' && bloque?.tipo === tipo ? { e, b, bloque } : null;
    }
    // A dónde vuelve el visitante: lo calcula el servidor con los datos del blog (nunca un enlace que mande el navegador)
    const volverA = (b, e, i, r) => `${urlPublica(b)}${String(e._id) === b.ajustes?.inicio ? '' : `${e.tipo === 'pagina' ? 'p' : 'e'}/${e.slug}`}?f=${i}-${r}#f${i}`;
    const selloValido = (b, t) => { const [ts, k] = String(t || '').split('.'), edad = Date.now() - parseInt(ts, 36); return !!ts && k === firma(`s|${b._id}|${ts}`) && edad > 2500 && edad < 3 * 864e5; };
    const contarDia = (blogId, campo) => BlogVista.updateOne({ blog: blogId, dia: new Date().toISOString().slice(0, 10) }, { $inc: { [campo]: 1 } }, { upsert: true }).catch(() => {});

    app.post('/blogs/_form/:eid/:i', async (req, res) => {
        try {
            const x = await bloqueDeVisitante(req.params.eid, req.params.i, 'formulario');
            if (!x) return res.status(404).type('text/plain').send('Este formulario ya no existe.');
            const { e, b } = x, i = +req.params.i, c = req.body || {};
            const volver = r => res.redirect(303, volverA(b, e, i, r));
            if (String(c.web || '').trim() || !selloValido(b, c.t)) return volver('ok');   // bot: se le dice que sí y no se guarda nada
            if (!(await Limites.permitir(`blog-form:${req.ip}`, [[Limites.HORA, 5], [Limites.DIA, 15]])) || !(await Limites.permitir(`blog-form-blog:${b._id}`, [[Limites.DIA, 300]]))) return volver('lim');
            const nombre = V.linea(c.nombre, 80), texto = V.parrafos(c.mensaje, 2000);
            const email = /^[^\s@<>"']{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i.test(String(c.email || '').trim()) ? String(c.email).trim().slice(0, 120) : '';
            const telefono = V.linea(c.telefono, 30).replace(/[^\d+\s()-]/g, '');
            if (nombre.length < 2 || texto.length < 2) return volver('err');
            if (Moderacion.reglas(`${nombre}\n${texto}`, 'comentario').bloquear || (texto.match(/https?:\/\//g) || []).length > 3) return volver('ok');   // spam o insultos: no llega al creador
            await BlogMensaje.create({ blog: b._id, entrada: e._id, tipo: 'mensaje', nombre, email, telefono, texto, ip: String(req.ip || '').slice(0, 64) });
            contarDia(b._id, 'fm');
            crearNotif({ destinatario: b.usuario, tipo: 'sistema', emisor: 'Lurveta Blogs', itemId: String(b._id), itemTitle: b.titulo, mensaje: `📩 ${nombre} te escribió desde tu blog «${V.linea(b.titulo, 60)}». Míralo en Lurveta Blogs → Mensajes.` });
            return volver('ok');
        } catch (err) { logger.error(`[blogs] formulario: ${err.message}`); res.status(500).type('text/plain').send('No se pudo enviar. Inténtalo de nuevo.'); }
    });

    const fmtPrecio = (n, m) => R.precio(n, m);   // mismo formato que en la página
    app.post('/blogs/_pedido/:eid/:i', async (req, res) => {
        try {
            const x = await bloqueDeVisitante(req.params.eid, req.params.i, 'catalogo');
            if (!x) return res.status(404).type('text/plain').send('Este catálogo ya no existe.');
            const { e, b, bloque } = x, i = +req.params.i, c = req.body || {};
            // Los productos, precios y el número salen de lo guardado, no de lo que manda el navegador
            const solo = /^\d{1,2}$/.test(String(c.solo ?? '')) ? +c.solo : -1;
            const items = bloque.items.map((p, j) => ({ ...p, cantidad: solo >= 0 ? (j === solo ? 1 : 0) : Math.min(99, Math.max(0, parseInt(c[`c${j}`], 10) || 0)) })).filter(p => p.cantidad > 0);
            if (!items.length) return res.redirect(303, volverA(b, e, i, 'vacio'));
            const conTotal = items.every(p => p.precio > 0), total = items.reduce((s, p) => s + p.precio * p.cantidad, 0);
            const nota = V.linea(c.nota, 300);
            const msg = [`Hola 👋 Quiero hacer este pedido desde ${V.linea(b.titulo, 80)}:`, ...items.map(p => `• ${p.cantidad} × ${p.nombre}${p.precio ? ` — ${fmtPrecio(p.precio * p.cantidad, bloque.moneda)}` : ''}`), conTotal ? `Total: ${fmtPrecio(total, bloque.moneda)}` : '', nota ? `Nota: ${nota}` : ''].filter(Boolean).join('\n');
            if (await Limites.permitir(`blog-pedido:${req.ip}:${b._id}`, [[Limites.HORA, 10]])) {   // sin abuso: se registra para el creador (el pedido de verdad se cierra en WhatsApp)
                BlogMensaje.create({ blog: b._id, entrada: e._id, tipo: 'pedido', nombre: nota.slice(0, 80), texto: nota, items: items.map(p => ({ nombre: p.nombre, cantidad: p.cantidad, precio: p.precio })), total: conTotal ? total : 0, moneda: bloque.moneda, ip: String(req.ip || '').slice(0, 64) }).catch(() => {});
                contarDia(b._id, 'pe');
            }
            res.set('Referrer-Policy', 'no-referrer').redirect(303, `${bloque.whatsapp}?text=${encodeURIComponent(msg)}`);
        } catch (err) { logger.error(`[blogs] pedido: ${err.message}`); res.status(500).type('text/plain').send('No se pudo armar el pedido. Inténtalo de nuevo.'); }
    });

    // Bandeja del creador: mensajes del formulario y pedidos del catálogo
    app.get('/blogs/:id/mensajes', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            const lista = await BlogMensaje.find({ blog: b._id }).sort({ createdAt: -1 }).limit(200).select('-ip').lean();
            res.json({ success: true, mensajes: lista.map(m => ({ id: String(m._id), tipo: m.tipo, nombre: m.nombre, email: m.email, telefono: m.telefono, texto: m.texto, items: m.items || [], total: m.total || 0, moneda: m.moneda, leido: !!m.leido, fecha: m.createdAt })), sinLeer: lista.filter(m => !m.leido).length });
        } catch (e) { fallo(res, e, 'mensajes'); }
    });
    app.put('/blogs/:id/mensajes/:mid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (!idOk(req.params.mid)) return res.status(400).json({ success: false, error: 'Mensaje no válido.' });
            await BlogMensaje.updateOne({ _id: req.params.mid, blog: b._id }, { $set: { leido: req.body?.leido !== false } });
            res.json({ success: true });
        } catch (e) { fallo(res, e, 'mensaje leido'); }
    });
    app.delete('/blogs/:id/mensajes/:mid', verificarToken, async (req, res) => {
        try {
            const b = await miBlog(req, res); if (!b) return;
            if (!idOk(req.params.mid)) return res.status(400).json({ success: false, error: 'Mensaje no válido.' });
            await BlogMensaje.deleteOne({ _id: req.params.mid, blog: b._id });
            res.json({ success: true });
        } catch (e) { fallo(res, e, 'borrar mensaje'); }
    });

    // ═══════════════ COMENTARIOS ═══════════════
    // Las páginas del blog no llevan scripts: los comentarios se muestran y escriben en un marco aislado
    // (public/blog-comentarios.html, en el dominio de Lurveta, donde está la sesión) que usa estas rutas.
    const refComentario = eid => `blog:${eid}`;
    async function entradaComentable(eid, usuario) {
        if (!idOk(eid)) return null;
        const e = await Entrada.findOne({ _id: eid, tipo: { $in: ['entrada', 'nota', 'republicacion'] }, $or: [{ estado: 'publicada' }, { estado: 'programada', publicadaEn: { $lte: new Date() } }] }).select('blog tipo titulo slug usuario original').lean();
        const b = e && await Blog.findById(e.blog).select('direccion titulo usuario estado visibilidad').lean();
        if (!b || b.estado !== 'activo' || (e.tipo !== 'entrada' && b.visibilidad !== 'publico')) return null;
        if (usuario && await seBloquean(usuario, b.usuario)) return null;
        if (e.tipo === 'republicacion') {
            const origen = await entradaComentable(e.original && String(e.original), usuario);
            if (!origen || origen.b.visibilidad !== 'publico') return null;
        }
        return { e, b };
    }

    async function seBloquean(a, b) {
        if (!a || a === b) return false;
        return !!(await Usuario.exists({ $or: [{ usuario: a, bloqueados: b }, { usuario: b, bloqueados: a }] }));
    }

    app.get('/blogs/comentarios/:eid', async (req, res) => {
        try {
            const c = await entradaComentable(req.params.eid, req.usuario || req.sesion?.datos?.usuario);
            if (!c) return res.status(404).json({ success: false, comentarios: [] });
            const yo = req.sesion?.datos?.usuario;
            const bloqueos = yo ? await Usuario.find({ $or: [{ usuario: yo }, { bloqueados: yo }] }).select('usuario bloqueados').lean() : [];
            const ocultos = bloqueos.flatMap(u => u.usuario === yo ? u.bloqueados : [u.usuario]);
            const lista = await Comentario.find({ itemId: refComentario(req.params.eid), usuario: { $nin: ocultos } })
                .sort({ fecha: -1 }).limit(100).select('usuario texto fecha padre').lean();
            const autores = [...new Set(lista.map(x => x.usuario))];
            const avatares = Object.fromEntries((await Usuario.find({ usuario: { $in: autores } }).select('usuario avatar').lean()).map(u => [u.usuario, u.avatar || '']));
            res.set('Cache-Control', 'private, no-store').json({ success: true, dueno: c.b.usuario, comentarios: lista.map(x => ({ id: String(x._id), usuario: x.usuario, avatar: avatares[x.usuario] || '', texto: x.texto, fecha: x.fecha, padre: x.padre || null })) });
        } catch (e) { fallo(res, e, 'comentarios'); }
    });

    app.post('/blogs/comentarios/:eid', verificarToken, async (req, res) => {
        try {
            const c = await entradaComentable(req.params.eid, req.usuario || req.sesion?.datos?.usuario);
            if (!c) return res.status(404).json({ success: false, error: 'Esa entrada ya no está disponible.' });
            const texto = sinEtiquetas(String(req.body?.texto || '')).trim().slice(0, 500);
            if (!texto) return res.status(400).json({ success: false, error: 'El comentario está vacío' });
            if (await CeroTolerancia.restringido(req.usuario)) return res.status(403).json({ success: false, code: 'RESTRINGIDO', error: 'Tu cuenta está restringida mientras el equipo de seguridad revisa un reporte.' });
            const mod = Moderacion.reglas(texto, 'comentario');
            const ref = `${c.b.direccion}/${c.e.slug}`;
            if (mod.bloquear) {
                Moderacion.registrar({ tipo: 'comentario', usuario: req.usuario, categoria: mod.categoria, motivo: mod.motivo, fuente: 'reglas', texto, ref, accion: 'bloqueado-antes' });
                return res.status(400).json({ success: false, error: `Tu comentario no se publicó porque ${Moderacion.MENSAJE[mod.categoria] || 'incumple las normas'}. Escríbelo de otra forma.` });
            }
            const enlace = enlaceProhibido((texto.match(/https?:\/\/[^\s]+/g) || []));
            if (enlace) return res.status(400).json({ success: false, error: enlace });
            if (!(await Limites.permitir(`coment:${req.usuario}`, [[10 * Limites.MIN, 15]]))) return res.status(429).json({ success: false, error: 'Vas muy rápido. Espera unos minutos para comentar de nuevo.' });
            const respondeA = req.body?.padre;
            const padre = respondeA && idOk(respondeA) && await Comentario.findOne({ _id: respondeA, itemId: refComentario(req.params.eid) }).select('usuario').lean();
            if (respondeA && (!padre || await seBloquean(req.usuario, padre.usuario))) return res.status(400).json({ success: false, error: 'El comentario original ya no está disponible.' });
            const nuevo = await Comentario.create({ itemId: refComentario(req.params.eid), texto, usuario: req.usuario, padre: padre?._id });
            gamification?.onComentario?.(req.usuario)?.catch?.(() => {});
            if (texto.length >= 8 && (mod.dudoso || await Limites.permitir('mod-ia-coment', [[Limites.MIN, 20]]))) {
                Moderacion.ia(texto, 'comentario').then(async v => {
                    if (!Moderacion.debeQuitar(v)) return;
                    await Comentario.deleteOne({ _id: nuevo._id });
                    Moderacion.registrar({ tipo: 'comentario', usuario: req.usuario, categoria: v.categoria, motivo: v.motivo, fuente: 'NEXUS', texto, ref, accion: 'borrado' });
                    crearNotif({ destinatario: req.usuario, tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Revisión', mensaje: `🚫 Quitamos tu comentario porque ${Moderacion.MENSAJE[v.categoria]}. Mantengamos la comunidad sana.` });
                }).catch(() => {});
            }
            const destino = `${APP_URL}/public/biblioteca.html?tab=new&publicacion=${c.e._id}`;
            const titulo = c.e.titulo || 'tu publicación';
            crearNotif({ destinatario: c.b.usuario, tipo: 'comentario', emisor: req.usuario, itemId: destino, itemTitle: titulo, mensaje: `comentó en «${titulo}»` });
            if (padre && padre.usuario !== c.b.usuario) crearNotif({ destinatario: padre.usuario, tipo: 'comentario', emisor: req.usuario,
                itemId: destino, itemTitle: titulo, mensaje: 'respondió a tu comentario' });
            res.status(201).json({ success: true, comentario: { id: String(nuevo._id), usuario: req.usuario, avatar: '', texto, fecha: nuevo.fecha, padre: padre?._id || null } });
        } catch (e) { fallo(res, e, 'comentar'); }
    });

    // Lo borra quien lo escribió o el dueño del blog
    app.delete('/blogs/comentarios/:eid/:cid', verificarToken, async (req, res) => {
        try {
            const c = await entradaComentable(req.params.eid, req.usuario || req.sesion?.datos?.usuario);
            if (!c || !idOk(req.params.cid)) return res.status(404).json({ success: false, error: 'No existe.' });
            const filtro = { _id: req.params.cid, itemId: refComentario(req.params.eid) };
            if (c.b.usuario !== req.usuario) filtro.usuario = req.usuario;
            const r = await Comentario.deleteOne(filtro);
            res.json({ success: !!r.deletedCount });
        } catch (e) { fallo(res, e, 'borrar comentario'); }
    });

    // ═══════════════ PÁGINAS PÚBLICAS ═══════════════

    const APP_ORIGEN = (() => { try { return new URL(APP_URL).origin; } catch (_) { return ''; } })();
    const API_ORIGEN = (() => { try { return new URL(API_URL_SELF).origin; } catch (_) { return ''; } })();
    // Los formularios del blog solo pueden ir a la API de Lurveta (y el pedido, de ahí, a WhatsApp)
    const CSP = `default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-src 'self' ${APP_ORIGEN} https://www.youtube-nocookie.com https://open.spotify.com; base-uri 'none'; form-action 'self' ${API_ORIGEN} https://wa.me https://api.whatsapp.com`;
    // Firmas cortas (HMAC) para los enlaces con conteo de clics y el sello anti-bots de los formularios
    const firma = txt => crypto.createHmac('sha256', JWT_SECRET).update(txt).digest('hex').slice(0, 16);
    const ctxInteractivo = (blog, base) => ({
        clic: (u, t) => `${base}/_c?t=${t}&u=${encodeURIComponent(u)}&k=${firma(`c|${blog._id}|${t}|${u}`)}`,
        accion: (tipo, i) => null,   // se completa por entrada (necesita su id): ver conAcciones
        sello: () => { const t = Date.now().toString(36); return `${t}.${firma(`s|${blog._id}|${t}`)}`; },
    });
    const conAcciones = (ctx, e, blog) => ({ ...ctx, ...ctxInteractivo(blog, ctx.base), accion: (tipo, i) => `${API_URL_SELF}/blogs/_${tipo}/${e._id}/${i}` });
    const resultadoForm = q => { const m = /^(\d{1,2})-(ok|err|lim|vacio)$/.exec(String(q.f || '')); return m ? { i: +m[1], r: m[2] } : null; };
    function html(res, estado, cuerpo, cacheSeg = 300) {
        if (!cacheSeg) return res.status(estado).set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store' }).send(cuerpo);
        res.status(estado).set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Referrer-Policy': 'strict-origin-when-cross-origin',
            'Cache-Control': estado === 200 ? `public, max-age=60, s-maxage=${cacheSeg}, stale-while-revalidate=600` : 'public, max-age=30' }).send(cuerpo);
    }

    const vistos = new Map();   // ip|entrada → ms (una visita por persona y entrada cada 30 min)
    // Visitantes del día (aprox.: misma IP = misma persona; se reinicia cada día y al reiniciar el servidor)
    const clics = new Map();
    const visitantes = new Map();   // `${dia}|${blog}|${ip}` → 1
    function contarVista(blog, eid, ip, ua = '') {
        const k = `${ip}|${eid}`, ahora = Date.now();
        if ((vistos.get(k) || 0) > ahora - 30 * 60000) return;
        if (vistos.size > 100000) vistos.clear();
        vistos.set(k, ahora);
        const dia = new Date().toISOString().slice(0, 10), kv = `${dia}|${blog._id}|${ip}`;
        const nuevo = !visitantes.has(kv);
        if (nuevo) { if (visitantes.size > 200000) visitantes.clear(); visitantes.set(kv, 1); }
        const inc = { n: 1, [/Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 'mo' : 'pc']: 1, ...(nuevo ? { u: 1 } : {}) };
        Promise.all([
            Entrada.updateOne({ _id: eid, blog: blog._id }, { $inc: { vistas: 1 } }),
            Blog.updateOne({ _id: blog._id }, { $inc: { vistas: 1 } }),
            BlogVista.updateOne({ blog: blog._id, dia }, { $inc: inc }, { upsert: true }),
        ]).catch(() => {});
    }
    // De dónde llega la gente (se mira en la página, cuando la pide al servidor). Navegar dentro del blog no cuenta.
    const fuentes = new Map();
    function contarFuente(blog, req, hostPropio, base) {
        const cat = categoriaFuente(req.get('referer') || '', hostPropio, base);
        if (!cat) return;
        const k = `${req.ip}|${blog._id}`, ahora = Date.now();
        if ((fuentes.get(k) || 0) > ahora - 30 * 60000) return;
        if (fuentes.size > 100000) fuentes.clear();
        fuentes.set(k, ahora);
        BlogVista.updateOne({ blog: blog._id, dia: new Date().toISOString().slice(0, 10) }, { $inc: { [cat]: 1 } }, { upsert: true }).catch(() => {});
    }

    /** Lo que rodea a cualquier página del blog: menú de páginas, autor, lo más leído y etiquetas. */
    const contexto = (blog, base, origen) => conCache(`ctx:${blog._id}`, 60, async () => {
        const [paginas, autor, populares, nube, articulos] = await Promise.all([
            Entrada.find({ ...visibles(blog._id), tipo: 'pagina' }).sort({ createdAt: 1 }).limit(40).select('titulo slug').lean(),
            Usuario.findOne({ usuario: blog.usuario }).select('usuario avatar bio planHasta').lean(),
            Entrada.find({ ...visibles(blog._id), tipo: 'entrada', vistas: { $gt: 0 } }).sort({ vistas: -1 }).limit(5).select('titulo slug').lean(),
            Entrada.aggregate([{ $match: { ...visibles(blog._id), tipo: 'entrada' } }, { $unwind: '$etiquetas' }, { $group: { _id: '$etiquetas', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 20 }]),
            Entrada.find({ ...visibles(blog._id), tipo: 'entrada' }).sort({ publicadaEn: -1 }).limit(8).select('titulo slug portada resumen bloques publicadaEn').lean(),
        ]);
        const hayEntradas = !!(await Entrada.exists({ ...visibles(blog._id), tipo: 'entrada' }));
        return { paginas, articulos, autor: autor && { usuario: autor.usuario, avatar: autor.avatar, bio: autor.bio }, premium: premiumActivo(autor), populares, nube: nube.map(x => x._id), hayEntradas };
    }).then(({ premium, ...c }) => ({ ...c, blog: !premium && Temas.TEMAS[blog.tema]?.premium ? { ...blog, tema: Temas.POR_DEFECTO } : blog, sinMarca: premium, base, origen, appUrl: APP_URL, apiUrl: API_URL_SELF }));

    async function juegosDe(bloques) {
        const ids = [...new Set((bloques || []).filter(b => b.tipo === 'juego' || b.tipo === 'descarga').map(b => b.id))].slice(0, 20);
        if (!ids.length) return {};
        const lista = await Juego.find({ _id: { $in: ids }, status: 'aprobado' }).select('title image usuario').lean();
        return Object.fromEntries(lista.map(j => [String(j._id), j]));
    }

    const comunidad = require('./blog-comunidad').registrar(app, {
        Blog, Entrada, BlogInteraccion, BlogReporte, Usuario, Comentario, mongoose, verificarToken, Limites, CeroTolerancia,
        crearNotif, revisar, revisarConIA, enlaceProhibido, olvidar, fallo, urlPublica, APP_URL, API_URL_SELF, juegosDe, contarVista,
    });

    /** Sirve una ruta de un blog. `ruta` empieza por «/» y ya no lleva el prefijo del blog. */
    async function servir(req, res, blog, base, ruta) {
        // Detrás del proxy de Railway el dominio real llega en X-Forwarded-Host (req.hostname ya lo tiene en cuenta)
        const reenviado = String(req.get('x-forwarded-host') || '').split(',')[0].trim();
        const origen = `${req.protocol}://${reenviado && reenviado.split(':')[0].toLowerCase() === req.hostname ? reenviado : req.get('host')}`;
        if (blog.estado !== 'activo') return html(res, 451, R.aviso('Blog no disponible', blog.estado === 'suspendido' ? 'Este blog fue suspendido por incumplir las normas de Lurveta.' : 'Este blog está en revisión por el equipo de Lurveta.', APP_URL));
        ruta = ruta.replace(/\/+$/, '') || '/';
        let m;

        if ((m = ruta.match(/^\/_v\/([a-f0-9]{24})\.gif$/))) {
            contarVista(blog, m[1], req.ip || '', req.get('user-agent') || '');
            return res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store' }).send(GIF);
        }
        // Publicidad retirada: las páginas en caché que aún piden el marco o el aviso reciben respuestas vacías (no se paga nada)
        if (ruta === '/_anuncio') return res.status(410).set('Cache-Control', 'no-store').end();
        if (ruta === '/_av') return res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store' }).send(GIF);
        // Clic en un botón, red o WhatsApp: se cuenta y se redirige (solo si la firma es nuestra: no es una redirección abierta)
        if (ruta === '/_c') {
            const u = String(req.query.u || ''), t = String(req.query.t || ''), k = String(req.query.k || '');
            const buena = firma(`c|${blog._id}|${t}|${u}`);
            if (!['w', 'r', 'b'].includes(t) || !/^https:\/\//.test(u) || k.length !== buena.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(buena))) return res.status(400).type('text/plain').send('Enlace no válido');
            const kc = `${req.ip}|${u}`, ahora = Date.now();
            if ((clics.get(kc) || 0) < ahora - 10 * 60000) {
                if (clics.size > 100000) clics.clear();
                clics.set(kc, ahora);
                BlogVista.updateOne({ blog: blog._id, dia: new Date().toISOString().slice(0, 10) }, { $inc: { [{ w: 'cw', r: 'cr', b: 'cb' }[t]]: 1 } }, { upsert: true }).catch(() => {});
            }
            return res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' }).redirect(302, u);
        }
        const ctx = await contexto(blog, base, origen);
        if (ruta === '/' || ruta === '/blog' || /^\/(e|p)\//.test(ruta)) { try { contarFuente(blog, req, new URL(origen).hostname, base); } catch (_) {} }
        if ((m = ruta.match(/^\/_previa\/([a-f0-9]{24})$/))) {
            const k = String(req.query.k || ''), buena = Anuncios.firmaPrevia(JWT_SECRET, m[1]);
            const e = k.length === buena.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(buena)) && await Entrada.findOne({ _id: m[1], blog: blog._id }).lean();
            if (!e) return html(res, 404, R.noEncontrada(ctx));
            res.set('X-Robots-Tag', 'noindex');
            return html(res, 200, R.entrada({ ...ctx, juegos: await juegosDe(e.bloques) }, { ...e, publicadaEn: e.publicadaEn || new Date() }, { previa: true }), 0);
        }

        // Inicio = una página de bloques (landing), si el creador la eligió; las entradas pasan a /blog
        const inicioId = blog.ajustes?.inicio;
        if (ruta === '/' && inicioId && !req.query.pagina) {
            const pag = await Entrada.findOne({ ...visibles(blog._id), _id: inicioId, tipo: 'pagina' }).lean();
            if (pag) return html(res, 200, R.entrada({ ...conAcciones(ctx, pag, blog), formRes: resultadoForm(req.query), juegos: await juegosDe(pag.bloques) }, pag, { inicio: true }));
        }
        if (ruta === '/blog' && !inicioId) return res.redirect(301, `${base}/`);
        if (ruta === '/' || ruta === '/blog' || (m = ruta.match(/^\/etiqueta\/([a-z0-9-]{1,40})$/))) {
            const pagina = Math.min(500, Math.max(1, parseInt(req.query.pagina, 10) || 1));
            const filtro = { ...visibles(blog._id), tipo: 'entrada', ...(m ? { etiquetasSlug: m[1] } : {}) };
            const lista = await Entrada.find(filtro).sort({ publicadaEn: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA + 1).select('titulo slug portada resumen bloques etiquetas publicadaEn').lean();
            const hayMas = lista.length > POR_PAGINA;
            const etiqueta = m ? (lista[0]?.etiquetas || []).find(t => V.slug(t) === m[1]) || m[1] : '';
            if (m && !lista.length && pagina === 1) return html(res, 404, R.noEncontrada(ctx));
            return html(res, 200, R.inicio(ctx, { entradas: lista.slice(0, POR_PAGINA), pagina, hayMas, etiqueta, enBlog: ruta === '/blog' }));
        }
        if ((m = ruta.match(/^\/(e|p)\/([a-z0-9-]{1,90})$/))) {
            const e = await Entrada.findOne({ ...visibles(blog._id), tipo: m[1] === 'p' ? 'pagina' : 'entrada', slug: m[2] }).lean();
            if (!e) return html(res, 404, R.noEncontrada(ctx));
            if (m[1] === 'p' && String(e._id) === blog.ajustes?.inicio) return res.redirect(301, `${base}/`);   // la página de inicio vive en «/» (una sola dirección para Google)
            return html(res, 200, R.entrada({ ...conAcciones(ctx, e, blog), formRes: resultadoForm(req.query), juegos: await juegosDe(e.bloques) }, e));
        }
        if (ruta === '/notas') {
            res.set('X-Robots-Tag', 'noindex, follow');
            const pagina = Math.min(500, Math.max(1, parseInt(req.query.pagina, 10) || 1));
            const notas = await Entrada.find({ ...visibles(blog._id), tipo: 'nota', alcance: 'sitio' })
                .sort({ publicadaEn: -1, _id: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA + 1).lean();
            return html(res, 200, R.notas(ctx, notas.slice(0, POR_PAGINA), pagina, notas.length > POR_PAGINA));
        }
        if ((m = ruta.match(/^\/n\/([a-f0-9]{24})$/))) {
            const e = await Entrada.findOne({ ...visibles(blog._id), tipo: 'nota', alcance: 'sitio', slug: m[1] }).lean();
            if (!e) return html(res, 404, R.noEncontrada(ctx));
            res.set('X-Robots-Tag', 'noindex, follow');
            return html(res, 200, R.notas(ctx, [e], 1, false, e.slug));
        }
        if (ruta === '/feed.xml') {
            const lista = await Entrada.find({ ...visibles(blog._id), tipo: 'entrada' }).sort({ publicadaEn: -1 }).limit(30).select('titulo slug resumen bloques publicadaEn').lean();
            return res.set({ 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=900' }).send(R.feed(ctx, lista));
        }
        if (ruta === '/sitemap.xml') {
            const lista = blog.visibilidad === 'publico' ? await Entrada.find({ ...visibles(blog._id), tipo: { $in: ['entrada', 'pagina'] }, noindex: { $ne: true } }).sort({ publicadaEn: -1 }).limit(2000).select('slug tipo publicadaEn updatedAt').lean() : [];
            return res.set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600, s-maxage=3600' }).send(R.sitemap(ctx, lista));
        }
        if (ruta === '/robots.txt' && !base) {
            return res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(blog.visibilidad === 'publico' ? `User-agent: *\nAllow: /\nSitemap: ${origen}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
        }
        return html(res, 404, R.noEncontrada(ctx));
    }

    const blogPorDireccion = d => conCache(`dir:${d}`, 30, () => Blog.findOne({ direccion: d }).lean());
    const blogPorDominio = h => conCache(`dom:${h}`, 60, () => Blog.findOne({ 'dominio.nombre': { $in: [h, h.startsWith('www.') ? h.slice(4) : `www.${h}`] }, 'dominio.verificado': true }).lean());

    // Índice de sitemaps de blogs públicos alojados en el mismo origen de la API.
    // Los dominios propios y subdominios anuncian sus sitemaps en su robots.txt.
    app.get('/blogs-sitemap.xml', async (req, res) => {
        try {
            const origen = new URL(API_URL_SELF).origin;
            const blogs = BLOGS_DOMINIO ? [] : await Blog.find({ estado: 'activo', visibilidad: 'publico' })
                .select('direccion dominio').sort({ direccion: 1 }).limit(50000).lean();
            const direcciones = blogs.filter(b => !b.dominio?.verificado || !b.dominio?.nombre)
                .map(b => b.direccion).filter(d => /^[a-z0-9-]{3,30}$/.test(d));
            const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
                [...new Set(direcciones)].map(d => '<sitemap><loc>' + origen + '/b/' + d + '/sitemap.xml</loc></sitemap>').join('') + '</sitemapindex>';
            res.type('application/xml').set('Cache-Control', 'public, max-age=600').send(xml);
        } catch (e) { logger.error(`[blogs] sitemap: ${e.message}`); res.status(500).type('text/plain').send('Error al generar sitemap'); }
    });
    app.get('/robots.txt', (req, res, next) => {
        if (String(req.hostname).toLowerCase() !== HOST_API) return next();
        res.type('text/plain').set('Cache-Control', 'public, max-age=600')
            .send('User-agent: *\nAllow: /\nSitemap: ' + API_URL_SELF + '/blogs-sitemap.xml\n');
    });

    // Dirección gratis: /b/<direccion>/…
    app.get(/^\/b\/([a-z0-9-]{3,30})(\/.*)?$/i, async (req, res) => {
        try {
            const dir = req.params[0].toLowerCase(), resto = req.params[1];
            if (resto === undefined) return res.redirect(301, `/b/${dir}/`);   // con la barra final funcionan los enlaces relativos
            const blog = await blogPorDireccion(dir);
            if (!blog) return html(res, 404, R.aviso('Este blog no existe', 'Puede que la dirección esté mal escrita o que el blog se haya borrado.', APP_URL));
            await servir(req, res, blog, `/b/${blog.direccion}`, resto);
        } catch (e) { logger.error(`[blogs] servir: ${e.message}`); res.status(500).type('text/plain').send('Error al cargar el blog'); }
    });

    /**
     * Dominio propio (o <direccion>.BLOGS_DOMINIO): se decide por el encabezado Host.
     * Va al principio de la cadena de Express (ver index.js) porque en esos dominios
     * TODAS las rutas son del blog, incluida «/».
     */
    const hostPropio = h => !h || h === HOST_API || h === 'localhost' || /^[\d.:]+$/.test(h) || h.endsWith('.railway.app') || h.endsWith('.railway.internal') || h === BLOGS_DOMINIO;
    async function porHost(req, res, next) {
        const h = String(req.hostname || '').toLowerCase();
        if (hostPropio(h) || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
        try {
            const blog = BLOGS_DOMINIO && h.endsWith(`.${BLOGS_DOMINIO}`) ? await blogPorDireccion(h.slice(0, -BLOGS_DOMINIO.length - 1)) : await blogPorDominio(h);
            if (!blog) return BLOGS_DOMINIO && h.endsWith(`.${BLOGS_DOMINIO}`) ? html(res, 404, R.aviso('Este blog no existe', 'Puede que la dirección esté mal escrita o que el blog se haya borrado.', APP_URL)) : next();
            await servir(req, res, blog, '', req.path);
        } catch (e) { logger.error(`[blogs] host ${h}: ${e.message}`); next(); }
    }

    return { porHost, Blog, Entrada };
}

module.exports = { registrar, enlaceProhibido, categoriaFuente };
