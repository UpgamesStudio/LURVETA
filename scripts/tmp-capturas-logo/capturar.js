// TEMPORAL (no se fusiona): capturas a tamaño de celular de los sitios donde va el logo nuevo, con la API simulada.
const path = require('path'), fs = require('fs');
const { servirRaiz, navegador } = require('../../test/real/util');
const Seo = require('../../modulos/seo');
const API = 'https://api.lurveta.com';
const RAIZ = path.join(__dirname, '..', '..');
const out = process.env.CAPTURAS || '.';
const espera = ms => new Promise(r => setTimeout(r, ms));
const ARTE = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 120 63"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1A2147"/><stop offset=".5" stop-color="#3B2259"/><stop offset="1" stop-color="#120F1E"/></linearGradient></defs><rect width="120" height="63" fill="url(#g)"/><circle cx="88" cy="20" r="9" fill="#F6D9A8"/><path d="M0 40c20-10 40-10 60-3s40 5 60-6v32H0z" fill="#191531"/></svg>';
const it = (n, title, category, usuario, dias) => ({ _id: String(n).padStart(24, '0'), title, category, usuario, image: `https://res.cloudinary.com/demo/image/upload/v1/arte${n}.jpg`, link: 'lurveta:alojado',
  status: 'aprobado', linkStatus: 'online', descargasEfectivas: 12, descargas: 12, createdAt: new Date(Date.now() - dias * 864e5).toISOString(), description: 'Publicación de ejemplo para la captura.', extraData: { size: '850 MB', plataforma: 'Android' }, images: [] });
const ITEMS = [it(1, 'Ruta Nocturna', 'Juego', 'sofi.dev', 1), it(2, 'Bloques Plus', 'Mod', 'mateojuega', 2)];

async function contexto(b, web, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', isMobile: true, hasTouch: true, timezoneId: 'America/Bogota', locale: 'es-CO' });
  await ctx.addInitScript(([s, modo, app]) => {
    try {
      localStorage.setItem('lv3app', app); localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1'); localStorage.setItem('ug_modo', modo);
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.2-P4.8', f: new Date().toISOString() })); localStorage.setItem('lv_banner_planes', String(Date.now()));
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', s); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.2-P4.8', u: s, s: '*', f: new Date().toISOString() })); }
    } catch (_) {}
  }, [o.sesion || '', o.modo || 'oscuro', o.app === false ? '0' : '1']);
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !/^\/(public|admin)\//.test(ruta) && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API ? u.slice(API.length) : local ? u.slice(web.url.length) : null;
    if (U.hostname === 'res.cloudinary.com') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: ARTE });
    if (U.hostname === 'lurveta.com') return r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(RAIZ, U.pathname)) });   // imagen del correo
    if (api === null && (propio || /(^|\.)(googleapis|gstatic|unpkg)\.com$/.test(U.hostname))) return r.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    if (api === null) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const p = api.split('?')[0];
    if (p === '/items') return json(ITEMS);
    if (p === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
    if (p.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, version: 'T9.2-P4.8' });
    if (p.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    return json([]);
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('  error de página:', String(e).slice(0, 200)));
  p.on('requestfailed', q => { if (/logo-lurveta|simbolo|icon-|insignia/.test(q.url())) console.log('  NO CARGÓ:', q.url()); });
  p.on('response', q => { if (q.status() >= 400 && /icons\//.test(q.url())) console.log('  ', q.status(), q.url()); });
  return { ctx, p };
}
const quieto = p => p.evaluate(() => { document.getAnimations().forEach(a => { try { a.finish(); } catch (_) { try { a.pause(); } catch (_) {} } }); return document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); });
const medida = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), c = getComputedStyle(e); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), fondo: (c.backgroundImage.match(/logo-[a-z-]+\.svg/) || [e.currentSrc || ''])[0], natural: e.naturalWidth || undefined }; }, sel);

(async () => {
  const web = await servirRaiz(), b = await navegador();
  const toma = async (nombre, url, o = {}) => {
    console.log(nombre);
    try {
      const { ctx, p } = await contexto(b, web, o);
      await p.goto(web.url + url, { waitUntil: 'domcontentloaded' });
      await espera(o.espera || 2500);
      if (o.antes) await o.antes(p);
      await quieto(p);
      if (o.sel) console.log('  ', o.sel, JSON.stringify(await medida(p, o.sel)));
      await p.screenshot({ path: path.join(out, nombre + '.png'), fullPage: !!o.completa });
      await ctx.close();
    } catch (e) { console.log('  FALLÓ', String(e).slice(0, 300)); }
  };

  // 1 · La app (Inicio) sin cuenta y con cuenta
  const app = async p => { await p.evaluate(() => document.getElementById('preloader')?.remove()); await espera(1500); };
  await toma('01-app-inicio-sin-cuenta', '/public/biblioteca.html', { antes: app, espera: 3600, sel: '#v3app header img' });
  await toma('02-app-inicio-con-cuenta', '/public/biblioteca.html', { antes: app, espera: 3600, sesion: 'jhonatan', sel: '#v3app header img' });
  await toma('03-app-explorar', '/public/biblioteca.html', { antes: async p => { await app(p); await p.evaluate(() => window.LurvetaV3 && window.LurvetaV3.ir('explore')); await espera(1200); }, espera: 3600 });
  // 2 · Precarga de la biblioteca
  await toma('04-precarga', '/public/biblioteca.html', { espera: 150, sel: '.pl-logo', antes: async p => { await p.evaluate(() => { const x = document.getElementById('preloader'); if (x) { x.classList.remove('hide'); x.style.cssText += ';opacity:1!important;visibility:visible!important;display:flex!important'; } }); } });
  // 3 · Portada de la raíz: arriba y pie, oscuro y claro
  await toma('05-portada-arriba', '/', { sel: 'header.v3l-top a.v3-marca' });
  await toma('06-portada-pie', '/', { sel: 'footer.v3l-pie a.v3-marca', antes: async p => { await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await espera(800); } });
  await toma('07-portada-arriba-claro', '/', { modo: 'claro', sel: 'header.v3l-top a.v3-marca' });
  await toma('08-portada-pie-claro', '/', { modo: 'claro', sel: 'footer.v3l-pie a.v3-marca', antes: async p => { await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await espera(800); } });
  // 4 · Otras páginas
  await toma('09-acceso', '/login.html', {});
  await toma('10-no-encontrada', '/404.html', { sel: 'b.l' });
  await toma('11-terminos', '/public/terminos_condiciones.html', { sel: '.lg-logo' });
  await toma('12-guia-blogs', '/public/blogs-guia.html', { sel: '.lg-logo' });
  await toma('13-blogs', '/public/blog.html', { sel: '.logo > span', espera: 3500 });
  await toma('14-admin', '/admin/', { sel: '.al-logo img' });
  await toma('15-perfil-publico', '/public/perfil-publico.html?u=sofi.dev', { sel: '.top-bar-logo', espera: 3000 });
  await toma('16-app-de-siempre-sin-v3app', '/public/biblioteca.html', { app: false, antes: app, espera: 3600, sel: '#app-header .hdr-logo' });
  // 5 · Página estática de una publicación (la que ven los buscadores y quien abre un enlace compartido)
  try {
    const html = Seo.pagina(ITEMS[0], null, {});
    fs.writeFileSync(path.join(RAIZ, 'public/p/_muestra-logo.html'), typeof html === 'string' ? html : html.html);
    await toma('17-pagina-de-publicacion', '/public/p/_muestra-logo.html', { sel: '.logo img' });
  } catch (e) { console.log('  FALLÓ la página estática', String(e).slice(0, 300)); }
  // 6 · Correo de verificación (la plantilla real de index.js)
  try {
    const src = fs.readFileSync(path.join(RAIZ, 'index.js'), 'utf8');
    const f = src.match(/function emailVerifTemplate\(usuario, link\) \{[\s\S]*?\n\}\n/)[0];
    const plantilla = new Function(f + '; return emailVerifTemplate;')();
    fs.writeFileSync(path.join(RAIZ, 'public/_muestra-correo.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;padding:16px;background:#1b1b22">${plantilla('jhonatan', 'https://lurveta.com/')}</body>`);
    await toma('18-correo-de-verificacion', '/public/_muestra-correo.html', { sel: 'img' });
  } catch (e) { console.log('  FALLÓ el correo', String(e).slice(0, 300)); }
  // 7 · Íconos y la imagen al compartir
  fs.writeFileSync(path.join(RAIZ, 'public/_muestra-iconos.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="margin:0;padding:22px;background:#2a2a33;color:#F4F1EC;font:500 13px/1.3 system-ui,sans-serif">
<p style="margin:0 0 10px;letter-spacing:.14em">ÍCONO DE LA APP (ANDROID, IPHONE)</p>
<div style="display:flex;gap:18px;align-items:flex-end;margin-bottom:22px">
<img src="icons/maskable-512.png" width="96" height="96" style="border-radius:50%"><img src="icons/maskable-512.png" width="96" height="96" style="border-radius:28%"><img src="icons/apple-touch-icon.png" width="96" height="96" style="border-radius:22.5%"></div>
<p style="margin:0 0 10px;letter-spacing:.14em">PESTAÑA DEL NAVEGADOR E INSIGNIA DE AVISOS</p>
<div style="display:flex;gap:18px;align-items:center;margin-bottom:22px"><img src="icons/icon-192.png" width="64" height="64"><img src="icons/icon-192.png" width="32" height="32"><img src="icons/icon-192.png" width="16" height="16"><span style="display:inline-flex;width:44px;height:44px;border-radius:50%;background:#5b5b66;align-items:center;justify-content:center"><img src="icons/insignia-96.png" width="26" height="26"></span></div>
<p style="margin:0 0 10px;letter-spacing:.14em">IMAGEN AL COMPARTIR LURVETA.COM</p>
<img src="og-upgames.jpg" style="display:block;width:100%;border-radius:12px;margin-bottom:22px">
<p style="margin:0 0 10px;letter-spacing:.14em">LOGO SOBRE CLARO</p>
<div style="background:#F4F1EC;border-radius:12px;padding:26px;text-align:center"><img src="icons/logo-lurveta-claro.svg" width="220"></div></body>`);
  await toma('19-iconos-y-compartir', '/public/_muestra-iconos.html', { completa: true, espera: 800 });
  await b.close(); web.cerrar();
})().catch(e => { console.error(e); process.exit(1); });
