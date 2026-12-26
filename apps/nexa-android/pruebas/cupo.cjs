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
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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

// El teléfono simulado: anota lo que la página le pide. `entender` imita a Ordenes.java con las frases de esta prueba.
const TELEFONO = () => {
  const t = window.__tel = {
    llamadas: [], pendiente: '', resultado: '',
    estado: { android: 34, avisos: false, manos: false, ocupado: false, contactos: false, flotante: false, escucha: false, conversa: true, sonidos: true, interrumpir: false, mensajes: false, camara: false, calendario: false, ubicacion: false, microfono: true, whatsapp: true, negocio: true },
    recordatorios: [
      { id: 'r1', texto: 'Llamar al taller', dia: 'Hoy', hora: 18, minuto: 0, cuando: 1, cita: false, antes: 0 },
      { id: 'r2', texto: 'Entregar una tarea', dia: 'Mañana', hora: 15, minuto: 0, cuando: 2, cita: false, antes: 0 },
      { id: 'r3', texto: 'Odontología', dia: 'El viernes', hora: 10, minuto: 30, cuando: 3, cita: true, antes: 60 },
    ],
    emergencia: { contactos: [{ nombre: 'Marta Gil', fin: '45 24' }, { nombre: 'Andrés Peña', fin: '10 80' }, { nombre: 'Lucía Mora', fin: '33 15' }], maximo: 5, boton: true, llamar: true, sms: true, ubicacion: false, siempre: false },
    personas: { camila: { varios: true, nombre: 'camila', contactos: ['Camila Rojas', 'Camila Díaz'] }, 'camila rojas': { nombre: 'Camila Rojas', fin: '24' }, 'camila díaz': { nombre: 'Camila Díaz', fin: '80' }, tomas: { nombre: 'Tomás Rey', fin: '11' }, 'tomás': { nombre: 'Tomás Rey', fin: '11' } },
  };
  const anota = (...a) => { t.llamadas.push(a); };
  const entender = x => {
    const l = String(x).toLowerCase();
    let m;
    if ((m = /^(?:escr[ií]bele|dile) a (.+?) (?:por whatsapp(?: business)? )?que (.+)$/.exec(l))) return { pasos: [{ tipo: 'whatsapp', contacto: m[1], app: /business/.test(l) ? 'whatsapp business' : 'whatsapp', texto: m[2] }] };
    if ((m = /^abre (.+)$/.exec(l))) return { pasos: [{ tipo: 'abrir_app', app: m[1] }] };
    if ((m = /^llama a (.+)$/.exec(l))) return { pasos: [{ tipo: 'llamar', contacto: m[1] }] };
    if (/bater[ií]a/.test(l)) return { pasos: [{ tipo: 'info', que: 'bateria' }] };
    if (/^apaga el/.test(l)) return { pasos: [{ tipo: 'apagar', modo: 'apagar' }] };
    if (/recu[eé]rdame|recordatorio/.test(l)) return { pasos: [{ tipo: 'recordatorio' }] };
    if (/qu[eé] tengo pendiente/.test(l)) return { pasos: [{ tipo: 'agenda' }] };
    if (/premium|planes|mi plan|avanzado/.test(l)) return { pasos: [{ tipo: 'planes', cual: /mi plan/.test(l) ? 'mio' : /avanzado/.test(l) ? 'avanzado' : /premium/.test(l) ? 'premium' : 'planes' }] };
    if (/borra todo lo que sabes/.test(l)) return { pasos: [{ tipo: 'borrar_datos' }] };
    if (/lugares|rutinas/.test(l)) return { pasos: [{ tipo: /lugares/.test(l) ? 'lugares' : 'rutinas' }] };
    if (/p[aá]gina/.test(l)) return { pasos: [{ tipo: 'crear', que: 'nueva', clase: 'pagina', pedido: l }] };
    if (/^reserva/.test(l)) return {};
    return { pregunta: true };
  };
  const base = {
    // 0.7, lámina 9: lo nativo de los Términos (la versión aceptada vive con la sesión)
    terminos: () => t.terminos || '', terminosGuardar: v => { anota('terminosGuardar', v); t.terminos = v || ''; }, terminosTecla: si => anota('terminosTecla', si),
    terminosEstado: () => JSON.stringify(t.terminosEstado || {}), terminosVibra: () => anota('terminosVibra'), terminosDocumento: id => anota('terminosDocumento', id),
    terminosCorreo: c => { anota('terminosCorreo', c); return true; }, pedirAyuda: () => { anota('pedirAyuda'); return 'Te abrí el teléfono con el 123. Toca llamar.'; }, avisoEmergencia: () => 'Si es una emergencia, llama al 123.',
    publica: () => !!window.__publica, abrirPago: (u, id) => { anota('abrirPago', u, id); return t.sinNavegador !== true; }, compraPendiente: () => t.compra || '',
    version: () => 13,   // 0.6.7: la versión instalada, que la interfaz manda al servidor
    // Desde la 0.6 la sesión la guarda el teléfono (cifrada) y la página se la pide: aquí vive en la pestaña, como si fuera el teléfono
    sesion: (tok, u) => { anota('sesion', tok, u); try { sessionStorage.setItem('__tel_sesion', JSON.stringify({ token: tok || '', usuario: u || '' })); } catch (_) {} },
    sesionGuardada: () => { try { return sessionStorage.getItem('__tel_sesion') || '{}'; } catch (_) { return '{}'; } },
    cerrarSesion: () => { anota('cerrarSesion'); try { sessionStorage.removeItem('__tel_sesion'); } catch (_) {} },
    mismoServidor: () => true,
    estado: () => JSON.stringify(t.estado),
    // 0.6.10: Lectura clara y el tamaño de letra los guarda el teléfono (Lectura.java), con sus mismas reglas
    lectura: () => { const l = t.lectura || {}; return JSON.stringify({ si: !!l.si, tam: l.tam == null ? (l.si ? 1 : 0) : l.tam }); },
    lecturaClara: si => { anota('lecturaClara', si); const l = t.lectura || {}; t.lectura = { si, tam: si && l.tam === 0 ? null : l.tam }; },
    tamanoLetra: i => { anota('tamanoLetra', i); t.lectura = Object.assign({}, t.lectura, { tam: i }); },
    pendiente: () => { const v = t.pendiente; t.pendiente = ''; return v; },
    resultado: () => { const v = t.resultado; t.resultado = ''; return v; },
    entender: x => JSON.stringify(entender(x)),
    persona: (n, a) => { anota('persona', n, a); return JSON.stringify(t.estado.contactos ? (t.personas[String(n).toLowerCase()] || {}) : { permiso: false }); },
    pedir: x => { anota('pedir', x); return true; }, ordenar: x => { anota('ordenar', x); return true; },
    recordatorios: () => JSON.stringify(t.recordatorios),
    recordatorioBorrar: id => { anota('recordatorioBorrar', id); t.borrado = t.recordatorios.find(r => r.id === id); t.recordatorios = t.recordatorios.filter(r => r.id !== id); },
    solas: () => JSON.stringify({ solas: t.solas || [] }),
    solaPoner: (id, si) => { anota('solaPoner', id, si); const x = (t.solas || []).find(y => y.id === id); if (x) x.activa = si; return !!x; },
    solaBorrar: id => { anota('solaBorrar', id); t.solas = (t.solas || []).filter(y => y.id !== id); return true; },
    crear: x => anota('crear', x), hayCreaciones: () => t.creaciones || 0, creaciones: () => anota('creaciones'),
    encargos: () => JSON.stringify({ encargos: t.encargos || [], hay: !!t.encargos }), encargo: id => JSON.stringify((t.encargos || []).find(e => e.id === id) || {}),
    encargosMirar: () => anota('encargosMirar'), encargoTocar: (id, que) => anota('encargoTocar', id, que),
    pagos: rango => { anota('pagos', rango); return JSON.stringify(t.pagos || {}); },
    recordatorioPagado: id => { anota('recordatorioPagado', id); const x = t.pagos.sinDecir.find(f => f.id === id); t.pagos.sinDecir = t.pagos.sinDecir.filter(f => f.id !== id); t.pagos.pagados.push(Object.assign({}, x, { sub: 'Vuelve el 24 de enero' })); return 'Listo, pagar Railway ya quedó. Te lo vuelvo a recordar el 24 de enero.'; },
    recordatorioDeshacer: () => { anota('recordatorioDeshacer'); if (!t.borrado) return false; t.recordatorios.push(t.borrado); t.borrado = null; return true; },
    recordatorioCambiar: (id, h, m, antes) => { anota('recordatorioCambiar', id, h, m, antes); const r = t.recordatorios.find(x => x.id === id); if (!r) return false; r.hora = h; r.minuto = m; if (antes >= 0) r.antes = antes; return true; },
    emergencia: () => JSON.stringify(t.emergencia),
    capacidades: () => '- abre WhatsApp',
    // 0.6, pantallas 2-5 y 3-4: lo aprendido de cada persona (solo en el teléfono)
    aprendido: () => JSON.stringify(t.aprendido || []),
    cambiarApp: k => { anota('cambiarApp', k); const x = (t.aprendido || []).find(y => y.que === 'app' && y.clave === k); if (!x) return ''; x.valor = /business/.test(x.valor) ? 'whatsapp' : 'whatsapp business'; return x.valor; },
    olvidar: (q, k) => { anota('olvidar', q, k); t.aprendido = (t.aprendido || []).filter(y => !(y.que === q && y.clave === k)); },
  };
  // Lo demás (permisos, ajustes, mover contactos…) solo se anota
  window.NexaTelefono = new Proxy(base, { get: (o, k) => (k in o ? o[k] : (...a) => { anota(k, ...a); }) });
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
  const c = contador('Nexa para Android · interfaz Órbita (API, voz y teléfono simulados)');
  const srv = await servir();
  const b = await navegador();
  const pedidos = [];
  let chat = 'formato', estadoChat = 200, historial = [], cuota = { ok: true, premium: false, gratisDia: 10, restantesHoy: 7, lurs: { activo: false } };
  let noLeidas = 2, agente = null;
  const ID = '65f0a1b2c3d4e5f6a7b8c9d0', EN = d => new Date(Date.now() + d * 864e5).toISOString();
  const FUNCIONES = [{ id: 'leer', plan: 'gratis', nombre: 'Leer' }, { id: 'conversar_mas', plan: 'premium', nombre: 'Más conversación' }, { id: 'contesto', plan: 'premium', nombre: '«Contesto por ti»' }];
  // Los Términos del servidor (lámina 9): por omisión la cuenta ya aceptó, para que lo demás de la pública siga igual
  const LEGAL_DOCS = [{ id: 'terminos', titulo: 'Términos y Condiciones', version: '9.4', url: 'https://lurveta.com/public/terminos_condiciones.html' }, { id: 'privacidad', titulo: 'Política de Privacidad', version: '4.9', url: 'https://lurveta.com/public/politica-privacidad.html' }];
  const LEGAL_RESUMEN = ['Nexa para Android es una beta, una versión de prueba: puede fallar o equivocarse.', 'Debes tener 18 años o más.', 'Si no aceptas, tu cuenta, tus Lurs y tu saldo ganado quedan iguales.'];
  let legal = { aceptada: true, anterior: null, post: 200, get: 200 };
  let plan = { plan: 'gratis', hasta: null, funciones: FUNCIONES }, compra = { medio: 'mercadopago', estados: ['aprobada'] };
  const CATALOGO = { success: true, metodos: { mercadopago: { moneda: 'COP' }, paypal: true, ventana: true }, local: { 'plan:pase7': 24000, 'plan:pase30': 56000, 'plan:pase365': 400000, 'plan:avanzado30': 76000, 'plan:avanzado365': 560000 },
    planes: [{ id: 'pase7', nombre: 'Premium 7 días', dias: 7, usd: 5.99, monedasRegalo: 75 }, { id: 'pase30', nombre: 'Premium 30 días', dias: 30, usd: 13.99, monedasRegalo: 140 }, { id: 'pase365', nombre: 'Premium 1 año', dias: 365, usd: 99.99, monedasRegalo: 2085 }, { id: 'avanzado30', nombre: 'Avanzado 30 días', dias: 30, usd: 18.99, monedasRegalo: 190, avanzado: true, resumen: 'Todo Premium + 20 GB' }, { id: 'avanzado365', nombre: 'Avanzado 1 año', dias: 365, usd: 139.99, monedasRegalo: 2915, avanzado: true }] };
  const COMPRA = medio => ({ id: ID, producto: 'plan:pase30', nombre: 'Premium 30 días', medio: medio || 'mercadopago', monto: medio === 'paypal' ? 13.99 : 56000, moneda: medio === 'paypal' ? 'USD' : 'COP', regalo: 140 });

  async function contexto({ conVoz = true, conTelefono = false, publica = false, token = '', ancho = 390, alto = 844 } = {}) {
    // 390 × 844 es el marco del diseño aprobado: así las capturas se comparan una a una
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO' });
    if (conVoz) await ctx.addInitScript(NATIVO);
    if (publica) await ctx.addInitScript(() => { window.__publica = true; });
    if (conTelefono) await ctx.addInitScript(TELEFONO);
    if (token) await ctx.addInitScript(t => { try { localStorage.setItem('nexa_token', t); localStorage.setItem('nexa_usuario', 'jhonatan'); } catch (_) {} }, token);
    await ctx.route(API + '/**', async route => {
      const req = route.request(), u = new URL(req.url()), cuerpo = req.postDataJSON?.() || null;
      const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cab });
      // 0.6.7: la app manda su versión en la dirección (?nexa_v=); se anota aparte para que las rutas sigan siendo las de siempre
      const nexaV = u.searchParams.get('nexa_v'); u.searchParams.delete('nexa_v'); const nexaC = u.searchParams.get('nexa_c'); u.searchParams.delete('nexa_c');
      pedidos.push({ canal: nexaC, m: req.method(), ruta: u.pathname + u.search, cuerpo, auth: req.headers().authorization || '', version: nexaV });
      const json = (status, d) => route.fulfill({ status, headers: cab, contentType: 'application/json', body: JSON.stringify(d) });
      if (u.pathname === '/auth/login') {
        if (cuerpo.password === 'mala') return json(401, { success: false, error: 'Usuario o contraseña incorrectos' });
        if (cuerpo.usuario === 'con2fa' && !cuerpo.token2fa) return json(401, { success: false, error: 'Se requiere código 2FA', require2FA: true, code: '2FA_REQUERIDO' });
        return json(200, { success: true, ok: true, token: 'tok.de.prueba', usuario: cuerpo.usuario });
      }
      if (u.pathname === '/legal/aceptacion') {
        const V = 'T9.4-P4.9';
        if (req.method() === 'POST') {
          if (legal.post === 0) return route.abort('internetdisconnected');
          if (legal.post === 409) return json(409, { success: false, code: 'VERSION_DESACTUALIZADA', version: V, error: 'Los documentos legales cambiaron.' });
          if (legal.post !== 200) return json(legal.post, { success: false, error: 'No se pudo registrar tu aceptación. Reintenta.' });
          if (!cuerpo || cuerpo.acepto !== true) return json(400, { success: false, code: 'ACEPTACION_EXPLICITA' });
          legal.aceptada = true; return json(200, { success: true, version: cuerpo.version, fecha: new Date().toISOString() });
        }
        if (legal.get === 0) return route.abort('internetdisconnected');
        if (legal.get !== 200) return json(legal.get, { success: false, code: legal.get === 401 ? 'TOKEN_EXPIRED' : undefined, error: 'No se pudo comprobar la aceptación.' });
        return json(200, { success: true, version: V, aceptada: legal.aceptada, anterior: legal.aceptada ? null : legal.anterior, enSesion: legal.aceptada, documentos: LEGAL_DOCS, resumen: LEGAL_RESUMEN, contacto: 'contacto@ejemplo.com' });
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
        if (estadoChat === 0) return route.abort('internetdisconnected');
        if (estadoChat === 402) return json(402, { ok: false, code: 'IA_LIMITE', error: 'Usaste tus 10 mensajes gratis de hoy. Puedes seguir con Lurs o hacerte Premium.', cuota: { ...cuota, restantesHoy: 0 } });
        if (estadoChat === 401) return json(401, { ok: false, code: 'IA_LOGIN', error: 'Crea tu cuenta gratis para hablar con Nexa.' });
        return json(200, { ...RESPUESTAS[chat], cuota });
      }
      // La versión pública: planes de Lurveta y la compra, con un proveedor de mentira
      if (u.pathname === '/nexus/app/plan') return json(200, { ok: true, ...plan });
      if (u.pathname === '/tienda/catalogo') return json(200, compra && compra.hoy && compra.cambio ? { ...CATALOGO, planes: CATALOGO.planes.map(x => (x.id === 'pase30' ? { ...x, usd: compra.hoy } : x)), local: { ...CATALOGO.local, 'plan:pase30': 60000 } } : CATALOGO);
      if (compra.sinRed && u.pathname.startsWith('/tienda/ventana')) return route.abort('internetdisconnected');
      if (u.pathname === '/tienda/ventana' && req.method() === 'POST' && compra.hoy && cuerpo.visto !== compra.hoy) return json(409, { success: false, code: 'PRECIO_CAMBIO', error: 'El precio de este plan cambió y no se te cobró nada ahora. Vuelve a abrir los planes para verlo.' });
      if (u.pathname === '/tienda/ventana' && req.method() === 'POST' && compra.pregunta && compra.pregunta(cuerpo.si || [])) return json(409, compra.pregunta(cuerpo.si || []));
      if (u.pathname === '/tienda/ventana' && req.method() === 'POST') return compra.niega ? json(compra.niega[0], compra.niega[1]) : json(200, { success: true, url: cuerpo.medio === 'paypal' ? 'https://www.sandbox.paypal.com/checkoutnow?token=1' : 'https://sandbox.mercadopago.com.co/checkout?pref_id=1', compra: { ...COMPRA(cuerpo.medio), estado: 'abierta' } });
      if (/^\/tienda\/ventana\/[a-f\d]{24}\/cancelar$/.test(u.pathname)) return json(200, { success: true, compra: { ...COMPRA(compra.medio), estado: compra.alCancelar || 'cancelada' } });
      if (/^\/tienda\/ventana\/[a-f\d]{24}$/.test(u.pathname)) return json(200, { success: true, compra: { ...COMPRA(compra.medio), estado: compra.estados.length > 1 ? compra.estados.shift() : compra.estados[0], motivo: compra.motivo || null } });
      return json(404, {});
    });
    // Portadas inventadas (un degradado por publicación): la prueba no baja imágenes de nadie
    await ctx.route('https://res.cloudinary.com/**', route => {
      const tono = { rojo: ['#3a0d12', '#c2452d'], azul: ['#0b1a3a', '#3d7bd9'], verde: ['#0c2a1c', '#4fae7a'] }[/(rojo|azul|verde)/.exec(route.request().url())?.[1]] || ['#16151c', '#5b5670'];
      route.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="444" height="560"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tono[1]}"/><stop offset="1" stop-color="${tono[0]}"/></linearGradient></defs><rect width="444" height="560" fill="url(#g)"/></svg>` });
    });
    return ctx;
  }
  // Espera a que se cumpla algo en la página. No usa page.waitForFunction: cuando tiene que reintentar evalúa
  // texto como código, y la CSP de la app (script-src 'self') lo prohíbe; evaluate() suelto no tiene ese problema.
  const hasta = async (p, fn, arg, ms = 10000) => {
    const fin = Date.now() + ms;
    for (;;) {
      let ok = false;
      try { ok = await p.evaluate(fn, arg); } catch (_) { /* la página aún no tiene ese elemento */ }
      if (ok) return true;
      if (Date.now() > fin) throw new Error('no se cumplió a tiempo: ' + String(fn).slice(0, 120) + ' ' + JSON.stringify(arg || ''));
      await p.waitForTimeout(80);
    }
  };
  // La pantalla que se ve es la última de la escena (mientras cambia hay dos)
  const cual = p => p.evaluate(() => { const l = document.querySelectorAll('.ob-pantalla'); return l.length ? l[l.length - 1].dataset.pantalla : ''; });
  const llega = async (p, nombre) => {
    try { await hasta(p, n => { const l = document.querySelectorAll('.ob-pantalla'); return l.length === 1 && l[0].dataset.pantalla === n && !l[0].inert; }, nombre); }
    catch (e) { throw new Error('esperaba la pantalla «' + nombre + '» y está ' + await p.evaluate(() => [...document.querySelectorAll('.ob-pantalla')].map(x => '«' + x.dataset.pantalla + '»: ' + x.textContent.slice(0, 160)).join(' + '))); }
  };
  const texto = p => p.evaluate(() => { const l = document.querySelectorAll('.ob-pantalla'); return l[l.length - 1].innerText; });
  /** Espera a que termine el cambio de pantalla y a que se vaya el aviso corto, que taparía los botones. */
  const foto = async (p, nombre) => { if (CAPTURAS) { await p.waitForTimeout(1100); await hasta(p, () => !document.querySelector('.tostada'), null, 6000).catch(() => {}); await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') }); } };
  const voz = p => p.evaluate(() => window.__voz);
  const tel = p => p.evaluate(() => window.__tel.llamadas);
  const pon = (p, cambios) => p.evaluate(x => { Object.assign(window.__tel.estado, x); }, cambios);
  // Sin devolver nada: evaluate() espera las promesas, y la app tarda en resolver la suya hasta que termina de hablar
  const aviso = (p, ev, d) => p.evaluate(([e, x]) => { window.__nexaNativo(e, x); }, [ev, d || {}]);
  /** Termina de «decir» lo último que la página mandó a la voz. */
  const terminaVoz = p => p.evaluate(() => { const u = [...window.__voz].reverse().find(x => x[0] === 'hablar'); if (u) window.__nexaNativo('voz-fin', { id: u[2] }); });
  const dichos = async p => (await voz(p)).filter(x => x[0] === 'hablar').map(x => x[1]);
  /** Un botón de la pantalla, por cómo empieza su rótulo (la franja de escucha repite palabras de los botones). */
  const boton = (p, nombre) => p.locator('.ob-pantalla:not([inert]) button', { hasText: new RegExp('^\\s*' + nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first();
  /** Escribe una orden: campo de abajo → pantalla de escribir → enviar. */
  const escribe = async (p, t) => { await p.locator('.ob-pantalla:not([inert]) .ob-campo-t').click(); await llega(p, 'escribir'); await p.fill('.ob-entrada', t); await p.locator('.ob-escribe button[type=submit]').click(); };
  /** Un botón que lleva más cosas que su rótulo (una fila con número y nombre). */
  const fila = (p, parte) => p.locator('.ob-pantalla:not([inert]) button', { hasText: parte }).first();
  const fin = (p, d) => aviso(p, 'manos-fin', Object.assign({ ok: true, codigo: '', mensaje: '', pasos: [], espera: false }, d));

  // Pruebas independientes: sin uso o con la sesión vencida, cada pantalla y cada voz trae el número de emergencias, una sola vez
  let ctx = null, p = null;
  const NUM = /emergencia[^.]{0,40}llama(?:r)? al (?:\d{3}|n[uú]mero de emergencias)/gi, veces = t => (String(t).replace(/\s+/g, ' ').match(NUM) || []).length;
  const f3 = Date.now() + 36e5, fs7 = Date.now() + 3 * 864e5, L = (q3, qs, pr) => ({ uso: { queda: Math.min(q3, qs), primero: pr, limites: [{ id: '3h', queda: q3, reinicio: f3 }, { id: 'semana', queda: qs, reinicio: fs7 }] } });
  const CUOTAS = { 'sin detalle': {}, '3 horas': L(0, 34, { id: '3h', queda: 0, reinicio: f3 }), 'semana': L(60, 0, { id: 'semana', queda: 0, reinicio: fs7 }) }, limpia = { ok: true, premium: false, gratisDia: 10, restantesHoy: 0, lurs: { activo: false } };
  const encima = () => { const pa = [...document.querySelectorAll('.ob-pantalla')].pop(), mal = []; if (pa.scrollWidth > pa.clientWidth + 1) mal.push('se sale de lado'); const h = [...pa.querySelectorAll('*')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())).map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e.textContent.trim().slice(0, 30), r.getBoundingClientRect(), e]; }).filter(x => x[1].width); for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) { const a = h[i][1], b = h[j][1]; if (h[i][2].contains(h[j][2]) || h[j][2].contains(h[i][2])) continue; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) mal.push(h[i][0] + ' + ' + h[j][0]); } return mal; };
  try {
    for (const publica of [false, true]) for (const [ancho, alto] of [[390, 844], [360, 640]]) {
      c.seccion(`${publica ? 'Pública' : 'La de Jhonatan'} · ${ancho}×${alto}`);
      const abre = async () => { legal = { aceptada: true, anterior: null, post: 200, get: 200 }; estadoChat = 200; const x = await contexto({ conTelefono: true, publica, token: 'tok.de.prueba', ancho, alto }); await x.addInitScript(() => { window.__tel.terminos = 'T9.4-P4.9'; Object.assign(window.__tel.estado, { manos: true, escucha: true }); }); const q = await x.newPage(); await q.goto(srv.url + '/'); for (let i = 0; i < 40 && !await cual(q); i++) await q.waitForTimeout(200); await q.waitForTimeout(600); if (await cual(q) === 'micro') { await q.locator('.ob-pantalla:not([inert]) button', { hasText: 'Cuando diga' }).first().click(); await boton(q, 'Seguir').click(); } await llega(q, 'inicio'); return [x, q]; };
      const pregunta = async (porVoz, t) => { if (!porVoz) return escribe(p, t); await p.locator('.ob-pantalla:not([inert]) .ob-mic').first().click(); await p.waitForTimeout(900); await aviso(p, 'oido-final', { texto: t }); };
      const casos = [...Object.entries(CUOTAS).map(([k, u]) => [k, 402, { ...limpia, ...u }]), ['con plan, semana', 402, { ...limpia, premium: true, ...CUOTAS.semana }], ['sesión vencida', 401, limpia]];
      for (const [nombre, codigo, q] of casos) for (const porVoz of [false, true]) {
        const id = `${nombre}, ${porVoz ? 'por voz' : 'escrito'}`;
        try {
          [ctx, p] = await abre(); cuota = q; estadoChat = codigo; const n0 = (await dichos(p)).length; await pregunta(porVoz, 'qué es una galaxia espiral');
          const quiere = codigo === 401 ? ['entrar'] : ['cupo', 'limite', 'conversacion']; await hasta(p, ns => { const l = document.querySelectorAll('.ob-pantalla'); return l.length === 1 && ns.includes(l[0].dataset.pantalla) && !/Pensando/.test(l[0].textContent); }, quiere); await p.waitForTimeout(700);
          const t = (await texto(p)) + ' ' + await p.evaluate(() => (document.querySelector('.tostada') || {}).innerText || ''), d = (await dichos(p)).slice(n0).join(' | ');
          c.prueba(`${id}: la pantalla trae el número una vez`, veces(t) === 1, `«${await cual(p)}» ${veces(t)} veces: ${t.replace(/\s+/g, ' ').slice(0, 330)}`);
          if (porVoz) c.prueba(`${id}: la voz lo dice una vez`, veces(d) === 1, `${veces(d)} veces: ${d.slice(0, 330)}`);
          const m = await p.evaluate(encima); c.prueba(`${id}: nada queda encima de nada`, !m.length, m.slice(0, 4).join(' | '));
          if (!porVoz) await foto(p, `149-${publica ? 'pub' : 'suya'}-${ancho}-${nombre.replace(/[^a-z0-9]+/gi, '-')}`);
        } catch (e) { c.prueba(`${id}: llegó a su pantalla`, false, String(e.message).slice(0, 400)); }
        await ctx.close().catch(() => {});
      }
    }
  } finally { await b.close(); srv.cerrar(); }
  process.exit(c.fin() ? 1 : 0);
})();
