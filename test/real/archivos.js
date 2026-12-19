#!/usr/bin/env node
/**
 * Lurveta Business · vista «Archivos» en Chromium con el servidor REAL (sesión, espacio, permisos y panel).
 *  1) Tal como está hoy (alojamiento apagado): la vista explica por qué no se puede subir y no ofrece formulario.
 *  2) Motor de subida del navegador: como aquí no hay Cloudflare R2, las rutas /archivos y el almacenamiento se
 *     SIMULAN dentro del navegador (ctx.route). Comprueba el cliente: partes, reintento tras corte de red, firma
 *     caducada, parte perdida, pausa/reanudación, cancelación, retomar tras recargar y límites — no la integración
 *     con R2 (eso es la prueba de staging de docs/almacenamiento-r2.md).
 * Uso: node test/real/archivos.js  (CAPTURAS=dir para guardar capturas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const { navegador, contador, requerir } = require('./util');
const { MongoMemoryReplSet } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const bcrypt = requerir('bcryptjs');
const REPO = path.join(__dirname, '..', '..'), CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));
// En vez de page.waitForFunction: con la CSP de business.html (sin 'unsafe-eval') falla en algunas versiones de Playwright
const hasta = async (p, fn, ms = 8000) => { for (const fin = Date.now() + ms; ;) { if (await p.evaluate(fn)) return; if (Date.now() > fin) throw new Error('tiempo agotado esperando: ' + fn); await espera(100); } };

(async () => {
  const C = contador('Lurveta Business · Archivos alojados');
  const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');
  const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames');
  await db.collection('usuarios').insertOne({ usuario: 'ana', email: 'ana@ejemplo.test', password: await bcrypt.hash('clave-de-prueba', 4), sesionVer: 0, emailVerificado: true, aceptoTerminos: true, fecha: new Date() });
  const PORT = await require('../puerto').puertoLibre(), url = `http://localhost:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
    JWT_SECRET: 'b'.repeat(48), APP_URL: url, CORS_ORIGINS: url, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', BUSINESS_EXPERIENCE_ENABLED: '1', R2_ENDPOINT: 'https://r2.prueba' } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url + '/salud')).ok) break; } catch (_) {} await espera(250); }
  const b = await navegador();
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const errores = [];
  try {
    const token = (await (await fetch(url + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'ana', password: 'clave-de-prueba' }) })).json()).token;
    await fetch(url + '/business/me/experience', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ modo: 'business' }) });
    await db.collection('juegos').insertOne({ usuario: 'ana', title: 'Mi juego', link: 'https://externo.test/a.zip', status: 'aprobado', category: 'Juegos', createdAt: new Date() });
    const abrir = async ({ ancho = 390, alto = 844, simular } = {}) => {
      const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: CAPT ? 2 : 1, serviceWorkers: 'block' });
      await ctx.addInitScript(([t]) => { localStorage.setItem('token', t); localStorage.setItem('user_admin', 'ana'); }, [token]);
      if (simular) await simular(ctx);
      const p = await ctx.newPage();
      p.on('pageerror', e => errores.push(e.message));
      p.on('dialog', d => d.accept());
      await p.goto(url + '/public/business.html#archivos', { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('#lvp-main .lvp-uso', { timeout: 15000 });
      return { p, ctx };
    };
    const texto = p => p.locator('#lvp-main').innerText();
    const sinDesborde = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

    C.seccion('Hoy: alojamiento apagado (servidor real, sin simular nada)');
    {
      const { p, ctx } = await abrir();
      const t = await texto(p);
      C.prueba('la pestaña «Archivos» está junto a Proyectos y es la activa', await p.locator('#lvp-sub button[aria-current="page"]').innerText() === 'Archivos');
      C.prueba('muestra la cuota real del plan base: 0 B de 2 GB', /0 B de 2 GB/.test(t), t.slice(0, 200));
      C.prueba('explica que aún no está activo y que el enlace externo sigue funcionando', /aún no está activo/.test(t) && /enlace externo/.test(t));
      C.prueba('no ofrece formulario de subida', await p.locator('#lvp-main input[type=file]').count() === 0);
      C.prueba('el motor de subida solo se descarga al abrir la vista', await p.evaluate(() => !!window.LurvetaArchivos && [...document.scripts].filter(s => /lurveta-archivos/.test(s.src)).length === 1));
      await p.locator('#lvp-tabs button[data-sec=plan]').click(); await hasta(p, () => /Consumo/.test(document.querySelector('#lvp-main').innerText));
      C.prueba('Planes no anuncia GB de alojamiento mientras el servicio no funciona', !/GB de archivos/.test(await texto(p)));
      if (CAPT) { await p.locator('#lvp-tabs button[data-sec=proyectos]').click(); await p.locator('#lvp-sub button', { hasText: 'Archivos' }).click(); await p.waitForSelector('#lvp-main .lvp-arc-prog, #lvp-main .lvp-aviso'); await p.screenshot({ path: path.join(CAPT, 'archivos-apagado-movil.png'), fullPage: true }); }
      await ctx.close();
    }

    // ── Servidor de archivos y almacenamiento simulados dentro del navegador ──
    const PARTE = 16;
    function simulador(opts = {}) {
      const S = { archivos: [], recibidas: new Map(), puts: [], firmas: 0, completar: 0, cancelados: [], lento: opts.lento || 0, fallos: { ...opts.fallos } };
      const json = (route, status, d) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { success: true, ...d } : { success: false, ...d }) });
      const alm = () => ({ limiteBytes: 2e9, usadoBytes: S.archivos.filter(a => a.estado !== 'expirado').reduce((t, a) => t + a.bytes, 0), subidas: true, descargas: true, motivo: '', maxArchivoBytes: 1000, parteBytes: PARTE, horasSubida: 24, simultaneas: 3,
        analisis: 'Cada archivo lo analiza automáticamente el antivirus ClamAV antes de poder descargarse: si detecta algo o no puede analizarlo (por ejemplo, un comprimido con contraseña), se rechaza y se borra. Ningún antivirus garantiza que un archivo sea seguro.' });
      S.montar = async ctx => {
        await ctx.route(/\/business\/ws\/[^/]+$/, async route => {   // el espacio real, con el alojamiento marcado como activo
          const r = await route.fetch(), d = await r.json(); d.almacenamiento = { activo: true };
          route.fulfill({ response: r, body: JSON.stringify(d) });
        });
        await ctx.route(/\/business\/ws\/[^/]+\/archivos(\/|\?|$)/, async route => {
          const req = route.request(), u = new URL(req.url()), partes = u.pathname.split('/archivos')[1].split('/').filter(Boolean), [id, accion] = partes;
          const a = S.archivos.find(x => x.id === id), cuerpo = req.postDataJSON?.() || {};
          if (!id && req.method() === 'GET') return json(route, 200, { archivos: S.archivos.filter(x => x.estado !== 'expirado'), siguiente: null, almacenamiento: alm() });
          if (!id && req.method() === 'POST') {
            const n = { id: 'arc_' + String(S.archivos.length + 1).padStart(24, '0'), nombre: cuerpo.nombre, bytes: cuerpo.bytes, tipo: 'application/octet-stream', estado: 'subiendo', juegoId: cuerpo.juegoId || null, version: 1, vigente: false,
              creado: new Date().toISOString(), rev: 0, partes: Math.ceil(cuerpo.bytes / PARTE), parteBytes: PARTE, expira: new Date(Date.now() + 864e5).toISOString() };
            S.archivos.unshift(n); S.recibidas.set(n.id, new Set()); S.idem = cuerpo.idem;
            return json(route, 201, { archivo: n });
          }
          if (!a) return json(route, 404, { code: 'NO_ENCONTRADO', error: 'Archivo no encontrado' });
          if (!accion && req.method() === 'GET') return json(route, 200, { archivo: a, recibidas: [...S.recibidas.get(a.id)] });
          if (accion === 'partes') { S.firmas++; return json(route, 200, { ttl: 300, urls: cuerpo.partes.map(n => ({ n, bytes: PARTE, url: `https://r2.prueba/${a.id}?partNumber=${n}&firma=${S.firmas}` })) }); }
          if (accion === 'completar') {
            S.completar++;
            if (S.fallos.perderParte) { const n = S.fallos.perderParte; delete S.fallos.perderParte; S.recibidas.get(a.id).delete(n); return json(route, 409, { code: 'INCOMPLETA', error: 'Faltan partes por subir.', faltan: [n] }); }
            if (S.recibidas.get(a.id).size !== a.partes) return json(route, 409, { code: 'INCOMPLETA', error: 'Faltan partes por subir.', faltan: [] });
            a.estado = 'cuarentena'; return json(route, 200, { archivo: a });
          }
          if (accion === 'cancelar') { a.estado = 'expirado'; S.cancelados.push(a.id); return json(route, 200, { archivo: a }); }
          if (req.method() === 'DELETE') { S.archivos.splice(S.archivos.indexOf(a), 1); return json(route, 200, { id: a.id }); }
          json(route, 400, { code: 'X', error: 'no simulado' });
        });
        await ctx.route('https://r2.prueba/**', async route => {
          const u = new URL(route.request().url()), id = u.pathname.slice(1), n = Number(u.searchParams.get('partNumber'));
          // Como el CORS del bucket (docs/almacenamiento-r2.md): solo PUT desde el origen de la app
          const cors = { 'Access-Control-Allow-Origin': url, 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Expose-Headers': 'ETag' };
          if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
          S.puts.push({ id, n, metodo: route.request().method(), bytes: (route.request().postDataBuffer() || Buffer.alloc(0)).length, auth: route.request().headers().authorization || '' });
          if (S.lento) await espera(S.lento);
          if (S.fallos.corte === n) { delete S.fallos.corte; return route.abort('connectionreset'); }
          if (S.fallos.caducada === n) { delete S.fallos.caducada; return route.fulfill({ status: 403, headers: cors, body: 'expired' }); }
          S.recibidas.get(id)?.add(n);
          route.fulfill({ status: 200, headers: { ETag: `"p${n}"`, ...cors }, body: '' }).catch(() => {});
        });
      };
      return S;
    }
    const elegir = (p, nombre, bytes) => p.locator('#lvp-main input[name=archivo]').setInputFiles({ name: nombre, mimeType: 'application/zip', buffer: Buffer.alloc(bytes, 7) });

    C.seccion('Subida por partes: corte de red, firma caducada y parte perdida (almacenamiento simulado)');
    {
      const S = simulador({ fallos: { corte: 2, caducada: 3, perderParte: 1 } });
      const { p, ctx } = await abrir({ simular: S.montar });
      C.prueba('con el servicio activo aparece el formulario y el aviso del antivirus (sin prometer seguridad)', await p.locator('#lvp-main input[type=file]').count() === 1 && /analiza automáticamente el antivirus ClamAV/.test(await texto(p)) && /Ningún antivirus garantiza/.test(await texto(p)) && !/limpio/i.test(await texto(p)));
      C.prueba('antes de subir avisa de que no se admiten archivos con contraseña ni cifrados', /No se admiten archivos con contraseña ni cifrados/.test(await texto(p)));
      await elegir(p, 'gigante.zip', 1001);
      C.prueba('archivo mayor que el máximo: se explica y no se puede enviar', /máximo por archivo/.test(await p.locator('#lvp-main form [role=status]').innerText()) && await p.locator('#lvp-main form button[type=submit]').isDisabled());
      await elegir(p, 'vacio.zip', 0);
      C.prueba('archivo vacío: no se puede enviar', await p.locator('#lvp-main form button[type=submit]').isDisabled());
      await elegir(p, 'Mi juego v1.zip', 40);
      await p.locator('#lvp-main form select[name=juegoId]').selectOption({ label: 'Mi juego' });
      await p.locator('#lvp-main form button[type=submit]').click();
      await hasta(p, () => /En análisis/.test(document.querySelector('#lvp-lista-archivos')?.innerText || ''), 12000);
      const bien = S.puts.filter(x => S.recibidas.get(x.id)), porParte = n => S.puts.filter(x => x.n === n).length;
      C.prueba('tres partes de 16, 16 y 8 bytes, todas por PUT y sin cabecera de sesión hacia el almacenamiento', bien.every(x => x.metodo === 'PUT' && !x.auth) && [1, 2, 3].every(n => S.puts.some(x => x.n === n && x.bytes === (n < 3 ? 16 : 8))), JSON.stringify(S.puts));
      C.prueba('la parte con corte de red se reintentó sola', porParte(2) >= 2, String(porParte(2)));
      C.prueba('la parte con firma caducada pidió una URL nueva y se reintentó', porParte(3) >= 2 && S.firmas >= 2, `${porParte(3)} · ${S.firmas}`);
      C.prueba('la parte que el servidor no encontró se volvió a subir y se cerró al segundo intento', porParte(1) >= 2 && S.completar === 2, `${porParte(1)} · ${S.completar}`);
      C.prueba('cada subida lleva un identificador de reintento propio', /^[0-9a-f]{32}$/.test(S.idem || ''));
      const t = await texto(p);
      C.prueba('queda «En análisis», con su publicación, y avisa de que nadie puede descargarlo aún', /Mi juego v1\.zip/.test(t) && /«Mi juego» · versión 1/.test(t) && /nadie puede descargarlo/.test(t), t.slice(0, 400));
      C.prueba('nada de la subida queda guardado en el navegador', await p.evaluate(() => !JSON.stringify({ ...localStorage, ...sessionStorage }).includes('r2.prueba')));
      C.prueba('al terminar ya no avisa al cerrar la pestaña', await p.evaluate(() => window.LurvetaArchivos._tareas.size === 0));
      C.prueba('sin desbordamiento horizontal a 390 px', await sinDesborde(p));
      await p.setViewportSize({ width: 320, height: 640 });
      C.prueba('sin desbordamiento horizontal a 320 px', await sinDesborde(p));
      if (CAPT) await p.screenshot({ path: path.join(CAPT, 'archivos-en-revision-movil.png'), fullPage: true });
      await p.locator('#lvp-lista-archivos .lvp-peligro').click();
      await hasta(p, () => !document.querySelector('#lvp-lista-archivos'));
      C.prueba('eliminar (con confirmación) lo quita de la lista', S.archivos.length === 0);
      await ctx.close();
    }

    C.seccion('Pausar, reanudar, cancelar y retomar tras recargar');
    {
      const S = simulador({ lento: 500 });
      const { p, ctx } = await abrir({ ancho: 1280, alto: 800, simular: S.montar });
      await elegir(p, 'lento.zip', 120);   // 8 partes
      await p.locator('#lvp-main form button[type=submit]').click();
      await p.waitForSelector('.lvp-arc-prog [role=progressbar]');
      C.prueba('progreso accesible: barra con valor y estado «Subiendo…»', await p.locator('.lvp-arc-prog [role=progressbar]').getAttribute('aria-valuenow') !== null && /Subiendo/.test(await p.locator('.lvp-arc-prog [role=status]').innerText()));
      C.prueba('avisa antes de cerrar la pestaña con una subida a medias', await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }));
      await p.locator('.lvp-arc-prog button', { hasText: 'Pausar' }).click();
      await hasta(p, () => /En pausa/.test(document.querySelector('.lvp-arc-prog [role=status]')?.innerText || ''));
      await espera(900); const enPausa = S.puts.length; await espera(900);
      C.prueba('en pausa no se envía nada más', S.puts.length === enPausa, `${enPausa} → ${S.puts.length}`);
      // Cambiar de vista y volver: la subida sigue siendo la misma
      await p.locator('#lvp-sub button', { hasText: 'Proyectos' }).click(); await p.waitForSelector('#lvp-main .lvp-filtros');
      await p.locator('#lvp-sub button', { hasText: 'Archivos' }).click(); await p.waitForSelector('.lvp-arc-prog');
      const alVolver = await p.locator('.lvp-arc-prog [role=status]').innerText();
      C.prueba('al volver a la vista la subida sigue ahí, en pausa', /En pausa/.test(alVolver), alVolver);
      await p.locator('.lvp-arc-prog button', { hasText: 'Reanudar' }).click();
      await hasta(p, () => /En análisis/.test(document.querySelector('#lvp-lista-archivos')?.innerText || ''), 30000);
      const repetidas = [...new Set(S.puts.map(x => x.n))].filter(n => S.puts.filter(x => x.n === n).length > 2);
      C.prueba('al reanudar pregunta al servidor qué tiene y completa las 8 partes', S.recibidas.get(S.archivos[0].id).size === 8 && !repetidas.length, repetidas.join());
      if (CAPT) await p.screenshot({ path: path.join(CAPT, 'archivos-escritorio.png'), fullPage: true });

      // Cancelar a mitad
      await elegir(p, 'descartar.zip', 120);
      await p.locator('#lvp-main form button[type=submit]').click();
      await p.waitForSelector('.lvp-arc-prog [role=progressbar]');
      await p.locator('.lvp-arc-prog button', { hasText: 'Cancelar subida' }).click();
      await hasta(p, () => !document.querySelector('.lvp-arc-prog'));
      C.prueba('cancelar avisa al servidor y la quita de la lista (no queda como publicada)', S.cancelados.length === 1 && !/descartar\.zip/.test(await p.locator('#lvp-lista-archivos').innerText()));

      // Recargar con una subida a medias: hay que elegir el mismo archivo
      await elegir(p, 'a-medias.zip', 120);
      await p.locator('#lvp-main form button[type=submit]').click();
      await p.waitForSelector('.lvp-arc-prog [role=progressbar]');
      await espera(700);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#lvp-lista-archivos');
      const medias = S.archivos.find(a => a.nombre === 'a-medias.zip'), yaTenia = S.recibidas.get(medias.id).size, antes = S.puts.length;
      C.prueba('tras recargar ofrece «Retomar subida» y dice hasta cuándo', /Quedó a medias/.test(await texto(p)) && await p.locator('button', { hasText: 'Retomar subida' }).count() === 1);
      await p.locator('.lvp-arc-prog input[type=file]').setInputFiles({ name: 'otro.zip', mimeType: 'application/zip', buffer: Buffer.alloc(99, 1) });
      await hasta(p, () => /no es el mismo/.test(document.querySelector('.lvp-arc-prog')?.innerText || ''));
      C.prueba('un archivo de otro tamaño no retoma la subida', S.puts.length === antes);
      await p.locator('.lvp-arc-prog input[type=file]').setInputFiles({ name: 'a-medias.zip', mimeType: 'application/zip', buffer: Buffer.alloc(120, 7) });
      await hasta(p, () => (document.querySelector('#lvp-lista-archivos')?.innerText.match(/En análisis/g) || []).length === 2, 30000);
      C.prueba('con el mismo archivo solo sube lo que faltaba', S.recibidas.get(medias.id).size === 8 && S.puts.length - antes <= 8 - yaTenia + 3, `tenía ${yaTenia}, envió ${S.puts.length - antes}`);
      await ctx.close();
    }
    C.prueba('sin errores de JavaScript', !errores.length, errores.join(' | '));
  } catch (e) { C.prueba('ejecución', false, e.stack); }
  finally { srv.kill(); await b.close(); await cli.close(); await m.stop(); }
  process.exit(C.fin() ? 1 : 0);
})();
