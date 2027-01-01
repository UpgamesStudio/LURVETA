// Arma armado/: el visor 3D para el navegador y el revisor de modelos para el servidor. Se corre a mano cuando cambie algo de esta carpeta:
//   npm i --no-save esbuild three@0.188 && node modulos/creaciones/visor/armar.mjs
// three.js (licencia MIT) va dentro del archivo: así el servidor no necesita esa dependencia y nada se pide a otro sitio.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const A = path.dirname(fileURLToPath(import.meta.url)), D = path.join(A, '../armado'); fs.mkdirSync(D, { recursive: true });
const MIT = '/*! three.js 0.188 · https://threejs.org · Copyright 2010-2026 three.js authors · MIT License */';
// Los identificadores internos de three.js salen de crypto y no de Math.random(): nadie los usa como secreto, pero así el análisis de seguridad no los confunde con uno.
const uuid = t => t.replace(/Math\.random\(\)\*4294967295\|0/g, 'crypto.getRandomValues(new Int32Array(1))[0]');
const base = { bundle: true, minify: true, write: false, target: 'es2020', legalComments: 'none' };
const v = await build({ ...base, entryPoints: [path.join(A, 'visor.js')], format: 'iife' }); fs.writeFileSync(D + '/visor.js', MIT + uuid(v.outputFiles[0].text).replace(/<\/script/gi, '<\\/script'));
const r = await build({ ...base, entryPoints: [path.join(A, 'modelo3d.mjs')], format: 'cjs', platform: 'node' }); fs.writeFileSync(D + '/revisor3d.cjs', MIT + uuid(r.outputFiles[0].text));
console.log('visor', v.outputFiles[0].text.length, 'revisor', r.outputFiles[0].text.length);
