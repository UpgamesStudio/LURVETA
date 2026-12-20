#!/usr/bin/env node
/**
 * Nexa (IA de Lurveta, Rediseño 01) en un navegador real, con la API simulada (no toca producción ni cobra):
 *  apertura/cierre y retorno de foco, expansión, bienvenida y tarjetas, envío, error, límite (402), cuotas,
 *  nuevo chat, conversación al reabrir, dictado (API de voz simulada), cuentas personal/profesional, sin sesión,
 *  temas claro/oscuro, anchos 320–1440, cambio de tamaño, teclado virtual (visualViewport simulado) y movimiento reducido.
 * Uso: node test/real/nexa.js   (CAPTURAS=dir guarda capturas)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));

/** opciones: sesion, modo ('oscuro'|'claro'), cuenta ('personal'|'business'), premium, voz, chat: () => [status, body] */
async function abrir(b, web, vp, o = {}) {
  const op = { sesion: true, modo: 'oscuro', cuenta: 'personal', premium: false, voz: false, ...o };
  const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', reducedMotion: op.reducido ? 'reduce' : 'no-preference', ...(vp.width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s, modo, voz]) => {
    try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('lv3app', '0');   /* vistas de siempre (la app v3 se prueba en v3app.js) */ localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('ug_modo', modo);
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); }
    } catch (_) {}
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    if (voz) window.SpeechRecognition = class { start() { window.__rec = this; } stop() { this.onend?.(); } };
  }, [op.sesion, op.modo, op.voz]);
  const visto = { chat: [], borrados: 0 };
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url, iconos = U.hostname === 'unpkg.com' && ruta.startsWith('/ionicons@');   // origen exacto, no prefijo de la URL
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API || local ? ruta : null;
    const j = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (iconos && /\/dist\/ionicons\/svg\//.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
    if (api === null) return propio || iconos ? r.continue() : r.abort();
    if (q.method() === 'OPTIONS') return j({}, 204);
    const tok = (q.headers().authorization || '').replace(/^Bearer /, ''); (visto.reqs ||= []).push({ m: q.method(), api, cuenta: tok[0] || '' });   // cuenta: primera letra del token de prueba
    const cuota = { premium: op.premium, restantesHoy: 8 - visto.chat.length, gratisDia: 10, creditos: 0 };
    if (api.startsWith('/nexus/cuota')) return setTimeout(() => j({ ok: true, ...cuota, ...(op.cuotaDe ? op.cuotaDe(tok[0]) : {}) }), op.cuotaMs || 0);
    if (api.startsWith('/nexus/historial')) {
      if (q.method() === 'DELETE') { visto.borrados++; (visto.borradosDe ||= []).push(tok[0]); return setTimeout(() => op.borrarFalla ? j({ ok: false }, 500) : j({ ok: true }), op.borrarMs || 0); }
      visto.hist = (visto.hist || 0) + 1;
      if (visto.hist <= (op.historialFalla || 0)) return j({ ok: false }, 500);
      return setTimeout(() => j({ ok: true, historial: op.historialDe ? op.historialDe(tok[0]) : op.historial || [] }), op.historialMs || 0);
    }
    if (api.startsWith('/nexus/chat')) {
      visto.chat.push(JSON.parse(q.postData() || '{}'));
      const [st, body] = op.chat ? op.chat(visto.chat.length) : [200, { ok: true, texto: 'Puedes **explorar** el catálogo:\n- Juegos\n- Mods', items: [], acciones: [{ tipo: 'ir_a', valor: 'main', etiqueta: 'Ir al inicio' }] }];
      return setTimeout(() => j({ ...body, cuota: { ...cuota, restantesHoy: 8 - visto.chat.length } }, st), op.chatMs || 0);
    }
    if (api.startsWith('/business/me')) return j({ success: true, modo: op.cuenta, rev: 1, workspace: op.cuenta === 'business' ? { id: 'ws_test' } : null, espacios: [], invitaciones: 0 });
    return j([]);
  });
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e) && !/Failed to fetch/.test(e.message) && e.message !== 'undefined') errores.push(e.message); });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(2200);
  await p.evaluate(() => { document.getElementById('preloader')?.remove(); document.querySelectorAll('.modal, #onboarding-modal, .btut, #tutorial-overlay').forEach(m => m.remove?.()); });
  return { ctx, p, visto, errores };
}
const abierto = p => p.evaluate(() => { const e = document.getElementById('nxPanel'); return e.classList.contains('open') && getComputedStyle(e).visibility === 'visible'; });
const enviar = async (p, t) => { await p.fill('#nxInput', t); await p.press('#nxInput', 'Enter'); await espera(900); };
const luz = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (r * 299 + g * 587 + b * 114) / 1000; };

(async () => {
  const C = contador('Nexa · IA de Lurveta (Rediseño 01)');
  const web = await servirRaiz(), b = await navegador();
  const errores = [];

  for (const [nombre, vp] of [['móvil', { width: 390, height: 844 }], ['escritorio', { width: 1440, height: 900 }]]) {
    C.seccion(`Flujo completo · ${nombre}`);
    const { ctx, p, visto, errores: err } = await abrir(b, web, vp);
    const movil = vp.width < 900;
    await p.locator('#bottom-nav .nav-nexus').focus();
    await p.keyboard.press('Enter'); await espera(900);
    C.prueba('se abre desde la barra y es un diálogo llamado Nexa', await abierto(p) && await p.evaluate(() => { const e = document.getElementById('nxPanel'); return e.getAttribute('role') === 'dialog' && /Nexa/.test(e.getAttribute('aria-label')) && e.querySelector('.nx-name').textContent === 'Nexa' && e.querySelector('.nx-sub').textContent === 'IA de Lurveta'; }));
    const hola = await p.evaluate(() => ({ h: document.querySelector('#nxMsgs .nx-hola h3')?.innerText.replace(/\s+/g, ' '), sub: document.querySelector('#nxMsgs .nx-hola p')?.textContent,
      tarjetas: [...document.querySelectorAll('#nxMsgs .nx-sug')].map(x => x.innerText.replace(/\s+/g, ' ').trim()), anchos: [...document.querySelectorAll('#nxMsgs .nx-sug')].map(x => Math.round(x.getBoundingClientRect().width)),
      ph: document.getElementById('nxInput').placeholder, img: document.querySelector('#nxMsgs .nx-core img')?.naturalWidth, viejo: /nexus|nexza/i.test(document.getElementById('nxPanel').innerText) }));
    C.prueba('bienvenida: titular, subtítulo y placeholder de la referencia', hola.h === 'Más allá de una respuesta.' && hola.sub === '¿Qué quieres explorar hoy?' && hola.ph === 'Pregúntale a Nexa…', JSON.stringify(hola));
    C.prueba('tres tarjetas del mismo tamaño', JSON.stringify(hola.tarjetas) === JSON.stringify(['Explorar Lurveta', 'Resolver una duda', 'Aprender algo nuevo']) && Math.max(...hola.anchos) - Math.min(...hola.anchos) <= 1, JSON.stringify(hola));
    C.prueba('el núcleo carga (AVIF/WebP/JPG) y el panel no dice «Nexus» ni «Nexza»', hola.img === 880 && !hola.viejo, JSON.stringify(hola));
    const caja = await p.evaluate(() => { const r = i => document.getElementById(i).getBoundingClientRect(); return { cab: r('app-header').bottom, barra: document.querySelector('#nxPanel .nx-hdr').getBoundingClientRect().top, panel: r('nxPanel'), nav: r('bottom-nav').top, form: r('nxForm').bottom, tapaNav: document.elementFromPoint(innerWidth / 2, r('bottom-nav').top + 20)?.closest('#nxPanel') != null, cabArriba: document.elementFromPoint(40, r('app-header').top + 20)?.closest('#app-header') != null, alto: innerHeight, ancho: innerWidth }; });
    if (movil) {
      const pc = await p.evaluate(() => { const oculto = q => [...document.querySelectorAll(q)].every(e => { const c = getComputedStyle(e); return c.visibility === 'hidden' && c.pointerEvents === 'none'; }), P = document.getElementById('nxPanel').getBoundingClientRect(), H = document.querySelector('#nxPanel .nx-hdr').getBoundingClientRect();
        const arriba = document.elementFromPoint(innerWidth / 2, 30), abajo = document.elementFromPoint(innerWidth / 2, innerHeight - 30);
        return { cab: oculto('#app-header'), nav: oculto('#bottom-nav'), flot: oculto('#tut-fab, .ugm, #nxFab'), panel: [P.top, P.left, P.width, P.height], hdr: H.top, arriba: !!arriba?.closest('#nxPanel'), abajo: !!abajo?.closest('#nxPanel'), exp: getComputedStyle(document.getElementById('nxExpBtn')).display, cabeceras: [...document.querySelectorAll('header, .nx-hdr')].filter(e => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0).length }; });
      C.prueba('móvil: pantalla completa; la cabecera de Lurveta, la barra inferior y los flotantes se ocultan', pc.cab && pc.nav && pc.flot && pc.arriba && pc.abajo && pc.panel[0] === 0 && pc.panel[1] === 0 && pc.panel[2] === vp.width && pc.panel[3] === vp.height, JSON.stringify(pc));
      C.prueba('móvil: una sola cabecera (la de Nexa) pegada arriba, sin hueco reservado, y sin botón «expandir»', pc.cabeceras === 1 && pc.hdr <= 12 && pc.exp === 'none' && caja.form <= caja.alto, JSON.stringify(pc));
    }
    else C.prueba('escritorio: ventana flotante dentro de la pantalla, sin estirar el diseño móvil', caja.panel.width <= 460 && caja.panel.right <= caja.ancho && caja.panel.bottom <= caja.alto && caja.panel.top >= 0, JSON.stringify(caja.panel));
    C.prueba('la cuota real se muestra bajo el compositor', /8 de 10 mensajes gratis hoy/.test(await p.locator('#nxCuota').innerText()));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `nexa-bienvenida-${nombre}.png`) });

    if (!movil) {
      await p.locator('#nxExpBtn').click(); await espera(400);
      const exp = await p.evaluate(() => { const e = document.getElementById('nxPanel'), r = e.getBoundingClientRect(), b = document.getElementById('nxExpBtn'); return { on: e.classList.contains('expanded'), ap: b.getAttribute('aria-pressed'), et: b.getAttribute('aria-label'), w: r.width, top: r.top, sinDesborde: document.documentElement.scrollWidth <= innerWidth + 1, nucleo: document.querySelector('.nx-core').getBoundingClientRect().width }; });
      C.prueba('expandir: ocupa la pantalla, anuncia su estado y el arte no se estira', exp.on && exp.ap === 'true' && exp.et === 'Reducir' && exp.w > 1000 && exp.sinDesborde && exp.nucleo <= 620, JSON.stringify(exp));
      await p.locator('#nxExpBtn').click(); await espera(400);
      C.prueba('reducir vuelve al tamaño normal', await p.evaluate(() => !document.getElementById('nxPanel').classList.contains('expanded') && document.getElementById('nxExpBtn').getAttribute('aria-pressed') === 'false'));
    }

    await p.locator('#nxMsgs .nx-sug').nth(1).click(); await espera(200);
    C.prueba('«Resolver una duda» deja escribir la pregunta (no inventa un envío)', visto.chat.length === 0 && await p.evaluate(() => document.activeElement.id === 'nxInput'));
    await p.fill('#nxInput', '¿Qué es Lurveta?'); await p.press('#nxInput', 'Enter'); await espera(200);
    C.prueba('transición: la bienvenida sale animada sobre la conversación aunque la respuesta sea inmediata', await p.evaluate(() => { const h = document.querySelector('#nxPanel .nx-body > .nx-hola.nx-sale'); return !!h && getComputedStyle(h).animationName === 'nxSale' && document.querySelectorAll('#nxMsgs .nx-msg').length >= 1; }));
    await espera(800);
    const conv = await p.evaluate(() => ({ yo: document.querySelector('#nxMsgs .nx-yo .nx-bub')?.textContent, ia: document.querySelector('#nxMsgs .nx-ia .nx-bub')?.innerHTML, hola: !!document.querySelector('#nxPanel .nx-hola'), act: document.querySelector('#nxMsgs .nx-act')?.textContent.trim(), cuota: document.getElementById('nxCuota').innerText }));
    C.prueba('enviar: mensaje, respuesta con formato (negrita y lista) y acción', conv.yo === '¿Qué es Lurveta?' && /<b>explorar<\/b>/.test(conv.ia) && /<li>Juegos<\/li>/.test(conv.ia) && /Ir al inicio/.test(conv.act) && visto.chat[0].mensaje === '¿Qué es Lurveta?', JSON.stringify(conv));
    C.prueba('la bienvenida se retira al empezar la conversación y la cuota baja', !conv.hola && /7 de 10/.test(conv.cuota), JSON.stringify(conv));
    C.prueba('cabecera y compositor siguen visibles en conversación', await p.evaluate(() => ['.nx-hdr', '#nxForm'].every(s => { const r = document.querySelector('#nxPanel ' + s).getBoundingClientRect(); return r.height > 40 && r.top >= 0 && r.bottom <= innerHeight; })));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `nexa-conversacion-${nombre}.png`) });

    await p.keyboard.press('Escape'); await espera(500);
    C.prueba('Escape cierra y el foco vuelve al botón que la abrió', !(await abierto(p)) && await p.evaluate(() => document.activeElement.classList.contains('nav-nexus')), await p.evaluate(() => document.activeElement.tagName + '#' + document.activeElement.id + '.' + document.activeElement.className + ' nav=' + getComputedStyle(document.getElementById('bottom-nav')).visibility + '/' + getComputedStyle(document.getElementById('bottom-nav')).display));
    await p.evaluate(() => nxToggle()); await espera(700);
    C.prueba('al reabrir conserva la conversación', await p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-msg').length === 2 && !document.querySelector('#nxMsgs .nx-hola')));
    await p.locator('#nxNuevo').click(); await espera(400);
    C.prueba('«Nuevo chat» restaura la bienvenida y borra el historial en el servidor', visto.borrados === 1 && await p.evaluate(() => !!document.querySelector('#nxMsgs .nx-hola .nx-core') && !document.querySelector('#nxMsgs .nx-msg')));
    await p.locator('#nxMsgs .nx-sug').first().click(); await espera(900);
    C.prueba('«Explorar Lurveta» pregunta al asistente real', visto.chat.length === 2 && /Lurveta/.test(visto.chat[1].mensaje) && await p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-ia').length === 1));
    await p.locator('#nxPanel .nx-ibtn-x').click(); await espera(500);
    C.prueba('el botón cerrar cierra; cerrada, el panel no es alcanzable', !(await abierto(p)) && await p.evaluate(() => getComputedStyle(document.getElementById('nxPanel')).visibility === 'hidden' && !document.body.classList.contains('nx-open')));
    C.prueba('sin desborde horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    errores.push(...err.map(e => `${nombre}: ${e}`));
    await ctx.close();
  }

  C.seccion('Errores, límite y cuotas');
  {
    const { ctx, p, errores: err } = await abrir(b, web, { width: 390, height: 844 }, { chat: n => n === 1 ? [500, { ok: false, error: 'Servicio no disponible' }] : [402, { ok: false, code: 'IA_LIMITE', error: 'Llegaste al límite de hoy.' }] });
    await p.evaluate(() => nxToggle()); await espera(700);
    await enviar(p, 'hola');
    C.prueba('error del servidor: aviso en la conversación y se puede volver a enviar', await p.evaluate(() => /Servicio no disponible/.test(document.querySelector('#nxMsgs .nx-err .nx-bub')?.textContent || '') && !document.getElementById('nxSend').disabled));
    await enviar(p, 'otra');
    C.prueba('límite diario (402): ofrece Lurs y Premium reales, sin simular respuesta', await p.evaluate(() => /límite/.test(document.querySelector('#nxMsgs .nx-upsell')?.parentElement.textContent || '') && document.querySelectorAll('#nxMsgs .nx-upsell-acc button').length === 2));
    errores.push(...err); await ctx.close();
    const pr = await abrir(b, web, { width: 390, height: 844 }, { premium: true });
    await pr.p.evaluate(() => nxToggle()); await espera(700);
    C.prueba('cuenta Premium: muestra «Nexa Premium» sin contador', await pr.p.evaluate(() => { const c = document.getElementById('nxCuota'); return c.classList.contains('prem') && /Nexa Premium/.test(c.innerText) && !/de 10/.test(c.innerText); }));
    errores.push(...pr.errores); await pr.ctx.close();
    // F3: con los dos límites de Premium, la app muestra cuánto queda y cuándo se reinicia cada uno
    const r3 = new Date(Date.now() + 2 * 3600e3).toISOString(), rs = new Date(Date.now() + 3 * 864e5).toISOString();
    const pl = await abrir(b, web, { width: 390, height: 844 }, { premium: true, cuotaDe: () => ({ premiumQuedan: 12, premiumLimites: [{ id: '3h', nombre: 'cada 3 horas', max: 50, usados: 38, quedan: 12, reinicio: r3 }, { id: 'semana', nombre: 'por semana', max: 700, usados: 90, quedan: 610, reinicio: rs }] }) });
    await pl.p.evaluate(() => nxToggle()); await espera(700);
    const txt = await pl.p.evaluate(() => document.getElementById('nxCuota').innerText);
    C.prueba('cuenta Premium: muestra lo que queda en cada límite y cuándo se reinicia', /te quedan 12/.test(txt) && /12\/50 cada 3 horas, se reinicia/.test(txt) && /610\/700 por semana, se reinicia/.test(txt), txt);
    errores.push(...pl.errores); await pl.ctx.close();
  }

  C.seccion('Regresiones de la Etapa 01.1');
  {
    // historial: la primera petición falla → se reintenta al volver a abrir (antes quedaba vacío hasta recargar)
    let { ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { historialFalla: 1, historial: [{ rol: 'user', texto: 'hola' }, { rol: 'assistant', texto: 'Soy NEXUS. Con Nexus puedes buscar.' }] });
    await p.evaluate(() => nxToggle()); await espera(700);
    const sin = await p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-msg').length);
    await p.keyboard.press('Escape'); await espera(400); await p.evaluate(() => nxToggle()); await espera(900);
    const con = await p.evaluate(() => [...document.querySelectorAll('#nxMsgs .nx-msg .nx-bub')].map(x => x.textContent));
    C.prueba('historial: si la primera carga falla, se reintenta al reabrir', sin === 0 && con.length === 2 && visto.hist === 2, JSON.stringify({ sin, con, n: visto.hist }));
    C.prueba('respuestas guardadas con el nombre antiguo se muestran como Nexa', con.length === 2 && /Soy Nexa\. Con Nexa/.test(con[1]) && !/nexus/i.test(con.join(' ')), con[1]);
    await ctx.close();

    // texto escrito mientras llega una respuesta o se borra el historial: no se pierde ni se envía dos veces
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { chatMs: 1400, borrarMs: 1400 }));
    await p.evaluate(() => nxToggle()); await espera(600);
    await p.fill('#nxInput', 'uno'); await p.press('#nxInput', 'Enter'); await espera(300);
    await p.fill('#nxInput', 'dos'); await p.press('#nxInput', 'Enter'); await espera(200);
    const enCurso = await p.inputValue('#nxInput');
    await espera(1800);
    C.prueba('escribir mientras llega la respuesta: el texto se conserva y no se envía dos veces', enCurso === 'dos' && await p.inputValue('#nxInput') === 'dos' && visto.chat.length === 1, JSON.stringify({ enCurso, envios: visto.chat.length }));
    await p.fill('#nxInput', ''); await p.locator('#nxPanel .nx-nuevo').click(); await espera(250);
    await p.fill('#nxInput', 'tres'); await p.press('#nxInput', 'Enter'); await espera(200);
    const borrando = await p.inputValue('#nxInput');
    await espera(1800);
    C.prueba('escribir mientras se borra el historial: el texto se conserva', borrando === 'tres' && await p.inputValue('#nxInput') === 'tres' && visto.chat.length === 1 && visto.borrados === 1, JSON.stringify({ borrando, envios: visto.chat.length }));
    await ctx.close();

    // aislamiento: la respuesta tardía de la sesión anterior no aparece en la cuenta nueva
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { chatMs: 1500, chat: () => [200, { ok: true, texto: 'RESPUESTA PRIVADA de la cuenta A', items: [], acciones: [] }] }));
    await p.evaluate(() => nxToggle()); await espera(600);
    await p.fill('#nxInput', 'dato privado de A'); await p.press('#nxInput', 'Enter'); await espera(300);
    await p.evaluate(() => { localStorage.setItem('token', 'y'.repeat(40)); localStorage.setItem('user_admin', 'otra'); nxClose(); nxToggle(); });   // cambio de cuenta en la misma pestaña
    await espera(2200);
    const tras = await p.evaluate(() => document.getElementById('nxMsgs').innerText);
    C.prueba('cambio de cuenta: ni la conversación ni la respuesta tardía de la sesión anterior aparecen', !/privad/i.test(tras) && !/cuenta A/.test(tras), tras.slice(0, 120));
    await p.fill('#nxInput', 'hola desde B'); await p.press('#nxInput', 'Enter'); await espera(2100);
    C.prueba('la cuenta nueva conversa con normalidad tras el cambio', await p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-msg').length === 2 && /hola desde B/.test(document.querySelector('#nxMsgs .nx-yo').textContent)));
    await ctx.close();

    // respuesta básica (IA no disponible): se avisa; y la acción de Academy lleva al curso
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { chat: () => [200, { ok: true, limitada: true, texto: 'Para aprender Python tienes este curso en Lurveta Academy.', items: [], acciones: [{ tipo: 'ir_a', valor: 'academy', curso: 'python-professional', etiqueta: 'Abrir curso' }, { tipo: 'ir_a', valor: 'academy', curso: '../x?y=1', etiqueta: 'Malo' }] }] }));
    await p.evaluate(() => { document.body.style.minHeight = '3000px'; scrollTo({ top: 600, behavior: 'instant' }); }); await espera(700);
    const y0 = await p.evaluate(() => scrollY);
    const estadoLib = () => ({ hdr: getComputedStyle(document.getElementById('app-header')).visibility, nav: getComputedStyle(document.getElementById('bottom-nav')).visibility, ov: document.body.style.overflow, clase: document.body.classList.contains('nx-open') }), prev = await p.evaluate(estadoLib);   // al bajar, la biblioteca ya esconde su cabecera: se compara con lo que había
    await p.evaluate(() => nxToggle()); await espera(600);
    await enviar(p, 'Quiero aprender Python');
    const nota = await p.evaluate(() => { const n = document.querySelector('#nxMsgs .nx-nota'); return n ? { t: n.textContent, v: n.getBoundingClientRect().height > 0 } : null; });
    C.prueba('respuesta básica: avisa de la disponibilidad limitada de la IA', !!nota && nota.v && /limitada/.test(nota.t), JSON.stringify(nota));
    await p.keyboard.press('Escape'); await espera(500);
    const y1 = await p.evaluate(() => scrollY);
    const rest = await p.evaluate(estadoLib);
    C.prueba('al cerrar Nexa la biblioteca queda como estaba (desplazamiento, cabecera y barra)', y0 > 300 && Math.abs(y1 - y0) <= 2 && JSON.stringify(rest) === JSON.stringify(prev) && !rest.clase && rest.ov === '', JSON.stringify({ y0, y1, prev, rest }));
    await p.evaluate(() => nxToggle()); await espera(600);
    const dest = await p.evaluate(() => { const bs = [...document.querySelectorAll('#nxMsgs .nx-act')]; const idas = []; const ir = location.assign; window.__ir = []; return bs.map(x => x.textContent.trim()); });
    await Promise.all([p.waitForURL(/academy\.html/, { timeout: 8000 }).catch(() => {}), p.locator('#nxMsgs .nx-act', { hasText: 'Abrir curso' }).click()]);
    C.prueba('acción «Abrir curso»: lleva a Academy con el curso', /\/academy\.html\?c=python-professional$/.test(p.url()), p.url() + ' ' + JSON.stringify(dest));
    await ctx.close();

    // conversación larga: cabecera y compositor fijos, mensajes con scroll y al final
    const largo = Array.from({ length: 60 }, (_, i) => ({ rol: i % 2 ? 'assistant' : 'user', texto: `mensaje ${i} ` + 'palabra '.repeat(30) }));
    for (const vp of [{ width: 320, height: 568 }, { width: 1440, height: 900 }]) {
      ({ ctx, p, visto } = await abrir(b, web, vp, { historial: largo }));
      await p.evaluate(() => nxToggle()); await espera(900);
      const m = await p.evaluate(() => { const c = document.getElementById('nxMsgs'), r = s => document.querySelector('#nxPanel ' + s).getBoundingClientRect(), h = r('.nx-hdr'), f = r('#nxForm');
        return { n: c.querySelectorAll('.nx-msg').length, scroll: c.scrollHeight > c.clientHeight, alFinal: c.scrollHeight - c.scrollTop - c.clientHeight < 40, resto: c.scrollHeight - c.scrollTop - c.clientHeight, sb: getComputedStyle(c).scrollBehavior, hdr: h.top >= 0 && h.height > 40, form: f.bottom <= innerHeight && f.height > 40, desborde: document.documentElement.scrollWidth - innerWidth,
          cabeceraApp: getComputedStyle(document.getElementById('app-header')).visibility }; });
      C.prueba(`conversación larga ${vp.width}px: los últimos 24 mensajes con scroll, al final, cabecera y compositor a la vista`, m.n === 24 && m.scroll && m.alFinal && m.hdr && m.form && m.desborde <= 1, JSON.stringify(m));
      if (vp.width >= 900) C.prueba('escritorio: Nexa sigue siendo ventana flotante y la cabecera de Lurveta no se oculta', m.cabeceraApp === 'visible' && await p.evaluate(() => document.getElementById('nxPanel').getBoundingClientRect().width <= 460));
      await ctx.close();
    }
  }

  C.seccion('Concurrencia: cambio de cuenta durante GET, POST y DELETE (respuestas retrasadas)');
  {
    // Tokens de prueba: la cuenta A es 'xxxx…' (la que deja abrir()) y la B 'yyyy…'. El servidor simulado guarda un historial por cuenta.
    const hist = { x: [{ rol: 'user', texto: 'secreto de A' }, { rol: 'assistant', texto: 'respuesta privada de A' }], y: [{ rol: 'user', texto: 'pregunta de B' }, { rol: 'assistant', texto: 'respuesta de B' }] };
    const aB = p => p.evaluate(() => { localStorage.setItem('token', 'y'.repeat(40)); localStorage.setItem('user_admin', 'cuentaB'); });   // cambia la cuenta sin avisar a Nexa
    const texto = p => p.evaluate(() => document.getElementById('nxMsgs').innerText);
    const estado = p => p.evaluate(() => ({ enviando: NX.enviando, borrando: !!NX.borrando, nuevo: document.getElementById('nxNuevo').disabled, send: document.getElementById('nxSend').disabled, borrador: document.getElementById('nxInput').value, msgs: NX.msgs.length }));
    const de = (visto, m, api, c) => visto.reqs.filter(r => r.m === m && r.api.startsWith(api) && r.cuenta === c).length;

    // GET: el historial de A llega cuando la cuenta ya es B
    let { ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { historialDe: c => hist[c], historialMs: 1200 });
    await p.evaluate(() => nxToggle()); await espera(300);
    await aB(p); await p.evaluate(() => { nxClose(); nxToggle(); });
    await espera(2800);
    let t = await texto(p);
    C.prueba('GET: el historial de la cuenta anterior, al llegar tarde, no se muestra en la nueva', !/de A/.test(t) && /pregunta de B/.test(t) && /respuesta de B/.test(t), t.slice(0, 160));
    C.prueba('GET: cada historial se pidió con las credenciales de su cuenta', de(visto, 'GET', '/nexus/historial', 'x') === 1 && de(visto, 'GET', '/nexus/historial', 'y') === 1, JSON.stringify(visto.reqs.filter(r => r.api.startsWith('/nexus/historial'))));
    await ctx.close();

    // DELETE (la carrera de la auditoría): A pulsa «Nuevo chat» mientras carga su historial; antes de que llegue, la cuenta pasa a ser B
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { historialDe: c => hist[c], historialMs: 1200 }));
    await p.evaluate(() => nxToggle()); await espera(250);
    await p.evaluate(() => { nxNuevaConversacion(); });   // queda esperando el historial de A
    await espera(150); await aB(p);                        // cambia la cuenta; nadie avisa a Nexa
    await espera(2200);
    C.prueba('DELETE: la operación iniciada en A no borra nada con las credenciales de B (ni se envía ya)', !(visto.borradosDe || []).includes('y') && visto.borrados === 0, JSON.stringify(visto.borradosDe || []));
    await p.evaluate(() => { nxClose(); nxToggle(); }); await espera(2000);
    t = await texto(p); let e = await estado(p);
    C.prueba('DELETE: la conversación de B sigue intacta y sus controles no quedan bloqueados por la operación de A', /pregunta de B/.test(t) && !/de A/.test(t) && !e.borrando && !e.nuevo && !e.send, JSON.stringify(e));
    await p.locator('#nxPanel .nx-nuevo').click(); await espera(1800);
    C.prueba('DELETE: «Nuevo chat» de B borra solo lo de B', JSON.stringify(visto.borradosDe) === '["y"]' && await p.evaluate(() => NX.msgs.length === 0), JSON.stringify(visto.borradosDe));
    await ctx.close();

    // DELETE en vuelo: la respuesta del borrado de A llega cuando B ya tiene su conversación en pantalla
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { historialDe: c => hist[c], borrarMs: 1500 }));
    await p.evaluate(() => nxToggle()); await espera(700);
    await p.locator('#nxPanel .nx-nuevo').click(); await espera(250);   // DELETE de A enviado, sin responder aún
    await aB(p); await p.evaluate(() => { nxClose(); nxToggle(); }); await espera(600);
    const antes = await estado(p);
    await espera(1600);                                                  // ya respondió el DELETE de A
    t = await texto(p); e = await estado(p);
    C.prueba('DELETE en vuelo: su respuesta tardía no vacía ni bloquea la conversación de B', JSON.stringify(visto.borradosDe) === '["x"]' && /pregunta de B/.test(t) && e.msgs === 2 && !antes.nuevo && !e.nuevo && !e.borrando, JSON.stringify({ antes, e, b: visto.borradosDe }));
    await ctx.close();

    // POST: B escribe y envía mientras la respuesta de A sigue en camino
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { historialDe: c => (c === 'x' ? hist.x : []), chatMs: 1500, cuotaDe: c => ({ restantesHoy: c === 'x' ? 3 : 9 }),
      chat: n => [200, { ok: true, texto: n === 1 ? 'RESPUESTA PRIVADA para A' : 'respuesta para B', items: [], acciones: [] }] }));
    await p.evaluate(() => nxToggle()); await espera(700);
    await p.fill('#nxInput', 'consulta privada de A'); await p.press('#nxInput', 'Enter'); await espera(200);
    await p.fill('#nxInput', 'borrador de A sin enviar');
    await aB(p); await p.evaluate(() => { nxClose(); nxToggle(); }); await espera(500);
    e = await estado(p);
    C.prueba('POST: al cambiar de cuenta se limpian el borrador, los mensajes y el estado de envío', e.borrador === '' && !e.enviando && !e.send && e.msgs === 0, JSON.stringify(e));
    await p.fill('#nxInput', 'hola soy B'); await p.press('#nxInput', 'Enter'); await espera(400);
    const durante = await estado(p);                                     // B enviando; la respuesta de A aún no llegó
    await espera(900);                                                   // llega (o se cancela) la respuesta de A: el envío de B sigue en curso
    const medio = await estado(p);
    await espera(1800);
    t = await texto(p); e = await estado(p);
    C.prueba('POST: la respuesta tardía de A no aparece en B ni termina el envío de B antes de tiempo', !/PRIVADA|de A/.test(t) && durante.enviando && medio.enviando && medio.send && /respuesta para B/.test(t) && !e.enviando && !e.send, JSON.stringify({ durante, medio, e, t: t.slice(0, 120) }));
    const posts = visto.reqs.filter(r => r.m === 'POST' && r.api.startsWith('/nexus/chat')).map(r => r.cuenta).join('');
    C.prueba('POST: cada mensaje viajó con las credenciales de quien lo escribió', posts === 'xy' && visto.chat[0].mensaje === 'consulta privada de A' && visto.chat[1].mensaje === 'hola soy B', posts);
    const cuotaB = await p.locator('#nxCuota').innerText();
    C.prueba('cuota: se muestra la de la cuenta actual, no la de A (3 restantes)', /^6 de 10 mensajes gratis hoy/.test(cuotaB) && !/^3 de/.test(cuotaB), cuotaB);
    await ctx.close();

    // Cuota retrasada: la de A llega cuando ya es B
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { cuotaMs: 1200, cuotaDe: c => (c === 'x' ? { premium: true } : { premium: false }) }));
    await p.evaluate(() => nxToggle()); await espera(200);
    await aB(p); await p.evaluate(() => { nxClose(); nxToggle(); }); await espera(2600);
    const cuota = await p.evaluate(() => { const e = document.getElementById('nxCuota'); return { premium: e.classList.contains('prem'), t: e.innerText }; });
    C.prueba('cuota: la respuesta tardía de A (Premium) no se pinta en la cuenta B (gratis)', !cuota.premium && /mensajes gratis hoy/.test(cuota.t) && de(visto, 'GET', '/nexus/cuota', 'x') === 1 && de(visto, 'GET', '/nexus/cuota', 'y') === 1, JSON.stringify(cuota));
    await ctx.close();

    // Cierre de sesión con una respuesta en camino
    ({ ctx, p, visto } = await abrir(b, web, { width: 390, height: 844 }, { chatMs: 1200, chat: () => [200, { ok: true, texto: 'RESPUESTA PRIVADA', items: [], acciones: [] }] }));
    await p.evaluate(() => nxToggle()); await espera(600);
    await p.fill('#nxInput', 'dato privado'); await p.press('#nxInput', 'Enter'); await espera(250);
    await p.evaluate(() => { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); nxAislar(); nxPintar(); });
    await espera(1800);
    t = await texto(p);
    C.prueba('cerrar sesión con una respuesta en camino: no queda nada de la cuenta ni en pantalla ni en el historial de invitado', !/privad/i.test(t) && await p.evaluate(() => NX.msgs.length === 0 && !/privad/i.test(localStorage.getItem('nx_hist_inv') || '')), t.slice(0, 100));
    await ctx.close();
  }

  C.seccion('Perfil sin sesión (invitado)');
  for (const [w, h] of [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1280, 800], [1440, 900]]) for (const modo of w === 390 || w === 1440 ? ['oscuro', 'claro'] : ['oscuro']) {
    const { ctx, p } = await abrir(b, web, { width: w, height: h }, { sesion: false, modo });
    await p.evaluate(() => switchTab('profile')); await espera(700);
    const m = await p.evaluate(() => { const g = document.getElementById('pf-not-logged'), R = e => e.getBoundingClientRect();
      const bs = [...g.querySelectorAll('a, button')].filter(e => R(e).width > 0), rs = bs.map(R), ex = [...g.querySelectorAll('.pf-guest-extra .lv-nav-action')].map(R);
      const pisa = rs.some((a, i) => rs.some((c, k) => k > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1));
      const hueco = rs.slice(1).map((r, i) => r.top - rs[i].bottom).filter(d => d > -1);   // separación vertical entre filas consecutivas
      return { visible: R(g).height > 0, n: bs.length, pisa, fuera: rs.filter(r => r.left < -1 || r.right > innerWidth + 1).length, bajos: rs.filter(r => r.height < 44).length, desborde: document.documentElement.scrollWidth - innerWidth,
        pegados: hueco.filter(d => d < 8).length, extra: ex.length, parejos: ex.length === 2 && Math.abs(ex[0].height - ex[1].height) <= 1 && Math.abs(ex[0].width - ex[1].width) <= 1, textos: bs.map(e => e.textContent.trim().slice(0, 22)) }; });
    C.prueba(`perfil invitado ${w}×${h} ${modo}: acciones ordenadas, sin solaparse, separadas, tocables y sin desborde`, m.visible && m.n >= 4 && !m.pisa && !m.fuera && !m.bajos && !m.pegados && m.desborde <= 1 && m.extra === 2 && m.parejos, JSON.stringify(m));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `perfil-invitado-${w}-${modo}.png`), fullPage: false });
    await ctx.close();
  }

  C.seccion('Historial lento, «Nuevo chat» fallido y foco');
  {
    const previo = [{ rol: 'user', texto: 'pregunta vieja' }, { rol: 'assistant', texto: 'respuesta vieja' }];
    const { ctx, p, visto, errores: err } = await abrir(b, web, { width: 390, height: 844 }, { historial: previo, historialMs: 1500, borrarFalla: true });
    await p.evaluate(() => nxToggle()); await espera(300);
    await p.fill('#nxInput', 'mensaje nuevo'); await p.press('#nxInput', 'Enter'); await espera(300);
    C.prueba('enviar con el historial aún cargando: el mensaje se ve y la respuesta espera', visto.chat.length === 0 && await p.evaluate(() => document.querySelector('#nxMsgs .nx-yo .nx-bub')?.textContent === 'mensaje nuevo' && !!document.querySelector('#nxMsgs .nx-typing')));
    await espera(2400);
    const orden = await p.evaluate(() => [...document.querySelectorAll('#nxMsgs .nx-msg .nx-bub')].map(x => x.textContent.slice(0, 16)));
    C.prueba('el historial tardío no pisa lo nuevo: queda antes, en orden', orden.length === 4 && orden[0] === 'pregunta vieja' && orden[1] === 'respuesta vieja' && orden[2] === 'mensaje nuevo' && visto.chat.length === 1, JSON.stringify(orden));
    await p.locator('#nxNuevo').click(); await espera(600);
    C.prueba('«Nuevo chat» con el borrado fallido: conserva la conversación y avisa', visto.borrados === 1 && await p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-msg').length === 4 && /No se pudo empezar un chat nuevo/.test(document.getElementById('toast-container').textContent) && !document.getElementById('nxNuevo').disabled));
    const vuelta = await p.evaluate(() => { const P = document.getElementById('nxPanel'); return P.getAttribute('aria-modal'); });
    await p.locator('#nxCuota button').focus(); await p.keyboard.press('Tab');   // el último control del panel
    const tras = await p.evaluate(() => document.activeElement.closest('#nxPanel') ? document.activeElement.id || document.activeElement.parentElement.id : 'FUERA');
    await p.locator('#nxNuevo').focus(); await p.keyboard.press('Shift+Tab');
    const antes = await p.evaluate(() => document.activeElement.closest('#nxPanel') ? document.activeElement.id || document.activeElement.parentElement.id : 'FUERA');
    C.prueba('móvil (modal): Tab y Mayús+Tab dan la vuelta dentro del panel', vuelta === 'true' && tras === 'nxNuevo' && antes === 'nxCuota', JSON.stringify({ vuelta, tras, antes }));
    errores.push(...err); await ctx.close();
    const d = await abrir(b, web, { width: 1440, height: 900 });
    await d.p.evaluate(() => nxToggle()); await espera(700);
    const flot = await d.p.evaluate(() => document.getElementById('nxPanel').getAttribute('aria-modal'));
    await d.p.locator('#nxExpBtn').click(); await espera(300);
    const expa = await d.p.evaluate(() => document.getElementById('nxPanel').getAttribute('aria-modal'));
    await d.p.locator('#nxCuota button').focus(); await d.p.keyboard.press('Tab');
    C.prueba('escritorio: la ventana flotante no es modal; expandida sí y retiene el foco', flot === 'false' && expa === 'true' && await d.p.evaluate(() => document.activeElement.id === 'nxNuevo'), JSON.stringify({ flot, expa }));
    C.prueba('iconos de las tarjetas: trazados SVG válidos', await d.p.evaluate(() => [...document.querySelectorAll('#nxPanel .nx-sug svg path')].every(x => { const c = x.getBBox(); return !/\d{3}/.test(x.getAttribute('d')) && c.x >= 0 && c.y >= 0 && c.x + c.width <= 24 && c.y + c.height <= 24 && c.width > 0; })));
    errores.push(...d.errores); await d.ctx.close();
  }

  C.seccion('Dictado, cuentas y sesión');
  {
    const { ctx, p, errores: err } = await abrir(b, web, { width: 390, height: 844 }, { voz: true });
    await p.evaluate(() => nxToggle()); await espera(700);
    await p.locator('#nxMic').click();
    const on = await p.evaluate(() => document.getElementById('nxMic').getAttribute('aria-pressed'));
    await p.evaluate(() => { window.__rec.onresult({ results: [[{ transcript: 'hola nexa' }]] }); window.__rec.stop(); });
    C.prueba('dictado soportado: el micrófono se activa, escribe en el compositor y se apaga', on === 'true' && await p.evaluate(() => document.getElementById('nxInput').value === 'hola nexa' && document.getElementById('nxMic').getAttribute('aria-pressed') === 'false'));
    errores.push(...err); await ctx.close();
    const sv = await abrir(b, web, { width: 390, height: 844 });
    await sv.p.evaluate(() => nxToggle()); await espera(600);
    C.prueba('dictado no soportado: el micrófono no se muestra', await sv.p.evaluate(() => getComputedStyle(document.getElementById('nxMic')).display === 'none'));
    await sv.ctx.close();
    for (const cuenta of ['personal', 'business']) {
      const c = await abrir(b, web, { width: 390, height: 844 }, { cuenta });
      await c.p.evaluate(() => nxToggle()); await espera(700); await enviar(c.p, 'hola');
      C.prueba(`cuenta ${cuenta === 'business' ? 'profesional' : 'personal'}: abre y conversa`, await abierto(c.p) && c.visto.chat.length === 1 && await c.p.evaluate(() => document.querySelectorAll('#nxMsgs .nx-ia').length === 1));
      errores.push(...c.errores); await c.ctx.close();
    }
    const inv = await abrir(b, web, { width: 390, height: 844 }, { sesion: false });
    // El diálogo debe VERSE y usarse: antes existía en el DOM pero su caja quedaba en opacity:0 (solo se veía el velo)
    await inv.p.evaluate(() => scrollTo({ top: 20, behavior: 'instant' })); await espera(300); const y0 = await inv.p.evaluate(() => scrollY);   // poco, para no ocultar el menú (se esconde al bajar); la posición se lee ya asentada
    await inv.p.locator('#bottom-nav .nav-nexus').click(); await espera(600);
    const hoja = await inv.p.evaluate(() => { const h = document.getElementById('ug-login-sheet'), c = h?.querySelector('.ugs-caja'); if (!c) return null; const r = c.getBoundingClientRect(), cs = getComputedStyle(c), pt = (x, y) => document.elementFromPoint(x, y);
      const enlaces = [...c.querySelectorAll('a')].map(a => { const q = a.getBoundingClientRect(); return { t: a.textContent.trim(), href: a.getAttribute('href'), alto: Math.round(q.height), encima: pt(q.left + q.width / 2, q.top + q.height / 2) === a }; });
      const btn = c.querySelector('button'), qb = btn.getBoundingClientRect();
      return { n: document.querySelectorAll('#ug-login-sheet').length, op: cs.opacity, tr: cs.transform, vis: cs.visibility, dentro: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, alto: Math.round(r.height), enlaces, cancelar: pt(qb.left + qb.width / 2, qb.top + qb.height / 2) === btn, foco: document.activeElement.closest('#ug-login-sheet') ? document.activeElement.textContent.trim() : 'FUERA', modal: h.getAttribute('aria-modal'), titulo: document.getElementById(h.getAttribute('aria-labelledby'))?.textContent, luz: cs.backgroundColor }; });
    C.prueba('sin sesión: el panel no se abre y aparece UN diálogo visible dentro de la pantalla', !(await abierto(inv.p)) && hoja && hoja.n === 1 && hoja.op === '1' && hoja.vis === 'visible' && (hoja.tr === 'none' || hoja.tr === 'matrix(1, 0, 0, 1, 0, 0)') && hoja.dentro && hoja.alto > 200, JSON.stringify(hoja));
    C.prueba('sin sesión: «Crear cuenta» e «Iniciar sesión» se ven, se pueden tocar y llevan al acceso volviendo aquí', hoja && hoja.enlaces.length === 2 && hoja.enlaces.every(e => e.encima && e.alto >= 44 && /^\/login\.html\?volver=/.test(e.href)) && /registro=1/.test(hoja.enlaces[0].href) && !/registro/.test(hoja.enlaces[1].href), JSON.stringify(hoja?.enlaces));
    C.prueba('sin sesión: diálogo modal con título, foco dentro y «Ahora no» tocable', hoja && hoja.modal === 'true' && /usar Nexa/.test(hoja.titulo) && hoja.foco === 'Crear cuenta gratis' && hoja.cancelar, JSON.stringify(hoja));
    if (CAPT) await inv.p.screenshot({ path: path.join(CAPT, 'sesion-desde-nexa.png') });
    await inv.p.keyboard.press('Shift+Tab'); const vuelta1 = await inv.p.evaluate(() => document.activeElement.textContent.trim());
    await inv.p.keyboard.press('Tab'); const vuelta2 = await inv.p.evaluate(() => document.activeElement.textContent.trim());
    C.prueba('sin sesión: Tab no se escapa del diálogo', vuelta1 === 'Ahora no' && vuelta2 === 'Crear cuenta gratis', vuelta1 + ' / ' + vuelta2);
    await inv.p.evaluate(() => nxToggle()); await inv.p.evaluate(() => ugPedirSesion('comentar')); await espera(200);
    C.prueba('sin sesión: pedirlo otra vez no duplica el diálogo', await inv.p.evaluate(() => document.querySelectorAll('#ug-login-sheet').length === 1 && /comentar/.test(document.getElementById('ug-login-titulo').textContent)));
    await inv.p.locator('#ug-login-sheet button[data-cerrar]').click(); await espera(300);
    const tras = await inv.p.evaluate(() => ({ hoja: !!document.getElementById('ug-login-sheet'), foco: document.activeElement.classList.contains('nav-nexus'), y: scrollY, overflow: document.body.style.overflow, abierto: document.body.classList.contains('nx-open'), tocable: !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#app, main, body') }));
    C.prueba('sin sesión: «Ahora no» cierra, devuelve el foco y deja la página como estaba (desplazamiento incluido)', !tras.hoja && tras.foco && tras.y === y0 && tras.overflow === '' && !tras.abierto, JSON.stringify(tras));
    await inv.p.locator('#bottom-nav .nav-nexus').click(); await espera(400); await inv.p.keyboard.press('Escape'); await espera(200);
    C.prueba('sin sesión: Escape también cancela', await inv.p.evaluate(() => !document.getElementById('ug-login-sheet')));
    await inv.p.locator('#bottom-nav .nav-nexus').click(); await espera(400); await inv.p.mouse.click(195, 60); await espera(200);
    C.prueba('sin sesión: tocar fuera de la caja cancela', await inv.p.evaluate(() => !document.getElementById('ug-login-sheet')));
    for (const [nombre, abre] of [['comentar', () => ugPedirSesion('comentar')], ['Economía (centro de servicios)', () => { document.getElementById('lv-services-toggle').click(); [...document.querySelectorAll('.lv-services-grid button')].find(x => /Econom/.test(x.textContent)).click(); }], ['publicar', () => switchTab('upload')]]) {
      await inv.p.evaluate(abre); await espera(500);
      C.prueba(`sin sesión: «${nombre}» usa el mismo diálogo y se ve`, await inv.p.evaluate(() => { const c = document.querySelector('#ug-login-sheet .ugs-caja'); if (!c) return false; const r = c.getBoundingClientRect(); return getComputedStyle(c).opacity === '1' && document.elementFromPoint(r.left + r.width / 2, r.top + 20)?.closest('#ug-login-sheet') && document.querySelectorAll('#ug-login-sheet').length === 1; }));
      await inv.p.keyboard.press('Escape'); await espera(200);
    }
    errores.push(...inv.errores.map(e => 'invitado: ' + e));
    await inv.ctx.close();
  }

  C.seccion('Temas, tamaños, teclado y movimiento');
  for (const modo of ['oscuro', 'claro']) {
    const { ctx, p, errores: err } = await abrir(b, web, { width: 390, height: 844 }, { modo });
    await p.evaluate(() => nxToggle()); await espera(800);
    const t = await p.evaluate(() => { const cs = s => getComputedStyle(document.querySelector(s)); return { fondo: cs('#nxPanel').backgroundColor, texto: cs('#nxPanel .nx-hola h3').color, acento: cs('#nxPanel .nx-hola h3 em').color, filtro: cs('#nxPanel .nx-core img').filter }; });
    const claro = modo === 'claro';
    C.prueba(`tema ${modo}: fondo y texto del tema, con contraste`, claro ? luz(t.fondo) > 200 && luz(t.texto) < 60 && t.filtro !== 'none' : luz(t.fondo) < 40 && luz(t.texto) > 200 && t.filtro === 'none', JSON.stringify(t));
    C.prueba(`tema ${modo}: acento institucional (ámbar del rediseño v3)`, t.acento === (claro ? 'rgb(168, 87, 26)' : 'rgb(242, 166, 90)'), t.acento);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `nexa-bienvenida-móvil-${modo}.png`) });
    errores.push(...err); await ctx.close();
  }
  for (const [w, h] of [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1280, 800], [1440, 900]]) {
    const { ctx, p } = await abrir(b, web, { width: w, height: h });
    { // en escritorio la barra quedaba a media pantalla y en columna: dos hojas de estilo se pisaban (ya pasaba en producción)
      const nv = await p.evaluate(() => { const e = document.getElementById('bottom-nav'), r = e.getBoundingClientRect(), ts = [...e.querySelectorAll('.nav-tab')].map(t => t.getBoundingClientRect());
        return { fila: getComputedStyle(e).flexDirection === 'row', abajo: Math.round(innerHeight - r.bottom), dentro: ts.every(t => t.top >= r.top - 1 && t.bottom <= r.bottom + 1 && t.left >= r.left - 1 && t.right <= r.right + 1) }; });
      C.prueba(`${w}×${h}: la barra de navegación está abajo, en fila y con sus pestañas dentro`, nv.fila && nv.abajo >= 0 && nv.abajo <= 40 && nv.dentro, JSON.stringify(nv)); }
    await p.evaluate(() => nxToggle()); await espera(800);
    const m = await p.evaluate(() => { const P = document.getElementById('nxPanel'), ok = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; };
      const ctr = [...P.querySelectorAll('.nx-hdr > *, .nx-sug, #nxInput, #nxSend, .nx-hola h3, .nx-hola p')].filter(e => !(innerWidth < 900 && e.id === 'nxExpBtn'));   // en móvil no hay «expandir»: ya es pantalla completa
      const caja = document.getElementById('nxMsgs'), ult = P.querySelector('.nx-sugs').getBoundingClientRect();
      return { desborde: document.documentElement.scrollWidth - innerWidth, fuera: ctr.filter(e => !ok(e)).map(e => e.className || e.id), recortadas: [...P.querySelectorAll('.nx-sug, .nx-nuevo')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
        alcanzable: ult.bottom <= caja.getBoundingClientRect().bottom + 1 || caja.scrollHeight > caja.clientHeight, form: document.getElementById('nxForm').getBoundingClientRect().bottom <= innerHeight }; });
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `nexa-${w}x${h}.png`) });
    C.prueba(`${w}×${h}: sin desborde ni recortes; todo visible o alcanzable con scroll`, m.desborde <= 1 && !m.fuera.length && !m.recortadas && m.alcanzable && m.form, JSON.stringify(m));
    if (w === 390) {
      await p.setViewportSize({ width: 1440, height: 900 }); await espera(500);
      const r = await p.evaluate(() => { const x = document.getElementById('nxPanel').getBoundingClientRect(); return { abierto: document.getElementById('nxPanel').classList.contains('open'), dentro: x.right <= innerWidth && x.bottom <= innerHeight && x.top >= 0, ancho: x.width, desborde: document.documentElement.scrollWidth - innerWidth }; });
      C.prueba('cambio de tamaño móvil → escritorio con Nexa abierta: pasa a ventana sin romperse', r.abierto && r.dentro && r.ancho <= 460 && r.desborde <= 1, JSON.stringify(r));
      await p.setViewportSize({ width: 390, height: 844 }); await espera(300);
      // Teclado virtual: Chromium sin interfaz no lo muestra; se simula encogiendo visualViewport como hace el sistema.
      const kb = await p.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 320 }); vv.dispatchEvent(new Event('resize'));
        const f = document.getElementById('nxForm').getBoundingClientRect(), c = document.getElementById('nxCuota').getBoundingClientRect(); return { form: f.bottom, cuota: c.bottom, limite: innerHeight - 320, cab: document.querySelector('#nxPanel .nx-hdr').getBoundingClientRect().height }; });
      if (CAPT) await p.screenshot({ path: path.join(CAPT, 'nexa-teclado-simulado-390.png') });
      C.prueba('teclado virtual (simulado): compositor y cabecera quedan por encima del teclado', kb.form <= kb.limite && kb.cuota <= kb.limite + 1 && kb.cab > 40, JSON.stringify(kb));
    }
    if (CAPT && w === 430) { await p.evaluate(() => nxToggle()); await espera(600); await p.screenshot({ path: path.join(CAPT, 'biblioteca-tras-cerrar-nexa-430.png') }); }
    await ctx.close();
  }
  {
    const { ctx, p } = await abrir(b, web, { width: 390, height: 844 });
    await p.evaluate(() => nxToggle()); await espera(700);
    const vivo = await p.evaluate(() => getComputedStyle(document.querySelector('#nxPanel .nx-core img')).animationPlayState);
    await p.evaluate(() => nxClose()); await espera(400);
    C.prueba('el núcleo respira abierto y se pausa con el panel cerrado', vivo === 'running' && await p.evaluate(() => getComputedStyle(document.querySelector('#nxPanel .nx-core img')).animationPlayState === 'paused'), vivo);
    await ctx.close();
    const rm = await abrir(b, web, { width: 390, height: 844 }, { reducido: true });
    await rm.p.evaluate(() => nxToggle()); await espera(700);
    C.prueba('prefers-reduced-motion: el núcleo no se anima', await rm.p.evaluate(() => getComputedStyle(document.querySelector('#nxPanel .nx-core img')).animationName === 'none'));
    await rm.ctx.close();
  }

  C.seccion('Consola');
  C.prueba('sin errores de JavaScript', errores.length === 0, errores.join(' | '));
  await b.close(); web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
