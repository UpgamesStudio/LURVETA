/* Shared service navigation. No session tokens, API calls or replacement of existing controls. */
(()=>{'use strict';
const page=document.body.dataset.lvPage;
const hosts={live:'.top',chats:'.side-hdr',profile:'.top-bar',blogs:'.barra'};
if(!Object.hasOwn(hosts,page)||document.querySelector('.lv-service-launch'))return;
const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt)el.textContent=txt;return el};
const icon=path=>{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');p.setAttribute('d',path);svg.append(p);return svg};
const launch=make('button','lv-service-launch');launch.type='button';launch.setAttribute('aria-label','Servicios de Lurveta');launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-expanded','false');launch.append(icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'),make('span','lv-service-label','Servicios'));
const dialog=make('dialog','lv-service-dialog');dialog.setAttribute('aria-labelledby','lv-service-title');
const head=make('div','lv-service-head'),title=make('h2','','Servicios de Lurveta');title.id='lv-service-title';const close=make('button','lv-service-launch','Cerrar');close.type='button';head.append(title,close);
const grid=make('nav','lv-service-grid');grid.setAttribute('aria-label','Servicios');
const services=[['library','Biblioteca','/public/biblioteca.html','M3 4h18v16H3zM8 4v16'],['feed','Comunidad Blogs','/public/biblioteca.html?tab=new','M4 4h16v16H4zM8 8h8M8 12h8M8 16h5'],['blogs','Mis blogs','/public/blog.html','M4 4h16v16H4zM8 8h8M8 12h8'],['live','Live','/public/live.html','M3 6h14v12H3zM17 10l4-3v10l-4-3'],['chats','Chats','/public/chats.html','M3 4h18v13H9l-6 4z'],['profile','Mi perfil','/public/biblioteca.html?tab=profile','M4 21v-3a8 8 0 0 1 16 0v3M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10']];
for(const [id,label,url,path] of services){const a=make('a');a.href=url;a.append(icon(path),make('span','',label));if(id===page&&id!=='profile')a.setAttribute('aria-current','page');grid.append(a)}
dialog.append(head,grid);document.body.append(dialog);
const host=document.querySelector(hosts[page]);if(host)host.append(launch);else{launch.classList.add('lv-service-dock');document.body.append(launch)}
launch.addEventListener('click',()=>{if(typeof dialog.showModal!=='function'){location.href='/public/biblioteca.html';return}dialog.showModal();launch.setAttribute('aria-expanded','true')});
close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{launch.setAttribute('aria-expanded','false');launch.focus()});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close()});
})();
