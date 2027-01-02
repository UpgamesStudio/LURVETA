const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true }); const reg = [], di = x => { reg.push(x); console.log(x); };
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 2 }); p.on('console', m => di(m.text())); p.on('pageerror', e => di(e.message)); await p.goto('file://' + dir + '/index.html'); await p.waitForFunction('window.listo');
  for (const z of [3, 3.1, 3.2]) { await p.evaluate(z => { P.tam(2); P.reloj(30); P.z = z; P.pinta(); }, z); await p.screenshot({ path: `${sale}/z_${z}.jpg`, type: 'jpeg', quality: 97 }); }
  await p.evaluate(() => { window.g = null; }); for (const v of [[.3, .55, .52, 0], [.42, .62, .52, 0], [.1, .5, .52, 0]]) { await p.evaluate(v => { const c = document.createElement('canvas'); c.id = 'n'; document.querySelector('canvas').replaceWith(c); window.N = Puertas(c, () => v); return N.lista.then(() => { N.tam(2); N.reloj(30); N.pinta(); }); }, v); await p.screenshot({ path: `${sale}/n_${v.join('_')}.jpg`, type: 'jpeg', quality: 97 }); }
  fs.writeFileSync(sale + '/salida.txt', reg.join('\n')); await b.close(); })();
