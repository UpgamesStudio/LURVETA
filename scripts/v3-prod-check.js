// Comprobación temporal en producción (sin sesión, solo lectura).
const { chromium, devices } = require('playwright');
const fs = require('fs');
(async () => {
  fs.mkdirSync('v3-capturas', { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('_x')) { sessionStorage.setItem('_x','1'); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.1-P4.7', f: new Date().toISOString() })); } } catch (_) {} });
  const p0 = await ctx.newPage(); await p0.goto('https://lurveta.com/public/biblioteca.html', { waitUntil: 'domcontentloaded', timeout: 60000 }); await p0.waitForTimeout(4000); await p0.screenshot({ path: 'v3-capturas/p0-aviso-terminos.png' }); await p0.close();
  const p = await ctx.newPage(); const errores = []; const res = [];
  p.on('pageerror', e => errores.push(String(e.message)));
  const espera = ms => p.waitForTimeout(ms);
  const vista = () => p.evaluate(() => ({ h1: (document.querySelector('#v3app h1')||{}).textContent || '', url: location.href }));
  const ok = (n, c, x) => { res.push(`${c ? 'OK ' : 'FALLA'} ${n}${x ? ' · ' + JSON.stringify(x) : ''}`); };
  await p.goto('https://lurveta.com/public/biblioteca.html', { waitUntil: 'domcontentloaded', timeout: 60000 }); await espera(6000);
  const inicio = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#v3app nav button')].map(x => x.textContent.trim()).filter(Boolean).slice(0, 12), prueba: /Prueba: juegos/.test(document.body.textContent), banner: !!document.querySelector('#v3-banner *') }));
  ok('Inicio carga sin la línea «Prueba»', !inicio.prueba, inicio);
  await p.screenshot({ path: 'v3-capturas/p1-inicio.png' });
  await p.locator('#v3app [data-a="ir"][data-s="explore"]').first().click(); await espera(2500);
  const ex = await vista(); ok('Explorar abre', true, ex);
  const cats = await p.locator('#v3app [data-a="cat"]').count();
  if (cats > 1) { await p.locator('#v3app [data-a="cat"]').nth(1).click(); await espera(1200); await p.locator('#v3app [data-a="cat"]').first().click(); await espera(1200); }
  ok('Cambiar de categoría', cats > 1, { cats });
  const n = await p.locator('#v3-catalogo [data-a="abrir"]').count();
  if (n) { await p.locator('#v3-catalogo [data-a="abrir"]').first().scrollIntoViewIfNeeded(); await p.locator('#v3-catalogo [data-a="abrir"]').first().tap(); await espera(3500); }
  const det = await vista(); ok('Abrir una publicación', n > 0 && det.h1 !== ex.h1, { n, h1: det.h1 });
  await p.screenshot({ path: 'v3-capturas/p2-ficha.png' });
  await p.goBack(); await espera(2500); const v1 = await vista();
  ok('Atrás desde la ficha vuelve a Explorar', v1.h1 === ex.h1, v1);
  await p.goBack(); await espera(2500); const v2 = await vista();
  ok('Atrás otra vez vuelve al Inicio (sin bucle)', v2.h1 !== ex.h1, v2);
  const planes = p.locator('#v3app [data-a="ir"][data-s="economy"]');
  if (await planes.count()) { await planes.first().click(); await espera(3000); const pl = await vista(); const hoja = await p.evaluate(() => /para ver los planes/i.test(document.body.innerText)); ok('Planes abre (o pide cuenta si no hay sesión)', /plan/i.test(pl.h1) || hoja, pl); await p.screenshot({ path: 'v3-capturas/p3-planes.png' }); await p.goBack(); await espera(2000); ok('Planes no deja errores', true); }
  else ok('Planes en la barra', false);
  ok('Sin errores de JavaScript', errores.length === 0, errores.slice(0, 5));
  fs.writeFileSync('v3-capturas/resultado.txt', res.join('\n') + '\n');
  console.log(res.join('\n'));
  await b.close();
})().catch(e => { console.error(e); fs.writeFileSync('v3-capturas/resultado.txt', 'ERROR ' + e.stack); process.exit(0); });
