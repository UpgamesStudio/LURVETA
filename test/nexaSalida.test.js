/**
 * El día de la salida: «Tu uso de Nexa» (NEXA_BOLSA) y las creaciones (NEXA_CREACIONES y NEXA_CREACIONES_PLANES) encendidas a la vez, con
 * cuentas Gratis, Premium y Avanzado, por las rutas de verdad. La IA es un Groq de mentira en este equipo que puede quedarse sin cupo por
 * minuto o por día a mitad de una creación. Sin red ni gasto. Autónomo: `node test/nexaSalida.test.js`.
 */
'use strict';
const http = require('node:http');
for (const k of Object.keys(process.env)) if (/^(NEXA_|IA_|GROQ)/.test(k)) delete process.env[k];
Object.assign(process.env, { NEXA_BOLSA: '1', NEXA_CREACIONES: '1', NEXA_CREACIONES_PLANES: '1', NEXA_PUBLICA: '1', GROQ_API_KEY: 'gsk_prueba' });
let bien = 0, mal = 0;
const nota = (ok, t, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)?.slice(0, 900)}`}`); };
const DIA = 864e5, HORA = 36e5, dormir = ms => new Promise(k => setTimeout(k, ms));
const deVerdad = Date.now; let salto = 0; Date.now = () => deVerdad() + salto;   // los descansos se prueban sin esperar

// ── El Groq de mentira ──
const PAGINA = { titulo: 'Cumpleaños de Samuel', bajada: 'Te invitamos a celebrar con nosotros.', color: 'azul', voz: 'Listo, hice la invitación.', faltan: [], bloques: [{ tipo: 'texto', titulo: 'La fiesta', parrafos: ['Va a haber torta, música y juegos para todos.'] }, { tipo: 'puntos', titulo: 'Qué traer', puntos: [{ nombre: 'Ropa cómoda', detalle: 'Vamos a jugar en el patio.' }, { nombre: 'Muchas ganas', detalle: 'De bailar y de comer torta.' }] }] };
let sinCupo = null, hechas = [], recibe = [];   // recibe: todo lo que le llega a la IA
const groq = http.createServer((q, s) => { let c = ''; q.on('data', x => { c += x; }); q.on('end', () => {
    if (!q.url.endsWith('/chat/completions')) return s.end('{"data":[]}');
    const b = JSON.parse(c), forma = b.response_format?.json_schema?.name || 'chat';
    const cab = { 'content-type': 'application/json', 'x-ratelimit-limit-tokens': '8000', 'x-ratelimit-remaining-tokens': '7900', 'x-ratelimit-reset-tokens': '1s' };
    if (sinCupo) { hechas.push('429'); const d = sinCupo === 'dia'; s.writeHead(429, { ...cab, 'retry-after': d ? '1500' : '2' }); return s.end(JSON.stringify({ error: { message: d ? 'Rate limit reached on tokens per day (TPD)' : 'Rate limit reached on tokens per minute (TPM)', code: 'rate_limit_exceeded' } })); }
    recibe.push(c); hechas.push(forma);
    // «¿Qué trae Premium?»: la IA consulta la regla oficial, como hace la de verdad
    if (/qué trae premium/i.test(b.messages?.findLast?.(x => x.role === 'user')?.content || '') && b.tools?.length && !b.messages.some(x => x.role === 'tool')) { s.writeHead(200, cab); return s.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: ['premium', 'academy', 'blogs', 'pagos'].map((t, i) => ({ id: 't' + i, type: 'function', function: { name: 'reglas_upgames', arguments: JSON.stringify({ tema: t }) } })) } }], usage: { prompt_tokens: 3000, completion_tokens: 50, total_tokens: 3050 } })); }
    const dice = forma === 'plan' ? { tema: '', articulos: [], no_puede_faltar: [] } : forma === 'pagina' ? PAGINA : forma === 'chat' ? null : {};
    s.writeHead(200, cab); s.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: dice ? JSON.stringify(dice) : 'Hola, cuéntame.' } }], usage: { prompt_tokens: 3000, completion_tokens: 900, total_tokens: 3900 } }));
}); });

(async () => {
    await new Promise(k => groq.listen(0, '127.0.0.1', k)); process.env.GROQ_API_URL = `http://127.0.0.1:${groq.address().port}`;
    const mongoose = require('mongoose'), { MongoMemoryServer } = require('mongodb-memory-server'), m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexasalida'));
    const B = require('../modulos/nexus/bolsa'), P = require('../modulos/nexus/planApp'), G = require('../modulos/creaciones/guardado'), C = require('../rutas/creaciones'), L = require('../modulos/limites');
    const memoria = B.repoMemoria(); B.usar({ repo: memoria, ahora: () => Date.now() });
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date, avanzadoHasta: Date, iaCreditos: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const en = d => new Date(Date.now() + d * DIA), PLAN = { gratis: {}, premium: { planHasta: en(20) }, avanzada: { planHasta: en(20), avanzadoHasta: en(20) }, vencida: { planHasta: en(-1) } };
    await Usuario.create(['gratis', 'premium', 'avanzada', 'vencida', 'pide', 'corta', 'espera', 'borra', 'cambia', 'wiki'].map(u => ({ usuario: u, iaCreditos: 0, ...(PLAN[u] || PLAN.premium) })));
    const rutas = {}, errores = [], sigue = (q, s, n) => n(), app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }])), logger = { info() {}, debug() {}, warn: x => errores.push(x), error: x => errores.push(x) };
    const deps = { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego: { findOne: () => ({ select: () => ({ lean: async () => null }) }) }, Usuario, logger, config: { CPM_VALUE: 1, AUTHOR_PERCENTAGE: 1, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: [] };
    require('../rutas/nexus').registrar(app, deps); require('../rutas/nexusManos').registrar(app, deps);
    // La fila: el reloj de cada 15 s se mueve a mano
    let mover = () => {}; const ponReloj = global.setInterval; global.setInterval = (f, ms) => { if (ms === 15e3) { mover = f; return { unref() {} }; } return ponReloj(f, ms); };
    const H = require('../modulos/creaciones/hacer'), R = G.repoMemoria(); let falla = null, veces = 0;
    C.registrar(app, { verificarToken: sigue, Usuario, logger, mongoose, repo: R, esDueno: async () => false, hacer: { ...H, hacer: o => { veces++; return falla ? falla(o) : H.hacer({ ...o, buscar: async () => [], buscarHechos: async () => [], articulos: async () => [] }); } } }); global.setInterval = ponReloj;
    const pide = async (u, ruta, body = {}, id) => { const res = { c: 200, b: null, headersSent: false, status(c) { this.c = c; return this; }, json(b) { this.b = b; this.headersSent = true; return this; }, set() { return this; } }, f = rutas[ruta], req = { usuario: u, body, params: { id }, headers: { 'x-nexa-canal': 'publica' }, query: {}, ip: '127.0.0.1' }; let i = 0; const next = async () => { const g = f[++i]; if (g) await g(req, res, next); }; await f[0](req, res, next); return res; };
    let n = 0; const crea = (u, clase = 'pagina', pedido = 'una invitación para el cumpleaños de Samuel') => pide(u, 'post /creaciones', { clase, pedido, id: `pedido-${++n}-abc` });
    const una = async (u, id) => (await pide(u, 'get /creaciones/:id', {}, id)).b.creacion, puntos = async u => { const e = await memoria.lee(u); return e ? { usado: e.s.p, apartado: e.r.length } : { usado: 0, apartado: 0 }; };
    const hasta = async (f, ms = 8000) => { for (const t = deVerdad(); deVerdad() - t < ms;) { if (await f()) return true; await dormir(25); } return false; }, lista = (u, id) => hasta(async () => (await una(u, id))?.estado !== 'creando');
    const lleva = async (u, v, s = v) => { const e = await memoria.lee(u); await memoria.pon(u, e?.rev, { ...(e || { r: [] }), v: { p: v, a: 0, m: 0, k: Math.floor((Date.now() - 5 * HORA) / (3 * HORA)) }, s: { p: s, a: 0, m: 0, k: Math.floor((Date.now() - 4 * DIA - 5 * HORA) / (7 * DIA)) } }); };

    console.log('\nLo que anuncia cada plan');
    const F = P.publico(PLAN.gratis).funciones, trae = u => P.publico(PLAN[u]).funciones.filter(f => f.incluida).map(f => f.id);
    nota(['paginas', 'modelos_3d', 'documentos'].every(i => F.some(f => f.id === i && f.plan === 'premium' && !f.incluida) && trae('premium').includes(i) && trae('avanzada').includes(i)), 'páginas, modelos 3D y documentos: con Premium y con Avanzado', F);
    nota(!F.some(f => ['encargos', 'rutinas_solas', 'rutinas_libres', 'varios_equipos'].includes(f.id)), 'lo que sigue apagado no se anuncia');

    const nombre = id => F.find(f => f.id === id)?.nombre; nota(nombre('uso_gratis') === 'Uso de Nexa para conversar. Se renueva cada 3 horas, con límite semanal' && nombre('uso_premium') === 'El doble de uso de Nexa cada 3 horas, con límite semanal' && nombre('uso_avanzado') === '6 veces el uso de Gratis cada 3 horas, con límite semanal' && !nombre('conversar_mas'), 'los cupos nuevos, no los de «50 cada 3 horas»', F);
    const T = require('../rutas/tienda'), D = require('../modulos/derechos'), sabe = require('../modulos/nexus/conocimiento').conocimiento({ config: deps.config, LINKS_PERMITIDOS: [] }), web = T.beneficios().join(' · ');
    nota(/El doble de uso de Nexa cada 3 horas, con límite semanal/.test(web) && /Nexa te hace páginas, modelos 3D y documentos/.test(web) && !/\b50 (?:mensajes|usos)/.test(web + D.nexaPremiumTexto()), 'los planes de la web dicen lo mismo', web);
    nota(/se piden páginas, modelos 3D y documentos hablando/.test(sabe.premium) && !/\b50 (?:mensajes|usos)|\b10 mensajes/.test(Object.values(sabe).join(' ')), 'y lo que Nexa sabe de sí misma también', sabe.premium);
    delete process.env.NEXA_PUBLICA; nota(!/Nexa te hace/.test(T.beneficios().join()), 'con la app cerrada, la web no ofrece crear'); process.env.NEXA_PUBLICA = '1';
    process.env.NEXA_BOLSA = '0'; nota(P.publico({}).funciones.some(f => f.id === 'conversar_mas') && !P.publico({}).funciones.some(f => /^uso_/.test(f.id)), 'sin los cupos nuevos, vuelve la frase de antes'); process.env.NEXA_BOLSA = '1';

    console.log('\nQuién crea y qué gasta');
    let r = await crea('gratis'); nota(r.c === 402 && r.b.code === 'PLAN' && r.b.plan === 'premium' && !r.b.uso && !hechas.length && (await puntos('gratis')).usado === 0, 'Gratis no crea: le dice con qué plan viene, sin llamar a la IA ni gastar', r.b);
    r = await crea('vencida', 'word', 'una carta'); nota(r.c === 402 && r.b.plan === 'premium', 'con el plan vencido, igual que Gratis', r.b);
    for (const u of ['premium', 'avanzada']) {
        hechas = []; r = await crea(u); const id = r.b.creacion?.id; nota(r.c === 200 && (await puntos(u)).apartado === 1, `${u}: empieza y aparta lo suyo`, r.b); await lista(u, id);
        const c = await una(u, id), g = await puntos(u), v = hechas.length, debe = B.puntosDe(B.microUsd('openai/gpt-oss-120b', { entrada: 3000 * v, salida: 900 * v }), 'premium');
        nota(c.estado === 'lista' && !g.apartado && g.usado === Math.max(150, debe), `${u}: queda lista y gasta lo que costó (${debe} puntos en ${v} peticiones)`, [c, g, debe]);
    }
    const antes = (await puntos('premium')).usado; falla = async () => ({ ok: true, json: { a: 1 }, titulo: 'x', leer: 'x', uso: { entrada: 300, salida: 60, vueltas: 1 } }); r = await crea('premium', 'modelo', 'un cubo'); await lista('premium', r.b.creacion.id);
    nota((await puntos('premium')).usado - antes === 150, 'una muy barata: el mínimo, 150', await puntos('premium')); falla = null;

    console.log('\nLo que no sale no se cobra');
    const base = (await puntos('premium')).usado, igual = async () => { const p = await puntos('premium'); return p.usado === base && !p.apartado; };
    falla = async () => ({ ok: false, motivo: 'NO_SALIO', uso: { entrada: 9000, salida: 4000 } }); r = await crea('premium'); await lista('premium', r.b.creacion.id); let c = await una('premium', r.b.creacion.id); nota(c.estado === 'fallo' && /No me quedó bien/.test(c.error) && await igual(), 'si no quedó bien, vuelve todo', [c, await puntos('premium')]);
    falla = async () => { throw new Error('se rompió'); }; r = await crea('premium'); await dormir(80); c = await una('premium', r.b.creacion.id); nota(c.estado === 'creando' && (await puntos('premium')).apartado === 1, 'si se rompe por dentro, no la bota: la intenta después', c);
    r = await pide('premium', 'delete /creaciones/:id', {}, c.id); nota(r.c === 200 && await igual(), 'si la persona la cancela, lo apartado vuelve ya', await puntos('premium'));
    falla = async () => { await dormir(150); return { ok: true, json: { a: 1 }, titulo: 'x', leer: 'x', uso: { entrada: 9000, salida: 4000 } }; }; r = await crea('premium'); await dormir(30); await pide('premium', 'delete /creaciones/:id', {}, r.b.creacion.id); await dormir(250); nota(await igual(), 'cancelada mientras se hacía: tampoco se cobra al terminar', await puntos('premium'));
    r = await Promise.all([crea('premium'), crea('premium')]); await pide('premium', 'delete /creaciones'); await dormir(250); nota(await igual(), 'y al borrarlas todas', await puntos('premium')); falla = null;

    console.log('\nSi no alcanza');
    r = await crea('premium'); nota(r.c === 429 && r.b.code === 'RAPIDO' && /^Vas muy rápido/.test(r.b.error) && await igual(), 'siete en un minuto: que espere un momento, no que vuelva mañana', r.b); salto += 61e3;
    await lleva('premium', 10900, 20000); hechas = []; r = await crea('premium'); nota(r.c === 402 && r.b.code === 'IA_LIMITE' && /^No te alcanza tu uso de Nexa para esto\. Se renueva el \S+, \d{1,2}:\d\d .*hora de Colombia\)\.$/.test(r.b.error) && !hechas.length && !/Premium|Avanzado|plan/i.test(r.b.error), 'lo dice con la hora en que se renueva, sin llamar a la IA y sin ofrecer un plan', r.b);
    nota((await pide('premium', 'post /nexus/chat', { mensaje: 'hola' })).c === 200, 'y conversar, que cabe, sigue');
    await lleva('premium', 100, 69900); r = await crea('premium'); nota(r.c === 402 && new Date((await B.vuelve('premium', PLAN.premium))) > Date.now() + 1 && +(await B.vuelve('premium', PLAN.premium)) === +(await B.estado('premium', PLAN.premium)).limites[1].reinicio, 'si lo lleno es la semana, dice el día de la semana', r.b);
    await lleva('avanzada', 10900, 20000); r = await crea('avanzada'); nota(r.c === 200, 'a Avanzado, con lo mismo gastado, todavía le alcanza', r.b); await lista('avanzada', r.b.creacion.id);

    console.log('\nLa IA se queda sin cupo');
    // Del día, antes de empezar
    sinCupo = 'dia'; hechas = []; let p0 = await puntos('espera'); r = await crea('espera'); const id = r.b.creacion.id; await dormir(150); c = await una('espera', id);
    nota(r.c === 200 && c.estado === 'creando', 'la recibe y queda en la fila', c); const gastoPeticiones = hechas.length;
    const vuelta = async ms => { salto += ms; for (const x of R.L.values()) if (x.estado === 'creando') x.hasta = new Date(deVerdad() - 1); const v = veces; mover(); await hasta(() => veces > v, 400); await dormir(120); };
    for (const ms of [31e3, 61e3, 121e3]) await vuelta(ms); c = await una('espera', id);
    nota(c.demorada === true && hechas.length === gastoPeticiones, `mientras la IA descansa la revisa sin mandarle nada (${gastoPeticiones} al empezar, ${hechas.length - gastoPeticiones} después)`, [c, hechas]);
    r = await pide('gratis', 'post /nexus/chat', { mensaje: 'explícame qué es la fotosíntesis', contexto: { pestana: 'app' } }); nota(r.c === 200 && r.b.sinCupo === 'dia' && r.b.cuota.uso.queda === 100 && /Es el límite de todo Lurveta, no el tuyo, y no te desconté nada/.test(r.b.texto) && !/plan|Premium|Lurs/i.test(r.b.texto), 'conversar: dice que es la IA y no su cupo, no gasta y no ofrece un plan', r.b);
    await lleva('gratis', 5500, 5500); r = await pide('gratis', 'post /nexus/chat', { mensaje: 'hola' }); nota(r.c === 402 && r.b.code === 'IA_LIMITE' && /Se acabó tu uso de Nexa/.test(r.b.error) && !r.b.sinCupo, 'y si lo que se acabó es su cupo, dice eso otro', r.b);
    sinCupo = null; salto += 11 * 60e3; await vuelta(1); await hasta(async () => (await una('espera', id)).estado === 'lista', 6000); c = await una('espera', id); let g = await puntos('espera');
    nota(c.estado === 'lista' && !g.apartado && g.usado >= 150, 'cuando la IA vuelve, la termina y ahí sí la cobra', [c, g]);
    // Del día, a mitad: ya había una primera versión
    hechas = []; let guardado = null;
    falla = async o => { guardado = o.seguir; if (veces1++ === 0) return { ok: true, cortada: true, sigue: { plan: { articulos: [] }, json: PAGINA, uso: { entrada: 6000, salida: 1800, vueltas: 2 } }, json: PAGINA, titulo: 'a', leer: 'a', uso: { entrada: 6000, salida: 1800 } }; return H.hacer({ ...o, buscar: async () => [], buscarHechos: async () => [], articulos: async () => [] }); }; let veces1 = 0;
    r = await crea('corta'); await dormir(80); c = await una('corta', r.b.creacion.id); nota(c.estado === 'creando' && (await puntos('corta')).apartado === 1, 'cortada a mitad: espera, y todavía no cobra', c);
    await vuelta(31e3); await lista('corta', c.id); c = await una('corta', c.id); g = await puntos('corta');
    nota(guardado?.json?.titulo === PAGINA.titulo && c.estado === 'lista' && !hechas.includes('pagina') && !hechas.includes('plan'), 'sigue con lo que ya tenía: no la hace otra vez desde cero', [hechas, c]); nota(!g.apartado && g.usado === Math.max(150, B.puntosDe(B.microUsd('openai/gpt-oss-120b', { entrada: 6000 + 3000 * hechas.length, salida: 1800 + 900 * hechas.length }), 'premium')), 'y cobra una sola vez lo que costó entera', g);
    // Si nunca vuelve
    falla = async () => ({ ok: false, motivo: 'SIN_IA', uso: { entrada: 0, salida: 0 } }); p0 = await puntos('pide'); veces = 0; r = await crea('pide'); await dormir(60); for (const ms of C.ESPERAS) await vuelta(ms + 1000); await dormir(60); c = await una('pide', r.b.creacion.id); g = await puntos('pide');
    nota(c.estado === 'fallo' && c.error === 'No pude hacerlo ahora. Prueba en un rato.' && veces === C.ESPERAS.length + 1 && g.usado === p0.usado && !g.apartado, `si la IA no vuelve, a las ${(C.ESPERAS.reduce((a, b) => a + b) / HORA).toFixed(1)} horas lo dice y no cobra`, [c, veces, g]); await vuelta(HORA); nota(veces === C.ESPERAS.length + 1, 'y ahí para: no sigue dando vueltas', veces);
    // La Wikipedia no contesta
    veces = 0; falla = async () => ({ ok: true, cortada: true, porFuente: true, sigue: { json: PAGINA }, json: PAGINA, titulo: 'a', leer: 'a', voz: 'Hay datos que no pude comprobar.', uso: { entrada: 6000, salida: 1800 } }); r = await crea('wiki'); await dormir(60); for (let i = 0; i < 4; i++) await vuelta(C.ESPERAS[i] + 1000); c = await una('wiki', r.b.creacion.id); nota(c.estado === 'lista' && veces === 3, 'si la que no contesta es la Wikipedia, dos intentos más y la entrega con el aviso', [veces, c]);
    // Un cambio
    falla = async () => ({ ok: true, json: PAGINA, titulo: 'a', leer: 'uno', uso: { entrada: 3000, salida: 900 } }); r = await crea('cambia'); await lista('cambia', r.b.creacion.id); const tenia = await puntos('cambia');
    falla = async () => ({ ok: false, motivo: 'SIN_IA' }); await pide('cambia', 'post /creaciones/:id/cambiar', { cambio: 'más azul' }, r.b.creacion.id); await dormir(60); for (const ms of C.ESPERAS) await vuelta(ms + 1000); await dormir(60); c = await una('cambia', r.b.creacion.id); g = await puntos('cambia');
    nota(c.estado === 'lista' && /La dejé como estaba/.test(c.aviso) && !g.apartado && g.usado <= tenia.usado, 'un cambio que no se pudo hacer deja la de antes y no cobra', [c, tenia, g]); falla = null;

    console.log('\nEl uso se dice en porcentaje, nunca en mensajes');
    salto += 4 * HORA; sinCupo = null; const NUM = /\b(?:55|110|330|350|700|1[.,]?200)\s+(?:mensajes|usos|preguntas)|\d+\s+(?:mensajes|usos)[^.»"]{0,40}(?:cada 3 horas|por semana|a la semana|al día)|mensajes? típic/i;
    await lleva('avanzada', 9900, 20000); hechas = []; r = await pide('avanzada', 'post /nexus/chat', { mensaje: '¿Cuánto me queda de mi uso de Nexa?' }); nota(r.c === 200 && /^Te queda 70 % de tu uso de Nexa de estas 3 horas\. Se renueva (?:hoy|mañana) a las? \d{1,2}:00 .*\.$/.test(r.b.texto) && !hechas.length && r.b.cuota.uso.queda === 70, 'si le preguntan cuánto queda: el porcentaje y la hora, sin IA y sin gastar', r.b);
    await lleva('gratis', 5500, 5500); r = await pide('gratis', 'post /nexus/chat', { mensaje: 'cuántos mensajes me quedan' }); nota(r.c === 200 && /^Se acabó tu uso de Nexa de estas 3 horas\. Se renueva/.test(r.b.texto) && !NUM.test(r.b.texto), 'también cuando ya no queda nada', r.b);
    await lleva('premium', 100, 100); recibe = []; r = await pide('premium', 'post /nexus/chat', { mensaje: '¿Qué trae Premium?' }); const todo = recibe.join('\n'); nota(r.c === 200 && /El uso se mide por el trabajo de cada respuesta/.test(todo) && /el doble de uso de Nexa cada 3 horas/.test(todo) && !NUM.test(todo), '«¿qué trae Premium?»: a la IA no le llega ningún número de mensajes', NUM.exec(todo)?.[0] || recibe.length);
    sinCupo = 'dia'; r = await pide('premium', 'post /nexus/chat', { mensaje: '¿Qué trae Premium?' }); nota(r.c === 200 && /el doble de uso de Nexa cada 3 horas, con límite semanal/.test(r.b.texto) && !NUM.test(r.b.texto), 'y sin IA contesta lo mismo, sin números', r.b.texto); sinCupo = null;

    console.log('\nAl encender los cupos nuevos');
    await Usuario.create([{ usuario: 'usó-hoy', iaCreditos: 0, iaUso: { dia: new Date(Date.now() - 5 * HORA).toISOString().slice(0, 10), usados: 10 } }, { usuario: 'pagó', ...PLAN.premium, planHasta: new Date(Date.now() + 9 * DIA), iaCreditos: 0 }]); salto += 11 * 60e3;
    r = await pide('usó-hoy', 'post /nexus/chat', { mensaje: 'hola' }); nota(r.c === 200 && r.b.cuota.uso.limites[0].queda >= 96 && r.b.cuota.uso.limites[1].queda >= 98 && r.b.cuota.restantesHoy === 54, 'quien había gastado sus 10 de hoy puede seguir con los nuevos', r.b.cuota);
    r = await pide('pagó', 'get /nexus/cuota'); nota(r.b.uso.conserva?.hasta && !('quedan' in r.b.uso.conserva) && (await B.estado('pagó', PLAN.premium)).conserva.quedan === 50 && r.b.premiumLimites[0].max === 110, 'quien ya había pagado tiene los nuevos y conserva los 50 de antes hasta que venza', r.b.uso);
    r = await pide('premium', 'get /creaciones'); nota(r.b.puede.pagina && r.b.puede.modelo && r.b.puede.documento && r.b.topes.pagina === 100, 'la app ve que puede crear, y los topes del mes', r.b.puede);
    nota(!errores.some(e => /TypeError|ReferenceError|bolsa:/.test(e)), 'sin errores en el registro', errores.slice(0, 5));
    console.log(`\nCupos y creaciones juntos: ${bien} bien, ${mal} mal`); groq.close(); await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
