#!/usr/bin/env node
/**
 * Captura las pantallas reales de la app (public/biblioteca.html, v3) con proyectos de ejemplo propios y la API simulada:
 * no toca producción ni muestra obras de terceros. Uso: node capturar.js → capturas/*.webp (390×844 a 3×)
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { servirRaiz, navegador } = require('../../test/real/util');
const OUT = path.join(__dirname, 'capturas'), API = 'https://api.lurveta.com', ARTE = path.join(__dirname, '../../public/portada/v3');
const espera = ms => new Promise(r => setTimeout(r, ms));
const hace = d => new Date(Date.now() - d * 864e5).toISOString(), ID = n => String(n).padStart(24, '0'), img = n => `https://res.cloudinary.com/demo/image/upload/${n}.webp`;
const it = (n, title, category, arte, usuario, description, size) => ({ _id: ID(n), title, category, usuario, image: img(arte), images: [img(arte)], link: 'lurveta:alojado', status: 'aprobado', linkStatus: 'online',
  createdAt: hace(n), description, extraData: { size, plataforma: 'Android' } });
const ITEMS = [
  it(1, 'Ceniza', 'Juego', 'ceniza', 'marea', 'Un viaje en silencio por un mundo que se apaga. Camina, escucha y decide qué salvar antes de que caiga la última luz.', '412 MB'),
  it(2, 'Órbita', 'Juego', 'orbita', 'marea', 'Puzles de gravedad entre lunas.', '180 MB'),
  it(3, 'Pulso', 'Apps', 'pulso', 'norte', 'Crea música con las manos.', '64 MB'),
  it(4, 'Forja', 'Mod', 'forja', 'norte', 'Nueva luz para tus mundos.', '95 MB'),
  it(5, 'Última luz', 'Juego', 'portada', 'marea', 'Una noche, una torre, una promesa.', '320 MB'),
  { ...it(6, 'Cómo pinté el cielo de Ceniza', 'Video', 'ceniza', 'marea', 'Proceso de arte.', ''), link: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
  { ...it(7, 'Diseñar una luna', 'Video', 'orbita', 'marea', 'Tutorial.', ''), link: 'https://www.youtube.com/watch?v=bbbbbbbbbbb' },
  { ...it(8, 'Sonido desde cero', 'Video', 'pulso', 'norte', 'Tutorial.', ''), link: 'https://www.youtube.com/watch?v=ccccccccccc' }];
const blog = (i, titulo, resumen, arte, b, u) => ({ id: `e${i}`, blogId: `b${i}`, titulo, resumen, portada: img(arte), url: `https://lurveta.com/b/x/e/${i}`, blog: b, usuario: u, fecha: hace(i), etiquetas: ['proceso'] });
const BLOGS = [blog(1, 'La luz que no se ve', 'Cómo una sola lámpara cambió todo nuestro juego.', 'portada', 'Cuaderno de marea', 'marea'), blog(2, 'Escribir mundos pequeños', 'Menos mapa, más historia.', 'orbita', 'Cuaderno de marea', 'marea'),
  blog(3, 'Componer con ruido', 'Apuntes de un estudio casero.', 'pulso', 'Norte', 'norte'), blog(4, 'Diario de una forja', 'Semana doce.', 'forja', 'Norte', 'norte')];

/** La app en un teléfono con los datos de ejemplo. `extra(ruta)` responde lo que otra toma necesite (../plataforma). */
async function abrir(extra = () => null) {
  const web = await servirRaiz(), b = await navegador();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO' });
  await ctx.addInitScript(() => { try {
    const v = { v: 'T9.3-P4.8', f: new Date().toISOString() };
    for (const [k, x] of Object.entries({ lv3app: '1', upgames_tutorial_done: '1', ug_onb_hecho: '1', token: 'x'.repeat(40), user_admin: 'marea', ug_legal_inv: JSON.stringify(v), ug_legal_ses: JSON.stringify({ ...v, u: 'marea', s: '*' }) })) localStorage.setItem(k, x);
  } catch (_) {} });
  await ctx.route('**/*', r => {
    const u = r.request().url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (U.hostname === 'res.cloudinary.com') { const f = path.join(ARTE, path.basename(ruta)); return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: 'image/webp', body: fs.readFileSync(f) }) : r.abort(); }
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(U.hostname) || (U.hostname === 'unpkg.com' && ruta.startsWith('/ionicons'))) return r.continue();
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    if (propio && !local) return r.continue();
    if (U.origin !== API && !local) return r.abort();
    const json = d => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d), headers: cors });
    const e = extra(ruta); if (e) return json(e);
    if (ruta === '/items') return json(ITEMS);
    if (ruta === '/items/user/marea') return json(ITEMS.filter(x => x.usuario === 'marea'));
    if (/^\/items\/[a-f\d]{24}$/.test(ruta)) return json(ITEMS.find(x => x._id === ruta.slice(7)) || {});
    if (ruta === '/blogs/descubrir') return json({ success: true, secciones: { destacadas: [BLOGS[0]], recientes: BLOGS, populares: [], nexus: [], siguiendo: [] } });
    if (ruta === '/nexus/chat') return json({ ok: true, texto: 'Tu ficha ya es clara. Para que más personas se detengan: abre con una captura de la escena más luminosa, cuenta en una frase qué se siente al jugar y sube un video corto.', items: [] });
    if (ruta === '/monedas/saldo') return json({ success: true, upcoins: { total: 0 } });
    if (ruta.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, version: 'T9.3-P4.8' });
    if (ruta.startsWith('/colecciones/usuario')) return json({ colecciones: [] });
    if (ruta.startsWith('/usuarios/verifica-seguimiento')) return json({ estaSiguiendo: false });
    return json([]);
  });
  return { web, b, ctx };
}
module.exports = { abrir };

if (require.main === module) (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { web, b, ctx } = await abrir(), p = await ctx.newPage();
  p.on('pageerror', e => console.warn('página:', e.message));
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(3500);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  const foto = async n => { await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('#v3app'), 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(' · 0 vistas', ''); }); await p.evaluate(() => document.fonts.ready); await espera(1500); const f = path.join(OUT, n + '.png'); await p.screenshot({ path: f }); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-c:v', 'libwebp', '-quality', '92', f.replace('.png', '.webp')]); fs.unlinkSync(f); console.log(n); };
  const ir = async s => { await p.evaluate(s => window.LurvetaV3.ir(s), s); await espera(1200); };
  await p.locator('#v3-banner [data-a="banner-cerrar"]').click().catch(() => {});
  await ir('explore');
  await p.evaluate(() => document.querySelector('#v3app main [data-a="abrir"]').click()); await espera(1500); await foto('ficha');
  await ir('blog'); await foto('blog');
  await ir('video'); await foto('video');
  await ir('home'); await p.fill('#nx-home', '¿Cómo mejoro la ficha de mi juego?'); await p.press('#nx-home', 'Enter'); await espera(4000); await foto('nexa');
  await ir('home'); await p.evaluate(() => document.querySelector('#v3app [data-a="publicar"]')?.click()); await foto('publicar');
  await b.close(); web.cerrar();
})();
