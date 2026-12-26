/**
 * Lurveta Live — transmisiones en vivo, chat en tiempo real, monedas y regalos.
 *
 * El video NUNCA pasa por este servidor: en modo 'p2p' viaja navegador→navegador
 * (aquí solo se reenvía la señalización WebRTC) y en modo 'mediamtx' lo sirve un
 * servidor de medios aparte. Aquí vive todo lo demás: quién emite, chat,
 * espectadores, monedas, regalos, comisión y retención del dinero.
 *
 * Estado en memoria (salas, espectadores, chat reciente): requiere UNA réplica.
 * Para varias réplicas hace falta el adaptador de Redis de Socket.IO.
 */
'use strict';

const Derechos = require('../modulos/derechos');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const L = require('../modulos/live');
const Moderacion = require('../modulos/moderacion');
const Limites = require('../modulos/limites');
const UC = require('../modulos/upcoins');
const Antifraude = require('../modulos/antifraude');
const PayPal = require('../modulos/paypal');
const Extras = require('../modulos/extras');

// ── Modelos ──────────────────────────────────────────────────────────────────
const LiveSchema = new mongoose.Schema({
    creador:   { type: String, required: true, index: true },
    titulo:    { type: String, default: '', maxlength: 100 },
    categoria: { type: String, default: '', maxlength: 40 },
    modo:      { type: String, enum: ['p2p', 'mediamtx'], default: 'p2p' },
    estado:    { type: String, enum: ['en_vivo', 'finalizado'], default: 'en_vivo', index: true },
    inicio:    { type: Date, default: Date.now, index: true },
    fin:       { type: Date, default: null },
    latido:    { type: Date, default: Date.now },
    pico:      { type: Number, default: 0 },
    likes:     { type: Number, default: 0 },
    regalos:   { type: Number, default: 0 },
    monedas:   { type: Number, default: 0 },
    motivoFin: { type: String, default: '' },
    promoUC:   { type: Number, default: 0 },   // Lurs que el creador invirtió en promover ESTE live
    repeticion:{ type: String, default: '' },  // id de la publicación de video con la repetición
}, { collection: 'lives', timestamps: false });
// Un solo live activo por creador (dos pestañas no crean dos directos)
LiveSchema.index({ creador: 1 }, { unique: true, partialFilterExpression: { estado: 'en_vivo' }, name: 'un_live_activo' });
// Lista de directos (estado + más recientes): sin este índice Mongo recorría todo el historial
LiveSchema.index({ estado: 1, inicio: -1 });
LiveSchema.index({ creador: 1, inicio: -1 });

const TxSchema = new mongoose.Schema({
    tipo:         { type: String, enum: ['compra', 'regalo', 'acceso', 'plan', 'mision', 'curso', 'business'], required: true },   // acceso = saltar la página puente · plan = Premium · curso = Lurveta Academy · business = plan Business (planId = producto)
    usuario:      { type: String, required: true, index: true },   // quien paga
    destinatario: { type: String, default: '', index: true },      // creador (regalos)
    monedas:      { type: Number, required: true },
    usd:          { type: Number, default: 0 },                    // valor bruto
    creadorUsd:   { type: Number, default: 0 },                    // parte total del creador (contabilidad)
    retirableUsd: { type: Number },                                 // H23: parte retirable si difiere de creadorUsd (sin campo = creadorUsd)
    creadorEstado: { type: String, enum: ['pendiente', 'retenida', 'liberada', 'revertida'] },
    creadorPendiente: { type: Boolean },
    creadorIncidencia: { type: mongoose.Schema.Types.Mixed },
    antifraude:   { type: mongoose.Schema.Types.Mixed },             // F3 (modulos/antifraude.js): { maduraEn, motivos, revision, revisadoPor }
    creadorUc:    { type: Number },                                 // H23: parte abonada como Lurs NO retirables
    pagoUc:       { compradas: Number, ganadas: Number, promo: Number },   // procedencia del pago con Lurs (promo: parte de compradas sin dinero detrás)
    plataformaUsd:{ type: Number, default: 0 },
    regaloId:     { type: String, default: '' },
    cantidad:     { type: Number, default: 1 },
    liveId:       { type: String, default: '', index: true },
    juegoId:      { type: String, default: '' },                   // acceso directo
    planDias:     { type: Number },
    planAcademy:  { type: Boolean },
    planAvanzado: { type: Boolean },
    reversionPendiente: { type: Boolean, default: false },
    incidencia:   { type: String },                                 // pago aprobado que no se pudo entregar (requiere reembolso): LiveTx.find({ incidencia: { $exists: true } })
    motivoReversion: { type: String, default: '' },
    correccionClase: { type: Boolean },                            // devolución del estilo ya devuelta a su clase (regalo/ganados): una sola vez
    sancionarReversion: { type: Boolean, default: false },
    planId:       { type: String, default: '' },                   // Premium (pase7…), ia:… o impulso:…
    bonoMonedas:  { type: Number, default: 0 },                    // monedas de regalo incluidas (pases y bono del pase)
    metodo:       { type: String, default: '' },                   // tarjeta_mp | paypal | monedas | saldo | pase
    ref:          { type: String, required: true, unique: true },  // idempotencia (orden PayPal / clave del regalo)
    captureId:    { type: String, default: '', index: true },
    dobleDe:      { type: String },                                 // ref del otro pago del mismo plan en el mismo intento: el panel lo avisa para decidir si se devuelve
    acreditada:   { type: Boolean },                                // false = registrada pero aún sin entregar (modulos/upcoins.entregarUnaVez)
    estado:       { type: String, enum: ['completada', 'retenida', 'liberada', 'revertida'], default: 'completada' },
    liberarEn:    { type: Date, default: null },
    fecha:        { type: Date, default: Date.now, index: true },
}, { collection: 'live_transacciones', timestamps: false });
TxSchema.index({ estado: 1, liberarEn: 1 });
TxSchema.index({ dobleDe: 1 }, { sparse: true });
TxSchema.index({ creadorPendiente: 1, _id: 1 }, { partialFilterExpression: { creadorPendiente: true } });

const Live = mongoose.models.Live || mongoose.model('Live', LiveSchema);
// F3 antifraude: un solo punto para todos los abonos a creadores (regalos, Super Chat, apoyos, accesos).
// Lo pagado con Lurs comprados madura 120 días; los casos sospechosos esperan a un admin (liberarEn: null).
TxSchema.pre('save', async function () {
    if (!this.isNew || !['regalo', 'acceso'].includes(this.tipo)) return;
    const r = await Antifraude.evaluarAbono(this.toObject(), { Usuario: mongoose.model('Usuario'), LiveTx: this.constructor });
    if (!r) return;
    this.estado = 'retenida'; this.liberarEn = r.liberarEn; this.antifraude = r.antifraude;
});
const LiveTx = mongoose.models.LiveTx || mongoose.model('LiveTx', TxSchema);

const LIVES_RETIRADOS = 'Los directos ya no están disponibles en Lurveta.';
const livesActivos = () => process.env.LIVES_ACTIVOS === '1';

function registrar(app, server, deps) {
    const { verificarToken, verificarAdmin, Usuario, Notificacion, logger, config, validarSesion, usuarioOpcional, estaSuspendido, getPayPalAccessToken } = deps;
    const paypal = deps.paypal || PayPal.crear(config, getPayPalAccessToken);
    const pp = paypal.req;
    const ppActivo = paypal.activo;
    // Verificar credenciales con PayPal al arrancar (y reintentar si falla la red)
    const revisarPayPal = () => paypal.verificar().then(e => {
        if (e.ok) logger.info(`[pagos] PayPal verificado (modo ${config.PAYPAL_MODE}) ✓`);
        else if (e.motivo === 'sin_configurar') logger.info('[pagos] PayPal sin configurar: compras desactivadas');
        else logger.error(`[pagos] PAGOS DESACTIVADOS — ${e.detalle}`);
        return e;
    }).catch(() => {});
    revisarPayPal();
    setInterval(() => { if (paypal.configurado() && paypal.estado().ok !== true) revisarPayPal(); }, 10 * 60000).unref();
    const mtxSecreto = process.env.MEDIAMTX_AUTH_SECRET || '';
    const mtxApi = (process.env.MEDIAMTX_API_URL || '').replace(/\/+$/, '');

    // ── Estado en memoria por sala ──────────────────────────────────────────
    // liveId → { live, host: socketId|null, viewers: Map<socketId, usuario|null>,
    //            chat: [], silenciados: Set, likes, pico, finTimer, lastCount }
    const salas = new Map();
    const sala = id => salas.get(String(id));
    const rid = id => `live:${id}`;

    const io = new Server(server, {
        cors: { origin: config.ALLOWED_ORIGINS, credentials: true },
        // cors solo cubre HTTP: el WebSocket se valida aquí (sin Origin = app nativa / servidor)
        allowRequest: (req, cb) => { const o = req.headers.origin; cb(null, !o || config.ALLOWED_ORIGINS.includes(o)); },
        pingInterval: 20000, pingTimeout: 25000,
        maxHttpBufferSize: 64 * 1024,     // SDP/ICE caben de sobra; nada de archivos
    });

    // Token del handshake: Bearer en auth.token (apps y web sin cookie) o, en la web con sesión HttpOnly
    // (Shield H01), la cookie del handshake si coincide con la sesión que dice tener el cliente (auth.sesion).
    const tokenSocket = socket => {
        const a = socket.handshake.auth || {};
        if (typeof a.token === 'string' && a.token) return a.token;
        if (typeof a.sesion !== 'string' || !/^[a-f0-9]{32}$/.test(a.sesion)) return undefined;
        const t = require('../modulos/cookiesSesion').leerSocket(socket.request, require('../modulos/cookiesSesion').origenesWeb(config.ALLOWED_ORIGINS));
        return t && require('jsonwebtoken').decode(t)?.jti === a.sesion ? t : undefined;
    };
    io.use(async (socket, next) => {
        socket.data.token = tokenSocket(socket);
        const { datos } = await validarSesion(socket.data.token);
        socket.data.usuario = datos?.usuario || null;
        next();
    });

    const limChat = L.limitador(4, 1);       // 4 mensajes de golpe, luego 1/s
    const limLike = L.limitador(10, 5);
    const limSenal = L.limitador(400, 100);  // ICE llega en ráfagas
    const limRegalo = L.limitador(6, 2);

    const perfilCache = new Map();           // usuario → { avatar, verificado, ts }
    async function perfil(u) {
        const c = perfilCache.get(u);
        if (c && Date.now() - c.ts < 5 * 60000) return c;
        const d = await Usuario.findOne({ usuario: u }).select('avatar verificadoNivel planHasta estilo').lean().catch(() => null);
        const p = { avatar: d?.avatar || '', verificado: d?.verificadoNivel || 0, pase: Derechos.premium(d),
            color: d?.estilo?.color || '', marco: d?.estilo?.marco || '', ts: Date.now() };   // estilo comprado con Lurs
        if (perfilCache.size > 5000) perfilCache.clear();
        perfilCache.set(u, p);
        return p;
    }

    function conteo(s) { return s.viewers.size; }
    function emitirConteo(id) {
        const s = sala(id); if (!s) return;
        const n = conteo(s);
        if (n > s.pico) s.pico = n;
        if (n === s.lastCount) return;
        s.lastCount = n;
        io.to(rid(id)).emit('espectadores', { n });
    }
    // Agrupa los cambios de espectadores y likes (cientos de entradas no = cientos de eventos)
    setInterval(() => {
        for (const [id, s] of salas) {
            emitirConteo(id);
            if (s.likesSucios) { s.likesSucios = false; io.to(rid(id)).emit('likes', { total: s.likes }); }
        }
    }, 2000).unref();

    async function cargarSala(id) {
        let s = sala(id);
        if (s) return s;
        if (!mongoose.isValidObjectId(id)) return null;
        const live = await Live.findById(id).lean();
        if (!live || live.estado !== 'en_vivo') return null;
        s = sala(id);   // otra petición pudo crearla mientras se leía
        if (s) return s;
        s = { live, host: null, viewers: new Map(), chat: [], silenciados: new Set(), likes: live.likes || 0, pico: live.pico || 0, finTimer: null, lastCount: -1, likesSucios: false };
        salas.set(String(id), s);
        return s;
    }

    async function finalizar(id, motivo = 'El creador terminó la transmisión') {
        id = String(id);
        const s = sala(id);
        const set = { estado: 'finalizado', fin: new Date(), motivoFin: motivo.slice(0, 120) };
        if (s) { set.likes = s.likes; set.pico = s.pico; }
        const r = await Live.updateOne({ _id: id, estado: 'en_vivo' }, { $set: set }).catch(e => { logger.warn(`[live] finalizar: ${e.message}`); return null; });
        if (s) { clearTimeout(s.finTimer); salas.delete(id); }
        io.to(rid(id)).emit('fin', { motivo });
        io.in(rid(id)).socketsLeave(rid(id));
        if (r?.modifiedCount) logger.info(`[live] Finalizado ${id}: ${motivo}`);
        return !!r?.modifiedCount;
    }

    const publico = (l, s) => ({
        _id: l._id, creador: l.creador, titulo: l.titulo, categoria: l.categoria, modo: l.modo,
        estado: l.estado, inicio: l.inicio, likes: s ? s.likes : l.likes, regalos: l.regalos,
        espectadores: s ? conteo(s) : 0, enLinea: s ? !!s.host || l.modo === 'mediamtx' : l.modo === 'mediamtx',
    });

    async function topDonantes(liveId, limite = 5) {
        return LiveTx.aggregate([
            { $match: { tipo: 'regalo', liveId: String(liveId), estado: { $ne: 'revertida' } } },
            { $group: { _id: '$usuario', monedas: { $sum: '$monedas' } } },
            { $sort: { monedas: -1 } }, { $limit: limite },
            { $project: { _id: 0, usuario: '$_id', monedas: 1 } },
        ]);
    }

    async function avisarSeguidores(creador, live) {
        try {
            // Un aviso por sesión: reconectar o reiniciar en 30 min no vuelve a notificar
            const previo = await Live.countDocuments({ creador, _id: { $ne: live._id }, inicio: { $gte: new Date(Date.now() - 30 * 60000) } });
            if (previo) return;
            const u = await Usuario.findOne({ usuario: creador }).select('listaSeguidores').lean();
            const seg = [...new Set((u?.listaSeguidores || []).map(x => String(x).toLowerCase()))].filter(x => x && x !== creador).slice(0, 5000);
            if (!seg.length) return;
            const mensaje = (live.titulo || 'Está transmitiendo ahora').slice(0, 140);
            await Notificacion.insertMany(seg.map(d => ({ destinatario: d, tipo: 'sistema', emisor: creador, itemId: String(live._id), itemTitle: 'En vivo', mensaje, leida: false, fecha: new Date() })), { ordered: false });
        } catch (e) { logger.warn(`[live] avisarSeguidores: ${e.message}`); }
    }

    async function crearLive(creador, { titulo, categoria, modo }) {
        const existente = await Live.findOne({ creador, estado: 'en_vivo' }).lean();
        if (existente) {
            const set = { latido: new Date() };
            if (titulo) set.titulo = titulo;
            if (categoria) set.categoria = categoria;
            if (modo && modo !== existente.modo) set.modo = modo;
            await Live.updateOne({ _id: existente._id }, { $set: set });
            const s = sala(existente._id); if (s) Object.assign(s.live, set);
            return { live: { ...existente, ...set }, nuevo: false };
        }
        try {
            const live = await Live.create({ creador, titulo: titulo || `En vivo con @${creador}`, categoria: categoria || '', modo: modo || 'p2p' });
            avisarSeguidores(creador, live);
            return { live: live.toObject(), nuevo: true };
        } catch (e) {
            if (e.code === 11000) return crearLive(creador, { titulo, categoria, modo });   // carrera: ya lo creó otra petición
            throw e;
        }
    }

    // ── Socket.IO ───────────────────────────────────────────────────────────
    io.on('connection', socket => {
        const yo = () => socket.data.usuario;
        socket.data.lives = new Set();
        if (yo()) {
            const token = socket.data.token;
            let comprobacion;
            const comprobar = () => {
                comprobacion ??= validarSesion(token).finally(() => { comprobacion = undefined; });
                return comprobacion;
            };
            socket.use(async (_packet, continuar) => {
                if ((await comprobar()).datos) continuar();
                else socket.disconnect();
            });
            // Revoca también las conexiones que solo reciben eventos.
            const revisar = setInterval(async () => {
                if (!(await comprobar()).datos) socket.disconnect();
            }, 30000).unref();
            socket.once('disconnect', () => clearInterval(revisar));
        }


        socket.on('unirse', async (p = {}, ack) => {
            const responder = typeof ack === 'function' ? ack : () => {};
            if (!livesActivos()) return responder({ ok: false, error: LIVES_RETIRADOS });
            try {
                const id = String(p.liveId || '');
                const s = await cargarSala(id);
                if (!s) return responder({ ok: false, error: 'Este live ya terminó' });
                const comoHost = p.rol === 'host';
                if (comoHost && yo() !== s.live.creador) return responder({ ok: false, error: 'No eres el creador de este live' });
                socket.join(rid(id));
                socket.data.lives.add(id);
                if (comoHost) {
                    if (s.host && s.host !== socket.id) io.to(s.host).emit('reemplazado');   // abrió el estudio en otra pestaña
                    s.host = socket.id;
                    clearTimeout(s.finTimer); s.finTimer = null;
                    Live.updateOne({ _id: id }, { $set: { latido: new Date() } }).catch(() => {});
                    socket.to(rid(id)).emit('host:conectado');
                    // Reanudar: pedir oferta para cada espectador ya presente
                    if (s.live.modo === 'p2p') [...s.viewers.keys()].slice(0, L.P2P_MAX).forEach(v => socket.emit('p2p:nuevo', { peer: v }));
                } else {
                    s.viewers.set(socket.id, yo());
                    if (s.live.modo === 'p2p' && s.host) {
                        if (s.viewers.size <= L.P2P_MAX) io.to(s.host).emit('p2p:nuevo', { peer: socket.id });
                        else socket.emit('p2p:lleno', { max: L.P2P_MAX });
                    }
                }
                responder({ ok: true, yo: yo(), host: !!s.host, espectadores: conteo(s), likes: s.likes, chat: s.chat.slice(-40), top: await topDonantes(id), live: publico(s.live, s) });
            } catch (e) {
                logger.warn(`[live] unirse: ${e.message}`);
                responder({ ok: false, error: 'No se pudo entrar al live' });
            }
        });

        socket.on('salir', p => salirDe(String(p?.liveId || '')));

        socket.on('chat', async (p = {}, ack) => {
            const responder = typeof ack === 'function' ? ack : () => {};
            const id = String(p.liveId || ''), s = sala(id), u = yo();
            if (!s || !socket.data.lives.has(id)) return responder({ ok: false, error: 'No estás en este live' });
            if (!u) return responder({ ok: false, error: 'Inicia sesión para chatear' });
            if (s.silenciados.has(u)) return responder({ ok: false, error: 'El creador te silenció en este live' });
            if (!limChat(`${u}`)) return responder({ ok: false, error: 'Vas muy rápido, espera un momento' });
            const t = L.limpiarChat(p.texto);
            if (!t) return responder({ ok: false });
            const mod = Moderacion.reglas(t, 'chat');
            if (mod.bloquear) {
                Moderacion.registrar({ tipo: 'chat', usuario: u, categoria: mod.categoria, motivo: mod.motivo, fuente: 'reglas', texto: t, ref: id, accion: 'bloqueado-antes' });
                return responder({ ok: false, error: `Tu mensaje no se envió porque ${Moderacion.MENSAJE[mod.categoria] || 'incumple las normas'}` });
            }
            const pf = await perfil(u);
            const m = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, u, t, ts: Date.now(), av: pf.avatar, v: pf.verificado, pase: pf.pase || undefined, host: u === s.live.creador, c: pf.color || undefined, mk: pf.marco || undefined };
            s.chat.push(m); if (s.chat.length > 80) s.chat.splice(0, s.chat.length - 80);
            io.to(rid(id)).emit('chat', m);
            responder({ ok: true });
            // Lo dudoso lo revisa Nexa: si debe quitarse, desaparece del chat de todos
            if (mod.dudoso && t.length >= 6) Moderacion.ia(t, 'chat').then(v => {
                if (!Moderacion.debeQuitar(v)) return;
                const sl = sala(id); if (sl) sl.chat = sl.chat.filter(x => x.id !== m.id);
                io.to(rid(id)).emit('chat:borrado', { id: m.id });
                Moderacion.registrar({ tipo: 'chat', usuario: u, categoria: v.categoria, motivo: v.motivo, fuente: 'NEXUS', texto: t, ref: id, accion: 'borrado' });
            }).catch(() => {});
        });

        socket.on('like', p => {
            const id = String(p?.liveId || ''), s = sala(id);
            if (!s || !socket.data.lives.has(id) || !limLike(socket.id)) return;
            s.likes++; s.likesSucios = true;
        });

        // Señalización WebRTC: solo entre el host y un espectador de SU sala
        socket.on('p2p:senal', (p = {}) => {
            if (!limSenal(socket.id)) return;
            const id = String(p.liveId || ''), s = sala(id), para = String(p.para || '');
            if (!s || !socket.data.lives.has(id)) return;
            const desdeHost = socket.id === s.host;
            const valido = desdeHost ? s.viewers.has(para) : (para === s.host && s.viewers.has(socket.id));
            if (!valido || !p.data || typeof p.data !== 'object') return;
            io.to(para).emit('p2p:senal', { de: socket.id, data: p.data });
        });
        socket.on('p2p:solicitar', p => {   // el espectador pide una conexión nueva (falló o se cortó)
            const id = String(p?.liveId || ''), s = sala(id);
            if (!s || !s.host || !s.viewers.has(socket.id) || s.live.modo !== 'p2p') return;
            const pos = [...s.viewers.keys()].indexOf(socket.id);
            if (pos >= L.P2P_MAX) return socket.emit('p2p:lleno', { max: L.P2P_MAX });
            io.to(s.host).emit('p2p:nuevo', { peer: socket.id });
        });

        // Moderación del creador
        socket.on('mod', (p = {}) => {
            const id = String(p.liveId || ''), s = sala(id);
            if (!s || socket.id !== s.host) return;
            if (p.accion === 'silenciar' && p.usuario) {
                const u = String(p.usuario).toLowerCase().slice(0, 20);
                if (u === s.live.creador) return;
                s.silenciados.add(u);
                s.chat = s.chat.filter(m => m.u !== u);
                io.to(rid(id)).emit('chat:silenciado', { u });
            } else if (p.accion === 'borrar' && p.id) {
                s.chat = s.chat.filter(m => m.id !== p.id);
                io.to(rid(id)).emit('chat:borrado', { id: String(p.id) });
            }
        });

        socket.on('latido', p => {
            const id = String(p?.liveId || ''), s = sala(id);
            if (!s || socket.id !== s.host) return;
            const ahora = Date.now();
            if (ahora - (s.ultimoLatido || 0) < 20000) return;
            s.ultimoLatido = ahora;
            Live.updateOne({ _id: id, estado: 'en_vivo' }, { $set: { latido: new Date(), likes: s.likes, pico: s.pico } }).catch(() => {});
        });

        function salirDe(id) {
            const s = sala(id);
            socket.leave(rid(id));
            socket.data.lives.delete(id);
            if (!s) return;
            if (s.viewers.delete(socket.id) && s.host) {
                io.to(s.host).emit('p2p:salio', { peer: socket.id });
                // Se liberó un cupo directo: quien esperaba en "lleno" lo vuelve a pedir
                if (s.live.modo === 'p2p' && s.viewers.size >= L.P2P_MAX) io.to(rid(id)).emit('p2p:hueco');
            }
            if (s.host === socket.id) {
                s.host = null;
                io.to(rid(id)).emit('host:desconectado');
                // Corte de red o recarga: margen para volver antes de cerrar el live
                if (s.live.modo === 'p2p') {
                    clearTimeout(s.finTimer);
                    s.finTimer = setTimeout(() => { if (!s.host) finalizar(id, 'Se perdió la conexión con el creador'); }, 90000);
                }
            }
        }
        socket.on('disconnect', () => { for (const id of [...socket.data.lives]) salirDe(id); });
    });

    // ── HTTP: lives ─────────────────────────────────────────────────────────
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });
    // Los directos se retiraron de Lurveta (dic. 2026): sus rutas responden 410 y no se borra nada guardado.
    // Siguen /live/config y /live/diag (los usa el pago con PayPal) y las rutas de /admin/live para cerrar lo que quede abierto.
    app.use((req, res, next) => {
        if (livesActivos() || !/^\/live\//.test(req.path) || /^\/live\/(config|diag)$/.test(req.path)) return next();
        res.status(410).json({ success: false, error: LIVES_RETIRADOS, code: 'LIVES_RETIRADOS' });
    });

    app.get('/live/config', (req, res) => ok(res, {
        proveedor: L.proveedor(), ice: L.iceServers(),
        regalos: L.REGALOS, paquetes: L.PAQUETES,
        comision: L.COMISION, retencionDias: L.RETENCION_DIAS, monedaUsd: L.MONEDA_USD,
        paypal: ppActivo() ? { clientId: config.PAYPAL_CLIENT_ID, modo: config.PAYPAL_MODE } : null,
        pagos: ppActivo() ? 'ok' : (paypal.estado().motivo || 'sin_configurar'),
    }));

    // Diagnóstico desde el navegador (cámara que no abre, procesador de pagos que no
    // carga…): deja el error real en el log para poder corregirlo. Limitado por IP.
    const limDiag = L.limitador(5, 0.05);
    app.post('/live/diag', (req, res) => {
        const ip = req.ip;
        if (!limDiag(ip)) return res.status(429).json({ success: false });
        const b = req.body || {};
        const t = (v, n) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').slice(0, n);
        logger.warn(`[diag] ${t(b.tipo, 30)} · ${t(b.nombre, 60)}: ${t(b.mensaje, 240)} · ${t(b.contexto, 160)} · UA: ${t(req.headers['user-agent'], 160)}`);
        res.json({ success: true });
    });

    app.get('/live/activos', async (req, res) => {
        try {
            const lives = await Live.find({ estado: 'en_vivo' }).sort({ inicio: -1 }).limit(100).lean();
            const perfiles = new Map((await Usuario.find({ usuario: { $in: lives.map(l => l.creador) } }).select('usuario avatar verificadoNivel descargasTotales listaSeguidores').lean()).map(u => [u.usuario, u]));
            // Posición: lo orgánico pesa más (espectadores, seguidores, descargas, likes) y los
            // Lurs de promoción son un plus que crece cada vez menos (no se compra el primer puesto)
            const yo = usuarioOpcional(req);
            const lista = lives.map(l => {
                const p = perfiles.get(l.creador) || {}, x = publico(l, sala(l._id));
                const seg = (p.listaSeguidores || []).length;
                const organico = x.espectadores * 3 + Math.log10(1 + seg) * 10 + Math.log10(1 + (p.descargasTotales || 0)) * 4 + Math.min(40, (x.likes || 0) * 0.2);
                const plus = L.puntosPromo(l.promoUC || 0);
                return { ...x, avatar: p.avatar || '', verificado: p.verificadoNivel || 0, seguidores: seg, promocionado: (l.promoUC || 0) > 0, sigo: !!yo && (p.listaSeguidores || []).includes(yo), puntaje: Math.round((organico + plus) * 10) / 10 };
            }).sort((a, b) => b.puntaje - a.puntaje || b.espectadores - a.espectadores);
            ok(res, { lives: lista });
        } catch (e) { logger.error(`[live] activos: ${e.message}`); err(res, 500, 'Error al cargar los lives'); }
    });

    app.get('/live/canal/:usuario', async (req, res) => {
        try {
            const u = String(req.params.usuario || '').toLowerCase().slice(0, 20);
            const [creador, live] = await Promise.all([
                Usuario.findOne({ usuario: u }).select('usuario avatar banner bio verificadoNivel listaSeguidores').lean(),
                Live.findOne({ creador: u, estado: 'en_vivo' }).lean(),
            ]);
            if (!creador) return err(res, 404, 'Ese creador no existe');
            // (en paralelo: cada consulta a Mongo es un viaje de ida y vuelta)
            const [ultimo, reps, top] = await Promise.all([
                live ? null : Live.findOne({ creador: u }).sort({ inicio: -1 }).select('titulo inicio fin pico repeticion').lean(),
                // Repeticiones recientes del canal (publicaciones de video ligadas a sus lives)
                Live.find({ creador: u, repeticion: { $ne: '' } }).sort({ inicio: -1 }).limit(6).select('titulo inicio repeticion').lean(),
                live ? topDonantes(live._id) : [],
            ]);
            ok(res, {
                creador: { usuario: creador.usuario, avatar: creador.avatar || '', banner: creador.banner || '', bio: creador.bio || '', verificado: creador.verificadoNivel || 0, seguidores: (creador.listaSeguidores || []).length },
                live: live ? publico(live, sala(live._id)) : null,
                top,
                ultimo, repeticiones: reps.map(r => ({ titulo: r.titulo, inicio: r.inicio, item: r.repeticion })),
            });
        } catch (e) { logger.error(`[live] canal: ${e.message}`); err(res, 500, 'Error al cargar el canal'); }
    });

    // Fotograma del live (lo manda el estudio del navegador cada ~90 s): Nexa visión busca
    // contenido sexual; si lo hay con confianza alta, el live se cierra solo.
    app.post('/live/muestra', verificarToken, async (req, res) => {
        try {
            const img = String(req.body?.img || '');
            if (img.length > 400000 || !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(img)) return err(res, 400, 'Imagen no válida');
            const l = await Live.findOne({ creador: req.usuario, estado: 'en_vivo' }).select('_id titulo').lean();
            if (!l) return ok(res, { revisado: false });
            if (!(await Limites.permitir(`muestra:${l._id}`, [[60000, 1]]))) return ok(res, { revisado: false });
            const v = await Moderacion.imagen(img);
            if (v?.sexual && v.confianza >= 0.8) {
                await finalizar(l._id, 'El live se cerró por contenido sexual (moderación automática)');
                Moderacion.registrar({ tipo: 'live', usuario: req.usuario, categoria: 'sexual', motivo: v.motivo, fuente: 'Nexus visión', texto: l.titulo, ref: l._id, accion: 'live cerrado' });
                Notificacion.create({ destinatario: req.usuario, tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Revisión', mensaje: '🚫 Cerramos tu live porque se detectó contenido sexual. Repetirlo puede suspender tu cuenta.', leida: false, fecha: new Date() }).catch(() => {});
                logger.warn(`[moderacion] live ${l._id} de @${req.usuario} cerrado: ${v.motivo}`);
                return ok(res, { revisado: true, cerrado: true });
            }
            // v === null: el fotograma NO se analizó (IA no disponible). Se dice tal cual; el siguiente fotograma lo reintenta.
            if (!v) logger.warn(`[moderacion] live ${l._id}: fotograma sin analizar (visión no disponible)`);
            ok(res, { revisado: !!v });
        } catch (e) { logger.warn(`[live] muestra: ${e.message}`); ok(res, { revisado: false }); }
    });

    // La repetición del live ya publicada como video: se liga al live para mostrarla en el canal
    app.post('/live/repeticion', verificarToken, async (req, res) => {
        try {
            const { liveId, itemId } = req.body || {};
            if (!mongoose.isValidObjectId(liveId) || !mongoose.isValidObjectId(itemId)) return err(res, 400, 'Datos no válidos');
            const Juego = mongoose.models.Juego;
            const [l, j] = await Promise.all([Live.findById(liveId).select('creador').lean(), Juego?.findById(itemId).select('usuario category').lean()]);
            if (!l || l.creador !== req.usuario || !j || j.usuario !== req.usuario) return err(res, 403, 'No es tu live');
            await Live.updateOne({ _id: liveId }, { $set: { repeticion: String(itemId) } });
            ok(res, {});
        } catch (e) { logger.error(`[live] repeticion: ${e.message}`); err(res, 500, 'No se pudo guardar'); }
    });

    app.post('/live/iniciar', verificarToken, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: req.usuario }).select('usuario listaNegraAdmin suspendido').lean();
            if (!u) return err(res, 404, 'Usuario no encontrado');
            if (u.listaNegraAdmin || u.suspendido) return err(res, 403, 'Tu cuenta no puede transmitir en este momento');
            const titulo = L.limpiarChat(req.body?.titulo, 100) || '';
            const categoria = L.limpiarChat(req.body?.categoria, 40) || '';
            const modT = Moderacion.reglas(titulo, 'live');
            if (modT.bloquear) { Moderacion.registrar({ tipo: 'live', usuario: req.usuario, categoria: modT.categoria, motivo: modT.motivo, fuente: 'reglas', texto: titulo, accion: 'bloqueado-antes' }); return err(res, 400, `Ese título no se permite: ${Moderacion.MENSAJE[modT.categoria]}`); }
            const prov = L.proveedor();
            const modo = req.body?.modo === 'mediamtx' && prov.tipo === 'mediamtx' ? 'mediamtx' : 'p2p';
            const { live, nuevo } = await crearLive(req.usuario, { titulo, categoria, modo });
            logger.info(`[live] @${req.usuario} ${nuevo ? 'inició' : 'reanudó'} live ${live._id} (${modo})`);
            ok(res, { live: publico(live, sala(live._id)), nuevo });
        } catch (e) { logger.error(`[live] iniciar: ${e.message}`); err(res, 500, 'No se pudo iniciar el live'); }
    });

    app.post('/live/finalizar', verificarToken, async (req, res) => {
        try {
            const live = await Live.findOne({ creador: req.usuario, estado: 'en_vivo' }).select('_id').lean();
            if (!live) return ok(res, { finalizado: false });
            await finalizar(live._id);
            const resumen = await Live.findById(live._id).select('titulo inicio fin pico likes regalos monedas').lean();
            ok(res, { finalizado: true, resumen });
        } catch (e) { logger.error(`[live] finalizar: ${e.message}`); err(res, 500, 'No se pudo finalizar'); }
    });

    app.put('/live/titulo', verificarToken, async (req, res) => {
        const titulo = L.limpiarChat(req.body?.titulo, 100);
        if (!titulo) return err(res, 400, 'Escribe un título');
        const modT = Moderacion.reglas(titulo, 'live');
        if (modT.bloquear) return err(res, 400, `Ese título no se permite: ${Moderacion.MENSAJE[modT.categoria]}`);
        const live = await Live.findOneAndUpdate({ creador: req.usuario, estado: 'en_vivo' }, { $set: { titulo } }, { returnDocument: 'after' }).lean().catch(() => null);
        if (!live) return err(res, 404, 'No tienes un live activo');
        const s = sala(live._id); if (s) s.live.titulo = titulo;
        io.to(rid(live._id)).emit('titulo', { titulo });
        ok(res, { titulo });
    });

    // Clave de transmisión para OBS (solo con servidor de medios)
    async function clave(usuario, regenerar) {
        let u = await Usuario.findOne({ usuario }).select('+liveKey').lean();
        if (!u) return null;
        if (!u.liveKey || regenerar) {
            const k = L.nuevaClave();
            await Usuario.updateOne({ usuario }, { $set: { liveKey: k } });
            u = { ...u, liveKey: k };
        }
        const prov = L.proveedor();
        return { clave: u.liveKey, servidor: prov.rtmp || null, streamKey: `${usuario}?key=${u.liveKey}`, whip: prov.whip ? prov.whip.replace('{u}', usuario) : null, disponible: prov.tipo === 'mediamtx' };
    }
    app.get('/live/mi-clave', verificarToken, async (req, res) => {
        const c = await clave(req.usuario, false).catch(() => null);
        c ? ok(res, c) : err(res, 500, 'No se pudo obtener la clave');
    });
    app.post('/live/mi-clave/regenerar', verificarToken, async (req, res) => {
        const c = await clave(req.usuario, true).catch(() => null);
        c ? ok(res, c) : err(res, 500, 'No se pudo regenerar la clave');
    });

    // Autorización de MediaMTX (authMethod: http). 200 = permitido, 401 = denegado.
    app.post('/live/mediamtx/auth', async (req, res) => {
        try {
            if (!mtxSecreto || req.query.s !== mtxSecreto) return res.sendStatus(401);
            const b = req.body || {};
            const u = L.usuarioDeRuta(b.path);
            if (!u) return res.sendStatus(401);
            if (b.action === 'read') return res.sendStatus(200);
            if (b.action !== 'publish') return res.sendStatus(401);
            const d = await Usuario.findOne({ usuario: u }).select('+liveKey listaNegraAdmin suspendido').lean();
            if (!d || d.listaNegraAdmin || d.suspendido || estaSuspendido(u) || !L.claveValida(d.liveKey, L.claveDeAuth(b))) {
                logger.warn(`[live] MediaMTX: publicación rechazada en ${b.path} desde ${b.ip || '?'}`);
                return res.sendStatus(401);
            }
            await crearLive(u, { modo: 'mediamtx' });
            res.sendStatus(200);
        } catch (e) { logger.error(`[live] mediamtx auth: ${e.message}`); res.sendStatus(500); }
    });

    // ── HTTP: monedas y regalos ─────────────────────────────────────────────
    app.get('/monedas/saldo', verificarToken, async (req, res) => {
        const u = await Usuario.findOne({ usuario: req.usuario }).select('monedas saldo saldoRetenido solicitudPagoPendiente planHasta').lean().catch(() => null);
        if (!u) return err(res, 404, 'Usuario no encontrado');
        const uc = UC.saldoUC(u);
        // `monedas` = total de Lurs que puede gastar (comprados + ganados); el desglose va en `upcoins`
        ok(res, { monedas: Math.floor(uc.total), upcoins: uc, premium: Derechos.premium(u), saldo: u.saldo || 0, saldoRetenido: u.saldoRetenido || 0, retencionDias: L.RETENCION_DIAS });
    });

    app.get('/monedas/movimientos', verificarToken, async (req, res) => {
        const movs = await LiveTx.find({ $or: [{ usuario: req.usuario }, { destinatario: req.usuario }] })
            .sort({ fecha: -1 }).limit(50).select('-_id tipo usuario destinatario monedas usd creadorUsd regaloId cantidad estado liberarEn fecha planId metodo').lean().catch(() => []);
        ok(res, { movimientos: movs.map(m => m.destinatario === req.usuario && m.usuario !== req.usuario ? { ...m, recibido: true, usd: undefined } : { ...m, creadorUsd: undefined }) });
    });

    // Ruta antigua: vendía Lurs por PayPal sin la comisión de la pasarela ni la lista negra. Las compras van por /tienda/paypal/*.
    // /monedas/capturar se mantiene solo para terminar órdenes creadas antes de este cambio.
    app.post('/monedas/orden', verificarToken, (req, res) => err(res, 410, 'Compra Lurs desde Planes'));

    app.post('/monedas/capturar', verificarToken, async (req, res) => {
        try {
            if (!ppActivo()) return err(res, 503, 'Los pagos aún no están disponibles');
            const orderID = String(req.body?.orderID || '');
            const ref = `paypal:${orderID}`;
            const previa = await LiveTx.findOne({ ref }).lean();
            if (previa && previa.usuario !== req.usuario) return err(res, 403, 'Esta orden no es tuya');
            if (previa && previa.acreditada !== false) {   // ya entregada; si quedó a medias se sigue y se termina
                const u = await Usuario.findOne({ usuario: req.usuario }).select('monedas').lean();
                return ok(res, { monedas: u?.monedas || 0, acreditadas: previa.monedas, repetida: true });
            }
            const { captura, referencia } = await paypal.capturar(orderID, { usuario: req.usuario, validarRef: r => !!L.paquete(r), usd: r => L.paquete(r).usd });
            const p = L.paquete(referencia);
            const UCm = require('../modulos/upcoins');
            const e = await UCm.entregarUnaVez(LiveTx, { tipo: 'compra', usuario: req.usuario, monedas: p.monedas, usd: p.usd, ref, captureId: captura.id || '', estado: 'completada' },
                doc => Usuario.updateOne({ usuario: req.usuario, ...UCm.filtroCompra(ref) }, { $inc: { monedas: doc.monedas }, $push: UCm.pushCompra(ref) }));
            const u = await Usuario.findOne({ usuario: req.usuario }).select('monedas').lean();
            if (e.repetida) return ok(res, { monedas: u?.monedas || 0, acreditadas: p.monedas, repetida: true });
            logger.info(`[live] Compra @${req.usuario}: ${p.monedas} monedas por $${p.usd} (orden ${orderID})`);
            ok(res, { monedas: u?.monedas || 0, acreditadas: p.monedas });
        } catch (e) {
            if (e.status) { if (e.detalle) logger.warn(`[live] captura ${req.body?.orderID}: ${e.detalle}`); return err(res, e.status, e.message, e.reintentar ? { reintentar: true } : undefined); }
            logger.error(`[live] capturar: ${e.message}`); err(res, 500, 'Error al confirmar el pago');
        }
    });

    // Contracargos / reembolsos: se descuentan las monedas y se revierten los
    // regalos de ese comprador que aún estén retenidos (para eso existe la retención).
    // Sin PAYPAL_WEBHOOK_ID los reembolsos y contracargos de PayPal se pierden en silencio (el comprador conserva lo comprado)
    if (ppActivo() && !process.env.PAYPAL_WEBHOOK_ID) logger.error('[pagos] PayPal activo SIN PAYPAL_WEBHOOK_ID: los reembolsos y contracargos no se descuentan. Configura el webhook en PayPal y la variable.');
    app.post('/monedas/paypal-webhook', async (req, res) => {
        try {
            const webhookId = process.env.PAYPAL_WEBHOOK_ID;
            if (!webhookId || !ppActivo()) return res.sendStatus(404);
            const h = req.headers;
            const v = await pp('POST', '/v1/notifications/verify-webhook-signature', {
                auth_algo: h['paypal-auth-algo'], cert_url: h['paypal-cert-url'], transmission_id: h['paypal-transmission-id'],
                transmission_sig: h['paypal-transmission-sig'], transmission_time: h['paypal-transmission-time'],
                webhook_id: webhookId, webhook_event: req.body,
            });
            if (v.data?.verification_status !== 'SUCCESS') { logger.warn('[live] Webhook PayPal con firma inválida'); return res.sendStatus(400); }
            const ev = req.body || {};
            // Payouts a creadores (eventos reales de PayPal Payouts). Solo se ANOTA el estado en el retiro y,
            // si es un problema, se abre su incidencia para el panel: nunca se mueve dinero desde aquí.
            // (Para recibirlos, suscribe estos eventos al mismo webhook en developer.paypal.com.)
            if (/^PAYMENT\.PAYOUTS-ITEM\./.test(ev.event_type || '') || ev.event_type === 'PAYMENT.PAYOUTSBATCH.DENIED') {
                const r = ev.resource || {};
                const batchId = r.payout_batch_id || r.batch_header?.payout_batch_id;
                if (batchId && /^[A-Z0-9]{5,40}$/.test(batchId)) {
                    const info = ev.event_type === 'PAYMENT.PAYOUTSBATCH.DENIED' ? { estado: 'DENIED' }
                        : { item: r.transaction_status || '', itemId: r.payout_item_id || '', procesado: r.time_processed || '',
                            error: r.errors ? `${r.errors.name || ''}${r.errors.message ? ': ' + r.errors.message : ''}`.slice(0, 300) : '' };
                    const reg = await require('../modulos/retiros').registrarEstadoPayPal(mongoose.model('Pago'), { batchId }, info, { fuente: 'webhook' });
                    if (reg.incidenciaAbierta) logger.warn(`[retiros] PayPal ${ev.event_type}: incidencia abierta para el lote ${batchId}`);
                }
                return res.sendStatus(200);
            }
            // Un pago que quedó pendiente y PayPal completó después: antes no se entregaba nunca
            if (ev.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
                const r = ev.resource || {};
                const orderID = String(r.supplementary_data?.related_ids?.order_id || ''), usuario = String(r.custom_id || '');
                if (orderID && usuario && completadorExtra) await completadorExtra(orderID, usuario);
                return res.sendStatus(200);
            }
            const tipos = ['PAYMENT.CAPTURE.REFUNDED', 'PAYMENT.CAPTURE.REVERSED', 'CUSTOMER.DISPUTE.CREATED'];
            if (!tipos.includes(ev.event_type)) return res.sendStatus(200);
            // Un reembolso que hace Lurveta (p. ej. por retracto) anula la compra pero no castiga al usuario;
            // un contracargo o una disputa abierta por el banco sí restringen la cuenta.
            const sancionar = ev.event_type !== 'PAYMENT.CAPTURE.REFUNDED';
            const r = ev.resource || {};
            const captureId = ev.event_type === 'CUSTOMER.DISPUTE.CREATED'
                ? r.disputed_transactions?.[0]?.seller_transaction_id
                : (r.links || []).find(l => l.rel === 'up')?.href?.split('/').pop() || r.id;
            // Reembolso parcial (p. ej. una devolución de una parte): antes anulaba la compra entera. Ahora no se toca y
            // queda en la auditoría para que el equipo decida; un reembolso total o un contracargo siguen igual.
            if (ev.event_type === 'PAYMENT.CAPTURE.REFUNDED' && captureId && r.amount?.currency_code === 'USD') {
                const monto = Number(r.amount.value), tx = await LiveTx.findOne({ captureId: String(captureId) }).select('usuario usd').lean();
                if (tx && Number.isFinite(monto) && monto > 0 && monto < Number(tx.usd || 0) - 0.01) {
                    require('../modulos/shield/auditoria').evento('pago: reembolso parcial de PayPal por revisar', tx.usuario, '', `captura ${String(captureId).slice(0, 40)} · US$${monto} de US$${tx.usd}`, 202);
                    logger.warn(`[live] PayPal: reembolso parcial de US$${monto} sobre US$${tx.usd} (@${tx.usuario}): la compra no se anula, queda para revisión`);
                    return res.sendStatus(200);
                }
            }
            // La tienda sabe devolver todo lo que vende (planes, Business, Lurs y accesos), igual que con Mercado Pago
            if (reversorExtra) { if (captureId) await reversorExtra(String(captureId), sancionar); return res.sendStatus(200); }
            // Acceso directo pagado con PayPal: anular la parte del creador y el desbloqueo
            const acceso = captureId && await UC.ledger.cambiarEstado(Usuario, LiveTx, { tipo: 'acceso', captureId, $or: [{ estado: { $in: ['retenida', 'liberada'] } }, { estado: 'revertida', creadorEstado: { $exists: true } }] }, 'revertida');
            if (acceso) {
                await mongoose.connection.collection('accesos_directos').deleteOne({ usuario: acceso.usuario, juegoId: acceso.juegoId }).catch(() => {});
                if (sancionar) await Usuario.updateOne({ usuario: acceso.usuario }, { $set: { listaNegraAdmin: true, notasAdmin: `Contracargo PayPal (${ev.event_type}) de un acceso directo`, fechaListaNegra: new Date() } });
                logger.warn(`[live] ${ev.event_type}: acceso directo de @${acceso.usuario} revertido`);
                return res.sendStatus(200);
            }
            // No se marca «revertida» hasta terminar: si el proceso cae a medias, el reintento de PayPal o la recuperación lo completan
            const compra = captureId && await LiveTx.findOne({ tipo: 'compra', captureId: String(captureId), estado: { $ne: 'revertida' } }).lean();
            if (!compra) return res.sendStatus(200);
            // Con las monedas se anula todo lo que pagó con ellas y sigue retenido (regalos y accesos directos)
            const { regalos: revertidos } = await UC.revertirCompra(Usuario, LiveTx, compra, { motivo: `PayPal ${ev.event_type}`, sancionar, cascada: true });
            logger.warn(`[live] ${ev.event_type}: compra de @${compra.usuario} revertida, ${revertidos} regalo(s) retenido(s) anulados`);
            res.sendStatus(200);
        } catch (e) { logger.error(`[live] webhook: ${e.message}`); res.sendStatus(500); }
    });

    app.post('/live/:id/regalo', verificarToken, async (req, res) => {
        try {
            const id = String(req.params.id);
            const g = L.regalo(req.body?.regaloId);
            const cantidad = Math.max(1, Math.min(99, parseInt(req.body?.cantidad, 10) || 1));
            const claveIdem = String(req.body?.clave || '').slice(0, 64);
            if (!g) return err(res, 400, 'Regalo no válido');
            if (!/^[A-Za-z0-9_-]{8,64}$/.test(claveIdem)) return err(res, 400, 'Falta la clave del regalo');
            if (!limRegalo(req.usuario)) return err(res, 429, 'Espera un momento entre regalos');
            const s = await cargarSala(id);
            if (!s) return err(res, 404, 'Este live ya terminó');
            const creador = s.live.creador;
            if (creador === req.usuario) return err(res, 400, 'No puedes enviarte regalos a ti mismo');

            const ref = `regalo:${req.usuario}:${claveIdem}`;
            const repetido = await LiveTx.findOne({ ref }).lean();
            if (repetido) { await UC.ledger.conciliar(Usuario, LiveTx, repetido); return ok(res, { repetido: true }); }

            const costo = g.monedas * cantidad;
            const cobro = await UC.cobrar(Usuario, req.usuario, costo, { diario: ref });   // Lurs comprados primero, luego ganados
            const totalUC = async () => Math.floor(UC.saldoUC(await Usuario.findOne({ usuario: req.usuario }).select('monedas saldo solicitudPagoPendiente').lean() || {}).total);
            if (!cobro) {
                if (await UC.cobroRepetido(Usuario, LiveTx, req.usuario, ref)) return (await LiveTx.exists({ ref })) ? ok(res, { repetido: true, monedas: await totalUC() }) : err(res, 409, 'Ese regalo se está procesando. Inténtalo de nuevo en un momento.');   // cobrado y aún sin registro: no se da por hecho
                const motivo = await UC.motivoSinSaldo(Usuario, req.usuario, costo);
                if (/cuenta no puede/.test(motivo)) return err(res, 403, 'Tu cuenta no puede enviar regalos');
                const tengo = await totalUC();
                return err(res, 402, motivo, { monedas: tengo, faltan: Math.max(0, costo - tengo) });
            }
            const rep = L.reparto(costo);
            const retener = L.RETENCION_DIAS > 0;
            const clase = UC.claseCreador(rep.creador, cobro);   // H23: la parte pagada con Lurs no retirables no se vuelve retirable
            let tx;
            try {
                tx = await LiveTx.create({
                    tipo: 'regalo', usuario: req.usuario, destinatario: creador, monedas: costo, usd: rep.bruto,
                    creadorUsd: rep.creador, plataformaUsd: rep.plataforma, regaloId: g.id, cantidad, liveId: id, ref, ...UC.trazaCreador(cobro, clase),
                    estado: retener ? 'retenida' : 'liberada', liberarEn: retener ? new Date(Date.now() + L.RETENCION_DIAS * 864e5) : null,
                });
            } catch (e) {
                await UC.deshacerCobro(Usuario, req.usuario, ref);   // devolver: no se registró
                if (e.code === 11000) return ok(res, { repetido: true, monedas: await totalUC() });
                throw e;
            }
            await UC.cerrarCobro(Usuario, req.usuario, ref);
            await UC.ledger.conciliar(Usuario, LiveTx, tx);
            Live.updateOne({ _id: id }, { $inc: { regalos: cantidad, monedas: costo } }).catch(() => {});
            s.live.regalos = (s.live.regalos || 0) + cantidad;

            const pf = await perfil(req.usuario);
            io.to(rid(id)).emit('regalo', { de: req.usuario, av: pf.avatar, regalo: { id: g.id, nombre: g.nombre, emoji: g.emoji, monedas: g.monedas }, cantidad, total: costo, ts: Date.now() });
            topDonantes(id).then(top => io.to(rid(id)).emit('top', { top })).catch(() => {});
            Extras.evento(req.usuario, 'regalo_live', id);
            ok(res, { monedas: await totalUC() });
        } catch (e) { logger.error(`[live] regalo: ${e.message}`); err(res, 500, 'No se pudo enviar el regalo'); }
    });

    // ── Super Chat: mensaje destacado y fijado (el creador recibe su parte como en los regalos) ──
    app.post('/live/:id/superchat', verificarToken, async (req, res) => {
        try {
            const id = String(req.params.id), c = await Extras.config();
            if (!c.activo.superchat) return err(res, 409, 'El Super Chat está pausado');
            const monto = parseInt(req.body?.monto, 10);
            if (!c.precios.superchat.includes(monto)) return err(res, 400, 'Monto no válido');
            const texto = L.limpiarChat(req.body?.texto, 200);
            if (!texto) return err(res, 400, 'Escribe tu mensaje');
            const claveIdem = String(req.body?.clave || '');
            if (!/^[A-Za-z0-9_-]{8,64}$/.test(claveIdem)) return err(res, 400, 'Falta la clave del pago');
            if (!limRegalo(req.usuario)) return err(res, 429, 'Espera un momento');
            const s = await cargarSala(id);
            if (!s) return err(res, 404, 'Este live ya terminó');
            if (s.live.creador === req.usuario) return err(res, 400, 'No puedes enviarte un Super Chat a ti mismo');
            if (s.silenciados.has(req.usuario)) return err(res, 403, 'El creador te silenció en este live');
            const ref = `superchat:${req.usuario}:${claveIdem}`;
            const totalUC = async () => Math.floor(UC.saldoUC(await Usuario.findOne({ usuario: req.usuario }).select('monedas saldo solicitudPagoPendiente').lean() || {}).total);
            const previa = await LiveTx.findOne({ ref }).lean();
            if (previa) { await UC.ledger.conciliar(Usuario, LiveTx, previa); return ok(res, { repetido: true, monedas: await totalUC() }); }
            const cobro = await UC.cobrar(Usuario, req.usuario, monto, { diario: ref });
            if (!cobro) {
                if (await UC.cobroRepetido(Usuario, LiveTx, req.usuario, ref)) return (await LiveTx.exists({ ref })) ? ok(res, { repetido: true, monedas: await totalUC() }) : err(res, 409, 'Ese Super Chat se está procesando. Inténtalo de nuevo en un momento.');
                const motivo = await UC.motivoSinSaldo(Usuario, req.usuario, monto), tengo = await totalUC();
                return err(res, /cuenta no puede/.test(motivo) ? 403 : 402, motivo, { monedas: tengo, faltan: Math.max(0, monto - tengo) });
            }
            const rep = L.reparto(monto), retener = L.RETENCION_DIAS > 0, clase = UC.claseCreador(rep.creador, cobro);
            let tx;
            try {
                tx = await LiveTx.create({ tipo: 'regalo', usuario: req.usuario, destinatario: s.live.creador, monedas: monto, usd: rep.bruto, creadorUsd: rep.creador, plataformaUsd: rep.plataforma,
                    regaloId: 'superchat', cantidad: 1, liveId: id, ref, metodo: 'upcoins', ...UC.trazaCreador(cobro, clase), estado: retener ? 'retenida' : 'liberada', liberarEn: retener ? new Date(Date.now() + L.RETENCION_DIAS * 864e5) : null });
            } catch (e) {
                await UC.deshacerCobro(Usuario, req.usuario, ref);
                if (e.code === 11000) return ok(res, { repetido: true, monedas: await totalUC() });
                throw e;
            }
            await UC.cerrarCobro(Usuario, req.usuario, ref);
            await UC.ledger.conciliar(Usuario, LiveTx, tx);
            Live.updateOne({ _id: id }, { $inc: { monedas: monto } }).catch(() => {});
            const pf = await perfil(req.usuario);
            const m = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, u: req.usuario, t: texto, ts: Date.now(), av: pf.avatar, v: pf.verificado,
                pase: pf.pase || undefined, c: pf.color || undefined, mk: pf.marco || undefined, sc: { monto, seg: Extras.SUPERCHAT_SEG(monto) } };
            s.chat.push(m); if (s.chat.length > 80) s.chat.splice(0, s.chat.length - 80);
            io.to(rid(id)).emit('chat', m);
            topDonantes(id).then(top => io.to(rid(id)).emit('top', { top })).catch(() => {});
            Extras.evento(req.usuario, 'regalo_live', id);
            ok(res, { enviado: true, monedas: await totalUC() });
        } catch (e) { logger.error(`[live] superchat: ${e.message}`); err(res, 500, 'No se pudo enviar el Super Chat'); }
    });

    // ── Admin ───────────────────────────────────────────────────────────────
    app.get('/admin/live/resumen', verificarAdmin, async (req, res) => {
        try {
            const [activos, porTipo, retenido] = await Promise.all([
                Live.find({ estado: 'en_vivo' }).sort({ inicio: -1 }).lean(),
                LiveTx.aggregate([{ $match: { estado: { $ne: 'revertida' } } }, { $group: { _id: '$tipo', usd: { $sum: '$usd' }, monedas: { $sum: '$monedas' }, plataforma: { $sum: '$plataformaUsd' }, creadores: { $sum: '$creadorUsd' }, n: { $sum: 1 } } }]),
                LiveTx.aggregate([{ $match: { estado: 'retenida' } }, { $group: { _id: null, usd: { $sum: '$creadorUsd' } } }]),
            ]);
            const t = Object.fromEntries(porTipo.map(x => [x._id, x]));
            const r2 = n => Math.round((n || 0) * 100) / 100;
            ok(res, {
                activos: activos.map(l => publico(l, sala(l._id))),
                ventas: { usd: r2(t.compra?.usd), monedas: t.compra?.monedas || 0, compras: t.compra?.n || 0 },
                regalos: { n: t.regalo?.n || 0, monedas: t.regalo?.monedas || 0, comisionPlataforma: r2(t.regalo?.plataforma), paraCreadores: r2(t.regalo?.creadores), retenido: r2(retenido[0]?.usd) },
                config: { comision: L.COMISION, retencionDias: L.RETENCION_DIAS, proveedor: L.proveedor().tipo, paypal: ppActivo(), paypalEstado: paypal.estado() },
            });
        } catch (e) { logger.error(`[live] admin resumen: ${e.message}`); err(res, 500, 'Error al cargar el resumen'); }
    });

    app.post('/admin/live/:id/finalizar', verificarAdmin, async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) return err(res, 400, 'ID no válido');
        const motivo = L.limpiarChat(req.body?.motivo, 120) || 'Finalizado por moderación';
        ok(res, { finalizado: await finalizar(req.params.id, motivo) });
    });

    // ── Trabajos periódicos ─────────────────────────────────────────────────
    // 1) Cerrar lives sin señal (el navegador del creador se cerró, OBS se detuvo, reinicio del servidor)
    setInterval(async () => {
        try {
            const viejos = await Live.find({ estado: 'en_vivo', latido: { $lt: new Date(Date.now() - 150000) } }).select('_id').lean();
            for (const l of viejos) { const s = sala(l._id); if (!s?.host) await finalizar(l._id, 'La transmisión se detuvo'); }
        } catch (e) { logger.warn(`[live] limpieza: ${e.message}`); }
    }, 60000).unref();

    // 2) Liberar el dinero retenido de los regalos cuando vence la retención
    async function liberar() {
        try {
            const pendientes = await LiveTx.find({ tipo: { $in: ['regalo', 'acceso'] }, estado: 'retenida', liberarEn: { $lte: new Date() } }).limit(500).lean();
            for (const g of pendientes) {
                await UC.ledger.cambiarEstado(Usuario, LiveTx, { _id: g._id, estado: 'retenida' }, 'liberada');
            }
            if (pendientes.length) logger.info(`[live] ${pendientes.length} ingreso(s) de regalos/accesos liberado(s) al saldo retirable`);
        } catch (e) { logger.warn(`[live] liberar: ${e.message}`); }
    }
    // Recuperación durable de abonos y transiciones interrumpidas; cursor evita atascar el lote por un caso aislado.
    let conciliandoCreadores = false, cursorCreadores = null, cursorSlots = null;
    async function recuperarCreadores() {
        if (conciliandoCreadores) return;
        conciliandoCreadores = true;
        try {
            const filas = await LiveTx.find({ creadorPendiente: true, ...(cursorCreadores ? { _id: { $gt: cursorCreadores } } : {}) }).sort({ _id: 1 }).limit(100).lean();
            cursorCreadores = filas.length === 100 ? filas.at(-1)._id : null;
            for (const tx of filas) try { await UC.ledger.conciliar(Usuario, LiveTx, tx); } catch (e) { logger.warn('[live] abono de creador pendiente: ' + tx._id + ' (' + e.name + ')'); }
            // Si el acuse se confirmó y la respuesta se perdió antes de liberar el slot, ya no aparece
            // en creadorPendiente. Recuperar también los slots persistidos, sin volver a abonar.
            const slots = await Usuario.collection.find({ 'creadorOperacion.token': { $exists: true }, ...(cursorSlots ? { _id: { $gt: cursorSlots } } : {}) }, { projection: { creadorOperacion: 1 } }).sort({ _id: 1 }).limit(100).toArray();
            cursorSlots = slots.length === 100 ? slots.at(-1)._id : null;
            for (const u of slots) try { await UC.ledger.terminar(Usuario, LiveTx, u._id, u.creadorOperacion.token); } catch (e) { logger.warn('[live] slot de abono pendiente: ' + u._id + ' (' + e.name + ')'); }
        } catch (e) { logger.warn('[live] conciliación de creadores: ' + e.name); }
        finally { conciliandoCreadores = false; }
    }
    setInterval(recuperarCreadores, 15000).unref();
    setTimeout(recuperarCreadores, 1000).unref();
    setInterval(liberar, 10 * 60000).unref();
    setTimeout(liberar, 30000).unref();

    // 3) Con servidor de medios: lo que está publicando OBS mantiene vivo su live
    if (mtxApi) {
        setInterval(async () => {
            try {
                const r = await fetch(`${mtxApi}/v3/paths/list?itemsPerPage=500`, { signal: AbortSignal.timeout(8000) });
                if (!r.ok) return;
                const activos = ((await r.json()).items || []).filter(p => p.ready).map(p => L.usuarioDeRuta(p.name)).filter(Boolean);
                if (activos.length) await Live.updateMany({ creador: { $in: activos }, estado: 'en_vivo' }, { $set: { latido: new Date() } });
            } catch (e) { logger.debug?.(`[live] MediaMTX API: ${e.message}`); }
        }, 20000).unref();
    }

    logger.info(`[live] Módulo activo · video: ${L.proveedor().tipo} · comisión ${Math.round(L.COMISION * 100)}% · retención ${L.RETENCION_DIAS} días`);

    // ¿Tiene ingresos de regalos o accesos directos ya liberados? (habilita el retiro sin descargas)
    const tieneIngresosLive = usuario => LiveTx.exists({ tipo: { $in: ['regalo', 'acceso'] }, destinatario: usuario, estado: 'liberada' }).then(Boolean).catch(() => false);
    let reversorExtra = null;   // la tienda revierte pases (registrado después)
    let completadorExtra = null;   // la tienda entrega pagos de PayPal que se completaron después (registrado después)
    return { io, Live, LiveTx, finalizar, tieneIngresosLive, paypal, alRevertir: fn => { reversorExtra = fn; }, alCompletar: fn => { completadorExtra = fn; }, olvidarPerfil: u => perfilCache.delete(u) };
}

module.exports = { registrar, LiveSchema, TxSchema };
