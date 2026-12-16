#!/usr/bin/env node
/**
 * Lurveta Business · Fase C, lado del navegador: servidor REAL (index.js) contra MongoDB en memoria y Chromium.
 * Cubre los hallazgos de cliente de la auditoría de Fase C (cada sección nombra el suyo):
 *   01/07 respuestas del espacio anterior tras cambiar de espacio · 02 respuestas pendientes tras cerrar sesión
 *   08 periodos de analítica desordenados · 09 búsquedas de proyectos desordenadas · 14 403/404 sin bucle
 *   05 enlaces de publicaciones fuera de las 300 listadas · 19 equipos con más de 100 proyectos · 31 errores al
 *   volver a Personal · 15/16 Blogs y Live siguen la experiencia · 17 versión de la cuenta · 32 perfil Personal
 *   sin galería profesional · 33 la página con el Service Worker activo.
 * Las respuestas lentas se simulan retrasando la petición real (route.continue); los 403/404/500 de las secciones
 * 14 y 31 se simulan con route.fulfill para forzar el caso de error sin tocar datos.
 * Cuentas sintéticas. Uso: node test/real/businessFaseC.js
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), crypto = require('crypto');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryReplSet } = requerir('mongodb-memory-server');
const { MongoClient, ObjectId } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const espera = ms => new Promise(r => setTimeout(r, ms));
const LENTO = 2500;

async function servidor(uri, extra = {}) {
  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 'c'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', BUSINESS_EXPERIENCE_ENABLED: '1', ...extra } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  return { url, cerrar: () => srv.kill(), log: () => log };
}

(async () => {
  const C = contador('Lurveta Business · Fase C en el navegador');
  const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames'), U = db.collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['ana', 'beto']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 3, fecha: new Date(), createdAt: new Date() });
  // Sitio local con la forma del de producción para la sección 33: /service-worker.js en la raíz (index.js en
  // desarrollo solo sirve /public, /academy y /admin) y todo lo demás reenviado al servidor real.
  let S;
  const web = http.createServer((req, res) => {
    if (req.url.split('?')[0] === '/service-worker.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(path.join(REPO, 'service-worker.js'))); }
    const sub = http.request(S.url + req.url, { method: req.method, headers: { ...req.headers, host: new URL(S.url).host } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    sub.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(sub);
  });
  await new Promise(ok => web.listen(0, '127.0.0.1', ok));
  const WEB = `http://localhost:${web.address().port}`;
  S = await servidor(m.getUri('upgames'), { CORS_ORIGINS: WEB });
  const b = await navegador();
  const errores = [];

  const api = async (tok, ruta, { method = 'GET', body } = {}) => {
    const r = await fetch(S.url + ruta, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: body && JSON.stringify(body) });
    return { status: r.status, d: await r.json().catch(() => ({})) };
  };
  // Iniciar sesión restablece Personal: primero las sesiones, luego la experiencia, y el navegador reutiliza el token
  const login = async u => (await (await fetch(S.url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
  const tokA = await login('ana'), tokB = await login('beto');
  const modo = async (tok, m, nombre) => {
    const r = await api(tok, '/business/me/experience', { method: 'PATCH', body: { modo: m, ...(nombre ? { nombre } : {}) } });
    if (r.status !== 200 || r.d.modo !== m) throw new Error(`no se pudo poner ${m}: ${r.status} ${JSON.stringify(r.d)}`);
    return r.d;
  };
  const wsA = (await modo(tokA, 'business', 'Espacio Ana')).workspace.id;
  const wsB = (await modo(tokB, 'business', 'Espacio Beto')).workspace.id;
  await api(tokB, `/business/ws/${wsB}/miembros`, { method: 'POST', body: { usuario: 'ana', rol: 'analista' } });
  const inv = (await api(tokA, '/business/invitaciones')).d.invitaciones[0];
  await api(tokA, `/business/invitaciones/${inv.id}/aceptar`, { method: 'POST' });

  // Publicaciones y estadísticas reales: Ana 40 vistas hace 3 días y 100 hace 20 (7 días = 40; 30 días = 140); Beto 7
  const dia = n => new Date(Date.now() - 5 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
  const { insertedIds: idsA } = await db.collection('juegos').insertMany([
    { usuario: 'ana', title: 'Nave A', link: 'https://a.test', status: 'aprobado', descargasEfectivas: 12, likesCount: 4, linkStatus: 'caido', category: 'Juego', createdAt: new Date() }]);
  const { insertedIds: idsB } = await db.collection('juegos').insertMany([
    { usuario: 'beto', title: 'Cohete B', link: 'https://b.test', status: 'aprobado', descargasEfectivas: 2, likesCount: 0, linkStatus: 'caido', category: 'Juego', createdAt: new Date() }]);
  const jA = String(idsA[0]), jB = String(idsB[0]);
  await db.collection('stats_items').insertMany([
    { _id: `${jA}:${dia(3)}`, itemId: jA, autor: 'ana', dia: dia(3), v: 40, d: 4, g: 0, fecha: new Date() },
    { _id: `${jA}:${dia(20)}`, itemId: jA, autor: 'ana', dia: dia(20), v: 100, d: 6, g: 0, fecha: new Date() },
    { _id: `${jB}:${dia(1)}`, itemId: jB, autor: 'beto', dia: dia(1), v: 7, d: 1, g: 0, fecha: new Date() }]);
  const proyecto = (nombre, recursos = [], extra = {}) => ({ _id: 'prj_' + crypto.randomBytes(12).toString('hex'), workspaceId: wsA, nombre, descripcion: '', estado: 'activo', recursos, rev: 0, createdAt: new Date(), updatedAt: new Date(), ...extra });

  const abrir = async (tok, usuario, pagina, { ancho = 1280, alto = 800, sw = 'block', antes, origen = S.url } = {}) => {
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, serviceWorkers: sw });
    await ctx.addInitScript(([t, u]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); }, [tok, usuario]);
    if (antes) await ctx.addInitScript(antes);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(`${pagina}: ${e.message}`));
    await p.goto(origen + pagina, { waitUntil: 'domcontentloaded' });
    return { p, ctx };
  };
  /** Retrasa (o responde) las peticiones que cumplen `filtro`; devuelve cuántas pasaron. */
  const lento = async (p, filtro, { ms = LENTO, respuesta } = {}) => {
    const n = { total: 0 };
    await p.route('**/*', async route => {
      if (!filtro(route.request())) return route.fallback();
      n.total++;
      if (respuesta) return route.fulfill({ status: respuesta.status, contentType: 'application/json', body: JSON.stringify(respuesta.body) });
      await espera(ms);
      try { await route.continue(); } catch (_) {}   // la página pudo abortarla (es lo esperado)
    });
    return n;
  };
  const texto = (p, sel = 'main') => p.textContent(sel);
  const kpi = (p, etiqueta) => p.$$eval('.lvp-kpi', (ks, e) => (ks.find(k => k.querySelector('span').textContent === e) || { querySelector: () => ({ textContent: null }) }).querySelector('b').textContent, etiqueta);
  // Navegación del panel: destinos en .lvp-tabs; Equipo/Analítica cuelgan de Proyectos, Historial de Ajustes y Shield Cloud de Servicios
  const PADRE = { analitica: 'proyectos', equipo: 'proyectos', actividad: 'espacio', seguridad: 'servicios' };
  const irA = async (p, sec) => { if (PADRE[sec]) { await p.click(`.lvp-tabs button[data-sec="${PADRE[sec]}"]`); await p.click(`.lvp-cuerpo [data-sec="${sec}"]`); } else await p.click(`.lvp-tabs button[data-sec="${sec}"]`); };
  const tab = irA;

  let ctx;
  const tramo = async (nombre, fn) => {
    C.seccion(nombre);
    try { await fn(); } catch (e) { C.prueba(`ejecución de «${nombre}»`, false, e.stack); }
    try { await ctx?.close(); } catch (_) {}
    ctx = null;
  };

  try {
    await tramo('01/07 · cambiar de espacio con respuestas del anterior en camino', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html'));
      await p.waitForSelector('main >> text=Nave A', { timeout: 15000 });
      C.prueba('el panel abre el espacio propio de Ana', (await texto(p, '#lvp-ws-nombre')).startsWith('Espacio Ana'));
      await lento(p, r => r.url().includes(`/business/ws/${wsA}/resumen`) || r.url().includes(`/business/ws/${wsA}/analitica`));
      await tab(p, 'proyectos'); await p.waitForSelector('.lvp-filtros');
      await tab(p, 'resumen');                     // resumen y analítica de A quedan en camino…
      await p.selectOption('#lvp-ws-sel', wsB);    // …y se cambia al espacio de Beto
      await p.waitForSelector('main >> text=Cohete B', { timeout: 15000 });
      await espera(LENTO + 1200);
      const t = await texto(p);
      C.prueba('01 · lo que llega tarde del espacio anterior no se pinta en el nuevo', /Cohete B/.test(t) && !/Nave A/.test(t) && (await texto(p, '#lvp-ws-nombre')).startsWith('Espacio Beto'), t.slice(0, 200));
      C.prueba('07 · las vistas del resumen son las del espacio elegido (7), no las del anterior', await kpi(p, 'Vistas (30 días)') === '7', await kpi(p, 'Vistas (30 días)'));
      await tab(p, 'proyectos'); await p.waitForSelector('.lvp-filtros'); await tab(p, 'resumen');
      await p.waitForSelector('#lvp-main[aria-busy="false"] .lvp-kpis');
      C.prueba('07 · al volver al resumen la caché de analítica sigue siendo la de este espacio', await kpi(p, 'Vistas (30 días)') === '7', await kpi(p, 'Vistas (30 días)'));
    });

    await tramo('08 · periodos de analítica en desorden', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html#analitica'));
      await p.waitForSelector('.lvp-seg button', { timeout: 15000 });
      const periodos = await p.$$eval('.lvp-seg button', bs => bs.map(x => x.textContent));
      C.prueba('29 · los periodos salen del plan', periodos.length >= 2 && periodos.includes('7 días') && periodos.includes('30 días'), periodos.join());
      // 7 días tarda; mientras, se va al Resumen y se vuelve a Analítica: dos cargas de la vista se cruzan
      await lento(p, r => /\/analitica\?dias=7$/.test(r.url()));
      await p.click('.lvp-seg >> text=7 días');
      await tab(p, 'resumen'); await espera(600); await tab(p, 'analitica');
      await espera(LENTO + 1500);
      const pulsado = await p.$eval('.lvp-seg [aria-pressed="true"]', x => x.textContent), vistas = await kpi(p, 'Vistas');
      C.prueba('08 · el periodo marcado y las cifras coinciden (7 días = 40 vistas · 30 días = 140)', (pulsado === '7 días' && vistas === '40') || (pulsado === '30 días' && vistas === '140'), `${pulsado} · ${vistas}`);
    });

    await tramo('09 · búsquedas de proyectos en desorden', async () => {
      await db.collection('business_proyectos').insertMany([proyecto('Proyecto lenta'), proyecto('Proyecto rapida')]);
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html#proyectos'));
      await p.waitForSelector('#lvp-lista-proyectos', { timeout: 15000 });
      // «lenta» tarda; se va al Resumen y se vuelve (otra carga de «lenta»). Cuando aparece el buscador se busca
      // «rapida»: ninguna respuesta de «lenta» que llegue después puede pisarla.
      await lento(p, r => /\/proyectos\?.*q=lenta/.test(r.url()));
      await p.fill('input[aria-label="Buscar proyectos"]', 'lenta'); await p.click('.lvp-filtros button[type="submit"]');
      await tab(p, 'resumen'); await espera(1000); await tab(p, 'proyectos');
      await p.waitForSelector('input[aria-label="Buscar proyectos"]', { timeout: 10000 });
      await p.fill('input[aria-label="Buscar proyectos"]', 'rapida'); await p.click('.lvp-filtros button[type="submit"]');
      await espera(LENTO + 1500);
      const lista = await texto(p, 'main');
      C.prueba('09 · la última búsqueda manda: solo «Proyecto rapida»', /Proyecto rapida/.test(lista) && !/Proyecto lenta/.test(lista), lista.slice(0, 200));
    });

    await tramo('19 · equipo con más de 100 proyectos · 05 · enlaces fuera de las 300 publicaciones listadas', async () => {
      await db.collection('business_proyectos').insertMany(Array.from({ length: 103 }, (_, i) => proyecto(`Lote ${String(i).padStart(3, '0')}`)));
      const total = await db.collection('business_proyectos').countDocuments({ workspaceId: wsA, estado: 'activo' });
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html#equipo'));
      await p.waitForSelector('form.lvp-form input[name="proyectos"]', { timeout: 15000 });
      const n = await p.$$eval('form.lvp-form input[name="proyectos"]', xs => xs.length);
      C.prueba(`19 · el formulario de equipo ofrece los ${total} proyectos activos (no solo 100)`, n === total, `${n} de ${total}`);
      await ctx.close();

      // 301 publicaciones más nuevas: la vinculada queda fuera de las 300 que lista /publicaciones
      const { insertedIds } = await db.collection('juegos').insertMany([{ usuario: 'ana', title: 'Pieza antigua', link: 'https://v.test', status: 'aprobado', category: 'Juego', createdAt: new Date('2020-01-01') },
        ...Array.from({ length: 301 }, (_, i) => ({ usuario: 'ana', title: `Reciente ${i}`, link: 'https://r.test', status: 'aprobado', category: 'Juego', createdAt: new Date(Date.now() - i * 1000) }))]);
      const vieja = insertedIds[0];
      const { insertedId: prjId } = await db.collection('business_proyectos').insertOne(proyecto('Con antigua', [vieja]));
      ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html#proyectos'));
      await p.waitForSelector('input[aria-label="Buscar proyectos"]', { timeout: 15000 });
      await p.fill('input[aria-label="Buscar proyectos"]', 'Con antigua'); await p.click('.lvp-filtros button[type="submit"]');
      await p.waitForSelector('#lvp-lista-proyectos >> text=Con antigua');
      await p.click('#lvp-lista-proyectos .lvp-proyecto >> text=Editar');
      await p.waitForSelector('#lvp-lista-proyectos form.lvp-form');
      const marcada = await p.$(`#lvp-lista-proyectos input[name="recursos"][value="${vieja}"]:checked`);
      C.prueba('05 · al editar, la publicación vinculada que no está entre las 300 aparece marcada', !!marcada);
      await p.click('#lvp-lista-proyectos form.lvp-form button[type="submit"]');
      await espera(1500);
      const guardado = await db.collection('business_proyectos').findOne({ _id: prjId });
      const errForm = await p.$$eval('.lvp-aviso.lvp-error:not([hidden])', es => es.map(e => e.textContent).join(' | '));
      C.prueba('05 · guardar el proyecto conserva ese enlace', guardado.rev === 1 && guardado.recursos.map(String).includes(String(vieja)), JSON.stringify({ rev: guardado.rev, recursos: guardado.recursos, errForm }));
    });

    await tramo('14 · 403/404 del espacio sin bucles de recarga', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html'));
      await p.waitForSelector('.lvp-tabs:not([hidden]) button', { timeout: 15000 });
      const me = await lento(p, r => r.url().endsWith('/business/me') && r.method() === 'GET', { ms: 0 });
      await lento(p, r => r.url().endsWith(`/business/ws/${wsB}`), { respuesta: { status: 404, body: { success: false, code: 'NO_ENCONTRADO', error: 'Espacio no encontrado' } } });
      await p.selectOption('#lvp-ws-sel', wsB);
      await espera(4000);
      C.prueba('14 · un 404 relee la cuenta una vez, no en bucle', me.total <= 2, `${me.total} lecturas de /business/me en 4 s`);
      C.prueba('14 · tras el 404 vuelve al espacio propio', (await texto(p, '#lvp-ws-nombre')).startsWith('Espacio Ana'), await texto(p, '#lvp-ws-nombre'));
      await p.unrouteAll({ behavior: 'ignoreErrors' });
      const me2 = await lento(p, r => r.url().endsWith('/business/me') && r.method() === 'GET', { ms: 0 });
      await lento(p, r => r.url().endsWith(`/business/ws/${wsB}`), { respuesta: { status: 403, body: { success: false, code: 'SUSPENDIDO', error: 'Este espacio Business está suspendido' } } });
      await p.selectOption('#lvp-ws-sel', wsB);
      await espera(4000);
      C.prueba('14 · un espacio suspendido se muestra como suspendido, sin releer en bucle', /suspendido/.test(await texto(p)) && me2.total <= 1, `${me2.total} lecturas · ${(await texto(p)).slice(0, 120)}`);
    });

    await tramo('31 · volver a Personal muestra cualquier error', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html'));
      await p.waitForSelector('.lvp-tabs:not([hidden]) button', { timeout: 15000 });
      await lento(p, r => r.url().endsWith('/business/me/experience') && r.method() === 'PATCH', { respuesta: { status: 500, body: { success: false, error: 'Fallo simulado del servidor' } } });
      await p.click('#lvp-cambiar');
      await p.waitForSelector('#lvp-cambiar-error', { timeout: 5000 }).catch(() => {});
      C.prueba('31 · un 500 al volver a Personal se muestra y la página no se va', /Fallo simulado/.test((await p.$('#lvp-cambiar-error')) ? await texto(p, '#lvp-cambiar-error') : '') && /business\.html/.test(p.url()));
      C.prueba('31 · la cuenta sigue Profesional en el servidor', (await api(tokA, '/business/me')).d.modo === 'business');
    });

    await tramo('02 · cerrar sesión con peticiones en camino', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html'));
      await p.waitForSelector('main >> text=Nave A', { timeout: 15000 });
      await lento(p, r => r.url().includes(`/business/ws/${wsA}/resumen`));
      await tab(p, 'proyectos'); await p.waitForSelector('.lvp-filtros');
      await tab(p, 'resumen');
      const otra = await ctx.newPage(); await otra.goto(S.url + '/public/business.html', { waitUntil: 'domcontentloaded' });
      await otra.evaluate(() => { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); });
      await espera(LENTO + 1200);
      const t = await texto(p);
      C.prueba('02 · tras cerrar sesión no se pinta nada del espacio', /Inicia sesión/.test(t) && !/Nave A|Espacio Ana/.test(t + await texto(p, '#lvp-ws-nombre')), t.slice(0, 200));
    });

    await tramo('17 · la versión de la cuenta no retrocede', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/biblioteca.html'));
      await p.waitForFunction(() => window.LurvetaBusiness && window.LurvetaBusiness.estado(), null, { timeout: 15000 });
      const r = await p.evaluate(() => { const L = window.LurvetaBusiness, e = L.estado(); L.aplicar({ ...e, modo: 'personal', rev: e.rev - 1 }); return { antes: e.modo, despues: L.estado().modo }; });
      C.prueba('17 · una respuesta con versión anterior no deshace el modo vigente', r.antes === 'business' && r.despues === 'business', JSON.stringify(r));
    });

    await tramo('15/16 · Blogs y Live siguen la experiencia de otra pestaña', async () => {
      const difundir = async pg => pg.evaluate(() => new BroadcastChannel('lurveta-business').postMessage({ prueba: true }));
      // live.html no define UG_CONFIG y usaría la API de producción: aquí apunta a la local, como en producción a la suya
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/blog.html', { antes: `window.UG_CONFIG = { API_URL: ${JSON.stringify(S.url)} };` }));
      const otra = await ctx.newPage(); await otra.goto(S.url + '/public/business.html', { waitUntil: 'domcontentloaded' });
      await espera(2500);
      C.prueba('Blogs abre el estudio en Profesional', !/Activa tu cuenta profesional/.test(await texto(p, 'body')));
      await modo(tokA, 'personal'); await difundir(otra);
      await p.waitForSelector('dialog.lv-exp-aviso[open]', { timeout: 6000 }).catch(() => {});
      C.prueba('15 · pasar a Personal en otra pestaña cubre el estudio con un aviso (sin borrarlo)', !!(await p.$('dialog.lv-exp-aviso[open]')) && !/Activa tu cuenta profesional/.test(await texto(p, 'body')));
      await modo(tokA, 'business'); await difundir(otra);
      await p.waitForSelector('dialog.lv-exp-aviso[open]', { state: 'detached', timeout: 6000 }).catch(() => {});
      C.prueba('15 · volver a Profesional retira el aviso', !(await p.$('dialog.lv-exp-aviso[open]')));

      const live = await ctx.newPage(); live.on('pageerror', e => errores.push(`live: ${e.message}`));
      await live.goto(S.url + '/public/live.html', { waitUntil: 'domcontentloaded' });
      await live.waitForSelector('#btn-golive:not([hidden])', { timeout: 10000 }).catch(() => {});
      C.prueba('Live muestra «Ir en vivo» en Profesional', await live.isVisible('#btn-golive'));
      await modo(tokA, 'personal'); await difundir(otra);
      await live.waitForSelector('#btn-golive', { state: 'hidden', timeout: 6000 }).catch(() => {});
      C.prueba('16 · pasar a Personal en otra pestaña oculta «Ir en vivo»', !(await live.isVisible('#btn-golive')));
      await live.goto(S.url + '/public/live.html?estudio=1', { waitUntil: 'domcontentloaded' });
      await live.waitForSelector('text=Activa la cuenta profesional', { timeout: 10000 });
      let navs = 0; live.on('framenavigated', f => { if (f === live.mainFrame()) navs++; });
      const pide = []; live.on('response', r => { if (/business\/me$/.test(r.url())) pide.push(r.status()); });
      await modo(tokA, 'business'); await difundir(otra);
      // La página se recarga sola: se lee el texto con reintentos mientras navega
      let cuerpo = '';
      for (let i = 0; i < 40; i++) { await espera(300); try { cuerpo = await live.evaluate(() => document.readyState !== 'loading' && document.body.innerText); if (cuerpo && !/Activa la cuenta profesional/.test(cuerpo)) break; } catch (_) {} }
      C.prueba('16 · con el estudio cerrado por Personal, volver a Profesional lo abre (una sola recarga)', !!cuerpo && !/Activa la cuenta profesional/.test(cuerpo) && navs <= 1, JSON.stringify({ cuerpo: String(cuerpo).slice(0, 200), navs, pide }));
    });

    await tramo('16 · sin bucle si Live no puede leer la cuenta', async () => {
      await modo(tokA, 'personal');
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/business.html'));
      const live = await ctx.newPage();
      // La API de Live falla; la de la consistencia (origen local) responde. En localhost Live usaría el origen local:
      // se fija su API a la de producción, bloqueada, antes de que la página la asigne.
      await live.addInitScript(() => Object.defineProperty(window, 'UG_CONFIG', { value: Object.freeze({ API_URL: 'https://api.lurveta.com' }), writable: false }));
      await live.route('https://api.lurveta.com/**', r => r.abort());
      let navs = 0; live.on('framenavigated', f => { if (f === live.mainFrame()) navs++; });
      await live.goto(S.url + '/public/live.html?estudio=1', { waitUntil: 'domcontentloaded' });
      await live.waitForSelector('text=Activa la cuenta profesional', { timeout: 10000 });
      navs = 0;
      await modo(tokA, 'business');
      await p.evaluate(() => new BroadcastChannel('lurveta-business').postMessage({ prueba: true }));
      await espera(4000);
      C.prueba('16 · si Live no confirma la cuenta, el aviso de otra pestaña no recarga en bucle', navs === 0, `${navs} recargas`);
    });

    await tramo('32 · el perfil Personal no carga la galería profesional', async () => {
      await modo(tokA, 'personal');
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/biblioteca.html', { ancho: 390, alto: 844 }));
      await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 20000 });
      await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
      await p.waitForFunction(() => window.pfHistorialPendiente === true, null, { timeout: 10000 }).catch(() => {});
      const enPersonal = await p.$$eval('#pf-showContent .pf2-tile, #pf-showContent img', xs => xs.length);
      C.prueba('32 · en Personal no se pintan mosaicos ni imágenes de la galería', enPersonal === 0, `${enPersonal} elementos`);
      await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
      await p.waitForSelector('.lvb-pri:not([disabled])');
      await p.check('input[value="business"]'); await p.click('.lvb-pri');
      await p.waitForSelector('#pf-showContent .pf2-tile', { timeout: 10000 }).catch(() => {});
      C.prueba('32 · al pasar a Profesional la galería se carga', (await p.$$eval('#pf-showContent .pf2-tile', xs => xs.length)) > 0);
    });

    await tramo('33 · con el Service Worker activo', async () => {
      let p; ({ p, ctx } = await abrir(tokA, 'ana', '/public/biblioteca.html', { sw: 'allow', origen: WEB }));
      const consola = []; p.on('console', x => { if (/service|worker|sw/i.test(x.text())) consola.push(x.text()); });
      await p.waitForLoadState('load');
      const sw = await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(ok => setTimeout(() => ok(false), 15000))]));
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.goto(WEB + '/public/business.html', { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.lvp-tabs:not([hidden]) button', { timeout: 15000 });
      const controlado = await p.evaluate(() => !!navigator.serviceWorker.controller);
      await tab(p, 'proyectos'); await p.waitForSelector('#lvp-lista-proyectos, .lvp-filtros');
      await tab(p, 'analitica'); await p.waitForSelector('.lvp-seg');
      const cache = await p.evaluate(async () => { const urls = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(r.url); return urls.filter(u => /\/business\/|\/auth\/|\/economia\//.test(u) && !/^\/auth\/users\/public$/.test(new URL(u).pathname)); });   // /auth/users/public es pública por diseño (API_PUBLICA del SW)
      C.prueba('33 · el Service Worker está registrado y controla el panel', sw && controlado, JSON.stringify({ sw, controlado, consola: consola.slice(0, 4) }));
      C.prueba('33 · el panel carga sus secciones sin errores con el Service Worker', !(await p.$('.lvp-aviso.lvp-error')));
      C.prueba('33 · ninguna respuesta de Business ni de sesión queda en caché', !cache.length, cache.join(' | '));
    });

    const propios = errores.filter(x => /lvb|lvp|LurvetaBusiness|business|lv-exp|experiencia/i.test(x));
    C.prueba('sin errores de JavaScript de Business, Blogs o Live', !propios.length, propios.join(' | '));
  } catch (e) { C.prueba('ejecución', false, e.stack); }
  await b.close(); S.cerrar(); web.close(); await cli.close(); await m.stop();
  const fallo = C.fin();
  if (fallo) console.log(S.log().split('\n').filter(l => /error/i.test(l)).slice(-15).join('\n'));
  process.exit(fallo ? 1 : 0);
})();
