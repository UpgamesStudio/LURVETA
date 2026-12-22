// TEMPORAL (no se fusiona): captura a tamaño de celular los tableros del rediseño del Inicio.
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '..', 'test', 'real', 'node_modules', 'playwright'));
(async () => {
  const out = process.env.CAPTURAS || '.';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  for (const n of ['main', 'vacio']) {
    const p = await ctx.newPage();
    await p.goto('file://' + path.join(__dirname, n + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(800);
    const f = await p.evaluate(() => [...document.fonts].filter(x => x.status === 'loaded').map(x => x.family + ' ' + x.style + ' ' + x.weight).join(' | '));
    const alto = await p.evaluate(() => { const r = document.body.firstElementChild; let m = 0; r.querySelectorAll('*').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.bottom > m && getComputedStyle(e).position !== 'absolute') m = b.bottom; }); return m; });
    console.log(n, 'fuentes:', f, '| fondo del contenido:', alto);
    await p.screenshot({ path: path.join(out, 'diseno-' + n + '.png') });
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
