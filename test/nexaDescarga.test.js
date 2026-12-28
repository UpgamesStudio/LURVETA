/** La página de descarga de Nexa (nexa/): datos reales del servidor, nada que enseñe a apagar la protección, y se baja sin cuenta. */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = leer('nexa/index.html'), js = leer('nexa/nexa.js');

test('la versión, el tamaño y la huella no están escritos a mano: los da el servidor', () => {
    assert.ok(!/\d+\s*MB/.test(html) && !/\b0\.\d+\.\d+\b/.test(html) && !/[0-9a-f]{64}/.test(html + js));
    assert.ok(js.includes("'/nexus/publica'") && js.includes('v.sha256') && js.includes('v.bytes'));
});
test('sin versión publicada, el botón no baja nada', () => { assert.match(html, /id="bajar"[^>]*disabled/); assert.match(js, /\$\('bajar'\)\.disabled = !v; pronto\(!v\);/); });
test('bajarla no pide cuenta', () => { assert.ok(!/login\.html|localStorage|Authorization/.test(js)); });
test('no enseña a apagar la protección del celular', () => {
    assert.ok(html.includes('no apagues tu protección'));
    assert.ok(!/desactiva(?:r)?\s+(?:Play Protect|la protección)/i.test(html));
});
test('el inicio de sesión acepta volver a la descarga, y a ningún otro sitio de fuera', () => {
    const r = /window\.UG_VOLVER = (\/.+?\/)\.test\(v\)/.exec(leer('login.html'));
    const re = new RegExp(r[1].slice(1, -1));
    for (const v of ['./', './nexa/', './public/biblioteca.html', './?lv=nexus']) assert.ok(re.test(v), v);
    for (const v of ['//malo.com', 'https://malo.com', './nexa/../admin/', './nexa//malo.com', '/nexa/', './admin/']) assert.ok(!re.test(v), v);
});
test('solo habla con la API de Lurveta y no carga nada de fuera', () => {
    assert.match(html, /connect-src https:\/\/api\.lurveta\.com 'self'/);
    assert.ok(!/<(?:script|link)[^>]+(?:src|href)="https?:\/\/(?!lurveta\.com)/.test(html));
});
test('se puede encontrar: sin noindex, con su dirección, su imagen y datos que dicen lo mismo que la página', () => {
    assert.ok(!/noindex/.test(html)); assert.ok(html.includes('<link rel="canonical" href="https://lurveta.com/nexa/">'));
    const datos = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])), todo = datos.flatMap(d => d['@graph'] || d), de = t => todo.filter(x => x['@type'] === t);
    const app = de('SoftwareApplication')[0]; assert.strictEqual(app.offers.price, '0'); assert.ok(!app.aggregateRating && !app.review, 'sin calificaciones inventadas');
    const visibles = [...html.matchAll(/<details[^>]*><summary>([^<]+)<\/summary><p>([^<]+)<\/p><\/details>/g)].map(m => [m[1], m[2]]);
    assert.ok(visibles.length >= 8); assert.deepStrictEqual(de('FAQPage')[0].mainEntity.map(q => [q.name, q.acceptedAnswer.text]), visibles);
    const archivos = [/property="og:image" content="([^"]+)"/.exec(html)[1], ...de('VideoObject').flatMap(v => [v.contentUrl, v.thumbnailUrl])];
    assert.strictEqual(archivos.length, 7); for (const a of archivos) assert.ok(fs.existsSync(path.join(__dirname, '..', a.replace('https://lurveta.com/', ''))), a);
});
test('los planes no dicen cantidades de mensajes ni precios escritos a mano', () => {
    assert.ok(!/\d+\s+mensajes/i.test(html)); assert.deepStrictEqual(html.match(/US\$\d[\d.,]*/g), ['US$0']); assert.ok(js.includes("'/tienda/catalogo'"));
});
test('cada escena y cada video tiene sus archivos, y ninguno suena ni arranca al abrir', () => {
    const mover = leer('nexa/mover.js'), nombres = [...html.matchAll(/data-(clip|cine)="(\w+)"/g)];
    assert.ok(nombres.length >= 9); for (const [, , n] of nombres) for (const x of ['webm', 'mp4', 'webp']) assert.ok(fs.existsSync(path.join(__dirname, '../nexa/m', n + '.' + x)), n + '.' + x);
    assert.ok(!/<video[^>]*autoplay/.test(html)); assert.match(mover, /v\.muted = v\.defaultMuted/); assert.match(mover, /prefers-reduced-motion/);
});
