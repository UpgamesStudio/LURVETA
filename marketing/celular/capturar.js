#!/usr/bin/env node
/**
 * Capturas REALES del diseño v3 de Lurveta en producción (https://lurveta.com) para la pantalla del celular 3D.
 *   node capturar.js            todas        node capturar.js inicio planes   solo esas
 * Teléfono 390×844 a 3× → capturas/*.webp. Solo lee: lo que no es GET nunca llega al servidor.
 * Las vistas con cuenta (Planes, Perfil, Publicar) usan una sesión de muestra: la interfaz es la real,
 * el saldo es ilustrativo. Las publicaciones con la marca anterior («UPGAMES…») se quitan.
 */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const WEB = 'https://lurveta.com/public/biblioteca.html', API = 'https://api.lurveta.com';
const OUT = path.join(__dirname, 'capturas'), LEGAL = 'T9.1-P4.7';
const VIEJA = /UPGAMES/i;
// La portada guardada de LURVETA RACING aún lleva el arte anterior: se usa el arte oficial actual del juego
const RACING = '6aee9550d50e6d2754da3616', ARTE = 'https://lurveta.com/games/monoplaza/logo.webp';
const limpiar = d => Array.isArray(d) ? d.filter(x => !(x && VIEJA.test(String(x.title || x.titulo || '')))).map(limpiar)
  : d && typeof d === 'object' ? (d._id === RACING && (d.image = ARTE, Array.isArray(d.images) && (d.images = [])), Object.keys(d).forEach(k => { if (d[k] && typeof d[k] === 'object') d[k] = limpiar(d[k]); }), d) : d;
// Datos de cuenta de la sesión de muestra (ilustrativos)
const CUENTA = {
  '/monedas/saldo': { success: true, upcoins: { total: 2480 } },
  '/economia/mi-saldo': { success: true, saldo: 11.6, upcoins: { total: 2480, ganadas: 580, retenidas: 90 }, minRetiroUC: 500, retencion: { dias: 7 }, isVerificado: true, verificadoNivel: 1, emailVerificado: true, metodoCobro: null, juegosElegibles: 2 },
  '/legal/aceptacion': { success: true, aceptada: true, version: LEGAL },
  '/business/me': { success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 },
};

async function abrir(b, sesion, alto = 844, consulta = '') {
  const c = await b.newContext({ viewport: { width: 390, height: alto }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO' });
  await c.addInitScript(([s, v]) => { try {
    localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('ug_mus_off', '1');
    localStorage.setItem('ug_legal_inv', JSON.stringify({ v, f: new Date().toISOString() }));
    if (s) { localStorage.setItem('token', 'muestra-de-sesion-para-capturas-0000000000'); localStorage.setItem('user_admin', 'lurveta'); localStorage.setItem('ug_legal_ses', JSON.stringify({ v, u: 'lurveta', s: '*', f: new Date().toISOString() })); }
  } catch (_) {} }, [sesion, LEGAL]);
  await c.route(u => u.href.startsWith(API), async r => {
    const q = r.request(), ruta = new URL(q.url()).pathname, json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    const cta = sesion && Object.keys(CUENTA).find(k => ruta.startsWith(k));
    if (cta) return json(CUENTA[cta]);
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (q.method() !== 'GET') return json({ success: true });   // solo lectura
    try {
      const h = { ...q.headers() }; delete h.authorization;
      const resp = await r.fetch({ headers: h });
      if (sesion && resp.status() >= 400) return json([]);
      if (!(resp.headers()['content-type'] || '').includes('json')) return r.fulfill({ response: resp });
      json(limpiar(await resp.json()), resp.status());
    } catch (_) { r.abort().catch(() => {}); }
  });
  const p = await c.newPage(); p.on('pageerror', e => console.log('   (error de la página)', e.message.slice(0, 100)));
  await p.goto(WEB + consulta, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForTimeout(7000);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  p.ir = async (s, ms = 4000) => { await p.evaluate(s => document.querySelector(`[data-a="ir"][data-s="${s}"]`)?.click(), s); await p.waitForTimeout(ms); };
  p.toca = async (sel, ms = 4000) => { await p.evaluate(s => document.querySelector(s)?.click(), sel); await p.waitForTimeout(ms); };
  p.foto = async n => {
    const png = path.join(OUT, n + '.png');
    await p.screenshot({ path: png, timeout: 180000 });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '92', path.join(OUT, n + '.webp')]); fs.unlinkSync(png);
    console.log('  ✓', n, await p.evaluate(() => document.documentElement.dataset.v3));
  };
  return p;
}
const SIN_FLOTA = '.v3-flota{display:none!important}';

const TOMAS = {
  async inicio(b) { const p = await abrir(b, false); await p.foto('inicio'); },
  async explorar(b) {   // toma larga: se desplaza dentro del teléfono
    const p = await abrir(b, false, 2600); await p.ir('explore', 6000); await p.addStyleTag({ content: SIN_FLOTA }); await p.foto('explorar');
  },
  async publicacion(b) { const p = await abrir(b, false, 844, '?id=6aee9550d50e6d2754da3616'); await p.waitForTimeout(3000);
    await p.evaluate(() => [...document.querySelectorAll('main *')].filter(e => !e.children.length && /ya no funciona/.test(e.textContent)).forEach(e => e.remove()));   // aviso de enlace caído: fuera del anuncio
    await p.foto('publicacion'); },   // LURVETA RACING, el juego propio
  async nexa(b) { const p = await abrir(b, false); await p.fill('#nx-home', 'Juegos de carreras sin conexión'); await p.foto('nexa'); },   // Nexa pide cuenta: solo se muestra la pregunta, sin inventar la respuesta
  async planes(b) { const p = await abrir(b, true, 1700); await p.ir('economy', 7000); await p.foto('planes'); },
  async perfil(b) { const p = await abrir(b, true); await p.toca('[data-a="perfil"]', 6000); await p.foto('perfil'); },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), cuales = process.argv.slice(2);
  for (const [n, f] of Object.entries(TOMAS)) if (!cuales.length || cuales.includes(n)) { console.log(n); await f(b).catch(e => console.log('  ✗', n, e.message.split('\n')[0])); }
  await b.close();
})();
