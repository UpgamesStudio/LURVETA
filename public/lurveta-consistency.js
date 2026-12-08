/* Shared service navigation. No session tokens, API calls or replacement of existing controls. */
(()=>{'use strict';
const page=document.body.dataset.lvPage;
const hosts={live:'.top',chats:'.side-hdr',profile:'.top-bar',blogs:'.panel > .barra'};
if(page==='library'){
 const q=new URLSearchParams(location.search), dest=q.get('lv');
 const routes={buscar:()=>window.LurvetaNavigation?.openSearch(),nexus:()=>window.nxToggle?.(),favs:()=>window.switchTab?.('favs'),economia:()=>{if(window.ugPedirSesion?.('acceder a tu economía')){window.switchTab?.('economia');setTimeout(()=>window.ecoSec?.('inicio'),400)}},premium:()=>{if(window.ugPedirSesion?.('consultar Premium')){window.switchTab?.('economia');setTimeout(()=>window.ecoSec?.('premium'),400)}},upcoins:()=>{if(window.ugPedirSesion?.('comprar UpCoins')){window.switchTab?.('economia');setTimeout(()=>window.ecoSec?.('upcoins'),400)}}};
 routes.ganancias=()=>{if(window.ugPedirSesion?.('consultar tus ganancias')){window.switchTab?.('economia');setTimeout(()=>window.ecoSec?.('creador'),400)}};
 routes.actividad=()=>{if(window.ugPedirSesion?.('consultar tus movimientos')){window.switchTab?.('economia');setTimeout(()=>window.ecoSec?.('actividad'),400)}};
 routes.cobros=()=>{if(window.ugPedirSesion?.('consultar cobros')){window.switchTab?.('economia');setTimeout(()=>{window.ecoSec?.('creador');document.getElementById('eco-cobro')?.scrollIntoView({block:'center'})},400)}};
 routes.ajustes=()=>{if(window.ugPedirSesion?.('editar tu perfil')){window.switchTab?.('profile');setTimeout(()=>window.pfOpenSettings?.(),400)}};
 const profile=q.get('tab')==='perfil' && !(typeof ugSesion==='function' && ugSesion());
 if(Object.hasOwn(routes,dest)||profile){
  const go=()=>{if(!window.LurvetaNavigation)return;if(dest&&Object.hasOwn(routes,dest))routes[dest]();else if(profile)window.switchTab?.('profile');if(dest){const u=new URL(location.href);u.searchParams.delete('lv');history.replaceState(history.state,'',u)}};
  document.addEventListener('DOMContentLoaded',()=>setTimeout(go,150),{once:true});
 }
 return;
}
if(!Object.hasOwn(hosts,page)||document.querySelector('.lv-service-launch'))return;
const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt)el.textContent=txt;return el};
const icon=path=>{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');p.setAttribute('d',path);svg.append(p);return svg};
const launch=make('button','lv-service-launch');launch.type='button';launch.setAttribute('aria-label','Servicios de Lurveta');launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-expanded','false');launch.append(icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'),make('span','lv-service-label','Servicios'));
const dialog=make('dialog','lv-service-dialog');dialog.setAttribute('aria-labelledby','lv-service-title');
const head=make('div','lv-service-head'),title=make('h2','','Servicios de Lurveta');title.id='lv-service-title';const close=make('button','lv-service-close','Cerrar');close.type='button';head.append(title,close);
const grid=make('nav','lv-service-grid');grid.setAttribute('aria-label','Servicios');
const services=[['library','Biblioteca','/public/biblioteca.html','M3 4h18v16H3zM8 4v16'],['feed','Comunidad Blogs','/public/biblioteca.html?tab=new','M4 4h16v16H4zM8 8h8M8 12h8M8 16h5'],['blogs','Mis blogs','/public/blog.html','M4 4h16v16H4zM8 8h8M8 12h8'],['live','Live','/public/live.html','M3 6h14v12H3zM17 10l4-3v10l-4-3'],['chats','Chats','/public/chats.html','M3 4h18v13H9l-6 4z'],['profile','Mi perfil','/public/biblioteca.html?tab=perfil','M4 21v-3a8 8 0 0 1 16 0v3M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10']];
services.push(['videos','Videos','/public/biblioteca.html?tab=videos','M4 4h16v16H4zM10 8l6 4-6 4z'],['nexus','Nexus IA','/public/biblioteca.html?lv=nexus','M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z'],['publish','Publicar','/public/biblioteca.html?tab=publicar','M12 4v16M4 12h16'],['favs','Favoritos','/public/biblioteca.html?lv=favs','M12 20S3 15 3 8a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 7-9 12-9 12z'],['economy','Economía','/public/biblioteca.html?lv=economia','M3 6h18v12H3zM16 12h2'],['premium','Premium','/public/biblioteca.html?lv=premium','M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'],['search','Buscar','/public/biblioteca.html?lv=buscar','M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0']);
services.push(['upcoins','Comprar UpCoins','/public/biblioteca.html?lv=upcoins','M3 6h18v12H3zM16 12h2']);
services.push(['gains','Ganancias','/public/biblioteca.html?lv=ganancias','M3 20h18M5 17V9M12 17V4M19 17v-5'],['payments','Cobros','/public/biblioteca.html?lv=cobros','M3 5h18v14H3zM3 10h18'],['settings','Ajustes','/public/biblioteca.html?lv=ajustes','M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2']);
for(const [id,label,url,path] of services){if(['premium','upcoins','gains','payments'].includes(id))continue;const a=make('a');if(['blogs','publish','gains','payments'].includes(id))a.dataset.lvProf='';a.href=url;a.append(icon(path),make('span','',label));if(id===page&&id!=='profile')a.setAttribute('aria-current','page');grid.append(a)}
dialog.append(head,grid);document.body.append(dialog);
// El centro de servicios de otras páginas consulta la experiencia vigente; no concede permisos.
// Hallazgos 15/16: solo cuenta la última respuesta, un fallo de red no rebaja la experiencia y cada cambio se avisa
// con «lv:experiencia» ({modo}) para que Blogs y Live lo reflejen. Se relee al volver a la pestaña, al cambiar la
// experiencia en otra pestaña (canal lurveta-business) y al cambiar de cuenta.
let consulta=0;
const fijar=modo=>{const antes=document.documentElement.dataset.experiencia;document.documentElement.dataset.experiencia=modo;if(antes!==modo)window.dispatchEvent(new CustomEvent('lv:experiencia',{detail:{modo}}))};
async function modoProfesional(){
 if(window.LurvetaBusiness)return;   // esa página ya lleva su propio estado
 const n=++consulta;let token='';try{token=localStorage.getItem('token')||''}catch(_){}
 if(!token)return fijar('personal');
 try{const api=['localhost','127.0.0.1'].includes(location.hostname)?location.origin:(window.UG_CONFIG?.API_URL||'https://api.lurveta.com');const r=await fetch(api+'/business/me',{cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000)});const d=await r.json().catch(()=>({}));if(n!==consulta)return;if(r.ok&&d.success===true&&d.modo==='business')fijar('business');else if((r.ok&&d.success===true)||r.status===401)fijar('personal')}catch(_){}
}
document.documentElement.dataset.experiencia ||= 'personal';
void modoProfesional();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void modoProfesional()});
try{if('BroadcastChannel' in window)new BroadcastChannel('lurveta-business').onmessage=()=>void modoProfesional()}catch(_){}
window.addEventListener('storage',e=>{if(e.key==='token'||e.key==='user_admin')void modoProfesional()});
// Aviso que no borra nada: la página queda detrás (inerte) hasta volver a la cuenta profesional o recargar.
let avisoExp=null;
window.lvAvisoExperiencia=(mostrar,texto)=>{
 if(!mostrar){if(avisoExp?.open)avisoExp.close();return}
 if(!avisoExp){avisoExp=make('dialog','lv-service-dialog lv-exp-aviso');avisoExp.setAttribute('aria-labelledby','lv-exp-titulo');const h=make('h2','','Tu cuenta está en modo Personal');h.id='lv-exp-titulo';const p=make('p','lv-exp-texto');const ir=make('a','lv-service-close','Ir a mi perfil');ir.href='/public/biblioteca.html?tab=perfil';const re=make('button','lv-service-close','Recargar');re.type='button';re.onclick=()=>location.reload();const acc=make('div','lv-service-head');acc.append(ir,re);avisoExp.append(h,p,acc);avisoExp.addEventListener('cancel',e=>e.preventDefault());document.body.append(avisoExp)}
 avisoExp.querySelector('.lv-exp-texto').textContent=texto||'Cambiaste a la cuenta Personal en otra pestaña. Lo que tenías abierto sigue aquí: vuelve a la cuenta profesional para continuar.';
 if(!avisoExp.open)typeof avisoExp.showModal==='function'?avisoExp.showModal():avisoExp.setAttribute('open','');
};
let modeButton=null;
function mount(){const host=document.querySelector(hosts[page]);if(page==='blogs'){modeButton ||= document.querySelector('[data-lv-mode]');document.body.classList.toggle('lv-blog-panel',!!host)}if(host){if(launch.parentElement!==host)host.append(launch);if(page==='blogs'&&modeButton&&modeButton.parentElement!==host){modeButton.classList.remove('lv-mode-fallback');host.append(modeButton)}}else if(page==='blogs'){launch.remove();if(modeButton&&modeButton.parentElement!==document.body){modeButton.classList.add('lv-mode-fallback');document.body.append(modeButton)}}else if(!launch.isConnected){launch.classList.add('lv-service-dock');document.body.append(launch)}}
document.addEventListener('DOMContentLoaded',mount,{once:true});
mount();
// Main app destinations share a compact desktop rail. Workspaces retain their own navigation.
const primary=['library','videos','nexus','feed','profile'];
const names={library:'Inicio',videos:'Videos',nexus:'Nexus',feed:'Blogs',profile:'Perfil'};
function buildRail(){const rail=make('nav','lv-shell-rail');rail.setAttribute('aria-label','Navegación de Lurveta');for(const id of primary){const [_,label,url,path]=services.find(s=>s[0]===id);const a=make('a');a.href=url;a.append(icon(path),make('span','',names[id]||label));rail.append(a)}return rail}
if(page==='profile'||(page==='live'&&!new URLSearchParams(location.search).has('u')&&!new URLSearchParams(location.search).has('estudio'))){document.body.classList.add('lv-shell-desktop');document.body.append(buildRail())}
if(page==='blogs'){const app=document.querySelector('#app');if(app)new MutationObserver(mount).observe(app,{childList:true,subtree:true})}
launch.addEventListener('click',()=>{if(typeof dialog.showModal!=='function'){location.href='/public/biblioteca.html';return}dialog.showModal();launch.setAttribute('aria-expanded','true')});
const reset=()=>launch.setAttribute('aria-expanded','false');
close.addEventListener('click',()=>{reset();dialog.close()});dialog.addEventListener('cancel',reset);dialog.addEventListener('close',()=>{reset();if(launch.isConnected)launch.focus()});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close()});
})();
