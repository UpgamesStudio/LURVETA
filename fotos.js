const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true });
const tipos = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', jpg: 'image/jpeg', webm: 'video/webm', mp4: 'video/mp4', woff2: 'font/woff2' };
const s = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } const n = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), h = { 'content-type': tipos[f.split('.').pop()], 'accept-ranges': 'bytes' }; if (m) { const a = +m[1], b = m[2] ? +m[2] : n - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${n}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(r); } else { r.writeHead(200, { ...h, 'content-length': n }); fs.createReadStream(f).pipe(r); } });
const log = []; const di = x => { log.push(x); console.log(x); };
(async () => {
  await new Promise(k => s.listen(0, k)); const url = `http://127.0.0.1:${s.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const caso = async (n, o) => { const c = await b.newContext({ locale: 'es-CO', ...o }), p = await c.newPage(); p.on('pageerror', e => di(`${n} ERROR ${e.message}`)); p.on('console', m => m.type() === 'error' && di(`${n} consola ${m.text()}`)); p.on('requestfailed', q => di(`${n} fallo ${q.url().slice(-40)} ${q.failure().errorText}`));
    await p.goto(url); await p.waitForTimeout(3500); let k = 0; const foto = async x => { await p.screenshot({ path: `${sale}/${n}-${String(k++).padStart(2, '0')}-${x}.jpg`, type: 'jpeg', quality: 82 }); };
    const cel = n !== 'computador', H = o.viewport.height; await foto('entrada');
    if (o.reducedMotion) { await p.evaluate(() => window.__casa.ir(3)); await p.waitForTimeout(1500); await foto('sala3'); }
    else if (n !== 'chico') for (let i = 1; i < 8; i++) { await p.evaluate(i => window.__casa.ir(i), i); await p.waitForTimeout(1300); if (i < 3) await foto('camino' + i); await p.waitForFunction(() => document.querySelector('.salas .sala.ve') && document.querySelector('.v-casa').paused && document.querySelector('.fija.ve'), null, { timeout: 15000 }).catch(() => di(n + ' sala ' + i + ' no llegó')); await p.waitForTimeout(1000); await foto('sala' + i); }
    else { await p.evaluate(() => window.__casa.ir(5)); await p.waitForTimeout(2500); await foto('salto5'); }
    if (n !== 'chico' && !o.reducedMotion) { await p.evaluate(() => window.__casa.ir(0)); await p.waitForTimeout(1500); await foto('vuelta'); }
    const alto = await p.evaluate(() => document.documentElement.scrollHeight), paso = n === 'celular' ? .42 : n === 'computador' ? .5 : .8;
    for (let y = H * paso; y < alto - H + 5; y += H * paso) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(n === 'celular' || n === 'computador' ? 900 : 700); await foto('y' + Math.round(y / H * 100)); }
    await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await p.waitForTimeout(1500); await foto('final');
    if (!o.reducedMotion && n !== 'chico') {
      const en = async s => { await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); scrollTo({ top: scrollY + r.bottom - innerHeight, behavior: 'instant' }); }, s); await p.waitForTimeout(1800); };
      await en('#crear'); for (const i of [1, 3]) { await p.evaluate(i => window.__casa.crear(i), i); await p.waitForTimeout(2200); await foto('crear' + i); }
      await en('#ganar'); await p.waitForTimeout(2500); for (const i of [0, 1, 2]) { await p.evaluate(i => window.__casa.ganar(i), i); await p.waitForTimeout(3000); await foto('ganar' + i); }
      await en('#confianza'); for (const i of [0, 1, 2, 3, 4, 5]) { if (i === 1) { await p.evaluate(() => window.__casa.puerta(1)); await p.waitForTimeout(800); await foto('cruza'); } await p.evaluate(i => window.__casa.puerta(i), i); await p.waitForTimeout(2300); await foto('puerta' + i); }
    }
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(500); await p.click('#abre'); await p.waitForTimeout(700); await foto('menu');
    if (n !== 'chico') {
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      if (n === 'celular') { const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); di(`${n} luz ms por cuadro (CPU 4 veces más lenta) ${await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 60; i++) window.__casa.luz(); return ((performance.now() - t) / 60).toFixed(2); })}`); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
      await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' }); for (const y of [0, .45, 1]) { await p.evaluate(y => scrollTo({ top: y * document.documentElement.scrollHeight, behavior: 'instant' }), y); await p.waitForTimeout(900); di(`${n} axe ${y} ${await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => v.id + ':' + v.nodes.length + ' ' + v.nodes.slice(0, 2).map(x => x.target + ' ' + (x.any[0] ? x.any[0].message.slice(0, 120) : '')).join(' | ')).join('\n   '))}`); }
    }
    di(`${n} cintas ${await p.evaluate(() => [...document.querySelectorAll('.pantalla video')].map(v => [v.readyState, v.currentTime.toFixed(1), v.muted].join('/')).join(' '))}`);
    di(`${n} ancho ${await p.evaluate(() => document.documentElement.scrollWidth + '/' + innerWidth)} alto ${await p.evaluate(() => document.documentElement.scrollHeight)}`);
    di(`${n} fuera ${await p.evaluate(() => [...document.querySelectorAll('main *:not(canvas):not(video):not(img)')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 2 || r.left < -2) && !e.closest('.riel-in'); }).slice(0, 6).map(e => e.tagName + '.' + e.className).join(' '))}`);
    await c.close(); };
  const R = await Promise.allSettled([caso('celular', { viewport: { width: 390, height: 755 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), caso('computador', { viewport: { width: 1440, height: 860 } }), caso('chico', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }), caso('calma', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })]);
  R.forEach(r => r.reason && di('CASO ' + r.reason.message)); fs.writeFileSync(`${sale}/salida.txt`, log.join('\n')); await b.close(); s.close();
})();
