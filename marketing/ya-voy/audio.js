#!/usr/bin/env node
/** Sonido de «Ya voy»: música propia (../creadores/sintesis.js), los diálogos de voces/ y los ruidos de cada escena. node audio.js sonido.wav */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), SR = 48000, G = JSON.parse(fs.readFileSync(path.join(__dirname, 'guion.json')));
let t = 0; const I = {}; for (const e of G.orden) { I[e] = t; t += G.dur[e]; } const DUR = t, S = require('../creadores/sintesis')(DUR), { az, hz, nota, roce } = S;
const VOZ = Object.entries(G.voz).map(([k, [e, x]]) => ({ k, a: I[e] + x, b: I[e] + x + G.largo[k] }));
const lee = f => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(__dirname, 'voces', f + '.wav'), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
for (const v of VOZ) { const x = lee(v.k), nx = v.k[0] === 'n'; nota(v.a, x.length / SR, 0, nx ? .05 : .16, s => (x[Math.round(s * SR)] || 0) * ({ e: 1, n: .95, l: 1.0, t: .7 })[v.k[0]]); }
// La música baja cuando alguien habla
const baja = x => VOZ.reduce((g, v) => Math.min(g, x > v.a - .25 && x < v.b + .1 ? .42 : 1), 1), M = .42, PZ = 2.1;
const pizz = (x, m, g, p = 0) => { const f = hz(m), L = Math.round(SR / f), b = Float32Array.from({ length: L }, () => az() * 2 - 1); let i = 0, u = 0; g *= baja(x) * M * PZ; nota(x, 1.1, p, .5, s => { const v = b[i], n = b[(i + 1) % L]; b[i] = (v + n) * .5 * .994; i = (i + 1) % L; u += (v - u) * .45; return u * g * Math.exp(-s / .5); }); };
const piano = (x, ms, g, d = 2.4) => S.piano(x, ms, g * baja(x) * M, d), camp = (x, m, g, p = 0) => S.latonete(x, m, g * baja(x) * M, p), cuerdas = (a, b, ms, g, at) => { for (let x = a; x < b - .05; x += 1) S.cuerdas(x, Math.min(b, x + 1.15), ms, g * baja(x + .4) * M, at); };
const P = .4651, tono = 60;       // el paso de la abuela marca el pulso
// 1 · cocina: pizzicato curioso que se queda con la duda
[[0, 67], [1, 64], [1.5, 65], [2, 67], [3, 71], [4, 69], [5, 65], [5.5, 67], [6, 69], [7, 68], [8, 67], [9, 63]].forEach(([k, m]) => pizz(.15 + k * P, m, .62, .3)); [[0, 48], [2, 43], [4, 41], [6, 44], [8, 43]].forEach(([k, m]) => pizz(.15 + k * P, m, .75, -.3));
[0, 1, 2, 3].forEach(k => pizz(I.borroso + .1 + k * P, [59, 62, 65, 68][k], .5, k % 2 ? .4 : -.4));
// 2 · le habla: todo se calla y queda un acorde cálido
piano(I.pide + .1, [48, 55, 64], .30, 3); piano(I.pide + 2.0, [53, 60, 69], .26, 3); piano(I.oye + .1, [45, 52, 60, 64], .24, 3.4); piano(I.oye + 2.2, [53, 57, 60, 65], .28, 3.4); [0, 1, 2].forEach(k => camp(I.oye + 3.55 + k * .16, [76, 79, 84][k], .16, k * .3 - .3));
// 3 · se le ilumina la cara
piano(I.claro + .05, [48, 60, 64, 67], .42); [0, 1, 2, 3].forEach(k => pizz(I.claro + .05 + k * P / 2, [72, 76, 79, 84][k], .5, .3)); piano(I.claro + 1.9, [53, 60, 65, 69], .30); piano(I.claro + 3.0, [55, 62, 65, 71], .34); [0, 1, 2, 3, 4].forEach(k => pizz(I.claro + 3.5 + k * .15, [67, 69, 71, 74, 77][k], .5 + k * .05, k * .15 - .3));
// 4 · el tema: a paso de abuela, por la calle y la pastelería
const TEMA = [[0, 76], [1, 79], [1.5, 76], [2, 74], [3, 72], [4, 74], [4.5, 76], [5, 77], [6, 74], [7, 71], [8, 72], [9, 76], [9.5, 79], [10, 84], [11, 83], [11.5, 81], [12, 79], [13, 77], [14, 74], [15, 71]], AC = [[48, 64, 67], [55, 65, 71], [57, 64, 72], [53, 65, 69], [48, 64, 67], [53, 65, 69], [55, 62, 71], [55, 65, 71]];
const tema = (a, hasta, g, gm = g) => { for (const [k, m] of TEMA) { const x = a + k * P; if (x < hasta) { pizz(x, m, .62 * gm, .25); camp(x, m, .07 * gm, .35); } } AC.forEach((c, i) => { const x = a + i * 2 * P; if (x < hasta) pizz(x, c[0] - 12 + (c[0] < 50 ? 12 : 0), .85 * g, -.2); if (x + P < hasta) { pizz(x + P, c[1], .42 * g, -.4); pizz(x + P + .012, c[2], .42 * g, .4); } }); };
tema(I.calle, I.paga, 1.15); tema(I.paga + .04, I.puerta - .3, .62, .34);
// 5 · la puerta y el abrazo
piano(I.puerta + .05, [55, 62, 67], .3); cuerdas(I.puerta + .4, I.abrazo, [55, 62, 71, 74], .055, .5); [0, 1, 2, 3, 4, 5].forEach(k => camp(I.puerta + .45 + k * .09, [67, 71, 74, 79, 83, 86][k], .16, k * .2 - .5));
const ab = I.abrazo; cuerdas(ab, ab + 1.75, [48, 55, 64, 67, 72], .085, .35); cuerdas(ab + 1.75, I.fiesta, [53, 57, 65, 69, 72], .085, .35); piano(ab + .02, [36, 48, 64, 67, 72], .5, 3.4); piano(ab + 1.75, [41, 53, 65, 69, 72], .42, 3.4); [[.5, 76], [.95, 79], [1.4, 84], [2.2, 81], [2.7, 79], [3.1, 77]].forEach(([k, m]) => piano(ab + k, [m], .26, 2));
// 6 · las velas, el soplo y el cierre con el tema entero
const f = I.fiesta; [[0, 72], [.45, 76], [.9, 79], [1.3, 77]].forEach(([k, m]) => camp(f + .1 + k, m, .30, .1)); piano(f + .1, [48, 60, 64], .26, 2); const fin = f + 2.3; tema(fin, DUR - 1.7, 1.15); cuerdas(fin, DUR - 1.4, [48, 55, 64, 67], .05, .5); piano(fin, [36, 48, 60, 64, 67], .5, 3);
piano(f + G.cierre + 1.0, [41, 53, 60, 65, 69], .36, 3); piano(DUR - 1.75, [36, 48, 60, 64, 67, 72], .55, 1.7); [0, 1, 2, 3].forEach(k => camp(DUR - 1.7 + k * .09, [72, 76, 79, 84][k], .22, k * .25 - .4));
// ── ruidos ──
const toc = (x, g, m = 50, p = 0) => { let l = 0; nota(x, .16, p, .25, s => { l += (az() * 2 - 1 - l) * .22; return (l * Math.exp(-s / .012) + .7 * Math.sin(2 * Math.PI * hz(m) * s) * Math.exp(-s / .03)) * g; }); }, pajaro = (x, m, g, p) => [0, .11, .2].forEach((d, i) => { let q = 0; nota(x + d, .08, p, .6, (s, k) => { q += hz(m + 3 * i + 5 * Math.sin(Math.PI * k)) / SR; return Math.sin(2 * Math.PI * q) * Math.sin(Math.PI * k) * g; }); });
[[.4, .7], [4.2, -.6], [I.claro + 2.2, .6], [I.calle + .5, -.6], [I.calle + 1.9, .5], [I.puerta + 2.6, .5]].forEach(([x, p], i) => pajaro(x, 98 + i % 3 * 2, .035, p));
toc(I.pide + .74, .30, 45, -.2); toc(I.pide + .82, .12, 52, -.2); S.sale(I.claro + 2.62, 79, .16, .1);                                   // el teléfono en la mesa; el mensaje sale
for (let k = 0; k * P < G.dur.calle; k++) toc(I.calle + k * P + P / 2, .14, k % 2 ? 48 : 46, k % 2 ? .12 : -.12);                      // pasos
[0, .16].forEach((d, i) => S.latonete(I.paga + .05 + d, 91 - i * 4, .04, .5)); roce(I.paga + .1, I.paga + .6, .10, .3, .5); S.sale(I.cincuenta + .25, 84, .09, 0); roce(I.lleva + .05, I.lleva + .5, .10, .3, .5); toc(I.lleva + 1.05, .10, 43, .3);
toc(I.puerta + .16, .16, 41, -.2); roce(I.puerta + .3, I.puerta + .9, .14, .05, .14); [.8, 1.225, 1.65].forEach(d => toc(I.puerta + d + .42, .13, 44)); roce(I.abrazo + .02, I.abrazo + .5, .13, .08, .16);
roce(f + 1.45, f + 2.2, .34, .20, .42); for (let k = 0; k < 7; k++) for (const p of [-.35, .1]) { let l = 0; nota(f + 2.4 + (k + 1) * Math.PI / 8 + p * .03, .09, p, .5, s => { const r = az() * 2 - 1; l += (r - l) * .35; return (r - l) * Math.exp(-s / .014) * .15 * (1 - k * .1); }); }
S.mezcla(process.argv[2] || 'sonido.wav', [-2, -1]);
