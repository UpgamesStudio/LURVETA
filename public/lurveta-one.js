/* Global appearance — same origin, same ug_modo key; no account or backend changes. */
(() => {
 'use strict';
 const html=document.documentElement, key='ug_modo', valid=m=>m==='claro'||m==='oscuro';
 const read=()=>{try{const m=localStorage.getItem(key);return valid(m)?m:'oscuro'}catch(_){return 'oscuro'}};
 const get=()=>valid(html.dataset.modo)?html.dataset.modo:read();
 const paint=m=>{html.dataset.modo=m;html.dataset.lvUi='one';const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=m==='claro'?'#eef0f3':'#090e12';document.querySelectorAll('[data-lv-mode]').forEach(b=>{const next=m==='claro'?'oscuro':'claro';b.setAttribute('aria-label','Cambiar al modo '+next);b.title='Cambiar al modo '+next;b.innerHTML=m==='claro'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11Z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/></svg>';if(b.hasAttribute('data-lv-profile')){const label=document.createElement('span');label.textContent='Cambiar al modo '+next;b.append(label)}});};
 const set=m=>{if(!valid(m))return;try{localStorage.setItem(key,m)}catch(_){}if(window.UGTema?.setModo)window.UGTema.setModo(m);else window.dispatchEvent(new CustomEvent('ug:modo',{detail:m}));paint(m)};
 paint(read());
 window.addEventListener('ug:modo',e=>{if(valid(e.detail))paint(e.detail)});
 window.addEventListener('ug:tema',()=>paint(get()));
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){const m=read();paint(m);window.dispatchEvent(new CustomEvent('ug:modo',{detail:m}))}});
 window.addEventListener('pageshow',()=>paint(read()));
 const mount=()=>{const body=document.body;if(!body)return;const p=body.dataset.lvPage;if(document.querySelector('[data-lv-mode]'))return;if(p==='library'){const menu=document.getElementById('pf-menu-aj');if(!menu)return;const item=document.createElement('button');item.type='button';item.className='lv-profile-mode';item.setAttribute('role','menuitem');item.dataset.lvMode='';item.setAttribute('data-lv-profile','');item.addEventListener('click',()=>set(get()==='claro'?'oscuro':'claro'));menu.insertBefore(item,menu.querySelector('.peligro'));paint(get());return;}
 const b=document.createElement('button');b.type='button';b.className='lv-global-mode';b.dataset.lvMode='';b.addEventListener('click',()=>set(get()==='claro'?'oscuro':'claro'));
 // Nonintrusive fallback outside pages with stable header elements.
 const selectors={business:'.lvp-top',landing:'.lp-header .lp-header-acc',live:'.top',chats:'.side-hdr',profile:'.top-bar',legal:'.lg-top',admin:'.top'};
 const target=selectors[p]&&document.querySelector(selectors[p]);if(target)target.append(b);else{b.classList.add('lv-mode-fallback');body.append(b)}if(p==='admin'){const login=document.getElementById('login');if(login){const loginButton=b.cloneNode(false);loginButton.addEventListener('click',()=>set(get()==='claro'?'oscuro':'claro'));login.append(loginButton)}}paint(get());
 };
 document.addEventListener('DOMContentLoaded',()=>{paint(read());mount()});
 window.LurvetaAppearance={get,set,toggle:()=>set(get()==='claro'?'oscuro':'claro')};
})();
