'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { navegador } = require('./util');
(async () => {
  const api = 'https://api.lurveta.com', origin = 'https://lurveta.com', ruta = origin + '/__checkout-sdk-smoke';
  const response = await fetch(api + '/tienda/catalogo', { signal: AbortSignal.timeout(15000) });
  assert.equal(response.ok, true, 'El catálogo público debe responder');
  const cat = await response.json();
  assert.equal(cat.metodos?.tarjeta, 'mercadopago', 'Mercado Pago debe estar habilitado');
  assert.ok(cat.metodos?.mercadopago?.publicKey, 'Debe existir clave pública de Mercado Pago');
  const meta = fs.readFileSync(path.join(__dirname, '../../public/biblioteca.html'), 'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)[0];
  const js = fs.readFileSync(path.join(__dirname, '../../public/upgames-pagos.js'), 'utf8');
  const b = await navegador(), ctx = await b.newContext({ viewport: { width:390,height:844 }, locale:'es-CO', serviceWorkers:'block' });
  try {
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused to load|violates/.test(m.text())) console.error(m.text().slice(0,350)); });
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.href === ruta) return r.fulfill({ contentType:'text/html', body:'<!doctype html><html><head>'+meta+'</head><body><div id="checkout"></div><script src="/__checkout-sdk-candidate.js"></script></body></html>' });
      if (u.href === origin+'/__checkout-sdk-candidate.js') return r.fulfill({ contentType:'application/javascript', body:js });
      if (u.origin === api && u.pathname === '/tienda/catalogo' && r.request().method() === 'GET') return r.fulfill({json:cat,headers:{'access-control-allow-origin':origin}});
      if (u.origin === api && r.request().method() === 'OPTIONS') return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'content-type'}});
      if (u.origin === api || u.origin === origin) return r.abort();
      if (r.request().method() !== 'GET' && r.request().method() !== 'OPTIONS' && /payment|tokeniz|card_token/i.test(u.pathname)) return r.abort();
      return r.continue();
    });
    await ctx.addInitScript(() => { window.UG_CONFIG = { API_URL:'https://api.lurveta.com' }; });
    await p.goto(ruta, {waitUntil:'domcontentloaded'});
    const producto = 'monedas:'+cat.paquetes[0].id;
    await p.evaluate(producto => { void window.UGPagos.pagar(document.getElementById('checkout'), {producto,monedas:false,estado:{monedas:0}}); },producto);
    try {
      await p.locator('.ugp-mp [data-mp-ready="1"]').waitFor({state:'visible',timeout:30000});
      await p.locator('.ugp-mp iframe').first().waitFor({state:'visible',timeout:10000});
    } catch(e) { console.error('Estado:',await p.locator('#checkout').innerText()); throw e; }
    console.log('SDK real Mercado Pago: onReady y campo seguro visible; no se realizó ningún pago.');
  } finally { await ctx.close(); await b.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
