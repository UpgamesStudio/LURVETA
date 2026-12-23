#!/usr/bin/env node
/**
 * Nexa con el aro en la web (public/lurveta-nexa-aro.js + lurveta-v3app.js) en un navegador real, con la API y el dictado
 * simulados (no toca producción, no usa el micrófono). Comprueba, en celular (390×844) y en computador (1440×900):
 *  - el micrófono solo sale donde el navegador trae dictado, y el permiso se pide al tocarlo, no antes
 *  - hablar → «Te escucho» con lo que va oyendo → pregunta sola al callar; Cancelar, Escape y Atrás apagan el micrófono
 *  - pensar, responder en vivo (el punto al final del texto) y terminar (el punto vuelve al aro)
 *  - si falla, el punto se cae y «Intentar otra vez» vuelve a preguntar
 *  - con «reducir movimiento» todo queda quieto; un lector de pantalla recibe el estado y la respuesta completa una vez
 * Uso: node test/real/nexa-aro.js   (CAPTURAS=dir guarda las pantallas del diseño)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', OUT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const ID = n => String(n).padStart(24, '0');
const ITEMS = [[1, 'Juego', 'Ruta Nocturna', 'sofi.dev'], [2, 'Mod', 'Bloques Plus', 'mateojuega']].map(([n, category, title, usuario]) => ({ _id: ID(n), title, category, usuario, image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`, status: 'aprobado', linkStatus: 'online', descargasEfectivas: 10, createdAt: new Date(Date.now() - n * 864e5).toISOString(), extraData: {} }));
const Q = '¿Cómo publico mi proyecto?';
const TEXTO = 'Súbelo desde Publicar y lo revisamos antes de que salga.\n\n1. **Toca** «Publica lo tuyo» en el inicio.\n2. **Sube tu archivo.** Un antivirus lo analiza.\n3. **Ponle título, portada y descripción.**\n\n¿Te abro el formulario?';
const CORTE = TEXTO.indexOf('antivirus') + 'antivirus'.length;
const C = contador('Nexa en la web con el aro · escuchar, pensar, responder y fallar (API y dictado simulados)');

/** Va dentro de la página: el servidor y el dictado de mentira, manejados desde la prueba con window.__t. */
function simular({ voz, texto }) {
  const T = window.__t = { modo: 'vivo', pedidos: [], escuchas: 0, rec: null, soltar: null, trozo: null };
  const enc = new TextEncoder(), ev = (e, o) => enc.encode(`event: ${e}\ndata: ${JSON.stringify(o)}\n\n`), real = window.fetch;
  window.fetch = function (u, o) {
    if (!/\/nexus\/chat$/.test(String(u && u.url || u))) return real.apply(this, arguments);
    T.pedidos.push(JSON.parse(o.body).mensaje);
    return new Promise(ok => { T.soltar = () => {
      if (T.modo === 'falla') { ok(new Response(JSON.stringify({ ok: false, error: 'Espera unos segundos y vuelve a preguntar.' }), { status: 500, headers: { 'Content-Type': 'application/json' } })); return; }
      ok(new Response(new ReadableStream({ start(c) {
        T.trozo = n => c.enqueue(ev('parcial', { texto: texto.slice(0, n) }));
        T.fin = () => { c.enqueue(ev('fin', { ok: true, texto, items: [], acciones: [{ tipo: 'pantalla', valor: 'publicar', etiqueta: 'Publicar ahora' }] })); c.close(); };
      } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
    }; });
  };
  delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  try { Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true }); Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true, writable: true }); } catch (_) {}
  if (!voz) return;
  window.webkitSpeechRecognition = class {
    start() { T.escuchas++; T.rec = this; T.activo = true; setTimeout(() => { if (T.niega) { this.onerror?.({ error: 'not-allowed' }); T.activo = false; this.onend?.(); } else this.onstart?.(); }, 30); }
    stop() { T.activo = false; setTimeout(() => this.onend?.(), 10); }
    abort() { T.activo = false; setTimeout(() => { this.onerror?.({ error: 'aborted' }); this.onend?.(); }, 10); }
  };
  T.dice = t => T.rec.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: false })] });
  T.calla = () => { T.activo = false; T.rec.onspeechend?.(); T.rec.onend(); };
}

(async () => {
  const web = await servirRaiz(), b = await navegador();
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  async function abrir({ ancho, alto, voz = true, quieto = false }) {
    const movil = ancho < 600;
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2, isMobile: movil, hasTouch: movil, serviceWorkers: 'block', reducedMotion: quieto ? 'reduce' : 'no-preference', timezoneId: 'America/Bogota' });
    await ctx.addInitScript(() => { try {
      const v = 'T9.3-P4.8', f = new Date().toISOString();
      for (const [k, x] of Object.entries({ lv3app: '1', upgames_tutorial_done: '1', ug_onb_hecho: '1', lv_banner_planes: String(Date.now()), ug_legal_inv: JSON.stringify({ v, f }), token: 'x'.repeat(40), user_admin: 'jhonatan', ug_legal_ses: JSON.stringify({ v, u: 'jhonatan', s: '*', f }) })) localStorage.setItem(k, x);
    } catch (_) {} });
    await ctx.addInitScript(simular, { voz, texto: TEXTO });
    await ctx.route('**/*', r => {
      const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
      const api = U.origin === API || (propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta));
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
      const json = body => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
      if (U.hostname === 'res.cloudinary.com') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="700"><rect width="520" height="700" fill="${/p1/.test(ruta) ? '#2e2350' : '#123F33'}"/></svg>` });
      // Los íconos se sirven locales: ionicons los pide sin .catch y un corte de unpkg acababa en «Failed to fetch» (como en navegacion.js)
      if (U.hostname === 'unpkg.com' && /^\/ionicons@[^/]+\/dist\/ionicons\/svg\/[\w-]+\.svg$/.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
      if (!api) return propio || ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'].includes(U.hostname) ? r.continue() : r.abort();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (ruta === '/items') return json(ITEMS);
      if (ruta === '/nexus/historial') return json({ ok: true, historial: [] });
      if (ruta.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, version: 'T9.3-P4.8' });
      if (ruta.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
      return json([]);
    });
    const p = await ctx.newPage(), err = [];
    p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message || e.stack || String(e) || 'error sin mensaje'); });
    await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#nx-home'); await espera(3000);
    await p.evaluate(() => { document.getElementById('preloader')?.remove(); });
    return { p, err, cerrar: () => ctx.close() };
  }
  const foto = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
  const t = (p, f, x) => p.evaluate(([k, v]) => window.__t[k](v), [f, x]);
  const pantalla = p => p.evaluate(() => document.documentElement.dataset.v3);
  const voz = p => p.evaluate(() => document.getElementById('nxa-voz').textContent);
  const visible = (p, s) => p.evaluate(x => [...document.querySelectorAll(x)].some(e => e.getClientRects().length > 0), s);
  const oir = async p => { await p.click('[data-a="nexa-hablar"]'); await espera(1000); };

  for (const [n, ancho, alto] of [['celular', 390, 844], ['computador', 1440, 900]]) {
    const pc = n === 'computador', { p, err, cerrar } = await abrir({ ancho, alto });
    C.seccion(`${n} · ${ancho}×${alto}`);
    C.prueba('la barra del inicio lleva el aro y el micrófono', await visible(p, '.v3-comp .nxa-logo') && await visible(p, '.v3-comp [data-a="nexa-hablar"]'));
    C.prueba('el micrófono no se pide al abrir', await p.evaluate(() => window.__t.escuchas) === 0);
    if (OUT) { await espera(3000); await p.waitForFunction(() => /descubrir/.test(document.getElementById('v3-frase')?.textContent || ''), null, { timeout: 30000 }).catch(() => {}); await espera(700); }
    await foto(p, `${n}-inicio`);
    await oir(p);
    C.prueba('al tocarlo escucha', await pantalla(p) === 'nexa' && await p.evaluate(() => window.__t.activo));
    C.prueba('el foco queda en un control, no en la pantalla entera', await p.evaluate(() => /^nexa-(callar|hablar)$/.test(document.activeElement?.dataset.a || '')), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
    await t(p, 'dice', pc ? '¿Cómo publico mi' : Q); await espera(500);
    C.prueba('se ve lo que va oyendo', await p.evaluate(() => [...document.querySelectorAll('[data-nxa-texto]')].some(e => e.getClientRects().length && /publico mi/.test(e.textContent))));
    C.prueba(pc ? 'el aro grande va a la izquierda de la columna' : 'el aro grande va en la pantalla', await visible(p, pc ? '#nxa-lado.nxa-ve svg' : '.nxa-escucha svg'));
    await foto(p, `${n}-escuchando`);
    await t(p, 'dice', Q); await t(p, 'calla'); await espera(1600);
    C.prueba('al callar pregunta sola', (await p.evaluate(() => window.__t.pedidos.join('|'))) === Q);
    C.prueba('«Pensando» se ve y se anuncia', /Pensando/.test(await p.innerText('main.v3-scr')) && /pensando/.test(await voz(p)));
    if (!pc) C.prueba('el punto da la vuelta', await p.evaluate(async () => { const c = document.querySelector('.nxa-junto-aro circle'), a = c.getAttribute('cx'); await new Promise(r => setTimeout(r, 200)); return c.getAttribute('cx') !== a; }));
    await foto(p, `${n}-pensando`);
    await t(p, 'soltar'); await espera(200);
    for (let i = 12; i < CORTE; i += 14) { await t(p, 'trozo', i); await espera(45); }
    await t(p, 'trozo', TEXTO.indexOf('archivo')); await espera(100);
    C.prueba('una negrita a medio escribir no deja ver asteriscos', !/\*/.test(await p.innerText('main.v3-scr')) && await p.evaluate(() => [...document.querySelectorAll('.nx-resp strong')].pop()?.textContent.startsWith('Sube tu')));
    await t(p, 'trozo', CORTE); await espera(900);
    const cur = await p.evaluate(() => { const c = document.querySelectorAll('.nxa-cursor'); return { n: c.length, li: c[0]?.closest('li')?.textContent || '', firma: document.querySelectorAll('#nx-actual .nxa-punto').length }; });
    C.prueba('mientras escribe, el punto está al final del texto y no en el aro', cur.n === 1 && /antivirus$/.test(cur.li) && cur.firma === 0, JSON.stringify(cur));
    C.prueba('los trozos no se leen en voz alta uno por uno', /pensando/.test(await voz(p)));
    await foto(p, `${n}-respondiendo`);
    await t(p, 'fin'); await espera(1200);
    const fin = await p.evaluate(() => ({ cur: document.querySelectorAll('.nxa-cursor, .nxa-vuela').length, punto: document.querySelectorAll('#nx-actual .nxa-punto').length, chip: document.querySelector('[data-a="nexa-acc"]')?.innerText.trim() }));
    C.prueba('al terminar, el punto vuelve al aro y sale el botón', fin.cur === 0 && fin.punto === 1 && fin.chip === 'Publicar ahora', JSON.stringify(fin));
    C.prueba('la respuesta completa se anuncia una vez', /^Nexa: Súbelo/.test(await voz(p)) && /2\. Sube tu archivo/.test(await voz(p)) && /formulario\?$/.test(await voz(p)), await voz(p));
    await foto(p, `${n}-listo`);
    C.seccion(`${n} · cancelar, permiso y fallo`);
    await oir(p); await p.keyboard.press('Escape'); await espera(500);
    C.prueba('Escape deja de escuchar y vuelve a la conversación', !(await p.evaluate(() => window.__t.activo)) && await visible(p, '[data-a="nexa-acc"]') && await visible(p, '#nx-q'));
    await oir(p); await t(p, 'calla'); await espera(500);
    C.prueba('si no oye nada, lo dice', /No te oí/.test(await p.innerText('#v3-marco')) && /No te oí/.test(await voz(p)));
    await p.evaluate(() => { window.__t.niega = true; }); await oir(p);
    C.prueba('sin permiso, lo dice y no se queda escuchando', /no tiene permiso/.test(await voz(p)) && !(await visible(p, '.nxa-escucha')));
    await p.evaluate(() => { window.__t.niega = false; window.__t.modo = 'falla'; });
    await p.fill('#nx-q', 'hola'); await p.press('#nx-q', 'Enter'); await espera(300); await t(p, 'soltar'); await espera(600);
    await p.click('[data-a="nexa-nueva"]'); await espera(1000);
    await p.fill('#nx-home', Q); await p.press('#nx-home', 'Enter'); await espera(900); await t(p, 'soltar'); await espera(1500);
    C.prueba('si falla, el punto se cae y se anuncia', /No pude responder/.test(await p.innerText('main.v3-scr')) && /^No pude responder/.test(await voz(p)));
    await foto(p, `${n}-falla`);
    const antes = await p.evaluate(() => window.__t.pedidos.length);
    await p.click('[data-a="nexa-reintentar"]'); await espera(500);
    C.prueba('«Intentar otra vez» vuelve a preguntar', await p.evaluate(() => window.__t.pedidos.length) === antes + 1);
    await p.click('[data-a="ir"][data-s="home"]'); await espera(1000);
    await oir(p);
    if (pc) { await p.keyboard.press('Escape'); await espera(900); C.prueba('cancelar desde el inicio vuelve al inicio', await pantalla(p) === 'home'); }
    else {
      await p.click('[data-a="nexa-callar"]'); await espera(900);
      C.prueba('«Cancelar» desde el inicio vuelve al inicio', await pantalla(p) === 'home');
      await oir(p); await p.goBack().catch(() => {}); await espera(900);
      C.prueba('Atrás apaga el micrófono', await pantalla(p) === 'home' && !(await p.evaluate(() => window.__t.activo)));
      await p.setViewportSize({ width: 360, height: 560 }); await oir(p); await t(p, 'dice', 'Quiero que me expliques cómo subir un juego que hice en Godot y cómo le pongo precio sin equivocarme'); await espera(400);
      const cabe = await p.evaluate(() => { const a = document.querySelector('.nxa-escucha .nxa-s').getBoundingClientRect(), c = document.querySelector('.nxa-cancelar').getBoundingClientRect(), r = document.querySelector('.nxa-escucha svg').getBoundingClientRect(); return { abajo: a.bottom <= c.top, arriba: r.top >= 60, lado: r.left >= 0 && r.right <= innerWidth }; });
      C.prueba('en un celular pequeño cabe todo', cabe.abajo && cabe.arriba && cabe.lado, JSON.stringify(cabe));
      await foto(p, 'pequeno-escuchando'); await p.click('[data-a="nexa-callar"]'); await espera(900);
      await p.setViewportSize({ width: 740, height: 360 }); await oir(p); await t(p, 'dice', Q); await espera(400);
      C.prueba('acostado también', await p.evaluate(() => { const r = document.querySelector('.nxa-escucha svg').getBoundingClientRect(), c = document.querySelector('.nxa-cancelar').getBoundingClientRect(); return r.top >= 0 && r.bottom <= c.top; }));
      await foto(p, 'acostado-escuchando');
    }
    const sale = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 ? '' : `${document.documentElement.scrollWidth} px: ` + [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map(e => `${e.tagName}#${e.id}.${e.getAttribute('class') || ''}`).join(', '));
    C.prueba('sin desborde horizontal ni errores', !sale && !err.length, [sale, ...err].join(' | '));
    await cerrar();
  }
  {
    C.seccion('sin dictado en el navegador (Firefox)');
    const { p, err, cerrar } = await abrir({ ancho: 390, alto: 844, voz: false });
    C.prueba('no sale el micrófono', !(await visible(p, '[data-a="nexa-hablar"]')));
    await p.fill('#nx-home', Q); await p.press('#nx-home', 'Enter'); await espera(1200);
    C.prueba('escribir funciona igual', /Pensando/.test(await p.innerText('main.v3-scr')) && !(await visible(p, '[data-a="nexa-hablar"]')) && !err.length, err.join(' | '));
    await foto(p, 'sin-dictado'); await cerrar();
  }
  {
    C.seccion('con «reducir movimiento»');
    const { p, err, cerrar } = await abrir({ ancho: 390, alto: 844, quieto: true });
    const quieto = () => p.evaluate(async () => { const s = [...document.querySelectorAll('.nxa-aro')].find(e => e.getClientRects().length); const a = s.innerHTML; await new Promise(r => setTimeout(r, 400)); return s.isConnected && s.innerHTML === a; });
    await oir(p); C.prueba('«Te escucho» queda quieto', await quieto());
    await t(p, 'dice', Q); await t(p, 'calla'); await espera(700); C.prueba('«Pensando» queda quieto', await quieto());
    await t(p, 'soltar'); await espera(100); await t(p, 'trozo', 40); await espera(100); await t(p, 'fin'); await espera(150);
    C.prueba('el punto está en el aro sin volar', await p.evaluate(() => !document.querySelector('.nxa-vuela') && document.querySelectorAll('#nx-actual .nxa-punto').length === 1) && !err.length, err.join(' | '));
    await cerrar();
  }
  await b.close(); web.cerrar();
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
