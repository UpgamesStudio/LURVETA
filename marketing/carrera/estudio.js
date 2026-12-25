// Abre el juego en Chromium con el reloj y el azar bajo control: cada toma sale igual siempre.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '../..');
const TIPOS = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', glb: 'model/gltf-binary', svg: 'image/svg+xml', woff2: 'font/woff2' };
module.exports = async function estudio({ ancho, alto, w = 1080, h = 1920, calidad = 3 }) {
  const srv = http.createServer((q, r) => {
    let f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
    if (f.endsWith('/monoplaza/tools/trailer.js')) f = path.join(__dirname, 'toma.js');
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    // sin MSAA: cada cuadro suma varias imágenes desplazadas menos de un píxel, que ya suavizan los bordes
    if (f.endsWith('/monoplaza/js/main.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(fs.readFileSync(f, 'utf8').replace('samples: 2 }', 'samples: 0 }')); }
    // un píxel no válido se extiende por el resplandor y apaga media imagen: se corta antes
    if (f.endsWith('/LuminosityHighPassShader.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(fs.readFileSync(f, 'utf8').replace('float v = luminance', 'if (!(dot(texel.rgb, vec3(1.)) < 1e4) || !(dot(texel.rgb, vec3(1.)) >= 0.)) texel = vec4(0., 0., 0., 1.);\n\t\t\tfloat v = luminance')); }
    // esa valla anuncia un servicio que ya no existe
    if (f.endsWith('/render/escenario.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(fs.readFileSync(f, 'utf8').replace("'LURVETA LIVE', 'Transmite tus carreras'", "'LURVETA RACING', 'Corre en tu navegador'")); }
    r.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
  const p = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(0);
  p.on('pageerror', e => console.log('error de página:', e.message));
  await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await p.addInitScript(cal => {
    const real = performance.now.bind(performance), v = window.__virtual = { t: 0, cbs: [], fijo: false };
    performance.now = () => v.fijo ? v.t * 1000 : real();
    window.requestAnimationFrame = f => v.cbs.push(f); window.cancelAnimationFrame = () => {};
    window.__paso = dt => { if (!v.fijo) { v.t = real() / 1000; v.fijo = true; } v.t += dt; const l = v.cbs; v.cbs = []; for (const f of l) f(v.t * 1000); };
    let s = 1; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.__semilla = n => { s = n; };
    localStorage.setItem('apexgp.v1', JSON.stringify({ ajustes: { calidad: String(cal), fps: false, ambiente: false, radio: false, fpsLibres: true, resDinamica: false, volumen: 0, halo: true, desenfoque: false } }));
  }, calidad);
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/monoplaza/index.html?trailer&w=${w}&h=${h}`);
  while (!await p.evaluate(() => { if (!window.__listo) for (const f of __virtual.cbs.splice(0)) f(performance.now()); return !!window.__listo; })) await p.waitForTimeout(40);
  return { p, cerrar: async () => { await nav.close(); srv.close(); } };
};
