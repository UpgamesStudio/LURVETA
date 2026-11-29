const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const pages=["public/blog.html","public/live.html","public/chats.html","public/perfil-publico.html","public/biblioteca.html","public/puente.html","index.html","login.html","admin/index.html"];
for(const p of pages){const s=fs.readFileSync(p,'utf8');assert.equal((s.match(/lurveta-consistency\.js\?v=1/g)||[]).length,1,p);assert.equal((s.match(/lurveta-consistency\.css\?v=1/g)||[]).length,1,p)}
const js=fs.readFileSync('public/lurveta-consistency.js','utf8');new vm.Script(js);
assert.ok(!/localStorage|fetch\(|innerHTML/.test(js));
for(const p of ['public/biblioteca.html','public/blog.html','public/live.html','public/chats.html'])assert.ok(fs.existsSync(p));
console.log('Consistencia: 9 páginas, recursos únicos, sintaxis y rutas verificadas');
