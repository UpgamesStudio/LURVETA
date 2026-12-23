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
  return { t: +v.currentTime.toFixed(2), paused: v.paused, muted: v.muted, vol: +v.volume.toFixed(2), loop: v.loop, src: v.currentSrc.split('/').pop(), clases: c.className.replace('v3l-pres-video', '').trim(), nombre: document.querySelector('.v3l-pres-toque').getAttribute('aria-label'), enlace: !document.querySelector('.v3l-pres-enlace').hidden, w: Math.round(m.width), h: Math.round(m.height), alto: innerHeight, sobra: document.documentElement.scrollWidth - innerWidth }; });
const ir = (p, sel, block = 'center') => p.evaluate(([s, b]) => document.querySelector(s).scrollIntoView({ block: b, behavior: 'instant' }), [sel, block]);
const fondo = p => p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
const hasta = async (p, f, ms = 8000) => { let e; for (let i = 0; i < ms / 100; i++) { e = await est(p); if (f(e)) return e; await espera(100); } return { ...e, NO: true }; };
const suena = e => !e.paused && !e.muted && e.vol > .95, callado = e => e.paused || e.muted || e.vol === 0;
const buscar = (p, t) => p.evaluate(t => new Promise(r => { const v = document.getElementById('lp-video'); v.addEventListener('seeked', () => setTimeout(r, 250), { once: true }); v.currentTime = t; }), t);
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}`;
  const MOVIL = { width: 390, height: 844 }, ESC = { width: 1440, height: 900 };
  const abrir = async (b, vp, o = {}) => { const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: o.dsf || 1, serviceWorkers: 'block', locale: 'es-CO', reducedMotion: o.quieto ? 'reduce' : 'no-preference', ...(o.tactil ? { hasTouch: true, ...(o.movil === false ? {} : { isMobile: true }) } : {}) });
    if (o.claro) await ctx.addInitScript(() => localStorage.setItem('ug_modo', 'claro'));
    await ctx.route(/api\.lurveta\.com|unpkg\.com/, r => r.abort());
    const p = await ctx.newPage(); p.videos = []; p.on('request', q => { if (/presentacion\.(webm|mp4)/.test(q.url())) p.videos.push(q.url().split('/').pop()); }); p.on('pageerror', e => console.log('  error:', String(e).slice(0, 160)));
    if (o.solaEn) { p.st = null; p.serie = []; p.on('console', m => { const t = m.text(); if (t.startsWith('EST ')) { p.st = JSON.parse(t.slice(4)); p.serie.push(p.st); } });
      await p.addInitScript(sel => addEventListener('load', () => { setTimeout(() => document.querySelector(sel).scrollIntoView({ block: 'center', behavior: 'instant' }), 1200);
        setInterval(() => { const v = document.getElementById('lp-video'); if (v) console.log('EST ' + JSON.stringify({ t: +v.currentTime.toFixed(2), paused: v.paused, muted: v.muted, vol: +v.volume.toFixed(2), gesto: navigator.userActivation ? navigator.userActivation.hasBeenActive : null, nombre: document.querySelector('.v3l-pres-toque').getAttribute('aria-label') })); }, 100); }), '.v3l-pres-marco');
      await p.goto(url + '/', { waitUntil: 'load' }); await espera(4500); return p; }
    await p.goto(url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); await espera(1200); return p; };
  const foto = (p, n, o = {}) => p.screenshot({ path: path.join(out, n + '.png'), ...o });
  const lanzar = n => pw[n].launch(n === 'chromium' ? { args: ['--autoplay-policy=document-user-activation-required'] } : n === 'firefox' ? { firefoxUserPrefs: { 'media.autoplay.default': 1, 'media.autoplay.blocking_policy': 0, 'media.autoplay.block-webaudio': true } } : {});
  // 1. Comportamiento en los tres motores
  const motores = process.env.MOTOR ? process.env.MOTOR.split(',') : []; for (const nav of motores) {
    const b = await lanzar(nav);
    for (const [n, vp, o] of [['celular', MOVIL, { tactil: true, movil: nav !== 'firefox' }], ['computador', ESC, {}]]) {
      console.log(`${nav} · ${n}`);
      for (const donde of ['fuera del video', 'en el video']) { const p = await abrir(b, vp, { ...o, solaEn: true }), q = p.st; console.log('   sin ningún toque:', JSON.stringify(q), 'veces en pausa:', p.serie.filter(x => x.t > 0 && x.paused).length);
        ok('sin ningún toque: se reproduce', q && !q.paused && q.t > 1, q); ok('sin ningún toque: en silencio y sin gesto', q && q.muted && !q.gesto, q);
        const x = donde === 'en el video' ? vp.width / 2 + (o.tactil ? 0 : 380) : 20, y = donde === 'en el video' ? 300 : 20; p.serie.length = 0; await (o.tactil ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); await espera(1800);
        console.log('   volumen tras el toque:', p.serie.slice(0, 12).map(z => z.muted ? 'mudo' : z.vol).join(' ')); ok(`el primer toque ${donde} activa el sonido`, suena(p.st) && p.st.nombre === 'Silenciar el video', p.st); await p.context().close(); }
      const p = await abrir(b, vp, o); let e; const toque = (x, y) => o.tactil ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
      ok('no descarga el video al abrir la página', !p.videos.length, p.videos);
      await ir(p, '.v3l-pres-marco'); e = await hasta(p, e => !e.paused && e.t > .3, 15000); ok('en bucle, entero y sin desborde', e.loop && e.sobra <= 0 && e.h <= e.alto, e);
      const y = await p.evaluate(() => document.querySelector('.v3l-pres-marco').getBoundingClientRect().top); await toque(20, 20);
      const m = []; for (let i = 0; i < 7; i++) { m.push((await est(p)).vol); await espera(110); } e = await hasta(p, suena); console.log('   volumen al entrar:', m.join(' '), JSON.stringify(e)); ok('el primer toque en la página activa el sonido', !e.NO, e);
      await fondo(p); const s = []; for (let i = 0; i < 7; i++) { const q = await est(p); s.push(q.paused ? 'pausa' : q.muted ? 'mudo' : q.vol); await espera(110); } e = await hasta(p, e => e.paused); console.log('   volumen al salir:', s.join(' ')); ok('fuera de la vista se calla y se pausa', !e.NO && callado(e), e);
      await ir(p, '.v3l-pres-marco'); e = await hasta(p, suena); ok('al volver suena otra vez', !e.NO, e);
      await toque(vp.width / 2 + (n === 'computador' ? 380 : 0), 300); e = await hasta(p, callado); ok('tocar el video lo silencia sin pararlo', !e.NO && !e.paused && /Activar/.test(e.nombre), e);
      await fondo(p); await espera(900); await ir(p, '.v3l-pres-marco'); await espera(1200); e = await est(p); ok('si lo silenció, sigue en silencio al volver', callado(e) && !e.paused, e);
      await p.locator('.v3l-pres-toque').focus(); await p.keyboard.press('Enter'); e = await hasta(p, suena); ok('con el teclado vuelve el sonido', !e.NO, e);
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await espera(150); e = await est(p); ok('en otra pestaña se calla al instante', e.paused, e);
      await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); e = await hasta(p, suena); ok('y vuelve al regresar', !e.NO, e);
      await buscar(p, 45); const antes = await est(p); e = await hasta(p, e => e.enlace, 1500); if (!e.enlace) console.log('   ', JSON.stringify(antes)); ok('el botón dibujado al final se puede tocar', e.enlace, e);
      e = await hasta(p, e => e.t > 1 && e.t < 5, 9000); ok('se repite en bucle y el botón deja de poderse tocar', !e.NO && !e.paused && !e.enlace, e);
      await buscar(p, 45.4); await hasta(p, e => e.enlace, 1500); await p.locator('.v3l-pres-enlace').click({ timeout: 3000 }).catch(x => console.log(String(x).slice(0, 200))); await espera(1200); ok('y lleva a crear la cuenta', /login\.html\?registro=1/.test(p.url()), p.url());
      await p.context().close();
      // el primer toque sobre un enlace también lo abre
      const q = await abrir(b, vp, o); await ir(q, '.v3l-pres-marco'); await espera(1500); await ir(q, '.v3l-nuevo', 'end'); await espera(300); const c = await q.locator('.v3l-nuevo').boundingBox(); await (o.tactil ? q.touchscreen.tap(c.x + 20, c.y + c.height / 2) : q.mouse.click(c.x + 20, c.y + c.height / 2)); await espera(1500); ok('el primer toque en un enlace también lo abre', /blog\.html/.test(q.url()), q.url()); await q.context().close();
    }
    await b.close();
  }
  // 2. Capturas
  if (process.env.MOTOR) { console.log(`mal: ${mal}`); srv.close(); return; }
  const b = await lanzar('chromium');
  for (const [n, vp, o] of [['celular', MOVIL, { dsf: 2, tactil: true }], ['computador', ESC, { dsf: 1.5 }]]) {
    const p = await abrir(b, vp, o); if (n === 'celular') { await ir(p, '.v3l-pres', 'start'); await espera(2600); await foto(p, n + '-1-llegando'); }
    await ir(p, '.v3l-pres-marco'); await hasta(p, e => !e.paused && e.t > .3); for (const [t, x] of [[16, '2-aro'], [23, '3-video'], [36.5, '4-noventa'], [45.4, '5-final']]) { await buscar(p, t); await espera(700); await foto(p, `${n}-${x}`); } await p.context().close(); }
  for (const [n, vp, o] of [['extra-celular-claro', MOVIL, { dsf: 2, tactil: true, claro: true }], ['extra-computador-claro', ESC, { claro: true }], ['extra-celular-320', { width: 320, height: 640 }, { dsf: 2, tactil: true }], ['extra-tableta', { width: 820, height: 1180 }, { tactil: true }], ['extra-900', { width: 900, height: 700 }, {}], ['extra-celular-acostado', { width: 844, height: 390 }, { tactil: true }], ['extra-reducir-movimiento', MOVIL, { dsf: 2, tactil: true, quieto: true }]]) {
    console.log(n); const p = await abrir(b, vp, o); await ir(p, '.v3l-pres-marco'); await espera(1500); const e = await est(p);
    ok('entero y sin desborde', e.sobra <= 0 && e.h <= e.alto, e); if (o.quieto) ok('no arranca ni se descarga', e.paused && !p.videos.length, p.videos); else await buscar(p, 23);
    if (/claro/.test(n)) await p.evaluate(() => scrollBy(0, 120)); await espera(700); await foto(p, n);
    if (o.quieto) { await p.locator('.v3l-pres-toque').focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); await espera(200); await foto(p, 'extra-foco-teclado'); } await p.context().close(); }
  // 3. Clip: cuadros reales de la página (sin sonido), con su tiempo
  for (const [n, vp, o] of [['celular', MOVIL, { dsf: 2, tactil: true }], ['computador', ESC, { dsf: 1 }]]) {
    const p = await abrir(b, vp, o), d = path.join(out, 'clip-' + n); fs.mkdirSync(d, { recursive: true }); const cdp = await p.context().newCDPSession(p), lista = []; let k = 0;
    cdp.on('Page.screencastFrame', f => { const a = String(k++).padStart(5, '0') + '.jpg'; fs.writeFileSync(path.join(d, a), Buffer.from(f.data, 'base64')); lista.push([a, f.metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: vp.width * (o.dsf || 1), maxHeight: vp.height * (o.dsf || 1), everyNthFrame: 1 });
    await espera(900); const y = await p.evaluate(() => { const m = document.querySelector('.v3l-pres-marco').getBoundingClientRect(); return m.top + scrollY + m.height / 2 - innerHeight / 2; });
    for (let i = 1; i <= 60; i++) { const x = i / 60, s = x * x * (3 - 2 * x); await p.evaluate(v => scrollTo({ top: v, behavior: 'instant' }), y * s); await espera(16); }
    await espera(4200); lista.push(['corte']); await buscar(p, 21.6); await espera(4200); lista.push(['corte']); await buscar(p, 44); await espera(8000); await cdp.send('Page.stopScreencast');
    let txt = ''; const f = lista.filter(x => x[0] !== 'corte'); f.forEach((x, i) => { txt += `file '${x[0]}'\nduration ${Math.min(1, Math.max(.01, (f[i + 1] ? f[i + 1][1] : x[1] + .04) - x[1])).toFixed(3)}\n`; }); fs.writeFileSync(path.join(d, 'lista.txt'), txt); console.log(`clip ${n}: ${f.length} cuadros en ${(f[f.length - 1][1] - f[0][1]).toFixed(1)} s`); await p.context().close(); }
  await b.close(); console.log(`mal: ${mal}`); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
