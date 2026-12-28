/** lurveta.com/nexa en un navegador de verdad, con el servidor simulado: los casos de la descarga, el SEO sin JavaScript, el peso y las capturas.
 *  node test/real/nexa-landing.js   (CAPTURAS=carpeta guarda además las imágenes y un video de cómo se mueve) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const RAIZ = path.join(__dirname, '..', '..'), SALE = process.env.CAPTURAS || '';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const V = { codigo: 20, nombre: '0.7.0', bytes: 46759420, sha256: 'ab'.repeat(32), publicadaEn: '2026-12-26T23:17:00Z' };
let bien = 0, mal = 0; const nota = (ok, t, x = '') => { ok ? bien++ : mal++; console.log((ok ? '  bien  ' : '  MAL   ') + t + (ok || !x ? '' : '  → ' + JSON.stringify(x))); };
const espera = ms => new Promise(r => setTimeout(r, ms));

const caso = { abierta: true, permitido: true, caida: false, apk: 200 };
const servidor = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'), json = (c, d) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(d)); };
    if (u.pathname === '/nexus/publica') { if (caso.caida) return s.destroy(); caso.pedida = u.search; return json(200, { ok: true, abierta: caso.abierta, permitido: caso.permitido || u.searchParams.get('declara') === '1', pais: 'CO', version: caso.abierta ? V : null }); }
    if (u.pathname.startsWith('/nexus/app/apk/')) { caso.auth = q.headers.authorization; return json(caso.apk, caso.apk === 200 ? { ok: true, url: 'https://archivos.invalid/Nexa-0.7.0.apk' } : { ok: false }); }
    if (u.pathname === '/tienda/catalogo') return caso.caida ? s.destroy() : json(200, { success: true, planes: [{ id: 'pase7', dias: 7, usd: 6.29 }, { id: 'pase30', dias: 30, usd: 14.29 }, { id: 'avanzado30', dias: 30, usd: 19.99 }] });
    let f = path.join(RAIZ, decodeURIComponent(u.pathname)); if (!f.startsWith(RAIZ)) return json(403, {});
    if (f.endsWith(path.sep)) f += 'index.html';
    fs.readFile(f, (e, d) => {
        if (e) return json(404, {});
        const h = { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' }, r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
        if (r) { const a = +r[1], b = r[2] ? +r[2] : d.length - 1; s.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${d.length}`, 'content-length': b - a + 1 }); return s.end(d.subarray(a, b + 1)); }
        if (/\.(html|css|js|svg)$/.test(f)) { const z = require('zlib').gzipSync(d); s.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': z.length }); return s.end(z); }   // como GitHub Pages
        s.writeHead(200, { ...h, 'content-length': d.length }); s.end(d);
    });
});

(async () => {
    await new Promise(r => servidor.listen(0, r)); const U = `http://localhost:${servidor.address().port}/nexa/`;
    const b = await chromium.launch(), CEL = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Bogota', locale: 'es-CO' }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, timezoneId: 'America/Bogota', locale: 'es-CO' };
    const abrir = async (o = {}, antes) => { const c = await b.newContext({ ...CEL, ...o }), p = await c.newPage(); p.errores = []; p.on('pageerror', e => p.errores.push(e.message)); p.on('console', m => m.type() === 'error' && !/archivos\.invalid|ERR_EMPTY_RESPONSE|451|404/.test(m.text()) && p.errores.push(m.text())); await c.route('https://archivos.invalid/**', r => r.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': 'attachment; filename="Nexa-0.7.0.apk"' }, body: 'x' })); if (antes) await antes(p, c); await p.goto(U + (o.ancla || '')); await espera(400); return p; };
    const txt = (p, s) => p.locator(s).innerText();

    console.log('Descarga');
    let p = await abrir();
    nota(await p.locator('#bajar').isEnabled() && (await txt(p, '#datos')) === '45 MB · Android 8 o más nuevo', 'abierta: botón encendido y tamaño del servidor', await txt(p, '#datos'));
    nota(/zona=America%2FBogota/.test(caso.pedida) && /nexa_c=publica/.test(caso.pedida), 'la consulta lleva la zona y el canal', caso.pedida);
    nota((await p.locator('#huella').textContent()) === V.sha256 && (await p.locator('[data-archivo]').textContent()) === 'Nexa-0.7.0.apk', 'huella y nombre del archivo');
    const pedida = p.waitForRequest('https://archivos.invalid/**', { timeout: 5000 }).catch(() => null);
    await p.locator('#bajar').click(); nota(!!(await pedida) && caso.auth === undefined && p.url().includes('/nexa/'), 'sin cuenta: pide la dirección firmada y baja, sin pasar por el inicio de sesión'); if (SALE) { fs.mkdirSync(SALE, { recursive: true }); await p.screenshot({ path: path.join(SALE, 'descarga-sin-cuenta.jpg'), type: 'jpeg', quality: 88 }); } await espera(1800);
    nota(p.url().endsWith('#instalar') && await p.evaluate(() => document.activeElement.id) === 't-instalar', 'después lleva a los tres pasos y el lector de pantalla empieza ahí', p.url());
    await p.goto(U); await espera(300); caso.apk = 451; await p.locator('#bajar').click(); await espera(400); nota(await p.locator('#fuera').isVisible() && !(await p.locator('#bajar').isVisible()), 'si al bajar responde 451, cambia al aviso de región'); caso.apk = 200;
    await p.goto(U); await espera(300); caso.apk = 500; await p.locator('#bajar').click(); await espera(400); nota(/No se pudo descargar/.test(await txt(p, '#datos')) && await p.locator('#bajar').isEnabled(), 'si el servidor falla, lo dice y deja reintentar');
    caso.apk = 200; await p.context().close();
    p = await abrir({}, x => x.addInitScript(() => localStorage.setItem('token', 'sesion-vencida'))); caso.auth = 'x'; await p.locator('#bajar').click(); await espera(800); nota(caso.auth === undefined && /Se está descargando/.test(await txt(p, '#datos')) && await p.evaluate(() => localStorage.getItem('token')) === 'sesion-vencida', 'con una sesión guardada baja igual, y no la toca', p.url()); await p.context().close();
    caso.abierta = false; p = await abrir(); nota((await txt(p, '#bajar')).trim() === 'Muy pronto' && /se abre en esta misma página/.test(await txt(p, '#datos')) && await p.locator('#bajar').isDisabled(), 'cerrada: «Muy pronto» y botón apagado', await txt(p, '#bajar')); await p.evaluate(() => scrollTo(0, 2500)); await espera(500); nota(await p.evaluate(() => [...document.querySelectorAll('[data-bajar]')].every(b => b.textContent === 'Muy pronto')), 'cerrada: ningún otro botón promete la descarga'); nota(await p.evaluate(() => { const c = s => getComputedStyle(document.querySelector(s)).backgroundColor; return c('.mini') === c('#bajar') && c('.final .pri') === c('#bajar'); }), 'cerrada: los tres botones se ven apagados igual'); if (SALE) { fs.mkdirSync(SALE, { recursive: true }); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await espera(1500); await p.screenshot({ path: path.join(SALE, 'cerrada-1.jpg'), type: 'jpeg', quality: 84 }); await p.evaluate(() => document.querySelector('.final').scrollIntoView({ behavior: 'instant' })); await espera(2500); await p.screenshot({ path: path.join(SALE, 'cerrada-2.jpg'), type: 'jpeg', quality: 84 }); const g = await abrir(PC); await espera(1800); await g.screenshot({ path: path.join(SALE, 'cerrada-3.jpg'), type: 'jpeg', quality: 84 }); await g.context().close(); }
    caso.abierta = true; await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await espera(500);
    nota(await p.locator('#bajar').isEnabled() && (await txt(p, '#bajar')).trim() === 'Descargar para Android' && (await txt(p, '#datos')) === '45 MB · Android 8 o más nuevo' && await p.evaluate(() => [...document.querySelectorAll('[data-bajar]')].every(b => /^Descargar/.test(b.textContent) && !b.classList.contains('pronto'))), 'al abrirse la descarga, la página cambia sola', await txt(p, '#bajar')); await p.context().close();
    caso.permitido = false; p = await abrir({ timezoneId: 'America/New_York' });
    nota(await p.locator('#fuera').isVisible() && !(await p.locator('#bajar').isVisible()) && await p.locator('#titulo').isVisible() && await p.locator('#preguntas').isVisible(), 'fuera de región: solo cambia el botón, la página se lee entera');
    await p.locator('#declara').click(); await espera(500); nota(await p.locator('#bajar').isEnabled() && /declara=1/.test(caso.pedida), '«Estoy en Latinoamérica» lo enciende'); await p.context().close(); caso.permitido = true;
    caso.caida = true; p = await abrir(); nota(/No pude conectarme/.test(await txt(p, '#datos')) && await p.locator('#bajar').isDisabled(), 'sin internet: lo dice y no ofrece nada'); await p.locator('#planes').scrollIntoViewIfNeeded(); await espera(600); nota(/precio de hoy/.test(await txt(p, '[data-precio=premium]')), 'sin internet: no inventa precios'); await p.context().close(); caso.caida = false;

    console.log('Para buscadores y sin JavaScript');
    p = await abrir({ javaScriptEnabled: false }); const cuerpo = await p.locator('body').innerText();
    nota(/te escucha/.test(cuerpo) && /Léeme los mensajes/.test(cuerpo) && /¿Está en Google Play\?/.test(cuerpo) && /Qué permisos pide/.test(cuerpo), 'sin JavaScript se lee todo'); await p.context().close();

    console.log('Movimiento, teclado y accesibilidad');
    p = await abrir({ reducedMotion: 'reduce' }); await p.locator('.p1 .escena').scrollIntoViewIfNeeded(); await espera(900);
    nota(await p.evaluate(() => [...document.querySelectorAll('.escena video')].every(v => v.paused && !v.src)), 'con «reducir movimiento» ningún video arranca ni se baja'); nota(await p.locator('.p1 h3').evaluate(n => getComputedStyle(n).opacity) === '1', 'y nada queda escondido');
    await p.locator('#quieto').click(); await espera(1500); nota(await p.locator('.p1 .escena').evaluate(n => !n.querySelector('video').paused), 'el botón lo enciende si la persona quiere'); await p.locator('#quieto').click(); nota(await p.locator('.p1 .escena').evaluate(n => n.querySelector('video').paused), 'y lo vuelve a pausar'); await p.context().close();
    p = await abrir(); await p.locator('.hero .ver').first().click(); await espera(1200);
    nota(await p.evaluate(() => document.querySelector('#cine').open && !document.querySelector('#cine video').paused), 'el video completo abre y anda cuando lo piden'); await p.keyboard.press('Escape'); await espera(200); nota(await p.evaluate(() => !document.querySelector('#cine').open && document.querySelector('#cine video').paused && document.activeElement.dataset.cine === 'futuro'), 'Escape lo cierra y el foco vuelve a su botón');
    if (process.env.AXE) for (const [n, o] of [['celular', {}], ['computador', PC]]) {
        const x = await abrir({ reducedMotion: 'reduce', bypassCSP: true, ...o }); await x.addScriptTag({ path: process.env.AXE }); const r = await x.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        nota(!r.violations.length, `axe (${n}): ${r.passes.length} reglas pasan, 0 fallas`, r.violations.map(v => [v.id, v.nodes.slice(0, 4).map(k => k.target[0] + ' ' + (k.any[0]?.message || '')) ])); await x.context().close();
    }
    for (const w of [320, 360, 412, 768, 1024, 1440, 1920]) { const x = await abrir({ viewport: { width: w, height: 800 }, isMobile: false }); await x.evaluate(() => scrollTo(0, 1500)); await espera(500); const d = await x.evaluate(() => ({ ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth, boton: innerWidth - document.querySelector('.mini').getBoundingClientRect().right, frase: innerWidth - Math.max(...[...document.querySelectorAll('.dicho h3')].map(h => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().right; })) })); nota(d.ancho <= 0 && d.boton >= 8 && d.frase >= 0, `cabe a ${w} px`, d); await x.context().close(); }
    nota(!p.errores.length, 'sin errores en la consola', p.errores); await p.context().close();

    console.log('Peso y tiempos (celular, 4 veces más lento, 4G de 9 Mb/s)');
    p = await abrir({}, async (x, c) => { const k = await c.newCDPSession(x); await k.send('Network.enable'); await k.send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 2e6 / 8 }); await k.send('Emulation.setCPUThrottlingRate', { rate: 4 }); x.peso = {}; const de = {}; k.on('Network.responseReceived', e => { de[e.requestId] = e.response.url; }); k.on('Network.loadingFinished', e => { const n = (de[e.requestId] || '?').split('/').slice(3).join('/').split('?')[0]; x.peso[n] = (x.peso[n] || 0) + e.encodedDataLength; });
        await x.addInitScript(() => { window.M = { lcp: 0, cls: 0, largo: 0 }; new PerformanceObserver(l => { for (const e of l.getEntries()) { M.lcp = e.startTime; M.que = e.element && (e.element.id || e.element.className || e.element.tagName); } }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) M.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver(l => { for (const e of l.getEntries()) M.largo += e.duration - 50; }).observe({ type: 'longtask', buffered: true }); }); });
    await espera(3500); const kb = o => Math.round(Object.values(o).reduce((a, v) => a + v, 0) / 1024); const al = kb(p.peso); let m = await p.evaluate(() => window.M);
    console.log('  al abrir:', al, 'KB', JSON.stringify(m)); nota(al < 300, 'menos de 300 KB al abrir', p.peso); nota(m.lcp < 2500, 'lo principal se ve antes de 2,5 s', m); nota(m.cls < .05, 'nada salta', m.cls);
    const alto = await p.evaluate(() => document.documentElement.scrollHeight); const t0 = Date.now(); const f0 = await p.evaluate(() => { window.F = [0, 0]; let a = performance.now(); const k = t => { F[0]++; if (t - a > 50) F[1]++; a = t; requestAnimationFrame(k); }; requestAnimationFrame(k); return 0; });
    for (let y = 0; y < alto; y += 60) { await p.evaluate(v => scrollTo({ top: v, behavior: 'instant' }), y); await espera(50); } await espera(1500);
    m = await p.evaluate(() => ({ ...window.M, cuadros: F[0], lentos: F[1] })); console.log('  después de bajar todo:', kb(p.peso), 'KB', JSON.stringify(m), Math.round((Date.now() - t0) / 1000) + ' s'); console.log('  ' + JSON.stringify(Object.fromEntries(Object.entries(p.peso).map(([k, v]) => [k, Math.round(v / 1024)]).sort((a, z) => z[1] - a[1]))));
    nota(kb(p.peso) < 1700, 'menos de 1,7 MB leyendo toda la página', kb(p.peso)); nota(m.cls < .05, 'nada salta al bajar', m.cls); await p.context().close();

    if (SALE) {
        fs.mkdirSync(SALE, { recursive: true });
        for (const [n, o] of [['celular', {}], ['computador', PC]]) {
            const x = await abrir(o); await espera(2600); const foto = async t => x.screenshot({ path: path.join(SALE, `${n}-${t}.jpg`), type: 'jpeg', quality: 84 }); await foto('01-arriba');
            const lista = n === 'celular' ? [['02-hace', '#hace', -70], ['03-hace-pasos', '#ritmo', -520], ['04-pared', '.pared-cab', -40], ['05-riel', '.p1 .dicho', -120], ['06-mensajes', '.p1 .escena', -40], ['07-recuerda-frase', '.p2 .dicho', -90], ['08-recuerda', '.p2 .escena', -40], ['09-frente-frase', '.p3 .dicho', -90], ['10-frente', '.p3 .escena', -40], ['11-ayuda-frase', '.p4 .dicho', -90], ['12-ayuda', '.p4 .escena', -40], ['13-gratis', '#gratis', 0], ['14-gratis-lista', '.todo', -90], ['15-nunca', '.nunca', 0], ['16-planes', '#planes', 0], ['17-planes-2', '.tres .medio', -90], ['18-instalar', '#instalar', 0], ['19-permisos', '#permisos', -80], ['20-oficial', '#oficial', -80], ['21-preguntas', '#preguntas', 0], ['22-lurveta', '.casa', 60], ['23-cartel', '.cartel', -90], ['24-final', '.final', 0]]
                : [['02-hace', '#hace', 60], ['03-pared', '.pared-cab', 0], ['04-mensajes', '.p1', 60], ['05-recuerda', '.p2', 60], ['06-frente', '.p3', 60], ['07-ayuda', '.p4', 60], ['08-gratis', '#gratis', 60], ['09-nunca', '.nunca', 0], ['10-planes', '#planes', 40], ['11-instalar', '#instalar', 40], ['12-permisos', '.dos', -100], ['13-preguntas', '#preguntas', 0], ['14-lurveta', '.casa', 60], ['15-final', '.final', 0]];
            for (const [t, s, d] of lista) { await x.evaluate(([s, d]) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY + d, behavior: 'instant' }), [s, d]); await espera(2100); await foto(t); }
            await x.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await espera(500); await x.locator('.hero .ver').first().click(); await espera(2500); await foto('99-cine'); await x.context().close();
        }
        for (const [n, o] of [['celular', { viewport: { width: 412, height: 860 }, deviceScaleFactor: 1 }], ['computador', { ...PC, viewport: { width: 1280, height: 720 } }]]) {
            const c = await b.newContext({ ...CEL, ...o, recordVideo: { dir: SALE, size: o.viewport } }), x = await c.newPage(); await x.goto(U); await espera(2800);
            await x.evaluate(async () => { const fin = document.documentElement.scrollHeight - innerHeight; let y = 0, a = performance.now(); await new Promise(r => { const k = t => { y += Math.min(60, t - a) * .42; a = t; scrollTo({ top: y, behavior: 'instant' }); y < fin ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); }); }); await espera(2600);
            const v = x.video(); await c.close(); fs.renameSync(await v.path(), path.join(SALE, `bajando-${n}.webm`));
        }
    }
    await b.close(); servidor.close(); console.log(`\n${bien} bien · ${mal} mal`); process.exitCode = mal ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
