#!/usr/bin/env node
/**
 * Graba la app de Nexa para Android funcionando (sus pantallas de verdad, www/orbita, con los datos de ejemplo de pruebas/orbita)
 * a 30 cuadros por segundo con el reloj detenido → tomas/<toma>/00000.jpg. video.html las pone en el teléfono 3D; ../nexa-palabra usa las cuatro últimas.
 *   node capturar.js          todas las tomas      node capturar.js ayuda   solo una
 */
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '../../apps/nexa-android'), TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

// Cada toma corre dentro de la página con el reloj virtual. dice() dicta palabra por palabra, como llega del micrófono.
const PREPARA = () => {
  const O = window.Orbita, P = O.pantallas, esc = window.muestra.escena, V = window.VISTAS, ac = { pendientes: true }, z = ms => new Promise(k => setTimeout(k, ms)), LOS3 = ['Marta Gil', 'Andrés Peña', 'Lucía Mora'];
  const dice = async (p, frase, ms) => { const l = frase.split(' '); for (let i = 1; i <= l.length; i++) { p.nivel(.55 + .45 * Math.abs(Math.sin(i * 2.1))); p.oye(l.slice(0, i).join(' ')); await z(ms); } p.nivel(0); };
  const manda = texto => ({ s: 11.5, async va(p) {
    await z(1050); await dice(p, 'escríbele a Camila Rojas por WhatsApp ' + texto[0].toLowerCase() + texto.slice(1), 225); await z(350);
    const e = P.enviar({ quien: 'Camila Rojas', otro: 'Tomás', app: 'WhatsApp', dice: texto, fase: 'lee', pieza: -1 }, ac); await esc.ir(e);
    for (let i = 0; i < 3; i++) { e.pon({ pieza: i }); await z(430); }
    await O.mover(1500, q => e.pon({ fase: 'cuenta', faltan: Math.max(1, Math.ceil(3 * (1 - q))) }, q)); e.pon({ fase: 'enviada' }, 1);
    const o = P.orden({ pasos: [{ verbo: 'Abriendo', hecho: 'Abrí WhatsApp', ahora: 'Abro WhatsApp', falta: 'Abrir WhatsApp' }, { verbo: 'Buscando', hecho: 'Abrí el chat de Camila Rojas', ahora: 'Busco el chat de Camila Rojas', falta: 'Buscar el chat de Camila Rojas' }, { verbo: 'Escribiendo', hecho: `Escribí «${texto}»`, ahora: `Escribo «${texto}»`, falta: `Escribir «${texto}»` }, { verbo: 'Enviando', hecho: 'Lo envié', ahora: 'Lo envío', falta: 'Enviar' }] }, ac);
    await esc.ir(o); for (let i = 1; i <= 4; i++) await o.avanza(i);
  } });
  const T = window.TOMAS = {
    mensaje: manda('Ya voy para allá'), ceniza: manda('Ya salió Ceniza'),   // «ceniza» es la de ../ceniza
    recordar: { s: 5.5, promesa: 'lo guardo', async va(p) { await z(150); await dice(p, 'mañana a las 3 tengo que entregar una tarea recuérdamelo', 185); await z(200); await esc.ir(P.recGuardado({ dia: 'Mañana', hora: 15, minuto: 0, texto: 'Entregar una tarea' }, ac)); } },
    mirar: { s: 5.5, abre: () => P.camMirar({ vista: V.billete() }, ac), async va() { await z(800); await esc.ir(P.camBillete({ vista: V.billete(), valor: 50000 }, ac)); await z(1050); await esc.ir(P.camPapel({ vista: V.papel(), que: 'Es un recibo de la luz', dato: '$84.300', nota: 'Pagas antes del 5 de enero', recordar: 'Recordarme pagarlo' }, ac)); } },
    ayuda: { s: 7.5, async va(p) {
      await z(250); await dice(p, 'ayuda llama a Marta', 260); await z(120);
      const l = P.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: LOS3 }, ac); await esc.ir(l); await z(1150); l.pon({ ubicacion: 'enviada' }); await z(1500); await esc.ir(P.ayBien({ contactos: LOS3 }, ac));
    } },
    // las de ../nexa-palabra: cada palabra entra con el rebote de la bola
    leer: { s: 10, async va(p) {
      const chat = { nombre: 'Marta Gil', app: 'WhatsApp', mensajes: [{ txt: '¿Ya saliste?' }, { txt: 'Te dejé la comida en la nevera.' }, { txt: 'Avísame cuando llegues.' }] };
      await z(500); await dice(p, 'léeme los mensajes', 500); await z(1500);
      await esc.ir(P.msQuien({ chats: [{ nombre: 'Marta Gil', app: 'WhatsApp', n: 3 }, { nombre: 'Taller El Tornillo', app: 'WhatsApp Business', n: 1, audio: true }, { nombre: 'Lucía Mora', app: 'WhatsApp', n: 1 }] }, ac)); await z(1050);
      await esc.ir(P.msLee({ ...chat, i: 0, avance: .6 }, ac)); await z(1000);
      const e = P.msResponde({ quien: 'Marta Gil', app: 'WhatsApp', dice: 'Ya voy para allá', pidio: 'respóndele que ya voy', fase: 'cuenta', faltan: 3, avance: 0 }, ac); await esc.ir(e);
      await O.mover(1100, q => e.pon({ fase: 'cuenta', faltan: Math.max(1, Math.ceil(3 * (1 - q))) }, q)); e.pon({ fase: 'enviada' }, 1);
      await esc.ir(P.orden({ pasos: [{ hecho: 'Abrí WhatsApp' }, { hecho: 'Abrí el chat de Marta Gil' }, { hecho: 'Escribí «Ya voy para allá»' }, { hecho: 'Lo envié' }], p: 4 }, ac));
    } },
    abuela: { s: 10, async va(p) {     // la de ../ya-voy
      const m = 'Abuela, ¿vienes a mi cumpleaños?';
      await dice(p, 'léeme los mensajes', 450); await z(650);
      await esc.ir(P.msLee({ nombre: 'Lucía', app: 'WhatsApp', mensajes: [{ txt: m }], i: 0, avance: .6 }, ac)); await z(2200);
      const e = P.msResponde({ quien: 'Lucía', app: 'WhatsApp', dice: 'Ya voy', pidio: 'dile que ya voy', fase: 'cuenta', faltan: 3, avance: 0 }, ac); await esc.ir(e);
      await O.mover(1800, q => e.pon({ fase: 'cuenta', faltan: Math.max(1, Math.ceil(3 * (1 - q))) }, q)); e.pon({ fase: 'enviada' }, 1);
    } },
    cita: { s: 8, promesa: 'lo guardo', async va(p) { await dice(p, 'el viernes a las 10 y media tengo odontología recuérdamelo', 240); await z(800); await esc.ir(P.recGuardado({ dia: 'El viernes', hora: 10, minuto: 30, texto: 'Odontología', antes: 60 }, ac)); } },
    frente: { s: 8.5, async va(p) { await z(500); await dice(p, '¿qué tengo al frente?', 280); await z(900); await esc.ir(P.camMirar({ vista: V.mesa() }, ac)); await z(500); await esc.ir(P.camFrente({ vista: V.mesa(), titulo: 'Una mesa con tres cosas', cosas: [{ txt: 'Un pocillo con tinto', hora: 10, nota: 'cerca de tu mano' }, { txt: 'Unas llaves', hora: 2 }, { txt: 'Un celular boca arriba', hora: 6, nota: 'lo más cerca' }], sigue: '¿el tinto está lleno?' }, ac)); } },
    auxilio: { s: 8.5, async va(p) { await z(500); await dice(p, 'ayuda', 1000); await z(700); const l = P.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: LOS3 }, ac); await esc.ir(l); await z(1300); l.pon({ ubicacion: 'enviada' }); } }
  };
  window.empieza = async n => { const p = T[n].abre ? T[n].abre() : P.escuchando({ nivel: .05, promesa: T[n].promesa }, ac); await esc.ir(p); window.puesta = p; };
  window.accion = n => { O.reloj.inicio = performance.now(); T[n].va(window.puesta); };   // el aro arranca siempre en el mismo ángulo
};

(async () => {
  const srv = await new Promise(ok => { const s = http.createServer((q, r) => { const f = path.join(APP, path.normalize(new URL(q.url, 'http://x').pathname)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0, '127.0.0.1', () => ok(s)); });
  const b = await chromium.launch(), lista = process.argv[2] ? [process.argv[2]] : ['mensaje', 'ceniza', 'recordar', 'mirar', 'ayuda', 'leer', 'cita', 'frente', 'auxilio', 'abuela'];
  await Promise.all(lista.map(async n => {
    const dir = path.join(__dirname, 'tomas', n); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true }); let mal = 0;
    p.on('pageerror', e => { mal++; console.error(n, e.message); });
    await p.clock.install({ time: 0 }); await p.goto(`http://127.0.0.1:${srv.address().port}/pruebas/orbita/muestra.html?p=inicio`); await p.waitForFunction(() => window.muestra && window.muestra.listo);
    await p.evaluate(PREPARA); const s = await p.evaluate(n => window.TOMAS[n].s, n);
    await p.evaluate(n => { window.empieza(n); }, n); await p.waitForFunction(() => window.puesta);
    await p.clock.pauseAt(60000); await p.evaluate(n => { window.accion(n); }, n);
    for (let i = 0; i < s * 30; i++) {
      // Los fundidos de CSS no siguen el reloj virtual: se adelantan a mano
      await p.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a._t = (a._t || 0) + 1000 / 30; a.currentTime = a._t; }));
      fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 92 }));
      await p.clock.runFor(Math.round((i + 1) * 1000 / 30) - Math.round(i * 1000 / 30));
    }
    console.log(n, s * 30, 'cuadros', mal ? `con ${mal} errores` : ''); if (mal) process.exitCode = 1;
  }));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
