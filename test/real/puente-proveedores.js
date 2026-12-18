#!/usr/bin/env node
/**
 * Página puente con el NOMBRE DE HOST DE PRODUCCIÓN (https://lurveta.com, servido desde este repositorio) y el script
 * oficial de Cuty REAL (cdn.cuty.io/fps.js, solo se descarga). Las pruebas anteriores corrían en localhost, donde
 * fps.js sí reescribe enlaces a lurveta.com; en producción no, y el destino interno quedaba atrapado.
 *
 * Los proveedores de anuncios aquí son SIMULADOS (responden, vacíos, colgados o sin DNS): esto detecta regresiones
 * de la página, NO demuestra que Adsterra entregue anuncios ni que se registren impresiones. Ninguna petición sale
 * hacia Adsterra, Cuty (salvo el GET estático de fps.js) ni la API real: no se generan impresiones, clics ni ingresos.
 * Uso: node test/real/puente-proveedores.js     (CUTY_FPS_FIXTURE=/ruta/fps.js para no descargarlo)
 */
'use strict';
const fs = require('fs'), path = require('path');
const { navegador, contador, requerir, esErrorSandboxPlaywright } = require('./util');
const { devices } = requerir('playwright');
const REPO = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const ID = 'a'.repeat(24), PUENTE = `https://lurveta.com/public/puente.html?id=${ID}`;
const ADS = { popunder: 'https://accountut.com/1/32204a1a154b1a348fdd42106443ddaa', nativo: 'https://bellnewyork.org/21/1b0c5611d1dc45f25d288db5d96d347b', barra: 'https://bellnewyork.org/14/40859ae82c08051736703f780ad18103', vertical: 'https://bellnewyork.org/22/3a2de494b19c1fb87df753f008b4708a' };
const SMARTLINK = 'https://ardance.org/4/987fa1693b7f5c4a871f653de2e45db1';
const b64url = s => Buffer.from(s).toString('base64').replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);

(async () => {
  const C = contador('Página puente en lurveta.com · proveedores simulados + fps.js oficial');
  let fps = process.env.CUTY_FPS_FIXTURE ? fs.readFileSync(process.env.CUTY_FPS_FIXTURE, 'utf8') : '';
  if (!fps) { try { const r = await fetch('https://cdn.cuty.io/fps.js', { signal: AbortSignal.timeout(15000) }); if (r.ok) fps = await r.text(); } catch (_) {} }
  if (!fps) { const { execSync } = require('child_process'); try { fps = execSync('curl -fsSL --max-time 20 https://cdn.cuty.io/fps.js').toString(); } catch (_) {} }
  C.prueba('se obtuvo el fps.js oficial de Cuty (sin él no se prueba la integración real)', /cuty\.io\/fps/.test(fps) && /include_domains/.test(fps), `${fps.length} bytes`);
  const b = await navegador();
  const errores = [];

  /**
   * Abre el puente. anuncios: 'ok' | 'vacio' (200 sin cuerpo, lo que Adsterra da a un centro de datos) | 'colgado' | 'dns'
   * cuty / cuttty: 'ok' | 'colgado'. → { p, pedidos, t (ms reales de cada hito), validado (cuerpo enviado a la API), salida() }
   */
  const abrir = async ({ movil = true, anuncios = 'ok', cuty = 'ok', cuttty = 'ok', destino = 'https://www.mediafire.com/file/abc/juego.zip', acortador = true, sesion = null, url = PUENTE, sinGestor = false } = {}) => {
    const ctx = await b.newContext({ ...(movil ? devices['Pixel 7'] : { viewport: { width: 1366, height: 800 } }), serviceWorkers: 'block' });
    if (sesion) await ctx.addInitScript(s => { try { for (const k in s) localStorage.setItem(k, s[k]); } catch (_) {} }, sesion);
    const p = await ctx.newPage(), pedidos = [], t = {}, t0 = Date.now(), v = { cuty, validado: null, salio: null };
    await p.clock.install();
    if (process.env.DEPURAR) p.on('console', m => console.log('   [consola]', m.text().slice(0, 300)));
    p.on('pageerror', x => { if (!esErrorSandboxPlaywright(x)) errores.push(`${anuncios}/${cuty}: ${x.message}`); });
    p.on('domcontentloaded', () => { t.dcl = t.dcl || Date.now() - t0; });
    p.on('load', () => { t.load = t.load || Date.now() - t0; });
    const proveedor = (r, modo, cuerpo) => modo === 'colgado' ? undefined : modo === 'dns' ? r.abort('namenotresolved') : r.fulfill({ status: 200, contentType: 'application/javascript', body: modo === 'vacio' ? '' : cuerpo });
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin === 'https://lurveta.com') {
        if (sinGestor && /upgames-anuncios-aislados/.test(u.pathname)) return r.abort('blockedbyclient');
        if (r.request().isNavigationRequest() && r.request().frame() === p.mainFrame() && !u.pathname.startsWith('/public/puente')) { v.salio = u.href; return r.fulfill({ status: 200, contentType: 'text/html', body: 'destino interno' }); }
        const f = path.join(REPO, path.normalize(u.pathname));
        return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ status: 200, contentType: TIPOS[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: 'no' });
      }
      if (u.origin === 'https://api.lurveta.com') {
        const json = o => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': 'https://lurveta.com', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
        if (r.request().method() === 'OPTIONS') return json({});
        if (u.pathname === '/economia/ticket') return json({ success: true, ticket: 't' });
        if (u.pathname === '/economia/validar-descarga') { v.validado = r.request().postDataJSON(); return json({ success: true, descargaContada: !v.validado.tieneAdBlocker, adBlockerDetectado: !!v.validado.tieneAdBlocker, link: destino, acortador }); }
        return json({ success: false });
      }
      pedidos.push(u.href);
      if (/(^|\.)(accountut\.com|bellnewyork\.org)$/.test(u.hostname)) {
        if (u.pathname === '/favicon.ico') return anuncios === 'colgado' ? undefined : anuncios === 'dns' ? r.abort('namenotresolved') : r.fulfill({ status: 204, body: '' });
        // Simulación mínima de cada formato: el nativo llena su contenedor, el banner escribe un iframe, la barra añade un nodo
        return proveedor(r, anuncios, u.href === ADS.nativo ? 'document.getElementById("container-1b0c5611d1dc45f25d288db5d96d347b").innerHTML="<a>nativo</a>";'
          : u.href === ADS.vertical ? 'document.write("<iframe id=sim-banner width="+atOptions.width+" height="+atOptions.height+" data-key="+atOptions.key+"></iframe>");'
          : u.href === ADS.barra ? 'document.body.appendChild(Object.assign(document.createElement("div"),{id:"sim-barra"}));window.__orden=(window.__orden||"")+"B";' : 'window.__orden=(window.__orden||"")+"P";');
      }
      if (u.href === 'https://cdn.cuty.io/fps.js') return proveedor(r, v.cuty, fps);
      if (u.hostname === 'cuttty.com') return cuttty === 'colgado' ? undefined : r.fulfill({ status: 200, body: '' });
      if (r.request().isNavigationRequest() && r.request().frame() === p.mainFrame()) { v.salio = u.href; return r.fulfill({ status: 200, contentType: 'text/html', body: 'fuera' }); }
      return r.abort();   // fuentes, iconos y demás terceros: fuera de la prueba
    });
    await p.goto(url, { waitUntil: 'commit' });
    await p.waitForFunction(() => /en \d+\.\.\./.test(document.getElementById('timer')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
    t.contador = Date.now() - t0;
    const estado = () => p.evaluate(() => ({ anuncios: { ...(window.UG_ESTADO_ANUNCIOS || {}) }, directos: !!window.UG_ANUNCIOS_DIRECTOS,
      scripts: [...document.querySelectorAll('script[src]')].map(s => s.src), orden: window.__orden || '',
      marcos: [...document.querySelectorAll('iframe[src*="anuncio-aislado"]')].map(f => ({ slot: new URL(f.src).searchParams.get('slot'), sandbox: f.getAttribute('sandbox'), alto: f.offsetHeight })),
      huecos: Object.fromEntries([...document.querySelectorAll('[data-ug-anuncio]')].map(s => [s.dataset.ugAnuncio, s.offsetHeight])),
      timer: document.getElementById('timer').innerText, btn: document.getElementById('btn').innerText, btnOff: document.getElementById('btn').disabled, error: document.getElementById('error-msg').innerText,
      patro: (a => a && { href: a.href, rel: a.rel, visible: a.offsetHeight > 0, texto: a.innerText })(document.getElementById('ug-patrocinado')) }));
    const avanzar = async ms => { await p.clock.runFor(ms); await p.waitForTimeout(250); };
    return { ctx, p, pedidos, t, v, estado, avanzar, pidio: u => pedidos.includes(u) };
  };
  // Espera real a que la página termine una tarea de red (sondas, marcos) y deja pasar tiempo simulado
  const asentar = async (x, ms = 3000) => { await x.p.waitForTimeout(700); await x.avanzar(ms); await x.p.waitForTimeout(400); };
  // El reloj simulado avanza a pasos cortos: de un salto, las peticiones reales en curso caducarían por su propio límite
  const hastaBoton = async x => { for (let i = 0; i < 20; i++) { await x.avanzar(2000); if (x.v.validado && await x.p.evaluate(() => /Obtener Enlace|Reintentar|Error|fallida/i.test(document.getElementById('btn').innerText) && !document.getElementById('btn').disabled)) return; } };

  for (const movil of [true, false]) {
    const nombre = movil ? 'Chrome móvil (Pixel 7)' : 'Chromium escritorio';
    C.seccion(`Sin sesión · proveedores responden · ${nombre}`);
    const x = await abrir({ movil }); await asentar(x);
    let e = await x.estado();
    C.prueba('la cuenta atrás arranca al instante (no espera a los anuncios)', x.t.contador < 3000, `${x.t.contador} ms`);
    C.prueba('se piden los cuatro scripts de Adsterra con sus URL originales', Object.values(ADS).every(x.pidio), x.pedidos.filter(u => /accountut|bellnewyork/.test(u)).join(' '));
    C.prueba('popunder, barra social y nativo son <script> en la página; el banner va en su marco sin sandbox',
      [ADS.popunder, ADS.barra, ADS.nativo].every(u => e.scripts.includes(u)) && !e.scripts.includes(ADS.vertical) && /^(PB|BP)$/.test(e.orden) && e.marcos.length === 1 && e.marcos[0].slot === 'vertical' && e.marcos[0].sandbox === null, JSON.stringify([e.orden, e.marcos]));
    C.prueba('estado real por formato: nativo y banner renderizados, popunder y barra descargados', e.anuncios.social === 'renderizado' && e.anuncios.vertical === 'renderizado' && e.anuncios['puente-1'] === 'descargado' && e.anuncios['puente-2'] === 'descargado', JSON.stringify(e.anuncios));
    const banner = await x.p.frameLocator('iframe[src*="slot=vertical"]').locator('#sim-banner').evaluate(f => [f.width, f.height, f.dataset.key]).catch(() => null);
    C.prueba('el banner recibe atOptions original (160×600 y su clave)', String(banner) === '160,600,3a2de494b19c1fb87df753f008b4708a', String(banner));
    C.prueba('el enlace patrocinado (Smartlink) está visible, etiquetado y con su URL original', e.patro && e.patro.href === SMARTLINK && /sponsored/.test(e.patro.rel) && e.patro.visible && /Patrocinado/i.test(e.patro.texto), JSON.stringify(e.patro));
    C.prueba('la página termina de cargar (evento load)', x.t.load > 0, `load a los ${x.t.load} ms`);
    C.prueba('antes de los 30 s no se valida ni hay enlace', x.v.validado === null && !/mediafire/.test(await x.p.content()));
    await x.avanzar(25000); e = await x.estado();
    C.prueba('a los ~28 s el contador sigue corriendo (30 s reales, no 30 s + carga)', /en [1-4]\.\.\./.test(e.timer) && x.v.validado === null, e.timer);
    await hastaBoton(x); e = await x.estado();
    C.prueba('al terminar se valida con el servidor declarando la publicidad cargada', x.v.validado && x.v.validado.tieneAdBlocker === false && x.v.validado.ticket === 't' && x.v.validado.anuncios.social === 'renderizado', JSON.stringify(x.v.validado));
    C.prueba('el script oficial de Cuty se carga y el botón queda listo', x.pidio('https://cdn.cuty.io/fps.js') && /Obtener Enlace/i.test(e.btn) && !e.btnOff && !e.error, JSON.stringify([e.btn, e.error]));
    await x.p.click('#btn'); await x.p.waitForTimeout(600);
    const u = x.v.salio && new URL(x.v.salio);
    C.prueba('al pulsar, la MISMA pestaña sale por cuty.io/fps con el token y el destino (sin about:blank)',
      !!u && u.origin + u.pathname === 'https://cuty.io/fps' && u.searchParams.get('token') === '8e33fae42bd0348823959f775' && u.searchParams.get('link') === b64url('https://www.mediafire.com/file/abc/juego.zip') && x.ctx.pages().length === 1, String(x.v.salio));
    await x.ctx.close();
  }

  C.seccion('Destino interno (lurveta.com) · producción: fps.js no reescribe enlaces del propio sitio');
  {
    const x = await abrir({ destino: 'https://lurveta.com/games/racing/index.html' }); await asentar(x); await hastaBoton(x);
    const e = await x.estado();
    C.prueba('el botón queda listo sin esperar 12 s ni caer en «Reintentar»', /Obtener Enlace/i.test(e.btn) && !e.btnOff && !e.error, JSON.stringify([e.btn, e.error]));
    await x.p.click('#btn'); await x.p.waitForTimeout(600);
    C.prueba('el destino interno se abre directo (Cuty lo excluye por diseño)', x.v.salio === 'https://lurveta.com/games/racing/index.html', String(x.v.salio));
    await x.ctx.close();
  }

  for (const modo of ['colgado', 'dns']) {
    C.seccion(`Adsterra ${modo === 'colgado' ? 'no responde (conexión que caduca)' : 'no resuelve (error DNS)'}`);
    const x = await abrir({ anuncios: modo }); await x.p.waitForTimeout(2500);
    C.prueba('la página termina de cargar igualmente (nada queda «cargando»)', x.t.load > 0 && x.t.load < 6000, `load a los ${x.t.load} ms`);
    C.prueba('la cuenta atrás arranca al instante', x.t.contador < 3000, `${x.t.contador} ms`);
    await x.avanzar(7000); let e = await x.estado();
    C.prueba('no se inserta ningún script ni marco hacia el proveedor caído', !e.scripts.some(s => /accountut|bellnewyork/.test(s)) && e.marcos.length === 0 && Object.values(e.anuncios).every(v => v === 'inaccesible') && Object.keys(e.anuncios).length === 4, JSON.stringify(e.anuncios));
    C.prueba('los huecos de publicidad no ocupan espacio', Object.values(e.huecos).every(h => h === 0), JSON.stringify(e.huecos));
    await hastaBoton(x); e = await x.estado();
    C.prueba('sin publicidad cargada NO se declara visualización (no se apunta al creador)', x.v.validado && x.v.validado.tieneAdBlocker === true && x.v.validado.anuncios.vertical === 'inaccesible', JSON.stringify(x.v.validado));
    C.prueba('la persona recibe igualmente su enlace', /Obtener Enlace/i.test(e.btn) && !e.btnOff, e.btn);
    await x.ctx.close();
  }

  C.seccion('Adsterra responde 200 vacío (lo que entrega a IP de centros de datos: sin anuncio)');
  {
    const x = await abrir({ anuncios: 'vacio' }); await asentar(x, 4000);
    const e = await x.estado();
    C.prueba('scripts descargados pero nada renderizado: no se confunde con una impresión', e.anuncios['puente-1'] === 'descargado' && e.anuncios.social === 'descargado' && e.anuncios.vertical === 'vacio', JSON.stringify(e.anuncios));
    C.prueba('el marco vacío del banner se retira: sin hueco de 600 px', e.marcos.length === 0 && e.huecos.vertical === 0 && e.huecos.social === 0, JSON.stringify(e.huecos));
    await x.ctx.close();
  }

  C.seccion('Conexión lenta: los scripts de anuncios tardan');
  {
    const x = await abrir(); await x.p.waitForTimeout(300);
    C.prueba('DOMContentLoaded no espera a ningún proveedor', x.t.dcl > 0 && x.t.dcl < 4000, `${x.t.dcl} ms`);
    await x.ctx.close();
  }

  C.seccion('Cuty: CDN que no responde y dominio intermedio inaccesible');
  {
    let x = await abrir({ cuty: 'colgado' }); await asentar(x); for (let i = 0; i < 15; i++) await x.avanzar(2000);
    let e = await x.estado();
    C.prueba('mientras se prepara Cuty el botón no entrega el enlace sin monetizar', e.btnOff && /Preparando/i.test(e.btn), e.btn);
    await x.avanzar(13000); e = await x.estado();
    C.prueba('si fps.js no llega: aviso y botón «Reintentar» (nadie queda atrapado)', /Reintentar/i.test(e.btn) && !e.btnOff && /Cuty/i.test(e.error), JSON.stringify([e.btn, e.error]));
    x.v.cuty = 'ok'; await x.p.click('#btn'); await x.p.waitForFunction(() => /Obtener Enlace/i.test(document.getElementById('btn').innerText), null, { timeout: 8000 }).catch(() => {});
    await x.p.click('#btn'); await x.p.waitForTimeout(600);
    C.prueba('al reintentar con el proveedor de vuelta, sale por Cuty', /^https:\/\/cuty\.io\/fps\?token=/.test(x.v.salio || ''), String(x.v.salio));
    await x.ctx.close();
    x = await abrir({ cuttty: 'colgado' }); await asentar(x); await hastaBoton(x); await x.avanzar(7000);
    e = await x.estado();
    C.prueba('si la red no alcanza cuttty.com se avisa antes de salir, sin bloquear el intento', /cuttty\.com/.test(e.timer) && !e.btnOff, e.timer.slice(0, 80));
    await x.ctx.close();
  }

  C.seccion('Sesión en cookie HttpOnly (marcador no autenticante)');
  {
    const x = await abrir({ sesion: { token: 'cookie:' + 'a'.repeat(32), user_admin: 'lector' } }); await asentar(x);
    const e = await x.estado();
    C.prueba('anuncios directos, igual que sin sesión', e.directos && Object.values(ADS).every(x.pidio) && e.marcos[0]?.sandbox === null, JSON.stringify(e.marcos));
    await x.ctx.close();
  }

  C.seccion('Token Bearer guardado en el navegador');
  {
    const x = await abrir({ sesion: { token: 'eyJhbGciOi.secreto.firma', user_admin: 'lector' } }); await asentar(x);
    const e = await x.estado();
    C.prueba('solo banners, en marcos de origen opaco; el popunder y la barra social no se piden', !e.directos && e.marcos.length === 2 && e.marcos.every(m => /allow-scripts/.test(m.sandbox) && !/allow-same-origin/.test(m.sandbox)) && x.pidio(ADS.nativo) && x.pidio(ADS.vertical) && !x.pidio(ADS.popunder) && !x.pidio(ADS.barra), JSON.stringify(e.marcos));
    C.prueba('ningún script de anuncios corre en la página con el token', !e.scripts.some(s => /accountut|bellnewyork/.test(s)), e.scripts.filter(s => !/lurveta\.com/.test(s)).join(' '));
    const fuga = await x.p.frames().find(f => /slot=vertical/.test(f.url()))?.evaluate(() => { try { return localStorage.getItem('token'); } catch (_) { return 'bloqueado'; } });
    C.prueba('desde el marco del anuncio el token es inalcanzable', fuga === 'bloqueado', String(fuga));
    C.prueba('la página de anuncios abierta sin marco no ejecuta nada', await (async () => { const q = await x.ctx.newPage(); await q.goto('https://lurveta.com/public/anuncio-aislado.html?slot=puente-1'); const n = await q.evaluate(() => document.querySelectorAll('script[src*="accountut"]').length); await q.close(); return n === 0; })());
    await x.ctx.close();
  }

  C.seccion('Premium');
  {
    const x = await abrir({ acortador: false, sesion: { token: 'cookie:' + 'b'.repeat(32), user_admin: 'socia', ug_pase_hasta: 'socia|' + (Date.now() + 864e5) } }); await asentar(x);
    let e = await x.estado();
    C.prueba('ningún anuncio, ninguna sonda, ningún marco', !x.pedidos.some(u => /accountut|bellnewyork|cuty|cuttty/.test(u)) && e.marcos.length === 0 && !e.patro.visible, x.pedidos.filter(u => /accountut|bellnewyork|cuty/.test(u)).join(' '));
    await hastaBoton(x); e = await x.estado();
    C.prueba('la falta de anuncios no se declara como bloqueador', x.v.validado && x.v.validado.tieneAdBlocker === false, JSON.stringify(x.v.validado));
    await x.p.click('#btn'); await x.p.waitForTimeout(600);
    C.prueba('enlace directo autorizado por el servidor, sin Cuty', x.v.salio === 'https://www.mediafire.com/file/abc/juego.zip' && !x.pidio('https://cdn.cuty.io/fps.js'), String(x.v.salio));
    await x.ctx.close();
  }

  C.seccion('Un bloqueador impide cargar el script de anuncios de Lurveta');
  {
    const x = await abrir({ sinGestor: true }); await asentar(x); await hastaBoton(x);
    const e = await x.estado();
    C.prueba('la página no se rompe: valida sin apuntar publicidad y entrega el enlace', x.v.validado && x.v.validado.tieneAdBlocker === true && /Obtener Enlace/i.test(e.btn) && !e.btnOff, JSON.stringify([x.v.validado, e.btn]));
    await x.ctx.close();
  }

  C.seccion('Video de YouTube en la página');
  {
    const x = await abrir({ url: PUENTE + '&title=Juego&media=' + encodeURIComponent('https://www.youtube.com/watch?v=dQw4w9WgXcQ') }); await x.p.waitForTimeout(800);
    C.prueba('solo se pide la miniatura: el reproductor no se carga hasta tocarlo', !x.pedidos.some(u => /youtube\.com\/embed/.test(u)) && await x.p.locator('#game-media-wrap button').count() === 1, x.pedidos.filter(u => /youtu|ytimg/.test(u)).join(' '));
    await x.p.click('#game-media-wrap button'); await x.p.waitForTimeout(400);
    C.prueba('al tocarla se carga el reproductor', await x.p.locator('#game-media-wrap iframe[src*="youtube.com/embed/dQw4w9WgXcQ"]').count() === 1);
    await x.ctx.close();
  }

  C.prueba('sin errores de JavaScript en ningún escenario', errores.length === 0, errores.join(' | '));
  await b.close();
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
