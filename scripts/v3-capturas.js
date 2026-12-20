/* TEMPORAL (no se fusiona): capturas 390×844 de cada pantalla de la app v3 junto al prototipo del diseño v3.
   · Prototipo: scripts/v3-ref (intérprete mínimo de la plantilla del diseño).
   · App: servidor real local con MongoDB en memoria (scripts/academy-local.js) y publicaciones copiadas del catálogo
     público con GET. Blogs y directos se leen de la API real con GET. Nada se escribe en producción. */
'use strict';
const { chromium } = require('playwright'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const OUT = 'v3-capturas', RAIZ = path.join(__dirname, '..');
const espera = ms => new Promise(r => setTimeout(r, ms));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' };

function estatico(puerto) {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(RAIZ, path.normalize(f));
      if (!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => {
        if (e) { res.writeHead(404); return res.end(); }
        const ext = path.extname(f), tipo = TIPOS[ext] || (f.includes('_blob') ? (d[0] === 0x89 ? 'image/png' : 'image/jpeg') : 'application/octet-stream');
        res.writeHead(200, { 'Content-Type': tipo }); res.end(d);
      });
    });
    s.listen(puerto, '127.0.0.1', () => ok(s));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const informe = [];
  const { levantar } = require('./academy-local');
  const S = await levantar({ silencioso: true, puerto: 10090, replica: true });
  let ids = [];
  try {
    const r = await fetch('https://api.lurveta.com/items', { headers: { Origin: 'https://lurveta.com' } });
    const j = await r.json(); const lista = Array.isArray(j) ? j : (j.items || j.data || []);
    const mongoose = require('mongoose'); await mongoose.connect(S.uri);
    const docs = lista.slice(0, 80).map(i => ({ ...i, _id: new mongoose.Types.ObjectId(String(i._id)), status: 'aprobado', linkStatus: 'online', link: 'https://www.mediafire.com/file/ejemplo', createdAt: new Date(i.createdAt || Date.now()), updatedAt: new Date() }));
    if (docs.length) await mongoose.connection.collection('juegos').insertMany(docs, { ordered: false }).catch(() => {});
    ids = docs.filter(x => x.category !== 'Video').map(x => String(x._id));
    await mongoose.disconnect();
    informe.push({ semilla: docs.length });
  } catch (e) { informe.push({ semilla: 0, error: String(e).slice(0, 200) }); }
  for (const u of ['estudiante', 'mensual', 'anual']) { try { await fetch(S.url + '/legal/aceptacion', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${S.tokens[u]}` }, body: JSON.stringify({ version: 'T9.0-P4.7', acepto: true }) }); } catch (_) {} }
  const web = await estatico(8765);
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lurveta.test 127.0.0.1'] });
  const LOCAL = S.url, EST = 'http://lurveta.test:8765';
  const PROD_GET = ['/blogs/descubrir'];

  async function contexto(token, usuario) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.addInitScript(([t, u]) => { try { localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('ug_tut_visto', '1'); localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.0-P4.7', f: new Date().toISOString() })); if (t) { localStorage.setItem('token', t); localStorage.setItem('user_admin', u); } } catch (_) {} }, [token || '', usuario || '']);
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.pathname === '/nexus/chat') {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texto: 'Encontré varias publicaciones que te pueden servir. Empieza por la primera: es la que mejor encaja con lo que buscas.', items: ids.slice(0, 7).map(id => ({ id })) }) });
      }
      if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && (PROD_GET.some(p => u.pathname === p) || (/^\/(usuarios\/perfil-publico|items\/user|colecciones\/usuario|live\/canal)\/[^/]+$/.test(u.pathname) && !/\/estudiante$/.test(u.pathname))) && r.request().method() === 'GET') {
        try { const res = await fetch('https://api.lurveta.com' + u.pathname + u.search, { headers: { Origin: 'https://lurveta.com', Referer: 'https://lurveta.com/', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' } }); informe.push({ prod: u.pathname, status: res.status }); return r.fulfill({ status: res.status, contentType: 'application/json', body: Buffer.from(await res.arrayBuffer()) }); } catch (_) { return r.continue(); }
      }
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === 'lurveta.test') return r.continue();
      if (['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.jsdelivr.net', 'res.cloudinary.com', 'i.ytimg.com', 'img.youtube.com'].includes(u.hostname)) return r.continue();
      return r.abort();
    });
    return ctx;
  }
  const B = LOCAL + '/public/biblioteca.html';
  async function captura(ctx, url, accion, ms = 2600, scroll = 0) {
    const p = await ctx.newPage(); const errores = [];
    p.on('pageerror', e => errores.push(String(e.message || e).slice(0, 300)));
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await espera(3200);
    if (accion) { await accion(p); }
    await espera(ms);
    if (scroll) { await p.evaluate(y => { const m = document.querySelector('#v3app main.v3-scr, #raiz main'); if (m) m.scrollTop = y; }, scroll); await espera(900); }
    const buf = await p.screenshot({ type: 'jpeg', quality: 80 });
    const info = await p.evaluate(() => ({ v3: document.documentElement.dataset.v3 || null, ancho: document.documentElement.scrollWidth })).catch(() => ({}));
    await p.close();
    return { buf, errores, info };
  }
  // Solo los pares desde este número (los anteriores ya se revisaron); 0 = todos
  const DESDE = Number(process.env.CAP_DESDE || 82);
  async function par(nombre, ref, mia) {
    if (DESDE && parseInt(nombre, 10) < DESDE) return;
    try {
      const a = await captura(ref.ctx, EST + '/scripts/v3-ref/index.html?' + ref.q, ref.accion, 1800, ref.scroll || 0);
      const b = await captura(mia.ctx, mia.url || B, mia.accion, mia.ms || 2600, mia.scroll || 0);
      fs.writeFileSync(`${OUT}/${nombre}-app.jpg`, b.buf);
      const p = await browser.newPage({ viewport: { width: 820, height: 900 }, deviceScaleFactor: 1 });
      await p.setContent(`<body style="margin:0;background:#1b1b1f;font:600 14px system-ui;color:#ddd;display:flex;gap:20px;padding:10px 10px 0">
        <figure style="margin:0"><figcaption style="height:26px">Diseño v3</figcaption><img src="data:image/jpeg;base64,${a.buf.toString('base64')}" style="width:390px;height:844px;display:block"></figure>
        <figure style="margin:0"><figcaption style="height:26px">Lurveta (esta rama)</figcaption><img src="data:image/jpeg;base64,${b.buf.toString('base64')}" style="width:390px;height:844px;display:block"></figure></body>`);
      await espera(300);
      await p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 78 });
      await p.close();
      informe.push({ nombre, ref: a.errores, app: b.errores, info: b.info });
    } catch (e) { informe.push({ nombre, error: String(e).slice(0, 300) }); }
  }
  // Espacio Business de prueba (cuenta «mensual»): solo en la base local en memoria
  try {
    const T = S.tokens.mensual, H = { 'Content-Type': 'application/json', Authorization: `Bearer ${T}` };
    const me = await (await fetch(S.url + '/business/me', { headers: H })).json();
    const r = await (await fetch(S.url + '/business/me/experience', { method: 'PATCH', headers: H, body: JSON.stringify({ modo: 'business', nombre: 'Estudio de prueba', actividad: '', rev: me.rev }) })).json();
    const ws = (r.workspace || {}).id;
    if (ws) {
      const W = x => `${S.url}/business/ws/${encodeURIComponent(ws)}${x}`;
      const sem = [];
      for (const n of ['Prototipo 2025', 'Forja', 'Ceniza Roja']) {
        const r1 = await fetch(W('/proyectos'), { method: 'POST', headers: H, body: JSON.stringify({ nombre: n, descripcion: '', recursos: [] }) });
        const j1 = await r1.json().catch(() => ({})); sem.push(`${n}:${r1.status}${j1.error ? ' ' + j1.error : ''}`);
        if (n === 'Prototipo 2025' && j1.proyecto) {
          const r2 = await fetch(W('/proyectos/' + j1.proyecto.id), { method: 'PATCH', headers: H, body: JSON.stringify({ estado: 'archivado', rev: j1.proyecto.rev }) });
          sem.push('archivar:' + r2.status);
        }
      }
      const rm = await fetch(W('/miembros'), { method: 'POST', headers: H, body: JSON.stringify({ usuario: 'anual', rol: 'colaborador' }) });
      sem.push('invitar:' + rm.status);
      informe.push({ businessSemilla: sem });
    }
    informe.push({ business: ws || r });
  } catch (e) { informe.push({ business: String(e).slice(0, 200) }); }
  // Publicaciones propias de «estudiante» para Mis publicaciones (base local; quedan en revisión)
  try {
    const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${S.tokens.estudiante}` }, res = [];
    for (const [t, c2] of [['Ceniza Roja', 'Juego'], ['Forja', 'Mod']]) {
      const r = await fetch(S.url + '/items/add', { method: 'POST', headers: H, body: JSON.stringify({ title: t, description: 'Publicación de prueba para las capturas del diseño v3, con una descripción suficientemente larga.', link: 'https://www.mediafire.com/file/abc123/' + t.replace(/ /g, '_') + '.zip', image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', category: c2 }) });
      res.push(t + ':' + r.status);
    }
    informe.push({ misPublicaciones: res });
  } catch (e) { informe.push({ misPublicaciones: String(e).slice(0, 200) }); }
  // Un chat de prueba entre «estudiante» y «anual» (base local)
  try {
    const seg = (t, a, b) => fetch(`${S.url}/usuarios/toggle-seguir/${a}/${b}`, { method: 'PUT', headers: { Authorization: `Bearer ${t}` } });
    await seg(S.tokens.estudiante, 'estudiante', 'anual'); await seg(S.tokens.anual, 'anual', 'estudiante');
    const env = (t, para, texto) => fetch(S.url + '/chat/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ para, texto }) });
    await env(S.tokens.anual, 'estudiante', '¡Hola! Te paso la beta de la v2.4 para que la pruebes.');
    await env(S.tokens.estudiante, 'anual', 'Genial, ¿trae el modo foto?');
    await env(S.tokens.anual, 'estudiante', 'Sí, y arreglamos el lag del segundo jefe.');
  } catch (_) {}
  // Blog de prueba de la cuenta «mensual» (Post Studio): solo en la base local en memoria
  try {
    const mongoose = require('mongoose'); await mongoose.connect(S.uri);
    await mongoose.connection.collection('usuarios').updateOne({ usuario: 'mensual' }, { $set: { emailVerificado: true } });
    await mongoose.disconnect();
    const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${S.tokens.mensual}` };
    const b = await (await fetch(S.url + '/blogs', { method: 'POST', headers: H, body: JSON.stringify({ titulo: 'Estudio Kael', direccion: 'estudiokael', descripcion: 'Juegos de acción hechos en Bogotá', aceptaTerminos: true }) })).json();
    const bid = b.blog && b.blog.id, txt = t => [{ tipo: 'texto', texto: t }];
    const res = [];
    if (bid) for (const e of [{ titulo: 'Así diseñamos el desierto', estado: 'publicada', bloques: txt('Queríamos un desierto que se sintiera vivo sin gastar la batería.') },
      { titulo: 'Notas del parche 2.4', estado: 'programada', publicadaEn: new Date(Date.now() + 3 * 864e5).toISOString(), bloques: txt('Este parche trae mejoras de rendimiento.') },
      { titulo: 'Ideas para el modo foto', estado: 'borrador', bloques: txt('Filtros, encuadre y marcos.') }]) {
      const r = await fetch(S.url + `/blogs/${bid}/entradas`, { method: 'POST', headers: H, body: JSON.stringify({ tipo: 'entrada', ...e }) }); res.push(r.status);
    }
    informe.push({ blogSemilla: bid || b.error || b, entradas: res });
  } catch (e) { informe.push({ blogSemilla: 0, error: String(e).slice(0, 200) }); }
  const inv = await contexto(), yo = await contexto(S.tokens.estudiante, 'estudiante'), biz = await contexto(S.tokens.mensual, 'mensual');
  const ir = (s, o) => p => p.evaluate(([s, o]) => window.LurvetaV3 && window.LurvetaV3.ir(s, o || {}), [s, o]);
  const tapPrimera = async p => { await ir('explore')(p); await espera(1500); const l = p.locator('#v3-catalogo [data-a="abrir"]').first(); if (await l.count()) await l.tap().catch(() => {}); };

  await par('01-inicio-invitado', { ctx: inv, q: 'inicio=home&estado=' + encodeURIComponent('{"guest":true}') }, { ctx: inv });
  await par('02-inicio-sesion', { ctx: inv, q: 'inicio=home' }, { ctx: yo });
  await par('03-nexa', { ctx: inv, q: 'inicio=nexa' }, { ctx: yo, accion: async p => { await p.fill('#nx-home', 'juegos de acción offline para Android'); await p.press('#nx-home', 'Enter'); }, ms: 3500 });
  await par('04-explorar', { ctx: inv, q: 'inicio=explore' }, { ctx: inv, accion: ir('explore') });
  await par('05-explorar-abajo', { ctx: inv, q: 'inicio=explore', scroll: 700 }, { ctx: inv, accion: ir('explore'), scroll: 700 });
  await par('06-publicacion', { ctx: inv, q: 'inicio=detail' }, { ctx: yo, accion: tapPrimera, ms: 3000 });
  await par('07-publicacion-abajo', { ctx: inv, q: 'inicio=detail', scroll: 760 }, { ctx: yo, accion: tapPrimera, ms: 3000, scroll: 760 });
  await par('08-perfil', { ctx: inv, q: 'inicio=profile' }, { ctx: yo, accion: ir('profile') });
  await par('09-perfil-abajo', { ctx: inv, q: 'inicio=profile', scroll: 600 }, { ctx: yo, accion: ir('profile'), scroll: 600 });
  await par('10-perfil-invitado', { ctx: inv, q: 'inicio=profile&estado=' + encodeURIComponent('{"guest":true}') }, { ctx: inv, accion: ir('profile') });
  await par('11-blog', { ctx: inv, q: 'inicio=blog' }, { ctx: inv, accion: ir('blog'), ms: 3500 });
  await par('12-video', { ctx: inv, q: 'inicio=video' }, { ctx: inv, accion: ir('video'), ms: 3500 });
  await par('13-economia', { ctx: inv, q: 'inicio=economy' }, { ctx: yo, accion: ir('economy'), ms: 3500 });
  await par('16-economia-abajo', { ctx: inv, q: 'inicio=economy', scroll: 640 }, { ctx: yo, accion: ir('economy'), ms: 3500, scroll: 640 });
  await par('17-economia-final', { ctx: inv, q: 'inicio=economy', scroll: 1400 }, { ctx: yo, accion: ir('economy'), ms: 3500, scroll: 1400 });
  await par('18-herramientas', { ctx: inv, q: 'inicio=tools' }, { ctx: yo, accion: ir('tools'), ms: 3500 });
  await par('19-herramientas-abajo', { ctx: inv, q: 'inicio=tools', scroll: 700 }, { ctx: yo, accion: ir('tools'), ms: 3500, scroll: 700 });
  await par('20-ajustes', { ctx: inv, q: 'inicio=settings' }, { ctx: yo, accion: ir('settings'), ms: 3000 });
  await par('21-ajustes-abajo', { ctx: inv, q: 'inicio=settings', scroll: 700 }, { ctx: yo, accion: ir('settings'), ms: 3000, scroll: 700 });
  await par('22-favoritos', { ctx: inv, q: 'inicio=page&pagina=favoritos' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1000); await p.locator('[data-a="favoritos"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('29-notificaciones', { ctx: inv, q: 'inicio=page&pagina=notificaciones' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1000); await p.locator('[data-a="notificaciones"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('35-business', { ctx: inv, q: 'inicio=business&estado=' + encodeURIComponent('{"biz":true}') }, { ctx: yo, accion: ir('business'), ms: 3500 });
  const pubIr = async (p, hasta) => {
    await ir('tools')(p); await espera(1500); await p.locator('#v3app [data-a="publicar"]').first().click().catch(() => {}); await espera(1500);
    if (hasta < 1) return;
    await p.locator('#v3app [data-a="pub-cat"][data-k="Juego"]').first().click().catch(() => {}); await espera(1200);
    if (hasta < 2) return;
    await p.fill('#pub-t', 'Ceniza Roja, edición sin conexión').catch(() => {}); await p.fill('#pub-d', 'Juego de acción sin conexión para Android con 12 niveles, mando Bluetooth y modo difícil.').catch(() => {});
    await p.evaluate(() => { const i = document.getElementById('pf-addImage'); if (i) i.value = 'https://res.cloudinary.com/demo/image/upload/sample.jpg'; });
    await p.locator('#v3app [data-a="pub-sig"]').first().click().catch(() => {}); await espera(1200);
    if (hasta < 3) return;
    await p.fill('#pub-l', 'https://www.mediafire.com/file/abc123/ceniza.apk/file').catch(() => {});
    await p.locator('#v3app [data-a="pub-sig"]').first().click().catch(() => {}); await espera(1200);
  };
  await par('38-publicar-tipo', { ctx: inv, q: 'inicio=page&pagina=publicar-tipo' }, { ctx: yo, accion: p => pubIr(p, 0), ms: 2000 });
  await par('39-publicar-contenido', { ctx: inv, q: 'inicio=page&pagina=publicar-contenido' }, { ctx: yo, accion: p => pubIr(p, 1), ms: 2000 });
  await par('40-publicar-enlace', { ctx: inv, q: 'inicio=page&pagina=publicar-enlace' }, { ctx: yo, accion: p => pubIr(p, 2), ms: 2000 });
  await par('41-publicar-revisar', { ctx: inv, q: 'inicio=page&pagina=publicar-revisar' }, { ctx: yo, accion: p => pubIr(p, 3), ms: 2000 });
  await par('42-movimientos', { ctx: inv, q: 'inicio=page&pagina=movimientos' }, { ctx: yo, accion: async p => { await ir('economy')(p); await espera(2500); await p.locator('#v3app [data-a="movimientos"]').first().click().catch(() => {}); }, ms: 3000 });
  const eco = (sel) => async p => { await ir('economy')(p); await espera(2500); await p.locator(`#v3app [data-a="${sel}"]`).first().click().catch(() => {}); };
  await par('48-recargar', { ctx: inv, q: 'inicio=page&pagina=recargar' }, { ctx: yo, accion: eco('recargar'), ms: 3000 });
  await par('49-pago', { ctx: inv, q: 'inicio=page&pagina=pago' }, { ctx: yo, accion: async p => { await eco('recargar')(p); await espera(2500); await p.locator('#v3app [data-a="rec-pagar"]').first().click().catch(() => {}); }, ms: 4000 });
  await par('50-retirar', { ctx: inv, q: 'inicio=page&pagina=retirar' }, { ctx: yo, accion: eco('retirar'), ms: 3000 });
  await par('51-metodo-cobro', { ctx: inv, q: 'inicio=page&pagina=metodo-cobro' }, { ctx: yo, accion: async p => { await eco('retirar')(p); await espera(2500); await p.locator('#v3app [data-a="ret-metodo"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('52-mi-perfil', { ctx: inv, q: 'inicio=page&pagina=mi-perfil' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1500); await p.locator('#v3app [data-a="mi-perfil"]').first().click().catch(() => {}); }, ms: 3500 });
  await par('53-perfil-publico', { ctx: inv, q: 'inicio=page&pagina=perfil-publico' }, { ctx: yo, accion: async p => { await tapPrimera(p); await espera(1500); await p.locator('#v3app [data-a="autor"]').first().click().catch(() => {}); }, ms: 3500 });
  await par('54-editar-perfil', { ctx: inv, q: 'inicio=page&pagina=editar-perfil' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1500); await p.locator('#v3app [data-a="mi-perfil"]').first().click().catch(() => {}); await espera(2500); await p.locator('#v3app [data-a="editar-perfil"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('55-seguidores', { ctx: inv, q: 'inicio=page&pagina=seguidores' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1500); await p.locator('#v3app [data-a="mi-perfil"]').first().click().catch(() => {}); await espera(2500); await p.locator('#v3app [data-a="seguidores"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('56-subir-video', { ctx: inv, q: 'inicio=page&pagina=publicar-video' }, { ctx: yo, accion: async p => { await ir('video')(p); await espera(2000); await p.locator('#v3app [data-a="subir-video"]').first().click().catch(() => {}); }, ms: 2000 });
  const bz = k => async p => { await ir('business')(p); await espera(2500); await p.locator(`#v3app [data-a="bz"][data-k="${k}"]`).first().click().catch(() => {}); };
  for (const [n, k, ref] of [['57', 'servicios', 'business-servicios'], ['58', 'proyectos', 'business-proyectos'], ['59', 'archivos', 'business-archivos'], ['60', 'equipo', 'business-equipo'], ['61', 'analitica', 'business-analitica'], ['62', 'planes', 'business-planes'], ['63', 'historial', 'business-historial']])
    await par(`${n}-business-${k}`, { ctx: inv, q: 'inicio=page&pagina=' + ref }, { ctx: biz, accion: bz(k), ms: 3000 });
  await par('64-chats', { ctx: inv, q: 'inicio=page&pagina=chats' }, { ctx: yo, url: LOCAL + '/public/chats.html', ms: 3000 });
  await par('65-conversacion', { ctx: inv, q: 'inicio=page&pagina=conversacion' }, { ctx: yo, url: LOCAL + '/public/chats.html?usuario=anual', ms: 3500 });
  const e2 = (k, ctx) => async p => { await ir('economy')(p); await espera(2500); await p.locator(`#v3app [data-a="eco2"][data-k="${k}"]`).first().click().catch(() => {}); };
  for (const [n, k, c] of [['66', 'mi-premium', biz], ['67', 'planes', yo], ['68', 'rendimiento', yo], ['69', 'referidos', yo], ['70', 'misiones', yo], ['71', 'estilo', yo], ['72', 'regalar-premium', yo], ['73', 'nexa-mensajes', yo]])
    await par(`${n}-${k}`, { ctx: inv, q: 'inicio=page&pagina=' + k }, { ctx: c, accion: e2(k), ms: 3000 });
  const aj = k => async p => { await ir('settings')(p); await espera(2000); await p.locator(`#v3app [data-a="pf"][data-k="${k}"]`).first().click().catch(() => {}); };
  for (const [n, k, ref] of [['74', 'nombre', 'cambiar-usuario'], ['75', 'email', 'cambiar-correo'], ['76', 'pass', 'cambiar-contrasena'], ['77', 'repair', 'recuperar-publicaciones']])
    await par(`${n}-${ref}`, { ctx: inv, q: 'inicio=page&pagina=' + ref }, { ctx: yo, accion: aj(k), ms: 2000 });
  // Directos retirados: el antiguo enlace de live.html y el Video con sesión
  await par('78-live-retirado', { ctx: inv, q: 'inicio=video' }, { ctx: inv, url: LOCAL + '/public/live.html', ms: 1500 });
  await par('79-video-con-sesion', { ctx: inv, q: 'inicio=video' }, { ctx: yo, accion: ir('video'), ms: 3500 });
  await par('80-ayuda', { ctx: inv, q: 'inicio=page&pagina=ayuda' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1800); await p.locator('#v3app [data-a="desc"][data-k="ayuda"]').first().click().catch(() => {}); }, ms: 1800 });
  await par('81-avisos-movil', { ctx: inv, q: 'inicio=page&pagina=avisos-movil' }, { ctx: yo, accion: async p => { await ir('settings')(p); await espera(1800); await p.locator('#v3app [data-a="push"]').first().click().catch(() => {}); }, ms: 2200 });
  await par('82-mis-publicaciones', { ctx: inv, q: 'inicio=page&pagina=mis-publicaciones' }, { ctx: yo, accion: async p => { await ir('tools')(p); await espera(1800); await p.locator('#v3app [data-a="mis-pub"]').first().click().catch(() => {}); }, ms: 2500 });
  await par('83-gestionar-publicacion', { ctx: inv, q: 'inicio=page&pagina=gestionar-publicacion' }, { ctx: yo, accion: async p => { await ir('tools')(p); await espera(1800); await p.locator('#v3app [data-a="mis-pub"]').first().click().catch(() => {}); await espera(2500); await p.locator('#v3app [data-a="mp-ir"]').first().click().catch(() => {}); }, ms: 2000 });
  await par('84-editar-publicacion', { ctx: inv, q: 'inicio=page&pagina=editar-publicacion' }, { ctx: yo, accion: async p => { await ir('tools')(p); await espera(1800); await p.locator('#v3app [data-a="mis-pub"]').first().click().catch(() => {}); await espera(2500); await p.locator('#v3app [data-a="mp-ir"]').first().click().catch(() => {}); await espera(1800); await p.locator('#v3app [data-a="mp-ir"][data-k="editar"]').first().click().catch(() => {}); }, ms: 2000 });
  for (const [n, k, ref] of [['85', 'reportar', 'reportar'], ['86', 'apoyar', 'apoyar'], ['87', 'compat', 'compatibilidad']])
    await par(`${n}-${ref}`, { ctx: inv, q: 'inicio=page&pagina=' + ref }, { ctx: k === 'apoyar' ? biz : yo, accion: async p => { await tapPrimera(p); await espera(1800); await p.locator(`#v3app [data-a="${k}"]`).first().click().catch(() => {}); }, ms: 2500 });
  await par('88-coleccion-nueva', { ctx: inv, q: 'inicio=page&pagina=coleccion-nueva' }, { ctx: yo, accion: async p => { await ir('profile')(p); await espera(1000); await p.locator('[data-a="favoritos"]').first().click().catch(() => {}); await espera(2000); await p.locator('#v3app [data-a="coleccion-nueva"]').first().click().catch(() => {}); }, ms: 2200 });
  // Apps aparte (Post Studio, Academy y acceso): estado actual frente al diseño
  await par('89-mis-blogs', { ctx: inv, q: 'inicio=page&pagina=mis-blogs' }, { ctx: biz, url: LOCAL + '/public/biblioteca.html?v3=mis-blogs', ms: 3500 });
  await par('96-blog-panel', { ctx: inv, q: 'inicio=page&pagina=blog-panel' }, { ctx: biz, url: LOCAL + '/public/blog.html', ms: 3500 });
  await par('97-crear-blog', { ctx: inv, q: 'inicio=page&pagina=crear-blog' }, { ctx: biz, url: LOCAL + '/public/blog.html?crear=1', ms: 3500 });
  await par('98-blog-estadisticas', { ctx: inv, q: 'inicio=page&pagina=blog-estadisticas' }, { ctx: biz, url: LOCAL + '/public/blog.html?vista=estadisticas', ms: 3500 });
  await par('99-blog-tema', { ctx: inv, q: 'inicio=page&pagina=blog-tema' }, { ctx: biz, url: LOCAL + '/public/blog.html?vista=tema', ms: 3500 });
  await par('90-academy', { ctx: inv, q: 'inicio=page&pagina=academy' }, { ctx: yo, url: LOCAL + '/public/academy.html', ms: 3500 });
  await par('100-curso', { ctx: inv, q: 'inicio=page&pagina=curso' }, { ctx: yo, url: LOCAL + '/public/academy.html?c=python-professional', ms: 3500 });
  await par('101-mi-aprendizaje', { ctx: inv, q: 'inicio=page&pagina=mi-aprendizaje' }, { ctx: yo, url: LOCAL + '/public/academy.html?v=mio', ms: 3500 });
  await par('102-certificados', { ctx: inv, q: 'inicio=page&pagina=certificados' }, { ctx: yo, url: LOCAL + '/public/academy.html?v=certificados', ms: 3500 });
  await par('91-login', { ctx: inv, q: 'inicio=page&pagina=login' }, { ctx: inv, url: LOCAL + '/login.html', ms: 2500 });
  await par('93-registro', { ctx: inv, q: 'inicio=page&pagina=registro' }, { ctx: inv, url: LOCAL + '/login.html?registro=1', ms: 2500 });
  await par('94-recuperar', { ctx: inv, q: 'inicio=page&pagina=recuperar' }, { ctx: inv, url: LOCAL + '/login.html', accion: async p => { await espera(800); await p.click('#forgot-sec').catch(() => {}); }, ms: 1800 });
  await par('95-recuperar-codigo', { ctx: inv, q: 'inicio=page&pagina=recuperar-codigo' }, { ctx: inv, url: LOCAL + '/login.html', accion: async p => { await espera(800); await p.click('#forgot-sec').catch(() => {}); await p.fill('#forgot-email', 'nadie@ejemplo.com').catch(() => {}); await p.click('#forgot-btn').catch(() => {}); await espera(1500); }, ms: 1800 });
  await par('92-articulo', { ctx: inv, q: 'inicio=page&pagina=articulo' }, { ctx: inv, accion: async p => { await ir('blog')(p); await espera(2500); await p.locator('#v3app main a[href*="/e/"]').first().click().catch(() => {}); }, ms: 3000 });
  await par('15-resenas', { ctx: inv, q: 'inicio=page&pagina=resenas' }, { ctx: yo, accion: async p => { await tapPrimera(p); await espera(1500); await p.locator('[data-a="pg"][data-p="resenas"]').first().click().catch(() => {}); } });
  await par('14-comentarios', { ctx: inv, q: 'inicio=page&pagina=comentarios' }, { ctx: yo, accion: async p => { await tapPrimera(p); await espera(1500); await p.locator('[data-a="pg"][data-p="comentarios"]').first().click().catch(() => {}); } });

  fs.writeFileSync(`${OUT}/informe.json`, JSON.stringify(informe, null, 2));
  console.log(JSON.stringify(informe, null, 1));
  await browser.close(); web.close(); await S.cerrar();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
