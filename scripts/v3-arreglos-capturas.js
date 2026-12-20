/* TEMPORAL (no se fusiona): capturas 390×844 de los arreglos de la v3 y barrido de errores de las pantallas principales.
   Servidor local con MongoDB en memoria; publicaciones y catálogo de pagos copiados de la API pública con GET.
   Nada se escribe en producción y no se envía ningún pago. */
'use strict';
const { chromium } = require('playwright'), fs = require('node:fs');
const OUT = 'v3-capturas';
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const informe = [];
  const { levantar } = require('./academy-local');
  const S = await levantar({ silencioso: true, puerto: 10090, replica: true });
  let ids = [], propiasIds = [];
  try {
    const r = await fetch('https://api.lurveta.com/items', { headers: { Origin: 'https://lurveta.com' } });
    const j = await r.json(); const lista = Array.isArray(j) ? j : (j.items || j.data || []);
    const mongoose = require('mongoose'); await mongoose.connect(S.uri);
    const docs = lista.slice(0, 60).map(i => ({ ...i, _id: new mongoose.Types.ObjectId(String(i._id)), status: 'aprobado', linkStatus: 'online', link: 'https://www.mediafire.com/file/ejemplo', createdAt: new Date(i.createdAt || Date.now()), updatedAt: new Date() }));
    if (docs.length) await mongoose.connection.collection('juegos').insertMany(docs, { ordered: false }).catch(() => {});
    ids = docs.filter(x => x.category !== 'Video').map(x => String(x._id));
    const base = docs.find(x => x.category !== 'Video') || {};
    const propias = [0, 1].map(n => ({ ...base, _id: new mongoose.Types.ObjectId(), title: n ? 'Prueba rechazada' : 'Prueba propia', usuario: 'mensual', status: n ? 'rechazado' : 'aprobado', createdAt: new Date(), updatedAt: new Date() }));
    await mongoose.connection.collection('juegos').insertMany(propias).catch(() => {});
    propiasIds = propias.map(x => String(x._id));
    await mongoose.disconnect();
  } catch (e) { informe.push({ semilla: 0, error: String(e).slice(0, 200) }); }
  for (const u of ['estudiante', 'mensual']) { try { await fetch(S.url + '/legal/aceptacion', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${S.tokens[u]}` }, body: JSON.stringify({ version: 'T9.0-P4.7', acepto: true }) }); } catch (_) {} }
  let catProd = null;
  try { const r = await fetch('https://api.lurveta.com/tienda/catalogo', { headers: { Origin: 'https://lurveta.com', Referer: 'https://lurveta.com/' } }); catProd = Buffer.from(await r.arrayBuffer()); } catch (_) {}
  const browser = await chromium.launch();
  const LOCAL = ['127.0.0.1', 'localhost'];
  let nexaResp = { ok: true, texto: '¿Qué tipo de contenido te gustaría descubrir? ¿Juego, mod, app, software o video?', items: [] };

  async function contexto(usuario, banner) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.addInitScript(([t, u, b]) => { try { localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('ug_tut_visto', '1'); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.0-P4.7', f: new Date().toISOString() }));
      if (!b) localStorage.setItem('lv_banner_planes', String(Date.now()));
      if (t) { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); } } catch (_) {} }, [usuario ? S.tokens[usuario] : '', usuario || '', !!banner]);
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (LOCAL.includes(u.hostname) && u.pathname === '/nexus/chat') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(nexaResp) });
      if (LOCAL.includes(u.hostname) && u.pathname === '/tienda/catalogo' && catProd) return r.fulfill({ status: 200, contentType: 'application/json', body: catProd });
      if (LOCAL.includes(u.hostname) && u.pathname.startsWith('/public/')) {
        // La vista previa local añade una cabecera CSP propia (solo desarrollo) que producción no envía
        const res = await r.fetch(); const h = { ...res.headers() }; delete h['content-security-policy'];
        return r.fulfill({ status: res.status(), headers: h, body: await res.body() });
      }
      if (LOCAL.includes(u.hostname)) return r.continue();
      if (/paypal|google-analytics|googletagmanager/.test(u.hostname)) return r.abort();
      return r.continue();
    });
    return ctx;
  }
  const B = S.url + '/public/biblioteca.html';
  async function abrir(ctx) {
    const p = await ctx.newPage(); const log = { errores: [], http: [] };
    p.on('pageerror', e => log.errores.push(String(e.message || e).slice(0, 300)));
    p.on('console', m => { if (m.type() === 'error' && !/service-worker|ServiceWorker|favicon/.test(m.text())) log.errores.push('consola: ' + m.text().slice(0, 240)); });
    p.on('response', res => { const u = new URL(res.url()); if (LOCAL.includes(u.hostname) && res.status() >= 400 && !/service-worker/.test(u.pathname)) log.http.push(`${res.status()} ${res.request().method()} ${u.pathname}`); });
    await p.goto(B, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await espera(3800);
    return { p, log };
  }
  const clic = (p, attrs) => p.evaluate(a => { const m = document.querySelector('#v3app main.v3-scr'); const b = document.createElement('button'); Object.entries(a).forEach(([k, v]) => b.dataset[k] = v); b.hidden = true; m.appendChild(b); b.click(); }, attrs);
  const foto = async (p, n, scroll) => { if (scroll !== undefined) { await p.evaluate(y => { const m = document.querySelector('#v3app main.v3-scr'); if (m) m.scrollTop = y === -1 ? m.scrollHeight : y; }, scroll); await espera(900); } await p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 80 }); };
  async function paso(nombre, fn) { try { await fn(); } catch (e) { informe.push({ nombre, error: String(e).slice(0, 300) }); } }

  // Inicio con el banner (cuenta sin Premium) y la barra de Nexa escribiendo
  await paso('inicio', async () => {
    const { p, log } = await abrir(await contexto('estudiante', true));
    await espera(1500); await foto(p, '01-inicio-banner');
    await p.click('#nx-home'); await p.keyboard.type('q'); await espera(500); await foto(p, '02-inicio-escribiendo');
    await p.keyboard.press('Backspace'); await p.keyboard.type('recomiendame algo'); await p.keyboard.press('Enter'); await espera(2500);
    await foto(p, '03-nexa-respuesta');
    await p.click('#nx-q'); await p.keyboard.type('juegos'); await espera(400); await foto(p, '04-nexa-escribiendo');
    informe.push({ nombre: 'inicio', ...log, barraAbajo: await p.evaluate(() => { const r = document.getElementById('nx-q')?.getBoundingClientRect(); return r ? Math.round(r.top) : null; }) });
    await p.close();
  });
  // Menú del perfil, Planes, publicación, editar perfil, pago
  await paso('cuenta', async () => {
    const ctx = await contexto('mensual');
    let { p, log } = await abrir(ctx);
    await clic(p, { a: 'perfil' }); await espera(2200); await foto(p, '05-menu-perfil', 380);
    await clic(p, { a: 'ir', s: 'economy' }); await espera(2800); await foto(p, '06-planes', 0); await foto(p, '07-planes-lurs', 760); await foto(p, '08-planes-mas', -1);
    if (ids[0]) { await clic(p, { a: 'abrir', id: ids[0] }); await espera(3000); await foto(p, '09-publicacion-mas', -1); }
    await clic(p, { a: 'mi-perfil' }); await espera(2500);
    await p.evaluate(() => [...document.querySelectorAll('#v3app [data-a]')].find(b => /Editar perfil/i.test(b.textContent))?.click()); await espera(2500); await foto(p, '10-editar-perfil');
    informe.push({ nombre: 'cuenta', ...log });
    await p.close();
    ({ p, log } = await abrir(ctx));
    await clic(p, { a: 'eco2', k: 'planes' }); await espera(3000);
    await p.evaluate(() => document.querySelector('[data-a="pl-sel"]')?.click()); await espera(700);
    await p.evaluate(() => document.querySelector('[data-a="pl-pagar"]')?.click()); await espera(9000);
    await foto(p, '11-pago-9s', 0);
    await espera(14000);
    await p.evaluate(() => document.querySelector('[data-ugp="tarjeta"]')?.scrollIntoView({ block: 'start' })); await espera(800);
    await p.screenshot({ path: `${OUT}/12-pago-23s.jpg`, type: 'jpeg', quality: 80 });
    informe.push({ nombre: 'pago', ...log, mp: await p.evaluate(() => ({ listo: !!document.querySelector('[data-mp-ready]'), error: document.querySelector('[data-ugp="tarjeta"]')?.dataset.mpError || null, msg: (document.querySelector('[data-ugp="tarjeta"] .ugp-msg') || {}).textContent || null })) });
    await p.close();
  });
  // Barrido: cada pantalla principal, con sus errores
  await paso('barrido', async () => {
    const ctx = await contexto('mensual');
    const pantallas = [['explorar', { a: 'ir', s: 'explore' }], ['blog', { a: 'ir', s: 'blog' }], ['video', { a: 'ir', s: 'video' }], ['herramientas', { a: 'ir', s: 'tools' }], ['ajustes', { a: 'ajustes' }],
      ['notificaciones', { a: 'notificaciones' }], ['favoritos', { a: 'favoritos' }], ['mis-premium', { a: 'eco2', k: 'mi-premium' }], ['misiones', { a: 'eco2', k: 'misiones' }], ['referidos', { a: 'eco2', k: 'referidos' }],
      ['rendimiento', { a: 'eco2', k: 'rendimiento' }], ['movimientos', { a: 'movimientos' }], ['recargar', { a: 'recargar' }], ['ayuda', { a: 'desc', k: 'ayuda' }], ['mi-perfil', { a: 'mi-perfil' }], ['business', { a: 'ir', s: 'business' }]];
    for (const [n, a] of pantallas) {
      const { p, log } = await abrir(ctx);
      await clic(p, a).catch(e => log.errores.push('clic: ' + e.message));
      await espera(3200);
      await p.screenshot({ path: `${OUT}/b-${n}.jpg`, type: 'jpeg', quality: 60 });
      const vacia = await p.evaluate(() => { const m = document.querySelector('#v3app main.v3-scr'); return m ? m.innerText.trim().length : -1; });
      informe.push({ barrido: n, v3: await p.evaluate(() => document.documentElement.dataset.v3 || null), texto: vacia, ...log });
      await p.close();
    }
    // Publicación: reseñas, comentarios, compatibilidad, apoyar y reportar
    for (const [n, a] of [['resenas', { a: 'pg', p: 'resenas' }], ['comentarios', { a: 'pg', p: 'comentarios' }], ['compat', { a: 'compat' }], ['apoyar', { a: 'apoyar' }], ['reportar', { a: 'reportar' }], ['caido', { a: 'caido' }]]) {
      if (!ids[1]) break;
      const { p, log } = await abrir(ctx);
      await clic(p, { a: 'abrir', id: ids[1] }); await espera(2500);
      await clic(p, a); await espera(2800);
      await p.screenshot({ path: `${OUT}/b-pub-${n}.jpg`, type: 'jpeg', quality: 60 });
      informe.push({ barrido: 'pub-' + n, ...log });
      await p.close();
    }
  });
  await paso('navegacion', async () => {
    const ctx = await contexto('mensual');
    const { p, log } = await abrir(ctx);
    const pasos = [];
    const estado = async n => { await espera(1400); const e = await p.evaluate(() => ({ v3: document.documentElement.dataset.v3, kick: [...document.querySelectorAll('#v3app main.v3-scr span')].find(x => /letter-spacing: ?\.42em/.test(x.getAttribute('style') || ''))?.textContent || '', h1: (document.querySelector('#v3app main.v3-scr h1') || {}).textContent || '' })); pasos.push({ n, ...e }); return e; };
    const atras = async n => { await p.evaluate(() => history.back()); return estado(n); };
    const flecha = async n => { await p.evaluate(() => document.querySelector('#v3app main.v3-scr [data-a="volver"], #v3app main.v3-scr [data-a="cerrar"]')?.click()); return estado(n); };
    await clic(p, { a: 'perfil' }); await estado('perfil');
    await clic(p, { a: 'ir', s: 'economy' }); await estado('planes');
    await atras('atrás → perfil'); await atras('atrás → inicio');
    if (ids[0]) {
      await clic(p, { a: 'abrir', id: ids[0] }); await estado('publicación');
      await clic(p, { a: 'pg', p: 'resenas' }); await estado('reseñas');
      await flecha('flecha → publicación'); await flecha('cerrar → inicio');
    }
    await clic(p, { a: 'mis-pub' }); await estado('mis publicaciones');
    if (propiasIds[1]) {
      await clic(p, { a: 'mp-ir', k: 'gestionar', id: propiasIds[1] }); await estado('gestionar');
      await clic(p, { a: 'mp-ir', k: 'editar', id: propiasIds[1] }); await estado('editar rechazada'); await foto(p, '13-editar-rechazada');
      await atras('atrás → gestionar'); await flecha('flecha → mis publicaciones'); await atras('atrás → inicio');
    }
    await clic(p, { a: 'publicar' }); await estado('publicar 1');
    await clic(p, { a: 'pub-cat', k: 'Juego' }); await estado('publicar 2'); await foto(p, '14-publicar-paso2');
    await clic(p, { a: 'pub-atras' }); await estado('botón atrás → categoría');
    await clic(p, { a: 'pub-cat', k: 'Mod' }); await estado('otra categoría');
    await atras('atrás del celular → categoría'); await flecha('flecha → inicio');
    await clic(p, { a: 'publicar' }); await estado('reabrir publicar (debe empezar de cero)');
    informe.push({ nombre: 'navegacion', pasos, ...log });
    await atras('salir');
    if (propiasIds[0]) {
      await clic(p, { a: 'abrir', id: propiasIds[0] }); await espera(2500); await foto(p, '17-ficha-propia', -1);
      await clic(p, { a: 'mp-gestionar', id: propiasIds[0] }); await espera(2500); await foto(p, '18-gestionar');
      const resp = p.waitForResponse(r => r.request().method() === 'DELETE', { timeout: 12000 }).catch(() => null);
      await clic(p, { a: 'mp-eliminar' }); await espera(900);
      await p.screenshot({ path: `${OUT}/15-eliminar-confirmar.jpg`, type: 'jpeg', quality: 80 });
      const visible = await p.evaluate(() => { const c = document.getElementById('custom-confirm'); if (!c) return 'no existe'; const r = c.getBoundingClientRect(), cs = getComputedStyle(c), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { show: c.classList.contains('show'), vis: cs.visibility, disp: cs.display, z: cs.zIndex, encima: top ? (top.closest('#custom-confirm') ? 'confirm' : (top.id || String(top.className)).slice(0, 60)) : null }; });
      await p.evaluate(() => document.getElementById('cc-ok')?.click());
      const r = await resp; await espera(2000);
      await p.screenshot({ path: `${OUT}/16-eliminar-despues.jpg`, type: 'jpeg', quality: 80 });
      informe.push({ nombre: 'eliminar', confirm: visible, delete: r ? `${r.status()} ${await r.text().catch(() => '')}`.slice(0, 200) : 'sin petición', ...log });
    }
    await p.close();
  });
  await paso('chats', async () => {
    const ctx = await contexto('mensual');
    const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(String(e.message || e).slice(0, 200)));
    await p.goto(S.url + '/public/chats.html?usuario=estudiante', { waitUntil: 'domcontentloaded' }); await espera(4500);
    await p.screenshot({ path: `${OUT}/19-chat-cerrado.jpg`, type: 'jpeg', quality: 80 });
    await p.click('#v3c-mas').catch(e => errores.push('clic: ' + e.message)); await espera(700);
    await p.screenshot({ path: `${OUT}/20-chat-opciones.jpg`, type: 'jpeg', quality: 80 });
    informe.push({ nombre: 'chats', errores, abierto: await p.evaluate(() => document.getElementById('v3c-acc')?.classList.contains('abierto')) });
    await p.close();
  });
  fs.writeFileSync(`${OUT}/informe.json`, JSON.stringify(informe, null, 1));
  await browser.close(); await S.cerrar(); process.exit(0);
})();
