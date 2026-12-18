#!/usr/bin/env node
/**
 * Shield Fase D · página puente: los anuncios que se muestran y lo que se apunta al creador coinciden en cada estado.
 * Servidor REAL (index.js) + MongoDB en memoria + puente.html real en Chromium. Toda petición a un host externo se
 * ABORTA y solo se anota: no se genera ninguna impresión ni clic en la red de anuncios.
 *  - anónimo y sesión en cookie HttpOnly: anuncios directos → la visualización se apunta (pendiente, no retirable)
 *  - token Bearer guardado en el navegador: marcos aislados → no se apunta publicidad
 *  - Premium: ningún anuncio → no se apunta publicidad
 *  - bloqueador declarado: no se apunta · red caída: la página no se rompe ni entrega el enlace
 * Uso: node test/real/puente.js
 */
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const { navegador, contador, requerir, esErrorSandboxPlaywright } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const T = require(REPO + '/modulos/ticketPuente');
const SECRET = 's'.repeat(48);
const espera = ms => new Promise(r => setTimeout(r, ms));

async function servidor(uri, extra = {}) {
  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: SECRET, APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', PUENTE_TICKET_OBLIGATORIO: '1', ...extra } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  return { url, cerrar: () => srv.kill(), log: () => log };
}

(async () => {
  const C = contador('Shield Fase D · puente: anuncios mostrados = publicidad apuntada');
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames'), U = db.collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  const mkU = (u, extra = {}) => U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 0, fecha: new Date(), createdAt: new Date(), ...extra });
  await mkU('lector'); await mkU('socia', { planHasta: new Date(Date.now() + 864e5 * 20) });
  // Un autor y una publicación por estado: lo apuntado a cada uno dice qué se contó en ese estado
  const juego = {};
  for (const e of ['anonimo', 'cookie', 'bearer', 'premium', 'adblock']) {
    await mkU('autor_' + e);
    juego[e] = String((await db.collection('juegos').insertOne({ title: 'Mod ' + e, usuario: 'autor_' + e, status: 'aprobado', category: 'Mod', image: 'https://res.cloudinary.com/x/image/upload/a.jpg', link: 'https://descarga-secreta.test/archivo.apk', description: 'Mod de prueba', descargasEfectivas: 0, createdAt: new Date() })).insertedId);
  }
  const apuntado = async e => (await db.collection('publicidad_pendiente').findOne({ usuario: 'autor_' + e })) || { n: 0, usd: 0 };
  const saldo = async e => (await U.findOne({ usuario: 'autor_' + e })).saldo || 0;
  let ipN = 20; const ipNueva = () => `203.0.113.${ipN++}`;   // TEST-NET-3: nunca es una IP real
  const b = await navegador();
  const errores = [];

  // Abre el puente; aborta y anota todo lo externo. → { hosts externos pedidos, marcos aislados, estado de la página }
  const abrir = async (S, ctx, e, { sinApi = false } = {}) => {
    const p = await ctx.newPage(), externos = [];
    p.on('pageerror', x => { if (!esErrorSandboxPlaywright(x)) errores.push(`${e}: ${x.message}`); });
    await p.route('**/*', r => { const u = r.request().url();
      if (sinApi && /\/economia\//.test(u)) return r.abort();
      if (u.startsWith(S.url + '/') || /^(data|blob|about):/.test(u)) return r.continue();
      externos.push(new URL(u).hostname);
      // La sonda de disponibilidad responde (así la página monta los formatos); los scripts de anuncios se abortan
      return /\/favicon\.ico\?sonda=1$/.test(u) ? r.fulfill({ status: 204 }) : r.abort(); });
    // La vista previa local añade una cabecera connect-src que GitHub Pages (producción) no envía y que cortaría la sonda
    await p.route('**/public/puente.html*', async r => { const res = await r.fetch(); const headers = { ...res.headers() }; delete headers['content-security-policy']; return r.fulfill({ response: res, headers }); });
    await p.goto(`${S.url}/public/puente.html?id=${juego[e]}`, { waitUntil: 'domcontentloaded' });
    await espera(2500);
    const est = await p.evaluate(() => ({ directos: !!window.UG_ANUNCIOS_DIRECTOS, sin: !!window.UG_SIN_ANUNCIOS, marcos: document.querySelectorAll('iframe[sandbox][src*="anuncio-aislado"]').length, formatos: Object.keys(window.UG_ESTADO_ANUNCIOS || {}).sort().join(), enPagina: document.querySelectorAll('script[src*="bellnewyork"],script[src*="accountut"]').length, vertical: document.querySelectorAll('iframe[src*="slot=vertical"]').length, enlace: /descarga-secreta/.test(document.documentElement.innerHTML) }));
    const anuncios = externos.filter(h => !/unpkg|fonts\.g|cloudinary|ionic/.test(h));
    return { p, est, anuncios };
  };
  // Valida la descarga con un ticket ya «esperado» (firmado 30 s atrás): no hay que esperar el contador real
  const validar = async (S, e, cab = {}, extra = {}) => {
    const ip = ipNueva();
    const r = await fetch(S.url + '/economia/validar-descarga', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...cab },
      body: JSON.stringify({ juegoId: juego[e], ticket: T.emitir(SECRET, juego[e], ip, Date.now() - 30e3, '').ticket, tieneAdBlocker: false, ...extra }) });
    return { s: r.status, d: await r.json().catch(() => ({})) };
  };
  const entrar = async (S, ctx, usuario) => {
    const p = await ctx.newPage();
    await p.goto(S.url + '/login.html', { waitUntil: 'domcontentloaded' });
    await p.fill('#user', usuario); await p.fill('#pass', 'clave-de-prueba');
    await Promise.all([p.waitForURL(/biblioteca\.html/, { timeout: 20000 }), p.click('#btnAction')]);
    const tok = await p.evaluate(() => localStorage.getItem('token')); await p.close();
    const c = (await ctx.cookies()).find(x => x.name === 'lurveta_web');
    return { tok, cab: c ? { cookie: `lurveta_web=${c.value}`, 'x-lurveta-session': 'cookie', 'x-lurveta-session-id': tok.slice(7), origin: S.url } : { Authorization: 'Bearer ' + tok } };
  };
  const ctxNuevo = () => b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

  let S;
  try {
    S = await servidor(uri);
    C.seccion('Anónimo');
    let ctx = await ctxNuevo(), v = await abrir(S, ctx, 'anonimo');
    C.prueba('anuncios directos con los formatos originales', v.est.directos && !v.est.sin && v.est.marcos === 0, JSON.stringify(v.est));
    C.prueba('la página pide los anuncios a la red (abortados aquí: sin impresiones reales)', v.anuncios.length > 0, v.anuncios.join(','));
    C.prueba('el enlace no está en la página antes de validar', !v.est.enlace);
    let r = await validar(S, 'anonimo');
    C.prueba('la visualización se apunta al creador', r.s === 200 && (await apuntado('anonimo')).n === 1, JSON.stringify(r.d).slice(0, 160));
    C.prueba('…como pendiente: su saldo retirable no cambia', (await saldo('anonimo')) === 0 && (await apuntado('anonimo')).usd > 0);
    await ctx.close();

    C.seccion('Sesión en cookie HttpOnly (no Premium)');
    ctx = await ctxNuevo(); let ses = await entrar(S, ctx, 'lector');
    C.prueba('la sesión es de cookie (marcador no autenticante)', /^cookie:[a-f0-9]{32}$/.test(ses.tok || ''));
    v = await abrir(S, ctx, 'cookie');
    C.prueba('con sesión también ve anuncios directos', v.est.directos && !v.est.sin && v.est.marcos === 0 && v.anuncios.length > 0, JSON.stringify(v.est));
    r = await validar(S, 'cookie', ses.cab);
    C.prueba('la visualización se apunta al creador', r.s === 200 && (await apuntado('cookie')).n === 1, JSON.stringify(r.d).slice(0, 160));
    await ctx.close();

    C.seccion('Premium (sesión en cookie)');
    ctx = await ctxNuevo(); ses = await entrar(S, ctx, 'socia');
    await ctx.addInitScript(() => { try { localStorage.setItem('ug_pase_hasta', 'socia|' + (Date.now() + 864e5)); } catch (_) {} });
    v = await abrir(S, ctx, 'premium');
    C.prueba('Premium no carga ningún anuncio', v.est.sin && v.est.marcos === 0 && v.anuncios.length === 0, JSON.stringify(v.est) + v.anuncios.join(','));
    r = await validar(S, 'premium', ses.cab);
    C.prueba('si aun así valida por el contador, no se apunta publicidad (no la vio)', r.s === 200 && (await apuntado('premium')).n === 0, JSON.stringify(r.d).slice(0, 160));
    await ctx.close();

    C.seccion('Bloqueador de anuncios y red caída');
    r = await validar(S, 'adblock', {}, { tieneAdBlocker: true });
    C.prueba('con bloqueador declarado no se apunta publicidad', (await apuntado('adblock')).n === 0, JSON.stringify(r.d).slice(0, 160));
    ctx = await ctxNuevo(); v = await abrir(S, ctx, 'adblock', { sinApi: true });
    C.prueba('con la API caída la página no se rompe ni entrega el enlace', !v.est.enlace && (await apuntado('adblock')).n === 0);
    await ctx.close(); S.cerrar(); S = null;

    C.seccion('Token Bearer guardado en el navegador (SHIELD_SESION_WEB=bearer)');
    S = await servidor(uri, { SHIELD_SESION_WEB: 'bearer' });
    ctx = await ctxNuevo(); ses = await entrar(S, ctx, 'lector');
    C.prueba('la sesión es un token Bearer', /^eyJ/.test(ses.tok || ''));
    v = await abrir(S, ctx, 'bearer');
    // Aquí los anuncios se abortan: el marco aislado queda vacío y se retira; cuenta lo que se pidió y dónde
    C.prueba('solo los banners, en marcos aislados: ningún script de anuncios en la página con el token', !v.est.directos && v.est.formatos === 'social,vertical' && v.est.enPagina === 0, JSON.stringify(v.est));
    r = await validar(S, 'bearer', ses.cab);
    C.prueba('no se apunta publicidad (popunder y barra social no se muestran aislados)', r.s === 200 && (await apuntado('bearer')).n === 0, JSON.stringify(r.d).slice(0, 160));
    await ctx.close();

    C.prueba('sin errores de JavaScript en las páginas', errores.length === 0, errores.join(' | '));
  } catch (e) {
    if (S) console.error(S.log().slice(-3000));
    throw e;
  } finally {
    if (S) S.cerrar();
    await b.close(); await cli.close(); await m.stop();
  }
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
