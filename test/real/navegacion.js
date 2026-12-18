#!/usr/bin/env node
/**
 * Navegación de la biblioteca en un navegador real (móvil y escritorio):
 *  - barra inferior: exactamente Inicio · Videos · Nexa · Blogs · Perfil
 *  - Favoritos y Economía se abren desde el Perfil; Ganancias se abre dentro de Economía
 *  - sin pestaña Logros; las demás pestañas del perfil siguen
 *  - Videos abre el feed vertical de siempre
 *  - Blogs pinta una tarjeta por publicación que abre la lectura y lleva al blog del autor
 *  - página puente: el botón de descarga queda debajo de la primera pantalla
 * La API se simula (no toca producción). Uso: node test/real/navegacion.js  (CAPTURAS=dir para guardar capturas)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com';
const espera = ms => new Promise(r => setTimeout(r, ms));
const CAPT = process.env.CAPTURAS;

const tarjeta = (i, o = {}) => ({ id: `e${i}`, blogId: `b${i % 3}`, titulo: `Guía ${i}: cómo sacar más FPS`, resumen: 'Un repaso práctico de los ajustes que de verdad cambian el rendimiento en equipos modestos.',
  portada: i % 2 ? '' : `https://res.cloudinary.com/demo/image/upload/sample.jpg`, url: `https://api.lurveta.com/b/blog-${i % 3}/e/guia-${i}`, blog: `Blog ${i % 3}`, usuario: `creador${i % 3}`,
  avatar: '', fecha: new Date(Date.now() - i * 36e5).toISOString(), vistas: 100 - i, comentarios: i % 4, etiquetas: [], premium: i === 7, ...o });
const DESCUBRIR = { success: true, conSesion: false, secciones: {
  nexus: [0, 1, 2, 3].map(i => tarjeta(i)), destacadas: [tarjeta(7)], siguiendo: [], populares: [4, 5, 6].map(i => tarjeta(i)), recientes: [0, 1, 2, 3, 4, 5, 6, 7].map(i => tarjeta(i)) } };

// Publicaciones del feed editorial de Lurveta Blogs (forma de /blogs/comunidad/feed)
const FEED = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ...tarjeta(i), tipo: 'entrada', titulo: `Guía ${i}`, blogId: `b${'0'.repeat(22)}${i % 3}`, lectura: 2, temas: [], etiquetas: [],
  destacada: i === 0, sigoBlog: false, sigoAutor: false, propia: false, gusta: 0, republicaciones: 0, meGusta: false, guardada: false, original: null }));

async function contexto(b, web, viewport, { sesion = false, sinAnuncios = false } = {}) {
  // Sin service worker: él pide la API por su cuenta (network-first) y se saltaría la API simulada,
  // yendo a producción (donde /blogs/descubrir aún no existe). Así fallaba en CI.
  const ctx = await b.newContext({ viewport, serviceWorkers: 'block', ...(viewport.width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s, sa]) => {
    try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); localStorage.setItem('lve_campana_tester', String(Date.now())); }
      if (sa) localStorage.setItem('ug_pase_hasta', `tester|${Date.now() + 864e5}`);
    } catch (_) {}
  }, [sesion, sinAnuncios]);
  await ctx.route('**/*', r => {
    const u = r.request().url();
    // Ejecutar FPS real cuando se proporciona su descarga estática. Todas las
    // navegaciones publicitarias siguen interceptadas, nunca se generan visitas.
    if (u === 'https://cdn.cuty.io/fps.js') return r.fulfill({ status: 200, contentType: 'application/javascript', body: process.env.CUTY_FPS_FIXTURE ? require('fs').readFileSync(process.env.CUTY_FPS_FIXTURE, 'utf8') : `
      for (const a of document.querySelectorAll('a[href]')) {
        const u = new URL(a.href);
        if (include_domains.includes(u.hostname)) {
          const encoded = btoa(u.href).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
          a.href = 'https://cuty.io/fps?token=' + cuty_token + '&link=' + encoded;
        }
      }
    ` });
    // En localhost la app usa el propio origen como API (UG_CONFIG): las rutas sin extensión fuera de /public/ son la API
    const ruta = new URL(u).pathname, local = u.startsWith(web.url) && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = u.startsWith(API) ? u.slice(API.length) : local ? u.slice(web.url.length) : null;
    // Iconos: ionicons 7.1 pide cada SVG a unpkg con fetch SIN .catch; un corte de red en CI acababa en «Failed to fetch»
    // (rechazo no manejado) en una página cualquiera. Se sirven locales: la prueba no depende de un servicio externo.
    if (/unpkg\.com\/ionicons@[^/]+\/dist\/ionicons\/svg\/[\w-]+\.svg/.test(u)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
    if (api === null && (u.startsWith(web.url) || /unpkg\.com\/ionicons/.test(u))) return r.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
    if (api !== null && r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });   // preflight (la petición lleva Authorization)
    // Feed editorial (?vista=…): «Siguiendo» sin entradas; el resto, las 8 publicaciones. Sin vista: las secciones.
    if (api !== null && api.startsWith('/blogs/descubrir')) {
      const vista = new URL(u).searchParams.get('vista');
      const body = vista ? { success: true, conSesion: sesion, siguiente: null, entradas: vista === 'siguiendo' ? [] : FEED } : { ...DESCUBRIR, conSesion: sesion };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    }
    if (api !== null && api.startsWith('/business/me')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, modo: 'business', rev: 1, workspace: {id:'ws_test'}, espacios: [], invitaciones: 0 }), headers: cors });
    if (api !== null && api.startsWith('/economia/ticket')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, ticket: 'a.b', esperaMs: 25000 }), headers: cors });
    if (api !== null && api.startsWith('/economia/validar-descarga')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, link: 'https://www.mediafire.com/file/abc/juego.zip', acortador: true, descargasEfectivas: 1 }), headers: cors });
    if (api !== null) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]', headers: cors });
    return r.abort();   // anuncios y terceros: fuera de la prueba
  });
  return ctx;
}

(async () => {
  const C = contador('Navegación, perfil, Blogs y página puente');
  const web = await servirRaiz(), b = await navegador();
  const errores = [];
  const VISTAS = [['móvil', { width: 390, height: 844 }], ['escritorio', { width: 1440, height: 900 }]];

  for (const [nombre, vp] of VISTAS) {
    C.seccion(`Biblioteca · ${nombre}`);
    const ctx = await contexto(b, web, vp, { sesion: true });
    const p = await ctx.newPage(); p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(`${nombre}: ${e.message} ${String(e.stack || '').split('\n').slice(0, 3).join(' | ')}`); });
    await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(2500);
    await p.evaluate(() => { document.getElementById('preloader')?.remove(); document.querySelectorAll('.modal, #onboarding-modal, .btut, #tutorial-overlay').forEach(m => m.remove?.()); });

    const nav = await p.$$eval('#bottom-nav .nav-tab', bs => bs.map(x => x.querySelector('span')?.textContent.trim()));
    C.prueba('barra inferior: Inicio · Videos · Nexa · Blogs · Perfil', JSON.stringify(nav) === JSON.stringify(['Inicio', 'Videos', 'Nexa', 'Blogs', 'Perfil']), JSON.stringify(nav));
    C.prueba('Favoritos y Ganancias ya no están en la barra', await p.$$eval('#bottom-nav .nav-tab', bs => !bs.some(x => /Favoritos|Ganancias|Economía/.test(x.textContent))));
    const anchos = await p.$$eval('#bottom-nav .nav-tab', bs => bs.map(x => Math.round(x.getBoundingClientRect().width)));
    C.prueba('los cinco botones ocupan el mismo ancho', Math.max(...anchos) - Math.min(...anchos) <= 2, JSON.stringify(anchos));
    if (CAPT) await p.locator('#bottom-nav').screenshot({ path: path.join(CAPT, `nav-${nombre}.png`) });

    // Blogs (feed editorial de la comunidad)
    const fallidas = []; p.on('requestfailed', q => fallidas.push(`${q.method()} ${q.url().slice(0, 90)} ${q.failure()?.errorText}`));
    await p.locator('#bottom-nav .nav-tab[data-tab="new"]').click();
    await p.waitForSelector('#new-view article.editorial-post', { timeout: 10000 }).catch(() => {});
    const nw = await p.evaluate(() => ({ visible: getComputedStyle(document.getElementById('new-view')).display !== 'none', main: getComputedStyle(document.getElementById('main-view')).display,
      tarjetas: document.querySelectorAll('#new-view article.editorial-post').length, destacada: !!document.querySelector('#new-view .editorial-featured'), activa: document.querySelector('#bottom-nav .nav-tab.active span')?.textContent,
      enlace: document.querySelector('#new-view .editorial-article-link')?.getAttribute('href'), autor: document.querySelector('#new-view .editorial-who')?.getAttribute('href') }));
    C.prueba('Blogs se abre (y oculta el inicio)', nw.visible && nw.main === 'none' && nw.activa === 'Blogs', JSON.stringify(nw));
    C.prueba('Blogs pinta una tarjeta por publicación, con la destacada marcada', nw.tarjetas >= 8 && nw.destacada, `tarjetas ${nw.tarjetas} · fallidas: ${fallidas.filter(f => /railway/.test(f)).join(' | ')}`);
    C.prueba('la tarjeta abre la publicación y el autor lleva a su blog', /[?&]publicacion=/.test(nw.enlace || '') && /[?&]perfilBlog=/.test(nw.autor || ''), JSON.stringify(nw));
    C.prueba('Blogs: una lupa y ningún buscador fijo', await p.evaluate(() => getComputedStyle(document.querySelector('#editorial-search')).display==='none' && getComputedStyle(document.querySelector('#lv-search-toggle')).display!=='none'));
    await p.locator('#lv-search-toggle').click();
    C.prueba('la lupa de Blogs abre el buscador contextual', await p.evaluate(() => document.querySelector('#lv-universal-search').open && [...document.querySelectorAll('#lv-universal-search [aria-pressed=true]')].some(b=>b.textContent==='Blogs')));
    await p.evaluate(() => document.querySelector('#lv-universal-search').close());
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    C.prueba('sin desborde horizontal', desborde <= 1, `${desborde}px`);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `new-${nombre}.png`) });
    await p.locator('#new-view [data-ugn="recientes"]').click(); await espera(400);
    C.prueba('filtro «Recientes» muestra la lista', (await p.$$eval('#new-view article.editorial-post', x => x.length)) === 8);
    await p.locator('#new-view [data-ugn="siguiendo"]').click(); await espera(400);
    C.prueba('«Siguiendo» sin entradas (o sin sesión) muestra un aviso claro', await p.evaluate(() => !!document.querySelector('#new-view .editorial-empty')));

    // Regresión del tema y separación entre sitio y categoría.
  const temasNota = await p.locator('#editorial-composer select[name="tematica"] option').count();
  C.prueba('Blogs: temáticas independientes del sitio de autor', temasNota >= 10);
  await p.evaluate(() => window.LurvetaAppearance.set('claro'));
  const editorialClaro = await p.evaluate(() => ({modo:document.documentElement.dataset.modo, bg:getComputedStyle(document.querySelector('#editorial-composer')).backgroundColor, esquema:getComputedStyle(document.querySelector('#editorial-composer select')).colorScheme}));
  C.prueba('Blogs aplica el tema claro también al formulario', editorialClaro.modo==='claro' && editorialClaro.bg==='rgb(255, 255, 255)' && editorialClaro.esquema==='light', JSON.stringify(editorialClaro));
  await p.evaluate(() => window.LurvetaAppearance.set('oscuro'));
  
  // El buscador concentra las categorías sin eliminar los controladores antiguos.
    await p.evaluate(() => switchTab('main')); await espera(400);
    C.prueba('categorías fuera del catálogo y buscador disponible', await p.evaluate(() => getComputedStyle(document.querySelector('#category-row')).display === 'none' && !!window.LurvetaNavigation));
    await p.evaluate(() => window.LurvetaNavigation.openSearch());
    C.prueba('buscador universal abre diez sugerencias', await p.evaluate(() => document.querySelector('#lv-universal-search').open && document.querySelectorAll('#lv-universal-search .lv-nav-chips button').length >= 10));
    await p.evaluate(() => document.querySelector('#lv-universal-search').close());
    await p.evaluate(() => window.LurvetaNavigation.openHub());
    C.prueba('centro de servicios conserva los servicios y agrupa la economía sin duplicados', await p.evaluate(() => {const labels=[...document.querySelectorAll('#lv-services .lv-services-grid button span')].map(x=>x.textContent);return ['Live','Blogs','Chats','Economía','Buscar'].every(s=>labels.includes(s))&&labels.filter(s=>s==='Economía').length===1&&!['Premium','Comprar UpCoins','Ganancias','Cobros'].some(s=>labels.includes(s));}));
    await p.evaluate(() => document.querySelector('#lv-services').close());
  // Enlace directo a Economía: la cabecera del catálogo no aparece ni un fotograma
    await p.evaluate(() => sessionStorage.clear());
    await p.addInitScript(() => { window.__cabeceraVista = 0; const mirar = () => { const h = document.getElementById('app-header'); if (h && h.getClientRects().length && getComputedStyle(h).display !== 'none') window.__cabeceraVista++; if (performance.now() < 4000) requestAnimationFrame(mirar); }; requestAnimationFrame(mirar); });
    await p.goto(`${web.url}/public/biblioteca.html?lv=economia`, { waitUntil: 'domcontentloaded' }); await espera(2600);
    const directo = await p.evaluate(() => ({ vista: window.__cabeceraVista, tab: document.body.dataset.tab, eco: document.getElementById('economia-view').classList.contains('active') }));
    C.prueba('?lv=economia abre Economía sin pintar la cabecera del catálogo', directo.vista === 0 && directo.tab === 'economia' && directo.eco, JSON.stringify(directo));
    await p.evaluate(() => { document.getElementById('preloader')?.remove(); window.switchTab('main'); });
    await espera(500);
  // Perfil
    await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click(); await espera(900);
    const pf = await p.evaluate(() => ({ accesos: [...document.querySelectorAll('#profile-view .pf-accesos button')].map(x => x.querySelector('b,span')?.textContent.trim()), tabs: [...document.querySelectorAll('#pf-tabs .perfil-tab')].map(x => x.textContent.trim()), logros: !!document.querySelector('[data-pftab="logros"], #pf-tab-logros') }));
    C.prueba('perfil: accesos Favoritos · Economía · Servicios', JSON.stringify(pf.accesos) === JSON.stringify(['Favoritos', 'Economía', 'Servicios']), JSON.stringify(pf));
    C.prueba('perfil: sin Logros; siguen Publicaciones, Videos, Colecciones, Pagos y Reportes', !pf.logros && JSON.stringify(pf.tabs) === JSON.stringify(['Publicaciones', 'Videos', 'Colecciones', 'Pagos', 'Reportes']), JSON.stringify(pf.tabs));
    const cover = await p.evaluate(() => { const e=document.querySelector('#pf-cover'), r=e.getBoundingClientRect(), parent=document.querySelector('#pf-logged').getBoundingClientRect(), mask=getComputedStyle(e).maskImage; return {left:r.left,right:r.right,parentLeft:parent.left,parentRight:parent.right,mask}; });
    C.prueba('perfil: portada ajustada y degradado inferior sin máscara lateral', Math.abs(cover.left-cover.parentLeft)<=2 && Math.abs(cover.right-cover.parentRight)<=2 && /^linear-gradient\((?:(?:180deg|to bottom),\s*)?rgb\(/.test(cover.mask) && !/\)\s*,\s*linear-gradient\(/.test(cover.mask) && /45%/.test(cover.mask) && /100%/.test(cover.mask), JSON.stringify(cover));
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `perfil-${nombre}.png`) });

    await p.locator('.pf-acceso', { hasText: 'Favoritos' }).click(); await espera(500);
    let st = await p.evaluate(() => ({ favs: document.getElementById('favs-view').classList.contains('active'), activa: document.querySelector('#bottom-nav .nav-tab.active span')?.textContent }));
    C.prueba('Favoritos abre su vista y la barra marca Perfil', st.favs && st.activa === 'Perfil', JSON.stringify(st));
    await p.locator('#favs-view .ug-volver-perfil').click(); await espera(500);
    C.prueba('«‹ Perfil» vuelve al perfil', await p.evaluate(() => document.getElementById('profile-view').classList.contains('active')));
    await p.locator('.pf-acceso', { hasText: 'Economía' }).click(); await espera(700);
    const eco = await p.evaluate(() => { const h = document.querySelector('#app-header'), v = document.querySelector('#economia-view'), cab = v.querySelector('.lve-head');
      // La guía nunca; el control de música solo mientras suena (es la única forma de pararla)
      const fab = ['#tut-fab', '.ugm:not(.on)'].map(s => document.querySelector(s)).filter(Boolean).some(e => e.getClientRects().length > 0);
      return { cabecera: h.getClientRects().length > 0, top: Math.round(v.getBoundingClientRect().top + scrollY), cabEco: Math.round(cab.getBoundingClientRect().top + scrollY), fab }; });
    C.prueba('Economía: sin la cabecera del catálogo, sin espacio residual y sin flotantes encima', !eco.cabecera && eco.top <= 1 && eco.cabEco < 60 && !eco.fab, JSON.stringify(eco));
    await p.locator('#eco-subnav button[data-sec="creador"]').click(); await espera(300);
    st = await p.evaluate(() => ({ eco: document.getElementById('economia-view').classList.contains('active'), sec: document.querySelector('#economia-view .eco-sec.active')?.dataset.sec, activa: document.querySelector('#bottom-nav .nav-tab.active span')?.textContent }));
    C.prueba('Economía permite abrir el panel Creador y conserva Perfil', st.eco && st.sec === 'creador' && st.activa === 'Perfil', JSON.stringify(st));
    await p.locator('#economia-view > .lve-head .lve-back, #economia-view .lve-back[aria-label="Volver a Perfil"]').click(); await espera(500);
    C.prueba('Economía permite regresar a Perfil', await p.evaluate(() => document.getElementById('profile-view').classList.contains('active')));
    await p.locator('.pf-acceso', { hasText: 'Economía' }).click(); await espera(700);
    st = await p.evaluate(() => ({ eco: document.getElementById('economia-view').classList.contains('active'), sec: document.querySelector('#economia-view .eco-sec.active')?.dataset.sec }));
    C.prueba('Economía abre el nuevo Resumen', st.eco && st.sec === 'inicio', JSON.stringify(st));
    for (const sec of ['premium', 'upcoins', 'actividad', 'creador', 'inicio']) {
      await p.locator('#eco-subnav button[data-sec="' + sec + '"]').click();
      C.prueba('Economía: abre ' + sec, await p.evaluate(sec => document.querySelector('#economia-view .eco-sec.active')?.dataset.sec === sec && document.querySelector('#eco-subnav [aria-selected="true"]')?.dataset.sec === sec, sec));
    }
    C.prueba('Economía conserva los alias antiguos', await p.evaluate(() => {
      const aliases = { resumen: 'creador', publicaciones: 'creador', cobros: 'creador', ganar: 'upcoins' };
      const ok = Object.entries(aliases).every(([old, current]) => { ecoSec(old); return document.querySelector('#economia-view .eco-sec.active')?.dataset.sec === current; });
      ecoSec('inicio'); return ok;
    }));
    C.prueba('Requisitos de retiro: live liberado y espera del método', await p.evaluate(() => {
      if (!window.LVE) return false;
      const d = { ingresosLive: true, juegosElegibles: 0, saldo: 12, isVerificado: true, verificadoNivel: 1, emailVerificado: true, metodoCobro: { resumen: 'PayPal' }, esperaCobroHasta: new Date(Date.now()+864e5).toISOString() };
      window.LVE.saldo(d, { compradas: 0, ganadas: 600, retenidas: 0 });
      const filas = [...document.querySelectorAll('#lvc-req li')];
      return filas.some(x => x.textContent.includes('ingresos de lives') && x.classList.contains('ok')) && filas.some(x => x.textContent.includes('Método de cobro habilitado') && !x.classList.contains('ok'));
    }));
    await p.evaluate(() => switchTab('favs')); await espera(1300);   // el tema cyber anima el cambio (~1 s)
    const okFavs = await p.evaluate(() => document.getElementById('favs-view').classList.contains('active'));
    await p.evaluate(() => switchTab('economia')); await espera(1300);
    C.prueba('switchTab(«favs») y («economia») siguen funcionando desde otros módulos', okFavs && await p.evaluate(() => document.getElementById('economia-view').classList.contains('active')));

    // Videos
    await p.evaluate(() => switchTab('main')); await espera(400);
    await p.locator('#bottom-nav .nav-videos').click(); await espera(1200);
    C.prueba('Videos abre el feed vertical de siempre', await p.evaluate(() => document.documentElement.classList.contains('ugv-abierto')));
    await p.evaluate(() => window.UGVideos.cerrar()); await espera(300);
    await ctx.close();
  }

  for (const [nombre, vp] of [...VISTAS, ['móvil pequeño', { width: 360, height: 640 }], ['escritorio alto', { width: 1920, height: 1200 }]]) {
    C.seccion(`Página puente · ${nombre}`);
    const ctx = await contexto(b, web, vp);
    const p = await ctx.newPage(); p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(`puente ${nombre}: ${e.message}`); });
    await p.goto(`${web.url}/public/puente.html?id=${'a'.repeat(24)}`, { waitUntil: 'domcontentloaded' }); await espera(1500);
    const m = await p.evaluate(() => ({ zona: document.querySelector('.ug-zona-boton').getBoundingClientRect().top + scrollY, alto: innerHeight, timer: document.getElementById('timer').textContent,
      orden: [...document.querySelectorAll('.container [data-ug-anuncio]')].map(s => ({ slot: s.dataset.ugAnuncio, y: s.getBoundingClientRect().top + scrollY })) }));
    C.prueba('el botón queda después de los anuncios en su orden visual, sin forzar huecos si no hay creativo', m.orden.length === 2 && m.orden[0].slot === 'social' && m.orden[1].slot === 'vertical' && m.orden[0].y <= m.orden[1].y && m.orden[1].y <= m.zona, JSON.stringify(m));
    const directo = await p.evaluate(() => ({ scripts: [...document.querySelectorAll('script[src]')].map(s => s.src), marcos: document.querySelectorAll('iframe[src*="anuncio-aislado"]').length,
      nativo: !!document.getElementById('container-1b0c5611d1dc45f25d288db5d96d347b'), atOptions: window.atOptions && window.atOptions.key }));
    const cspAnon = await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    C.prueba('sin sesión los anuncios van directo en la página (banner 160×600, nativo, popunder y social bar) y la política deja cargar sus scripts',
      directo.marcos === 0 && directo.scripts.some(u => u.includes('bellnewyork.org/22/3a2de494')) && directo.scripts.some(u => u.includes('bellnewyork.org/21/1b0c5611'))
        && directo.scripts.some(u => u.includes('accountut.com/1/32204a1a')) && directo.scripts.some(u => u.includes('bellnewyork.org/14/40859ae8'))
        && directo.nativo && directo.atOptions === '3a2de494b19c1fb87df753f008b4708a' && /script-src[^;]* https:/.test(cspAnon), JSON.stringify(directo));
    await espera(2200);
    C.prueba('la cuenta atrás sigue corriendo', (await p.evaluate(() => document.getElementById('timer').textContent)) !== m.timer, m.timer);
    if (CAPT && nombre === 'móvil') await p.screenshot({ path: path.join(CAPT, 'puente-movil.png'), fullPage: true });
    await ctx.close();
  }
  {
    C.seccion('Página puente · con sesión: anuncios aislados y enlace con Cuty');
    const ctx = await contexto(b, web, { width: 390, height: 844 }, { sesion: true });
    const p = await ctx.newPage(); p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(`puente enlace: ${e.message}`); });
    await p.clock.install();
    await p.addInitScript(() => { window.open = () => null; });   // el navegador bloquea la pestaña nueva
    await p.goto(`${web.url}/public/puente.html?id=${'a'.repeat(24)}`, { waitUntil: 'domcontentloaded' }); await espera(800);
    const marcos = await p.locator('iframe[src*="anuncio-aislado"]').evaluateAll(ifs => ifs.map(f => [f.style.colorScheme, f.referrerPolicy]));
    const permisos = await p.locator('iframe[src*="anuncio-aislado"]').evaluateAll(ifs => ifs.map(f => [...f.sandbox]));
    const csp = await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    C.prueba('con sesión la publicidad va en marcos con origen aislado y la página no deja cargar scripts externos',
      permisos.length === 4 && permisos.every(x => x.includes('allow-scripts') && !x.includes('allow-same-origin'))
        && !/script-src[^;]* https:(\s|;|$)/.test(csp) && !/bellnewyork|accountut/.test(csp), JSON.stringify(permisos));
    C.prueba('los marcos de anuncios no se pintan de blanco y dicen a la red en qué sitio están (solo el origen)',
      marcos.length === 4 && marcos.every(([cs, rp]) => cs === 'light' && rp === 'origin'), JSON.stringify(marcos));
    const fpsPedido = p.waitForRequest('https://cdn.cuty.io/fps.js', { timeout: 15000 }).catch(() => null);
    await p.clock.runFor(32000);
    await p.waitForFunction(() => getComputedStyle(document.getElementById('success-msg')).display !== 'none', null, { timeout: 15000 });
    C.prueba('se solicita el script oficial FPS', !!(await fpsPedido));
    const [salida] = await Promise.all([p.waitForRequest(/cuty\.io\/fps\?token=/, { timeout: 8000 }).catch(() => null), p.click('#btn')]);
    const destino = salida && Buffer.from(new URL(salida.url()).searchParams.get('link').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
    C.prueba('si el navegador bloquea la pestaña nueva, el enlace se abre en la misma pestaña a través de Cuty',
      destino === 'https://www.mediafire.com/file/abc/juego.zip', salida ? destino : 'no salió hacia cuty.io');
    await ctx.close();
  }
  {
    C.seccion('Página puente · destino interno monetizado (Racing)');
    const ctx = await contexto(b, web, { width: 390, height: 844 });
    const p = await ctx.newPage();
    await p.clock.install();
    await p.route('**/economia/validar-descarga', r => r.fulfill({ json: { success: true, acortador: true, descargaContada: true, link: 'https://lurveta.com/games/racing/index.html' } }));
    await p.goto(`${web.url}/public/puente.html?id=${'a'.repeat(24)}`, { waitUntil: 'domcontentloaded' });
    await p.clock.runFor(32000);
    await p.waitForFunction(() => getComputedStyle(document.getElementById('success-msg')).display !== 'none', null, { timeout: 15000 });
    const [salida] = await Promise.all([p.waitForRequest(/cuty\.io\/fps\?token=/, { timeout: 8000 }).catch(() => null), p.click('#btn')]);
    const destino = salida && Buffer.from(new URL(salida.url()).searchParams.get('link').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
    C.prueba('el destino interno autorizado pasa por Cuty', destino === 'https://lurveta.com/games/racing/index.html', destino || 'no salió hacia cuty.io');
    await ctx.close();
  }
  C.seccion('Página puente · Premium (sin anuncios)');
  const ctx = await contexto(b, web, { width: 390, height: 844 }, { sesion: true, sinAnuncios: true });
  const p = await ctx.newPage(); p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(`puente premium: ${e.message}`); });
  await p.goto(`${web.url}/public/puente.html?id=${'a'.repeat(24)}`, { waitUntil: 'domcontentloaded' }); await espera(1200);
  C.prueba('con Premium no se fuerza el desplazamiento (no hay anuncios que ver)', await p.evaluate(() => document.documentElement.classList.contains('ug-sin-anuncios') && getComputedStyle(document.querySelector('.ug-antes-boton')).minHeight === '0px'));
  await ctx.close();

  C.seccion('Salud general');
  // Ya ocurre en main al cargar con sesión y la API simulada: una promesa rechazada sin motivo («undefined», sin traza).
  // Se informa aparte para no esconderlo, pero no lo causa esta navegación; cualquier otro error sí hace fallar la prueba.
  const previo = errores.filter(e => /^[^:]+: undefined\s*$/.test(e));
  if (previo.length) console.log(`  ⚠ conocido (también en main): ${previo.length} rechazo(s) sin motivo con sesión simulada`);
  const nuevos = errores.filter(e => !previo.includes(e));
  C.prueba('sin errores de JavaScript', nuevos.length === 0, nuevos.slice(0, 5).join('\n'));
  await b.close(); web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
