// Temporal: la portada de producción (lurveta.com) en celular y escritorio, con el video reproduciéndose
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const OUT = path.resolve('capturas'); fs.mkdirSync(OUT, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  for (const [disp, opts] of [['celular', { ...devices['Pixel 7'] }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext({ ...opts });
    const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(e.message));
    await p.goto('https://lurveta.com/', { waitUntil: 'domcontentloaded' });
    for (const t of [3000, 9000]) { await espera(t === 3000 ? 3000 : 6000); await p.screenshot({ path: path.join(OUT, `prod-${disp}-${t / 1000}s.jpg`), type: 'jpeg', quality: 72 }); }
    const est = await p.evaluate(() => { const v = document.querySelector('.v3l-video'); return v ? { t: v.currentTime, pausado: v.paused, fuente: v.currentSrc.split('/').pop(), clase: v.closest('.v3l-hero-arte').className, loop: v.loop } : null; });
    console.log('prod', disp, JSON.stringify(est), 'errores', JSON.stringify(errores));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
