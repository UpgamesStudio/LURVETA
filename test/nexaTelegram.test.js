/**
 * Nexa por Telegram (etapa 4). Autónomo: `node test/nexaTelegram.test.js`
 * Sin red: la API de Telegram y la base se simulan.
 */
'use strict';
process.env.NODE_ENV = 'test';
process.env.NEXA_TELEGRAM_TOKEN = '123456:' + 'a'.repeat(30);
delete process.env.NEXA_TELEGRAM_CHAT;
const mongoose = require('mongoose');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const cadena = v => { const c = { select: () => c, sort: () => c, limit: () => c, skip: () => c, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return c; };
mongoose.models.Juego = { findById: () => cadena(null) };

const A = require('../modulos/nexus/agente');
const ID = 'f'.repeat(24);
const DEC = { _id: ID, evento: 'reporte', objetivo: { titulo: 'Mod <raro>', usuario: 'ana' }, decision: 'ocultar', confianza: 0.95, razones: ['Dos reportes de malware.'], ejecutada: true };
A.Decision.find = () => cadena([DEC]);
A.resumen = async () => ({ total: 4, pendientes: 2, escaladas: 1, ejecutadas: 1, deshechas: 0, acierto: 80 });
const llamadas = { revisar: [], deshacer: [] };
A.revisar = async (id, o) => { llamadas.revisar.push([id, o]); return { ok: true }; };
A.deshacer = async (id, por) => { llamadas.deshacer.push([id, por]); return { ok: true }; };

const enviados = [];
const T = require('../rutas/nexaTelegram');
const rutas = {};
const app = { locals: {}, post: (r, fn) => { rutas[r] = fn; } };
const logger = { info() {}, warn() {} };
const consultar = { acciones: async () => [{ icono: '⚠️', texto: '3 publicaciones en revisión' }], preguntar: async m => `Respuesta a: ${m}` };
const tg = T.registrar(app, { logger, consultar });
tg._fetch(async (url, o) => { enviados.push({ metodo: url.split('/').pop(), cuerpo: JSON.parse(o.body) }); return { json: async () => ({ ok: true }) }; });
const espera = ms => new Promise(r => setTimeout(r, ms));
const msg = (chat, text) => ({ message: { chat: { id: chat }, text } });

(async () => {
    console.log('\nNexa por Telegram');
    await tg.atender(msg(555, '/start'));
    nota(enviados.length === 1 && /NEXA_TELEGRAM_CHAT: 555/.test(enviados[0].cuerpo.text), 'sin chat configurado, /start solo dice el número de chat');
    enviados.length = 0;
    await tg.atender(msg(555, '/pendientes'));
    nota(enviados.length === 0, 'sin chat configurado no responde nada más');

    process.env.NEXA_TELEGRAM_CHAT = '777';
    await tg.atender(msg(555, '/resumen'));
    nota(enviados.length === 0, 'un chat que no es el del dueño se ignora');
    await tg.atender(msg(777, '/resumen'));
    nota(enviados.length === 1 && /4 decisiones/.test(enviados[0].cuerpo.text) && /3 publicaciones en revisión/.test(enviados[0].cuerpo.text), '/resumen con cifras del agente y lo urgente del panel', enviados[0]?.cuerpo.text);
    enviados.length = 0;
    await tg.atender(msg(777, '/pendientes'));
    const t = enviados[0]?.cuerpo;
    nota(t && /Mod &lt;raro&gt;/.test(t.text) && t.reply_markup.inline_keyboard[0].length === 3, '/pendientes manda la decisión con botones (y Deshacer si actuó), sin HTML sin escapar', JSON.stringify(t));
    enviados.length = 0;
    await tg.atender({ callback_query: { id: 'c1', data: `undo:${ID}`, message: { chat: { id: 777 }, message_id: 9 } } });
    nota(llamadas.deshacer.length === 1 && llamadas.deshacer[0][1] === 'telegram', 'el botón Deshacer deshace y anota que fue por Telegram');
    nota(enviados.some(e => e.metodo === 'answerCallbackQuery') && enviados.some(e => e.metodo === 'editMessageReplyMarkup'), 'responde al botón y quita los botones');
    await tg.atender({ callback_query: { id: 'c2', data: `ok:${ID}`, message: { chat: { id: 777 }, message_id: 9 } } });
    nota(llamadas.revisar[0]?.[1]?.acuerdo === true, '«De acuerdo» queda anotado');
    await tg.atender({ callback_query: { id: 'c3', data: 'borrar:todo', message: { chat: { id: 777 }, message_id: 9 } } });
    nota(llamadas.revisar.length === 1 && llamadas.deshacer.length === 1, 'un botón desconocido no hace nada');
    enviados.length = 0;
    await tg.atender(msg(777, '¿cuántos reportes hubo hoy?'));
    nota(/Respuesta a: ¿cuántos reportes/.test(enviados[0]?.cuerpo.text || ''), 'el texto libre lo contesta Nexa con los datos del panel');

    // Avisos cuando Nexa actúa o no está segura
    enviados.length = 0;
    const res = { status: c => ({ end() { res.c = c; } }), json() { res.c = 200; } };
    await rutas['/nexa/telegram/:secreto']({ params: { secreto: 'malo' }, get: () => 'malo', body: msg(777, '/resumen') }, res);
    nota(res.c === 404 && enviados.length === 0, 'el webhook sin el secreto correcto responde 404 y no hace nada');
    await rutas['/nexa/telegram/:secreto']({ params: { secreto: T.SECRETO() }, get: () => T.SECRETO(), body: msg(777, '/ayuda') }, res);
    await espera(20);
    nota(res.c === 200 && /reportes de hoy/.test(enviados[0]?.cuerpo.text || ''), 'con el secreto correcto atiende el mensaje');

    console.log(`\n  ${bien} bien, ${mal} mal\n`);
    setTimeout(() => process.exit(mal ? 1 : 0), 30);
})().catch(e => { console.error(e); process.exit(1); });
