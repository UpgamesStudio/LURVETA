(()=>{'use strict';
const $=(s,n=document)=>n.querySelector(s),T=(s,n=document)=>[...n.querySelectorAll(s)],R=document.documentElement,menos=matchMedia('(prefers-reduced-motion:reduce)').matches;R.classList.add('js');
const lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
// videos a la vista
const vid=new IntersectionObserver(es=>es.forEach(({target:v,isIntersecting:i})=>{if(i&&!menos){if(!v.src)v.src=v.dataset.src;v.play().catch(()=>{})}else v.pause()}),{rootMargin:'120px'});T('video[data-src],.hero video').forEach(v=>vid.observe(v));
// estrellas
{const c=$('#cielo'),x=c.getContext('2d');let S=[],id=0,si=true;const med=()=>{const d=Math.min(devicePixelRatio,2);c.width=c.clientWidth*d;c.height=c.clientHeight*d;x.setTransform(d,0,0,d,0,0);S=Array.from({length:90},()=>[Math.random()*c.clientWidth,Math.random()*c.clientHeight*.62,.4+Math.random()*.9,Math.random()*6])};const f=t=>{x.clearRect(0,0,c.width,c.height);x.fillStyle='#fff3df';for(const[a,b,r,k]of S){x.globalAlpha=.25+.45*Math.abs(Math.sin(t/1900+k));x.beginPath();x.arc(a,b,r,0,7);x.fill()}id=si&&!menos?requestAnimationFrame(f):0};med();addEventListener('resize',med);new IntersectionObserver(e=>{si=e[0].isIntersecting;if(si&&!id)id=requestAnimationFrame(f)}).observe(c)}
// el aro que escucha
{const c=$('#voz'),x=c.getContext('2d'),N=96;let si=false,id=0,L=0;const med=()=>{const d=Math.min(devicePixelRatio,2);L=c.clientWidth;c.width=c.height=L*d;x.setTransform(d,0,0,d,0,0)};const p=t=>{const w=L/3.2,s=t/1000,m=L/2;x.clearRect(0,0,L,L);x.lineCap='round';x.strokeStyle='#F4F1EC';x.lineWidth=Math.max(1.3,w*.017);const v=.3+.7*Math.pow(Math.max(0,Math.sin(s*.9)*.6+Math.sin(s*2.3+1)*.4),.8);for(let i=0;i<N;i++){const g=i/N*360;if(g>2&&g<86)continue;const a=g*Math.PI/180,b=Math.min(1,Math.min(Math.abs(g-86),Math.abs(362-g))/26),f=Math.abs(Math.sin(a*3+s*2.1)*.5+Math.sin(a*7-s*3.3)*.3+Math.sin(a*13+s*5.2)*.2),r=1.31*w,l=(.018+.15*f*v*b)*w,k=Math.cos(a),y=-Math.sin(a);x.globalAlpha=(.3+.7*f)*(.25+.75*b);x.beginPath();x.moveTo(m+k*r,m+y*r);x.lineTo(m+k*(r+l),m+y*(r+l));x.stroke()}id=si&&!menos?requestAnimationFrame(p):0};new ResizeObserver(()=>{med();p(1400)}).observe(c);new IntersectionObserver(e=>{si=e[0].isIntersecting;if(si&&!id)id=requestAnimationFrame(p)}).observe(c)}
// menú, entradas y botón de atrás: todo vive en la dirección (#nuevo, #hoy, #proximamente o el nombre de la entrada)
const V=T('.vista'),menu=$('#menu'),VE={'una-casa-para-crear':'hoy','lo-que-te-prometemos':'hoy','lo-que-viene':'proximamente'};let vista='',tocado=false;
const ir=()=>{const h=decodeURIComponent(location.hash.slice(1)),d=h&&document.getElementById('d-'+h),n=d?(vista||VE[h]||'nuevo'):V.some(v=>v.dataset.v===h)?h:(vista||'nuevo');
 if(n!==vista){vista=n;V.forEach(v=>v.classList.toggle('va',v.dataset.v===n));T('a',menu).forEach(a=>a.hash==='#'+n?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));if(tocado&&!d){const y=menu.previousElementSibling.offsetHeight;if(scrollY>y)scrollTo({top:y,behavior:'instant'})}}
 T('dialog[open]').forEach(o=>{if(o!==d)o.close()});if(d&&!d.open){d.showModal();d.scrollTop=0;$('h2',d).focus({preventScroll:true})}R.style.overflow=d?'hidden':''};
let dentro=0;T('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();tocado=true;if(a.hash===location.hash)return;const d=document.getElementById('d-'+a.hash.slice(1));if(a.hasAttribute('data-reemplaza')||!d)history.replaceState(history.state,'',a.hash);else{history.pushState(1,'',a.hash);dentro=1}ir()}));
const cierra=()=>{if(dentro){dentro=0;history.back()}else{history.replaceState(null,'','#'+vista);ir()}};
addEventListener('popstate',()=>{dentro=0;ir()});addEventListener('hashchange',ir);
T('dialog').forEach(d=>{$('.x',d).onclick=cierra;d.addEventListener('cancel',e=>{e.preventDefault();cierra()})});ir();
// las salas: cada una anda una vez y se queda quieta
const sala=$('#sala'),dice=$('#dice');const pon=b=>{T('.cuartos:not(.ind) button').forEach(o=>o.setAttribute('aria-pressed',o===b));dice.textContent=b.dataset.d;sala.poster='m/s-'+b.dataset.s+'.jpg';if(menos){sala.removeAttribute('src');sala.load();return}sala.src='m/s-'+b.dataset.s+'.mp4';sala.play().catch(()=>{})};
T('.cuartos:not(.ind) button').forEach(b=>b.onclick=()=>pon(b));new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){o.disconnect();if(!sala.src)pon($('.cuartos:not(.ind) button'))}},{threshold:.4}).observe(sala);
// el índice de lo que viene lleva a su boceto, y se marca solo al deslizar
{const t=$('#viene'),f=T('figure',t),b=T('.ind button'),m=i=>b.forEach((x,k)=>x.setAttribute('aria-pressed',k===i));
b.forEach((x,i)=>x.onclick=()=>{m(i);t.scrollTo({left:f[i].offsetLeft-f[0].offsetLeft,behavior:menos?'instant':'smooth'})});
let q=0;t.addEventListener('scroll',()=>{clearTimeout(q);q=setTimeout(()=>{if(t.scrollLeft+t.clientWidth>=t.scrollWidth-4&&b.some((x,k)=>k>0&&x.getAttribute('aria-pressed')==='true'&&f[k].offsetLeft-f[0].offsetLeft>=t.scrollWidth-t.clientWidth-4))return;let i=0;f.forEach((x,k)=>{if(x.offsetLeft-f[0].offsetLeft<=t.scrollLeft+40)i=k});m(i)},120)},{passive:true})}
})();
