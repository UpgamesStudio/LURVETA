/**
 * Una emergencia escrita en el chat o en el tutor recibe siempre el número (modulos/nexus/emergencia.js y ayuda.js, cuidar): sin cupo,
 * con un límite, sin cuenta, con la app vieja o con la IA caída. No gasta, no llama a la IA y no sirve para conversar gratis.
 * Con todo agotado de verdad y las rutas enteras: test/nexaAyudaTopes.test.js. Autónomo: `node test/nexaEmergencia.test.js`.
 */
'use strict';
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const E = require('../modulos/nexus/emergencia'), A = require('../modulos/nexus/ayuda'), { si, no } = require('./nexa-emergencia-frases.json'), { T } = A;

console.log('\nCuáles son');
let l = si.filter(x => !E.reconocer(x)); nota(si.length > 250 && !l.length, `${si.length} emergencias, todas`, l.join(' · '));
l = no.filter(x => E.reconocer(x)); nota(no.length > 250 && !l.length, `${no.length} frases corrientes parecidas, ninguna`, l.join(' · '));
nota(!E.reconocer('') && !E.reconocer(null) && !E.reconocer({}), 'nada, o algo raro, no es una emergencia');

console.log('\nQué se contesta');
const SIN = { cupo: [402, { ok: false, code: 'IA_LIMITE', error: 'Se acabó tu uso de Nexa' }], lurs: [402, { ok: false, code: 'IA_SIN_LURS' }], minuto: [429, { ok: false, error: 'Espera' }], general: [429, { success: false, code: 'RATE_LIMIT' }], cuenta: [401, { ok: false, code: 'IA_LOGIN' }],
    version: [426, { ok: false, code: 'ACTUALIZACION_REQUERIDA' }], falla: [500, { ok: false }], sin_ia: [200, { ok: true, texto: 'Se acabó', limitada: true }], largo: [400, { ok: false }], curso: [404, { success: false }] };
let ip = 0;
const va = (cuerpo, [c, b], mas = {}) => { const res = { c: 200, cab: {}, get statusCode() { return this.c; }, status(x) { this.c = x; return this; }, set(k, v) { this.cab[k] = v; }, json(x) { this.b = x; return this; } }, req = { ip: `10.0.${ip >> 8}.${ip++ & 255}`, body: { stream: true, ...cuerpo }, ...mas }; A.cuidar(req, res, 'ana'); A.cuidar(req, res, 'ana'); res.status(c).json(b); return res; };
const CO = { pais: 'CO' }, WEB = '\n\nLlamar al 123', PLANES = /premium|lurs|plan\b|cupo|se acabó|l[ií]mite|cuenta|actualiza/i;
l = []; for (const [k, r] of Object.entries(SIN)) for (const campo of ['mensaje', 'pregunta']) { const x = va({ [campo]: 'mi papá no despierta', ayuda: CO }, r); if (x.c !== 200 || x.b.texto !== T.sigo + WEB || !x.b.ok || !x.b.success || x.b.ayuda.tarjeta.telefonos.map(t => t.numero).join() !== '123' || PLANES.test(JSON.stringify(x.b)) || x.cab['Cache-Control'] !== 'no-store') l.push(`${k} ${campo}: ${JSON.stringify(x.b)}`); }
nota(!l.length, 'sin cupo, con límites, sin cuenta, app vieja, IA caída o una falla: el 123 y nada de planes', l.join('\n'));
l = si.filter(x => va({ mensaje: x, ayuda: CO }, SIN.cupo).b.texto !== T.sigo + WEB); nota(!l.length, `las ${si.length} emergencias, sin cupo`, l.join(' · '));
l = no.filter(x => { const r = va({ mensaje: x, ayuda: CO }, SIN.cupo); return r.c !== 402 || r.b.code !== 'IA_LIMITE' || r.b.error !== `${SIN.cupo[1].error}. Si es una emergencia, llama al 123.`; }); nota(!l.length, `las ${no.length} corrientes siguen sin cupo: no sirve para conversar gratis`, l.join(' · '));
{   // El aviso termina con el número, una vez; lo que sí contesta queda igual
    const aviso = (ayuda, r = SIN.cupo, m = 'explícame la fotosíntesis') => va({ mensaje: m, ayuda }, r).b.error, Q = 'Se acabó tu uso de Nexa.';
    nota([[CO, ' Si es una emergencia, llama al 123.'], [{ pais: 'MX' }, ' Si es una emergencia, llama al 911.'], [{ pais: 'JP' }, ' Si es una emergencia, llama al número de emergencias de tu país.'], [undefined, ' Si es una emergencia en Colombia, llama al 123.']].every(([a, f]) => aviso(a) === Q + f), 'cada aviso, con el número de su país', aviso(undefined));
    l = [[401, 'IA_LOGIN'], [402, 'IA_SIN_LURS'], [426, 'ACTUALIZACION_REQUERIDA'], [429, 'RATE_LIMIT'], [429, 'IA_SIN_CUPO'], [500], [503]].flatMap(([c, code]) => [{ ok: false }, { success: false }].map(b => aviso(CO, [c, { ...b, code, error: 'No se pudo.' }]))).filter(t => t !== 'No se pudo. Si es una emergencia, llama al 123.'); nota(!l.length, 'sin cuenta, sin cupo, app vieja, límite por minuto, IA agotada o caída', l.join('\n'));
    nota(A.conNumero(A.conNumero(Q, { ayuda: CO }), { ayuda: CO }).split('Si es una emergencia').length === 2, 'nunca dos veces');
    const bien = [200, { ok: true, texto: 'La fotosíntesis es…' }], vacio = [400, { ok: false, error: 'Escribe un mensaje' }]; nota(va({ mensaje: 'hola', ayuda: CO }, bien).b === bien[1] && va({ mensaje: '' }, vacio).b.error === vacio[1].error && !/Si es una emergencia/.test(JSON.stringify(si.slice(0, 40).map(x => va({ mensaje: x, ayuda: CO }, SIN.cupo).b))), 'una respuesta normal, la de ayuda y un mensaje vacío quedan sin la línea');
}
{   // Nombrar un juego no tapa el peligro que viene después
    const E = require('../modulos/nexus/emergencia');
    l = ['mi hijo estaba jugando minecraft y ahora no respira', 'Mi hijo estaba jugando Roblox. Se desmayó y no reacciona', 'mi hermano estaba jugando free fire y le dio una convulsión', 'estaba jugando gta y mi papá se cayó y no se mueve', 'mi hijo jugando un videojuego se desmayó'].filter(x => !E.reconocer(x)); nota(!l.length, 'jugaba y ahora está en peligro: abre', l.join(' · '));
    l = ['cómo llamar a la policía en gta', 'estoy jugando gta y me están disparando', 'estaba jugando free fire y me mataron', 'en minecraft se está quemando mi casa', 'mod de policía para gta', 'estoy jugando gta, llama a la policía', 'estaba jugando roblox y se me cerró', 'estaba jugando minecraft y no puedo respirar de la risa'].filter(x => E.reconocer(x)); nota(!l.length, 'si es del juego, no', l.join(' · '));
}
const DEL_CHAT = [200, { ok: true, texto: 'Llama ya al 123.' }]; nota(va({ mensaje: 'mi papá no despierta', ayuda: CO }, DEL_CHAT).b === DEL_CHAT[1], 'con cupo y con IA contesta el chat, como siempre');
let r = va({ mensaje: 'mi papá no despierta', ayuda: { ...CO, marcador: true, tarjeta: true } }, SIN.cupo); nota(r.b.texto === `${T.sigo} ¿Pongo el 123 en el marcador?` && r.b.ayuda.estado.paso === 'pone', 'en el teléfono ofrece ponerlo en el marcador', JSON.stringify(r.b));
const sigue = (estado, m) => A.respuesta({ mensaje: m, ayuda: { ...CO, marcador: true, tarjeta: true, estado } }, 'ana'); nota(sigue(r.b.ayuda.estado, 'sí').ayuda.marcar === '123' && sigue(r.b.ayuda.estado, 'no').texto === T.sinLinea, 'y entiende el «sí» y el «no»');
r = va({ mensaje: 'mi papá no despierta', ayuda: { ...CO, tarjeta: true } }, SIN.cupo); nota(r.b.texto === T.sigo && A.respuesta({ mensaje: 'explícame la fotosíntesis', ayuda: { ...CO, tarjeta: true, estado: r.b.ayuda.estado } }, 'ana') === null, 'en la web, con su tarjeta; lo que siga después vuelve a pasar por el cupo', JSON.stringify(r.b));
const num = pais => va({ mensaje: 'mi papá no despierta', ayuda: { pais } }, SIN.cupo).b; nota(num('MX').texto.endsWith('Llamar al 911') && num('ES').texto.endsWith('Llamar al 112') && num('JP').texto === `${T.sinNumero} ${T.busca}`, 'el número de su país, y ninguno inventado', JSON.stringify([num('MX').texto, num('ES').texto, num('JP').texto]));
nota(va({ mensaje: 'mi papá no despierta' }, SIN.cupo).b.texto === `${T.sigo}\n\nEn Colombia:\nLlamar al 123`, 'un cliente viejo, que no dice el país');
{   // Con un caso de ayuda abierto también es el número
    const estado = { paso: 'confianza' }, cuerpo = { mensaje: 'mi papá no despierta', ayuda: { ...CO, marcador: true, tarjeta: true, estado } }, x = va(cuerpo, [200, A.respuesta(cuerpo, 'ana')]); nota(x.b.texto.includes('¿Pongo el 123'), 'en medio de un caso de ayuda', JSON.stringify(x.b));
    const pide = { ...cuerpo, mensaje: 'llama a mi mamá, no puedo respirar' }, y = va(pide, [200, A.respuesta(pide, 'ana')]); nota(y.b.ayuda.llamarA === 'mi mamá', 'si pidió llamar a alguien, la llama', JSON.stringify(y.b)); }
{   const t0 = performance.now(); for (const x of ['mi papá no ', 'se está incendiando. ', 'no no no, ', 'llame a ']) for (let i = 0; i < 20; i++) E.reconocer(x.repeat(400)); const ms = (performance.now() - t0) / 80; nota(ms < 40, 'un mensaje largo y repetido se lee al instante', `${ms.toFixed(1)} ms`);
    const res = { json(b) { this.b = b; } }; for (let i = 0; i < 700; i++) A.toca({ method: 'POST', originalUrl: '/nexus/chat', ip: '9.9.9.9', limitado: true, body: { mensaje: 'hola' } }, null); const q = { method: 'POST', originalUrl: '/nexus/chat', ip: '9.9.9.9', limitado: true, body: { mensaje: 'mi papá no despierta', ayuda: CO } }; A.cuidar(q, res); A.toca(q, null); A.contestar(q, res, null);
    nota(/Llamar al 123/.test(res.b.texto), 'y pasado el tope por conexión, la tarjeta fija, que también lo trae', JSON.stringify(res.b)); }
const fuente = require('fs').readFileSync(require('path').join(__dirname, '../index.js'), 'utf8'), en = x => fuente.indexOf(x);
nota(en('Ayuda.cuidar(req') > 0 && en('Ayuda.cuidar(req') < en('req.limitado && !Ayuda.toca(') && en('Ayuda.cuidar(req') < en('app.use(VersionApp.RUTAS_APP') && en('Ayuda.cuidar(req') > en('jsonNormal(req, res, next)'), 'en index.js va antes de lo que rechaza');
console.log(`\nnexaEmergencia: ${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
