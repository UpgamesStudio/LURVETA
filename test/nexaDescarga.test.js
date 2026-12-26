/** La página de descarga de Nexa (nexa/): datos reales del servidor, nada que enseñe a apagar la protección, y vuelve tras entrar. */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = leer('nexa/index.html'), js = leer('nexa/nexa.js');

test('la versión, el tamaño y la huella no están escritos a mano: los da el servidor', () => {
    assert.ok(!/\d+\s*MB/.test(html) && !/[0-9a-f]{64}/.test(html + js));
    assert.ok(js.includes("'/nexus/publica'") && js.includes('v.sha256') && js.includes('v.bytes'));
});
test('sin versión publicada, el botón no baja nada', () => { assert.match(html, /id="bajar"[^>]*disabled/); assert.match(js, /if \(!v\) \{ decir\('Muy pronto'\)/); });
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
