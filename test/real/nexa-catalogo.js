/**
 * Nexa para Android en el catálogo y en la portada, en un navegador real y con la API simulada (no toca producción):
 *  - sale una vez en Inicio («Nuevo en Lurveta»), una en Explorar (Todo y Apps) y al buscar «nexa», y lleva a /nexa/
 *  - no cuenta en los totales, no lleva descargas ni estrellas, y buscarla no gasta uso de Nexa
 *  - con la descarga abierta dice «BETA»; cerrada, con error o sin respuesta, «MUY PRONTO», sin prometer descarga ni fecha
 *  - si el servidor tarda en decir que abrió, cambia en el sitio y nada se mueve
 *  - la portada la nombra y la enlaza
 * Uso: node test/real/nexa-catalogo.js   (CAPTURAS=dir guarda capturas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', OUT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const ID = n => String(n).padStart(24, '0');
const it = (n, category, title, o = {}) => ({ _id: ID(n), title, category, usuario: 'sofidev', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`, status: 'aprobado', linkStatus: 'online', descargasEfectivas: n * 37, createdAt: new Date(Date.now() - (10 + n) * 864e5).toISOString(), description: 'Una publicación de prueba.', extraData: { size: '850 MB', plataforma: 'Android' }, images: [], ...o });
const ITEMS = [it(1, 'Juego', 'Ruta Nocturna', { resenas: { n: 12, promedio: 4.7 } }), it(2, 'Juego', 'Bloques Plus'), it(3, 'Juego', 'Neón Runner'), it(4, 'Mod', 'Texturas HD Castillo'), it(5, 'Apps', 'Notas Rápidas')];
const ABIERTA = { ok: true, abierta: true, permitido: true, pais: 'CO', version: { codigo: 20, nombre: '0.7.0', bytes: 24e6, sha256: 'a'.repeat(64) } };
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1366, height: 860 } };
const C = contador('Nexa para Android en el catálogo y en la portada (API simulada)');

(async () => {
  const web = await servirRaiz(path.join(__dirname, '..', '..')), b = await navegador();
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const foto = (p, n, o = {}) => (OUT ? p.screenshot({ path: path.join(OUT, n + '.png'), ...o }) : null);
  async function contexto(publica, o = {}) {
    const ctx = await b.newContext({ serviceWorkers: 'block', locale: 'es-CO', timezoneId: 'America/Bogota', ...CELULAR, ...o }), visto = { chat: 0 };
    await ctx.addInitScript(() => { try { localStorage.setItem('lv3app', '1'); localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('lv_banner_planes', String(Date.now())); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.4-P4.9', f: new Date().toISOString() })); } catch (_) {} });
    await ctx.route('**/*', r => {
      const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
      const api = U.origin === API || (propio && !/^\/(?:public|nexa)\//.test(ruta) && ruta !== '/' && !/\.[a-z0-9]+$/i.test(ruta)) ? ruta : null;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
      const json = (x, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x), headers: cors });
      if (U.hostname === 'res.cloudinary.com') { const n = +(ruta.match(/p(\d)\.jpg/) || [0, 1])[1], col = ['#3a2a5c', '#5c2a2a', '#2a4a5c', '#2a5c3a', '#5c4a2a'][n % 5]; return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="700"><rect width="520" height="700" fill="${col}"/></svg>` }); }
      if (U.hostname === 'unpkg.com' && /\/svg\//.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: cors, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"></svg>' });
      if (api === null) return propio || ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'].includes(U.hostname) ? r.continue() : r.abort();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (ruta === '/nexus/publica') return publica === 'tarde' ? setTimeout(() => json(ABIERTA).catch(() => {}), 6500) : publica === 'sin red' ? r.abort() : publica === 500 ? json({ ok: false }, 500) : json(publica);
      if (ruta === '/items') return json(ITEMS);
      if (ruta === '/nexus/chat') { visto.chat++; return json({ ok: false, code: 'IA_LOGIN', error: 'Crea tu cuenta gratis para hablar con Nexa.' }, 401); }
      if (ruta.startsWith('/search/query')) return json({ success: true, items: [] });
      if (ruta.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, version: 'T9.4-P4.9' });
      if (ruta.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
      return json([]);
    });
    const p = await ctx.newPage(), err = []; p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message); });
    return { ctx, p, err, visto };
  }
  const biblioteca = async p => { await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#v3-nuevo [data-a="abrir"]', { timeout: 15000 }); await p.evaluate(() => document.getElementById('preloader')?.remove()); await espera(2600); };
  const nexas = (p, dentro = 'main.v3-scr') => p.evaluate(d => [...document.querySelectorAll(`${d} [data-nexa-app]`)].map(x => ({ href: x.getAttribute('href'), voz: x.getAttribute('aria-label'), texto: x.innerText, caja: x.getBoundingClientRect().toJSON() })), dentro);
  const ancho = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  const ESCRITORIO = { ...PC, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
  const CERRADA = { ...ABIERTA, abierta: false, version: null };
  for (const [nombre, o, resp, sello, frase] of [['celular', {}, CERRADA, 'MUY PRONTO', 'Nexa para Android llega muy pronto.'], ['computador', ESCRITORIO, CERRADA, 'MUY PRONTO', 'Nexa para Android llega muy pronto.'],
    ['abierta-celular', {}, ABIERTA, 'BETA', 'Aquí está Nexa para Android.'], ['abierta-computador', ESCRITORIO, ABIERTA, 'BETA', 'Aquí está Nexa para Android.']]) {
    C.seccion(`${sello} · ${nombre}`);
    const { ctx, p, err, visto } = await contexto(resp, o);
    const dice = l => l.length === 1 && l[0].href === '/nexa/' && l[0].texto.includes(sello) && l[0].voz === `Nexa para Android, ${sello.toLowerCase()}. Pídeselo hablando. Lo hace en tu celular.` && !new RegExp(sello === 'BETA' ? 'muy pronto' : 'beta|descarg', 'i').test(l[0].texto + l[0].voz);
    await biblioteca(p);
    let n = await nexas(p); const otra = await p.evaluate(() => document.querySelector('#v3-nuevo [data-a="abrir"]').getBoundingClientRect().toJSON());
    C.prueba('Inicio: una sola vez, en «Nuevo en Lurveta», y lleva a la descarga', dice(n) && (await nexas(p, '#v3-nuevo')).length === 1, JSON.stringify(n));
    C.prueba('Inicio: del mismo tamaño que las demás', Math.abs(n[0].caja.width - otra.width) < 1 && Math.abs(n[0].caja.height - otra.height) < 1, JSON.stringify([n[0].caja, otra]));
    C.prueba(`dice «${sello}», también con lector de pantalla, y la etiqueta cabe en un renglón`, dice(n) && await p.evaluate(() => { const x = document.querySelector('#v3-nuevo [data-nexa-sello]').getBoundingClientRect(), c = document.querySelector('#v3-nuevo [data-nexa-app]').getBoundingClientRect(); return x.height < 26 && x.right <= c.right - 6; }), JSON.stringify(n));
    C.prueba('sin descargas, estrellas ni reseñas', !/descarga|★|reseña|\d/.test(n[0].texto), n[0].texto);
    await foto(p, `inicio-${nombre}`);
    await p.locator('#v3-nuevo [data-a="ver-todo"]').click(); await espera(1600);
    n = await nexas(p);
    C.prueba('Explorar: una vez, en el catálogo', dice(n) && (await nexas(p, '#v3-catalogo')).length === 1, JSON.stringify(n));
    C.prueba('Explorar: no cuenta en el total', await p.evaluate(t => document.querySelector('main.v3-scr').innerText.includes(t), `${ITEMS.length} publicaciones`));
    C.prueba('Explorar: del mismo tamaño que las demás', await p.evaluate(() => { const [a, c] = document.querySelectorAll('#v3-catalogo > *'), x = a.getBoundingClientRect(), y = c.getBoundingClientRect(); return Math.abs(x.width - y.width) < 1 && Math.abs(x.height - y.height) < 1; }));
    await foto(p, `explorar-arriba-${nombre}`);
    await p.evaluate(() => document.getElementById('v3-catalogo').scrollIntoView({ block: 'center' })); await espera(900); await foto(p, `explorar-${nombre}`);
    C.prueba('sin desborde horizontal', await ancho(p));
    await p.locator('[data-a="cat"][data-k="Apps"]').click(); await espera(700); C.prueba('en Apps sale', dice(await nexas(p)));
    await p.evaluate(() => document.getElementById('v3-catalogo').scrollIntoView({ block: 'center' })); await espera(700); await foto(p, `explorar-apps-${nombre}`);
    await p.locator('[data-a="cat"][data-k="Juego"]').click(); await espera(700); C.prueba('en Juegos no', (await nexas(p)).length === 0);
    await p.evaluate(() => window.LurvetaV3.ir('home')); await espera(1200);
    await p.fill('#nx-home', 'nexa'); await p.press('#nx-home', 'Enter'); await espera(2200);
    n = await nexas(p);
    C.prueba('al buscar «nexa» sale, y no gasta uso', dice(n) && visto.chat === 0 && await p.evaluate(f => document.querySelector('main.v3-scr').innerText.includes(f), frase), JSON.stringify([n, visto]));
    await foto(p, `buscar-nexa-${nombre}`);
    await p.fill('#nx-q', '¿qué puede hacer nexa?'); await p.press('#nx-q', 'Enter'); await espera(1800);
    C.prueba('una pregunta sobre Nexa sigue yendo a la conversación', visto.chat === 1 && (await nexas(p)).length === 0, JSON.stringify(visto));
    C.prueba('sin errores de JavaScript', !err.length, err.join(' | '));
    await ctx.close();
  }
  C.seccion('Con error, sin respuesta o algo raro: «MUY PRONTO», y lo demás igual');
  for (const [nombre, r] of [['error del servidor', 500], ['sin respuesta', 'sin red'], ['algo raro', []], ['abierta, pero sin versión', { ...ABIERTA, version: null }]]) {
    const { ctx, p, err } = await contexto(r); await biblioteca(p);
    const home = await nexas(p), losas = await p.locator('#v3-nuevo [data-a="abrir"]').count(); await p.locator('#v3-nuevo [data-a="ver-todo"]').click(); await espera(1200);
    const ex = await nexas(p), pronto = l => l.length === 1 && l[0].texto.includes('MUY PRONTO') && !/beta/i.test(l[0].texto + l[0].voz);
    C.prueba(`${nombre}: sale en Inicio y en Explorar`, pronto(home) && losas === 1 && pronto(ex) && !err.length, JSON.stringify([home, losas, ex, err]));
    await ctx.close();
  }
  {
    const { ctx, p, err } = await contexto('tarde'); await biblioteca(p);
    const medir = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('#v3-nuevo > div > *')].map(x => { const c = x.getBoundingClientRect(); return [c.x, c.y, c.width, c.height].map(Math.round); })));
    const antes = await nexas(p), a = await medir(); await espera(4500); const luego = await nexas(p), l = await medir();
    C.prueba('si tarda en contestar que abrió: pasa de «MUY PRONTO» a «BETA» en el sitio, sin moverse nada', antes[0].texto.includes('MUY PRONTO') && luego.length === 1 && luego[0].texto.includes('BETA') && /, beta\./.test(luego[0].voz) && a === l && !err.length, JSON.stringify([antes, luego, a, l, err]));
    await ctx.close();
  }
  C.seccion('La portada');
  {
    const { ctx, p } = await contexto(ABIERTA); await p.goto(`${web.url}/`, { waitUntil: 'domcontentloaded' }); await espera(1500);
    const a = p.locator('.casa .sala.ve a[href="/nexa/"]'); C.prueba('la portada ofrece «Descargar Nexa» a la vista, para Android', await a.count() === 1 && /^Descargar Nexa\s+Para Android$/.test((await a.innerText()).trim()) && await a.evaluate(x => x.getBoundingClientRect().bottom <= innerHeight), await a.allInnerTexts());
    await foto(p, 'portada-nexa'); const pie = p.locator('.pie a[href="/nexa/"]'); C.prueba('y la enlaza con texto en el pie', await pie.count() === 1 && /Nexa para Android/.test(await pie.innerText()));
    await Promise.all([p.waitForURL('**/nexa/', { waitUntil: 'domcontentloaded', timeout: 8000 }).catch(() => {}), a.press('Enter')]); C.prueba('el botón abre la página de Nexa', new URL(p.url()).pathname === '/nexa/', p.url()); await ctx.close();
  }
  await b.close(); web.cerrar();
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
