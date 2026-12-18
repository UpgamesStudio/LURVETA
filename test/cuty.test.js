// Acortador de anuncios (Cuty): mismo enlace que su script de página completa actual, y nunca para enlaces de Lurveta
'use strict';
const assert = require('assert');
const C = require('../public/upgames-cuty');
// Fórmula de cdn.cuty.io/fps.js (versión actual): https://cuty.io/fps?token=…&link=base64url(new URL(href).href)
const fps = u => { const t = new URL('https://cuty.io/fps'); t.searchParams.append('token', C.TOKEN); t.searchParams.append('link', btoa(new URL(u).href).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c])); return t.href; };
const decodificar = e => Buffer.from(new URL(e).searchParams.get('link').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
for (const u of ['https://www.mediafire.com/file/abc/Juego_ñ.zip/file', 'https://mega.nz/file/X#k', 'http://drive.google.com/x?id=1&a=b', 'https://ejemplo.com/a b?x=ü~']) {
  assert.strictEqual(C.enlace(u), fps(u), u);
  assert.strictEqual(decodificar(C.enlace(u)), new URL(u).href, 'se decodifica al enlace original');
  assert.ok(!/[+/=]/.test(new URL(C.enlace(u)).searchParams.get('link')), 'base64 en variante URL');
}
for (const u of ['https://lurveta.com/public/x', 'https://www.lurveta.com/x', 'https://api.lurveta.com/descargas/x', 'https://upgames-production.up.railway.app/descargas/x', 'https://cuty.io/abc', 'javascript:alert(1)', 'nada'])
  assert.strictEqual(C.enlace(u), u, `no se acorta: ${u}`);
// El puente monetizado sí puede entregar destinos internos.
for (const u of ['https://lurveta.com/games/racing/index.html', 'https://api.lurveta.com/descargas/x', 'https://www.mediafire.com/file/abc/juego.zip']) {
  assert.strictEqual(C.enlacePuente(u), fps(u));
  assert.strictEqual(decodificar(C.enlacePuente(u)), new URL(u).href);
}
assert.strictEqual(C.enlacePuente('https://cuty.io/abc'), 'https://cuty.io/abc');
assert.throws(() => C.enlacePuente('https://lurveta.com/public/puente.html?id=x'));
assert.throws(() => C.enlacePuente('javascript:alert(1)'));
console.log('cuty: pruebas OK');
