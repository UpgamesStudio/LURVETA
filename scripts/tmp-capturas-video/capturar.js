// TEMPORAL (no se fusiona): capturas y comprobaciones de los dos videos de la portada, con la API cortada.
const fs = require('fs'), path = require('path');
const pw = require('../../test/real/node_modules/playwright'), { servirRaiz } = require('../../test/real/util');
const out = process.env.CAPTURAS || '.', espera = ms => new Promise(r => setTimeout(r, ms));
let mal = 0; const ok = (n, c, x) => { if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${n}${c ? '' : ' → ' + JSON.stringify(x)}`); };
const IDS = ['lp-video', 'lp-video2'], marco = id => `.v3l-pres-marco:has(#${id})`;
const est = (p, id) => p.evaluate(id => { const v = document.getElementById(id), m = v.closest('.v3l-pres-marco'), r = m.getBoundingClientRect(), a = m.querySelector('.v3l-pres-enlace');
  return { t: +v.currentTime.toFixed(2), paused: v.paused, muted: v.muted, vol: +v.volume.toFixed(2), ancho: v.videoWidth, enlace: a ? !a.hidden : null, w: Math.round(r.width), h: Math.round(r.height), alto: innerHeight, sobra: document.documentElement.scrollWidth - innerWidth }; }, id);
const ir = (p, id) => p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), marco(id));
const hasta = async (p, id, f, ms = 12000) => { let e; for (let i = 0; i < ms / 100; i++) { e = await est(p, id); if (f(e)) return e; await espera(100); } return { ...e, NO: true }; };
const buscar = (p, id, t) => p.evaluate(([id, t]) => new Promise(r => { const v = document.getElementById(id); v.addEventListener('seeked', () => setTimeout(r, 250), { once: true }); setTimeout(r, 6000); v.currentTime = t; }), [id, t]);
(async () => {
  const web = await servirRaiz(), MOVIL = { width: 390, height: 844 }, ESC = { width: 1440, height: 900 };
  const abrir = async (b, vp, o = {}) => { const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: o.dsf || 1, serviceWorkers: 'block', locale: 'es-CO', reducedMotion: o.quieto ? 'reduce' : 'no-preference' });
    if (o.claro) await ctx.addInitScript(() => localStorage.setItem('ug_modo', 'claro'));
    await ctx.route(/api\.lurveta\.com|unpkg\.com/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => console.log('  error:', String(e).slice(0, 160)));
    await p.goto(web.url + '/', { waitUntil: 'load' }); await espera(1000); return p; };
  const foto = (p, n) => p.screenshot({ path: path.join(out, n + '.png') });
  const b = await pw.chromium.launch();
  for (const [n, vp] of [['celular', MOVIL], ['computador', ESC]]) { const p = await abrir(b, vp); console.log(n); await ir(p, 'lp-video2');
    let e = await hasta(p, 'lp-video2', e => e.t > 40, 60000); ok('antes del final el botón no se toca', !e.enlace, e); e = await hasta(p, 'lp-video2', e => e.enlace, 60000); ok('al final sí', !e.NO, e); await foto(p, 'final-' + n);
    await p.locator('.v3l-pres-enlace').click({ timeout: 1500 }).catch(x => console.log(String(x).slice(0, 200))); await espera(1200); ok('y lleva a crear la cuenta', /login\.html\?registro=1/.test(p.url()), p.url()); await p.context().close(); }
  await b.close(); console.log(`mal: ${mal}`); web.cerrar();
})().catch(e => { console.error(e); process.exit(1); });
