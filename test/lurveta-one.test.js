const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const routes=["index.html","login.html","public/biblioteca.html","public/blog.html","public/blogs-guia.html","public/live.html","public/chats.html","public/perfil-publico.html","public/puente.html","public/politica-privacidad.html","public/terminos_condiciones.html","public/offline.html","404.html","admin/index.html","public/blog-comentarios.html"];
for(const route of routes){const s=fs.readFileSync(route,'utf8');assert.match(s,/data-lv-page=/,route);assert.match(s,/lurveta-one\.css\?v=1/,route);assert.match(s,/lurveta-one\.js\?v=1/,route)}
const css=fs.readFileSync('public/lurveta-one.css','utf8');assert.match(css,/#71edba/);assert.match(css,/data-modo="claro"/);assert.match(css,/prefers-reduced-motion/);
let pref='claro';const events={};const html={dataset:{}};const meta={};
const win={addEventListener:(k,f)=>{events[k]=f},dispatchEvent:e=>events[e.type]?.(e)};
const doc={documentElement:html,querySelector:()=>meta,querySelectorAll:()=>[],addEventListener:()=>{}};
vm.runInNewContext(fs.readFileSync('public/lurveta-one.js','utf8'),{document:doc,window:win,localStorage:{getItem:()=>pref,setItem:(k,v)=>{assert.equal(k,'ug_modo');pref=v}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}}});
assert.equal(html.dataset.modo,'claro');win.LurvetaAppearance.set('oscuro');assert.equal(pref,'oscuro');assert.equal(meta.content,'#090e12');pref='claro';events.storage({key:'ug_modo'});assert.equal(html.dataset.modo,'claro');win.LurvetaAppearance.set('invalido');assert.equal(pref,'claro');console.log('Lurveta One: rutas y persistencia OK');
