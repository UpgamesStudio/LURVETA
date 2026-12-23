/**
 * Nexa para Android · prueba de la interfaz (www/) en un navegador con tamaño de celular.
 * La API de Lurveta, la voz del teléfono, los avisos de Android y las manos (accesibilidad) están simulados:
 * no toca producción, no usa un micrófono y no maneja ningún teléfono.
 *
 *   node apps/nexa-android/pruebas/interfaz.cjs            (Playwright: cd test/real && npm ci)
 *   CAPTURAS=carpeta node apps/nexa-android/pruebas/interfaz.cjs   → además guarda capturas
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { navegador, contador } = require('../../../test/real/util.js');

const WWW = path.join(__dirname, '..', 'www');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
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

// Avisos de Android y manos simulados: anota lo que la página le pide al teléfono
const TELEFONO = () => {
  const t = window.__tel = { llamadas: [], manos: false, avisos: false, pendiente: '', resultado: '' };
  const anota = (...a) => { t.llamadas.push(a); };
  window.NexaTelefono = {
    sesion: (tok, u) => anota('sesion', tok, u), cerrarSesion: () => anota('cerrarSesion'),
    estado: () => JSON.stringify({ android: 34, avisos: t.avisos, manos: t.manos, ocupado: false, contactos: false, flotante: true, escucha: false }),
    pendiente: () => { const v = t.pendiente; t.pendiente = ''; return v; },
    activarAvisos: si => anota('activarAvisos', si), ajustesManos: () => anota('ajustesManos'), ajustesApp: () => anota('ajustesApp'),
    pedir: x => { anota('pedir', x); return true; }, pedirContactos: () => anota('pedirContactos'), flotante: si => anota('flotante', si), escucha: si => anota('escucha', si),
    parar: () => anota('parar'), resultado: () => { const v = t.resultado; t.resultado = ''; return v; },
  };
};
const hex = n => Math.floor(n).toString(16).padStart(8, '0') + '0'.repeat(16);
const AVISOS = () => [
  { _id: hex(Date.now() / 1000 - 120), tipo: 'descarga', emisor: 'marea', itemId: 'a'.repeat(24), itemTitle: 'Ceniza Roja', leida: false, fecha: new Date(Date.now() - 120e3).toISOString() },
  { _id: hex(Date.now() / 1000 - 7200), tipo: 'comentario', emisor: 'pixelera', itemId: 'b'.repeat(24), itemTitle: 'Faro del Norte', mensaje: 'Me encantó &lt;3 <img src=x onerror="window.__xss=9">el final', leida: false, fecha: new Date(Date.now() - 7200e3).toISOString() },
  { _id: hex(Date.now() / 1000 - 3 * 86400), tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Anuncio', mensaje: 'Ya puedes publicar tus propias apps.', leida: true, fecha: new Date(Date.now() - 3 * 86400e3).toISOString() },
];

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

  let noLeidas = 2, agente = null;
  async function contexto({ conVoz = true, conTelefono = false, token = '' } = {}) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO' });
    if (conVoz) await ctx.addInitScript(NATIVO);
    if (conTelefono) await ctx.addInitScript(TELEFONO);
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
      if (u.pathname === '/nexus/agente') return agente ? json(200, agente) : json(404, {});
      if (/^\/nexus\/agente\/decisiones\/[a-f\d]{24}\/(revisar|deshacer)$/.test(u.pathname)) return json(200, { ok: true });
      if (/^\/notificaciones\/count\/[^/]+$/.test(u.pathname)) return json(200, { success: true, noLeidas });
      if (/^\/notificaciones\/marcar-leidas\/[^/]+$/.test(u.pathname) && req.method() === 'PUT') { noLeidas = 0; return json(200, { success: true }); }
      if (/^\/notificaciones\/[^/]+$/.test(u.pathname) && req.method() === 'GET') return json(200, { success: true, notificaciones: AVISOS().map(a => noLeidas ? a : { ...a, leida: true }), noLeidas });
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
  // Espera a que se cumpla algo en la página. No usa page.waitForFunction: cuando tiene que reintentar evalúa
  // texto como código, y la CSP de la app (script-src 'self') lo prohíbe; evaluate() suelto no tiene ese problema.
  const hasta = async (p, fn, ms = 10000) => {
    const fin = Date.now() + ms;
    for (;;) {
      let ok = false;
      try { ok = await p.evaluate(fn); } catch (_) { /* la página aún no tiene ese elemento */ }
      if (ok) return;
      if (Date.now() > fin) throw new Error('no se cumplió a tiempo: ' + String(fn).slice(0, 120));
      await p.waitForTimeout(80);
    }
  };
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
    c.prueba('el logo de Lurveta (Órbita) carga en la entrada', await p.evaluate(() => { const i = document.querySelector('.entrar .logo'); return !!i && i.complete && i.naturalWidth > 0; }));
    await p.click('button[type=submit]');
    c.prueba('no deja entrar con los campos vacíos', /Escribe tu usuario/.test(await p.textContent('.aviso')) && !pedidos.length);
    await p.fill('#u', 'jhonatan'); await p.fill('#p', 'mala'); await p.click('button[type=submit]');
    await hasta(p, () => /incorrectos/.test(document.querySelector('.aviso').textContent));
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
    await hasta(p, () => /ayudo/.test(document.querySelector('.vacio h2')?.textContent || ''));
    c.prueba('conversación vacía: bienvenida con ideas', await p.locator('.idea').count() === 3);
    await hasta(p, () => /7 de 10 mensajes gratis/.test(document.querySelector('#cuota').textContent));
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
    chat = 'voz';
    const antesDictado = pedidos.filter(x => x.ruta === '/nexus/chat').length;
    await aviso(p, 'oido-final', { texto: 'cuántas descargas tengo hoy' });
    await hasta(p, () => window.__voz.some(v => v[0] === 'hablar'));
    const dictados = pedidos.filter(x => x.ruta === '/nexus/chat');
    c.prueba('al callar, lo dictado se envía solo', dictados.length === antesDictado + 1 && dictados.pop().cuerpo.mensaje === 'cuántas descargas tengo hoy' && await p.inputValue('#q') === '' && await p.locator('.compositor.dictando').count() === 0);
    const dicho = (await voz(p)).filter(v => v[0] === 'hablar').pop();
    c.prueba('y la respuesta a lo dictado se lee en voz alta', !!dicho && dicho[1].startsWith('Claro. Hoy tienes dos publicaciones aprobadas.'));
    const escuchasAntes = (await voz(p)).filter(v => v[0] === 'escuchar').length;
    await aviso(p, 'voz-fin', { id: dicho[2] });
    c.prueba('conversación abierta: tras leer la respuesta a lo dictado, el micrófono se abre solo', await p.locator('.compositor.dictando').count() === 1 && (await voz(p)).filter(v => v[0] === 'escuchar').length === escuchasAntes + 1);
    await aviso(p, 'oido-final', { texto: 'Gracias, eso es todo' });
    await aviso(p, 'voz-fin', { id: dicho[2] });
    await p.waitForTimeout(200);
    c.prueba('conversación abierta: «gracias» o «eso es todo» la cierran sin gastar un mensaje', pedidos.filter(x => x.ruta === '/nexus/chat').length === antesDictado + 1 && await p.locator('.compositor.dictando').count() === 0);
    await p.click('.mic'); await aviso(p, 'oido-final', { texto: '' });
    await p.waitForTimeout(250);
    c.prueba('si no dijiste nada, no se envía ningún mensaje', pedidos.filter(x => x.ruta === '/nexus/chat').length === antesDictado + 1 && await p.locator('.compositor.dictando').count() === 0);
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
    c.prueba('conversación abierta: una pregunta escrita no abre el micrófono al leerla', await p.locator('.compositor.dictando').count() === 0);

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
    await hasta(p, () => document.querySelector('.llamada')?.dataset.estado === 'hablando');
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

    // ── 5 · Avisos de Lurveta ─────────────────────────────────────────────────
    c.seccion('Avisos de Lurveta');
    estadoChat = 200; chat = 'formato';
    agente = { ok: true, encendido: true, actua: false, modo: 'observador', resumen: {}, pendientes: [
      { id: 'e'.repeat(24), evento: 'publicacion', titulo: 'Faro del Norte', autor: 'marea', decision: 'revisar', confianza: 0.62, razones: ['La descripción no dice qué incluye la descarga.'], ejecutada: false, deshecha: false, escalada: true },
      { id: 'f'.repeat(24), evento: 'publicacion', titulo: 'Kit de sprites', autor: 'pixelera', decision: 'ocultar', confianza: 0.91, razones: ['Enlace externo repetido.'], ejecutada: true, deshecha: false, escalada: false }] };
    ctx = await contexto({ conTelefono: true, token: 'tok.de.prueba' }); p = await ctx.newPage();
    const errores2 = []; p.on('pageerror', e => errores2.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errores2.push(m.text()); });
    const tel = () => p.evaluate(() => window.__tel.llamadas);
    await p.goto(srv.url + '/');
    await p.waitForSelector('#hilo');
    c.prueba('la sesión se comparte con la parte nativa (para revisar avisos con la app cerrada)', (await tel()).some(l => l[0] === 'sesion' && l[1] === 'tok.de.prueba' && l[2] === 'jhonatan'));
    await p.waitForSelector('.campana .sin-leer:not(.oculto)');
    c.prueba('la campana marca que hay avisos sin leer', pedidos.some(x => x.ruta === '/notificaciones/count/jhonatan' && x.auth === 'Bearer tok.de.prueba'));
    await p.click('.campana');
    await p.waitForSelector('.aviso');
    c.prueba('lista los avisos con las frases de la web', await p.evaluate(() => { const a = [...document.querySelectorAll('.aviso')]; return a.length === 3 && a[0].querySelector('.que').textContent === '@marea descargó tu contenido' && a[0].querySelector('.sub').textContent === 'Ceniza Roja' && /hace 2 min/.test(a[0].textContent) && a[2].querySelector('.que').textContent === 'Lurveta Ya puedes publicar tus propias apps.'; }));
    c.prueba('los que están sin leer se distinguen', await p.locator('.aviso.nuevo').count() === 2);
    c.prueba('el texto de un aviso no puede meter etiquetas', await p.evaluate(() => window.__xss === undefined && !document.querySelector('.avisos img') && /el final/.test(document.querySelectorAll('.aviso .sub')[1].textContent)));
    await foto(p, '09-avisos');
    await p.locator('.aviso').first().click();
    c.prueba('tocar un aviso abre su publicación en Lurveta', (await voz(p)).some(v => v[0] === 'abrir' && v[1] === 'https://lurveta.com/?id=' + 'a'.repeat(24)));
    await p.click('.hoja .fila[role=switch]');
    c.prueba('«Avisarme en el teléfono» le pide el permiso a Android', (await tel()).some(l => l[0] === 'activarAvisos' && l[1] === true) && await p.getAttribute('.hoja .fila[role=switch]', 'aria-checked') === 'false');
    await aviso(p, 'avisos-permiso', { ok: true });
    c.prueba('solo queda encendido cuando Android dice que sí', await p.getAttribute('.hoja .fila[role=switch]', 'aria-checked') === 'true');
    await p.click('.hoja .enlace');
    await p.waitForSelector('.campana .sin-leer.oculto', { state: 'attached' });
    c.prueba('«Marcar todo como leído» lo guarda en el servidor', pedidos.some(x => x.m === 'PUT' && x.ruta === '/notificaciones/marcar-leidas/jhonatan') && await p.locator('.aviso.nuevo').count() === 0);
    await p.mouse.click(200, 12);
    await p.waitForSelector('.fondo', { state: 'detached' });
    await p.evaluate(() => { window.__tel.pendiente = 'avisos'; }); await aviso(p, 'pendiente');
    await p.waitForSelector('.avisos');
    c.prueba('tocar una notificación de Android abre la lista de avisos', true);
    await p.mouse.click(200, 12);
    await p.waitForSelector('.fondo', { state: 'detached' });

    // ── 6 · Que Nexa use el teléfono ──────────────────────────────────────────
    c.seccion('Que Nexa use el teléfono');
    await p.click('.tel');
    c.prueba('con la accesibilidad apagada, el botón explica cómo encenderla', /Que Nexa use tu teléfono/.test(await p.textContent('.hoja h3')) && await p.getAttribute('.tel', 'aria-pressed') === 'false');
    await foto(p, '10-telefono-encender');
    await p.click('.hoja .fila:has-text("Abrir Accesibilidad")');
    await p.click('.hoja .fila:has-text("Abrir la ficha de Nexa")');
    c.prueba('lleva a la accesibilidad de Android y a la ficha de la app', (await tel()).some(l => l[0] === 'ajustesManos') && (await tel()).some(l => l[0] === 'ajustesApp'));
    await p.evaluate(() => { window.__tel.manos = true; document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForSelector('.fondo', { state: 'detached' });
    c.prueba('al volver con la accesibilidad encendida, entra en modo teléfono', await p.getAttribute('.tel', 'aria-pressed') === 'true' && /Orden para tu teléfono/.test(await p.getAttribute('#q', 'placeholder')));
    await p.waitForSelector('.tostada', { state: 'detached' });
    const chats = () => pedidos.filter(x => x.ruta === '/nexus/chat').length, antesTel = chats();
    await p.fill('#q', 'Abre WhatsApp, toca Buscar, escribe mamá y envía'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    c.prueba('lo que se escribe en modo teléfono va a las manos, no al chat', (await tel()).some(l => l[0] === 'pedir' && l[1] === 'Abre WhatsApp, toca Buscar, escribe mamá y envía') && chats() === antesTel);
    await aviso(p, 'manos-paso', { texto: 'Abrí WhatsApp' });
    c.prueba('mientras trabaja se ve el paso y se puede parar', (await p.textContent('.pensando .paso')) === 'Abrí WhatsApp');
    await foto(p, '11-telefono-trabajando');
    await p.click('.pensando .parar');
    c.prueba('«Parar» detiene las manos', (await tel()).some(l => l[0] === 'parar'));
    await aviso(p, 'manos-fin', { ok: true, codigo: '', mensaje: '', pasos: [{ accion: 'abrir_app', ok: true, texto: 'Abrí WhatsApp' }, { accion: 'tocar', ok: true, texto: 'Toqué «Buscar»' }, { accion: 'escribir', ok: true, texto: 'Escribí «mamá»' }, { accion: 'enviar', ok: true, texto: 'Lo envié' }] });
    c.prueba('al terminar dice solo el resultado, no la lista de pasos', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'Lo envié.' && !n.querySelector('ul.lista') && !n.querySelector('.pensando'); }));
    await foto(p, '12-telefono-hecho');
    await p.fill('#q', 'mándale a mamá por WhatsApp que llego tarde'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    c.prueba('una tarea más larga también se pide tal cual', (await tel()).some(l => l[0] === 'pedir' && l[1] === 'mándale a mamá por WhatsApp que llego tarde') && chats() === antesTel);
    await p.evaluate(() => { window.__tel.resultado = JSON.stringify({ ok: false, codigo: 'SIN_CEREBRO', mensaje: '', pasos: [] }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForSelector('.nexa .pensando', { state: 'detached' });
    c.prueba('si el servidor aún no sabe pensar los pasos, lo dice y enseña las órdenes directas', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return /no puedo pensar los pasos/.test(n.querySelector('.lead').textContent) && n.querySelectorAll('ul.lista li').length === 9; }));
    await p.fill('#q', 'baja'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    await aviso(p, 'manos-fin', { ok: false, codigo: '', mensaje: '', pasos: [{ accion: 'deslizar', ok: false, texto: 'No pude deslizar' }] });
    c.prueba('si un paso falla, lo dice', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'No pude deslizar.'; }));
    await p.fill('#q', 'abre YouTube y pon el primero'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    await aviso(p, 'manos-fin', { ok: false, codigo: '', mensaje: '', pasos: [{ accion: 'abrir_app', ok: true, texto: 'Abrí YouTube' }, { accion: 'elegir', ok: false, texto: 'No encontré resultados en la pantalla para abrir el primero' }] });
    c.prueba('si falla a mitad, dice lo que falló y nunca «Hecho»', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'No encontré resultados en la pantalla para abrir el primero.' && !/Hecho/.test(n.textContent); }));
    await p.fill('#q', '¿qué puedes hacer?'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    await aviso(p, 'manos-fin', { ok: true, codigo: '', mensaje: '', pasos: [{ accion: 'capacidades', ok: true, texto: 'En tu celular puedo abrir apps y sitios.', detalle: 'Esto es lo que hago en tu celular:\n\n- **Abrir apps y sitios**: abre WhatsApp · abre Lurveta\n- **Cambiar el brillo y el volumen**: sube el brillo' }] });
    c.prueba('«¿qué puedes hacer?» muestra la lista del teléfono, con su título entero y sin asteriscos sueltos', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'Esto es lo que hago en tu celular:' && n.querySelectorAll('ul.lista li').length === 2 && n.querySelectorAll('ul.lista li strong').length === 2 && !/\*/.test(n.textContent); }));
    await p.fill('#q', '¿qué hay nuevo?'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    await aviso(p, 'manos-fin', { ok: true, codigo: 'CHAT', mensaje: 'Hay **tres** publicaciones nuevas.', pasos: [] });
    c.prueba('una pregunta hecha en modo teléfono muestra la respuesta de Nexa', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'Hay tres publicaciones nuevas.'; }));
    await p.fill('#q', '¿y qué más?'); await p.press('#q', 'Enter');
    await p.waitForSelector('.nexa .pensando .parar');
    await aviso(p, 'manos-fin', { ok: true, codigo: 'CHAT', mensaje: 'Puedo ayudarte a:\n\n- Buscar **juegos** y apps.\n- Mostrar **', pasos: [] });
    c.prueba('un título con dos puntos no se corta y una negrita rota no deja asteriscos', await p.evaluate(() => { const n = [...document.querySelectorAll('.nexa')].pop(); return n.querySelector('.lead').textContent === 'Puedo ayudarte a:' && n.querySelectorAll('ul.lista li').length === 2 && !/\*/.test(n.textContent); }));
    await p.click('.tel');
    await preguntar(p, '¿Cómo publico?');
    c.prueba('al apagar el modo teléfono, vuelve a hablar con Nexa', chats() === antesTel + 1 && await p.getAttribute('.tel', 'aria-pressed') === 'false');
    await p.click('button[aria-label="Opciones"]');
    c.prueba('Opciones muestra que las manos están encendidas', /Encendido/.test(await p.textContent('.hoja .fila:has-text("Que Nexa use mi teléfono")')));
    await p.click('.hoja .fila:has-text("Que Nexa use mi teléfono")');
    await p.waitForSelector('.hoja .interruptor[data-cual="escucha"]');
    await foto(p, '13-telefono-opciones');
    await p.click('.hoja .fila:has-text("diciendo «nexa»")');
    c.prueba('«Activarla diciendo nexa» se pide al teléfono y solo se enciende si Android deja', (await tel()).some(l => l[0] === 'escucha' && l[1] === true) && await p.getAttribute('.hoja .fila:has-text("diciendo «nexa»")', 'aria-checked') === 'false');
    await aviso(p, 'telefono-permiso', { cual: 'escucha', ok: true });
    c.prueba('queda encendida cuando el micrófono está permitido', await p.getAttribute('.hoja .fila:has-text("diciendo «nexa»")', 'aria-checked') === 'true');
    await p.click('.hoja .fila:has-text("Contactos y llamadas")');
    await p.click('.hoja .fila:has-text("Botón de Nexa")');
    c.prueba('contactos y botón flotante también se manejan desde ahí', (await tel()).some(l => l[0] === 'pedirContactos') && (await tel()).some(l => l[0] === 'flotante' && l[1] === false));
    await p.mouse.click(200, 12);
    await p.waitForSelector('.fondo', { state: 'detached' });
    await p.click('button[aria-label="Opciones"]');
    await p.click('.fila:has-text("Decisiones de Nexa")');
    await p.waitForSelector('.decision');
    c.prueba('el dueño ve lo que el agente decidió y lo que espera su revisión', await p.locator('.decision').count() === 2 && /modo observador/.test(await p.textContent('.hoja p')) && /propone dejar en revisión · 62 % segura/.test(await p.locator('.decision').first().textContent()) && await p.locator('.decision').nth(1).locator('button:has-text("Deshacer")').count() === 1);
    await foto(p, '14-agente');
    await p.locator('.decision').first().locator('button.principal').click();
    await hasta(p, () => /estás de acuerdo/.test(document.querySelector('.decision').textContent));
    c.prueba('«De acuerdo» guarda la revisión en el servidor', pedidos.some(x => x.m === 'POST' && x.ruta === '/nexus/agente/decisiones/' + 'e'.repeat(24) + '/revisar' && x.cuerpo.acuerdo === true));
    await p.locator('.decision').nth(1).locator('button:has-text("Deshacer")').click();
    await hasta(p, () => /Deshecho/.test(document.querySelectorAll('.decision')[1].textContent));
    c.prueba('«Deshacer» revierte una decisión ya ejecutada', pedidos.some(x => x.m === 'POST' && x.ruta === '/nexus/agente/decisiones/' + 'f'.repeat(24) + '/deshacer'));
    await p.mouse.click(200, 12);
    await p.waitForSelector('.fondo', { state: 'detached' });
    agente = null;
    await p.click('button[aria-label="Opciones"]');
    await p.click('.fila:has-text("Cerrar sesión")');
    await p.waitForSelector('.entrar');
    c.prueba('cerrar sesión también la borra de la parte nativa', (await tel()).some(l => l[0] === 'cerrarSesion'));
    c.prueba('sin errores de JavaScript', !errores2.length, errores2.join(' | '));
    await ctx.close();

    // ── 7 · Historial guardado y sin voz ──────────────────────────────────────
    c.seccion('Historial guardado · navegador sin voz');
    estadoChat = 200; chat = 'formato';
    historial = [{ rol: 'user', texto: '¿Qué es Lurveta?' }, { rol: 'assistant', texto: 'Lurveta es una plataforma para creadores independientes.', items: [] }];
    ctx = await contexto({ conVoz: false, token: 'tok.de.prueba' }); p = await ctx.newPage();
    await p.goto(srv.url + '/');
    await p.waitForSelector('.yo');
    c.prueba('con sesión guardada abre directo en el chat con lo que Nexa recuerda', (await p.textContent('.yo')) === '¿Qué es Lurveta?' && /creadores independientes/.test(await p.textContent('.nexa')));
    c.prueba('sin la voz del teléfono no hay micrófono, ni «Escuchar», ni modo conversación', await p.locator('.mic, .oir, button[aria-label^="Hablar con Nexa"]').count() === 0);
    c.prueba('fuera de la app instalada no hay modo teléfono', await p.locator('.tel').count() === 0);
    await p.click('button[aria-label="Opciones"]');
    c.prueba('una cuenta que no es la del dueño no ve las decisiones del agente', await p.locator('.fila:has-text("Decisiones de Nexa")').count() === 0);
    await ctx.close();
  } catch (e) {
    c.prueba('la prueba terminó sin excepciones', false, e.stack || e.message);
  } finally {
    await b.close(); srv.cerrar();
  }
  process.exit(c.fin() ? 1 : 0);
})();
