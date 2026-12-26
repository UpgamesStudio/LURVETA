// Prueba del navegador con SDK simulado y CSP real: no realiza cobros.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { servirRaiz, navegador } = require('./util');
(async () => {
  const web = await servirRaiz(), b = await navegador();
  const pedidos = []; let contestar = null;
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  try {
    const p = await ctx.newPage();
    p.on('pageerror', e => console.error('Página:', e.message));
    p.on('console', m => { if (m.type() === 'error') console.error('Consola:', m.text().slice(0,300)); });
    p.on('requestfailed', r => console.error('Red:', new URL(r.url()).origin, r.failure()?.errorText));
    const meta = fs.readFileSync(path.join(__dirname, '../../public/biblioteca.html'), 'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)[0];
    const cat = { success: true, paquetes: [{ id: 'p1', monedas: 1400, usd: 26.99 }], planes: [{ id: 'pase30', nombre: 'Premium 30 días', dias: 30, usd: 13.99, monedas: 700, monedasRegalo: 140 }], monedaUsd: 0.02, ahora: 1800000000000,
      metodos: { tarjeta: 'mercadopago', mercadopago: { publicKey: 'TEST-no-real-key', moneda: 'COP' }, paypal: true, ventana: true }, local: { 'monedas:p1': 108000, 'plan:pase30': 56000 } };
    const ID = 'ab'.repeat(12), ventana = { viva: null, pedidas: [], estado: [] };   // la compra en la página de Mercado Pago, simulada
    const compra = estado => ({ id: ID, estado, producto: 'plan:pase30', nombre: 'Premium 30 días', medio: 'mercadopago', monto: 56000, moneda: 'COP', regalo: 140, motivo: estado === 'rechazada' ? 'La tarjeta no tiene fondos suficientes.' : null });
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.href === web.url + '/__checkout-test') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head>' + meta + '</head><body><div id="checkout"></div><script src="/public/upgames-pagos.js"></script></body></html>' });
      if (u.pathname === '/tienda/catalogo') return r.fulfill({ json: cat });
      if (u.pathname === '/live/config') return r.fulfill({ json: { paypal: { clientId: 'TEST' } } });
      if (contestar && ['/tienda/pagar', '/pagos/mp/pagar', '/tienda/paypal/orden', '/tienda/paypal/capturar'].includes(u.pathname)) {
        const c = r.request().postDataJSON(), d = contestar(u.pathname, c); pedidos.push([u.pathname, c]); return r.fulfill({ status: d.status || 200, json: d });
      }
      if (u.pathname === '/live/diag') return r.fulfill({ json: { success: true } });
      if (u.pathname === '/pagos/mp/pagar') throw new Error('No se deben enviar cobros');
      if (u.pathname === '/tienda/mi-plan') return r.fulfill({ json: { success: true, plan: { id: 'pase30', hasta: '2027-01-24T20:00:00Z' }, monedas: 0 } });
      if (u.pathname === '/tienda/ventana' && r.request().method() === 'POST') { ventana.pedidas.push(r.request().postDataJSON()); return r.fulfill({ json: { success: true, compra: { id: ID, estado: 'abierta' }, url: 'https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=prueba' } }); }
      if (u.pathname === '/tienda/ventana') return r.fulfill({ json: { success: true, compra: ventana.viva } });
      if (u.pathname === `/tienda/ventana/${ID}`) { const e = ventana.estado.length > 1 ? ventana.estado.shift() : ventana.estado[0]; return r.fulfill({ json: { success: true, compra: compra(e) } }); }
      if (u.origin === 'https://www.mercadopago.com.co') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Mercado Pago simulado</title>' });
      if (u.origin === 'https://sdk.mercadopago.com') return r.fulfill({ contentType: 'application/javascript', body:
        'window.MercadoPago=function(){this.bricks=()=>({create:async(kind,id,opt)=>{const el=document.getElementById(id);if(window.__mpFail){opt.callbacks.onError({type:"error_test"});return {unmount(){el.replaceChildren();}};}const s=document.createElement("script");s.src="https://http2.mlstatic.com/frontend-assets/op-cho-bricks/build/test.js";await new Promise((resolve,reject)=>{s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});window.__renderTest(el,opt);return {unmount(){el.replaceChildren();}};}});};' });
      if (u.origin === 'https://http2.mlstatic.com') return r.fulfill({ contentType: 'application/javascript', body: 'window.__renderTest=(el,opt)=>{window.__mpOpt=opt;if(![108000,56000].includes(opt.initialization.amount))throw Error("Monto incorrecto");const input=document.createElement("input");input.id="mp-test-number";input.type="text";input.style.cssText="display:block;width:240px;height:38px";input.setAttribute("aria-label","Número de tarjeta de prueba");el.appendChild(input);opt.callbacks.onReady();};' });
      if (u.origin === 'https://www.paypal.com') return r.fulfill({ contentType: 'application/javascript', body: 'window.paypal={FUNDING:{CARD:"card",PAYPAL:"paypal"},Buttons:o=>({isEligible:()=>true,render:async(el)=>{el.textContent="PayPal simulado";window.__tocarPayPal=async()=>{let r="";await o.onClick({},{resolve:()=>{r="abre"},reject:()=>{r="no abre"}});return r==="abre"?"abre "+await o.createOrder():r}}})};' });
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
    // ── Planes: PSE y saldo en la página de Mercado Pago ──
    const foto = async n => { if (process.env.CAPTURAS) await p.waitForTimeout(500); if (process.env.CAPTURAS) await p.screenshot({ path: path.join(process.env.CAPTURAS, `${n}.png`) }); };
    assert.equal(await p.locator('[data-ugp="ventana"]').count(), 0, 'los paquetes de Lurs siguen con tarjeta y PayPal');
    await p.evaluate(() => { localStorage.setItem('token', 'prueba'); localStorage.setItem('user_admin', 'daniel'); document.body.style.cssText = 'margin:0;padding:14px;background:#0B0A0C;font-family:system-ui;color:#fff'; });
    const plan = () => p.evaluate(() => { window.__exito = 0; return window.UGPagos.pagar(document.getElementById('checkout'), { producto: 'plan:pase30', estado: { monedas: 0 }, alExito: () => { window.__exito++; } }); });
    await plan();
    const boton = p.getByRole('button', { name: /PSE o saldo de Mercado Pago/ });
    await boton.waitFor({ state: 'visible' }); await p.locator('#mp-test-number').waitFor({ state: 'visible' });
    assert.ok(/56\.000/.test(await boton.innerText()), 'el mismo precio que con tarjeta'); await foto('web-plan-pago');
    await Promise.all([p.waitForURL('https://www.mercadopago.com.co/**'), boton.click()]);
    assert.deepEqual(ventana.pedidas.map(({ abierta, ...x }) => { assert.ok(Math.abs(abierta - cat.ahora) < 60000, 'la hora de apertura es la del servidor'); return x; }), [{ producto: 'plan:pase30', medio: 'mercadopago', canal: 'web', si: [], visto: cat.planes[0].usd }]);
    // De vuelta: aprobado, en revisión, rechazado y sin pagar. La dirección no decide nada: se le pregunta al servidor
    await p.goto(web.url + '/__checkout-test'); await p.evaluate(() => { document.body.style.background = '#0B0A0C'; });
    const volver = () => p.evaluate(id => window.UGPagos.vuelta(id, { cada: 40, veces: 6, alReintentar: () => { window.__reintento = 1; } }), ID);
    ventana.estado = ['pendiente', 'pendiente', 'aprobada'];
    assert.equal(await volver(), 'aprobada'); await p.getByText('¡Has desbloqueado Premium!').waitFor({ state: 'visible' }); await foto('web-vuelta-aprobado');
    await p.getByRole('button', { name: '¡Genial!' }).click();
    ventana.estado = ['pendiente']; assert.equal(await volver(), 'pendiente'); await p.getByText('Tu pago está en revisión').waitFor({ state: 'visible' }); await foto('web-vuelta-en-revision');
    await p.getByRole('button', { name: 'Entendido' }).click();
    ventana.estado = ['rechazada']; assert.equal(await volver(), 'rechazada'); await p.getByText(/no tiene fondos suficientes/).waitFor({ state: 'visible' }); await foto('web-vuelta-rechazado');
    await p.getByRole('button', { name: 'Elegir cómo pagar' }).click(); assert.equal(await p.evaluate(() => window.__reintento), 1);
    ventana.estado = ['abierta']; assert.equal(await volver(), 'abierta'); await p.getByText('Todavía no vemos el pago').waitFor({ state: 'visible' });
    await p.getByRole('button', { name: 'Elegir cómo pagar' }).click();
    assert.equal(await p.evaluate(() => window.UGPagos.vuelta('"><img src=x>')), null);
    // Con un pago en revisión no se ofrece ningún medio; cuando se aprueba, avisa y celebra una sola vez
    ventana.viva = compra('pendiente'); await plan(); await p.getByText('Tu pago está en revisión').waitFor({ state: 'visible' });
    assert.equal(await p.locator('[data-ugp="tarjeta"],[data-ugp="paypal"],[data-ugp="ventana"],[data-ugp="upcoins"]').count(), 0); await foto('web-plan-en-revision');
    ventana.estado = ['pendiente', 'aprobada'];
    await p.getByRole('button', { name: 'Ver cómo va' }).click(); await p.getByRole('button', { name: /Sigue en revisión/ }).click();
    // Sin page.waitForFunction: si no se cumple a la primera usa eval, y la CSP de esta página (con razón) no lo deja
    for (let i = 0; i < 60 && await p.evaluate(() => window.__exito) !== 1; i++) await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => window.__exito), 1);
    console.log('Planes en la web: PSE y saldo en Mercado Pago, vuelta y pago en revisión (simulados, sin cobros).');
    // ── El servidor pregunta antes de cobrar: se lee, se contesta con un toque y sin un sí no se cobra ──
    const Q = { texto: 'Ya lo compraste hace 3 minutos. ¿Quieres comprarlo otra vez?', boton: 'Sí, comprarlo otra vez', si: 'a'.repeat(32) };
    const pregunta = c => c.si.includes(Q.si) ? null : { status: 409, success: false, error: 'No se te cobró otra vez.', code: 'OTRA_VEZ', pregunta: Q };
    ventana.viva = null; await p.goto(web.url + '/__checkout-test');
    contestar = (ruta, c) => pregunta(c) || { success: true, orderID: 'ORDENPRUEBA1', plan: 'pase30', hasta: '2027-01-30T00:00:00Z', monedas: 0 };
    await p.evaluate(() => { localStorage.setItem('token', 'x'); window.__tocarPayPal = window.__mpOpt = null; return window.UGPagos.pagar(document.getElementById('checkout'), { producto: 'plan:pase30', estado: { monedas: 5000 } }); });
    const lurs = p.locator('[data-ugp="upcoins"]'), texto = p.getByText(Q.texto), si = p.getByRole('button', { name: Q.boton }), no = p.getByRole('button', { name: 'No, no cobrar' });
    const cerrarFiesta = () => p.getByRole('button', { name: '¡Genial!' }).click();
    // Sin page.waitForFunction: puede usar eval, y la CSP de esta página no lo deja
    for (let i = 0; i < 60 && !(await p.evaluate(() => !!(window.__tocarPayPal && window.__mpOpt))); i++) await p.waitForTimeout(100);
    await p.locator('#mp-test-number').waitFor({ state: 'visible' });
    await lurs.focus(); await p.keyboard.press('Enter'); await texto.waitFor({ state: 'visible' });
    assert.equal(await texto.evaluate(x => x === document.activeElement), true, 'el foco va a la pregunta');
    assert.equal(await p.getByRole('group', { name: Q.texto }).count(), 1, 'el lector anuncia la pregunta con sus botones');
    await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    assert.equal(await texto.isVisible() && pedidos.length === 1, true, 'Enter no contesta por la persona');
    for (const x of [si, no]) { const k = await x.boundingBox(); assert.ok(k.height >= 48 && k.x >= 0 && k.x + k.width <= 390, 'el botón cabe y se puede tocar'); }
    await foto('pregunta-otra-vez');
    await no.click(); await p.getByText('No se te cobró nada.').waitFor({ state: 'visible' }); assert.equal(pedidos.length, 1);
    await lurs.click(); await texto.waitFor({ state: 'visible' }); await si.click(); await p.getByText('¡Pago confirmado!').waitFor({ state: 'visible' });
    assert.deepEqual(pedidos.slice(1).map(x => x[1].si), [[], [Q.si]], 'el sí de una compra no viaja en la siguiente');
    assert.ok(Math.abs(pedidos[0][1].abierta - cat.ahora) < 60000, 'la hora de apertura es la del servidor'); assert.notEqual(pedidos[1][1].clave, pedidos[2][1].clave);
    await cerrarFiesta();
    // Tarjeta: lo mismo dentro del envío de Mercado Pago
    pedidos.length = 0; const envio = p.evaluate(() => window.__mpOpt.callbacks.onSubmit({ token: 'tok' }).then(() => 'bien', () => 'no')); await texto.waitFor({ state: 'visible' }); await si.click();
    assert.equal(await envio, 'bien'); assert.deepEqual(pedidos.map(x => [x[0], x[1].si.length]), [['/pagos/mp/pagar', 0], ['/pagos/mp/pagar', 1]]); await cerrarFiesta();
    // PayPal: la pregunta sale antes de abrir su ventana; con el sí, el siguiente toque la abre
    pedidos.length = 0; const toque = p.evaluate(() => window.__tocarPayPal()); await texto.waitFor({ state: 'visible' }); await si.click();
    assert.equal(await toque, 'no abre'); await p.getByText('Toca otra vez el botón de PayPal').waitFor({ state: 'visible' });
    assert.equal(await p.evaluate(() => window.__tocarPayPal()), 'abre ORDENPRUEBA1'); assert.equal(pedidos.length, 2);
    contestar = () => ({ status: 409, success: false, code: 'PAGO_PENDIENTE', error: 'Tu pago anterior de esto mismo sigue en revisión.' });
    assert.equal(await p.evaluate(() => window.__tocarPayPal()), 'no abre'); await p.getByText('sigue en revisión').waitFor({ state: 'visible' });
    const Q2 = { texto: 'Tu pago de Premium 30 días sigue en revisión. Si se aprueba, tendrás los dos planes. ¿Quieres comprar también Premium 1 año?', boton: 'Sí, comprar también Premium 1 año', si: 'b'.repeat(32) };
    contestar = () => ({ status: 409, success: false, code: 'OTRO_PLAN', error: 'No se te cobró nada ahora.', pregunta: Q2 });
    // Pantalla nueva: en la de antes el botón de Lurs queda apagado porque ya se pagó con él
    await p.evaluate(() => window.UGPagos.pagar(document.getElementById('checkout'), { producto: 'plan:pase30', estado: { monedas: 5000 } }));
    await lurs.click(); await p.getByText(Q2.texto).waitFor({ state: 'visible' });
    const k2 = await p.getByRole('button', { name: Q2.boton }).boundingBox(); assert.ok(k2.x >= 0 && k2.x + k2.width <= 390, 'el botón largo cabe');
    await foto('pregunta-otro-plan'); await no.click();
    console.log('Checkout MP: preguntas antes de cobrar (foco, Enter, sí, no y PayPal).');
    console.log('Checkout MP: CSP, error visible, PayPal independiente y recuperación (SDK simulado).');
  } finally { await ctx.close(); await b.close(); web.cerrar(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
