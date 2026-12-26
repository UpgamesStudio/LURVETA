/**
 * «Reporta un fallo» de la beta de Nexa (rutas/nexaReportes.js): qué se acepta, topes, de quién es cada uno, el panel del dueño y
 * cuándo se borran; y la marca «Beta» de las respuestas. MongoDB en memoria, sin red. Autónomo: `node test/nexaReportes.test.js`.
 */
'use strict';
const { randomUUID } = require('crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
let bien = 0, mal = 0;
const nota = (ok, n, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };
// Reloj adelantado: el tope de uno por minuto se prueba sin esperar
const ahora = Date.now; let salto = (17 - new Date().getUTCHours() + 24) % 24 * 3600e3; Date.now = () => ahora() + salto;   // desde el mediodía de Colombia: así no cambia el día a mitad
const minuto = () => { salto += 60e3; }, DIA = 864e5;

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexareportes'));
    process.env.NEXA_PUBLICA = '1'; delete process.env.NEXA_REPORTES; delete process.env.NEXA_BETA;
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String }, { strict: false }));
    await Usuario.create(['ana', 'beto', 'mil'].map(usuario => ({ usuario, email: `${usuario}@x.test` })));
    const rutas = {}, registros = [], logger = { info: x => registros.push(x), warn: x => registros.push(x), error: x => registros.push(x) };
    const app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (r, ...f) => { rutas[`${k} ${r}`] = f; }])), sigue = (q, s, n) => n();
    const N = require('../rutas/nexaReportes'), { Reporte } = N, Limites = require('../modulos/limites');
    N.registrar(app, { verificarToken: sigue, verificarAdmin: sigue, Usuario, logger });
    await Reporte.init();
    const pedir = async (ruta, usuario, body, params = {}, query = {}, canal = 'publica') => {
        const res = { c: 200, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, set() { return this; } };
        const req = { usuario, body, params, query, headers: { 'x-nexa-canal': canal }, ip: '10.1.2.3' }, f = rutas[ruta];
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
        await f[0](req, res, next); return res;
    };
    const BUENO = () => ({ id: randomUUID(), texto: 'Le pedí una alarma a las seis y no sonó.', tipo: 'no_hizo', version: '0.7.0', codigo_version: 20, android: 14, equipo: 'Moto G54', pantalla: 'inicio', codigo: 'IA_SIN_CUPO', hora: new Date(Date.now()).toISOString() });
    const enviar = (u, b) => { minuto(); return pedir('post /nexus/reportes', u, b); };

    console.log('\nEnviar');
    const uno = BUENO(); let r = await enviar('ana', uno), d = await Reporte.findOne({ _id: uno.id }).lean();
    nota(r.c === 201 && r.b.reporte.texto === uno.texto && r.b.reporte.numero === uno.id.slice(0, 8).toUpperCase() && r.b.reporte.estado === 'nuevo' && !('usuario' in r.b.reporte), 'guarda y devuelve la copia exacta con su número', r.b);
    nota(Object.keys(d).sort().join() === '_id,android,codigo,codigo_version,creado,equipo,estado,expira,hora,pantalla,texto,tipo,usuario,version' && !JSON.stringify(d).includes('10.1.2.3'), 'en la base solo queda lo de la lista, sin la IP', Object.keys(d));
    nota(Math.abs(d.expira - d.creado - 90 * DIA) < 1000, 'se borra a los 90 días');
    r = await pedir('post /nexus/reportes', 'ana', uno);
    nota(r.c === 200 && r.b.repetido === true && await Reporte.countDocuments({ usuario: 'ana' }) === 1, 'repetir el envío no crea otro ni choca con el tope', r.b);
    r = await enviar('beto', { ...BUENO(), id: uno.id });
    nota(r.c === 409 && !JSON.stringify(r.b).includes('alarma'), 'con el número de otra persona no se ve ni se pisa lo suyo', r.b);

    console.log('\nLo que no entra');
    const malo = async (cambio, campo) => { const x = await enviar('beto', { ...BUENO(), ...cambio }); return x.c === 400 && x.b.campo === campo; };
    const casos = [[{ mensaje: 'hola mamá' }, 'otro'], [{ contacto: 'x' }, 'otro'], [{ captura: 'data:image/png;base64,AAAA' }, 'otro'], [{ texto: 'corto' }, 'texto'], [{ texto: 'a'.repeat(1001) }, 'texto'], [{ texto: { $gt: '' } }, 'texto'], [{ tipo: 'raro' }, 'tipo'],
        [{ version: '0.7-beta<script>' }, 'version'], [{ codigo_version: '20' }, 'codigo_version'], [{ android: 'catorce' }, 'android'], [{ equipo: 'x'.repeat(61) }, 'equipo'], [{ pantalla: 'whatsapp de mamá' }, 'pantalla'], [{ codigo: 'lo que sea' }, 'codigo'], [{ hora: '2020-01-01' }, 'hora'], [{ id: '1' }, 'id'], [{ id: { $ne: '' } }, 'id'], [{ version: undefined }, 'version']];
    const fallan = []; for (const [c, k] of casos) if (!await malo(c, k)) fallan.push(c);
    nota(!fallan.length && await Reporte.countDocuments({ usuario: 'beto' }) === 0, `${casos.length} formas de mandar algo de más o mal hecho: todas 400`, fallan);
    r = await enviar('beto', { ...BUENO(), texto: 'x'.repeat(9000) });
    nota(r.c === 413, 'más de 8 KB: 413', r.b);
    r = await enviar('beto', { id: randomUUID(), texto: 'Se cerró sola cuando la abrí.', tipo: 'se_cerro', version: '0.7.0' });
    nota(r.c === 201 && Object.keys(r.b.reporte).sort().join() === 'creado,estado,id,numero,seBorra,texto,tipo,version', 'el modelo, la pantalla y el código son opcionales: la persona los puede quitar', r.b);

    console.log('\nClaves y tarjetas');
    const secreto = BUENO(); secreto.texto = 'No abrió. Mi clave es 48213377 y mi PIN es 4821, tarjeta 4111 1111 1111 1111. <b>ya</b>';
    r = await enviar('ana', secreto); d = await Reporte.findOne({ _id: secreto.id }).lean();
    nota(r.c === 201 && !/48213377|4821|4111/.test(d.texto) && d.texto === r.b.reporte.texto && /<b>ya<\/b>/.test(d.texto), 'se tapan antes de guardar, y lo demás queda tal cual como texto', d?.texto);

    console.log('\nCada quien lo suyo');
    r = await pedir('get /nexus/reportes', 'ana');
    nota(r.b.reportes.length === 2 && r.b.reportes[0].id === secreto.id && r.b.abiertos === true, 've los suyos, el último primero', r.b);
    r = await pedir('delete /nexus/reportes/:id', 'beto', {}, { id: uno.id });
    nota(r.c === 404 && await Reporte.countDocuments({ _id: uno.id }) === 1, 'no puede borrar el de otra persona');
    r = await pedir('delete /nexus/reportes/:id', 'ana', {}, { id: secreto.id });
    nota(r.c === 200 && await Reporte.countDocuments({ _id: secreto.id }) === 0, 'borra uno suyo');

    console.log('\nEn masa');
    r = [await enviar('mil', BUENO()), await pedir('post /nexus/reportes', 'mil', BUENO())];
    nota(r[0].c === 201 && r[1].c === 429 && r[1].b.code === 'REPORTES_RAPIDO', 'uno por minuto', r[1].b);
    for (let i = 0; i < 4; i++) await enviar('mil', BUENO());
    r = await enviar('mil', BUENO());
    nota(r.c === 429 && r.b.code === 'REPORTES_TOPE' && await Reporte.countDocuments({ usuario: 'mil' }) === 5, 'cinco al día por cuenta', r.b);
    const dia = Limites.balde('nexa-reportes-total', Limites.DIA, Date.now(), 5 * Limites.HORA).id, limites = mongoose.connection.collection('limites');
    await limites.updateOne({ _id: dia }, { $set: { n: 300 } });
    r = await enviar('beto', BUENO());
    const suyo = await limites.findOne({ _id: Limites.balde('nexa-reportes:beto', Limites.DIA, Date.now(), 5 * Limites.HORA).id });
    nota(r.c === 429 && r.b.code === 'REPORTES_LLENO' && suyo.n === 1, 'trescientos al día en total, y a quien no cupo no se le cuenta', [r.b, suyo]);
    await limites.updateOne({ _id: dia }, { $set: { n: 0 } });
    const doble = BUENO(); minuto(); r = await Promise.all([pedir('post /nexus/reportes', 'beto', doble), pedir('post /nexus/reportes', 'beto', doble)]);
    nota(await Reporte.countDocuments({ _id: doble.id }) === 1 && r.some(x => x.c === 201), 'el mismo envío dos veces a la vez guarda uno', r.map(x => x.c));

    console.log('\nCerrar');
    process.env.NEXA_REPORTES = '0'; r = await enviar('beto', BUENO());
    nota(r.c === 403 && r.b.code === 'REPORTES_CERRADOS', 'NEXA_REPORTES=0 no recibe más', r.b);
    nota((await pedir('get /nexus/reportes', 'ana')).b.reportes.length === 1, 'los que hay se siguen viendo'); delete process.env.NEXA_REPORTES;
    delete process.env.NEXA_PUBLICA;
    nota((await enviar('beto', BUENO())).c === 403 && (await pedir('get /nexus/reportes', 'ana')).c === 200, 'con la beta cerrada no entran nuevos, y cada quien ve y borra los suyos'); process.env.NEXA_PUBLICA = '1';
    nota((await pedir('post /nexus/reportes', 'beto', BUENO(), {}, {}, 'inventado')).c === 403, 'un canal inventado no entra');

    console.log('\nPanel del dueño');
    r = await pedir('get /admin/nexa/reportes', 'jefe');
    nota(r.b.success && r.b.totales.nuevo === r.b.reportes.length && r.b.reportes.some(x => x.usuario === 'ana') && r.b.grupos[0].reportes >= 5 && r.b.grupos[0].cuentas >= 2, 'lista con los repetidos agrupados', r.b.grupos);
    r = await pedir('get /admin/nexa/reportes', 'jefe', {}, {}, { tipo: 'se_cerro' });
    nota(r.b.reportes.length === 1 && (await pedir('get /admin/nexa/reportes', 'jefe', {}, {}, { estado: { $ne: '' } })).c === 400, 'filtra, y un filtro raro no llega a la base');
    r = await pedir('put /admin/nexa/reportes/:id', 'jefe', { estado: 'resuelto' }, { id: uno.id }); d = await Reporte.findOne({ _id: uno.id }).lean();
    nota(r.b.success && d.estado === 'resuelto' && Math.abs(d.expira - d.resuelto - 30 * DIA) < 1000, 'resuelto: se borra a los 30 días', d);
    r = await pedir('put /admin/nexa/reportes/:id', 'jefe', { estado: 'visto' }, { id: uno.id }); d = await Reporte.findOne({ _id: uno.id }).lean();
    nota(d.estado === 'visto' && Math.abs(d.expira - d.creado - 90 * DIA) < 1000, 'si se reabre, vuelve a sus 90 días', d);
    nota((await pedir('put /admin/nexa/reportes/:id', 'jefe', { estado: 'visto', nota: 'llamar a ana' }, { id: uno.id })).c === 400, 'no acepta notas');
    r = await pedir('delete /admin/nexa/reportes/:id', 'jefe', {}, { id: uno.id });
    nota(r.b.success && (await pedir('delete /admin/nexa/reportes/:id', 'jefe', {}, { id: uno.id })).c === 404, 'borra');
    nota(registros.length > 5 && !registros.some(x => /ana|beto|alarma|clave|10\.1/.test(x)), 'los registros no dicen quién ni qué escribió', registros.slice(0, 3));

    console.log('\nMarca «Beta»');
    const V = require('../modulos/nexus/versionApp'), P = require('../modulos/nexus/planApp');
    const pagina = async env => { const x = { json(b) { this.b = b; }, set() {} }; await V.crear({ repo: V.repoMemoria?.() || { canal: () => ({ publicada: async () => null, ajuste: async () => ({}) }) }, almacen: () => null, env }).handlers.publica({ headers: {}, query: {} }, x); return x.b; };
    nota((await pagina({})).beta === true && !('beta' in await pagina({ NEXA_BETA: '0' })), 'la página de descarga la trae, y NEXA_BETA=0 la quita');
    nota(P.beta({}).beta === true && P.beta({ NEXA_BETA: '1' }).beta === true && !P.beta({ NEXA_BETA: '0' }).beta, 'lo mismo en la app');

    await mongoose.disconnect(); await m.stop();
    console.log(`\nReportes de Nexa: ${bien} bien, ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
