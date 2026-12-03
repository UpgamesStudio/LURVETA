'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const src = fs.readFileSync('public/chats.html','utf8');
const slice = (a,b) => { const i=src.indexOf(a),j=src.indexOf(b,i); assert.ok(i>=0&&j>i); return src.slice(i,j); };
const nodes = new Map();
const $ = id => { if(!nodes.has(id)) nodes.set(id,{value:'',disabled:false,classList:{add(){},remove(){}},offsetWidth:0}); return nodes.get(id); };
const ctx = { $, S: {generacion:0,contact:'ana',kind:'dm',enviando:false,pendingImg:'imagen',msgs:new Map(),order:[]},
 ME:'yo', console, URLSearchParams, toast(){}, renderAll(){}, mergeMsgs(){}, clearCtx(){ctx.S.pendingImg=null}, onInput(){}, refreshInfo(){}, upsertConvPreview(){},
 sessionStorage:{removeItem(){}}, EP:{msgs:()=>'/chat/mensajes/ana',msg:id=>'/chat/mensaje/'+id} };
vm.createContext(ctx);
vm.runInContext(slice('const capturaChat =','// Rutas de la API') + slice('async function send() {','function upsertConvPreview') + slice('async function loadOlder() {',"$('msgs').addEventListener"),ctx);
function cambiar(contacto) { ctx.invalidarChat(); ctx.S.contact=contacto; ctx.S.kind='dm';ctx.S.msgs.clear();ctx.S.order=[]; }
(async()=>{
 const llamadas=[];let resolver;
 ctx.api=(path)=>{llamadas.push(path);return new Promise(r=>resolver=r)};
 $('inp').value='privado';const envio=ctx.send();cambiar('beto');resolver({url:'https://x.test/foto'});await envio;
 assert.deepEqual(llamadas,['/chat/imagen']);assert.equal(ctx.S.contact,'beto');
 cambiar('ana');ctx.S.pendingImg=null;$('inp').value='hola';let fusion=0;ctx.mergeMsgs=()=>fusion++;
 const segundo=ctx.send();cambiar('beto');cambiar('ana');resolver({mensaje:{id:'respuesta-vieja'}});await segundo;
 assert.equal(fusion,1,'solo mensaje optimista, no respuesta vieja');
 ctx.S.order=['a'];ctx.S.msgs.set('a',{id:'a',fecha:new Date().toISOString()});
 const anterior=ctx.loadOlder();cambiar('beto');resolver({mensajes:[{id:'viejo'}],hayMas:true});await anterior;
 assert.equal(fusion,1,'historial anterior no invade chat nuevo');assert.equal(ctx.S.loadingOlder,false);
 console.log('Chats: subida interrumpida, reapertura e historial aislados.');
})().catch(e=>{console.error(e);process.exitCode=1});
