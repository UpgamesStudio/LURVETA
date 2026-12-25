// Graba las tomas limpias (sin rótulos) en tomas/<v|h>/<id>/ con cuatro navegadores a la vez.
//   node rodar.js v            todas          node rodar.js v a1,b1      solo esas
//   PRUEBA=3 node rodar.js v   tres cuadros por toma, pequeños, en previas/
const estudio = require('./estudio.js'), fs = require('fs'), path = require('path');
const [f = 'v', cuales] = process.argv.slice(2), PRUEBA = +process.env.PRUEBA || 0, N = +process.env.N || 4;
const [w, h] = f === 'v' ? [1080, 1920] : [1920, 1080], k = PRUEBA ? 3 : 1;
(async () => {
  const src = fs.readFileSync(path.join(__dirname, 'tomas.js'), 'utf8').replace(/export const/, 'const') + '\nreturn TOMAS';
  let cola = new Function(src)().map(t => [t.id, t.dur]).filter(([id]) => !cuales || cuales.split(',').includes(id)).sort((a, b) => b[1] - a[1]);
  const t0 = Date.now(), dir = path.join(__dirname, PRUEBA ? 'previas' : 'tomas', f);
  await Promise.all(Array.from({ length: Math.min(+process.env.WORKERS || 4, cola.length) }, async () => {
    let e = null;
    while (cola.length) {
      const [id] = cola.shift(), d = path.join(dir, id);
      e ||= await estudio({ ancho: Math.round(w / (PRUEBA ? 3 : 1.5)), alto: Math.round(h / (PRUEBA ? 3 : 1.5)), w: w / k, h: h / k, calidad: PRUEBA ? 2 : 3 });
      fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
      const n = await e.p.evaluate(id => preparar(id), id), tele = [], quiero = PRUEBA ? new Set(Array.from({ length: PRUEBA }, (_, i) => Math.round((i + .5) / PRUEBA * (n - 1)))) : null;
      for (let i = 0; i < n; i++) {
        const r = await e.p.evaluate(([n, s]) => cuadro(n, s), [PRUEBA ? 1 : N, quiero && !quiero.has(i) ? 1 : 0]);
        tele.push(r.tele); if (r.jpg) fs.writeFileSync(path.join(d, String(i).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg, 'base64'));
      }
      fs.writeFileSync(path.join(d, 'tele.json'), JSON.stringify(tele));
      console.log(id, n, 'cuadros', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
    }
    await e?.cerrar();
  }));
})();
