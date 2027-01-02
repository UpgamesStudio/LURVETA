const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true });
const reg = [], di = x => { reg.push(x); console.log(x); };
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const uno = async (n, vp, d, zs) => { const p = await b.newPage({ viewport: vp, deviceScaleFactor: d }); p.on('console', m => di(n + ' ' + m.text())); p.on('pageerror', e => di(n + ' ' + e.message)); await p.goto('file://' + dir + '/index.html'); await p.waitForFunction('window.listo'); for (const z of zs) { const ms = await p.evaluate(z => { const t = performance.now(); P.reloj(3 + z); P.z = z; P.pinta(); document.getElementById('c').getContext('webgl2').finish(); return performance.now() - t; }, z); await p.screenshot({ path: `${sale}/${n}-${z.toFixed(2)}.jpg`, type: 'jpeg', quality: 88 }); } };
  const S = process.env.PASOS ? process.env.PASOS.split(',').map(Number) : [0, .25, .5, .65, .75, .85, 1, 1.4, 1.7, 2, 2.6, 3, 3.6, 4, 4.4, 4.7, 4.85, 5];
  await Promise.all([uno('cel', { width: 391, height: 756 }, 1.5, S), uno('pc', { width: 1440, height: 860 }, 1, S.filter((_, i) => i % 2 === 0))]); fs.writeFileSync(sale + '/salida.txt', reg.join('\n')); await b.close(); })();
