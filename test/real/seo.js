#!/usr/bin/env node
/**
 * SEO de extremo a extremo (sin tocar producción):
 *  - <head> de las páginas públicas clave: título y descripción únicos, canónica propia, sin noindex donde no toca,
 *    Open Graph / X completos, imagen de vista previa real de 1200×630, JSON-LD válido y un solo <h1>
 *  - portada (https://lurveta.com/ = la landing): título, descripción, JSON-LD con FAQPage, H1, palabras clave y enlaces SEO;
 *    el puente /public/biblioteca.html solo apunta (canónica) a la portada
 *  - todos los enlaces internos de la portada existen
 *  - sitemap: el del servidor real y el publicado (public/sitemap.xml) con la portada primero, sin biblioteca.html
 *    ni URLs no canónicas (?id=); limpiarSitemap() repara uno viejo y es idempotente
 *  (los parámetros, el puente y el service worker se prueban en migracion.js)
 *  - móvil y escritorio sin desborde
 * Uso: node test/real/seo.js   (CAPTURAS=dir)
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { navegador, contador, requerir, esErrorSandboxPlaywright } = require('./util');
const REPO = path.join(__dirname, '..', '..');
const espera = ms => new Promise(r => setTimeout(r, ms));
const CAPT = process.env.CAPTURAS;

function servirRepo() {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.xml': 'application/xml' };
  return new Promise(ok => { const s = http.createServer((req, res) => {
    let f = path.join(REPO, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
    if (!f.startsWith(REPO)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  }); s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, cerrar: () => s.close() })); });
}
const meta = (h, re) => (h.match(re) || [])[1] || '';
function cabecera(html) {
  const head = html.slice(0, html.indexOf('</head>'));
  return {
    title: meta(head, /<title>([^<]*)<\/title>/), desc: meta(head, /<meta name="description" content="([^"]*)"/),
    canon: meta(head, /<link rel="canonical" href="([^"]*)"/), robots: meta(head, /<meta name="robots" content="([^"]*)"/),
    ogTitle: meta(head, /<meta property="og:title"\s+content="([^"]*)"/), ogDesc: meta(head, /<meta property="og:description"\s+content="([^"]*)"/),
    ogImg: meta(head, /<meta property="og:image"\s+content="([^"]*)"/), ogUrl: meta(head, /<meta property="og:url"\s+content="([^"]*)"/),
    tw: meta(head, /<meta name="twitter:card"\s+content="([^"]*)"/),
    ld: [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]),
    h1: (html.match(/<h1[\s>]/g) || []).length,
  };
}
function tamPng(buf) { return buf.slice(1, 4).toString() === 'PNG' ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null; }
function tamJpg(buf) { let i = 2; while (i < buf.length) { if (buf[i] !== 0xFF) return null; const m = buf[i + 1], L = buf.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xC3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + L; } return null; }

(async () => {
  const C = contador('SEO: portada, metadatos, datos estructurados, vistas previas y sitemap');
  // Las páginas por publicación, tema y creador las genera el catálogo real (scripts/generar-paginas.js): con un catálogo
  // pequeño puede no haber temas, y su carpeta no existe. Publicación y creador se exigen siempre; el tema, si lo hay.
  const pick = dir => { const d = path.join(REPO, 'public', dir); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.html') && !/^[a-f\d]{24}\.html$/.test(f))[0] : undefined; };
  const hayTemas = !!pick('j');
  const PAGINAS = [
    ['portada', 'index.html', 'https://lurveta.com/'],
    ['publicación', `public/p/${pick('p')}`, null], ...(hayTemas ? [['tema', `public/j/${pick('j')}`, null]] : []), ['creador', `public/u/${pick('u')}`, null],
    ['guía de blogs', 'public/blogs-guia.html', 'https://lurveta.com/public/blogs-guia.html'],
  ];
  C.prueba('hay páginas generadas de publicación y de creador', !!pick('p') && !!pick('u'));
  C.seccion('Metadatos en el HTML (lo que leen Google, WhatsApp, Facebook, Discord, Telegram y X)');
  const vistos = { title: new Map(), desc: new Map() };
  for (const [n, f, canonEsperada] of PAGINAS) {
    const h = cabecera(fs.readFileSync(path.join(REPO, f), 'utf8'));
    const canon = canonEsperada || 'https://lurveta.com/' + f;
    const ldOk = h.ld.every(j => { try { JSON.parse(j); return true; } catch (_) { return false; } });
    C.prueba(`${n}: título (${h.title.length} car.) y descripción (${h.desc.length} car.)`, h.title && h.title.length <= 75 && h.desc.length >= 50 && h.desc.length <= 170, `${h.title} · ${h.desc}`);
    C.prueba(`${n}: canónica propia, indexable`, h.canon === canon && !/noindex/.test(h.robots), `${h.canon} · ${h.robots}`);
    C.prueba(`${n}: Open Graph y X completos`, h.ogTitle && h.ogDesc && /^https:\/\//.test(h.ogImg) && h.ogUrl === canon && h.tw === 'summary_large_image', JSON.stringify({ og: h.ogUrl, img: h.ogImg, tw: h.tw }));
    C.prueba(`${n}: JSON-LD válido y un solo <h1>`, h.ld.length > 0 && ldOk && h.h1 === 1, `ld ${h.ld.length} · válido ${ldOk} · h1 ${h.h1}`);
    for (const k of ['title', 'desc']) { if (vistos[k].has(h[k])) C.prueba(`${n}: ${k} distinto del de ${vistos[k].get(h[k])}`, false, h[k]); vistos[k].set(h[k], n); }
  }
  C.prueba('títulos y descripciones distintos en todas las páginas', vistos.title.size === PAGINAS.length && vistos.desc.size === PAGINAS.length);
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const raiz = cabecera(html);
  const grafo = JSON.parse(raiz.ld[0])['@graph'] || [];
  C.prueba('portada: Organization + WebSite (buscador en /?q=) + WebPage + FAQPage', ['Organization', 'WebSite', 'WebPage', 'FAQPage'].every(t => grafo.some(x => x['@type'] === t)) && grafo.find(x => x['@type'] === 'WebSite').potentialAction?.target?.urlTemplate === 'https://lurveta.com/?q={search_term_string}' && grafo.every(x => !/biblioteca\.html/.test(JSON.stringify(x))), JSON.stringify(grafo.map(x => x['@type'])));
  const faqLd = (grafo.find(x => x['@type'] === 'FAQPage')?.mainEntity || []).map(q => q.name), faqHtml = [...html.matchAll(/<summary[^>]*>([^<]+)<\/summary>/g)].map(m => m[1].trim());
  C.prueba(`FAQPage = las preguntas visibles de la portada (${faqLd.length})`, faqLd.length >= 4 && faqLd.every(q => faqHtml.includes(q)), JSON.stringify({ faqLd, faqHtml }));
  C.prueba('título y descripción de la portada con las palabras clave', /^Lurveta \| /.test(raiz.title) && ['juegos', 'mods', 'apps', 'creadores independientes'].every(k => raiz.title.toLowerCase().includes(k)) && ['juegos', 'mods', 'apps', 'pc', 'android', 'blog'].every(k => raiz.desc.toLowerCase().includes(k)), `${raiz.title} · ${raiz.desc}`);
  const h1 = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const visible = html.slice(html.indexOf('<body')).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<!--SEO:ENLACES-->[\s\S]*?<!--\/SEO:ENLACES-->/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase();   // texto propio de la portada, sin la lista de enlaces generada
  C.prueba('H1 con la propuesta de valor', h1 === 'Todo lo que se crea, vive aquí.', h1);
  const claves = ['juegos', 'mods', 'aplicaciones', 'descargas', 'desarrolladores independientes', 'creadores de contenido', 'creadores independientes', 'blog', 'videos', 'monetizar'].filter(k => !visible.includes(k));
  C.prueba(`palabras clave en el texto visible (${visible.split(' ').length} palabras)`, !claves.length && visible.split(' ').length >= 600, 'faltan: ' + claves.join(', '));
  C.prueba('la lista de enlaces SEO generada sigue en la portada (pie «Explora Lurveta»)', /<nav class="ug-explora[^"]*"[\s\S]*<!--SEO:ENLACES-->[\s\S]*<!--\/SEO:ENLACES-->[\s\S]*<\/nav>/.test(html));
  C.prueba('un solo H1 y sin estilos en línea (la CSP no los permite)', (html.match(/<h1[\s>]/g) || []).length === 1 && !/\sstyle="/.test(html.slice(html.indexOf('<body'))));
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])), anclas = [...html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
  C.prueba(`anclas del menú llevan a secciones que existen (${anclas.length})`, !/<base\s/i.test(html) && anclas.every(a => ids.has(a)), anclas.filter(a => !ids.has(a)).join(' '));
  C.prueba('la portada enlaza a la biblioteca', /href="public\/biblioteca\.html"/.test(html));
  const puente = cabecera(fs.readFileSync(path.join(REPO, 'public/biblioteca.html'), 'utf8'));
  C.prueba('biblioteca: canónica a la portada e indexación permitida', puente.canon === 'https://lurveta.com/' && !/\bnoindex\b/i.test(puente.robots || ''), JSON.stringify(puente));
  const otras = ['public/p', 'public/j', 'public/u'].filter(d => fs.existsSync(path.join(REPO, d))).flatMap(d => fs.readdirSync(path.join(REPO, d)).filter(f => f.endsWith('.html')).map(f => cabecera(fs.readFileSync(path.join(REPO, d, f), 'utf8')).canon));
  C.prueba(`las páginas generadas no se canonizan todas a la portada (${otras.filter(c => c === 'https://lurveta.com/').length}/${otras.length})`, otras.length > 0 && !otras.includes('https://lurveta.com/'));
  const jpg = fs.readFileSync(path.join(REPO, 'public/og-upgames.jpg')), dims = tamJpg(jpg);
  C.prueba(`imagen de vista previa real de 1200×630 y liviana (${Math.round(jpg.length / 1024)} KB)`, dims && dims[0] === 1200 && dims[1] === 630 && jpg.length < 300 * 1024, JSON.stringify(dims));
  C.prueba('raíz /sitemap.xml: índice que apunta al sitemap real', /<sitemapindex[\s\S]*https:\/\/lurveta\.com\/public\/sitemap\.xml/.test(fs.readFileSync(path.join(REPO, 'sitemap.xml'), 'utf8')));
  const robots = fs.readFileSync(path.join(REPO, 'robots.txt'), 'utf8');
  C.prueba('robots.txt deja rastrear la portada y la biblioteca y declara el sitemap', /User-agent: \*[\s\S]*Allow: \//.test(robots) && !/^Disallow: \/\s*$/m.test(robots.split('User-agent: PetalBot')[0]) && /Sitemap: https:\/\/lurveta\.com\/public\/sitemap\.xml/.test(robots));
  // sin <base>: los relativos y los absolutos cuelgan de la raíz
  const hrefs = [...html.matchAll(/href="([^"#:?]+)[^"]*"/g)].map(m => m[1]).filter(h => !/^\/\/|\.css$|^\/$/.test(h) && /\.html$/.test(h));
  const rotos = hrefs.filter(h => !fs.existsSync(path.join(REPO, h.startsWith('/') ? h.slice(1) : h.replace(/^\.\//, ''))));
  C.prueba(`enlaces internos de la portada existen (${hrefs.length})`, hrefs.length > 10 && rotos.length === 0, rotos.join(', '));
  const enlaces = (html.match(/<!--SEO:ENLACES-->([\s\S]*?)<!--\/SEO:ENLACES-->/) || [])[1] || '';
  const nTemas = hayTemas ? fs.readdirSync(path.join(REPO, 'public', 'j')).filter(f => f.endsWith('.html')).length : 0;
  C.prueba('la portada enlaza temas (los que haya, hasta 3), publicaciones y secciones rastreables (absolutos)', (enlaces.match(/href="\/public\/j\//g) || []).length >= Math.min(3, nTemas) && /href="\/public\/p\//.test(enlaces) && /href="\/public\/blogs-guia\.html"/.test(enlaces) && !/href="\.\//.test(enlaces), enlaces.slice(0, 200));
  C.seccion('Sitemap publicado (public/sitemap.xml) y su saneado');
  const Seo = require(path.join(REPO, 'modulos/seo.js'));
  const pub = fs.readFileSync(path.join(REPO, 'public/sitemap.xml'), 'utf8'), locsPub = [...pub.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]);
  C.prueba('public/sitemap.xml: la portada primero, sin biblioteca.html ni ?id=', locsPub[0] === 'https://lurveta.com/' && !locsPub.some(l => /biblioteca\.html|\?id=/.test(l)) && locsPub.filter(l => l === 'https://lurveta.com/').length === 1, locsPub.slice(0, 3).join(' · '));
  const viejo = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://upgames.games/public/biblioteca.html</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>\n<url><loc>https://upgames.games/public/blogs-guia.html</loc></url>\n</urlset>\n';
  const limpio = Seo.limpiarSitemap(viejo), locsL = [...limpio.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]);
  C.prueba('limpiarSitemap(): quita biblioteca.html y pone la portada primero', locsL[0] === 'https://lurveta.com/' && !locsL.some(l => /biblioteca/.test(l)) && locsL.includes('https://lurveta.com/public/blogs-guia.html'), locsL.join(' · '));
  C.prueba('limpiarSitemap() es idempotente', Seo.limpiarSitemap(limpio) === limpio && Seo.limpiarSitemap(pub) === pub);

  C.seccion('Portada en el navegador (primera visita = lo que ve Google)');
  const web = await servirRepo(), b = await navegador();
  try {
    for (const [n, vp] of [['móvil estrecho', { width: 320, height: 700 }], ['móvil', { width: 390, height: 844 }], ['escritorio', { width: 1440, height: 900 }]]) {
      const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block' }); await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(); const err = []; p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message); });
      await p.goto(web.url + '/', { waitUntil: 'load' }); await espera(700);
      const r = await p.evaluate(() => {
        const h = document.querySelector('h1'), hr = h?.getBoundingClientRect();
        return { url: location.pathname, h1: h?.innerText.replace(/\s+/g, ' ').trim(), h1Visible: !!hr && hr.width > 100 && hr.height > 10 && hr.top < innerHeight,
          lib: !!document.getElementById('main-view'), sobra: document.documentElement.scrollWidth - innerWidth,
          ctas: [...document.querySelectorAll('a[href="login.html?registro=1"]')].filter(a => a.getBoundingClientRect().width > 0).length,
          tira: document.querySelectorAll('#lp-tira a[href]').length, tiraOculta: document.querySelector('.v3l-tira-sec')?.hidden === true, faq: document.querySelectorAll('#preguntas details').length };
      });
      C.prueba(`${n}: portada independiente en / con H1 visible al cargar`, r.url === '/' && r.h1Visible && r.h1 === 'Todo lo que se crea, vive aquí.' && !r.lib, JSON.stringify(r));
      C.prueba(`${n}: llamadas a crear cuenta y preguntas; sin API, la tira de proyectos queda oculta y sin publicaciones viejas`, r.ctas >= 2 && r.tira === 0 && r.tiraOculta && r.faq >= 4, JSON.stringify(r));
      const explorar = p.locator('#ug-explorar-biblioteca');
      await explorar.focus();
      await Promise.all([p.waitForURL('**/public/biblioteca.html', { waitUntil: 'domcontentloaded' }), p.keyboard.press('Enter')]);
      C.prueba(`${n}: Explorar abre la biblioteca`, await p.locator('#main-view').count() === 1);
      const malos = err.filter(e => e !== 'undefined');   // rechazo sin motivo sin API: conocido, también antes de la migración (ver navegacion.js)
      C.prueba(`${n}: sin desborde horizontal ni errores`, r.sobra <= 1 && !malos.length, `${r.sobra}px ${malos.join(' | ')}`);
      if (CAPT) await p.screenshot({ path: path.join(CAPT, `portada-${n}.png`), fullPage: n === 'móvil' });
      await ctx.close();
    }
    // Lo borrado deja de ofrecerse aunque los archivos generados aún no se hayan rehecho (public/lurveta-vigentes.js y 404.html)
    {
      const id = n => String(n).padStart(24, 'a'), [MUERTA, VIVA, NUEVA] = [id(1), id(2), id(3)];
      const it = (i, title) => ({ id: i, title, description: 'Publicación de prueba', category: 'Video', usuario: 'creador', fecha: '2026-12-01T00:00:00.000Z', image: '', images: [] });
      const muerta = it(MUERTA, 'Video borrado'), viva = it(VIVA, 'Video vivo');
      const bloque = Seo.enlacesPortada({ items: [muerta, viva], perfiles: [{ usuario: 'creador' }] }), cors = { 'Access-Control-Allow-Origin': '*' };
      const nuevo = async (modo = 'bien') => {
        const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => {
          const u = new URL(r.request().url());
          if (modo === 'caida') return r.abort();
          if (u.pathname === '/seo/vigentes') return r.fulfill({ status: modo === 'viejo' ? 404 : 200, headers: cors, json: modo === 'vacio' ? { success: true, total: 0, vigentes: [], recientes: [] } : { success: true, total: 2, vigentes: u.searchParams.get('ids').split(',').filter(x => x === VIVA), recientes: [{ id: NUEVA, title: 'Recién <b>aprobada</b>' }, { id: VIVA, title: 'Video vivo' }] } });
          if (u.pathname.startsWith('/items/')) return r.fulfill({ status: u.pathname.endsWith(MUERTA) ? 404 : 200, headers: cors, json: {} });
          return r.abort();
        });
        const html404 = fs.readFileSync(path.join(REPO, '404.html'), 'utf8'), deHtml = (body, status = 200) => ({ status, contentType: 'text/html; charset=utf-8', body });
        await ctx.route(web.url + '/', r => r.fulfill(deHtml(Seo.ponerEnlacesPortada(html, bloque))));
        await ctx.route(web.url + '/public/p/viva.html', r => r.fulfill(deHtml(Seo.pagina(viva, null, { relacionados: [muerta] }))));
        await ctx.route(web.url + '/public/p/muerta.html', r => r.fulfill(deHtml(Seo.pagina(muerta, null, { relacionados: [viva] }))));
        await ctx.route(web.url + '/public/u/creador.html', r => r.fulfill(deHtml(Seo.paginaPerfil({ usuario: 'creador', items: [muerta, viva] }))));
        await ctx.route(new RegExp('/public/p/retirada-[a-f0-9]{24}\\.html'), r => r.fulfill(deHtml(html404, 404)));
        const p = await ctx.newPage(), err = []; p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message); });
        const abrir = async (ruta, foto) => { await p.goto(web.url + ruta, { waitUntil: 'load' }); await espera(600); if (CAPT && foto) await p.screenshot({ path: path.join(CAPT, `vigentes-${foto}.png`), fullPage: true }); };
        const lista = () => p.evaluate(() => [...document.querySelectorAll('a[href*="/p/"], .lp-explora a[href^="/?id="]')].map(a => a.getAttribute('href') + '|' + a.textContent));
        return { ctx, p, err, abrir, lista };
      };
      const x = await nuevo();
      await x.abrir('/', 'portada');
      let l = await x.lista();
      C.prueba('portada: sale lo borrado, sigue lo vigente y entra lo recién aprobado (como texto, sin HTML)', l.length === 2 && l[0] === `/?id=${NUEVA}|Recién <b>aprobada</b>` && l[1].includes(VIVA) && !l.join().includes(MUERTA) && await x.p.locator('.lp-explora a[href="/public/u/creador.html"]').count() === 1, JSON.stringify(l));
      if (CAPT) await x.p.locator('.v3l-pie').screenshot({ path: path.join(CAPT, 'vigentes-pie.png') });
      await x.abrir('/public/p/viva.html', 'ficha-viva');
      C.prueba('ficha vigente: igual que antes e indexable; la relacionada borrada y su título se quitan', await x.p.evaluate(() => document.querySelector('h1').textContent === 'Video vivo' && !!document.querySelector('a.btn[href*="?id="]') && !document.querySelector('meta[name="robots"]') && !document.querySelector('.rel') && ![...document.querySelectorAll('h2')].some(h => /interesar/.test(h.textContent))));
      await x.abrir('/public/p/muerta.html', 'ficha-borrada');
      C.prueba('ficha borrada: lo dice, no ofrece «Ver el video», pide noindex y conserva la relacionada vigente', await x.p.evaluate(() => /ya no está disponible/.test(document.querySelector('h1').textContent) && document.querySelector('meta[name="robots"]')?.content === 'noindex' && !document.querySelector('video, a[href*="?id="], script[type="application/ld+json"]') && document.querySelectorAll('.rel a').length === 1));
      await x.abrir('/public/u/creador.html');
      l = await x.lista(); C.prueba('perfil del creador: sin la borrada', l.length === 1 && l[0].includes(VIVA), JSON.stringify(l));
      await x.abrir(`/public/p/retirada-${MUERTA}.html`, '404-borrada');
      C.prueba('dirección ya retirada (404): lo explica y no rebota a la biblioteca', new URL(x.p.url()).pathname.includes('/p/retirada-') && await x.p.evaluate(() => /ya no está disponible/.test(document.querySelector('h1').textContent) && getComputedStyle(document.querySelector('h1')).visibility === 'visible'), x.p.url());
      await x.p.goto(web.url + `/public/p/retirada-${VIVA}.html`).catch(() => {}); await espera(900);
      C.prueba('dirección vieja de una que existe: abre la publicación como siempre', /[?&]id=a+2$/.test(x.p.url()), x.p.url());
      C.prueba('sin errores de JavaScript', !x.err.filter(e => e !== 'undefined').length, x.err.join(' | '));
      await x.ctx.close();
      for (const [modo, n] of [['caida', 'sin servidor'], ['viejo', 'con un servidor anterior'], ['vacio', 'con un catálogo vacío inesperado']]) {
        const y = await nuevo(modo);
        await y.abrir('/'); l = await y.lista();
        await y.abrir('/public/p/muerta.html');
        C.prueba(`${n}: no cambia nada`, l.length === 2 && await y.p.evaluate(() => document.querySelector('h1').textContent === 'Video borrado' && !document.querySelector('meta[name="robots"]')), JSON.stringify(l));
        await y.ctx.close();
      }
    }
    // Videos de presentación (bajo la portada y antes de «Para creadores»): no se descargan hasta que asoman, van en bucle y sin mandos; el sonido entra con el primer toque y sale con el video
    for (const [id, archivo] of [['lp-video', 'plataforma'], ['lp-video2', 'orbita']])
    for (const [disp, vp, reducedMotion] of [['móvil', { width: 390, height: 844 }, 'no-preference'], ['escritorio', { width: 1440, height: 900 }, 'no-preference'], ['móvil con reducir movimiento', { width: 390, height: 844 }, 'reduce']]) {
      const n = `${disp} · ${archivo}`, marco = `.v3l-pres-marco:has(#${id})`, toque = `${marco} .v3l-pres-toque`;
      const ctx = await b.newContext({ viewport: vp, reducedMotion, serviceWorkers: 'block' }); await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(), pedidos = []; p.on('request', q => { if (q.url().includes(`/${archivo}.webm`)) pedidos.push(q.url()); });
      await p.goto(web.url + '/', { waitUntil: 'load' }); await espera(700);
      const alCargar = pedidos.length, estado = () => p.evaluate(([id, marco, toque]) => { const v = document.getElementById(id), m = document.querySelector(marco).getBoundingClientRect();
        return { anda: !v.paused && v.currentTime > 0, suena: !v.paused && !v.muted && v.volume > .95, callado: v.paused || v.muted || v.volume === 0, pausa: v.paused, loop: v.loop, controls: v.controls, nombre: document.querySelector(toque).getAttribute('aria-label'),
          botones: [...document.querySelectorAll('.v3l-pres button')].map(x => x.innerText.trim()).join(''), prop: +(m.width / m.height).toFixed(2), alto: m.height, ventana: innerHeight }; }, [id, marco, toque]);
      const hasta = async f => { let q; for (let i = 0; i < 60; i++) { q = await estado(); if (f(q)) break; await espera(250); } return q; };   // sin waitForFunction: la CSP de la portada no deja evaluar texto
      const ir = () => p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), marco);
      await ir();
      if (reducedMotion === 'reduce') { await espera(1200); let q = await estado();
        C.prueba(`${n}: el video de presentación no arranca solo ni se descarga`, !q.anda && !pedidos.length && q.nombre === 'Reproducir el video con sonido', JSON.stringify({ q, pedidos }));
        await p.locator(toque).click(); q = await hasta(x => x.suena); C.prueba(`${n}: tocarlo lo reproduce con sonido`, q.suena, JSON.stringify(q));
        await p.locator(toque).click(); q = await hasta(x => x.pausa); C.prueba(`${n}: tocarlo otra vez lo pausa`, q.pausa, JSON.stringify(q)); await ctx.close(); continue; }
      let e = await hasta(x => x.anda);
      C.prueba(`${n}: el video de presentación se descarga al asomar y arranca solo, en bucle y sin mandos`, alCargar === 0 && pedidos.length > 0 && e.anda && e.loop && !e.controls && e.botones === '', JSON.stringify({ alCargar, e }));
      C.prueba(`${n}: el video vertical se ve entero`, e.prop === 0.56 && e.alto <= e.ventana, JSON.stringify(e));
      await p.mouse.click(5, 20); e = await hasta(x => x.suena);
      C.prueba(`${n}: el primer toque en la página activa el sonido`, e.suena && e.nombre === 'Silenciar el video', JSON.stringify(e));
      await p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })); e = await hasta(x => x.pausa);
      C.prueba(`${n}: fuera de la vista se calla y se pausa`, e.pausa && e.callado, JSON.stringify(e));
      await ir(); e = await hasta(x => x.suena); C.prueba(`${n}: al volver suena otra vez`, e.suena, JSON.stringify(e));
      await p.locator(toque).click(); e = await hasta(x => x.callado); C.prueba(`${n}: tocar el video lo silencia sin pararlo`, e.callado && !e.pausa && e.nombre === 'Activar el sonido del video', JSON.stringify(e));
      await p.locator(toque).press('Enter'); e = await hasta(x => x.suena); C.prueba(`${n}: con el teclado vuelve el sonido`, e.suena, JSON.stringify(e));
      await ctx.close();
    }
    { // Con los dos ya sonando alguna vez, saltar de uno al otro: nunca suenan a la vez, y silenciar uno vale para los dos
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(); await p.goto(web.url + '/', { waitUntil: 'load' });
      const saltar = id => p.evaluate(async id => { const vs = ['lp-video', 'lp-video2'].map(x => document.getElementById(x)), suena = v => !v.paused && !v.muted && v.volume > 0; let juntos = 0, q;
        document.getElementById(id).scrollIntoView({ block: 'center', behavior: 'instant' });
        for (let i = 0; i < 250; i++) { await new Promise(r => setTimeout(r, 20)); if (vs.every(suena)) juntos++; q = vs.map(v => suena(v) && v.volume > .95); }
        return { juntos, primero: q[0], segundo: q[1], anda: !document.getElementById(id).paused }; }, id);
      await p.mouse.click(5, 20); const a = await saltar('lp-video'), c = await saltar('lp-video2'), d = await saltar('lp-video');
      C.prueba('los dos videos: suena el que se ve y nunca los dos a la vez', a.primero && !a.segundo && c.segundo && !c.primero && d.primero && !d.segundo && !(a.juntos + c.juntos + d.juntos), JSON.stringify([a, c, d]));
      await p.locator('.v3l-pres-marco:has(#lp-video) .v3l-pres-toque').click(); const e = await saltar('lp-video2');
      C.prueba('los dos videos: silenciar uno deja callado el otro', e.anda && !e.primero && !e.segundo, JSON.stringify(e)); await ctx.close();
    }
    { // Navegador que no abre WebM: queda la imagen, sin botones ni descargas
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(), pedidos = []; p.on('request', q => { if (/(plataforma|orbita)\.webm/.test(q.url())) pedidos.push(q.url()); });
      await p.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; }); await p.goto(web.url + '/', { waitUntil: 'load' }); const r = [];
      for (const id of ['lp-video', 'lp-video2']) { await p.locator(`.v3l-pres-marco:has(#${id})`).scrollIntoViewIfNeeded(); await espera(700);
        r.push(await p.evaluate(id => { const v = document.getElementById(id), m = v.closest('.v3l-pres-marco'), i = m.querySelector('img'); return { video: getComputedStyle(v).display, boton: m.querySelector('.v3l-pres-toque').hidden, imagen: i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1' }; }, id)); }
      C.prueba('sin WebM: quedan las dos imágenes fijas, sin botones ni descargas', !pedidos.length && r.every(x => x.video === 'none' && x.boton && x.imagen), JSON.stringify({ r, pedidos })); await ctx.close();
    }
    { // Primera visita sin tocar nada: el navegador bloquea el sonido y el video no puede quedarse parado. Sin p.evaluate, que cuenta como gesto: la página baja sola y cuenta su estado por la consola
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(); let q = null; p.on('console', m => { if (m.text().startsWith('VIDEO ')) q = JSON.parse(m.text().slice(6)); });
      await p.addInitScript(() => addEventListener('load', () => { setTimeout(() => document.querySelector('.v3l-pres-marco').scrollIntoView({ block: 'center', behavior: 'instant' }), 500);
        setInterval(() => { const v = document.getElementById('lp-video'); console.log('VIDEO ' + JSON.stringify({ t: v.currentTime, pausa: v.paused, muted: v.muted, vol: v.volume, gesto: navigator.userActivation.hasBeenActive })); }, 200); }));
      await p.goto(web.url + '/', { waitUntil: 'load' }); for (let i = 0; i < 60 && !(q && q.t > 1.5); i++) await espera(250);
      C.prueba('sin tocar nada: el video anda, y en silencio si el navegador bloquea el sonido', q && !q.gesto && !q.pausa && q.t > 1.5, JSON.stringify(q));
      await p.mouse.click(195, 400); await espera(1800); C.prueba('sin tocar nada: el primer toque, aunque sea en el video, activa el sonido', q && !q.pausa && !q.muted && q.vol > .95, JSON.stringify(q));
      await ctx.close();
    }
    // La tira «Ya se descubren en Lurveta» solo aparece con 4 proyectos con portada o más, y un catálogo pequeño no es un error
    for (const [n, cant] of [['catálogo de 6', 6], ['catálogo de 2', 2]]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); const avisos = [];
      await ctx.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|railway\.app/, r => r.abort());
      await ctx.route(u => u.hostname === 'api.lurveta.com', r => { const u = new URL(r.request().url());
        if (u.pathname === '/errores/cliente') { avisos.push(r.request().postData() || ''); return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); }
        if (u.pathname === '/items') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(Array.from({ length: cant }, (_, i) => ({ _id: String(i + 1).padStart(24, 'a'), title: `Proyecto ${i + 1}`, category: 'Mod', image: `https://res.cloudinary.com/demo/image/upload/p${i}.jpg`, descargasEfectivas: 10 - i }))) });
        return r.abort(); });
      const p = await ctx.newPage(); await p.goto(web.url + '/', { waitUntil: 'load' }); await espera(1500);
      const t = await p.evaluate(() => ({ oculta: document.querySelector('.v3l-tira-sec')?.hidden === true, n: document.querySelectorAll('#lp-tira a[href]').length }));
      if (cant >= 4) C.prueba(`${n}: la tira aparece con sus proyectos`, !t.oculta && t.n === cant, JSON.stringify(t));
      else C.prueba(`${n}: la tira sigue oculta y no manda un aviso de error`, t.oculta && t.n === 0 && !avisos.some(x => /tira de proyectos/.test(x)), JSON.stringify({ t, avisos }));
      await ctx.close();
    }
    const nav = async (ruta, prep) => { const ctx = await b.newContext({ serviceWorkers: 'block' }); await ctx.route(/fonts\.|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      if (prep) await ctx.addInitScript(prep); const p = await ctx.newPage(); await p.goto(web.url + ruta).catch(() => {}); await espera(1200);
      const out = { url: new URL(p.url()).pathname + new URL(p.url()).search + new URL(p.url()).hash, ref: await p.evaluate(() => localStorage.getItem('ug_ref')).catch(() => null) }; await ctx.close(); return out; };
    let r = await nav('/', () => { if (location.pathname === '/') localStorage.setItem('ug_entro', '1'); });
    C.prueba('quien ya usó Lurveta también se queda en / (sin salto a otra URL)', r.url === '/', r.url);
    r = await nav('/?ref=amigo_123');
    C.prueba('enlace de invitación ?ref= se guarda (y la portada se muestra)', r.url === '/?ref=amigo_123' && /amigo_123/.test(r.ref || ''), JSON.stringify(r));
    { const ctx = await b.newContext({ serviceWorkers: 'block' }); await ctx.route(/fonts\.|unpkg\.com|railway\.app|api\.lurveta\.com/, r => r.abort());
      const p = await ctx.newPage(), pedidas = []; p.on('request', q => { if (q.isNavigationRequest()) pedidas.push(new URL(q.url()).pathname + new URL(q.url()).search); });
      await p.goto(web.url + '/?reset_token=abc').catch(() => {}); await espera(1200); await ctx.close();
      // login.html lee el token y luego lo borra de la barra de direcciones: se comprueba la petición
      C.prueba('enlace del correo (?reset_token=) sigue llegando al login con su token', pedidas.includes('/login.html?reset_token=abc'), pedidas.join(' → ')); }
    r = await nav('/#favoritos');
    C.prueba('#sección se queda en la portada', r.url === '/#favoritos', r.url);
  } finally { await b.close(); web.cerrar(); }

  C.seccion('Sitemap del servidor real (/seo/sitemap.xml)');
  const { MongoMemoryServer } = requerir('mongodb-memory-server');
  const m = await MongoMemoryServer.create();
  const PORT = await require('../puerto').puertoLibre();
  const srv = spawn('node', ['index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: m.getUri('upg'), JWT_SECRET: 's'.repeat(40), PORT: String(PORT), NODE_ENV: 'development' } });
  try {
    let xml = '';
    for (let i = 0; i < 60 && !xml; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/seo/sitemap.xml`); if (r.ok) xml = await r.text(); } catch (_) {} if (!xml) await espera(500); }
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]);
    C.prueba('la portada es la primera URL del sitemap', locs[0] === 'https://lurveta.com/', locs.slice(0, 3).join(' · '));
    C.prueba('sin URLs no canónicas (?id=) ni el puente biblioteca.html en el sitemap', !locs.some(l => /\?id=|biblioteca\.html/.test(l)), locs.filter(l => /\?|biblioteca/.test(l)).join(' · '));
    // Borrar y aprobar se notan al instante en /seo/vigentes y en lo que lee la acción, sin esperar a que caduque la caché
    const { MongoClient, ObjectId } = requerir('mongodb'), jwt = requerir('jsonwebtoken'), cli = await MongoClient.connect(m.getUri());
    try {
      const db = cli.db('upg'), A = `http://127.0.0.1:${PORT}`, ahora = new Date(), [uno, dos, tres] = [new ObjectId(), new ObjectId(), new ObjectId()];
      await db.collection('usuarios').insertOne({ usuario: 'seoqa', email: 'seoqa@t.test', password: 'x', emailVerificado: true, createdAt: ahora });
      await db.collection('juegos').insertMany([[uno, 'aprobado'], [dos, 'aprobado'], [tres, 'pendiente']].map(([_id, status]) => ({ _id, usuario: 'seoqa', title: 'Mod ' + status, description: 'x', category: 'Mod', status, linkStatus: 'online', image: '', images: [], createdAt: ahora, updatedAt: ahora })));
      const vigentes = async () => (await (await fetch(`${A}/seo/vigentes?ids=${[uno, dos, tres].join(',')}`)).json());
      const v = await vigentes();
      C.prueba('/seo/vigentes: solo lo aprobado, también en las recientes', v.success && v.total === 2 && v.vigentes.join() === [uno, dos].join() && v.recientes.length === 2, JSON.stringify(v));
      const paginas = async () => (await (await fetch(A + '/seo/paginas.json')).json()).items.map(x => x.id);
      await paginas();
      const r = await fetch(`${A}/items/${uno}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + jwt.sign({ usuario: 'seoqa', email: 'seoqa@t.test', sv: 0 }, 's'.repeat(40), { expiresIn: '1h' }) } });
      const tras = await vigentes(), pag = await paginas();
      C.prueba('borrar una publicación la quita al instante de los dos', r.status === 200 && tras.vigentes.join() === String(dos) && pag.join() === String(dos), JSON.stringify({ s: r.status, tras, pag }));
    } finally { await cli.close(); }
  } finally { srv.kill(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
