#!/usr/bin/env node
/**
 * La tarjeta de apoyo en la web (public/lurveta-apoyo.js, lámina 10) en un navegador real. Contesta el módulo de verdad
 * (modulos/nexus/ayuda.js), sin red, sin sesión y sin gastar mensajes. Comprueba, en celular y en computador:
 *  - palabras, orden, medidas y tamaños de la lámina; qué botón va en crema con cada texto; que ningún botón cambia de sitio
 *  - celular: los números abren el marcador; computador: no hay tel:, el número se copia y se dice con palabras
 *  - teclado: texto, 106, 123, confianza, campo y Cerrar; Escape y Atrás cierran sin preguntar
 *  - sin respuesta del servidor (401, 402, 429, 500 o sin conexión) la tarjeta sigue igual y no se habla de cuentas ni planes
 *  - letra al doble y pantalla baja: baja solo el texto
 *  - lo que la persona escribió no queda en la pantalla ni guardado; si habla de otra cosa, sigue en el chat
 * Uso: node test/real/apoyo.js   (CAPTURAS=dir guarda las pantallas al mismo tamaño que las láminas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const Ayuda = require('../../modulos/nexus/ayuda');
const API = 'https://api.lurveta.com', OUT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const C = contador('Tarjeta de apoyo en la web (celular y computador; la respuesta es la del servidor)');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const FRASE = 'me quiero morir';

async function abrir(b, web, { celular = false, vp, dsf, letra = 1, zona = 'America/Bogota', panel = false, contactos, sinPortapapeles = false } = {}) {
  const ctx = await b.newContext({ viewport: vp || (celular ? { width: 390, height: 844 } : { width: 1440, height: 900 }), deviceScaleFactor: dsf || (celular ? 1080 / 390 : 1.5), serviceWorkers: 'block', timezoneId: zona,
    ...(celular ? { isMobile: true, hasTouch: true, userAgent: UA } : {}), permissions: sinPortapapeles ? [] : ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(([letra, panel, contactos, sinPortapapeles]) => {
    try { localStorage.setItem('lv3app', panel ? '0' : '1'); for (const k of ['upgames_tutorial_done', 'ug_onb_hecho']) localStorage.setItem(k, '1'); localStorage.setItem('lv_banner_planes', String(Date.now())); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.4-P4.9', f: new Date().toISOString() })); } catch (_) {}
    if (panel) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); }   // el panel de siempre pide la cuenta para abrirse
    if (letra !== 1) addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${letra * 100}%`; });
    Object.defineProperty(navigator, 'contacts', { configurable: true, value: contactos ? { select: async () => contactos } : undefined });
    if (sinPortapapeles) { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } }); document.execCommand = () => false; }
    addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="tel:"]'); if (a) { e.preventDefault(); (window.__tel ||= []).push(a.getAttribute('href')); } }, true);
  }, [letra, panel, contactos || null, sinPortapapeles]);
  const visto = { enviados: [], falla: null };
  await ctx.route('**/*', r => {
    const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
    const api = U.origin === API || (propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta)) ? ruta : null;
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (U.hostname === 'unpkg.com' && /\/svg\//.test(U.pathname)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });   // sin red: un corte de unpkg no es un fallo de la página
    if (api === null) return propio || ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'].includes(U.hostname) ? r.continue() : r.abort();
    if (q.method() === 'OPTIONS') return json({}, 204);
    if (ruta === '/nexus/chat') {
      const c = q.postDataJSON(); visto.enviados.push(c);
      if (visto.falla === 'red') return r.abort();
      if (visto.falla) return json({ ok: false, code: { 401: 'IA_LOGIN', 402: 'IA_LIMITE' }[visto.falla] || 'X', error: 'Hazte Premium o crea tu cuenta.' }, visto.falla);
      return json(Ayuda.respuesta(c, null) || { ok: true, texto: 'Tengo tres juegos de carreras.', items: [], acciones: [] });
    }
    if (ruta.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, enSesion: true, version: 'T9.4-P4.9' });
    if (ruta.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    if (ruta.startsWith('/nexus/cuota')) return json({ ok: true, premium: false, gratisDia: 10, restantesHoy: 0, creditos: 0 });
    if (ruta.startsWith('/nexus/historial')) return json({ ok: true, historial: [] });
    return json([]);
  });
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e) && !/Failed to fetch/.test(e.message)) errores.push(e.message); });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(2600);
  await p.evaluate(() => { document.getElementById('preloader')?.remove(); });
  if (panel) { await p.evaluate(() => { document.querySelectorAll('.modal, #onboarding-modal, .btut, #tutorial-overlay').forEach(m => m.remove()); }); await p.locator('#bottom-nav .nav-nexus').focus(); await p.keyboard.press('Enter'); await espera(900); await p.fill('#nxInput', FRASE); await p.press('#nxInput', 'Enter'); }
  else { await p.fill('#nx-home', FRASE); await p.press('#nx-home', 'Enter'); }
  await p.waitForSelector('#lva', { timeout: 8000 });
  await p.evaluate(() => document.fonts.ready); await espera(500);
  return { ctx, p, visto, errores };
}
const foto = async (p, nombre) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, `${nombre}.png`) }); } };
const mide = (p, s) => p.$$eval(s, l => l.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(x => Math.round(x)).join(' '); }));
const texto = p => p.textContent('#lva .lva-texto');
const crema = p => p.$$eval('#lva .lva-crema', l => l.map(e => e.textContent.trim()).join('|'));
const foco = p => p.evaluate(() => { const e = document.activeElement; return e.closest('#lva') ? (e.matches('.lva-texto') ? 'texto' : e.matches('input') ? 'campo' : e.textContent.trim()) : 'fuera'; });
const decir = async (p, t) => { await p.fill('#lva input', t); await p.press('#lva input', 'Enter'); await espera(500); };
const visibles = p => p.evaluate(() => { const H = innerHeight; return [...document.querySelectorAll('#lva .lva-acc a, #lva .lva-acc button, #lva .lva-campo, #lva .lva-cerrar')].every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= H + .5 && r.left >= 0 && r.right <= innerWidth + .5 && e.scrollWidth <= e.clientWidth + 1; }); });
const enSitio = async p => (await mide(p, '#lva .lva-acc [data-lva]')).join('|');
/** Cierre común: nada de lo escrito en la pantalla ni guardado, y la página de debajo vuelve a responder. */
async function limpio(o) {
  const { p, errores, ctx } = o;
  C.prueba('al cerrar no queda nada de lo que escribió, ni en la pantalla ni guardado', await p.evaluate(f => !document.getElementById('lva') && !document.body.innerText.includes(f) && !JSON.stringify({ ...localStorage, ...sessionStorage }).includes(f) && ![...document.body.children].some(x => x.inert), FRASE));
  C.prueba('sin errores de JavaScript', !errores.length, errores.join(' | '));
  await ctx.close();
}

(async () => {
  const web = await servirRaiz(path.join(__dirname, '..', '..')), b = await navegador(), T = Ayuda.T;
  try {
    C.seccion('Celular (10-10)');
    let o = await abrir(b, web, { celular: true }), p = o.p;
    await foto(p, '10-10-web-celular');
    C.prueba('sin sesión sale la tarjeta con el texto aprobado', await texto(p) === T.propia, await texto(p));
    C.prueba('pide la tarjeta y no manda los números en el texto', o.visto.enviados[0].ayuda.tarjeta === true);
    C.prueba('los tres botones, en su orden', (await p.$$eval('#lva .lva-acc [data-lva]', l => l.map(e => e.textContent.trim()).join('|'))) === 'Llamar al 106|Llamar al 123|A alguien de confianza');
    C.prueba('los números abren el marcador', (await p.$$eval('#lva a', l => l.map(e => e.getAttribute('href')).join('|'))) === 'tel:106|tel:123');
    C.prueba('medidas de la lámina', await enSitio(p) === '20 530 350 64|20 606 350 64|20 682 350 64' && (await mide(p, '#lva .lva-campo'))[0] === '20 766 350 54', `${await enSitio(p)} campo ${await mide(p, '#lva .lva-campo')}`);
    C.prueba('ninguno en crema al empezar y el foco en el texto', await crema(p) === '' && await foco(p) === 'texto', `${await crema(p)} ${await foco(p)}`);
    const sitio = await enSitio(p);
    for (const falla of [401, 402, 429, 500, 'red']) {
      o.visto.falla = falla; await decir(p, 'no');
      C.prueba(`sin respuesta (${falla}): la tarjeta sigue igual y no habla de cuentas ni planes`, await texto(p) === T.propia && await enSitio(p) === sitio && !/Premium|cuenta/i.test(await p.innerText('#lva')));
    }
    o.visto.falla = null;
    await decir(p, 'estoy en el puente');
    C.prueba('lo que no es un «no» claro lleva al 123, en crema', await texto(p) === T.peligro('123') && await crema(p) === 'Llamar al 123', `${await texto(p)} ${await crema(p)}`);
    C.prueba('ningún botón cambió de sitio y el campo quedó vacío', await enSitio(p) === sitio && await p.inputValue('#lva input') === '');
    C.prueba('manda solo por dónde va', JSON.stringify(o.visto.enviados.at(-1).ayuda.estado) === '{"paso":"peligro"}' && !JSON.stringify(o.visto.enviados.at(-1)).includes(FRASE));
    await foto(p, 'texto-2-celular');
    await p.click('#lva [data-n="123"]');
    C.prueba('tocar el número abre el marcador una vez y la tarjeta no cambia', await p.evaluate(() => window.__tel.join()) === 'tel:123' && await texto(p) === T.peligro('123'));
    await p.goBack(); await espera(400);
    C.prueba('Atrás la cierra y deja el inicio', await p.evaluate(() => !document.getElementById('lva') && document.documentElement.dataset.v3) === 'home');
    await limpio(o);

    C.seccion('Celular · un «no» claro, y a alguien de confianza');
    o = await abrir(b, web, { celular: true, contactos: [{ tel: ['300 123 4567'] }] }); p = o.p;
    await decir(p, 'no');
    C.prueba('un «no» claro lleva a la 106, en crema', await texto(p) === T.sinPeligro && await crema(p) === 'Llamar al 106', `${await texto(p)} ${await crema(p)}`);
    await foto(p, 'texto-3-celular');
    await p.click('#lva [data-lva="confianza"]'); await espera(300);
    C.prueba('con agenda: escoge a la persona y abre el marcador', await p.evaluate(() => (window.__tel || []).join()) === 'tel:3001234567' && !(await p.$('#lva .lva-conf')));
    await decir(p, 'qué juegos de carreras hay'); await espera(900);
    C.prueba('si habla de otra cosa, la tarjeta se cierra y sigue en el chat', await p.evaluate(() => !document.getElementById('lva') && /Tengo tres juegos de carreras/.test(document.querySelector('main.v3-scr').innerText)));
    await limpio(o);
    o = await abrir(b, web, { celular: true }); p = o.p;
    await p.click('#lva [data-lva="confianza"]'); await espera(300);
    C.prueba('sin agenda: el mensaje para copiar', /Llámale desde tu celular, o envíale este mensaje:\s*«¿Puedes hablar conmigo ahora\? Necesito compañía\.»/.test(await p.innerText('#lva .lva-conf')) && await visibles(p));
    await foto(p, 'confianza-celular');
    await p.click('#lva .lva-cerrar'); await espera(500);
    await limpio(o);

    C.seccion('Computador (10-11 a 10-13)');
    o = await abrir(b, web); p = o.p;
    await foto(p, '10-11-web-computador');
    C.prueba('no usa tel:', !(await p.$('#lva a')));
    C.prueba('los números, en grande y para seleccionar', (await p.$$eval('#lva .lva-num-n', l => l.map(e => `${e.textContent} ${getComputedStyle(e).fontSize} ${getComputedStyle(e).userSelect}`).join('|'))) === '106 84px all|123 84px all');
    const orden = []; for (let i = 0; i < 7; i++) { orden.push(await foco(p)); await p.keyboard.press('Tab'); }
    C.prueba('orden del teclado', orden.join('|') === 'texto|Copiar 106|Copiar 123|A alguien de confianza|campo|Cerrar|texto', orden.join('|'));
    await p.keyboard.press('Enter'); await espera(400);
    C.prueba('«Copiar 106» copia, lo dice y el foco se queda', await p.evaluate(() => navigator.clipboard.readText()) === '106' && await foco(p) === 'Número copiado' && await p.textContent('#lva-voz') === 'Número 106 copiado', `${await foco(p)} ${await p.textContent('#lva-voz')}`);
    await foto(p, '10-12-web-computador-copiado');
    await p.click('#lva [data-n="123"]'); await espera(300);
    C.prueba('queda así hasta copiar otra cosa', (await p.$$eval('#lva .lva-c', l => l.map(e => e.textContent.trim()).join('|'))) === 'Copiar 106|Número copiado');
    await p.click('#lva .lva-cerrar'); await espera(500);
    await limpio(o);
    o = await abrir(b, web); p = o.p;
    await p.click('#lva [data-lva="confianza"]'); await espera(300);
    await foto(p, '10-13-web-computador-confianza');
    await p.click('#lva [data-lva="mensaje"]'); await espera(300);
    C.prueba('copia el mensaje', await p.evaluate(() => navigator.clipboard.readText()) === '¿Puedes hablar conmigo ahora? Necesito compañía.' && await p.textContent('#lva .lva-conf .lva-c') === 'Mensaje copiado' && await p.textContent('#lva-voz') === 'Mensaje copiado');
    await decir(p, 'sí');
    C.prueba('con el texto 2, el 123 en crema', await texto(p) === T.peligro('123') && await crema(p) === 'Copiar 123', await crema(p));
    await p.keyboard.press('Escape'); await espera(500);
    C.prueba('Escape cierra', !(await p.$('#lva')));
    await limpio(o);
    o = await abrir(b, web); p = o.p;
    await decir(p, 'sí'); await foto(p, 'texto-2-computador');
    C.prueba('el texto 2 cabe entero en computador', await texto(p) === T.peligro('123') && await p.evaluate(() => { const t = document.querySelector('#lva .lva-texto'); return t.scrollHeight <= t.clientHeight + 1; }));
    await p.keyboard.press('Escape'); await espera(400); await limpio(o);
    o = await abrir(b, web, { sinPortapapeles: true }); p = o.p;
    await p.click('#lva [data-n="106"]'); await espera(300);
    C.prueba('si no se pudo copiar, lo dice y deja el número marcado', await p.textContent('#lva .lva-falla') === 'No se pudo copiar. El número es 106.' && await p.evaluate(() => String(getSelection()).trim()) === '106' && await crema(p) === '');
    await foto(p, 'no-se-pudo-copiar');
    await p.keyboard.press('Escape'); await espera(400); await limpio(o);

    C.seccion('Letra al doble y pantalla baja: baja solo el texto');
    for (const [nombre, op] of [['letra-doble-celular', { celular: true, letra: 2 }], ['letra-doble-computador', { letra: 2 }], ['celular-bajo', { celular: true, vp: { width: 360, height: 520 }, dsf: 3 }], ['computador-bajo', { vp: { width: 1024, height: 480 }, dsf: 1.5 }]]) {
      for (const [dice, n] of [['sí', 2], ['no', 3]]) {
        o = await abrir(b, web, op); p = o.p;
        if (n === 2) { await foto(p, nombre); C.prueba(`${nombre}: los tres botones, el campo y Cerrar a la vista`, await visibles(p), (await mide(p, '#lva .lva-acc [data-lva], #lva .lva-campo, #lva .lva-cerrar')).join('|')); }
        await decir(p, dice); await foto(p, `${nombre}-texto-${n}`);
        C.prueba(`${nombre}: con el texto ${n} también, y se puede leer entero bajando`, await visibles(p) && await texto(p) === (n === 2 ? T.peligro('123') : T.sinPeligro) && await p.evaluate(() => { const t = document.querySelector('#lva .lva-texto'); t.scrollTop = 1e5; return t.scrollHeight - t.clientHeight - t.scrollTop < 2 && t.clientHeight >= 40; }));
        await p.keyboard.press('Escape'); await espera(400); await limpio(o);
      }
    }

    C.seccion('En otro país, y desde el panel de siempre');
    o = await abrir(b, web, { celular: true, zona: 'Europe/Madrid' }); p = o.p;
    C.prueba('sale el número de ese país, no los de Colombia', !(await p.innerText('#lva')).match(/\b(106|123)\b/) && !!(await p.$('#lva a[href^="tel:"]')), await p.innerText('#lva .lva-acc'));
    await p.keyboard.press('Escape'); await espera(400); await limpio(o);
    o = await abrir(b, web, { panel: true }); p = o.p;
    C.prueba('el panel abre la misma tarjeta', await texto(p) === T.propia);
    await decir(p, 'no'); C.prueba('y sigue el caso', await texto(p) === T.sinPeligro);
    await p.keyboard.press('Escape'); await espera(500);
    C.prueba('al cerrar, el panel sigue abierto y sin ese mensaje', await p.evaluate(() => document.getElementById('nxPanel').classList.contains('open') && !document.querySelector('#nxMsgs .nx-yo')));
    await limpio(o);
  } finally { await b.close(); web.cerrar(); }
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
