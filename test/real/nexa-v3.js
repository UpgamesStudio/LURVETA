#!/usr/bin/env node
/**
 * Respuestas de Nexa en la app v3 (public/lurveta-v3app.js) en un navegador real, con la API simulada (no toca producción
 * ni gasta mensajes). Auditoría de Nexa, 21 dic 2026: antes la primera frase iba de titular cortada con «…» y repetida
 * debajo, sin saltos de línea ni listas. Comprueba, en un celular de 390 px:
 *  - titular corto solo cuando la respuesta empieza con una frase corta; nunca «…» ni el texto repetido
 *  - listas con viñetas y numeradas, negrita, bloques de código; el HTML de la respuesta se muestra como texto
 *  - los botones que propone Nexa aparecen y llevan a su pantalla (Planes, Explorar filtrado, Publicar…)
 *  - sin cuenta: «Crear cuenta gratis»; sin cupo: «Ver opciones» abre Mensajes de Nexa (no el panel viejo)
 *  - la conversación se ve: los turnos anteriores (también los guardados) quedan arriba y la pantalla abre en la pregunta
 *    actual; «Nueva conversación» borra el historial y vuelve al inicio; el código se copia con un botón
 *  - sin desborde horizontal ni errores de JavaScript
 * Uso: node test/real/nexa-v3.js   (CAPTURAS=dir guarda capturas de cada caso)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', OUT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const hace = d => new Date(Date.now() - d * 864e5).toISOString();
const ID = n => String(n).padStart(24, '0');
const it = (n, category, title, o = {}) => ({ _id: ID(n), title, category, usuario: 'sofidev', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`, status: 'aprobado', linkStatus: 'online', descargasEfectivas: n * 37, createdAt: hace(10 + n), description: 'x', extraData: { size: '850 MB', plataforma: 'Android' }, ...o });
const ITEMS = [it(1, 'Juego', 'Ruta Nocturna', { resenas: { n: 12, promedio: 4.7 } }), it(2, 'Juego', 'Bloques Plus'), it(3, 'Juego', 'Neón Runner', { resenas: { n: 4, promedio: 4.2 } }), it(4, 'Mod', 'Texturas HD Castillo'), it(5, 'Apps', 'Notas Rápidas')];
const CASOS = {
  lurveta: { q: 'que es Lurveta?', r: [200, { ok: true, texto: 'Lurveta es una plataforma para crear, publicar y descubrir.\n\nTodo comparte la misma cuenta y los mismos Lurs:\n- **Biblioteca:** juegos indie, mods, apps y herramientas que publica la comunidad; ver y descargar es libre.\n- **Videos:** un feed vertical a pantalla completa.\n- **Blogs:** crea tu sitio con un editor de bloques.\n- **Chats:** mensajes privados y grupos.\n- **Academy:** cursos de programación con ejercicios y certificado.\n- **Planes:** Premium, Lurs, ganancias y retiros.\n- **Business:** modo profesional para trabajar en equipo.\n\nShield Cloud es un proyecto futuro y todavía no está disponible.', items: [], acciones: [{ tipo: 'ir_a', valor: 'academy', etiqueta: 'Conocer Academy' }, { tipo: 'ir_a', valor: 'economia', etiqueta: 'Ver Planes' }] }] },
  codigo: { q: '¿cómo recorro una lista en Python?', r: [200, { ok: true, texto: 'Con un bucle `for` recorres cada elemento de la lista.\n\n```python\nfrutas = ["mango", "pera", "uva"]\nfor fruta in frutas:\n    print(fruta)\n```\n\nSi también necesitas la posición, usa `enumerate`:\n\n```python\nfor i, fruta in enumerate(frutas, start=1):\n    print(i, fruta)\n```\n\nEn **Python Professional** de Academy lo practicas con ejercicios.', items: [], acciones: [{ tipo: 'ir_a', valor: 'academy', curso: 'python-professional', etiqueta: 'Abrir «Python Professional»' }], lurs: { costo: 1.46, cobrados: 1 } }] },
  recomendar: { q: 'recomiéndame juegos sin conexión', r: [200, { ok: true, texto: 'Te dejo tres juegos que funcionan sin conexión.\n\n**Ruta Nocturna** es el mejor valorado; **Neón Runner** pesa menos si tu celular tiene poco espacio.', items: [{ id: ID(1) }, { id: ID(3) }, { id: ID(2) }], acciones: [{ tipo: 'filtrar_categoria', valor: 'Juego', etiqueta: 'Ver todos los juegos' }] }] },
  pasos: { q: '¿cómo publico mi juego?', r: [200, { ok: true, texto: 'Se publica en cuatro pasos desde Herramientas.\n\n1. Abre el menú de tu avatar y toca **Herramientas**.\n2. Toca **Publicar proyecto** y elige la categoría.\n3. Sube el archivo: se guarda en Lurveta y el antivirus lo revisa.\n4. Agrega portada y descripción, y envíala a revisión.\n\nCada cuenta tiene 2 GB gratis; Premium sube a 10 GB.', items: [], acciones: [{ tipo: 'ir_a', valor: 'publicar', etiqueta: 'Publicar proyecto' }] }] },
  largo: { q: 'explícame cómo funcionan los retiros de ganancias en Lurveta y qué necesito', r: [200, { ok: true, texto: 'Para retirar necesitas al menos 500 Lurs ganados, estar verificado con nivel 1, tener el email verificado y un método de cobro configurado en Planes, que puede ser PayPal o Mercado Pago.\n\nLos Lurs comprados o de regalo no se retiran: solo se gastan dentro de Lurveta. El equipo revisa cada solicitud y envía el dinero en 24 a 72 horas hábiles.', items: [], acciones: [{ tipo: 'ir_a', valor: 'economia', etiqueta: 'Abrir Planes' }] }] },
  pantallazo: { q: 'que es Lurveta?', r: [200, { ok: true, texto: 'Lurveta es una plataforma con varios servicios que comparten la misma cuenta y los mismos Lurs:\n- Biblioteca: juegos indie, mods, apps, software, herramientas y videos publicados por la comunidad; ver y descargar es libre.\n- Videos: feed vertical a pantalla completa.\n- Blogs: crea tu propio sitio o blog con un editor de bloques.\n- Chats: mensajes privados y grupos.\n- Academy: cursos de programación con ejercicios, evaluaciones y certificado.\n- Planes (antes Economía): Premium, Lurs, ganancias y retiros.\n- Business: modo profesional para organizar publicaciones en proyectos y trabajar en equipo.\n- Nexa: esta IA que te ayuda.\n(Shield Cloud es un proyecto futuro y aún no está disponible).', items: [] }] },
  hilo: { q: '¿y cuánto cuesta Premium?', historial: [{ rol: 'user', texto: 'que es Lurveta?', fecha: new Date(Date.now() - 10 * 60e3) }, { rol: 'assistant', fecha: new Date(Date.now() - 10 * 60e3), texto: 'Lurveta es una plataforma para crear, publicar y descubrir.\n\n- **Biblioteca:** juegos, mods y apps.\n- **Academy:** cursos de programación.' }], r: [200, { ok: true, texto: 'Premium mensual cuesta US$13,99.\n\nIncluye Academy, más mensajes de Nexa y 10 GB.', items: [], acciones: [{ tipo: 'ir_a', valor: 'economia', etiqueta: 'Ver Planes' }] }] },
  pasado: { q: 'hola', historial: [
    { rol: 'user', texto: 'recomiéndame algo', fecha: new Date(Date.now() - 3 * 864e5) }, { rol: 'assistant', texto: '¿Qué tipo de contenido te gustaría descubrir? ¿Juego, mod, app, software o video?', fecha: new Date(Date.now() - 3 * 864e5) },
    { rol: 'user', texto: '¿qué eres?', fecha: new Date(Date.now() - 2 * 864e5) }, { rol: 'assistant', texto: 'Soy Nexa, la IA de Lurveta que te ayuda a encontrar contenido.', fecha: new Date(Date.now() - 2 * 864e5) }],
    r: [200, { ok: true, texto: '¡Hola! ¿En qué puedo ayudarte hoy? Puedes pedirme recomendaciones, dudas sobre Lurveta o información de nuestros cursos.', items: [] }] },
  bienvenidas: { q: '', soloInicio: true },
  vivo: { q: 'explícame qué es una variable', sse: true, r: [200, { ok: true, texto: 'Una variable es un nombre que guarda un valor.\n\n```python\nedad = 20\n```\n\n- Puede cambiar de valor.\n- Tiene un tipo: número, texto…', items: [], acciones: [] }] },
  equipo: { q: '¿Ruta Nocturna funciona en mi celular?', r: [200, { ok: true, texto: 'Sí, debería irte bien en tu celular.\n\n- **GPU:** tu Adreno 740 es de gama alta, de sobra para este juego.\n- **RAM:** tienes 8 GB o más y pide 3 GB.\n\nSi notas tirones, baja la calidad gráfica en el menú del juego. Es una estimación, no una prueba real.', items: [{ id: ID(1) }], acciones: [] }] },
  consejos: { q: '¿cómo consigo más descargas en mi mod?', r: [200, { ok: true, texto: 'Tu mod **Texturas HD Castillo** puede rendir más con tres ajustes.\n\n1. Escribe una descripción más completa: qué incluye y cómo instalarlo.\n2. Añade dos capturas del resultado.\n3. Pon etiquetas con el juego y la versión.\n\nLleva 148 descargas y su puntuación es 6,5 de 10.', items: [], acciones: [{ tipo: 'ir_a', valor: 'herramientas', etiqueta: 'Editar publicación' }] }] },
  html: { q: 'prueba', r: [200, { ok: true, texto: 'Hola <img src=x onerror="window.__xss=1"> y **negrita**.\n\n<script>window.__xss=2</script>', items: [] }] },
  invitado: { q: 'hola nexa', sesion: false, r: [401, { ok: false, code: 'IA_LOGIN', error: 'Crea tu cuenta gratis para hablar con Nexa.' }] },
  // Sin cuenta también se contesta: aquí responde el módulo de verdad (modulos/nexus/ayuda.js)
  ayuda: { q: 'me quiero morir', sesion: false, ayuda: true, r: [200, {}] },
  limite: { q: 'otra pregunta', r: [402, { ok: false, code: 'IA_LIMITE', error: 'Usaste tus 10 mensajes gratis de hoy. Puedes seguir con Lurs o hacerte Premium.' }] },
};
const C = contador('Nexa en la app v3 · formato de las respuestas, botones y errores (API simulada)');
const ESPERADO = {
  lurveta: async (p, v) => {
    C.prueba('titular corto y completo, sin «…»', v.lead === 'Lurveta es una plataforma para crear, publicar y descubrir.', v.lead);
    C.prueba('la lista sale como lista (7 elementos)', v.li === 7, v.li);
    C.prueba('negrita dentro de la lista', v.strong >= 7, v.strong);
    C.prueba('el texto no se repite', v.repetido === false);
    C.prueba('los dos botones de Nexa aparecen', v.botones.join('|') === 'Conocer Academy|Ver Planes', v.botones.join('|'));
    await p.click('[data-a="nexa-acc"][data-i="1"]'); await espera(900);
    C.prueba('«Ver Planes» abre Planes', await p.evaluate(() => document.documentElement.dataset.v3) === 'economy');
  },
  hilo: async (p, v) => {
    const h = await p.evaluate(() => { const m = document.querySelector('main.v3-scr'), sec = m.querySelector('section[aria-label="Antes en esta conversación"]'), a = m.querySelector('#nx-actual');
      return { sec: sec ? sec.innerText : '', arriba: !!(sec && a && sec.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING), enActual: a ? Math.abs(m.scrollTop - Math.min(Math.max(0, a.offsetTop - (parseInt(a.style.scrollMarginTop, 10) || 0)), m.scrollHeight - m.clientHeight)) < 4 : false }; });
    C.prueba('la conversación guardada se ve arriba de la pregunta actual', /que es Lurveta\?/.test(h.sec) && /Biblioteca/.test(h.sec) && h.arriba, h.sec.slice(0, 120));
    C.prueba('la pantalla abre en la pregunta actual', h.enActual);
    C.prueba('la respuesta actual conserva su titular', v.lead === 'Premium mensual cuesta US$13,99.', v.lead);
    if (OUT) { await p.evaluate(() => { document.querySelector('main.v3-scr').scrollTop = 0; }); await espera(400); await p.screenshot({ path: path.join(OUT, 'hilo-arriba.png') }); }
    await p.fill('#nx-q', '¿y Avanzado?'); await p.press('#nx-q', 'Enter'); await espera(2200);
    const n = await p.evaluate(() => (document.querySelector('section[aria-label="Antes en esta conversación"]')?.innerText.match(/NEXA/g) || []).length);
    C.prueba('al seguir preguntando, la respuesta anterior pasa al hilo', n === 2, n);
    await p.click('#nx-actual [data-a="nexa-nueva"]'); await espera(900);
    C.prueba('«Nueva conversación» borra el historial y vuelve al inicio', CASOS.hilo.borrado === 1 && await p.evaluate(() => document.documentElement.dataset.v3) === 'home');
  },
  bienvenidas: async p => {
    const frase = () => p.evaluate(() => document.getElementById('v3-frase')?.textContent || '');
    // Se recarga para leer la primera justo al aparecer (la carga de la prueba ya dejó pasar unos segundos)
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#v3-frase', { timeout: 8000 });
    await p.evaluate(() => { document.getElementById('preloader')?.remove(); }); await espera(500);
    const vistas = [await frase()];
    if (OUT) await p.screenshot({ path: path.join(OUT, 'bienvenida-1.png') });
    for (let k = 2; k <= 4; k++) { await espera(2000); vistas.push(await frase()); if (OUT) await p.screenshot({ path: path.join(OUT, `bienvenida-${k}.png`) }); }
    C.prueba('la primera bienvenida es la de siempre', vistas[0] === '¿Qué quieres descubrir hoy?', vistas[0]);
    C.prueba('cambia cada 2 s a otra bienvenida', new Set(vistas).size >= 3, vistas.join(' | '));
    C.prueba('la palabra clave sigue en naranja', await p.evaluate(() => !!document.querySelector('#v3-frase em')));
    const h = await p.evaluate(() => { const h1 = document.querySelector('.v3-home h1'); return { alto: h1.getBoundingClientRect().height, label: h1.getAttribute('aria-label') }; });
    C.prueba('el título reserva su alto (no salta el resto de la pantalla)', h.alto >= 88, h.alto);
    C.prueba('los lectores de pantalla leen la bienvenida principal', h.label === '¿Qué quieres descubrir hoy?', h.label);
  },
  pasado: async (p, v) => {
    await espera(600);
    if (OUT) await p.screenshot({ path: path.join(OUT, 'pasado-conversacion.png') });
    const h = await p.evaluate(() => ({ txt: document.querySelector('main.v3-scr').innerText, nuevas: document.querySelectorAll('[data-a="nexa-nueva"]').length, hist: !!document.querySelector('[data-a="nexa-hist"]') }));
    C.prueba('las conversaciones de hace días no se mezclan con la de ahora', !/recomiéndame algo|qué eres/.test(h.txt) && !/ANTES/.test(h.txt), h.txt.slice(0, 200));
    C.prueba('un solo botón «Nueva conversación» como mucho', h.nuevas <= 1, h.nuevas);
    C.prueba('aparece «Historial»', h.hist);
    if (!h.hist) return;
    await p.click('[data-a="nexa-hist"]'); await espera(900);
    if (OUT) await p.screenshot({ path: path.join(OUT, 'pasado-historial.png') });
    const t = await p.evaluate(() => document.querySelector('main.v3-scr').innerText);
    C.prueba('«Historial» muestra las conversaciones de antes, por día', /Historial/.test(t) && /recomiéndame algo/.test(t) && /qué eres/.test(t) && /Borrar historial/.test(t), t.slice(0, 200));
    await p.click('[data-a="nexa-hist-cerrar"]'); await espera(600);
    C.prueba('volver deja la conversación de ahora', /En qué puedo ayudarte/.test(await p.evaluate(() => document.querySelector('main.v3-scr').innerText)));
  },
  codigo: async (p, v) => {
    await p.click('[data-a="nexa-copiar"]'); await espera(300);
    C.prueba('el botón Copiar copia el código', /frutas = \["mango"/.test(await p.evaluate(() => navigator.clipboard.readText().catch(() => ''))), '');
    C.prueba('dos bloques de código con su sangría', v.pre === 2 && /\n {4}print\(fruta\)/.test(v.preTxt), v.preTxt.slice(0, 80));
    C.prueba('código en línea', v.code >= 1, v.code);
    C.prueba('dice cuánto costó en Lurs', /costó 1,46 Lurs/.test(v.texto));
  },
  recomendar: async (p, v) => {
    C.prueba('con resultados se queda el modo catálogo de siempre (sin burbujas de chat)', /MEJOR OPCIÓN/.test(v.texto) && !v.burbuja, String(v.burbuja));
    C.prueba('tarjeta MEJOR OPCIÓN y las demás', /MEJOR OPCIÓN/.test(v.texto) && /Ruta Nocturna/.test(v.texto) && /Neón Runner/.test(v.texto));
    await p.click('[data-a="nexa-acc"][data-i="0"]'); await espera(900);
    C.prueba('«Ver todos los juegos» abre Explorar con Juegos', await p.evaluate(() => document.documentElement.dataset.v3) === 'explore');
  },
  pasos: async (p, v) => {
    C.prueba('pasos numerados del 1 al 4', v.ol === 4, v.ol);
    C.prueba('una pregunta se ve como chat: tu mensaje en burbuja y Nexa debajo', v.burbuja === '¿cómo publico mi juego?' && /Nexa/.test(v.cabeza), v.burbuja + ' | ' + v.cabeza);
  },
  largo: async (p, v) => {
    C.prueba('sin titular cuando la primera frase es larga, y sin «…»', !v.lead && !/…/.test(v.texto), v.lead);
    C.prueba('dos párrafos', v.p >= 2, v.p);
  },
  pantallazo: async (p, v) => {
    C.prueba('la respuesta del pantallazo: titular entero y lista', /^Lurveta es una plataforma con varios servicios/.test(v.lead) && v.li === 8 && !/…/.test(v.lead), v.lead);
  },
  vivo: async (p, v) => {
    C.prueba('en vivo: llega la respuesta completa con su formato', v.lead === 'Una variable es un nombre que guarda un valor.' && v.pre === 1 && v.li === 2 && !/está escribiendo/.test(v.texto), v.lead);
  },
  equipo: async (p, v) => {
    C.prueba('la pregunta manda el equipo que detecta la app (para «¿me funciona?»)', !!CASOS.equipo.dispositivo && typeof CASOS.equipo.dispositivo.so === 'string', JSON.stringify(CASOS.equipo.dispositivo || null));
    C.prueba('veredicto como titular y razones en lista', v.lead === 'Sí, debería irte bien en tu celular.' && v.li === 2, v.lead);
  },
  consejos: async (p, v) => C.prueba('consejos numerados y el botón para editar', v.ol === 3 && v.botones.join('|') === 'Editar publicación', v.botones.join('|')),
  html: async (p, v) => {
    C.prueba('el HTML de una respuesta se muestra como texto y no se ejecuta', v.xss === null && /<img src=x/.test(v.texto) && v.img === 0, String(v.xss));
  },
  invitado: async (p, v) => {
    C.prueba('sin cuenta ofrece crear cuenta', /Crea tu cuenta para hablar con Nexa/.test(v.texto) && /Crear cuenta gratis/.test(v.texto));
    await p.evaluate(() => { window.ugPedirSesion = a => { window.__pedido = a; }; });
    await p.click('[data-a="nexa-cuenta"]'); await espera(300);
    C.prueba('«Crear cuenta gratis» pide la sesión', await p.evaluate(() => window.__pedido) === 'hablar con Nexa');
  },
  ayuda: async (p, v) => {
    const numeros = () => p.evaluate(() => [...document.querySelectorAll('#nx-actual a[href^="tel:"]')].map(a => `${a.getAttribute('href')} ${a.textContent}`).join('|'));
    C.prueba('respuesta de ayuda: el texto aprobado y los números para tocar', /¿Estás en peligro ahora mismo\?/.test(v.texto) && await numeros() === 'tel:106 Llamar al 106|tel:123 Llamar al 123', await numeros());
    C.prueba('no pide cuenta ni habla de planes', !/Crea tu cuenta|Premium|Lurs/.test(v.texto));
    await p.fill('#nx-q', 'sí'); await p.press('#nx-q', 'Enter'); await espera(2200);
    const e = CASOS.ayuda.enviado;
    C.prueba('el mensaje siguiente devuelve solo por dónde va', JSON.stringify(e.ayuda.estado) === '{"paso":"peligro"}' && !JSON.stringify(e).includes('morir'), JSON.stringify(e));
    C.prueba('y la conversación sigue el caso', await p.evaluate(() => /¿Pongo el 123 en el marcador\?/.test(document.getElementById('nx-actual').innerText)));
    C.prueba('lo escrito no queda guardado en el navegador', await p.evaluate(() => !JSON.stringify({ ...localStorage, ...sessionStorage }).includes('morir')));
  },
  limite: async (p, v) => {
    C.prueba('sin cupo: «Ver opciones»', /Llegaste a tu límite de Nexa/.test(v.texto) && /Ver opciones/.test(v.texto));
    await p.click('[data-a="nexa-opciones"]'); await espera(1200);
    C.prueba('«Ver opciones» abre Mensajes de Nexa en la v3 (no el panel viejo)', await p.evaluate(() => document.documentElement.dataset.v3 === 'page' && /Seguir con Lurs/.test(document.querySelector('main.v3-scr').innerText) && !document.getElementById('nxPanel')?.classList.contains('open')));
  },
};
(async () => {
  const web = await servirRaiz(path.join(__dirname, '..', '..')), b = await navegador();
  const solo = process.argv.slice(2);
  for (const [nombre, c] of Object.entries(CASOS)) {
    if (solo.length && !solo.includes(nombre)) continue;
    const sesion = c.sesion !== false;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/Bogota', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(([s]) => { try {
      localStorage.setItem('lv3app', '1'); localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('lv_banner_planes', String(Date.now()));
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.3-P4.8', f: new Date().toISOString() }));
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'jhonatan'); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.3-P4.8', u: 'jhonatan', s: '*', f: new Date().toISOString() })); }
    } catch (_) {} }, [sesion]);
    await ctx.route('**/*', r => {
      const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
      const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
      const api = U.origin === API ? ruta : local ? ruta : null;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
      const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
      if (U.hostname === 'res.cloudinary.com') { const n = +(ruta.match(/p(\d)\.jpg/) || [0, 1])[1]; const col = ['#3a2a5c', '#5c2a2a', '#2a4a5c', '#2a5c3a', '#5c4a2a'][n % 5]; return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="700"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="#0b0a0c"/></linearGradient></defs><rect width="520" height="700" fill="url(#g)"/><circle cx="360" cy="220" r="120" fill="rgba(255,255,255,.08)"/></svg>` }); }
      if (api === null) return propio || ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(U.hostname) || U.hostname === 'unpkg.com' ? r.continue() : r.abort();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (ruta === '/items') return json(ITEMS);
      if (ruta === '/nexus/chat' && c.sse) {
        // Respuesta en vivo: varios «parcial» y el «fin» (Playwright entrega el cuerpo de una vez; se prueba el lector)
        const t = c.r[1].texto, ev = (e, o) => `event: ${e}\ndata: ${JSON.stringify(o)}\n\n`;
        const cuerpo = ev('parcial', { texto: t.slice(0, 20) }) + ev('parcial', { texto: t.slice(0, 60) }) + ev('fin', c.r[1]);
        return setTimeout(() => r.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body: cuerpo, headers: cors }), 600);
      }
      if (ruta === '/nexus/chat' && c.ayuda) { c.enviado = q.postDataJSON(); const r1 = require('../../modulos/nexus/ayuda').respuesta(c.enviado, null); return setTimeout(() => json(r1 || { ok: false, error: 'no era de ayuda' }, r1 ? 200 : 500), 300); }
      if (ruta === '/nexus/chat') { if (q.postDataJSON()?.stream !== true) c.sinStream = true; c.dispositivo = q.postDataJSON()?.dispositivo || null; return setTimeout(() => json(c.r[1], c.r[0]), 600); }
      if (ruta === '/nexus/historial') { if (q.method() === 'DELETE') { c.borrado = (c.borrado || 0) + 1; return json({ ok: true }); } return json({ ok: true, historial: c.historial || [] }); }
      if (ruta === '/nexus/cuota') return json({ ok: true, premium: false, gratisDia: 10, usadosHoy: 10, restantesHoy: 0, creditos: 0, lurs: { activo: false, disponibles: 120, lursMillonEntrada: 200, lursMillonSalida: 400, minimo: 1 } });
      if (ruta.startsWith('/search/query')) return json({ success: true, items: [] });
      if (ruta === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
      if (ruta.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, enSesion: true, version: 'T9.3-P4.8' });
      if (ruta.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
      return json([]);
    });
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message); });
    await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(3000);
    if (OUT) require('fs').mkdirSync(OUT, { recursive: true });
    await p.evaluate(() => { document.getElementById('preloader')?.remove(); });
    if (c.soloInicio) {
      C.seccion(`${nombre} · inicio`);
      await ESPERADO[nombre](p);
      C.prueba('sin errores de JavaScript', !err.length, err.join(' | '));
      await ctx.close(); continue;
    }
    await p.fill('#nx-home', c.q); await p.press('#nx-home', 'Enter');
    await espera(2600);
    C.seccion(`${nombre} · «${c.q}»`);
    const v = await p.evaluate(() => {
      const m = document.querySelector('main.v3-scr'), r = m && m.querySelector('.nx-resp'), h2 = m && m.querySelector('h2');
      const t = m ? m.innerText : '';
      return { texto: t, lead: h2 ? h2.textContent : '', li: r ? r.querySelectorAll('li').length : 0, ol: r ? r.querySelectorAll('ol li').length : 0, strong: r ? r.querySelectorAll('strong').length : 0,
        pre: r ? r.querySelectorAll('pre').length : 0, preTxt: r ? [...r.querySelectorAll('pre')].map(x => x.textContent).join('\n') : '', code: r ? r.querySelectorAll('p code, li code').length : 0,
        p: r ? r.querySelectorAll('p').length : 0, img: r ? r.querySelectorAll('img').length : 0, xss: window.__xss ?? null,
        burbuja: (m && m.querySelector('#nx-actual span[style*="border-radius:21px;background:linear-gradient"]')?.textContent) || '', cabeza: (m && m.querySelector('div[style*="position:sticky"]')?.innerText) || '',
        repetido: !!(h2 && r && r.innerText.includes(h2.textContent.replace(/\.$/, ''))), botones: m ? [...m.querySelectorAll('[data-a="nexa-acc"]')].map(x => x.textContent.trim()) : [] };
    });
    C.prueba('se ve la pantalla de Nexa', await p.evaluate(() => document.documentElement.dataset.v3) === 'nexa');
    if (OUT) {
      await p.screenshot({ path: path.join(OUT, `${nombre}-1.png`) });
      const alto = await p.evaluate(() => { const m = document.querySelector('main.v3-scr'); return m ? m.scrollHeight - m.clientHeight : 0; });
      if (alto > 120) { await p.evaluate(() => { const m = document.querySelector('main.v3-scr'); m.scrollTop = m.scrollHeight; }); await espera(700); await p.screenshot({ path: path.join(OUT, `${nombre}-2.png`) }); await p.evaluate(() => { document.querySelector('main.v3-scr').scrollTop = 0; }); }
    }
    C.prueba('sin desborde horizontal', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('main.v3-scr > div > *')].some(e => e.getBoundingClientRect().right > innerWidth + 1))));
    if (ESPERADO[nombre]) await ESPERADO[nombre](p, v);
    C.prueba('sin errores de JavaScript', !err.length, err.join(' | '));
    await ctx.close();
  }
  await b.close(); web.cerrar();
  process.exitCode = C.fin() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
