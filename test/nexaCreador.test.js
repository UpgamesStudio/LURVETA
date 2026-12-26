/**
 * Nexa 0.7, lo de los planes para quien publica (rutas/nexaCreador.js): su día, comparar, alertas y su semana.
 * MongoDB en memoria. Autónomo: `node test/nexaCreador.test.js`.
 */
'use strict';
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
require('../modulos/limites').permitir = async () => true;
const Stats = require('../modulos/statsItems');
const { cual, semanas } = require('../rutas/nexaCreador');
let bien = 0, mal = 0;
const nota = (ok, t, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || !det ? '' : `\n      ${typeof det === 'string' ? det : JSON.stringify(det)}`}`); };

(async () => {
    // ── Sin base: qué publicación nombró y qué semana es ──
    const T = [{ _id: '1', title: 'Mapa de notas 2' }, { _id: '2', title: 'Mapa de notas' }, { _id: '3', title: 'Focus Timer' }];
    const id = q => { const r = cual(T, q); return r.varias ? 'varias' : r.una ? r.una._id : 'no'; };
    for (const [q, v] of [['focus', '3'], ['el focus timer', '3'], ['mapa de notas', '2'], ['Mapa de Notas 2', '1'], ['mapa', 'varias'], ['la última', '1'], ['la anterior', '2'], ['otra cosa', 'no'], ['', 'no']]) nota(id(q) === v, `«${q}» → ${v}`, id(q));
    const sem = t => { const s = semanas(Date.parse(t)); return `${s.dias[0]} a ${s.dias[6]}`; };
    nota(sem('2026-12-25T15:00:00Z') === '2026-12-14 a 2026-12-20', 'un viernes: la semana pasada', sem('2026-12-25T15:00:00Z'));
    nota(sem('2026-12-20T23:30:00Z') === '2026-12-14 a 2026-12-20', 'el domingo a las 6:30 p. m. de Colombia: la que termina', sem('2026-12-20T23:30:00Z'));
    nota(sem('2026-12-20T20:00:00Z') === '2026-12-07 a 2026-12-13', 'el domingo a las 3 p. m.: todavía la anterior', sem('2026-12-20T20:00:00Z'));
    nota(sem('2026-12-21T03:00:00Z') === '2026-12-14 a 2026-12-20', 'el domingo a las 10 p. m. en Colombia ya es lunes en UTC, y no se corre', sem('2026-12-21T03:00:00Z'));

    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexacreador'));
    const S = (o, opt = {}) => new mongoose.Schema(o, { strict: false, ...opt });
    const Juego = mongoose.model('Juego', S({ usuario: String, title: String, status: String, descargasEfectivas: Number, vistas: Number, likesCount: Number, createdAt: Date }));
    const Usuario = mongoose.model('Usuario', S({ usuario: String, email: String, siguiendo: [String], isPremium: Boolean, planHasta: Date, avanzadoHasta: Date }));
    const Comentario = mongoose.model('Comentario', S({ usuario: String, texto: String, itemId: String, padre: mongoose.Schema.Types.ObjectId, fecha: Date }));
    const DIA = 864e5, hoy = Date.now(), dia = k => Stats.dia(hoy - k * DIA);
    const [focus, mapa, ajena] = await Juego.create([
        { usuario: 'daniel', title: 'Focus Timer', status: 'aprobado', descargasEfectivas: 262, vistas: 1000, likesCount: 9, createdAt: new Date(hoy - 20 * DIA) },
        { usuario: 'daniel', title: 'Mapa de notas', status: 'aprobado', descargasEfectivas: 160, vistas: 700, likesCount: 4, createdAt: new Date(hoy - 40 * DIA) },
        { usuario: 'ana', title: 'Pixel Land', status: 'aprobado', descargasEfectivas: 999, createdAt: new Date(hoy - 5 * DIA) },
    ]);
    const F = String(focus._id), M = String(mapa._id), A = String(ajena._id), filas = [];
    const pon = (itemId, autor, d, x) => filas.push({ _id: `${itemId}:${d}`, itemId, autor, dia: d, fecha: new Date(), ...x });
    pon(F, 'daniel', dia(20), { d: 200, v: 800 }); pon(F, 'daniel', dia(16), { d: 10, v: 100 });
    pon(M, 'daniel', dia(40), { d: 140, v: 640 }); pon(M, 'daniel', dia(30), { d: 99, v: 99 });       // el día 10 ya no es su primera semana
    pon(F, 'daniel', dia(0), { d: 38, v: 21 }); pon(M, 'daniel', dia(0), { d: 0, v: 5 }); pon(F, 'daniel', dia(1), { d: 26, v: 9 }); pon(A, 'ana', dia(0), { d: 500, v: 500 });
    const s = semanas(), usados = new Set(filas.map(f => f._id));
    const extra = (it, d, x) => { if (!usados.has(`${it}:${d}`)) pon(it, 'daniel', d, x); else Object.assign(filas.find(f => f._id === `${it}:${d}`), x); };
    extra(F, s.dias[3], { d: 52, v: 60 }); extra(M, s.dias[0], { d: 7, v: 3 });
    await mongoose.connection.collection('stats_items').insertMany(filas);
    await Comentario.create([
        { usuario: 'beto', texto: 'muy buena', itemId: F, fecha: new Date(hoy - 1000) },
        { usuario: 'carla', texto: 'gracias', itemId: F, fecha: new Date(+focus.createdAt + DIA) }, { usuario: 'daniel', texto: '@carla con gusto', itemId: F, fecha: new Date(+focus.createdAt + 2 * DIA) },
        { usuario: 'beto', texto: 'en lo de ana', itemId: A, fecha: new Date(hoy - 1000) },
    ]);
    const lejos = new Date(hoy + 30 * DIA);
    process.env.OWNER_EMAIL = 'duena@ejemplo.test'; process.env.NEXA_PUBLICA = '1';
    await Usuario.create([{ usuario: 'daniel', email: 'duena@ejemplo.test' }, { usuario: 'ana', siguiendo: ['daniel'] }, { usuario: 'premi', isPremium: true, planHasta: lejos }, { usuario: 'avan', isPremium: true, planHasta: lejos, avanzadoHasta: lejos }]);

    const rutas = {}, registros = [];
    const app = { get: (p, ...f) => { rutas[p] = f; } };
    require('../rutas/nexaCreador').registrar(app, { verificarToken: (q, r, next) => next(), Juego, Usuario, Comentario, logger: { info() {}, warn() {}, error: x => registros.push(x) } });
    const pide = async (cual_, usuario, query = {}, canal = '') => {
        const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } }, f = rutas['/nexus/lurveta/' + cual_], req = { usuario, query, headers: canal ? { 'x-nexa-canal': canal } : {} };
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
        await f[0](req, res, next); return { ...res.b, _c: res.c };
    };

    let r = await pide('dia', 'daniel');
    nota(r._c === 200 && r.hoy.descargas === 38 && r.ayer.descargas === 26 && /12 más que ayer/.test(r.texto), 'su día: hoy frente a ayer', r);
    nota(r.masVisto?.titulo === 'Focus Timer' && r.masVisto.cuantas === 21, 'lo más visto de hoy', r.masVisto);
    nota(r.sinResponder === 1, 'solo cuenta los comentarios de hoy sin responder, y solo en lo suyo', r);
    r = await pide('comparar', 'daniel', { a: 'focus timer', b: 'mapa de notas' });
    nota(r.dias === 7 && r.a.descargas === 210 && r.b.descargas === 140 && r.titulo === '«Focus Timer» va mejor en su primera semana.', 'comparar: las dos en sus primeros siete días', r);
    nota(r.a.comentarios === 1, 'comparar: solo los comentarios de esos días, sin los suyos', r.a);
    nota((await pide('comparar', 'daniel')).a?.titulo === 'Focus Timer', 'comparar sin nombres: la última y la anterior');
    r = await pide('comparar', 'daniel', { a: 'focus', b: 'focus timer' }); nota(r._c === 400 && r.code === 'LA_MISMA', 'la misma dos veces: pregunta con cuál', r);
    r = await pide('comparar', 'daniel', { a: 'pixel land' }); nota(r._c === 404 && !JSON.stringify(r.publicaciones).includes('Pixel'), 'la de otra persona no aparece', r);
    r = await pide('alerta', 'daniel', { de: 'focus', que: 'descargas' }); nota(r.van === 262 && r.publicacion.id === F, 'alerta: cuánto lleva', r);
    r = await pide('alerta', 'daniel', { que: 'seguidores' }); nota(r.van === 1, 'alerta de seguidores', r);
    r = await pide('alerta', 'daniel', { de: 'focus', que: 'constructor' }); nota(r.que === 'descargas', 'una cosa rara no se cuela', r);
    r = await pide('semana', 'daniel');
    nota(r._c === 200 && r.dias.length === 7 && r.dias.reduce((t, d) => t + d.descargas, 0) === r.total, 'la semana suma lo mismo que sus días', r);
    nota(r.dias[3].descargas === 52 && r.dias[3].nombre === 'jueves', 'el jueves con sus 52', r.dias);
    // ── Los planes: en la pública los decide el servidor; el dueño en su versión de prueba no tiene límites ──
    for (const [c, u, e] of [['dia', 'ana', 404], ['comparar', 'ana', 404], ['alerta', 'premi', 404], ['semana', 'premi', 404]]) {
        const { FUNCIONES } = require('../modulos/nexus/planApp'), f = FUNCIONES.find(x => x.id === { dia: 'resumen_dia', comparar: 'comparar', alerta: 'alertas', semana: 'informe' }[c]);
        const x = await pide(c, u, {}, 'publica'); nota(x._c === (f.existe ? 402 : e), `${c}: sin su plan no responde (${f.existe ? 'pide el plan' : 'todavía no se ofrece'})`, x);
        if (f.existe) { const y = await pide(c, 'avan', {}, 'publica'); nota(y._c === 200 && (y.ninguna ?? y.una) === true, `${c}: con Avanzado sí`, y); }
    }
    nota((await pide('dia', 'ana'))._c === 403, 'en la versión de prueba, solo el dueño');
    nota(!registros.length, 'sin errores escondidos', registros);
    console.log(`\n${bien} bien, ${mal} mal`);
    await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
