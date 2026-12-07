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
const { MongoMemoryReplSet } = requerir('mongodb-memory-server');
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
  const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const U = cli.db('upgames').collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['ana', 'beto', 'caro', 'dani']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 3, fecha: new Date(), createdAt: new Date() });
  const S = await servidor(uri);
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  const sesiones = new Map();
  const abrirComo = async (usuario, { ancho = 390, alto = 844, modo = 'oscuro', url = S.url, pagina = '/public/biblioteca.html', mismaSesion = false } = {}) => {
    const token = (mismaSesion && sesiones.get(usuario)) || (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: 'clave-de-prueba' }) })).json()).token;
    sesiones.set(usuario, token);
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: CAPT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, u, md]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); localStorage.setItem('ug_modo', md); }, [token, usuario, modo]);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(`${usuario}: ${e.message}`));
    await p.goto(url + pagina, { waitUntil: 'domcontentloaded' });
    return { p, ctx };
  };
  const abrirSelector = async p => {
    await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
    await p.locator('#pf-btn-ajustes').click();
    await p.locator('#lvb-menu').click();
    await p.waitForSelector('dialog.lvb-dlg[open]');
  };
  const foto = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n + '.png') }); };
  try {
    C.seccion('Onboarding (móvil, oscuro)');
    let { p, ctx } = await abrirComo('ana');
    await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 15000 });
    await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
    C.prueba('sesión personal sin publicación ni ganancias', !(await p.isVisible('#pf-btn-publicar')) && !(await p.isVisible('.pf-acceso:has-text("Ganancias")')) && !(await p.isVisible('dialog.lvb-dlg[open]')));
    await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
    await p.waitForSelector('dialog.lvb-dlg[open]');
    C.prueba('el menú permite cambiar cuenta', await p.isVisible('#lvb-titulo'));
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
    C.prueba('Ajustes del perfil tiene «Tipo de cuenta»', /Cuenta profesional/.test(await p.textContent('#lvb-menu-modo')));
    C.prueba('en Business aparece «Panel Business» en Ajustes', await p.$eval('#lvb-menu-panel', e => e.style.display !== 'none'));
    C.prueba('profesional: publicación y ganancias visibles', await p.isVisible('#pf-btn-publicar') && await p.isVisible('.pf-acceso:has-text("Ganancias")'));
    const nueva = await fetch(S.url + '/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({usuario:'ana',password:'clave-de-prueba'})});
    C.prueba('nuevo inicio de sesión restablece Personal y conserva espacio', nueva.ok && (await U.findOne({usuario:'ana'})).experiencia.modo === 'personal' && (await cli.db('upgames').collection('business_workspaces').findOne({duenoId:yo._id})).nombre === 'Estudio Ana');
    await p.evaluate(() => window.LurvetaBusiness.releer());
    C.prueba('al releer Personal se ocultan todas las herramientas profesionales', !(await p.isVisible('#pf-btn-publicar')) && !(await p.isVisible('.pf-acceso:has-text("Ganancias")')));
    await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
    await p.check('input[value="personal"]');
    C.prueba('volver a Personal avisa que el espacio se conserva', /se conserva/.test(await p.textContent('#lvb-nota')));
    await p.click('.lvb-pri');
    await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
    C.prueba('Personal guardado y el espacio sigue', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal' && await cli.db('upgames').collection('business_workspaces').countDocuments() === 1);
    await ctx.close();

    C.seccion('Escritorio y modo claro; teclado');
    ({ p, ctx } = await abrirComo('beto', { ancho: 1280, alto: 800, modo: 'claro' }));
    await abrirSelector(p);
    await quieto();
    await foto(p, 'onboarding-escritorio-claro');
    C.prueba('centrado en escritorio', await p.$eval('dialog.lvb-dlg', d => { const r = d.getBoundingClientRect(); return Math.abs(r.left - (innerWidth - r.right)) < 4; }));
    C.prueba('el foco queda dentro del diálogo', await p.evaluate(() => !!document.activeElement.closest('dialog.lvb-dlg')));
    await p.keyboard.press('Escape');
    C.prueba('Escape cierra sin guardar', !(await p.isVisible('dialog.lvb-dlg[open]')) && !(await U.findOne({ usuario: 'beto' })).experiencia);
    await ctx.close();
    ({ p, ctx } = await abrirComo('caro', { ancho: 1280, alto: 800 }));
    await abrirSelector(p);
    await p.check('input[value="personal"]'); await p.click('.lvb-pri');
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
    const chips = await p.$$eval('.lvp-chip', cs => cs.map(c => c.textContent));
    C.prueba('servicios: Shield Cloud «No disponible», equipos disponibles y facturación «Sin cobros»', chips.filter(c => c === 'No disponible').length === 1 && chips.includes('Disponible') && chips.includes('Sin cobros'), chips.join());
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
    await p.waitForSelector('text=Activos · 0');
    C.prueba('archivar proyecto: sale del listado de activos', (await db.collection('business_proyectos').findOne({})).estado === 'archivado' && !(await p.$('.lvp-proyecto h3')));
    const [pedidoArch] = await Promise.all([p.waitForRequest(r => /\/proyectos\?estado=archivado&orden=reciente&pagina=1&limite=20$/.test(r.url())), p.selectOption('select[aria-label="Estado"]', 'archivado')]);
    await p.waitForSelector('.lvp-proyecto >> text=Restaurar');
    C.prueba('filtro de archivados: lo pide paginado al servidor y lo muestra con «Restaurar»', !!pedidoArch && /Lanzamiento Nave/.test(await p.textContent('#lvp-lista-proyectos')));
    await p.fill('input[aria-label="Buscar proyectos"]', 'zzz');
    await p.click('.lvp-filtros button[type="submit"]');
    await p.waitForSelector('text=Ningún proyecto coincide con la búsqueda.');
    await p.fill('input[aria-label="Buscar proyectos"]', 'nave');
    await p.click('.lvp-filtros button[type="submit"]');
    await p.waitForSelector('#lvp-lista-proyectos >> text=Lanzamiento Nave');
    C.prueba('búsqueda de proyectos en el servidor', true);
    await foto(p, 'panel-proyectos-escritorio-oscuro');

    await p.click('.lvp-tabs button[data-sec="analitica"]');
    await p.waitForSelector('.lvp-tabla');
    C.prueba('analítica: tabla por publicación con datos reales', /Nave Lunar/.test(await p.textContent('.lvp-tabla')) && !/Editor Pixel/.test(await p.textContent('.lvp-tabla')));
    const [pedido] = await Promise.all([p.waitForRequest(r => /\/business\/ws\/ws_[0-9a-f]{24}\/analitica\?dias=7$/.test(r.url())), p.click('.lvp-seg >> text=7 días')]);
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
    C.prueba('la otra pestaña refleja el cambio sin recargar', (await p2.textContent('#lvp-ws-nombre')).startsWith('Ana Games Studio'));
    await db.collection('business_workspaces').updateOne({ duenoId: ana._id }, { $set: { nombre: 'Desde el móvil' }, $inc: { rev: 1 } });
    await p.fill('form.lvp-form input[name="nombre"]', 'Pestaña vieja');
    await p.click('form.lvp-form button[type="submit"]');
    await p.waitForSelector('.lvp-aviso.lvp-error:not([hidden])');
    C.prueba('conflicto: no pisa el cambio de otro dispositivo y muestra lo vigente', (await db.collection('business_workspaces').findOne({ duenoId: ana._id })).nombre === 'Desde el móvil' && await p.inputValue('form.lvp-form input[name="nombre"]') === 'Desde el móvil');
    await p2.close();

    // Equipo: invitar a una cuenta existente con un rol; la invitación ocupa plaza en el consumo del plan
    await p.click('.lvp-tabs button[data-sec="equipo"]');
    await p.waitForSelector('form.lvp-fila input[name="usuario"]');
    await p.fill('form.lvp-fila input[name="usuario"]', '@beto');
    await p.selectOption('form.lvp-fila select[name="rol"]', 'analista');
    await p.click('form.lvp-fila button[type="submit"]');
    await p.waitForSelector('li[data-miembro="beto"]:has-text("Invitación pendiente")', { timeout: 8000 });
    C.prueba('invitar: aparece como invitación pendiente con su rol', /Analista/.test(await p.textContent('li[data-miembro="beto"]')));
    C.prueba('matriz de roles y permisos real (6 roles)', (await p.$$eval('.lvp-matriz thead th', ts => ts.length)) === 7);
    C.prueba('beto recibe la notificación en Lurveta', !!(await db.collection('notificaciones').findOne({ destinatario: 'beto', itemTitle: 'Business' })));
    await foto(p, 'panel-equipo-escritorio-oscuro');
    await p.click('.lvp-tabs button[data-sec="plan"]');
    await p.waitForSelector('.lvp-uso');
    await foto(p, 'panel-plan-escritorio-oscuro');
    const plan = await p.textContent('main');
    C.prueba('plan y consumo reales: plan base, 1 de 10 miembros e invitaciones', /Business base/.test(plan) && /Miembros e invitaciones\s*1 de 10/.test(plan), plan.slice(0, 300));
    C.prueba('facturación sin cobros y sin precios inventados', /No se ha cobrado nada/.test(plan) && !/US\$\s*\d/.test(plan));
    await p.click('.lvp-tabs button[data-sec="actividad"]');
    await p.waitForSelector('#lvp-actividad');
    C.prueba('actividad: registra la invitación', /invitó a «beto»/.test(await p.textContent('#lvp-actividad')));

    await p.click('.lvp-tabs button[data-sec="seguridad"]');
    const seg = await p.textContent('main');
    C.prueba('seguridad: Shield Cloud declarado no disponible, sin puntuaciones', /No disponible/.test(seg) && /Todavía no protege/.test(seg) && !/\d+\s*%|\d+\s*\/\s*100/.test(seg));
    await ctx.close();

    ({ p, ctx } = await abrirComo('ana', { modo: 'claro', pagina: '/public/business.html', mismaSesion: true }));
    await p.waitForSelector('.lvp-kpis', { timeout: 15000 });
    C.prueba('móvil: sin desbordamiento horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    C.prueba('móvil: pestañas y botones de 44 px', await p.$$eval('.lvp-tabs button, .lvp-cambiar', bs => bs.every(x => x.getBoundingClientRect().height >= 44)));
    await foto(p, 'panel-resumen-movil-claro');
    // Transferencia en recuperación (respuesta del servidor con finalizando: true, simulada en el navegador): aviso con
    // «Reintentar», solo lectura y nada de carga infinita; al reintentar con la respuesta real el aviso desaparece
    await p.route(/\/business\/ws\/ws_[0-9a-f]{24}$/, async r => { const res = await r.fetch(); const d = await res.json(); await r.fulfill({ response: res, json: { ...d, finalizando: true, soloLectura: true } }); });
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.lvp-aviso[role=status]', { timeout: 15000 });
    C.prueba('transferencia en recuperación: aviso claro con «Reintentar» y sin spinner', /terminando la transferencia/.test(await p.textContent('.lvp-aviso[role=status]')) && !!(await p.$('.lvp-aviso[role=status] button')) && !(await p.$('.lvp-cargando')));
    await p.unroute(/\/business\/ws\/ws_[0-9a-f]{24}$/);
    await p.click('.lvp-aviso[role=status] button');
    await p.waitForSelector('.lvp-kpis', { timeout: 15000 });
    C.prueba('al reintentar con el espacio listo, el aviso desaparece', !(await p.$('.lvp-aviso[role=status]')));
    await p.click('#lvp-cambiar');
    await p.waitForURL(/biblioteca\.html/);
    C.prueba('«Cambiar a Personal» guarda Personal y vuelve a la biblioteca', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal');
    const sal = await U.findOne({ usuario: 'ana' });
    C.prueba('el panel no tocó el saldo', sal.saldo === 3);
    await ctx.close();

    C.seccion('Miembro invitado (móvil, oscuro)');
    ({ p, ctx } = await abrirComo('beto'));
    await p.waitForSelector('#lvb-menu-panel', { state: 'attached', timeout: 15000 });
    C.prueba('una invitación no muestra el panel en Personal', await p.$eval('#lvb-menu-panel', e => e.style.display === 'none'));
    await abrirSelector(p); await p.check('input[value="business"]'); await p.click('.lvb-pri'); await p.waitForSelector('html[data-experiencia="business"]', {state:'attached'});
    await ctx.close();
    ({ p, ctx } = await abrirComo('beto', { pagina: '/public/business.html', mismaSesion: true }));
    await p.waitForSelector('li[data-invitacion]', { timeout: 15000 });
    C.prueba('el panel muestra la invitación con el espacio y el rol', /Ana Games Studio|Desde el móvil/.test(await p.textContent('li[data-invitacion]')) && /Analista/.test(await p.textContent('li[data-invitacion]')));
    await foto(p, 'panel-invitacion-movil-oscuro');
    await p.click('li[data-invitacion] >> text=Aceptar');
    await p.waitForSelector('.lvp-tabs button[data-sec="resumen"]', { timeout: 15000 });
    const secciones = await p.$$eval('.lvp-tabs button', bs => bs.map(x => x.dataset.sec).join());
    C.prueba('analista: pestañas según sus permisos (sin Plan ni Actividad)', secciones === 'resumen,proyectos,analitica,equipo,espacio,seguridad', secciones);
    C.prueba('el panel indica el espacio y el rol', /· Analista$/.test(await p.textContent('#lvp-ws-nombre')));
    await p.click('.lvp-tabs button[data-sec="analitica"]');
    await p.waitForSelector('.lvp-tabla');
    C.prueba('analista: ve la analítica del espacio sin ingresos', /Nave Lunar/.test(await p.textContent('.lvp-tabla')) && !(await p.$('.lvp-kpi:has-text("Ingresos")')) && !/Ingresos/.test(await p.textContent('.lvp-tabla thead')));
    await p.click('.lvp-tabs button[data-sec="equipo"]');
    await p.waitForSelector('#lvp-miembros');
    C.prueba('analista: ve el equipo sin controles de gestión', !(await p.$('form.lvp-fila')) && !(await p.$('#lvp-miembros select')));
    C.prueba('móvil: sin desbordamiento horizontal en Equipo', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await foto(p, 'panel-equipo-movil-oscuro');
    const betoU = await U.findOne({ usuario: 'beto' });
    C.prueba('ser miembro no cambia la experiencia ni el saldo de beto', betoU.experiencia?.modo === 'business' && betoU.saldo === 3);
    await ctx.close();

    C.seccion('Bandera apagada');
    S.cerrar();
    const Off = await servidor(uri, { BUSINESS_EXPERIENCE_ENABLED: '' });
    ({ p, ctx } = await abrirComo('dani', { url: Off.url }));
    await espera(3500);
    C.prueba('con bandera apagada sigue visible la opción, sin herramientas profesionales', !!(await p.$('#lvb-menu')) && !(await p.isVisible('#pf-btn-publicar')));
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
