const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true });
const tipos = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', jpg: 'image/jpeg', webm: 'video/webm', mp4: 'video/mp4', woff2: 'font/woff2' };
const s = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } const n = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), h = { 'content-type': tipos[f.split('.').pop()], 'accept-ranges': 'bytes' }; if (m) { const a = +m[1], b = m[2] ? +m[2] : n - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${n}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(r); } else { r.writeHead(200, { ...h, 'content-length': n }); fs.createReadStream(f).pipe(r); } });
const log = []; const di = x => { log.push(x); console.log(x); };
(async () => {
  await new Promise(k => s.listen(0, k)); const url = `http://127.0.0.1:${s.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const caso = async (n, o) => { const c = await b.newContext({ locale: 'es-CO', ...o }), p = await c.newPage(); p.on('pageerror', e => di(`${n} ERROR ${e.message}`)); p.on('console', m => m.type() === 'error' && di(`${n} consola ${m.text()}`)); p.on('requestfailed', q => di(`${n} fallo ${q.url().slice(-40)} ${q.failure().errorText}`));
    await p.goto(url); await p.waitForTimeout(3500); let k = 0; const foto = async x => { await p.screenshot({ path: `${sale}/${n}-${String(k++).padStart(2, '0')}-${x}.jpg`, type: 'jpeg', quality: 84 }); };
    await foto('entrada'); await p.click('[data-pronto]'); await p.waitForTimeout(500); await foto('pronto');
    for (let i = 1; i < 8; i++) { await p.evaluate(i => window.__casa.ir(i), i); await p.waitForTimeout(1100); if (i === 1) await foto('camino'); await p.waitForFunction(() => document.querySelector('.sala.ve') && document.querySelector('.v-casa').paused, null, { timeout: 16000 }).catch(() => di(n + ' sala ' + i + ' no llegó')); await p.waitForTimeout(900); await foto('sala' + i); }
    di(`${n} video ${await p.evaluate(() => { const v = document.querySelector('.v-casa'); return [v.currentSrc.slice(-9), v.currentTime, v.readyState, v.error && v.error.message].join(' '); })}`);
    for (const [sel, x] of [['#crear', 'crear'], ['#ganar', 'ganar'], ['#confianza', 'confianza'], ['#preguntas', 'preguntas'], ['#entrar', 'noche']]) {
      await p.evaluate(s => document.querySelector(s).scrollIntoView({ behavior: 'instant' }), sel); await p.waitForTimeout(2600); await foto(x);
      if (x === 'crear') { if (n === 'celular') { await p.mouse.wheel(0, 330); await p.waitForTimeout(500); } for (const i of [1, 2, 3]) { await p.evaluate(i => window.__casa.elegir(i), i); await p.waitForTimeout(2600); await foto('mundo' + i); } }
      if (x === 'ganar' && n === 'celular') { await p.evaluate(() => scrollBy({ top: 560, behavior: 'instant' })); await p.waitForTimeout(600); await foto('ganar2'); }
    }
    await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await p.waitForTimeout(2200); await foto('final');
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.click('#abre'); await p.waitForTimeout(700); await foto('menu');
    di(`${n} ancho ${await p.evaluate(() => document.documentElement.scrollWidth + '/' + innerWidth)} alto ${await p.evaluate(() => document.documentElement.scrollHeight)}`);
    di(`${n} fuera ${await p.evaluate(() => [...document.querySelectorAll('main *:not(canvas):not(video):not(img)')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 2 || r.left < -2) && !e.closest('.riel-in'); }).slice(0, 6).map(e => e.tagName + '.' + e.className).join(' '))}`);
    await c.close(); };
  const R = await Promise.allSettled([caso('celular', { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), caso('computador', { viewport: { width: 1440, height: 860 } }), caso('chico', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true })]);
  R.forEach(r => r.reason && di('CASO ' + r.reason.message)); fs.writeFileSync(`${sale}/salida.txt`, log.join('\n')); await b.close(); s.close();
})();
