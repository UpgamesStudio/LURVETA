#!/usr/bin/env node
/**
 * Confirmar una cuenta nueva y recuperar la contraseña, de principio a fin: el servidor REAL (index.js) contra MongoDB en memoria,
 * con los correos capturados (nada sale) y el formulario de confirmar en un navegador de verdad. Con fetch no basta: el fallo que
 * cuida esta prueba dependía de lo que el navegador manda en «Origin» según la Referrer-Policy de la página.
 * Uso: node test/real/confirmar-cuenta.js
 */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const REPO = path.join(__dirname, '..', '..'), espera = ms => new Promise(r => setTimeout(r, ms));
// El proveedor de correo, de mentira: contesta que sí y deja cada correo en la salida del servidor
const CORREO = `const https = require('https'), { EventEmitter } = require('events'), real = https.request;
https.request = function (o, cb) { if (o?.hostname !== 'api.resend.com') return real.apply(this, arguments);
  const r = new EventEmitter(); r.end = d => { if (d) console.log('CORREO ' + Buffer.from(String(d)).toString('base64')); setImmediate(() => { const s = new EventEmitter(); s.statusCode = 200; cb(s); s.emit('data', '{"id":"1"}'); s.emit('end'); }); }; r.destroy = () => {}; return r; };`;

(async () => {
  const C = contador('Confirmar una cuenta nueva y recuperar la contraseña');
  const { MongoMemoryServer } = requerir('mongodb-memory-server'), { MongoClient } = requerir('mongodb');
  const m = await MongoMemoryServer.create(), PORT = await require('../puerto').puertoLibre(), A = `http://localhost:${PORT}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'correo-')), falso = path.join(dir, 'correo.js'); fs.writeFileSync(falso, CORREO);
  const srv = spawn('node', ['-r', falso, 'index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: m.getUri('upgames'), JWT_SECRET: 's'.repeat(40), PORT: String(PORT), NODE_ENV: 'development', RAILWAY_PUBLIC_DOMAIN: '', APP_URL: 'https://lurveta.com', GROQ_API_KEY: '', RESEND_API_KEY: 'de-prueba', EMAIL_FROM: 'no-reply@ejemplo.test', HTTPS_PROXY: '', HTTP_PROXY: '' } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
  const cli = await MongoClient.connect(m.getUri()), db = cli.db('upgames'), b = await navegador();
  const correos = async () => { await espera(300); return [...log.matchAll(/CORREO (\S+)/g)].map(x => JSON.parse(Buffer.from(x[1], 'base64'))).filter(c => c.subject); };   // la salida del servidor llega un poco después de su respuesta
  const post = async (ruta, body) => { const r = await fetch(A + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { s: r.status, t: await r.text() }; };
  const alta = u => post('/auth/register', { usuario: u, email: u + '@ejemplo.test', password: 'clave-de-prueba', legal: { acepto: true, version: require('../../modulos/versionLegal').VERSION } });
  const olvido = email => post('/auth/forgot-password', { email });
  const enlace = c => /https?:\/\/[^"]+\/auth\/verify-email\/([a-f0-9]{64})/.exec(c.html)?.[1];
  const cuenta = u => db.collection('usuarios').findOne({ usuario: u });
  /** Abre el enlace del correo y toca «Confirmar registro». `politica`: cambia la de la página, para ver qué cuida la prueba. */
  async function confirmar(token, politica) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage(); let envio = null;
    await ctx.route('https://lurveta.com/**', r => r.fulfill({ contentType: 'text/html', body: 'Lurveta' }));
    if (politica) await ctx.route('**/auth/verify-email/**', async r => { const x = await r.fetch(); await r.fulfill({ response: x, headers: { ...x.headers(), 'referrer-policy': politica } }); });
    p.on('response', r => { if (/activar-registro/.test(r.url())) envio = { s: r.status(), origen: r.request().headers().origin }; });
    await p.goto(`${A}/auth/verify-email/${token}`); await Promise.all([p.waitForResponse(/activar-registro/), p.getByRole('button', { name: 'Confirmar registro' }).click()]); await espera(800);
    const fin = p.url(); await ctx.close(); return { ...envio, fin };
  }
  try {
    C.seccion('Cuenta nueva');
    await alta('nora'); let t = enlace((await correos()).at(-1));
    C.prueba('al registrarse llega el correo para confirmar, y la cuenta espera', !!t && !(await cuenta('nora')), (await correos()).map(c => c.subject).join());
    let r = await confirmar(t, 'no-referrer');
    C.prueba('con «no-referrer» en esa página el navegador no dice de dónde viene y el servidor lo rechaza (por eso no va)', r.s === 403 && !(await cuenta('nora')), JSON.stringify(r));
    r = await confirmar(t);
    C.prueba('como está: el botón confirma la cuenta y vuelve a Lurveta', r.s === 303 && /[?&]verif=ok&u=nora/.test(r.fin) && (await cuenta('nora'))?.emailVerificado === true, JSON.stringify(r));
    C.prueba('y ya puede entrar', (await post('/auth/login', { usuario: 'nora', password: 'clave-de-prueba' })).s === 200);
    C.seccion('Recuperar la contraseña');
    let n = (await correos()).length; const conCuenta = await olvido('nora@ejemplo.test'), c = (await correos()).slice(n);
    C.prueba('con la cuenta confirmada llega el código de 6 dígitos', c.length === 1 && /\b\d{6}\b/.test(c[0].subject) && String(c[0].to).includes('nora@'), c.map(x => x.subject).join());
    await alta('leo'); n = (await correos()).length; const sinConfirmar = await olvido('leo@ejemplo.test'), d = (await correos()).slice(n);
    C.prueba('sin confirmar llega otra vez el correo para confirmar', d.length === 1 && !!enlace(d[0]) && String(d[0].to).includes('leo@'), d.map(x => x.subject).join());
    n = (await correos()).length; const otra = await olvido('leo@ejemplo.test'), nadie = await olvido('nadie@ejemplo.test');
    C.prueba('con el tope de siempre: pedirlo otra vez enseguida no manda más', (await correos()).length === n);
    C.prueba('la respuesta es la misma en todos los casos, exista o no el correo', new Set([conCuenta, sinConfirmar, otra, nadie].map(x => x.s + x.t)).size === 1, [conCuenta, sinConfirmar, otra, nadie].map(x => x.s + x.t).join(' | '));
    r = await confirmar(enlace(d[0])); C.prueba('ese correo confirma la cuenta', r.s === 303 && (await cuenta('leo'))?.emailVerificado === true, JSON.stringify(r));
    n = (await correos()).length; await olvido('leo@ejemplo.test'); C.prueba('y desde ahí el código sí llega', (await correos()).length === n + 1 && /\b\d{6}\b/.test((await correos()).at(-1).subject));
  } catch (e) { C.prueba('termina sin errores', false, e.stack + '\n' + log.replace(/CORREO \S+/g, 'CORREO').slice(-1500)); }
  finally { await b.close(); await cli.close(); srv.kill(); await m.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
