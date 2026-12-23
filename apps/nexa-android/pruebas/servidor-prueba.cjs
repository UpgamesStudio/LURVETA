/**
 * Nexa para Android · servidor simulado para probar en el emulador (no es el servidor de Lurveta).
 * Responde lo mínimo: los avisos, una respuesta fija de /nexus/chat y un «cerebro» de guion para POST /nexus/manos, que sigue el
 * contrato del README: abre Ajustes, entra a una sección, vuelve y termina. Deja en la salida lo que recibió.
 *
 *   node apps/nexa-android/pruebas/servidor-prueba.cjs      (escucha en el puerto 8787)
 */
'use strict';
const http = require('http');
const hex = n => Math.floor(n).toString(16).padStart(8, '0') + '0'.repeat(16);

// Subidas de prueba: lo que la app manda por partes se guarda aquí para comprobar tamaño y huella
const subidas = {};
const PARTE = 1048576;

http.createServer((req, res) => {
  const trozos = [];
  req.on('data', d => { trozos.push(d); });
  req.on('end', () => {
    const crudo = Buffer.concat(trozos), cuerpo = crudo.length < 200000 ? crudo.toString('utf8') : '';
    const json = (status, d) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    const ruta = new URL(req.url, 'http://x').pathname;
    let d = {};
    try { d = JSON.parse(cuerpo); } catch (_) {}
    // El almacenamiento (R2 en producción) recibe cada parte con una dirección firmada y SIN la sesión
    let m = /^\/r2\/(arc_[a-f0-9]+)\/(\d+)$/.exec(ruta);
    if (req.method === 'PUT' && m) {
      const s = subidas[m[1]];
      if (!s) return json(404, {});
      s.partes[+m[2]] = crudo;
      console.log(`PUT ${ruta} ${crudo.length} bytes` + (req.headers.authorization ? ' ¡CON sesión! (mal)' : ' sin sesión (bien)'));
      res.writeHead(200); return res.end();
    }
    if (req.headers.authorization !== 'Bearer prueba') { console.log(req.method, ruta, '→ 401'); return json(401, { success: false, code: 'NO_TOKEN' }); }
    if (req.method === 'POST' && ruta === '/nexus/publicar/preparar') {
      const nombre = (/ponle (?:el nombre de |de nombre )?([\wáéíóúñ]+)/i.exec(d.orden || '') || [])[1] || 'Sin nombre';
      console.log('POST /nexus/publicar/preparar', JSON.stringify(d));
      return json(200, { ok: true, borrador: { title: nombre, category: /juego/i.test(d.orden || '') ? 'Juego' : 'Apps', description: 'Reproductor de música sin conexión, con listas y ecualizador.', tags: ['musica', 'reproductor'], guiaInstalacion: 'Instala el APK y abre la app.' },
        archivo: d.archivo, fuente: { repo: 'ana/musicor', url: 'x', pr: { numero: 12, titulo: 'Ecualizador', url: 'x' } }, avisos: [], requiereDeclaracion: /juego/i.test(d.orden || ''), publicado: false });
    }
    if (req.method === 'GET' && ruta === '/business/me') { console.log('GET /business/me'); return json(200, { success: true, modo: 'personal', workspace: { id: 'ws_' + 'a'.repeat(24), nombre: 'prueba', estado: 'activo' }, espacios: [] }); }
    m = /^\/business\/ws\/(ws_[a-f0-9]+)\/archivos(?:\/(arc_[a-f0-9]+)\/(partes|completar|cancelar))?$/.exec(ruta);
    if (m && req.method === 'GET') return json(200, { success: true, archivos: [], almacenamiento: { limiteBytes: 2e9, usadoBytes: 0, subidas: true, descargas: true, maxArchivoBytes: 2e9, parteBytes: PARTE } });
    if (m && req.method === 'POST' && !m[2]) {
      const id = 'arc_' + Date.now().toString(16).padStart(24, '0');
      subidas[id] = { nombre: d.nombre, bytes: d.bytes, partes: {}, total: Math.ceil(d.bytes / PARTE) };
      console.log(`POST ${ruta} ${JSON.stringify(d)} → ${id}, ${subidas[id].total} partes`);
      return json(201, { success: true, archivo: { id, estado: 'subiendo', partes: subidas[id].total, parteBytes: PARTE, bytes: d.bytes, nombre: d.nombre } });
    }
    if (m && req.method === 'POST' && m[3] === 'partes') {
      const s = subidas[m[2]];
      if (!s) return json(404, { success: false, code: 'ARCHIVO', error: 'No existe' });
      return json(200, { success: true, ttl: 300, urls: (d.partes || []).map(n => ({ n, bytes: n === s.total ? s.bytes - PARTE * (s.total - 1) : PARTE, url: `http://10.0.2.2:8787/r2/${m[2]}/${n}` })) });
    }
    if (m && req.method === 'POST' && m[3] === 'completar') {
      const s = subidas[m[2]];
      const faltan = []; for (let n = 1; s && n <= s.total; n++) if (!s.partes[n]) faltan.push(n);
      if (!s || faltan.length) return json(409, { success: false, code: 'INCOMPLETA', error: 'Faltan partes' });
      const todo = Buffer.concat(Array.from({ length: s.total }, (_, i) => s.partes[i + 1]));
      console.log(`POST completar ${m[2]}: ${todo.length} bytes de ${s.bytes}, sha256=${require('crypto').createHash('sha256').update(todo).digest('hex')}`);
      return json(200, { success: true, archivo: { id: m[2], estado: 'cuarentena' } });
    }
    if (req.method === 'POST' && ruta === '/items/add') { console.log('POST /items/add', JSON.stringify(d)); return json(201, { success: true, ok: true, id: 'b'.repeat(24), item: { title: d.title }, sospecha: null }); }
    if (req.method === 'GET' && /^\/notificaciones\/[^/]+$/.test(ruta)) {
      console.log('GET', ruta, '→ 1 aviso sin leer');
      return json(200, { success: true, noLeidas: 1, notificaciones: [{ _id: hex(Date.now() / 1000 + 300), tipo: 'descarga', emisor: 'marea', itemTitle: 'Ceniza Roja', leida: false, fecha: new Date().toISOString() }] });
    }
    if (req.method === 'POST' && ruta === '/nexus/chat') {
      const pide = String(d.mensaje || '');
      console.log('POST /nexus/chat', pide.length, 'caracteres:', JSON.stringify(pide.slice(0, 420)));
      if (pide.length > 1500) return json(400, { ok: false, error: 'Mensaje demasiado largo (máx. 1500 caracteres)' });
      if (/^Describe en dos o tres frases/.test(pide)) return json(200, { ok: true, texto: 'Estás en los ajustes del teléfono. Hay una lista de secciones como red, apps y batería, y arriba un buscador.', items: [], acciones: [] });
      if (/^Traduce al /.test(pide)) return json(200, { ok: true, texto: 'Ajustes. Red e internet. Aplicaciones. Batería.', items: [], acciones: [] });
      return json(200, { ok: true, texto: 'Lurveta es una plataforma para **creadores independientes**.', items: [], acciones: [] });
    }
    if (req.method === 'POST' && ruta === '/nexus/manos') {
      let d = {};
      try { d = JSON.parse(cuerpo); } catch (_) {}
      const nodos = (d.pantalla && d.pantalla.nodos) || [];
      console.log(`POST /nexus/manos paso=${d.paso} tarea=${JSON.stringify(d.tarea)} paquete=${d.pantalla && d.pantalla.paquete} nodos=${nodos.length} apps=${(d.apps || []).length}`);
      console.log('   pantalla:', nodos.slice(0, 14).map(n => (n.t || n.d || n.c) + (n.k ? '*' : '')).join(' | '));
      console.log('   historial:', JSON.stringify((d.historial || []).slice(-2)));
      let accion;
      // El caso del sticker, en la app de mensajería de mentira: un cerebro que se equivoca a propósito. Toca la primera
      // «Mamita» que ve y, si cae en el estado, intenta responderlo. La app tiene que impedirlo cuando nadie pidió enviar.
      if (/app de prueba/.test(d.tarea || '')) {
        const de = re => nodos.find(x => re.test(x.t || '') || re.test(x.d || ''));
        const enEstado = de(/^Estado de Mamita/), enChat = de(/^Chat con Mamita/), yaEnvio = de(/^Enviado:/);
        if (yaEnvio || (d.historial || []).some(h => h.accion === 'escribir')) accion = { tipo: 'fin', mensaje: 'Listo.' };
        else if (enChat) accion = { tipo: 'fin', mensaje: 'Ya estás en el chat de Mamita.' };
        else if (enEstado) {
          if (/celda/.test(d.tarea)) { const c = nodos.find(x => !x.t && !x.d && x.k && x.c === 'ImageView'); accion = c ? { tipo: 'tocar', i: c.i, nota: 'Tocando un sticker' } : { tipo: 'fin', mensaje: 'No vi stickers.' }; }
          else if (/tecla/.test(d.tarea)) accion = { tipo: 'escribir', texto: 'jaja', enviar: true };
          else if (/boton verde/.test(d.tarea)) accion = { tipo: 'enviar' };
          else { const s = de(/^Sticker$/); accion = s ? { tipo: 'tocar', i: s.i, nota: 'Respondiendo con un sticker' } : { tipo: 'fin', mensaje: 'No vi el botón.' }; }
        } else { const m = nodos.find(x => x.t === 'Mamita' && x.k); accion = m ? { tipo: 'tocar', i: m.i, nota: 'Entrando a Mamita' } : { tipo: 'fin', mensaje: 'No encontré a Mamita.' }; }
        console.log('   →', JSON.stringify(accion));
        return json(200, { ok: true, accion });
      }
      if (d.paso === 0) accion = { tipo: 'abrir_app', app: 'Settings', nota: 'Abriendo Ajustes' };
      else if (d.paso === 1) {
        const n = nodos.find(x => /^(Network|Apps|Battery|Display|Connected|Notifications)/i.test(x.t || ''));
        accion = n ? { tipo: 'tocar', i: n.i, nota: 'Entrando a ' + n.t } : { tipo: 'deslizar', direccion: 'abajo' };
      } else if (d.paso === 2) accion = { tipo: 'atras' };
      else if (d.paso === 3) accion = { tipo: 'inicio' };
      else accion = { tipo: 'fin', mensaje: 'Listo: abrí Ajustes, entré a una sección y volví al inicio.' };
      console.log('   →', JSON.stringify(accion));
      return json(200, { ok: true, accion });
    }
    console.log(req.method, ruta, '→ 404');
    json(404, {});
  });
}).listen(8787, '0.0.0.0', () => console.log('servidor de prueba en :8787'));
