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
  for (const u of ['ana', 'beto', 'caro', 'dani', 'eva', 'fran']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 3, fecha: new Date(), createdAt: new Date() });
  const S = await servidor(uri);
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  const sesiones = new Map();
  const abrirComo = async (usuario, { ancho = 390, alto = 844, modo = 'oscuro', url = S.url, pagina = '/public/biblioteca.html', mismaSesion = false, rutas } = {}) => {
    const token = (mismaSesion && sesiones.get(usuario)) || (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: 'clave-de-prueba' }) })).json()).token;
    sesiones.set(usuario, token);
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: CAPT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, u, md]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); localStorage.setItem('ug_modo', md); }, [token, usuario, modo]);
    if (rutas) await rutas(ctx);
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
  // Navegación del panel: destinos en .lvp-tabs; Equipo/Analítica cuelgan de Proyectos, Historial de Ajustes y Shield Cloud de Servicios
  const PADRE = { analitica: 'proyectos', equipo: 'proyectos', actividad: 'espacio', seguridad: 'servicios' };
  const irA = async (p, sec) => { if (PADRE[sec]) { await p.click(`.lvp-tabs button[data-sec="${PADRE[sec]}"]`); await p.click(`.lvp-cuerpo [data-sec="${sec}"]`); } else await p.click(`.lvp-tabs button[data-sec="${sec}"]`); };
  // Inicio carga por secciones: «listo» es cuando ya no queda ninguna fuente pendiente (aria-busy="false")
  const LISTO = '#lvp-main[aria-busy="false"] .lvp-kpis';
  const foto = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n + '.png') }); };
  // Herramientas profesionales con caja visible (no basta el atributo: una regla con más especificidad lo anulaba)
  const profVisibles = p => p.$$eval('[data-lv-prof]', es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => e.id || (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)));
  /** Abre un menú del perfil y mide su caja respecto a la pantalla visible y a la barra inferior. */
  const medirMenu = async (p, boton, menu) => {
    await p.locator(boton).click();
    await p.waitForSelector(`${menu}:not([hidden])`);
    await p.$eval(menu, m => Promise.all(m.getAnimations().map(a => a.finished)));
    await espera(400);   // el desplazamiento suave hasta el botón termina y el menú se recoloca
    return p.$eval(menu, (m, boton) => {
      const r = m.getBoundingClientRect(), nav = document.getElementById('bottom-nav')?.getBoundingClientRect();
      const suelo = nav && nav.height && nav.bottom >= innerHeight - 2 && nav.top > innerHeight / 2 ? nav.top : innerHeight;   // barra inferior (móvil)
      const items = [...m.children].filter(x => x.getBoundingClientRect().height > 0);
      return { x: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, suelo, scroll: m.scrollHeight > m.clientHeight + 1 && getComputedStyle(m).overflowY === 'auto',
        horizontal: document.documentElement.scrollWidth > innerWidth, cortados: items.filter(x => x.scrollWidth > x.clientWidth + 1).length,
        orden: items.map(x => ((x.querySelector('b') || x).textContent || '').trim()), expandido: document.querySelector(boton).getAttribute('aria-expanded') };
    }, boton);
  };
  const dentro = g => g.x >= 11.5 && g.right <= g.vw - 11.5 && g.top >= 0 && (g.bottom <= g.suelo + 0.5 || g.scroll) && !g.horizontal && !g.cortados && g.expandido === 'true';
  const PANTALLAS = [[320, 568], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [844, 390]];
  /** Recorre las pantallas abriendo el menú; Escape lo cierra y devuelve el foco al botón. */
  const menuEnPantallas = async (p, boton, menu) => {
    const malas = [];
    for (const [w, h] of PANTALLAS) {
      await p.setViewportSize({ width: w, height: h });
      const g = await medirMenu(p, boton, menu);
      if (!dentro(g)) malas.push(`${w}x${h} ${JSON.stringify(g)}`);
      await p.keyboard.press('Escape');
      const cerrado = await p.$eval(menu, m => m.hidden) && await p.$eval(boton, (b) => document.activeElement === b && b.getAttribute('aria-expanded') === 'false');
      if (!cerrado) malas.push(`${w}x${h}: Escape no cerró o no devolvió el foco`);
    }
    return malas;
  };
  // Cada sección corre aunque falle una anterior: un error o un tiempo agotado no oculta los fallos que vienen detrás
  let p, ctx;
  const quieto = () => p.$eval('dialog.lvb-dlg', d => Promise.all(d.getAnimations().map(a => a.finished)));   // fin de la animación de entrada
  const tramo = async (nombre, fn) => {
    C.seccion(nombre);
    try { await fn(); } catch (e) { C.prueba(`ejecución de «${nombre}»`, false, e.stack); try { await ctx?.close(); } catch (_) {} }
  };
  try {
    await tramo('Onboarding (móvil, oscuro)', async () => {
      ({ p, ctx } = await abrirComo('ana'));
      await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 15000 });
      await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
      C.prueba('sesión personal sin publicación ni ganancias (Economía › Creador)', !(await p.isVisible('#pf-btn-publicar')) && !(await p.$eval('#eco-subnav [data-sec="creador"]', e => getComputedStyle(e).display !== 'none')) && !(await p.isVisible('dialog.lvb-dlg[open]')));
      let prof = await profVisibles(p);
      C.prueba('Personal: ninguna herramienta profesional ocupa espacio en pantalla', !prof.length, prof.join(' | '));
      await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
      await p.waitForSelector('dialog.lvb-dlg[open]');
      C.prueba('el menú permite cambiar cuenta', await p.isVisible('#lvb-titulo'));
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
      C.prueba('Ajustes del perfil tiene «Cambiar cuenta» con la cuenta actual y el destino', /Cuenta profesional/.test(await p.textContent('#lvb-menu-modo')));
      C.prueba('en Business aparece «Panel Business» en Ajustes', await p.$eval('#lvb-menu-panel', e => e.style.display !== 'none'));
      C.prueba('profesional: publicación visible y ganancias en Economía › Creador, no en el perfil', await p.isVisible('#pf-btn-publicar') && await p.$eval('#eco-subnav [data-sec="creador"]', e => getComputedStyle(e).display !== 'none') && !(await p.isVisible('.pf-acceso:has-text("Ganancias")')));
      const nueva = await fetch(S.url + '/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({usuario:'ana',password:'clave-de-prueba'})});
      C.prueba('nuevo inicio de sesión restablece Personal y conserva espacio', nueva.ok && (await U.findOne({usuario:'ana'})).experiencia.modo === 'personal' && (await cli.db('upgames').collection('business_workspaces').findOne({duenoId:yo._id})).nombre === 'Estudio Ana');
      await p.evaluate(() => window.LurvetaBusiness.releer());
      C.prueba('al releer Personal se ocultan todas las herramientas profesionales', !(await p.isVisible('#pf-btn-publicar')) && !(await p.$eval('#eco-subnav [data-sec="creador"]', e => getComputedStyle(e).display !== 'none')));
      prof = await profVisibles(p);
      C.prueba('al releer Personal ninguna herramienta profesional queda en pantalla', !prof.length, prof.join(' | '));
      await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
      await p.check('input[value="personal"]');
      C.prueba('volver a Personal avisa que el espacio se conserva', /se conserva/.test(await p.textContent('#lvb-nota')));
      await p.click('.lvb-pri');
      await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
      C.prueba('Personal guardado y el espacio sigue', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal' && await cli.db('upgames').collection('business_workspaces').countDocuments() === 1);
      await ctx.close();
    });
    await tramo('Escritorio y modo claro; teclado', async () => {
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
      C.prueba('elegir Personal y Guardar lo guarda en el servidor (vale en todos los dispositivos)', (await U.findOne({ usuario: 'caro' })).experiencia?.modo === 'personal');
      await ctx.close();
    });
    await tramo('Menú de Ajustes dentro de la pantalla; estados del selector (móvil claro)', async () => {
      // Respuestas de /business/me que llegan tarde: el diálogo espera («Cargando…») y no pisa la elección hecha
      ({ p, ctx } = await abrirComo('eva', { modo: 'claro', rutas: c => c.route(/\/business\/me$/, async r => { await espera(2500); await r.continue(); }) }));
      await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 15000 });
      await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
      await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
      await p.waitForSelector('dialog.lvb-dlg[open]');
      C.prueba('sin conocer la cuenta, Guardar espera («Cargando…») y no se puede pulsar', !(await p.isEnabled('.lvb-pri')) && /Cargando/.test(await p.textContent('.lvb-pri')));
      await p.check('input[value="business"]');
      await p.waitForSelector('.lvb-pri:not([disabled])', { timeout: 10000 });
      C.prueba('una respuesta tardía no cambia la opción elegida', await p.isChecked('input[value="business"]'));
      await p.click('.lvb-cerrar');
      C.prueba('Cancelar cierra sin guardar', !(await p.isVisible('dialog.lvb-dlg[open]')) && !(await U.findOne({ usuario: 'eva' })).experiencia);
      await ctx.close();

      ({ p, ctx } = await abrirComo('eva', { modo: 'claro' }));
      await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 15000 });
      await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
      await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached' });
      let malas = await menuEnPantallas(p, '#pf-btn-ajustes', '#pf-menu-aj');
      C.prueba(`Personal: el menú de Ajustes cabe completo en ${PANTALLAS.length} pantallas (320–1440, horizontal) y Escape devuelve el foco`, !malas.length, malas.join(' || '));
      await p.setViewportSize({ width: 390, height: 844 });
      let g = await medirMenu(p, '#pf-btn-ajustes', '#pf-menu-aj');
      await foto(p, 'menu-ajustes-personal-390-claro');
      C.prueba('orden: Editar perfil · Cambiar cuenta · claro/oscuro · Cerrar sesión (sin Panel en Personal)', g.orden.length === 4 && g.orden[0] === 'Editar perfil' && g.orden[1] === 'Cambiar cuenta' && /modo/.test(g.orden[2]) && g.orden[3] === 'Cerrar sesión', g.orden.join(' · '));

      // Escritura con resultado incierto (red cortada): se consulta al servidor, no se reenvía y no se finge éxito
      await p.locator('#lvb-menu').click();
      await p.waitForSelector('dialog.lvb-dlg[open]');
      await p.check('input[value="business"]');
      C.prueba('Business con nombre y actividad vacíos: Guardar habilitado', await p.isEnabled('.lvb-pri') && await p.inputValue('input[name="nombre"]') === '');
      let patches = 0;
      await p.route(/\/business\/me\/experience$/, r => { patches++; return r.abort('failed'); });
      await p.click('.lvb-pri');
      await p.waitForSelector('.lvb-error:not([hidden])', { timeout: 15000 });
      C.prueba('red cortada al guardar: un solo envío, sin éxito falso y la cuenta sigue Personal', patches === 1 && await p.isVisible('dialog.lvb-dlg[open]') && /sigue como estaba|confirmar/.test(await p.textContent('.lvb-error')) && !(await U.findOne({ usuario: 'eva' })).experiencia && await p.$eval('html', h => h.dataset.experiencia) === 'personal', `${patches} · ${await p.textContent('.lvb-error')}`);
      await p.unroute(/\/business\/me\/experience$/);
      await p.click('.lvb-pri');
      await p.waitForSelector('html[data-experiencia="business"]', { state: 'attached', timeout: 15000 });
      const evaU = await U.findOne({ usuario: 'eva' }), evaWs = await cli.db('upgames').collection('business_workspaces').findOne({ duenoId: evaU._id });
      C.prueba('Business se activa sin nombre ni actividad (el servidor pone el nombre) y sin tocar el saldo', evaU.experiencia?.modo === 'business' && !!evaWs?.nombre && evaU.saldo === 3, JSON.stringify(evaWs));
      malas = [...await menuEnPantallas(p, '#pf-btn-ajustes', '#pf-menu-aj'), ...await menuEnPantallas(p, '#pf-btn-publicar', '#pf-menu-pub')];
      C.prueba('Profesional: los menús de Publicar y Ajustes caben completos en todas las pantallas', !malas.length, malas.join(' || '));
      await p.setViewportSize({ width: 390, height: 844 });
      g = await medirMenu(p, '#pf-btn-ajustes', '#pf-menu-aj');
      await foto(p, 'menu-ajustes-profesional-390-claro');
      // PR #81 · hallazgo 6: el acceso directo al panel se conserva en todos los anchos (antes se ocultaba bajo 360 px)
      const filaAcc = async w => { await p.setViewportSize({ width: w, height: 800 }); await espera(150); return p.$eval('.pf2-actions', (f, w) => {
        const cajas = [...f.querySelectorAll('.pf2-btn')].map(b => b.getBoundingClientRect()).filter(r => r.width > 0), d = document.getElementById('lvb-panel-directo').getBoundingClientRect(), fr = f.getBoundingClientRect();
        return { w, n: cajas.length, directo: Math.round(d.width) + 'x' + Math.round(d.height), tactil: cajas.every(r => r.width >= 44 && r.height >= 44), cabe: f.scrollWidth <= f.clientWidth + 1 && cajas.every(r => r.left >= fr.left - 0.5 && r.right <= fr.right + 0.5 && r.right <= innerWidth),
          sinSolape: cajas.every((r, i) => !i || r.left >= cajas[i - 1].right - 0.5), sinScroll: document.documentElement.scrollWidth <= innerWidth, publicar: Math.round(cajas[0].width) };
      }, w); };
      const filas = []; for (const w of [320, 360, 390, 430, 768, 1280]) filas.push(await filaAcc(w));
      C.prueba('acceso directo al panel visible y táctil (≥44 px) a 320, 360, 390, 430, 768 y 1280 px', filas.every(f => f.n === 4 && f.tactil && parseInt(f.directo) >= 44), JSON.stringify(filas));
      C.prueba('la fila de acciones no desborda, no se recorta ni se solapa, y la página no tiene desplazamiento horizontal', filas.every(f => f.cabe && f.sinSolape && f.sinScroll && f.publicar >= 96), JSON.stringify(filas));
      await p.setViewportSize({ width: 320, height: 568 }); await foto(p, 'perfil-profesional-320-claro');
      await p.setViewportSize({ width: 320, height: 800 });
      const [nav] = await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded' }), p.click('#lvb-panel-directo')]);
      C.prueba('a 320 px el acceso directo abre el panel Business de un toque', /\/business\.html/.test(p.url()), p.url());
      await p.goBack({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#pf-btn-ajustes', { state: 'visible', timeout: 15000 });
      await p.setViewportSize({ width: 390, height: 844 });
      g = await medirMenu(p, '#pf-btn-ajustes', '#pf-menu-aj');
      C.prueba('orden profesional: Editar perfil · Cambiar cuenta · Panel profesional · claro/oscuro · Cerrar sesión', g.orden.join('|').replace(/Cambiar al modo \w+/, 'modo') === 'Editar perfil|Cambiar cuenta|Panel profesional|modo|Cerrar sesión', g.orden.join(' · '));
      // Cerrar sesión en otra pestaña: esta deja de mostrar la cuenta profesional y el panel (no reutiliza la identidad anterior)
      const otra = await ctx.newPage(); await otra.goto(S.url + '/public/biblioteca.html', { waitUntil: 'domcontentloaded' });
      await otra.evaluate(() => { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); });
      await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached', timeout: 5000 }).catch(() => {});
      const profOtra = await profVisibles(p);
      C.prueba('cerrar sesión en otra pestaña: esta vuelve a Personal sin herramientas ni panel', await p.$eval('html', h => h.dataset.experiencia) === 'personal' && await p.$eval('#lvb-menu-panel', e => e.style.display === 'none') && !profOtra.length, profOtra.join(' | '));
      await ctx.close();
    });
    await tramo('Login: un solo indicador de foco en los campos', async () => {
      for (const modo of ['oscuro', 'claro']) {
        ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        await ctx.addInitScript(md => { localStorage.setItem('ug_modo', md); localStorage.setItem('metadata_tutorial_done', '1'); }, modo);
        p = await ctx.newPage();
        await p.goto(S.url + '/login.html', { waitUntil: 'domcontentloaded' });
        await p.waitForSelector('#user');
        const foco = () => p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a), c = a.closest('.lg-campo'); return { id: a.id, contorno: s.outlineStyle, anillo: c ? getComputedStyle(c).boxShadow : '' }; });
        await p.keyboard.press('Tab');
        for (let i = 0; i < 8 && (await foco()).id !== 'user'; i++) await p.keyboard.press('Tab');
        const u = await foco();
        C.prueba(`${modo}: usuario enfocado con teclado → sin contorno interno, anillo en el contenedor redondeado`, u.id === 'user' && u.contorno === 'none' && u.anillo !== 'none', JSON.stringify(u));
        await p.focus('#pass'); const c = await foco();
        C.prueba(`${modo}: contraseña igual`, c.contorno === 'none' && c.anillo !== 'none', JSON.stringify(c));
        await p.focus('#forgot-link'); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
        const e = await foco();
        C.prueba(`${modo}: enlaces y botones conservan su contorno de foco (accesibilidad)`, e.id !== 'user' && e.id !== 'pass' && e.contorno === 'solid', JSON.stringify(e));
        await foto(p, 'login-foco-' + modo);
        await ctx.close();
      }
    });
    await tramo('Panel Business (escritorio oscuro y móvil claro)', async () => {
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
      await p.waitForSelector(LISTO, { timeout: 15000 });
      const kpis = await p.$$eval('.lvp-kpi', ks => Object.fromEntries(ks.map(k => [k.querySelector('span').textContent, k.querySelector('b').textContent])));
      C.prueba('resumen con cifras reales: 2 publicaciones, 15 descargas, 40 vistas', kpis['Publicaciones'] === '2' && kpis['Descargas verificadas'] === '15' && kpis['Vistas (30 días)'] === '40', JSON.stringify(kpis));
      C.prueba('ingresos reales del periodo (US$ 0,50)', /0,50/.test(kpis['Ingresos (30 días)']), kpis['Ingresos (30 días)']);
      C.prueba('alerta del enlace caído', /Editor Pixel.*caído/.test(await p.textContent('main')));
      const chips = await p.$$eval('.lvp-chip', cs => cs.map(c => c.textContent));
      C.prueba('servicios: Shield Cloud «Próximamente», equipos disponibles y facturación «Sin cobros»', chips.includes('Próximamente') && !chips.includes('No disponible') && chips.includes('Disponible') && chips.includes('Sin cobros'), chips.join());
      await foto(p, 'panel-resumen-escritorio-oscuro');

      // Rediseño D1: cinco destinos a un clic, Shield Cloud visible desde Inicio, Atrás del navegador y lateral en escritorio
      C.prueba('navegación principal: Inicio · Servicios · Proyectos · Planes · Ajustes', (await p.$$eval('.lvp-tabs button', bs => bs.map(x => x.textContent).join('|'))) === 'Inicio|Servicios|Proyectos|Planes|Ajustes');
      C.prueba('escritorio: los destinos van en la barra lateral, a la izquierda del contenido', await p.evaluate(() => document.getElementById('lvp-tabs').getBoundingClientRect().right <= document.getElementById('lvp-main').getBoundingClientRect().left));
      C.prueba('Inicio presenta Shield Cloud como «Próximamente» y da acceso a planes y proyectos', /Shield Cloud\s*Próximamente/.test(await p.textContent('.lvp-shield')) && !!(await p.$('main [data-sec="plan"]')) && !!(await p.$('main [data-sec="proyectos"]')));
      // ── PR #81 · hallazgo 1: Inicio y Planes dicen lo mismo sobre los cobros (aquí, desactivados en el servidor) ──
      const cobroInicio = await p.$$eval('#lvp-main .lvp-lista li', ls => (ls.find(l => /Cobro de planes/.test(l.textContent)) || {}).textContent || '');
      await p.click('.lvp-tabs button[data-sec="plan"]'); await p.waitForSelector('#lvp-main[aria-busy="false"] #lvp-historial');
      const planTxt = await p.textContent('main');
      C.prueba('cobros desactivados: Inicio («Sin cobros») y Planes (sin botón de pago) coinciden', /Sin cobros/.test(cobroInicio) && /Los cobros Business están desactivados/.test(planTxt) && !(await p.$('main button:has-text("Pagar con tarjeta")')), cobroInicio);
      // ── hallazgo 3: lo que no tiene efecto no figura como beneficio; va aparte como «Próximamente» ──
      const incl = await p.$$eval('#lvp-main .lvp-card', cs => (cs.find(c => /Incluido ahora/.test(c.textContent)) || {}).textContent || '');
      C.prueba('Planes: «Analítica avanzada» y «Herramientas profesionales» no figuran como incluidas ni como no incluidas; van como «Próximamente»',
        !/(Analítica avanzada|Herramientas profesionales|Shield Cloud[^P]*)\s*(Incluida|No incluida)/.test(incl) && (await p.$$eval('#lvp-proximas li', ls => ls.map(l => l.textContent).join('|'))) === 'Analítica avanzada Próximamente|Herramientas profesionales Próximamente|Shield Cloud Próximamente', incl);
      // ── hallazgo 2: el historial de pagos que falla no es «Sin movimientos»; tiene Reintentar y el plan sigue visible ──
      const fallar = (re, veces = { n: 0 }) => p.route(re, r => { veces.n++; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"error":"Fallo simulado"}' }); }).then(() => veces);
      await fallar(/\/facturacion(\?|$)/);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-falla="facturacion"]', { timeout: 15000 });
      C.prueba('Planes con el historial caído: error con «Reintentar», sin «Sin movimientos», y el plan sigue en pantalla', !/Sin movimientos/.test(await p.textContent('main')) && /Business base/.test(await p.textContent('main')) && !!(await p.$('[data-falla="facturacion"] button')));
      await p.unroute(/\/facturacion(\?|$)/); await p.click('[data-falla="facturacion"] button');
      await p.waitForSelector('#lvp-historial >> text=Sin movimientos');
      C.prueba('Reintentar recupera el historial sin recargar la página', !(await p.$('[data-falla]')));

      // ── hallazgo 4: «Saltar al contenido» mueve el foco y no cambia de vista ni de #hash ──
      await p.click('.lvp-tabs button[data-sec="servicios"]'); await p.waitForSelector('.lvp-servicio');
      await p.focus('.lvp-volver'); await p.keyboard.press('Shift+Tab');   // con teclado, como lo usa quien lo necesita
      const saltarVisible = await p.$eval('.lvp-saltar', a => { const r = a.getBoundingClientRect(), o = getComputedStyle(a), arriba = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return document.activeElement === a && r.left >= 0 && r.width > 40 && o.outlineStyle !== 'none' && (arriba === a || a.contains(arriba)) || JSON.stringify([document.activeElement.className, r.left, r.width, o.outlineStyle, arriba && arriba.className]); });
      await p.keyboard.press('Enter'); await espera(300);
      C.prueba('enlace de salto: visible con foco, lleva el foco al contenido y la vista sigue siendo Servicios (#servicios)', saltarVisible === true && /#servicios$/.test(p.url()) && !!(await p.$('.lvp-servicio')) && await p.evaluate(() => document.activeElement === document.getElementById('lvp-main')) && (await p.title()).startsWith('Servicios'), JSON.stringify([saltarVisible, p.url(), await p.title(), await p.evaluate(() => document.activeElement.id || document.activeElement.tagName)]));
      await p.evaluate(() => { location.hash = 'lvp-main'; }); await espera(300);
      C.prueba('un #hash que no es una vista (p. ej. #lvp-main) no navega: sigue Servicios y la URL vuelve a #servicios', /#servicios$/.test(p.url()) && !!(await p.$('.lvp-servicio')) && !(await p.$('.lvp-hola')), p.url());
      await p.keyboard.press('Tab');
      C.prueba('tras saltar, Tab entra en el contenido con indicador de foco visible', await p.evaluate(() => { const a = document.activeElement, o = getComputedStyle(a); return document.getElementById('lvp-main').contains(a) && a !== document.getElementById('lvp-main') && (o.outlineStyle !== 'none' || o.boxShadow !== 'none'); }));
      await p.evaluate(() => { location.hash = 'analitica'; }); await p.waitForSelector('.lvp-seg');
      await p.goBack(); await p.waitForSelector('.lvp-servicio');
      C.prueba('los enlaces directos (#analitica) y el botón Atrás siguen funcionando', /#servicios$/.test(p.url()));
      // Servicios con el plan caído: no afirma nada de tu plan y ofrece reintentar
      await fallar(/\/business\/ws\/[^/]+\/plan$/);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-falla="plan"]', { timeout: 15000 });   // recarga: sin plan en caché
      const servCaido = await p.textContent('main');
      C.prueba('Servicios con el plan caído: aviso con «Reintentar» y ninguna afirmación sobre tu plan', /Según el plan/.test(servCaido) && !/No incluida en tu plan|Incluido en tu plan/.test(servCaido) && (await p.$$('.lvp-servicio')).length === 5);
      await p.unroute(/\/business\/ws\/[^/]+\/plan$/); await p.click('[data-falla="plan"] button');
      await p.waitForSelector('main >> text=Incluido en tu plan: hasta');
      C.prueba('Reintentar en Servicios trae los límites reales del plan', !(await p.$('[data-falla]')));

      // ── hallazgos 2 y 5: Inicio por secciones ──
      // (a) una fuente caída no vacía ni bloquea a las demás: sin «Aún no hay proyectos» ni pasos inventados
      await fallar(/\/proyectos\?estado=activo&orden=reciente&limite=4$/);
      await p.click('.lvp-tabs button[data-sec="resumen"]'); await p.waitForSelector('[data-falla="pry"]', { timeout: 15000 });
      let ini = await p.textContent('main');
      C.prueba('Inicio con los proyectos caídos: error con «Reintentar» en su tarjeta, sin «Aún no hay proyectos», y el resto con datos reales', !/Aún no hay proyectos/.test(ini) && /Publicaciones2/.test(ini) && /Business base/.test(ini) && /Sin cobros/.test(ini) && (await p.$$('[data-falla]')).length === 1, ini.slice(0, 300));
      await p.unroute(/\/proyectos\?estado=activo&orden=reciente&limite=4$/); await p.click('[data-falla="pry"] button');
      await p.waitForSelector('main >> text=Aún no hay proyectos');
      C.prueba('Reintentar solo esa sección: ahora sí «Aún no hay proyectos» (vacío confirmado por el servidor)', !(await p.$('[data-falla]')) && await p.$eval('#lvp-main', m => m.getAttribute('aria-busy')) === 'false');
      // (b) el resumen caído no pinta ceros ni recomienda «Crea tu primer proyecto»
      await fallar(/\/business\/ws\/[^/]+\/resumen$/);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-falla="res"]', { timeout: 15000 });
      ini = await p.textContent('main');
      C.prueba('Inicio con el resumen caído: sin cifras en cero ni pasos inventados; vistas, plan y proyectos sí cargan', !/Publicaciones\d|Crea tu primer proyecto|Publica tu primer contenido/.test(ini) && /Vistas \(30 días\)40/.test(ini) && /Business base/.test(ini) && /Hola, @ana/.test(ini), ini.slice(0, 300));
      await p.unroute(/\/business\/ws\/[^/]+\/resumen$/); await p.click('.lvp-kpis ~ [data-falla="res"] button, [data-falla="res"] button');
      await p.waitForSelector(LISTO);
      C.prueba('Reintentar el resumen: vuelven las cifras reales (2 publicaciones) y desaparecen los errores', /Publicaciones2/.test(await p.textContent('main')) && !(await p.$('[data-falla]')));
      // (c) una respuesta lenta (actividad, 4 s) no retiene al resto; cada endpoint se pide una sola vez
      const pedidas = []; p.on('request', r => { const m = r.url().match(/\/business\/ws\/[^/]+(\/[a-z]+)/); if (m && r.method() === 'GET') pedidas.push(m[1]); });
      await p.route(/\/actividad$/, async r => { await espera(4000); await r.continue(); });
      const t0 = Date.now(); pedidas.length = 0;
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.lvp-hola'); const tCab = Date.now() - t0;
      // Sin waitForFunction: cuando la condición no se cumple al primer intento, Playwright la sondea con eval y el CSP del sitio lo prohíbe
      for (const fin = Date.now() + 15000; !(await p.evaluate(() => /Publicaciones2/.test(document.getElementById('lvp-main').textContent) && /Business base/.test(document.getElementById('lvp-main').textContent))); await espera(25))
        if (Date.now() > fin) throw new Error('las cifras no cargaron en 15 s');
      const tDatos = Date.now() - t0;
      const medio = await p.evaluate(() => ({ busy: document.getElementById('lvp-main').getAttribute('aria-busy'), act: /Cargando la actividad/.test(document.getElementById('lvp-main').textContent) }));
      C.prueba(`actividad lenta (4 s): cabecera a los ${tCab} ms y cifras, plan y proyectos a los ${tDatos} ms, con «Cargando la actividad…» en su tarjeta`, tDatos < 3500 && medio.busy === 'true' && medio.act, JSON.stringify({ tCab, tDatos, medio }));
      await p.waitForSelector(LISTO, { timeout: 15000 });
      C.prueba('al llegar la actividad se rellena su tarjeta y el Inicio queda completo', !/Cargando la actividad/.test(await p.textContent('main')) && Date.now() - t0 >= 3900);
      const cuenta = pedidas.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});
      C.prueba('sin consultas duplicadas: resumen, analítica, plan, proyectos y actividad se piden una vez cada una', ['/resumen', '/analitica', '/plan', '/proyectos', '/actividad'].every(k => cuenta[k] === 1), JSON.stringify(cuenta));
      pedidas.length = 0;
      await p.click('.lvp-tabs button[data-sec="servicios"]'); await p.waitForSelector('main >> text=Incluido en tu plan: hasta');
      C.prueba('Servicios reutiliza el plan ya leído en Inicio (ninguna petición nueva de /plan)', !pedidas.includes('/plan'), pedidas.join());
      await p.unroute(/\/actividad$/);

      await p.waitForSelector('.lvp-servicio');
      const servs = await p.$$eval('.lvp-servicio', xs => xs.map(x => x.dataset.servicio).join());
      C.prueba('Servicios: catálogo con estado y Shield Cloud destacado', servs === 'proyectos,equipo,analitica,publicar,academy' && /Shield Cloud/.test(await p.textContent('.lvp-shield-grande')), servs);
      await p.click('.lvp-servicio[data-servicio="equipo"] [data-sec="servicio-equipo"]');
      await p.waitForSelector('.lvp-ficha-cab');
      const ficha = await p.textContent('main');
      C.prueba('ficha de servicio: qué es, problema, para quién, qué incluye, planes y cómo empezar', ['Qué es', 'Qué problema resuelve', 'Para quién es', 'Qué incluye', 'Beneficios', 'Planes', 'Cómo empezar'].every(t => ficha.includes(t)) && /hasta 10 miembros/.test(ficha));
      await p.goBack(); await p.waitForSelector('.lvp-servicio');
      C.prueba('Atrás del navegador vuelve a la vista anterior sin salir del panel', /business\.html#servicios$/.test(p.url()));
      await p.click('.lvp-shield-grande [data-sec="seguridad"]');
      await p.waitForSelector('.lvp-funcion');
      const sc = await p.textContent('main');
      C.prueba('Shield Cloud: nueve funciones marcadas «En desarrollo», Core y Cloud diferenciados, sin precios', (await p.$$eval('.lvp-funcion .lvp-chip', cs => cs.filter(c => c.textContent === 'En desarrollo').length)) === 9 && /Shield Core/.test(sc) && /Aún no hay precios/.test(sc) && !/US\$|\d+\s*%/.test(sc));
      await p.click('.lvp-tabs button[data-sec="resumen"]');
      await p.waitForSelector(LISTO);

      await irA(p, 'proyectos');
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

      await irA(p, 'analitica');
      await p.waitForSelector('.lvp-tabla');
      C.prueba('analítica: tabla por publicación con datos reales', /Nave Lunar/.test(await p.textContent('.lvp-tabla')) && !/Editor Pixel/.test(await p.textContent('.lvp-tabla')));
      const [pedido] = await Promise.all([p.waitForRequest(r => /\/business\/ws\/ws_[0-9a-f]{24}\/analitica\?dias=7$/.test(r.url())), p.click('.lvp-seg >> text=7 días')]);
      await p.waitForSelector('.lvp-seg button[aria-pressed="true"]:has-text("7 días")');
      C.prueba('cambiar de periodo pide los datos de 7 días al servidor', !!pedido && /Nave Lunar/.test(await p.textContent('.lvp-tabla')));

      // Dos pestañas: guardar en una actualiza la otra (BroadcastChannel); un cambio desde otro dispositivo no se pisa
      await irA(p, 'espacio');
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
      await irA(p, 'equipo');
      await p.waitForSelector('form.lvp-fila input[name="usuario"]');
      await p.fill('form.lvp-fila input[name="usuario"]', '@beto');
      await p.selectOption('form.lvp-fila select[name="rol"]', 'analista');
      await p.click('form.lvp-fila button[type="submit"]');
      await p.waitForSelector('li[data-miembro="beto"]:has-text("Invitación pendiente")', { timeout: 8000 });
      C.prueba('invitar: aparece como invitación pendiente con su rol', /Analista/.test(await p.textContent('li[data-miembro="beto"]')));
      C.prueba('matriz de roles y permisos real (6 roles)', (await p.$$eval('.lvp-matriz thead th', ts => ts.length)) === 7);
      C.prueba('beto recibe la notificación en Lurveta', !!(await db.collection('notificaciones').findOne({ destinatario: 'beto', itemTitle: 'Business' })));
      await foto(p, 'panel-equipo-escritorio-oscuro');
      await irA(p, 'plan');
      await p.waitForSelector('.lvp-uso');
      await foto(p, 'panel-plan-escritorio-oscuro');
      const plan = await p.textContent('main');
      C.prueba('plan y consumo reales: plan base, 1 de 10 miembros e invitaciones', /Business base/.test(plan) && /Miembros e invitaciones\s*1 de 10/.test(plan), plan.slice(0, 300));
      C.prueba('facturación sin cobros y sin precios inventados', /No se ha cobrado nada/.test(plan) && !/US\$\s*\d/.test(plan));
      await irA(p, 'actividad');
      await p.waitForSelector('#lvp-actividad');
      C.prueba('actividad: registra la invitación', /invitó a «beto»/.test(await p.textContent('#lvp-actividad')));

      await irA(p, 'seguridad');
      await p.waitForSelector('.lvp-shield-grande h1');
      const seg = await p.textContent('main');
      C.prueba('seguridad: Shield Cloud declarado no disponible, sin puntuaciones', /No disponible/.test(seg) && /Todavía no protege/.test(seg) && !/\d+\s*%|\d+\s*\/\s*100/.test(seg));
      await ctx.close();

      ({ p, ctx } = await abrirComo('ana', { modo: 'claro', pagina: '/public/business.html', mismaSesion: true }));
      await p.waitForSelector(LISTO, { timeout: 15000 });
      C.prueba('móvil: sin desbordamiento horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      C.prueba('móvil: la cabecera no superpone «Business» y «Cambiar a cuenta personal»', await p.$eval('.lvp-marca b', b => { const r = b.getBoundingClientRect(), c = document.getElementById('lvp-cambiar').getBoundingClientRect(); return r.right <= c.left + 0.5; }));
      C.prueba('móvil: los destinos son una barra fija inferior que no tapa el final del contenido', await p.evaluate(() => { const n = document.getElementById('lvp-tabs'), r = n.getBoundingClientRect();
        return getComputedStyle(n).position === 'fixed' && r.bottom <= innerHeight && r.top > innerHeight / 2 && parseFloat(getComputedStyle(document.querySelector('.lvp-cuerpo')).paddingBottom) >= r.height + 20; }));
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
      await p.waitForSelector(LISTO, { timeout: 15000 });
      C.prueba('al reintentar con el espacio listo, el aviso desaparece', !(await p.$('.lvp-aviso[role=status]')));
      await p.click('#lvp-cambiar');
      await p.waitForURL(/biblioteca\.html/);
      C.prueba('«Cambiar a Personal» guarda Personal y vuelve a la biblioteca', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal');
      const sal = await U.findOne({ usuario: 'ana' });
      C.prueba('el panel no tocó el saldo', sal.saldo === 3);
      await ctx.close();
    });
    await tramo('Miembro invitado (móvil, oscuro)', async () => {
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
      // beto ya es Business con su propio espacio (pestañas de propietario): se espera el espacio aceptado, no cualquier pestaña
      await p.waitForSelector('#lvp-ws-nombre:has-text("· Analista")', { timeout: 15000 }).catch(() => {});
      await p.waitForSelector('.lvp-tabs button[data-sec="resumen"]', { timeout: 15000 });
      const secciones = await p.$$eval('.lvp-tabs button', bs => bs.map(x => x.dataset.sec).join());
      C.prueba('analista: destinos según sus permisos (sin Planes)', secciones === 'resumen,servicios,proyectos,espacio', secciones);
      await irA(p, 'espacio');
      C.prueba('analista: sin Historial (Ajustes no muestra pestañas de contexto)', await p.$eval('#lvp-sub', x => x.hidden));
      C.prueba('el panel indica el espacio y el rol', /· Analista$/.test(await p.textContent('#lvp-ws-nombre')));
      await irA(p, 'analitica');
      await p.waitForSelector('.lvp-tabla');
      C.prueba('analista: ve la analítica del espacio sin ingresos', /Nave Lunar/.test(await p.textContent('.lvp-tabla')) && !(await p.$('.lvp-kpi:has-text("Ingresos")')) && !/Ingresos/.test(await p.textContent('.lvp-tabla thead')));
      await irA(p, 'equipo');
      await p.waitForSelector('#lvp-miembros');
      C.prueba('analista: ve el equipo sin controles de gestión', !(await p.$('form.lvp-fila')) && !(await p.$('#lvp-miembros select')));
      C.prueba('móvil: sin desbordamiento horizontal en Equipo', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await foto(p, 'panel-equipo-movil-oscuro');
      const betoU = await U.findOne({ usuario: 'beto' });
      C.prueba('ser miembro no cambia la experiencia ni el saldo de beto', betoU.experiencia?.modo === 'business' && betoU.saldo === 3);
      await ctx.close();
    });
    await tramo('Sesión en cookie HttpOnly (SHIELD_SESION_WEB=cookie) y dos pestañas', async () => {
      const Ck = await servidor(uri, { SHIELD_SESION_WEB: 'cookie' });
      try {
        ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        p = await ctx.newPage();
        p.on('pageerror', e => errores.push(`fran: ${e.message}`));
        await p.goto(Ck.url + '/login.html', { waitUntil: 'domcontentloaded' });
        await p.fill('#user', 'fran'); await p.fill('#pass', 'clave-de-prueba');
        await Promise.all([p.waitForURL(/biblioteca\.html/, { timeout: 20000 }), p.click('#btnAction')]);
        const almacen = () => p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
        C.prueba('cookie: el login real deja solo el marcador, sin JWT en el navegador', /^cookie:[a-f0-9]{32}$/.test(await p.evaluate(() => localStorage.getItem('token')) || '') && !/eyJ[\w-]+\.[\w-]+\./.test(await almacen()));
        await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 15000 });
        await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
        await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
        await p.waitForSelector('dialog.lvb-dlg[open]');
        await p.check('input[value="business"]'); await p.click('.lvb-pri');
        await p.waitForSelector('html[data-experiencia="business"]', { state: 'attached', timeout: 15000 });
        const fran = await U.findOne({ usuario: 'fran' });
        C.prueba('cookie: Profesional se guarda en el servidor y muestra las herramientas', fran.experiencia?.modo === 'business' && await p.isVisible('#pf-btn-publicar') && await p.$eval('#eco-subnav [data-sec="creador"]', e => getComputedStyle(e).display !== 'none'));
        const p2 = await ctx.newPage();
        await p2.goto(Ck.url + '/public/business.html', { waitUntil: 'domcontentloaded' });
        await p2.waitForSelector(LISTO, { timeout: 15000 });
        C.prueba('cookie: el panel Business carga en otra pestaña con la misma sesión', /· Propietario$/.test(await p2.textContent('#lvp-ws-nombre')));
        await p2.click('#lvp-cambiar');
        await p2.waitForURL(/biblioteca\.html/);
        await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached', timeout: 5000 }).catch(() => {});
        const prof = await profVisibles(p);
        C.prueba('cookie: volver a Personal desde el panel actualiza la otra pestaña sin recargar y conserva el espacio', (await U.findOne({ usuario: 'fran' })).experiencia.modo === 'personal' && !prof.length && !!(await cli.db('upgames').collection('business_workspaces').findOne({ duenoId: fran._id })), prof.join(' | '));
        C.prueba('cookie: el saldo no cambió', (await U.findOne({ usuario: 'fran' })).saldo === 3);
        await ctx.close();
      } finally { Ck.cerrar(); }
    });
    await tramo('Bandera apagada', async () => {
      S.cerrar();
      const Off = await servidor(uri, { BUSINESS_EXPERIENCE_ENABLED: '' });
      ({ p, ctx } = await abrirComo('dani', { url: Off.url }));
      await espera(3500);
      C.prueba('con bandera apagada sigue visible la opción, sin herramientas profesionales', !!(await p.$('#lvb-menu')) && !(await p.isVisible('#pf-btn-publicar')));
      C.prueba('la API responde 404', (await fetch(Off.url + '/business/me')).status === 404);
      await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
      await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
      await p.waitForSelector('dialog.lvb-dlg[open] .lvb-error:not([hidden])', { timeout: 15000 });
      C.prueba('bandera apagada: el selector dice que está desactivada en el servidor, ofrece Reintentar y no deja guardar', /desactivada temporalmente/.test(await p.textContent('.lvb-error')) && await p.isVisible('.lvb-reintentar') && !(await p.isEnabled('.lvb-pri')), await p.textContent('.lvb-error'));
      await p.click('.lvb-cerrar');
      C.prueba('Cancelar cierra aunque la API no responda', !(await p.isVisible('dialog.lvb-dlg[open]')));
      await ctx.close();
      ({ p, ctx } = await abrirComo('dani', { url: Off.url, pagina: '/public/business.html' }));
      await p.waitForSelector('text=aún no está disponible', { timeout: 15000 });
      C.prueba('el panel informa que Business no está disponible', true);
      await ctx.close(); Off.cerrar();
    });
    const propios = errores.filter(e => /lvb|LurvetaBusiness|lurveta-business/i.test(e));
    C.prueba('sin errores de JavaScript del selector', !propios.length, propios.join(' | '));
  } catch (e) { C.prueba('ejecución', false, e.stack); }
  finally { S.cerrar(); await b.close(); await cli.close(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})();
