const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process');
for(const p of ['public/script.js','public/lurveta-nav.js','public/upgames-videos.js','public/upgames-guia.js','service-worker.js'])new vm.Script(fs.readFileSync(p,'utf8'),{filename:p});
cp.execFileSync(process.execPath,['scripts/unir-js.js','--check'],{stdio:'inherit'});
const h=fs.readFileSync('public/biblioteca.html','utf8'),nav=h.match(/<nav id="bottom-nav">[\s\S]*?<\/nav>/)[0];
for(const t of ['Inicio','Videos','Nexus','Blogs','Perfil'])assert.match(nav,new RegExp('>'+t+'<'));
assert.equal((nav.match(/class="nav-tab/g)||[]).length,5);
const s=fs.readFileSync('public/js/08-mis-publicaciones.js','utf8'),fn=s.slice(s.indexOf('function cldOpt('),s.indexOf('// srcset:'));
const sandbox={};vm.runInNewContext(fn,sandbox);
const url='https://res.cloudinary.com/test/image/upload/v123/foto.jpg';
assert.equal(sandbox.cldOpt(url,'c_limit,w_960,q_auto,f_auto'),'https://res.cloudinary.com/test/image/upload/c_limit,w_960,q_auto,f_webp/v123/foto.jpg');
assert.equal(sandbox.cldOpt('https://example.com/foto.png','f_webp'),'https://example.com/foto.png');
assert.equal(sandbox.cldOpt(url.replace('.jpg','.gif'),'f_webp'),url.replace('.jpg','.gif'));
assert.match(sandbox.cldOpt(url.replace('/v123/','/c_fill,w_600,h_600/v123/'),'f_webp'),/c_fill,w_600,h_600\/f_webp\/v123/);
console.log('Sintaxis, bundle, cinco accesos y transformaciones de imágenes: OK');

// The browser normalizes a downward CSS gradient to the implicit default direction.
const favSource=fs.readFileSync('public/js/05-favoritos-navegacion.js','utf8');assert.ok(favSource.includes("escH(String(item.title||'Sin título').substring(0,40))"));
const navSource=fs.readFileSync('public/lurveta-nav.js','utf8');assert.ok(navSource.includes('setTimeout(cancel,8000)'));assert.ok(navSource.includes("signal.removeEventListener('abort',cancel)"));

// Economía: sin la cabecera del catálogo (misma regla que Perfil), sin flotantes y sin parpadeo al cargar.
const v6=fs.readFileSync('public/upgames-v6.css','utf8'),bundle=fs.readFileSync('public/upgames-app.css','utf8');
assert.match(v6,/body:is\(\[data-tab="profile"\], \[data-tab="economia"\]\) #app-header \{ display: none !important; \}/);
assert.match(v6,/body\[data-tab="economia"\] :is\(#tut-fab, \.ugm:not\(\.on\)\) \{ display: none !important; \}/);
assert.ok(bundle.includes('[data-tab="economia"]'),'paquete CSS al día');
const temprano=h.indexOf('document.body.dataset.tab = tab'),cabecera=h.indexOf('id="app-header"');
assert.ok(temprano>0&&temprano<cabecera,'la pestaña inicial se fija antes de pintar la cabecera');
const acc=h.match(/<div class="pf-accesos[\s\S]*?<\/div>/)[0];
assert.deepEqual([...acc.matchAll(/<b>([^<]+)<\/b>/g)].map(m=>m[1]),['Favoritos','Economía'],'perfil: Favoritos y Economía (+ Servicios desde lurveta-nav.js)');
assert.ok(navSource.includes("quick.append(button('Servicios','grid-outline',openHub))")&&!/quick\.append\([^)]*Premium/.test(navSource));
// Service worker: lo precacheado con ?v= coincide con lo que enlazan las páginas
const sw=fs.readFileSync('service-worker.js','utf8'),paginas=['index.html','login.html','public/biblioteca.html','public/chats.html'].map(p=>fs.readFileSync(p,'utf8')).join('');
for(const [,f,v] of sw.matchAll(/'\/public\/([\w.-]+\.(?:css|js))\?v=([\w.]+)'/g))assert.ok(paginas.includes(`${f}?v=${v}`),`service-worker precachea ${f}?v=${v} y las páginas enlazan otra versión`);
console.log('Economía sin cabecera del catálogo, accesos del perfil y precaché sincronizada: OK');
