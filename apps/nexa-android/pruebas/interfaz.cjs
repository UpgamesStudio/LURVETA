/**
 * Nexa para Android · prueba de la interfaz (www/) en un navegador con tamaño de celular.
 * La API de Lurveta y la voz del teléfono están simuladas: no toca producción ni usa un micrófono.
 *
 *   node apps/nexa-android/pruebas/interfaz.cjs            (Playwright: cd test/real && npm ci)
 *   CAPTURAS=carpeta node apps/nexa-android/pruebas/interfaz.cjs   → además guarda capturas
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { navegador, contador } = require('../../../test/real/util.js');

const WWW = path.join(__dirname, '..', 'www');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp' };
const CAPTURAS = process.env.CAPTURAS || '';
const API = 'https://api.lurveta.com';

function servir() {
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (f === '/') f = '/index.html';
      f = path.join(WWW, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(WWW)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(d); });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close() }));
  });
}

// Voz del teléfono simulada: anota lo que la página le pide
const NATIVO = () => {
  window.__voz = [];
  window.NexaNativo = {
    vozDisponible: () => true, dictadoDisponible: () => true, permisoMicrofono: () => true,
    hablar: (t, id) => { window.__voz.push(['hablar', t, id]); }, callar: () => { window.__voz.push(['callar']); },
    escuchar: () => { window.__voz.push(['escuchar']); }, dejarDeEscuchar: () => { window.__voz.push(['dejar']); },
    pantallaEncendida: b => { window.__voz.push(['pantalla', b]); }, abrir: u => { window.__voz.push(['abrir', u]); return true; },
  };
};

const ITEMS = [
  { _id: 'a'.repeat(24), title: 'Ceniza Roja', category: 'Juegos', usuario: 'estudio_brasa', image: 'https://res.cloudinary.com/demo/image/upload/v1/rojo.jpg' },
  { _id: 'b'.repeat(24), title: 'Faro del Norte', category: 'Juegos', usuario: 'marea', image: 'https://res.cloudinary.com/demo/image/upload/v1/azul.jpg' },
  { _id: 'c'.repeat(24), title: 'Kit de sprites: Bosque', category: 'Recursos', usuario: 'pixelera', image: 'https://res.cloudinary.com/demo/image/upload/v1/verde.jpg' },
];
const RESPUESTAS = {
  formato: { ok: true, texto: 'Publicar en Lurveta toma tres pasos.\n\n1. Entra a **Publicar** y elige el tipo.\n2. Sube tu archivo: el antivirus lo revisa.\n3. Completa la ficha y envíala.\n\n## Un detalle\n- El título se puede cambiar después.\n- La portada debe ser tuya.\n\n```js\nconsole.log("hola");\n```\nMira `npm test` antes de subir.', items: [], acciones: [{ tipo: 'ir_a', valor: 'publicar', etiqueta: 'Ir a Publicar' }, { tipo: 'buscar', valor: 'sprites', etiqueta: 'Buscar sprites' }] },
  catalogo: { ok: true, texto: 'Encontré tres opciones que funcionan sin conexión.', items: ITEMS, acciones: [] },
  malicia: { ok: true, texto: 'Hola <img src=x onerror="window.__xss=1"> [pulsa](javascript:window.__xss=2) **fin** <script>window.__xss=3</script>', items: [{ _id: 'd'.repeat(24), title: '<b onclick="window.__xss=4">x</b>', category: 'Apps', image: 'javascript:window.__xss=5' }], acciones: [{ tipo: 'ir_a', valor: 'x', etiqueta: '<i>etiqueta</i>' }] },
  voz: { ok: true, texto: 'Claro. **Hoy** tienes dos publicaciones aprobadas.\n\n- Ceniza Roja: 40 descargas.\n- Faro del Norte: 12 descargas.', items: [], acciones: [] },
};

(async () => {
  const c = contador('Nexa para Android · interfaz (API y voz simuladas)');
  const srv = await servir();
  const b = await navegador();
  const pedidos = [];
  let chat = 'formato', estadoChat = 200, historial = [], cuota = { ok: true, premium: false, gratisDia: 10, restantesHoy: 7, lurs: { activo: false } };

  async function contexto({ conVoz = true, token = '' } = {}) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO' });
    if (conVoz) await ctx.addInitScript(NATIVO);
    if (token) await ctx.addInitScript(t => { try { localStorage.setItem('nexa_token', t); localStorage.setItem('nexa_usuario', 'jhonatan'); } catch (_) {} }, token);
    await ctx.route(API + '/**', async route => {
      const req = route.request(), u = new URL(req.url()), cuerpo = req.postDataJSON?.() || null;
      const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cab });
      pedidos.push({ m: req.method(), ruta: u.pathname + u.search, cuerpo, auth: req.headers().authorization || '' });
      const json = (status, d) => route.fulfill({ status, headers: cab, contentType: 'application/json', body: JSON.stringify(d) });
      if (u.pathname === '/auth/login') {
        if (cuerpo.password === 'mala') return json(401, { success: false, error: 'Usuario o contraseña incorrectos' });
        if (cuerpo.usuario === 'con2fa' && !cuerpo.token2fa) return json(401, { success: false, error: 'Se requiere código 2FA', require2FA: true, code: '2FA_REQUERIDO' });
        return json(200, { success: true, ok: true, token: 'tok.de.prueba', usuario: cuerpo.usuario });
      }
      if (u.pathname === '/nexus/historial') return req.method() === 'DELETE' ? json(200, { ok: true }) : json(200, { ok: true, historial });
      if (u.pathname === '/nexus/cuota') return json(200, cuota);
      if (u.pathname === '/search/query') return json(200, { items: ITEMS.slice(0, 2) });
      if (u.pathname === '/nexus/chat') {
        if (estadoChat === 402) return json(402, { ok: false, code: 'IA_LIMITE', error: 'Usaste tus 10 mensajes gratis de hoy. Puedes seguir con Lurs o hacerte Premium.', cuota: { ...cuota, restantesHoy: 0 } });
        if (estadoChat === 401) return json(401, { ok: false, code: 'IA_LOGIN', error: 'Crea tu cuenta gratis para hablar con Nexa.' });
        return json(200, { ...RESPUESTAS[chat], cuota });
      }
      return json(404, {});
    });
    // Portadas inventadas (un degradado por publicación): la prueba no baja imágenes de nadie
    await ctx.route('https://res.cloudinary.com/**', route => {
      const tono = { rojo: ['#3a0d12', '#c2452d'], azul: ['#0b1a3a', '#3d7bd9'], verde: ['#0c2a1c', '#4fae7a'] }[/(rojo|azul|verde)/.exec(route.request().url())?.[1]] || ['#16151c', '#5b5670'];
      route.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tono[1]}"/><stop offset="1" stop-color="${tono[0]}"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/><circle cx="290" cy="130" r="70" fill="#fff" opacity=".12"/></svg>` });
    });
    // Las fuentes de Google no hacen falta para probar (y así la prueba no depende de la red)
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    return ctx;
  }
  const foto = async (p, nombre) => { if (CAPTURAS) { await p.waitForTimeout(900); await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') }); } };
  const voz = p => p.evaluate(() => window.__voz);
  const aviso = (p, ev, d) => p.evaluate(([e, x]) => window.__nexaNativo(e, x), [ev, d || {}]);
  const preguntar = async (p, t) => { await p.fill('#q', t); await p.press('#q', 'Enter'); await p.waitForSelector('.nexa .pensando', { state: 'detached' }); };

  try {
    if (CAPTURAS) fs.mkdirSync(CAPTURAS, { recursive: true });

    // ── 1 · Entrar ────────────────────────────────────────────────────────────
    c.seccion('Entrar');
    let ctx = await contexto(), p = await ctx.newPage();
    const errores = []; p.on('pageerror', e => errores.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errores.push(m.text()); });
    await p.goto(srv.url + '/');
    c.prueba('sin sesión se ve la pantalla de entrar', await p.locator('.entrar h1').isVisible());
    await foto(p, '01-entrar');
    await p.click('button[type=submit]');
    c.prueba('no deja entrar con los campos vacíos', /Escribe tu usuario/.test(await p.textContent('.aviso')) && !pedidos.length);
    await p.fill('#u', 'jhonatan'); await p.fill('#p', 'mala'); await p.click('button[type=submit]');
    await p.waitForFunction(() => /incorrectos/.test(document.querySelector('.aviso').textContent));
    c.prueba('contraseña incorrecta: muestra el mensaje del servidor', true);
    await p.fill('#u', 'con2fa'); await p.fill('#p', 'buena'); await p.click('button[type=submit]');
    await p.waitForSelector('#c', { state: 'visible' });
    c.prueba('cuenta con 2FA: pide el código', /código de verificación/.test(await p.textContent('.aviso')));
    await p.fill('#c', '123456'); await p.click('button[type=submit]');
    await p.waitForSelector('#hilo');
    const login = pedidos.filter(x => x.ruta === '/auth/login').pop();
    c.prueba('el código 2FA viaja en el segundo intento', login.cuerpo.token2fa === '123456');
    c.prueba('la sesión queda guardada y la contraseña no', await p.evaluate(() => localStorage.getItem('nexa_token') === 'tok.de.prueba' && !JSON.stringify(localStorage).includes('buena')));
    c.prueba('el login no manda ninguna sesión anterior', login.auth === '');

    // ── 2 · Chat ──────────────────────────────────────────────────────────────
    c.seccion('Chat');
    await p.waitForFunction(() => /ayudo/.test(document.querySelector('.vacio h2')?.textContent || ''));
    c.prueba('conversación vacía: bienvenida con ideas', await p.locator('.idea').count() === 3);
    await p.waitForFunction(() => /7 de 10 mensajes gratis/.test(document.querySelector('#cuota').textContent));
    c.prueba('muestra los mensajes que quedan', true);
    await foto(p, '02-chat-vacio');
    await preguntar(p, '¿Cómo publico?');
    const pc = pedidos.filter(x => x.ruta === '/nexus/chat').pop();
    c.prueba('manda el mensaje con la sesión', pc.cuerpo.mensaje === '¿Cómo publico?' && pc.auth === 'Bearer tok.de.prueba' && pc.cuerpo.contexto.pestana === 'app');
    c.prueba('titular con la primera frase', (await p.textContent('.nexa .lead')) === 'Publicar en Lurveta toma tres pasos.');
    c.prueba('lista numerada, negrita, encabezado, viñetas y código', await p.evaluate(() => { const n = document.querySelector('.nexa'); return n.querySelectorAll('ol.lista li').length === 3 && n.querySelector('ol strong')?.textContent === 'Publicar' && n.querySelector('p.enc')?.textContent === 'Un detalle' && n.querySelectorAll('ul.lista li').length === 2 && n.querySelector('pre code')?.textContent === 'console.log("hola");' && n.querySelector('p.txt code')?.textContent === 'npm test'; }));
    c.prueba('botones de las acciones que propone Nexa', await p.locator('.chip').count() === 2);
    await foto(p, '03-respuesta');
    await p.click('.chip:has-text("Buscar sprites")');
    await p.waitForSelector('.tarjeta');
    c.prueba('«Buscar» usa el buscador del catálogo, no otro mensaje de Nexa', pedidos.some(x => x.ruta.startsWith('/search/query?q=sprites')) && pedidos.filter(x => x.ruta === '/nexus/chat').length === 1);
    await p.click('.chip:has-text("Ir a Publicar")');
    c.prueba('las demás acciones abren Lurveta en el navegador', (await voz(p)).some(v => v[0] === 'abrir' && v[1] === 'https://lurveta.com/'));
    chat = 'catalogo';
    await preguntar(p, 'Recomiéndame juegos sin conexión');
    c.prueba('los resultados salen como tarjetas', await p.locator('.nexa:last-of-type .tarjeta').count() === 3);
    c.prueba('las portadas se piden recortadas al tamaño de la tarjeta', (await p.locator('.nexa:last-of-type .tarjeta img').first().getAttribute('src')).includes('/upload/c_fill,g_auto,w_400,h_500,q_auto,f_auto/v1/rojo.jpg'));
    await foto(p, '04-resultados');
    await p.locator('.nexa:last-of-type .tarjeta').first().click();
    c.prueba('una tarjeta abre su publicación en Lurveta', (await voz(p)).some(v => v[0] === 'abrir' && v[1] === 'https://lurveta.com/?id=' + 'a'.repeat(24)));

    c.seccion('Lo que llega del servidor es solo texto');
    chat = 'malicia';
    await preguntar(p, 'prueba');
    await p.waitForTimeout(300);
    c.prueba('ninguna etiqueta ni enlace de la respuesta se ejecuta', await p.evaluate(() => window.__xss === undefined));
    c.prueba('las etiquetas se ven como texto', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.textContent.includes('<img src=x') && !n.querySelector('img, script, a, i, b[onclick]') && n.querySelector('.tarjeta .datos b').textContent.startsWith('<b onclick'); }));
    c.prueba('sin errores de JavaScript', !errores.length, errores.join(' | '));

    // ── 3 · Voz ───────────────────────────────────────────────────────────────
    c.seccion('Dictado y lectura');
    await p.evaluate(() => { window.__voz.length = 0; });
    await p.click('.mic');
    c.prueba('el micrófono empieza a escuchar', (await voz(p)).some(v => v[0] === 'escuchar') && await p.locator('.compositor.dictando').count() === 1);
    await aviso(p, 'oido-parcial', { texto: 'cuántas descargas' });
    c.prueba('lo que vas diciendo aparece en la barra', await p.inputValue('#q') === 'cuántas descargas');
    await aviso(p, 'oido-final', { texto: 'cuántas descargas tengo hoy' });
    c.prueba('el dictado deja el texto listo y NO lo envía solo', await p.inputValue('#q') === 'cuántas descargas tengo hoy' && await p.locator('.compositor.dictando').count() === 0 && pedidos.filter(x => x.ruta === '/nexus/chat').length === 3);
    await p.click('.mic'); await aviso(p, 'oido-error', { codigo: 'sin-permiso' });
    c.prueba('sin permiso del micrófono: lo explica', /permitir el micrófono/.test(await p.textContent('.tostada')));
    chat = 'voz';
    await preguntar(p, 'cuántas descargas tengo hoy');
    await p.locator('.oir').last().click();
    const leido = (await voz(p)).filter(v => v[0] === 'hablar').pop();
    c.prueba('«Escuchar» lee la respuesta sin símbolos de formato', leido && leido[1].startsWith('Claro. Hoy tienes dos publicaciones aprobadas.') && !/[*#`]/.test(leido[1]));
    c.prueba('el botón pasa a «Parar»', /Parar/.test(await p.locator('.oir').last().textContent()));
    await aviso(p, 'voz-fin', { id: leido[2] });
    c.prueba('al terminar de leer vuelve a «Escuchar»', /Escuchar/.test(await p.locator('.oir').last().textContent()));

    c.seccion('Modo conversación');
    await p.waitForSelector('.tostada', { state: 'detached' });
    await p.evaluate(() => { window.__voz.length = 0; });
    const antes = pedidos.filter(x => x.ruta === '/nexus/chat').length;
    await p.click('button[aria-label^="Hablar con Nexa"]');
    c.prueba('abre escuchando y con la pantalla encendida', await p.getAttribute('.llamada', 'data-estado') === 'escuchando' && (await voz(p)).some(v => v[0] === 'pantalla' && v[1] === true) && (await voz(p)).some(v => v[0] === 'escuchar'));
    await aviso(p, 'oido-nivel', { nivel: 0.8 });
    await aviso(p, 'oido-parcial', { texto: 'cómo van mis' });
    await foto(p, '05-conversacion-escuchando');
    await aviso(p, 'oido-final', { texto: 'cómo van mis publicaciones' });
    await p.waitForFunction(() => document.querySelector('.llamada')?.dataset.estado === 'hablando');
    const turno = (await voz(p)).filter(v => v[0] === 'hablar').pop();
    c.prueba('lo que dijiste va a Nexa como un mensaje y la respuesta se lee', pedidos.filter(x => x.ruta === '/nexus/chat').length === antes + 1 && pedidos.filter(x => x.ruta === '/nexus/chat').pop().cuerpo.mensaje === 'cómo van mis publicaciones' && !!turno);
    await foto(p, '06-conversacion-hablando');
    const escuchas = (await voz(p)).filter(v => v[0] === 'escuchar').length;
    await aviso(p, 'voz-fin', { id: turno[2] });
    c.prueba('al terminar de hablar vuelve a escuchar sola', await p.getAttribute('.llamada', 'data-estado') === 'escuchando' && (await voz(p)).filter(v => v[0] === 'escuchar').length === escuchas + 1);
    await aviso(p, 'oido-error', { codigo: 'silencio' }); await aviso(p, 'oido-error', { codigo: 'silencio' });
    c.prueba('dos silencios seguidos: se pone en pausa (no gasta mensajes)', await p.getAttribute('.llamada', 'data-estado') === 'pausa' && pedidos.filter(x => x.ruta === '/nexus/chat').length === antes + 1);
    await p.click('.orbe');
    c.prueba('tocar el círculo retoma la conversación', await p.getAttribute('.llamada', 'data-estado') === 'escuchando');
    await p.click('.colgar');
    c.prueba('colgar cierra, suelta el micrófono y apaga la pantalla fija', await p.locator('.llamada').count() === 0 && (await voz(p)).some(v => v[0] === 'dejar') && (await voz(p)).some(v => v[0] === 'pantalla' && v[1] === false));
    c.prueba('la conversación por voz queda escrita en el chat', (await p.locator('.yo').last().textContent()) === 'cómo van mis publicaciones');

    // ── 4 · Menú, límites y sesión ────────────────────────────────────────────
    c.seccion('Menú, límite y sesión');
    await p.click('button[aria-label="Opciones"]');
    await foto(p, '07-opciones');
    await p.click('.fila[role=switch]');
    c.prueba('«Leer las respuestas en voz alta» se recuerda', await p.evaluate(() => localStorage.getItem('nexa_leer') === '1'));
    await p.click('.fila:has-text("Nueva conversación")'); await p.click('.hoja .principal');
    await p.waitForSelector('.vacio');
    c.prueba('nueva conversación: borra el historial en el servidor y vacía el chat', pedidos.some(x => x.m === 'DELETE' && x.ruta === '/nexus/historial'));
    await p.evaluate(() => { window.__voz.length = 0; });
    await preguntar(p, 'hola');
    c.prueba('con la lectura activada, la respuesta se lee sola', (await voz(p)).some(v => v[0] === 'hablar'));
    estadoChat = 402;
    await preguntar(p, 'otra');
    c.prueba('sin cupo: lo dice claro y ofrece ver opciones en Lurveta', /límite de Nexa/.test(await p.textContent('.fallo b')) && /Sin mensajes gratis/.test(await p.textContent('#cuota')));
    await foto(p, '08-limite');
    estadoChat = 401;
    await p.fill('#q', 'otra más'); await p.press('#q', 'Enter');
    await p.waitForSelector('.entrar');
    c.prueba('sesión vencida: vuelve a entrar y borra el token', /sesión terminó/.test(await p.textContent('.aviso')) && await p.evaluate(() => !localStorage.getItem('nexa_token')));
    c.prueba('sin errores de JavaScript en todo el recorrido', !errores.length, errores.join(' | '));
    await ctx.close();

    // ── 5 · Historial guardado y sin voz ──────────────────────────────────────
    c.seccion('Historial guardado · navegador sin voz');
    estadoChat = 200; chat = 'formato';
    historial = [{ rol: 'user', texto: '¿Qué es Lurveta?' }, { rol: 'assistant', texto: 'Lurveta es una plataforma para creadores independientes.', items: [] }];
    ctx = await contexto({ conVoz: false, token: 'tok.de.prueba' }); p = await ctx.newPage();
    await p.goto(srv.url + '/');
    await p.waitForSelector('.yo');
    c.prueba('con sesión guardada abre directo en el chat con lo que Nexa recuerda', (await p.textContent('.yo')) === '¿Qué es Lurveta?' && /creadores independientes/.test(await p.textContent('.nexa')));
    c.prueba('sin la voz del teléfono no hay micrófono, ni «Escuchar», ni modo conversación', await p.locator('.mic, .oir, button[aria-label^="Hablar con Nexa"]').count() === 0);
    await ctx.close();
  } catch (e) {
    c.prueba('la prueba terminó sin excepciones', false, e.stack || e.message);
  } finally {
    await b.close(); srv.cerrar();
  }
  process.exit(c.fin() ? 1 : 0);
})();
