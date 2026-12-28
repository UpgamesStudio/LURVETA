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
  assert.match(result, /<loc>https:\/\/lurveta\.com\/nexa\/<\/loc>/);
  assert.doesNotMatch(result, /biblioteca\.html|upgames\.games/);
  assert.equal(Seo.limpiarSitemap(result), result);
  const fechas = { 'https://lurveta.com/': '2026-12-27', 'https://lurveta.com/lurveta-new/': '2026-12-27', 'https://lurveta.com/nexa/': '' };
  const fechado = Seo.limpiarSitemap(result, fechas);
  assert.match(fechado, /<loc>https:\/\/lurveta\.com\/<\/loc><lastmod>2026-12-27<\/lastmod>/);
  assert.match(fechado, /<loc>https:\/\/lurveta\.com\/lurveta-new\/<\/loc><lastmod>2026-12-27<\/lastmod>/);
  assert.doesNotMatch(fechado, /nexa\/<\/loc><lastmod>/);
  assert.equal(Seo.limpiarSitemap(fechado, fechas), fechado);
  const xml = read('public/sitemap.xml');
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.equal(urls.length, new Set(urls).size);
  assert.ok(urls.every(u => u.startsWith('https://lurveta.com/')));
  assert.ok(urls.includes('https://lurveta.com/public/blog.html'));
  assert.ok(urls.some(u => u === 'https://lurveta.com/nexa/'));
  assert.ok(!urls.some(u => u.includes('biblioteca.html')));
  // Las tres páginas de presentación: en el sitemap, con fecha de cambio declarada y enlazadas entre sí
  for (const r of ['', 'nexa/', 'lurveta-new/']) {
    assert.ok(urls.includes('https://lurveta.com/' + r), r);
    assert.match(Seo.fechaPagina(read(r + 'index.html')), /^\d{4}-\d\d-\d\d$/, r);
  }
  for (const f of ['index.html', 'nexa/index.html']) assert.match(read(f), /<a href="\/lurveta-new\/">Lo nuevo de Lurveta y Nexa<\/a>/);
  assert.match(Seo.enlacesPortada(), /href="\/lurveta-new\/"/);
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

// GET /seo/vigentes y aviso a GitHub, con dobles (sin Mongo ni red)
function montarSeo(filas) {
  const rutas = {}, cache = new Map();
  const consulta = { select: () => consulta, sort: () => consulta, limit: () => consulta, lean: async () => filas };
  const filtros = [], Juego = { find: f => { filtros.push(f); return consulta; } };
  require('../rutas/seo')({ Juego, Seo, app: { get: (r, fn) => { rutas[r] = fn; } }, logger: { error() {}, warn() {}, info() {} }, memCache: { invalidate() {} },
    cacheado: async (clave, _ttl, cargar) => { if (!cache.has(clave)) cache.set(clave, await cargar()); return cache.get(clave); } });
  const pedir = async (ruta, query = {}) => { const r = { estado: 200, status(n) { this.estado = n; return this; }, set() { return this; }, type() { return this; }, json(d) { this.d = d; }, send(d) { this.d = d; } }; await rutas[ruta]({ query }, r); return r; };
  return { pedir, cache, filtros };
}
test('vigentes: solo lo aprobado y a la vista, ids válidos, 12 recientes y caché que se vacía con cada cambio', async () => {
  const id = n => n.toString(16).padStart(24, 'a');
  const filas = Array.from({ length: 15 }, (_, i) => ({ _id: id(i), title: i ? 'Mod ' + i : 'Pack de ROMs' }));
  const { pedir, cache, filtros } = montarSeo(filas);
  const r = await pedir('/seo/vigentes', { ids: [id(0), id(14), id(99), 'x', "'; drop"].join(',') });
  assert.deepEqual(r.d.vigentes, [id(0), id(14)]);
  assert.equal(r.d.total, 15);
  assert.equal(r.d.recientes.length, 12);
  assert.deepEqual(r.d.recientes[0], { id: id(0), title: 'Pack de VERSIONES' });
  assert.deepEqual(filtros[0], { status: 'aprobado', linkStatus: { $in: ['online', 'revision'] } });
  assert.deepEqual((await pedir('/seo/vigentes', { ids: ['a'] })).d.vigentes, []);   // ?ids[]=… no rompe
  assert.ok([...cache.keys()].every(k => k.startsWith('items:')), 'los hooks del modelo vacían «items:*»');
});
test('qué cambios rehacen las páginas: borrar, aprobar, rechazar y editar; no los contadores ni la promoción', () => {
  for (const op of ['findOneAndDelete', 'deleteOne', 'deleteMany']) assert.equal(Seo.cambiaPaginas(op, null), true);
  assert.equal(Seo.cambiaPaginas('findOneAndUpdate', { $set: { status: 'aprobado' } }), true);
  assert.equal(Seo.cambiaPaginas('updateMany', { $set: { linkStatus: 'caido' } }), true);
  assert.equal(Seo.cambiaPaginas('findOneAndUpdate', { $set: { title: 'x' } }), true);
  assert.equal(Seo.cambiaPaginas('updateOne', { $inc: { vistas: 1 } }), false);
  assert.equal(Seo.cambiaPaginas('updateOne', { $set: { impulsoHasta: new Date() } }), false);
  const servidor = read('index.js');
  assert.match(servidor, /Seo\.cambiaPaginas\(this\.op, this\.getUpdate\(\)\)\) avisarPaginas\(\)/);
  assert.match(servidor, /avisarPaginas = paginasSeoPronto/);
});
test('las páginas generadas y la portada cargan lurveta-vigentes.js', () => {
  const it = { id: 'abcdef0123456789abcdef01', title: 'Uno', description: 'd', category: 'Mod', usuario: 'kero', fecha: '2026-01-01T00:00:00.000Z' };
  const guion = '<script defer src="../lurveta-vigentes.js?v=1"></script>';
  const ficha = Seo.pagina(it);
  assert.ok(ficha.includes(guion) && ficha.includes('data-publicacion="' + it.id + '"'));
  assert.ok(Seo.paginaPerfil({ usuario: 'kero', items: [it] }).includes(guion));
  assert.ok(Seo.paginaGrupo({ slug: 'x', titulo: 'X', h1: 'X', intro: 'x', items: [it] }).includes(guion));
  assert.match(read('index.html'), /<script src="public\/lurveta-vigentes\.js\?v=1" defer><\/script>/);
});
test('portada y guía dicen lo mismo de la publicidad en blogs, y la guía no lleva versiones legales a mano', () => {
  assert.match(read('public/blogs-guia.html'), /ya no llevan publicidad/);
  assert.doesNotMatch(read('index.html'), /publicidad (opcional )?en tu blog/i);
  assert.doesNotMatch(read('public/blogs-guia.html'), /\bv\d+\.\d+/i);   // la versión vigente está en modulos/versionLegal.js y en los propios documentos
});
