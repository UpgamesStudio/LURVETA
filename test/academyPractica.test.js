'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const src = fs.readFileSync('public/academy/aprender.js', 'utf8');
const executor = fs.readFileSync('public/academy/ejecutor.js', 'utf8');
const slice = (s,a,b) => { const i=s.indexOf(a), j=s.indexOf(b,i); assert.ok(i>=0 && j>i, a); return s.slice(i,j); };
const norm = src.split('\n').find(l=>l.trim().startsWith('const norm = '));
assert.ok(norm);
const comparador = slice(src,'function compararPractica(','async function comprobarEjercicio(');
const comparar = new Function(norm + '\n' + comparador + '\nreturn compararPractica;')();
assert.ok(comparar({salida:'Hola\nMundo'},'Hola\r\nMundo\n').pasa);
assert.ok(comparar({salida:'Hola Mundo'},'Hola Mundo\n').pasa);
assert.ok(!comparar({salida:'Hola Mundo'},'Hola\nMundo\n').pasa);
assert.ok(!comparar({salida:'Hola'},'hola').pasa);
assert.ok(!comparar({salida:'2'},'3').pasa);
assert.ok(comparar({salida:'',contiene:'ok'},'todo ok\n').pasa);
assert.ok(!comparar({salida:'',contiene:'ok'},'error').pasa);
assert.ok(comparar({salida:''},'').pasa);

(async()=>{
    const b = {id:'m01s01e1',lenguaje:'python',inicial:'# Escribe tu solución aquí',pruebas:[{entrada:'2\n3',salida:'5'},{entrada:'0\n0',salida:'0'}]};
    const campo={value:'a = int(input())\nb = int(input())\nprint(a+b)',readOnly:false};
    const fb={innerHTML:'',textContent:''}, btn={disabled:false}, casos={open:false};
    const el={querySelector:s=>({'[data-solucion]':campo,'.fb':fb,'[data-comprobar-ej]':btn,'.ac-casos':casos,'.ac-ej-h .ac-chip':{}}[s]||null)};
    const E={editor:{valor:()=> 'codigo anterior',ejercicio:()=>b.id},d:{curso:{ejecutor:'python'},progreso:{ejercicios:{}},sesionIniciada:false},comprobando:false};
    const ejecuciones=[];let resuelto=0;
    const ctx={E,$:()=>null,esc:s=>String(s),I:()=>'',marcarResuelto:()=>resuelto++,window:{AcademyEjecutor:{ejecutar:async args=>{ejecuciones.push(args);return {salida:args.entrada==='2\n3'?'5\n':'0\n'};}}}};
    const comprobar=new Function('ctx','with(ctx){'+norm+'\n'+comparador+slice(src,'async function comprobarEjercicio(','// ── Reproductor')+'\nreturn comprobarEjercicio;}')(ctx);
    await comprobar(b,el);
    assert.equal(ejecuciones.length,2);
    assert.ok(ejecuciones.every(e=>e.codigo===campo.value),'debe evaluar lo escrito junto al enunciado, no el editor viejo');
    assert.deepEqual(ejecuciones.map(e=>e.entrada),['2\n3','0\n0']);
    assert.equal(resuelto,1); assert.ok(E.d.progreso.ejercicios[b.id]); assert.equal(campo.readOnly,false); assert.equal(btn.disabled,false); assert.equal(casos.open,true);
    E.d.progreso.ejercicios={};
    ctx.window.AcademyEjecutor.ejecutar=async()=>({error:'sin conexión',entorno:true});
    await comprobar(b,el);
    assert.equal(resuelto,1); assert.equal(E.d.progreso.ejercicios[b.id],undefined); assert.match(fb.textContent,/no se ha calificado/); assert.equal(campo.readOnly,false);

    // Ejercita el worker real con un adaptador de Pyodide simulado: dos escrituras
    // parciales, un carácter UTF-8 dividido entre buffers y stderr independiente.
    const worker=new Function('PYODIDE',slice(executor,'const WORKER_PY =','const WORKER_JS =')+'\nreturn WORKER_PY;')('https://example.invalid/');
    let stdout,stderr;
    const mensajes=[];
    const py={setStdin(){},setStdout(o){stdout=o.write;},setStderr(o){stderr=o.write;},globals:{get:()=>()=>({destroy(){}})},loadPackagesFromImports:async()=>{},runPython(){},async runPythonAsync(){
        const bytes=Buffer.from('Hola á Mundo\n','utf8');
        const split=bytes.indexOf(0xc3)+1;
        assert.equal(stdout(bytes.subarray(0,split)),split);
        stdout(bytes.subarray(split)); stderr(Buffer.from('aviso\n')); }};
    const sandbox={onmessage:null,importScripts(){},loadPyodide:async()=>py,postMessage:m=>mensajes.push(m),TextDecoder};
    vm.createContext(sandbox); vm.runInContext(worker,sandbox);
    await sandbox.onmessage({data:{id:'regresion',codigo:'print("Hola á Mundo")',entrada:''}});
    assert.equal(mensajes.filter(m=>m.tipo==='salida'&&!m.err).map(m=>m.texto).join(''),'Hola á Mundo\n');
    assert.equal(mensajes.filter(m=>m.tipo==='salida'&&m.err).map(m=>m.texto).join(''),'aviso\n');
    assert.equal(mensajes.at(-1).tipo,'fin');
    console.log('Academy práctica: salida estricta, escritura directa, entradas automáticas y recuperación del motor OK.');
})().catch(e=>{console.error(e);process.exitCode=1;});
