/**
 * creaciones.js — Nexa 0.7: páginas temporales, modelos 3D y documentos (Word, PDF, Excel y presentaciones), pedidos hablando.
 *
 * APAGADA mientras NEXA_CREACIONES no sea «1»: sin eso ninguna ruta existe. Quién puede lo dice planApp (paginas, modelos_3d y
 * documentos van con Premium y Avanzado; con «Tu uso de Nexa» encendido solo cuenta ese cupo, y sin él valen los topes de MES y AL_DIA; el dueño, en su versión de prueba, sin tope de plan). Ver y borrar lo propio siempre se puede.
 *
 * Todo el trabajo corre aquí, no en el celular: la persona pide y puede apagarlo. Lo pedido queda en la base como una fila; si el
 * servidor se reinicia, otro turno lo retoma, y si la IA está sin cupo se intenta más tarde, hasta INTENTOS veces.
 *
 *  La persona, con su sesión:
 *    GET    /creaciones                       { creaciones, puede: { pagina, modelo, documento }, llevas, topes }
 *    POST   /creaciones { clase, pedido, id }  empieza una y responde ya; se consulta hasta que `estado` sea lista o fallo
 *    DELETE /creaciones                       borra todas · GET|DELETE /creaciones/:id
 *    POST   /creaciones/:id/cambiar { cambio }  corrige solo eso; `cambio` cuenta lo que cambió de verdad · POST …/deshacer
 *    POST   /creaciones/:id/compartir { si }  crea o cierra el enlace (páginas y modelos)
 *    GET    /creaciones/:id/vista?tema=       el HTML, para verla dentro de la app · GET …/archivo  el .docx, .pdf, .xlsx o .pptx
 *  Cualquiera con el enlace:
 *    GET    /c/:token · GET|POST /c/:token/reportar
 */
'use strict';
const crypto = require('node:crypto'), zlib = require('node:zlib');
const PlanApp = require('../modulos/nexus/planApp'), Limites = require('../modulos/limites'), Bolsa = require('../modulos/nexus/bolsa');
const encendida = (env = process.env) => env.NEXA_CREACIONES === '1';
const FUNCION = { pagina: 'paginas', modelo: 'modelos_3d', word: 'documentos', pdf: 'documentos', excel: 'documentos', presentacion: 'documentos' };
const MES = Object.freeze({ pagina: 100, modelo: 30, documento: 100 });            // por persona, solo con «Tu uso de Nexa» apagado: sin él nada más las cuenta
const DIA = 864e5, AL_DIA = 60, CAMBIOS = 20, PRESTADA = 4 * 60e3, ESPERAS = [30e3, 60e3, 2 * 60e3, 5 * 60e3, 10 * 60e3, 20 * 60e3, 40 * 60e3, 60 * 60e3, 60 * 60e3], INTENTOS = ESPERAS.length + 1, A_LA_VEZ = 2, OCULTAR_CON = 3, MAX_PEDIDO = 1200;
const grupo = clase => (clase === 'pagina' || clase === 'modelo' ? clase : 'documento');
const esId = v => typeof v === 'string' && /^[a-f\d]{24}$/.test(v), esPedido = v => typeof v === 'string' && /^[\w-]{8,64}$/.test(v), esToken = v => typeof v === 'string' && /^[\w-]{22}$/.test(v);
class Fallo extends Error { constructor(status, code, error, mas = {}) { super(error); Object.assign(this, { status, code, mas }); } }
// PRESTADA: lo que dura un turno. Si el servidor se cae, a los 4 minutos la toma otro
const FRASE = { NO_SALIO: 'No me quedó bien esta vez. Dímelo con otras palabras o más corto.', SIN_IA: 'No pude hacerlo ahora. Prueba en un rato.' };

function registrar(app, { verificarToken, Usuario, logger, mongoose, baseUrl = '', repo, hacer, esDueno, cuenta, env = process.env }) {
    if (!encendida(env)) return false;
    const G = require('../modulos/creaciones/guardado'), H = hacer || require('../modulos/creaciones/hacer'), V = require('../modulos/creaciones/vista');
    const R = repo || G.repoMongo(mongoose || require('mongoose')); R.indices().catch(e => logger.error(`[creaciones] índices: ${e.message}`));
    const cuentaDe = cuenta || (u => Usuario.findOne({ usuario: u }).select(PlanApp.CAMPOS).lean());
    const P = PlanApp.permisos({ logger, env, esDueno: esDueno || (u => require('../modulos/dueno').es(Usuario, u)), cuenta: cuentaDe });
    const puertas = { paginas: P.con('paginas'), modelos_3d: P.con('modelos_3d'), documentos: P.con('documentos') };
    /** Pasa por la misma puerta que las demás funciones del plan. → null si puede, o { status, …cuerpo } */
    const no = (req, clase) => new Promise(ok => puertas[FUNCION[clase]](req, { status: status => ({ json: cuerpo => ok({ status, ...cuerpo }) }) }, () => ok(null)));
    const h = f => async (req, res) => { try { const r = await f(req, res); if (!res.headersSent) res.json({ ok: true, ...r }); } catch (e) {
        if (e instanceof Fallo) return res.status(e.status).json({ ok: false, code: e.code, error: e.message, ...e.mas });
        logger.error(`[creaciones] ${req.method} ${req.route?.path}: ${e.message}`); res.status(500).json({ ok: false, code: 'FALLO', error: 'No se pudo. Inténtalo otra vez.' }); } };
    const enlace = c => (c.compartida?.token ? `${baseUrl}/c/${c.compartida.token}` : null);
    const publica = (c, entera = false) => {
        const estado = c.estado;
        return { id: c._id, clase: c.clase, estado, pedido: c.pedido, titulo: c.titulo || '', creada: c.creado, cambiada: c.cambiado, vence: c.vence, enlace: enlace(c), oculta: !!c.compartida?.oculta, faltan: c.faltan || [], archivo: c.nombre || null, laminas: c.laminas, version: c.version || 0, ...(estado === 'fallo' ? { error: c.error || FRASE.NO_SALIO } : {}), ...(estado === 'creando' && c.intentos > 1 ? { demorada: true } : {}), ...(estado === 'creando' ? { vuelta: c.vuelta || 1 } : {}),
            ...(entera ? { voz: vozDe(c), revisada: c.revisada || 0, sinLograr: c.sinLograr || [], leer: c.leer || '', piezas: c.piezas || [], cambio: c.cambio || '', aviso: c.aviso || '', deshacer: !!c.hayAntes, ...(c.clase === 'presentacion' && c.json?.laminas ? { ensayo: H.ensayo(c.json) } : {}) } : {}) };
    };
    const mia = async req => { const c = esId(req.params.id) ? await R.una(req.usuario, req.params.id) : null; if (!c) throw new Fallo(404, 'NO_ESTA', 'Esa ya no está. Se borran solas a los 7 días.'); return c; };
    const lista = c => { if (!c.json) throw new Fallo(409, 'NO_LISTA', 'Todavía no está lista.'); return c; };
    const gasto = async (req) => { if (!(await Limites.permitir(`creaciones-rapido:${req.usuario}`, [[60e3, 6]]))) throw new Fallo(429, 'RAPIDO', 'Vas muy rápido. Espera un momento y pídemelo otra vez.'); if (!Bolsa.activa() && !(await Limites.permitir(`creaciones:${req.usuario}`, [[DIA, AL_DIA]]))) throw new Fallo(429, 'MUCHAS_HOY', 'Por hoy ya van muchas. Mañana seguimos.'); };
    // «Tu uso de Nexa»: se aparta al pedirla, al terminar se cobra lo que gastó y, si no salió, vuelve. El dueño en su versión de prueba no gasta
    const aparta = async (req, clase, cambio) => { if (!Bolsa.activa() || req.nexa.sinLimites) return null; const id = await Bolsa.crear(req.usuario, await cuentaDe(req.usuario), grupo(clase), cambio); if (!id) throw new Fallo(402, 'IA_LIMITE', `No te alcanza tu uso de Nexa para esto. ${await cuandoAlcanza(req.usuario)}`, { uso: Bolsa.publico(await Bolsa.estado(req.usuario, await cuentaDe(req.usuario))) }); return id; };
    const cuandoAlcanza = async u => { const d = await Bolsa.vuelve(u, await cuentaDe(u)); return d ? `Se renueva el ${new Date(d).toLocaleString('es-CO', { timeZone: 'America/Bogota', weekday: 'long', hour: 'numeric', minute: '2-digit' })} (hora de Colombia).` : 'Espera a que se renueve.'; };
    /** Borrada antes de terminar: lo apartado vuelve ya, porque no recibió nada. */
    const devuelveLo = c => (c?.estado === 'creando' ? cobra(c.usuario, c.trabajo?.bolsa || (c.trabajo?.que === 'cambiar' ? null : c.bolsa), {}, false) : null);
    const cobra = (usuario, id, r, salio) => (id ? Promise.resolve(salio ? Bolsa.liquidar(usuario, id, { uso: r.uso }) : Bolsa.soltar(usuario, id)).catch(e => logger.error(`[creaciones] bolsa: ${e.message}`)) : null);
    const datos = r => ({ json: r.json, titulo: r.titulo, voz: r.voz, leer: r.leer, faltan: r.faltan || [], piezas: r.piezas || [], nombre: r.nombre || null, laminas: r.laminas, revisada: r.uso?.vueltas || 0, sinLograr: (r.fallas || []).slice(0, 3).map(x => x.que) });
    const anota = (que, clase, r, t0) => logger.info(`[creaciones] ${que} ${clase}: ${r.ok ? 'lista' : r.motivo} en ${Date.now() - t0} ms, ${r.uso?.vueltas || 0} vueltas, ${r.fallas?.length || 0} sin lograr, ${r.uso?.entrada || 0}+${r.uso?.salida || 0} tokens, US$${r.uso && H.usd ? H.usd(r.uso).toFixed(4) : '?'}`);   // nunca lo pedido ni lo creado

    // ── La fila ──
    async function trabajar(c) {
        const t0 = Date.now(), cambio = c.trabajo?.cambio || '', que = cambio ? 'cambiar' : 'crear'; let r;
        try { r = await H.hacer({ clase: c.clase, pedido: c.pedido, seguir: c.trabajo?.sigue || null, ...(cambio ? { anterior: c.json, cambio } : {}), alVivir: async v => { await R.pon(c.usuario, c._id, { hasta: new Date(Date.now() + PRESTADA), vuelta: v }, { turno: c.turno }); } }); } catch (e) { logger.error(`[creaciones] ${que}: ${e.message}`); r = { ok: false, motivo: 'SIN_IA' }; }
        logger.info(`[creaciones] ${que} ${c.clase}: ${r.ok ? 'lista' : r.motivo} en ${Date.now() - t0} ms, ${r.uso?.vueltas || 0} vueltas, ${r.fallas?.length || 0} sin lograr, ${r.uso?.entrada || 0}+${r.uso?.salida || 0} tokens, US$${r.uso && H.usd ? H.usd(r.uso).toFixed(4) : '?'}`);   // nunca lo pedido ni lo creado
        const pon = set => R.pon(c.usuario, c._id, { ...set, turno: null }, { turno: c.turno });   // si ya la tomó otro o la borraron, esto no escribe
        // Sin cupo de IA espera y sigue donde iba. Mientras la IA descansa, reintentar no manda ninguna petición (llm.js). Si lo que no contestó
        // fue la Wikipedia, dos veces más y se entrega con el aviso: no se queda dando vueltas
        const cortes = (c.cortes || 0) + (r.porFuente ? 1 : 0);
        if ((!r.ok && r.motivo === 'SIN_IA' || r.cortada && cortes <= 2) && c.intentos < INTENTOS) return pon({ hasta: new Date(Date.now() + ESPERAS[c.intentos - 1]), cortes, trabajo: { ...c.trabajo, ...(r.sigue ? { sigue: r.sigue } : {}) } });
        if (cambio) {
            const id = c.trabajo.bolsa, sin = set => pon(set).then(si => (si ? cobra(c.usuario, id, r, false) : null));
            if (!r.ok) return sin({ estado: 'lista', trabajo: null, cambio: '', aviso: `${r.veto?.decir || (r.motivo === 'SIN_IA' ? FRASE.SIN_IA : 'No me salió ese cambio.')} La dejé como estaba.` });
            const d = H.cambios(c.leer, r.leer); if (!d.quitadas.length && !d.puestas.length) return sin({ estado: 'lista', trabajo: null, cambio: '', aviso: 'No encontré qué cambiar. Dímelo con otras palabras.' });
            return pon({ estado: 'lista', trabajo: null, version: (c.version || 1) + 1, ...datos(r), cambio: d.decir, aviso: '', hayAntes: true, antes: { json: c.json, titulo: c.titulo, voz: c.voz, leer: c.leer, faltan: c.faltan, piezas: c.piezas, nombre: c.nombre, laminas: c.laminas } }).then(si => (si ? cobra(c.usuario, id, r, true) : null));
        }
        const quedo = await pon(r.ok ? { estado: 'lista', trabajo: null, version: 1, ...datos(r) } : { estado: 'fallo', trabajo: null, error: r.veto?.decir || FRASE[r.motivo] || FRASE.NO_SALIO });
        if (quedo) await cobra(c.usuario, c.bolsa, r, r.ok);
        if (quedo && !r.ok) await R.suma(c.usuario, grupo(c.clase), -1);   // la que no salió no se cuenta
    }
    let activas = 0;
    async function mover() {
        while (activas < A_LA_VEZ) {
            activas++; let c = null; try { c = await R.toma(PRESTADA); } catch (e) { logger.error(`[creaciones] fila: ${e.message}`); }
            if (!c) { activas--; return; }
            trabajar(c).catch(e => logger.error(`[creaciones] ${e.message}`)).finally(() => { activas--; mover(); });
        }
    }
    const reloj = setInterval(mover, 15e3); reloj.unref?.(); setImmediate(mover);   // al arrancar retoma lo que quedó a medias

    app.get('/creaciones', verificarToken, h(async req => {
        const [p, m, d] = await Promise.all(['pagina', 'modelo', 'word'].map(k => no(req, k)));
        return { creaciones: (await R.lista(req.usuario)).map(c => publica(c)), puede: { pagina: !p, modelo: !m, documento: !d }, llevas: await R.cuenta(req.usuario), topes: req.nexa?.sinLimites || Bolsa.activa() ? null : MES };
    }));
    app.post('/creaciones', verificarToken, h(async (req, res) => {
        const { clase, id } = req.body || {}, pedido = typeof req.body?.pedido === 'string' ? req.body.pedido.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
        if (typeof clase !== 'string' || !Object.hasOwn(FUNCION, clase)) throw new Fallo(400, 'CLASE', 'No sé hacer eso.'); if (!esPedido(id)) throw new Fallo(400, 'SIN_ID', 'Falta el número del pedido.');
        if (pedido.length < 3) throw new Fallo(400, 'SIN_PEDIDO', '¿De qué la hago?'); if (pedido.length > MAX_PEDIDO) throw new Fallo(400, 'LARGO', 'Eso es muy largo. Dímelo más corto.');
        const x = await no(req, clase); if (x) { const { status, ...cuerpo } = x; return void res.status(status).json(cuerpo); }
        const veto = H.noVa(clase, pedido); if (veto) throw new Fallo(422, 'NO_VA', veto.decir);
        const g = grupo(clase), llevas = await R.cuenta(req.usuario); if (!req.nexa.sinLimites && !Bolsa.activa() && (llevas[g] || 0) >= MES[g]) throw new Fallo(429, 'TOPE_MES', `Ya usaste ${g === 'modelo' ? 'tus 30 modelos' : g === 'pagina' ? 'tus 100 páginas' : 'tus 100 documentos'} de este mes.`);
        const ahora = new Date(), { nueva, c } = await R.nueva({ _id: G.id(), usuario: req.usuario, pedidoId: id, clase, pedido, estado: 'creando', trabajo: { que: 'crear' }, hasta: Bolsa.activa() ? new Date(+ahora + 20e3) : ahora, intentos: 0, creado: ahora, cambiado: ahora, vence: G.dentro(G.DIAS) });
        if (nueva) { try { await gasto(req); const b = await aparta(req, clase); if (Bolsa.activa()) await R.pon(req.usuario, c._id, { bolsa: b, hasta: new Date() }); } catch (e) { await R.borra(req.usuario, c._id); throw e; } await R.suma(req.usuario, g, 1); mover(); }
        return { creacion: publica(c, true) };
    }));
    app.delete('/creaciones', verificarToken, h(async req => { const l = await R.lista(req.usuario), borradas = await R.borraTodo(req.usuario); await Promise.all(l.map(devuelveLo)); return { borradas }; }));
    app.get('/creaciones/:id', verificarToken, h(async req => ({ creacion: publica(await mia(req), true) })));
    app.delete('/creaciones/:id', verificarToken, h(async req => { const c = await mia(req); if (await R.borra(req.usuario, req.params.id)) await devuelveLo(c); }));
    app.post('/creaciones/:id/cambiar', verificarToken, h(async (req, res) => {
        const c = lista(await mia(req)), cambio = typeof req.body?.cambio === 'string' ? req.body.cambio.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 600) : ''; if (cambio.length < 2) throw new Fallo(400, 'SIN_CAMBIO', '¿Qué le cambio?');
        const x = await no(req, c.clase); if (x) { const { status, ...cuerpo } = x; return void res.status(status).json(cuerpo); }
        const veto = H.noVa(c.clase, cambio); if (veto) throw new Fallo(422, 'NO_VA', veto.decir); if ((c.version || 1) > CAMBIOS) throw new Fallo(429, 'MUCHOS_CAMBIOS', 'Ya van muchos cambios en esta. Pídeme una nueva.');
        await gasto(req); const b = await aparta(req, c.clase, true);
        if (!(await R.pon(req.usuario, c._id, { estado: 'creando', trabajo: { que: 'cambiar', cambio, ...(b ? { bolsa: b } : {}) }, hasta: new Date(), intentos: 0, cambio: '', aviso: '' }, { estado: 'lista' }))) { await cobra(req.usuario, b, {}, false); throw new Fallo(409, 'OCUPADA', 'Todavía estoy con el cambio de antes.'); }
        mover(); return { creacion: publica({ ...c, estado: 'creando', intentos: 0, cambio: '', aviso: '', cambiado: new Date() }, true) };
    }));
    app.post('/creaciones/:id/deshacer', verificarToken, h(async req => {
        const c = lista(await mia(req)); if (!c.antes) throw new Fallo(409, 'SIN_ANTES', 'No hay nada que deshacer.');
        if (!(await R.pon(req.usuario, c._id, { ...c.antes, antes: null, hayAntes: false, cambio: 'Quedó como estaba antes del último cambio.', aviso: '', version: (c.version || 1) + 1 }, { estado: 'lista' }))) throw new Fallo(409, 'OCUPADA', 'Espera a que termine el cambio.');
        return { creacion: publica(await mia(req), true) };
    }));
    app.post('/creaciones/:id/compartir', verificarToken, h(async req => {
        const c = lista(await mia(req)), si = req.body?.si; if (typeof si !== 'boolean') throw new Fallo(400, 'DATOS', 'Falta decir si la comparto.'); if (si && grupo(c.clase) === 'documento') throw new Fallo(400, 'ES_ARCHIVO', 'Los documentos se envían como archivo.');
        if (si && c.compartida?.oculta) throw new Fallo(403, 'REPORTADA', 'Esa la reportaron y su enlace quedó cerrado.');
        if (!si || !c.compartida?.token) await R.pon(req.usuario, c._id, { compartida: si ? { token: crypto.randomBytes(16).toString('base64url'), desde: new Date() } : c.compartida?.oculta ? { oculta: true } : null });
        return { creacion: publica(await mia(req), true) };
    }));
    const manda = (req, res, html, extra = {}) => { const b = Buffer.from(html); res.set({ ...V.CABECERAS, 'Cache-Control': 'private, no-store', Vary: 'Accept-Encoding', ...extra }); res.removeHeader('X-Frame-Options'); if (/\bgzip\b/.test(req.get('accept-encoding') || '')) { res.set('Content-Encoding', 'gzip'); return res.send(zlib.gzipSync(b)); } return res.send(b); };
    app.get('/creaciones/:id/vista', verificarToken, h(async (req, res) => { const c = lista(await mia(req)), t = V.html(c, { tema: req.query.tema === 'claro' ? 'claro' : 'oscuro', vence: fecha(c.vence) }); if (!t) throw new Fallo(409, 'NO_LISTA', 'Esa no se puede mostrar.'); manda(req, res, t); }));
    app.get('/creaciones/:id/archivo', verificarToken, h(async (req, res) => {
        const c = lista(await mia(req)); if (grupo(c.clase) !== 'documento') throw new Fallo(400, 'SIN_ARCHIVO', 'Esa se ve en pantalla, no es un archivo.');
        const r = await H.documento(c.clase, c.json); if (!r.ok) throw new Fallo(409, 'NO_LISTA', 'Ese archivo no se pudo armar.');
        res.set({ 'Content-Type': r.mime, 'Content-Disposition': `attachment; filename="documento.${r.ext}"; filename*=UTF-8''${encodeURIComponent(r.nombre).replace(/['()*]/g, x => '%' + x.charCodeAt(0).toString(16).toUpperCase())}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).send(r.datos);
    }));

    // ── Con el enlace: sin sesión, sin nombre de quien la hizo ──
    const topeC = async (req, res, next) => ((await Limites.permitir(`creaciones-enlace:${huella(req)}`, [[60e3, 60]])) ? next() : res.status(429).type('text/plain').send('Muy rápido. Espera un momento.'));
    const huella = req => crypto.createHash('sha256').update(`creaciones|${req.ip}`).digest('hex').slice(0, 24);
    // Referrer-Policy: con «no-referrer» el navegador manda «Origin: null» al enviar el formulario y el CORS de index.js lo rechaza
    const suelta = (res, status, t, d, mas = '') => res.status(status).set({ ...V.CABECERAS, 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", 'Cache-Control': 'no-store' }).send(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t}</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#09090B;color:#F4F1EC;font:400 18px/1.5 system-ui,sans-serif}h1{font-size:30px;margin:0 0 8px}p{max-width:34ch;color:#b3ada4;margin:0 0 20px}button{font:inherit;font-weight:500;border:0;border-radius:99px;padding:14px 28px;background:#F4F1EC;color:#09090B}</style><main><h1>${t}</h1><p>${d}</p>${mas}</main></html>`);
    const conToken = async req => { const c = esToken(req.params.token) ? await R.porToken(req.params.token) : null; return c?.json && !c.compartida.oculta ? c : null; };
    const NO_ESTA = ['Esta ya no está', 'Se borran solas a los 7 días, o quien la hizo cerró el enlace.'];
    app.get('/c/:token', topeC, h(async (req, res) => { const c = await conToken(req); if (!c) return suelta(res, 404, ...NO_ESTA); const t = V.html(c, { vence: fecha(c.vence), pie: `<p><a href="/c/${c.compartida.token}/reportar" rel="nofollow">Reportar</a></p>` }); return t ? manda(req, res, t) : suelta(res, 404, ...NO_ESTA); }));
    app.get('/c/:token/reportar', topeC, h(async (req, res) => (await conToken(req) ? suelta(res, 200, '¿La reportas?', 'Úsalo si engaña, pide datos, ofende o muestra algo que no debería estar aquí.', '<form method="post"><button>Sí, reportarla</button></form>') : suelta(res, 404, ...NO_ESTA))));
    app.post('/c/:token/reportar', topeC, h(async (req, res) => {
        const c = await conToken(req); if (!c) return suelta(res, 404, ...NO_ESTA); const n = await R.reporta(c._id, huella(req)); logger.warn(`[creaciones] reporte ${n} sobre ${c._id} (${c.clase})`);
        if (n >= OCULTAR_CON) await R.pon(c.usuario, c._id, { compartida: { oculta: true } }); return suelta(res, 200, 'Gracias', 'Ya quedó reportada. La revisamos.');
    }));
    logger.info('[creaciones] páginas, modelos 3D y documentos encendidos');
    return true;
}
/** Lo que dice al avisar. Nunca «perfecto»: o pasó la revisión, o qué no logró. */
const vozDe = c => { const v = c.voz || '', m = c.sinLograr || []; if (!m.length) return v; const q = m[0].replace(/\s*(Apóyala|Acórtal[ao]|Llénala|Quítala|Usa los|Desarróllala|Sepárala|Máximo)[^]*$/, '').trim(); return `${v} La revisé ${c.revisada} ${c.revisada === 1 ? 'vez' : 'veces'} y algo no me quedó bien: ${q[0].toLowerCase()}${q.slice(1)}`.trim(); };
const fecha = d => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(new Date(d));
module.exports = { registrar, encendida, MES, ESPERAS };
