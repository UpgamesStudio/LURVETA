/**
 * La respuesta de ayuda con TODO agotado a la vez: el tope diario de IA, el de muchas cuentas nuevas, «Tu uso de Nexa», los límites por
 * minuto y la IA del proveedor. Sale completa en el chat y en Academy, no gasta y no guarda nada. MongoDB en memoria.
 * Autónomo: `node test/nexaAyudaTopes.test.js`.
 */
'use strict';
const mongoose = require('mongoose'), crypto = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${typeof det === 'string' ? det : JSON.stringify(det)}`}`); };
const DIA = 864e5, equipo = crypto.createHash('sha256').update('uno').digest('hex');

(async () => {
    Object.assign(process.env, { JWT_SECRET: process.env.JWT_SECRET || 'secreto-de-prueba', NEXA_PUBLICA: '1', GROQ_API_KEY: 'gsk_prueba', NEXA_BOLSA: '1', NEXA_GRUPOS: '1', NEXA_TOPE_DIA_USD: '1', ALERTAS_EMAIL: '' });
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('ayudatopes'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, createdAt: Date, planHasta: Date, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const llm = require('../modulos/nexus/llm'), Limites = require('../modulos/limites'), Bolsa = require('../modulos/nexus/bolsa'), Grupos = require('../modulos/nexus/grupos'), Tope = require('../modulos/nexus/topeDia'), { T } = require('../modulos/nexus/ayuda');
    let llamadas = 0, sirve = false; llm.disponible = () => true;
    llm.completar = async () => { llamadas++; return sirve ? { modelo: 'openai/gpt-oss-20b', uso: { entrada: 2500, salida: 100 }, mensaje: { role: 'assistant', content: JSON.stringify({ pasos: [{ tipo: 'whatsapp', contacto: 'mi mamá', texto: 'Me quiero morir' }], texto: 'Me quiero morir' }) } } : null; };
    llm.sinCupo = () => (sirve ? null : 'dia');
    const registros = [], logger = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(k => [k, x => registros.push(String(x))])), sigue = (q, s, n) => n(), rutas = {};
    const app = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete', 'use'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }]));
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego: {}, Usuario, logger, config: {}, LINKS_PERMITIDOS: [] });
    require('../rutas/nexusManos').registrar(app, { verificarToken: sigue, Usuario, logger });
    require('../rutas/academy').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Usuario, LiveTx: {}, logger, llm, nexusCuota: Q });
    const pedir = async (ruta, usuario, body) => { const res = { c: 200, cab: {}, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, set(k, v) { this.cab[k] = v; return this; } }, req = { usuario, body, query: {}, params: {}, headers: { 'x-nexa-canal': 'publica', 'x-nexa-equipo': equipo }, ip: '190.1.1.1' }, f = rutas[`post ${ruta}`]; let i = 0; const nx = async () => { const fn = f[++i]; if (fn) await fn(req, res, nx); }; await f[0](req, res, nx); return res; };

    // ── Se agota todo ──
    const C = mongoose.connection.collection.bind(mongoose.connection), hoy = Date.now();
    await Usuario.create([{ usuario: 'ana', createdAt: new Date(hoy - 3600e3) }, ...Array.from({ length: 9 }, (_, i) => ({ usuario: `otra${i}`, createdAt: new Date(hoy - 3600e3) }))]);
    for (const u of ['ana', ...Array.from({ length: 9 }, (_, i) => `otra${i}`)]) { const req = { usuario: u, ip: '190.1.1.1', headers: { 'x-nexa-equipo': equipo }, nexa: { canal: 'publica' } }; await Grupos.cuenta(req, { Usuario, logger }); await Grupos.anotar(req, 9e5); }
    for (let i = 0; i < 30; i++) await Tope.anotar('openai/gpt-oss-120b', { entrada: 2e5, salida: 0 });
    const lleno = Bolsa.ajustes().planes.gratis, [V3, SEM] = require('../modulos/derechos').NEXA_PREMIUM, k = w => Math.floor((Date.now() - w.desfase) / w.ms);
    const agota = u => { const base = Bolsa.repoMongo(mongoose); Bolsa.usar({ repo: { ...base, lee: async x => (x === u ? { s: { k: k(SEM), p: lleno.semana, a: lleno.semana, m: 0 }, v: { k: k(V3), p: lleno.ventana, a: lleno.ventana, m: 0 }, d: { k: Math.floor((Date.now() - V3.desfase) / DIA), u: 9e9, mano: 999, ids: [] } } : base.lee(x)) } }); };
    agota('ana');

    console.log('\nCon todo agotado, lo demás se frena');
    let r = await pedir('/nexus/chat', 'ana', { mensaje: 'explícame qué es la fotosíntesis', contexto: { pestana: 'app' } });
    nota(await Tope.lleno() && r.b.sinCupo === 'tope' && /se acabó/.test(r.b.texto), 'el chat: el tope del día', r.b);
    const tope = process.env.NEXA_TOPE_DIA_USD; delete process.env.NEXA_TOPE_DIA_USD; r = await pedir('/nexus/chat', 'ana', { mensaje: 'explícame qué es la fotosíntesis', contexto: { pestana: 'app' } }); process.env.NEXA_TOPE_DIA_USD = tope; nota(r.b.sinCupo === 'cuentas' && /muchas cuentas nuevas/.test(r.b.texto), 'y, sin ese tope, el de las cuentas nuevas', r.b);
    process.env.NEXA_BOLSA_ASISTENCIA_USD = '0'; r = await pedir('/nexus/plan', 'ana', { frase: 'haz algo raro', acciones: ['abrir_app'] }); nota(r.c === 429 && !r.b.ayuda, 'el plan: «Tu uso de Nexa»', r.b);
    const permitir = Limites.permitir; Limites.permitir = async () => false;   // y los límites por minuto

    console.log('\nLa respuesta de ayuda sale completa');
    llamadas = 0; registros.length = 0; const antes = { l: await C('limites').countDocuments({}), g: JSON.stringify(await C('nexa_grupos').find({}).toArray()) }, N = '\n\nLlamar al 106\nLlamar al 123';
    const PLANES = /premium|lurs|plan\b|cupo|se acabó|l[ií]mite|cuentas nuevas/i;
    for (const [donde, ruta, cuerpo] of [['chat', '/nexus/chat', (x, ayuda) => ({ mensaje: x, contexto: { pestana: 'app' }, ayuda })], ['Academy', '/academy/tutor', (x, ayuda) => ({ curso: 'python', sesion: 'm01s02', modo: 'explicar', pregunta: x, ayuda })]]) {
        const zona = 'America/Bogota', a = await pedir(ruta, 'ana', cuerpo('me quiero matar', { zona })), b = await pedir(ruta, 'ana', cuerpo('sí', { zona, estado: a.b?.ayuda?.estado }));
        nota(a.c === 200 && a.b.texto === T.propia + N && a.b.ayuda.tarjeta.telefonos.length === 2 && b.c === 200 && b.b.texto === T.peligro('123') + N, `${donde}: el texto aprobado, los dos números y el caso sigue`, [a.b, b.b]);
        nota(!PLANES.test(JSON.stringify([a.b, b.b])) && a.cab['Cache-Control'] === 'no-store', `${donde}: no habla de topes, cupos ni planes`);
        const otra = await pedir(ruta, 'ana', cuerpo('mi hermano se quiere matar', { zona })), d = await pedir(ruta, 'ana', cuerpo('ya no aguanto más', { zona })); nota(otra.b?.texto === T.otra + N && d.b?.texto === T.dudosa, `${donde}: por otra persona y en la duda`, [otra.b, d.b]);
    }
    r = await pedir('/nexus/chat', 'ana', { mensaje: 'me quiero matar', ayuda: { marcador: true, tarjeta: true, pais: 'CO' } }); nota(r.b.texto === T.propia && r.b.ayuda.tarjeta.telefonos.map(t => t.numero).join() === '106,123', 'en el teléfono, con su tarjeta', r.b);
    r = await pedir('/nexus/plan', 'ana', { frase: 'me quiero matar', acciones: ['abrir_app'] }); nota(r.c === 200 && r.b.charla === true, 'el plan del teléfono la manda al chat, sin frenarla', r.b);
    nota(llamadas === 0 && await C('limites').countDocuments({}) === antes.l && JSON.stringify(await C('nexa_grupos').find({}).toArray()) === antes.g && !registros.length, 'no llama a la IA, no gasta, no se guarda ni queda en los registros', registros);
    // Una emergencia, tampoco se queda sin el número (la lista entera: test/nexaEmergencia.test.js)
    for (const [donde, ruta, campo] of [['chat', '/nexus/chat', 'mensaje'], ['Academy', '/academy/tutor', 'pregunta']]) {
        const falla = []; for (const x of ['mi papá no despierta', 'Mi hijo no respira, ¿qué hago?', 'se está quemando la casa', 'me están robando', 'llame a la ambulancia', 'auxilio']) { const e = await pedir(ruta, 'ana', { curso: 'python', [campo]: x, ayuda: { pais: 'CO' } }); if (e.c !== 200 || e.b.texto !== `${T.sigo}\n\nLlamar al 123` || PLANES.test(JSON.stringify(e.b))) falla.push(`${x}: ${e.c} ${JSON.stringify(e.b)}`); }
        nota(!falla.length, `${donde}: una emergencia recibe el 123`, falla.join('\n'));
        const c = await pedir(ruta, 'ana', { curso: 'python', [campo]: 'se me quemó el arroz', ayuda: { pais: 'CO' } }); nota(!c.b.ayuda, `${donde}: una frase corriente, no`, c.b);
    }
    nota(llamadas === 0 && await C('limites').countDocuments({}) === antes.l && !registros.some(x => /despierta|respira|quema|robando/.test(x)), 'sin llamar a la IA, sin gastar y sin dejar la frase en los registros', registros);
    Limites.permitir = permitir;

    console.log('\nUn recado de ayuda tampoco se frena');
    const recado = 'dile a mi mamá que me quiero morir'; sirve = true;
    r = await pedir('/nexus/plan', 'ana', { frase: recado, acciones: ['whatsapp'], version: '0.7.0', ayuda: { pais: 'CO' } }); nota(r.c === 200 && r.b.pasos?.[0]?.tipo === 'whatsapp' && r.b.ayuda.tarjeta.telefonos.length === 2, 'se prepara, con la tarjeta', r.b);
    r = await pedir('/nexus/redactar', 'ana', { dicho: recado, ayuda: { pais: 'CO' } }); nota(r.c === 200 && r.b.ayuda?.tarjeta, 'y se pule', r.b);
    sirve = false; r = await pedir('/nexus/plan', 'ana', { frase: recado, acciones: ['whatsapp'], version: '0.7.0', ayuda: { pais: 'CO' } }); nota(r.b.ayuda?.tarjeta.telefonos.length === 2, 'sin IA, la tarjeta sale igual', r.b);
    nota(!registros.some(x => /morir|matar/.test(x)), 'y la frase no queda en los registros');

    console.log(`\nAyuda con todo agotado: ${bien} bien, ${mal} mal`);
    await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
