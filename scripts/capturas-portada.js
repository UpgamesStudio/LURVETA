// Temporal: portada antes (main) y después (video de fondo) en celular y escritorio, más un clip corto en celular
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const OUT = path.resolve('capturas'); fs.mkdirSync(OUT, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  for (const [nombre, dir] of [['antes', 'main'], ['despues', 'pr']]) {
    const { servirRaiz } = require(path.resolve(dir, 'test/real/util.js'));
    const web = await servirRaiz(path.resolve(dir));
    for (const [disp, opts] of [['celular', { ...devices['Pixel 7'] }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
      const ctx = await b.newContext({ ...opts, serviceWorkers: 'block', ...(nombre === 'despues' && disp === 'celular' ? { recordVideo: { dir: OUT, size: { width: 412, height: 915 } } } : {}) });
      await ctx.route(/api\.lurveta\.com|localhost:3000/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
      const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(e.message));
      const medios = []; p.on('response', r => { if (/hero\.(webm|mp4)|poster/.test(r.url())) medios.push(`${r.status()} ${r.url().split('/').pop()} ${r.headers()['content-length'] || ''}`); });
      await p.goto(web.url + '/', { waitUntil: 'domcontentloaded' });
      const tiempos = disp === 'celular' ? [800, 2500, 7000, 12000, 17000, 23000] : [800, 9000, 24000];
      let t0 = 0;
      for (const t of tiempos) { await espera(t - t0); t0 = t; await p.screenshot({ path: path.join(OUT, `${nombre}-${disp}-${String(t / 1000).padStart(4, '0')}s.jpg`), type: 'jpeg', quality: 72 }); }
      const est = await p.evaluate(() => { const v = document.querySelector('.v3l-video'); return v ? { t: v.currentTime, pausado: v.paused, fuente: v.currentSrc.split('/').pop(), clase: v.closest('.v3l-hero-arte').className } : null; });
      console.log(nombre, disp, JSON.stringify(est), 'medios', JSON.stringify(medios), 'errores', JSON.stringify(errores));
      await ctx.close();
    }
    web.cerrar();
  }
  // Con «reducir movimiento»: solo el póster, sin descargar el video
  { const { servirRaiz } = require(path.resolve('pr', 'test/real/util.js')); const web = await servirRaiz(path.resolve('pr'));
    const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', reducedMotion: 'reduce' }); const p = await ctx.newPage(); const medios = [];
    p.on('request', r => { if (/hero\.(webm|mp4)/.test(r.url())) medios.push(r.url()); });
    await p.goto(web.url + '/', { waitUntil: 'domcontentloaded' }); await espera(4000);
    await p.screenshot({ path: path.join(OUT, 'despues-celular-reducir-movimiento.jpg'), type: 'jpeg', quality: 72 });
    console.log('reducir movimiento: pedidos de video', medios.length); await ctx.close(); web.cerrar(); }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
