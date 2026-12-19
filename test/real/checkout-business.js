#!/usr/bin/env node
/**
 * Lurveta Business · pago de un plan desde el panel, en el navegador: servidor REAL (index.js) contra MongoDB en
 * memoria y Chromium, con la CSP real de business.html. Mercado Pago está SIMULADO (SDK y Brick falsos, sin cobros):
 * el servidor real cotiza el plan (permisos y precio del panel admin) y la aprobación se aplica con el mismo
 * P.aplicarPago que usa la tienda. Comprueba que el checkout es el común de Lurveta (UGPagos, sin PayPal ni UpCoins),
 * que el monto lo fija el servidor y que la interfaz se actualiza sola al aprobarse.
 * Cuentas sintéticas. Uso: node test/real/checkout-business.js [carpeta-capturas]
 */
'use strict';
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryReplSet } = requerir('mongodb-memory-server');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const mongoose = require(path.join(REPO, 'node_modules', 'mongoose'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const CAPTURAS = process.argv[2] || '';

(async () => {
  const C = contador('Lurveta Business · pago de plan con Mercado Pago (simulado) en el navegador');
  const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(m.getUri('upgames'));
  const P = require(path.join(REPO, 'modulos/businessPlanes'));
  const db = mongoose.connection.db;
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['dueña', 'analista']) await db.collection('usuarios').insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 0, fecha: new Date(), createdAt: new Date() });
  // Precio comercial configurado en el panel admin (no en el código)
  await db.collection('business_planes').insertOne({ _id: 'equipo', nombre: 'Equipo', descripcion: 'Para estudios con equipo', estado: 'activo', precio: { importe: 20, moneda: 'USD', periodo: 'mes' },
    limites: { proyectos: 100, miembros: 50, equipos: 20, analiticaDias: 365 }, funciones: { analiticaAvanzada: true, herramientasPro: true, shieldCloud: false, academy: true }, rev: 0 });

  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: m.getUri('upgames'), PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 'c'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '',
    BUSINESS_EXPERIENCE_ENABLED: '1', BUSINESS_BILLING_ENABLED: '1', BUSINESS_RETENCION_FACTURACION_DIAS: '3650' } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  const b = await navegador();
  const errores = [];
  try {
    const api = async (tok, ruta, { method = 'GET', body } = {}) => {
      const r = await fetch(url + ruta, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: body && JSON.stringify(body) });
      return { status: r.status, d: await r.json().catch(() => ({})) };
    };
    const login = async u => (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
    const tok = await login('dueña'), tokAn = await login('analista');
    const ws = (await api(tok, '/business/me/experience', { method: 'PATCH', body: { modo: 'business', nombre: 'Estudio Norte' } })).d.workspace.id;
    await api(tok, `/business/ws/${ws}/miembros`, { method: 'POST', body: { usuario: 'analista', rol: 'analista' } });
    const inv = (await api(tokAn, '/business/invitaciones')).d.invitaciones[0];
    await api(tokAn, `/business/invitaciones/${inv.id}/aceptar`, { method: 'POST' });
    const producto = `business:${ws}:equipo`;

    // El servidor real cotiza: el navegador no elige el precio
    const cot = await api(tok, '/tienda/cotizar?producto=' + encodeURIComponent(producto));
    // F3: al precio del panel (US$20) se suma la comisión de Mercado Pago, que paga el cliente (modulos/recargo.js)
    const totalMP = require('../../modulos/recargo').total(20, 'tarjeta_mp');
    C.prueba('el servidor cotiza el plan con el precio del panel admin (US$20 / mes) más la comisión de la pasarela', cot.status === 200 && cot.d.neto === 20 && cot.d.usd === totalMP && cot.d.usd > 20 && cot.d.periodo === 'mes', JSON.stringify(cot));
    const cotAn = await api(tokAn, '/tienda/cotizar?producto=' + encodeURIComponent(producto));
    C.prueba('un miembro sin plan.gestionar no puede pagar el plan del espacio', cotAn.status === 409, JSON.stringify(cotAn));

    for (const [ancho, alto, nombre] of [[390, 844, 'movil'], [1280, 860, 'escritorio']]) {
      C.seccion(`Panel · ${nombre} (${ancho}px)`);
      await db.collection('business_suscripciones').deleteMany({ workspaceId: ws });   // cada tamaño parte del plan base
      await db.collection('business_facturacion').deleteMany({ workspaceId: ws });
      const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, serviceWorkers: 'block', deviceScaleFactor: 2 });
      await ctx.addInitScript(([t, u]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); }, [tok, 'dueña']);
      const p = await ctx.newPage();
      p.on('pageerror', e => errores.push(`${nombre}: ${e.message}`));
      // Lo externo que la prueba no simula (fuentes, analítica) se aborta a propósito: no cuenta como error de la página
      const abortadas = new Set();
      p.on('requestfailed', q => { if (new URL(q.url()).origin !== url) abortadas.add(q.url()); else errores.push(`${nombre} red: ${q.url()}`); });
      p.on('console', x => { if (x.type() === 'error' && !(/ERR_FAILED/.test(x.text()) && abortadas.size) && !/favicon/.test(x.text())) errores.push(`${nombre} consola: ${x.text().slice(0, 200)}`); });
      const cobros = [];
      await ctx.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (u.origin === url && u.pathname === '/tienda/catalogo') {   // el servidor de pruebas no tiene credenciales de Mercado Pago: se simulan
          const real = await (await r.fetch()).json();
          return r.fulfill({ json: { ...real, metodos: { tarjeta: 'mercadopago', paypal: true, mercadopago: { publicKey: 'TEST-no-real-key', moneda: 'COP', tasa: 4000 } } } });
        }
        if (u.origin === url && u.pathname === '/tienda/cotizar') {
          const real = await (await r.fetch()).json();
          return r.fulfill({ json: { ...real, local: real.usd * 4000 } });
        }
        if (u.origin === url && u.pathname === '/pagos/mp/pagar') {
          const cuerpo = r.request().postDataJSON();
          cobros.push(cuerpo);
          // Aprobación simulada: se aplica con el mismo dominio que usa la entrega de la tienda
          const ap = await P.aplicarPago(ws, { planId: 'equipo', ref: `mp:sim-${nombre}`, usd: 20, por: '@dueña' });
          return r.fulfill({ json: { success: true, estado: 'aprobado', business: { espacio: ws, plan: 'equipo', hasta: ap.hasta } } });
        }
        if (u.origin === 'https://sdk.mercadopago.com') return r.fulfill({ contentType: 'application/javascript', body:
          'window.MercadoPago=function(){this.bricks=()=>({create:async(kind,id,opt)=>{const el=document.getElementById(id);window.__monto=opt.initialization.amount;const i=document.createElement("input");i.id="mp-test-number";i.setAttribute("aria-label","Número de tarjeta de prueba");i.style.cssText="display:block;width:100%;height:40px;border-radius:8px";const bt=document.createElement("button");bt.type="button";bt.id="mp-test-pagar";bt.textContent="Pagar (simulado)";bt.onclick=()=>opt.callbacks.onSubmit({token:"tok_prueba",payment_method_id:"visa",transaction_amount:1});el.append(i,bt);opt.callbacks.onReady();return {unmount(){el.replaceChildren();}};}});};' });
        if (u.origin === 'https://www.paypal.com') return r.fulfill({ contentType: 'application/javascript', body: 'throw new Error("Business no usa PayPal")' });
        if (u.origin === url) return r.continue();
        return r.abort();
      });
      // PR #81 · hallazgo 1: con los cobros activos en el servidor, Inicio no puede decir «Sin cobros» mientras Planes deja pagar
      await p.goto(url + '/public/business.html#resumen', { waitUntil: 'domcontentloaded' });
      await p.locator('#lvp-main[aria-busy="false"] .lvp-kpis').waitFor({ timeout: 15000 });
      const cobro = await p.$$eval('#lvp-main .lvp-lista li', ls => (ls.find(l => /Cobro de planes/.test(l.textContent)) || {}).textContent || '');
      C.prueba('cobros activos: Inicio dice «Disponible» con Mercado Pago (no «Sin cobros»)', /Disponible/.test(cobro) && /Mercado Pago/.test(cobro) && !/Sin cobros/.test(await p.locator('main').innerText()), cobro);
      await p.click('.lvp-tabs button[data-sec="plan"]');
      await p.locator('[data-plan="equipo"]').waitFor({ timeout: 15000 });
      // hallazgo 3: el plan «equipo» marca analítica avanzada y herramientas profesionales en el catálogo, pero no tienen efecto
      const ficha = await p.locator('[data-plan="equipo"]').innerText();
      C.prueba('el plan de pago no anuncia como incluidas funciones sin efecto (sí Academy, que es real)', !/Analítica avanzada|Herramientas profesionales|Shield Cloud/.test(ficha) && /Lurveta Academy para los miembros/.test(ficha) && (await p.locator('#lvp-proximas li').count()) === 3, ficha);
      const btn = p.locator('[data-plan="equipo"] button', { hasText: 'Pagar con tarjeta' });
      C.prueba('el plan de pago ofrece «Pagar con tarjeta» al propietario', await btn.isVisible());
      await btn.click();
      await p.locator('#mp-test-number').waitFor({ state: 'visible', timeout: 15000 });
      const caja = p.locator('.lvp-pago');
      const txt = await caja.innerText();
      C.prueba('checkout común de Lurveta (UGPagos) con resumen del plan y precio del servidor', /Lurveta Business · Equipo/.test(txt) && txt.includes(`US$${totalMP.toFixed(2)}`) && txt.includes(`Incluye US$${(totalMP - 20).toFixed(2)} de comisión de Mercado Pago`) && (await caja.locator('.ugp-card').count()) === 1, txt.slice(0, 300));
      C.prueba('monto del formulario de Mercado Pago = cotización del servidor (total × 4.000 COP)', await p.evaluate(() => window.__monto) === totalMP * 4000);
      C.prueba('Business se paga solo con tarjeta: sin PayPal ni UpCoins', (await caja.locator('[data-ugp="paypal"]').count()) === 0 && (await caja.locator('[data-ugp="upcoins"]').count()) === 0);
      if (CAPTURAS) { fs.mkdirSync(CAPTURAS, { recursive: true }); await caja.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(CAPTURAS, `business-checkout-${nombre}.png`) }); }
      await p.click('#mp-test-pagar');
      await p.locator('.ugp-fiesta').waitFor({ timeout: 10000 });
      C.prueba('celebración propia de Business al aprobarse', /Plan Business activado/.test(await p.locator('.ugp-fiesta').innerText()));
      C.prueba('el navegador envía solo producto, tarjeta y clave (no el precio)', cobros.length === 1 && cobros[0].producto === producto && !('monto' in cobros[0]) && !('usd' in cobros[0]));
      await p.click('.ugp-fiesta button');
      await p.locator('text=Pagado hasta el').waitFor({ timeout: 10000 });
      await p.locator('#lvp-main[aria-busy="false"] #lvp-movimientos').waitFor({ timeout: 10000 });   // el historial carga aparte del plan
      const panel = await p.locator('main').innerText();
      C.prueba('la interfaz se actualiza sola: plan Equipo pagado, Academy incluida, movimiento con importe', /Equipo/.test(panel) && /sin renovación automática/.test(panel) && /Lurveta Academy para los miembros\s*Incluida/.test(panel) && /20,00\sUS\$/.test(panel), panel.slice(0, 600));
      C.prueba('renovación disponible: «Sumar un periodo»', await p.locator('button', { hasText: 'Sumar un periodo' }).isVisible());
      if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, `business-plan-pagado-${nombre}.png`), fullPage: true });
      await ctx.close();
    }
    C.prueba('sin errores de página ni de consola (CSP incluida)', errores.length === 0, errores.join('\n'));
  } catch (e) { C.prueba('ejecución', false, e.stack + '\n' + log.slice(-1500)); }
  finally { await b.close(); srv.kill(); await mongoose.disconnect(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})();
