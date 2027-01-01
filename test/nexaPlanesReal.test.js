/**
 * Cada función de los planes de Nexa contra el servidor de verdad: `index.js` levantado entero, con su MongoDB y peticiones HTTP a
 * la ruta, como las manda la app pública. Nada simulado del servidor. Lo único de mentira es el proveedor de la IA, un servidor
 * aparte en este mismo equipo (GROQ_API_URL): así no se gasta, y se cuenta cuántas veces lo llamó.
 *
 * Cuentas: Gratis, Premium, Avanzado, una con todo vencido, una con Avanzado vencido y Premium al día, y la dueña. Las seis tienen
 * las mismas publicaciones: lo único que cambia es el plan. Se levanta tres veces:
 *   1. como el día de la salida; 2. además con páginas, modelos 3D, documentos y encargos abiertos a los planes; 3. con esos cerrados.
 *
 * estafas, estilos, dia_armado y publicar_luego trabajan en el celular: del servidor solo dependen de lo que dice /nexus/app/plan, y
 * eso se prueba aquí. El trabajo se prueba en la app.
 *
 * Autónomo: `node test/nexaPlanesReal.test.js`.
 */
'use strict';
const { spawn } = require('node:child_process'), http = require('node:http'), path = require('node:path'), crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');
const { MongoMemoryServer } = require('mongodb-memory-server');
const M = require('./datos/creaciones.json');

let bien = 0, mal = 0;
const nota = (ok, t, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)?.slice(0, 700)}`}`); };
const espera = ms => new Promise(k => setTimeout(k, ms));
const DIA = 864e5, DUENA = 'duena@ejemplo.test', SECRETO = crypto.randomBytes(24).toString('hex');

// ── La IA de mentira ──
const PAGINA = { titulo: 'Cumpleaños de Samuel', bajada: 'Te invitamos a celebrar con nosotros.', color: 'azul', voz: 'Listo, hice la invitación.', faltan: [], bloques: [{ tipo: 'texto', titulo: 'La fiesta', parrafos: ['Va a haber torta, música y juegos para todos.'] }, { tipo: 'puntos', titulo: 'Qué traer', puntos: [{ nombre: 'Ropa cómoda', detalle: 'Vamos a jugar en el patio.' }, { nombre: 'Muchas ganas', detalle: 'De bailar y de comer torta.' }] }] };
const AJUSTE = { sirve: true, nombre: '', descripcion: '', medidas: { ancho: null, alto: null, fondo: null }, colores: [], piezas: [], quitar: [], agregar: [], supuse: [], voz: 'Quedó lista.' };
const FORMAS = { pagina: PAGINA, modelo: M.mesita, ajuste: AJUSTE, word: M.w1, plan: { tema: '', articulos: [], no_puede_faltar: [] }, orden: { piensa: '', orden: [], cambiar: [] }, quiz: { respuestas: [] } };
const llamadas = []; let guion = [];
const ia = http.createServer((q, s) => {
    const t = []; q.on('data', x => t.push(x)); q.on('end', () => {
        const di = o => { s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(o)); };
        if (!q.url.endsWith('/chat/completions')) return di({ data: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'].map(id => ({ id, active: true })) });
        const b = JSON.parse(Buffer.concat(t) || '{}'), forma = b.response_format?.json_schema?.name, casa = /Eres Nexa y trabajas sola en tu casa/.test(b.messages?.[0]?.content);
        llamadas.push(forma || (casa ? 'casa' : 'otra'));
        const r = forma ? FORMAS[forma] : casa ? guion.shift() || { accion: 'anotar', texto: 'nada' } : { respuesta: '', motivo: '', urgente: false, fin: false };
        di({ id: 'x', model: b.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(r ?? {}) } }], usage: { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200 } });
    });
});
const gastadas = () => llamadas.filter(x => x !== 'otra').length;

// ── El servidor ──
async function servidor(uri, extra) {
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: SECRETO, PORT: String(PORT), NODE_ENV: 'development', OWNER_EMAIL: DUENA,
        GROQ_API_KEY: 'gsk_de_mentira', GROQ_API_URL: `http://127.0.0.1:${ia.address().port}/v1`, RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '', NEXA_BOLSA: '', NEXA_CREACIONES: '', NEXA_CREACIONES_PLANES: '', NEXA_CASA: '', NEXA_CASA_PLANES: '', ...extra } });
    let log = '', vivo = false; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    for (let i = 0; i < 160 && !vivo; i++) { try { vivo = (await fetch(A + '/salud')).ok; } catch (_) { /* todavía no */ } if (!vivo) await espera(250); }
    if (!vivo) { srv.kill(); throw new Error('El servidor no arrancó:\n' + log.slice(-3000)); }
    return { A, log: () => log, cerrar: () => new Promise(ok => { srv.once('exit', ok); srv.kill(); setTimeout(() => srv.kill('SIGKILL'), 8000).unref(); }) };
}

(async () => {
    await new Promise(ok => ia.listen(0, '127.0.0.1', ok));
    const m = await MongoMemoryServer.create(), uri = m.getUri('upgames'), cli = await MongoClient.connect(m.getUri()), db = cli.db('upgames');
    const pass = await bcrypt.hash('clave-de-prueba', 4), ya = Date.now(), lejos = new Date(ya + 30 * DIA), pasado = new Date(ya - DIA);
    const PLAN = { gratis: {}, premium: { planHasta: lejos }, avanzada: { planHasta: lejos, avanzadoHasta: lejos }, vencida: { planHasta: pasado, avanzadoHasta: pasado }, amedias: { planHasta: lejos, avanzadoHasta: pasado }, duena: {} };
    const GENTE = Object.keys(PLAN), NIVEL = { gratis: 0, vencida: 0, duena: 0, premium: 1, amedias: 1, avanzada: 2 };
    const cuenta = (usuario, mas) => db.collection('usuarios').insertOne({ usuario, email: usuario === 'duena' ? DUENA : `${usuario}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, monedas: 0, saldo: 0, ucv: 2, siguiendo: [], listaSeguidores: [], bloqueados: [], createdAt: new Date(), ...mas });
    for (const u of GENTE) await cuenta(u, { ...PLAN[u], siguiendo: ['clienta'], listaSeguidores: ['clienta'] });
    await cuenta('clienta', { siguiendo: GENTE, listaSeguidores: GENTE });

    // Las mismas publicaciones para todas: la nueva, de hace 20 días, y la vieja, de hace 40. Las cifras de cada día, a mano
    const dia = t => new Date(t - 5 * 3600e3).toISOString().slice(0, 10), hace = n => new Date(ya - n * DIA), filas = {}, pub = {};
    const hoyCol = new Date(ya - 5 * 3600e3), lunes = Date.parse(dia(ya)) - ((hoyCol.getUTCDay() + 6) % 7) * DIA, inicio = hoyCol.getUTCDay() === 0 && hoyCol.getUTCHours() >= 18 ? lunes : lunes - 7 * DIA;
    const semana = de => Array.from({ length: 7 }, (_, i) => new Date(de + i * DIA).toISOString().slice(0, 10)), pasada = semana(inicio), previa = semana(inicio - 7 * DIA);
    const CIFRAS = [['nueva', dia(ya), 38, 21], ['nueva', dia(ya - DIA), 26, 9], ['vieja', dia(ya), 0, 5], ['nueva', dia(+hace(20)), 200, 800], ['nueva', dia(+hace(16)), 10, 100], ['vieja', dia(+hace(40)), 140, 640], ['vieja', dia(+hace(30)), 99, 99], ['nueva', pasada[3], 52, 60], ['vieja', pasada[0], 7, 3], ['nueva', previa[2], 20, 2]];
    for (const [cual, d, bajan, ven] of CIFRAS) { const x = filas[`${cual}:${d}`] ??= { cual, dia: d, d: 0, v: 0 }; x.d += bajan; x.v += ven; }
    const suma = (cual, dias, k = 'd') => Object.values(filas).filter(x => (!cual || x.cual === cual) && dias.includes(x.dia)).reduce((s, x) => s + x[k], 0);
    const primeros = n => Array.from({ length: 7 }, (_, i) => dia(+hace(n) + i * DIA));
    for (const u of GENTE) {
        const j = await db.collection('juegos').insertMany([['Focus Timer', 20, 262, 9], ['Mapa de notas', 40, 160, 4]].map(([title, n, d, l]) => ({ usuario: u, title, link: 'https://ejemplo.test/x', status: 'aprobado', linkStatus: 'online', visibility: 'public', descargasEfectivas: d, vistas: 900, likesCount: l, createdAt: hace(n), updatedAt: hace(n) })));
        pub[u] = { nueva: String(j.insertedIds[0]), vieja: String(j.insertedIds[1]) };
        await db.collection('stats_items').insertMany(Object.values(filas).map(({ cual, ...x }) => ({ _id: `${pub[u][cual]}:${x.dia}`, itemId: pub[u][cual], autor: u, fecha: new Date(), ...x })));
        await db.collection('comentarios').insertOne({ usuario: 'clienta', texto: 'muy buena', itemId: pub[u].nueva, fecha: new Date() });
    }

    const fichas = {}; let S = null, pedidos = 0;
    /** Como la app pública, salvo que se diga otra cosa. `duena` sin canal es su versión de prueba. */
    const pide = async (u, met, ruta, b, { prueba = false, casa = null } = {}) => {
        const r = await fetch(S.A + ruta, { method: met, headers: { ...(casa ? { Authorization: `Casa ${casa}` } : u ? { Authorization: `Bearer ${fichas[u]}` } : {}), ...(prueba ? {} : { 'X-Nexa-Canal': 'publica' }), ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
        const buf = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(buf); } catch (_) { /* un archivo o una página */ } return { c: r.status, b: j, buf, t: buf.toString('utf8') };
    };
    const PLANPIDE = { premium: 1, avanzado: 2 };
    /** Quién entra y quién no, con las cinco cuentas. → lo que le respondió a quien sí */
    async function puerta(id, plan, met, ruta, cuerpo) {
        const r = {}; for (const u of GENTE) r[u] = await pide(u, met, ruta, typeof cuerpo === 'function' ? cuerpo(u) : cuerpo);
        const si = GENTE.filter(u => NIVEL[u] >= PLANPIDE[plan]), no = GENTE.filter(u => NIVEL[u] < PLANPIDE[plan]);
        nota(si.every(u => r[u].c === 200), `${id}: entra${si.length > 1 ? 'n' : ''} ${si.join(', ')}`, si.map(u => [u, r[u].c, r[u].b]));
        nota(no.every(u => r[u].c === 402 && r[u].b?.code === 'PLAN' && r[u].b.plan === plan && r[u].b.funcion === id), `${id}: 402 y «viene con ${plan}» para ${no.join(', ')}`, no.map(u => [u, r[u].c, r[u].b]));
        nota((await pide(null, met, ruta, typeof cuerpo === 'function' ? cuerpo('gratis') : cuerpo)).c === 401, `${id}: sin sesión, no`);
        return r;
    }
    const lista = async (u, op) => { const r = await pide(u, 'GET', '/nexus/app/plan', null, op); return { ...r.b, c: r.c, tiene: Object.fromEntries((r.b?.funciones || []).map(f => [f.id, f.incluida])) }; };
    const SIEMPRE = ['estafas', 'conversar_mas', 'contesto', 'resumen_dia', 'comparar', 'estilos', 'dia_armado', 'contesto_fino', 'publicar_luego', 'alertas', 'informe'];
    const CREAN = ['paginas', 'modelos_3d', 'documentos'], CERRADAS = ['lurveta_voz', 'rutinas_solas', 'rutinas_libres', 'varios_equipos', 'primero'];
    const PLANDE = { estafas: 0, conversar_mas: 1, contesto: 1, resumen_dia: 1, comparar: 1, estilos: 1, paginas: 1, modelos_3d: 1, documentos: 1, dia_armado: 2, contesto_fino: 2, publicar_luego: 2, alertas: 2, informe: 2, encargos: 2, uso_gratis: 0, uso_premium: 1, uso_avanzado: 2 };
    async function anuncia(titulo, abiertas, cerradas) {
        for (const u of GENTE) { const l = await lista(u);
            nota(l.c === 200 && l.plan === ['gratis', 'premium', 'avanzado'][NIVEL[u]] && abiertas.every(id => l.tiene[id] === (NIVEL[u] >= PLANDE[id])) && cerradas.every(id => !(id in l.tiene)), `${titulo}: ${u} ve ${l.plan}, con lo suyo incluido y sin nada de lo apagado`, l); }
    }
    const crea = async (u, clase, pedido, op) => { const r = await pide(u, 'POST', '/creaciones', { clase, pedido, id: `pedido-${++pedidos}-xy` }, op); if (r.c !== 200) return r;
        for (let i = 0; i < 240; i++) { const x = await pide(u, 'GET', '/creaciones/' + r.b.creacion.id, null, op); if (x.b?.creacion?.estado !== 'creando') return { c: 200, b: x.b?.creacion }; await espera(250); } return { c: 0, b: 'no terminó' }; };
    const guardado = async () => { let n = 0; for (const { name } of await db.listCollections().toArray()) if (/creacion|^casa_(?!equipos|turnos|interruptor)/.test(name)) n += await db.collection(name).countDocuments(); return n; };
    const COSAS = [['pagina', 'paginas', 'una invitación al cumpleaños de mi hermano'], ['modelo', 'modelos_3d', 'un nochero'], ['word', 'documentos', 'una carta para pedir permiso en el trabajo']];
    let invento = null, encargo = null, clave = '';
    try {
        // ═════ 1. El día de la salida ═════
        console.log('\nComo el día de la salida');
        S = await servidor(uri, { NEXA_PUBLICA: '1', NEXA_CREACIONES_PLANES: '1', NEXA_CASA_PLANES: '1' });   // las _PLANES solas no abren nada: se ve abajo
        for (const u of [...GENTE, 'clienta']) fichas[u] = (await (await fetch(S.A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
        nota(Object.values(fichas).every(Boolean), 'las siete cuentas entran con su contraseña');
        await anuncia('lista', SIEMPRE, [...CREAN, 'encargos', ...CERRADAS]);

        let r = await puerta('resumen_dia', 'premium', 'GET', '/nexus/lurveta/dia'); const H = dia(ya), A = dia(ya - DIA), diaBien = x => x.hoy?.descargas === suma('', [H]) && x.hoy.vistas === suma('', [H], 'v') && x.ayer?.descargas === suma('', [A]) && x.masVisto?.titulo === 'Focus Timer' && x.sinResponder === 1 && /Hoy llevas/.test(x.texto);
        nota(diaBien(r.premium.b) && diaBien(r.avanzada.b), 'resumen_dia: lo de hoy, lo de ayer, lo más visto y lo que falta por responder', r.premium.b);
        r = await puerta('comparar', 'premium', 'GET', '/nexus/lurveta/comparar?a=focus%20timer&b=mapa%20de%20notas');
        nota(r.premium.b.a?.descargas === suma('nueva', primeros(20)) && r.premium.b.b?.descargas === suma('vieja', primeros(40)) && r.premium.b.dias === 7 && r.premium.b.titulo === '«Focus Timer» va mejor en su primera semana.', 'comparar: las dos en sus primeros siete días', r.premium.b);
        r = await puerta('alertas', 'avanzado', 'GET', '/nexus/lurveta/alerta?de=focus&que=descargas');
        nota(r.avanzada.b.van === 262 && r.avanzada.b.publicacion?.id === pub.avanzada.nueva, 'alertas: cuánto lleva ahora lo que vigila, en lo suyo', r.avanzada.b);
        r = await pide('avanzada', 'GET', '/nexus/lurveta/alerta?que=seguidores'); nota(r.b.van === 1, 'alertas: también los seguidores', r.b);
        r = await puerta('informe', 'avanzado', 'GET', '/nexus/lurveta/semana');
        nota(r.avanzada.b.total === suma('', pasada) && r.avanzada.b.antes === suma('', previa) && r.avanzada.b.desde === pasada[0] && r.avanzada.b.hasta === pasada[6] && r.avanzada.b.mejor?.dia === pasada[3] && r.avanzada.b.gusto?.titulo === 'Focus Timer', 'informe: la semana pasada, la de antes, el mejor día y lo que más gustó', r.avanzada.b);

        // «Contesto por ti»: el trato por persona es de Avanzado; sin él, sigue contestando como siempre
        const TRATO = { usuario: '*', usted: true, corto: true, dato: 'El corte vale 20 mil' };
        r = await puerta('contesto', 'premium', 'POST', '/nexus/ausencia', { encendida: true, canales: { business: true, lurveta: true }, tratos: [TRATO], fino: true, nombre: 'Rosa' });
        nota(r.avanzada.b.fino === true && r.avanzada.b.tratos === 1, 'contesto_fino: Avanzado guarda cómo le habla a cada quien', r.avanzada.b);
        nota([r.premium, r.amedias].every(x => x.b.encendida === true && x.b.fino === false && x.b.tratos === 0), 'contesto_fino: con Premium se enciende, pero sin trato por persona', [r.premium.b, r.amedias.b]);
        r = await puerta('contesto', 'premium', 'POST', '/nexus/atender', { canal: 'business', voz: 'clientes', conversacion: [{ quien: 'ellos', texto: 'Buenas tardes' }], trato: TRATO });
        nota(/¿Qué necesita\?/.test(r.avanzada.b.respuesta) && /Rosa/.test(r.avanzada.b.respuesta), 'contesto_fino: en Business, Avanzado contesta de usted y corto', r.avanzada.b);
        nota([r.premium, r.amedias].every(x => x.b.respuesta && !/¿Qué necesita\?|20 mil/.test(x.b.respuesta)), 'contesto_fino: Premium contesta como siempre aunque la app mande el trato', r.premium.b);
        for (const u of ['avanzada', 'premium']) { const e = await pide('clienta', 'POST', '/chat/enviar', { para: u, texto: 'Hola, ¿cuánto vale el corte?' }); nota(e.c === 200, `le escriben a ${u} por el chat de Lurveta`, e.b); }
        const chat = async u => { for (let i = 0; i < 80; i++) { const x = (await pide('clienta', 'GET', `/chat/mensajes/${u}`)).b?.mensajes?.find(y => y.de === u); if (x) return x; await espera(250); } return {}; };
        const [ca, cp] = await Promise.all([chat('avanzada'), chat('premium')]);
        nota(ca.deNexa === true && /me dejó dicho: El corte vale 20 mil/.test(ca.texto), 'contesto_fino: en el chat de Lurveta, Avanzado responde lo que dejó dicho', ca);
        nota(cp.deNexa === true && cp.texto && !/20 mil/.test(cp.texto), 'contesto: en el chat de Lurveta, Premium responde como siempre', cp);
        for (const u of ['premium', 'avanzada', 'amedias']) await pide(u, 'POST', '/nexus/ausencia', { encendida: false });
        nota((await pide('vencida', 'POST', '/nexus/ausencia', { encendida: false })).c === 200, 'apagarlo nunca pide plan');

        // Lo apagado no existe, ni con el plan más alto, y no gasta
        const antes = gastadas();
        for (const u of GENTE) { const x = [await crea(u, 'pagina', COSAS[0][2]), await crea(u, 'modelo', COSAS[1][2]), await crea(u, 'word', COSAS[2][2]), await pide(u, 'GET', '/creaciones'), await pide(u, 'GET', '/casa'), await pide(u, 'POST', '/casa/encargos', { orden: 'compárame tres portátiles', pedido: 'pedido-apagado' }), await pide(u, 'GET', '/nexus/rutinas'), await pide(u, 'PUT', '/nexus/rutinas', { version: 0, bloque: Buffer.alloc(32, 1).toString('base64') })];
            nota(x.every(y => y.c === 404), `apagadas para ${u}: páginas, modelos 3D, documentos, encargos y rutinas en varios celulares dan 404`, x.map(y => y.c)); }
        nota(gastadas() === antes && await guardado() === 0, 'lo apagado no llama a la IA ni guarda nada', { llamadas, n: await guardado() });

        console.log('\nLa versión de prueba de la dueña');
        const P = { prueba: true }; let l = await lista('duena', P); nota(l.c === 200 && l.sinLimites === true, 'entra sin límites, aunque su plan sea Gratis', l);
        const deElla = {}; for (const x of ['dia', 'comparar', 'alerta?que=vistas', 'semana']) deElla[x] = (await pide('duena', 'GET', '/nexus/lurveta/' + x, null, P)).c; nota(Object.values(deElla).every(c => c === 200), 'su día, comparar, alertas e informe', deElla);
        r = await pide('duena', 'POST', '/nexus/ausencia', { encendida: true, canales: { business: true }, tratos: [TRATO] }, P); nota(r.b.fino === true, '«Contesto por ti» con trato por persona', r.b); await pide('duena', 'POST', '/nexus/ausencia', { encendida: false }, P);
        const bloque = Buffer.alloc(40, 7).toString('base64'); r = await pide('duena', 'PUT', '/nexus/rutinas', { version: 0, bloque }, P); nota(r.b?.version === 1 && (await pide('duena', 'GET', '/nexus/rutinas', null, P)).b.bloque === bloque, 'sus rutinas en varios celulares, que para los demás no existen', r.b);
        nota((await pide('avanzada', 'GET', '/nexus/lurveta/dia', null, P)).c === 403, 'otra cuenta no entra por la versión de prueba');
        await S.cerrar();

        // ═════ 2. Con páginas, modelos 3D, documentos y encargos abiertos ═════
        console.log('\nCon páginas, modelos 3D, documentos y encargos abiertos a los planes');
        S = await servidor(uri, { NEXA_PUBLICA: '1', NEXA_CREACIONES: '1', NEXA_CREACIONES_PLANES: '1', NEXA_CASA: '1', NEXA_CASA_PLANES: '1', NEXA_BOLSA: '1' });   // y con los cupos nuevos, como sale la 0.7.0
        await anuncia('lista', [...SIEMPRE.filter(x => x !== 'conversar_mas'), 'uso_gratis', 'uso_premium', 'uso_avanzado', ...CREAN, 'encargos'], [...CERRADAS, 'conversar_mas']);
        { const c = {}; for (const u of ['gratis', 'premium', 'avanzada']) c[u] = (await pide(u, 'GET', '/nexus/cuota')).b; nota(Object.values(c).every(x => x?.uso?.primero && x.uso.limites.length === 2 && x.uso.limites.every(l => l.queda >= 0 && l.queda <= 100 && !('deMensajes' in l))) && c.gratis.gratisDia === 55 && c.premium.premiumLimites?.map(l => l.max).join() === '110,700' && c.avanzada.premiumLimites?.map(l => l.max).join() === '330,1200', 'cupos cada 3 horas y por semana: 55 y 350, 110 y 700, 330 y 1.200', c); }
        for (const [clase, id, pedido] of COSAS) {
            const sin = llamadas.length, hay = await guardado(), no = {}; for (const u of ['gratis', 'vencida', 'duena']) no[u] = await crea(u, clase, pedido);
            nota(Object.values(no).every(x => x.c === 402 && x.b?.funcion === id && x.b.plan === 'premium'), `${id}: 402 para gratis, vencida y la dueña en la app pública`, no);
            nota(llamadas.length === sin && await guardado() === hay, `${id}: quien no puede no gasta nada`);
            for (const u of ['premium', 'amedias', 'avanzada']) {
                const x = await crea(u, clase, pedido), c = x.b || {}, v = c.id ? await pide(u, 'GET', `/creaciones/${c.id}/vista`) : {}; nota(c.estado === 'lista' && v.c === 200 && v.t.length > 500, `${id}: a ${u} se la hace y se puede ver`, c);
                if (u === 'premium' && clase === 'pagina') invento = c.id;
                if (clase === 'pagina') nota(/Samuel/.test(v.t), `${id}: con lo que se pidió`);
                if (clase === 'modelo') nota(c.piezas?.length > 1, `${id}: en piezas`, c.piezas);
                if (clase === 'word') { const f = await pide(u, 'GET', `/creaciones/${c.id}/archivo`); nota(f.c === 200 && f.buf.subarray(0, 2).toString() === 'PK' && f.buf.length > 2000, `${id}: el archivo de Word se descarga`, f.c); }
            }
        }
        nota((await pide('avanzada', 'GET', '/creaciones/' + invento)).c === 404, 'lo que hizo una cuenta no lo ve otra');

        // Un encargo entero, con una casa que habla por HTTP como la de verdad
        const orden = { orden: 'compárame tres portátiles', pedido: 'pedido-largo-1' }, e = {}; for (const u of GENTE) e[u] = await pide(u, 'POST', '/casa/encargos', orden);
        nota(e.avanzada.c === 200 && e.avanzada.b.encargo?.estado === 'fila', 'encargos: entra avanzada', e.avanzada.b);
        nota(GENTE.filter(u => u !== 'avanzada').every(u => e[u].c === 403 && e[u].b.code === 'SIN_PLAN'), 'encargos: los demás no, porque no está en su plan (esta ruta lo dice con 403)', e);
        clave = (await pide('duena', 'POST', '/casa/comunes', { nombre: 'La de la prueba', carriles: 2 }, P)).b?.casa?.clave; const casa = (ruta, b = {}) => pide(null, 'POST', '/casa/trabajo' + ruta, b, { casa: clave });
        const t = (await casa('/tomar')).b?.encargo; nota(t?.orden === orden.orden, 'encargos: la casa lo toma', t);
        guion = [{ accion: 'plan', pasos: ['Mirar los modelos', 'Hacerte la tabla'] }, { accion: 'dato', que: 'Portátil Uno', precio: '$2.390.000' }, { accion: 'fin', texto: 'El Uno es el más barato.' }]; const vista = { url: 'https://www.ejemplo.com/uno', titulo: 'Portátil Uno', texto: 'Portátil Uno, para trabajar\n$2.390.000\nEnvío gratis', enlaces: [] };
        for (let i = 0; i < 3 && t; i++) { const x = await casa(`/${t.id}/pensar`, { ficha: t.ficha, vista }); nota(x.c === 200, `encargos: paso ${i + 1}`, x.b); }
        encargo = t && (await pide('avanzada', 'GET', '/casa/encargos/' + t.id)).b.encargo; nota(encargo?.estado === 'listo' && /más barato/.test(JSON.stringify(encargo.resultado ?? encargo)) && encargo.archivos?.length === 1, 'encargos: lo entrega con su archivo', encargo);
        const f = encargo?.archivos?.[0] && await pide('avanzada', 'GET', '/casa/archivos/' + encargo.archivos[0].id); nota(f && f.t.startsWith('producto,tienda,precio,enlace') && f.t.split('\n')[1] === '"Portátil Uno","ejemplo.com","$2.390.000","https://www.ejemplo.com/uno"', 'encargos: y el archivo se descarga, con la página de cada precio', f?.c);
        r = await pide('avanzada', 'GET', '/casa'); nota(r.b.puede === true && r.b.llevas === 0 && !('mes' in r.b.limites), 'encargos: con los cupos nuevos salen de su uso de Nexa, sin otro tope al mes', r.b);
        await pide('avanzada', 'POST', '/casa/encargos', { orden: 'busca vuelos a Cartagena', pedido: 'pedido-largo-2' });
        await db.collection('usuarios').updateOne({ usuario: 'avanzada' }, { $set: { avanzadoHasta: pasado } });
        nota((await casa('/tomar')).b?.encargo === null, 'encargos: si el plan se vence mientras espera, no se hace ni se gasta'); await db.collection('usuarios').updateOne({ usuario: 'avanzada' }, { $set: { avanzadoHasta: lejos } });
        await S.cerrar();

        // ═════ 3. Encendidas solo para la versión de prueba ═════
        console.log('\nCon esas cuatro encendidas solo para la versión de prueba');
        S = await servidor(uri, { NEXA_PUBLICA: '1', NEXA_CREACIONES: '1', NEXA_CASA: '1' });
        await anuncia('lista', SIEMPRE, [...CREAN, 'encargos', ...CERRADAS]);
        const van = llamadas.length, hay = await guardado();
        for (const u of GENTE) { const x = []; for (const [clase, , pedido] of COSAS) x.push(await crea(u, clase, pedido)); x.push(await pide(u, 'GET', '/casa'), await pide(u, 'POST', '/casa/encargos', { orden: 'algo bueno', pedido: 'pedido-cerrado' }));
            nota(x.every(y => y.c === 404), `cerradas para ${u}: 404, sin ofrecerle un plan`, x.map(y => [y.c, y.b])); }
        nota((await pide('premium', 'POST', `/creaciones/${invento}/cambiar`, { cambio: 'ponle otro color' })).c === 404, 'tampoco se puede cambiar una que ya había');
        nota((await casa('/tomar')).b?.encargo === null, 'la casa no recibe nada de los demás');
        nota(llamadas.length === van && await guardado() === hay, 'nada de eso llamó a la IA ni guardó nada', { van, llamadas: llamadas.slice(van), hay, ahora: await guardado() });
        nota((await pide('premium', 'GET', '/creaciones/' + invento)).c === 200 && (await pide('premium', 'DELETE', '/creaciones/' + invento)).c === 200, 'lo que ya se había hecho se puede ver y borrar siempre');
        r = await pide('duena', 'GET', '/creaciones', null, P); nota(r.b.puede?.pagina && r.b.puede.modelo && r.b.puede.documento && r.b.topes === null, 'la dueña, en su versión de prueba, sí puede y sin tope', r.b);
        for (const [clase, id, pedido] of COSAS) { const x = await crea('duena', clase, pedido, P); nota(x.b?.estado === 'lista', `la dueña: ${id}`, x.b); }
        r = await pide('duena', 'POST', '/casa/encargos', { orden: 'busca un hotel tranquilo', pedido: 'pedido-de-la-duena' }, P); nota(r.b?.encargo?.estado === 'fila' && (await casa('/tomar')).b?.encargo?.id === r.b.encargo.id, 'la dueña: su encargo entra y la casa lo toma', r.b);
    } catch (e) { nota(false, 'la prueba terminó', e.stack); }
    finally { const log = S?.log() || ''; if (mal && log) console.log('\n— últimas líneas del servidor —\n' + log.slice(-4000)); await S?.cerrar(); await cli.close(); await m.stop(); ia.close(); }
    console.log(`\n${bien} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
