/**
 * Utilidades de las pruebas «reales»: servidor estático de public/, carga de Playwright y del
 * navegador (con el proxy del entorno si lo hay) y un contador de resultados.
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

/** Sirve public/ en un puerto libre. → { url, cerrar } */
function servir() {
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      f = path.join(PUBLIC, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
      fs.stat(f, (e, st) => {
        if (!e && st.isDirectory()) f = path.join(f, 'index.html');
        fs.readFile(f, (err, d) => { if (err) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
      });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close() }));
  });
}

/** Sirve la RAÍZ del repositorio (como GitHub Pages: / = index.html, la biblioteca) en un puerto libre. → { url, cerrar }
 *  `dir` permite servir otra copia (p. ej. la versión anterior para probar la actualización de la PWA). */
function servirRaiz(dir = path.join(PUBLIC, '..')) {
  const raiz = { actual: dir };
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      const base = raiz.actual;
      let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      f = path.join(base, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(base)) { res.writeHead(403); return res.end(); }
      fs.stat(f, (e, st) => {
        if (!e && st.isDirectory()) f = path.join(f, 'index.html');
        fs.readFile(f, (err, d) => {
          if (err) { res.writeHead(404, { 'Content-Type': 'text/html' }); return res.end('no'); }
          res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(d);
        });
      });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close(), usar: d => { raiz.actual = d; } }));
  });
}

/** Un módulo instalado en test/real, en el proyecto o globalmente (en la nube de Claude Playwright viene global). */
function requerir(nombre) {
  try { return require(nombre); } catch (_) {}
  try { return require(path.join(execSync('npm root -g').toString().trim(), nombre)); } catch (_) {}
  throw new Error(`Falta «${nombre}». Instálalo con: cd test/real && npm install`);
}

/** `sinRed`: solo llega a 127.0.0.1 (sin proxy y con el resto de hosts sin resolver). Para pruebas con service worker:
 *  sus peticiones no pasan por ctx.route en todas las versiones de Playwright y no deben tocar producción. */
async function navegador({ sinRed = false } = {}) {
  const { chromium } = requerir('playwright');
  const px = process.env.HTTPS_PROXY || process.env.https_proxy;
  const opciones = sinRed ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] } : px ? { args: [`--proxy-server=${px}`, '--proxy-bypass-list=<-loopback>;localhost;127.0.0.1'] } : {};   // <-loopback>: Chromium reciente envía localhost al proxy si no se excluye así
  if (process.env.CHROMIUM_PATH) opciones.executablePath = process.env.CHROMIUM_PATH;   // navegador ya instalado (otra versión de Playwright)
  const b = await chromium.launch(opciones);
  // Las pruebas de siempre abren las vistas de siempre: la app v3 (lurveta-v3app.js) se apaga con lv3app=0
  // salvo que la prueba la pida (test/real/v3app.js pone lv3app=1).
  const nuevo = b.newContext.bind(b);
  b.newContext = async (...a) => { const c = await nuevo(...a); await c.addInitScript(() => { try { if (localStorage.getItem('lv3app') === null) localStorage.setItem('lv3app', '0'); } catch (_) {} });
    // Los íconos se sirven locales: ionicons los pide sin .catch y un corte de unpkg acababa en «Failed to fetch». Las rutas de cada prueba mandan sobre esta.
    if (!sinRed) await c.route(/^https:\/\/unpkg\.com\/ionicons@[^/]+\/dist\/ionicons\/svg\/[\w-]+\.svg$/, r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' }));
    return c; };
  return b;
}

function contador(titulo) {
  let ok = 0, mal = 0;
  console.log(`\n${titulo}`);
  return {
    seccion: s => console.log(`\n${s}`),
    prueba(nombre, cond, detalle = '') { cond ? ok++ : mal++; console.log(`  ${cond ? '✓' : '✗'} ${nombre}${!cond && detalle ? `\n      → ${String(detalle).slice(0, 400)}` : ''}`); return !!cond; },
    fin() { console.log(`\n${ok} bien · ${mal} mal`); return mal; },
  };
}

// Playwright 1.48 inyecta la desactivación de workers también en marcos sandbox.
function esErrorSandboxPlaywright(error) {
  return /serviceWorker.*Service worker is disabled because the context is sandboxed and lacks the 'allow-same-origin' flag/.test(error.message)
    && /at <anonymous>/.test(error.stack || '');
}

// En vez de page.waitForFunction: con la CSP de las páginas (sin 'unsafe-eval') falla en algunas versiones de Playwright
const hasta = async (p, fn, ms = 8000) => { for (const fin = Date.now() + ms; ;) { if (await p.evaluate(fn)) return; if (Date.now() > fin) throw new Error('tiempo agotado esperando: ' + fn); await new Promise(r => setTimeout(r, 100)); } };

module.exports = { hasta, servir, servirRaiz, requerir, navegador, contador, esErrorSandboxPlaywright, PUBLIC };
