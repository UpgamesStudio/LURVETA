/**
 * Fila 13 (pruebas independientes): los planes con TODO encendido, con la lista de verdad del servidor (modulos/nexus/planApp.js).
 * Nada se enciende en ningún servidor real: aquí se lee el archivo y se pone existe: true en esta copia.
 *   PLANAPP=archivo CAPTURAS=carpeta node apps/nexa-android/pruebas/orbita/fila13.cjs
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { navegador, contador } = require('../../../../test/real/util.js');
const BASE = path.join(__dirname, '..', '..'), CAPTURAS = process.env.CAPTURAS || '.';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const FUNCIONES = eval(fs.readFileSync(process.env.PLANAPP, 'utf8').match(/Object\.freeze\((\[[\s\S]*?\])\.map\(Object\.freeze\)\)/)[1]);
// Lo que toca, según planes-nexa.md (canal principal): una palabra que tiene que leerse por cada cosa
const TOCA = {
  premium: { rutinas_solas: /10 rutinas/, contesto: /Contesto por ti.*Business.*Lurveta/, resumen_dia: /Tu día en Lurveta/, comparar: /publicaciones comparadas/, conversar_mas: /modelo más potente/, estilos: /burbuja.*mensaje del día/ },
  avanzado: { rutinas_libres: /Rutinas sin tope/, contesto_fino: /Contesto por ti.*horario/, informe: /Informe semanal/, encargos: /Encargos/, dia_armado: /Tu día armado/, publicar_luego: /Publicaciones programadas/, alertas: /Alertas/, varios_equipos: /varios celulares/, paginas: /Páginas/, modelos_3d: /[Mm]odelos 3D/, documentos: /Word|[Dd]ocumentos/ },
};
(async () => {
  const c = contador('Fila 13 · planes con todo encendido');
  const srv = http.createServer((q, r) => { const f = path.join(BASE, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(k => srv.listen(0, '127.0.0.1', k)); const nav = await navegador();
  fs.mkdirSync(CAPTURAS, { recursive: true });
  const todas = FUNCIONES.map(({ id, nombre, plan }) => ({ id, nombre, plan }));
  for (const [ancho, alto, z] of [[390, 844, 100], [360, 640, 100], [390, 844, 130]]) for (const plan of ['premium', 'avanzado']) {
    const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO', bypassCSP: true }), p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${srv.address().port}/pruebas/orbita/muestra.html?p=${plan}&t=0.6`); await p.waitForFunction(() => window.muestra && window.muestra.listo);
    if (z !== 100) await p.addStyleTag({ content: `html, body, .ob-escena { -webkit-text-size-adjust: ${z}% !important; }` });
    const PRE = plan === 'avanzado' ? [{ id: 'a30', dias: 30, usd: 18.99 }, { id: 'a365', dias: 365, usd: 139.99 }] : [{ id: 'p7', dias: 7, usd: 5.99 }, { id: 'p30', dias: 30, usd: 13.99 }, { id: 'p365', dias: 365, usd: 99.99 }];
    await p.evaluate(([plan, funciones, precios]) => window.muestra.escena.ir(window.Orbita.pantallas.plan({ plan, precios, funciones })), [plan, todas, PRE]);
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const pan = [...document.querySelectorAll('.ob-pantalla:not([inert])')].pop(), caja = e => { const g = document.createRange(); g.selectNodeContents(e); const q = [...g.getClientRects()].filter(x => x.width); return { t: Math.min(...q.map(x => x.top)), b: Math.max(...q.map(x => x.bottom)), x: Math.max(...q.map(x => x.right)) }; };
      const m = [...pan.querySelectorAll('.ob-pu-m')].map(e => ({ txt: e.textContent.trim(), ...caja(e.querySelector('span:last-child') || e) })), g = pan.querySelector('.ob-pu-precios').getBoundingClientRect(), mal = [];
      m.forEach((a, i) => { const s = m[i + 1]; if (s && a.b > s.t + 3) mal.push(`«${a.txt.slice(0, 30)}» se monta sobre «${s.txt.slice(0, 30)}»`); if (a.x > innerWidth - 4) mal.push(`«${a.txt.slice(0, 30)}» se sale`); if (i === m.length - 1 && a.b > g.top + 3) mal.push(`«${a.txt.slice(0, 30)}» se monta sobre los precios`); });
      return { txt: m.map(x => x.txt), mal };
    });
    const n = `${ancho}x${alto}${z === 100 ? '' : ' con letra al ' + z + ' %'}`; await p.screenshot({ path: path.join(CAPTURAS, `f13-${plan}-${ancho}x${alto}-${z}.png`) });
    if (ancho === 390 && z === 100) console.log(`${plan}:\n   - ${r.txt.join('\n   - ')}`);
    const falta = Object.entries(TOCA[plan]).filter(([, re]) => !r.txt.some(t => re.test(t))).map(([k]) => k);
    c.prueba(`${plan}, ${n}: sale todo lo que toca`, !falta.length, 'falta ' + falta.join(', '));
    c.prueba(`${plan}, ${n}: nada se monta ni se sale`, !r.mal.length, r.mal.join(' · '));
    await ctx.close();
  }
  const hoy = todas.filter((_, i) => FUNCIONES[i].existe).map(f => f.id); console.log('Encendidas hoy en ese servidor:', hoy.join(', '));
  await nav.close(); srv.close(); process.exit(c.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
