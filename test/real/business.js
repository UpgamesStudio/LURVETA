#!/usr/bin/env node
/**
 * Lurveta Business · Fase 1 de extremo a extremo: servidor REAL (index.js, previsualización local) contra
 * MongoDB en memoria y la biblioteca real en Chromium, en móvil y escritorio, modo oscuro y claro.
 *  - quien nunca eligió ve «¿Cómo quieres usar Lurveta?»; elegir Business crea su espacio y la página lo refleja
 *  - Ajustes del perfil muestra «Tipo de cuenta»; volver a Personal conserva el espacio
 *  - «Ahora no» guarda Personal; el diálogo se maneja con teclado (Escape cierra sin guardar)
 *  - con la bandera apagada no aparece nada y no hay errores de JavaScript nuevos
 * Cuentas sintéticas. Uso: node test/real/business.js  (CAPTURAS=dir para guardar capturas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));

async function servidor(uri, extra = {}) {
  const PORT = 6800 + Math.floor(Math.random() * 400), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 'b'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', BUSINESS_EXPERIENCE_ENABLED: '1', ...extra } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  return { url, cerrar: () => srv.kill(), log: () => log };
}

(async () => {
  const C = contador('Lurveta Business · experiencia Personal/Business (Fase 1)');
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const U = cli.db('upgames').collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['ana', 'beto', 'caro', 'dani']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 3, fecha: new Date(), createdAt: new Date() });
  const S = await servidor(uri);
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  const abrirComo = async (usuario, { ancho = 390, alto = 844, modo = 'oscuro', url = S.url } = {}) => {
    const token = (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: 'clave-de-prueba' }) })).json()).token;
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: CAPT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, u, md]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); localStorage.setItem('ug_modo', md); }, [token, usuario, modo]);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(`${usuario}: ${e.message}`));
    await p.goto(url + '/public/biblioteca.html', { waitUntil: 'domcontentloaded' });
    return { p, ctx };
  };
  const foto = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n + '.png') }); };
  try {
    C.seccion('Onboarding (móvil, oscuro)');
    let { p, ctx } = await abrirComo('ana');
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    C.prueba('quien nunca eligió ve la pregunta', await p.isVisible('#lvb-titulo'));
    const quieto = () => p.$eval('dialog.lvb-dlg', d => Promise.all(d.getAnimations().map(a => a.finished)));   // fin de la animación de entrada
    await quieto();
    const centrado = async () => p.$eval('dialog.lvb-dlg', d => { const r = d.getBoundingClientRect(); return Math.abs(r.left - (innerWidth - r.right)) < 4 && Math.abs(r.top - (innerHeight - r.bottom)) < 4; });
    C.prueba('el diálogo está centrado en la pantalla', await centrado());
    C.prueba('sin elegir Business no se piden datos del espacio', !(await p.isVisible('.lvb-ws')));
    await foto(p, 'onboarding-movil-oscuro');
    await p.check('input[value="business"]');
    C.prueba('Business pide nombre del espacio (opcional)', await p.isVisible('.lvb-ws input[name="nombre"]'));
    await p.fill('input[name="nombre"]', 'Estudio Ana');
    await p.selectOption('select[name="actividad"]', 'desarrollador');
    await foto(p, 'business-movil-oscuro');
    await p.click('.lvb-pri');
    await p.waitForSelector('html[data-experiencia="business"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
    C.prueba('guardar cierra el diálogo y refleja Business', !(await p.isVisible('dialog.lvb-dlg[open]')));
    const yo = await U.findOne({ usuario: 'ana' });
    const ws = await cli.db('upgames').collection('business_workspaces').findOne({ duenoId: yo._id });
    C.prueba('el servidor guardó la elección y creó el espacio', yo.experiencia?.modo === 'business' && ws?.nombre === 'Estudio Ana', JSON.stringify(ws));
    C.prueba('saldo intacto', yo.saldo === 3);
    C.prueba('Ajustes del perfil tiene «Tipo de cuenta»', await p.$eval('#lvb-menu-modo', e => e.textContent) === 'Business');
    await p.evaluate(() => window.LurvetaBusiness.abrir());
    await p.check('input[value="personal"]');
    C.prueba('volver a Personal avisa que el espacio se conserva', /se conserva/.test(await p.textContent('#lvb-nota')));
    await p.click('.lvb-pri');
    await p.waitForSelector('html[data-experiencia="personal"]', { state: 'attached' });   // sin waitForFunction: el CSP del sitio prohíbe eval
    C.prueba('Personal guardado y el espacio sigue', (await U.findOne({ usuario: 'ana' })).experiencia.modo === 'personal' && await cli.db('upgames').collection('business_workspaces').countDocuments() === 1);
    await ctx.close();

    C.seccion('Escritorio y modo claro; teclado');
    ({ p, ctx } = await abrirComo('beto', { ancho: 1280, alto: 800, modo: 'claro' }));
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    await quieto();
    await foto(p, 'onboarding-escritorio-claro');
    C.prueba('centrado en escritorio', await p.$eval('dialog.lvb-dlg', d => { const r = d.getBoundingClientRect(); return Math.abs(r.left - (innerWidth - r.right)) < 4; }));
    C.prueba('el foco queda dentro del diálogo', await p.evaluate(() => !!document.activeElement.closest('dialog.lvb-dlg')));
    await p.keyboard.press('Escape');
    C.prueba('Escape cierra sin guardar', !(await p.isVisible('dialog.lvb-dlg[open]')) && !(await U.findOne({ usuario: 'beto' })).experiencia);
    await ctx.close();
    ({ p, ctx } = await abrirComo('caro', { ancho: 1280, alto: 800 }));
    await p.waitForSelector('dialog.lvb-dlg[open]', { timeout: 15000 });
    await p.click('.lvb-sec');
    await espera(600);
    C.prueba('«Ahora no» guarda Personal (no se vuelve a preguntar en otros dispositivos)', (await U.findOne({ usuario: 'caro' })).experiencia?.modo === 'personal');
    await ctx.close();

    C.seccion('Bandera apagada');
    S.cerrar();
    const Off = await servidor(uri, { BUSINESS_EXPERIENCE_ENABLED: '' });
    ({ p, ctx } = await abrirComo('dani', { url: Off.url }));
    await espera(3500);
    C.prueba('sin diálogo ni opción en Ajustes', !(await p.$('dialog.lvb-dlg')) && !(await p.$('#lvb-menu')));
    C.prueba('la API responde 404', (await fetch(Off.url + '/business/me')).status === 404);
    await ctx.close(); Off.cerrar();

    const propios = errores.filter(e => /lvb|LurvetaBusiness|lurveta-business/i.test(e));
    C.prueba('sin errores de JavaScript del selector', !propios.length, propios.join(' | '));
  } catch (e) { C.prueba('ejecución', false, e.stack); }
  finally { S.cerrar(); await b.close(); await cli.close(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})();
