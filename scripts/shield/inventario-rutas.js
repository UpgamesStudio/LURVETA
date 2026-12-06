#!/usr/bin/env node
/**
 * Lurveta Shield D7 — inventario ESTÁTICO de autorización por ruta HTTP (index.js y rutas/*.js).
 * Lee el código, no ejecuta nada. Clasifica cada `app.<método>('ruta', …)` por el middleware que aparece en la
 * misma línea (admin, sesión, opcional, webhook/público) y marca como «candidatas IDOR» las rutas con sesión y
 * parámetro de recurso (`:id`…), que necesitan comprobar propiedad dentro del manejador. Es un punto de partida
 * para la revisión manual (matriz B03), no una prueba de que una ruta sea segura o insegura.
 * Uso: node scripts/shield/inventario-rutas.js [--md]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '../..');
const RE = /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]+)\2([^\n]*)/g;

function clase(resto, ruta) {
    if (/verificarAdmin|soloAdmin|verificarOwner/.test(resto) || /^\/admin\b/.test(ruta)) return 'admin';
    if (/verificarToken|requiereSesion|conSesion|autenticar/.test(resto)) return 'sesion';
    if (/usuarioOpcional|sesionOpcional/.test(resto)) return 'opcional';
    if (/webhook/i.test(ruta)) return 'webhook';
    return 'publica';
}

function inventario() {
    const archivos = ['index.js', ...fs.readdirSync(path.join(RAIZ, 'rutas')).filter(f => f.endsWith('.js')).map(f => 'rutas/' + f)];
    const rutas = [];
    for (const a of archivos) {
        const txt = fs.readFileSync(path.join(RAIZ, a), 'utf8');
        for (const m of txt.matchAll(RE)) {
            const linea = txt.slice(0, m.index).split('\n').length;
            rutas.push({ metodo: m[1].toUpperCase(), ruta: m[3], archivo: `${a}:${linea}`, clase: clase(m[4], m[3]) });
        }
    }
    const cuenta = rutas.reduce((o, r) => (o[r.clase] = (o[r.clase] || 0) + 1, o), {});
    const idor = rutas.filter(r => r.clase === 'sesion' && /:\w+/.test(r.ruta));
    const escrituraPublica = rutas.filter(r => r.clase === 'publica' && r.metodo !== 'GET');
    return { total: rutas.length, cuenta, idor, escrituraPublica };
}

if (require.main === module) {
    const r = inventario();
    if (!process.argv.includes('--md')) { console.log(JSON.stringify({ total: r.total, cuenta: r.cuenta, candidatasIdor: r.idor.length, escrituraPublica: r.escrituraPublica.length }, null, 2)); return; }
    const fila = x => `| ${x.metodo} | \`${x.ruta}\` | \`${x.archivo}\` |`;
    console.log([`Total: ${r.total} rutas · ${Object.entries(r.cuenta).map(([k, v]) => `${k} ${v}`).join(' · ')}`, '',
        `### Con sesión y parámetro de recurso (${r.idor.length}): revisar propiedad en el manejador`, '', '| Método | Ruta | Origen |', '|---|---|---|', ...r.idor.map(fila), '',
        `### Escritura sin middleware de sesión en la línea (${r.escrituraPublica.length}): revisar autenticación interna, firma o límite`, '', '| Método | Ruta | Origen |', '|---|---|---|', ...r.escrituraPublica.map(fila)].join('\n'));
}
module.exports = { inventario, clase };
