#!/usr/bin/env node
/**
 * Rediseño Liquid Glass (prototipo aprobado) · Biblioteca principal, ficha, física de tarjetas y continuidad
 * tarjeta ↔ ficha, en un navegador real.
 * API simulada (catálogo, favoritos, cuenta); no toca producción. Comprueba comportamiento, no solo presencia:
 * Destacados por valoración real, filtros en el sitio, gestos táctiles (CDP), trayectoria de la transición fotograma
 * a fotograma, restauración de desplazamiento, fallos de red y actualización desde la versión anterior en caché.
 * Uso: node test/real/rediseno02.js   (CAPTURAS=dir guarda capturas; VIDEO=dir graba la transición)
 */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { execSync } = require('child_process');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', REPO = path.join(__dirname, '..', '..');
const ANTERIOR = 'c1ad39c4f00848a285e9cd1e2d487cbef267a803';   // main antes del Rediseño 02
const CAPT = process.env.CAPTURAS, VIDEO = process.env.VIDEO;
const espera = ms => new Promise(r => setTimeout(r, ms));
const DIA = 864e5, hace = d => new Date(Date.now() - d * DIA).toISOString();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const it = (n, category, o = {}) => ({ _id: String(n).padStart(24, '0'), title: `Pub ${n} ${category}`, category, usuario: 'creador', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`,
  link: 'https://www.mediafire.com/file/x/y.zip', status: 'aprobado', linkStatus: 'online', descargasEfectivas: n, descargasSemana: 0, createdAt: hace(100 + n), ...o });
const ITEMS = [
  it(1, 'Juego', { descargasSemana: 5, createdAt: hace(2), resenas: { n: 3, promedio: 4.5 } }), it(2, 'Juego', { descargasSemana: 9, createdAt: hace(50) }),
  it(3, 'Juego', { descargasSemana: 2, createdAt: hace(1) }), it(4, 'Juego', { createdAt: hace(5) }),
  it(5, 'Mod', { descargasSemana: 7, createdAt: hace(3), resenas: { n: 1, promedio: 5 } }), it(6, 'Mod', { createdAt: hace(60), linkStatus: 'caido' }),
  it(7, 'Apps', { descargasSemana: 4, createdAt: hace(4) }), it(8, 'Apps', { createdAt: hace(70) }),
  it(9, 'Software', { descargasSemana: 1, createdAt: hace(6) }), it(10, 'Software', { image: 'https://res.cloudinary.com/demo/image/upload/rota.jpg', createdAt: hace(7) }),
  it(11, 'Ajustes', { descargasSemana: 3, createdAt: hace(8) }), it(12, 'Optimizacion', { createdAt: hace(9) }),
  it(13, 'Video', { link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', createdAt: hace(1) }), it(14, 'Juego', { createdAt: hace(90) }),
];
const ID = n => String(n).padStart(24, '0');
const TOP = [...ITEMS].filter(i => i.category !== 'Video' && i.descargasSemana > 0).sort((a, b) => b.descargasSemana - a.descargasSemana).map(i => i._id);
const NUEVOS = [...ITEMS].filter(i => i.category !== 'Video' && Date.now() - new Date(i.createdAt) < 45 * DIA).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(i => i._id);
// Destacados: primero las publicaciones con reseñas (valoración bayesiana), luego lo más descargado de la semana; sin repetir, 6 como máximo
const VALOR = i => i.resenas && i.resenas.n ? (i.resenas.promedio * i.resenas.n + 3.5 * 5) / (i.resenas.n + 5) : 0;
const DEST = [...new Set([...ITEMS.filter(i => i.category !== 'Video' && i.resenas).sort((a, b) => VALOR(b) - VALOR(a)).map(i => i._id), ...TOP])].slice(0, 6);
const FRESCOS = NUEVOS.filter(id => !DEST.includes(id));

async function abrir(b, web, vp, o = {}) {
  const op = { sesion: false, items: ITEMS, itemsStatus: 200, favFalla: false, cuenta: 'personal', modo: 'oscuro', reducido: false, sinWAAPI: false, tactil: vp.width < 600, ...o };
  const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', reducedMotion: op.reducido ? 'reduce' : 'no-preference', ...(op.tactil ? { isMobile: true, hasTouch: true } : {}), ...(op.video ? { recordVideo: { dir: op.video, size: vp } } : {}) });
  await ctx.addInitScript(([s, modo, sinWAAPI]) => {
    try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('lv3app', '0');   /* vistas de siempre (la app v3 se prueba en v3app.js) */ localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('ug_modo', modo);
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); }
    } catch (_) {}
    if (sinWAAPI) delete Element.prototype.animate;
  }, [op.sesion, op.modo, op.sinWAAPI]);
  const visto = { favAdd: 0, favs: [] };
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API || local ? ruta : null;
    const j = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (U.hostname === 'unpkg.com' && /\/svg\//.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
    if (U.hostname === 'res.cloudinary.com') return /rota/.test(ruta) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    if (api === null) return propio || U.hostname === 'unpkg.com' ? r.continue() : r.abort();
    if (q.method() === 'OPTIONS') return j({}, 204);
    if (api === '/search/query') { const t = (U.searchParams.get('q') || '').toLowerCase(), c = U.searchParams.get('categoria'); return j({ success: true, items: op.items.filter(i => i.title.toLowerCase().includes(t) && (!c || i.category === c)) }); }
    if (api === '/items') return op.itemsStatus === 200 ? j(op.items) : j({ error: 'caído' }, op.itemsStatus);
    if (api === '/favoritos/add') { visto.favAdd++; if (op.favFalla) return j({ error: 'x' }, 500); visto.favs.push(JSON.parse(q.postData() || '{}').itemId); return j({ success: true }); }
    if (api === '/favoritos/remove') { visto.favs = []; return j({ success: true }); }
    if (api.startsWith('/favoritos/')) return op.favFalla ? j({ error: 'x' }, 500) : j(visto.favs.map(_id => ({ _id })));
    if (api.startsWith('/business/me')) return j({ success: true, modo: op.cuenta, rev: 1, workspace: op.cuenta === 'business' ? { id: 'ws' } : null, espacios: [], invitaciones: 0 });
    if (api.startsWith('/colecciones/')) return j({ success: true, colecciones: [] });
    return j([]);
  });
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e) && e.message !== 'undefined') errores.push(`${e.message} ${String(e.stack || '').split('\n')[1]}`); });   // 'undefined': rechazo de un tercero abortado por la prueba (igual que en nexa.js)
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errores.push('consola: ' + m.text().slice(0, 160)); });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' });
  if (op.items.length && op.itemsStatus === 200) await p.waitForSelector('#output .r2-card', { timeout: 15000 }).catch(() => {}); else await espera(2500);
  await p.evaluate(() => { document.getElementById('preloader')?.remove(); document.querySelectorAll('#onboarding-modal, .btut, #tutorial-overlay').forEach(m => m.remove()); });
  await espera(700);
  return { ctx, p, errores, visto };
}
// Transición: una sola capa (#r2-viaje) que se transforma de tarjeta a ficha; «anim»: animaciones de esa transición en curso
const estado = p => p.evaluate(() => ({ abierta: document.getElementById('detail-sheet').classList.contains('open'), clones: document.querySelectorAll('#r2-viaje').length, ocultas: document.querySelectorAll('.r2-origen').length,
  anim: document.getAnimations().filter(a => a.id === 'r2' && a.playState !== 'finished').length, y: Math.round(scrollY), titulo: document.getElementById('ds-title')?.textContent.trim(), id: new URL(location.href).searchParams.get('id'), overflow: document.body.style.overflow }));
/** Estado una vez asentada la transición (sin clones en vuelo): evita depender de un tiempo fijo en máquinas lentas. */
const asentado = async p => { await p.waitForFunction(() => !document.querySelector('#r2-viaje'), null, { timeout: 4000 }).catch(() => {}); await espera(120); return estado(p); };
/** Vigila la ficha fotograma a fotograma: cerrada y ya sin la capa que viaja, no debe verse ni un fotograma en pantalla
 *  (antes, al terminar el cierre animado, la ficha entera reaparecía y bajaba deslizándose sobre la biblioteca). */
const vigilarHoja = p => p.evaluate(() => { window.__hoja = []; (function f() { const s = document.getElementById('detail-sheet'), r = s.getBoundingClientRect(), cs = getComputedStyle(s);
  __hoja.push({ abierta: s.classList.contains('open'), viaje: !!document.querySelector('#r2-viaje'), cerrando: s.classList.contains('r2-cerrando'), top: Math.round(r.top), bottom: Math.round(r.bottom), vis: cs.visibility, op: +cs.opacity });
  if (__hoja.length < 240) requestAnimationFrame(f); })(); });
const hojaReaparece = p => p.evaluate(() => { const h = window.__hoja || [], v = h.filter(x => !x.abierta && !x.viaje && !x.cerrando && x.vis !== 'hidden' && x.op > 0 && x.top < innerHeight - 1 && x.bottom > 0);
  return { fotogramas: h.length, visibles: v.length, primeros: v.slice(0, 3) }; });
const centro = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
/** Gesto táctil real por CDP: de (x,y) a (x+dx,y+dy) en `pasos`, manteniendo `mantener` ms antes de soltar. */
async function gesto(p, x, y, dx, dy, { pasos = 8, mantener = 0 } = {}) {
  const cdp = await p.context().newCDPSession(p), pt = (a, b) => [{ x: a, y: b, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) });
  for (let i = 1; i <= pasos && (dx || dy); i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + dx * i / pasos, y + dy * i / pasos) }); await espera(16); }
  if (mantener) await espera(mantener);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

(async () => {
  const C = contador('Rediseño 02 · biblioteca principal, física y continuidad cinética');
  const web = await servirRaiz(), b = await navegador(), errores = [];
  const MOVIL = { width: 390, height: 844 }, PC = { width: 1280, height: 800 };
  const foto = async (p, n) => { if (CAPT) { fs.mkdirSync(CAPT, { recursive: true }); await p.screenshot({ path: path.join(CAPT, n + '.png') }); } };
  const bloque = async (nombre, fn) => { C.seccion(nombre); try { await fn(); } catch (e) { C.prueba(`ejecución de «${nombre}»`, false, String(e.message).split('\n').slice(0, 12).join(' ⏎ ')); } };

  await bloque('Portada: cabecera, banner, categorías y secciones (móvil, invitado)', async () => {
    const v = await abrir(b, web, MOVIL); const p = v.p;
    const d = await p.evaluate(() => {
      const vis = s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth + 1 && getComputedStyle(e).visibility !== 'hidden'; };
      const cs = getComputedStyle(document.getElementById('app-header'));
      return { marca: vis('#app-header .hdr-logo'), lupa: vis('#lv-search-toggle'), avatar: vis('#r2-avatar'), fondo: cs.backgroundImage + '|' + cs.backgroundColor + '|' + cs.boxShadow,
        h1: document.querySelector('#r2-banner h2')?.innerText.replace(/\s+/g, ' ').trim(), chip: document.querySelector('#r2-banner .r2-chip')?.textContent.trim(), cta: vis('.v3-tabs [data-v3-tab="explorar"]'), puntos: document.querySelectorAll('#r2-banner .r2-punto').length, arte: document.getElementById('r2-arte-img')?.naturalWidth,
        carrusel: getComputedStyle(document.getElementById('hero-carousel') || document.body).display, bannerAlto: document.getElementById('r2-banner').getBoundingClientRect().height,
        cats: [...document.querySelectorAll('#r2-cats .r2-cat')].map(c => c.textContent.trim()), activa: document.querySelectorAll('#r2-cats .r2-cat.active').length,
        nav: [...document.querySelectorAll('#bottom-nav .nav-tab')].map(x => x.querySelector('span')?.textContent.trim()),
        top: [...document.querySelectorAll('.r2-sec-dest .r2-card')].map(c => [c.dataset.id, c.querySelector('.r2-rank')?.textContent, c.querySelector('.r2-val:not(.r2-sin)')?.textContent.trim() || '']),
        topTitulo: document.querySelector('.r2-sec-dest h2')?.textContent, nuevos: [...document.querySelectorAll('.r2-sec-nuevos .r2-card')].map(c => c.dataset.id),
        rec: [...document.querySelectorAll('.r2-sec-rec .r2-card')].map(c => c.dataset.id), secs: [...document.querySelectorAll('#output .r2-sec h2, #output .r2-cat-h h2')].map(h => h.textContent),
        rota: document.querySelector(`.r2-card[data-id="${'10'.padStart(24, '0')}"] img`)?.src.slice(0, 10), modo: !!document.querySelector('#r2-banner #ug-modo-btn'), intro: !!document.querySelector('.lv-home-intro') };
    });
    C.prueba('cabecera: marca, lupa y avatar visibles dentro de la pantalla', d.marca && d.lupa && d.avatar, JSON.stringify(d));
    C.prueba('cabecera sin barra: solo el nombre y los botones flotando', /^none\|rgba\(0, 0, 0, 0\)\|none$/.test(d.fondo), d.fondo);
    C.prueba('Inicio del rediseño v3: saludo, «¿Qué quieres descubrir hoy?», pestaña «Explorar» visible; sin el carrusel anterior', d.h1 === '¿Qué quieres descubrir hoy?' && /^(Hola|Buen)/.test(d.chip) && d.cta && d.puntos === 4 && d.carrusel === 'none' && d.bannerAlto >= 220 && d.bannerAlto <= 560, JSON.stringify(d));
    C.prueba('cinco categorías reales y ninguna marcada al entrar', JSON.stringify(d.cats) === JSON.stringify(['Juegos', 'Apps', 'Mods', 'Software', 'Recursos']) && d.activa === 0, JSON.stringify(d.cats));
    C.prueba('menú inferior intacto: Inicio · Videos · Nexa · Blogs · Perfil', JSON.stringify(d.nav) === JSON.stringify(['Inicio', 'Videos', 'Nexa', 'Blogs', 'Perfil']), JSON.stringify(d.nav));
    C.prueba('«Destacados»: primero lo mejor valorado con reseñas reales y después lo más descargado, sin puestos inventados', d.topTitulo === 'Destacados' && JSON.stringify(d.top.map(t => t[0])) === JSON.stringify(DEST) && d.top.every(t => !t[1]), JSON.stringify(d.top));
    C.prueba('valoración solo donde hay reseñas reales (4,5 con 3 · 5,0 con 1)', d.top.filter(t => t[2]).length === 2 && /4,5\s*\(3\)/.test(d.top.find(t => t[0] === ID(1))[2]) && /5,0\s*\(1\)/.test(d.top.find(t => t[0] === ID(5))[2]), JSON.stringify(d.top));
    C.prueba('«Nuevos lanzamientos»: los de menos de 45 días, del más reciente al más antiguo, sin repetir Destacados', JSON.stringify(d.nuevos) === JSON.stringify(FRESCOS.slice(0, 12)), JSON.stringify(d.nuevos));
    C.prueba('«Recomendados para ti» y «Catálogo general» en el orden del prototipo, sin repetir publicaciones de las secciones de arriba', JSON.stringify(d.secs) === JSON.stringify(['Destacados', 'Nuevos lanzamientos', 'Recomendados para ti', 'Catálogo general']) && d.rec.length >= 2 && d.rec.every(id => !DEST.includes(id) && !FRESCOS.includes(id)), JSON.stringify({ secs: d.secs, rec: d.rec }));
    // En v3 las tarjetas son más anchas: la portada rota puede quedar fuera de pantalla y cargarse (diferida) al llegar a ella
    const rota = await p.evaluate(async id => { const c = document.querySelector(`.r2-card[data-id="${id}"]`); if (!c) return null; c.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      for (let i = 0; i < 40; i++) { const s = c.querySelector('img')?.src || ''; if (s.startsWith('data:image')) break; await new Promise(r => setTimeout(r, 100)); } return c.querySelector('img')?.src.slice(0, 10); }, '10'.padStart(24, '0'));
    await p.evaluate(() => scrollTo({ top: 0, left: 0, behavior: 'instant' }));
    C.prueba('portada rota: se sustituye por el marcador, sin icono roto', rota === 'data:image', String(rota));
    C.prueba('el interruptor claro/oscuro se conserva (ahora en el banner)', d.modo && !d.intro);
    await foto(p, 'r2-inicio-movil-oscuro');

    // Categorías: en el sitio, sin recargar ni saltar
    let nav = 0; p.on('framenavigated', f => { if (f === p.mainFrame()) nav++; });
    await p.evaluate(() => scrollTo({ top: 120, behavior: 'instant' })); await espera(200);
    await p.locator('.r2-cat[data-cat="Juego"]').tap(); await espera(500);
    let c = await p.evaluate(() => ({ y: Math.round(scrollY), on: document.querySelector('.r2-cat[data-cat="Juego"]').getAttribute('aria-pressed'), ids: [...new Set([...document.querySelectorAll('#output [data-id]')].map(e => e.closest('.r2-card, .game-tile')?.dataset.id))].filter(Boolean),
      cats: [...new Set([...document.querySelectorAll('#output .r2-card, #output .game-tile')].map(e => todosLosItems.find(i => i._id === e.dataset.id)?.category))] }));
    C.prueba('«Juegos»: solo juegos, marcada, sin recarga y sin mover la página', c.on === 'true' && JSON.stringify(c.cats) === '["Juego"]' && nav === 0 && Math.abs(c.y - 120) <= 2, JSON.stringify(c));
    const alcanzables = new Set(c.ids);
    for (const cat of ['Apps', 'Mod', 'Software', 'Recursos']) { await p.locator(`.r2-cat[data-cat="${cat}"]`).tap(); await espera(350); (await p.$$eval('#output .r2-card, #output .game-tile', es => es.map(e => e.dataset.id))).forEach(i => alcanzables.add(i)); }
    const rec = await p.$$eval('#output .game-tile', es => [...new Set(es.map(e => todosLosItems.find(i => i._id === e.dataset.id)?.category))].sort());
    C.prueba('«Recursos» reúne Herramientas (Ajustes) y Optimización', JSON.stringify(rec) === '["Ajustes","Optimizacion"]', JSON.stringify(rec));
    C.prueba('ningún contenido queda inaccesible: las cinco categorías cubren todo lo que no es video', ITEMS.filter(i => i.category !== 'Video').every(i => alcanzables.has(i._id)), `${alcanzables.size}`);
    await p.locator('.r2-cat[data-cat="Recursos"]').tap(); await espera(350);
    C.prueba('tocar la categoría activa la desmarca y vuelve la portada completa', await p.evaluate(() => !document.querySelector('.r2-cat.active') && document.querySelectorAll('.r2-sec-dest .r2-card').length > 0));

    // Explorar y «Ver todo»
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await espera(200);
    await p.locator('.v3-tabs [data-v3-tab="explorar"]').tap(); await espera(700);
    let e = await p.evaluate(() => ({ modo: document.body.classList.contains('r2-explora'), banner: getComputedStyle(document.getElementById('r2-banner')).display, chips: getComputedStyle(document.getElementById('category-row')).display, n: document.querySelectorAll('#output .game-tile').length, secs: document.querySelectorAll('.r2-sec').length }));
    C.prueba('la pestaña «Explorar» abre el catálogo completo con sus filtros', e.modo && e.banner === 'none' && e.chips !== 'none' && e.n === ITEMS.filter(i => i.category !== 'Video').length && e.secs === 0, JSON.stringify(e));
    await p.locator('#category-row .chip[data-cat="Video"]').tap(); await espera(500);
    C.prueba('los videos siguen accesibles desde Explorar (filtro «Videos»: su feed o sus tarjetas)', await p.evaluate(id => document.documentElement.classList.contains('ugv-abierto') || [...document.querySelectorAll('#output [data-id]')].some(x => x.dataset.id === id), ID(13)));
    await p.evaluate(() => { if (document.documentElement.classList.contains('ugv-abierto')) window.UGVideos.cerrar(); }); await espera(400);
    await foto(p, 'r2-explorar-movil');
    await p.locator('#bottom-nav .nav-tab[data-tab="main"]').tap(); await espera(600);
    C.prueba('«Inicio» devuelve la portada', await p.evaluate(() => !document.body.classList.contains('r2-explora') && getComputedStyle(document.getElementById('r2-banner')).display !== 'none' && document.querySelectorAll('.r2-sec').length === 3));
    await p.locator('.r2-sec-dest .r2-vertodo').tap(); await espera(700);
    const orden = await p.$$eval('#output .game-tile', es => es.map(x => x.dataset.id));
    const esperado = ITEMS.filter(i => i.category !== 'Video').sort((a, b) => (VALOR(b) * 1e9 + b.descargasEfectivas) - (VALOR(a) * 1e9 + a.descargasEfectivas)).map(i => i._id);
    C.prueba('«Ver todo» de Destacados lleva al catálogo ordenado por valoración real (y descargas)', JSON.stringify(orden) === JSON.stringify(esperado), JSON.stringify(orden));
    await p.locator('#bottom-nav .nav-tab[data-tab="main"]').tap(); await espera(500);
    await p.locator('.r2-sec-nuevos .r2-vertodo').tap(); await espera(700);
    const ordenN = await p.$$eval('#output .game-tile', es => es.map(x => +new Date(todosLosItems.find(i => i._id === x.dataset.id).createdAt)));
    C.prueba('«Ver todo» de Nuevos lleva al catálogo del más reciente al más antiguo', ordenN.length > 3 && ordenN.every((n, i) => !i || ordenN[i - 1] >= n), JSON.stringify(ordenN.length));
    await p.locator('#bottom-nav .nav-tab[data-tab="main"]').tap(); await espera(1400);   // el desplazamiento suave al inicio cierra el buscador: se espera a que termine

    // Búsqueda
    await p.locator('#lv-search-toggle').tap(); await espera(450);
    const sb = await p.evaluate(() => { const g = document.getElementById('lv-universal-search'), r = g.getBoundingClientRect(); return { abierta: g.open, dentro: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, anim: getComputedStyle(g).animationName, foco: g.contains(document.activeElement) && document.activeElement.tagName }; });
    C.prueba('la lupa despliega el buscador con transición, dentro de la pantalla y con el foco en el campo', sb.abierta && sb.dentro && sb.anim === 'lv-dialog-in' && sb.foco === 'INPUT', JSON.stringify(sb));
    await p.locator('#lv-universal-search input').fill('Pub 7'); await espera(900);
    const res = await p.$$eval('#lv-universal-search .lv-nav-results .lv-nav-action span', es => es.map(x => x.textContent));
    C.prueba('buscar «Pub 7» devuelve esa publicación', res.includes('Pub 7 Apps'), JSON.stringify(res));
    await p.locator('#lv-universal-search .lv-nav-results .lv-nav-action', { hasText: 'Ver todos en el catálogo' }).tap(); await espera(1300);
    const bus = await p.evaluate(() => ({ ids: [...document.querySelectorAll('#output .game-tile')].map(x => x.dataset.id), q: document.getElementById('buscador').value, secs: document.querySelectorAll('.r2-sec').length }));
    C.prueba('«Ver todos en el catálogo» deja solo los resultados reales en la biblioteca', bus.ids.length === 1 && bus.ids[0] === ID(7) && bus.q === 'Pub 7' && bus.secs === 0, JSON.stringify(bus));
    await p.evaluate(() => { const b2 = document.getElementById('buscador'); b2.value = ''; b2.dispatchEvent(new Event('input', { bubbles: true })); }); await espera(1100);
    C.prueba('al vaciar la búsqueda vuelve la portada', await p.evaluate(() => document.querySelectorAll('.r2-sec').length === 3));
    errores.push(...v.errores); await v.ctx.close();
  });

  await bloque('Anchos 320–1440, temas y solapes', async () => {
    for (const modo of ['oscuro', 'claro']) {
      const v = await abrir(b, web, MOVIL, { modo, sesion: true }); const p = v.p;
      for (const [w, h] of [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [844, 390], [1280, 800], [1440, 900]]) {
        await p.setViewportSize({ width: w, height: h }); await espera(350);
        const r = await p.evaluate(() => {
          const caja = e => e.getBoundingClientRect(), dentro = e => { const r = caja(e); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; };
          const cab = [...document.querySelectorAll('#app-header > *')].filter(e => { const r = caja(e), cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0' && cs.position !== 'absolute'; });
          const solape = cab.some((a, i) => cab.slice(i + 1).some(b2 => { const x = caja(a), y = caja(b2); return x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; }));
          const cta = document.querySelector('.v3-tabs [data-v3-tab="explorar"]'); cta.scrollIntoView({ block: 'center', behavior: 'instant' }); const rc = caja(cta), encima = document.elementFromPoint(rc.left + rc.width / 2, rc.top + rc.height / 2);
          const h1 = caja(document.querySelector('#r2-banner h2')), bn = caja(document.getElementById('r2-banner'));
          return { desborde: document.documentElement.scrollWidth - innerWidth, cab: cab.every(dentro), solape, cats: (() => { const fila = document.getElementById('r2-cats'), desliza = fila.scrollWidth > fila.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(fila).overflowX); return dentro(fila) && [...document.querySelectorAll('.r2-cat')].every(c => dentro(c) || desliza); })(), cta: cta.contains(encima), h1: h1.right <= bn.right + 1 && h1.bottom <= bn.bottom + 1,
            nav: dentro(document.getElementById('bottom-nav')), tarjeta: caja(document.querySelector('.r2-card-dest')).width };
        });
        C.prueba(`${w}×${h} ${modo}: sin desborde horizontal, cabecera sin solapes, categorías (visibles o deslizables) y pestaña «Explorar» accesibles`, r.desborde <= 0 && r.cab && !r.solape && r.cats && r.cta && r.h1 && r.nav && r.tarjeta > 150, JSON.stringify(r));
        if ([320, 390, 768, 1280].includes(w)) await foto(p, `r2-${w}-${modo}`);
      }
      // El botón es de cristal: su fondo real es el tinte (primera parada del degradado) sobre el fondo de la portada
      const con = await p.evaluate(() => { const rgba = c => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
        const lum = m => { const v = m.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        const b2 = document.querySelector('.v3-tabs [data-v3-tab="explorar"]'), cs = getComputedStyle(b2), fondo = rgba(getComputedStyle(document.body).getPropertyValue('--r2-bg').trim().replace(/^#(..)(..)(..)$/, (_, r, g, b) => `rgb(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)})`));
        const capa = rgba((cs.backgroundImage.match(/rgba?\([^)]+\)/) || [cs.backgroundColor])[0]), mezcla = fondo.map((v, i) => i < 3 ? v * (1 - capa[3]) + capa[i] * capa[3] : 1);
        const a = lum(rgba(cs.color)), f = lum(mezcla); return (Math.max(a, f) + .05) / (Math.min(a, f) + .05); });
      C.prueba(`${modo}: contraste de la pestaña «Explorar» ≥ 4,5:1`, con >= 4.5, con.toFixed(2));
      errores.push(...v.errores); await v.ctx.close();
    }
  });

  await bloque('Continuidad cinética tarjeta → ficha → tarjeta (móvil)', async () => {
    const v = await abrir(b, web, MOVIL, { video: VIDEO }); const p = v.p;
    await p.locator('.r2-cat[data-cat="Juego"]').tap(); await espera(400);
    await p.evaluate(() => scrollTo({ top: 150, behavior: 'instant' })); await espera(250);
    const sel = '.r2-sec-dest .r2-card', id = await p.$eval(sel, c => c.dataset.id), y0 = await p.evaluate(() => Math.round(scrollY));
    // Registro fotograma a fotograma del contorno de la capa que viaja (tarjeta → ficha)
    await p.evaluate(() => { window.__tr = []; (function f() { const g = [...document.querySelectorAll('#r2-viaje .r2-vj-p')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0); const r = g.length ? { left: Math.min(...g.map(x => x.left)), top: Math.min(...g.map(x => x.top)), width: Math.max(...g.map(x => x.right)) - Math.min(...g.map(x => x.left)), height: Math.max(...g.map(x => x.bottom)) - Math.min(...g.map(x => x.top)) } : null; __tr.push({ t: performance.now(), g: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null }); if (__tr.length < 400) requestAnimationFrame(f); })(); });
    const c0 = await centro(p, sel + ' .r2-cover');
    await p.touchscreen.tap(c0.x - 40, c0.y - 10);
    await espera(120); const medio = await estado(p);
    await espera(900); const fin = await asentado(p);
    const tr = await p.evaluate(() => __tr.filter(f => f.g));
    const pasos = tr.map(f => f.g.join()), distintos = new Set(pasos).size;
    // Sin paradas intermedias: entre el primer y el último fotograma con clon no hay tramos largos sin movimiento
    let paro = 0, maxParo = 0; for (let i = 1; i < tr.length; i++) { if (pasos[i] === pasos[i - 1]) { paro += tr[i].t - tr[i - 1].t; maxParo = Math.max(maxParo, paro); } else paro = 0; }
    const dur = tr.length ? tr[tr.length - 1].t - tr[0].t : 0;
    C.prueba('al tocar: una sola transición en curso (una capa), con la tarjeta viajando y la de origen cedida a la ficha', medio.abierta && medio.clones === 1 && medio.anim > 0 && medio.ocultas === 1, JSON.stringify(medio));
    C.prueba('trayectoria continua: la tarjeta se transforma fotograma a fotograma, sin detenerse entre fases', distintos >= 8 && maxParo < 90 && dur > 250 && dur < 800, JSON.stringify({ fotogramas: tr.length, distintos, maxParo: Math.round(maxParo), dur: Math.round(dur) }));
    const crece = tr.filter(f => f.g).map(f => f.g[2]);
    C.prueba('compresión y rebote antes de expandirse: la capa arranca por debajo del tamaño de la tarjeta y lo supera en el rebote', crece.length > 4 && crece[0] < c0.w && Math.max(...crece.slice(0, Math.ceil(crece.length / 2))) > c0.w, JSON.stringify({ w: Math.round(c0.w), primeros: crece.slice(0, 6) }));
    C.prueba('entrada abierta: ficha de esa publicación, sin clones ni animaciones colgadas, y la URL lleva su id', fin.abierta && fin.clones === 0 && fin.anim === 0 && fin.titulo === ITEMS.find(i => i._id === id).title && fin.id === id, JSON.stringify(fin));
    const fd = await p.evaluate(() => ({ dl: getComputedStyle(document.getElementById('ds-download')).display, href: document.getElementById('ds-download').getAttribute('href'), fav: !!document.getElementById('ds-btn-fav'), cerrar: (() => { const c = document.getElementById('ds-close'), r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })() }));
    C.prueba('la ficha conserva sus funciones: descarga directa, favorito y cerrar tocable', fd.dl !== 'none' && /\/descargas\/[a-f0-9]{24}$/.test(fd.href) && fd.fav && fd.cerrar, JSON.stringify(fd));
    await foto(p, 'r2-ficha-abierta');
    await p.evaluate(() => { window.__tr = []; (function f() { const g = [...document.querySelectorAll('#r2-viaje .r2-vj-p')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0); const r = g.length ? { left: Math.min(...g.map(x => x.left)), top: Math.min(...g.map(x => x.top)), width: Math.max(...g.map(x => x.right)) - Math.min(...g.map(x => x.left)), height: Math.max(...g.map(x => x.bottom)) - Math.min(...g.map(x => x.top)) } : null; __tr.push({ t: performance.now(), g: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null }); if (__tr.length < 400) requestAnimationFrame(f); })(); });
    await vigilarHoja(p);
    await p.locator('#ds-close').tap(); await espera(120); const cm = await estado(p); await espera(800); const cf = await asentado(p);
    const trc = await p.evaluate(() => __tr.filter(f => f.g).map(f => f.g));
    await espera(700); const rep = await hojaReaparece(p);
    C.prueba('al terminar el cierre la ficha no reaparece ni se desliza sobre la biblioteca', rep.fotogramas > 20 && rep.visibles === 0, JSON.stringify(rep));
    const cFin = await centro(p, sel + ' .r2-cover'), ult = trc[trc.length - 1] || [];
    C.prueba('cierre inverso: la ficha vuelve a ser su tarjeta', !cm.abierta && cm.clones >= 1 && trc.length > 4 && Math.abs(ult[0] - (cFin.x - cFin.w / 2)) < 12 && Math.abs(ult[1] - (cFin.y - cFin.h / 2)) < 12, JSON.stringify({ cm, ult, cFin }));
    const sig = await p.evaluate(() => ({ cat: document.querySelector('.r2-cat.active')?.dataset.cat, tarjeta: getComputedStyle(document.querySelector('.r2-sec-dest .r2-card')).visibility }));
    C.prueba('tras cerrar: misma posición de desplazamiento, mismo filtro y la tarjeta de vuelta', cf.y === y0 && sig.cat === 'Juego' && sig.tarjeta === 'visible' && cf.clones === 0 && cf.ocultas === 0 && cf.overflow === '' && !cf.id, JSON.stringify({ cf, sig, y0 }));

    // Botón Atrás, toques repetidos, interrupciones y origen desaparecido
    await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(800);
    await p.goBack(); await espera(900); let s = await asentado(p);
    C.prueba('el botón Atrás cierra la ficha y deja la página igual', !s.abierta && s.y === y0 && s.clones === 0 && s.ocultas === 0 && /biblioteca\.html/.test(p.url()), JSON.stringify(s));
    await p.touchscreen.tap(c0.x - 40, c0.y - 10); await p.touchscreen.tap(c0.x - 40, c0.y - 10); await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(900); s = await asentado(p);
    C.prueba('toques repetidos: una sola ficha, sin clones duplicados', s.abierta && s.clones === 0 && s.anim === 0 && await p.evaluate(() => document.querySelectorAll('#detail-sheet').length === 1), JSON.stringify(s));
    await p.evaluate(() => closeDetail()); await espera(60); await p.touchscreen.tap(c0.x - 40, c0.y - 10).catch(() => {}); await espera(1000); s = await asentado(p);
    if (s.abierta) { await p.evaluate(() => closeDetail()); await espera(700); s = await asentado(p); }
    C.prueba('abrir y cerrar interrumpiéndose: termina en un estado limpio', !s.abierta && s.clones === 0 && s.ocultas === 0 && s.anim === 0 && s.overflow === '', JSON.stringify(s));
    await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(150); await vigilarHoja(p); await p.evaluate(() => closeDetail()); await espera(800); s = await asentado(p);
    C.prueba('cerrar a mitad de la apertura: sin elementos invisibles ni bloqueados', !s.abierta && s.clones === 0 && s.ocultas === 0 && s.overflow === '', JSON.stringify(s));
    await espera(700); const rep2 = await hojaReaparece(p);
    C.prueba('cerrar a mitad de la apertura: la ficha no reaparece al terminar', rep2.fotogramas > 20 && rep2.visibles === 0, JSON.stringify(rep2));
    await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(800);
    await p.evaluate(() => { activeCategory = 'Apps'; filteredItems = todosLosItems.filter(i => i.category === 'Apps'); render(filteredItems); }); await espera(200);
    await p.evaluate(() => closeDetail()); await espera(800); s = await asentado(p);
    C.prueba('si la tarjeta de origen ya no existe, la ficha se cierra con la salida de siempre', !s.abierta && s.clones === 0 && s.ocultas === 0 && s.overflow === '', JSON.stringify(s));
    const libre = await p.evaluate(() => { const c = document.querySelector('#output .r2-card, #output .game-tile'), r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.left + 20, r.top + 20)); });
    C.prueba('nada queda encima bloqueando las tarjetas', libre);
    errores.push(...v.errores); await v.ctx.close();
    if (VIDEO) console.log('  vídeo de la transición en ' + VIDEO);
  });

  await bloque('Gestos táctiles: deslizar, desplazar y pulsación larga', async () => {
    const v = await abrir(b, web, MOVIL); const p = v.p;
    const c0 = await centro(p, '.r2-sec-dest .r2-card .r2-cover');
    await gesto(p, c0.x + 60, c0.y, -220, 0); await espera(500);
    let g = await p.evaluate(() => ({ izq: document.querySelector('.r2-sec-dest .r2-track').scrollLeft, abierta: document.getElementById('detail-sheet').classList.contains('open'), pres: document.querySelectorAll('.r2-press').length }));
    C.prueba('deslizar el carrusel en horizontal lo desplaza y NO abre la ficha', g.izq > 60 && !g.abierta && g.pres === 0, JSON.stringify(g));
    // v3: la barra fija de Nexa ocupa el borde inferior; el gesto empieza con la tarjeta a media pantalla, no bajo la barra
    await p.evaluate(() => document.querySelector('.r2-sec-dest').scrollIntoView({ block: 'center', behavior: 'instant' })); await espera(250);
    const y1 = await p.evaluate(() => scrollY);
    const c1 = await centro(p, '.r2-sec-dest .r2-item:nth-child(2) .r2-cover');
    await gesto(p, Math.min(c1.x, 300), c1.y, 0, -260); await espera(500);
    g = await p.evaluate(() => ({ y: scrollY, abierta: document.getElementById('detail-sheet').classList.contains('open'), pres: document.querySelectorAll('.r2-press').length }));
    C.prueba('arrastrar en vertical sobre una tarjeta desplaza la página (scroll nativo intacto) y no abre nada', g.y > y1 + 80 && !g.abierta && g.pres === 0, JSON.stringify({ ...g, y1 }));
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await espera(300);
    await p.evaluate(() => document.querySelector('.r2-sec-dest .r2-track').scrollTo({ left: 0, behavior: 'instant' })); await espera(200);
    const c2 = await centro(p, '.r2-sec-dest .r2-card .r2-cover');
    // Se comprueba con el dedo aún apoyado: al soltar, CDP sintetiza un clic que un teléfono real no envía tras una pulsación larga
    const cdpL = await p.context().newCDPSession(p);
    await cdpL.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c2.x - 30, y: c2.y - 10, id: 1 }] }); await espera(750);
    g = await p.evaluate(() => ({ menu: document.getElementById('lv-card-context')?.open, abierta: document.getElementById('detail-sheet').classList.contains('open'), titulo: document.querySelector('#lv-card-context h2')?.textContent }));
    C.prueba('pulsación larga: abre el menú de la publicación, no la ficha', g.menu === true && !g.abierta && /^Pub /.test(g.titulo || ''), JSON.stringify(g));
    await p.evaluate(() => document.getElementById('lv-card-context').close()); await cdpL.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdpL.detach(); await espera(300);
    C.prueba('en táctil no se simula cursor: ninguna tarjeta queda inclinada', await p.evaluate(() => document.querySelectorAll('.r2-tilt').length === 0 && ![...document.querySelectorAll('.r2-card')].some(c => c.style.getPropertyValue('--rx'))));
    errores.push(...v.errores); await v.ctx.close();
  });

  await bloque('Física con ratón: inclinación, compresión y rebote (escritorio)', async () => {
    const v = await abrir(b, web, PC); const p = v.p;
    const sel = '.r2-sec-dest .r2-card', c0 = await centro(p, sel);
    await p.mouse.move(c0.x - c0.w * .3, c0.y - c0.h * .3); await p.mouse.move(c0.x - c0.w * .3 + 2, c0.y - c0.h * .3 + 2); await espera(350);
    let f = await p.$eval(sel, c => ({ tilt: c.classList.contains('r2-tilt'), rx: c.style.getPropertyValue('--rx'), ry: c.style.getPropertyValue('--ry'), tr: getComputedStyle(c).transform, dur: getComputedStyle(c).transitionDuration, wc: getComputedStyle(c).willChange }));
    C.prueba('hover: la tarjeta se inclina siguiendo el cursor (≈200 ms), sin will-change permanente', f.tilt && parseFloat(f.rx) > 0 && parseFloat(f.ry) < 0 && /matrix3d/.test(f.tr) && /0\.2s/.test(f.dur) && f.wc === 'auto', JSON.stringify(f));
    await p.mouse.down(); await espera(160);
    f = await p.$eval(sel, c => { const cs = getComputedStyle(c); return { pres: c.classList.contains('r2-press'), esc: new DOMMatrix(cs.transform).a * (cs.scale && cs.scale !== 'none' ? parseFloat(cs.scale) : 1), dur: cs.transitionDuration }; });
    C.prueba('clic: compresión elástica inmediata (≈100 ms, escala 0,96)', f.pres && Math.abs(f.esc - .96) < .01 && /0\.1s/.test(f.dur), JSON.stringify(f));
    await p.mouse.move(c0.x + 400, c0.y + 300); await p.mouse.up(); await espera(40);
    f = await p.$eval(sel, c => ({ pres: c.classList.contains('r2-press'), reb: c.classList.contains('r2-release'), anim: getComputedStyle(c).animationDuration }));
    await espera(500);
    const tras = await p.$eval(sel, c => ({ reb: c.classList.contains('r2-release'), tilt: c.classList.contains('r2-tilt'), abierta: document.getElementById('detail-sheet').classList.contains('open') }));
    C.prueba('soltar: rebote cinético de 250–350 ms que termina solo', !f.pres && f.reb && parseFloat(f.anim) >= .25 && parseFloat(f.anim) <= .35 && !tras.reb && !tras.tilt, JSON.stringify({ f, tras }));
    // Teclado
    await p.$eval(sel, c => c.focus());
    const foco = await p.$eval(sel, c => { const cs = getComputedStyle(c); return document.activeElement === c && c.tabIndex === 0 && !!c.getAttribute('aria-label'); });
    await p.keyboard.press('Enter'); await espera(900);
    let s = await asentado(p);
    C.prueba('teclado: la tarjeta recibe foco, tiene nombre accesible y Enter abre su ficha', foco && s.abierta && s.clones === 0, JSON.stringify(s));
    await p.keyboard.press('Escape'); await espera(800); s = await asentado(p);
    C.prueba('Escape cierra la ficha', !s.abierta && s.ocultas === 0, JSON.stringify(s));
    await foto(p, 'r2-inicio-escritorio');
    errores.push(...v.errores); await v.ctx.close();
  });

  await bloque('Favoritos y descargas desde la tarjeta (con sesión)', async () => {
    let v = await abrir(b, web, MOVIL, { sesion: true }), p = v.p;
    const contarGiros = () => p.evaluate(() => { window.__giro = 0; window.__giroMs = 0; const o = Element.prototype.animate; Element.prototype.animate = function (k, op) { if (JSON.stringify(k).includes('rotateY(360deg)') && this.matches('.r2-card, .game-tile, #ds-icono')) { __giro++; __giroMs = op.duration; } return o.apply(this, arguments); }; });
    await contarGiros();
    const favSel = `.r2-sec-dest .r2-card[data-id="${TOP[0]}"] .tile-fav-quick`;
    await p.locator(favSel).tap(); await espera(900);
    let f = await p.evaluate(s => ({ on: document.querySelector(s).classList.contains('active'), giro: __giro, abierta: document.getElementById('detail-sheet').classList.contains('open'), dur: __giroMs }), favSel);
    C.prueba('guardar favorito: el servidor confirma, el corazón se marca y la tarjeta completa gira 360° (500–600 ms); la ficha no se abre', v.visto.favAdd === 1 && f.on && f.giro >= 1 && !f.abierta && f.dur >= 500 && f.dur <= 600, JSON.stringify(f));
    // Favorito mientras otra tarjeta se está abriendo
    const c0 = await centro(p, `.r2-sec-dest .r2-card[data-id="${TOP[0]}"] .r2-cover`);
    await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(100);
    await p.evaluate(id => fav(id), TOP[1]); await espera(1000);
    f = await p.evaluate(id => ({ abierta: document.getElementById('detail-sheet').classList.contains('open'), clones: document.querySelectorAll('#r2-viaje').length, on: !!document.querySelector(`.r2-card[data-id="${id}"] .tile-fav-quick.active`) }), TOP[1]);
    C.prueba('favorito durante la animación de apertura: ambas cosas terminan bien', f.abierta && f.clones === 0 && f.on && v.visto.favAdd === 2, JSON.stringify(f));
    await p.evaluate(() => closeDetail()); await espera(700);

    // Descarga: la flecha de la tarjeta abre la ficha y «Descargar» abre la descarga directa (sin página puente ni anuncios)
    // v3: la barra fija de Nexa cubre la parte baja de la pantalla; como haría la persona, se desplaza la flecha a la vista antes de tocarla
    await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), `.r2-sec-dest .r2-card[data-id="${TOP[0]}"] .r2-abrir`); await espera(250);
    await p.locator(`.r2-sec-dest .r2-card[data-id="${TOP[0]}"] .r2-abrir`).tap({ force: true }); await espera(1000);
    C.prueba('la flecha de la tarjeta destacada abre su ficha', await p.evaluate(id => document.getElementById('detail-sheet').classList.contains('open') && new URL(location.href).searchParams.get('id') === id, TOP[0]));
    const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }), p.locator('#ds-download').tap()]);
    const u = new URL(pop.url()); await pop.close(); await espera(300);
    const d1 = await p.evaluate(id => ({ marcada: JSON.parse(localStorage.getItem('ug_descargadas') || '[]').includes(id), texto: document.getElementById('ds-download').textContent.trim() }), TOP[0]);
    C.prueba('«Descargar» de la ficha abre /descargas/<id> en una pestaña nueva, sin parámetros, y anota la descarga', u.pathname === `/descargas/${TOP[0]}` && !u.search && d1.marcada && d1.texto === 'Descargar', u.href + JSON.stringify(d1));
    await p.evaluate(() => closeDetail()); await espera(700);
    errores.push(...v.errores); await v.ctx.close();

    v = await abrir(b, web, MOVIL, { sesion: true, items: ITEMS.map(i => i._id === ID(5) ? { ...i, linkStatus: 'caido' } : i) }); p = v.p; let pops = 0; p.context().on('page', () => pops++);
    await p.locator(`.r2-sec-dest .r2-card[data-id="${ID(5)}"] .r2-cover`).tap(); await espera(1000);
    await p.locator('#ds-download').tap(); await espera(700);
    C.prueba('enlace reportado como caído: «Descargar» avisa antes y no abre el enlace por su cuenta', pops === 0 && await p.evaluate(() => document.getElementById('detail-sheet').classList.contains('open')), `pops ${pops}`);
    errores.push(...v.errores); await v.ctx.close();

    v = await abrir(b, web, MOVIL, { sesion: true, favFalla: true }); p = v.p;
    await p.evaluate(() => { window.__giro = 0; const o = Element.prototype.animate; Element.prototype.animate = function (k) { if (JSON.stringify(k).includes('rotateY(360deg)')) __giro++; return o.apply(this, arguments); }; });
    await p.locator(favSel).tap(); await espera(900);
    f = await p.evaluate(s => ({ on: document.querySelector(s).classList.contains('active'), giro: __giro, toast: [...document.querySelectorAll('.toast, #toast, [class*="toast"]')].map(t => t.textContent.trim()).join(' | ').slice(0, 120) }), favSel);
    C.prueba('si guardar falla (500): sin corazón marcado, sin giro y sin «Guardado»', !f.on && f.giro === 0 && !/Guardado/.test(f.toast), JSON.stringify(f));
    errores.push(...v.errores.filter(e => !/500/.test(e))); await v.ctx.close();
  });

  await bloque('Cuentas, Nexa y accesos existentes', async () => {
    for (const cuenta of ['personal', 'business']) {
      const v = await abrir(b, web, MOVIL, { sesion: true, cuenta }); const p = v.p; await espera(800);
      const d = await p.evaluate(() => ({ exp: document.documentElement.dataset.experiencia, nav: [...document.querySelectorAll('#bottom-nav .nav-tab')].map(x => x.querySelector('span')?.textContent.trim()),
        prof: [...document.querySelectorAll('[data-lv-prof]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length, servicios: !!document.getElementById('lv-services-toggle') }));
      C.prueba(`cuenta ${cuenta}: menú inferior igual${cuenta === 'personal' ? ' y ninguna herramienta profesional a la vista' : ''}; el directorio de servicios sigue en la cabecera`, d.exp === cuenta && d.nav.length === 5 && d.servicios && (cuenta === 'business' || d.prof === 0), JSON.stringify(d));
      await p.locator('#lv-services-toggle').tap(); await espera(400);
      C.prueba(`cuenta ${cuenta}: el directorio de servicios se abre`, await p.evaluate(() => !!document.querySelector('dialog.lv-nav-dialog[open]')));
      await p.evaluate(() => document.querySelector('dialog.lv-nav-dialog[open]')?.close());
      await p.locator('#bottom-nav .nav-nexus').tap(); await espera(900);
      C.prueba(`cuenta ${cuenta}: Nexa se abre desde el menú`, await p.evaluate(() => typeof nxOpen !== 'undefined' && nxOpen === true));
      await p.evaluate(() => nxToggle()); await espera(400);
      await p.locator('#r2-avatar').tap(); await espera(700);
      C.prueba(`cuenta ${cuenta}: el avatar de la cabecera lleva al perfil`, await p.evaluate(() => document.body.dataset.tab === 'profile'));
      errores.push(...v.errores); await v.ctx.close();
    }
  });

  await bloque('Fallos: red caída, catálogo vacío, sin animaciones y sin Web Animations', async () => {
    let v = await abrir(b, web, MOVIL, { itemsStatus: 500 });
    let d = await v.p.evaluate(() => ({ banner: !!document.getElementById('r2-banner'), cats: document.querySelectorAll('.r2-cat').length, secs: document.querySelectorAll('.r2-sec').length, texto: document.getElementById('output').textContent.trim().slice(0, 80), nav: document.querySelectorAll('#bottom-nav .nav-tab').length }));
    C.prueba('la API del catálogo falla: la portada se mantiene en pie con su aviso y sin secciones inventadas', d.banner && d.cats === 5 && d.secs === 0 && d.texto.length > 0 && d.nav === 5, JSON.stringify(d));
    await v.p.locator('.r2-cat[data-cat="Juego"]').tap(); await espera(300);
    C.prueba('con la red caída las categorías no rompen nada', await v.p.evaluate(() => document.querySelectorAll('.r2-card').length === 0));
    await foto(v.p, 'r2-red-caida');
    errores.push(...v.errores.filter(e => !/500|JSON|catálogo no disponible/.test(e))); await v.ctx.close();

    v = await abrir(b, web, MOVIL, { items: [] });
    d = await v.p.evaluate(() => ({ secs: document.querySelectorAll('.r2-sec').length, rank: document.querySelectorAll('.r2-rank').length, vacio: !!document.querySelector('#output .empty-state'), desborde: document.documentElement.scrollWidth - innerWidth }));
    C.prueba('catálogo vacío: estado vacío, ningún puesto ni tarjeta inventados', d.secs === 0 && d.rank === 0 && d.vacio && d.desborde <= 0, JSON.stringify(d));
    errores.push(...v.errores); await v.ctx.close();

    for (const [nombre, o] of [['prefers-reduced-motion', { reducido: true }], ['navegador sin Web Animations', { sinWAAPI: true }]]) {
      v = await abrir(b, web, MOVIL, o); const p = v.p;
      const c0 = await centro(p, '.r2-sec-dest .r2-card .r2-cover');
      await p.touchscreen.tap(c0.x - 40, c0.y - 10); await espera(150); const m = await estado(p); await espera(700); const s = await asentado(p);
      await p.evaluate(() => closeDetail()); await espera(700); const c = await asentado(p);
      C.prueba(`${nombre}: la ficha abre y cierra sin la transición compartida y sin dejar restos`, m.clones === 0 && s.abierta && !c.abierta && c.ocultas === 0 && c.overflow === '', JSON.stringify({ m, s, c }));
      errores.push(...v.errores); await v.ctx.close();
    }
  });

  await bloque('Actualización desde la versión anterior en caché (service worker, sin red externa)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r2-anterior-')), sh = c => execSync(c, { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] });
    try { sh(`git cat-file -e ${ANTERIOR}^{commit}`); } catch (_) { sh(`git fetch --depth=1 origin ${ANTERIOR}`); }
    sh(`git archive ${ANTERIOR} index.html login.html service-worker.js public | tar -x -C "${dir}"`);
    const bsw = await navegador({ sinRed: true });
    try {
      web.usar(dir);
      const ctx = await bsw.newContext({ viewport: MOVIL });
      await ctx.addInitScript(() => { try { localStorage.setItem('lv3app', '0'); } catch (_) {} });   /* vistas de siempre (la app v3 se prueba en v3app.js) */
      const p = await ctx.newPage(), errs = [];
      p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e) && e.message !== 'undefined') errs.push(e.message); });
      const listo = () => p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(r => r.active?.scriptURL), new Promise(ok => setTimeout(ok, 15000))])).catch(() => null);
      await p.goto(web.url + '/public/biblioteca.html'); await listo(); await p.reload(); await espera(2000);
      const antes = await p.evaluate(async () => ({ r2: !!window.R2, ctl: !!navigator.serviceWorker.controller, cachés: await caches.keys() }));
      C.prueba('versión anterior instalada y controlada por su service worker (sin Rediseño 02)', !antes.r2 && antes.ctl && antes.cachés.some(n => /upgames-v8\.10/.test(n)), JSON.stringify(antes));
      web.usar(REPO);
      await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())).catch(() => {});
      await espera(2500); await p.reload(); await listo(); await espera(2500); await p.reload(); await espera(2500);
      const tras = await p.evaluate(async () => ({ r2: !!window.R2, lv3: document.documentElement.classList.contains('lv3'), banner: !!document.getElementById('r2-banner'), css: getComputedStyle(document.getElementById('r2-banner') || document.body).height, nav: document.querySelectorAll('#bottom-nav .nav-tab').length, cachés: await caches.keys() }));
      const ver = fs.readFileSync(path.join(REPO, 'service-worker.js'), 'utf8').match(/CACHE_VERSION = '([^']+)'/)[1];
      C.prueba('tras actualizar: script y estilos nuevos juntos (banner con su estilo), caché nueva y la vieja borrada', tras.r2 && tras.banner && tras.lv3 && parseFloat(tras.css) >= 220 && parseFloat(tras.css) <= 560 && tras.nav === 5 && tras.cachés.includes(`${ver}-static`) && !tras.cachés.some(n => /upgames-v8\.10/.test(n)), JSON.stringify(tras));
      C.prueba('sin errores de JavaScript durante la actualización', errs.length === 0, errs.slice(0, 3).join('\n'));
      await ctx.close();
    } finally { web.usar(REPO); await bsw.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  });

  C.seccion('Salud general');
  C.prueba('sin errores de JavaScript ni de consola en toda la suite', errores.length === 0, [...new Set(errores)].slice(0, 5).join('\n'));
  await b.close(); web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
