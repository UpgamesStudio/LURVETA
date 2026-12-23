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

http.createServer((req, res) => {
  let cuerpo = '';
  req.on('data', d => { cuerpo += d; });
  req.on('end', () => {
    const json = (status, d) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    const ruta = new URL(req.url, 'http://x').pathname;
    if (req.headers.authorization !== 'Bearer prueba') { console.log(req.method, ruta, '→ 401'); return json(401, { success: false, code: 'NO_TOKEN' }); }
    if (req.method === 'GET' && /^\/notificaciones\/[^/]+$/.test(ruta)) {
      console.log('GET', ruta, '→ 1 aviso sin leer');
      return json(200, { success: true, noLeidas: 1, notificaciones: [{ _id: hex(Date.now() / 1000 + 300), tipo: 'descarga', emisor: 'marea', itemTitle: 'Ceniza Roja', leida: false, fecha: new Date().toISOString() }] });
    }
    if (req.method === 'POST' && ruta === '/nexus/chat') {
      console.log('POST /nexus/chat', cuerpo.slice(0, 120));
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
