#!/usr/bin/env node
/**
 * Prueba la biblioteca en un navegador real con el CATÁLOGO REAL de producción e imágenes reales de Cloudinary.
 * Atrapa lo que las pruebas con datos inventados no ven (como el recorte inválido de Cloudinary o el carrusel
 * que abría otra publicación). Uso: node test/real/portada.js   (API=https://… para otro servidor)
 */
'use strict';
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = (process.env.API || 'https://api.lurveta.com').replace(/\/+$/, '');
const espera = ms => new Promise(r => setTimeout(r, ms));
// Repite las publicaciones reales (con otro _id) hasta tener `total`. Solo en la respuesta que ve este navegador: no toca producción.
const repetir = (lista, total) => { const base = lista.filter(i => i.category !== 'Video'), mas = [];
  for (let k = 0; base.length && base.length + mas.length < total; k++) mas.push({ ...base[k % base.length], _id: k.toString(16).padStart(24, 'f') });
  return [...lista, ...mas]; };

(async () => {
  const C = contador('Portada y ficha con el catálogo real');
  const web = await servirRaiz(), b = await navegador();
  // bypassCSP: Playwright 1.48 (el de CI) evalúa waitForFunction con eval y la CSP de la biblioteca (sin 'unsafe-eval',
  // bien en producción) lo bloqueaba: el catálogo «no cargaba» en menos de un segundo. Solo afecta a este navegador de prueba.
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true, serviceWorkers: 'block', bypassCSP: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('lv3app', '0'); } catch (_) {} });   /* vistas de siempre (la app v3 se prueba en v3app.js) */
  const p = await ctx.newPage();
  const errores = [], imgsMal = new Set();
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(e.message); });
  p.on('response', r => { if (/res\.cloudinary\.com\/.+\/image\/upload\//.test(r.url()) && r.status() >= 400) imgsMal.add(`${r.status()} ${r.url()}`); });
  let publicadas = null, minimo = 0;   // ids que devolvió /items · si es > 0, el catálogo se completa hasta ese tamaño (sección «recuerda dónde ibas»)
  // El catálogo y las fichas vienen de producción; el resto de la API (sesión, notificaciones…) se responde vacío
  await ctx.route('**/*', async r => {
    let u = r.request().url();
    // En localhost la app usa el propio origen como API (UG_CONFIG): las rutas sin extensión fuera de /public/ son la API
    const ruta = new URL(u).pathname;
    if (u.startsWith(web.url) && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta)) u = API + u.slice(web.url.length);
    else if (u.startsWith(web.url) || /res\.cloudinary|fonts\.g|unpkg|ytimg|youtube/.test(u)) return r.continue();
    if (process.env.DEPURAR && u.startsWith(API)) console.log('    API', r.request().method(), u);
    if (u.startsWith(API) && r.request().method() === 'GET' && !/\/(m|errores)\//.test(u)) {   // toda lectura va a producción (catálogo, fichas, reseñas…)
      try { const h = { ...r.request().headers(), origin: 'https://lurveta.com', referer: 'https://lurveta.com/' };   // producción solo acepta su propio origen
        const resp = await r.fetch({ url: u, headers: h, maxRetries: 3 });   // solo reintenta conexiones cortadas; una caída real sigue fallando
        let body = await resp.body();
        if (new URL(u).pathname === '/items' && resp.ok()) { const d = JSON.parse(body.toString()); if (Array.isArray(d)) { publicadas = d.map(i => i._id); if (minimo) body = JSON.stringify(repetir(d, minimo)); } }
        return r.fulfill({ status: resp.status(), body, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }); } catch (e) { console.log('    (no se pudo pedir ' + u + ': ' + e.message.split('\n')[0] + ')'); return r.abort(); }
    }
    return r.fulfill({ status: 200, body: '[]', contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } });
  });

  const apiPedidas = [];
  p.on('requestfinished', async q => { if (/\/items(\?|$)/.test(q.url())) apiPedidas.push(`${q.url().slice(0, 80)} → ${(await q.response())?.status()}`); });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' });
  let espera1 = '';
  await p.waitForFunction(() => document.querySelector('#output .game-tile, #output .empty-state'), null, { timeout: 30000 }).catch(e => { espera1 = e.message.split('\n')[0]; });
  const n = await p.evaluate(() => typeof todosLosItems !== 'undefined' ? todosLosItems.length : 0).catch(e => `sin contexto: ${e.message.split('\n')[0]}`);
  // Si no carga, que el registro diga por qué (espera, URL, errores de la página y respuesta del catálogo)
  // El tamaño lo decide producción (puede tener 2 publicaciones o 200): la página debe tener todas las que devolvió /items, y al menos una
  if (!C.prueba(`el catálogo real cargó (${n} publicaciones)`, n > 0 && n === publicadas?.length, `publicaciones: ${n} · en /items: ${publicadas?.length} · espera: ${espera1 || 'ok'} · url: ${p.url()} · errores: ${errores.slice(0, 3).join(' | ') || 'ninguno'} · /items: ${apiPedidas.join(' ; ') || 'sin pedir'}`)) { await b.close(); web.cerrar(); process.exit(1); }
  await espera(1500);

  // Rediseño Liquid Glass: «Recomendados para ti» son tarjetas editoriales horizontales (sustituyen al carrusel anterior)
  C.seccion('«Recomendados para ti»');
  const hayRec = await p.$('.r2-sec-rec .r2-card');
  // Las filas de arriba (Destacados, Nuevos, Recomendados) solo existen con 8 publicaciones o más que no sean videos
  // (upgames-ux.js, filas()). Con un catálogo más pequeño no aparecen a propósito: se comprueba eso en vez de exigirlas.
  // «Recomendados» lleva lo que no cupo en Destacados (6) ni en Nuevos (12), mínimo 2: solo es seguro desde 20 con portada.
  const { sinVideos, conPortada, filas, faltan, sobran } = await p.evaluate(() => {
    const deben = todosLosItems.filter(i => i.category !== 'Video'), ids = deben.map(i => i._id);
    const hay = [...document.querySelectorAll('#output .game-tile')].filter(t => t.offsetHeight > 0).map(t => t.dataset.id);
    return { sinVideos: deben.length, conPortada: deben.filter(i => i.image && !/\.(mp4|webm|mov)(\?|$)/i.test(i.image)).length, filas: document.querySelectorAll('#output .r2-sec').length,
      faltan: ids.filter(i => !hay.includes(i)), sobran: hay.filter((i, k) => !ids.includes(i) || hay.indexOf(i) !== k) };
  });
  C.prueba(`el catálogo muestra cada publicación una vez y sin videos (${sinVideos})`, !faltan.length && !sobran.length, JSON.stringify({ faltan, sobran }));
  if (sinVideos < 8) {
    console.log(`  (catálogo real pequeño: ${sinVideos} publicaciones sin contar videos; las filas de arriba no se muestran)`);
    C.prueba('con menos de 8 publicaciones no hay filas de arriba', filas === 0, `filas: ${filas}`);
  } else if (C.prueba('hay filas de arriba', filas > 0) && !hayRec && conPortada < 20) {
    console.log(`  (${conPortada} publicaciones con portada: todas pueden caber en Destacados y Nuevos)`);
  } else if (C.prueba('aparece', !!hayRec)) {
    const pista = '.r2-sec-rec .r2-track';
    await p.locator('.r2-sec-rec').scrollIntoViewIfNeeded(); await espera(1500);
    const total = await p.evaluate(s => document.querySelector(s).children.length, pista);
    for (let i = 0; i < total; i++) { await p.evaluate(([s, i]) => document.querySelector(s).children[i].scrollIntoView({ inline: 'start', block: 'nearest' }), [pista, i]); await espera(300); }
    await espera(1200);
    const img = await p.evaluate(() => [...document.querySelectorAll('.r2-sec-rec .r2-cover-img')].map(i => ({ ok: i.complete && i.naturalWidth > 0 && /res\.cloudinary|^https:/.test(i.currentSrc) && !/UG_PH|placeholder|data:/.test(i.currentSrc), src: i.currentSrc })));
    C.prueba(`todas las portadas cargan (${img.filter(x => x.ok).length}/${img.length})`, img.every(x => x.ok), img.filter(x => !x.ok).map(x => x.src).join(' · '));
    for (let k = 0; k < Math.min(3, total); k++) {
      const t = await p.evaluate(([s, k]) => { const c = document.querySelector(s).children[k]; c.scrollIntoView({ inline: 'start', block: 'center' }); return c.querySelector('.r2-t').textContent; }, [pista, k]); await espera(500);
      await p.evaluate(([s, k]) => document.querySelector(s).children[k].querySelector('.r2-card').click(), [pista, k]); await espera(1200);
      const f = await p.evaluate(() => document.getElementById('ds-title').textContent);
      C.prueba(`la tarjeta abre la misma publicación (${t.slice(0, 30)})`, t.trim() === f.trim() || f.includes(t.trim()), `tarjeta «${t}» → ficha «${f}»`);
      await p.goBack(); await espera(900);
    }
  }

  // El hero grande se retira expresamente; el carrusel editorial anterior sigue probado arriba.
  C.seccion('Inicio: sin portada rotativa grande');
  await p.evaluate(() => { for (let i = 0; i < 3; i++) render(filteredItems); });   // la lista que pinta la página (sin videos)
  await espera(800);
  const hero = await p.evaluate(() => { const c = document.getElementById('hero-carousel'); return {hidden:!!c && getComputedStyle(c).display==='none', slides:c?.querySelectorAll('.hero-slide').length||0,timer:heroTimer}; });
  C.prueba('hero eliminado de la interfaz y sin imágenes ni temporizador', hero.hidden && hero.slides===0 && hero.timer===null, JSON.stringify(hero));
  const filasTit = await p.evaluate(() => [...document.querySelectorAll('.ugx-fila h2, .section-title')].map(e => e.textContent.trim()).join(' | '));
  C.prueba('ya no hay fila «Continúa donde lo dejaste»', !/contin[uú]a donde/i.test(filasTit), filasTit);
  C.prueba('ya no hay fila «Para Android»', !/para android/i.test(filasTit), filasTit);

  C.seccion('Ficha de la publicación');
  if (!C.prueba('hay una publicación con portada para abrir', await p.evaluate(() => todosLosItems.some(i => i.category !== 'Video' && i.image)), 'el catálogo real no tiene ninguna publicación con imagen que no sea video')) { await b.close(); web.cerrar(); process.exit(1); }
  const item = await p.evaluate(() => { const it = todosLosItems.find(i => i.category !== 'Video' && i.image); openDetail(it); return { id: it._id, t: it.title }; });
  await espera(1500);
  const ficha = await p.evaluate(() => ({ titulo: document.getElementById('ds-title').textContent, dl: document.getElementById('ds-download').getAttribute('href') || '', panel: !!document.querySelector('#r2-ds-cta #ds-download'), val: document.getElementById('dst-val')?.textContent || '', url: location.search }));
  C.prueba('muestra el título correcto', ficha.titulo === item.t, ficha.titulo);
  C.prueba('«Descargar» va a la descarga directa de esa publicación (sin página puente)', ficha.dl.endsWith(`/descargas/${item.id}`), ficha.dl);
  C.prueba('barra «Obtener» con el botón de descarga', ficha.panel);
  C.prueba('valoración o datos reales', ficha.val.trim().length > 3, ficha.val);
  C.prueba('sin botón «Comprar»', !(await p.$('#ds-buy-btn, .sheet-buy-btn, #buy-modal-overlay')));
  C.prueba('la URL lleva ?id= (se puede compartir)', ficha.url.includes(`id=${item.id}`), ficha.url);
  await p.goBack(); await espera(700);
  const tras = await p.evaluate(() => ({ abierta: document.getElementById('detail-sheet').classList.contains('open'), url: location.href }));
  // La biblioteca vive en /public/biblioteca.html desde que la raíz es la portada (landing); «/» la reenvía ahí
  const BIBLIOTECA = ['/', '/public/biblioteca.html'];
  C.prueba('«atrás» cierra la ficha sin salir de la biblioteca', !tras.abierta && BIBLIOTECA.includes(new URL(tras.url).pathname) && !/id=/.test(tras.url), JSON.stringify(tras));
  await p.goForward(); await espera(900);
  C.prueba('«adelante» la vuelve a abrir', await p.evaluate(() => document.getElementById('detail-sheet').classList.contains('open')));
  await p.evaluate(() => closeDetail()); await espera(600);
  C.prueba('cerrar con la X limpia la URL', await p.evaluate(() => !location.search.includes('id=')));

  C.seccion('Enlace compartido');
  const p2 = await ctx.newPage(); p2.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(e.message); });
  await p2.goto(`${web.url}/?id=${item.id}`, { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => document.getElementById('detail-sheet')?.classList.contains('open'), null, { timeout: 25000 }).catch(() => {});
  const abre = await p2.evaluate(() => ({ url: location.href, hoja: !!document.getElementById('detail-sheet'), abierta: !!document.getElementById('detail-sheet')?.classList.contains('open'), titulo: document.getElementById('ds-title')?.textContent || '' }));
  C.prueba('abre directo la ficha', abre.abierta && !!abre.titulo, JSON.stringify(abre));
  await p2.goBack(); await espera(700);
  C.prueba('«atrás» deja el catálogo detrás (no sale de Lurveta)', await p2.evaluate(b => !document.getElementById('detail-sheet').classList.contains('open') && b.includes(location.pathname), BIBLIOTECA));
  await p2.close();

  C.seccion('El inicio recuerda dónde ibas');
  // Con pocas publicaciones la página no tiene hacia dónde bajar y esto no probaría nada: se completa con las mismas
  // publicaciones reales repetidas, así la memoria de posición se comprueba siempre, sea cual sea el catálogo.
  if (sinVideos < 12) {
    minimo = 12; console.log(`  (catálogo completado de ${sinVideos} a ${minimo} publicaciones solo para esta sección)`);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForFunction(m => document.querySelectorAll('#output .game-tile').length >= m, minimo, { timeout: 30000 }).catch(() => {});
    await espera(1500);
  }
  await p.evaluate(() => scrollTo({ top: Math.min(1400, document.documentElement.scrollHeight - innerHeight - 50), behavior: 'instant' })); await espera(500);
  const y0 = await p.evaluate(() => scrollY);
  await p.evaluate(() => switchTab('favs')); await espera(300);
  await p.evaluate(() => switchTab('main')); await espera(400);
  const y1 = await p.evaluate(() => scrollY);
  C.prueba('al volver de otra pestaña', y0 > 200 && Math.abs(y1 - y0) < 60, `antes ${y0} · después ${y1}`);
  await p.evaluate(() => scrollTo({ top: Math.min(1200, document.documentElement.scrollHeight - innerHeight - 80), behavior: 'instant' })); await espera(600);
  const yR = await p.evaluate(() => scrollY);
  const diag = async () => p.evaluate(() => ({ y: scrollY, alto: document.documentElement.scrollHeight, vista: innerHeight, tiles: document.querySelectorAll('#output .game-tile').length, topCat: Math.round(document.getElementById('output')?.getBoundingClientRect().top + scrollY), guardado: sessionStorage.getItem('ug_pos_inicio') }));
  const dAntes = await diag();
  await p.reload({ waitUntil: 'domcontentloaded' }); await espera(7000);
  const y2 = await p.evaluate(() => scrollY);
  const dDespues = await diag();
  C.prueba('al recargar', yR > 200 && Math.abs(y2 - yR) < 80, `antes ${yR} · después ${y2} · ${JSON.stringify({ antes: dAntes, despues: dDespues })}`);
  // Al recargar, el navegador también recupera la posición por su cuenta. Entrando de nuevo desde otra página solo lo hace Lurveta (ugRestaurarPosicion).
  await p.goto(`${web.url}/public/politica-privacidad.html`, { waitUntil: 'domcontentloaded' });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(5000);
  const y3 = await p.evaluate(() => scrollY);
  C.prueba('al volver de otra página', yR > 200 && Math.abs(y3 - yR) < 80, `antes ${yR} · después ${y3} · ${JSON.stringify(await diag())}`);

  C.seccion('Salud general');
  C.prueba('sin imágenes rotas de Cloudinary (4xx/5xx)', imgsMal.size === 0, [...imgsMal].slice(0, 3).join('\n'));
  C.prueba('sin errores de JavaScript', errores.length === 0, errores.slice(0, 3).join('\n'));

  await b.close(); web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
