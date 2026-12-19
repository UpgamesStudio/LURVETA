/* Capturas del rediseño v3 en tamaño móvil (390×844), para revisar el diseño en CI.
   · App (biblioteca, perfil, economía, ficha, publicar…): servidor real local con MongoDB en memoria
     (scripts/academy-local.js) y publicaciones copiadas del catálogo público con GET. Nada se escribe en producción.
   · Portada (index.html) y acceso: archivos estáticos; la API real solo se consulta con GET. */
'use strict';
const { chromium } = require('playwright'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const OUT = 'v3-capturas', RAIZ = path.join(__dirname, '..');
const espera = ms => new Promise(r => setTimeout(r, ms));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' };

function estatico(puerto) {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(RAIZ, path.normalize(f));
      if (!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
    });
    s.listen(puerto, '127.0.0.1', () => ok(s));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const informe = [];
  const { levantar } = require('./academy-local');
  const S = await levantar({ silencioso: true, puerto: 10090 });
  // Publicaciones reales (solo lectura del catálogo público) en la base local
  try {
    const r = await fetch('https://api.lurveta.com/items', { headers: { Origin: 'https://lurveta.com' } });
    const j = await r.json(); const lista = Array.isArray(j) ? j : (j.items || j.data || []);
    const mongoose = require('mongoose'); await mongoose.connect(S.uri);
    const docs = lista.slice(0, 60).map(i => ({ ...i, _id: new mongoose.Types.ObjectId(String(i._id)), status: 'aprobado', linkStatus: 'online', link: 'https://www.mediafire.com/file/ejemplo', createdAt: new Date(i.createdAt || Date.now()), updatedAt: new Date() }));
    if (docs.length) await mongoose.connection.collection('juegos').insertMany(docs, { ordered: false }).catch(() => {});
    await mongoose.disconnect();
    informe.push({ semilla: docs.length });
  } catch (e) { informe.push({ semilla: 0, error: String(e).slice(0, 200) }); }
  const web = await estatico(8765);
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lurveta.test 127.0.0.1'] });
  const LOCAL = S.url, EST = 'http://lurveta.test:8765';

  async function contexto(modo, token, usuario, userAgent) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-CO', ...(userAgent ? { userAgent } : {}) });
    await ctx.addInitScript(([m, t, u]) => { try { localStorage.setItem('ug_modo', m); if (t) { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); } } catch (_) {} }, [modo, token || '', usuario || '']);
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === 'lurveta.test') return r.continue();
      if (u.hostname === 'api.lurveta.com') {
        const cors = { 'access-control-allow-origin': EST, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': r.request().headers()['access-control-request-headers'] || 'content-type, authorization' };
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
        if (r.request().method() !== 'GET') return r.abort();
        try { const res = await r.fetch({ timeout: 15000 }); return r.fulfill({ status: res.status(), body: await res.body(), headers: { 'content-type': res.headers()['content-type'] || 'application/json', ...cors } }); } catch (_) { return r.abort(); }
      }
      if (['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.jsdelivr.net', 'res.cloudinary.com', 'i.ytimg.com', 'img.youtube.com'].includes(u.hostname)) return r.continue();
      return r.abort();
    });
    return ctx;
  }
  async function foto(ctx, nombre, url, { completa = false, antes = null, ms = 3500 } = {}) {
    const p = await ctx.newPage(); const errores = [];
    p.on('pageerror', e => errores.push(String(e.message || e).slice(0, 300)));
    try {
      await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await espera(ms);
      if (antes) { await antes(p); await espera(1400); }
      if (completa) { const alto = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < alto; y += 600) { await p.evaluate(v => scrollTo(0, v), y); await espera(120); } await p.evaluate(() => scrollTo(0, 0)); await espera(500); }
      const info = await p.evaluate(() => ({ titulo: document.title, ancho: document.documentElement.scrollWidth, alto: document.documentElement.scrollHeight, lv3: document.documentElement.classList.contains('lv3') }));
      await p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 70, fullPage: completa, timeout: 20000 });
      informe.push({ nombre, url, ...info, errores });
    } catch (e) { informe.push({ nombre, url, error: String(e).slice(0, 300), errores }); }
    await p.close();
  }
  const tocar = sel => async p => { const l = p.locator(sel).first(); if (await l.count()) await l.click({ timeout: 5000 }).catch(() => {}); };
  const B = LOCAL + '/public/biblioteca.html';

  for (const modo of ['oscuro', 'claro']) {
    const inv = await contexto(modo);
    await foto(inv, `landing-${modo}`, EST + '/index.html', { completa: true });
    await foto(inv, `login-${modo}`, LOCAL + '/login.html');
    await foto(inv, `inicio-${modo}`, B);
    { const real = await contexto(modo, '', '', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
      await foto(real, `banner-legal-${modo}`, B); await real.close(); }
    if (modo === 'oscuro') {
      await foto(inv, `inicio-largo-${modo}`, B, { completa: true });
      await foto(inv, `explorar-${modo}`, B, { antes: tocar('.v3-tabs [data-v3-tab="explorar"]') });
      await foto(inv, `ficha-${modo}`, B, { antes: tocar('#output .r2-card, #output .game-tile') });
      await foto(inv, `nexa-${modo}`, B, { antes: async p => { await p.fill('#v3-nx-q', 'juegos de carreras para android'); await p.press('#v3-nx-q', 'Enter'); } });
      await foto(inv, `perfil-invitado-${modo}`, B, { antes: tocar('#bottom-nav .nav-tab[data-tab="profile"]') });
      await foto(inv, `blogs-${modo}`, B, { antes: tocar('#bottom-nav .nav-tab[data-tab="new"]') });
      for (const [n, r] of [['blog', '/public/blog.html'], ['chats', '/public/chats.html'], ['live', '/public/live.html'], ['business', '/public/business.html'], ['academy', '/public/academy.html'], ['terminos', '/public/terminos_condiciones.html'], ['404', '/404.html']])
        await foto(inv, `${n}-${modo}`, (n === '404' ? EST : LOCAL) + r);
    }
    await inv.close();
    const yo = await contexto(modo, S.tokens.estudiante, 'estudiante');
    await foto(yo, `inicio-sesion-${modo}`, B);
    await foto(yo, `perfil-${modo}`, B + '?tab=perfil', { completa: modo === 'oscuro' });
    if (modo === 'oscuro') {
      await foto(yo, `economia-${modo}`, B + '?lv=upcoins', { completa: true });
      const aPublicar = async p => {
        await p.evaluate(() => window.switchTab && switchTab('upload')); await espera(1200);
        const pro = p.locator('dialog[open] input[value="business"]');
        if (await pro.count()) { await pro.check({ force: true }).catch(() => {}); await p.locator('dialog[open] .lvb-pri').click({ timeout: 5000 }).catch(() => {}); await espera(1800); await p.evaluate(() => window.switchTab && switchTab('upload')); }
      };
      await foto(yo, `publicar-${modo}`, B, { antes: aPublicar });
      await foto(yo, `publicar-alojar-${modo}`, B, { antes: async p => { await aPublicar(p); await p.evaluate(() => window.UGPublicar && UGPublicar.ir(3, false)); await espera(700); const r = p.locator('.v3-aloj [role="radio"]').first(); if (await r.count()) { await r.scrollIntoViewIfNeeded().catch(() => {}); await r.click({ timeout: 5000 }).catch(() => {}); await p.evaluate(() => document.getElementById('v3-aloj-lurveta')?.scrollIntoView({ block: 'center' })); } } });
      await foto(yo, `ajustes-${modo}`, B + '?lv=ajustes');
    }
    await yo.close();
  }
  // Diagnóstico: qué hay bajo el toque que usan las pruebas reales sobre la tarjeta destacada
  for (const [nombre, sesion] of [['toque-invitado', false], ['toque-sesion', true]]) {
    const ctx = sesion ? await contexto('oscuro', S.tokens.estudiante, 'estudiante') : await contexto('oscuro');
    const p = await ctx.newPage(); const info = { nombre };
    try {
      await p.goto(B, { waitUntil: 'domcontentloaded' }); await espera(3500);
      if (!sesion) { await p.locator('.r2-cat[data-cat="Juego"]').tap().catch(e => info.errCat = String(e).slice(0, 200)); await espera(400); await p.evaluate(() => scrollTo({ top: 150, behavior: 'instant' })); await espera(300); }
      info.geo = await p.evaluate(() => { const c = document.querySelector('.r2-sec-dest .r2-card .r2-cover'); if (!c) return 'sin tarjeta'; const r = c.getBoundingClientRect(); const x = r.left + r.width / 2 - 40, y = r.top + r.height / 2 - 10; const e = document.elementFromPoint(x, y); return { r: [r.left, r.top, r.width, r.height].map(Math.round), x: Math.round(x), y: Math.round(y), bajo: e ? e.outerHTML.slice(0, 200) : null, secDest: getComputedStyle(document.querySelector('.r2-sec-dest')).display }; });
      if (info.geo && info.geo.x !== undefined) { await p.touchscreen.tap(info.geo.x, info.geo.y); await espera(1200); info.tras = await p.evaluate(() => ({ url: location.href, abierta: document.getElementById('detail-sheet')?.classList.contains('open') })).catch(e => String(e).slice(0, 200)); }
      await p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 70 });
    } catch (e) { info.error = String(e).slice(0, 300); }
    informe.push(info); await ctx.close();
  }
  fs.writeFileSync(`${OUT}/informe.json`, JSON.stringify(informe, null, 2));
  console.log(JSON.stringify(informe, null, 1));
  await browser.close(); web.close(); await S.cerrar();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
