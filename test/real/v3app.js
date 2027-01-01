#!/usr/bin/env node
/**
 * La app v3 (public/lurveta-v3app.js) en un navegador real, con la API simulada (no toca producción):
 *  - Inicio como el diseño: saludo, titular, barra de Nexa abajo, sin hueco, y las secciones Explorar · Blog · Video debajo de la barra (ajuste de Jhonatan)
 *  - Inicio rediseñado (22 dic 2026): tres preguntas para Nexa que se pueden tocar, «Nuevo en Lurveta» con Nexa para Android, la más reciente y «Publica lo tuyo»,
 *    y el banner de planes ocupando ese lugar hasta que se cierra
 *  - sin barra inferior ni cabecera vieja; el panel admin no aparece en ninguna parte
 *  - Explorar: categorías, tarjeta destacada, En tendencia y Catálogo con las publicaciones reales; filtra por categoría
 *  - tocar una tarjeta abre la Publicación con la transición del diseño; «atrás» vuelve; los enlaces ?id= abren la publicación
 *  - Descargar abre la descarga directa del servidor; la vista cuenta para el creador
 *  - Nexa: «Nexa está buscando», la respuesta, filtros sugeridos y MEJOR OPCIÓN; error 402 con opciones
 *  - Perfil: menú del diseño (Planes segundo), saldo real de Lurs; Atrás sin bucle; Planes, Ajustes y Herramientas con el diseño; Recargar y Retirar con el diseño
 *  - Blog con datos de /blogs/descubrir y Video con los clips del catálogo (sin directos); sin desborde horizontal; sin errores de JavaScript
 * Uso: node test/real/v3app.js   (CAPTURAS=dir guarda capturas)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const DIA = 864e5, hace = d => new Date(Date.now() - d * DIA).toISOString();
const it = (n, category, o = {}) => ({ _id: String(n).padStart(24, '0'), title: `Pub ${n} ${category}`, category, usuario: 'creador', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`,
  link: 'https://www.mediafire.com/file/x/y.zip', status: 'aprobado', linkStatus: 'online', descargasEfectivas: n * 3, createdAt: hace(10 + n), description: `Descripción de la publicación ${n}.`,
  extraData: { size: n % 2 ? '850 MB' : '2 GB', plataforma: 'Android' }, images: [`https://res.cloudinary.com/demo/image/upload/c${n}.jpg`], ...o });
const ITEMS = [it(1, 'Juego', { resenas: { n: 3, promedio: 4.5 } }), it(2, 'Juego'), it(3, 'Mod', { resenas: { n: 1, promedio: 5 } }), it(4, 'Apps'), it(5, 'Software'),
  it(6, 'Ajustes'), it(7, 'Optimizacion'), it(8, 'Juego'), it(9, 'Mod'), it(10, 'Video', { link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })];
const ID = n => String(n).padStart(24, '0');
// Publicaciones propias de «tester»: una antigua rechazada con enlace externo y una alojada en Lurveta
const MIAS = [it(41, 'Juego', { usuario: 'tester', title: 'GTA IV Lite', status: 'rechazado', motivoRechazo: 'Enlace externo', link: 'https://www.mediafire.com/file/abc/x.zip' }),
  it(42, 'Mod', { usuario: 'tester', title: 'Mod alojado', link: 'lurveta:alojado' })];
const BLOG = (i) => ({ id: `e${i}`, blogId: `b${i}`, titulo: `Guía ${i}`, resumen: 'Resumen', portada: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', url: `https://lurveta.com/b/x/e/guia-${i}`, blog: `Blog ${i}`, usuario: `autor${i}`, fecha: hace(i), etiquetas: ['guía'] });

async function abrir(b, web, vp, o = {}) {
  const op = { sesion: false, chat: () => [200, { ok: true, texto: 'Encontré tres juegos que funcionan sin conexión. Empieza por el primero.', items: [{ id: ID(1) }, { id: ID(2) }, { id: ID(8) }] }], items: ITEMS, ...o };
  const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', ...(vp.width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s]) => {
    try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.4-P4.9', f: new Date().toISOString() }));
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.4-P4.9', u: 'tester', s: '*', f: new Date().toISOString() })); }
    } catch (_) {}
    window.open = (u) => { window.__abierto = u; return null; };   // la descarga directa se abre en otra pestaña: se registra
  }, [op.sesion]);
  const visto = { vistas: [], chat: 0, borrados: [], guardados: [] };
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API ? u.slice(API.length) : local ? u.slice(web.url.length) : null;
    if (U.hostname === 'unpkg.com' && /^\/ionicons@[^/]+\/dist\/ionicons\/svg\/[\w-]+\.svg$/.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
    if (api === null && (propio || (U.hostname === 'unpkg.com' && ruta.startsWith('/ionicons')))) return r.continue();
    if (U.hostname === 'res.cloudinary.com') return r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    if (api === null) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const p = api.split('?')[0];
    if (p === '/items/user/tester') return json(MIAS.filter(x => !visto.borrados.includes(x._id)));
    if (p === '/colecciones/usuario/tester') return json({ colecciones: [] });
    if (/^\/items\/[a-f\d]{24}$/.test(p) && q.method() === 'DELETE') { visto.borrados.push(p.slice(7)); return json({ success: true, ok: true }); }
    if (/^\/items\/[a-f\d]{24}$/.test(p) && q.method() === 'PUT') { visto.guardados.push(JSON.parse(q.postData() || '{}')); return json({ success: true }); }
    if (p === '/items') return json(op.items);
    if (/^\/items\/[a-f\d]{24}$/.test(p)) return json(ITEMS.find(x => x._id === p.slice(7)) || {}, ITEMS.some(x => x._id === p.slice(7)) ? 200 : 404);
    if (/^\/items\/[a-f\d]{24}\/vista$/.test(p)) { visto.vistas.push(p.split('/')[2]); return json({ success: true }); }
    if (/^\/items\/[a-f\d]{24}\/resenas$/.test(p)) return json({ resumen: { n: 1, promedio: 5, si: 1, no: 0, dist: [0, 0, 0, 0, 1] }, resenas: [{ usuario: 'ana', estrellas: 5, funciono: true, texto: 'Funciona perfecto', fecha: hace(1) }], mia: null });
    if (/^\/comentarios\/[a-f\d]{24}$/.test(p)) return json([{ usuario: 'ana', texto: 'Muy bueno', fecha: hace(1) }]);
    if (p === '/nexus/chat') { visto.chat++; const [st, body] = op.chat(); return json(body, st); }
    if (p.startsWith('/search/query')) return json({ success: true, items: [] });
    if (p === '/blogs/descubrir') return json({ success: true, secciones: { destacadas: [BLOG(1)], recientes: [1, 2, 3, 4].map(BLOG), populares: [], nexus: [], siguiendo: [] } });
    if (p.startsWith('/live/') && !/^\/live\/(config|diag)$/.test(p)) { visto.live = (visto.live || 0) + 1; return json({ success: false, code: 'LIVES_RETIRADOS' }, 410); }
    if (p === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
    if (p === '/tienda/catalogo' && op.catalogo) return json(op.catalogo);
    if (p === '/tienda/catalogo') return json({ success: true, paquetes: [{ id: 'p500', monedas: 250, usd: 5 }, { id: 'p1100', monedas: 550, usd: 11 }, { id: 'p2800', monedas: 1400, usd: 28 }, { id: 'p6000', monedas: 3000, usd: 60 }], planes: [] });
    if (p === '/economia/mi-saldo') return json({ success: true, saldo: 11.6, upcoins: { total: 2480, ganadas: 580, retenidas: 90 }, minRetiroUC: 500, retencion: { dias: 7 }, isVerificado: true, verificadoNivel: 1, emailVerificado: true, metodoCobro: null, juegosElegibles: 2 });
    if (p.startsWith('/usuarios/verifica-seguimiento')) return json({ estaSiguiendo: false });
    if (p.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, enSesion: true, version: 'T9.4-P4.9' });
    if (p.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    return json([]);
  });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('lv3app', '1'); } catch (_) {}
    addEventListener('unhandledrejection', ev => console.warn('V3DBG rechazo', typeof ev.reason, String(ev.reason), (ev.reason && ev.reason.stack) || ''));
    addEventListener('error', ev => ev instanceof ErrorEvent && console.warn('V3DBG error', ev.message, ev.filename, ev.lineno, ev.colno, (ev.error && ev.error.stack) || ''), true);
  });
  const p = await ctx.newPage();
  const errores = [];
  const diag = [];
  p.on('console', m => { if (/^V3DBG/.test(m.text()) && diag.length < 6) diag.push(m.text().slice(0, 400)); });
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) setTimeout(() => errores.push(`${e && e.message} [${String(e)}] ${String((e && e.stack) || '').split('\n').slice(0, 2).join(' | ')} ${diag.join(' ;; ')}`), 50); });
  await p.goto(`${web.url}/public/biblioteca.html${o.query || ''}`, { waitUntil: 'domcontentloaded' });
  await espera(2600);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  return { ctx, p, errores, visto };
}
const pantalla = p => p.evaluate(() => document.documentElement.dataset.v3 || null);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; }, sel);

(async () => {
  const C = contador('Lurveta v3: la app del diseño');
  const web = await servirRaiz(), b = await navegador();
  const VP = { width: 390, height: 844 };

  C.seccion('Inicio (invitado)');
  {
    const { ctx, p, errores, visto } = await abrir(b, web, VP);
    C.prueba('la app v3 está montada y empieza en el Inicio', await pantalla(p) === 'home' && await visible(p, '#v3app main.v3-scr'));
    // Las bienvenidas rotan: el nombre accesible del titular es siempre la primera
    const h = await p.evaluate(() => ({ h1: document.querySelector('#v3app h1')?.getAttribute('aria-label') || document.querySelector('#v3app h1')?.textContent, saludo: document.querySelector('#v3app .v3-home span.v3-rise')?.textContent,
      tabs: [...document.querySelectorAll('#v3app nav[aria-label="Secciones"] button')].map(x => x.textContent.trim()) }));
    C.prueba('titular «¿Qué quieres descubrir hoy?» y saludo de invitado', /¿Qué quieres descubrir hoy\?/.test(h.h1 || '') && /explorando sin cuenta/.test(h.saludo || ''), JSON.stringify(h));
    C.prueba('secciones Explorar · Blog · Video · Planes (sin pestañas de entrada)', JSON.stringify(h.tabs) === JSON.stringify(['Explorar', 'Blog', 'Video', 'Planes']), JSON.stringify(h.tabs));
    const barra = await p.evaluate(() => { const f = document.querySelector('#v3app form[data-f="nexa"]').getBoundingClientRect(), n = document.querySelector('#v3app nav[aria-label="Secciones"]').getBoundingClientRect(); return { abajo: innerHeight - f.bottom, alto: f.height, navDebajo: n.top >= f.bottom - 1 }; });
    C.prueba('la barra de Nexa queda abajo, sin hueco grande, con las secciones debajo', barra.abajo >= 0 && barra.abajo <= 80 && barra.navDebajo, JSON.stringify(barra));
    C.prueba('sin barra inferior ni cabecera vieja a la vista', !(await visible(p, '#bottom-nav')) && !(await visible(p, '#app-header')));
    C.prueba('sin desborde horizontal', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-inicio.png') });
    // Inicio rediseñado: en la primera visita el banner de planes ocupa el lugar de «Nuevo en Lurveta» hasta que se cierra
    const conBanner = await p.evaluate(() => ({ banner: !!document.querySelector('#v3-banner [data-a="banner-cerrar"]'), nuevoOculto: document.getElementById('v3-nuevo')?.hidden }));
    C.prueba('primera visita: el banner de planes ocupa el lugar de «Nuevo en Lurveta»', conBanner.banner && conBanner.nuevoOculto === true, JSON.stringify(conBanner));
    await p.locator('#v3-banner [data-a="banner-cerrar"]').click(); await espera(300);
    const ini = await p.evaluate(() => ({ sug: [...document.querySelectorAll('#v3app [data-a="nexa-sug"]')].map(x => x.textContent.trim()), nuevoVisible: document.getElementById('v3-nuevo')?.hidden === false,
      losas: [...document.querySelectorAll('#v3-nuevo [data-a="abrir"]')].map(x => x.getAttribute('aria-label')), nexa: document.querySelectorAll('#v3-nuevo [data-nexa-app]').length, publicar: !!document.querySelector('#v3-nuevo [data-a="publicar"]'),
      sugAlto: Math.min(...[...document.querySelectorAll('#v3app [data-a="nexa-sug"]')].map(x => x.getBoundingClientRect().height)),
      navAlto: Math.min(...[...document.querySelectorAll('#v3app nav[aria-label="Secciones"] button')].map(x => x.getBoundingClientRect().height)),
      cabe: document.querySelector('#v3app main.v3-scr').scrollHeight <= innerHeight + 1 }));
    C.prueba('tres preguntas para Nexa; sin cuenta la primera es «¿Qué puedo hacer en Lurveta?»', JSON.stringify(ini.sug) === JSON.stringify(['¿Qué puedo hacer en Lurveta?', '¿Cómo publico mi proyecto?', 'Enséñame Python desde cero']), JSON.stringify(ini.sug));
    C.prueba('al cerrar el banner vuelve «Nuevo en Lurveta»: Nexa para Android, la publicación más reciente y «Publica lo tuyo»', ini.nuevoVisible && ini.nexa === 1 && JSON.stringify(ini.losas) === JSON.stringify(['Abrir Pub 1 Juego']) && ini.publicar, JSON.stringify(ini));
    C.prueba('preguntas y secciones miden al menos 44 px de alto y el Inicio cabe sin desplazar en 390×844', ini.sugAlto >= 44 && ini.navAlto >= 44 && ini.cabe, JSON.stringify(ini));
    C.prueba('sin desborde horizontal con los bloques nuevos', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
    await p.locator('#v3-nuevo [data-a="ver-todo"]').click(); await espera(900);
    C.prueba('«Ver todo» abre Explorar', await pantalla(p) === 'explore');
    await p.evaluate(() => window.LurvetaV3.ir('home')); await espera(900);
    await p.locator('#v3app [data-a="nexa-sug"]').nth(1).click(); await espera(900);
    C.prueba('tocar una pregunta se la envía a Nexa', await pantalla(p) === 'nexa' && visto.chat === 1 && await p.evaluate(() => /¿Cómo publico mi proyecto\?/.test(document.querySelector('#v3app main').textContent)), `chat ${visto.chat}`);
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await abrir(b, web, VP, { items: [] });
    await espera(1500);   // sin publicaciones, pasados 3 s deja de esperar el catálogo
    await p.locator('#v3-banner [data-a="banner-cerrar"]').click(); await espera(300);
    const v = await p.evaluate(() => { const n = document.getElementById('v3-nuevo'); return { txt: n.textContent, publicar: !!n.querySelector('[data-a="publicar"]'), losas: n.querySelectorAll('[data-a="abrir"]').length, nexa: n.querySelectorAll('[data-nexa-app]').length, visible: !n.hidden }; });
    C.prueba('catálogo vacío: Nexa para Android y «Publica lo tuyo», sin otras tarjetas', v.visible && v.nexa === 1 && /Publica lo tuyo/.test(v.txt) && v.publicar && v.losas === 0, JSON.stringify(v));
    C.prueba('catálogo vacío: sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Navegación sin bucles ni entradas muertas (auditoría)');
  {
    const { ctx, p, errores } = await abrir(b, web, VP);
    const largo = () => p.evaluate(() => history.length);
    await p.locator('#v3app [data-a="ir"][data-s="explore"]').first().click(); await espera(900);
    const l1 = await largo();
    await p.evaluate(() => window.LurvetaV3.ir('explore')); await espera(500);
    C.prueba('ir a la misma pantalla no apila otra entrada en el historial', await largo() === l1, `${l1} → ${await largo()}`);
    await p.locator('#v3-catalogo [data-a="abrir"]').first().scrollIntoViewIfNeeded();
    await p.locator('#v3-catalogo [data-a="abrir"]').first().tap(); await espera(150);
    await p.goBack(); await espera(1200);
    C.prueba('Atrás durante la animación de la tarjeta vuelve a Explorar y no abre la publicación', await pantalla(p) === 'explore' && !(await p.evaluate(() => !!document.querySelector('#v3app .v3-ghost'))), await pantalla(p));
    const l2 = await largo();
    await p.evaluate(() => window.LurvetaV3.ir('economy')); await espera(700);
    C.prueba('Planes sin sesión pide la sesión sin dejar una entrada muerta', await largo() === l2 && await pantalla(p) === 'explore', `${l2} → ${await largo()}`);
    C.prueba('Planes sin sesión muestra la hoja para entrar o crear cuenta', await p.locator('#ug-login-sheet').isVisible());
    await p.locator('#ug-login-sheet [data-cerrar]').click(); await espera(300);   // «Ahora no», como lo haría la persona
    await p.locator('#v3-catalogo [data-a="abrir"]').first().tap(); await espera(1400);
    C.prueba('la portada lleva debajo la imagen de la tarjeta mientras carga la grande', await p.evaluate(() => document.querySelectorAll('#v3app main.v3-scr > div:first-child img').length === 2));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Explorar y Publicación');
  {
    const { ctx, p, errores, visto } = await abrir(b, web, VP);
    await p.locator('#v3app [data-a="ir"][data-s="explore"]').first().click(); await espera(1400);
    C.prueba('la pestaña Explorar abre Explorar', await pantalla(p) === 'explore');
    const ex = await p.evaluate(() => ({ h1: document.querySelector('#v3app h1')?.textContent, cats: [...document.querySelectorAll('#v3app [data-a="cat"]')].map(x => x.textContent),
      catalogo: document.querySelectorAll('#v3-catalogo [data-a="abrir"]').length, tendencia: !!document.querySelector('#v3app .v3-hs [data-a="abrir"]'), flota: !!document.querySelector('#v3app .v3-flota'), video: !!document.querySelector('#v3-catalogo [data-id="' + '10'.padStart(24, '0') + '"]') }));
    C.prueba('Explorar: título, categorías reales, En tendencia, Catálogo y «Pregúntale a Nexa»', ex.h1 === 'Explorar' && ex.cats.includes('Juegos') && ex.cats.includes('Mods') && ex.catalogo === 9 && ex.tendencia && ex.flota, JSON.stringify(ex));
    C.prueba('los videos no aparecen en el Catálogo', !ex.video);
    await p.locator('#v3app [data-a="cat"][data-k="Mod"]').click(); await espera(500);
    C.prueba('la categoría Mods filtra el Catálogo', await p.evaluate(() => document.querySelectorAll('#v3-catalogo [data-a="abrir"]').length) === 2);
    await p.locator('#v3app [data-a="cat"][data-k="todo"]').click(); await espera(400);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-explorar.png') });
    await p.locator('#v3-catalogo [data-a="abrir"]').first().scrollIntoViewIfNeeded();
    // La tarjeta vive ~0,7 s: se anota si aparece en cualquier momento (con el CI cargado, mirar a los 250 ms fallaba a veces)
    await p.evaluate(() => { window.__ghost = false; const mo = new MutationObserver(() => { if (document.querySelector('#v3app .v3-ghost')) { window.__ghost = true; mo.disconnect(); } }); mo.observe(document.getElementById('v3app'), { childList: true, subtree: true }); });
    await p.locator('#v3-catalogo [data-a="abrir"]').first().tap();
    await p.waitForFunction(() => window.__ghost, null, { timeout: 2000 }).catch(() => {});
    C.prueba('la tarjeta crece hasta la portada (transición del diseño)', await p.evaluate(() => window.__ghost));
    await espera(1300);
    const d = await p.evaluate(() => ({ s: document.documentElement.dataset.v3, h1: document.querySelector('#v3app h1')?.textContent, url: location.search, arriba: document.querySelector('#v3app main.v3-scr').scrollTop,
      filas: [...document.querySelectorAll('#v3app nav[aria-label="Más de esta publicación"] button')].map(x => x.querySelector('span span')?.textContent), dl: document.querySelector('#v3app [data-a="descargar"]')?.textContent.trim() }));
    C.prueba('se abre la Publicación arriba del todo, con su id en la dirección', d.s === 'detail' && /^Pub \d/.test(d.h1 || '') && /id=[a-f\d]{24}/.test(d.url) && d.arriba === 0, JSON.stringify(d));
    C.prueba('«Más de esta publicación» con reseñas, comentarios y reporte', ['Reseñas', 'Comentarios', 'Reportar'].every(x => d.filas.includes(x)), JSON.stringify(d.filas));
    C.prueba('el botón dice «Descargar gratis»', d.dl === 'Descargar gratis', d.dl);
    await espera(3200);
    C.prueba('la vista se cuenta para el creador (a los 3 s)', visto.vistas.length === 1, JSON.stringify(visto.vistas));
    await p.locator('#v3app [data-a="descargar"]').click(); await espera(300);
    C.prueba('Descargar abre la descarga directa del servidor', await p.evaluate(() => /\/descargas\/[a-f\d]{24}$/.test(window.__abierto || '')), await p.evaluate(() => window.__abierto));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-publicacion.png') });
    await p.locator('#v3app [data-a="pg"][data-p="resenas"]').click(); await espera(1200);
    C.prueba('Reseñas: página con el promedio, la lista y el formulario', await p.evaluate(() => document.documentElement.dataset.v3 === 'page' && /Funciona perfecto/.test(document.querySelector('#v3app main').textContent) && !!document.querySelector('#v3app form[data-f="resena"]')));
    await p.goBack(); await espera(900);
    C.prueba('«atrás» vuelve a la Publicación', await pantalla(p) === 'detail');
    await p.goBack(); await espera(900);
    C.prueba('«atrás» otra vez vuelve a Explorar', await pantalla(p) === 'explore');
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Enlace compartido (?id=)');
  {
    const { ctx, p, errores } = await abrir(b, web, VP, { query: `?id=${ID(3)}` });
    await espera(1200);
    C.prueba('abre directamente la Publicación del enlace', await pantalla(p) === 'detail' && await p.evaluate(() => /Pub 3/.test(document.querySelector('#v3app h1')?.textContent || '')));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Nexa');
  {
    const { ctx, p, errores, visto } = await abrir(b, web, VP, { sesion: true });
    C.prueba('con cuenta, la primera pregunta sugerida es «Recomiéndame algo para jugar»', await p.evaluate(() => document.querySelector('#v3app [data-a="nexa-sug"]')?.textContent.trim()) === 'Recomiéndame algo para jugar');
    await p.fill('#nx-home', 'juegos offline'); await p.press('#nx-home', 'Enter');
    await espera(500);
    C.prueba('pasa a la respuesta de Nexa', await pantalla(p) === 'nexa');
    await espera(1200);
    const n = await p.evaluate(() => ({ frase: document.querySelector('#v3app main h2')?.textContent, filtros: [...document.querySelectorAll('#v3app [data-a="filtro"]')].map(x => x.textContent), mejor: /MEJOR OPCIÓN/.test(document.querySelector('#v3app main').textContent), tarjetas: document.querySelectorAll('#v3app main [data-a="abrir"]').length }));
    C.prueba('respuesta de Nexa, filtros sugeridos, MEJOR OPCIÓN y tarjetas reales', visto.chat === 1 && /Encontré tres juegos/.test(n.frase || '') && n.filtros.length >= 2 && n.mejor && n.tarjetas === 3, JSON.stringify(n));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-nexa.png') });
    await p.locator('#v3app [data-a="filtro"]', { hasText: 'Mejor valorados' }).click(); await espera(400);
    C.prueba('«Mejor valorados» deja solo lo que tiene buenas reseñas', await p.evaluate(() => document.querySelectorAll('#v3app main [data-a="abrir"]').length) === 1);
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }
  {
    const { ctx, p } = await abrir(b, web, VP, { sesion: true, chat: () => [402, { code: 'IA_LIMITE', error: 'Usaste tus mensajes gratis de hoy.' }] });
    await p.fill('#nx-home', 'hola'); await p.press('#nx-home', 'Enter'); await espera(1500);
    C.prueba('límite diario: lo dice y ofrece ver opciones', await p.evaluate(() => /Usaste tus mensajes gratis/.test(document.querySelector('#v3app main').textContent) && !!document.querySelector('#v3app [data-a="nexa-opciones"]')));
    await ctx.close();
  }

  C.seccion('Perfil, Blog y Video');
  {
    const { ctx, p, errores, visto } = await abrir(b, web, VP, { sesion: true });
    await p.locator('#v3app [data-a="perfil"]').first().click(); await espera(1500);
    const pf = await p.evaluate(() => ({ s: document.documentElement.dataset.v3, saldo: document.getElementById('v3-saldo')?.textContent, menu: [...document.querySelectorAll('#v3app nav[aria-label="Opciones de cuenta"] button')].map(x => x.querySelector('span span')?.textContent), texto: document.querySelector('#v3app main').textContent }));
    C.prueba('el avatar abre el menú del perfil con el saldo real', pf.s === 'profile' && pf.saldo === '2.480', JSON.stringify(pf.saldo));
    C.prueba('menú del diseño: Planes (segundo), Herramientas, Notificaciones, Mensajes, Favoritos, Ajustes, Cerrar sesión', pf.menu[1] === 'Planes' && ['Planes', 'Herramientas', 'Notificaciones', 'Mensajes', 'Favoritos y colecciones', 'Ajustes', 'Cerrar sesión'].every(x => pf.menu.includes(x)), JSON.stringify(pf.menu));
    C.prueba('el panel admin no aparece en la plataforma', !/admin/i.test(pf.texto) && !(await p.evaluate(() => [...document.querySelectorAll('a[href]')].some(a => /\/admin/.test(a.getAttribute('href')) && a.getBoundingClientRect().width > 0))));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-perfil.png') });
    await p.locator('#v3app nav[aria-label="Opciones de cuenta"] [data-s="economy"]').click(); await espera(1800);
    const eco = await p.evaluate(() => ({ s: document.documentElement.dataset.v3, t: document.querySelector('#v3app main')?.textContent || '' }));
    C.prueba('Economía del diseño: TUS LURS con el saldo real, Para gastar, Ganados, Recargar y Retirar', eco.s === 'economy' && /TUS LURS/.test(eco.t) && /2\.480/.test(eco.t) && /Para gastar/.test(eco.t) && /Ganados/.test(eco.t) && /Recargar/.test(eco.t) && /Retirar/.test(eco.t), eco.t.slice(0, 200));
    await p.locator('#v3app main [data-a="recargar"]').first().click(); await espera(1500);
    { // Atrás desde una página abierta dentro de otra vuelve a la anterior, no repite la misma (bucle de la v3, 20 dic)
      const antes = await p.evaluate(() => document.querySelector('#v3app main')?.textContent.slice(0, 60));
      await p.goBack(); await espera(1200);
      const vuelta = await p.evaluate(() => ({ s: document.documentElement.dataset.v3, t: document.querySelector('#v3app main')?.textContent || '' }));
      C.prueba('Atrás desde Recargar vuelve a Planes (sin bucle)', vuelta.s === 'economy' && /TUS LURS/.test(vuelta.t), JSON.stringify({ antes, s: vuelta.s }));
      await p.goForward(); await espera(1200);
    }
    C.prueba('Recargar del diseño: paquetes, Resumen y Continuar al pago', await p.evaluate(() => { const t = document.querySelector('#v3app main').textContent; return /Recarga/.test(t) && /1\.400 Lurs/.test(t) && /POPULAR/.test(t) && /Saldo después/.test(t) && /3\.880 Lurs/.test(t) && !!document.querySelector('#v3app [data-a="rec-pagar"]'); }));
    await p.evaluate(() => window.LurvetaV3.ir('economy')); await espera(1200);
    await p.locator('#v3app main [data-a="retirar"]').first().click(); await espera(1500);
    C.prueba('Retirar del diseño: Retirables, En retención y los requisitos', await p.evaluate(() => { const t = document.querySelector('#v3app main').textContent; return /Retirables/.test(t) && /580 Lurs/.test(t) && /En retención/.test(t) && /Correo verificado/.test(t) && /Método de cobro configurado/.test(t) && !!document.querySelector('#v3app [data-a="ret-pedir"]'); }));
    await p.evaluate(() => window.LurvetaV3.ir('settings')); await espera(1500);
    C.prueba('Ajustes del diseño: Cuenta, Notificaciones, Apariencia y Legal', await p.evaluate(() => { const t = document.querySelector('#v3app main').textContent; return /CUENTA/.test(t) && /NOTIFICACIONES/.test(t) && /APARIENCIA/.test(t) && /LEGAL/.test(t) && /Música de fondo/.test(t); }));
    await p.evaluate(() => window.LurvetaV3.ir('tools')); await espera(1500);
    C.prueba('Herramientas del diseño: Tu estudio, Publicar proyecto y Últimos 30 días', await p.evaluate(() => { const t = document.querySelector('#v3app main').textContent; return /Tu estudio/.test(t) && /Publicar proyecto/.test(t) && /Últimos 30 días/.test(t); }));
    await p.evaluate(() => window.LurvetaV3.ir('blog')); await espera(1800);
    C.prueba('Blog: destacada y Recientes de /blogs/descubrir', await p.evaluate(() => /Guía 1/.test(document.querySelector('#v3app main').textContent) && document.querySelectorAll('#v3app main a[href*="/e/guia-"]').length >= 4));
    C.prueba('Blog: «Lo más nuevo de Lurveta y Nexa» fija arriba', await p.evaluate(() => { const a = document.querySelector('#v3app main [data-lurveta-new]'), g = document.querySelector('#v3app main a[href*="/e/guia-"]'); return !!a && a.getAttribute('href') === '/lurveta-new/' && !!(a.compareDocumentPosition(g) & 4); }));
    if (process.env.CAPTURAS) await p.screenshot({ path: require('path').join(process.env.CAPTURAS, 'blog-lurveta-new.png') });
    await p.evaluate(() => window.LurvetaV3.ir('video')); await espera(1800);
    C.prueba('Video: destacado y clips de la comunidad, sin directos', await p.evaluate(() => { const t = document.querySelector('#v3app main').textContent; return /DESTACADO/.test(t) && !/EN VIVO|Directo de prueba/.test(t) && !!document.querySelector('#v3app [data-a="clip"]') && !!document.querySelector('#v3app [data-a="subir-video"]'); }));
    C.prueba('Video no pide nada de /live/', !visto.live, `${visto.live || 0} peticiones`);
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Mis publicaciones: editar y eliminar las propias');
  {
    const { ctx, p, errores, visto } = await abrir(b, web, VP, { sesion: true });
    const texto = () => p.evaluate(() => document.querySelector('#v3app main')?.textContent || '');
    await p.evaluate(() => window.LurvetaV3.ir('tools')); await espera(1200);
    await p.evaluate(() => document.querySelector('#v3app [data-a="mis-pub"]')?.click()); await espera(1800);
    C.prueba('Mis publicaciones lista las dos propias', /GTA IV Lite/.test(await texto()) && /Mod alojado/.test(await texto()), (await texto()).slice(0, 200));
    // La rechazada abre Editar: sin campo de enlace, con aviso de enlace externo y botón Eliminar
    await p.locator(`#v3app [data-a="mp-ir"][data-id="${ID(41)}"]`).click(); await espera(1500);
    const ed = await p.evaluate(() => ({ t: document.querySelector('#v3app main')?.textContent || '', enlace: !!document.querySelector('#v3app [data-f="mp-l"], #v3app #mp-l'), borrar: !!document.querySelector('#v3app main [data-a="mp-eliminar"]') }));
    C.prueba('Editar no muestra ni acepta un enlace externo', !ed.enlace && !/mediafire/.test(ed.t) && /ya no los acepta/.test(ed.t), ed.t.slice(0, 240));
    C.prueba('Editar tiene «Eliminar publicación»', ed.borrar && /Eliminar publicación/.test(ed.t));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-editar-eliminar.png'), fullPage: true });
    // Guardar cambios no manda enlace
    await p.locator('#v3app main [data-a="mp-guardar"]').click(); await espera(1500);
    C.prueba('Guardar cambios no envía ningún enlace', visto.guardados.length === 1 && !('link' in visto.guardados[0]), JSON.stringify(visto.guardados));
    // Al guardar vuelve a Gestionar; abrir Editar otra vez y eliminar con confirmación
    await p.evaluate(id => document.querySelector(`#v3app [data-a="mp-ir"][data-k="editar"][data-id="${id}"]`)?.click(), ID(41)); await espera(1400);
    await p.locator('#v3app main [data-a="mp-eliminar"]').click(); await espera(600);
    const conf = await p.evaluate(() => ({ visible: document.getElementById('custom-confirm')?.classList.contains('show'), msg: document.getElementById('cc-msg')?.textContent || '' }));
    C.prueba('Eliminar pide confirmación antes de borrar', conf.visible && /GTA IV Lite/.test(conf.msg) && !visto.borrados.length, JSON.stringify(conf));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-eliminar-confirmar.png') });
    await p.click('#cc-ok'); await espera(1800);
    const tras = await texto();
    C.prueba('al confirmar se borra solo esa publicación y vuelve a la lista', visto.borrados.length === 1 && visto.borrados[0] === ID(41) && !/GTA IV Lite/.test(tras) && /Mod alojado/.test(tras), JSON.stringify({ b: visto.borrados, t: tras.slice(0, 160) }));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-tras-eliminar.png') });
    // La alojada: Gestionar → Eliminar y Editar con la nota de archivo alojado
    await p.locator(`#v3app [data-a="mp-ir"][data-id="${ID(42)}"]`).click(); await espera(1400);
    C.prueba('Gestionar ofrece Editar y Eliminar', await p.evaluate(() => !!document.querySelector('#v3app main [data-a="mp-eliminar"]') && /Editar/.test(document.querySelector('#v3app main').textContent)));
    await p.evaluate(id => document.querySelector(`#v3app [data-a="mp-ir"][data-k="editar"][data-id="${id}"]`)?.click(), ID(42)); await espera(1400);
    C.prueba('Editar de una alojada explica que el archivo está en Lurveta', /alojado en Lurveta/.test(await texto()));
    await p.locator('#v3app main [data-a="mp-eliminar"]').click(); await espera(500);
    await p.click('#cc-cancel'); await espera(600);
    C.prueba('Cancelar no borra nada', visto.borrados.length === 1);
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Planes con «Tu uso de Nexa»: en porcentaje y en veces, sin números de mensajes');
  {
    process.env.NEXA_BOLSA = '1'; const nexaPremium = { ...require('../../modulos/derechos').nexaPremiumPublico(), crea: 'páginas, modelos 3D y documentos' }; delete process.env.NEXA_BOLSA;   // lo que manda el servidor de verdad
    const plan = (id, nombre, dias, usd, monedas, o = {}) => ({ id, nombre, dias, usd, monedas, monedasRegalo: 100, academy: dias > 7, resumen: o.avanzado ? 'Todo Premium + 20 GB' : 'Incluye Lurveta Academy', ...o });
    const catalogo = { success: true, paquetes: [], nexaPremium, beneficios: [nexaPremium.textos.premium], planes: [plan('pase7', 'Premium 7 días', 7, 6.29, 300), plan('pase30', 'Premium 30 días', 30, 14.29, 700, { destacado: true }), plan('pase365', 'Premium 1 año', 365, 99.99, 5000), plan('avanzado30', 'Avanzado 30 días', 30, 19.99, 950, { avanzado: true }), plan('avanzado365', 'Avanzado 1 año', 365, 146.99, 7000, { avanzado: true })] };
    const { ctx, p, errores } = await abrir(b, web, VP, { sesion: true, catalogo }), NUM = /\d+\s+(?:mensajes|usos)|\b(?:55|110|330)\s+cada 3/i;
    const lee = () => p.evaluate(() => document.querySelector('#v3app main')?.textContent || '');
    await p.evaluate(() => window.LurvetaV3.ir('economy')); await espera(2200); let t = await lee();
    C.prueba('Planes: el doble de uso con Premium y 6 veces el de Gratis con Avanzado', t.includes(nexaPremium.textos.premium) && t.includes(nexaPremium.textos.avanzado) && !NUM.test(t), t.slice(0, 900));
    C.prueba('Planes: dice los Lurs de regalo, no el precio en Lurs', (t.match(/\+100 Lurs de regalo al pagar 30 días con dinero/g) || []).length === 2 && !/(?:700|950) Lurs/.test(t), t.slice(0, 900));
    const chulos = await p.evaluate(() => [...document.querySelectorAll('#v3app .v3-hs svg[width="16"]')].map(x => Math.round(x.getBoundingClientRect().width)));
    C.prueba('Planes: el chulito mide lo mismo en todas las líneas', chulos.length >= 8 && chulos.every(x => x === chulos[0]), chulos.join());
    const orilla = await p.evaluate(() => ['h1', '.v3-hs > div'].map(x => Math.round(document.querySelector(`#v3app main ${x}`).getBoundingClientRect().left)));
    C.prueba('Planes: al abrir, la primera tarjeta empieza donde el título', Math.abs(orilla[0] - orilla[1]) <= 1, orilla.join());
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-planes.png'), fullPage: true });
    await p.evaluate(() => document.querySelector('#v3app [data-a="eco2"][data-k="planes"]')?.click()); await espera(1800); t = await lee();
    C.prueba('Elige tu plan: qué incluye, sin números de mensajes', /Qué incluye/.test(t) && /El doble cada 3 horas/.test(t) && !NUM.test(t), t.slice(0, 900));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'v3-planes-elegir.png'), fullPage: true });
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Escritorio');
  {
    const { ctx, p, errores } = await abrir(b, web, { width: 1440, height: 900 });
    const m = await p.evaluate(() => { const r = document.getElementById('v3-marco').getBoundingClientRect(); return { w: r.width, x: r.left }; });
    C.prueba('la app queda centrada en una columna móvil', m.w <= 520 && m.x > 400, JSON.stringify(m));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  await b.close(); web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
