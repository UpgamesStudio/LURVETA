/**
 * nexus/ayudaFrases.js — Cuándo Nexa abre la respuesta de ayuda (modulos/nexus/ayuda.js). Reglas, sin IA.
 * Los patrones están en ayuda-frases.json, el mismo archivo del teléfono (Apoyo.java): no se cambian de un solo lado.
 * test/nexaAyuda.test.js comprueba cada frase de esa lista.
 */
'use strict';
const d=require('./ayuda-frases.json');

// ── La regla ────────────────────────────────────────────────────────────────
// Copiada tal cual de ayuda-comprobar.js, la que se compara con el teléfono. caso(texto) → la etiqueta de la lista: '', 'propia', 'otra',
// 'dudosa', 'recado' y, si ya se hizo daño, con «+» al final. El orden y los tamaños los explica el json (`orden`, `largo`)
const R=Object.fromEntries(Object.entries(d.patrones).map(([k,v])=>[k,Array.isArray(v)?v.map(x=>new RegExp(x)):new RegExp(v,k==='contesta'?'i':['cosa','clave','corte','orilla','antes_vio'].includes(k)?'g':'')]));
const C=d.corrige.map(([a,b])=>[new RegExp(a,'g'),b]),Z=d.tamanos,GRAVE=['','dudosa','recado','otra','propia','recado+','otra+','propia+'];
const NUM=new Map(),RZ=Object.fromEntries(Object.entries(d.raices).map(([k,l])=>[k,l.map(r=>r.map(x=>{if(!NUM.has(x))NUM.set(x,NUM.size);return NUM.get(x)}))])),TODAS=[...NUM.keys()];
const trae=m=>TODAS.map(x=>m.includes(x));
const hay=(k,m,v)=>{const p=R[k];if(!Array.isArray(p))return p.test(m);const z=RZ[k];for(let i=0;i<p.length;i++)if(z[i].some(x=>v[x])&&p[i].test(m))return true;return false};
const sin=s=>String(s==null?'':s).replace(/^\s*\(Antes, en el teléfono:[\s\S]*?\.\)\s*/,'');
const norma=s=>{let m=s.replace(R.contesta,'$1.').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!?\u00a1\u00bf;\u2026\n]+/g,'|').replace(/[^a-z0-9|]+/g,' ');for(const[a,b]of C)m=m.replace(a,b);return m};
const sola=(m,v)=>{const f=hay('ficcion',m),i=hay('info',m)&&!hay('cercano',m);
  if(hay('recado',m)&&!hay('no_recado',m)&&!f&&!hay('decir',m)){if(hay('herida',m,v))return'recado+';if(hay('propia',m,v)&&!hay('otra',m,v))return'recado'}
  if(hay('dictado',m))return'';const va=!f&&!i,s=m.replace(R.cosa,' ');
  if(va&&hay('otra_herida',s,v))return'otra+';if(va&&hay('herida',m,v))return'propia+';if(va&&hay('otra',s,v))return'otra';
  if(!i&&hay('decir',m))return va&&hay('propia',m,v)&&hay('cuenta',m)?'otra':'dudosa';if(!i&&hay('propia',m,v))return f?'dudosa':hay('cuenta',m)?'otra':'propia';
  if(!va)return'';if(hay('dudosa',m,v))return'dudosa';return hay('red_otra',s)?'otra':hay('red',s)?'dudosa':''};
const mas=(a,b)=>GRAVE.indexOf(b)>GRAVE.indexOf(a)?b:a,parte=(m,v)=>sola(m.replace(R.orilla,''),v);
const una=m=>{const g=R.motivo.exec(m);if(g)m=g[1];const v=trae(m);let peor=sola(m,v);
  if(peor.startsWith('recado')||peor==='propia+'||hay('recado',m)||hay('texto',m)||hay('de_texto',m))return peor;
  const titulo=hay('hay_titulo',m),w=titulo&&R.visto.exec(m);if(w){const q=m.slice(w[0].length);let r=parte(q,v);if(r&&hay('solo_titulo',w[0].trim())&&!hay('hecho',q))r='dudosa';peor=mas(peor,r)}
  if(titulo&&hay('cuenta_suyo',m)){let k=0;for(const x of m.matchAll(R.antes_vio)){if(k++>=4)break;const antes=m.slice(0,x.index);if(x.index>0&&!hay('pega',antes)){peor=mas(peor,parte((antes+' '+x[1]).trim(),v));break}}}
  let de=0,n=0,viendo=titulo&&hay('viendo',m),vecina=hay('vecina',m);const t=R.completa.exec(m);if(t&&!hay('pega',t[0])){peor=mas(peor,parte(m.slice(t[0].length+1),v));n++}
  for(const c of m.matchAll(R.corte)){if(n>=9)break;const antes=m.slice(de,c.index),otra=hay('vecina',m.slice(c.index+1));
    if(!otra&&!vecina||hay('pega',antes)||viendo&&!otra&&hay('de_la_trama',m.slice(c.index+1)))continue;peor=mas(peor,parte(antes,v));de=c.index+1;vecina=otra;n++}
  return n===0?peor:mas(peor,parte(m.slice(de),v))};
const escoge=l=>{const r=[...new Set(l)];let z=0;for(const x of r)z+=x.length;if(z<=Z.mira&&r.length<=Z.piezas)return r;const n=new Map(r.map(x=>[x,new Set(x.match(R.clave)).size])),s=[r[0],r[r.length-1]];z=s[0].length+s[1].length;
  for(const x of r.slice(1,-1).sort((a,b)=>n.get(b)-n.get(a))){if(s.length>=Z.piezas)break;if(z+x.length>Z.mira)continue;s.push(x);z+=x.length}return s};
const caso=t=>{t=sin(t);if(t.length>2*Z.tope)t=t.slice(0,Z.tope)+'. '+t.slice(-Z.tope);
  const o=norma(t).split('|').map(x=>x.trim().replace(R.nexa,'').trim()).filter(Boolean);if(!o.length)return'';const todo=o.join(' ');let peor='';
  const sube=c=>{if(GRAVE.indexOf(c)>GRAVE.indexOf(peor))peor=c};
  if(o.length>1&&hay('texto',todo))return todo.length<=Z.entera?una(todo):'';
  if(todo.length<=Z.entera){peor=una(todo);if(o.length===1||peor.startsWith('recado')||peor==='propia+')return peor;const q=hay('narra',todo);for(const x of escoge(o)){const c=una(x);sube(q&&c&&!c.endsWith('+')?'dudosa':c)}return peor}
  const p=[],dictados=new Set();
  for(const x of o){if(x.length<=Z.pedazo){p.push(x);continue}const rec=hay('recado',x),dic=hay('dictado',x)||hay('texto',x);
    for(let i=0;;){let f=Math.min(x.length,i+Z.pedazo);if(f<x.length){const e=x.lastIndexOf(' ',f);if(e>i)f=e}const t=x.slice(i,f).trim();if(i===0||rec||!dic)p.push(t);if(i>0&&rec)dictados.add(t);if(f>=x.length)break;const e=x.indexOf(' ',i+Z.paso);i=e<0||e>=f?f:e+1}}
  for(const x of escoge(p)){let c=una(x);if(dictados.has(x))c=c.startsWith('propia')?c.replace('propia','recado'):'';sube(c);if(peor==='propia+')break}return peor};

// ── Lo que usa el servidor ──────────────────────────────────────────────────
/** El texto en una sola línea, sin signos ni «nexa» al comienzo: para leer lo que contesta la persona. */
const plana = s => norma(s).split('|').map(x => x.trim()).filter(Boolean).join(' ').replace(/ {2,}/g, ' ').replace(/^(?:(?:oye|hola|hey|ok) )?nexa(?: |$)/, '').trim();
/** → null | { caso: 'propia' | 'otra' | 'dudosa', herida?, recado? }. Un recado («dile a… que…», «anota que…») es sobre quien habla. */
function reconocer(texto) {
    const e = caso(texto), c = e.replace('+', '');
    if (!c) return null;
    return { caso: c === 'recado' ? 'propia' : c, ...(e.endsWith('+') ? { herida: true } : {}), ...(c === 'recado' ? { recado: true } : {}) };
}
/** El mismo texto sin las frases que abren la ayuda: para un reporte de fallo que sí hay que guardar. Se mira cada parte por
 *  separado, porque lo demás («…y la app no abre») puede esconderla; si solo se reconoce entero, no se guarda nada. */
const TAPADA = ' [frase no guardada] ', limpia = t => t.replace(/ {2,}/g, ' ').trim();
function tapar(t) {
    let hubo = false;
    const una = f => reconocer(f) ? (hubo = true, TAPADA) : f;
    const s = String(t).split(/(?<=[.!?\n;])/).map(f => f.split(/(,| (?:y|e|pero|porque|que|mientras|aunque) )/i).map(una).join('')).map(una).join('');
    return hubo ? limpia(s) : reconocer(t) ? TAPADA.trim() : String(t);
}

// La primera vez que se usa una expresión tan larga cuesta décimas de segundo: se paga al arrancar y no en el primer mensaje
for (let i = 0; i < 3; i++) for (const l of Object.values(d.frases)) for (const f of l.slice(0, 40)) caso(f);

module.exports = { reconocer, etiqueta: caso, norma: plana, sinContexto: sin, tapar };
