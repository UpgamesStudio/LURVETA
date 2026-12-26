/**
 * ══════════════════════════════════════════════════════════════════
 *  adminNexus.js — Nexa como asistente profesional del panel admin
 *
 *  GET  /admin/nexus/briefing  → qué necesita atención ahora mismo:
 *       acciones priorizadas (reglas sobre datos reales) + un resumen
 *       redactado por Nexa. Cada admin solo ve las áreas de su rol.
 *  POST /admin/nexus/chat      → pregunta libre ("¿qué reviso primero?",
 *       "¿cómo va @usuario?", "¿hay fraude?"). Nexa responde con los
 *       datos del panel que ese admin puede ver; si no hay IA, responde
 *       con el resumen por reglas.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const Derechos = require('../modulos/derechos');
const Reparto = require('../modulos/reparto');
const mongoose = require('mongoose');
const llm = require('../modulos/nexus/llm');
const buscador = require('../modulos/nexus/buscador');
const Limites = require('../modulos/limites');

const H = 3600e3, D = 24 * H;
// Los mismos nombres del menú del panel (admin/index.html → NAV), con lo que se hace en cada una. test/adminNexus.test.js avisa si dejan de coincidir
const SECCIONES = {
    'Inicio': 'lo pendiente y las cifras del día', 'Métricas': 'visitas, búsquedas y retención', 'Empresa': 'ingresos, costos, caja y respaldo (solo el dueño)', 'Informes': 'el registro de cada mes',
    'Pagos y retiros': 'retiros de los creadores', 'Economía y ventas': 'ventas, Lurs y planes', 'Tienda y misiones de Lurs': 'precios en Lurs y misiones', 'Tarjetas': 'tarjetas de cobro de los usuarios',
    'Usuarios': 'cuentas, suspensiones y saldos', 'Reportes': 'lo que denuncia la comunidad', 'Comentarios': 'borrar comentarios', 'Moderación y seguridad': 'lo que se quitó solo e incidentes', 'Anuncios y correo': 'mensajes a la comunidad',
    'Revisión': 'aprobar o rechazar publicaciones', 'Publicaciones': 'todo lo publicado', 'Videos': 'los videos publicados', 'Verificación': 'nombres de juegos comerciales', 'Blogs y NEW': 'blogs de los usuarios',
    'Buscador Nexa': 'buscar en la web', 'Academy': 'cursos', 'Nexa · Agente': 'las decisiones que Nexa dejó y su reglamento', 'Business': 'espacios de empresas',
    'Diagnóstico': 'estado de los servicios', 'Equipo y roles': 'ayudantes del panel (solo el dueño)', 'Auditoría': 'registro de acciones (solo el dueño)', 'Guía del panel': 'ayuda',
};
/** Reglas de la economía para Nexa, leídas de donde las usa el servidor: si cambian allí, cambian aquí. */
function reglasEconomia() {
    const pct = v => `${Math.round(v * 100)} %`, r = Reparto.publico();
    const planes = {};
    for (const p of require('./tienda').PLANES) (planes[p.avanzado ? 'Avanzado' : 'Premium'] ||= []).push(p.dias);
    return `Economía: los usuarios compran Lurs con tarjeta (Mercado Pago) o PayPal y los gastan en apoyos a creadores, mensajes de Nexa y destacar publicaciones. En los apoyos el creador recibe el ${pct(r.regalos)} y Lurveta el ${pct(1 - r.regalos)}; la comisión de la pasarela la paga el cliente. `
        + `Descargar es gratis y no paga a nadie: Lurveta no muestra publicidad. SOLO lo ganado por un creador se retira como dinero; los Lurs comprados o regalados, nunca. `
        + `Planes de pago único, sin renovación automática: ${Object.entries(planes).map(([n, d]) => `${n} (${d.join(', ')} días)`).join(' y ')}. Premium da ${Derechos.nexaPremiumTexto()}, no es ilimitado. `
        + 'Ya no existen los lives, el Super Chat ni la tienda de estilo del perfil: no los menciones.';
}
const UC_USD = require('../modulos/live').MONEDA_USD;
const escRegex = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cant = (n, uno, varios) => `${n} ${+n === 1 ? uno : varios}`;
const pub = n => cant(n, 'publicación', 'publicaciones');

// ── Acciones priorizadas (reglas, sin IA) ────────────────────
function acciones(d) {
    const a = [], add = (prioridad, icono, texto, vista) => a.push({ prioridad, icono, texto, vista });
    const r = d.revision, rp = d.reportes, p = d.pagos, u = d.usuarios, c = d.comentarios, e = d.equipo, s = d.sistema;
    if (r?.vencenEnMenosDe12h) add('alta', '⏳', `${pub(r.vencenEnMenosDe12h)} en revisión ${r.vencenEnMenosDe12h === 1 ? 'vence en menos de 12 h y se marcará como caída' : 'vencen en menos de 12 h y se marcarán como caídas'}`, 'revn');
    if (r?.nexusRecomiendaRechazar) add('alta', '⛔', `Nexa recomienda rechazar ${pub(r.nexusRecomiendaRechazar)} en revisión`, 'revn');
    if (rp?.conReportesDeMalware) add('alta', '🛡️', `${pub(rp.conReportesDeMalware)} ${rp.conReportesDeMalware === 1 ? 'tiene' : 'tienen'} reportes de malware`, 'reportes');
    if (p?.deUsuariosEnListaNegra?.length) add('alta', '🚫', `Hay pagos pendientes de usuarios en lista negra: ${p.deUsuariosEnListaNegra.map(x => '@' + x).join(', ')}`, 'pays');
    if (p?.pendientes) add(p.masAntiguoHaceDias >= 3 ? 'alta' : 'media', '💰', `${cant(p.pendientes, 'pago pendiente', 'pagos pendientes')} por US$${p.totalPendienteUSD}${p.masAntiguoHaceDias ? ` (el más antiguo, hace ${cant(p.masAntiguoHaceDias, 'día', 'días')})` : ''}`, 'pays');
    if (e?.intentosBloqueados24h?.length) add('alta', '🔐', `Intentos bloqueados del equipo en 24 h: ${e.intentosBloqueados24h.map(x => `@${x.admin} (${x.intentos})`).join(', ')}`, 'audit');
    if (u?.alertasFraudeGraves) add('alta', '🚨', `${cant(u.alertasFraudeGraves, 'alerta', 'alertas')} de fraude grave sin revisar`, 'usrs');
    if (d.economia?.revisionesPrioritariasPendientes) add(d.economia.prioritariasCercaDe24h ? 'alta' : 'media', '⚡', `${pub(d.economia.revisionesPrioritariasPendientes)} con revisión prioritaria pagada${d.economia.prioritariasCercaDe24h ? ` (${d.economia.prioritariasCercaDe24h} a punto de cumplir 24 h: si no se revisan se devuelven los Lurs)` : ''}`, 'revn');
    if (d.economia?.contracargosOReembolsos7d) add('alta', '↩️', `${cant(d.economia.contracargosOReembolsos7d, 'compra reembolsada', 'compras reembolsadas')} o con contracargo en 7 días: revisa ${d.economia.contracargosOReembolsos7d === 1 ? 'esa cuenta (queda' : 'esas cuentas (quedan'} en lista negra)`, 'econ');
    // Cada publicación se cuenta una sola vez, aunque Nexa la haya mirado varias veces o haya dudado
    const porDecidir = d.agente?.publicacionesPorDecidir, dudas = d.agente?.deEsasNoEstuvoSegura;
    if (porDecidir) add(dudas ? 'alta' : 'media', '✦', `Nexa te dejó ${pub(porDecidir)} para decidir${dudas ? dudas === porDecidir ? ': no estuvo segura' : ` (en ${dudas} no estuvo segura)` : ''}`, 'nxagente');
    if (r?.enRevision) add('media', '📥', `${pub(r.enRevision)} en Revisión${r.sinAnalizar ? `, ${r.sinAnalizar === r.enRevision ? '' : r.sinAnalizar + ' '}sin el análisis de Nexa` : ''}`, 'revn');
    if (r?.nexusRecomiendaAprobar) add('media', '✅', `Nexa recomienda aprobar ${pub(r.nexusRecomiendaAprobar)} en revisión`, 'revn');
    if (rp?.publicacionesReportadas) add('media', '🚩', `${pub(rp.publicacionesReportadas)} con reportes de usuarios`, 'reportes');
    if (u?.ipsConVariasCuentasNuevas?.length) add('media', '🕵️', `${cant(u.ipsConVariasCuentasNuevas.length, 'IP creó', 'IP crearon')} 3 o más cuentas esta semana (posibles multicuentas)`, 'usrs');
    if (c?.conEnlaces24h) add('baja', '💬', `${cant(c.conEnlaces24h, 'comentario', 'comentarios')} con enlaces en las últimas 24 h (posible spam)`, 'comt');
    if (s && s.iaNexus !== 'en línea') add('media', '⚙️', `La IA de Nexa está ${s.iaNexus}: revisa GROQ_API_KEY en Railway`, 'api');
    const orden = { alta: 0, media: 1, baja: 2 };
    return a.sort((x, y) => orden[x.prioridad] - orden[y.prioridad]);
}

function registrar(app, { verificarAdmin, Juego, Usuario, Comentario, Pago, logger }) {
    const puede = (adm, p) => adm.rol === 'owner' || (adm.permisos || []).includes(p);
    const algun = (adm, ps) => ps.some(p => puede(adm, p));

    // ── Datos del panel que este admin puede ver ─────────────────
    async function recopilar(adm) {
        const ahora = Date.now(), datos = {}, tareas = [];
        if (algun(adm, ['revision', 'contenido'])) tareas.push((async () => {
            const enRev = { status: { $ne: 'rechazado' }, $or: [{ linkStatus: 'revision' }, { status: { $in: ['pendiente', 'pending'] } }] };
            const [total, iaRechazar, iaAprobar, sinAnalizar, vencen, reportadas, malware, topRep] = await Promise.all([
                Juego.countDocuments(enRev),
                Juego.countDocuments({ ...enRev, 'analisisIA.decision': 'rechazar' }),
                Juego.countDocuments({ ...enRev, 'analisisIA.decision': 'aprobar' }),
                Juego.countDocuments({ ...enRev, analisisIA: { $exists: false } }),
                Juego.countDocuments({ status: 'aprobado', linkStatus: 'revision', updatedAt: { $lte: new Date(ahora - 36 * H) } }),
                Juego.countDocuments({ reportes: { $gt: 0 }, status: { $ne: 'rechazado' } }),
                Juego.countDocuments({ 'reportesDesglose.malware': { $gt: 0 }, status: { $ne: 'rechazado' } }),
                Juego.find({ reportes: { $gt: 0 }, status: { $ne: 'rechazado' } }).sort({ reportes: -1 }).limit(3).select('title usuario reportes').lean(),
            ]);
            datos.revision = { enRevision: total, nexusRecomiendaRechazar: iaRechazar, nexusRecomiendaAprobar: iaAprobar, sinAnalizar, vencenEnMenosDe12h: vencen };
            datos.reportes = { publicacionesReportadas: reportadas, conReportesDeMalware: malware, masReportadas: topRep.map(j => ({ titulo: j.title, autor: j.usuario, reportes: j.reportes })) };
        })());
        // Nexa como agente (etapa 1, observador): lo que decidió y nadie ha revisado todavía
        if (algun(adm, ['revision', 'contenido'])) tareas.push(require('../modulos/nexus/agente').resumen(7).then(r => { datos.agente = { decisiones7d: r.total, publicacionesPorDecidir: r.publicacionesPendientes, deEsasNoEstuvoSegura: r.publicacionesDudosas, aciertoPct: r.acierto, accionesHechas: r.ejecutadas, deshechas: r.deshechas }; }).catch(() => {}));
        if (puede(adm, 'comentarios')) tareas.push((async () => {
            const desde = new Date(ahora - D);
            const [hoy, conEnlace] = await Promise.all([
                Comentario.countDocuments({ fecha: { $gte: desde } }),
                Comentario.countDocuments({ fecha: { $gte: desde }, texto: /https?:\/\//i }),
            ]);
            datos.comentarios = { ultimas24h: hoy, conEnlaces24h: conEnlace };
        })());
        if (algun(adm, ['usuarios', 'sanciones'])) tareas.push((async () => {
            const [nuevos24, nuevos7, suspendidos, listaNegra, ipsRepetidas, fraude] = await Promise.all([
                Usuario.countDocuments({ fecha: { $gte: new Date(ahora - D) } }),
                Usuario.countDocuments({ fecha: { $gte: new Date(ahora - 7 * D) } }),
                Usuario.countDocuments({ suspendido: true }),
                Usuario.countDocuments({ listaNegraAdmin: true }),
                Usuario.aggregate([
                    { $match: { fecha: { $gte: new Date(ahora - 7 * D) }, registrationIP: { $nin: ['', null] } } },
                    { $group: { _id: '$registrationIP', n: { $sum: 1 }, cuentas: { $push: '$usuario' } } },
                    { $match: { n: { $gte: 3 } } }, { $sort: { n: -1 } }, { $limit: 5 },
                ]),
                mongoose.models.SuspiciousActivity
                    ? mongoose.models.SuspiciousActivity.countDocuments({ revisado: false, severidad: { $in: ['high', 'critical'] } })
                    : Promise.resolve(0),
            ]);
            datos.usuarios = { nuevos24h: nuevos24, nuevos7d: nuevos7, suspendidos, enListaNegra: listaNegra,
                ipsConVariasCuentasNuevas: ipsRepetidas.map(g => ({ cuentas: g.n, usuarios: g.cuentas.slice(0, 5) })), alertasFraudeGraves: fraude };
        })());
        if (puede(adm, 'finanzas')) tareas.push((async () => {
            const pend = await Pago.find({ estado: 'pendiente' }).select('usuario monto fecha').sort({ fecha: 1 }).lean();
            const negros = pend.length ? await Usuario.find({ usuario: { $in: pend.map(p => p.usuario) }, listaNegraAdmin: true }).select('usuario').lean() : [];
            datos.pagos = { pendientes: pend.length, totalPendienteUSD: +pend.reduce((a, p) => a + (p.monto || 0), 0).toFixed(2),
                masAntiguoHaceDias: pend[0] ? Math.floor((ahora - new Date(pend[0].fecha)) / D) : 0, deUsuariosEnListaNegra: negros.map(u => u.usuario) };
        })());
        // Economía Lurs (ventas con dinero, Premium, circulación y contracargos)
        if (algun(adm, ['finanzas', 'estadisticas']) && mongoose.models.LiveTx) tareas.push((async () => {
            const LiveTx = mongoose.models.LiveTx, ahoraD = new Date(ahora);
            const conDinero = { estado: { $ne: 'revertida' }, tipo: { $in: ['compra', 'plan', 'acceso', 'business'] }, metodo: { $nin: ['upcoins', 'monedas', 'saldo', 'pase'] }, $or: [{ tipo: { $ne: 'acceso' } }, { monedas: 0 }] };
            const [v30, circ, premium, vencen, revertidas7, prioritarias] = await Promise.all([
                LiveTx.aggregate([{ $match: { ...conDinero, fecha: { $gte: new Date(ahora - 30 * D) } } }, { $group: { _id: '$tipo', n: { $sum: 1 }, usd: { $sum: '$usd' } } }]),
                Usuario.aggregate([{ $group: { _id: null, compradas: { $sum: '$monedas' }, ganadasUsd: { $sum: '$saldo' } } }]),
                Usuario.countDocuments({ planHasta: { $gt: ahoraD } }),
                Usuario.countDocuments({ planHasta: { $gt: ahoraD, $lte: new Date(ahora + 3 * D) } }),
                LiveTx.countDocuments({ estado: 'revertida', fecha: { $gte: new Date(ahora - 7 * D) } }),
                // Revisión prioritaria pagada: si pasan 24 h sin revisar se devuelven los Lurs
                Juego.find({ status: { $in: ['pendiente', 'pending'] }, prioridadDesde: { $ne: null }, prioridadReembolso: { $ne: true } }).select('prioridadDesde').lean(),
            ]);
            const c = circ[0] || {};
            datos.economia = { valorUC_USD: UC_USD, ventasConDinero30d: Object.fromEntries(v30.map(x => [x._id === 'compra' ? 'paquetesUC' : x._id === 'plan' ? 'premium' : x._id === 'business' ? 'business' : 'accesoDirecto', { ventas: x.n, usd: +x.usd.toFixed(2) }])),
                ingresos30dUSD: +v30.reduce((a, x) => a + x.usd, 0).toFixed(2), lursEnLasCuentasCompradosORegalados: Math.floor(c.compradas || 0),
                ucGanadosPorCreadores: Math.floor((c.ganadasUsd || 0) / UC_USD + 1e-6), deudaRetirableUSD: +(c.ganadasUsd || 0).toFixed(2),
                premiumActivos: premium, premiumVencenEn3Dias: vencen, contracargosOReembolsos7d: revertidas7,
                revisionesPrioritariasPendientes: prioritarias.length, prioritariasCercaDe24h: prioritarias.filter(j => ahora - new Date(j.prioridadDesde) > 18 * H).length };
        })());
        if (puede(adm, 'estadisticas')) tareas.push((async () => {
            const [items24, items7, topSemana, descargas] = await Promise.all([
                Juego.countDocuments({ createdAt: { $gte: new Date(ahora - D) } }),
                Juego.countDocuments({ createdAt: { $gte: new Date(ahora - 7 * D) } }),
                Juego.aggregate([{ $match: { status: 'aprobado' } }, { $group: { _id: '$usuario', d: { $sum: '$descargasEfectivas' } } }, { $sort: { d: -1 } }, { $limit: 3 }]),
                Juego.aggregate([{ $group: { _id: null, d: { $sum: '$descargasEfectivas' } } }]),
            ]);
            datos.actividad = { publicaciones24h: items24, publicaciones7d: items7, descargasTotales: descargas[0]?.d || 0, topCreadores: topSemana.map(t => ({ usuario: t._id, descargas: t.d })) };
        })());
        if (adm.rol === 'owner') tareas.push((async () => {
            const AdminLog = mongoose.models.AdminLog;
            if (!AdminLog) return;
            const desde = new Date(ahora - D);
            const [bloqueos, acciones, pausados, miembros] = await Promise.all([
                AdminLog.aggregate([{ $match: { fecha: { $gte: desde }, accion: /^BLOQUEADO/ } }, { $group: { _id: '$admin', n: { $sum: 1 } } }]),
                AdminLog.countDocuments({ fecha: { $gte: desde }, accion: { $not: /^(LOGIN|LOGOUT|BLOQUEADO)/ } }),
                Usuario.countDocuments({ adminRol: { $nin: ['', null] }, adminPausado: true }),
                Usuario.countDocuments({ adminRol: { $nin: ['', null] } }),
            ]);
            datos.equipo = { accionesUltimas24h: acciones, intentosBloqueados24h: bloqueos.map(b => ({ admin: b._id, intentos: b.n })), miembrosPausados: pausados, miembros };
        })());
        if (puede(adm, 'sistema')) tareas.push((async () => {
            const p = await llm.ping();
            const e = llm.estado();
            datos.sistema = { iaNexus: p.ok ? 'en línea' : `sin conexión (${p.error})`, modelosIA: p.modelosDisponibles || [], respuestasIAOk: e.ok, fallosIA: e.fallos, ultimoErrorIA: e.ultimoError, modelosIANoDisponibles: p.modelosNoDisponibles || [], fallosIAPorTipo: e.porTipo, latenciaIA: { p50ms: e.p50ms, p95ms: e.p95ms }, nexa: require('../modulos/nexus/cerebro').estadisticas(), emailConfigurado: !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)) };
        })());
        await Promise.all(tareas.map(t => t.catch(e => logger.warn(`[adminNexus] ${e.message}`))));
        return datos;
    }

    const ROL_TXT = { owner: 'dueño de Lurveta' };
    const sistemaBase = adm => `Eres Nexa, el asistente de administración de Lurveta (plataforma de mods, juegos indie, apps, software y videos con una sola moneda: Lurs, 1 Lur = US$0,02).
${reglasEconomia()}
Hablas con @${adm.usuario}, ${ROL_TXT[adm.rol] || `sub-administrador (${adm.rolNombre || adm.rol})`} con permisos: ${adm.rol === 'owner' ? 'todos' : (adm.permisos || []).join(', ')}.
Responde SIEMPRE en español, como un analista profesional: directo, con cifras concretas y prioridades claras. Usa viñetas cortas cuando ayuden.
Usa SOLO los datos que te doy (son reales y actuales). Si algo no está en los datos o no es de su área, dilo y sugiere dónde mirarlo. No inventes cifras ni nombres, ni consecuencias que no estén en los datos (sanciones, penalizaciones, multas o plazos).
Cuando recomiendes una acción, nombra la sección del panel donde se hace. Secciones: ${Object.entries(SECCIONES).map(([n, q]) => `${n} (${q})`).join('; ')}.
Las decisiones finales son del administrador: recomienda, no ordenes.`;

    // ── Briefing ─────────────────────────────────────────────────
    const cacheBriefing = new Map();   // clave de permisos → { t, data }
    app.get('/admin/nexus/briefing', verificarAdmin, async (req, res) => {
        try {
            const adm = req.admin;
            const clave = adm.rol === 'owner' ? 'owner' : [...(adm.permisos || [])].sort().join(',');
            const c = cacheBriefing.get(clave);
            if (c && req.query.forzar !== '1' && Date.now() - c.t < 10 * 60e3) return res.json({ success: true, ...c.data, cache: true });
            const datos = await recopilar(adm);
            const lista = acciones(datos);
            let resumen = null, fuente = null;
            const ia = await llm.texto(sistemaBase(adm) + '\n\nRedacta un BRIEFING de 3 o 4 frases para empezar el turno: estado general, lo más urgente y por dónde empezar. Sin saludos largos ni listas.',
                [{ role: 'user', content: `DATOS DEL PANEL (JSON):\n${JSON.stringify(datos)}\n\nACCIONES DETECTADAS:\n${lista.map(x => `- [${x.prioridad}] ${x.texto}`).join('\n') || '- Nada urgente'}` }],
                { maxTokens: 350, temperatura: 0.3 }).catch(() => null);
            if (ia) { resumen = ia.texto; fuente = ia.fuente; }
            else resumen = lista.length
                ? `Hay ${cant(lista.filter(x => x.prioridad === 'alta').length, 'asunto urgente', 'asuntos urgentes')} y ${lista.length} en total. Empieza por: ${lista[0].texto.charAt(0).toLowerCase() + lista[0].texto.slice(1)}.`
                : 'Todo en orden: no hay nada pendiente en tus áreas ahora mismo.';
            const data = { acciones: lista, resumen, fuente, datos, generado: new Date() };
            cacheBriefing.set(clave, { t: Date.now(), data });
            res.json({ success: true, ...data, cache: false });
        } catch (e) {
            logger.error(`[nexus briefing] ${e.message}`);
            res.status(500).json({ success: false, error: 'Nexa no pudo preparar el briefing' });
        }
    });

    // ── Chat ─────────────────────────────────────────────────────
    app.post('/admin/nexus/chat', verificarAdmin, async (req, res) => {
        try {
            const adm = req.admin;
            const mensaje = String(req.body?.mensaje || '').trim().slice(0, 1500);
            if (!mensaje) return res.status(400).json({ success: false, error: 'Escribe tu pregunta' });
            const historial = (Array.isArray(req.body?.historial) ? req.body.historial : []).slice(-8)
                .filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
                .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));

            const datos = await recopilar(adm);
            const extra = {};
            // @usuarios mencionados → ficha resumida (si su rol puede ver usuarios)
            const handles = [...new Set((mensaje.match(/@([a-z0-9_.-]{3,20})/gi) || []).map(h => h.slice(1).toLowerCase()))].slice(0, 3);
            if (handles.length && algun(adm, ['usuarios', 'sanciones', 'finanzas'])) {
                extra.usuariosMencionados = await Promise.all(handles.map(async h => {
                    const u = await Usuario.findOne({ usuario: h }).select('usuario fecha verificadoNivel saldo monedas planId planHasta iaCreditos cobro.resumen descargasTotales listaNegraAdmin suspendido emailVerificado listaSeguidores ultimoLogin adminRol').lean();
                    if (!u) return { usuario: h, existe: false };
                    const [pubs, caidas, rechazadas] = await Promise.all([
                        Juego.countDocuments({ usuario: h }), Juego.countDocuments({ usuario: h, linkStatus: 'caido' }), Juego.countDocuments({ usuario: h, status: 'rechazado' })]);
                    return { usuario: u.usuario, registro: u.fecha, verificacion: u.verificadoNivel, ...(puede(adm, 'finanzas') ? { lursEnCuentaCompradosORegalados: Math.floor(u.monedas || 0), ucGanadosRetirables: Math.floor((u.saldo || 0) / UC_USD + 1e-6), ganadoUSD: u.saldo || 0, metodoCobro: u.cobro?.resumen || '' } : { upcoins: 'sin permiso' }),
                        premiumHasta: Derechos.premiumHasta(u), creditosNexus: u.iaCreditos || 0, descargas: u.descargasTotales,
                        seguidores: (u.listaSeguidores || []).length, publicaciones: pubs, caidas, rechazadas, listaNegra: !!u.listaNegraAdmin, suspendido: !!u.suspendido,
                        emailVerificado: !!u.emailVerificado, ultimaActividad: u.ultimoLogin, esEquipo: !!u.adminRol };
                }));
            }
            // "títulos entre comillas" → publicaciones que coinciden
            const titulos = [...mensaje.matchAll(/["“«]([^"”»]{3,80})["”»]/g)].map(m => m[1]).slice(0, 2);
            if (titulos.length && algun(adm, ['revision', 'contenido'])) {
                extra.publicacionesMencionadas = (await Promise.all(titulos.map(t => Juego.find({ title: { $regex: escRegex(t), $options: 'i' } })
                    .select('title usuario status linkStatus reportes descargasEfectivas createdAt analisisIA.decision analisisIA.resumen').limit(3).lean()))).flat();
            }

            const contexto = `DATOS ACTUALES DEL PANEL (JSON, ${new Date().toLocaleString('es')}):\n${JSON.stringify(datos)}\n\nACCIONES DETECTADAS:\n${acciones(datos).map(x => `- [${x.prioridad}] ${x.texto}`).join('\n') || '- Nada urgente'}${Object.keys(extra).length ? `\n\nDATOS DE LO QUE PREGUNTA:\n${JSON.stringify(extra)}` : ''}`;
            const ia = await llm.texto(sistemaBase(adm) + '\n\n' + contexto, [...historial, { role: 'user', content: mensaje }], { maxTokens: 800, temperatura: 0.35 });
            if (ia) return res.json({ success: true, respuesta: ia.texto, fuente: ia.fuente });
            const l = acciones(datos);
            res.json({ success: true, fuente: null, respuesta: `La IA de Nexa no está disponible ahora mismo, pero esto es lo que veo en tus áreas:\n\n${l.length ? l.map(x => `${x.icono} ${x.texto}`).join('\n') : '✅ No hay nada pendiente.'}` });
        } catch (e) {
            logger.error(`[nexus chat] ${e.message}`);
            res.status(500).json({ success: false, error: 'Nexa no pudo responder' });
        }
    });

    // ── Buscador avanzado: web, YouTube, TikTok, Facebook, Instagram y Reddit ──
    app.get('/admin/nexus/buscador/estado', verificarAdmin, (req, res) => {
        res.json({ success: true, ...buscador.estado(), fuentes: buscador.FUENTES, periodos: buscador.PERIODOS });
    });
    app.post('/admin/nexus/buscar', verificarAdmin, async (req, res) => {
        try {
            const adm = req.admin, b = req.body || {};
            if (!(await Limites.permitir(`nxbuscar:${adm.usuario}`, [[Limites.MIN, 6], [Limites.HORA, 80]])))
                return res.status(429).json({ success: false, error: 'Demasiadas búsquedas seguidas: espera un minuto' });
            const r = await buscador.buscar({ consulta: b.consulta, fuentes: b.fuentes, periodo: b.periodo, idioma: b.idioma, porFuente: b.porFuente, forzar: !!b.forzar },
                { Juego, logger });
            logger.info(`[nexus buscador] @${adm.usuario} "${r.consulta}" → ${r.resultados.length} resultados en ${r.ms} ms${r.cache ? ' (caché)' : ''}`);
            res.json({ success: true, ...r });
        } catch (e) {
            if (e.status === 400) return res.status(400).json({ success: false, error: e.message });
            logger.error(`[nexus buscador] ${e.message}`);
            res.status(500).json({ success: false, error: 'Nexa no pudo completar la búsqueda' });
        }
    });

    return { recopilar, acciones };
}

module.exports = { registrar, reglasEconomia, SECCIONES, acciones };
