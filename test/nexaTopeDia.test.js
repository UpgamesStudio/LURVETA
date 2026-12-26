/**
 * Tope diario de gasto en IA entre todas las cuentas (NEXA_TOPE_DIA_USD): apagado no cambia nada; al llegar se pausa conversar y nunca la
 * asistencia; aguanta reinicios y dos copias; avisa una vez al 80 %; vuelve a cero a medianoche de Colombia.
 * MongoDB en memoria, un Groq de mentira y un correo de mentira. Autónomo: `node test/nexaTopeDia.test.js`.
 */
'use strict';
const http = require('http'), mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };

const real = Date.now; let salto = Date.parse('2027-01-12T17:00:00Z') - real(); Date.now = () => real() + salto;   // mediodía en Colombia
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(200, 1)]).toString('base64');
let llamadas = 0, uso = { prompt_tokens: 3700, completion_tokens: 350, total_tokens: 4050 };
const groq = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    llamadas++; res.writeHead(200, { 'content-type': 'application/json', 'x-ratelimit-limit-tokens': '9000000', 'x-ratelimit-remaining-tokens': '9000000', 'x-ratelimit-reset-tokens': '0s' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Claro que sí.' } }], usage: uso }));
}); });
const MENSAJE = Math.ceil(3700 * .17 + 350 * .36);   // un mensaje típico, en millonésimas de dólar
const dormir = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    await new Promise(r => groq.listen(0, '127.0.0.1', r));
    Object.assign(process.env, { GROQ_API_URL: `http://127.0.0.1:${groq.address().port}`, GROQ_API_KEY: 'gsk_prueba', NEXA_PUBLICA: '1', ALERTAS_EMAIL: 'dueno@example.com' });
    delete process.env.NEXA_TOPE_DIA_USD; delete process.env.NEXA_BOLSA;
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexatope'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date, avanzadoHasta: Date, iaCreditos: Number, iaPagoLurs: Boolean, monedas: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const rutas = {}, registros = [], sigue = (q, s, n) => n(), logger = { debug() {}, info: x => registros.push(x), warn: x => registros.push(x), error: x => registros.push('ERROR ' + x) };
    const app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }]));
    const Juego = { findOne: () => ({ select: () => ({ lean: async () => null }) }) };
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego, Usuario, logger, config: { CPM_VALUE: 1, AUTHOR_PERCENTAGE: 1, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: [] });
    require('../rutas/nexusManos').registrar(app, { verificarToken: sigue, Usuario, logger });
    const pedir = async (ruta, usuario, body) => {
        const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, set() { return this; } }, req = { usuario, body, query: {}, headers: { 'x-nexa-canal': 'publica' }, ip: '127.0.0.1' }, f = rutas[ruta];
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); }; llamadas = 0; await f[0](req, res, next); await dormir(15); return res;
    };
    const charla = (u, pestana = 'app', mensaje = 'explícame qué es la fotosíntesis') => pedir('post /nexus/chat', u, { mensaje, contexto: { pestana } });
    const limites = () => mongoose.connection.collection('limites'), Limites = require('../modulos/limites'), DESFASE = 5 * 3600e3;
    const guardado = async () => (await limites().findOne({ _id: Limites.balde('nexa-gasto-dia', Limites.DIA, Date.now(), DESFASE).id }))?.n || 0;
    const correos = []; let sale = true; require('../modulos/alertas').instalar({ error() {} }, { sendEmail: async c => { correos.push(c); return sale; } });
    let T = require('../modulos/nexus/topeDia');
    const usd = n => { process.env.NEXA_TOPE_DIA_USD = String(n / 1e6); };
    await Usuario.create([{ usuario: 'gratis' }, { usuario: 'sincupo', iaUso: { dia: '2027-01-12', usados: 10 } }, { usuario: 'prem', planHasta: new Date(Date.now() + 9 * 864e5) }, { usuario: 'lurs', iaPagoLurs: true, monedas: 500, iaUso: { dia: '2027-01-12', usados: 10 } }, ...Array.from({ length: 12 }, (_, i) => ({ usuario: `p${i}` }))]);

    console.log('\nApagado: todo igual');
    for (const v of [undefined, '', ' ', '0', '-3', 'cinco', '5 dólares']) { if (v === undefined) delete process.env.NEXA_TOPE_DIA_USD; else process.env.NEXA_TOPE_DIA_USD = v; if (T.tope() !== 0) nota(false, `«${v}» no lo enciende`); }
    nota([['5', 5e6], ['2.50', 25e5], ['2,50', 25e5], [' 1 ', 1e6]].every(([v, n]) => T.tope({ NEXA_TOPE_DIA_USD: v }) === n), 'acepta 5, 2.50 y 2,50; lo demás es apagado');
    delete process.env.NEXA_TOPE_DIA_USD;
    let r = await charla('gratis');
    nota(r.b.texto === 'Claro que sí.' && !r.b.sinCupo && (await guardado()) === 0 && (await T.estado()) === null, 'contesta como siempre y no guarda ninguna cuenta');

    console.log('\nCuenta lo que cuesta, entre todas las cuentas');
    usd(1e6); await charla('gratis'); await charla('prem');
    const dos = await guardado(); nota(dos === MENSAJE + Math.ceil(3700 * .33 + 350 * .71), 'suma cada respuesta con el precio de su modelo', String(dos));
    await Promise.all(Array.from({ length: 12 }, (_, i) => charla(`p${i}`))); await dormir(30);
    nota((await guardado()) === dos + 12 * MENSAJE, 'doce a la vez: no se pierde ninguna', String(await guardado()));
    const tras = await guardado(), sinUso = uso; uso = undefined; await charla('gratis'); uso = sinUso;
    nota((await guardado()) > tras + 100, 'si el proveedor no dice cuánto gastó, se estima');
    const doc = await limites().findOne({ _id: Limites.balde('nexa-gasto-dia', Limites.DIA, Date.now(), DESFASE).id }); nota(Object.keys(doc).sort().join() === '_id,expira,n' && +doc.expira - Date.now() <= 2 * 864e5, 'solo guarda el total del día, y se borra solo');

    console.log('\nAl 80 % avisa al dueño, una vez');
    nota(correos.length === 0, 'antes del 80 % no dice nada');
    usd((await guardado() + MENSAJE) / 0.85); sale = false; await charla('gratis'); await dormir(30);
    nota(correos.length === 1, 'lo intenta al pasar del 80 %'); await charla('p1'); nota(correos.length === 1, 'si el correo falla no insiste en cada mensaje');
    sale = true; salto += 11 * 60e3; await charla('p2'); await dormir(30);
    nota(correos.length === 2 && correos[1].to === 'dueno@example.com' && /% del tope de hoy/.test(correos[1].subject) && /12 de la noche, hora de Colombia/.test(correos[1].html) && /La asistencia, llamar/.test(correos[1].html), 'y lo vuelve a intentar: cuánto va, qué se pausa y cuándo vuelve', JSON.stringify(correos[1]));
    salto += 11 * 60e3; await charla('p3'); await charla('p4'); nota(correos.length === 2, 'no se repite ese día');
    // Otra copia del servidor (o un reinicio): módulos nuevos, la misma base
    const otraCopia = () => { delete require.cache[require.resolve('../modulos/nexus/topeDia')]; return require('../modulos/nexus/topeDia'); };
    T = otraCopia(); await T.anotar('openai/gpt-oss-20b', { entrada: 100, salida: 10 }); await dormir(20);
    nota(correos.length === 2, 'otra copia o un reinicio tampoco lo repiten');

    console.log('\nAl llegar: se pausa conversar');
    usd(await guardado()); nota(await T.lleno() && (await otraCopia().lleno()), 'las dos copias ven lo mismo, sin memoria propia');
    const antes = await Usuario.findOne({ usuario: 'p5' }).lean();
    r = await charla('p5'); let u = await Usuario.findOne({ usuario: 'p5' }).select('+iaReservas').lean();
    nota(r.c === 200 && r.b.sinCupo === 'tope' && r.b.limitada && llamadas === 0 && /Por hoy se acabó.*no el tuyo.*12 de la noche, hora de Colombia\. Leerte la pantalla, mirar con la cámara, llamar.*emergencia siguen/.test(r.b.texto), 'en el teléfono lo dice claro, con qué sigue y a qué hora vuelve', JSON.stringify(r.b));
    nota((u.iaUso?.usados || 0) === (antes.iaUso?.usados || 0) && !(u.iaReservas || []).length, 'no gasta el mensaje');
    nota(!(await pedir('get /nexus/historial', 'p5')).b.historial.some(x => /se acabó/.test(x.texto)), 'el aviso no queda en la conversación');
    r = await charla('p5', 'biblioteca'); nota(/buscar en el catálogo/.test(r.b.texto) && !/abrir tus apps/.test(r.b.texto), 'en la web dice lo de la web');
    for (const [quien, que] of [['sincupo', 'quien ya no tenía mensajes'], ['prem', 'Premium'], ['lurs', 'quien sigue con Lurs']]) { r = await charla(quien); nota(r.c === 200 && r.b.sinCupo === 'tope' && llamadas === 0 && !/premium|avanzado|lurs|plan/i.test(r.b.texto), `${que}: el mismo aviso, sin ofrecerle un plan ni Lurs`, JSON.stringify(r.b)); }
    nota((await Usuario.findOne({ usuario: 'lurs' }).lean()).monedas === 500 && (await Q.cuota('prem')).premiumLimites[0].usados === 1, 'ni cobra Lurs ni gasta el cupo de Premium');
    r = await charla('p6', 'biblioteca', '¿cuánto cuesta premium?'); nota(/US\$/.test(r.b.texto), 'si pregunta por los precios, sí se los dice');
    const F = require('../modulos/nexus/filtros'), f = await F.interpretar('juegos de carreras para gama baja', { conIA: true }); nota(llamadas === 0 && f.fuente === null && f.filtros.categoria === 'Juego', 'la búsqueda sigue, con las reglas');
    const tutor = require('../modulos/academy/tutor').crear({ llm: require('../modulos/nexus/llm'), cuota: { consumir: async () => { throw new Error('no debe gastar'); } }, M: { Intento: { exists: async () => false } } });
    const e = await tutor.preguntar({ usuario: 'p7', curso: { _id: 1, p: {} }, modo: 'explicar', pregunta: 'hola' }).catch(x => x); nota(e.status === 429 && e.code === 'IA_SIN_CUPO' && /12 de la noche/.test(e.message), 'el tutor lo dice y no gasta', e.message);

    console.log('\nLa asistencia nunca se pausa');
    const g0 = await guardado(), AYUDA = [['plan', { frase: 'haz algo raro con el teléfono', acciones: ['abrir_app'] }], ['manos', { tarea: 'sube el brillo', paso: 1, pantalla: { paquete: 'com.android.settings', ancho: 1080, alto: 2400, nodos: [{ i: 0, t: 'Pantalla', k: 1, r: [0, 0, 1080, 100] }] } }],
        ['asistir', { modo: 'describir', texto: 'Una pantalla cualquiera' }], ['pantalla', { imagen: PNG }], ['redactar', { dicho: 'dile a mi mamá que llego tarde' }]];
    for (const [k, b] of AYUDA) { r = await pedir(`post /nexus/${k}`, 'p8', b); nota(llamadas > 0, `${k}: sigue llegando a la IA`, `${r.c} ${JSON.stringify(r.b)}`); }
    nota((await guardado()) > g0, 'y se sigue sumando, para que el dueño vea el gasto de verdad');

    console.log('\nVuelve a cero a medianoche en Colombia');
    salto += Date.parse('2027-01-13T04:59:30Z') - Date.now(); nota(await T.lleno() && T.reinicio().toISOString() === '2027-01-13T05:00:00.000Z', 'a las 11:59 de la noche sigue pausado');
    salto += 31e3; nota(!(await T.lleno()) && (await charla('p9')).b.texto === 'Claro que sí.', 'a las 12 vuelve sola');
    llamadas = 0; await F.interpretar('juegos de carreras para gama baja', { conIA: true }); nota(llamadas > 0, 'y la búsqueda vuelve a usar la IA');
    usd(1); await pedir('post /nexus/asistir', 'p10', { modo: 'describir', texto: 'Una pantalla' }); await dormir(30); nota(correos.length === 3 && /llegó al tope/.test(correos[2].subject), 'otro día, otro aviso; si ya se pasó, lo dice así');
    const leer = Limites.leer; Limites.leer = async () => { throw new Error('sin base'); }; nota((await T.lleno().catch(() => 'lanza')) === false, 'si la base falla, no corta'); Limites.leer = leer;
    nota(!registros.some(x => /ERROR|fotosíntesis/.test(x)), 'sin errores ni lo que dijo nadie en los registros', registros.filter(x => /ERROR|fotos/.test(x)).join('\n'));

    console.log(`\nTope del día: ${bien} bien, ${mal} mal`);
    await mongoose.disconnect(); await m.stop(); groq.close(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
