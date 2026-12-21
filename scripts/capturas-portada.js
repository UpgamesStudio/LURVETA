// Temporal: portada de la rama (video sin la escena de Racing) en celular y escritorio, más un clip en celular
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const OUT = path.resolve('capturas'); fs.mkdirSync(OUT, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const { servirRaiz } = require(path.resolve('pr', 'test/real/util.js'));
  const web = await servirRaiz(path.resolve('pr'));
  for (const [disp, opts] of [['celular', { ...devices['Pixel 7'] }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext({ ...opts, serviceWorkers: 'block', ...(disp === 'celular' ? { recordVideo: { dir: OUT, size: { width: 412, height: 915 } } } : {}) });
    await ctx.route(/api\.lurveta\.com|localhost:3000/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
    const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(e.message));
    await p.goto(web.url + '/', { waitUntil: 'domcontentloaded' });
    let t0 = 0;
    for (const t of [1500, 4000, 7500, 11000, 19000]) { await espera(t - t0); t0 = t; await p.screenshot({ path: path.join(OUT, `${disp}-${t}.jpg`), type: 'jpeg', quality: 72 }); }
    const est = await p.evaluate(() => { const v = document.querySelector('.v3l-video'); return v ? { t: v.currentTime, pausado: v.paused, fuente: v.currentSrc.split('/').pop(), clase: v.closest('.v3l-hero-arte').className } : null; });
    console.log('rama', disp, JSON.stringify(est), 'errores', JSON.stringify(errores));
    await ctx.close();
  }
  web.cerrar(); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
