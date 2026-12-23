// TEMPORAL (no se fusiona): capturas y comprobaciones de la sección del video de presentación, con la API cortada.
const http = require('http'), fs = require('fs'), path = require('path');
const pw = require('../../test/real/node_modules/playwright');
const RAIZ = path.join(__dirname, '..', '..'), out = process.env.CAPTURAS || '.', espera = ms => new Promise(r => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const srv = http.createServer((q, r) => {   // con rangos, como GitHub Pages
  let f = path.join(RAIZ, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (f.endsWith('/')) f += 'index.html';
  let d; try { d = fs.readFileSync(f); } catch { r.writeHead(404); return r.end(); }
  const h = { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' }, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
  if (m) { const a = +m[1], z = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${z}/${d.length}`, 'Content-Length': z - a + 1 }); return r.end(d.subarray(a, z + 1)); }
  r.writeHead(200, { ...h, 'Content-Length': d.length }); r.end(d);
});
let mal = 0; const ok = (n, c, x) => { if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${n}${c ? '' : ' → ' + JSON.stringify(x)}`); };
const est = p => p.evaluate(() => { const v = document.getElementById('lp-video'), c = document.querySelector('.v3l-pres-video'), m = document.querySelector('.v3l-pres-marco').getBoundingClientRect();
  return { t: +v.currentTime.toFixed(2), paused: v.paused, muted: v.muted, loop: v.loop, src: v.currentSrc.split('/').pop(), clases: c.className, enlace: !document.querySelector('.v3l-pres-enlace').hidden, w: Math.round(m.width), h: Math.round(m.height), alto: innerHeight, sobra: document.documentElement.scrollWidth - innerWidth, err: v.error && v.error.message }; });
const ir = (p, sel, block = 'center') => p.evaluate(([s, b]) => document.querySelector(s).scrollIntoView({ block: b, behavior: 'instant' }), [sel, block]);
const anda = p => p.waitForFunction(() => { const v = document.getElementById('lp-video'); return !v.paused && v.currentTime > .3; }, null, { timeout: 15000 }).then(() => true, () => false);
const buscar = (p, t) => p.evaluate(t => new Promise(r => { const v = document.getElementById('lp-video'); v.addEventListener('seeked', () => setTimeout(r, 250), { once: true }); v.currentTime = t; }), t);
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}`;
  const abrir = async (b, vp, o = {}) => { const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: o.dsf || 1, serviceWorkers: 'block', locale: 'es-CO', reducedMotion: o.quieto ? 'reduce' : 'no-preference', ...(o.tactil ? { isMobile: true, hasTouch: true } : {}) });
    if (o.claro) await ctx.addInitScript(() => localStorage.setItem('ug_modo', 'claro'));
    await ctx.route(/api\.lurveta\.com|unpkg\.com/, r => r.abort());
    const p = await ctx.newPage(); p.videos = []; p.on('request', q => { if (/presentacion\.(webm|mp4)/.test(q.url())) p.videos.push(q.url().split('/').pop()); }); p.on('pageerror', e => console.log('  error:', String(e).slice(0, 160)));
    await p.goto(url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); await espera(1500); return p; };
  const foto = (p, n, o = {}) => p.screenshot({ path: path.join(out, n + '.png'), ...o });
  const b = await pw.chromium.launch();
  const MOVIL = { width: 390, height: 844 }, ESC = { width: 1440, height: 900 };
  for (const [n, vp, o] of [['celular', MOVIL, { dsf: 2, tactil: true }], ['computador', ESC, { dsf: 1.5 }]]) {
    console.log(n); const p = await abrir(b, vp, o);
    ok('no descarga el video al abrir la página', !p.videos.length, p.videos); await foto(p, n + '-1-portada');
    if (n === 'celular') { await ir(p, '.v3l-pres', 'start'); await espera(1500); await foto(p, n + '-2-llegando'); }
    await ir(p, '.v3l-pres-marco'); ok('arranca solo', await anda(p), await est(p)); let e = await est(p); console.log('  ', JSON.stringify(e));
    ok('sin sonido, en bucle y sin desborde', e.muted && e.loop && e.sobra <= 0 && e.h <= e.alto, e);
    if (n === 'celular') await p.evaluate(() => scrollBy(0, 36));
    await buscar(p, 23); await espera(900); await foto(p, n + '-3-video');
    await p.locator('.v3l-pres-sonido').click(); await espera(1200); e = await est(p);
    ok('«Ver con sonido» lo empieza de nuevo con sonido', !e.muted && !e.paused && e.t < 4 && !e.loop, e);
    await buscar(p, 45.2); await espera(500); e = await est(p); ok('el botón dibujado al final se puede tocar', e.enlace, e); await foto(p, n + '-4-final');
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await espera(500); ok('se pausa fuera de la vista', (await est(p)).paused, await est(p));
    await ir(p, '.v3l-pres-marco'); await espera(600); ok('sigue al volver', !(await est(p)).paused, await est(p));
    await p.waitForFunction(() => document.getElementById('lp-video').ended, null, { timeout: 9000 }).catch(() => {}); await espera(900); e = await est(p);
    ok('con sonido termina y vuelve la imagen con el botón', /v3l-parado/.test(e.clases) && !/v3l-en-video/.test(e.clases) && !e.enlace, e); await foto(p, n + '-5-terminado');
    await p.locator('.v3l-pres-marco').click(); await espera(900); e = await est(p); ok('tocar el video lo repite', !e.paused && e.t < 4, e);
    await buscar(p, 45.2); await espera(500); await Promise.all([p.waitForURL('**/login.html?registro=1', { timeout: 8000 }).catch(() => {}), p.locator('.v3l-pres-enlace').click({ timeout: 3000 }).catch(x => console.log(String(x).slice(0, 200)))]);
    ok('y lleva a crear la cuenta', /login\.html\?registro=1/.test(p.url()), p.url()); await p.context().close();
  }
  for (const [n, vp, o] of [['extra-celular-claro', MOVIL, { dsf: 2, tactil: true, claro: true }], ['extra-computador-claro', ESC, { claro: true }], ['extra-celular-320', { width: 320, height: 640 }, { dsf: 2, tactil: true }], ['extra-tableta', { width: 820, height: 1180 }, { tactil: true }], ['extra-900', { width: 900, height: 700 }, {}], ['extra-celular-acostado', { width: 844, height: 390 }, { tactil: true }], ['extra-reducir-movimiento', MOVIL, { dsf: 2, tactil: true, quieto: true }]]) {
    console.log(n); const p = await abrir(b, vp, o); await ir(p, '.v3l-pres-marco'); await espera(1500); const e = await est(p); console.log('  ', JSON.stringify(e));
    ok('entero y sin desborde', e.sobra <= 0 && e.h <= e.alto, e); if (o.quieto) ok('no arranca ni se descarga', e.paused && !p.videos.length, p.videos); else await buscar(p, 23);
    await espera(700); await foto(p, n); await p.context().close();
  }
  { console.log('recorrido completo'); const p = await abrir(b, ESC, { quieto: true }); await foto(p, 'extra-computador-completa', { fullPage: true }); await p.context().close(); }
  await b.close();
  for (const nav of ['firefox', 'webkit']) { console.log(nav); try { const x = await pw[nav].launch(), ctx = await x.newContext({ viewport: MOVIL }); await ctx.route(/api\.lurveta\.com|unpkg\.com/, r => r.abort()); const p = await ctx.newPage(); await p.goto(url + '/', { waitUntil: 'load' }); await espera(1000); await ir(p, '.v3l-pres-marco'); const a = await anda(p); await espera(800); console.log('  ', a, JSON.stringify(await est(p))); ok('se reproduce', a); await foto(p, 'extra-' + nav); await x.close(); } catch (e) { console.log('  no se pudo:', String(e).slice(0, 200)); } }
  console.log(`mal: ${mal}`); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
