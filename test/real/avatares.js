#!/usr/bin/env node
/**
 * Fotos de perfil en la app v3 (public/lurveta-avatares.js), en un navegador real con la API simulada (no toca producción).
 * Error de Jhonatan (26 dic 2026): con foto guardada, la cuenta seguía saliendo como una «L» en el Inicio, en Perfil y en Video.
 *  - la cabecera, el menú del perfil, el autor de la Publicación y el autor del Video muestran la foto guardada
 *  - la foto propia sale al instante desde la sesión y la del servidor la corrige
 *  - una cuenta sin foto y una foto que no carga se quedan con la letra
 *  - subir una foto nueva la muestra al momento sin recargar
 *  - las fotos de varias cuentas se piden juntas (una sola petición por lote)
 * Uso: node test/real/avatares.js   (CAPTURAS=dir guarda capturas de celular)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const ID = n => String(n).padStart(24, '0');
const FOTO = u => `https://res.cloudinary.com/demo/image/upload/avatars/${u}.png`;
// Una «foto» que se distingue en las capturas: degradado naranja con un círculo claro
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2A65A"/><stop offset="1" stop-color="#7A3B12"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="50" cy="40" r="18" fill="#FBE7D3"/><ellipse cx="50" cy="92" rx="34" ry="26" fill="#FBE7D3"/></svg>';
const it = (n, o = {}) => ({ _id: ID(n), title: `Pub ${n}`, category: 'Juego', usuario: 'creador', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`, link: 'lurveta:alojado',
  status: 'aprobado', linkStatus: 'online', descargasEfectivas: 3, createdAt: new Date(Date.now() - n * 864e5).toISOString(), description: 'Descripción.', extraData: {}, ...o });
const ITEMS = [it(1), it(2, { usuario: 'sinfoto' }), it(3, { usuario: 'rota' }), it(9, { category: 'Video', title: 'Clip', usuario: 'lurveta', link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })];

async function abrir(b, web, o = {}) {
  const op = { usuario: 'lurveta', fotoLocal: '', retraso: 0, fotos: { lurveta: FOTO('lurveta'), creador: FOTO('creador'), rota: FOTO('rota-404'), sinfoto: '' }, ...o };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(([u, foto]) => {
    try {
      localStorage.setItem('lv3app', '1'); localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.3-P4.8', f: new Date().toISOString() }));
      if (u) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', u); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.3-P4.8', u, s: '*', f: new Date().toISOString() })); }
      if (foto) localStorage.setItem('user_avatar', foto);
    } catch (_) {}
  }, [op.usuario, op.fotoLocal]);
  const visto = { tarjetas: [], fotos: [] };
  await ctx.route('**/*', async r => {
    const q = r.request(), U = new URL(q.url()), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API ? ruta : local ? ruta : null;
    if (U.hostname === 'unpkg.com') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    if (api === null && propio) return r.continue();
    if (U.hostname === 'res.cloudinary.com') {
      if (/\/avatars\//.test(ruta)) { visto.fotos.push(ruta); return /404/.test(ruta) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }); }
      return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#2a2530"/></svg>' });
    }
    if (api === null) return r.abort();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (api === '/usuarios/tarjetas') {
      const pedidos = String(U.searchParams.get('u') || '').split(',').filter(Boolean);
      visto.tarjetas.push(pedidos);
      if (op.retraso) await espera(op.retraso);
      return json({ success: true, tarjetas: Object.fromEntries(pedidos.filter(n => n in op.fotos).map(n => [n, { avatar: op.fotos[n], verificado: 0, estilo: {}, premium: false, seguidores: 0 }])) });
    }
    if (api === '/usuarios/update-avatar') { const d = JSON.parse(q.postData() || '{}'); op.fotos[op.usuario] = d.nuevaFoto; return json({ success: true, avatar: d.nuevaFoto }); }
    if (api.startsWith('/usuarios/perfil-publico/')) { const u = decodeURIComponent(api.split('/').pop()); return json({ success: true, usuario: { usuario: u, avatar: op.fotos[u] || '', banner: '', bio: '', socialLinks: [], publicaciones: 1, seguidores: 0, siguiendo: 0 } }); }
    if (api === '/items') return json(ITEMS);
    if (/^\/items\/[a-f\d]{24}$/.test(api)) return json(ITEMS.find(x => x._id === api.slice(7)) || {});
    if (api === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
    if (api === '/economia/mi-saldo') return json({ success: true, saldo: 0, upcoins: { total: 2480, ganadas: 0, retenidas: 0 } });
    if (api.startsWith('/usuarios/verifica-seguimiento')) return json({ estaSiguiendo: false });
    if (api.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, enSesion: true, version: 'T9.3-P4.8' });
    if (api.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    if (api.startsWith('/comentarios/')) return json([{ usuario: 'creador', texto: 'Muy bueno', fecha: new Date().toISOString() }, { usuario: 'sinfoto', texto: 'Gracias', fecha: new Date().toISOString() }]);
    return json([]);
  });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) errores.push(String(e && e.message)); });
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' });
  await espera(2600);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  return { ctx, p, errores, visto, op };
}
// La foto cargada y a la vista dentro del círculo del selector (la letra queda debajo)
const foto = (p, sel) => p.evaluate(s => {
  const el = document.querySelector(s); if (!el) return { existe: false };
  const img = el.querySelector(':scope > img.lav-foto'), r = el.getBoundingClientRect(), ri = img && img.getBoundingClientRect();
  return { existe: true, foto: !!(img && img.complete && img.naturalWidth > 0 && ri.width >= r.width - 1 && ri.height >= r.height - 1 && getComputedStyle(img).visibility !== 'hidden'),
    letra: (el.textContent || '').trim(), src: img ? img.getAttribute('src') : '' };
}, sel);
const captura = async (p, nombre) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, nombre) }); };

(async () => {
  const C = contador('Fotos de perfil (app v3)');
  const web = await servirRaiz(), b = await navegador();

  C.seccion('Cuenta con foto: Inicio, Perfil, Publicación y Video');
  {
    const { ctx, p, errores, visto } = await abrir(b, web);
    await p.waitForFunction(() => document.querySelector('#v3app header [data-a="perfil"] img.lav-foto')?.naturalWidth > 0, null, { timeout: 8000 }).catch(() => {});
    const cab = await foto(p, '#v3app header [data-a="perfil"]');
    C.prueba('Inicio: el botón del perfil muestra la foto, no la «L»', cab.foto, JSON.stringify(cab));
    C.prueba('la miniatura se pide recortada a la cara y al tamaño del círculo', /c_fill,g_face,w_\d+,h_\d+/.test(cab.src), cab.src);
    await captura(p, 'avatar-1-inicio.png');
    await p.locator('#v3app [data-a="perfil"]').first().click(); await espera(1500);
    const menu = await foto(p, '#v3app main [data-av="lurveta"]');
    C.prueba('Perfil: el círculo grande muestra la foto', menu.foto, JSON.stringify(menu));
    await captura(p, 'avatar-2-perfil.png');
    await p.evaluate(id => window.LurvetaV3.abrir(todosLosItems.find(x => x._id === id)), ID(1)); await espera(1800);
    await p.waitForFunction(() => document.querySelector('#v3app [data-a="autor"][data-av] img.lav-foto')?.naturalWidth > 0, null, { timeout: 6000 }).catch(() => {});
    const autor = await foto(p, '#v3app [data-a="autor"][data-av]');
    C.prueba('Publicación: el autor (@creador) sale con su foto', autor.foto, JSON.stringify(autor));
    await captura(p, 'avatar-3-publicacion.png');
    await p.evaluate(id => window.UGVideos && window.UGVideos.abrir(id), ID(9)); await espera(2500);
    // Solo el clip a la vista (los demás cargan su foto al llegar a ellos)
    const aLaVista = () => [...document.querySelectorAll('.ugv-av[data-av]')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
    await p.waitForFunction(f => (0, eval)(f)().some(x => x.querySelector('img.lav-foto')?.naturalWidth > 0), aLaVista.toString(), { timeout: 6000 }).catch(() => {});
    const vid = await p.evaluate(f => (0, eval)(f)().map(x => ({ u: x.dataset.av, foto: !!(x.querySelector('img.lav-foto')?.naturalWidth > 0) })), aLaVista.toString());
    C.prueba('Video: el autor del clip a la vista sale con su foto', vid.length > 0 && vid.every(x => x.foto), JSON.stringify(vid));
    await captura(p, 'avatar-4-video.png');
    const lotes = await p.evaluate(() => window.LurvetaAvatar.lotes()), pedidos = lotes.flat();
    C.prueba('cada cuenta se pide una sola vez, en lotes', pedidos.length > 0 && pedidos.length === new Set(pedidos).size && lotes.length <= 3, JSON.stringify(lotes));
    C.prueba('la foto propia queda en la sesión para la próxima visita', await p.evaluate(() => localStorage.getItem('user_avatar')) === FOTO('lurveta'));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Sin foto o con una foto que no carga: queda la letra');
  {
    const { ctx, p, errores } = await abrir(b, web, { usuario: 'sinfoto' });
    await espera(800);
    const cab = await foto(p, '#v3app header [data-a="perfil"]');
    C.prueba('cuenta sin foto: el botón del perfil muestra la inicial', !cab.foto && cab.letra === 'S', JSON.stringify(cab));
    await p.evaluate(id => window.LurvetaV3.abrir(todosLosItems.find(x => x._id === id)), ID(3)); await espera(2200);
    const rota = await foto(p, '#v3app [data-a="autor"][data-av]');
    C.prueba('foto que no carga (404): se quita y queda la inicial', !rota.foto && rota.letra === 'R' && !rota.src, JSON.stringify(rota));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  C.seccion('Foto propia al instante y foto nueva sin recargar');
  {
    // El servidor tarda: la foto guardada en la sesión se ve ya; la del servidor (otra) la reemplaza al llegar
    const { ctx, p, errores, op } = await abrir(b, web, { fotoLocal: FOTO('vieja'), retraso: 5000 });
    const antes = await foto(p, '#v3app header [data-a="perfil"]');
    C.prueba('la foto propia sale al abrir, antes de que responda el servidor', antes.foto && /vieja/.test(antes.src), JSON.stringify(antes));
    await espera(5200);
    const luego = await foto(p, '#v3app header [data-a="perfil"]');
    C.prueba('al responder el servidor se usa la foto guardada en la cuenta', luego.foto && /lurveta\.png/.test(luego.src), JSON.stringify(luego));
    // Subir una foto nueva (el selector de imágenes se simula): se ve al momento en la cabecera y en el menú
    await p.evaluate(() => { window.pfImageUpload = async () => 'https://res.cloudinary.com/demo/image/upload/avatars/nueva.png'; });
    await p.locator('#v3app [data-a="perfil"]').first().click(); await espera(1200);
    // «Editar perfil» (el mismo botón que en el perfil público) y «Subir foto»
    await p.evaluate(() => { const x = document.createElement('button'); x.dataset.a = 'editar-perfil'; document.querySelector('#v3app main').appendChild(x); x.click(); }); await espera(1800);
    const hay = await p.evaluate(() => !!document.querySelector('#v3app [data-a="ep-avatar"]'));
    if (hay) { await p.locator('#v3app [data-a="ep-avatar"]').first().click(); await espera(1500); }
    await p.evaluate(() => window.LurvetaV3.ir('profile')); await espera(1200);
    const nueva = await p.evaluate(() => [...document.querySelectorAll('[data-av="lurveta"]')].map(x => x.querySelector('img.lav-foto')?.getAttribute('src') || ''));
    C.prueba('«Subir foto» guarda la foto y la muestra al momento en el perfil, sin recargar', hay && /nueva\.png/.test(op.fotos.lurveta) && nueva.length > 0 && nueva.every(s => /nueva\.png/.test(s)), JSON.stringify({ hay, nueva, guardada: op.fotos.lurveta }));
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' || '));
    await ctx.close();
  }

  await b.close(); web.cerrar && web.cerrar();
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
