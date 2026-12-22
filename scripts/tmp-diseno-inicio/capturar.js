// TEMPORAL (no se fusiona): captura a tamaño de celular los tableros del rediseño del Inicio.
// Las animaciones se pausan y se llevan a un instante fijo, así cada cuadro sale igual en cada corrida.
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'test', 'real', 'node_modules', 'playwright'));
const ir = (p, t) => p.evaluate(ms => { document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; }); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
(async () => {
  const out = process.env.CAPTURAS || '.';
  const b = await chromium.launch();
  const abrir = async (ctx, n) => {
    const p = await ctx.newPage();
    await p.goto('file://' + path.join(__dirname, n + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(600);
    return p;
  };
  const nitido = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  for (const n of ['main', 'vacio']) {
    const p = await abrir(nitido, n);
    console.log(n, 'animaciones:', await p.evaluate(() => document.getAnimations().length));
    await ir(p, 3300);
    await p.screenshot({ path: path.join(out, 'diseno-' + n + '.png') });
    await p.close();
  }
  // Cuadros para la animación (entrada con fundido y un ciclo de luz), cada 100 ms
  const video = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 });
  const p = await abrir(video, 'main');
  fs.mkdirSync(path.join(out, 'cuadros'), { recursive: true });
  let k = 0;
  for (let t = 0; t <= 9100; t += 100) {
    await ir(p, t);
    await p.screenshot({ path: path.join(out, 'cuadros', String(k++).padStart(3, '0') + '.jpg'), type: 'jpeg', quality: 82 });
  }
  console.log('cuadros:', k);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
