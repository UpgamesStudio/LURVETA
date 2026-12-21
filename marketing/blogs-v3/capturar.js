#!/usr/bin/env node
/**
 * Capturas REALES de Lurveta Blogs directamente desde producción (https://lurveta.com/public/blog.html).
 * La interfaz es la de producción v3; los datos del blog son ilustrativos (mockeados en Playwright).
 * Desktop 1440×900 a 2× → capturas/*.webp.
 *
 *   node capturar.js              todas
 *   node capturar.js landing      solo landing
 */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });

const WEB = 'https://lurveta.com/public/blog.html';
const API = 'https://api.lurveta.com';
const espera = ms => new Promise(r => setTimeout(r, ms));

async function foto(page, nombre) {
  const png = path.join(OUT, nombre + '.png');
  await page.screenshot({ path: png, timeout: 60000 });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '92', path.join(OUT, nombre + '.webp')]);
  fs.unlinkSync(png);
  console.log('  ✓', nombre);
}

// Blog de muestra (ilustrativo)
const BLOG_ID = 'demo-blog-001';
const BLOG = {
  _id: BLOG_ID, id: BLOG_ID, titulo: 'Diario de un dev indie', direccion: 'diario-de-un-dev-indie',
  descripcion: 'Cómo hago mi primer videojuego, paso a paso',
  tema: 'gamer', paletaPersonal: null, logo: null, portada: null,
  dominio: null, publicado: true, landing: true, paginaInicio: 'landing', url: 'https://lurveta.com/b/diario-de-un-dev-indie/', estado: 'activo',
  createdAt: '2026-11-15T10:00:00Z', usuario: 'devindie',
  seo: { titulo: 'Diario de un dev indie — Pixel art y gamedev', resumen: 'Un desarrollador independiente comparte su proceso de crear un juego de plataformas desde cero.', etiquetas: ['gamedev', 'pixel art', 'indie'] },
  paginas: [
    { _id: 'p1', slug: 'inicio', nombre: 'Inicio', tipo: 'landing', orden: 0, bloques: [
      { tipo: 'heroe', titulo: 'Hago juegos y lo cuento todo', subtitulo: 'Devlogs semanales de mi primer videojuego de plataformas en pixel art', boton: 'Ver entradas', enlace: '#entradas' },
      { tipo: 'columnas', titulo: 'Lo que encontrarás aquí', items: [
        { icono: '🎮', titulo: 'Devlogs', texto: 'Cada avance documentado' },
        { icono: '🎨', titulo: 'Pixel art', texto: 'Proceso y herramientas' },
        { icono: '💡', titulo: 'Lecciones', texto: 'Lo que he aprendido' },
      ] },
      { tipo: 'cta', titulo: '¿También estás empezando?', subtitulo: 'Sígueme para ver cada paso del camino', boton: 'Seguir', enlace: '#' },
    ] },
  ],
  estadisticas: { visitas: 1247, visitasHoy: 23, entradasPublicadas: 5, ultimaVisita: '2026-12-20T18:30:00Z' },
};
const ENTRADAS = [
  { _id: 'e1', id: 'e1', titulo: 'Devlog #5: Físicas de plataformero', slug: 'devlog-5-fisicas', estado: 'publicada', publicadaEn: '2026-12-18T10:00:00Z', actualizada: '2026-12-18T10:00:00Z', createdAt: '2026-12-18T10:00:00Z', visitas: 342, likes: 28, tipo: 'entrada' },
  { _id: 'e2', id: 'e2', titulo: 'Cómo elegí mi paleta de colores', slug: 'paleta-colores', estado: 'publicada', publicadaEn: '2026-12-10T14:00:00Z', actualizada: '2026-12-10T14:00:00Z', createdAt: '2026-12-10T14:00:00Z', visitas: 198, likes: 15, tipo: 'entrada' },
  { _id: 'e3', id: 'e3', titulo: 'Devlog #4: El editor de niveles', slug: 'devlog-4-editor', estado: 'publicada', publicadaEn: '2026-12-01T09:00:00Z', actualizada: '2026-12-01T09:00:00Z', createdAt: '2026-12-01T09:00:00Z', visitas: 275, likes: 22, tipo: 'entrada' },
  { _id: 'e4', id: 'e4', titulo: 'Mi setup de desarrollo indie', slug: 'setup-dev', estado: 'publicada', publicadaEn: '2026-11-25T11:00:00Z', actualizada: '2026-11-25T11:00:00Z', createdAt: '2026-11-25T11:00:00Z', visitas: 410, likes: 35, tipo: 'entrada' },
  { _id: 'e5', id: 'e5', titulo: 'Devlog #3: Animaciones sprite', slug: 'devlog-3-sprites', estado: 'borrador', actualizada: '2026-12-20T15:00:00Z', createdAt: '2026-11-18T10:00:00Z', visitas: 0, likes: 0, tipo: 'entrada' },
];

// Respuestas de la API mockeada
const RUTAS = {
  '/blogs/temas': null, // pasar al real
  '/blogs/mios': { success: true, blogs: [BLOG] },
  [`/blogs/${BLOG_ID}`]: { success: true, blog: BLOG },
  [`/blogs/${BLOG_ID}/entradas`]: { success: true, entradas: ENTRADAS },
  [`/blogs/${BLOG_ID}/estadisticas`]: (() => {
    const serie90 = Array.from({ length: 90 }, (_, i) => {
      const d = new Date(2026, 11, 21); d.setDate(d.getDate() - (89 - i));
      const n = Math.floor(15 + Math.sin(i * 0.3) * 12 + i * 0.4);
      return { dia: d.toISOString().slice(0, 10), n, u: Math.floor(n * 0.7), rd: Math.floor(n * 0.38), rb: Math.floor(n * 0.25), rs: Math.floor(n * 0.18), ru: Math.floor(n * 0.12), ro: Math.floor(n * 0.07), mo: Math.floor(n * 0.58), pc: Math.floor(n * 0.42), cw: Math.floor(n * 0.04), cr: Math.floor(n * 0.02), cb: Math.floor(n * 0.03), fm: Math.floor(n * 0.01), pe: 0 };
    });
    return { success: true, serie90, hoy: 23, top: ENTRADAS.filter(e => e.estado === 'publicada').map(e => ({ titulo: e.titulo, tipo: 'entrada', vistas: e.visitas })), total: 1247, publicadas: 4, notas: 0, seguidores: 12, descargas: 0, ingresos: 0, ingresosDescargas: 0 };
  })(),
  [`/blogs/${BLOG_ID}/mensajes`]: { success: true, mensajes: [], sinLeer: 0 },
  '/monedas/saldo': { success: true, upcoins: { total: 2480 } },
  '/economia/mi-saldo': { success: true, saldo: 11.6, upcoins: { total: 2480, ganadas: 580, retenidas: 90 }, minRetiroUC: 500, retencion: { dias: 7 }, isVerificado: true, verificadoNivel: 1, emailVerificado: true, metodoCobro: null, juegosElegibles: 2 },
  '/legal/aceptacion': { success: true, aceptada: true, version: 'T9.1-P4.7' },
  '/business/me': { success: true, modo: 'business', rev: 1, workspace: null, espacios: [], invitaciones: 0 },
  '/usuarios/me': { success: true, usuario: 'devindie', email: 'dev@demo.test', emailVerificado: true, premium: false, createdAt: '2026-06-01T00:00:00Z' },
  '/nexus/conversacion': { success: true, mensajes: [] },
};

async function abrirConMock(browser, sesion = true) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-CO' });
  if (sesion) {
    await ctx.addInitScript(() => {
      localStorage.setItem('token', 'muestra-capturas-blog-0000000000');
      localStorage.setItem('user_admin', 'devindie');
      localStorage.setItem('upgames_tutorial_done', '1');
      localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_mus_off', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.1-P4.7', f: new Date().toISOString() }));
      localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.1-P4.7', u: 'devindie', s: '*', f: new Date().toISOString() }));
    });
  }
  const json = (r, o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });

  await ctx.route(u => u.href.startsWith(API), async route => {
    const req = route.request(), ruta = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    // Buscar mock
    console.log(`  [API] ${req.method()} ${ruta}`);
    const mock = Object.entries(RUTAS).filter(([k]) => ruta === k || ruta.startsWith(k + '?') || ruta.startsWith(k + '/')).sort((a, b) => b[0].length - a[0].length)[0];
    if (mock && mock[1] === null) {
      try { const resp = await route.fetch(); return route.fulfill({ response: resp }); } catch (_) { return route.abort(); }
    }
    if (mock) return json(route, mock[1]);
    // POST/PUT sin mock: éxito genérico
    if (req.method() !== 'GET') return json(route, { success: true });
    // GET sin mock: array vacío
    return json(route, []);
  });

  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('  (error)', e.message.slice(0, 100)));
  return { ctx, page: p };
}

// ── Landing (sin sesión) ──
async function landing(browser) {
  console.log('── Landing ──');
  const { ctx, page: p } = await abrirConMock(browser, false);
  await p.goto(WEB, { waitUntil: 'networkidle', timeout: 60000 });
  await espera(3000);
  await foto(p, 'landing');
  await ctx.close();
}

// ── Asistente de creación ──
async function asistente(browser) {
  console.log('── Asistente ──');
  // Sin blogs → muestra el asistente
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-CO' });
  await ctx2.addInitScript(() => {
    localStorage.setItem('token', 'muestra-capturas-blog-0000000000');
    localStorage.setItem('user_admin', 'devindie');
    localStorage.setItem('upgames_tutorial_done', '1');
    localStorage.setItem('ug_onb_hecho', '1');
    localStorage.setItem('ug_mus_off', '1');
    localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.1-P4.7', f: new Date().toISOString() }));
    localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.1-P4.7', u: 'devindie', s: '*', f: new Date().toISOString() }));
  });
  const json = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  await ctx2.route(u => u.href.startsWith(API), async route => {
    const req = route.request(), ruta = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (ruta === '/blogs/temas') { try { return route.fulfill({ response: await route.fetch() }); } catch (_) { return route.abort(); } }
    if (ruta === '/blogs/mios') return json(route, { success: true, blogs: [] }); // sin blogs = asistente
    const mock = Object.entries(RUTAS).find(([k]) => ruta === k || ruta.startsWith(k + '/'));
    if (mock && mock[1]) return json(route, mock[1]);
    if (req.method() !== 'GET') return json(route, { success: true });
    return json(route, []);
  });
  const p = await ctx2.newPage();
  p.on('pageerror', e => console.log('  (error)', e.message.slice(0, 100)));
  await p.goto(WEB, { waitUntil: 'networkidle', timeout: 60000 });
  await espera(4000);
  await foto(p, 'asistente');

  // Llenar formulario
  const titulo = await p.$('input[name=titulo]');
  if (titulo) {
    await titulo.fill('Diario de un dev indie');
    await espera(400);
    const desc = await p.$('input[name=descripcion]');
    if (desc) await desc.fill('Cómo hago mi primer videojuego, paso a paso');
    await espera(400);
    await foto(p, 'asistente-lleno');

    // Elegir tema
    const tema = await p.$('[data-tema="gamer"]');
    if (tema) { await tema.scrollIntoViewIfNeeded(); await tema.click(); await espera(600); }
    await foto(p, 'tema-elegido');
  }
  await ctx2.close();
}

// ── Panel del editor (ya tiene blog) ──
async function editor(browser) {
  console.log('── Editor ──');
  const { ctx, page: p } = await abrirConMock(browser, true);
  await p.goto(WEB, { waitUntil: 'networkidle', timeout: 60000 });
  await espera(5000);
  await foto(p, 'editor-panel');

  // Las secciones internas se abren clicando los items [data-ir] del panel
  // El contenido queda debajo de la lista → scroll y viewport alto
  await p.setViewportSize({ width: 1440, height: 2400 });
  // Entradas: scroll a #vista y capturar con viewport que muestre el contenido completo
  await p.evaluate(() => { const v = document.getElementById('vista'); if (v) v.scrollIntoView({ block: 'start' }); });
  await espera(1000);
  // Capturar fullPage para que incluya todo el contenido scrolleado
  const vistaBox = await p.evaluate(() => { const v = document.getElementById('vista'); if (!v) return null; const r = v.getBoundingClientRect(); return { y: window.scrollY + r.top, h: r.height }; });
  if (vistaBox) {
    await p.setViewportSize({ width: 1440, height: Math.min(Math.ceil(vistaBox.h) + 80, 2400) });
    await p.evaluate(() => { const v = document.getElementById('vista'); if (v) v.scrollIntoView({ block: 'start' }); });
    await espera(500);
  }
  await foto(p, 'entradas');

  for (const { v, nombre, esperar: ms } of [
    { v: 'estadisticas', nombre: 'estadisticas', esperar: 4000 },
    { v: 'tema', nombre: 'temas', esperar: 3000 },
  ]) {
    await p.evaluate(v => { const x = document.querySelector(`[data-ir="${v}"]`) || document.querySelector(`button[data-v="${v}"]`); if (x) x.click(); }, v);
    await espera(ms);
    // Resize viewport to fit content
    const box = await p.evaluate(() => { const v = document.getElementById('vista'); if (!v) return null; return { h: v.scrollHeight }; });
    await p.setViewportSize({ width: 1440, height: Math.min((box?.h || 900) + 200, 2400) });
    await p.evaluate(() => { const v = document.getElementById('vista'); if (v) v.scrollIntoView({ block: 'start' }); });
    await espera(500);
    await foto(p, nombre);
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  await ctx.close();
}

(async () => {
  const cuales = process.argv.slice(2);
  const todas = !cuales.length;
  const b = await chromium.launch();
  try {
    if (todas || cuales.includes('landing')) await landing(b);
    if (todas || cuales.includes('asistente')) await asistente(b);
    if (todas || cuales.includes('editor')) await editor(b);
  } finally {
    await b.close();
  }
  console.log('\n✓ Capturas listas en', OUT);
})();
