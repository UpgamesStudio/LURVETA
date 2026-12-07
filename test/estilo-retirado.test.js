'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
assert.ok(!fs.existsSync(path.join(__dirname,'../public/upgames-cyber.css')));
assert.ok(!/data-tema="cyber"|ugs-t-tj_/.test(read('public/upgames-app.css')));
assert.ok(!/tipo: 'tarjeta'/.test(read('modulos/extras.js')));
assert.ok(!/estilizarTiles|vestirTarjeta|temaDetalle/.test(read('public/upgames-extras.js')));
assert.ok(/setModo/.test(read('public/upgames-tema.js')));
console.log('Tema único, tarjetas uniformes y modo claro/oscuro conservado.');
