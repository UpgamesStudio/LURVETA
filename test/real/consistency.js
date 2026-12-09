'use strict';
const {servirRaiz,navegador}=require('./util'),assert=require('node:assert/strict'),fs=require('node:fs');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const date='2026-11-01T12:00:00Z',media='https://media.test/cover.svg',blogId='b'.repeat(24);
const cases=[
 {name:'landing',route:'/index.html'},
 {name:'login',route:'/login.html'},
 {name:'live',route:'/public/live.html',auth:true,ready:'#dir-grid .card'},
 {name:'profile',route:'/public/perfil-publico.html?usuario=demo',auth:true,ready:'#user-items .pp-card'},
 {name:'blogs',route:'/public/blog.html',auth:true,ready:'#vista .item'},
 {name:'chats',route:'/public/chats.html',auth:true,ready:'#list .conv'},
 {name:'legal',route:'/public/terminos_condiciones.html'}
];
function fixtures(path,balance){
 if(path==='/business/me')return {success:true,modo:'business',rev:1,workspace:{id:'ws_demo'},espacios:[],invitaciones:0};
 if(path==='/monedas/saldo')return {success:true,monedas:balance,upcoins:{total:balance}};
 if(path==='/live/activos')return {success:true,lives:[{creador:'demo',titulo:'Explorando nuevos mundos',avatar:media,categoria:'Gaming',espectadores:7,inicio:date}]};
 if(path.startsWith('/live/canal/'))return {success:true};
 if(path.startsWith('/usuarios/perfil-publico/'))return {success:true,usuario:{usuario:'demo',bio:'Creador independiente · comunidad y tecnología',banner:media,avatar:media,publicaciones:1,seguidores:84,siguiendo:12,premium:true,createdAt:date}};
 if(path.startsWith('/items/user/'))return [{_id:'a'.repeat(24),title:'Racing demo',image:media,usuario:'demo',status:'aprobado',category:'Juego',descargasEfectivas:12,createdAt:date}];
 if(path.includes('siguiendo')||path.includes('follow'))return {success:true,estaSiguiendo:false};
 if(path==='/blogs/temas')return {success:true,temas:[],fuentes:[],fondos:[],PROPOSITOS:[],TEMATICAS:[]};
 if(path==='/blogs/mios')return {success:true,blogs:[{id:blogId,titulo:'Mi sitio de prueba',url:'https://example.test',direccion:'demo',estado:'activo',entradas:1}],maximo:3};
 if(path.startsWith('/blogs/')&&path.endsWith('/entradas'))return {success:true,entradas:[{id:'c'.repeat(24),titulo:'Una nueva historia',estado:'publicada',publicadaEn:date,vistas:20}]};
 if(path.startsWith('/blogs/')&&path.endsWith('/mensajes'))return {success:true,sinLeer:0,mensajes:[]};
 if(path==='/chat/conversaciones')return {success:true,conversaciones:[{contacto:'demo',avatar:media,online:true,noLeidos:1,ultimoMensaje:{de:'demo',texto:'Bienvenido a Lurveta',fecha:date}}]};
 if(path==='/grupos/mios')return {success:true,grupos:[]};
 return {success:true,items:[],usuarios:[],notificaciones:[],estaSiguiendo:false};
}
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
async function snapshot(browser,web,c,width,mode,version){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
 let balance=429;const errors=[];
 await ctx.addInitScript(({mode,auth})=>{localStorage.setItem('ug_modo',mode);localStorage.setItem('upgames_terms_v','8.5');localStorage.setItem('upgames_tutorial_done','1');if(auth){localStorage.setItem('token','x'.repeat(40));localStorage.setItem('user_admin','tester')}},{mode,auth:!!c.auth});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());
  if(u.hostname==='media.test'||(u.hostname==='res.cloudinary.com'&&req.resourceType()==='image'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="360"><rect width="1000" height="360" fill="#163e36"/><circle cx="760" cy="100" r="160" fill="#71edba" opacity=".35"/><text x="70" y="200" fill="#fff" font-size="90" font-family="sans-serif">LURVETA</text></svg>'});
  const local=u.hostname==='127.0.0.1',api=local&&u.pathname!=='/'&&!u.pathname.startsWith('/public/')&&!/\.[a-z0-9]+$/i.test(u.pathname);
  if(local&&!api)return route.continue();
  if(api||u.hostname==='api.lurveta.com'||u.hostname.endsWith('.railway.app')){if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});return route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(fixtures(u.pathname,balance))})}
  if(u.hostname==='unpkg.com'&&u.pathname.includes('/ionicons'))return route.continue();
  return route.abort();
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.goto(web.url+c.route,{waitUntil:'domcontentloaded',timeout:20000});
 if(c.ready)await p.waitForSelector(c.ready,{timeout:7000});
 await wait(200);
 const v=await p.evaluate(()=>{const title=document.querySelector('.lp-brillo');let titleRight=0;if(title){const range=document.createRange();range.selectNodeContents(title);titleRight=Math.max(0,...[...range.getClientRects()].map(r=>r.right))}return {page:document.body.dataset.lvPage,mode:document.documentElement.dataset.modo,overflow:document.documentElement.scrollWidth-innerWidth,titleRight,viewport:innerWidth,mask:document.querySelector('.hero-cover')?getComputedStyle(document.querySelector('.hero-cover')).maskImage:null}});
 assert.equal(v.mode,mode);assert.equal(v.page,c.name);
 await p.screenshot({path:'consistency-output/'+version+'/'+c.name+'-'+width+'-'+mode+'.png',animations:'disabled',timeout:7000});
 if(version==='after'){
 assert.ok(v.overflow<=1,c.name+' '+width+' overflow '+v.overflow);
 if(c.name==='landing')assert.ok(v.titleRight<=width+1,'headline clipped '+v.titleRight);
 if(c.name==='blogs')assert.ok(await p.locator('.panel > .barra').evaluate(e=>e.getBoundingClientRect().height<=90),'oversized Blogs header');
 if(c.name==='live'&&width<=420)assert.ok(await p.locator('.top .brand').evaluate(e=>e.getBoundingClientRect().right<=document.querySelector('#btn-coins').getBoundingClientRect().left+1&&e.firstElementChild.getBoundingClientRect().right<=e.getBoundingClientRect().right+1),'header overlap or clipped wordmark');
 if(c.name==='profile')assert.ok(v.mask&&!/90deg|\)\s*,\s*linear-gradient\(/.test(v.mask),'side mask remains '+v.mask);
 if(['live','profile','blogs','chats'].includes(c.name)){
 const launch=p.locator('button.lv-service-launch');assert.equal(await launch.count(),1);assert.ok(await launch.isVisible(),c.name+' launcher hidden');
 await launch.click({timeout:3500});const d=p.locator('.lv-service-dialog');assert.ok(await d.evaluate(e=>e.open));assert.equal(await d.locator('a').count(),13);assert.equal(await d.locator('a',{hasText:/^Economía$/}).count(),1);assert.equal(await d.locator('a',{hasText:/^(Premium|Comprar UpCoins|Ganancias|Cobros)$/}).count(),0);
 assert.equal(await d.locator('a',{hasText:'Mi perfil'}).getAttribute('href'),'/public/biblioteca.html?tab=perfil');
 await p.screenshot({path:'consistency-output/after/'+c.name+'-services-'+width+'-'+mode+'.png',animations:'disabled',timeout:7000});
 await p.keyboard.press('Escape');assert.ok(!(await d.evaluate(e=>e.open)));await p.waitForFunction(()=>document.querySelector('button.lv-service-launch')?.getAttribute('aria-expanded')==='false');
 if(c.name==='blogs'){await p.locator('.nav [data-v="paginas"]').click();await p.waitForSelector('.panel .lv-service-launch');await p.waitForFunction(()=>document.querySelector('#vista h1')?.textContent==='Páginas');assert.equal(await p.locator('.panel .lv-service-launch').count(),1)}
 if(c.name==='live'){balance=777;await p.evaluate(()=>window.dispatchEvent(new CustomEvent('ug:upcoins')));await p.waitForFunction(()=>document.querySelector('#coins-n')?.textContent.includes('777'))}
 if(c.name==='live'||c.name==='profile'){const rail=p.locator('.lv-shell-rail');assert.equal(await rail.locator('a').count(),5);assert.equal(await rail.isVisible(),width>=1100)}
 }
 }
 return {...v,errors,ok:true};
 }catch(e){return {ok:false,error:String(e),errors}}finally{await ctx.close()}
}
(async()=>{const after=await servirRaiz(),before=process.env.LV_BASE_DIR?await servirRaiz(process.env.LV_BASE_DIR):null,browser=await navegador(),report=[];for(const dir of ['before','after'])fs.mkdirSync('consistency-output/'+dir,{recursive:true});
try{for(const width of [360,390,768,1440])for(const mode of ['claro','oscuro'])for(const c of cases){
 const a=await snapshot(browser,after,c,width,mode,'after'),b=before?await snapshot(browser,before,c,width,mode,'before'):null;
 const newErrors=b?.ok?(a.errors||[]).filter(x=>!b.errors.includes(x)):[];const ok=a.ok&&(!b||b.ok)&&!newErrors.length;
 report.push({case:c.name,width,mode,ok,after:a,before:b,newErrors});if(!ok)console.error(JSON.stringify(report.at(-1)));
 }
}finally{await browser.close();after.cerrar();before?.cerrar();fs.writeFileSync('consistency-output/report.json',JSON.stringify(report,null,2));console.log('Comparative browser cases:',report.filter(x=>x.ok).length+'/'+report.length);if(report.some(x=>!x.ok))process.exitCode=1}})().catch(e=>{console.error(e);process.exitCode=1});
