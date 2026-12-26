#!/usr/bin/env node
/**
 * Nexa como agente · etapa 1 (observador), de extremo a extremo: el servidor REAL contra MongoDB en memoria
 * y el panel real (admin/index.html?api=…) en el navegador, en celular.
 *  - un reporte real (PUT /items/report/:id) dispara a Nexa, que registra su decisión SIN tocar la publicación
 *  - las rutas del agente exigen sesión de admin
 *  - el panel muestra estado, cifras y registro; «De acuerdo» se guarda; el reglamento se edita y se valida
 *  - el interruptor apaga a Nexa y un reporte posterior ya no se registra
 * Sin Groq (GROQ_API_KEY vacío): los casos que no deciden las reglas quedan «para revisar».
 * Uso: node test/real/nexa-agente.js   (CAPTURAS=dir guarda capturas de celular)
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient, ObjectId } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const espera = ms => new Promise(r => setTimeout(r, ms));
const CAPT = process.env.CAPTURAS;
const PIN = 'llave-de-prueba-123456';

function servirRepo() {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
  return new Promise(ok => { const s = http.createServer((req, res) => {
    const f = path.join(REPO, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
    if (!f.startsWith(REPO)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  }); s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, cerrar: () => s.close() })); });
}

(async () => {
  const C = contador('Nexa · agente observador (etapa 1)');
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const web = await servirRepo();
  const PORT = await require('../puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: 's'.repeat(40), PORT: String(PORT), NODE_ENV: 'development', ADMIN_PIN: PIN, CORS_ORIGINS: web.url,
    NEXA_AGENTE_ACCIONES: '1', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '' } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
  const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames');
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  const foto = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n + '.png'), fullPage: false }); };
  try {
    const ahora = new Date(), hace = d => new Date(Date.now() - d * 864e5);
    for (const [u, dias] of [['ana', 60], ['luis', 30], ['nuevo', 0]]) await db.collection('usuarios').insertOne({ usuario: u, email: `${u}@t.test`, password: await bcrypt.hash('clave-de-prueba', 4), sesionVer: 0, emailVerificado: true, aceptoTerminos: true, isVerificado: u === 'ana', verificadoNivel: u === 'ana' ? 1 : 0, createdAt: hace(dias), fecha: hace(dias) });
    const base = { category: 'Mod', image: 'https://example.com/p.jpg', description: 'Mod de prueba con una descripción suficiente para leerla.', status: 'aprobado', linkStatus: 'online', descargasEfectivas: 0, createdAt: hace(10), updatedAt: hace(10) };
    const J = (await db.collection('juegos').insertOne({ ...base, usuario: 'ana', title: 'Texturas HD para el mundo abierto', reportes: 1, reportesDesglose: { malware: 1 } })).insertedId;

    C.seccion('Seguridad');
    for (const [mt, r] of [['GET', '/admin/nexa/agente'], ['PUT', '/admin/nexa/agente'], ['GET', '/admin/nexa/decisiones'], ['POST', '/admin/nexa/decisiones/' + 'a'.repeat(24) + '/revisar']]) {
      const s = (await fetch(A + r, { method: mt, headers: { 'Content-Type': 'application/json' }, body: mt === 'GET' ? undefined : '{"activo":false,"acuerdo":true}' })).status;
      C.prueba(`${mt} ${r.replace(/a{24}/, ':id')} sin sesión → 401`, s === 401, s);
    }

    C.seccion('Un reporte real dispara a Nexa');
    const token = (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'luis', password: 'clave-de-prueba' }) })).json()).token;
    const rr = await fetch(A + `/items/report/${J}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ motivo: 'malware', detalle: 'El antivirus marca el ejecutable' }) });
    C.prueba('el reporte responde como siempre', rr.status === 200, rr.status);
    let dec = null;
    for (let i = 0; i < 40 && !dec; i++) { await espera(250); dec = await db.collection('nexa_decisiones').findOne({ 'objetivo.id': String(J) }); }
    C.prueba('Nexa registró su decisión sobre el reporte', !!dec && dec.evento === 'reporte', JSON.stringify(dec));
    C.prueba('dos reportes de malware → «ocultar» por la regla del dueño, sin modelo', dec?.decision === 'ocultar' && dec?.fuente === 'reglas' && dec?.reglas.includes('malware-2'), JSON.stringify(dec));
    const j = await db.collection('juegos').findOne({ _id: J });
    C.prueba('modo observador: la publicación sigue en línea (Nexa no la ocultó)', j.status === 'aprobado' && j.linkStatus === 'online' && dec?.ejecutada === false, JSON.stringify({ s: j.status, l: j.linkStatus }));

    // Más decisiones para ver el registro con variedad (como las dejaría Nexa)
    const D = db.collection('nexa_decisiones');
    await D.insertMany([
      { evento: 'publicacion_nueva', objetivo: { tipo: 'publicacion', id: 'b'.repeat(24), titulo: 'Pack de mapas para el modo historia', usuario: 'nuevo' }, decision: 'revisar', accion: 'Mandarla a la cola de revisión del equipo.', confianza: 0.72, razones: ['Regla del dueño: Cuenta de menos de 2 días y descripción corta.', 'La descripción no dice qué incluye el pack.'], reglas: ['cuenta-nueva-sin-descripcion'], fuente: 'reglas+modelo', modelo: 'openai/gpt-oss-20b', tokens: { entrada: 820, salida: 90 }, ejecutada: false, fecha: new Date(Date.now() - 20 * 60e3) },
      { evento: 'publicacion_nueva', objetivo: { tipo: 'publicacion', id: 'c'.repeat(24), titulo: 'Herramienta para ordenar capturas', usuario: 'ana' }, decision: 'aprobar', accion: 'Dejar la publicación como está.', confianza: 0.91, razones: ['Autora verificada con historial limpio.', 'El archivo pasó el antivirus.'], reglas: [], fuente: 'modelo', modelo: 'openai/gpt-oss-20b', tokens: { entrada: 700, salida: 70 }, ejecutada: false, fecha: new Date(Date.now() - 60 * 60e3) },
      { evento: 'reporte', objetivo: { tipo: 'publicacion', id: 'd'.repeat(24), titulo: 'Shaders realistas', usuario: 'luis' }, decision: 'sin_accion', accion: 'No hacer nada con este reporte.', confianza: 1, razones: ['Regla del dueño: Quien reporta mandó 10 o más reportes en 24 h.'], reglas: ['reportante-abuso'], fuente: 'reglas', ejecutada: false, fecha: new Date(Date.now() - 3 * 3600e3) },
    ]);

    await db.collection('juegos').insertOne({ ...base, _id: new ObjectId('b'.repeat(24)), usuario: 'nuevo', title: 'Pack de mapas para el modo historia' });   // lo pendiente solo cuenta si la publicación existe

    C.seccion('Panel en celular');
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: CAPT ? 2 : 1 });
    await ctx.route(/^https:\/\/(unpkg\.com|fonts\.(googleapis|gstatic)\.com)\//, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(e.message));
    await p.goto(`${web.url}/admin/index.html?api=${encodeURIComponent(A)}`, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => togglePin()); await p.fill('#lgPin', PIN); await p.click('#lgBtn');
    await p.waitForSelector('#app.on', { timeout: 15000 }).catch(() => {}); await espera(2000);
    await p.evaluate(() => { sessionStorage.setItem('ug_tn_off', '1'); const t = document.getElementById('turno'); if (t && !t.hidden) document.querySelector('#turno .tn-lnk:nth-child(2)')?.click(); });
    await espera(500);
    C.prueba('el menú tiene «Nexa · Agente» en Plataforma', await p.evaluate(() => !!document.querySelector('#nav .nav-i[data-v="nxagente"]')));
    await p.evaluate(() => go('nxagente')); await espera(1500);
    const v = await p.evaluate(() => ({ on: document.getElementById('v-nxagente').classList.contains('on'), txt: document.getElementById('v-nxagente').innerText, tarjetas: document.querySelectorAll('#v-nxagente .nxa-d').length, sobra: document.documentElement.scrollWidth - innerWidth }));
    C.prueba('abre con el estado «Encendida en modo observador» (el modo por defecto)', v.on && /Encendida en modo observador/.test(v.txt), v.txt.slice(0, 200));
    C.prueba('«Para revisar» muestra solo lo que Nexa dejó para el equipo (2)', v.tarjetas === 2, v.tarjetas);
    C.prueba('dice lo que haría y que no lo hizo', /Haría: Ocultarla del catálogo/.test(v.txt) && /no lo hizo: modo observador/.test(v.txt));
    C.prueba('sin desborde horizontal en celular', v.sobra <= 2, v.sobra);
    await foto(p, '01-registro');
    await p.evaluate(() => window.scrollTo(0, 0));

    await p.click('#v-nxagente [data-f="todas"]'); await espera(800);
    C.prueba('«Todas» muestra las 4 decisiones', await p.evaluate(() => document.querySelectorAll('#v-nxagente .nxa-d').length) === 4);
    await p.evaluate(() => document.querySelector('#v-nxagente .nxa-d:nth-child(3)')?.scrollIntoView({ block: 'center' }));
    await foto(p, '02-registro-todas');

    await p.click(`#v-nxagente [data-r="${dec._id}"][data-a="1"]`); await espera(900);
    const rev = await D.findOne({ _id: dec._id });
    C.prueba('«De acuerdo» se guarda con quién lo marcó', rev?.revision?.acuerdo === true && !!rev.revision.por, JSON.stringify(rev?.revision));
    C.prueba('el acierto según el equipo pasa a 100 %', /100 %/.test(await p.evaluate(() => document.getElementById('v-nxagente').innerText)));

    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#v-nxagente [data-t="reglamento"]'); await espera(500);
    const rg = await p.evaluate(() => ({ reglas: document.querySelectorAll('#v-nxagente #nxaReglas .nxa-r').length, crit: document.getElementById('nxaCrit')?.value || '', sobra: document.documentElement.scrollWidth - innerWidth }));
    C.prueba('el reglamento muestra las 7 reglas base y el criterio', rg.reglas === 7 && /Lurveta solo aloja/.test(rg.crit), JSON.stringify(rg));
    C.prueba('el reglamento no desborda en celular', rg.sobra <= 2, rg.sobra);
    await p.evaluate(() => document.querySelector('#v-nxagente .nxa-tabs')?.scrollIntoView({ block: 'start' }));
    await foto(p, '03-reglamento');

    // Editar: bajar la regla de 5 reportes a 3 y guardar
    await p.evaluate(() => { const r = [...document.querySelectorAll('#v-nxagente #nxaReglas .nxa-r')].find(x => /Cinco o más/.test(x.querySelector('.r-nombre').value)); r.querySelector('.r-nombre').value = 'Tres o más reportes'; r.querySelector('.c-valor').value = '3'; });
    await p.click('#nxaGuardar'); await espera(1200);
    const rgDb = await db.collection('nexa_reglamento').findOne({ _id: 'actual' });
    const r3 = rgDb?.reglas.find(x => x.id === 'reportes-5');
    C.prueba('guardar el reglamento escribe la regla cambiada (3 reportes)', r3?.nombre === 'Tres o más reportes' && r3.si[0].valor === 3, JSON.stringify(r3));
    // Una regla mal hecha se rechaza con su motivo
    const mala = await p.evaluate(async () => (await api('/admin/nexa/agente', { method: 'PUT', body: { reglas: [{ evento: 'reporte', decision: 'borrar', si: [{ campo: 'x', op: '>', valor: 1 }] }] } })).d);
    C.prueba('un reglamento inválido se rechaza con los errores', mala?.success === false && (mala.errores || []).length >= 2, JSON.stringify(mala));

    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#nxaOn'); await espera(1200);
    C.prueba('el interruptor la apaga', /Apagada/.test(await p.evaluate(() => document.getElementById('v-nxagente').innerText)) && (await db.collection('nexa_reglamento').findOne({ _id: 'actual' })).activo === false);
    await foto(p, '04-apagada');
    const J2 = (await db.collection('juegos').insertOne({ ...base, usuario: 'ana', title: 'Otro mod', reportes: 0 })).insertedId;
    await fetch(A + `/items/report/${J2}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ motivo: 'caido' }) });
    await espera(1500);
    C.prueba('apagada, un reporte nuevo ya no se registra', !(await D.findOne({ 'objetivo.id': String(J2) })));
    await p.click('#nxaOn'); await espera(800);
    C.prueba('se vuelve a encender', /Encendida/.test(await p.evaluate(() => document.getElementById('v-nxagente').innerText)));

    C.seccion('Etapa 2 · actuar con deshacer (servidor con NEXA_AGENTE_ACCIONES=1)');
    // Modo «actuar» con «ocultar» permitido, desde el panel
    await p.click('#v-nxagente [data-t="reglamento"]'); await espera(500);
    p.once('dialog', dl => dl.accept());
    await p.evaluate(() => { document.querySelector('input[name="nxaModo"][value="actuar"]').checked = true; document.querySelector('#nxaTab .m-acc[value="ocultar"]').checked = true; });
    await p.evaluate(() => document.querySelector('#v-nxagente .nxa-modo')?.scrollIntoView({ block: 'start' }));
    await foto(p, '05-modo-actuar');
    await p.click('#nxaGuardar'); await espera(1200);
    const rg2 = await db.collection('nexa_reglamento').findOne({ _id: 'actual' });
    C.prueba('el dueño activa «actuar» solo con «ocultar»', rg2.modo === 'actuar' && JSON.stringify(rg2.acciones) === '["ocultar"]', JSON.stringify({ m: rg2.modo, a: rg2.acciones }));
    const J3 = (await db.collection('juegos').insertOne({ ...base, usuario: 'ana', title: 'Instalador sospechoso', reportes: 1, reportesDesglose: { malware: 1 } })).insertedId;
    const tok2 = (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'nuevo', password: 'clave-de-prueba' }) })).json()).token;
    await fetch(A + `/items/report/${J3}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok2 }, body: JSON.stringify({ motivo: 'malware' }) });
    let d3 = null; for (let i = 0; i < 40 && !d3; i++) { await espera(250); d3 = await D.findOne({ 'objetivo.id': String(J3) }); }
    const j3 = await db.collection('juegos').findOne({ _id: J3 });
    C.prueba('con dos reportes de malware Nexa la oculta sola', d3?.ejecutada === true && j3.status === 'pendiente' && j3.linkStatus === 'revision', JSON.stringify({ d: d3?.ejecucion, s: j3.status, l: j3.linkStatus }));
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#v-nxagente [data-t="registro"]'); await espera(400);
    await p.click('#v-nxagente [data-f="ejecutadas"]'); await espera(800);
    const tx = await p.evaluate(() => document.getElementById('v-nxagente').innerText);
    C.prueba('el panel dice que actúa y muestra «Hecho por Nexa» con Deshacer', /Encendida y actuando/.test(tx) && /Hecho por Nexa/.test(tx), tx.slice(0, 160));
    await p.evaluate(() => document.querySelector('#v-nxagente [data-undo]')?.scrollIntoView({ block: 'center' }));
    await foto(p, '06-hecho-por-nexa');
    p.once('dialog', dl => dl.accept());
    await p.click('#v-nxagente [data-undo]'); await espera(1200);
    const j3b = await db.collection('juegos').findOne({ _id: J3 });
    C.prueba('«Deshacer» la devuelve a como estaba', j3b.status === 'aprobado' && j3b.linkStatus === 'online', JSON.stringify({ s: j3b.status, l: j3b.linkStatus }));
    C.prueba('queda anotado quién la deshizo', !!(await D.findOne({ _id: d3._id })).deshecha?.por);
    await foto(p, '07-deshecha');

    C.seccion('Etapa 3 · «no sé», correcciones y casos de prueba');
    await db.collection('juegos').insertOne({ ...base, _id: new ObjectId('e'.repeat(24)), usuario: 'nuevo', title: 'Pack de sonidos sin descripción' });
    await D.insertOne({ evento: 'publicacion_nueva', objetivo: { tipo: 'publicacion', id: 'e'.repeat(24), titulo: 'Pack de sonidos sin descripción', usuario: 'nuevo' }, decision: 'revisar', accion: 'Mandarla a la cola de revisión del equipo.', confianza: 0.3, razones: ['Nexa no está segura y lo deja al equipo.', 'No hay datos del archivo.'], reglas: [], fuente: 'modelo', escalada: true, ejecutada: false, ejecucion: { motivoNo: 'Nexa no estaba segura: lo deja al equipo' }, resumen: 'publicación nueva, categoría Audio, autor con 0 días', fecha: new Date() });
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#nxaRec'); await espera(1200);
    await p.click('#v-nxagente [data-f="escaladas"]'); await espera(800);
    const esc1 = await p.evaluate(() => document.getElementById('v-nxagente').innerText);
    C.prueba('«No estuvo segura» muestra lo que Nexa escaló', /Pack de sonidos/.test(esc1) && /No estuvo segura/.test(esc1), esc1.slice(0, 200));
    await p.click('#v-nxagente [data-a="0"]'); await espera(400);
    await p.selectOption('#v-nxagente .c-correcta', 'aprobar');
    await p.fill('#v-nxagente .c-nota', 'los packs de sonidos sin archivo se aprueban si el autor es verificado');
    await p.evaluate(() => document.querySelector('#v-nxagente .nxa-corr')?.scrollIntoView({ block: 'center' }));
    await foto(p, '08-correccion');
    await p.click('#v-nxagente [data-corr]'); await espera(1000);
    const co = await db.collection('nexa_correcciones').findOne({});
    C.prueba('la corrección se guarda para que Nexa aprenda', co?.correcta === 'aprobar' && co?.nexa === 'revisar' && /packs de sonidos/.test(co?.nota), JSON.stringify(co));
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#v-nxagente [data-t="reglamento"]'); await espera(400);
    await p.click('#nxaProbar'); await espera(900);
    const ev = await p.evaluate(() => document.querySelector('#v-nxagente .nxa-eval')?.innerText || '');
    C.prueba('«Probar con casos» pasa el reglamento por los casos fijos', /Casos de prueba: 6 de 6 bien/.test(ev), ev.slice(0, 120));
    await p.evaluate(() => document.querySelector('#v-nxagente .nxa-eval')?.scrollIntoView({ block: 'start' }));
    await foto(p, '09-casos');

    C.seccion('Decidir la publicación cierra lo que Nexa dejó');
    const avisos = () => p.evaluate(async () => (await api('/admin/nexus/briefing?forzar=1')).d.acciones.filter(a => a.vista === 'nxagente').map(a => a.texto));
    await D.updateMany({ 'revision.fecha': null }, { $set: { revision: { por: 'prueba', acuerdo: true, fecha: new Date() } } });
    const F = new ObjectId('f'.repeat(24));
    await db.collection('juegos').insertOne({ ...base, _id: F, usuario: 'nuevo', title: 'Video de presentación', category: 'Video', status: 'pendiente', linkStatus: 'revision' });
    await D.insertMany([1, 2].map(k => ({ evento: 'publicacion_nueva', objetivo: { tipo: 'publicacion', id: String(F), titulo: 'Video de presentación', usuario: 'nuevo' }, decision: 'revisar', confianza: 0.3, razones: ['Nexa no está segura y lo deja al equipo.'], reglas: [], fuente: 'modelo', escalada: true, ejecutada: false, fecha: new Date(Date.now() - k * 60e3) })));
    const a1 = await avisos();
    C.prueba('dos dudas de la misma publicación son un solo aviso', a1.length === 1 && /1 publicación/.test(a1[0]), JSON.stringify(a1));
    const ok = await p.evaluate(async id => (await api('/admin/items/' + id, { method: 'PUT', body: { status: 'aprobado', linkStatus: 'online' } })).ok, String(F));
    const cerradas = await D.find({ 'objetivo.id': String(F) }).toArray(), a2 = await avisos();
    C.prueba('al aprobarla desde el panel se cierran las dos y el aviso desaparece', ok && cerradas.every(x => x.revision?.automatica && x.revision.acuerdo === undefined) && a2.length === 0, JSON.stringify({ ok, r: cerradas.map(x => x.revision), a2 }));
    await ctx.close();

    C.seccion('Salud general');
    C.prueba('sin errores de JavaScript en el panel', errores.length === 0, errores.slice(0, 5).join('\n'));
    C.prueba('sin errores de Nexa en el servidor', !/\[nexa agente\].*(error|Error|warn)/.test(log), log.split('\n').filter(l => /nexa agente/.test(l)).slice(-5).join('\n'));
  } finally {
    await b.close(); srv.kill(); await cli.close(); await m.stop(); web.cerrar();
  }
  const mal = C.fin();
  if (mal) console.log(log.split('\n').filter(l => /error|nexa/i.test(l)).slice(-12).join('\n'));
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
