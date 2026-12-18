/**
 * Descarga directa y plataforma sin publicidad. `node test/descargas.test.js`
 *  - modulos/descargas.js: el destino solo es un http(s) limpio; la página de error no refleja la entrada.
 *  - modulos/sinEnlace.js: los listados públicos llevan el dominio del destino, nunca el enlace.
 *  - Estático: ningún archivo activo (fuentes, bundle, service worker, HTML) referencia redes de anuncios,
 *    el acortador ni la página puente monetizada. Las rutas /descargas (flujo único) las prueba concurrenciaEconomia.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const D = require('../modulos/descargas');
const { limpiar } = require('../modulos/sinEnlace');

let ok = 0;
const test = (n, f) => { try { f(); ok++; console.log(`  ✓ ${n}`); } catch (e) { console.error(`  ✗ ${n}\n    ${e.message}`); process.exitCode = 1; } };
const RAIZ = path.join(__dirname, '..');

console.log('descargas');
test('destino: solo http(s) válido, sin credenciales; devuelve el dominio sin www', () => {
    assert.deepStrictEqual(D.destino(' https://www.MediaFire.com/file/a b '), { url: 'https://www.mediafire.com/file/a%20b', dominio: 'mediafire.com' });
    assert.strictEqual(D.destino('http://mega.nz/x').dominio, 'mega.nz');
    for (const malo of ['', null, 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://x.test/a', '//x.test', 'https://u:p@x.test/', 'https://u@x.test/', 'no es una url'])
        assert.strictEqual(D.destino(malo), null, `rechaza ${malo}`);
});
test('página de «no disponible»: sin scripts ni estilos, no refleja un id manipulado y ofrece volver', () => {
    const id = 'a'.repeat(24), h = D.paginaNoDisponible('https://lurveta.com', id);
    assert.ok(h.includes(`href="https://lurveta.com/?id=${id}"`) && h.includes('href="https://lurveta.com/"') && !/<script|<style|style=/i.test(h));
    const x = D.paginaNoDisponible('https://lurveta.com', '"><script>alert(1)</script>');
    assert.ok(!x.includes('alert') && !x.includes('?id='));
});
test('listados públicos: sin enlace, con el dominio del destino externo', () => {
    const r = limpiar({ items: [{ _id: 'a1', title: 'Mod', category: 'Mod', link: 'https://www.mediafire.com/file/x' }, { _id: 'a2', title: 'Roto', category: 'Mod', link: 'javascript:x' }] });
    assert.ok(!('link' in r.items[0]) && r.items[0].linkDominio === 'mediafire.com');
    assert.ok(!('link' in r.items[1]) && !('linkDominio' in r.items[1]));
});

console.log('sin publicidad ni página puente (estático)');
// Archivos que sirve o ejecuta Lurveta. Fuera: documentación, marketing, pruebas, y los Términos/Privacidad
// publicados (versión legal vigente: se sustituyen con la nueva versión aprobada, ver docs/migracion-sin-publicidad.md).
const activos = execSync('git ls-files -co --exclude-standard', { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(f =>
    /\.(js|html|css|json|yml|toml|xml|txt)$/.test(f) && !/^(docs|marketing|test|plugins|games|node_modules)\//.test(f)
    && !/^public\/(terminos_condiciones|politica-privacidad)\.html$/.test(f) && f !== 'package-lock.json' && fs.existsSync(path.join(RAIZ, f)));
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
test('ningún archivo activo nombra redes de anuncios, el acortador ni sus scripts', () => {
    const RED = /cuty|cuttty|adsterra|bellnewyork|accountut|ardance\.org|highperformanceformat|popunder|atOptions|fps\.js|include_domains|ugMarcoAnuncio|ugMontarAnuncio|UG_ANUNCIOS|anuncio-aislado|anuncios-aislados/i;
    const con = activos.filter(f => f !== '.gitleaksignore' && RED.test(leer(f)));   // .gitleaksignore: huellas de commits antiguos
    assert.deepStrictEqual(con, [], `referencias publicitarias en: ${con.join(', ')}`);
});
test('nadie enlaza a puente.html; el archivo es solo un redirector a la ficha por id', () => {
    const con = activos.filter(f => f !== 'public/puente.html' && /puente\.html/.test(leer(f)));
    assert.deepStrictEqual(con, [], `enlaces a puente.html en: ${con.join(', ')}`);
    const p = leer('public/puente.html');
    assert.ok(p.length < 1500 && !/src=|<iframe|setTimeout|setInterval|fetch\(|\.get\('(?!id')|https?:/i.test(p.replace(/<title>.*?<\/title>|<!--[\s\S]*?-->/g, '')), 'sin recursos externos, temporizadores ni parámetros de destino');
    assert.ok(p.includes("/^[a-f0-9]{24}$/i.test(id) ? '/?id=' + id.toLowerCase() : '/'"), 'solo acepta un id de 24 hex y solo navega dentro de lurveta.com');
});
test('el service worker no precachea el puente ni scripts de anuncios, y el botón de la ficha va a /descargas/', () => {
    assert.ok(!/puente|anuncio/i.test(leer('service-worker.js')));
    assert.ok(leer('public/script.js').includes('`${API_URL}/descargas/${item._id}`'));
    assert.ok(!fs.existsSync(path.join(RAIZ, 'public/cuty-puente.html')) && !fs.existsSync(path.join(RAIZ, 'public/upgames-cuty.js')));
});
test('el servidor no conserva ninguna función que abone publicidad', () => {
    assert.strictEqual(require('../modulos/publicidad').abonar, undefined);
    assert.ok(!/Publicidad\.abonar|\.abonar\(Usuario/.test(leer('rutas/economia.js') + leer('rutas/blogs.js')));
});
console.log(`\ndescargas: ${ok} pruebas OK`);
