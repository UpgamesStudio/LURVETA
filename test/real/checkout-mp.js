// Prueba del navegador con SDK simulado y CSP real: no realiza cobros.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { servirRaiz, navegador } = require('./util');
(async () => {
  const web = await servirRaiz(), b = await navegador();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  try {
    const p = await ctx.newPage();
    p.on('pageerror', e => console.error('Página:', e.message));
    p.on('console', m => { if (m.type() === 'error') console.error('Consola:', m.text().slice(0,300)); });
    p.on('requestfailed', r => console.error('Red:', new URL(r.url()).origin, r.failure()?.errorText));
    const meta = fs.readFileSync(path.join(__dirname, '../../public/biblioteca.html'), 'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)[0];
    const cat = { success: true, paquetes: [{ id: 'p1', monedas: 1400, usd: 26.99 }], planes: [], monedaUsd: 0.02,
      metodos: { tarjeta: 'mercadopago', mercadopago: { publicKey: 'TEST-no-real-key', moneda: 'COP' }, paypal: true }, local: { 'monedas:p1': 108000 } };
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.href === web.url + '/__checkout-test') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head>' + meta + '</head><body><div id="checkout"></div><script src="/public/upgames-pagos.js"></script></body></html>' });
      if (u.pathname === '/tienda/catalogo') return r.fulfill({ json: cat });
      if (u.pathname === '/live/config') return r.fulfill({ json: { paypal: { clientId: 'TEST' } } });
      if (u.pathname === '/live/diag') return r.fulfill({ json: { success: true } });
      if (u.pathname === '/pagos/mp/pagar') throw new Error('No se deben enviar cobros');
      if (u.origin === 'https://sdk.mercadopago.com') return r.fulfill({ contentType: 'application/javascript', body:
        'window.MercadoPago=function(){this.bricks=()=>({create:async(kind,id,opt)=>{const el=document.getElementById(id);if(window.__mpFail){opt.callbacks.onError({type:"error_test"});return {unmount(){el.replaceChildren();}};}const s=document.createElement("script");s.src="https://http2.mlstatic.com/frontend-assets/op-cho-bricks/build/test.js";await new Promise((resolve,reject)=>{s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});window.__renderTest(el,opt);return {unmount(){el.replaceChildren();}};}});};' });
      if (u.origin === 'https://http2.mlstatic.com') return r.fulfill({ contentType: 'application/javascript', body: 'window.__renderTest=(el,opt)=>{if(opt.initialization.amount!==108000)throw Error("Monto incorrecto");const input=document.createElement("input");input.id="mp-test-number";input.type="text";input.style.cssText="display:block;width:240px;height:38px";input.setAttribute("aria-label","Número de tarjeta de prueba");el.appendChild(input);opt.callbacks.onReady();};' });
      if (u.origin === 'https://www.paypal.com') return r.fulfill({ contentType: 'application/javascript', body: 'window.paypal={FUNDING:{CARD:"card",PAYPAL:"paypal"},Buttons:()=>({isEligible:()=>true,render:async(el)=>{el.textContent="PayPal simulado";}})};' });
      if (u.origin === web.url) return r.continue();
      return r.abort();
    });
    await ctx.addInitScript(() => { window.UG_CONFIG = { API_URL: location.origin }; });
    await p.goto(web.url + '/__checkout-test');
    const abrir = () => p.evaluate(() => window.UGPagos.pagar(document.getElementById('checkout'), { producto: 'monedas:p1', monedas: false, estado: { monedas: 0 } }));
    await abrir();
    try { await p.locator('#mp-test-number').waitFor({ state: 'visible' }); } catch (e) { console.error('Checkout:', await p.locator('#checkout').innerText(), 'MP:', await p.locator('.ugp-mp').innerHTML()); throw e; }
    await p.locator('#mp-test-number').fill('1234');
    assert.equal(await p.locator('#mp-test-number').inputValue(), '1234');
    assert.equal(await p.getByText('PayPal simulado').isVisible(), true);
    await p.evaluate(() => { window.__mpFail = true; });
    await abrir();
    await p.getByRole('button', { name: 'Reintentar formulario' }).waitFor({ state: 'visible' });
    assert.equal(await p.getByText('PayPal simulado').isVisible(), true);
    await p.evaluate(() => { window.__mpFail = false; });
    await p.getByRole('button', { name: 'Reintentar formulario' }).click();
    await p.locator('#mp-test-number').waitFor({ state: 'visible' });
    assert.equal(await p.getByRole('button', { name: 'Reintentar formulario' }).count(), 0);
    console.log('Checkout MP: CSP, error visible, PayPal independiente y recuperación (SDK simulado).');
  } finally { await ctx.close(); await b.close(); web.cerrar(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
