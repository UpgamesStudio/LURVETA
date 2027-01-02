// La portada programada contra el prototipo aprobado: mismas medidas de cada pieza y fotos lado a lado
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true }); const log = [], di = x => { log.push(x); console.log(x); };
const tipos = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon', webm: 'video/webm', mp4: 'video/mp4', woff2: 'font/woff2' };
const s = http.createServer((q, r) => { let u = q.url.split('?')[0]; if (u.endsWith('/')) u += 'index.html'; const f = path.join(raiz, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { if (!/^\/(errores|m)\//.test(u)) di('404 ' + u); r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[f.split('.').pop()] || 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); });
const V = { cel: { viewport: { width: 391, height: 756 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, pc: { viewport: { width: 1440, height: 860 } } };
(async () => {
  await new Promise(k => s.listen(0, k)); const url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), v = fs.readFileSync('CASOS', 'utf8').trim(), M = {};
  const c = await b.newContext({ locale: 'es-CO', serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => di('ERROR ' + e.message));
  if (v === 'claro') await p.addInitScript(() => localStorage.setItem('ug_modo', 'claro'));
  for (const h of ['hoy', 'proximamente']) { await p.goto('about:blank'); await p.goto(url + 'lurveta-new/#' + h, { waitUntil: 'load' }); await p.waitForTimeout(2500); for (let y = 0; y < 5000; y += 500) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(120); } await p.screenshot({ path: `${sale}/${h}.png`, fullPage: true }); }
  fs.writeFileSync(`${sale}/salida.txt`, log.join('\n')); await b.close(); s.close();
})();
