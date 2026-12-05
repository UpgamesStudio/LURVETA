#!/usr/bin/env node
/**
 * Puntuación de docs/shield/matriz-asvs.csv con los pesos congelados del mandato Shield.
 * Por categoría: PASS / (PASS + FAIL + UNKNOWN); N/A no cuenta. UNKNOWN cuenta como no aprobado.
 * Uso: node scripts/shield/puntuacion.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const PESOS = { identidad: 20, backend: 20, cripto: 20, economia: 15, produccion: 15, frontend: 10 };
const ESTADOS = ['PASS', 'FAIL', 'UNKNOWN', 'N/A'];

function puntuar(csv) {
    const [cab, ...filas] = csv.trim().split('\n');
    const cols = cab.split(',');
    const iCat = cols.indexOf('categoria'), iEst = cols.indexOf('estado'), iId = cols.indexOf('id');
    const por = Object.fromEntries(Object.keys(PESOS).map(c => [c, { PASS: 0, FAIL: 0, UNKNOWN: 0, 'N/A': 0 }]));
    const ids = new Set();
    for (const f of filas) {
        const c = f.split(',');
        if (c.length !== cols.length) throw new Error(`fila con ${c.length} columnas (se esperaban ${cols.length}): ${c[0]}`);
        if (ids.has(c[iId])) throw new Error(`id repetido: ${c[iId]}`);
        ids.add(c[iId]);
        if (!por[c[iCat]]) throw new Error(`categoría desconocida: ${c[iCat]}`);
        if (!ESTADOS.includes(c[iEst])) throw new Error(`estado desconocido: ${c[iEst]}`);
        por[c[iCat]][c[iEst]]++;
    }
    let total = 0;
    const categorias = {};
    for (const [cat, n] of Object.entries(por)) {
        const aplicables = n.PASS + n.FAIL + n.UNKNOWN;
        if (!aplicables) throw new Error(`categoría sin controles aplicables: ${cat} (acordar normalización antes de publicar)`);
        const pct = n.PASS / aplicables;
        categorias[cat] = { ...n, cumplimiento: +(pct * 100).toFixed(1), peso: PESOS[cat] };
        total += pct * PESOS[cat];
    }
    return { total: +total.toFixed(1), categorias };
}

if (require.main === module) {
    const r = puntuar(fs.readFileSync(path.join(__dirname, '../../docs/shield/matriz-asvs.csv'), 'utf8'));
    console.table(r.categorias);
    console.log(`Cumplimiento ponderado: ${r.total}% (objetivo >= 98%, con cero críticos/altos abiertos)`);
}
module.exports = { puntuar, PESOS };
