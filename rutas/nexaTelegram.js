/**
 * ══════════════════════════════════════════════════════════════════
 *  nexaTelegram.js — Nexa por Telegram (etapa 4 del agente)
 *
 *  El dueño habla con Nexa desde Telegram: recibe avisos cuando Nexa actúa o no está segura,
 *  pide reportes y responde a las decisiones con botones. Lo que escribe en libre lo contesta Nexa
 *  con los datos del panel (Groq). Desde Telegram solo se hace lo mismo que en el registro del panel:
 *  «de acuerdo», «no de acuerdo» y «deshacer»; nada de dinero, borrados ni cuentas.
 *
 *  Se enciende solo con NEXA_TELEGRAM_TOKEN (el token del bot que el dueño crea con @BotFather).
 *  Solo atiende al chat de NEXA_TELEGRAM_CHAT; si falta, a /start le responde con su número de chat
 *  para que el dueño lo ponga en Railway, y no hace nada más.
 *  Webhook: POST /nexa/telegram/<secreto> con la cabecera X-Telegram-Bot-Api-Secret-Token.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const crypto = require('crypto');
const A = require('../modulos/nexus/agente');
const llm = require('../modulos/nexus/llm');

const TOKEN = () => process.env.NEXA_TELEGRAM_TOKEN || '';
const CHAT = () => String(process.env.NEXA_TELEGRAM_CHAT || '').trim();
// Secreto del webhook: propio si se define; si no, derivado del token (no se puede adivinar sin él)
const SECRETO = () => process.env.NEXA_TELEGRAM_SECRETO || (TOKEN() ? crypto.createHash('sha256').update('nexa-tg:' + TOKEN()).digest('hex').slice(0, 40) : '');
const activo = () => /^\d+:[\w-]{20,}$/.test(TOKEN());

const DEC = { aprobar: 'Aprobar', revisar: 'Revisar', ocultar: 'Ocultar', rechazar: 'Rechazar', sin_accion: 'Sin acción' };
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const corta = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

let fetchTG = (...a) => fetch(...a);   // reemplazable en pruebas
async function tg(metodo, cuerpo) {
    if (!activo()) return null;
    try {
        const r = await fetchTG(`https://api.telegram.org/bot${TOKEN()}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(10000) });
        return await r.json().catch(() => null);
    } catch (_) { return null; }
}
const enviar = (texto, extra = {}) => CHAT() ? tg('sendMessage', { chat_id: CHAT(), text: texto.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true, ...extra }) : null;

function tarjeta(d) {
    const est = d.ejecutada ? (d.deshecha?.fecha ? 'Deshecha' : 'Hecho por Nexa') : d.escalada ? 'No estuvo segura' : 'Solo registrada';
    const txt = `<b>${esc(DEC[d.decision] || d.decision)}</b> · ${esc(corta(d.objetivo?.titulo, 80))} <i>@${esc(d.objetivo?.usuario || '')}</i>\n${est}${d.confianza != null ? ` · confianza ${Math.round(d.confianza * 100)} %` : ''}\n${(d.razones || []).slice(0, 3).map(r => '• ' + esc(corta(r, 160))).join('\n')}`;
    const id = String(d._id);
    const fila = [{ text: 'De acuerdo', callback_data: `ok:${id}` }, { text: 'No de acuerdo', callback_data: `no:${id}` }];
    if (d.ejecutada && !d.deshecha?.fecha) fila.push({ text: 'Deshacer', callback_data: `undo:${id}` });
    return { texto: txt, extra: d.revision?.fecha ? {} : { reply_markup: { inline_keyboard: [fila] } } };
}

function registrar(app, { logger, consultar }) {
    // Avisos: cuando Nexa actúa sola o no está segura
    A.alDecidir?.(d => {
        if (!activo() || !CHAT() || !(d.ejecutada || d.escalada)) return;
        const t = tarjeta(d);
        enviar(`${d.ejecutada ? '✦ Nexa actuó' : '✦ Nexa no está segura'}\n\n${t.texto}`, t.extra);
    });

    // Al arrancar, apunta el bot a este servidor (si hay token)
    if (activo() && process.env.NODE_ENV !== 'test') {
        const base = process.env.NEXA_TELEGRAM_URL || app.locals.API_URL_SELF;
        if (base && /^https:\/\//.test(base)) setTimeout(() => tg('setWebhook', { url: `${base}/nexa/telegram/${SECRETO()}`, secret_token: SECRETO(), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true })
            .then(r => logger.info(`[nexa telegram] webhook ${r?.ok ? 'listo' : 'no se pudo poner: ' + (r?.description || 'sin respuesta')}`)), 3000);
    }

    app.post('/nexa/telegram/:secreto', async (req, res) => {
        const s = SECRETO();
        const ok = activo() && s && req.params.secreto === s && req.get('x-telegram-bot-api-secret-token') === s;
        if (!ok) return res.status(404).end();
        res.json({ ok: true });   // Telegram no espera: se contesta ya y se trabaja después
        try { await atender(req.body || {}); } catch (e) { logger.warn(`[nexa telegram] ${e.message}`); }
    });

    async function atender(u) {
        const msg = u.message, cb = u.callback_query;
        const chat = String((msg?.chat?.id ?? cb?.message?.chat?.id) || '');
        if (!chat) return;
        if (!CHAT()) {
            if (msg?.text?.startsWith('/start')) await tg('sendMessage', { chat_id: chat, text: `Hola. Para que Nexa te hable aquí, pon este número en Railway como NEXA_TELEGRAM_CHAT: ${chat}` });
            return;
        }
        if (chat !== CHAT()) return;   // cualquier otro chat se ignora
        if (cb) return boton(cb);
        const texto = String(msg?.text || '').trim().slice(0, 1500);
        if (!texto) return;
        const cmd = texto.split(/\s+/)[0].toLowerCase().replace(/@.*/, '');
        if (cmd === '/start' || cmd === '/ayuda') return enviar('Soy Nexa. Te aviso cuando actúo o no estoy segura.\n\n/resumen · cómo va la plataforma\n/reportes · reportes de hoy\n/pendientes · decisiones mías para revisar\n\nTambién puedes escribirme lo que quieras saber.');
        if (cmd === '/resumen') {
            const r = await A.resumen(7);
            const lista = consultar ? await consultar.acciones().catch(() => []) : [];
            return enviar(`<b>Nexa · últimos 7 días</b>\n${r.total} decisiones · ${r.pendientes} para revisar · ${r.escaladas} sin estar segura · ${r.ejecutadas} acciones hechas (${r.deshechas} deshechas)${r.acierto != null ? ` · acierto ${r.acierto} %` : ''}\n\n<b>Lo más urgente</b>\n${lista.slice(0, 6).map(x => `${x.icono} ${esc(x.texto)}`).join('\n') || 'Nada pendiente.'}`);
        }
        if (cmd === '/reportes') {
            const desde = new Date(); desde.setHours(0, 0, 0, 0);
            const l = await A.Decision.find({ evento: 'reporte', fecha: { $gte: desde } }).sort({ fecha: -1 }).limit(8).lean();
            return enviar(l.length ? `<b>Reportes de hoy (${l.length}${l.length === 8 ? '+' : ''})</b>\n${l.map(d => `• ${esc(corta(d.objetivo?.titulo, 60))} → ${esc(DEC[d.decision] || d.decision)}${d.ejecutada ? ' (hecho)' : ''}`).join('\n')}` : 'Hoy no hay reportes.');
        }
        if (cmd === '/pendientes') {
            const l = await A.Decision.find({ $or: [{ escalada: true }, { decision: { $in: ['revisar', 'ocultar', 'rechazar'] } }], 'revision.fecha': null }).sort({ escalada: -1, fecha: -1 }).limit(5).lean();
            if (!l.length) return enviar('No hay decisiones mías pendientes.');
            for (const d of l) { const t = tarjeta(d); await enviar(t.texto, t.extra); }
            return;
        }
        // Texto libre: Nexa contesta con los datos del panel
        const r = consultar ? await consultar.preguntar(texto).catch(() => null) : null;
        return enviar(r ? esc(r).slice(0, 3800) : 'No pude responder ahora. Prueba /resumen.');
    }

    async function boton(cb) {
        const [accion, id] = String(cb.data || '').split(':');
        let aviso = 'Hecho';
        if (!/^[a-f\d]{24}$/i.test(id || '')) aviso = 'No reconozco ese botón';
        else if (accion === 'ok') { const r = await A.revisar(id, { acuerdo: true, por: 'telegram' }); aviso = r.ok ? 'Anotado: Nexa acertó' : r.error; }
        else if (accion === 'no') { const r = await A.revisar(id, { acuerdo: false, por: 'telegram' }); aviso = r.ok ? 'Anotado. Si quieres enseñarle qué debió decidir, hazlo en el panel.' : r.error; }
        else if (accion === 'undo') { const r = await A.deshacer(id, 'telegram'); aviso = r.ok ? 'Deshecho: la publicación volvió a como estaba' : r.error; }
        await tg('answerCallbackQuery', { callback_query_id: cb.id, text: corta(aviso, 190) });
        if (cb.message?.message_id) await tg('editMessageReplyMarkup', { chat_id: CHAT(), message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
    }

    return { atender, _fetch: f => { fetchTG = f; } };
}

module.exports = { registrar, activo, SECRETO };
