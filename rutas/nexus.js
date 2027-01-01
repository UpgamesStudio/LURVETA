/**
 * ══════════════════════════════════════════════════════════════════
 *  rutas/nexus.js — API de Nexa (nativa de Lurveta)
 *
 *  GET    /nexus/status        ¿la IA está lista?
 *  POST   /nexus/chat          { mensaje, historial?, contexto?, stream?, ayuda? } → respuesta (ayuda: modulos/nexus/ayuda.js)
 *                              (stream: true y NEXA_STREAM=1 → SSE: «parcial» mientras escribe y «fin»)
 *                              Con sesión: recuerda la conversación. Invitado:
 *                              el historial lo manda su navegador.
 *  GET    /nexus/historial     conversación guardada        (sesión)
 *  DELETE /nexus/historial     empezar de cero              (sesión)
 *  POST   /nexus/pantalla      mirar una captura o una foto (sesión; asistencia, no gasta mensajes)
 *  POST   /nexus/asistir       lo mismo con el texto de la pantalla (sesión; asistencia, no gasta mensajes)
 *  POST   /nexus/uso/mano     minutos de mano y cámara (sesión; solo con NEXA_BOLSA=1)
 *  DELETE /nexus/datos         borrar todo lo que Nexa sabe de la cuenta (sesión)
 *  POST   /nexus/evento        señal de gusto (view, category…) (sesión)
 *  GET    /nexus/perfil        gustos aprendidos            (sesión)
 *  GET    /nexus/mentor/:id    consejos de una publicación propia (sesión)
 *  POST   /nexus/buscar        { q } → filtros entendidos + resultados de todo el catálogo
 *  POST   /nexus/compatibilidad { itemId, dispositivo } → "¿funciona en mi celular?"
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const Derechos = require('../modulos/derechos');
const Dueno = require('../modulos/dueno');
const { randomUUID } = require('node:crypto');
const llm = require('../modulos/nexus/llm');
const Agotada = require('../modulos/nexus/iaAgotada');
const TopeDia = require('../modulos/nexus/topeDia');
const Grupos = require('../modulos/nexus/grupos');
const cerebro = require('../modulos/nexus/cerebro');
const memoria = require('../modulos/nexus/memoria');
const Ayuda = require('../modulos/nexus/ayuda');
const Hilo = require('../modulos/nexus/hilo');
const { CATEGORIAS, VISIBLE } = require('../modulos/nexus/herramientas');
const filtrosNexus = require('../modulos/nexus/filtros');
const compat = require('../modulos/nexus/compatibilidad');
const Tarifa = require('../modulos/nexus/tarifa');
const Pantalla = require('../modulos/nexus/pantalla');
const Vetadas = require('../modulos/nexus/vetadas');
const Ausencia = require('../modulos/nexus/ausencia');
const PlanApp = require('../modulos/nexus/planApp');
const Bolsa = require('../modulos/nexus/bolsa');
const Asistir = require('../modulos/nexus/asistir');
const Secretos = require('../modulos/nexus/secretos');
const CuentaNexa = require('../modulos/nexus/cuentaNexa');

const esId = s => /^[a-f\d]{24}$/i.test(String(s || ''));

// ── Cuota de Nexa ───────────────────────────────────────────────────────
// Gratis: IA_GRATIS_DIA mensajes al día con el modelo rápido. Después, créditos
// comprados con Lurs. Premium: Derechos.NEXA_PREMIUM (50 cada 3 horas y 700 por semana, con el
// modelo más potente), contados en `limites` y compartidos por el chat y el tutor de Academy.
// Sin cupo (y sin créditos de mensajes comprados antes), quien lo activa sigue con Lurs: cada respuesta cuesta
// según los tokens que usó (modulos/nexus/tarifa.js). Se activa una vez (POST /nexus/lurs) y vale para el chat y el tutor.
// Con NEXA_BOLSA=1 todo eso lo reemplaza «Tu uso de Nexa» (modulos/nexus/bolsa.js): créditos y Lurs siguen igual, para después.
const IA_GRATIS = Math.max(0, parseInt(process.env.IA_GRATIS_DIA, 10) || 10);
const Limites = require('../modulos/limites');
const REGLAS_PREMIUM = Derechos.NEXA_PREMIUM.map(v => [v.ms, v.max, v.desfase]);
const clavePremium = usuario => `nexa-premium:${usuario}`;
// Asistencia de la app (gratis): tope contra abusos por cuenta y día de Colombia. Lo que resuelve el teléfono y la
// emergencia no pasan por aquí. Ajustables en Railway: NEXA_ASISTENCIA_DIA y NEXA_MIRADAS_DIA.
const topeDia = (v, d) => Math.max(20, parseInt(v, 10) || d);
const REGLAS_ASISTENCIA = [[Limites.DIA, topeDia(process.env.NEXA_ASISTENCIA_DIA, 600), 5 * 3600e3]];
const REGLAS_MIRAR = [[Limites.DIA, topeDia(process.env.NEXA_MIRADAS_DIA, 200), 5 * 3600e3]];
const fechaCo = d => new Date(d).toLocaleString('es-CO', { timeZone: 'America/Bogota', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);          // día en hora de Colombia

// Límite de uso en memoria: { clave → [timestamps] }
function limitador(porMinuto, porDia) {
    const uso = new Map();
    return clave => {
        const ahora = Date.now();
        const l = (uso.get(clave) || []).filter(t => t > ahora - 864e5);
        if (l.filter(t => t > ahora - 6e4).length >= porMinuto) return 'Vas muy rápido: espera unos segundos y vuelve a preguntar.';
        if (l.length >= porDia) return 'Has llegado al límite de preguntas de hoy. Vuelve mañana.';
        l.push(ahora); uso.set(clave, l);
        // Con muchas claves se quitan las más antiguas (antes se vaciaba todo y se reiniciaban los límites de todos)
        if (uso.size > 20000) { let n = 0; for (const k of uso.keys()) { if (n++ >= 4000) break; uso.delete(k); } }
        return null;
    };
}

function registrar(app, deps) {
    const { verificarToken, usuarioOpcional, Juego, Usuario, logger } = deps;
    const LiveTx = () => deps.LiveTx || Usuario.db.models.LiveTx;
    const limUsuario = limitador(12, 1000), limEvento = limitador(60, 3000);
    const { PAQUETES_IA } = require('./tienda');
    if (Bolsa.activa()) Bolsa.empezar().catch(e => logger.warn(`[nexa bolsa] ${e.message}`));
    llm.usarLogger(logger);   // fallos del proveedor: tipo, modelo y código (sin conversaciones ni claves)

    async function cuota(usuario) {
        const u = await Usuario.findOne({ usuario }).select('planHasta avanzadoHasta iaUso iaCreditos iaPagoLurs iaLursAcum monedas saldo solicitudPagoPendiente').lean();
        const premium = Derechos.premium(u);
        const usados = u?.iaUso?.dia === hoy() ? (u.iaUso.usados || 0) : 0;
        const c = { premium, gratisDia: IA_GRATIS, usadosHoy: usados, restantesHoy: premium ? null : Math.max(0, IA_GRATIS - usados), creditos: u?.iaCreditos || 0, paquetes: PAQUETES_IA,
            lurs: { activo: !!u?.iaPagoLurs, disponibles: Math.max(0, Math.floor(Tarifa.disponible(u || {}))), ...Tarifa.publico() } };
        if (Bolsa.activa()) {
            // `uso` es lo que se muestra; los campos de siempre van en mensajes típicos para las versiones de la app que solo conocen esos
            const x = await Bolsa.estado(usuario, u), quedan = Math.min(...x.limites.map(l => l.mensajes)), [v] = x.limites;
            c.uso = Bolsa.publico(x);
            Object.assign(c, { gratisDia: v.deMensajes, usadosHoy: v.deMensajes - Math.min(quedan, v.deMensajes), restantesHoy: premium ? null : quedan });
            if (premium) { c.premiumLimites = x.limites.map(l => ({ id: l.id, nombre: l.nombre, max: l.deMensajes, usados: l.deMensajes - l.mensajes, quedan: l.mensajes, reinicio: l.reinicio })); c.premiumQuedan = Math.max(quedan, x.conserva?.quedan || 0); }
            return c;
        }
        if (premium) {
            const est = await Limites.consultar(clavePremium(usuario), REGLAS_PREMIUM);
            c.premiumLimites = est.map((e, i) => ({ id: Derechos.NEXA_PREMIUM[i].id, nombre: Derechos.NEXA_PREMIUM[i].nombre, ...e }));
            c.premiumQuedan = Math.min(...est.map(e => e.quedan));
        }
        return c;
    }
    // Texto para cuando no queda cupo (lo usan el chat y el tutor de Academy)
    function aviso(c) {
        if (c?.uso) {
            const lleno = c.uso.limites.filter(l => !l.queda).sort((a, b) => b.reinicio - a.reinicio)[0], mas = c.uso.plan === 'gratis' ? `, o hacerte Premium: ${Derechos.nexaPremiumTexto()}` : '';
            return `Se acabó tu uso de Nexa ${lleno?.id === 'semana' ? 'de esta semana' : 'de estas 3 horas'}.${lleno ? ` Se renueva el ${fechaCo(lleno.reinicio)} (hora de Colombia).` : ''} Leerte la pantalla, llamar y ayudarte con el teléfono sigue funcionando. Para seguir conversando puedes usar Lurs (${conLurs()})${mas}.`;
        }
        if (c?.premium) {
            const lleno = (c.premiumLimites || []).filter(l => l.quedan <= 0).sort((a, b) => b.reinicio - a.reinicio)[0];
            return `Llegaste a tu límite de Nexa Premium: ${Derechos.nexaPremiumTexto()}.${lleno ? ` Se reinicia el ${fechaCo(lleno.reinicio)} (hora de Colombia).` : ''}${c.creditos ? '' : ` Mientras tanto puedes seguir con Lurs: ${conLurs()}.`}`;
        }
        return `Usaste tus ${IA_GRATIS} mensajes gratis de hoy. Puedes seguir con Lurs (${conLurs()}) o hacerte Premium: ${Derechos.nexaPremiumTexto()}.`;
    }
    // «cada respuesta cuesta según su largo; una normal, unos 1,5 Lurs» (mensaje típico: ~6.500 tokens de entrada y ~500 de salida)
    function conLurs() {
        const t = Tarifa.publico(), tipico = Tarifa.costo({ entrada: 6500, salida: 500 });
        return `cada respuesta cuesta según los tokens que use (${t.lursMillonEntrada} Lurs por millón de entrada y ${t.lursMillonSalida} por millón de salida); una normal, unos ${tipico.toLocaleString('es-CO', { maximumFractionDigits: 1 })} Lurs`;
    }
    function sinLurs(c) {
        const min = c?.lurs?.minimo ?? 1;
        return `No tienes Lurs suficientes para seguir con Nexa: necesitas al menos ${min.toLocaleString('es-CO')} Lur${min === 1 ? '' : 's'} disponible${min === 1 ? '' : 's'}. Recarga Lurs o hazte Premium: ${Derechos.nexaPremiumTexto()}.`;
    }
    // Reserva y cobro en una sola escritura. Una caída deja la reserva recuperable.
    async function reembolsar(usuario, reserva) {
        if (!reserva || reserva.devuelta) return;
        reserva.devuelta = true;   // una sola vez
        if (reserva.via === 'premium') return Limites.devolver(clavePremium(usuario), REGLAS_PREMIUM, reserva.en);   // a las ventanas que lo gastaron
        if (reserva.via === 'bolsa') return Bolsa.soltar(usuario, reserva.id);
        if (reserva.via === 'lurs') return soltarLurs(usuario);   // con Lurs no se cobra nada antes de la respuesta
        const filtro = { usuario, 'iaReservas.id': reserva.id };
        const cambio = {
            iaReservas: { $filter: { input: { $ifNull: ['$iaReservas', []] }, as: 'r', cond: { $ne: ['$$r.id', reserva.id] } } },
        };
        if (reserva.via === 'credito') cambio.iaCreditos = { $add: [{ $ifNull: ['$iaCreditos', 0] }, 1] };
        if (reserva.via === 'gratis') cambio['iaUso.usados'] = { $cond: [{ $eq: ['$iaUso.dia', reserva.dia] }, { $max: [0, { $subtract: [{ $ifNull: ['$iaUso.usados', 0] }, 1] }] }, { $ifNull: ['$iaUso.usados', 0] }] };
        await Usuario.updateOne(filtro, [{ $set: cambio }], { updatePipeline: true });
    }
    async function recuperar(usuario) {
        const u = await Usuario.findOne({ usuario }).select('_id +iaReservas').lean();
        const limite = Date.now() - 15 * 60e3;
        for (const r of u?.iaReservas || []) if (+new Date(r.fecha) < limite) await reembolsar(usuario, r);
    }
    async function consumir(usuario) {
        await recuperar(usuario);
        const c = await cuota(usuario), dia = hoy(), id = randomUUID(), fecha = new Date();
        await Usuario.updateOne({ usuario, 'iaUso.dia': { $ne: dia } }, { $set: { 'iaUso.dia': dia, 'iaUso.usados': 0 } });
        if (Bolsa.activa()) {
            const b = await Bolsa.conversar(usuario, await Usuario.findOne({ usuario }).select(PlanApp.CAMPOS).lean());
            if (b) { await Usuario.updateOne({ usuario }, { $inc: { [c.premium ? 'iaUso.premium' : 'iaUso.usados']: 1 } }); return b; }   // solo estadística
            const credito = { id, dia, fecha, via: 'credito' };
            return (await Usuario.findOneAndUpdate({ usuario, iaCreditos: { $gte: 1 } }, { $inc: { iaCreditos: -1 }, $push: { iaReservas: credito } }).select('_id').lean()) ? credito : conLursSiAlcanza(usuario, c);
        }
        // Premium con cupo: cuenta en las dos ventanas. Sin cupo, sigue con los créditos comprados (si hay).
        const en = Date.now();
        if (c.premium && await Limites.permitir(clavePremium(usuario), REGLAS_PREMIUM, en)) { await Usuario.updateOne({ usuario }, { $inc: { 'iaUso.premium': 1 } }); return { via: 'premium', en }; }
        // Premium sin cupo: créditos comprados y, si no hay, «Seguir con Lurs» (antes Premium nunca llegaba a usar Lurs)
        if (c.premium) { const credito = { id, dia, fecha, via: 'credito' }; return (await Usuario.findOneAndUpdate({ usuario, iaCreditos: { $gte: 1 } }, { $inc: { iaCreditos: -1 }, $push: { iaReservas: credito } }).select('_id').lean()) ? credito : conLursSiAlcanza(usuario, c); }
        const gratis = { id, dia, fecha, via: 'gratis' };
        if (await Usuario.findOneAndUpdate({ usuario, 'iaUso.dia': dia, 'iaUso.usados': { $lt: IA_GRATIS } }, { $inc: { 'iaUso.usados': 1 }, $push: { iaReservas: gratis } }).select('_id').lean()) return gratis;
        const credito = { id, dia, fecha, via: 'credito' };
        if (await Usuario.findOneAndUpdate({ usuario, iaCreditos: { $gte: 1 } }, { $inc: { iaCreditos: -1 }, $push: { iaReservas: credito } }).select('_id').lean()) return credito;
        return conLursSiAlcanza(usuario, c);
    }
    // Sin cupo ni créditos: con Lurs, si los activó y le alcanza el mínimo (lo que debe de respuestas anteriores ya está restado)
    async function conLursSiAlcanza(usuario, c) {
        if (!c.lurs?.activo) return null;
        const u = await Usuario.findOne({ usuario, listaNegraAdmin: { $ne: true } }).select('monedas saldo solicitudPagoPendiente iaLursAcum').lean();
        if (!(u && Tarifa.disponible(u) >= Math.max(c.lurs.minimo, 1e-4))) return null;
        // Un mensaje con Lurs a la vez: el cobro llega al terminar la respuesta, y con varios en paralelo 1 Lur
        // alcanzaba para muchas respuestas. El candado caduca solo (2 min) si el proceso se cae a mitad.
        const ahora = new Date();
        const r = await Usuario.updateOne({ usuario, $or: [{ iaLursHasta: { $exists: false } }, { iaLursHasta: null }, { iaLursHasta: { $lt: ahora } }] },
            { $set: { iaLursHasta: new Date(+ahora + 120000) } }, { strict: false });
        return r.modifiedCount ? { via: 'lurs' } : { ocupado: true };
    }
    const soltarLurs = usuario => Usuario.updateOne({ usuario }, { $set: { iaLursHasta: null } }, { strict: false }).catch(() => {});
    /** Cierra la reserva. Con Lurs cobra los tokens de la respuesta (`uso`): → { costo, cobrados, pendiente } o undefined. */
    async function confirmar(usuario, reserva, uso) {
        if (reserva.devuelta) return { costo: 0, cobrados: 0, pendiente: 0 };
        if (reserva.via === 'premium') return;
        if (reserva.via === 'bolsa') return Bolsa.liquidar(usuario, reserva.id, { uso }).catch(e => logger.error(`[nexa bolsa] @${usuario}: ${e.message}`));   // la respuesta ya está: no se pierde por la cuenta
        if (reserva.via === 'lurs') return Tarifa.cobrarUso({ Usuario, LiveTx: LiveTx(), usuario, uso, logger }).catch(e => { logger.error(`[nexus/lurs] cobro de @${usuario}: ${e.message}`); return null; }).finally(() => soltarLurs(usuario));
        const r = await Usuario.updateOne({ usuario, 'iaReservas.id': reserva.id }, { $pull: { iaReservas: { id: reserva.id } } });
        if (!r.matchedCount) throw new Error('Reserva de Nexa no vigente');
    }

    app.get('/nexus/cuota', verificarToken, async (req, res) => {
        try { await recuperar(req.usuario); res.json({ ok: true, ...(await cuota(req.usuario)) }); }
        catch (e) { res.status(500).json({ ok: false, error: 'No se pudo leer tu cuota' }); }
    });

    // 402 sin cupo: si ya activó Lurs y no le alcanzan, se le dice claro (IA_SIN_LURS); si no, se le ofrece activarlos
    async function sinCupo(usuario) {
        const c = await cuota(usuario);
        if (c.lurs?.activo) return { ok: false, code: 'IA_SIN_LURS', error: sinLurs(c), cuota: c };
        return { ok: false, code: 'IA_LIMITE', error: aviso(c), cuota: c, puedeLurs: true };
    }

    // Activar o pausar «seguir con Lurs» (vale para el chat y para el tutor de Academy)
    app.post('/nexus/lurs', verificarToken, async (req, res) => {
        try {
            const activo = req.body?.activo === true;
            await Usuario.updateOne({ usuario: req.usuario }, activo ? { $set: { iaPagoLurs: true } } : { $unset: { iaPagoLurs: 1 } }, { strict: false });
            res.json({ ok: true, activo, cuota: await cuota(req.usuario) });
        } catch (e) { logger.error('[nexus/lurs] ' + e.message); res.status(500).json({ ok: false, error: 'No se pudo cambiar. Reintenta.' }); }
    });

    app.get('/nexus/status', (req, res) => {
        const e = llm.estado();
        res.json({ online: true, ia: e.configurado, nativo: true, checkedAt: new Date().toISOString() });
    });

    app.post('/nexus/chat', async (req, res) => {
        Ayuda.cuidar(req, res, usuarioOpcional(req));   // una emergencia nunca se queda sin el número por el cupo, un límite o la IA
        const usuario = usuarioOpcional(req);
        if (Ayuda.contestar(req, res, usuario, { chat: true })) return;   // respuesta de ayuda: antes del cupo, los límites, la IA y el historial
        const mensaje = String(req.body?.mensaje || '').trim();
        if (!mensaje) return res.status(400).json({ ok: false, error: 'Escribe un mensaje' });
        if (mensaje.length > 1500) return res.status(400).json({ ok: false, error: 'Mensaje demasiado largo (máx. 1500 caracteres)' });
        if (!usuario) return res.status(401).json({ ok: false, code: 'IA_LOGIN', error: 'Crea tu cuenta gratis para hablar con Nexa.' });
        const lim = limUsuario(usuario);
        if (lim) return res.status(429).json({ ok: false, error: lim });
        // «¿Cuánto me queda?»: lo sabe el servidor. Se contesta aunque no quede nada, sin IA y sin gastar
        if (Bolsa.activa() && Bolsa.pregunta(mensaje)) {
            try { const q = await cuota(usuario); return res.json({ ok: true, texto: Bolsa.frase(q.uso), items: [], acciones: [], fuente: 'Nexa', limitada: false, cuota: q }); }
            catch (e) { logger.warn(`[nexus/cuota] ${e.message}`); }   // si no se pudo leer, que conteste como siempre
        }
        // Se acabó el gasto del día entre todas las cuentas: contesta lo que se pueda sin IA. Va antes del cupo: ni gasta ni ofrece planes
        const tope = await TopeDia.lleno() ? 'tope' : await Grupos.frena(req, usuario, { Usuario, logger }) ? 'cuentas' : null;   // o muchas cuentas nuevas de una misma persona
        let reserva = tope ? { via: 'tope', devuelta: true } : null;
        try { reserva ||= await consumir(usuario); } catch (e) { logger.error('[nexus/cuota] ' + e.message); return res.status(503).json({ ok: false, error: 'No se pudo comprobar tu cuota. Reintenta.' }); }
        if (reserva?.ocupado) return res.status(429).json({ ok: false, code: 'IA_EN_CURSO', error: 'Nexa todavía está respondiendo tu mensaje anterior. Espera a que termine.' });
        if (!reserva) return res.status(402).json(await sinCupo(usuario));

        // Contexto de la pantalla (validado; el título del item se lee de la BD)
        const c = req.body?.contexto || {};
        const contexto = {
            pestana: typeof c.pestana === 'string' ? c.pestana.replace(/[^a-z]/gi, '').slice(0, 20) : null,
            categoria: CATEGORIAS.includes(c.categoria) ? c.categoria : null,
            busqueda: typeof c.busqueda === 'string' ? c.busqueda.slice(0, 60) : null,
            item: null,
            // 0.6.6, app del teléfono: el modelo del equipo y el hilo de la conversación por voz (no se guardan)
            equipo: c.pestana === 'app' && typeof c.equipo === 'string' ? c.equipo.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 60) : null,
            hilo: c.pestana === 'app' ? Hilo.limpiarHilo(c.hilo) : [],
        };
        if (esId(c.itemId)) {
            const it = await Juego.findOne({ _id: c.itemId, ...VISIBLE }).select('title').lean().catch(() => null);
            if (it) contexto.item = { id: String(it._id), titulo: it.title };
        }

        // Respuesta en vivo (SSE): el texto llega mientras Nexa escribe. Solo con NEXA_STREAM=1 y nunca al pagar con Lurs,
        // porque ese cobro depende de los tokens exactos que el proveedor informa al final.
        const enVivo = process.env.NEXA_STREAM === '1' && req.body?.stream === true && reserva.via !== 'lurs';
        let ultimo = 0, pendiente = null, temporizador = null;
        const evento = (tipo, datos) => { if (!res.writableEnded) res.write(`event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`); };
        const soltarParcial = () => { temporizador = null; if (pendiente != null) { evento('parcial', { texto: pendiente }); pendiente = null; ultimo = Date.now(); } };
        const alTexto = enVivo ? t => { pendiente = t; if (!temporizador) temporizador = setTimeout(soltarParcial, Math.max(0, 120 - (Date.now() - ultimo))); } : undefined;
        if (enVivo) { res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }); res.flushHeaders?.(); }
        try {
            const [historial, gustos] = await Promise.all([memoria.historial(usuario).catch(() => []), memoria.gustos(usuario).catch(() => null)]);

            // Lo que el navegador sabe del equipo (sistema, RAM aproximada, GPU): solo para «¿me funciona?»; se limpia y no se guarda
            const dispositivo = req.body?.dispositivo && typeof req.body.dispositivo === 'object' ? compat.dispositivo(req.body.dispositivo) : null;
            const r = await cerebro.responder({ mensaje, historial: memoria.conversacionActual(historial), usuario, contexto, gustos, dispositivo, premium: reserva.via === 'premium' || !!reserva.potente, tope, alTexto }, deps);
            // La IA entendió que alguien no está bien: contesta la ayuda de siempre. No gasta, no se guarda y no aprende gustos
            if (r.ayuda) {
                await reembolsar(usuario, reserva).catch(e => logger.error(`[nexus/reembolso] ${reserva.via}: ${e.message}`));
                const a = Ayuda.abrir(req.body, usuario, r.ayuda === 'otra');
                if (enVivo) { clearTimeout(temporizador); evento('fin', a); return res.end(); }
                return res.json(a);
            }
            // Contestó el respaldo y no la IA (sin cupo del proveedor, caído, lento): no se gasta nada (Términos, 6.2)
            if (r.limitada) await reembolsar(usuario, reserva).catch(e => logger.error(`[nexus/reembolso] ${reserva.via}: ${e.message}`));
            const cobro = await confirmar(usuario, reserva, r.uso);
            // Una clave, un PIN o una tarjeta que la persona dictó sin querer no queda en su historial
            // …y un «no tengo cupo» tampoco: no es conversación
            if (!r.soloAviso) memoria.guardarTurno(usuario, Secretos.tapar(mensaje), { ...r, texto: Secretos.tapar(r.texto) }).catch(e => logger.warn(`[nexus] memoria: ${e.message}`));
            const fin = { ok: true, texto: r.sinRespuesta ? Ayuda.conNumero(r.texto, req.body) : r.texto, items: r.items, acciones: r.acciones, fuente: r.fuente, limitada: !!r.limitada, ...(r.sinCupo ? { sinCupo: r.sinCupo } : {}), ...(reserva.via === 'lurs' ? { lurs: { costo: cobro?.costo ?? null, cobrados: cobro?.cobrados || 0 } } : {}), cuota: await cuota(usuario).catch(() => null) };
            if (enVivo) { clearTimeout(temporizador); evento('fin', fin); return res.end(); }
            res.json(fin);
        } catch (e) {
            try { await reembolsar(usuario, reserva); } catch (error) { logger.error(`[nexus/reembolso] @${usuario} ${reserva.via}: ${error.message}`); }
            logger.error(`[nexus/chat] ${e.message}`);
            const err = { ok: false, error: 'Nexa tuvo un problema. Inténtalo de nuevo.' };
            if (enVivo) { clearTimeout(temporizador); evento('error', { ...err, error: Ayuda.conNumero(err.error, req.body) }); return res.end(); }
            res.status(500).json(err);
        }
    });

    // ── Asistencia de la app: gratis siempre y sin gastar los mensajes de conversar (decisión del dueño, 25 dic 2026).
    // Un tope aparte y alto protege del abuso, contado por cuenta y por día de Colombia. Nada de lo que llega se guarda.
    const topeAsistencia = async (usuario, mirada) => {
        if (mirada && !(await Limites.permitir(`nexa-mirar:${usuario}`, REGLAS_MIRAR))) return 'mirar';
        if (!(await Limites.permitir(`nexa-asistencia:${usuario}`, REGLAS_ASISTENCIA))) {
            if (mirada) await Limites.devolver(`nexa-mirar:${usuario}`, REGLAS_MIRAR);
            return 'asistencia';
        }
        return null;
    };
    const devolverAsistencia = async (usuario, mirada) => {
        await Limites.devolver(`nexa-asistencia:${usuario}`, REGLAS_ASISTENCIA);
        if (mirada) await Limites.devolver(`nexa-mirar:${usuario}`, REGLAS_MIRAR);
    };
    /** Con la bolsa: aparta lo de esta ayuda y la cierra al terminar. La versión de prueba del dueño sigue con el tope de siempre. */
    const conBolsa = req => Bolsa.activa() && !req.nexa?.sinLimites;
    const cuentaDe = usuario => Usuario.findOne({ usuario }).select(PlanApp.CAMPOS).lean();
    const noAlcanza = async (req, mirada) => (conBolsa(req) ? !(await Bolsa.abrir(req, await cuentaDe(req.usuario), { imagen: mirada, logger })) : !!(await topeAsistencia(req.usuario, mirada)));
    const devolver = (req, mirada) => (conBolsa(req) ? Bolsa.cerrar(req, logger) : devolverAsistencia(req.usuario, mirada));
    const sinAsistencia = res => res.status(429).json({ ok: false, code: 'ASISTENCIA_TOPE', error: 'Hoy ya te ayudé muchísimas veces con esto y tengo un tope diario para evitar abusos. Mañana vuelve. Llamar, los recordatorios y la emergencia siguen funcionando.' });

    // Nexa mira tu pantalla o lo que ve la cámara: describe, traduce su texto o responde una pregunta sobre la imagen.
    // La imagen no se guarda ni se escribe en los registros, ni entra en el historial.
    const soloApp = PlanApp.permisos({ esDueno: u => Dueno.es(Usuario, u), logger }).app();
    app.post('/nexus/pantalla', verificarToken, soloApp, async (req, res) => {
        const usuario = req.usuario;
        const v = Pantalla.validarImagen(req.body?.imagen);
        if (!v.ok) return res.status(v.status).json({ ok: false, code: v.code, error: v.error });
        // La app dice qué app se ve en la captura: si es un banco, una billetera o un gestor de claves, no se mira ni se cuenta
        if (Vetadas.paqueteVetado(req.body?.paquete)) return res.status(403).json({ ok: false, code: 'APP_VETADA', error: Vetadas.AVISO });
        const modo = Pantalla.MODOS.includes(req.body?.modo) ? req.body.modo : 'describir';
        if (!(await Limites.permitir(`pantalla:${usuario}`, [[Limites.MIN, 8]]))) return res.status(429).json({ ok: false, code: 'IA_RAPIDO', error: 'Vas muy rápido. Espera un momento y vuelve a pedírmelo.' });
        await Grupos.cuenta(req, { Usuario, logger });   // solo suma lo que gaste: la asistencia no se frena
        // Preguntar por lo que ve en realidad aumentada es una comodidad: gasta como conversar (y no la mitad, como la asistencia)
        let mira = null;
        if (req.body?.para === 'realidad' && conBolsa(req)) {
            try { mira = await Bolsa.conversar(usuario, await cuentaDe(usuario), 'mirar'); } catch (e) { logger.error(`[nexa bolsa] ${e.message}`); return res.status(503).json({ ok: false, error: 'No se pudo comprobar tu cuota. Reintenta.' }); }
            if (!mira) return res.status(402).json(await sinCupo(usuario));
        } else if (await noAlcanza(req, true)) return sinAsistencia(res);
        try {
            const origen = Pantalla.ORIGENES.includes(req.body?.origen) ? req.body.origen : 'pantalla';
            const r = await Pantalla.mirar({ imagen: v.dataUrl, modo, pregunta: req.body?.pregunta, idioma: req.body?.idioma, origen, pais: req.body?.pais, zona: req.body?.zona });
            if (!r) {
                await (mira ? reembolsar(usuario, mira) : devolver(req, true));
                const agotada = llm.sinCupo({ vision: true });
                if (agotada) return res.status(429).json(Agotada.cuerpo(agotada, 'telefono', true));
                return res.status(503).json({ ok: false, code: 'IA_NO_DISPONIBLE', error: 'No pude ver tu pantalla ahora. Inténtalo de nuevo en un momento.' });
            }
            if (mira) await confirmar(usuario, mira); else { Bolsa.anotar(req, r.modelo, r.uso); await Bolsa.cerrar(req, logger); }
            res.json({ ok: true, modo, origen, texto: r.texto });
        } catch (e) {
            await (mira ? reembolsar(usuario, mira) : devolver(req, true)).catch(() => {});
            logger.error(`[nexus/pantalla] ${e.message}`);   // nunca la imagen ni lo que dice
            res.status(500).json({ ok: false, error: 'Nexa tuvo un problema mirando tu pantalla. Inténtalo de nuevo.' });
        }
    });

    // Lo mismo con el TEXTO de la pantalla (cuando no se puede mirar con imagen) o la ruta de menús de un ajuste.
    app.post('/nexus/asistir', verificarToken, soloApp, async (req, res) => {
        const usuario = req.usuario;
        if (Vetadas.paqueteVetado(req.body?.paquete)) return res.status(403).json({ ok: false, code: 'APP_VETADA', error: Vetadas.AVISO });
        const v = Asistir.validar(req.body || {});
        if (!v) return res.status(400).json({ ok: false, error: 'Falta lo que hay que leer o la pregunta.' });
        if (!(await Limites.permitir(`asistir:${usuario}`, [[Limites.MIN, 20]]))) return res.status(429).json({ ok: false, code: 'IA_RAPIDO', error: 'Vas muy rápido. Espera un momento y vuelve a pedírmelo.' });
        await Grupos.cuenta(req, { Usuario, logger });
        if (await noAlcanza(req, false)) return sinAsistencia(res);
        try {
            const r = await Asistir.asistir(v);
            if (!r) {
                await devolver(req, false);
                const agotada = llm.sinCupo({ rapido: true });
                if (agotada) return res.status(429).json(Agotada.cuerpo(agotada, 'telefono'));
                return res.status(503).json({ ok: false, code: 'IA_NO_DISPONIBLE', error: 'Ahora no pude. Inténtalo de nuevo en un momento.' });
            }
            Bolsa.anotar(req, Bolsa.LIGERO, r.uso); await Bolsa.cerrar(req, logger);
            res.json({ ok: true, modo: v.modo, texto: r.texto });
        } catch (e) {
            await devolver(req, false).catch(() => {});
            logger.error(`[nexus/asistir] ${e.message}`);   // nunca el texto de la pantalla
            res.status(500).json({ ok: false, error: 'Nexa tuvo un problema. Inténtalo de nuevo.' });
        }
    });

    // Mano y cámara: no usan IA, pero cuentan. La app avisa al empezar cada tramo; `id` es del tramo, para no contarlo dos veces.
    if (Bolsa.activa()) app.post('/nexus/uso/mano', verificarToken, soloApp, async (req, res) => {
        const { id, minutos, asistencia } = req.body || {};
        if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id) || !Number.isInteger(minutos) || minutos < 1 || minutos > 10) return res.status(400).json({ ok: false, error: 'Faltan los minutos.' });
        if (!conBolsa(req)) return res.json({ ok: true, puede: true });
        try { res.json({ ok: true, ...(await Bolsa.mano(req.usuario, await cuentaDe(req.usuario), { id, minutos, asistencia: asistencia === true })) }); }
        catch (e) { logger.error(`[nexa bolsa] ${e.message}`); res.json({ ok: true, puede: true }); }   // no cuesta dinero: una falla de la cuenta no la apaga
    });

    app.get('/nexus/historial', verificarToken, async (req, res) => {
        const h = await memoria.historial(req.usuario).catch(() => []);
        res.json({ ok: true, historial: h.map(m => ({ rol: m.rol, texto: m.texto, items: m.items || [], acciones: m.acciones || [], fecha: m.fecha })) });
    });

    // Gustos que Nexa aprendió del usuario (categorías): la web los mezcla con lo que ve en
    // el teléfono para ordenar su feed (public/upgames-ranking.js)
    app.get('/nexus/gustos', verificarToken, async (req, res) => {
        const g = await memoria.gustos(req.usuario).catch(() => null);
        res.set('Cache-Control', 'private, max-age=300');
        res.json({ ok: true, categorias: Object.fromEntries((g?.categorias || []).map(c => [String(c.nombre).toLowerCase(), c.peso])) });
    });

    app.delete('/nexus/historial', verificarToken, async (req, res) => {
        await memoria.borrarHistorial(req.usuario).catch(() => {});
        res.json({ ok: true });
    });

    // «Borra todo lo que sabes de mí» (app): conversaciones, gustos, «Contesto por ti», rutinas
    // compartidas, encargos y creaciones. No toca el plan, las compras ni las
    // publicaciones. Si algo no se pudo borrar, lo dice: nunca responde que sí sin haberlo hecho.
    app.delete('/nexus/datos', verificarToken, async (req, res) => {
        try {
            await Promise.all([memoria.olvidar(req.usuario), Ausencia.apagar(req.usuario), CuentaNexa.borrar(req.usuario)]);
            Ausencia.entregarResumen(req.usuario);
            logger.info(`[nexus/datos] @${req.usuario} borró lo que Nexa sabía de su cuenta`);
            res.json({ ok: true });
        } catch (e) { logger.error(`[nexus/datos] ${e.message}`); res.status(503).json({ ok: false, error: 'No pude borrarlo todo ahora. Inténtalo en un momento.' }); }
    });

    app.post('/nexus/evento', verificarToken, async (req, res) => {
        const tipo = String(req.body?.tipo || '');
        if (!['view', 'category', 'search'].includes(tipo)) return res.status(400).json({ ok: false });
        if (limEvento(req.usuario)) return res.json({ ok: true, ignorado: true });
        try {
            if (tipo === 'view' && esId(req.body.itemId)) {
                const item = await Juego.findOne({ _id: req.body.itemId, ...VISIBLE }).select('category tags').lean();
                if (item) await memoria.aprender(req.usuario, 'view', { item });
            } else if (CATEGORIAS.includes(req.body?.categoria)) await memoria.aprender(req.usuario, tipo, { categoria: req.body.categoria });
            res.json({ ok: true });
        } catch (_) { res.json({ ok: false }); }
    });

    app.get('/nexus/perfil', verificarToken, async (req, res) => {
        res.json({ ok: true, ...(await memoria.gustos(req.usuario).catch(() => ({ categorias: [], tags: [], recientes: [] }))) });
    });

    app.get('/nexus/mentor/:id', verificarToken, async (req, res) => {
        if (!esId(req.params.id)) return res.status(400).json({ ok: false, error: 'id inválido' });
        const item = await Juego.findById(req.params.id).select('nexusMentor usuario title').lean().catch(() => null);
        if (!item) return res.status(404).json({ ok: false, error: 'Item no encontrado' });
        if (item.usuario !== req.usuario) return res.status(403).json({ ok: false, error: 'Sin permiso' });
        res.json({ ok: true, mentor: item.nexusMentor || null, title: item.title });
    });

    // ── Nexa en la barra de búsqueda: lenguaje natural → filtros → resultados ──
    const limBuscar = limitador(20, 600), limCompat = limitador(10, 200);
    app.post('/nexus/buscar', async (req, res) => {
        try {
            const q = String(req.body?.q || '').trim().slice(0, 200);
            if (q.length < 3) return res.status(400).json({ ok: false, error: 'Escribe qué buscas' });
            const yo = usuarioOpcional(req);
            const lim = limBuscar('b:' + (yo || req.ip));
            if (lim) return res.status(429).json({ ok: false, error: lim });
            // La IA (de pago) solo con sesión; sin sesión se interpretan los filtros con las reglas
            const r = await filtrosNexus.interpretar(q, { conIA: !!yo && req.body?.ia !== false && !(await Grupos.frena(req, yo, { Usuario, logger })) });
            const items = await filtrosNexus.buscar(r.filtros, { Juego });
            res.json({ ok: true, filtros: r.filtros, entendido: filtrosNexus.resumen(r.filtros), explicacion: r.explicacion || '', fuente: r.fuente, total: items.length, items });
        } catch (e) {
            logger.error(`[nexus buscar] ${e.message}`);
            res.status(500).json({ ok: false, error: 'Nexa no pudo buscar ahora' });
        }
    });

    // ── ¿Funciona en mi celular? ──
    app.post('/nexus/compatibilidad', async (req, res) => {
        try {
            const id = req.body?.itemId;
            if (!esId(id)) return res.status(400).json({ ok: false, error: 'id inválido' });
            const lim = limCompat('c:' + (usuarioOpcional(req) || req.ip));
            if (lim) return res.status(429).json({ ok: false, error: lim });
            const item = await Juego.findOne({ _id: id, ...VISIBLE }).select('_id title description category extraData').lean();
            if (!item) return res.status(404).json({ ok: false, error: 'Publicación no encontrada' });
            res.json({ ok: true, ...(await compat.analizar(item, req.body?.dispositivo || {})) });
        } catch (e) {
            logger.error(`[nexus compat] ${e.message}`);
            res.status(500).json({ ok: false, error: 'Nexa no pudo comprobarlo ahora' });
        }
    });

    // La misma cuota la usa el tutor de Lurveta Academy (rutas/academy.js): un solo consumo de IA
    let recuperando = false;
    async function recuperarReservas() {
        if (recuperando) return;
        recuperando = true;
        try {
            const cuentas = await Usuario.find({ 'iaReservas.fecha': { $lt: new Date(Date.now() - 15 * 60e3) } }).select('usuario').limit(100).lean();
            for (const u of cuentas) try { await recuperar(u.usuario); } catch (e) { logger.error('[nexus/conciliacion] ' + e.message); }
        } catch (e) { logger.error('[nexus/conciliacion] ' + e.message); }
        finally { recuperando = false; }
    }
    setInterval(recuperarReservas, 5 * 60e3).unref();
    // Privacidad: el historial de Nexa se guarda 30 días. Una pasada al arrancar y otra cada 6 horas.
    const purgar = () => memoria.purgarHistorialViejo().then(n => { if (n) logger.info?.(`[nexus] historial: ${n} cuenta(s) sin mensajes de más de ${memoria.DIAS_HISTORIAL} días`); }).catch(e => logger.warn?.(`[nexus] purga de historial: ${e.message}`));
    setTimeout(purgar, 60e3).unref(); setInterval(purgar, 6 * 3600e3).unref();
    return { cuota, consumir, confirmar, reembolsar, aviso: async usuario => (await sinCupo(usuario)).error, sinCupo };
}

module.exports = { registrar, limitador };
