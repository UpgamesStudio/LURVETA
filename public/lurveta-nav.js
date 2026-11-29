/* Lurveta navigation — existing feature controllers remain the source of truth. */
(() => {
'use strict';
const $=s=>document.querySelector(s), body=document.body, header=$('#app-header'), original=$('#category-row');
if(!header||!original||!window.HTMLDialogElement?.prototype.showModal)return;
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e};
const ico=n=>{const e=make('ion-icon');e.setAttribute('name',n);e.setAttribute('aria-hidden','true');return e};
const button=(txt,icon,fn)=>{const b=make('button','lv-nav-action');b.type='button';if(icon)b.append(ico(icon));b.append(make('span','',txt));b.addEventListener('click',fn);return b};
function dialog(id,title){const d=make('dialog','lv-nav-dialog');d.id=id;d.setAttribute('aria-labelledby',id+'-title');const h=make('header','lv-nav-dialog-head'),t=make('h2','',title);t.id=id+'-title';h.append(t,button('Cerrar','close-outline',()=>d.close()));d.append(h);body.append(d);d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});return d}
const search=dialog('lv-universal-search','Buscar en Lurveta'),hub=dialog('lv-services','Servicios de Lurveta');
const q=make('input','lv-nav-input');q.type='search';q.placeholder='Juegos, artículos, creadores…';q.setAttribute('aria-label','Buscar en todo Lurveta');q.maxLength=80;
const chips=make('div','lv-nav-chips'),results=make('div','lv-nav-results'),status=make('p','lv-nav-status');status.setAttribute('role','status');
search.append(q,make('p','lv-nav-status','Explora por categoría'),chips,status,results);
let scope='all',seq=0,controller,timer,recents=[];
try{recents=JSON.parse(sessionStorage.getItem('lv_recent_searches')||'[]');if(!Array.isArray(recents))recents=[]}catch(_){}
const scopes=[['all','Todo'],['Juego','Juegos'],['Mod','Mods'],['Apps','Apps'],['Ajustes','Herramientas'],['Optimizacion','Optimización'],['Software','Software'],['Video','Videos'],['blogs','Blogs'],['creators','Creadores']];
function save(term){recents=[term,...recents.filter(x=>x!==term)].slice(0,5);try{sessionStorage.setItem('lv_recent_searches',JSON.stringify(recents))}catch(_){}}
function goMain(fn){if(body.dataset.tab==='main'){fn();return}let timer;const done=e=>{if(e.detail!=='main')return;clearTimeout(timer);window.removeEventListener('ug:tab',done);requestAnimationFrame(fn)};window.addEventListener('ug:tab',done);timer=setTimeout(()=>window.removeEventListener('ug:tab',done),2500);switchTab('main')}
function routeCategory(cat){search.close();goMain(()=>{const old=[...original.querySelectorAll('.chip')].find(b=>b.dataset.cat===cat);if(old)old.click();scrollTo({top:0,behavior:'instant'})})}
function paintChips(){chips.replaceChildren();for(const [key,label] of scopes){const b=button(label,null,()=>{scope=key;paintChips();if(q.value.trim().length>=2)run();else if(key==='blogs'){search.close();switchTab('new')}else if(key==='Video'){search.close();window.UGVideos?.abrir()}else if(key==='all')routeCategory('');else if(key!=='creators')routeCategory(key);else suggest()});b.setAttribute('aria-pressed',String(scope===key));chips.append(b)}}
function suggest(){results.replaceChildren();status.textContent='';for(const term of recents){results.append(button(term,'time-outline',()=>{q.value=term;run()}))}}
const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
async function get(path,signal){
 const local=new AbortController(), cancel=()=>local.abort();
 if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});
 const timeout=setTimeout(cancel,8000);
 try{const r=await fetch(API_URL+path,{signal:local.signal});if(!r.ok)throw Error('No se pudo consultar');const data=await r.json();if(data?.success===false)throw Error('No se pudo consultar');return data}
 finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
}
function add(title,sub,icon,fn){const b=button(title,icon,()=>{save(q.value.trim());search.close();fn()});b.append(make('small','',sub));results.append(b)}
async function run(){const term=q.value.trim(),n=++seq;controller?.abort();results.replaceChildren();if(term.length<2){suggest();return}controller=new AbortController();const signal=controller.signal;status.textContent='Buscando…';
const jobs=[];
if(scope!=='blogs'&&scope!=='creators')jobs.push(['catalog',get('/search/query?q='+encodeURIComponent(term)+'&limit=24'+(scope==='all'?'':'&categoria='+encodeURIComponent(scope)),signal)]);
if(scope==='all'||scope==='blogs')jobs.push(['blogs',get('/blogs/comunidad/feed?vista=explorar&q='+encodeURIComponent(term),signal)]);
if(scope==='all'||scope==='creators')jobs.push(['creators',get('/auth/users/public',signal)]);
const all=await Promise.allSettled(jobs.map(x=>x[1]));if(n!==seq||!search.open)return;let count=0,errors=0;
all.forEach((r,i)=>{if(r.status!=='fulfilled'){errors++;return}const kind=jobs[i][0],d=r.value;if(kind==='catalog'){const list=Array.isArray(d?.items)?d.items:[];for(const item of list.slice(0,16)){if(!item?._id)continue;count++;add(item.title||'Publicación',item.category||'Catálogo','game-controller-outline',()=>{const full=todosLosItems.find(x=>x._id===item._id);if(full){window.openDetail(full)}else{location.href='/public/biblioteca.html?id='+encodeURIComponent(item._id)}})}}else if(kind==='blogs'){for(const e of (Array.isArray(d?.entradas)?d.entradas:[]).slice(0,8)){if(!e?.id)continue;count++;add(e.titulo||e.resumen||String(e.texto||'').slice(0,100)||'Nota',e.blog||'Blogs','newspaper-outline',()=>{location.href='/public/biblioteca.html?tab=new&publicacion='+encodeURIComponent(e.id)})}}else{for(const u of (Array.isArray(d)?d:[]).filter(x=>x && normalized(x.usuario).includes(normalized(term))).slice(0,8)){if(!u.usuario)continue;count++;add('@'+u.usuario,'Creador','person-outline',()=>visitarPerfil(u.usuario))}}});
status.textContent=count?count+' resultados'+(errors?' · Algunos servicios no respondieron':''):(errors?'No se pudo completar la búsqueda. Inténtalo nuevamente.':'Sin coincidencias.');
if(scope==='all'||!['blogs','creators'].includes(scope))results.append(button('Ver todos en el catálogo','arrow-forward-outline',()=>{save(term);const cat=scope==='all'?'':scope;search.close();goMain(()=>{const old=[...original.querySelectorAll('.chip')].find(b=>b.dataset.cat===cat);old?.click();const input=$('#buscador');input.value=term;input.dispatchEvent(new Event('input',{bubbles:true}));scrollTo({top:0,behavior:'instant'})})}));
results.append(button('Preguntar a Nexus','sparkles-outline',()=>{save(term);search.close();nexusPreguntar(term)}));
}
q.addEventListener('input',()=>{clearTimeout(timer);seq++;controller?.abort();timer=setTimeout(run,220)});q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);run()}});
search.addEventListener('close',()=>{seq++;controller?.abort();clearTimeout(timer)});
function openSearch(){if(hub.open)hub.close();if(search.open)return;scope=body.dataset.tab==='new'?'blogs':(body.dataset.tab==='main' && activeCategory || 'all');q.value='';paintChips();suggest();search.showModal();$('#lv-search-toggle')?.setAttribute('aria-expanded','true');q.focus()}
const toggle=$('#lv-search-toggle');if(toggle){toggle.addEventListener('click',e=>{e.stopImmediatePropagation();openSearch()},true);toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-controls','lv-universal-search');search.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));search.addEventListener('cancel',()=>toggle.setAttribute('aria-expanded','false'))}
const global=button('Buscar','search-outline',openSearch);global.id='lv-global-search';global.setAttribute('aria-label','Búsqueda universal');header.insertBefore(global,$('.hdr-actions'));
const grid=make('div','lv-services-grid');hub.append(make('p','lv-nav-status','Todos tus servicios en un solo lugar.'),grid);
function use(fn){return ()=>{hub.close();fn()}}
function eco(sec,anchor){if(!ugPedirSesion('acceder a tu economía'))return;switchTab('economia');window.ecoSec?.(sec);if(anchor)setTimeout(()=>$(anchor)?.scrollIntoView({block:'center',behavior:'smooth'}),180)}
function addService(label,icon,fn){grid.append(button(label,icon,use(fn)))}
function openHub(){if(search.open)search.close();grid.replaceChildren();if(ugSesion()){addService('Comprar UpCoins','wallet-outline',()=>{eco('cobros','#eco-tienda');if(typeof ecoAbrirTienda==='function')setTimeout(()=>ecoAbrirTienda(),350)});addService('Premium','star-outline',()=>eco('cobros','#eco-plan'))}
addService('Biblioteca','home-outline',()=>switchTab('main'));addService('Videos','play-circle-outline',()=>window.UGVideos?.abrir());addService('Nexus IA','sparkles-outline',()=>nxToggle());addService('Blogs','newspaper-outline',()=>switchTab('new'));addService('Post Studio','create-outline',()=>location.href='./blog.html');addService('Live','radio-outline',()=>location.href='./live.html');addService('Chats','chatbubbles-outline',()=>location.href='./chats.html');addService('Favoritos','heart-outline',()=>switchTab('favs'));addService('Publicar','cloud-upload-outline',()=>switchTab('upload'));addService('Ganancias','stats-chart-outline',()=>eco('resumen'));addService('Economía','cash-outline',()=>eco('ganar'));addService('Cobros','card-outline',()=>eco('cobros'));addService('Ajustes','settings-outline',()=>{if(ugPedirSesion('editar tu perfil')){switchTab('profile');pfOpenSettings()}});hub.showModal()}
const h=button('Servicios','grid-outline',openHub);h.id='lv-services-toggle';h.setAttribute('aria-label','Centro de servicios');header.insertBefore(h,$('.hdr-actions'));
const quick=$('#profile-view .pf-accesos');if(quick){quick.classList.add('lv-compact-access');quick.append(button('Premium','star-outline',()=>eco('cobros','#eco-plan')),button('Servicios','grid-outline',openHub),button('Buscar','search-outline',openSearch))}
const guest=$('#pf-not-logged');if(guest)guest.append(button('Explorar servicios','grid-outline',openHub),button('Buscar','search-outline',openSearch));
body.classList.add('lv-navigation-ready');
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch()}});
document.querySelectorAll('#bottom-nav .nav-tab[data-tab]').forEach(b=>b.addEventListener('click',()=>{if(b.classList.contains('active')&&body.dataset.tab===b.dataset.tab&&b.dataset.lvWasActive==='1')scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}));
document.querySelectorAll('#bottom-nav .nav-tab[data-tab]').forEach(b=>b.addEventListener('pointerdown',()=>b.dataset.lvWasActive=b.classList.contains('active')?'1':'0'));
// Contextual actions reuse the actual publication controllers.
const context=dialog('lv-card-context','Publicación'), contextActions=make('div','lv-nav-results');context.append(contextActions);
let suppressUntil=0,press=null;
function cardMenu(tile){const id=tile.dataset.id, item=todosLosItems.find(x=>x._id===id)||filteredItems.find(x=>x._id===id);if(!item)return;context.querySelector('h2').textContent=item.title||'Publicación';contextActions.replaceChildren();const action=(name,icon,fn)=>contextActions.append(button(name,icon,()=>{context.close();fn()}));action('Abrir publicación','open-outline',()=>window.openDetail(item));action('Guardar o quitar de favoritos','heart-outline',()=>fav(id));action('Compartir','share-social-outline',()=>share(id));if(item.usuario)action('Ver creador','person-outline',()=>visitarPerfil(item.usuario));action('Reportar','flag-outline',()=>openReportModal(id));context.showModal();}
function decorate(){document.querySelectorAll('#output .game-tile[data-id]').forEach(tile=>{if(tile.querySelector('.lv-card-more'))return;const info=tile.querySelector('.tile-info');if(!info)return;const b=button('Opciones','ellipsis-horizontal',()=>cardMenu(tile));b.classList.add('lv-card-more');b.setAttribute('aria-label','Opciones de publicación');b.addEventListener('click',e=>e.stopPropagation());info.append(b)})}
const output=$('#output');if(output){new MutationObserver(decorate).observe(output,{childList:true,subtree:true});decorate()}
document.addEventListener('pointerdown',e=>{const tile=e.target.closest('#output .game-tile[data-id]');if(!tile||e.target.closest('button,a,input')||e.pointerType==='mouse')return;press={x:e.clientX,y:e.clientY,t:setTimeout(()=>{suppressUntil=performance.now()+1000;cardMenu(tile);press=null},550)}});
const cancel=()=>{if(press)clearTimeout(press.t);press=null};document.addEventListener('pointerup',cancel);document.addEventListener('pointercancel',cancel);document.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancel()});
document.addEventListener('click',e=>{if(performance.now()<suppressUntil&&e.target.closest('#output .game-tile')){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('contextmenu',e=>{const tile=e.target.closest('#output .game-tile[data-id]');if(tile&&e.pointerType==='touch')e.preventDefault()});
let start=null;
document.addEventListener('touchstart',e=>{if(scrollY===0&&body.dataset.tab==='main'&&!document.querySelector('dialog[open],#detail-sheet.open,.ugv-abierto')&&!e.target.closest('button,a,input,textarea,#hero-carousel,.ugc')){start={x:e.touches[0].clientX,y:e.touches[0].clientY}}else start=null},{passive:true});
document.addEventListener('touchend',e=>{if(!start)return;const p=e.changedTouches[0],d=p.clientY-start.y,x=p.clientX-start.x;start=null;if(scrollY===0&&d>130&&Math.abs(x)<45&&!document.querySelector('dialog[open],#detail-sheet.open')){body.classList.remove('lv-chrome-hidden');toast('Actualizando catálogo…');loadContent()}},{passive:true});
window.LurvetaNavigation={openSearch,openHub};
// Same-origin service links: only invoke existing read/navigation controllers, never submit a payment.
const requested=new URL(location.href).searchParams.get('lvservice');
const actions={search:openSearch,nexus:()=>nxToggle(),profile:()=>switchTab('profile'),favs:()=>switchTab('favs'),economy:()=>eco('ganar'),earnings:()=>eco('resumen'),settings:()=>{if(ugPedirSesion('editar tu perfil')){switchTab('profile');setTimeout(()=>pfOpenSettings(),250)}},premium:()=>eco('cobros','#eco-plan'),coins:()=>eco('cobros','#eco-tienda'),notifications:()=>{if(!ugPedirSesion('ver tus notificaciones'))return;const b=document.getElementById('notif-btn');if(b)b.click();else if(typeof ugnArrancar==='function'){ugnArrancar();setTimeout(()=>{const n=document.getElementById('notif-btn');if(n)n.click();else toast('No se pudieron abrir las notificaciones. Inténtalo de nuevo.')},300)}}};
if(Object.prototype.hasOwnProperty.call(actions,requested)){const u=new URL(location.href);u.searchParams.delete('lvservice');history.replaceState(history.state,'',u);setTimeout(()=>actions[requested](),500)}
let lastRefresh=0;
function refreshAccount(){if(document.hidden||!ugSesion()||Date.now()-lastRefresh<5000)return;lastRefresh=Date.now();window.ugContadorUC?.();if(currentTab==='economia'&&typeof ecoCargarPlan==='function')ecoCargarPlan()}
window.addEventListener('pageshow',e=>{if(e.persisted)refreshAccount()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAccount()});

})();
