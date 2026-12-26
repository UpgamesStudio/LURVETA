#!/usr/bin/env node
/**
 * Graba las pantallas de Nexa 0.7 que salen en el video, con la app y el visor 3D de verdad y datos de ejemplo → cuadros/app/.
 *   APP=<carpeta con apps/nexa-android y modulos/creaciones de la 0.7> node capturar.js [toma]
 * Mientras la 0.7 no esté en main: git archive origin/claude/nexa-creaciones apps/nexa-android  y  git archive origin/claude/nexa-creaciones-servidor modulos/creaciones
 */
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const RAIZ = process.env.APP || path.resolve(__dirname, '../..'), APP = path.join(RAIZ, 'apps/nexa-android'), SAL = path.join(__dirname, 'cuadros/app'), TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], FPS = 24;

// Tu nave, por piezas: lo que Nexa le pasa al visor (esquema-3d.js)
const xyz = (x = 0, y = 0, z = 0) => ({ x, y, z }), P = (id, nombre, para_que, forma, color, material, o = {}) => ({ id, nombre, para_que, forma, eje: 'y', giro: xyz(), junto_a: 'casco', cara: 'centro', mover: xyz(), repetir: null, material, color, ...o });
const torno = l => ({ tipo: 'torno', perfil: l.map(([radio, altura]) => ({ radio, altura })) }), espejo = { modo: 'espejo', eje: 'x' };
const NAVE = { nombre: 'Tu nave', descripcion: 'Una nave de una persona, con tres motores y el aro que la empuja.', voz: '', unidad: 'm', supuse: ['Una sola silla'], piezas: [
  P('casco', 'Casco', 'Protege la cabina y une todo.', torno([[0, 0], [.95, .05], [1.35, 1.2], [1.6, 3.4], [1.55, 6], [1.15, 8.4], [.6, 10.6], [.12, 12.4], [0, 12.5]]), '#ECE8DF', 'pintura', { eje: 'z', junto_a: null, cara: 'arriba', mover: xyz(0, 3, 0) }),
  P('cabina', 'Cabina', 'Donde va quien maneja.', { tipo: 'esfera', diametro: 1.9, mitad: false }, '#1B2430', 'vidrio', { mover: xyz(0, 1.05, 1.2) }),
  P('silla', 'Silla', 'Sostiene a quien maneja.', { tipo: 'caja', ancho: .8, alto: .9, fondo: .7, redondeo: .15 }, '#F0963C', 'tela', { mover: xyz(0, .7, 1.1) }),
  P('ala', 'Alas', 'Le dan equilibrio y llevan los motores.', { tipo: 'placa', contorno: [{ x: 0, y: -2 }, { x: 5.4, y: 1.6 }, { x: 5.6, y: 3 }, { x: 0, y: 2.2 }], agujeros: [], grosor: .28 }, '#ECE8DF', 'pintura', { eje: 'y', mover: xyz(3.9, -.1, -2), repetir: espejo }),
  P('punta', 'Puntas de ala', 'Marcan los lados para que otras naves te vean.', { tipo: 'caja', ancho: .22, alto: 1.7, fondo: 1.5, redondeo: .08 }, '#F0963C', 'plastico_brillante', { mover: xyz(6.7, .2, -3.6), repetir: espejo }),
  P('motor', 'Motores de lado', 'Empujan y ayudan a girar.', torno([[0, 0], [.52, .02], [.62, .8], [.68, 2.6], [.56, 4.2], [.42, 4.5], [0, 4.4]]), '#ECE8DF', 'pintura', { eje: 'z', mover: xyz(2.5, .05, -2.2), repetir: espejo }),
  P('entrada', 'Entradas', 'Por aquí entra el combustible.', { tipo: 'aro', diametro: 1.05, grosor: .16 }, '#F0963C', 'metal', { eje: 'z', mover: xyz(2.5, .05, .1), repetir: espejo }),
  P('fuego', 'Toberas', 'Por aquí sale el empuje.', { tipo: 'cilindro', diametro: .8, diametro_arriba: 1.0, alto: .5 }, '#FFC27A', 'luz', { eje: 'z', mover: xyz(2.5, .05, -4.6), repetir: espejo }),
  P('central', 'Motor central', 'El que más empuja.', { tipo: 'cilindro', diametro: 1.5, diametro_arriba: 1.2, alto: 1 }, '#2C313B', 'metal_oscuro', { eje: 'z', mover: xyz(0, 0, -6.5) }),
  P('aro', 'Aro de empuje', 'Reparte la fuerza de los tres motores.', { tipo: 'aro', diametro: 4.4, grosor: .3 }, '#FFF4E4', 'luz', { eje: 'z', mover: xyz(0, 0, -6.6) }),
  P('lomo', 'Lomo', 'Guarda los cables y el tanque.', { tipo: 'caja', ancho: .7, alto: .5, fondo: 4, redondeo: .2 }, '#2C313B', 'metal_oscuro', { mover: xyz(0, 1.5, -2.4) }),
  P('antena', 'Antenas', 'Reciben la señal.', { tipo: 'cilindro', diametro: .12, diametro_arriba: .05, alto: 3 }, '#8B93A1', 'metal', { eje: 'z', mover: xyz(3.6, -.35, 1.2), repetir: espejo }) ] };

// Corre dentro de la muestra de la app, con el reloj detenido
const PREPARA = () => {
  const O = window.Orbita, P = O.pantallas, M = window.muestra.M, ac = { pendientes: true }, V = window.VISTAS;
  window.TOMAS = {
    responde: { s: 7, abre: () => P.msResponde({ quien: 'Mamá', app: 'WhatsApp', dice: 'Ya casi llego', pidio: 'dile que ya casi llego', fase: 'lee', pieza: 0 }, ac), pon: (p, t) => t < 4.2 ? p.pon({ fase: 'lee', pieza: t < .8 ? 0 : t < 1.6 ? 1 : 2 }, 0) : p.pon({ fase: 'cuenta', faltan: Math.max(1, Math.ceil(7.2 - t)) }, Math.min(1, (t - 4.2) / 3)) },
    lurveta: { s: 1, abre: () => P.conversacion({ turnos: [{ de: 'tu', txt: '¿Cómo va mi aplicación en Lurveta?' }, { de: 'nexa', txt: '«Bitácora» lleva 240 descargas, 31 favoritos y 18 comentarios.' }] }, ac), pon() {} } };
  window.FIJAS = { repite: () => P.recGuardado({ piezas: [['p', 'Cada mes'], ['t', 'el'], ['p', '24']], hora: 9, texto: 'Pagar la luz', pago: true, sinHora: true }, ac), encargo: M['encargo-listo'], rutina: M['sola-nueva'], billete: M['cam-billete'], ayuda: M['ay-llama'], publica: M.avisos, clara: M.ajustes };
};
const srv = () => new Promise(ok => { const s = http.createServer((q, r) => fs.readFile(path.join(APP, path.normalize(new URL(q.url, 'http://x').pathname)), (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TIPOS[path.extname(new URL(q.url, 'http://x').pathname)] || 'application/octet-stream' }); r.end(d); })).listen(0, '127.0.0.1', () => ok(s)); });
(async () => {
  fs.mkdirSync(SAL, { recursive: true }); const s = await srv(), b = await chromium.launch({ args: ARGS }), solo = process.argv[2], quiere = n => !solo || solo === n; let mal = 0;
  const nueva = async () => { const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, colorScheme: 'dark' }); p.on('pageerror', e => { mal++; console.error(e.message); }); return p; };
  const app = async q => { const p = await nueva(); await p.goto(`http://127.0.0.1:${s.address().port}/pruebas/orbita/muestra.html?p=inicio&t=4000${q || ''}`); await p.waitForFunction(() => window.muestra && window.muestra.listo); await p.evaluate(PREPARA); return p; };
  const quieta = p => p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { a.cancel(); } }));
  const foto = (p, f) => p.screenshot({ path: path.join(SAL, f + '.jpg'), type: 'jpeg', quality: 93 });
  await Promise.all([
    ...['responde', 'lurveta'].filter(quiere).map(async n => { const p = await app(); const d = await p.evaluate(async n => { window.puesta = window.TOMAS[n].abre(); await window.muestra.escena.ir(window.puesta); return window.TOMAS[n].s; }, n); fs.mkdirSync(path.join(SAL, n), { recursive: true }); for (let i = 0; i < (n === 'lurveta' ? 1 : d * FPS); i++) { await p.evaluate(([n, t]) => window.TOMAS[n].pon(window.puesta, t), [n, i / FPS]); await quieta(p); await foto(p, `${n}/${String(i).padStart(5, '0')}`); } }),
    quiere('fijas') && (async () => { for (const n of ['repite', 'encargo', 'rutina', 'billete', 'ayuda', 'publica', 'clara']) { const p = await app(n === 'clara' ? '&clara=1&tam=2' : ''); await p.evaluate(n => window.muestra.escena.ir(window.FIJAS[n]()), n); await quieta(p); await p.waitForTimeout(300); await foto(p, n); await p.close(); } const p = await nueva(); await p.setContent(zlib.gunzipSync(fs.readFileSync(path.join(APP, 'pruebas/creaciones/solar.html.gz'))).toString()); await p.waitForTimeout(1200); await foto(p, 'solar'); })(),
    quiere('nave') && (async () => { const p = await nueva(), f = path.join(SAL, 'nave.html'); fs.writeFileSync(f, require(path.join(RAIZ, 'modulos/creaciones/vista.js')).html({ clase: 'modelo', json: NAVE }, { tema: 'oscuro' })); await p.goto('file://' + f); await p.waitForFunction(() => window.nexa3d); await p.waitForTimeout(3000); await p.mouse.move(150, 300); await p.mouse.down(); fs.mkdirSync(path.join(SAL, 'nave'), { recursive: true });
      for (let i = 0; i < 3.75 * FPS; i++) { const t = i / FPS, k = Math.min(1, Math.max(0, (t - .9) / 1.5)); await p.mouse.move(150 + t * 24, 300 - t * 3); await p.evaluate(async v => { nexa3d.poner(v); document.querySelector('#abrir').value = v * 100; await new Promise(k => requestAnimationFrame(() => requestAnimationFrame(k))); }, k * k * (3 - 2 * k)); await foto(p, `nave/${String(i).padStart(5, '0')}`); } })()
  ].filter(Boolean)); await b.close(); s.close(); if (mal) process.exit(1); console.log('listo');
})().catch(e => { console.error(e); process.exit(1); });
