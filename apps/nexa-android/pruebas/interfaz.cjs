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
    terminosCorreo: c => { anota('terminosCorreo', c); return true; }, pedirAyuda: () => { anota('pedirAyuda'); return 'Te abrí el teléfono con el 123. Toca llamar.'; }, avisoEmergencia: () => 'Si estás en peligro, el número de tu país es el 123.',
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

  let ctx = null, p = null;

  /** 0.7, lámina 9: aceptar los Términos. Antes de cualquier permiso; Nexa nunca acepta por la persona; solo cuenta con el sí del servidor. */
  async function terminos() {
    c.seccion('Los Términos (lámina 9)');
    const errores = [];
    const LIBRES = /^\/(?:auth\/|legal\/aceptacion$|nexus\/app\/version$|nexus\/app\/apk\/)/;
    const abre = async (estado = {}) => { const x = await contexto({ conTelefono: true, publica: true, token: 'tok.de.prueba' }); if (Object.keys(estado).length) await x.addInitScript(e => { Object.assign(window.__tel, e); }, estado); const q = await x.newPage(); q.on('pageerror', e => errores.push(e.message)); await q.goto(srv.url + '/'); return [x, q]; };
    const fuera = () => pedidos.filter(x => !LIBRES.test(x.ruta.split('?')[0]));
    const posts = () => pedidos.filter(x => x.m === 'POST' && x.ruta.startsWith('/legal/aceptacion'));
    const oir = async (p2, t) => { await p2.waitForTimeout(150); await terminaVoz(p2); await p2.waitForTimeout(900); await aviso(p2, 'oido-final', { texto: t }); await p2.waitForTimeout(250); };

    // Antes de entrar ya se puede pedir ayuda (pública)
    { const x = await contexto({ conTelefono: true, publica: true }), q = await x.newPage(); q.on('pageerror', e => errores.push(e.message)); await q.goto(srv.url + '/'); await llega(q, 'entrar');
      await q.locator('.ob-pantalla:not([inert]) [aria-label="Pedir ayuda"]').click();
      c.prueba('en Entrar, «Pedir ayuda» funciona sin cuenta ni Términos', await q.evaluate(() => window.__tel.llamadas.some(x => x[0] === 'pedirAyuda')));
      await foto(q, 'tm-entrar'); await x.close(); }

    // La primera vez: va antes del micrófono y de cualquier permiso, y no sale nada más al servidor
    legal = { aceptada: false, anterior: null, post: 200, get: 200 }; pedidos.length = 0;
    [ctx, p] = await abre();
    await llega(p, 'terminos');
    c.prueba('9-1 la primera vez: dice para mayores de 18 y pregunta las dos cosas', /Antes de empezar/.test(await texto(p)) && /Es para mayores de 18 años/.test(await texto(p)) && /¿Tienes 18 años o más y aceptas los Términos y la Privacidad\?/.test(await texto(p)) && /Términos 9\.4/.test(await texto(p)) && /Privacidad 4\.9/.test(await texto(p)), await texto(p));
    c.prueba('antes de aceptar no pide ningún permiso', !(await tel(p)).some(x => /^(?:escucha|pedir[A-Z]|ajustes|emergenciaPermisos)/.test(x[0])), JSON.stringify(await tel(p)));
    c.prueba('antes de aceptar no llama a nada fuera de la lista', !fuera().length, JSON.stringify(fuera().map(x => x.ruta)));
    const [ba, bn] = [await boton(p, 'Acepto').boundingBox(), await boton(p, 'Ahora no').boundingBox()];
    c.prueba('«Acepto» y «Ahora no» pesan lo mismo y ninguno viene enfocado', Math.abs(ba.width - bn.width) < 1 && Math.abs(ba.height - bn.height) < 1 && await p.evaluate(() => !/Acepto|Ahora no/.test(document.activeElement ? document.activeElement.textContent : '')), JSON.stringify([ba, bn]));
    c.prueba('Nexa lo lee sola al abrir, con la edad y la pregunta', (await dichos(p)).some(x => /Es para mayores de 18 años/.test(x) && /¿Tienes 18 años o más/.test(x) && /subir volumen por 3 segundos/.test(x)), JSON.stringify(await dichos(p)));
    c.prueba('la tecla de volumen no vale mientras lee', !(await tel(p)).some(x => x[0] === 'terminosTecla' && x[1] === true));
    await foto(p, 'tm-9-1-primera-vez');
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Pedir ayuda"]').click();
    c.prueba('9-1: «Pedir ayuda» arriba, antes de aceptar', (await tel(p)).some(x => x[0] === 'pedirAyuda') && (await cual(p)) === 'terminos');
    await p.waitForTimeout(700); await terminaVoz(p); await p.waitForTimeout(200);     // pedir ayuda cortó la lectura: vuelve a leer la pregunta y solo después vale la tecla
    c.prueba('la tecla vale después de leer la pregunta entera', (await tel(p)).filter(x => x[0] === 'terminosTecla').pop()?.[1] === true);
    c.prueba('con el volumen en cero no vibra si no hace falta', !(await tel(p)).some(x => x[0] === 'terminosVibra'));

    // 9-3: mantener la tecla. Soltar antes no acepta nada
    await aviso(p, 'terminos-tecla', { que: 'empieza', tecla: 'subir', segundos: 0 }); await llega(p, 'terminos-oprime');
    await aviso(p, 'terminos-tecla', { que: 'segundo', tecla: 'subir', segundos: 1 }); await p.waitForTimeout(200);
    c.prueba('9-3 al mantener: cuenta y dice qué va a aceptar', /Sigue oprimiendo para aceptar/.test(await texto(p)) && /18 años o más/.test(await texto(p)) && /Términos 9\.4 y la Privacidad 4\.9/.test(await texto(p)) && (await dichos(p)).some(x => /Vas a decir que tienes 18 años o más/.test(x)), await texto(p));
    await foto(p, 'tm-9-3-vas-a-aceptar');
    await aviso(p, 'terminos-tecla', { que: 'suelta', tecla: 'subir', segundos: 1 }); await llega(p, 'terminos');
    c.prueba('soltar antes de 3 s no acepta nada', !posts().length);

    // 9-2: «Léemelo» lee el resumen que manda el servidor
    await boton(p, 'Léemelo').click(); await llega(p, 'terminos-lee');
    c.prueba('9-2 «Léemelo» lee el resumen del servidor y la pregunta', (await dichos(p)).some(x => /Debes tener 18 años o más/.test(x) && /¿Tienes 18 años o más/.test(x)), JSON.stringify((await dichos(p)).slice(-1)));
    await foto(p, 'tm-9-2-te-lo-leo'); await terminaVoz(p);

    // Los documentos se abren dentro de la app y se vuelve a la misma pantalla
    await boton(p, 'Acepto').evaluate(() => {});   // la 9-2 también tiene los dos botones
    await aviso(p, 'terminos-tecla', { que: 'empieza', tecla: 'bajar', segundos: 0 }); await llega(p, 'terminos-oprime'); await aviso(p, 'terminos-tecla', { que: 'suelta', tecla: 'bajar', segundos: 1 }); await llega(p, 'terminos-lee');
    c.prueba('bajar y soltar antes tampoco hace nada', !posts().length && (await cual(p)) === 'terminos-lee');
    await ctx.close();

    pedidos.length = 0; [ctx, p] = await abre(); await llega(p, 'terminos'); await terminaVoz(p);
    await p.locator('.ob-pantalla:not([inert]) .ob-tm-doc').first().click(); await llega(p, 'terminos-doc');
    c.prueba('los Términos se abren dentro de la app', (await tel(p)).some(x => x[0] === 'terminosDocumento' && x[1] === 'terminos'));
    await aviso(p, 'terminos-documento', { id: 'terminos', parrafos: ['# 1. Quién puede usar Nexa', 'Debes tener 18 años o más.', '• Nexa puede fallar.'] }); await p.waitForTimeout(200);
    c.prueba('el documento se lee como texto', /Quién puede usar Nexa/.test(await texto(p)) && /18 años o más/.test(await texto(p)), await texto(p));
    await foto(p, 'tm-doc-terminos');
    await boton(p, 'Volver').click(); await llega(p, 'terminos');

    // 9-5: la voz. Solo la frase entera, con la edad. Lo demás no acepta. Tras dos intentos deja los botones: se vuelve a empezar desde la 9-1
    const nuevaVoz = async () => {
      if ((await cual(p)) === 'terminos-voz') { await boton(p, 'Ahora no').click(); await llega(p, 'terminos-no'); await boton(p, 'Ver los Términos').click(); await llega(p, 'terminos'); }
      await boton(p, 'Decirlo').click(); await llega(p, 'terminos-voz');
    };
    await nuevaVoz(); await foto(p, 'tm-9-5-por-voz');
    for (const t of ['Sí', 'ok']) await oir(p, t);
    c.prueba('«sí» y «ok» no aceptan, y tras dos veces deja los botones', !posts().length && (await dichos(p)).some(x => /No te entendí\. No has aceptado nada/.test(x)), JSON.stringify((await dichos(p)).slice(-2)));
    const oyo = () => p.evaluate(() => window.__voz.filter(x => x[0] === 'escuchar').length);
    let antes = await oyo(); await nuevaVoz(); for (const t of ['acepto', 'acepto los términos']) await oir(p, t);
    await nuevaVoz(); for (const t of ['Sí, acepto los términos y la privacidad', 'Nexa, acepta por mí']) await oir(p, t);
    c.prueba('«acepto», «acepto los términos» o sin la edad no aceptan (y sí se oyeron)', !posts().length && (await oyo()) - antes >= 4, String((await oyo()) - antes));
    c.prueba('«Nexa, acepta por mí»: eso lo aceptas tú', !posts().length && (await dichos(p)).some(x => /^Esto lo aceptas tú/.test(x)), JSON.stringify((await dichos(p)).slice(-3)));
    await nuevaVoz(); await oir(p, 'no acepto'); await llega(p, 'terminos-no');
    c.prueba('«no acepto» es «Ahora no»', !posts().length);
    c.prueba('9-6 sin aceptar: dice qué sigue, qué espera y que no cambia nada suyo', /Esto sigue funcionando/.test(await texto(p)) && /Esperan a que aceptes/.test(await texto(p)) && /Tu cuenta, tus Lurs, tu saldo y tu plan/.test(await texto(p)), await texto(p));
    await foto(p, 'tm-9-6-sin-aceptar');
    await boton(p, 'Pedir ayuda').click();
    c.prueba('«Pedir ayuda» funciona sin aceptar: abre el marcador', (await tel(p)).some(x => x[0] === 'pedirAyuda'));
    await boton(p, 'Escribir a Lurveta').click();
    c.prueba('«Escribir a Lurveta» abre el correo del servidor', (await tel(p)).some(x => x[0] === 'terminosCorreo' && x[1] === 'contacto@ejemplo.com'));
    c.prueba('9-6 trae «Usar solo lo del teléfono» y «Cerrar sesión»', await boton(p, 'Usar solo lo del teléfono').count() === 1 && await boton(p, 'Cerrar sesión').count() === 1);
    await boton(p, 'Ver los Términos').click(); await llega(p, 'terminos');
    await boton(p, 'Decirlo').click(); await llega(p, 'terminos-voz');
    await oir(p, 'Sí, tengo 18 años o más y acepto los términos y la privacidad'); await llega(p, 'micro');
    const pp = posts().pop();
    c.prueba('la frase entera acepta: manda la versión recibida y acepto: true', posts().length === 1 && JSON.stringify(pp.cuerpo) === '{"version":"T9.4-P4.9","acepto":true}', JSON.stringify(pp && pp.cuerpo));
    c.prueba('guarda la versión solo después de la respuesta del servidor, y sigue al micrófono', (await tel(p)).filter(x => x[0] === 'terminosGuardar').pop()?.[1] === 'T9.4-P4.9');
    c.prueba('dice que aceptó y dónde los encuentra', (await dichos(p)).some(x => /Listo, aceptaste los Términos y la Privacidad/.test(x)));
    await ctx.close();

    // Lo que puede salir mal al guardar: nunca se acepta solo
    legal = { aceptada: false, anterior: null, post: 500, get: 200 }; pedidos.length = 0;
    [ctx, p] = await abre(); await llega(p, 'terminos'); await terminaVoz(p);
    await boton(p, 'Acepto').click(); await p.waitForTimeout(500);
    c.prueba('500: «No pude guardarlo. No has aceptado todavía.» y no guarda nada', (await cual(p)) === 'terminos' && /No pude guardarlo\. No has aceptado todavía/.test(await texto(p)) && !(await tel(p)).some(x => x[0] === 'terminosGuardar' && x[1]) && await p.evaluate(() => !!document.querySelector('[role=alert]') && document.querySelector('[role=alert]').textContent.length > 0), await texto(p));
    c.prueba('el foco vuelve al botón que falló', await p.evaluate(() => /Acepto/.test(document.activeElement ? document.activeElement.textContent : '')));
    await foto(p, 'tm-error-503');
    const n500 = posts().length; await p.waitForTimeout(1500);
    c.prueba('no lo vuelve a enviar solo', posts().length === n500);
    legal.post = 409; await boton(p, 'Acepto').click(); await p.waitForTimeout(300); await terminaVoz(p); await llega(p, 'terminos');
    c.prueba('409: avisa que cambiaron y los muestra otra vez, sin aceptar', (await dichos(p)).some(x => /Los documentos acaban de cambiar/.test(x)) && !(await tel(p)).some(x => x[0] === 'terminosGuardar' && x[1]));
    await ctx.close();

    // Sin internet (9-7): no se guarda ni se da por aceptado; lo del teléfono sigue
    legal = { aceptada: false, anterior: null, post: 200, get: 0 }; pedidos.length = 0;
    [ctx, p] = await abre(); await llega(p, 'terminos-sin-red');
    c.prueba('9-7 sin internet: «Todavía no has aceptado»', /Todavía no has aceptado/.test(await texto(p)) && /no acepto por ti/.test(await texto(p)), await texto(p));
    await foto(p, 'tm-9-7-sin-internet');
    await boton(p, 'Pedir ayuda').click(); c.prueba('«Pedir ayuda» sin internet', (await tel(p)).some(x => x[0] === 'pedirAyuda'));
    await boton(p, 'Seguir así').click(); await llega(p, 'micro');
    await p.locator('.ob-pantalla:not([inert]) button[role=radio]', { hasText: 'Solo si toco la burbuja' }).click(); await boton(p, 'Seguir').click(); await llega(p, 'inicio');
    await escribe(p, 'cuéntame algo'); await p.waitForTimeout(800);
    c.prueba('sin aceptar, conversar no sale al servidor y dice que falta aceptar', !pedidos.some(x => x.ruta.startsWith('/nexus/chat')) && /falta que aceptes los Términos/.test(await p.evaluate(() => document.body.innerText)), await p.evaluate(() => document.body.innerText.slice(0, 400)));
    c.prueba('ninguna llamada fuera de la lista sin aceptar', !fuera().length, JSON.stringify(fuera().map(x => x.ruta)));
    await ctx.close();

    // Sin internet pero ya se sabe que aceptó: entra normal
    legal = { aceptada: true, anterior: null, post: 200, get: 0 };
    [ctx, p] = await abre({ terminos: 'T9.4-P4.9' }); await llega(p, 'micro');
    c.prueba('sin internet y con la aceptación guardada, entra normal', true);
    await ctx.close();

    // «Cerrar sesión» desde la 9-6 cierra de verdad y vuelve a Entrar
    legal = { aceptada: false, anterior: null, post: 200, get: 200 };
    [ctx, p] = await abre(); await llega(p, 'terminos'); await terminaVoz(p); await boton(p, 'Ahora no').click(); await llega(p, 'terminos-no');
    await boton(p, 'Cerrar sesión').click(); await llega(p, 'entrar');
    c.prueba('«Cerrar sesión» en la 9-6 cierra la sesión y olvida la aceptación', (await tel(p)).some(x => x[0] === 'cerrarSesion') && (await tel(p)).some(x => x[0] === 'terminosPantalla' && x[1] === false));
    await ctx.close();

    // Quien ya tiene cuenta (9-4)
    legal = { aceptada: false, anterior: 'T9.3-P4.8', post: 200, get: 200 };
    [ctx, p] = await abre(); await llega(p, 'terminos');
    c.prueba('9-4 quien ya aceptó otra versión: qué cambió, en tres puntos', /Cambiaron los Términos y la Privacidad/.test(await texto(p)) && /Lo procesa Groq, ya no Anthropic/.test(await texto(p)) && /¿Tienes 18 años o más/.test(await texto(p)), await texto(p));
    c.prueba('y lo dice en voz alta', (await dichos(p)).some(x => /^Cambiaron los Términos y la Privacidad\. Uno/.test(x)));
    await foto(p, 'tm-9-4-cambiaron');
    await aviso(p, 'terminos-tecla', { que: 'empieza', tecla: 'subir', segundos: 0 }); await llega(p, 'terminos-oprime');
    await aviso(p, 'terminos-tecla', { que: 'listo', tecla: 'subir', segundos: 3 }); await llega(p, 'micro');
    c.prueba('mantener subir volumen 3 s acepta, con la misma versión', posts().length && posts().pop().cuerpo.version === 'T9.4-P4.9');
    await ctx.close();

    // La misma cuenta, ya aceptada: no la repite. Con TalkBack, Nexa no habla encima ni usa la tecla
    legal = { aceptada: true, anterior: null, post: 200, get: 200 };
    [ctx, p] = await abre(); await llega(p, 'micro');
    c.prueba('la misma cuenta, ya aceptada, no la vuelve a ver', !(await dichos(p)).some(x => /Términos/.test(x)));
    await ctx.close();
    legal = { aceptada: false, anterior: null, post: 200, get: 200 };
    [ctx, p] = await abre({ terminosEstado: { lector: true, volumenCero: true } }); await llega(p, 'terminos'); await p.waitForTimeout(400);
    c.prueba('con TalkBack: no lee sola ni arma la tecla', !(await dichos(p)).length && !(await tel(p)).some(x => x[0] === 'terminosTecla' && x[1] === true), JSON.stringify(await dichos(p)));
    c.prueba('con el volumen en cero: vibra y lo dice en la pantalla', (await tel(p)).some(x => x[0] === 'terminosVibra') && /Sube el volumen para oírme/.test(await texto(p)));
    c.prueba('el título recibe el foco al abrir', await p.evaluate(() => !!document.activeElement && document.activeElement.matches('h1[data-titulo]')));
    await ctx.close();
    // Letra muy grande (9-8): se baja para llegar a los botones, uno debajo del otro
    [ctx, p] = await abre({ lectura: { si: true, tam: 3 } }); await llega(p, 'terminos');
    await foto(p, 'tm-9-8-letra-grande');
    await ctx.close();
    legal = { aceptada: true, anterior: null, post: 200, get: 200 };
    c.prueba('los Términos sin errores en la página', !errores.length, errores.join(' · '));
  }
  /** La versión pública (0.7): micrófono, permisos, datos, planes y la compra sin salir de Nexa. */
  async function publica() {
    c.seccion('La Nexa pública');
    const errores = [], abre = async () => { const x = await contexto({ conTelefono: true, publica: true, token: 'tok.de.prueba' }), q = await x.newPage(); q.on('pageerror', e => errores.push(e.message)); await q.goto(srv.url + '/'); return [x, q]; };
    const chip = n => p.locator('.ob-pantalla:not([inert]) button[role=radio]', { hasText: n });
    const ajustes = async () => { await p.evaluate(() => {}); await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes'); };
    const alPago = async () => { await escribe(p, 'quiero premium'); await llega(p, 'premium'); await boton(p, 'Elegir cómo pagar').click(); await llega(p, 'pagar'); };
    [ctx, p] = await abre();
    await llega(p, 'micro');
    c.prueba('la primera vez pregunta cuándo oír, sin elegir por nadie', await p.locator('[role=radio][aria-checked=true]').count() === 0 && await boton(p, 'Seguir').isDisabled());
    await foto(p, 'pub-01-micro');
    await p.waitForTimeout(300); await terminaVoz(p); await p.waitForTimeout(300); await aviso(p, 'oido-final', { texto: 'Nexa, no quiero que esté siempre encendido' }); await llega(p, 'inicio');
    c.prueba('hablando, un «no quiero que esté siempre encendido» lo deja apagado', JSON.stringify((await tel(p)).filter(x => x[0] === 'escucha').pop()) === '["escucha",false]', JSON.stringify((await tel(p)).filter(x => x[0] === 'escucha')));
    await ctx.close(); [ctx, p] = await abre(); await llega(p, 'micro');
    await chip('Solo si toco la burbuja').click(); await boton(p, 'Seguir').click(); await llega(p, 'inicio');
    c.prueba('«solo si toco» deja apagado el micrófono de siempre', JSON.stringify((await tel(p)).filter(x => x[0] === 'escucha').pop()) === '["escucha",false]');
    c.prueba('no pide los cuatro permisos de una', !(await tel(p)).some(x => /^(?:pedir|ajustesManos)/.test(x[0]) && x[0] !== 'pedir'));
    c.prueba('cada petición dice que es la versión pública', pedidos.filter(x => x.ruta === '/nexus/historial').pop().canal === 'publica');
    await escribe(p, 'abre WhatsApp'); await llega(p, 'permiso');
    c.prueba('al pedir algo del teléfono explica el permiso y quién da el toque', /Lo que no hago/.test(await texto(p)) && /El último toque es tuyo/.test(await texto(p)));
    await foto(p, 'pub-02-permiso'); await boton(p, 'Abrir Ajustes').click();
    c.prueba('«Abrir Ajustes» solo abre la pantalla de Android', (await tel(p)).some(x => x[0] === 'ajustesManos'));
    await pon(p, { manos: true }); await aviso(p, 'pendiente'); await llega(p, 'conversacion').catch(() => {}); c.prueba('al volver con el permiso dado, sigue', await cual(p) !== 'permiso', await cual(p));

    await escribe(p, 'qué planes hay'); await llega(p, 'planes');
    c.prueba('los planes con los precios del servidor', /desde US\$5,99/.test(await texto(p)) && /desde US\$18,99/.test(await texto(p)) && /La asistencia es gratis, siempre/.test(await texto(p)), await texto(p));
    c.prueba('no promete lo que aún no existe', !/a tu medida/.test(await texto(p)));
    await foto(p, 'pub-03-planes'); await boton(p, 'Comparar planes').click(); await llega(p, 'premium');
    c.prueba('Premium enseña solo lo que el servidor da por hecho', /Contesto por ti/.test(await texto(p)) && !/rutinas|Estilos/.test(await texto(p)), await texto(p));
    await foto(p, 'pub-04-premium'); await boton(p, 'Ver Avanzado').click(); await llega(p, 'avanzado');
    c.prueba('Avanzado dice lo que trae hoy', /Todo lo de Premium/.test(await texto(p)) && /20 GB/.test(await texto(p)) && !/Encargos/.test(await texto(p)));
    await foto(p, 'pub-05-avanzado'); await boton(p, 'Volver a Premium').click(); await llega(p, 'premium');
    await chip('7 días').click(); await boton(p, 'Elegir cómo pagar').click(); await llega(p, 'pagar');
    c.prueba('paga por el tiempo elegido, en pesos o en dólares', /Premium por 7 días/.test(await texto(p)) && /\$24\.000/.test(await texto(p)) && /US\$5,99/.test(await texto(p)), await texto(p));
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Volver"]').click(); await llega(p, 'premium'); await chip('30 días').click(); await boton(p, 'Elegir cómo pagar').click(); await llega(p, 'pagar'); await foto(p, 'pub-06-pagar');
    await chip('PayPal').click(); c.prueba('el botón dice lo que se cobra', await boton(p, 'Pagar US\$13,99'.replace('\\', '')).count() === 1); await chip('Mercado Pago').click();
    compra = { medio: 'mercadopago', estados: ['abierta', 'aprobada'] };
    await boton(p, 'Pagar $56.000').click(); await llega(p, 'pago-espera');
    const v = (await tel(p)).filter(x => x[0] === 'abrirPago'), q = pedidos.filter(x => x.ruta === '/tienda/ventana').pop();
    c.prueba('abre la ventana del proveedor, encima de Nexa', v.length === 1 && /^https:\/\/sandbox\.mercadopago\.com\.co\//.test(v[0][1]) && v[0][2] === ID && !(await voz(p)).some(x => x[0] === 'abrir'), JSON.stringify(v));
    c.prueba('al servidor solo le dice el plan, el medio y el precio que mostró', JSON.stringify(q.cuerpo) === '{"producto":"plan:pase30","medio":"mercadopago","visto":13.99}', JSON.stringify(q.cuerpo));
    await foto(p, 'pub-07-espera'); plan = { plan: 'premium', hasta: EN(30), funciones: FUNCIONES };
    await aviso(p, 'compra-vuelta', { id: ID, no: false }); await llega(p, 'pago-listo');
    c.prueba('se enciende cuando lo confirma el servidor', /Ya tienes Premium/.test(await texto(p)) && /\$56\.000/.test(await texto(p)) && /140 Lurs/.test(await texto(p)), await texto(p));
    c.prueba('y lo dice en voz alta', (await dichos(p)).some(x => /^Ya tienes Premium, hasta el/.test(x))); await foto(p, 'pub-08-listo');
    await boton(p, 'Empezar').click(); await llega(p, 'inicio');
    cuota = { ok: true, premium: true, gratisDia: 10, restantesHoy: null, premiumLimites: [{ id: '3h', max: 50, usados: 12, quedan: 38, reinicio: Date.now() + 36e5 }] };
    await escribe(p, 'cuál es mi plan'); await llega(p, 'mi-plan');
    c.prueba('«mi plan»: días, cupo y que no se renueva solo', /30\s*días/.test(await texto(p)) && /Te queda 76 % hasta las/.test(await texto(p)) && !/\d+ de \d+/.test(await texto(p)) && /No se renueva solo/.test(await texto(p)) && !/Rutinas/.test(await texto(p)), await texto(p)); await foto(p, 'pub-09-mi-plan');
    await boton(p, 'Listo').click(); await llega(p, 'ajustes');
    c.prueba('en Ajustes están el plan, el micrófono y los datos', /Tu plan/.test(await texto(p)) && /Tu micrófono/.test(await texto(p)) && /Tus datos/.test(await texto(p)));
    await fila(p, 'Tus datos').click(); await llega(p, 'datos'); await foto(p, 'pub-10-datos'); await boton(p, 'Borrar todo').click(); await llega(p, 'borrar'); await foto(p, 'pub-11-borrar');
    c.prueba('borrar no hace nada sin el «sí»', !(await tel(p)).some(x => x[0] === 'borrarDatos')); await boton(p, 'No').click(); await llega(p, 'datos'); await boton(p, 'Borrar todo').click(); await llega(p, 'borrar');
    for (const dice of ['sí, pero espera', 'ok, olvídalo']) {
      await p.waitForTimeout(300); await terminaVoz(p); await p.waitForTimeout(300); await aviso(p, 'oido-final', { texto: dice }); await llega(p, 'datos');
      c.prueba('hablando, «' + dice + '» no borra', !(await tel(p)).some(x => x[0] === 'borrarDatos')); await boton(p, 'Borrar todo').click(); await llega(p, 'borrar');
    }
    await boton(p, 'Sí, borra todo').click(); await boton(p, 'Sí, borra todo').click({ timeout: 1500 }).catch(() => {}); c.prueba('con el «sí», una sola vez', (await tel(p)).filter(x => x[0] === 'borrarDatos').length === 1);
    await aviso(p, 'datos-borrados', { cuenta: false }); await llega(p, 'conversacion'); c.prueba('si la cuenta no se pudo borrar, lo dice', /Lo de tu cuenta no pude/.test(await texto(p)), await texto(p));
    await ctx.close();

    // Lo que puede salir mal al pagar
    plan = { plan: 'gratis', hasta: null, funciones: FUNCIONES }; cuota = { ok: true, premium: false, gratisDia: 10, restantesHoy: 7 };
    const otra = async (x, hace) => { compra = x; [ctx, p] = await abre(); await p.evaluate(() => { try { localStorage.setItem('nexa_micro', 'toque'); } catch (_) {} }); await p.reload(); await llega(p, 'inicio'); if (x.lector) await pon(p, { lector: true }); await alPago(); await boton(p, 'Pagar').click(); await hace(); await ctx.close(); };
    await otra({ medio: 'mercadopago', estados: ['pendiente'] }, async () => { await llega(p, 'pago-espera'); await aviso(p, 'compra-vuelta', { id: ID }); await llega(p, 'pago-revision'); c.prueba('en revisión: que no pague otra vez', /No pagues otra vez/.test(await texto(p))); await foto(p, 'pub-12-revision'); });
    await otra({ medio: 'mercadopago', estados: ['rechazada'], motivo: 'La tarjeta no tiene fondos suficientes.' }, async () => { await llega(p, 'pago-espera'); await aviso(p, 'compra-vuelta', { id: ID }); await llega(p, 'pago-no'); c.prueba('rechazado: dice por qué', /La tarjeta no tiene fondos suficientes\. No compraste nada/.test(await texto(p)), await texto(p)); await foto(p, 'pub-13-no');
      await boton(p, 'Otro medio').click(); await llega(p, 'pagar'); c.prueba('«Otro medio» deja elegido el otro', await chip('PayPal').getAttribute('aria-checked') === 'true'); });
    await otra({ medio: 'mercadopago', estados: ['abierta'] }, async () => { await llega(p, 'pago-espera'); await aviso(p, 'pendiente'); await llega(p, 'pago-fuera').catch(async () => { await llega(p, 'pago-fuera'); }); c.prueba('cerró la ventana: no se cobró nada', /Saliste sin pagar/.test(await texto(p)) && pedidos.some(x => x.ruta.endsWith('/cancelar'))); await foto(p, 'pub-14-fuera');
      compra.estados = ['aprobada']; plan = { plan: 'premium', hasta: EN(30), funciones: FUNCIONES }; await llega(p, 'pago-listo'); c.prueba('si el pago entra tarde, lo corrige solo', /Ya tienes Premium/.test(await texto(p))); plan = { plan: 'gratis', hasta: null, funciones: FUNCIONES }; });
    await otra({ medio: 'paypal', estados: ['abierta'], alCancelar: 'aprobada' }, async () => { await llega(p, 'pago-espera'); await aviso(p, 'compra-vuelta', { id: ID, no: true }); await llega(p, 'pago-listo'); c.prueba('salió, pero el pago sí había entrado: gana el pago', true); });
    await otra({ medio: 'mercadopago', estados: ['pendiente'], niega: [409, { success: false, code: 'PAGO_PENDIENTE', error: 'Tienes un pago en revisión.', compra: { ...COMPRA(), estado: 'pendiente' } }] }, async () => { await llega(p, 'pago-revision'); c.prueba('con un pago en revisión no abre otra ventana', !(await tel(p)).some(x => x[0] === 'abrirPago')); });

    // El precio cambió con la pantalla abierta: lo dice, muestra el de hoy y no paga nada hasta que la persona vuelve a tocar
    { const de = pedidos.length, abiertas = async () => (await tel(p)).filter(x => x[0] === 'abrirPago').length, van = () => pedidos.slice(de).filter(x => x.m === 'POST' && x.ruta === '/tienda/ventana');
      compra = { medio: 'mercadopago', estados: ['abierta'], hoy: 14.29 }; [ctx, p] = await abre(); await p.evaluate(() => { try { localStorage.setItem('nexa_micro', 'toque'); } catch (_) {} }); await p.reload(); await llega(p, 'inicio'); await alPago();
      compra.cambio = true; await boton(p, 'Pagar $56.000').click(); await boton(p, 'Pagar $60.000').waitFor({ timeout: 8000 });
      c.prueba('si el precio cambió, no cobra: muestra el de hoy', await abiertas() === 0 && van().length === 1 && van()[0].cuerpo.visto === 13.99, JSON.stringify(van().map(x => x.cuerpo)));
      c.prueba('y lo dice', (await dichos(p)).some(x => /El precio de este plan cambió y no se te cobró nada/.test(x)), JSON.stringify(await dichos(p))); await foto(p, 'pub-14-precio-cambio');
      await boton(p, 'Pagar $60.000').click(); await llega(p, 'pago-espera'); c.prueba('con el precio de hoy a la vista, sigue como siempre', await abiertas() === 1 && van().length === 2 && van()[1].cuerpo.visto === 14.29); await ctx.close(); }

    // La pregunta del servidor antes de cobrar: contesta solo la persona, y cada petición de pago se cuenta
    const pagos = desde => pedidos.slice(desde).filter(x => x.m === 'POST' && x.ruta === '/tienda/ventana'), ventanas = async () => (await tel(p)).filter(x => x[0] === 'abrirPago').length;
    const P1 = { success: false, code: 'OTRA_VEZ', error: 'Ya lo compraste hace 5 minutos. No se te cobró otra vez. Si quieres comprarlo de nuevo, recarga la página.', pregunta: { texto: 'Ya lo compraste hace 5 minutos. ¿Quieres comprarlo otra vez?', boton: 'Sí, comprarlo otra vez', si: 'a1'.repeat(16) } };
    const P2 = { success: false, code: 'OTRO_PLAN', error: 'No se te cobró nada ahora.', pregunta: { texto: 'Tu pago de Avanzado 30 días sigue en revisión. Si se aprueba, tendrás los dos planes. ¿Quieres comprar también Premium 30 días?', boton: 'Sí, comprar también Premium 30 días', si: 'b2'.repeat(16) } };
    const una = si => (si.includes(P1.pregunta.si) ? null : P1), dos = si => una(si) || (si.includes(P2.pregunta.si) ? null : P2), PASA = 1100;   // los botones no responden apenas sale la pregunta
    const llano = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const oido = async t => { await p.waitForTimeout(300); await terminaVoz(p); await p.waitForTimeout(300); await aviso(p, 'oido-final', { texto: t }); await p.waitForTimeout(300); };
    let desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: una }, async () => {
      await p.locator('.ob-pantalla button').last().click({ timeout: 700, force: true }).catch(() => {});
      await llega(p, 'pago-pregunta'); const t = await texto(p);
      c.prueba('la pregunta del servidor, con su texto y su botón', t.includes(P1.pregunta.texto) && t.includes(P1.pregunta.boton) && /No, no comprar/.test(t) && !/recarga la página/.test(t), t);
      const f = await p.evaluate(() => { const a = document.activeElement, b = [...document.querySelectorAll('.ob-pie button')]; return { tag: a.tagName, txt: a.textContent, iguales: b.length === 2 && b[0].className === b[1].className, marcado: b.some(x => x.matches('[aria-checked=true],[aria-pressed=true],[autofocus]') || x === a) }; });
      c.prueba('el lector de pantalla va al texto, y ningún botón viene marcado', f.tag === 'P' && f.txt === P1.pregunta.texto && f.iguales && !f.marcado, JSON.stringify(f));
      const orden = await p.evaluate(x => { const l = []; const w = document.createTreeWalker(document.querySelector('.ob-pantalla:not([inert])'), NodeFilter.SHOW_TEXT); while (w.nextNode()) if (!w.currentNode.parentElement.closest('[aria-hidden=true]')) l.push(w.currentNode.textContent); return x.map(t => l.indexOf(t)); }, [P1.pregunta.texto, 'Premium por 30 días', '$56.000', P1.pregunta.boton]);
      c.prueba('el lector pasa por el plan y el precio antes de llegar al botón de comprar', orden.every((n, i) => n >= 0 && (!i || n > orden[i - 1])), JSON.stringify(orden));
      c.prueba('y en voz alta dice el plan y el precio', (await dichos(p)).some(x => /Es Premium por 30 días, 56\.000 pesos\./.test(x)));
      c.prueba('la lee en voz alta', (await dichos(p)).some(x => x.startsWith(P1.pregunta.texto) && x.includes('di «sí» y enseguida «comprarlo otra vez»')));
      await foto(p, 'pub-15-pregunta');
      for (const d of ['sí', 'dale', 'Nexa, sí', 'cómpralo', 'sí, pero espera']) await oido(d);
      c.prueba('un «sí» suelto no compra', pagos(desde).length === 1 && await cual(p) === 'pago-pregunta', pagos(desde).length + ' ' + await cual(p));
      await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300); await p.setViewportSize({ width: 390, height: 844 });
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await aviso(p, 'pendiente'); await p.waitForTimeout(400);
      c.prueba('al girar o volver a la app sigue la pregunta y no se pide nada', pagos(desde).length === 1 && await cual(p) === 'pago-pregunta' && await ventanas() === 0);
      await p.evaluate(() => { const b = document.querySelector('.ob-pie button'); b.click(); b.click(); b.click(); });
      await llega(p, 'pago-espera'); await p.waitForTimeout(500); const l = pagos(desde);
      c.prueba('con el sí se repite la misma petición, una vez, aunque se toque varias', l.length === 2 && JSON.stringify(l[1].cuerpo) === JSON.stringify({ ...l[0].cuerpo, si: [P1.pregunta.si] }) && await ventanas() === 1, JSON.stringify(l.map(x => x.cuerpo)));
    });
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: una }, async () => {
      await llega(p, 'pago-pregunta'); await p.evaluate(() => document.querySelectorAll('.ob-pie button').forEach(b => b.click())); await p.waitForTimeout(200);
      c.prueba('un toque que venía de antes no contesta', await cual(p) === 'pago-pregunta' && pagos(desde).length === 1); await p.waitForTimeout(PASA);
      await boton(p, 'No, no comprar').click(); await llega(p, 'inicio');
      c.prueba('con el no, no se compra', pagos(desde).length === 1 && await ventanas() === 0 && (await dichos(p)).some(x => /No compré nada y no se te cobró/.test(x)));
    });
    // Su propia voz: nunca dice la frase entera, y ningún pedazo de lo que dijo, por donde lo corte el micrófono, compra
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: una }, async () => {
      await llega(p, 'pago-pregunta'); const suyo = (await dichos(p)).pop();
      c.prueba('en voz alta nunca dice entera la frase que compra', !(await dichos(p)).some(x => llano(x).includes(llano(P1.pregunta.boton))), suyo);
      for (const eco of ['comprarlo otra vez', 'sí y enseguida comprarlo otra vez', 'o di sí y enseguida comprarlo otra vez', suyo]) await oido(eco);
      c.prueba('el eco de lo que dijo no compra ni cuenta como una orden', pagos(desde).length === 1 && await cual(p) === 'pago-pregunta', pagos(desde).length + ' ' + await cual(p));
    });
    // Los mismos cortes, todos, contra la regla: del final de lo que dijo, y de cualquier pedazo con el largo de la frase
    { const l = llano(`${P1.pregunta.texto} Si no quieres, di «no». Para seguir, toca el botón, o di «sí» y enseguida «comprarlo otra vez».`).split(' '), f = llano(P1.pregunta.boton); let mal = 0;
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j <= l.length; j++) if (l.slice(i, j).join(' ') === f) mal++;
      c.prueba('ningún corte de su voz es la frase', mal === 0); }
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: una, lector: true }, async () => {
      await llega(p, 'pago-pregunta'); await oido('sí, comprarlo otra vez');
      c.prueba('con el lector de pantalla encendido, que lee el botón entero, por voz no se compra', pagos(desde).length === 1 && await cual(p) === 'pago-pregunta' && (await dichos(p)).some(x => /toca el botón: por voz no vale/.test(x)));
      await p.waitForTimeout(PASA); await boton(p, P1.pregunta.boton).click(); await llega(p, 'pago-espera'); c.prueba('y con el botón sí', pagos(desde).length === 2);
    });
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: dos }, async () => {
      await llega(p, 'pago-pregunta'); await oido('sí, comprarlo otra vez'); await hasta(p, t => document.body.innerText.includes(t), P2.pregunta.boton); await llega(p, 'pago-pregunta');
      c.prueba('la frase completa sí vale, y cada pregunta pide la suya', pagos(desde).length === 2 && await ventanas() === 0); await foto(p, 'pub-16-pregunta-otro-plan');
      await oido('sí, comprarlo otra vez'); c.prueba('la frase de la pregunta anterior no contesta esta', pagos(desde).length === 2); await p.waitForTimeout(PASA);
      await boton(p, P2.pregunta.boton).click(); await llega(p, 'pago-espera'); const l = pagos(desde);
      c.prueba('lleva los dos sí', l.length === 3 && JSON.stringify(l[2].cuerpo.si) === JSON.stringify([P1.pregunta.si, P2.pregunta.si]) && await ventanas() === 1, JSON.stringify(l.map(x => x.cuerpo)));
    });
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: () => P1 }, async () => {
      await llega(p, 'pago-pregunta'); await p.waitForTimeout(PASA); await boton(p, P1.pregunta.boton).click(); await p.waitForTimeout(900);
      c.prueba('si pregunta otra vez lo mismo, no insiste', pagos(desde).length === 2 && await ventanas() === 0, String(pagos(desde).length));
    });
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'], pregunta: una }, async () => {
      await llega(p, 'pago-pregunta'); await p.waitForTimeout(PASA); compra.sinRed = true; await boton(p, P1.pregunta.boton).click(); await p.waitForTimeout(900);
      c.prueba('sin internet no se da por comprado ni se repite solo', pagos(desde).length === 2 && await cual(p) === 'pago-pregunta' && await ventanas() === 0 && !(await boton(p, P1.pregunta.boton).isDisabled()), pagos(desde).length + ' ' + await cual(p));
    });
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'] }, async () => {
      await llega(p, 'pago-espera'); compra.sinRed = true; await aviso(p, 'compra-vuelta', { id: ID, no: true }); await p.waitForTimeout(1500);
      c.prueba('cerró la ventana sin internet: sigue «Confirmando», ni pagado ni fallido', await cual(p) === 'pago-espera' && pagos(desde).length === 1, await cual(p));
      compra.sinRed = false; await llega(p, 'pago-fuera').catch(() => llega(p, 'pago-fuera'));
      c.prueba('al volver el internet le pregunta sola al servidor y termina de confirmar', /Saliste sin pagar/.test(await texto(p)) && pagos(desde).length === 1, await cual(p));
    });
    // La cierra apenas abre: Android no alcanza a esconder la página, así que solo llega el aviso del teléfono, antes de que se vea «Confirmando»
    desde = pedidos.length;
    await otra({ medio: 'mercadopago', estados: ['abierta'] }, async () => {
      for (let i = 0; i < 250 && !await ventanas(); i++) await p.waitForTimeout(20);
      await aviso(p, 'pendiente'); await llega(p, 'pago-fuera').catch(() => llega(p, 'pago-fuera'));
      c.prueba('cerró la ventana apenas abrió: le pregunta al servidor y lo dice', /Saliste sin pagar/.test(await texto(p)) && pagos(desde).length === 1 && pedidos.slice(desde).some(x => x.ruta.endsWith('/cancelar')), await cual(p));
    });
    const DUDA = 'Estamos confirmando tu pago anterior y no te cobramos otra vez. Puedes cerrar esta página: si pasó, te llega solo. Si no pasó, podrás usar otro medio en 8 minutos.';
    for (const [code, estado, mas] of [['PAGO_POR_CONFIRMAR', 409, { compra: { ...COMPRA(), estado: 'abierta' } }], ['PAGO_POR_CONFIRMAR', 503, {}], ['PAGO_PENDIENTE', 409, {}]]) {
      desde = pedidos.length;
      await otra({ medio: 'mercadopago', estados: ['abierta'], niega: [estado, { success: false, code, error: DUDA, ...mas }] }, async () => {
        await llega(p, 'pago-duda'); const t = await texto(p); if (mas.compra) await foto(p, 'pub-17-por-confirmar'); await oido('sí'); await p.waitForTimeout(400);
        c.prueba(`${code} (${estado}${mas.compra ? ', con la compra abierta' : ''}): dice el texto y no ofrece ni intenta otro pago`, t.includes(DUDA) && !/Saliste sin pagar|Volver a pagar|Otro intento/.test(t) && pagos(desde).length === 1 && await ventanas() === 0 && await p.evaluate(x => document.activeElement.textContent === x, DUDA), t);
      });
    }
    compra = { medio: 'mercadopago', estados: ['abierta'] }; estadoChat = 402; cuota = { ok: true, premium: false, gratisDia: 10, restantesHoy: 0 };
    [ctx, p] = await abre(); await llega(p, 'micro'); await chip('Cuando diga').click(); await boton(p, 'Seguir').click(); await llega(p, 'inicio'); c.prueba('«cuando diga nexa» enciende el micrófono de siempre', JSON.stringify((await tel(p)).filter(x => x[0] === 'escucha').pop()) === '["escucha",true]');
    await escribe(p, 'cuéntame algo'); await llega(p, 'cupo'); c.prueba('sin uso: dice cuándo vuelve y qué sigue, sin números de mensajes', /uso de Nexa de hoy/.test(await texto(p)) && /Se renueva mañana/.test(await texto(p)) && !/\d\s*mensajes/.test(await texto(p)) && /Recordatorios y emergencia\s+Si estás en peligro, el número de tu país es el 123\./.test(await texto(p))); await foto(p, 'pub-15-cupo'); await boton(p, 'Hasta mañana').click(); await llega(p, 'inicio');
    // Con los cupos nuevos, el servidor dice cuál se acabó y cuándo vuelve
    cuota = { ...cuota, uso: { queda: 0, primero: { id: '3h', queda: 0, reinicio: Date.now() + 36e5 }, limites: [{ id: '3h', queda: 0, reinicio: Date.now() + 36e5 }, { id: 'semana', queda: 34, reinicio: Date.now() + 3 * 864e5 }] } };
    await escribe(p, 'cuéntame algo'); await llega(p, 'cupo'); c.prueba('con los cupos nuevos: cuándo se renueva y nada de «mañana»', /Se acabó tu uso de Nexa de estas 3 horas/.test(await texto(p)) && /Se renueva .*a las? \d/.test(await texto(p)) && /0 %\s*de tu uso/.test(await texto(p)) && !/mañana|mensajes hoy|\d\s*mensajes|\.\./i.test(await texto(p)), await texto(p)); await foto(p, 'pub-15b-cupo-nuevo'); await boton(p, 'Ahora no').click(); await llega(p, 'inicio');
    cuota = { ...cuota, uso: { queda: 0, primero: { id: 'semana', queda: 0, reinicio: Date.now() + 3 * 864e5 }, limites: [{ id: '3h', queda: 60, reinicio: Date.now() + 36e5 }, { id: 'semana', queda: 0, reinicio: Date.now() + 3 * 864e5 }] } };
    await escribe(p, 'cuéntame algo'); await llega(p, 'cupo'); c.prueba('si se acabó el de la semana, lo dice con su día', /Se acabó tu uso de Nexa de esta semana/.test(await texto(p)) && /Se renueva el (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo) a las? \d/.test(await texto(p)) && !/\d\s*mensajes/.test(await texto(p)), await texto(p)); await foto(p, 'pub-15c-cupo-semana'); await boton(p, 'Ahora no').click(); await llega(p, 'inicio');
    // Los planes con todo encendido, como el día de la salida: nada se tapa
    estadoChat = 200; plan = { plan: 'gratis', hasta: null, funciones: [...['rutinas_solas', 'contesto', 'resumen_dia', 'comparar', 'estilos', 'paginas', 'modelos_3d', 'documentos'].map(id => ({ id, plan: 'premium', nombre: id })), { id: 'uso_premium', plan: 'premium', nombre: 'Unos 110 mensajes cada 3 horas, con el modelo más potente' }, { id: 'uso_avanzado', plan: 'avanzado', nombre: 'Unos 330 mensajes cada 3 horas' },
      ...['rutinas_libres', 'encargos', 'dia_armado', 'contesto_fino', 'publicar_luego', 'alertas', 'informe', 'varios_equipos'].map(id => ({ id, plan: 'avanzado', nombre: id }))] }; CATALOGO.nexaPremium = { bolsa: true, veces: { gratis: { ventana: 1, semana: 1 }, premium: { ventana: 2, semana: 2 }, avanzado: { ventana: 6, semana: 3.4 } } };
    await escribe(p, 'qué planes hay'); await llega(p, 'planes'); c.prueba('los planes no dicen números de mensajes', /uso de Nexa cada 3 horas, con límite semanal/.test(await texto(p)) && !/\d\s*mensajes/i.test(await texto(p)), await texto(p)); await foto(p, 'pub-18-planes');
    await boton(p, 'Comparar planes').click(); await llega(p, 'premium'); c.prueba('Premium: las creaciones y más uso, sin números de mensajes', /Páginas, modelos 3D y documentos/.test(await texto(p)) && /El doble de uso de Nexa cada 3 horas, con límite semanal/.test(await texto(p)) && !/\d\s*mensajes/i.test(await texto(p)), await texto(p)); await foto(p, 'pub-19-premium');
    await boton(p, 'Ver Avanzado').click(); await llega(p, 'avanzado'); c.prueba('Avanzado: su uso, sin números de mensajes', /6 veces el uso de Gratis cada 3 horas, con límite semanal/.test(await texto(p)) && !/\d\s*mensajes/i.test(await texto(p)), await texto(p)); await foto(p, 'pub-20-avanzado'); delete CATALOGO.nexaPremium; await ctx.close();
    c.prueba('sin errores en la página', !errores.length, errores.join(' · '));
  }
  try {
    if (CAPTURAS) fs.mkdirSync(CAPTURAS, { recursive: true });
    if (process.env.SOLO === 'terminos') { await terminos(); return; }
    if (process.env.SOLO === 'publica') { await publica(); return; }      // para trabajar en esta parte; GitHub corre todo

    // ── 1 · Entrar ──────────────────────────────────────────────────────────
    c.seccion('Entrar');
    ctx = await contexto({ conTelefono: true }); p = await ctx.newPage();
    const errores = []; p.on('pageerror', e => errores.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errores.push(m.text()); });
    await p.goto(srv.url + '/');
    await llega(p, 'entrar');
    c.prueba('sin sesión se ve la pantalla de entrar', /Entra a Nexa/.test(await texto(p)));
    c.prueba('la letra del diseño (Outfit) va dentro de la app y carga', await p.evaluate(() => document.fonts.check("500 20px 'Outfit'")));
    await foto(p, '01-entrar');
    await p.click('button[type=submit]');
    c.prueba('no deja entrar con los campos vacíos', !pedidos.length);
    await p.fill('#ob-usuario', 'jhonatan'); await p.fill('#ob-clave', 'mala'); await p.click('button[type=submit]');
    await hasta(p, () => /incorrectos/.test(document.querySelector('.ob-error').textContent));
    c.prueba('contraseña incorrecta: muestra el mensaje del servidor', true);
    await p.fill('#ob-usuario', 'con2fa'); await p.fill('#ob-clave', 'buena'); await p.click('button[type=submit]');
    await llega(p, 'codigo');
    c.prueba('cuenta con 2FA: pide el código en su pantalla', /código de tu app de seguridad/.test(await texto(p)));
    await p.locator('.ob-codigo input').pressSequentially('482');
    await foto(p, '02-codigo');
    await p.locator('.ob-codigo input').pressSequentially('913');
    await llega(p, 'permisos');
    const login = pedidos.filter(x => x.ruta === '/auth/login').pop();
    c.prueba('el código 2FA viaja en el segundo intento', login.cuerpo.token2fa === '482913' && login.cuerpo.password === 'buena');
    c.prueba('la sesión queda guardada en el teléfono (cifrada allá), no en la página, y la contraseña en ningún lado', await p.evaluate(() => JSON.parse(window.NexaTelefono.sesionGuardada()).token === 'tok.de.prueba' && !localStorage.getItem('nexa_token') && !JSON.stringify(localStorage).includes('tok.de.prueba') && !JSON.stringify(localStorage).includes('buena')));
    c.prueba('el login no manda ninguna sesión anterior', login.auth === '');
    c.prueba('el pedido lleva la versión de la app (?nexa_v=13), para que el servidor rechace las viejas', login.version === '13', String(login.version));

    // ── 2 · Primeros pasos ──────────────────────────────────────────────────
    c.seccion('Primeros pasos');
    c.prueba('recién entrado y sin accesibilidad: los permisos, uno a la vez', /1 de 4|2 de 4/.test(await texto(p)) && /Encender accesibilidad/.test(await texto(p)), await texto(p));
    await foto(p, '03-permisos');
    await boton(p, 'Encender accesibilidad').click();
    c.prueba('el botón abre la accesibilidad de Android', (await tel(p)).some(l => l[0] === 'ajustesManos'));
    await pon(p, { manos: true }); await aviso(p, 'pendiente');
    await hasta(p, () => /Dar contactos y llamadas/.test(document.body.innerText));
    await boton(p, 'Dar contactos y llamadas').click();
    c.prueba('después pide contactos y llamadas', (await tel(p)).some(l => l[0] === 'pedirContactos'));
    await pon(p, { contactos: true }); await aviso(p, 'telefono-permiso', { cual: 'contactos', ok: true });
    await hasta(p, () => /Encender la burbuja/.test(document.body.innerText));
    await boton(p, 'Encender la burbuja').click();
    await pon(p, { flotante: true }); await aviso(p, 'pendiente');
    await hasta(p, () => /4 de 4/.test(document.body.innerText));
    await boton(p, 'Listo').click();
    await llega(p, 'inicio');

    // ── 3 · Inicio, escribir y conversar ────────────────────────────────────
    c.seccion('Inicio y conversación');
    c.prueba('el inicio es el dial con las siete acciones', await p.evaluate(() => /Gira el dial/.test(document.body.innerText) && /Escribir/.test(document.body.innerText)));
    await hasta(p, () => !!document.querySelector('.ob-punto'));
    c.prueba('la campana avisa que hay algo sin leer', true);
    await foto(p, '04-inicio');
    await p.locator('.ob-campo-t').click(); await llega(p, 'escribir');
    c.prueba('tocar el campo abre la escritura, con ejemplos', /Dejé de escuchar/.test(await texto(p)) && /Abre Lurveta/.test(await texto(p)));
    await p.fill('.ob-entrada', '¿Cómo publico?');
    await foto(p, '05-escribir');
    await p.locator('.ob-escribe button[type=submit]').click();
    await llega(p, 'conversacion');
    await hasta(p, () => /tres pasos/.test(document.body.innerText));
    const pc = pedidos.filter(x => x.ruta === '/nexus/chat').pop();
    c.prueba('una pregunta va a Nexa con la sesión', pc.cuerpo.mensaje === '¿Cómo publico?' && pc.auth === 'Bearer tok.de.prueba' && pc.cuerpo.contexto.pestana === 'app');
    c.prueba('la respuesta se ve como texto llano, con su lista', await p.evaluate(() => { const t = document.body.innerText; return /1\. Entra a Publicar/.test(t) && !/\*\*|##/.test(t); }), await texto(p));
    c.prueba('una respuesta larga deja la primera frase de titular y baja el resto a letra de lectura', await p.evaluate(() => { const r = document.querySelector('.ob-pantalla:not([inert]) .nx-resto'); return !!r && /^1\. Entra a Publicar/.test(r.textContent) && /Publicar en Lurveta toma tres pasos\.$/.test(r.previousSibling.nodeValue); }));
    c.prueba('recién instalada, la respuesta a lo escrito también se lee en voz alta', (await dichos(p)).some(t => /tres pasos|Publicar/.test(t)), JSON.stringify(await dichos(p)).slice(0, 200));
    c.prueba('lo que Nexa propone sale como filas', await p.locator('.ob-fila').count() === 2);
    await foto(p, '06-conversacion');
    await p.locator('.ob-fila', { hasText: 'Buscar sprites' }).click();
    await llega(p, 'resultados');
    c.prueba('«Buscar» usa el buscador del catálogo, no otro mensaje de Nexa', pedidos.some(x => x.ruta.startsWith('/search/query?q=sprites')) && pedidos.filter(x => x.ruta === '/nexus/chat').length === 1);
    chat = 'catalogo';
    await escribe(p, 'Recomiéndame juegos sin conexión');
    await llega(p, 'resultados');
    await hasta(p, () => document.querySelectorAll('.ob-tarj').length === 3);
    c.prueba('los resultados salen como tarjetas', true);
    c.prueba('las portadas se piden recortadas al tamaño de la tarjeta', (await p.locator('.ob-tarj img').first().getAttribute('src')).includes('/upload/c_fill,g_auto,w_444,h_560,q_auto,f_auto/'));
    await foto(p, '07-resultados');
    await p.locator('.ob-tarj').first().click();
    c.prueba('una tarjeta abre su publicación en Lurveta', (await voz(p)).some(v => v[0] === 'abrir' && v[1] === 'https://lurveta.com/?id=' + 'a'.repeat(24)));

    c.seccion('Lo que llega del servidor es solo texto');
    chat = 'malicia';
    await escribe(p, 'prueba');
    await hasta(p, () => /fin/.test(document.body.innerText) && !/Pensando/.test(document.body.innerText));
    await p.waitForTimeout(300);
    c.prueba('ninguna etiqueta ni enlace de la respuesta se ejecuta', await p.evaluate(() => window.__xss === undefined));
    c.prueba('las etiquetas se ven como texto', await p.evaluate(() => { const n = document.querySelector('.ob-pantalla:not([inert])'); return n.textContent.includes('<img src=x') && n.textContent.includes('<b onclick') && !n.querySelector('script, a, b, i') && [...n.querySelectorAll('img')].every(i => i.src.startsWith('data:image/svg')); }));
    c.prueba('sin errores de JavaScript ni de la política de contenido', !errores.length, errores.join(' | '));

    // ── 4 · Hablar ──────────────────────────────────────────────────────────
    c.seccion('Hablar');
    chat = 'voz';
    await p.locator('.ob-pantalla:not([inert]) .ob-mic').click(); await llega(p, 'escuchando');
    c.prueba('el micrófono abre «Te escucho» y pide oír', (await voz(p)).some(v => v[0] === 'escuchar') && /Cuando te calles|Te oigo bien/.test(await texto(p)), await texto(p));
    await aviso(p, 'oido-parcial', { texto: 'escríbele a Camila Rojas por WhatsApp' });
    await aviso(p, 'oido-nivel', { nivel: .8 });
    c.prueba('lo que se va oyendo se ve separado en piezas', await p.locator('.ob-oido .ob-pieza').count() >= 2, await texto(p));
    await foto(p, '08-escuchando');
    await aviso(p, 'oido-parcial', { texto: 'dile a mi hermano que mañana llego un poco más tarde porque primero tengo que pasar por el repuesto del reloj' });
    await llega(p, 'largo');
    c.prueba('si va largo pasa al dictado largo', /Va largo, no hay prisa/.test(await texto(p)) && /palabras/.test(await texto(p)));
    await foto(p, '09-largo');
    await aviso(p, 'oido-final', { texto: 'dile a mi hermano que mañana llego un poco más tarde porque primero tengo que pasar por el repuesto del reloj' });
    await p.waitForTimeout(200);
    c.prueba('en el dictado largo una pausa no envía: sigue escuchando', (await cual(p)) === 'largo' && (await voz(p)).filter(v => v[0] === 'escuchar').length === 2);
    await boton(p, 'Cancelar').click();
    await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1 && document.querySelector('.ob-pantalla').dataset.pantalla !== 'largo');
    c.prueba('cancelar no envía nada', !(await tel(p)).some(l => l[0] === 'pedir' || l[0] === 'ordenar'));
    // una pregunta dicha: se contesta en voz alta y Nexa se queda oyendo
    await p.locator('.ob-pantalla:not([inert]) .ob-mic').click(); await llega(p, 'escuchando');
    await aviso(p, 'oido-final', { texto: '¿cómo van mis publicaciones?' });
    await llega(p, 'conversacion');
    await hasta(p, () => /dos publicaciones aprobadas/.test(document.body.innerText));
    await hasta(p, () => window.__voz.some(v => v[0] === 'hablar' && /dos publicaciones aprobadas/.test(v[1])));
    const dicho = (await dichos(p)).pop();
    c.prueba('lo que se pregunta por voz se contesta en voz alta, sin formato', /Hoy tienes dos publicaciones aprobadas\./.test(dicho) && !/\*|- /.test(dicho), dicho);
    c.prueba('mientras habla, la franja dice «Te hablo»', /Te hablo/.test(await texto(p)));
    const oyendo = (await voz(p)).filter(v => v[0] === 'escuchar').length;
    await terminaVoz(p);
    await hasta(p, n => window.__voz.filter(v => v[0] === 'escuchar').length === n + 1, oyendo);
    c.prueba('al terminar de hablar se queda escuchando sola', /Te escucho/.test(await texto(p)));
    await foto(p, '10-conversacion-oyendo');
    await aviso(p, 'oido-final', { texto: 'gracias' });
    await hasta(p, () => !!document.querySelector('.ob-pantalla:not([inert]) .ob-campo'));
    c.prueba('«gracias» cierra la escucha sin gastar otro mensaje', pedidos.filter(x => x.ruta === '/nexus/chat').length === 4, String(pedidos.filter(x => x.ruta === '/nexus/chat').length));

    // ── 5 · Antes de enviar ─────────────────────────────────────────────────
    c.seccion('Antes de enviar');
    await p.locator('.ob-pantalla:not([inert]) .ob-mic').click(); await llega(p, 'escuchando');
    await aviso(p, 'oido-final', { texto: 'escríbele a Camila por WhatsApp que ya voy para allá' });
    await llega(p, 'cual');
    c.prueba('dos personas con ese nombre: pregunta a cuál', /¿A cuál Camila\?/.test(await texto(p)) && /Camila Rojas/.test(await texto(p)) && /Camila Díaz/.test(await texto(p)));
    await foto(p, '11-cual');
    await terminaVoz(p);
    await hasta(p, () => /Te escucho/.test(document.body.innerText));
    await aviso(p, 'oido-final', { texto: 'la primera' });
    await llega(p, 'enviar');
    c.prueba('«la primera» elige a esa persona y muestra a quién, por dónde y qué dice', await p.evaluate(() => { const t = document.body.innerText; return /Le escribo a/.test(t) && /Camila Rojas/.test(t) && /WhatsApp/.test(t) && /Ya voy para allá/.test(t); }), await texto(p));
    await hasta(p, () => window.__voz.some(v => v[0] === 'hablar' && /Le escribo a Camila Rojas/.test(v[1])));
    c.prueba('primero lo lee en voz alta', /Te lo leo/.test(await texto(p)));
    await foto(p, '12-enviar-lee');
    await terminaVoz(p); await hasta(p, () => window.__voz.some(v => v[0] === 'hablar' && /por WhatsApp/.test(v[1])));
    await terminaVoz(p); await hasta(p, () => window.__voz.some(v => v[0] === 'hablar' && /Ya voy para allá/.test(v[1])));
    c.prueba('mientras lee no cuenta ni envía', !/Sale en/.test(await texto(p)) && !(await tel(p)).some(l => l[0] === 'ordenar'));
    await terminaVoz(p);
    await hasta(p, () => /Sale en 3 segundos/.test(document.body.innerText));
    c.prueba('la cuenta de 3 segundos empieza cuando termina de leer', true);
    await p.waitForTimeout(1250);
    if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, '13-enviar-cuenta.png') });
    await aviso(p, 'oido-parcial', { texto: 'espera' });
    await hasta(p, () => /Espero tu sí/.test(document.body.innerText));
    await p.waitForTimeout(3400);
    c.prueba('«espera» la detiene y ya no sale sola', !(await tel(p)).some(l => l[0] === 'ordenar'));
    c.prueba('lo confirma en voz alta', /^Espero\./.test((await dichos(p)).pop()), (await dichos(p)).pop());
    const oia = (await voz(p)).filter(v => v[0] === 'escuchar').length;
    await terminaVoz(p);
    await hasta(p, n => window.__voz.filter(v => v[0] === 'escuchar').length === n + 1 && /Te escucho/.test(document.body.innerText), oia);
    c.prueba('y sigue oyendo, para «envíalo» o un cambio, sin tocar nada', true);
    await foto(p, '14-enviar-espera');
    // cambiar una pieza: vuelve a leer y a contar
    await p.locator('.ob-pantalla:not([inert]) .ob-pieza').nth(1).click();
    await hasta(p, () => /WhatsApp Business/.test(document.body.innerText) && /Te lo leo/.test(document.body.innerText));
    c.prueba('tocar «por dónde» cambia a WhatsApp Business y vuelve a leer', true);
    await p.waitForTimeout(500);
    await terminaVoz(p); await p.waitForTimeout(120); await terminaVoz(p); await p.waitForTimeout(120); await terminaVoz(p);
    await hasta(p, () => /Sale en 3 segundos/.test(document.body.innerText));
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'ordenar'));
    const orden = JSON.parse((await tel(p)).filter(l => l[0] === 'ordenar').pop()[1]);
    c.prueba('al terminar la cuenta sale sola, con lo que se vio', orden.length === 1 && orden[0].tipo === 'whatsapp' && orden[0].contacto === 'Camila Rojas' && orden[0].app === 'whatsapp business' && orden[0].texto === 'Ya voy para allá', JSON.stringify(orden));
    await llega(p, 'orden');
    c.prueba('y muestra los pasos del envío', /Usando tu teléfono/.test(await texto(p)) && /Abrir WhatsApp Business|Abro WhatsApp Business/.test(await texto(p)));
    await aviso(p, 'manos-paso', { texto: 'Abrí WhatsApp Business' });
    await foto(p, '15-orden');
    await fin(p, { pasos: [{ accion: 'whatsapp', ok: true, texto: 'Le envié el mensaje a Camila Rojas' }] });
    await hasta(p, () => /Hecho/.test(document.querySelector('.ob-cab h1').textContent));
    c.prueba('al terminar queda en «Hecho» y lo dice', (await dichos(p)).pop() === 'Le envié el mensaje a Camila Rojas.');
    await foto(p, '16-hecho');
    await boton(p, 'Listo').click();
    await llega(p, 'conversacion');
    // si la voz falla, no sale nada solo
    await escribe(p, 'dile a Tomás que ya salí');
    await llega(p, 'enviar');
    await p.evaluate(() => { window.NexaNativo.vozDisponible = () => false; });
    await p.locator('.ob-pantalla:not([inert]) .ob-pieza').nth(1).click();
    await p.waitForTimeout(4200);
    c.prueba('sin voz no hay cuenta: espera a la persona', !(await tel(p)).some(l => l[0] === 'ordenar' && /Tomás/.test(l[1])) && /Espero tu sí/.test(await texto(p)), await texto(p));
    await p.evaluate(() => { window.NexaNativo.vozDisponible = () => true; });
    await boton(p, 'Enviar ya').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'ordenar' && /Tomás Rey/.test(l[1])));
    c.prueba('«Enviar ya» lo manda', true);
    await llega(p, 'orden');
    await fin(p, { ok: false, pasos: [{ accion: 'whatsapp', ok: false, texto: 'No encontré WhatsApp en este teléfono' }] });
    await llega(p, 'no-pude');
    c.prueba('si falla dice en qué paró y ofrece reintentar', /No encontré WhatsApp/.test(await texto(p)) && /Reintentar/.test(await texto(p)));
    await foto(p, '17-no-pude');
    await boton(p, 'Dejarlo así').click();
    await llega(p, 'conversacion');
    // alguien que no está en los contactos
    await escribe(p, 'dile a Laura que ya voy');
    await llega(p, 'no-pude');
    c.prueba('si la persona no está en los contactos, no escribe ni envía', /Laura no está en tus contactos/.test(await texto(p)) && /No escribí ni envié nada/.test(await texto(p)));
    await boton(p, 'Dejarlo así').click();
    await llega(p, 'conversacion');

    // ── 6 · Órdenes al teléfono ─────────────────────────────────────────────
    c.seccion('Órdenes al teléfono');
    await escribe(p, 'abre Spotify');
    await llega(p, 'orden');
    c.prueba('una orden directa va al teléfono y muestra sus pasos', (await tel(p)).some(l => l[0] === 'pedir' && l[1] === 'abre Spotify') && /Abro Spotify|Abrir Spotify/.test(await texto(p)));
    await fin(p, { pasos: [{ accion: 'abrir_app', ok: true, texto: 'Abrí Spotify' }] });
    await hasta(p, () => /Hecho/.test(document.querySelector('.ob-cab h1').textContent));
    await boton(p, 'Listo').click(); await llega(p, 'conversacion');
    await escribe(p, '¿cuánta batería tengo?');
    await llega(p, 'conversacion');
    await fin(p, { pasos: [{ accion: 'info', ok: true, texto: 'Tienes 80 por ciento de batería' }] });
    await hasta(p, () => /80 por ciento/.test(document.body.innerText));
    c.prueba('lo que solo se contesta va a la conversación, sin pantalla de pasos', (await cual(p)) === 'conversacion');
    await escribe(p, 'reserva una mesa para dos');
    await llega(p, 'orden');
    c.prueba('lo que no es una orden directa se le encarga al teléfono, que piensa los pasos', /Pienso los pasos|Pensando/.test(await texto(p)));
    await fin(p, { ok: false, codigo: 'SIN_CEREBRO', pasos: [] });
    await llega(p, 'conversacion');
    await escribe(p, 'reserva una mesa para dos'); await llega(p, 'orden');
    await fin(p, { ok: false, codigo: 'IA_SIN_CUPO', mensaje: 'Hay mucha gente hablando conmigo ahora mismo. Prueba otra vez en un minuto.', pasos: [] });
    await llega(p, 'conversacion');
    c.prueba('sin IA: el aviso termina con el número de emergencias, una vez', (await texto(p)).split('Si estás en peligro, ').length === 2);
    await escribe(p, 'apaga el celular');
    await fin(p, { codigo: 'CONFIRMAR', espera: true, pregunta: { tipo: 'apagar', falta: 'confirmar' }, pasos: [{ accion: 'apagar', ok: true, texto: '¿Apago el teléfono? Dime sí o no' }] });
    await llega(p, 'apagar');
    c.prueba('apagar el teléfono espera siempre un sí, en su pantalla', /¿Apago el teléfono\?/.test(await texto(p)));
    await foto(p, '18-apagar');
    await boton(p, 'No hacer nada').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'no'));
    c.prueba('el botón contesta la pregunta del teléfono', true);
    await fin(p, { pasos: [{ accion: 'decir', ok: true, texto: 'Listo, no lo apago' }] });
    await llega(p, 'conversacion');
    await escribe(p, 'llama a Juan');
    await llega(p, 'orden');
    await fin(p, { ok: false, espera: true, pregunta: { tipo: 'llamar', falta: 'contacto' }, pasos: [{ accion: 'llamar', ok: false, texto: 'Tengo varios contactos que coinciden con «Juan»: Juan Pérez, Juan Díaz. ¿A cuál? Dime el nombre completo', dato: { nombre: 'Juan', contactos: ['Juan Pérez', 'Juan Díaz'] } }] });
    await llega(p, 'cual');
    await fila(p, 'Juan Díaz').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'Juan Díaz'));
    c.prueba('«¿a cuál?» de una llamada: tocar a la persona contesta con su nombre', true);
    await fin(p, { pasos: [{ accion: 'llamar', ok: true, texto: 'Llamando a Juan Díaz' }] });
    c.prueba('sin errores de JavaScript', !errores.length, errores.join(' | '));

    // ── 7 · Recordatorios ───────────────────────────────────────────────────
    c.seccion('Recordatorios y citas');
    await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click().catch(async () => { await boton(p, 'Listo').click(); await llega(p, 'conversacion'); await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); });
    await llega(p, 'ajustes');
    await p.locator('.ob-va', { hasText: 'Recordatorios y citas' }).click();
    await llega(p, 'rec-lista');
    c.prueba('la lista de recordatorios sale por días', /Hoy/.test(await texto(p)) && /Llamar al taller/.test(await texto(p)) && /Odontología/.test(await texto(p)));
    await foto(p, '19-rec-lista');
    await p.locator('.ob-pantalla:not([inert]) .ob-campo-t').click().catch(() => {});
    if ((await cual(p)) !== 'escribir') { await p.goBack().catch(() => {}); await llega(p, 'inicio'); await p.locator('.ob-campo-t').click(); }
    await llega(p, 'escribir');
    await p.fill('.ob-entrada', 'recuérdame entregar una tarea mañana a las 3'); await p.locator('.ob-escribe button[type=submit]').click();
    await fin(p, { pasos: [{ accion: 'recordatorio', ok: true, texto: 'Listo. Mañana a las 3 de la tarde te recuerdo entregar una tarea', dato: { id: 'r2' } }] });
    await llega(p, 'rec-guardado');
    c.prueba('un recordatorio guardado se ve con su aro de reloj', /3:00/.test(await texto(p)) && /Entregar una tarea/.test(await texto(p)) && /Así está bien/.test(await texto(p)), await texto(p));
    await foto(p, '20-rec-guardado');
    await boton(p, 'Borrarlo').click();
    await llega(p, 'rec-borrado');
    c.prueba('borrar es inmediato y se puede deshacer', (await tel(p)).some(l => l[0] === 'recordatorioBorrar' && l[1] === 'r2') && /Deshacer/.test(await texto(p)));
    await foto(p, '21-rec-borrado');
    await boton(p, 'Deshacer').click();
    await llega(p, 'rec-lista');
    c.prueba('deshacer lo devuelve', (await tel(p)).some(l => l[0] === 'recordatorioDeshacer') && /Entregar una tarea/.test(await texto(p)));
    await p.goBack(); await llega(p, 'inicio');
    await escribe(p, 'recuérdame comprar el repuesto mañana a las 10');
    await fin(p, { codigo: 'PREGUNTA', espera: true, pregunta: { tipo: 'recordatorio', falta: 'ampm' }, pasos: [{ accion: 'recordatorio', ok: true, texto: '¿A las 10 de la mañana o de la noche? Dime cuál.', dato: { texto: 'comprar el repuesto', dia: 'manana', hora: 10, minuto: 0 } }] });
    await llega(p, 'rec-falta');
    c.prueba('si falta saber si es de mañana o de noche, lo pregunta con dos opciones', /De la mañana/.test(await texto(p)) && /De la noche/.test(await texto(p)) && /Comprar el repuesto/.test(await texto(p)), await texto(p));
    await foto(p, '22-rec-falta');
    await boton(p, 'De la noche').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'de la noche'));
    c.prueba('tocar una opción la contesta', true);
    await fin(p, { pasos: [{ accion: 'recordatorio', ok: true, texto: 'Listo.', dato: { id: 'r1' } }] });
    await llega(p, 'rec-guardado');
    await boton(p, 'Así está bien').click();
    await llega(p, 'conversacion');
    // 0.7, lámina 10: lo que se repite
    await escribe(p, 'recuérdame pagar la luz cada mes');
    await fin(p, { codigo: 'PREGUNTA', espera: true, pregunta: { tipo: 'recordatorio', falta: 'repite' }, pasos: [{ accion: 'recordatorio', ok: true, texto: '¿Qué día del mes?', dato: { texto: 'pagar la luz', dia: '', hora: -1, minuto: 0, cada: 'mes', piezas: [['p', 'Cada mes'], ['f', '¿qué día?']] } }] });
    await llega(p, 'rec-falta');
    c.prueba('si falta el día del mes, pregunta solo eso y ofrece los de siempre', /¿Qué día del mes\?/.test(await texto(p)) && /El 15 y el 30/.test(await texto(p)) && /Pagar la luz/.test(await texto(p)), await texto(p));
    await foto(p, '22b-rec-que-dia');
    await boton(p, 'El último día').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'el último día'));
    await p.evaluate(() => { window.__tel.recordatorios.push({ id: 'r9', texto: 'Pagar Railway', dia: 'El 24 de enero', hora: 9, minuto: 0, cita: false, antes: 0, repite: 'cada mes, el 24', pago: true, piezas: [['p', 'Cada mes'], ['t', 'el'], ['p', '24']] }); });
    await fin(p, { pasos: [{ accion: 'recordatorio', ok: true, texto: 'Listo. Cada mes, el 24, a las 9 de la mañana te recuerdo: pagar Railway.', dato: { id: 'r9', sinHora: true } }] });
    await llega(p, 'rec-guardado');
    c.prueba('lo que se repite dice cada cuánto y la hora que puso', /Cada mes/.test(await texto(p)) && /9 a\. m\./.test(await texto(p)) && /puse las 9/.test(await texto(p)) && !/Te escucho/.test(await texto(p)), await texto(p));
    await foto(p, '22c-rec-cada-mes');
    await boton(p, 'Así está bien').click();
    await llega(p, 'conversacion');
    await escribe(p, 'recordatorio: qué pagos tengo');
    const PAGOS = { pagos: true, rango: 'mes', titulo: 'Pagos de diciembre', dicho: 'Este mes te queda un pago.', queda: [{ id: 'r8', dia: '30', texto: 'Arriendo', sub: 'Cada mes, a las 9 a. m.' }], sinDecir: [{ id: 'r9', dia: '24', texto: 'Railway', sub: 'Era ayer' }], pagados: [], otros: [] };
    await p.evaluate(x => { window.__tel.pagos = x; }, PAGOS);
    await fin(p, { pasos: [{ accion: 'agenda', ok: true, texto: PAGOS.dicho, dato: PAGOS }] });
    await llega(p, 'rec-pagos');
    c.prueba('«¿qué pagos tengo?» muestra los que quedan y los que no contó', /Te queda/.test(await texto(p)) && /Arriendo/.test(await texto(p)) && /No me has dicho si ya/.test(await texto(p)) && /Los valores no los sé/.test(await texto(p)), await texto(p));
    await foto(p, '22d-rec-pagos');
    await p.locator('.ob-pantalla:not([inert]) .ob-pago-ya').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'recordatorioPagado' && l[1] === 'r9'));
    await hasta(p, () => /Pagados/.test(document.querySelector('.ob-pantalla:not([inert])').innerText));
    c.prueba('«Ya lo pagué» lo pasa a pagados, sin pagar nada', /Vuelve el 24 de enero/.test(await texto(p)) && !(await tel(p)).some(l => /comprar|pagar$/i.test(l[0])), await texto(p));
    await p.goBack(); await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    if ((await cual(p)) !== 'conversacion') await escribe(p, 'recuérdame algo').catch(() => {});

    // ── 7b · Lo que hace sola (lámina 12) ───────────────────────────────────
    c.seccion('Lo que hago sola');
    const SOLA = { id: '', titulo: 'Al conectar los audífonos', hace: 'Pongo tu música y leo los mensajes', activa: true, cab: 'Cuando', cuando: 'Conectes los audífonos', hago: ['Pongo tu música', 'Leo los mensajes'], nota: 'Di «mejor sin los mensajes» o toca una pieza para cambiarla.', dicho: 'Al conectar los audífonos voy a poner tu música y leerte los mensajes.', borra: 'borra la de los audífonos', valor: 'Al conectar los audífonos, pon mi música y léeme los mensajes' };
    await escribe(p, 'recordatorio: cuando conecte los audífonos pon mi música y léeme los mensajes');
    await fin(p, { codigo: 'PREGUNTA', espera: true, pregunta: { tipo: 'rutina', falta: 'guardar' }, pasos: [{ accion: 'auto_crear', ok: true, texto: SOLA.dicho + ' ¿La guardo?', dato: { nueva: SOLA } }] });
    await llega(p, 'sola-nueva');
    c.prueba('una nueva muestra cuándo y qué hace, y pregunta si la guarda', /¿La guardo\?/.test(await texto(p)) && /Conectes los audífonos/.test(await texto(p)) && /Leo los mensajes/.test(await texto(p)), await texto(p));
    await foto(p, '22e-sola-nueva');
    await boton(p, 'Cambiar algo').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'cambiar algo'));
    await fin(p, { codigo: 'PREGUNTA', espera: true, pregunta: { tipo: 'rutina', falta: 'guardar' }, pasos: [{ accion: 'auto_crear', ok: true, texto: '¿Qué le cambio?', dato: { nueva: SOLA } }] });
    await llega(p, 'sola-nueva');
    await boton(p, 'Guárdala').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'guárdala'));
    await p.evaluate(x => { window.__tel.solas = [Object.assign({}, x, { id: 's1' }), Object.assign({}, x, { id: 's2', titulo: 'Al dormir', hace: 'Silencio y brillo bajo', activa: false })]; }, SOLA);
    await fin(p, { pasos: [{ accion: 'auto_crear', ok: true, texto: 'Listo, la guardé.', dato: { solas: [] } }] });
    await llega(p, 'solas');
    c.prueba('al guardarla queda en la lista, con su interruptor', (await p.locator('.ob-pantalla:not([inert]) .ob-sola-i').evaluateAll(l => l.map(b => b.getAttribute('aria-checked')).join())) === 'true,false', await texto(p));
    await foto(p, '22f-solas');
    await p.locator('.ob-pantalla:not([inert]) .ob-sola-i').nth(1).click();
    c.prueba('el interruptor la prende sin abrirla', (await tel(p)).some(l => l[0] === 'solaPoner' && l[1] === 's2' && l[2] === true) && (await cual(p)) === 'solas');
    await p.locator('.ob-pantalla:not([inert]) .ob-sola-b').first().click();
    await llega(p, 'sola-una');
    c.prueba('tocar una dice qué hace y cómo borrarla hablando', /Prendida/.test(await texto(p)) && /borra la de los audífonos/.test(await texto(p)), await texto(p));
    await boton(p, 'Borrarla').click();
    await llega(p, 'solas');
    c.prueba('borrarla la quita de la lista', (await tel(p)).some(l => l[0] === 'solaBorrar' && l[1] === 's1') && (await p.locator('.ob-pantalla:not([inert]) .ob-sola').count()) === 1, await texto(p));
    await escribe(p, 'recuérdame algo').catch(() => {}); await p.goBack(); await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    if ((await cual(p)) !== 'conversacion') await escribe(p, 'recuérdame algo').catch(() => {});

    // ── 7c · Tus encargos (lámina 14) ───────────────────────────────────────
    c.seccion('Tus encargos');
    const NUEVO = { cab: 'Te traigo', trae: 'Tres portátiles', sean: ['De menos de $2.500.000'], como: 'Que sean', tope: 'Trabajo hasta 30 minutos y te aviso. Llevas 6 de 30 encargos este mes.' };
    const VIVO = { id: 'e1', titulo: 'Tres portátiles', estado: 'trabajando', va: 2, tope: 30, usado: 11, topeTxt: 'Tope de este encargo: 30 minutos. Van 11.', resumen: 'Voy en el paso 2 de 3', pasos: [{ texto: 'Buscar los modelos', estado: 'ok' }, { texto: 'Mirar precios en seis tiendas', detalle: 'Voy por la cuarta', estado: 'va' }, { texto: 'Hacerte la tabla', estado: 'falta' }] };
    await escribe(p, 'recordatorio: búscame tres portátiles y me avisas');
    await fin(p, { codigo: 'PREGUNTA', espera: true, pregunta: { tipo: 'encargo', falta: 'empezar' }, pasos: [{ accion: 'encargo', ok: true, texto: 'Te busco tres portátiles. ¿Lo empiezo?', dato: { encargo: NUEVO } }] });
    await llega(p, 'encargo-nuevo');
    c.prueba('un encargo se repite en piezas y dice el tope y cuántos lleva', /¿Lo empiezo\?/.test(await texto(p)) && /De menos de \$2\.500\.000/.test(await texto(p)) && /Llevas 6 de 30/.test(await texto(p)), await texto(p));
    await foto(p, '22g-encargo-nuevo');
    await boton(p, 'Sí, empieza').click();
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && l[1] === 'sí, empieza'));
    await p.evaluate(x => { window.__tel.encargos = [x]; }, VIVO);
    await fin(p, { pasos: [{ accion: 'encargo', ok: true, texto: 'Listo, ya lo empecé. Puedes apagar el celular.', dato: { encargos: [] } }] });
    await llega(p, 'encargo-voy');
    c.prueba('el que va muestra el paso, el tope y cómo pararlo', /2 de 3/.test(await texto(p)) && /Voy por la cuarta/.test(await texto(p)) && /Van 11/.test(await texto(p)) && /Cancelarlo/.test(await texto(p)), await texto(p));
    await foto(p, '22h-encargo-voy');
    await boton(p, 'Pausar').click();
    c.prueba('«Pausar» pausa ese', (await tel(p)).some(l => l[0] === 'encargoTocar' && l[1] === 'e1' && l[2] === 'pausar'));
    await p.evaluate(x => { window.__tel.encargos = [Object.assign({}, x, { estado: 'pausa', motivo: 'Lo pausaste tú.' })]; }, VIVO);
    await aviso(p, 'encargo-tocado', { ok: true, texto: 'Listo, dejé en pausa el de tres portátiles.' });
    await hasta(p, () => /está en pausa/.test(document.querySelector('.ob-pantalla:not([inert])').innerText));
    c.prueba('en pausa dice por qué y ofrece seguir', /Lo pausaste tú/.test(await texto(p)) && /Seguir/.test(await texto(p)), await texto(p));
    await p.evaluate(x => { window.__tel.encargos = [Object.assign({}, x, { estado: 'listo', fin: 'Terminé a las 4:12 p. m., con tu celular apagado.', texto: 'El C es el más barato.', cols: [0, 1, 3], filas: [['Portátil', 'Memoria', 'Tienda', 'Precio'], ['Modelo A', '16 GB', 'La grande', '$2.390.000'], ['Modelo B', '16 GB', 'Otra', '$2.480.000']] }), Object.assign({}, x, { id: 'e2', titulo: 'Cursos de inglés', estado: 'fila', resumen: 'En fila, sigue después', pasos: [], va: 0 })]; }, VIVO);
    await aviso(p, 'encargos', { red: true });
    await llega(p, 'encargos');
    c.prueba('al terminar sale la tabla con el precio de última y los demás debajo', /Tu tabla está lista/.test(await texto(p)) && /Precio/.test(await texto(p)) && !/La grande/.test(await texto(p)) && /Cursos de inglés/.test(await texto(p)), await texto(p));
    await foto(p, '22i-encargos');
    await boton(p, 'Abrir').click();
    await llega(p, 'encargo-todo');
    c.prueba('«Abrir» muestra todas las columnas', /La grande/.test(await texto(p)) && /El C es el más barato/.test(await texto(p)), await texto(p));
    await foto(p, '22j-encargo-todo');
    await boton(p, 'Borrarlo').click();
    c.prueba('un toque no borra lo que trajo', !(await tel(p)).some(l => l[0] === 'encargoTocar' && l[2] === 'borrar'));
    await boton(p, 'Borrarlo').click();
    c.prueba('el segundo toque sí', (await tel(p)).some(l => l[0] === 'encargoTocar' && l[1] === 'e1' && l[2] === 'borrar'));
    await p.evaluate(() => { window.__tel.encargos = null; });
    await escribe(p, 'recuérdame algo').catch(() => {}); await p.goBack(); await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    if ((await cual(p)) !== 'conversacion') await escribe(p, 'recuérdame algo').catch(() => {});

    // ── 7d · Páginas, modelos y documentos (láminas 18 a 20) ────────────────
    c.seccion('Páginas, modelos 3D y documentos');
    const manosAntes = await p.evaluate(() => { const v = window.__tel.estado.manos; window.__tel.estado.manos = false; return v; });
    await escribe(p, 'hazme una página del ciclo del agua');
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'crear'));
    c.prueba('sin la accesibilidad encendida también crea, y no manda a los permisos', /"clase":"pagina"/.test((await tel(p)).find(l => l[0] === 'crear')[1]) && (await cual(p)) === 'conversacion' && !/necesito la accesibilidad/.test(await texto(p)), await texto(p));
    await aviso(p, 'creacion', { ok: true, texto: 'Ya la estoy haciendo. Puedes apagar el celular.' });
    await hasta(p, () => /Puedes apagar el celular/.test(document.querySelector('.ob-pantalla:not([inert])').innerText));
    c.prueba('lo que Nexa responde sale en la conversación', /Ya la estoy haciendo/.test(await texto(p)), await texto(p));
    await foto(p, '22k-crear-sin-permisos');
    await p.evaluate(v => { window.__tel.estado.manos = v; window.__tel.creaciones = 2; }, manosAntes);
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    c.prueba('sin Lurveta OS (la pública), Ajustes no ofrece ni el inicio ni la realidad aumentada', !/Lurveta OS|Realidad aumentada/.test(await texto(p)));
    await p.goBack(); await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    await p.evaluate(() => { Object.assign(window.NexaTelefono, { inicioOs: () => 'apagado', abrirInicioOs: () => true, manoOs: () => true, abrirManoOs: () => { window.__tel.llamadas.push(['mano']); return true; } }); });
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    const van = await p.evaluate(() => [...document.querySelectorAll('.ob-pantalla:not([inert]) .ob-va')].map(b => b.textContent.trim()));
    c.prueba('en la de prueba, «Realidad aumentada» está junto a «Lurveta OS como inicio»', van.indexOf('Realidad aumentada') > 0 && van[van.indexOf('Realidad aumentada') - 1] === 'Lurveta OS como inicio', JSON.stringify(van));
    await boton(p, 'Realidad aumentada').click(); const abrio = await tel(p);
    c.prueba('y abre la cámara con la mano', abrio.some(l => l && l[0] === 'mano'), JSON.stringify(abrio.slice(-6)));
    await boton(p, 'Realidad aumentada').scrollIntoViewIfNeeded(); await foto(p, '22m-ajustes-mano');
    await p.evaluate(() => ['inicioOs', 'abrirInicioOs', 'manoOs', 'abrirManoOs'].forEach(k => { delete window.NexaTelefono[k]; }));
    await boton(p, 'Mis creaciones').click();
    c.prueba('en Ajustes se llega a lo guardado', (await tel(p)).some(l => l[0] === 'creaciones'));
    await p.goBack(); await hasta(p, () => document.querySelectorAll('.ob-pantalla').length === 1);
    if ((await cual(p)) !== 'conversacion') await escribe(p, 'recuérdame algo').catch(() => {});

    // ── 8 · Emergencia ──────────────────────────────────────────────────────
    c.seccion('Contactos de emergencia');
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    await foto(p, '23-ajustes');
    await p.locator('.ob-va', { hasText: 'Contactos de emergencia' }).click();
    await llega(p, 'ay-contactos');
    c.prueba('los contactos salen en el orden en que se llama', await p.evaluate(() => /^1\s*Marta Gil.*\|2\s*Andrés Peña.*\|3\s*Lucía Mora/.test([...document.querySelectorAll('.ob-ay-quien')].map(b => b.innerText.replace(/\s+/g, ' ')).join('|'))), await texto(p));
    await foto(p, '24-ay-contactos');
    await p.locator('.ob-ay-quien').nth(1).click();
    c.prueba('un toque no quita a nadie', !(await tel(p)).some(l => l[0] === 'emergenciaQuitar') && /Toca otra vez para quitar a Andrés Peña/.test(await p.locator('.tostada').innerText()));
    await p.locator('.ob-ay-m').nth(1).click();
    c.prueba('la flecha sube a esa persona un puesto', (await tel(p)).some(l => l[0] === 'emergenciaMover' && l[1] === 'Andrés Peña' && l[2] === 0));
    await boton(p, 'Agregar a alguien').click();
    c.prueba('«Agregar» abre la agenda del teléfono', (await tel(p)).some(l => l[0] === 'emergenciaAgregar'));
    await aviso(p, 'emergencia-elegido', { nombre: 'Rosa Castro', fin: '77 01', puesto: 3 });
    await llega(p, 'ay-agregar');
    c.prueba('antes de guardar pregunta si queda así', /¿Queda así\?/.test(await texto(p)) && /Rosa Castro/.test(await texto(p)) && /cuarto/.test(await texto(p)), await texto(p));
    await foto(p, '25-ay-agregar');
    await p.locator('.ob-pantalla:not([inert]) .ob-pieza', { hasText: 'cuarto' }).click();
    await hasta(p, () => /primero/.test(document.querySelector('.ob-pantalla:not([inert])').innerText));
    await boton(p, 'Guardar').click();
    c.prueba('guarda en el puesto que se eligió', (await tel(p)).some(l => l[0] === 'emergenciaGuardar' && l[1] === 0));
    await aviso(p, 'emergencia', { dicho: 'Listo. Rosa Castro es tu contacto de emergencia principal.' });
    await llega(p, 'ay-contactos');
    await boton(p, 'Probar sin llamar').click();
    await llega(p, 'ay-prueba');
    c.prueba('la prueba dice qué falta y no llama ni escribe', /No llamé ni escribí a nadie/.test(await texto(p)) && /Falta el permiso de ubicación/.test(await texto(p)) && /de 5/.test(await texto(p)));
    await foto(p, '26-ay-prueba');
    await p.goBack(); await llega(p, 'inicio');

    // ── 9 · Avisos, decisiones y ajustes ────────────────────────────────────
    c.seccion('Avisos, decisiones y ajustes');
    agente = { ok: true, encendido: true, actua: true, pendientes: [{ id: 'e'.repeat(24), titulo: 'Kit de sprites', autor: 'pixelera', decision: 'revisar', confianza: .62, ejecutada: false, razones: ['La descripción no dice qué incluye la descarga.'] }] };
    await p.reload(); await llega(p, 'inicio');
    await pon(p, { manos: true, contactos: true, flotante: true });   // al recargar, el teléfono simulado vuelve a nacer sin permisos
    await hasta(p, () => !!document.querySelector('.ob-punto'));
    await p.locator('.ob-pantalla:not([inert]) [aria-label^="Avisos"]').click();
    await llega(p, 'avisos');
    await hasta(p, () => /@marea descargó tu contenido/.test(document.body.innerText));
    c.prueba('los avisos de Lurveta con las frases de la web, sin HTML', await p.evaluate(() => { const t = document.body.innerText; return /@pixelera comentó tu publicación/.test(t) && !/<img/.test(t) && window.__xss === undefined; }));
    c.prueba('lo que espera una respuesta va arriba', /Espero tu respuesta/.test(await texto(p)) && /dejar en revisión «Kit de sprites»/.test(await texto(p)));
    await foto(p, '27-avisos');
    await hasta(p, () => true); await p.waitForTimeout(300);
    c.prueba('verlos los marca como leídos', pedidos.some(x => x.m === 'PUT' && /marcar-leidas/.test(x.ruta)));
    await boton(p, 'Verla').click();
    await llega(p, 'decisiones');
    c.prueba('la decisión del agente con su motivo y qué tan segura está', /62 %/.test(await texto(p)) && /La descripción no dice/.test(await texto(p)) && /@pixelera/.test(await texto(p)));
    await foto(p, '28-decisiones');
    await boton(p, 'De acuerdo').click();
    await hasta(p, () => true);
    await llega(p, 'avisos');
    c.prueba('«De acuerdo» se anota en el servidor', pedidos.some(x => x.m === 'POST' && x.ruta === '/nexus/agente/decisiones/' + 'e'.repeat(24) + '/revisar' && x.cuerpo.acuerdo === true));
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    await p.locator('.ob-ajuste', { hasText: 'Leer en voz alta' }).click();
    c.prueba('apagar «leer en voz alta» se guarda en el teléfono', await p.evaluate(() => localStorage.getItem('nexa_leer') === '0'));
    await p.locator('.ob-ajuste', { hasText: 'Leer en voz alta' }).click();
    c.prueba('y volver a encenderlo, también', await p.evaluate(() => localStorage.getItem('nexa_leer') === '1'));
    await p.locator('.ob-ajuste', { hasText: 'Despertar con «Nexa»' }).click();
    await p.locator('.ob-ajuste', { hasText: 'Leer mis mensajes' }).click();
    await p.locator('.ob-ajuste', { hasText: 'Ver con la cámara' }).click();
    await p.locator('.ob-ajuste', { hasText: 'Saber dónde estoy' }).click();
    const t9 = await tel(p);
    c.prueba('cada ajuste pide su permiso al teléfono', t9.some(l => l[0] === 'escucha' && l[1] === true) && t9.some(l => l[0] === 'ajustesMensajes') && t9.some(l => l[0] === 'pedirCamara') && t9.some(l => l[0] === 'pedirUbicacion'));
    // 0.6, pantalla 1-5: el último problema del oído en su recuadro, y cómo preguntar por él
    await p.evaluate(() => { const t = window.__tel; t.estado.oidoCorto = 'Te oigo por el reconocedor de la burbuja. El del teléfono no tiene español.'; t.estado.oidoFalla = 'Hoy 12:21 · no tiene el español (código 12)';
      t.aprendido = [{ clave: 'mamita', nombre: 'Mamita', que: 'app', valor: 'whatsapp business', cuando: Date.now() }, { clave: 'mamita', nombre: 'Mamita', que: 'trato', valor: 'tu', cuando: Date.now() }, { clave: 'nati', nombre: 'Nati', que: 'app', valor: 'whatsapp', cuando: Date.UTC(2026, 11, 22, 17) }]; });
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Volver"]').click(); await hasta(p, () => true);
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    c.prueba('ajustes (1-5): «Voz» con despertar, tonos y leer, y el último problema del oído', await p.evaluate(() => { const x = document.querySelector('.ob-pantalla:not([inert])').innerText; return /Voz/.test(x) && /Te oigo por el reconocedor de la burbuja/.test(x) && /Último problema del oído/.test(x) && /código 12/.test(x) && /Pregúntame «¿me oyes\?»/.test(x); }));
    await foto(p, '23b-ajustes-voz');
    // 0.6.10: «Lectura» va de primera, cambia al instante y la usa toda la app
    const lee = () => p.evaluate(() => { const x = document.querySelector('.ob-pantalla:not([inert])'), e = document.querySelector('.ob-escena'), r = x.querySelector('.ob-lee-a[aria-checked=true]'); return { titulo: x.querySelector('h2').innerText, clara: e.classList.contains('ob-clara'), tam: r && r.getAttribute('aria-label'), aro: !!r.querySelector('.ob-aro'), dicho: x.querySelector('.ob-lee-cab').innerText, fondo: getComputedStyle(e).backgroundColor, gris: getComputedStyle(x.querySelector('.ob-lee-m .ob-c-gris')).fontSize }; });
    let l0 = await lee();
    c.prueba('«Lectura» va de primera, apagada y con letra normal', l0.titulo === 'Lectura' && !l0.clara && l0.tam === 'Normal' && l0.aro, JSON.stringify(l0));
    await p.locator('.ob-ajuste', { hasText: 'Lectura clara' }).click(); l0 = await lee();
    c.prueba('al encender «Lectura clara» cambia al instante y sube a letra Grande', l0.clara && l0.tam === 'Grande' && /Grande/.test(l0.dicho) && l0.fondo === 'rgb(0, 0, 0)' && l0.gris === '18px' && (await tel(p)).some(l => l[0] === 'lecturaClara' && l[1] === true), JSON.stringify(l0));
    await foto(p, '23c-lectura-clara');
    await p.locator('.ob-lee-a[aria-label="Muy grande"]').click(); l0 = await lee();
    c.prueba('se elige otro tamaño con un toque, y el aro lo señala', l0.tam === 'Muy grande' && l0.aro && /Muy grande/.test(l0.dicho) && (await tel(p)).some(l => l[0] === 'tamanoLetra' && l[1] === 3), JSON.stringify(l0));
    await p.evaluate(() => { window.__tel.lectura = { si: false, tam: 0 }; }).catch(() => {});
    await aviso(p, 'lectura'); l0 = await lee();
    c.prueba('si se cambia hablando, la pantalla abierta se pone al día sola', !l0.clara && l0.tam === 'Normal', JSON.stringify(l0));
    await p.locator('.ob-va', { hasText: 'Tu app con cada persona' }).click(); await llega(p, 'apps');
    c.prueba('«Tu app con cada persona» (2-5): cada uno con su app', /Mamita[\s\S]*Siempre por WhatsApp Business/.test(await texto(p)) && /Nati[\s\S]*Siempre por WhatsApp/.test(await texto(p)));
    await foto(p, '23c-apps');
    await p.locator('.ob-pantalla:not([inert]) [aria-label^="Cambiar la app de Nati"]').click(); await llega(p, 'apps');
    c.prueba('«Cambiar» pasa a la otra app y lo guarda en el teléfono', (await tel(p)).some(l => l[0] === 'cambiarApp' && l[1] === 'nati') && /Nati[\s\S]*Siempre por WhatsApp Business/.test(await texto(p)));
    await boton(p, 'Listo').click(); await llega(p, 'ajustes');
    await p.locator('.ob-va', { hasText: 'Lo que aprendí de ti' }).click(); await llega(p, 'aprendi');
    c.prueba('«Lo que aprendí de ti» (3-4): cada cosa con de dónde lo sabe', /A Mamita le hablas de tú/.test(await texto(p)) && /Me lo dijiste hoy/.test(await texto(p)));
    await foto(p, '23d-aprendi');
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Olvida esta: A Mamita le hablas de tú"]').click(); await llega(p, 'aprendi');
    c.prueba('«Olvida esta» lo borra del teléfono y de la lista', (await tel(p)).some(l => l[0] === 'olvidar' && l[1] === 'trato' && l[2] === 'mamita') && !/le hablas de tú/.test(await texto(p)));
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Volver"]').click(); await llega(p, 'ajustes');
    await p.locator('.ob-ajuste', { hasText: 'Inicio en lista' }).click();
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Volver"]').click();
    await llega(p, 'lista');
    c.prueba('«inicio en lista» cambia el dial por botones grandes', /Hablar/.test(await texto(p)) && /Leer la pantalla/.test(await texto(p)));
    await foto(p, '29-lista');
    await boton(p, 'Llamar').click();
    await llega(p, 'escuchando');
    await aviso(p, 'oido-final', { texto: 'a mamá' });
    await hasta(p, () => window.__tel.llamadas.some(l => l[0] === 'pedir' && /^llama a .*mamá$/.test(l[1])));
    c.prueba('elegir «Llamar» y decir el nombre arma la orden', true);
    await fin(p, { pasos: [{ accion: 'llamar', ok: true, texto: 'Llamando a Mamita' }] });
    await p.waitForTimeout(300);
    await p.goBack().catch(() => {});
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click().catch(() => {}); await llega(p, 'ajustes');
    await p.locator('.ob-va', { hasText: 'Empezar conversación nueva' }).click();
    c.prueba('empezar de cero pide un segundo toque', !pedidos.some(x => x.m === 'DELETE'));
    await p.locator('.ob-va', { hasText: 'Empezar conversación nueva' }).click();
    await hasta(p, () => true); await llega(p, 'lista');
    c.prueba('al segundo toque borra lo que Nexa recuerda', pedidos.some(x => x.m === 'DELETE' && x.ruta === '/nexus/historial'));
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    await p.locator('.ob-va', { hasText: 'Cerrar sesión' }).click();
    await llega(p, 'entrar');
    c.prueba('cerrar sesión la borra aquí y en la parte nativa', (await tel(p)).some(l => l[0] === 'cerrarSesion') && await p.evaluate(() => !localStorage.getItem('nexa_token') && !JSON.parse(window.NexaTelefono.sesionGuardada()).token));
    c.prueba('sin errores de JavaScript ni de la política de contenido', !errores.length, errores.join(' | '));
    await ctx.close();

    // ── 10 · Sin internet, límite y sesión vencida ──────────────────────────
    c.seccion('Cuando algo falla');
    agente = null; chat = 'formato';
    ctx = await contexto({ token: 'tok.de.prueba' }); p = await ctx.newPage();
    const errores3 = []; p.on('pageerror', e => errores3.push(e.message));
    await p.goto(srv.url + '/'); await llega(p, 'inicio');
    estadoChat = 0;
    await escribe(p, 'hola');
    await llega(p, 'sin-red');
    c.prueba('sin internet lo dice y cuenta qué sigue haciendo', /Sin internet sigo haciendo esto/.test(await texto(p)));
    c.prueba('y termina con el número de emergencias', /Si estás en peligro, (?:el número de tu país es el 123|busca el número de emergencias de tu país)\./.test(await texto(p)));
    await foto(p, '30-sin-red');
    await p.goBack(); await llega(p, 'inicio');
    estadoChat = 402;
    await escribe(p, 'hola');
    await llega(p, 'limite');
    c.prueba('al llegar al límite ofrece las opciones de Lurveta', /uso de Nexa de hoy/.test(await texto(p)) && !/\d\s*mensajes/.test(await texto(p)) && /Si estás en peligro, /.test(await texto(p)));
    await foto(p, '31-limite');
    await boton(p, 'Ver opciones en Lurveta').click();
    c.prueba('las opciones se abren en el navegador', (await voz(p)).some(v => v[0] === 'abrir' && v[1] === 'https://lurveta.com/'));
    await boton(p, 'Ahora no').click(); await llega(p, 'inicio');
    estadoChat = 401;
    await escribe(p, 'hola');
    await llega(p, 'entrar');
    c.prueba('si la sesión venció vuelve a entrar y lo explica', /Tu sesión terminó/.test(await texto(p)) && (await texto(p)).split('Si estás en peligro, ').length === 2);
    c.prueba('sin errores de JavaScript', !errores3.length, errores3.join(' | '));
    await ctx.close();

    // ── 11 · Historial guardado · navegador sin voz ni teléfono ─────────────
    c.seccion('Historial guardado · navegador sin voz ni teléfono');
    estadoChat = 200;
    historial = [{ rol: 'user', texto: '¿Qué es Lurveta?' }, { rol: 'assistant', texto: 'Lurveta es una plataforma para **creadores** independientes.', items: [] }];
    ctx = await contexto({ conVoz: false, token: 'tok.de.prueba' }); p = await ctx.newPage();
    await p.goto(srv.url + '/'); await llega(p, 'inicio');
    await p.waitForTimeout(400);
    await escribe(p, 'abre WhatsApp');
    await llega(p, 'conversacion');
    c.prueba('fuera de la app instalada todo es conversación con Nexa', pedidos.filter(x => x.ruta === '/nexus/chat').pop().cuerpo.mensaje === 'abre WhatsApp');
    await p.locator('.ob-pantalla:not([inert]) .ob-mic').click();
    c.prueba('sin la voz del teléfono el micrófono lo explica y no se queda escuchando', /reconocimiento de voz/.test(await p.locator('.tostada').innerText()) && (await cual(p)) === 'conversacion');
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    c.prueba('y los ajustes no ofrecen lo que es del teléfono', !/Burbuja|Contactos de emergencia|Despertar/.test(await texto(p)) && /Inicio en lista/.test(await texto(p)));
    await ctx.close();

    // ── 12 · Teléfonos pequeños ─────────────────────────────────────────────
    c.seccion('En un teléfono pequeño (360 × 640)');
    ctx = await contexto({ conTelefono: true, token: 'tok.de.prueba', ancho: 360, alto: 640 }); p = await ctx.newPage();
    await p.goto(srv.url + '/'); await llega(p, 'inicio');
    const fuera = () => { const W = innerWidth, pa = document.querySelector('.ob-pantalla'); const mal = []; if (pa.scrollWidth > pa.clientWidth + 1) mal.push('se desplaza hacia los lados'); for (const t of pa.querySelectorAll('.ob-t, .ob-boton span')) { const r = t.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > W + 1)) mal.push('texto fuera: ' + t.textContent.slice(0, 30)); } return mal; };
    c.prueba('el inicio cabe', !(await p.evaluate(fuera)).length, (await p.evaluate(fuera)).join(' · '));
    await pon(p, { manos: true, contactos: true });
    await p.locator('.ob-pantalla:not([inert]) [aria-label="Ajustes"]').click(); await llega(p, 'ajustes');
    c.prueba('los ajustes caben y se pueden recorrer', !(await p.evaluate(fuera)).length && await p.evaluate(() => { const pa = document.querySelector('.ob-pantalla'); return pa.scrollHeight > pa.clientHeight; }), (await p.evaluate(fuera)).join(' · '));
    await foto(p, '32-ajustes-pequeno');
    await ctx.close();
    await terminos();
    await publica();
  } catch (e) {
    // Dónde quedó: la pantalla y lo último que se le pidió al teléfono
    let donde = '';
    try { donde = '\n      pantalla: ' + await p.evaluate(() => [...document.querySelectorAll('.ob-pantalla')].map(x => '«' + x.dataset.pantalla + '» ' + x.textContent.slice(0, 200)).join(' + ') + ' · teléfono: ' + JSON.stringify((window.__tel ? window.__tel.llamadas : []).slice(-6)) + ' · voz: ' + JSON.stringify((window.__voz || []).slice(-4))); } catch (_) { /* la página ya no está */ }
    c.prueba('la prueba terminó sin excepciones', false, e.stack || e.message);
    if (donde) console.log(donde);
  } finally {
    await b.close(); srv.cerrar();
  }
  process.exit(c.fin() ? 1 : 0);
})();
