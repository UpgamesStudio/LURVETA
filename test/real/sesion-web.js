#!/usr/bin/env node
/**
 * Shield H01 · sesión web en cookie HttpOnly, de extremo a extremo: servidor REAL (index.js) con MongoDB en
 * memoria y login.html + biblioteca reales en Chromium. Cuentas sintéticas, solo localhost.
 *  - con SHIELD_SESION_WEB=cookie: el login guarda solo un marcador no autenticante; ningún JWT en el
 *    almacenamiento ni en document.cookie; la API responde con la cookie; Authorization no sale del navegador
 *  - la cookie solo vale desde un origen permitido (CSRF) y con el id de sesión correcto
 *  - cerrar sesión revoca la cookie en el servidor y la página queda sin sesión
 *  - con la bandera apagada todo sigue como antes (Bearer)
 * Uso: node test/real/sesion-web.js
 */
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const { navegador, contador, requerir, esErrorSandboxPlaywright } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..');
const espera = ms => new Promise(r => setTimeout(r, ms));

async function servidor(uri, extra = {}) {
  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 's'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', ...extra } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  return { url, cerrar: () => srv.kill(), log: () => log };
}

(async () => {
  const C = contador('Shield H01 · sesión web en cookie HttpOnly');
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const U = cli.db('upgames').collection('usuarios');
  const pass = await bcrypt.hash('clave-de-prueba', 4);
  for (const u of ['ines', 'otto']) await U.insertOne({ usuario: u, email: `${u}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, saldo: 0, fecha: new Date(), createdAt: new Date() });
  const b = await navegador();
  const errores = [];
  const entrar = async (S, usuario, como = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ...como });
    await ctx.route(u => u.hostname === 'unpkg.com', r => r.abort());   // ionicons: a medio descargar lanza «Failed to fetch» y la prueba dependía de su red
    const p = await ctx.newPage();
    const fallidas = [];   // diagnóstico: un «Failed to fetch» sin más no dice qué petición se cortó
    p.on('requestfailed', r => fallidas.push(`${r.method()} ${r.url().replace(S.url, '')} (${r.failure()?.errorText}) en ${p.url().replace(S.url, '')}`));
    p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(`${usuario}: ${e.message}${/Failed to fetch/.test(e.message) ? ' ← ' + (fallidas.slice(-3).join(', ') || 'sin petición fallida') + ' · ' + String(e.stack || '').split('\n').slice(1, 3).map(x => x.trim()).join(' ') : ''}`); });
    const peticiones = [];
    p.on('request', r => { if (r.url().startsWith(S.url + '/') && !/\.(js|css|html|png|svg|webp|woff2?|json)(\?|$)/.test(r.url())) peticiones.push({ url: r.url(), h: r.headers() }); });
    await p.goto(S.url + '/login.html', { waitUntil: 'domcontentloaded' });
    await p.fill('#user', usuario); await p.fill('#pass', 'clave-de-prueba');
    await Promise.all([p.waitForURL(/biblioteca\.html/, { timeout: 20000 }), p.click('#btnAction')]);
    await p.waitForLoadState('domcontentloaded');
    return { ctx, p, peticiones };
  };
  const almacen = p => p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);

  let S;
  try {
    C.seccion('Bandera encendida (SHIELD_SESION_WEB=cookie)');
    S = await servidor(uri, { SHIELD_SESION_WEB: 'cookie' });
    const { ctx, p, peticiones } = await entrar(S, 'ines');
    const marca = await p.evaluate(() => localStorage.getItem('token'));
    C.prueba('el login guarda solo un marcador no autenticante', /^cookie:[a-f0-9]{32}$/.test(marca || ''));
    const todo = await almacen(p);
    C.prueba('ningún JWT en localStorage, sessionStorage ni document.cookie', !/eyJ[\w-]+\.[\w-]+\./.test(todo));
    const cookies = await ctx.cookies();
    const sesion = cookies.find(c => c.name === 'lurveta_web');
    C.prueba('la sesión está en una cookie HttpOnly', !!sesion && sesion.httpOnly === true);
    const r = await p.evaluate(async () => { const x = await fetch(location.origin + '/notificaciones/count/ines', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } }); return x.status; });
    C.prueba('la API responde con la cookie (notificaciones)', r === 200, r);
    await espera(1500);
    const conMarca = peticiones.filter(x => x.h['x-lurveta-session-id']);
    C.prueba('las peticiones con sesión no llevan Authorization', conMarca.length > 0 && conMarca.every(x => !x.h.authorization), `${conMarca.length} peticiones`);
    C.prueba('el marcador solo no autentica (sin cookie)', (await fetch(S.url + '/notificaciones/count/ines', { headers: { Authorization: 'Bearer ' + marca } })).status === 401);

    const cabCookie = `lurveta_web=${sesion.value}`, id = marca.slice(7);
    const conCookie = (origin, sid = id) => fetch(S.url + '/notificaciones/count/ines', { headers: { cookie: cabCookie, 'x-lurveta-session': 'cookie', 'x-lurveta-session-id': sid, ...(origin ? { origin } : {}) } });
    C.prueba('desde un origen permitido funciona', (await conCookie(S.url)).status === 200);
    C.prueba('desde otro origen: 403 COOKIE_ORIGEN (CSRF)', (await conCookie('https://atacante.example')).status === 403);
    C.prueba('con otro id de sesión no hay sesión', (await conCookie(S.url, '0'.repeat(32))).status === 401);
    // Borrar una publicación propia con la cookie (antes solo aceptaba Bearer: 401 con la bandera encendida)
    const J = cli.db('upgames').collection('juegos');
    const { insertedIds: ids } = await J.insertMany([{ title: 'Propia H01', usuario: 'ines', fecha: new Date() }, { title: 'Ajena H01', usuario: 'otto', fecha: new Date() }]);
    const [propia, ajena] = [ids[0], ids[1]];
    const borrar = idItem => fetch(S.url + '/items/' + idItem, { method: 'DELETE', headers: { cookie: cabCookie, 'x-lurveta-session': 'cookie', 'x-lurveta-session-id': id, origin: S.url } });
    C.prueba('con cookie: no borra una publicación ajena (403)', (await borrar(ajena)).status === 403);
    C.prueba('con cookie: borra su propia publicación', (await borrar(propia)).status === 200 && !(await J.findOne({ _id: propia })));
    C.prueba('sin sesión: 401', (await fetch(S.url + '/items/' + ajena, { method: 'DELETE' })).status === 401 && !!(await J.findOne({ _id: ajena })));

    const cerrado = await p.evaluate(async () => window.UG_SESION.cerrar(location.origin, localStorage.getItem('token')));
    C.prueba('cerrar sesión revoca en el servidor', cerrado === true);
    C.prueba('la cookie revocada ya no sirve', (await conCookie(S.url)).status === 401);
    // Al quedar sin sesión la app puede navegar sola (vuelta a la portada): si lo hace a mitad, se relee tras la carga
    let tras;
    try { tras = await p.evaluate(async () => { await fetch(location.origin + '/notificaciones/count/ines', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } }); return localStorage.getItem('token'); }); }
    catch (e) { if (!/context was destroyed|navigation/i.test(e.message)) throw e; await p.waitForLoadState('load'); tras = await p.evaluate(() => localStorage.getItem('token')); }
    C.prueba('la página queda sin sesión (se borra el marcador)', tras === null);
    await ctx.close(); S.cerrar(); S = null;

    C.seccion('Bandera apagada: igual que antes');
    S = await servidor(uri, { SHIELD_SESION_WEB: 'bearer' });
    // Los Términos no se piden a los robots («Headless» en el navegador): aquí entra como el Chrome de un celular, sin la intro animada
    const PERSONA = { userAgent: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', reducedMotion: 'reduce' };
    const o = await entrar(S, 'otto', PERSONA);
    const tok = await o.p.evaluate(() => localStorage.getItem('token'));
    C.prueba('el login guarda el token Bearer de siempre', /^eyJ/.test(tok || ''));
    C.prueba('sin cookie de sesión', !(await o.ctx.cookies()).some(c => c.name === 'lurveta_web'));
    C.prueba('la API responde con Bearer', (await o.p.evaluate(async () => (await fetch(location.origin + '/notificaciones/count/otto', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } })).status)) === 200);

    C.seccion('Términos: la web los pide en cada inicio de sesión; la cuenta los acepta una vez');
    const pide = p => p.locator('#ug-legal').waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false);
    const segun = p => p.evaluate(async () => { const d = await (await fetch(location.origin + '/legal/aceptacion', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } })).json(); return [d.aceptada, d.enSesion].join(); });
    C.prueba('al iniciar sesión pide aceptar', await pide(o.p));
    await o.p.evaluate(() => { const c = document.querySelector('#ug-legal .ugl-cuerpo'); c.scrollTop = c.scrollHeight; });
    await o.p.locator('#ug-legal .ugl-si[aria-disabled="false"]').click();
    await o.p.locator('#ug-legal').waitFor({ state: 'detached', timeout: 15000 });
    C.prueba('al aceptar queda guardado en la cuenta y en la sesión', await segun(o.p) === 'true,true', await segun(o.p));
    await o.ctx.close(); await espera(1100);
    const otra = await entrar(S, 'otto', PERSONA);
    C.prueba('en otro inicio de sesión la web lo vuelve a pedir', await pide(otra.p));
    C.prueba('y la cuenta sigue aceptada, que es lo que mira la app', await segun(otra.p) === 'true,false', await segun(otra.p));
    await otra.ctx.close();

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
