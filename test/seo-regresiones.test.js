'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const Seo = require('../modulos/seo');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
test('canónica de biblioteca consolidada y sitemap sin rutas duplicadas', () => {
  assert.match(read('public/biblioteca.html'), /<link rel="canonical" href="https:\/\/lurveta\.com\/">/);
  const input = '<urlset><url><loc>https://upgames.games/public/biblioteca.html?id=123</loc></url></urlset>';
  const result = Seo.limpiarSitemap(input);
  assert.match(result, /<loc>https:\/\/lurveta\.com\/<\/loc>/);
  assert.match(result, /<loc>https:\/\/lurveta\.com\/public\/blog\.html<\/loc>/);
  assert.doesNotMatch(result, /biblioteca\.html|upgames\.games/);
  assert.equal(Seo.limpiarSitemap(result), result);
  const xml = read('public/sitemap.xml');
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.equal(urls.length, new Set(urls).size);
  assert.ok(urls.every(u => u.startsWith('https://lurveta.com/')));
  assert.ok(urls.includes('https://lurveta.com/public/blog.html'));
  assert.ok(!urls.some(u => u.includes('biblioteca.html')));
});
test('fuentes SEO usan el dominio API y no el dominio Railway', () => {
  for (const p of ['.github/workflows/sitemap.yml','scripts/generar-paginas.js']) {
    assert.match(read(p), /https:\/\/api\.lurveta\.com\/seo\//);
    assert.doesNotMatch(read(p), /upgames-production\.up\.railway\.app/);
  }
});
test('renombrar una publicación conserva su URL antigua; respuesta vacía no borra archivos', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lurveta-seo-'));
  t.after(() => fs.rmSync(tmp, { recursive:true, force:true }));
  const id = 'abcdef0123456789abcdef01';
  const item = { id, title:'Nuevo título', description:'Descripción de prueba', category:'Juego', usuario:'creador', fecha:'2026-01-01T00:00:00.000Z', descargas:0, vistas:0, likes:0, images:[] };
  const p = path.join(tmp,'p'), json = path.join(tmp,'paginas.json'), perfiles=path.join(tmp,'perfiles.json');
  fs.mkdirSync(p);
  const anterior = path.join(p, 'titulo-viejo-' + id + '.html');
  fs.writeFileSync(anterior,'anterior');
  fs.writeFileSync(perfiles, JSON.stringify({success:true,perfiles:[]}));
  const env = {...process.env, SEO_DIR:p, SEO_DIR_J:path.join(tmp,'j'), SEO_DIR_U:path.join(tmp,'u'), SEO_SITEMAP:path.join(tmp,'missing.xml'), SEO_PORTADA:path.join(tmp,'missing.html'), SEO_ALLOW_EMPTY:'0'};
  const run = items => {
    fs.writeFileSync(json, JSON.stringify({success:true,items}));
    return spawnSync(process.execPath,[path.join(root,'scripts/generar-paginas.js'),json,perfiles],{env,encoding:'utf8'});
  };
  const primera=run([item]);
  assert.equal(primera.status,0,primera.stderr);
  const canon=Seo.urlPagina(item);
  assert.ok(fs.readFileSync(anterior,'utf8').includes('href="'+canon+'"'));
  const actual=path.join(p,Seo.archivo(item));
  assert.ok(fs.existsSync(actual));
  assert.ok(fs.existsSync(path.join(p,id+'.html')));
  const before=fs.readFileSync(actual,'utf8');
  const fallo=run([]);
  assert.notEqual(fallo.status,0);
  assert.equal(fs.readFileSync(actual,'utf8'),before);
  assert.ok(fs.existsSync(anterior));
});
