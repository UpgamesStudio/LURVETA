// Temporal: capturas en celular de la rama del PR de la auditoría, con datos reales de producción (solo lectura, sin sesión)
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const { servirRaiz } = require(path.resolve(process.argv[2], 'test/real/util.js'));
const OUT = path.resolve('capturas'); fs.mkdirSync(OUT, { recursive: true });
const API = 'https://api.lurveta.com';
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const web = await servirRaiz(path.resolve(process.argv[2]));
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('lv3app', '1');
    localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.1-P4.7', f: new Date().toISOString() })); } catch (_) {} });
  await ctx.route('**/*', async r => {
    const q = r.request(); let u = new URL(q.url());
    // En 127.0.0.1 la web llama a la API en su mismo origen (modo local): se envía a producción
    const local = u.origin === web.url && u.pathname !== '/' && !u.pathname.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(u.pathname);
    if (local || /^https?:\/\/localhost:3000$/.test(u.origin)) u = new URL(API + u.pathname + u.search);
    if (u.origin === API) {
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': web.url, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST' } });
      if (q.method() !== 'GET') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': web.url } });   // nada se escribe en producción
      try { const res = await r.fetch({ url: u.href, headers: { ...q.headers(), origin: 'https://lurveta.com' } }); const h = { ...res.headers(), 'access-control-allow-origin': web.url, 'access-control-allow-credentials': 'true' }; delete h['content-encoding']; delete h['content-length']; delete h['transfer-encoding']; if (res.status() >= 400) console.log('API', res.status(), u.pathname); return r.fulfill({ status: res.status(), headers: h, body: await res.body() }); }
      catch (e) { console.log('API falló', u.pathname, e.message); return r.abort(); }
    }
    return r.continue();
  });
  const p = await ctx.newPage();
  p.on('request', q => { if (/\/items|search/.test(q.url())) console.log('REQ', q.url().slice(0, 120)); });
  const errores = []; p.on('pageerror', e => errores.push(e.message));
  const foto = async n => { await p.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 70 }); console.log('captura', n); };
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(6000);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  await foto('01-inicio');
  await p.locator('#v3app [data-a="ir"][data-s="explore"]').first().click(); await espera(2500); await foto('02-explorar');
  await p.locator('#v3app [data-a="cat"][data-k="Mod"]').click().catch(() => {}); await espera(800); await foto('03-explorar-mods');
  await p.evaluate(() => { const l = [...document.querySelectorAll('#v3-catalogo [data-a="abrir"]')]; const z = l.find(x => /zomboid/i.test(x.textContent)) || l[0]; if (z) { z.scrollIntoView({ block: 'center' }); setTimeout(() => z.click(), 300); } });
  await espera(900); await foto('04-publicacion-al-abrir'); await espera(2500); await foto('05-publicacion');
  await p.goBack(); await espera(1500); await foto('06-atras-explorar');
  await p.evaluate(() => window.LurvetaV3.ir('economy')); await espera(1500); await foto('07-planes-sin-sesion');
  await p.goto(`${web.url}/public/biblioteca.html?id=698fa0c20570f431e283ae6b`, { waitUntil: 'domcontentloaded' }); await espera(7000);
  await p.evaluate(() => document.getElementById('preloader')?.remove()); await foto('08-publicacion-enlace');
  console.log('ERRORES', JSON.stringify(errores));
  await b.close(); web.cerrar();
})().catch(e => { console.error(e); process.exit(1); });
