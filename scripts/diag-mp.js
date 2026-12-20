/* TEMPORAL (no se fusiona): ¿por qué el formulario de tarjeta de Mercado Pago se queda cargando en la v3?
   Servidor local con MongoDB en memoria; el catálogo público (GET /tienda/catalogo) se copia de producción para
   tener la clave pública real de Mercado Pago. No se envía ningún pago: solo se abre el formulario y se mira. */
'use strict';
const { chromium } = require('playwright'), fs = require('node:fs');
const OUT = 'v3-capturas';
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const informe = [];
  const { levantar } = require('./academy-local');
  const S = await levantar({ silencioso: true, puerto: 10090, replica: true });
  for (const u of ['mensual', 'estudiante']) { try { await fetch(S.url + '/legal/aceptacion', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${S.tokens[u]}` }, body: JSON.stringify({ version: 'T9.0-P4.7', acepto: true }) }); } catch (_) {} }
  let catProd = null;
  try { const r = await fetch('https://api.lurveta.com/tienda/catalogo', { headers: { Origin: 'https://lurveta.com', Referer: 'https://lurveta.com/' } }); catProd = Buffer.from(await r.arrayBuffer()); const j = JSON.parse(catProd.toString()); informe.push({ catalogo: r.status, tarjeta: j.metodos?.tarjeta, mp: !!j.metodos?.mercadopago, pk: (j.metodos?.mercadopago?.publicKey || '').slice(0, 12), local: j.local }); }
  catch (e) { informe.push({ catalogo: 'error', e: String(e).slice(0, 200) }); }
  const browser = await chromium.launch();

  async function prueba(nombre, { sinCsp = false, minimo = false, plan = '', monto: montoFijo = 0, lento = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.addInitScript(([t, u]) => { try { localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('ug_tut_visto', '1'); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.0-P4.7', f: new Date().toISOString() })); localStorage.setItem('token', t); localStorage.setItem('user_admin', u); } catch (_) {}
      window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI} (${e.sourceFile || ''})`)); }, [S.tokens.mensual, 'mensual']);
    const log = { nombre, consola: [], fallos: [], http: [], externos: new Set() };
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.pathname === '/tienda/catalogo' && catProd) return r.fulfill({ status: 200, contentType: 'application/json', body: catProd });
      if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.pathname.startsWith('/public/')) {
        // La vista previa local añade una cabecera CSP propia (index.js, solo desarrollo) que producción (GitHub Pages) no envía: se quita
        const res = await r.fetch(); const h = { ...res.headers() }; delete h['content-security-policy'];
        let b = await res.body();
        if (sinCsp && u.pathname.endsWith('/biblioteca.html')) b = Buffer.from(b.toString().replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, ''));
        return r.fulfill({ status: res.status(), headers: h, body: b });
      }
      if (!['127.0.0.1', 'localhost'].includes(u.hostname)) log.externos.add(u.hostname + u.pathname.split('/').slice(0, 3).join('/'));
      if (/paypal|google-analytics|googletagmanager/.test(u.hostname)) return r.abort();
      return r.continue();
    });
    const p = await ctx.newPage();
    if (lento) { const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 200 * 1024, uploadThroughput: 90 * 1024 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) log.consola.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
    p.on('pageerror', e => log.consola.push('pageerror: ' + String(e.message || e).slice(0, 300)));
    p.on('requestfailed', q => log.fallos.push(`${q.failure()?.errorText} ${q.url().slice(0, 160)}`));
    p.on('response', res => { if (res.status() >= 400) log.http.push(`${res.status()} ${res.url().slice(0, 160)}`); });
    if (minimo) {
      const j = JSON.parse(catProd.toString()), pk = j.metodos?.mercadopago?.publicKey, monto = montoFijo || j.local?.['plan:pase30'] || 20000;
      await p.goto(S.url + '/public/biblioteca.html', { waitUntil: 'domcontentloaded' });   // mismo origen y CSP
      await p.evaluate(([pk, monto]) => { document.body.innerHTML = '<div id="caja" style="padding:16px;background:#111"></div>';
        const s = document.createElement('script'); s.src = 'https://sdk.mercadopago.com/js/v2'; s.onload = async () => {
          const mp = new window.MercadoPago(pk, { locale: 'es-CO' }); window.__t0 = Date.now();
          await mp.bricks().create('cardPayment', 'caja', { initialization: { amount: Number(monto) }, customization: { paymentMethods: { maxInstallments: 1 }, visual: { style: { theme: 'dark' } } },
            callbacks: { onReady: () => { window.__listo = Date.now() - window.__t0; }, onError: e => { window.__err = JSON.stringify(e).slice(0, 300); }, onSubmit: () => Promise.reject(new Error('no')) } }); };
        document.head.appendChild(s); }, [pk, monto]);
    } else {
      await p.goto(S.url + '/public/biblioteca.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await espera(4000);
      await p.evaluate(() => { const m = document.querySelector('#v3app main.v3-scr'); const b = document.createElement('button'); b.dataset.a = 'eco2'; b.dataset.k = 'planes'; m.appendChild(b); b.click(); });
      await espera(3500);
      await p.evaluate(k => { (k ? document.querySelector(`[data-a="pl-sel"][data-k="${k}"]`) : null || document.querySelector('[data-a="pl-sel"]'))?.click(); }, plan);
      await espera(600);
      await p.evaluate(() => { document.querySelector('[data-a="pl-pagar"]')?.click(); });
    }
    await espera(6000);
    await p.screenshot({ path: `${OUT}/mp-${nombre}-6s.jpg`, type: 'jpeg', quality: 75, fullPage: false });
    await espera(lento ? 40000 : 20000);
    await p.evaluate(() => { const el = document.querySelector('[data-ugp="tarjeta"], #caja'); el?.scrollIntoView({ block: 'start' }); }).catch(() => {});
    await espera(800);
    await p.screenshot({ path: `${OUT}/mp-${nombre}-26s.jpg`, type: 'jpeg', quality: 75 });
    const info = await p.evaluate(() => ({ csp: window.__csp, listo: window.__listo ?? null, err: window.__err ?? null,
      mpError: document.querySelector('[data-ugp="tarjeta"]')?.dataset.mpError || null, ready: !!document.querySelector('[data-mp-ready]'),
      msg: (document.querySelector('[data-ugp="tarjeta"] .ugp-msg') || {}).textContent || null, iframes: [...document.querySelectorAll('iframe')].map(f => f.src.slice(0, 120)),
      html: (document.querySelector('[data-ugp="tarjeta"]') || document.querySelector('#caja') || {}).innerHTML?.slice(0, 600) || null })).catch(e => ({ e: String(e) }));
    informe.push({ ...log, externos: [...log.externos], info });
    await ctx.close();
  }
  for (const [n, o] of [['v3-avanzado365', { plan: 'avanzado365' }], ['v3-pase365-lento', { plan: 'pase365', lento: true }], ['minimo-560000', { minimo: true, monto: 560000 }], ['v3-pase30-lento', { plan: 'pase30', lento: true }]]) {
    try { await prueba(n, o); } catch (e) { informe.push({ n, error: String(e).slice(0, 400) }); }
  }
  fs.writeFileSync(`${OUT}/diag-mp.json`, JSON.stringify(informe, null, 1));
  await browser.close(); await S.cerrar(); process.exit(0);
})();
