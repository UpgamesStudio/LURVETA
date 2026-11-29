/* Shared service entry and appearance: never replaces a service controller. */
(() => {
'use strict';
const body=document.body;if(!body)return;const page=body.dataset.lvPage;
const routes=[
 ['Biblioteca','/public/biblioteca.html','library'],['Videos','/public/biblioteca.html?tab=videos','videos'],
 ['Nexus IA','/public/biblioteca.html?lvservice=nexus','nexus'],['Blogs','/public/biblioteca.html?tab=new','community'],
 ['Post Studio','/public/blog.html','blogs'],['Live','/public/live.html','live'],['Chats','/public/chats.html','chats'],
 ['Perfil','/public/biblioteca.html?lvservice=profile','profile-own'],['Favoritos','/public/biblioteca.html?lvservice=favs','favs'],
 ['Publicar','/public/biblioteca.html?tab=publicar','publish'],['Economía','/public/biblioteca.html?lvservice=economy','economy'],
 ['Ganancias','/public/biblioteca.html?lvservice=earnings','earnings'],['Ajustes','/public/biblioteca.html?lvservice=settings','settings']
];
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e};
const gridIcon=()=>{const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');for(const [x,y] of [[3,3],[13,3],[3,13],[13,13]]){const r=document.createElementNS(ns,'rect');r.setAttribute('x',x);r.setAttribute('y',y);r.setAttribute('width',8);r.setAttribute('height',8);r.setAttribute('rx',2);s.append(r)}return s};
function link(label,url,key,primary=false){const a=make('a','lv-shell-action',label);a.href=url;if(key===page)a.setAttribute('aria-current','page');if(primary)a.classList.add('lv-shell-primary');return a}
function signedIn(){try{return !!(localStorage.getItem('token')&&localStorage.getItem('user_admin'))}catch(_){return false}}
let dialog,trigger;
function open(){if(dialog?.open)return;if(!dialog){dialog=make('dialog','lv-shell-dialog');dialog.id='lv-shell-services';dialog.setAttribute('aria-labelledby','lv-shell-title');const h=make('header','lv-shell-head'),t=make('h2','','Servicios de Lurveta');t.id='lv-shell-title';const c=make('button','lv-shell-action','Cerrar');c.type='button';c.addEventListener('click',()=>dialog.close());h.append(t,c);dialog.append(h);body.append(dialog);dialog.addEventListener('close',()=>{trigger?.setAttribute('aria-expanded','false');if(trigger?.isConnected)trigger.focus()})}
dialog.querySelectorAll('.lv-shell-content').forEach(x=>x.remove());const content=make('div','lv-shell-content'),grid=make('div','lv-shell-grid');
grid.append(link('Buscar en Lurveta','/public/biblioteca.html?lvservice=search','search',true));
if(signedIn()){grid.append(link('Comprar UpCoins','/public/biblioteca.html?lvservice=coins','coins'),link('Premium','/public/biblioteca.html?lvservice=premium','premium'),link('Notificaciones','/public/biblioteca.html?lvservice=notifications','notifications'))}
for(const [label,url,key] of routes)grid.append(link(label,url,key));content.append(grid);
const prefs=make('p','lv-shell-caption','Apariencia'),mode=make('button','lv-shell-action');mode.type='button';const paint=()=>mode.textContent='Cambiar a tema '+(window.LurvetaAppearance?.get()==='claro'?'oscuro':'claro');paint();mode.addEventListener('click',()=>{window.LurvetaAppearance?.toggle();paint()});content.append(prefs,mode);dialog.append(content);dialog.showModal();trigger?.setAttribute('aria-expanded','true');
}
const selectors={live:'.top',chats:'.side-hdr',profile:'.top-bar',blogs:'.barra:has(#cambiar)'};
function mount(){const sel=selectors[page];if(!sel||!window.HTMLDialogElement?.prototype.showModal)return;const target=document.querySelector(sel);if(!target||target.querySelector('.lv-shell-trigger'))return;
const b=make('button','lv-shell-trigger');b.type='button';b.setAttribute('aria-label','Centro de servicios');b.setAttribute('title','Centro de servicios');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','lv-shell-services');b.setAttribute('aria-expanded','false');b.append(gridIcon());b.addEventListener('click',()=>{trigger=b;open()});target.append(b);
}
mount();
// Blog dashboard is rerendered by its own controller; do not inject navigation into the editor.
if(page==='blogs'){const app=document.getElementById('app');if(app)new MutationObserver(mount).observe(app,{childList:true,subtree:true})}
window.LurvetaShell=Object.freeze({routes:routes.map(x=>x.slice()),openServices:open});
})();
