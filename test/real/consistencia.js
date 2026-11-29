'use strict';
const {servirRaiz,navegador,contador}=require('./util');const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const routes=["index.html","login.html","public/biblioteca.html","public/blog.html","public/blogs-guia.html","public/live.html","public/chats.html","public/perfil-publico.html","public/puente.html","public/politica-privacidad.html","public/terminos_condiciones.html","public/offline.html","404.html","admin/index.html"];
(async()=>{const C=contador('Lurveta One: consistencia y conservación'),srv=await servirRaiz(),browser=await navegador();
try{
for(const p of ['public/lurveta-shell.js','public/lurveta-nav.js','public/upgames-live.js'])new vm.Script(fs.readFileSync(p,'utf8'),{filename:p});
for(const p of routes){const s=fs.readFileSync(p,'utf8');assert.match(s,/lurveta-shell\.css\?v=1/);assert.match(s,/lurveta-shell\.js\?v=1/)}
for(const width of [360,1440]){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
 // Isolated fixture exercises real CSS, real shell script and original header controls; never contacts production.
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===srv.url?r.continue():r.abort());
 for(const page of ['live','chats','profile','blogs']){
  const p=await ctx.newPage();await p.goto(srv.url+'/public/offline.html');await p.evaluate(()=>{localStorage.setItem('ug_modo','claro')});
  await p.setContent('<html data-lv-ui="one" data-modo="claro"><head><link rel="stylesheet" href="'+srv.url+'/public/lurveta-one.css"><link rel="stylesheet" href="'+srv.url+'/public/lurveta-shell.css"></head><body data-lv-page="'+page+'"><main id="app"><header class="'+({live:'top',chats:'side-hdr',profile:'top-bar',blogs:'barra'}[page])+'"><button id="original">Original</button>'+(page==='blogs'?'<button id="cambiar">Sitio</button>':'')+'</header></main></body></html>');
  await p.evaluate(()=>{window.LurvetaAppearance={get:()=>document.documentElement.dataset.modo,toggle:()=>document.documentElement.dataset.modo=document.documentElement.dataset.modo==='claro'?'oscuro':'claro'};document.getElementById('original').onclick=()=>document.body.dataset.original='yes'});
  await p.addScriptTag({url:srv.url+'/public/lurveta-shell.js'});
  await p.locator('#original').click();C.prueba(page+' '+width+' conserva controlador existente',await p.evaluate(()=>document.body.dataset.original==='yes'));
  await p.locator('.lv-shell-trigger').click();
  C.prueba(page+' '+width+' servicios y búsqueda',await p.evaluate(()=>document.querySelector('#lv-shell-services').open&&['Biblioteca','Videos','Nexus IA','Blogs','Live','Chats','Favoritos','Publicar','Economía'].every(t=>[...document.querySelectorAll('#lv-shell-services a')].some(a=>a.textContent===t))));
  await p.getByRole('button',{name:'Cambiar a tema oscuro'}).click();C.prueba(page+' '+width+' cambio de tema',await p.evaluate(()=>document.documentElement.dataset.modo==='oscuro'));
  C.prueba(page+' '+width+' sin desborde del diálogo',await p.evaluate(()=>{const r=document.querySelector('#lv-shell-services').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}));
  await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#lv-shell-services').open&&document.activeElement.classList.contains('lv-shell-trigger'));C.prueba(page+' '+width+' Escape y foco',await p.evaluate(()=>!document.querySelector('#lv-shell-services').open&&document.activeElement.classList.contains('lv-shell-trigger')));
  await p.close();
 }
 await ctx.close();
}
process.exitCode=C.fin()?1:0;
}finally{await browser.close();srv.cerrar()}})().catch(e=>{console.error(e);process.exitCode=1});
