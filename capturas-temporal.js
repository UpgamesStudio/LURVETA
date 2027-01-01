'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require(process.env.PW||'playwright');
const SALE=process.env.SALE,LADOS=JSON.parse(process.env.LADOS);
const T={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webm':'video/webm','.mp4':'video/mp4','.json':'application/json'};
const V={codigo:21,nombre:'0.7.1',bytes:46759420,sha256:'cf93aac4'+'0'.repeat(56),publicadaEn:'2026-12-26T23:17:00Z'};
const planes=[['pase7',7,6.29],['pase30',30,14.29],['pase365',365,99.99],['avanzado30',30,19.99],['avanzado365',365,146.99]].map(([id,dias,usd])=>({id,dias,usd}));
const srv=(R,fuera)=>new Promise(ok=>{const s=http.createServer((q,r)=>{const u=new URL(q.url,'http://x'),J=d=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify(d))};
 if(u.pathname==='/nexus/publica')return J({ok:true,abierta:true,permitido:true,pais:'CO',version:V});
 if(u.pathname==='/tienda/catalogo')return J({success:true,planes});
 let f=path.join(R,decodeURIComponent(u.pathname));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});s.listen(0,()=>ok(s))});
const PROP='.v3l-card-txt>span:not(.v3l-cta){font-size:14.5px}.v3l-cta{font-size:14.5px}.v3l-six p{font-size:14.5px}.v3l-tabla thead th{font-size:12px}.v3l-tabla tbody th{font-size:14px}.v3l-nums span{font-size:13.5px}.v3l-pasos li>span:last-child>span{font-size:14.5px}.v3l-confianza p{font-size:14.5px}.v3l-faq p{font-size:15px}.v3l-kicker{font-size:12px;letter-spacing:.18em}.v3l-nuevo{font-size:14px}.v3l-nuevo b{font-size:11px}.v3l-explora a,.v3l-legal a,.v3l-legal p{font-size:14px}'.replace(/([^{}]+){/g,(m,a)=>a.split(',').map(x=>'body.v3l '+x).join()+'{').replace(/}/g,'!important}');
const ms=t=>new Promise(r=>setTimeout(r,t));
const auditar=()=>{ // tamaño, contraste contra el fondo liso más cercano, textos cortados, encimados y desborde
 const lum=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},rgb=s=>(s.match(/[\d.]+/g)||[]).map(Number);
 const fondo=e=>{let foto=false;for(;e;e=e.parentElement){const s=getComputedStyle(e),c=rgb(s.backgroundColor);if(s.backgroundImage!=='none')foto=true;if(c.length&&(c[3]===undefined||c[3]>.95))return{c,foto}}return{c:[255,255,255],foto}};
 const out={chicos:{},contraste:[],cortados:[],encimados:[],desborde:document.documentElement.scrollWidth-document.documentElement.clientWidth};const C=[];
 const w=document.createTreeWalker(document.querySelector('dialog[open]')||document.body,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!n.data.trim()||/SCRIPT|STYLE|NOSCRIPT/.test(e.tagName)||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect();if(b.width<3||b.height<3)continue;const s=getComputedStyle(e),px=parseFloat(s.fontSize),t=n.data.trim().slice(0,46);
  if(e.closest('.v3l-oculto,.saltar,.lp-saltar'))continue;
  if(px<14)(out.chicos[px]=out.chicos[px]||[]).push((e.closest('[class]')?.className||'').toString().slice(0,24)+': '+t);
  const f=fondo(e),a=rgb(s.color),k=a[3]===undefined?1:a[3],m=a.slice(0,3).map((x,i)=>x*k+f.c[i]*(1-k)),L=[lum(m),lum(f.c)].sort((x,y)=>y-x),q=(L[0]+.05)/(L[1]+.05),min=px>=24||(px>=18.6&&+s.fontWeight>=700)?3:4.5;if(q<min)out.contraste.push([+q.toFixed(2),px,f.foto?'foto':'liso',t]);
  for(let p=e;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p);if(/hidden|clip/.test(o.overflowY)||/hidden|clip/.test(o.overflowX)){const c=p.getBoundingClientRect();if(c.width>5&&(b.bottom>c.bottom+2||b.top<c.top-2||b.right>c.right+2||b.left<c.left-2)&&!/car|tira/.test(p.className))out.cortados.push(t+' ⟂ '+p.className)}if(/auto|scroll/.test(o.overflowX))break}
  for(const c of r.getClientRects())if(c.width>2){const m=c.height*.22;C.push([n,c.left,c.top+m,c.right,c.bottom-m,t])}}
 C.forEach((a,i)=>{for(let j=i+1;j<C.length;j++){const b=C[j];if(a[0]!==b[0]&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>3&&Math.min(a[4],b[4])-Math.max(a[2],b[2])>3)out.encimados.push(a[5]+' / '+b[5])}});return out};
(async()=>{const nav=await chromium.launch(),inf={};
 const APA={cel:{viewport:{width:360,height:780},deviceScaleFactor:2,isMobile:true,hasTouch:true},pc:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
 await Promise.all(Object.entries(LADOS).map(async([lado,R])=>{const s=await srv(R),B='http://localhost:'+s.address().port;
  for(const [ap,o] of Object.entries(APA))for(const [pg,url,modo] of [['portada','/','oscuro'],['portada','/','claro'],['nexa','/nexa/',''],['nuevo','/lurveta-new/','']]){if(lado==='propuesta'&&(pg!=='portada'||ap!=='cel'))continue;
   const c=await nav.newContext({...o,locale:'es-CO',timezoneId:'America/Bogota',reducedMotion:'reduce',serviceWorkers:'block',bypassCSP:true});await c.route('https://api.lurveta.com/**',r=>r.abort());
   const p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));await p.goto(B+url,{waitUntil:'load'}).catch(e=>er.push(String(e)));
   await p.addStyleTag({content:'.saltar,.lp-saltar,.barra{display:none!important}#menu{visibility:hidden!important}:focus{outline:0!important}'+(lado==='propuesta'?PROP:'')});if(modo)await p.evaluate(m=>{document.documentElement.dataset.modo=m},modo);await ms(900);
   const baja=async()=>{for(let y=0,h=await p.evaluate(()=>document.documentElement.scrollHeight);y<h;y+=600){await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await ms(60)}await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await ms(300)};
   const base=[pg,modo,ap].filter(Boolean).join('-'),dir=path.join(SALE,lado);fs.mkdirSync(dir,{recursive:true});
   const partes=async(sel,pre)=>{const L=p.locator(sel);for(let i=0;i<await L.count();i++){const x=L.nth(i);if(!(await x.isVisible()))continue;await x.screenshot({path:path.join(dir,`${base}-${pre}${String(i).padStart(2,'0')}.jpg`),type:'jpeg',quality:86,animations:'disabled'}).catch(e=>er.push(pre+i+' '+e.message.slice(0,80)))}};
   if(pg==='portada'){await p.evaluate(()=>document.querySelectorAll('.v3l-faq details').forEach(d=>d.open=true));await baja();inf[`${lado}/${base}`]={...await p.evaluate(auditar),er};await partes('main>section, footer','s')}
   else if(pg==='nexa'){await p.evaluate(()=>document.querySelectorAll('#preguntas details').forEach(d=>d.open=true));await baja();inf[`${lado}/${base}`]={...await p.evaluate(auditar),er};await partes('main>section:not(.pared), .pared-cab, .paso, .dos>section, footer','s')}
   else{for(const v of ['nuevo','hoy','proximamente']){await p.locator(`#menu a[href="#${v}"]`).click();await ms(500);await baja();inf[`${lado}/${base}/${v}`]={...await p.evaluate(auditar),er};if(v!=='proximamente')await partes(`.vista[data-v="${v}"] section`,v)
     }await p.setViewportSize({width:o.viewport.width,height:2600});for(const d of ['una-casa-para-crear','lo-que-te-prometemos','conoce-a-nexa','la-ayuda-no-se-cobra']){await p.evaluate(d=>{location.hash=d},d);await ms(600);inf[`${lado}/${base}/${d}`]={...await p.evaluate(auditar),er};await p.locator('dialog[open] article').screenshot({path:path.join(dir,`${base}-hoja-${d}.jpg`),type:'jpeg',quality:86}).catch(e=>er.push(d+' '+e.message.slice(0,80)));await p.keyboard.press('Escape');await ms(200)}}
   await c.close()}s.close()}));
 fs.writeFileSync(path.join(SALE,'informe.json'),JSON.stringify(inf,null,1));await nav.close()})().catch(e=>{console.error(e);process.exit(1)});
