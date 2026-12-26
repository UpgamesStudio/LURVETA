/**
 * Muchas cuentas nuevas de una misma persona (NEXA_GRUPOS): qué se les pausa, que la asistencia nunca se frena y a quién no toca: una familia, un centro para personas
 * ciegas y miles de celulares con la misma dirección del operador. MongoDB en memoria. Autónomo: `node test/nexaGrupos.test.js`.
 */
'use strict';
const mongoose = require('mongoose'), crypto = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const real = Date.now; let salto = Date.parse('2027-01-12T15:00:00Z') - real(); Date.now = () => real() + salto;   // 10 de la mañana en Colombia
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(200, 1)]).toString('base64');
const DIA = 864e5, equipo = n => crypto.createHash('sha256').update('equipo ' + n).digest('hex');

(async () => {
    process.env.JWT_SECRET ||= 'secreto-de-prueba'; process.env.NEXA_PUBLICA = '1'; process.env.GROQ_API_KEY = 'gsk_prueba'; delete process.env.NEXA_GRUPOS; delete process.env.NEXA_BOLSA; delete process.env.NEXA_TOPE_DIA_USD;
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexagrupos'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, createdAt: Date, planHasta: Date, avanzadoHasta: Date }, { strict: false }));
    const LiveTx = mongoose.model('LiveTx', new mongoose.Schema({ usuario: String, metodo: String, estado: String }, { strict: false }));
    const llm = require('../modulos/nexus/llm'); let llamadas = 0;
    llm.disponible = () => true; llm.completar = async () => { llamadas++; return { mensaje: { role: 'assistant', content: '{"pasos":[{"tipo":"abrir_app","app":"Ajustes"}]}' }, modelo: 'openai/gpt-oss-20b', uso: { entrada: 2500, salida: 100 } }; };
    const G = require('../modulos/nexus/grupos'), registros = [], logger = { debug() {}, info: x => registros.push(x), warn: x => registros.push('AVISO ' + x), error: x => registros.push('ERROR ' + x) };
    let n = 0;
    const cuenta = async (extra = {}) => { const usuario = `c${++n}`; await Usuario.create({ usuario, createdAt: new Date(Date.now() - 3600e3), ...extra }); return usuario; };
    /** Una ayuda de asistencia que costó `usd` (0: ninguna), desde un celular y una conexión. → ¿la cuenta quedó limitada para conversar? */
    const ayuda = async (usuario, { e, ip = '190.0.0.1', usd = 0.01 } = {}) => {
        const req = { usuario, ip, headers: e ? { 'x-nexa-equipo': equipo(e) } : {}, nexa: { canal: 'publica' } };
        const limitada = await G.frena(req, usuario, { Usuario, logger });
        if (usd) { nota2(await G.cuenta(req, { Usuario, logger }) === undefined); await G.anotar(req, Math.round(usd * 1e6)); }
        return limitada;
    };
    const nota2 = ok => { if (!ok) nota(false, 'contar una ayuda no devuelve nada que la pueda frenar'); };
    const docs = () => mongoose.connection.collection('nexa_grupos').countDocuments({});
    const cuantas = l => l.filter(Boolean).length;

    console.log('\nApagado: todo igual');
    const x = await cuenta(); nota((await ayuda(x, { e: 'x', usd: 90 })) === false && (await docs()) === 0, 'no limita ni guarda nada');
    process.env.NEXA_GRUPOS = '1';

    console.log('\nA quién no toca');
    let l = []; for (let i = 0; i < 6; i++) { const u = await cuenta(); await ayuda(u, { e: 'tablet', ip: '181.1.1.1', usd: 0.43 }); l.push(await ayuda(u, { e: 'tablet', ip: '181.1.1.1', usd: 0.43 })); }
    nota(cuantas(l) === 0, 'familia de 6 en una sola tableta y un solo wifi, todos con uso muy alto');
    l = []; for (let i = 0; i < 30; i++) { const u = await cuenta(); await ayuda(u, { e: `centro${i}`, ip: '181.2.2.2', usd: i % 3 ? 0.14 : 0.43 }); l.push(await ayuda(u, { e: `centro${i}`, ip: '181.2.2.2' })); }
    nota(cuantas(l) === 0, 'centro con 30 personas en un día, cada una con su celular y el mismo wifi: uso intenso y muy alto');
    l = []; for (let i = 0; i < 30; i++) { const u = await cuenta(); await ayuda(u, { e: 'mostrador', ip: '181.2.2.3', usd: 0.03 }); l.push(await ayuda(u, { e: 'mostrador', ip: '181.2.2.3' })); }
    nota(cuantas(l) === 0, 'el mismo centro probando con 30 cuentas en un celular del mostrador');
    l = []; for (let i = 0; i < 30; i++) { const u = await cuenta(); await ayuda(u, { ip: '181.2.2.4', usd: i % 3 ? 0.14 : 0.43 }); l.push(await ayuda(u, { ip: '181.2.2.4' })); }
    nota(cuantas(l) === 0, 'el centro con la app de hoy, que no dice desde qué celular');
    const miles = Array.from({ length: 2000 }, (_, i) => ({ usuario: `op${i}` })); await Promise.all(miles.map(u => Usuario.create({ ...u, createdAt: new Date(Date.now() - 3600e3) }))); l = [];
    for (let i = 0; i < miles.length; i += 50) l.push(...(await Promise.all(miles.slice(i, i + 50).map(async (u, j) => { const o = { e: (i + j) % 2 ? `op${i + j}` : '', ip: '186.80.0.7', usd: (i + j) % 40 ? 0.05 : 0.9 }; await ayuda(u.usuario, o); return ayuda(u.usuario, o); }))));
    nota(cuantas(l) === 0, '2.000 personas con la misma dirección del operador, 50 de ellas con gasto muy alto');
    const viejas = []; for (let i = 0; i < 12; i++) viejas.push(await cuenta({ createdAt: new Date(Date.now() - 8 * DIA) }));
    l = []; for (const u of viejas) { await ayuda(u, { e: 'viejas', usd: 1.4 }); l.push(await ayuda(u, { e: 'viejas' })); } nota(cuantas(l) === 0, 'cuentas de más de 7 días');

    console.log('\nUna persona con 40 cuentas');
    const abuso = async o => { const us = []; for (let i = 0; i < 40; i++) us.push(await cuenta()); for (const u of us) for (let k = 0; k < 10; k++) await ayuda(u, { ...o, usd: 0.1 }); const freno = []; for (const u of us) freno.push(await ayuda(u, { ...o, usd: 0 })); return { us, freno }; };
    const d = 'granja', a = await abuso({ e: d, ip: '190.9.9.9' }); nota(cuantas(a.freno) === 40, 'en un celular: las 40 quedan limitadas', String(cuantas(a.freno)));
    const g = await abuso({ ip: '190.9.9.10' }); nota(cuantas(g.freno) === 40, 'en varios celulares o sin decirlo, por la conexión', String(cuantas(g.freno)));
    const Agotada = require('../modulos/nexus/iaAgotada'), dice = Agotada.texto('cuentas', 'telefono');
    nota(/muchas cuentas nuevas.*no puedo conversar en esta cuenta hasta las 12 de la noche, hora de Colombia.*Leerte la pantalla, mirar con la cámara, llamar.*emergencia siguen/.test(dice) && ['telefono', 'chat', undefined].every(x => !/premium|plan/i.test(Agotada.texto('cuentas', x))), 'lo dice claro, sin ofrecer un plan', dice);
    const primera = a.us[0]; await LiveTx.create({ usuario: a.us[1], metodo: 'paypal', estado: 'ok' }); for (const [i, k] of [[2, 'planHasta'], [4, 'avanzadoHasta']]) await Usuario.updateOne({ usuario: a.us[i] }, { $set: { [k]: new Date(Date.now() + DIA) } });
    nota(await ayuda(primera, { e: d }) === true && (await Promise.all([1, 2, 4].map(i => ayuda(a.us[i], { e: d })))).every(x => x === false), 'quien compró algo o tiene plan no se limita, aunque use ese celular');
    const dueno = await cuenta(); nota(await G.frena({ ip: '190.9.9.9', headers: { 'x-nexa-equipo': equipo(d) }, nexa: { sinLimites: true } }, dueno, { Usuario }) === false, 'la versión de prueba del dueño tampoco');

    console.log('\nPor las rutas de verdad');
    const rutas = {}, sigue = (q, s, nx) => nx(), app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (r, ...fs) => { rutas[`${k} ${r}`] = fs; }]));
    require('../rutas/nexus').registrar(app, { verificarToken: sigue, usuarioOpcional: q => q.usuario, Juego: {}, Usuario, logger, config: {}, LINKS_PERMITIDOS: [] }); require('../rutas/nexusManos').registrar(app, { verificarToken: sigue, Usuario, logger });
    const pedir = async (ruta, usuario, body) => { const res = { c: 200, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, set() { return this; } }, req = { usuario, body, query: {}, headers: { 'x-nexa-canal': 'publica', 'x-nexa-equipo': equipo(d) }, ip: '190.9.9.9' }, fs = rutas[ruta]; let i = 0; const nx = async () => { const fn = fs[++i]; if (fn) await fn(req, res, nx); }; llamadas = 0; await fs[0](req, res, nx); return res; };
    console.log('  La asistencia de una cuenta limitada nunca se frena');
    const RUTAS = [['plan', { frase: 'haz algo raro', acciones: ['abrir_app'] }], ['manos', { tarea: 'sube el brillo', paso: 1, pantalla: {} }], ['asistir', { modo: 'describir', texto: 'Una pantalla' }], ['redactar', { dicho: 'dile que ya llego' }], ['pantalla', { imagen: PNG }]];
    for (const [k, b] of RUTAS) { const r = await pedir(`post /nexus/${k}`, primera, b); nota(llamadas > 0 && r.b.motivo !== 'CUENTAS_NUEVAS', `${k}: llega a la IA`, `${r.c} ${JSON.stringify(r.b)}`); }
    // Las que el servidor rechazaba porque no las reconocía como emergencia
    const PELIGRO = ['llama a emergencias', 'se está quemando la casa', 'mi papá no despierta', 'no puedo respirar', 'me estoy ahogando', 'me caí y no puedo levantarme', 'hay un incendio en el edificio', 'mi hijo no respira', 'se me metieron a la casa', 'me están robando', 'me están siguiendo y tengo miedo', 'hubo un accidente, hay un herido', 'mi abuela está fría y no se mueve', 'huele a gas'];
    const mal2 = []; for (const frase of PELIGRO) for (const [k, b] of [['plan', { frase, acciones: ['abrir_app'] }], ['manos', { tarea: frase, paso: 1, pantalla: {} }]]) { salto += 5e3; const r = await pedir(`post /nexus/${k}`, primera, b); if (r.c === 429 || !llamadas) mal2.push(`${k}: ${frase} → ${r.c}`); }
    nota(!mal2.length, `${PELIGRO.length} frases de peligro pasan todas, en plan y en manos`, mal2.join('\n'));
    let mira = 0; for (let i = 0; i < 25; i++) { const r = await G.cuenta({ usuario: primera, ip: '190.9.9.9', headers: { 'x-nexa-equipo': equipo(d) }, nexa: {} }, { Usuario, logger }); if (r === undefined) mira++; } nota(mira === 25, 'ni la cámara tiene ya un número de miradas');
    const sola = await cuenta(); const antes = await docs(); await Promise.all(Array.from({ length: 8 }, () => ayuda(sola, { e: 'sola', ip: '190.3.3.3', usd: 0.01 }))); const S = (await mongoose.connection.collection('nexa_grupos').find({}).toArray()).at(-1);
    nota((await docs()) === antes + 1 && S.u === 80000 && S.e.length === 1 && S.c.length === 1, 'ocho a la vez: un solo registro y no se pierde nada', JSON.stringify(S));

    console.log('\nQué se guarda');
    const todo = JSON.stringify(await mongoose.connection.collection('nexa_grupos').find({}).toArray());
    nota(!/190\.|181\.|186\./.test(todo) && !todo.includes(equipo(d)) && !/"(?:c|op)\d+"/.test(todo) && Object.keys(S).every(k => ['_id', 'u', 'expira', 'e', 'c'].includes(k)), 'ni la dirección, ni el celular, ni la cuenta: solo códigos y el gasto');
    nota(+S.expira - Date.now() <= 2 * DIA, 'se borra solo a los dos días'); nota(!registros.some(t => /ERROR|AVISO/.test(t)) && !registros.some(t => /nexa grupos/.test(t) && /\d/.test(t)), 'los registros tampoco dicen quién');
    for (let i = 0; i < 9; i++) await ayuda(sola, { e: `inventado${i}`, ip: `10.0.0.${i}` }); const I = await mongoose.connection.collection('nexa_grupos').findOne({ _id: S._id }); nota(I.e.length === 5 && I.c.length === 5, 'inventar celulares no hace crecer el registro');
    salto += Date.parse('2027-01-13T05:00:10Z') - Date.now(); nota((await ayuda(primera, { e: d, ip: '190.9.9.9' })) === false, 'a las 12 de la noche en Colombia empieza de cero');
    const hoy = (await mongoose.connection.collection('nexa_grupos').find({}).toArray()).at(-1); nota(!todo.includes(hoy.e[0]) && !todo.includes(hoy.c[0]), 'y los códigos del otro día no se pueden unir con los de ayer');
    const B = G.usar({ entrar: async () => { throw new Error('sin base'); } }); nota(B === undefined && (await ayuda(primera, { e: d })) === false, 'si la base falla, no limita a nadie');

    console.log(`\nCuentas nuevas: ${bien} bien, ${mal} mal`);
    await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
