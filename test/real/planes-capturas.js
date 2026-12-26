/**
 * La app v3 (public/lurveta-v3app.js) en un navegador real, con la API simulada (no toca producción):
 *  - Inicio como el diseño: saludo, titular, barra de Nexa abajo, sin hueco, y las secciones Explorar · Blog · Video debajo de la barra (ajuste de Jhonatan)
 *  - Inicio rediseñado (22 dic 2026): tres preguntas para Nexa que se pueden tocar, «Nuevo en Lurveta» con las dos más recientes y «Publica lo tuyo»,
 *    invitación a publicar con el catálogo vacío, y el banner de planes ocupando ese lugar hasta que se cierra
 *  - sin barra inferior ni cabecera vieja; el panel admin no aparece en ninguna parte
 *  - Explorar: categorías, tarjeta destacada, En tendencia y Catálogo con las publicaciones reales; filtra por categoría
 *  - tocar una tarjeta abre la Publicación con la transición del diseño; «atrás» vuelve; los enlaces ?id= abren la publicación
 *  - Descargar abre la descarga directa del servidor; la vista cuenta para el creador
 *  - Nexa: «Nexa está buscando», la respuesta, filtros sugeridos y MEJOR OPCIÓN; error 402 con opciones
 *  - Perfil: menú del diseño (Planes segundo), saldo real de Lurs; Atrás sin bucle; Planes, Ajustes y Herramientas con el diseño; Recargar y Retirar con el diseño
 *  - Blog con datos de /blogs/descubrir y Video con los clips del catálogo (sin directos); sin desborde horizontal; sin errores de JavaScript
 * Uso: node test/real/v3app.js   (CAPTURAS=dir guarda capturas)
 */
'use strict';
const path = require('path');
const { servirRaiz, navegador, contador, esErrorSandboxPlaywright } = require('./util');
const API = 'https://api.lurveta.com', CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
const DIA = 864e5, hace = d => new Date(Date.now() - d * DIA).toISOString();
const it = (n, category, o = {}) => ({ _id: String(n).padStart(24, '0'), title: `Pub ${n} ${category}`, category, usuario: 'creador', image: `https://res.cloudinary.com/demo/image/upload/p${n}.jpg`,
  link: 'https://www.mediafire.com/file/x/y.zip', status: 'aprobado', linkStatus: 'online', descargasEfectivas: n * 3, createdAt: hace(10 + n), description: `Descripción de la publicación ${n}.`,
  extraData: { size: n % 2 ? '850 MB' : '2 GB', plataforma: 'Android' }, images: [`https://res.cloudinary.com/demo/image/upload/c${n}.jpg`], ...o });
const ITEMS = [it(1, 'Juego', { resenas: { n: 3, promedio: 4.5 } }), it(2, 'Juego'), it(3, 'Mod', { resenas: { n: 1, promedio: 5 } }), it(4, 'Apps'), it(5, 'Software'),
  it(6, 'Ajustes'), it(7, 'Optimizacion'), it(8, 'Juego'), it(9, 'Mod'), it(10, 'Video', { link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })];
const ID = n => String(n).padStart(24, '0');
// Publicaciones propias de «tester»: una antigua rechazada con enlace externo y una alojada en Lurveta
const MIAS = [it(41, 'Juego', { usuario: 'tester', title: 'GTA IV Lite', status: 'rechazado', motivoRechazo: 'Enlace externo', link: 'https://www.mediafire.com/file/abc/x.zip' }),
  it(42, 'Mod', { usuario: 'tester', title: 'Mod alojado', link: 'lurveta:alojado' })];
const BLOG = (i) => ({ id: `e${i}`, blogId: `b${i}`, titulo: `Guía ${i}`, resumen: 'Resumen', portada: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', url: `https://lurveta.com/b/x/e/guia-${i}`, blog: `Blog ${i}`, usuario: `autor${i}`, fecha: hace(i), etiquetas: ['guía'] });

async function abrir(b, web, vp, o = {}) {
  const op = { sesion: false, chat: () => [200, { ok: true, texto: 'Encontré tres juegos que funcionan sin conexión. Empieza por el primero.', items: [{ id: ID(1) }, { id: ID(2) }, { id: ID(8) }] }], items: ITEMS, ...o };
  const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', deviceScaleFactor: 2, locale: 'es-CO', timezoneId: 'America/Bogota', ...(vp.width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s]) => {
    try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.4-P4.9', f: new Date().toISOString() }));
      if (s) { localStorage.setItem('token', 'x'.repeat(40)); localStorage.setItem('user_admin', 'tester'); localStorage.setItem('ug_legal_ses', JSON.stringify({ v: 'T9.4-P4.9', u: 'tester', s: '*', f: new Date().toISOString() })); }
    } catch (_) {}
    window.open = (u) => { window.__abierto = u; return null; };   // la descarga directa se abre en otra pestaña: se registra
  }, [op.sesion]);
  const visto = { vistas: [], chat: 0, borrados: [], guardados: [] };
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url(), U = new URL(u), ruta = U.pathname, propio = U.origin === web.url;
    const local = propio && ruta !== '/' && !ruta.startsWith('/public/') && !/\.[a-z0-9]+$/i.test(ruta);
    const api = U.origin === API ? u.slice(API.length) : local ? u.slice(web.url.length) : null;
    if (U.hostname === 'unpkg.com' && /^\/ionicons@[^/]+\/dist\/ionicons\/svg\/[\w-]+\.svg$/.test(ruta)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="200"/></svg>' });
    if (api === null && (propio || (U.hostname === 'unpkg.com' && ruta.startsWith('/ionicons')))) return r.continue();
    if (U.hostname === 'res.cloudinary.com') return r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(U.hostname)) return r.continue();
    if (api === null) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const p = api.split('?')[0];
    if (p === '/items/user/tester') return json(MIAS.filter(x => !visto.borrados.includes(x._id)));
    if (p === '/colecciones/usuario/tester') return json({ colecciones: [] });
    if (/^\/items\/[a-f\d]{24}$/.test(p) && q.method() === 'DELETE') { visto.borrados.push(p.slice(7)); return json({ success: true, ok: true }); }
    if (/^\/items\/[a-f\d]{24}$/.test(p) && q.method() === 'PUT') { visto.guardados.push(JSON.parse(q.postData() || '{}')); return json({ success: true }); }
    if (p === '/items') return json(op.items);
    if (/^\/items\/[a-f\d]{24}$/.test(p)) return json(ITEMS.find(x => x._id === p.slice(7)) || {}, ITEMS.some(x => x._id === p.slice(7)) ? 200 : 404);
    if (/^\/items\/[a-f\d]{24}\/vista$/.test(p)) { visto.vistas.push(p.split('/')[2]); return json({ success: true }); }
    if (/^\/items\/[a-f\d]{24}\/resenas$/.test(p)) return json({ resumen: { n: 1, promedio: 5, si: 1, no: 0, dist: [0, 0, 0, 0, 1] }, resenas: [{ usuario: 'ana', estrellas: 5, funciono: true, texto: 'Funciona perfecto', fecha: hace(1) }], mia: null });
    if (/^\/comentarios\/[a-f\d]{24}$/.test(p)) return json([{ usuario: 'ana', texto: 'Muy bueno', fecha: hace(1) }]);
    if (p === '/nexus/chat') { visto.chat++; const [st, body] = op.chat(); return json(body, st); }
    if (p.startsWith('/search/query')) return json({ success: true, items: [] });
    if (p === '/blogs/descubrir') return json({ success: true, secciones: { destacadas: [BLOG(1)], recientes: [1, 2, 3, 4].map(BLOG), populares: [], nexus: [], siguiendo: [] } });
    if (p.startsWith('/live/') && !/^\/live\/(config|diag)$/.test(p)) { visto.live = (visto.live || 0) + 1; return json({ success: false, code: 'LIVES_RETIRADOS' }, 410); }
    if (p === '/monedas/saldo') return json({ success: true, upcoins: { total: 2480 } });
    if (p === '/nexus/cuota') return json(op.cuota || {}); if (p === '/tienda/mi-plan') return json(op.miPlan || {});
    if (p === '/tienda/catalogo' && op.catalogo) return json(op.catalogo);
    if (p === '/tienda/catalogo') return json({ success: true, paquetes: [{ id: 'p500', monedas: 250, usd: 5 }, { id: 'p1100', monedas: 550, usd: 11 }, { id: 'p2800', monedas: 1400, usd: 28 }, { id: 'p6000', monedas: 3000, usd: 60 }], planes: [] });
    if (p === '/economia/mi-saldo') return json({ success: true, saldo: 11.6, upcoins: { total: 2480, ganadas: 580, retenidas: 90 }, minRetiroUC: 500, retencion: { dias: 7 }, isVerificado: true, verificadoNivel: 1, emailVerificado: true, metodoCobro: null, juegosElegibles: 2 });
    if (p.startsWith('/usuarios/verifica-seguimiento')) return json({ estaSiguiendo: false });
    if (p.startsWith('/legal/aceptacion')) return json({ success: true, aceptada: true, enSesion: true, version: 'T9.4-P4.9' });
    if (p.startsWith('/business/me')) return json({ success: true, modo: 'personal', rev: 1, workspace: null, espacios: [], invitaciones: 0 });
    return json([]);
  });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('lv3app', '1'); } catch (_) {}
    addEventListener('unhandledrejection', ev => console.warn('V3DBG rechazo', typeof ev.reason, String(ev.reason), (ev.reason && ev.reason.stack) || ''));
    addEventListener('error', ev => ev instanceof ErrorEvent && console.warn('V3DBG error', ev.message, ev.filename, ev.lineno, ev.colno, (ev.error && ev.error.stack) || ''), true);
  });
  const p = await ctx.newPage();
  const errores = [];
  const diag = [];
  p.on('console', m => { if (/^V3DBG/.test(m.text()) && diag.length < 6) diag.push(m.text().slice(0, 400)); });
  p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) setTimeout(() => errores.push(`${e && e.message} [${String(e)}] ${String((e && e.stack) || '').split('\n').slice(0, 2).join(' | ')} ${diag.join(' ;; ')}`), 50); });
  await p.goto(`${web.url}/public/biblioteca.html${o.query || ''}`, { waitUntil: 'domcontentloaded' });
  await espera(2600);
  await p.evaluate(() => document.getElementById('preloader')?.remove());
  return { ctx, p, errores, visto };
}
const pantalla = p => p.evaluate(() => document.documentElement.dataset.v3 || null);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; }, sel);


(async () => {
  const web = await servirRaiz(), b = await navegador(), fs = require('fs');
  Object.assign(process.env, { NEXA_PUBLICA: '1', NEXA_BOLSA: '1', NEXA_CREACIONES: '1', NEXA_CREACIONES_PLANES: '1', PRECIOS_PLANES_DESDE: '2026-12-26T00:00:01Z' });
  const D = require('../../modulos/derechos'), P = require('../../modulos/preciosPlanes'), tarifa = require('../../modulos/nexus/tarifa').publico();
  // Los planes y beneficios, leídos de rutas/tienda.js para no escribirlos a mano, con los precios nuevos
  const T = fs.readFileSync(path.join(__dirname, '../../rutas/tienda.js'), 'utf8'), trozo = (a, z) => { const i = T.indexOf(a), k = T.indexOf(z, i); if (i < 0 || k < 0) throw new Error(a); return Function(`return ${T.slice(i + a.length, k + 2)}`)(); };
  const crea = require('../../modulos/nexus/planApp').crea(), pub = D.nexaPremiumPublico(), nexaPremium = { ...pub, ...(crea ? { crea } : {}) };
  const planes = trozo('const PLANES = ', '\n]').map(x => ({ ...x, ...P.NUEVOS[x.id] }));
  const beneficios = [pub.textos.premium, 'Nexa con el modelo más potente', ...(crea ? [`Nexa te hace ${crea} en su app para Android. Gastan de tu uso de Nexa`] : []), ...trozo('const BENEFICIOS_PASE = ', '\n]')];
  console.log(JSON.stringify({ planes, beneficios })); console.log(JSON.stringify(nexaPremium));
  const catalogo = { success: true, paquetes: [], nexaPremium, nexaTarifa: tarifa, beneficios, planes };
  const H = 36e5, bog = Date.now() - 5 * H, v3 = new Date((Math.floor(bog / (3 * H)) + 1) * 3 * H + 5 * H).toISOString(), lunes = (() => { const d = new Date(bog); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7)); return new Date(+d + 5 * H).toISOString(); })();
  const uso = { nombre: 'Tu uso de Nexa', plan: 'premium', queda: 64, primero: { id: '3h', queda: 64, reinicio: v3 }, limites: [{ id: '3h', nombre: 'de estas 3 horas', queda: 64, reinicio: v3 }, { id: 'semana', nombre: 'de esta semana', queda: 82, reinicio: lunes }], mano: {} };
  const cuota = { ok: true, premium: true, uso, lurs: { ...tarifa, activo: false, disponibles: 2480 } };
  const dir = CAPT; fs.mkdirSync(dir, { recursive: true });
  const una = async (alto, f) => {
    const { ctx, p } = await abrir(b, web, { width: 390, height: alto }, { sesion: true, catalogo, cuota });
    await p.evaluate(() => window.LurvetaV3.ir('economy')); await espera(2200); await p.evaluate(() => document.fonts.ready); await espera(600);
    await f(p, n => p.screenshot({ path: path.join(dir, n + '.png') }));
    console.log('LETRA', await p.evaluate(() => [...document.fonts].filter(x => x.status === 'loaded').map(x => x.family).join()));
    await ctx.close();
  };
  const toca = async (p, k) => { await p.evaluate(x => document.querySelector(`#v3app [data-a="eco2"][data-k="${x}"]`)?.click(), k); await espera(2000); };
  await una(844, async (p, foto) => {
    await foto('1-tarjeta-premium');
    console.log('ORILLA', await p.evaluate(() => ['h1', '.v3-hs > div'].map(x => Math.round(document.querySelector(`#v3app main ${x}`).getBoundingClientRect().left)).join()));
    console.log('CHULOS', await p.evaluate(() => [...document.querySelectorAll('#v3app .v3-hs svg[width="16"]')].map(x => Math.round(x.getBoundingClientRect().width)).join()));
    console.log('REGALO', (await p.evaluate(() => document.querySelector('#v3app main').textContent)).match(/\+\d+ Lurs de regalo al pagar 30 días con dinero/g).join(' | '));
    await p.evaluate(() => { const e = document.querySelector('#v3app .v3-hs'); e.scrollLeft = e.scrollWidth; }); await espera(700); await foto('2-tarjeta-avanzado');
  });
  await b.close(); web.cerrar();
})().catch(e => { console.error(e); process.exit(1); });
