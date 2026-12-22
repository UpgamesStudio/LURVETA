// TEMPORAL (no se fusiona): captura el Inicio real de la app v3 a tamaño de celular, con la API simulada (no toca producción),
// con las mismas dos publicaciones del diseño para poder comparar lado a lado.
const path = require('path');
const fs = require('fs');
const { servirRaiz, navegador } = require('../../test/real/util');
const API = 'https://api.lurveta.com';
const espera = ms => new Promise(r => setTimeout(r, ms));
const svg = (grad, formas) => `<svg xmlns="http://www.w3.org/2000/svg" width="428" height="600" viewBox="0 0 107 150" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1=".42" y1="0" x2=".58" y2="1">${grad}</linearGradient></defs><rect width="107" height="150" fill="url(#g)"/>${formas}</svg>`;
const ARTE = {
  ruta: svg('<stop offset="0" stop-color="#1A2147"/><stop offset=".48" stop-color="#3B2259"/><stop offset="1" stop-color="#120F1E"/>',
    '<circle cx="78" cy="32" r="13" fill="#F6D9A8" opacity=".92"/><path d="M0 78c18-12 34-14 52-6s36 6 55-8v86H0z" fill="#191531"/><path d="M74 72h7l22 78H44z" fill="#0B0A14"/><path d="M77.5 78v7M77.5 91v9" stroke="#F6D9A8" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>'),
  bloques: svg('<stop offset="0" stop-color="#0F3B33"/><stop offset=".5" stop-color="#1F6A55"/><stop offset="1" stop-color="#0A1614"/>',
    '<rect x="18" y="36" width="30" height="30" rx="6" fill="#7BE0B5" opacity=".88"/><rect x="52" y="48" width="38" height="38" rx="7" fill="#F2A65A" opacity=".92"/><rect x="30" y="72" width="22" height="22" rx="5" fill="#E8F6EF" opacity=".85"/><rect x="72" y="16" width="18" height="18" rx="4" fill="#0A1614" opacity=".55"/>'),
};
const it = (n, title, category, usuario, arte, dias) => ({ _id: String(n).padStart(24, '0'), title, category, usuario, image: `https://res.cloudinary.com/demo/image/upload/${arte}.jpg`, link: 'lurveta:alojado',
  status: 'aprobado', linkStatus: 'online', descargasEfectivas: 12, createdAt: new Date(Date.now() - dias * 864e5).toISOString(), description: 'Publicación de ejemplo.', extraData: { size: '850 MB', plataforma: 'Android' }, images: [] });
const ITEMS = [it(1, 'Ruta Nocturna', 'Juego', 'sofi.dev', 'ruta', 1), it(2, 'Bloques Plus', 'Mod', 'mateojuega', 'bloques', 2)];

async function abrir(b, web, o) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: o.dpr, serviceWorkers: 'block', isMobile: true, hasTouch: true, timezoneId: 'America/Bogota', locale: 'es-CO' });
  await ctx.addInitScript(([s, banner]) => {
    try {
      localStorage.setItem('lv3app', '1'); localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.2-P4.8', f: new Date().toISOString() }));
      if (!banner) localStorage.setItem('lv_banner_planes', String(Date.now()));
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', s); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.2-P4.8', u: s, s: '*', f: new Date().toISOString() })); }
    } catch (_) {}
  }, [o.sesion || '', !!o.banner]);
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API ? u.slice(API.length) : local ? u.slice(web.url.length) : null;
    if (U.hostname === 'res.cloudinary.com') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: /bloques/.test(u) ? ARTE.bloques : ARTE.ruta });
    if (api === null && (propio || /(^|\.)(googleapis|gstatic|unpkg)\.com$/.test(U.hostname))) return r.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    if (api === null) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const p = api.split('?')[0];
    if (p === '/items') return json(o.items);
    if (p === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
    if (p.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, version: 'T9.2-P4.8' });
    if (p.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    return json([]);
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERROR de página:', String(e).slice(0, 300)));
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' });
  await espera(3600);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  await p.evaluate(() => document.fonts.ready);
  return { ctx, p };
}
// Vuelve a entrar al Inicio (con el catálogo ya cargado) y lleva todas las animaciones a un instante fijo
const reentrar = async p => { await p.evaluate(() => window.LurvetaV3.ir('explore')); await espera(900); await p.evaluate(() => window.LurvetaV3.ir('home')); await p.waitForSelector('#v3-nuevo', { state: 'attached', timeout: 8000 }); };
const ir = (p, t) => p.evaluate(ms => { document.getAnimations().forEach(a => { try { a.pause(); a.currentTime = ms; } catch (_) {} }); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);

(async () => {
  const out = process.env.CAPTURAS || '.';
  const web = await servirRaiz(), b = await navegador();
  for (const [nombre, o] of [['app-inicio', { sesion: 'jhonatan', items: ITEMS }], ['app-inicio-vacio', { items: [] }], ['app-inicio-banner', { items: ITEMS, banner: true }]]) {
    const { ctx, p } = await abrir(b, web, { dpr: 3, ...o });
    await reentrar(p);
    const m = await p.evaluate(() => { const s = document.querySelector('#v3app main.v3-scr'); return { pantalla: document.documentElement.dataset.v3, alto: s.scrollHeight, ventana: innerHeight, chips: [...document.querySelectorAll('#v3-nuevo [data-a="abrir"] > span:nth-of-type(3)')].map(x => x.textContent), nuevoOculto: document.getElementById('v3-nuevo').hidden, fuentes: [...document.fonts].filter(x => x.status === 'loaded').length }; });
    console.log(nombre, JSON.stringify(m));
    await ir(p, 2500);
    await p.screenshot({ path: path.join(out, nombre + '.png') });
    await ctx.close();
  }
  const { ctx, p } = await abrir(b, web, { dpr: 1.5, sesion: 'jhonatan', items: ITEMS });
  await reentrar(p);
  fs.mkdirSync(path.join(out, 'cuadros-app'), { recursive: true });
  let k = 0;
  for (let t = 0; t <= 9100; t += 100) { await ir(p, t); await p.screenshot({ path: path.join(out, 'cuadros-app', String(k++).padStart(3, '0') + '.jpg'), type: 'jpeg', quality: 82 }); }
  console.log('cuadros de la app:', k);
  await ctx.close(); await b.close(); web.cerrar();
})().catch(e => { console.error(e); process.exit(1); });
