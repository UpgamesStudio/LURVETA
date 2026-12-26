/**
 * Lo que se pausa y lo que no, por las rutas de verdad: el tope diario de IA (NEXA_TOPE_DIA_USD) y las muchas cuentas nuevas (NEXA_GRUPOS).
 * Se pausan el chat, el tutor de Academy, las ayudas de Blogs, «Que Nexa la escriba» y la IA de las búsquedas, sin llamar a la IA ni gastar
 * nada de la persona; al quitar la causa, vuelven. MongoDB en memoria. Autónomo: `node test/nexaPausas.test.js`.
 */
'use strict';
const mongoose = require('mongoose'), crypto = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${typeof det === 'string' ? det : JSON.stringify(det)}`}`); };
const equipo = crypto.createHash('sha256').update('uno').digest('hex');

(async () => {
    Object.assign(process.env, { JWT_SECRET: process.env.JWT_SECRET || 'secreto-de-prueba', NEXA_PUBLICA: '1', GROQ_API_KEY: 'gsk_prueba', ALERTAS_EMAIL: '' }); for (const k of ['NEXA_TOPE_DIA_USD', 'NEXA_GRUPOS', 'NEXA_BOLSA']) delete process.env[k];
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('pausas'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, createdAt: Date, planHasta: Date, academyHasta: Date, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const llm = require('../modulos/nexus/llm'), Limites = require('../modulos/limites'), Grupos = require('../modulos/nexus/grupos'), Tope = require('../modulos/nexus/topeDia'), Escritor = require('../modulos/blogs/escritor');
    let llamadas = 0; const J = { texto: 'Un texto mejor.', descripcion: 'Una descripción larga de prueba para la publicación, con más de cuarenta letras.' }, uso = { entrada: 100, salida: 10 };
    llm.disponible = () => true; llm.sinCupo = () => null; llm.completar = async () => { llamadas++; return { modelo: 'openai/gpt-oss-20b', uso, mensaje: { role: 'assistant', content: 'Claro que sí.' } }; }; llm.json = async () => { llamadas++; return J; };
    const registros = [], logger = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(k => [k, x => registros.push(`${k} ${x}`)])), sigue = (q, s, n) => n(), rutas = {};
    const app = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete', 'use', 'all', 'head', 'options'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }]));
    const nadie = { sort: () => nadie, limit: () => nadie, select: () => nadie, lean: async () => [] }, Juego = { findOne: () => ({ select: () => ({ lean: async () => ({ title: 'Mi app', description: 'Hace algo', category: 'Apps', tags: [] }) }) }), find: () => nadie };
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego, Usuario, logger, config: {}, LINKS_PERMITIDOS: [] });
    require('../rutas/academy').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Usuario, LiveTx: {}, logger, llm, nexusCuota: Q });
    require('../rutas/blogs').registrar(app, { verificarToken: sigue, verificarAdmin: sigue, Usuario, Juego, Limites, logger, mongoose, JWT_SECRET: 'x', APP_URL: '', API_URL_SELF: '' });
    // Un curso publicado con una sesión: el tutor llega hasta la IA
    const curso = new mongoose.Types.ObjectId(), P = { titulo: 'Python', descripcion: 'Curso', niveles: [], gratis: { modo: 'ninguna' } };
    const M = require('../modulos/academy/modelos'), col = x => x.collection;
    await col(M.Curso).insertOne({ _id: curso, slug: 'python', estado: 'publicado', version: 1, p: P }); await col(M.Modulo).insertOne({ cursoId: curso, clave: 'm01', orden: 1, p: { titulo: 'Uno', orden: 1 } }); await col(M.Leccion).insertOne({ cursoId: curso, clave: 'm01s01', moduloClave: 'm01', orden: 1, p: { titulo: 'Hola', orden: 1, bloques: [], turnos: [] } });

    let q = 0;   // cada búsqueda es otra frase: las repetidas salen de la memoria, sin IA
    const pedir = async (ruta, usuario, body) => { if (body.q) body = { q: `${body.q} ${2000 + ++q}` }; const res = { statusCode: 200, c: 200, locals: {}, status(c) { this.c = this.statusCode = c; return this; }, json(b) { this.b = b; return this; }, set() { return this; } }, req = { usuario, body, query: {}, params: {}, headers: { 'x-nexa-equipo': equipo }, ip: '190.1.1.1' }, f = rutas[`post ${ruta}`]; let i = 0; const nx = async () => { const fn = f[++i]; if (fn) await fn(req, res, nx); }; llamadas = 0; await f[0](req, res, nx); for (let k = 0; k < 40 && !res.b; k++) await new Promise(z => setTimeout(z, 5)); return res; };
    const hoy = Date.now(), nueva = u => ({ usuario: u, createdAt: new Date(hoy - 3600e3) });
    await Usuario.create([nueva('ana'), { usuario: 'vieja', createdAt: new Date(hoy - 90 * 864e5) }, ...Array.from({ length: 9 }, (_, i) => nueva(`otra${i}`))]);
    const TODO = [['chat', '/nexus/chat', { mensaje: 'explícame qué es la fotosíntesis', contexto: { pestana: 'biblioteca' } }], ['tutor de Academy', '/academy/tutor', { curso: 'python', modo: 'explicar', pregunta: 'qué es una variable' }],
        ['Blogs, mejorar un texto', '/blogs/nexus/ayuda', { accion: 'texto', modo: Object.keys(Escritor.ACCIONES_TEXTO)[0], texto: 'Un texto de prueba para mejorar.' }], ['Blogs, escribir', '/blogs/nexus/escribir', { juegoId: '64b000000000000000000001' }], ['búsqueda', '/nexus/buscar', { q: 'juegos de carreras para gama baja' }]];
    const gastado = async u => { const x = await Usuario.findOne({ usuario: u }).select('+iaReservas').lean(), l = await mongoose.connection.collection('limites').find({}).toArray(); return JSON.stringify([x.iaUso?.usados || 0, (x.iaReservas || []).length, l.filter(y => /^blog-nexus-(?!devueltos)/.test(y._id) && y._id.includes(u)).map(y => y.n)]); };

    console.log('\nSin topes, todo llega a la IA');
    for (const [n, ruta, b] of TODO) { const r = await pedir(ruta, 'vieja', b); nota(llamadas > 0, n, [r.c, r.b, registros.slice(-2)]); }

    const pausado = async (quien, causa) => {
        const antes = await gastado(quien);
        for (const [n, ruta, b] of TODO) {
            const r = await pedir(ruta, quien, b), dice = JSON.stringify(r.b), espera = causa === 'tope' ? /Por hoy se acabó la inteligencia artificial.*12 de la noche, hora de Colombia/ : /muchas cuentas nuevas.*12 de la noche, hora de Colombia/;
            if (n === 'búsqueda') nota(r.c === 200 && r.b.ok && !llamadas && r.b.filtros.categoria === 'Juego', 'búsqueda: sigue, con las reglas y sin IA', r.b);
            else nota(!llamadas && espera.test(dice) && !/premium|avanzado|lurs/i.test(r.b.texto || r.b.error) && (n === 'chat' ? r.c === 200 && r.b.sinCupo === causa : r.c === 429), `${n}: se pausa y dice por qué y hasta cuándo`, [r.c, r.b]);
        }
        nota(await gastado(quien) === antes, 'no gasta mensajes ni usos de la persona', [antes, await gastado(quien)]);
    };
    console.log('\nCon el gasto del día lleno'); process.env.NEXA_TOPE_DIA_USD = '1'; await Tope.anotar('openai/gpt-oss-120b', { entrada: 4e6, salida: 0 }); nota(await Tope.lleno(), 'está lleno');
    await pausado('vieja', 'tope');
    nota((await pedir('/academy/tutor', 'otra1', { curso: 'python', modo: 'explicar', pregunta: 'me quiero matar' })).b.texto.includes('Llamar al 106'), 'la respuesta de ayuda sigue saliendo en el tutor');
    delete process.env.NEXA_TOPE_DIA_USD;
    for (const [n, ruta, b] of TODO) { const r = await pedir(ruta, 'vieja', b); nota(llamadas > 0, `sin el tope vuelve: ${n}`, [r.c, r.b]); }

    console.log('\nCon muchas cuentas nuevas en un celular'); process.env.NEXA_GRUPOS = '1';
    for (const u of ['ana', ...Array.from({ length: 9 }, (_, i) => `otra${i}`)]) { const req = { usuario: u, ip: '190.1.1.1', headers: { 'x-nexa-equipo': equipo }, nexa: {} }; await Grupos.cuenta(req, { Usuario, logger }); await Grupos.anotar(req, 5e5); }
    await pausado('ana', 'cuentas');
    for (const [n, ruta, b] of TODO) { const r = await pedir(ruta, 'vieja', b); nota(llamadas > 0, `una cuenta de siempre, en ese mismo celular: ${n}`, [r.c, r.b]); }
    nota(!registros.some(x => /^error/.test(x)), 'sin errores en los registros', registros.filter(x => /^error/.test(x)));

    console.log(`\nPausas: ${bien} bien, ${mal} mal`);
    await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
