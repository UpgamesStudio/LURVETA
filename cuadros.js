const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2]), sale = process.argv[3]; fs.mkdirSync(sale, { recursive: true }); const log = [], di = x => { log.push(x); console.log(x); };
const tipos = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4', woff2: 'font/woff2' };
const s = require('http').createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[f.split('.').pop()], 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); });
const C = { viewport: { width: 391, height: 756 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, P = { viewport: { width: 1440, height: 860 } }, espera = ms => new Promise(k => setTimeout(k, ms));
(async () => {
  await new Promise(k => s.listen(0, k)); const url = `http://127.0.0.1:${s.address().port}/`, LEE = process.env.LEE || '', b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const abre = async (n, o, reloj) => {
    const c = await b.newContext({ locale: 'es-CO', reducedMotion: 'no-preference', ...o }), p = await c.newPage(), cdp = await c.newCDPSession(p), cel = !!o.hasTouch; p.on('pageerror', e => di(`${n} ERROR ${e.message}`)); p.on('console', m => m.type() === 'warning' && /shader|ERROR/.test(m.text()) && di(n + ' ' + m.text().slice(0, 400)));
    await p.addInitScript(() => { window.__abrio = []; window.__vib = []; navigator.vibrate = x => { window.__vib.push(x); return true; }; addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="https"]'); if (a) { if (!e.defaultPrevented) window.__abrio.push(a.textContent.trim().slice(0, 24)); e.preventDefault(); } }); });
    await p.route(/lurveta\.com/, r => r.abort()); if (reloj) await p.clock.install(); await p.goto(url); await p.waitForTimeout(1500);
    const tq = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const D = { baja: (x, y) => cel ? tq('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), mueve: (x, y) => cel ? tq('touchMove', x, y) : p.mouse.move(x, y), sube: () => cel ? tq('touchEnd') : p.mouse.up() };
    const arrastra = async (x0, y0, x1, y1, ms, n = 12) => { for (let i = 1; i <= n; i++) { await D.mueve(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await espera(ms / n); } };
    const e = () => p.evaluate(() => { const r = { abrio: window.__abrio.splice(0), aviso: (document.querySelector('#aviso').textContent || '').slice(0, 14), y: Math.round(scrollY), sala: document.querySelector('.salas .ve').dataset.sala, x: +window.__gestos.juegos[0].x.toFixed(1), vib: window.__vib.splice(0).length }; document.querySelector('#aviso').textContent = ''; return r; });
    const pto = (q, fx = .5, fy = .5) => p.evaluate(([q, fx, fy]) => { const v = [...document.querySelectorAll(q)].find(x => x.offsetWidth && getComputedStyle(x).visibility !== 'hidden'), r = v.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, [q, fx, fy]);
    return { c, p, cel, D, arrastra, e, pto, foto: x => p.screenshot({ path: `${sale}/${n}-${x}.jpg`, type: 'jpeg', quality: 88 }), pon: async d => { await p.evaluate(d => window.__gestos.pon(d - 1), d); await p.waitForTimeout(900); } };
  };

  // Cada guion se corre con el reloj detenido, cuadro por cuadro, y se mide que ninguna palabra salte, se corte ni cambie de golpe
  const GUION = {
    arranque: [['baja'], ['a', 20, 3], ['a', 60, 5], ['quieto', 4], ['a', 0, 6], ['quieto', 8], ['sube'], ['quieto', 30]],
    completo: [['baja'], ['a', 'L', 22], ['quieto', 6], ['sube'], ['quieto', 60]],
    izquierda: [['baja'], ['a', '-L', 22], ['quieto', 6], ['sube'], ['quieto', 60]],
    arrepiente: [['baja'], ['a', .8, 14], ['a', 0, 14], ['quieto', 3], ['sube'], ['quieto', 30]],
    cruza: [['baja'], ['a', .8, 14], ['a', -.8, 20], ['a', .3, 12], ['quieto', 2], ['sube'], ['quieto', 40]],
    rapido: [['baja'], ['a', .75, 3], ['sube'], ['quieto', 60]],
    medias: [['baja'], ['a', .4, 10], ['quieto', 8], ['sube'], ['quieto', 45]],
    retoma: [['baja'], ['a', .45, 8], ['quieto', 8], ['sube'], ['quieto', 4], ['baja'], ['a', .35, 8], ['quieto', 2], ['sube'], ['quieto', 40]],
    toque: [['toca', .8], ['quieto', 60]],
    afuera: [['baja'], ['a', .5, 10, -130], ['a', .7, 8, 60], ['a', .2, 8, 0], ['quieto', 8], ['sube'], ['quieto', 40]],
    atras: [['baja'], ['a', .5, 10], ['cancela'], ['quieto', 40]],
  };
  const corre = async (n, d, o, sitio, ms, guiones, tira) => {
    const t = await abre(`${n}${d}-${sitio}`, o, true), { p, D, cel } = t; await t.pon(d); await p.waitForTimeout(1500);
    const Q = { entrada: '.sala.ve .juego', nexa: '.casa .sala.ve .p-nexa', pronto: '.casa .sala.ve .p-pronto', finalnexa: '.puertas3 .p-nexa', sala: '.casa .sala.ve .juego', crear: '#crear .sala.ve .juego', ganar: '#ganar .sala.ve .juego', final: '.puertas3 .juego' }[sitio];
    if (sitio === 'sala') { await p.evaluate(() => window.__casa.ir(2)); await p.waitForTimeout(3600); } else if (!['entrada', 'nexa', 'pronto'].includes(sitio)) { await p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - innerHeight * .55, behavior: 'instant' }); }, Q); await p.waitForTimeout(2600); }
    await p.clock.pauseAt(new Date(Date.now() + 3600e3));
    await p.evaluate(q => { window.__q = q; window.__an = () => { const T = performance.now(); for (const a of document.getAnimations()) { if (a.timeline !== document.timeline || a.playState === 'finished') continue; a._t0 ??= T; a.pause(); const f = a.effect.getComputedTiming().endTime; if (T - a._t0 >= f && f !== Infinity) a.finish(); else a.currentTime = T - a._t0; } };
      window.__mide = () => { const j = document.querySelector(window.__q), r = {}, op = e => { let o = 1; for (; e && e !== document.body; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; }; j.querySelectorAll('.tx,.det,.copia,.mando,.en,.pide').forEach((e, i) => { const b = e.getBoundingClientRect(); if (b.width && !e.closest('.hoja')) r[e.className.split(' ')[0] + i] = [+b.left.toFixed(1), +b.top.toFixed(1), +b.width.toFixed(1), +op(e).toFixed(3)]; }); return { r, g: [...j.querySelectorAll('.hoja')].map(h => h._g || 0), x: +j._j.x.toFixed(1), abrio: window.__abrio.length }; }; }, Q);
    await p.evaluate(() => { const C = window.__casa.campo, f = C.pinta; window.__luz = true; C.pinta = (...a) => window.__luz && f(...a); });
    const paso = async luz => { await p.evaluate(x => { window.__luz = !!x; }, luz);  await p.clock.runFor(ms); await p.evaluate(() => window.__an()); return p.evaluate(() => window.__mide()); };
    for (const g of guiones) {
      const cu = []; await p.evaluate(() => { window.__abrio.length = 0; }); for (let i = 0; i < 6; i++) await paso(); const geo = await p.evaluate(() => { const e = document.querySelector(window.__q), j = e._j, r = e.getBoundingClientRect(), m = (e.querySelector('.mando') || e).getBoundingClientRect(), viejo = !j.casaX && e.querySelector('.mando') && m.width; return { x: viejo ? m.left + m.width / 2 : r.left + j.c + j.x, y: viejo ? m.top + m.height / 2 : r.top + j.yo, L: j.L, uno: j.uno }; });
      let ax = 0, ay = 0, x0 = geo.x, y0 = geo.y, k = 0; const foto = async () => { if (tira && tira.includes(g)) await p.screenshot({ path: `${sale}/${n}${d}-${sitio}-${g}-${String(k).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 84 }); }, mas = async f => { const q = await paso(tira && tira.includes(g) && (k + 1) % 5 === 1); q.f = f; cu.push(q); k++; if (tira && k % 5 === 1) await foto(); }; await mas(0);
      for (const [q, a, m, dy] of GUION[g]) {
        if (q === 'baja') { if (cu.length > 1) { const w = await p.evaluate(() => window.__mide()); x0 = geo.x + w.x; ax = 0; ay = 0; } await D.baja(x0, y0); await mas(0); }
        else if (q === 'a') { const B = a === 'L' ? geo.L * 1.03 : a === '-L' ? -geo.L * 1.03 : Math.abs(a) <= 1 ? a * geo.L : a, A = ax, Ay = ay, By = dy || 0; for (let i = 1; i <= m; i++) { const z = i / m, s = m > 4 ? z * z * (3 - 2 * z) : z, nx = A + (B - A) * s; await D.mueve(x0 + nx, y0 + Ay + (By - Ay) * s); await p.evaluate(() => 0); const f = nx - ax; ax = nx; await mas(f); } ay = By; }
        else if (q === 'quieto') for (let i = 0; i < a; i++) await mas(0);
        else if (q === 'sube') { await D.sube(); await p.evaluate(() => 0); }
        else if (q === 'cancela') { await p.evaluate(() => { const e = document.querySelector(window.__q), d = e._j.dedo; if (d) e.dispatchEvent(new PointerEvent('pointercancel', { pointerId: d.id, bubbles: true })); }); await D.sube(); }
        else if (q === 'toca') { const [tx, ty] = await p.evaluate(a => { const r = document.querySelector(window.__q).getBoundingClientRect(); return [r.left + r.width * a, r.top + 20]; }, a); await D.baja(tx, ty); await mas(0); await D.sube(); await p.evaluate(() => 0); }
      }
      const malas = {}; let fin = cu.length; cu.forEach((c, i) => { if (!i) return; const b = cu[i - 1], dx = Math.abs(c.x - b.x), lim = Math.max(9, (Math.abs(c.f) + Math.abs(b.f)) * 1.3 + 4); if (c.f && dx > lim * 1.4) (malas['pieza salta'] ||= []).push(`c${i}:${dx.toFixed(0)}px`); if (c.g.length && !c.abrio) { const mg = Math.max(...c.g.map((q, k) => Math.abs(q - b.g[k]))); if (mg > 16.5 * ms / 16) (malas['panel salta'] ||= []).push(`c${i}:${mg.toFixed(0)}°`); } for (const e in c.r) { const A = b.r[e], B = c.r[e]; if (!A || e.startsWith('mando')) continue; if (Math.max(A[3], B[3]) < .1 || c.abrio && Math.min(A[3], B[3]) < .5) continue; const mx = Math.abs(B[0] - A[0]), my = Math.abs(B[1] - A[1]), mo = Math.abs(B[3] - A[3]); if (mx > lim || my > 6) (malas[e + ' salta'] ||= []).push(`c${i}:${mx.toFixed(0)}px`); if (mo > .28 * ms / 16) (malas[e + ' parpadea'] ||= []).push(`c${i}:${A[3]}→${B[3]}`); if (Math.abs(A[2] - B[2]) > 2) (malas[e + ' cambia de ancho'] ||= []).push(`c${i}`); } });
      const u = cu[cu.length - 1]; di(`${n}${d} ${sitio} ${ms}ms ${g}: ` + (Object.keys(malas).length ? 'MAL ' + Object.entries(malas).map(([k, v]) => `${k} ${v.slice(0, 3).join(' ')}${v.length > 3 ? ` (+${v.length - 3})` : ''}`).join('; ') : 'bien') + ` | abrio ${u.abrio} x ${u.x}`);
      await p.evaluate(() => { window.__luz = false; }); for (let i = 0; i < 46; i++) { await p.clock.runFor(100); if (i % 10 === 9) await p.evaluate(() => window.__an()); }
    }
    await t.c.close(); };
  const E = JSON.parse(fs.readFileSync('CASOS', 'utf8')), cola = E.map(a => () => corre(a[0], a[1], a[0] === 'pc' ? P : a[0] === 'pcx' ? { ...P, deviceScaleFactor: 2 } : a[0] === 'chico' ? { ...C, viewport: { width: 360, height: 680 } } : C, a[2], a[3] || 16, a[4] ? a[4].split(',') : Object.keys(GUION), a[5] ? a[5].split(',') : null));
  await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) { const f = cola.shift(); try { await f(); } catch (e) { di('PRUEBA ' + e.stack.slice(0, 500)); } } }));
  fs.writeFileSync(`${sale}/salida.txt`, log.join('\n')); await b.close(); s.close();
})();
