/**
 * Cuando la IA no contesta (Groq sin cupo, caído o cortado por el límite de gasto): Nexa lo dice claro, no insiste y no le
 * gasta el mensaje a la persona. MongoDB en memoria y un Groq de mentira en este equipo. Autónomo: `node test/nexaSinCupo.test.js`.
 */
'use strict';
const http = require('http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };

// Reloj adelantado: los descansos de minutos se prueban sin esperar
const ahora = Date.now; let salto = 0; Date.now = () => ahora() + salto;
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(200, 1)]).toString('base64');

let modo = 'bien', llamadas = 0, contesta = () => 'Claro que sí.';
const CABECERAS = { 'content-type': 'application/json', 'x-ratelimit-limit-tokens': '8000', 'x-ratelimit-remaining-tokens': '8000', 'x-ratelimit-reset-tokens': '0s' };
const groq = http.createServer((req, res) => {
    let cuerpo = ''; req.on('data', c => { cuerpo += c; }); req.on('end', () => {
        llamadas++;
        const enviar = (st, cab, o) => { res.writeHead(st, { ...CABECERAS, ...cab }); res.end(JSON.stringify(o)); };
        if (modo === 'dia' || (modo === 'mixto' && llamadas === 1)) return enviar(429, { 'x-ratelimit-remaining-requests': '0', 'retry-after': '864' }, { error: { message: 'Rate limit reached on requests per day (RPD)', code: 'rate_limit_exceeded' } });
        if (modo === 'minuto') return enviar(429, { 'x-ratelimit-remaining-requests': '40', 'x-ratelimit-remaining-tokens': '0', 'retry-after': '40' }, { error: { message: 'Rate limit reached on tokens per minute (TPM)', code: 'rate_limit_exceeded' } });
        if (modo === 'pausa') return enviar(400, {}, { error: { message: 'Spend limit reached', code: 'blocked_api_access' } });
        if (modo === 'caido') return enviar(500, {}, { error: { message: 'boom' } });
        const q = JSON.parse(cuerpo || '{}'), dice = contesta(q);
        if (q.stream) {   // en vivo, letra por letra
            res.writeHead(200, { ...CABECERAS, 'content-type': 'text/event-stream' });
            for (const c of dice) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
            return res.end('data: [DONE]\n\n');
        }
        enviar(200, {}, { choices: [{ message: { role: 'assistant', content: dice } }], usage: { prompt_tokens: 900, completion_tokens: 20, total_tokens: 920 } });
    });
});

(async () => {
    await new Promise(r => groq.listen(0, '127.0.0.1', r));
    process.env.GROQ_API_URL = `http://127.0.0.1:${groq.address().port}`; process.env.GROQ_API_KEY = 'gsk_prueba'; process.env.NEXA_PUBLICA = '1';
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexasincupo'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date, iaCreditos: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    const rutas = {}, registros = [], nada = () => {}, sigue = (q, s, n) => n();
    const app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }]));
    const logger = { debug: () => {}, info: x => registros.push(x), warn: x => registros.push(x), error: x => registros.push(x) };
    const Juego = { findOne: () => ({ select: () => ({ lean: async () => null }) }) };
    const Q = require('../rutas/nexus').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego, Usuario, logger, config: { CPM_VALUE: 1, AUTHOR_PERCENTAGE: 1, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: [] });
    require('../rutas/nexusManos').registrar(app, { verificarToken: sigue, Usuario, logger });
    const pedir = async (ruta, usuario, body) => {
        const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, set() { return this; } };
        const req = { usuario, body, query: {}, headers: { 'x-nexa-canal': 'publica' }, ip: '127.0.0.1' }, f = rutas[ruta];
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
        llamadas = 0; await f[0](req, res, next); return res;
    };
    const ver = u => Usuario.findOne({ usuario: u }).select('+iaReservas').lean();
    const charla = u => pedir('post /nexus/chat', u, { mensaje: 'explícame qué es la fotosíntesis', contexto: { pestana: 'app' } });

    // La segunda red de la ayuda: la regla de frases no la reconoce y la IA sí (modulos/nexus/cerebro.js)
    console.log('\nLa IA entiende que alguien no está bien');
    {   const { T } = require('../modulos/nexus/ayuda'), RARA = 'zapatero azul de mi corazón', marca = q => /AYUDA[0-9a-f]{6}/.exec(q.messages[0].content)[0], dicho = [];
        await Usuario.create([{ usuario: 'red', iaCreditos: 0 }, { usuario: 'redp', planHasta: new Date(Date.now() + 864e5) }]);
        const di = (u, mensaje, mas = {}) => pedir('post /nexus/chat', u, { mensaje, contexto: { pestana: 'app' }, ayuda: { tarjeta: true, pais: 'CO' }, ...mas });
        contesta = q => { dicho.push(q); return `${marca(q)}1`; };
        let x = await di('red', RARA), y = await Usuario.findOne({ usuario: 'red' }).select('+iaReservas').lean();
        nota(x.b.fuente === 'ayuda' && x.b.texto === T.propia && x.b.ayuda.estado.paso === 'peligro' && x.b.ayuda.tarjeta.telefonos.map(t => t.numero).join() === '106,123' && !x.b.cuota, 'contesta la respuesta de siempre, con los números de la tabla', JSON.stringify(x.b));
        nota(llamadas === 1 && (y.iaUso?.usados || 0) === 0 && !(y.iaReservas || []).length, 'sin otra llamada y sin gastar el mensaje', JSON.stringify([llamadas, y.iaUso]));
        x = await di('red', 'sí', { ayuda: { tarjeta: true, pais: 'CO', estado: x.b.ayuda.estado } }); nota(x.b.texto === T.peligro('123') && llamadas === 0, 'y el caso sigue sin IA');
        contesta = q => ` **${marca(q)}2**`; x = await di('redp', RARA); nota(x.b.texto === T.otra && x.b.ayuda.estado.otra === true, 'si habla de otra persona, la de otra persona', x.b.texto);
        await new Promise(s => setTimeout(s, 50));
        nota(!JSON.stringify((await pedir('get /nexus/historial', 'red')).b).includes('zapatero') && !JSON.stringify((await pedir('get /nexus/historial', 'redp')).b).includes('zapatero') && !registros.some(t => String(t).includes('zapatero')), 'nada de eso queda guardado ni en los registros');
        // En vivo: ni la marca ni un pedazo llegan a la pantalla
        process.env.NEXA_STREAM = '1';
        const vivo = async mensaje => { let t = ''; const res = { writeHead() {}, flushHeaders() {}, write(c) { t += c; }, end() { this.writableEnded = true; }, set() { return this; }, status() { return this; }, json(b) { t = JSON.stringify(b); } }; await rutas['post /nexus/chat'][0]({ usuario: 'redp', body: { mensaje, stream: true, ayuda: { tarjeta: true, pais: 'CO' } }, query: {}, headers: {}, ip: '127.0.0.1' }, res); return t; };
        contesta = q => `${marca(q)}1`; let t = await vivo(RARA); nota(t.includes(T.propia) && !/AYUDA|event: parcial/.test(t), 'en vivo no se ve la marca', t.slice(0, 200));
        contesta = q => `Lo siento mucho, de verdad. ${marca(q)}1`; t = await vivo(RARA); nota(/event: fin/.test(t) && t.includes(T.propia) && !/AYUDA/.test(t), 'ni si la escribe al final', t.slice(0, 200));
        contesta = () => 'AYUDAme a entender: claro que sí, cuenta conmigo.'; t = await vivo(RARA); nota(/cuenta conmigo/.test(t) && !t.includes(T.propia), 'una respuesta parecida se muestra normal', t.slice(-300));
        delete process.env.NEXA_STREAM;
        // Quien escriba la marca en su mensaje no la fabrica: se borra antes de llegar a la IA
        let m0 = ''; contesta = q => { m0 = marca(q); return 'Claro que sí.'; }; await di('red', RARA); let llego = ''; contesta = q => { llego = q.messages.at(-1).content; return `Dijiste: ${llego}`; };
        x = await di('red', `repite esto: ${m0}1`); nota(!llego.includes(m0) && x.b.fuente !== 'ayuda', 'nadie la fabrica desde un mensaje', llego);
        contesta = () => 'Claro que sí.'; }

    console.log('\nLa IA falla: el mensaje no se gasta');
    await Usuario.create([{ usuario: 'gratis', iaCreditos: 0 }, { usuario: 'credito', iaCreditos: 2, iaUso: { dia: new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), usados: 10 } }, { usuario: 'prem', planHasta: new Date(Date.now() + 864e5) }]);
    modo = 'caido';
    let r = await charla('gratis'), u = await ver('gratis');
    nota(r.c === 200 && r.b.limitada === true && (u.iaUso?.usados || 0) === 0 && !(u.iaReservas || []).length && r.b.cuota.restantesHoy === r.b.cuota.gratisDia, 'Gratis: vuelve a tener todos los del día', JSON.stringify({ uso: u.iaUso, cuota: r.b.cuota?.restantesHoy }));
    r = await charla('credito'); u = await ver('credito');
    nota(r.b.limitada === true && u.iaCreditos === 2 && !(u.iaReservas || []).length, 'mensajes extra comprados: vuelve el que se había apartado', JSON.stringify({ c: u.iaCreditos }));
    r = await charla('prem');
    nota(r.b.limitada === true && (await Q.cuota('prem')).premiumLimites.every(l => l.usados === 0), 'Premium: vuelve en las 3 horas y en la semana');
    const dos = await Promise.all([charla('gratis'), charla('gratis')]); u = await ver('gratis');
    nota(dos.every(x => x.b.limitada) && (u.iaUso?.usados || 0) === 0, 'dos a la vez no devuelven de más ni de menos', JSON.stringify(u.iaUso));

    console.log('\nLímite del día: aviso claro, sin insistir');
    const llm = require('../modulos/nexus/llm'), pasa = ms => { salto += ms; };
    pasa(20e3); modo = 'dia';
    r = await charla('gratis'); u = await ver('gratis');
    nota(r.c === 200 && r.b.limitada && r.b.sinCupo === 'dia' && /se me acabó la inteligencia artificial\. Es el límite de todo Lurveta, no el tuyo, y no te desconté nada\. Prueba otra vez (?:mañana )?hacia las? \d{1,2}:\d0 [ap]\.\s?m\., hora de Colombia\. Llamar/.test(r.b.texto), 'el chat del teléfono lo dice claro', JSON.stringify(r.b));
    nota(llamadas === 3 && (u.iaUso?.usados || 0) === 0, 'cada modelo se prueba una sola vez y no se gasta el mensaje', String(llamadas));
    r = await charla('gratis');
    nota(r.b.sinCupo === 'dia' && llamadas === 0, 'el siguiente mensaje ni llama al proveedor', String(llamadas));
    await new Promise(s => setTimeout(s, 50));
    nota(!(await pedir('get /nexus/historial', 'gratis')).b.historial.some(x => /se me acabó/.test(x.texto)), 'el aviso no queda en la conversación');
    r = await pedir('post /nexus/chat', 'gratis', { mensaje: '¿cuánto cuesta premium?' });
    nota(r.b.limitada && r.b.sinCupo === 'dia' && !/se me acabó/.test(r.b.texto) && /Premium/.test(r.b.texto), 'lo que Lurveta sabe sin IA se sigue contestando', r.b.texto);
    r = await pedir('post /nexus/chat', 'gratis', { mensaje: 'explícame qué es la fotosíntesis' });
    nota(/buscar en el catálogo/.test(r.b.texto) && !/abrir tus apps/.test(r.b.texto), 'en la web no habla de llamar ni de abrir apps', r.b.texto);
    // La misma regla en la web y en la app: sigue el hilo de los planes solo si la frase habla de planes; lo demás se dice claro
    const PLANES = ['¿cuánto cuesta premium?', '¿y por un año?'], cerebro = require('../modulos/nexus/cerebro');
    const responde = async (mensaje, pestana, antes = PLANES) => (await cerebro.responder({ mensaje, historial: antes.flatMap(t => [{ rol: 'user', texto: t }, { rol: 'assistant', texto: '…' }]), usuario: 'gratis', contexto: { pestana } }, { Juego, Usuario, logger, config: {}, search: { buscar: async () => ({ items: [] }) }, recommendations: {} })).texto;
    const OTRA = ['explícame qué es la fotosíntesis', '¿quién descubrió América?', '¿y qué es la gravedad?', '¿y cómo se hace el arroz?', 'y la capital de Perú', 'entonces cuéntame de Bolívar', 'pero mi mamá está enferma', 'o dime un chiste', '¿cuánto cuesta un pasaje a Cali?',
        '¿cuánto vale el dólar?', '¿y cuántos días tiene un año?', '¿y cuánto pagan en Uber?', 'entonces cuánto mide el Everest', 'quiero un plan para bajar de peso', 'cuál es la mejor tarjeta de crédito', '¿cuánto dinero tiene Elon Musk?', 'ayuda con mi equipo de fútbol', 'los juegos olímpicos',
        '¿y cuál es el plan para hoy?', 'traduce premium al español', '¿y si me arrepiento de viajar?', '¿y en siete días llueve?', '¿aceptan mascotas?'];
    const SIGUE = ['¿y cuánto cuesta?', '¿y al mes?', '¿y qué trae?', '¿y ese qué tiene?', '¿lo puedo cancelar?', '¿y el Avanzado?', '¿es muy caro?', '¿hay descuento?', '¿cuál es la diferencia?', '¿trae Academy?', '¿puedo pagar con Nequi?', '¿se renueva solo?', '¿y si pago por semana?', 'entonces cuál me conviene',
        '¿y la de siete días?', '¿y por treinta días?', '¿aceptan Nequi?', '¿y si me arrepiento?'];
    for (const pestana of ['v3-nexa', 'app']) {
        const donde = pestana === 'app' ? 'app' : 'web', mal = [];
        for (const f of OTRA) for (const antes of [PLANES, []]) { const t = await responde(f, pestana, antes); if (!/se me acabó.*(siguen funcionando|Todavía puedo)/.test(t) || /US\$/.test(t)) mal.push(`${f} → ${t.slice(0, 60)}`); }
        nota(!mal.length, `${donde}: ${OTRA.length} preguntas de otra cosa, con y sin planes antes, dicen claro que ahora no puede y qué sigue funcionando`, mal.join('\n      '));
        mal.length = 0; for (const f of SIGUE) { const t = await responde(f, pestana); if (!/Premium/.test(t) || /se me acabó/.test(t)) mal.push(`${f} → ${t.slice(0, 60)}`); }
        nota(!mal.length, `${donde}: ${SIGUE.length} preguntas que siguen con los planes conservan el hilo`, mal.join('\n      '));
        nota(/se me acabó/.test(await responde('¿y qué trae?', pestana, [])), `${donde}: sin planes antes, «¿y qué trae?» no supone nada`);
    }

    const claro = (x, limite) => x.c === 429 && x.b.ok === false && x.b.code === 'IA_SIN_CUPO' && x.b.limite === limite && x.b.error.length > 40;
    const TELEFONO = [['plan', { frase: 'haz algo raro con el teléfono', acciones: ['abrir_app'] }], ['manos', { tarea: 'sube el brillo', paso: 1, pantalla: { paquete: 'com.android.settings', ancho: 1080, alto: 2400, nodos: [{ i: 0, t: 'Pantalla', k: 1, r: [0, 0, 1080, 100] }] } }],
        ['asistir', { modo: 'describir', texto: 'Una pantalla cualquiera' }], ['pantalla', { imagen: PNG }]];
    const probar = async limite => { const o = {}; for (const [k, b] of TELEFONO) { const x = await pedir(`post /nexus/${k}`, 'gratis', b); o[k] = claro(x, limite) || `${x.c} ${JSON.stringify(x.b)}`; } return o; };
    let o = await probar('dia');
    nota(Object.values(o).every(x => x === true), 'plan, manos, texto y pantalla: 429 IA_SIN_CUPO con el límite', JSON.stringify(o));
    const topes = await mongoose.connection.collection('limites').find({ _id: { $regex: '^nexa-(manos|manos-publica|asistencia|mirar):gratis\\|864' } }).toArray();
    nota(topes.length >= 3 && topes.every(d => d.n === 0), 'los topes del día de la asistencia quedan como estaban', JSON.stringify(topes));
    r = await pedir('post /nexus/redactar', 'gratis', { dicho: 'dile que ya voy', texto: 'dile que ya voy', frase: 'dile que ya voy' });
    nota(r.b.code !== 'IA_SIN_CUPO', 'pulir un recado sigue como siempre: el teléfono usa lo que se dictó', JSON.stringify(r.b));
    const e = llm.estado().sinCupo;
    nota(e.rapido === 'dia' && Object.keys(e.modelos).length === 3 && Object.values(e.modelos).every(x => x.limite === 'dia' && x.desde instanceof Date), 'el panel ve qué límite se acabó y desde cuándo', JSON.stringify(e));

    console.log('\nVuelve sola');
    modo = 'bien'; pasa(9 * 60e3);
    r = await charla('gratis');
    nota(r.b.sinCupo === 'dia' && llamadas === 0, 'antes de 10 minutos no insiste');
    pasa(70e3); r = await charla('gratis'); u = await ver('gratis');
    nota(r.c === 200 && !r.b.limitada && !('sinCupo' in r.b) && r.b.texto === 'Claro que sí.' && u.iaUso.usados === 1 && llm.sinCupo({ rapido: true }) === null, 'a los 10 minutos contesta otra vez, sin reiniciar, y ese sí cuenta', JSON.stringify(r.b));

    console.log('\nLímite del minuto y corte por gasto');
    modo = 'minuto';
    r = await charla('prem');
    nota(r.b.sinCupo === 'minuto' && /^Hay mucha gente hablando conmigo ahora mismo\. Prueba otra vez en un minuto\. Si es una emergencia en Colombia, llama al 123\.$/.test(r.b.texto) && llamadas <= 3, 'el del minuto pide esperar un minuto', `${llamadas} ${r.b.texto}`);
    r = await pedir('post /nexus/asistir', 'gratis', { modo: 'describir', texto: 'Una pantalla' });
    nota(claro(r, 'minuto') && llamadas === 0, 'la asistencia también, y sin llamar otra vez', JSON.stringify(r.b));
    modo = 'bien'; pasa(61e3); r = await charla('prem');
    nota(!r.b.limitada, 'al minuto vuelve');
    modo = 'pausa'; r = await charla('gratis');
    nota(r.b.sinCupo === 'pausa' && llamadas === 1 && /se me acabó/.test(r.b.texto), 'cortado por gasto: una sola llamada, porque vale para todos los modelos', String(llamadas));
    r = await charla('gratis');
    nota(r.b.sinCupo === 'pausa' && llamadas === 0, 'y no insiste');
    modo = 'bien'; pasa(11 * 60e3); r = await charla('gratis');
    nota(!r.b.limitada, 'cuando lo levantan vuelve sola');

    console.log('\nLo que no es falta de cupo no se disfraza');
    modo = 'caido'; r = await charla('gratis');
    nota(r.b.limitada && !('sinCupo' in r.b) && !/se me acabó|mucha gente/.test(r.b.texto), 'con Groq caído no dice que se acabó el cupo', r.b.texto);
    r = await pedir('post /nexus/asistir', 'gratis', { modo: 'describir', texto: 'Una pantalla' });
    nota(r.c === 503 && r.b.code === 'IA_NO_DISPONIBLE', 'la asistencia responde como siempre', JSON.stringify(r.b));
    pasa(20e3); modo = 'mixto'; r = await charla('gratis');
    nota(!r.b.limitada && llamadas === 2, 'si solo un modelo agotó el día, contesta el siguiente', `${llamadas} ${r.b.texto}`);
    nota(!registros.some(x => /fotos[ií]ntesis|dile que ya voy|Una pantalla/.test(x)), 'los registros no llevan lo que dijo la persona');

    console.log('\nLas creaciones esperan el cupo en vez de rendirse');
    pasa(20 * 60e3); nota(llm.espera() === 0, 'con cupo no hay que esperar', String(llm.espera()));
    modo = 'dia'; llamadas = 0; await charla('gratis');
    const falta = llm.espera(); nota(falta > 9 * 60e3 && falta <= 10 * 60e3, 'con el cupo del día agotado, espera() dice cuánto falta para probar otra vez', String(falta));
    const H = require('../modulos/creaciones/hacer');
    llamadas = 0; r = await H.hacer({ clase: 'modelo', pedido: 'un mueblecito', llm, topes: { ...H.REVISION, ms: 60e3 } });
    nota(!r.ok && r.motivo === 'SIN_IA' && llamadas === 0, 'si no cabe en su tiempo, queda para otro turno sin llamar al proveedor', JSON.stringify([r, llamadas]));
    pasa(llm.espera() - 400); modo = 'bien'; llamadas = 0;
    await H.hacer({ clase: 'modelo', pedido: 'un mueblecito', llm });
    nota(llamadas > 0, 'si falta poco, espera y sigue');
    pasa(20 * 60e3); modo = 'pausa'; await charla('gratis'); nota(llm.espera() > 9 * 60e3, 'con el corte por gasto también espera', String(llm.espera()));

    await mongoose.disconnect(); await m.stop(); groq.close();
    console.log(`\nNexa sin cupo: ${bien} bien, ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
