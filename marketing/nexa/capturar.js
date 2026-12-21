#!/usr/bin/env node
/**
 * Capturas de la interfaz REAL de Nexa (public/biblioteca.html servido desde el repo) con las respuestas reales de
 * respuestas.json. La API se atiende aquí mismo: no toca producción.
 * Uso: node marketing/nexa/capturar.js   → capturas/*.webp + capturas/meta.json
 */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { servirRaiz, navegador } = require('../../test/real/util');
const API = 'https://api.lurveta.com', DIR = path.join(__dirname, 'capturas'), ESC = 3;
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'respuestas.json'), 'utf8'));
const ORDEN = ['Recomiéndame mods', 'Quiero aprender Python', '¿Cómo publico una aplicación?', '¿Qué es Shield Cloud?'].map(q => R.find(r => r.pregunta === q));
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
  const web = await servirRaiz(), b = await navegador();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ESC, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO' });
  await ctx.addInitScript(() => { try { localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('lv3app', '0'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tu'); } catch (_) {} });
  let n = 0, retener = null;
  await ctx.route('**/*', r => {
    const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    if (!(U.origin === API || local)) return r.continue();
    const j = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (q.method() === 'OPTIONS') return j({}, 204);
    const cuota = { premium: false, restantesHoy: 10 - n, gratisDia: 10, creditos: 0 };   // 10 al día: el valor por defecto real (rutas/nexus.js)
    if (ruta.startsWith('/nexus/cuota')) return j({ ok: true, ...cuota });
    if (ruta.startsWith('/nexus/historial')) return j({ ok: true, historial: [] });
    if (ruta.startsWith('/nexus/chat')) { const x = ORDEN[n++]; return void (retener = () => j({ ok: true, texto: x.texto, items: x.items, acciones: x.acciones, cuota: { ...cuota, restantesHoy: 10 - n } })); }
    if (ruta.startsWith('/business/me')) return j({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    return j([]);
  });
  const p = await ctx.newPage();
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(2500);
  await p.evaluate(() => { document.getElementById('preloader')?.remove(); document.querySelectorAll('.modal, #onboarding-modal, .btut, #tutorial-overlay').forEach(m => m.remove?.()); });
  await p.evaluate(() => nxToggle()); await espera(2500);
  await p.evaluate(() => document.activeElement?.blur());
  const webp = f => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-quality', '90', f.replace(/png$/, 'webp')]); fs.unlinkSync(f); };
  const foto = async (nombre, clip) => { const f = path.join(DIR, nombre + '.png'); await p.screenshot({ path: f, ...(clip ? { clip } : {}) }); webp(f); };
  const caja = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, s);
  await foto('bienvenida');   // con sus animaciones de entrada terminadas
  await p.addStyleTag({ content: '#nxPanel *, #nxPanel *::before, #nxPanel *::after { animation: none !important; transition: none !important; } #nxMsgs { scroll-behavior: auto !important; }' });
  const msgs = await caja('#nxMsgs');
  const pie = { x: 0, y: msgs.y + msgs.height, width: 390, height: 844 - msgs.y - msgs.height };
  const meta = { esc: ESC, pie, escenas: [] };

  for (let i = 0; i < ORDEN.length; i++) {
    const x = ORDEN[i], e = { pregunta: x.pregunta, herramientas: x.herramientas };
    if (i) { await p.evaluate(() => nxNuevaConversacion()); await espera(600); }
    for (let k = 1; k <= x.pregunta.length; k++) { await p.fill('#nxInput', x.pregunta.slice(0, k)); await foto(`pie-${i}-${k}`, pie); }
    await p.press('#nxInput', 'Enter'); await espera(900);
    await foto(`pensando-${i}`);
    retener(); await espera(1200);
    await p.evaluate(() => Promise.all([...document.querySelectorAll('#nxMsgs img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 8000); }))));
    await p.evaluate(() => document.getElementById('nxMsgs').scrollTo(0, 0)); await espera(300);
    e.ia = await caja('#nxMsgs .nx-ia');
    if (e.ia.y + e.ia.height > msgs.y + msgs.height) throw new Error(`la respuesta ${i} no cabe en la pantalla`);
    await foto(`respuesta-${i}`);
    e.tarjetas = await p.locator('#nxMsgs .nx-card').count();
    for (let k = 0; k < e.tarjetas; k++) { const f = path.join(DIR, `tarjeta-${i}-${k}.png`); await p.locator('#nxMsgs .nx-card').nth(k).screenshot({ path: f }); webp(f); }
    meta.escenas.push(e);
  }
  fs.writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify(meta, null, 1));
  await b.close(); await web.cerrar?.(); console.log('capturas listas:', fs.readdirSync(DIR).length); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
