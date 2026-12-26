/**
 * Órbita · las pantallas en un navegador con tamaño de celular, con datos inventados. No usa red, voz ni teléfono.
 *   node apps/nexa-android/pruebas/orbita/pantallas.cjs            (Playwright: cd test/real && npm ci)
 *   CAPTURAS=carpeta …   → además guarda las capturas para compararlas con el diseño
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { navegador, contador } = require('../../../../test/real/util.js');
const BASE = path.join(__dirname, '..', '..'), CAPTURAS = process.env.CAPTURAS || '';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };

function servir() {
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      const f = path.join(BASE, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(BASE + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/pruebas/orbita/muestra.html`, cerrar: () => srv.close() }));
  });
}

(async () => {
  const c = contador('Nexa para Android · Órbita (datos de muestra)'), srv = await servir(), nav = await navegador();
  const fallos = [];
  /** Una página nueva con esa pantalla. `t` detiene el reloj para que la captura sea siempre la misma. */
  async function abre(p, { ancho = 390, alto = 844, extra = '&t=0.6', ctx: o = {} } = {}) {
    const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO', ...o }), pag = await ctx.newPage();
    pag.on('pageerror', e => fallos.push(`${p}: ${e.message}`));
    pag.on('console', m => { if (m.type() === 'error') fallos.push(`${p}: ${m.text()}`); });
    await pag.goto(`${srv.url}?p=${p}${extra}`);
    for (let i = 0; i < 100 && !(await pag.evaluate(() => window.muestra && window.muestra.listo)); i++) await pag.waitForTimeout(50);
    await pag.waitForTimeout(120);
    return { pag, cierra: () => ctx.close() };
  }
  const foto = async (pag, n) => { if (CAPTURAS) { fs.mkdirSync(CAPTURAS, { recursive: true }); await pag.screenshot({ path: path.join(CAPTURAS, n + '.png') }); } };
  /** Textos cortados, botones pequeños o cosas que se salen por los lados. */
  const revisa = () => {
    const mal = [], W = innerWidth, p = document.querySelector('.ob-pantalla');
    if (p.scrollWidth > p.clientWidth + 1) mal.push('se desplaza hacia los lados');
    for (const b of p.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (!r.width) continue; if (r.height < 41 || r.width < 41) mal.push(`botón pequeño «${b.innerText || b.getAttribute('aria-label')}» ${Math.round(r.width)}×${Math.round(r.height)}`); if (!(b.innerText.trim() || b.getAttribute('aria-label'))) mal.push('botón sin nombre'); }
    for (const t of p.querySelectorAll('.ob-t, .ob-boton span')) { const r = t.getBoundingClientRect(); if (!r.width || t.closest('.ob-tarjetas')) continue; if (r.left < -1 || r.right > W + 1) mal.push(`texto fuera: «${t.textContent.slice(0, 30)}»`); if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).display !== 'inline') mal.push(`texto cortado: «${t.textContent.slice(0, 30)}»`); }
    return mal;
  };
  /** Lo del cuerpo no debe quedar debajo del pie sin poder bajar a verlo, ni dos bloques montados. */
  const montados = () => { const l = [...document.querySelectorAll(document.querySelector('[data-pantalla=conversacion], [data-pantalla=rec-lista], [data-pantalla=ms-quien], .ob-conversa') ? '.ob-cuerpo > *' : '.ob-cuerpo > *, .ob-pie > *')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.height > 2), mal = []; for (let i = 1; i < l.length; i++) if (l[i].r.top < l[i - 1].r.bottom - 6) mal.push(`${l[i - 1].e.className} / ${l[i].e.className}: ${Math.round(l[i - 1].r.bottom - l[i].r.top)} px`); return mal; };

  const uno = await abre('inicio'), lista = await uno.pag.evaluate(() => window.muestra.lista); await uno.cierra();
  // En cuatro filas a la vez: son páginas sueltas y así la prueba dura la cuarta parte
  const trabajos = lista.flatMap(p => [[390, 844], [360, 640], [412, 915]].map(m => [p, ...m])), hechos = [];
  await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = trabajos.shift());) {
    {
      const [p, ancho, alto] = x;
      const { pag, cierra } = await abre(p, { ancho, alto }), mal = [...await pag.evaluate(revisa), ...await pag.evaluate(montados)];
      hechos.push([p, `${p} a ${ancho}×${alto}`, mal]);
      if (alto !== 640) await foto(pag, alto === 844 ? p : `alta-${p}`);
      await cierra();
    }
  } }));
  for (const [, n, mal] of hechos.sort((a, b) => lista.indexOf(a[0]) - lista.indexOf(b[0]))) c.prueba(n, !mal.length, mal.join(' · '));
  { const { pag, cierra } = await abre('escribir', { extra: '&t=0.6&teclado' }); await foto(pag, 'escribir-teclado'); const m = await pag.evaluate(montados); c.prueba('escribir con el teclado abierto', !m.length, m.join(' · ')); await cierra(); }
  { const { pag, cierra } = await abre('escuchando', { ctx: { reducedMotion: 'reduce' }, extra: '' }); await foto(pag, 'quieto');
    const d = () => pag.evaluate(() => document.querySelector('.ob-aro').innerHTML); const a = await d(); await pag.waitForTimeout(400); c.prueba('sin animaciones el aro se queda quieto', a === await d()); c.prueba('sin animaciones se ven las barras', await pag.locator('.ob-barras').count() === 1); await cierra(); }

  // El dial: dedo, teclado y lector de pantalla
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    await pag.evaluate(() => { const o = window.Orbita, e = window.muestra.escena; window.elegido = ''; const p = o.pantallas.inicio({}, { elegir: a => { window.elegido = a.id; }, hablar: () => { window.elegido = 'hablar'; } }); window.dial = p.dial; return e.ir(p); });
    const r = pag.getByRole('slider', { name: 'Qué quieres hacer' });
    c.prueba('el lector de pantalla oye la opción y su lugar', (await r.getAttribute('aria-valuetext')) === 'Escribir por WhatsApp o SMS, 2 de 7', await r.getAttribute('aria-valuetext'));
    await r.focus(); await pag.keyboard.press('ArrowRight'); await pag.waitForTimeout(400); c.prueba('las flechas giran el dial', await pag.evaluate(() => window.dial.sel) === 2);
    await pag.keyboard.press('Enter'); c.prueba('Intro elige', await pag.evaluate(() => window.elegido) === 'buscar');
    await pag.mouse.move(280, 434); await pag.mouse.down(); await pag.mouse.move(280, 500, { steps: 6 }); await pag.waitForTimeout(80); await pag.mouse.move(280, 508, { steps: 3 }); await pag.waitForTimeout(120); await pag.mouse.up(); await pag.waitForTimeout(500);
    c.prueba('arrastrar hacia abajo trae la de arriba', await pag.evaluate(() => window.dial.sel) === 1, String(await pag.evaluate(() => window.dial.sel)));
    await pag.mouse.click(250, 434); c.prueba('tocar la grande la elige', await pag.evaluate(() => window.elegido) === 'escribir');
    await pag.mouse.click(280, 348); await pag.waitForTimeout(500); c.prueba('tocar la de al lado la trae al centro', await pag.evaluate(() => window.dial.sel) === 0);
    await pag.getByRole('button', { name: 'Hablar' }).click(); c.prueba('el micrófono está por encima del dial', await pag.evaluate(() => window.elegido) === 'hablar'); await cierra(); }

  // Antes de enviar, con la voz de mentira
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    await pag.evaluate(() => { const O = window.Orbita; window.hechos = []; const p = O.pantallas.enviar({ quien: 'Camila Rojas', app: 'WhatsApp', dice: 'Ya voy', fase: 'lee' }, { esperar: () => window.sal.espera(), ya: () => window.sal.yaMismo(), cambiar: i => { window.sal.espera(); window.hechos.push('cambiar ' + i); } });
      window.sal = O.orden.salida({ textos: ['Le escribo a Camila Rojas', 'por WhatsApp', 'Ya voy'], hablar: () => new Promise(ok => setTimeout(() => ok(true), 400)), callar() {}, alCambio: e => p.pon(e, window.sal ? window.sal.avance() : 0), enviar: () => window.hechos.push('enviar') }); p.une(window.sal); return window.muestra.escena.ir(p).then(() => { window.sal.lee(); }); });
    await pag.waitForTimeout(150); c.prueba('mientras lee marca la pieza que suena', await pag.locator('.ob-pieza[data-estado="lee"]').innerText() === 'Camila Rojas');
    await pag.waitForTimeout(1500); c.prueba('al terminar de leer empieza la cuenta', /^Sale en [23] segundos$/.test(await pag.locator('.ob-junto-c .ob-t').nth(1).innerText()), await pag.locator('.ob-junto-c').innerText());
    await pag.getByRole('button', { name: /^Camila Rojas/ }).click(); await pag.waitForTimeout(3500); c.prueba('tocar una pieza la para y no envía', JSON.stringify(await pag.evaluate(() => window.hechos)) === '["cambiar 0"]', JSON.stringify(await pag.evaluate(() => window.hechos)));
    await pag.getByRole('button', { name: 'Enviar ya' }).click(); c.prueba('«Enviar ya» envía', (await pag.evaluate(() => window.hechos)).includes('enviar')); await cierra(); }

  // La línea y los aros de la izquierda: con el svg a alto 0 no se pintaban y nada más lo notaba
  for (const p of ['conversacion', 'rec-lista', 'ms-quien']) { const { pag, cierra } = await abre(p); const png = await pag.screenshot({ clip: { x: 0, y: 100, width: 62, height: 560 } }); const claros = await pag.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, k.width, k.height).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j] > 200) n++; return n; }, png.toString('base64')); c.prueba(`${p}: se ven los aros de la línea`, claros > 150, String(claros)); await cierra(); }

  // Cambiar la hora de un recordatorio: dedo, teclado y lector de pantalla
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    await pag.evaluate(() => { const p = window.Orbita.pantallas.recHora({ hora: 15, minuto: 0, texto: 'Entregar una tarea', dia: 'Mañana' }, { guardar: (h, m) => { window.hora = [h, m]; } }); window.ph = p; return window.muestra.escena.ir(p); });
    const r = pag.getByRole('slider', { name: 'Hora' }), dice = () => r.getAttribute('aria-valuetext'), a = await pag.locator('[data-pantalla="rec-hora"] .ob-aro').boundingBox(), cx = a.x + a.width / 2, cy = a.y + a.height / 2, R = a.width / 2;
    const en = g => [cx + R * Math.cos(g * Math.PI / 180), cy + R * Math.sin(g * Math.PI / 180)];
    c.prueba('el lector de pantalla oye la hora', await dice() === 'las 3 de la tarde', await dice());
    await pag.mouse.move(...en(0)); await pag.mouse.down(); await pag.mouse.move(...en(15), { steps: 6 }); await pag.mouse.up(); c.prueba('arrastrar el punto cambia la hora', await dice() === 'las 3 y 30 de la tarde', await dice());
    await r.focus(); await pag.keyboard.press('ArrowRight'); c.prueba('las flechas la mueven de 5 en 5 minutos', await dice() === 'las 3 y 35 de la tarde', await dice());
    await pag.mouse.click(cx, cy); c.prueba('tocar el centro no cambia nada', await dice() === 'las 3 y 35 de la tarde', await dice());
    await pag.getByRole('radio', { name: 'De la mañana' }).click(); c.prueba('se puede pasar a la mañana', await dice() === 'las 3 y 35 de la madrugada', await dice());
    await pag.mouse.move(...en(-60)); await pag.mouse.down(); await pag.mouse.move(...en(-120), { steps: 12 }); await pag.mouse.up(); c.prueba('pasar por las 12 cambia de mitad del día', await dice() === 'las 11 de la noche', await dice());
    await pag.getByRole('button', { name: 'Guardar' }).click(); c.prueba('guarda en 24 horas', JSON.stringify(await pag.evaluate(() => window.hora)) === '[23,0]', JSON.stringify(await pag.evaluate(() => window.hora))); await cierra(); }

  // Conversar: tras una pregunta Nexa ya está escuchando, los botones siguen y no hay que tocarlos
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    const r = await pag.evaluate(() => { const P = window.Orbita.pantallas, mal = [], V = window.VISTAS.mesa, d = { recPagos: { voz: true, queda: [{ dia: '30', texto: 'Arriendo', sub: 'Cada mes' }] }, ayAgregar: { nombre: 'Marta' }, ayVolumen: { nombre: 'Marta Gil' }, aySigue: { nombre: 'Marta Gil' }, ayBien: { contactos: ['Marta'] }, camMirar: { vista: V() }, camFrente: { vista: V(), titulo: 'Una mesa', cosas: [] }, camPapel: { vista: V(), que: 'Un recibo' }, camBillete: { vista: V(), valor: 2000 }, camDuda: { vista: V() }, msQuien: { chats: [{ nombre: 'Marta', app: 'WhatsApp', n: 1 }] }, msLee: { nombre: 'Marta', app: 'WhatsApp', mensajes: [{ txt: 'Hola' }] }, msAudio: { nombre: 'Marta', app: 'WhatsApp' }, enviar: { quien: 'Marta', app: 'WhatsApp', dice: 'Hola' }, cual: { nombre: 'Marta', contactos: [{ nombre: 'Marta Gil' }, { nombre: 'Marta Rey' }] }, llamada: { nombre: 'Marta' }, noEntendi: { oido: 'x' }, recGuardado: { dia: 'Hoy', hora: 8, texto: 'Algo' }, recFalta: { dia: 'Hoy', texto: 'Algo' }, recSuena: { hora: 8, texto: 'Algo' }, recPaso: { hora: 8, texto: 'Algo', hace: 5 }, recBorrado: { dia: 'Hoy', hora: 8, texto: 'Algo' } };
      for (const k in window.Orbita.conversa.PREGUNTAN) { const p = P[k](d[k] || {}, {}); if (!p.oido || p.oido.estadoActual !== 'oye' || p.nodo.querySelector('.ob-conv').textContent.indexOf('Te escucho') !== 0) mal.push(k); if (k !== 'recFalta' && k !== 'camMirar' && !p.nodo.querySelectorAll('.ob-conv-b .ob-boton').length) mal.push(k + ' sin botones'); } return mal; });
    c.prueba('todas las pantallas que preguntan nacen escuchando y con sus botones', !r.length, r.join(', '));
    await pag.evaluate(() => { window.hizo = []; const p = window.Orbita.pantallas.recFalta({ dia: 'Mañana', texto: 'Algo' }, { hablar: () => window.hizo.push('hablar') }); window.pq = p; return window.muestra.escena.ir(p); });
    await pag.locator('.ob-conv').click(); c.prueba('tocar la franja hace lo del botón de micrófono', (await pag.evaluate(() => window.hizo.join())) === 'hablar');
    await pag.evaluate(() => { window.pq.oido.estado('habla'); }); const h1 = await pag.locator('.ob-conv').innerText(); await pag.evaluate(() => window.pq.oido.oye('a las ocho')); const h2 = await pag.locator('.ob-conv').innerText();
    c.prueba('se puede hablar encima de Nexa y se ve lo que oye', /Te hablo/.test(h1) && /interrumpirme/.test(h1) && /«a las ocho»/.test(h2) && await pag.evaluate(() => window.pq.oido.estadoActual) === 'oye', h1 + ' / ' + h2); await cierra(); }

  // La ayuda en curso cambia sin rehacerse y el orden de los contactos se mueve con botones
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    await pag.evaluate(() => { const p = window.Orbita.pantallas.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: ['Marta Gil', 'Andrés Peña'] }, { falsa: () => { window.hizo = 'falsa'; } }); window.pa = p; return window.muestra.escena.ir(p); });
    const t = () => pag.locator('[data-pantalla="ay-llama"]').innerText(), a = await t(); await pag.evaluate(() => window.pa.pon({ nombre: 'Andrés Peña', siguiente: '', ubicacion: 'enviada' })); const b = await t();
    c.prueba('la llamada pasa a la siguiente persona', /Mando tu ubicación/.test(a) && /Llamar a Andrés ya/.test(a) && /Ubicación enviada/.test(b) && /vuelvo a llamar/.test(b) && /Volver a llamar ya/.test(b), b);
    await pag.getByRole('button', { name: 'Falsa alarma, estoy bien' }).click(); c.prueba('«Falsa alarma» avisa a la app', await pag.evaluate(() => window.hizo) === 'falsa');
    await pag.evaluate(() => window.muestra.escena.ir(window.Orbita.pantallas.ayContactos({ contactos: [{ nombre: 'Marta Gil' }, { nombre: 'Andrés Peña' }] }, { mover: (i, j) => { window.hizo = [i, j].join('>'); } })));
    await pag.getByRole('button', { name: 'Subir a Andrés Peña' }).click(); c.prueba('subir a una persona la pone primero', await pag.evaluate(() => window.hizo) === '1>0'); await cierra(); }

  // Con la letra del teléfono en grande nada pasa el margen ni se sale de su botón (el valor de un billete, los precios, los planes)
  for (const z of [100, 130, 160]) { const mal = [];
    for (const p of ['planes', 'premium', 'avanzado', 'premium-lleno', 'avanzado-lleno', 'premium-suelto', 'avanzado-suelto', 'mi-plan', 'cupo', 'cupo-nuevo', 'micro', 'permiso', 'datos', 'borrar', 'pagar', 'pago-espera', 'pago-listo', 'pago-revision', 'pago-no', 'pago-fuera', 'cam-billete', 'cam-billete-100', 'cam-papel', 'rec-paso', 'ms-responde', 'enviar']) {
      const { pag, cierra } = await abre(p, { extra: '&t=0', ctx: { bypassCSP: true } });
      if (z !== 100) { await pag.addStyleTag({ content: `html, body, .ob-escena { -webkit-text-size-adjust: ${z}% !important; }` }); await pag.waitForTimeout(150); }
      const r = await pag.evaluate(() => { const o = [], w = document.createTreeWalker(document.querySelector('.ob-pantalla'), NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const e = n.parentElement; if (!n.data.trim() || e.closest('.ob-solo-voz, [hidden]')) continue;
          const g = document.createRange(); g.selectNodeContents(n); const b = e.closest('button'), a = b && b.getBoundingClientRect();
          for (const q of g.getClientRects()) if (q.right > 367 || q.left < 22.5 || (a && (q.right > a.right + 1 || q.left < a.left - 1 || q.bottom > a.bottom + 2))) { o.push(n.data.slice(0, 40)); break; } }
        // Ni un renglón de los planes debajo de otro o de los precios
        const l = [...document.querySelectorAll('.ob-pantalla:is([data-pantalla=premium], [data-pantalla=avanzado]) :is(.ob-pu-m, .ob-pu-precios, .ob-cuerpo > .ob-t, .ob-pie > *)')].map(e => [e, e.getBoundingClientRect()]);
        for (let i = 1; i < l.length; i++) if (l[i][1].top < l[i - 1][1].bottom - 1) o.push('tapado: ' + l[i][0].textContent.slice(0, 40));
        return o; });
      if (r.length) mal.push(`${p}: ${r.join(' · ')}`); await cierra(); }
    c.prueba(`con la letra al ${z} % nada pasa el margen`, !mal.length, mal.join(' | ')); }

  // Los cambios de pantalla no se quedan a medias
  { const { pag, cierra } = await abre('inicio', { extra: '' });
    await pag.evaluate(async () => { const { abre } = window.muestra; abre('escuchando'); await new Promise(k => setTimeout(k, 200)); abre('enviar'); await new Promise(k => setTimeout(k, 100)); await abre('orden'); });
    await pag.waitForTimeout(200); const e = await pag.evaluate(() => ({ n: document.querySelectorAll('.ob-pantalla').length, p: document.querySelector('.ob-pantalla').dataset.pantalla, v: document.querySelectorAll('.ob-vuelo').length, o: document.querySelector('.ob-pantalla').style.opacity, f: document.activeElement.textContent }));
    c.prueba('tres cambios seguidos dejan una sola pantalla, entera y con el foco en su título', e.n === 1 && e.p === 'orden' && !e.v && !e.o && e.f === 'Usando tu teléfono', JSON.stringify(e)); await cierra(); }

  if (CAPTURAS) for (const nombre of ['recorrido', 'recordatorio', 'ayuda']) { const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, recordVideo: { dir: CAPTURAS, size: { width: 390, height: 844 } } }), pag = await ctx.newPage(); pag.on('pageerror', e => fallos.push(nombre + ': ' + e.message)); await pag.goto(`${srv.url}?p=${nombre}`); for (let i = 0; i < 80 && !(await pag.evaluate(() => window.muestra && window.muestra.fin)); i++) await pag.waitForTimeout(500); const v = pag.video(); await ctx.close(); fs.renameSync(await v.path(), path.join(CAPTURAS, nombre + '.webm')); }
  c.prueba('sin errores en la página', !fallos.length, fallos.slice(0, 5).join(' | '));
  await nav.close(); srv.cerrar(); process.exit(c.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
