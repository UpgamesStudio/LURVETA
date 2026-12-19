/* Capturas de solo lectura del rediseño v3 en tamaño móvil (390×844).
   La API real solo se consulta con GET; cualquier otra petición a la API se corta. */
'use strict';
const { chromium } = require('playwright'), fs = require('node:fs');
const BASE = process.env.V3_BASE || 'http://127.0.0.1:8765/';
const OUT = 'v3-capturas';
const rutas = [
  ['landing', 'index.html', true],
  ['login', 'login.html', false],
  ['inicio', 'public/biblioteca.html', false],
  ['inicio-largo', 'public/biblioteca.html', true],
  ['explorar', 'public/biblioteca.html?v3=explorar', true],
  ['perfil', 'public/biblioteca.html?tab=perfil', false],
  ['blogs', 'public/biblioteca.html?tab=new', false],
  ['blog', 'public/blog.html', false],
  ['chats', 'public/chats.html', false],
  ['live', 'public/live.html', false],
  ['business', 'public/business.html', false],
  ['academy', 'public/academy.html', false],
  ['terminos', 'public/terminos_condiciones.html', false],
  ['privacidad', 'public/politica-privacidad.html', false],
  ['404', '404.html', false],
];
(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const informe = [];
  for (const modo of (process.env.V3_MODOS || 'oscuro').split(',')) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-CO' });
    await ctx.addInitScript(m => { try { localStorage.setItem('ug_modo', m); } catch (_) {} }, modo);
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1') return r.continue();
      if (u.hostname === 'api.lurveta.com') {
        if (r.request().method() !== 'GET') return r.abort();
        try { const res = await r.fetch({ timeout: 15000 }); return r.fulfill({ response: res, headers: { ...res.headers(), 'access-control-allow-origin': new URL(BASE).origin, 'access-control-allow-credentials': 'true' } }); } catch (_) { return r.abort(); }
      }
      if (['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.jsdelivr.net', 'res.cloudinary.com', 'i.ytimg.com', 'img.youtube.com'].includes(u.hostname)) return r.continue();
      return r.abort();
    });
    for (const [nombre, ruta, completa] of rutas) {
      const p = await ctx.newPage(); const errores = [];
      p.on('pageerror', e => errores.push(String(e.message || e).slice(0, 300)));
      try {
        await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await p.waitForTimeout(4500);
        const info = await p.evaluate(() => ({ titulo: document.title, ancho: document.documentElement.scrollWidth, vista: innerWidth, alto: document.documentElement.scrollHeight }));
        await p.screenshot({ path: `${OUT}/${nombre}-${modo}.jpg`, type: 'jpeg', quality: 70, fullPage: !!completa, timeout: 20000 });
        informe.push({ nombre, ruta, modo, ...info, errores });
      } catch (e) { informe.push({ nombre, ruta, modo, error: String(e).slice(0, 300), errores }); }
      await p.close();
    }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/informe.json`, JSON.stringify(informe, null, 2));
  console.log(JSON.stringify(informe, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
