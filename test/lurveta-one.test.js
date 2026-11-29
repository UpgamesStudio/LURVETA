const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const routes=["index.html","login.html","public/biblioteca.html","public/blog.html","public/blogs-guia.html","public/live.html","public/chats.html","public/perfil-publico.html","public/puente.html","public/politica-privacidad.html","public/terminos_condiciones.html","public/offline.html","404.html","admin/index.html"];
for(const route of routes){const s=fs.readFileSync(route,'utf8');assert.match(s,/data-lv-page=/,route);assert.match(s,/lurveta-one\.css\?v=1/,route);assert.match(s,/lurveta-one\.js\?v=1/,route)}
const css=fs.readFileSync('public/lurveta-one.css','utf8');assert.match(css,/#71edba/);assert.match(css,/data-modo="claro"/);assert.match(css,/prefers-reduced-motion/);
let pref='claro';const events={};const html={dataset:{}};const meta={};
const win={addEventListener:(k,f)=>{events[k]=f},dispatchEvent:e=>events[e.type]?.(e)};
const doc={documentElement:html,querySelector:()=>meta,querySelectorAll:()=>[],addEventListener:()=>{}};
vm.runInNewContext(fs.readFileSync('public/lurveta-one.js','utf8'),{document:doc,window:win,localStorage:{getItem:()=>pref,setItem:(k,v)=>{assert.equal(k,'ug_modo');pref=v}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}}});
assert.equal(html.dataset.modo,'claro');win.LurvetaAppearance.set('oscuro');assert.equal(pref,'oscuro');assert.equal(meta.content,'#090e12');pref='claro';events.storage({key:'ug_modo'});assert.equal(html.dataset.modo,'claro');win.LurvetaAppearance.set('invalido');assert.equal(pref,'claro');console.log('Lurveta One: rutas y persistencia OK');

const cp=require('node:child_process');
if(process.env.LV_BASE){
 const original=p=>cp.execFileSync('git',['show',process.env.LV_BASE+':'+p],{encoding:'utf8',maxBuffer:8*1024*1024});
 const strip=s=>s.replace(/<link rel="stylesheet" href="\/public\/lurveta-one\.css\?v=\d+">\n<script src="\/public\/lurveta-one\.js\?v=\d+"><\/script>\n/g,'').replace(/<body data-lv-page="[^"]+"/,'<body').replace('lurveta-cards.css?v=7','lurveta-cards.css?v=6');
 for(const p of routes)assert.equal(strip(fs.readFileSync(p,'utf8')),original(p),'HTML funcional modificado: '+p);
 assert.equal(fs.readFileSync('public/blog-comentarios.html','utf8'),original('public/blog-comentarios.html'));
 const changed=cp.execFileSync('git',['diff','--name-only',process.env.LV_BASE,'HEAD'],{encoding:'utf8'}).trim().split('\n');
 const permitted=new Set([...routes,'public/lurveta-one.css','public/lurveta-one.js','public/lurveta-cards.css','public/upgames-tema.js','docs/lurveta-one.md','test/lurveta-one.test.js','scripts/lurveta-one-preview.js','.github/workflows/lurveta-one-preview.yml']);
 for(const p of changed)assert.ok(permitted.has(p),'Archivo funcional fuera del alcance: '+p);
 assert.doesNotMatch(fs.readFileSync('public/lurveta-cards.css','utf8'),/#hero-carousel\s*\{\s*display:\s*none\s*!important/);
 console.log('HTML funcional intacto; backend y controladores fuera de alcance; carrusel no ocultado por CSS');
}
