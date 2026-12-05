#!/usr/bin/env node
/**
 * Lurveta Business · Fase 1 de extremo a extremo: servidor REAL (index.js, previsualización local) contra
 * MongoDB en memoria y la biblioteca real en Chromium, en móvil y escritorio, modo oscuro y claro.
 *  - quien nunca eligió ve «¿Cómo quieres usar Lurveta?»; elegir Business crea su espacio y la página lo refleja
 *  - Ajustes del perfil muestra «Tipo de cuenta»; volver a Personal conserva el espacio
 *  - «Ahora no» guarda Personal; el diálogo se maneja con teclado (Escape cierra sin guardar)
 *  - con la bandera apagada no aparece nada y no hay errores de JavaScript nuevos
 * Cuentas sintéticas. Uso: node test/real/business.js  (CAPTURAS=dir para guardar capturas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));

async function servidor(uri, extra = {}) {
  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 'b'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', BUSINESS_EXPERIENCE_ENABLED: '1', ...extra } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  return { url, cerrar: () => srv.kill(), log: () => log };
}

(async () => {
  const C = contador('Lurveta Business · experiencia Personal/Business (Fase 1)');
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const U = cli.db('upgames').collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['ana', 'beto', 'caro', 'dani']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 3, fecha: new Date(), createdAt: new Date() });
  const S = await servidor(uri);
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  const abrirComo = async (usuario, { ancho = 390, alto = 844, modo = 'oscuro', url = S.url, pagina = '/public/biblioteca.html' } = {}) => {
    const token = (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: 'clave-de-prueba' }) })).json()).token;
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: CAPT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, u, md]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); localStorage.setItem('ug_modo', md); }, [token, usuario, modo]);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(`${usuario}: ${e.message}`));
    await p.goto(url + pagina, { waitUntil: 'domcontentloaded' });
    return { p, ctx };
  };
  const foto = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n + '.png') }); };
  try {
    C.seccion('Onboarding (móvil, oscuro)');
    let { p, ctx } = await abrirComo('ana');
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    C.prueba('quien nunca eligió ve la pregunta', await p.isVisible('#lvb-titulo'));
    const quieto = () => p.$eval('dialog.lvb-dlg', d => Promise.all(d.getAnimations().map(a => a.finished)));   // fin de la animación de entrada
    await quieto();
    const centrado = async () => p.$eval('dialog.lvb-dlg', d => { const r = d.getBoundingClientRect(); return Math.abs(r.left - (innerWidth - r.right)) < 4 && Math.abs(r.top - (innerHeight - r.bottom)) < 4; });
    C.prueba('el diálogo está centrado en la pantalla', await centrado());
    C.prueba('sin elegir Business no se piden datos del espacio', !(await p.isVisible('.lvb-ws')));
    await foto(p, 'onboarding-movil-oscuro');
    await p.check('input[value="business"]');
    C.prueba('Business pide nombre del espacio (opcional)', await p.isVisible('.lvb-ws input[name="nombre"]'));
    await p.fill('input[name="nombre"]', 'Estudio Ana');
    await p.selectOption('select[name="actividad"]', 'desarrollador');
    await foto(p, 'business-movil-oscuro');
    await p.click('.lvb-pri');
    await p.waitForSelector('html[data-experiencia="business"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
    C.prueba('guardar cierra el diálogo y refleja Business', !(await p.isVisible('dialog.lvb-dlg[open]')));
    const yo = await U.findOne({ usuario: 'ana' });
    const ws = await cli.db('upgames').collection('business_workspaces').findOne({ duenoId: yo._id });
    C.prueba('el servidor guardó la elección y creó el espacio', yo.experiencia?.modo === 'business' && ws?.nombre === 'Estudio Ana', JSON.stringify(ws));
    C.prueba('saldo intacto', yo.saldo === 3);
    C.prueba('Ajustes del perfil tiene «Tipo de cuenta»', await p.$eval('#lvb-menu-modo', e => e.textContent) === 'Business');
    C.prueba('en Business aparece «Panel Business» en Ajustes', await p.$eval('#lvb-menu-panel', e => e.style.display !== 'none'));
    await p.evaluate(() => window.LurvetaBusiness.abrir());
    await p.check('input[value="personal"]');
    C.prueba('volver a Personal avisa que el espacio se conserva', /se conserva/.test(await p.textContent('#lvb-nota')));
    await p.click('.lvb-pri');
    await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
    C.prueba('Personal guardado y el espacio sigue', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal' && await cli.db('upgames').collection('business_workspaces').countDocuments() === 1);
    await ctx.close();

    C.seccion('Escritorio y modo claro; teclado');
    ({ p, ctx } = await abrirComo('beto', { ancho: 1280, alto: 800, modo: 'claro' }));
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    await quieto();
    await foto(p, 'onboarding-escritorio-claro');
    C.prueba('centrado en escritorio', await p.$eval('dialog.lvb-dlg', d => { const r = d.getBoundingClientRect(); return Math.abs(r.left - (innerWidth - r.right)) < 4; }));
    C.prueba('el foco queda dentro del diálogo', await p.evaluate(() => !!document.activeElement.closest('dialog.lvb-dlg')));
    await p.keyboard.press('Escape');
    C.prueba('Escape cierra sin guardar', !(await p.isVisible('dialog.lvb-dlg[open]')) && !(await U.findOne({ usuario: 'beto' })).experiencia);
    await ctx.close();
    ({ p, ctx } = await abrirComo('caro', { ancho: 1280, alto: 800 }));
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    await p.click('.lvb-sec');
    await espera(600);
    C.prueba('«Ahora no» guarda Personal (no se vuelve a preguntar en otros dispositivos)', (await U.findOne({ usuario: 'caro' })).experiencia?.modo === 'personal');
    await ctx.close();

    C.seccion('Panel Business (escritorio oscuro y móvil claro)');
    const db = cli.db('upgames');
    const ana = await U.findOne({ usuario: 'ana' });
    const [j1, j2] = Object.values((await db.collection('juegos').insertMany([
      { usuario: 'ana', title: 'Nave Lunar', link: 'https://a.test', status: 'aprobado', descargasEfectivas: 12, likesCount: 4, linkStatus: 'online', category: 'Juego', createdAt: new Date() },
      { usuario: 'ana', title: 'Editor Pixel', link: 'https://b.test', status: 'pendiente', descargasEfectivas: 3, likesCount: 1, linkStatus: 'caido', category: 'App', createdAt: new Date() },
    ])).insertedIds).map(String);
    const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
    await db.collection('stats_items').insertOne({ _id: `${j1}:${hoy}`, itemId: j1, autor: 'ana', dia: hoy, v: 40, d: 8, g: 0.5, fecha: new Date() });
    ({ p, ctx } = await abrirComo('ana', { ancho: 1280, alto: 800, pagina: '/public/business.html' }));
    await p.waitForSelector('text=Volver a Business', { timeout: 15000 });
    C.prueba('en Personal el panel ofrece volver a Business (sin datos de relleno)', !(await p.$('.lvp-kpis')));
    await p.click('text=Volver a Business');
    await p.waitForSelector('dialog.lvb-dlg[open]');
    await p.check('input[value="business"]'); await p.click('.lvb-pri');
    await p.waitForSelector('.lvp-kpis', { timeout: 15000 });
    const kpis = await p.$$eval('.lvp-kpi', ks => Object.fromEntries(ks.map(k => [k.querySelector('span').textContent, k.querySelector('b').textContent])));
    C.prueba('resumen con cifras reales: 2 publicaciones, 15 descargas, 40 vistas', kpis['Publicaciones'] === '2' && kpis['Descargas verificadas'] === '15' && kpis['Vistas (30 días)'] === '40', JSON.stringify(kpis));
    C.prueba('ingresos reales del periodo (US$ 0,50)', /0,50/.test(kpis['Ingresos (30 días)']), kpis['Ingresos (30 días)']);
    C.prueba('alerta del enlace caído', /Editor Pixel.*caído/.test(await p.textContent('main')));
    C.prueba('servicios no listos declarados «No disponible»', (await p.$$eval('.lvp-chip', cs => cs.filter(c => c.textContent === 'No disponible').length)) === 3);
    await foto(p, 'panel-resumen-escritorio-oscuro');

    await p.click('.lvp-tabs button[data-sec="proyectos"]');
    await p.waitForSelector('form.lvp-form input[name="nombre"]');
    await p.fill('form.lvp-form input[name="nombre"]', 'Lanzamiento Nave');
    await p.check(`input[name="recursos"][value="${j1}"]`);
    await p.click('form.lvp-form button[type="submit"]');
    await p.waitForSelector('.lvp-proyecto h3');
    const prj = await db.collection('business_proyectos').findOne({});
    C.prueba('crear proyecto: guardado con su publicación', prj?.nombre === 'Lanzamiento Nave' && prj.recursos.map(String).join() === j1, JSON.stringify(prj));
    C.prueba('la ficha suma las cifras reales de sus publicaciones', /Vistas \(30 d\)\s*40/.test(await p.textContent('.lvp-proyecto')));
    await p.click('.lvp-proyecto >> text=Archivar');
    await p.waitForSelector('text=Archivados');
    C.prueba('archivar proyecto', (await db.collection('business_proyectos').findOne({})).estado === 'archivado');

    await p.click('.lvp-tabs button[data-sec="analitica"]');
    await p.waitForSelector('.lvp-tabla');
    C.prueba('analítica: tabla por publicación con datos reales', /Nave Lunar/.test(await p.textContent('.lvp-tabla')) && !/Editor Pixel/.test(await p.textContent('.lvp-tabla')));
    const [pedido] = await Promise.all([p.waitForRequest(r => /\/economia\/mis-estadisticas\?dias=7$/.test(r.url())), p.click('.lvp-seg >> text=7 días')]);
    await p.waitForSelector('.lvp-seg button[aria-pressed="true"]:has-text("7 días")');
    C.prueba('cambiar de periodo pide los datos de 7 días al servidor', !!pedido && /Nave Lunar/.test(await p.textContent('.lvp-tabla')));

    // Dos pestañas: guardar en una actualiza la otra (BroadcastChannel); un cambio desde otro dispositivo no se pisa
    await p.click('.lvp-tabs button[data-sec="espacio"]');
    const p2 = await ctx.newPage(); await p2.goto(S.url + '/public/business.html#espacio', { waitUntil: 'domcontentloaded' });
    await p2.waitForSelector('form.lvp-form input[name="nombre"]');
    await p.fill('form.lvp-form input[name="nombre"]', 'Ana Games Studio');
    await p.fill('form.lvp-form input[name="sitioWeb"]', 'https://ana.ejemplo.test');
    await p.click('form.lvp-form button[type="submit"]');
    await p.waitForSelector('.lvp-aviso.lvp-ok:not([hidden])');
    await p2.waitForSelector('#lvp-ws-nombre:has-text("Ana Games Studio")', { timeout: 5000 }).catch(() => {});
    C.prueba('la otra pestaña refleja el cambio sin recargar', await p2.textContent('#lvp-ws-nombre') === 'Ana Games Studio');
    await db.collection('business_workspaces').updateOne({ duenoId: ana._id }, { $set: { nombre: 'Desde el móvil' }, $inc: { rev: 1 } });
    await p.fill('form.lvp-form input[name="nombre"]', 'Pestaña vieja');
    await p.click('form.lvp-form button[type="submit"]');
    await p.waitForSelector('.lvp-aviso.lvp-error:not([hidden])');
    C.prueba('conflicto: no pisa el cambio de otro dispositivo y muestra lo vigente', (await db.collection('business_workspaces').findOne({ duenoId: ana._id })).nombre === 'Desde el móvil' && await p.inputValue('form.lvp-form input[name="nombre"]') === 'Desde el móvil');
    await p2.close();

    await p.click('.lvp-tabs button[data-sec="seguridad"]');
    const seg = await p.textContent('main');
    C.prueba('seguridad: Shield Cloud declarado no disponible, sin puntuaciones', /No disponible/.test(seg) && /Todavía no protege/.test(seg) && !/\d+\s*%|\d+\s*\/\s*100/.test(seg));
    await ctx.close();

    ({ p, ctx } = await abrirComo('ana', { modo: 'claro', pagina: '/public/business.html' }));
    await p.waitForSelector('.lvp-kpis', { timeout: 15000 });
    C.prueba('móvil: sin desbordamiento horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    C.prueba('móvil: pestañas y botones de 44 px', await p.$$eval('.lvp-tabs button, .lvp-cambiar', bs => bs.every(x => x.getBoundingClientRect().height >= 44)));
    await foto(p, 'panel-resumen-movil-claro');
    await p.click('#lvp-cambiar');
    await p.waitForURL(/biblioteca\.html/);
    C.prueba('«Cambiar a Personal» guarda Personal y vuelve a la biblioteca', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal');
    const sal = await U.findOne({ usuario: 'ana' });
    C.prueba('el panel no tocó el saldo', sal.saldo === 3);
    await ctx.close();

    C.seccion('Bandera apagada');
    S.cerrar();
    const Off = await servidor(uri, { BUSINESS_EXPERIENCE_ENABLED: '' });
    ({ p, ctx } = await abrirComo('dani', { url: Off.url }));
    await espera(3500);
    C.prueba('sin diálogo ni opción en Ajustes', !(await p.$('dialog.lvb-dlg')) && !(await p.$('#lvb-menu')));
    C.prueba('la API responde 404', (await fetch(Off.url + '/business/me')).status === 404);
    await ctx.close();
    ({ p, ctx } = await abrirComo('dani', { url: Off.url, pagina: '/public/business.html' }));
    await p.waitForSelector('text=aún no está disponible', { timeout: 15000 });
    C.prueba('el panel informa que Business no está disponible', true);
    await ctx.close(); Off.cerrar();

    const propios = errores.filter(e => /lvb|LurvetaBusiness|lurveta-business/i.test(e));
    C.prueba('sin errores de JavaScript del selector', !propios.length, propios.join(' | '));
  } catch (e) { C.prueba('ejecución', false, e.stack); }
  finally { S.cerrar(); await b.close(); await cli.close(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})();
