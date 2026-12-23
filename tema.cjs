const {servirRaiz,navegador}=require(process.env.RAIZ+'/test/real/util.js'),fs=require('fs');
(async()=>{const b=await navegador();fs.mkdirSync('capturas',{recursive:true});const L=[];
for(const [n,dir] of [['antes','/tmp/antes'],['despues',process.env.RAIZ]]){const w=await servirRaiz(dir);
for(const [a,h] of [[320,640],[360,780],[390,844],[412,915],[500,900],[768,1000],[1280,800]])for(const m of ['oscuro','claro']){
const c=await b.newContext({viewport:{width:a,height:h},deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:'reduce'});await c.addInitScript(m=>localStorage.setItem('ug_modo',m),m);const p=await c.newPage();
await p.goto(w.url+'/index.html',{waitUntil:'load'});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
const g=await p.evaluate(()=>{const e=document.querySelector('.v3l-entrar').getBoundingClientRect(),t=document.querySelector('[data-lv-mode]').getBoundingClientRect(),l=document.querySelector('.v3l-marca').getBoundingClientRect();return `entre tema y Entrar ${(e.left-t.right).toFixed(1)} · Entrar ${e.width.toFixed(1)} · logo a tema ${(t.left-l.right).toFixed(1)} · ${getComputedStyle(document.querySelector('.v3l-entrar')).fontFamily.slice(0,20)} · ${document.fonts.check('13px "Inter Tight"')}`});
L.push(`${n} ${a} ${m}: ${g}`);await p.screenshot({path:`capturas/${n}-${a}-${m}.png`});await c.close()}w.cerrar()}
fs.writeFileSync('capturas/medidas.txt',L.join('\n')+'\n');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
