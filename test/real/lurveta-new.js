/** lurveta.com/lurveta-new en un navegador de verdad: menú, entradas (X y botón de atrás), salas, videos, letras, anchos y los botones de las dos landings.
 *  node test/real/lurveta-new.js   (CAPTURAS=carpeta guarda además las imágenes) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const RAIZ = path.join(__dirname, '..', '..'), SALE = process.env.CAPTURAS || '';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webm': 'video/webm', '.mp4': 'video/mp4' };
let bien = 0, mal = 0; const nota = (ok, t, x = '') => { ok ? bien++ : mal++; console.log((ok ? '  bien  ' : '  MAL   ') + t + (ok ? '' : '  → ' + JSON.stringify(x))); };
const espera = ms => new Promise(r => setTimeout(r, ms));
const servidor = http.createServer((q, s) => {
    let f = path.join(RAIZ, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!f.startsWith(RAIZ)) { s.writeHead(403); return s.end(); }
    if (f.endsWith(path.sep)) f += 'index.html';
    fs.readFile(f, (e, d) => {
        if (e) { s.writeHead(404); return s.end(); }
        const h = { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' }, r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
        if (r) { const a = +r[1], b = r[2] ? +r[2] : d.length - 1; s.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${d.length}`, 'content-length': b - a + 1 }); return s.end(d.subarray(a, b + 1)); }
        s.writeHead(200, { ...h, 'content-length': d.length }); s.end(d);
    });
});
(async () => {
    await new Promise(r => servidor.listen(0, r)); const B = `http://localhost:${servidor.address().port}`, U = B + '/lurveta-new/';
    if (SALE) fs.mkdirSync(SALE, { recursive: true });
    const b = await chromium.launch(), CEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CO' }, PC = { viewport: { width: 1280, height: 800 }, locale: 'es-CO' };
    const abrir = async (o, u) => { const c = await b.newContext({ ...o, serviceWorkers: 'block' }), p = await c.newPage(); p.errores = []; p.on('pageerror', e => p.errores.push(e.message)); p.on('response', r => r.url().startsWith(U) && r.status() >= 400 && p.errores.push(r.url())); await p.goto(u); await espera(2200); return p; };
    const foto = (p, n, fullPage = false) => SALE && p.screenshot({ path: path.join(SALE, n + '.png'), fullPage });
    const vista = p => p.evaluate(() => [...document.querySelectorAll('.vista')].filter(v => v.offsetHeight > 0).map(v => v.dataset.v).join());
    const desborde = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // Textos a la vista que se pisan entre sí, y fotos que no cargaron
    const pisados = (p, dentro) => p.evaluate(d => { const T = [], raiz = document.querySelector(d), w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; const r = document.createRange(); r.selectNodeContents(n); for (const c of r.getClientRects()) if (c.width > 2) { const m = c.height * .22; T.push([n, c.left, c.top + m, c.right, c.bottom - m]); } } const X = []; T.forEach((a, i) => T.slice(i + 1).forEach(b => { if (a[0] !== b[0] && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 3 && Math.min(a[4], b[4]) - Math.max(a[2], b[2]) > 3) X.push(a[0].data.trim().slice(0, 40) + ' / ' + b[0].data.trim().slice(0, 40)); })); return X; }, dentro);
    const rotas = p => p.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth && i.src).map(i => i.src));

    for (const [n, o] of [['celular', CEL], ['computador', PC]]) {
        console.log(n); const p = await abrir(o, U); await foto(p, n + '-portada');
        nota(await vista(p) === 'nuevo', 'abre en «Lo nuevo»', await vista(p));
        nota(await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').length >= 2 && ![...document.fonts].some(f => f.status === 'error'); }), 'las letras cargan', await p.evaluate(() => [...document.fonts].map(f => f.family + ' ' + f.style + ' ' + f.status)));
        for (const v of ['hoy', 'proximamente', 'nuevo']) {
            await p.locator(`#menu a[href="#${v}"]`).click(); await espera(1500);
            nota(await vista(p) === v && await p.locator(`#menu a[href="#${v}"]`).getAttribute('aria-current') === 'true', 'el menú abre #' + v, await vista(p));
            const m = await p.locator('#menu').boundingBox(); nota(m && m.y >= -1 && m.y < o.viewport.height, 'y sigue a la vista', m);
            nota(await desborde(p) <= 0, 'sin desborde a los lados', await desborde(p));
            await foto(p, `${n}-${v}`);
            for (const alto = await p.evaluate(() => document.documentElement.scrollHeight), s = { y: 0 }; s.y < alto; s.y += 500) { await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), s.y); await espera(120); }
            await espera(500); await foto(p, `${n}-${v}-entera`, true); const x = await pisados(p, 'main'); nota(!x.length, 'ningún texto pisa a otro', x); nota(!(await rotas(p)).length, 'las fotos cargan', await rotas(p)); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        }
        const tit = await p.evaluate(() => [...document.querySelectorAll('.hero h1 .l>span')].map(s => getComputedStyle(s).color)); nota(tit.length === 3 && tit[2] === 'rgb(255, 207, 150)' && tit[0] === tit[1] && tit[1] !== tit[2], 'en el título, solo «vive aquí» va en ámbar', tit);
        nota(await p.locator('#menu').innerText().then(t => t.replace(/\s+/g, ' ').trim()) === 'Lo nuevo de Nexa Lo nuevo de Lurveta Próximamente', 'el menú dice lo que pidió');
        await p.locator('#menu a[href="#proximamente"]').click(); await espera(900);
        const fuera = await p.evaluate(() => [...document.querySelectorAll('.tel')].flatMap((t, i) => { const c = t.getBoundingClientRect(), s = getComputedStyle(t), X = []; if (t.scrollWidth > t.clientWidth + 1 && !t.querySelector('.sol')) X.push(i + ' ancho'); t.querySelectorAll('*').forEach(e => { if (e.closest('.sol,.luna,svg')) return; const r = e.getBoundingClientRect(); if (r.width && (r.bottom > c.bottom - parseFloat(s.paddingBottom) + 2 || r.right > c.right - 6 || r.left < c.left + 6)) X.push(i + ' ' + (e.className || e.tagName) + ' ' + e.textContent.slice(0, 30) + ' ' + Math.round(r.bottom - c.bottom) + ' ' + Math.round(r.right - c.right)); }); return X; }));
        nota(await p.locator('.boc .tel').count() === 8 && !fuera.length, 'los ocho bocetos caben enteros', fuera);
        nota(!(await pisados(p, '#viene')).length, 'y sus textos no se pisan', await pisados(p, '#viene'));
        for (const i of [3, 7, 0]) { await p.locator('.ind button').nth(i).click(); await espera(1300); const e = await p.evaluate(i => { const r = document.querySelectorAll('#viene figure')[i].getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, on: document.querySelectorAll('.ind button')[i].getAttribute('aria-pressed') }; }, i); nota(e.l >= -2 && e.r <= e.w + 2 && e.on === 'true', 'el índice lleva al boceto ' + (i + 1), e); if (SALE) await p.locator('#viene').screenshot({ path: path.join(SALE, `${n}-boceto-${i + 1}.png`) }); }
        await p.locator('#menu a[href="#nuevo"]').click(); await espera(600);
        nota(await p.evaluate(() => [...document.querySelectorAll('.car img')].every(x => !x.complete || !x.naturalWidth || !x.clientWidth || x.naturalWidth >= x.clientWidth * 1.5)), 'las pantallas se ven nítidas', await p.evaluate(() => [...document.querySelectorAll('.car img')].map(x => x.naturalWidth + '/' + x.clientWidth)));
        await p.locator('.vista.va .leer').first().scrollIntoViewIfNeeded(); await p.locator('.vista.va .leer').first().click(); await espera(900);
        const abierta = () => p.evaluate(() => document.querySelector('dialog[open]')?.id || '');
        nota(!!(await abierta()), 'la entrada abre'); { const x = await pisados(p, 'dialog[open] article'); nota(!x.length, 'y se lee sin textos pisados', x); } await foto(p, n + '-entrada');
        await p.locator('dialog[open] .x').click(); await espera(500); nota(!(await abierta()) && await vista(p) === 'nuevo', 'la X la cierra', await abierta());
        await p.locator('.vista.va .leer').first().click(); await espera(700); const otra = await abierta(); await p.goBack(); await espera(500); nota(otra && !(await abierta()) && p.url().startsWith(U), 'el botón de atrás la cierra y sigue en la página', p.url());
        await p.locator('#menu a[href="#hoy"]').click(); await espera(500); await p.locator('.visor').scrollIntoViewIfNeeded(); await espera(700); await p.locator('.cuartos button[data-s="biblioteca"]').click(); await espera(1800);
        const sala = await p.evaluate(() => { const v = document.querySelector('#sala'); return { src: v.src.split('/').pop(), t: v.currentTime, error: v.error && v.error.code, dice: document.querySelector('#dice').textContent }; });
        nota(sala.src === 's-biblioteca.mp4' && /Juegos, mods/.test(sala.dice), 'cambia de sala', sala); if (sala.error || !(sala.t > 0)) console.log('  aviso: este navegador no reproduce el video', JSON.stringify(sala));
        await foto(p, n + '-sala'); nota(!p.errores.length, 'sin errores', p.errores); await p.context().close();
    }
    const an = await abrir(PC, U); for (const w of [320, 360, 412, 768, 1024, 1440]) { await an.setViewportSize({ width: w, height: 800 }); for (const v of ['nuevo', 'hoy', 'proximamente']) { await an.locator(`#menu a[href="#${v}"]`).click(); await espera(250); const d = await desborde(an); nota(d <= 0, `${w} px, ${v}: cabe`, d); } /* se comparan los centros: el texto suelto mide la letra y el span mide su línea */ const roto = await an.evaluate(() => [...document.querySelectorAll('#menu a span')].filter(s => { const r = document.createRange(); r.selectNode(s.previousSibling); const l = r.getClientRects(), x = l[l.length - 1], b = s.getBoundingClientRect(); return l.length !== 1 || !(b.top >= x.bottom - 6 || (Math.abs(b.top + b.bottom - x.top - x.bottom) < 12 && b.left - x.right > 3)); }).length); nota(!roto, `${w} px: «Lo nuevo» y «de Nexa» se leen bien, en una línea o en dos`, roto); } await an.context().close();

    console.log('Botones de las landings');
    for (const [n, u, h, t] of [['lurveta', '/', '/lurveta-new/#hoy', 'Conoce lo más nuevo de Lurveta'], ['nexa', '/nexa/', '/lurveta-new/#nuevo', 'Conoce lo más nuevo de Nexa']]) for (const [d, o] of [['celular', CEL], ['celular-bajo', { ...CEL, viewport: { width: 390, height: 720 } }], ['computador', PC]]) {
        const p = await abrir(o, B + u); await foto(p, `boton-${n}-${d}`); const a = p.locator(`a[href="${h}"]`).first(), c = await a.boundingBox();
        nota((await a.innerText()).trim() === t && c && c.y + c.height <= o.viewport.height && c.x >= 0 && c.x + c.width <= o.viewport.width, `${n} (${d}): el botón se ve sin bajar`, c);
        nota(await desborde(p) <= 0, 'sin desborde', await desborde(p));
        { const x = await pisados(p, n === 'nexa' ? '.hero' : '.v3l-hero'); nota(!x.length, 'ningún texto pisa a otro arriba', x); } await a.click(); await p.waitForURL('**/lurveta-new/**', { timeout: 5000 }).catch(() => {}); await espera(600); nota(p.url().endsWith(h) && await vista(p) === h.split('#')[1], 'y lleva a su parte', p.url()); await p.context().close();
    }
    await b.close(); servidor.close(); console.log(`\n${bien} bien · ${mal} mal`); process.exitCode = mal ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
