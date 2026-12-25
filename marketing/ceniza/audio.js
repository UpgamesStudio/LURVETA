#!/usr/bin/env node
/**
 * Música original de «Ceniza» (síntesis propia, sin muestras ni licencias): node audio.js sonido.wav
 * 80 pulsos por minuto, 48 s, en re mayor. Piano y cuerdas que crecen plano a plano; las teclas, los mensajes y los avisos suenan
 * en el cuadro exacto en que ocurren en pantalla (capturas/cintas.json). El logo llega en el segundo 44,25.
 */
'use strict';
const path = require('path'), fs = require('fs');
const salida = process.argv[2] || path.join(__dirname, 'sonido.wav'), CINTAS = JSON.parse(fs.readFileSync(path.join(__dirname, 'capturas/cintas.json'))), { az, latonete, piano, cuerdas, bombo, golpe, aire, sale, arco, tecla, grave, corte, mezcla } = require('../creadores/sintesis')(48);
// ── armonía: un acorde por compás de 3 s ──
const B = .75, AC = { Bm: [35, [59, 62, 66, 73]], G: [31, [59, 62, 66, 69]], D: [38, [57, 62, 66, 69]], A: [33, [57, 61, 64, 71]], Em: [40, [55, 59, 66, 71]] };
const CAMINO = ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A', 'Em', 'G', 'D', 'A', 'Bm', 'G'];   // hasta el segundo 42
const FUERZA = [0, .5, 1, 1.5, 2, 2.6, 3.2, 3, 3, 3.4, 3.4, 3.8, 1.2, 2.4];
CAMINO.forEach((ac, k) => { const t = k * 3, f = FUERZA[k], [b, v] = AC[ac], fin = k === 13 ? 41.25 : t + 3;
  cuerdas(t, fin, v, .0040 + .0020 * f, k ? 1.0 : 1.8, 1.1); cuerdas(t, fin, [b + 12, b + 24], .0045 + .0014 * f, .7, .9); if (f > 2.5) cuerdas(t, fin, v.slice(1).map(m => m + 12), .0026 * f - .003, .8, .9); grave(t, fin, b < 33 ? b + 12 : b, .028 + .020 * f);
  if (f >= 1) for (let i = 0; i < (fin - t) / (B / 4) - .01; i++) { const u = t + i * B / 4, n = [0, 2, 1, 2, 3, 2, 1, 2][i % 8]; arco(u, v[n] - (i % 8 === 0 ? 12 : 0), (i % 8 === 0 ? .30 : i % 4 === 0 ? .22 : .13) * (.55 + .34 * f), i % 2 ? .45 : -.45, i % 8 === 0 ? .22 : .12); if (f > 2.5 && i % 2 === 0) arco(u, v[(n + 1) % 4] + 12, .10 * f, .2, .09); }
  if (f >= 2) for (const [q, g] of f > 3 ? [[0, 1], [1.5, .5], [2, .8], [3.5, .45]] : [[0, 1], [2, .7]]) if (t + q * B < fin) { bombo(t + q * B, (.40 + .09 * f) * g); } });
// el tema, en el piano
const TEMA = [[.75, 66, .11], [1.5, 73, .08], [2.25, 71, .08], [3, 69, .12], [4.5, 74, .09], [5.25, 73, .08], [6, 66, .09], [7.5, 69, .07], [9, 64, .08], [10.5, 73, .07], [12, 78, .10], [13.5, 74, .08], [14.25, 73, .08], [15, 74, .10], [16.5, 81, .13], [18, 78, .12], [19.5, 81, .09], [20.25, 83, .09], [21, 76, .11], [22.5, 73, .09], [24, 79, .11], [25.5, 78, .09], [26.25, 74, .08], [27, 83, .11], [28.5, 81, .09], [30, 78, .10], [31.5, 81, .12], [33, 85, .11], [34.5, 83, .09], [36, 78, .10], [37.5, 85, .07], [39, 83, .09], [40.5, 81, .08]];
TEMA.forEach(([t, m, g]) => { piano(t, [m - 12, m], g * 1.45, 3.4); if (t >= 16.5 && t < 36) { piano(t, [m + 12], g * .3, 2.4); } }); piano(0, [35, 47, 54], .10, 3.4); piano(3, [31, 43, 55], .10, 3.4);
// ── lo que se oye en cada pantalla ──
golpe(0, .30); aire(2.0, 3.0, .28, true);
const NEGRO = [[3, .9], [6, .8], [9.75, .7], [12, 1], [14.25, .7], [16.5, 1.5], [18.75, .8], [21, 1], [24, 1], [27, .9], [31.5, 1.2], [33.75, .7], [36, 1], [38.25, .7]]; NEGRO.forEach(([t, g]) => corte(t, g));
const suena = (c, a, f0, v, d, h, g, p0 = -.3) => { let u = -9; for (const [q] of CINTAS[c]) { if (q < d || q >= h) continue; const t = a + (q - f0) / v; if (t < a || t - u < .028) continue; u = t; tecla(t, g * (.7 + .5 * az()), p0 + .5 * az()); } };
suena('codigo', 6, 4, 32, 10, 125, .15); suena('publicar', 12, 58, 32, 66, 112, .09); suena('chat', 27, 8, 29, 41, 70, .09);
tecla(9.8, .3, .1); [0, 1, 2, 3].forEach(i => sale(9.98 + i * .07, [69, 74, 78, 81][i], .15, i * .2 - .3)); latonete(10.3, 86, .06);
aire(14.25, 14.88, .22, true); sale(14.86, 81, .16, 0); sale(14.96, 86, .16, .2); for (let i = 0; i < 5; i++) sale(15.02 + i * .06, 74 + [0, 2, 4, 7, 9][i], .07, i * .2 - .4); [78, 81, 86, 90].forEach((m, i) => latonete(15.78 + i * .07, m, .08, i * .3 - .4));   // subió; ya está en camino
tecla(17.27, .2, 0); tecla(18.78, .22, 0); aire(18.8, 20.4, .16, true); sale(20.42, 83, .16, 0); sale(20.52, 90, .14, .2);   // se descarga
for (const [q, m] of [[23, 74], [72, 78], [96, 81]]) { const t = 27 + (q - 8) / 29; sale(t, m, .24, q === 72 ? .35 : -.35); sale(t + .07, m + 5, .16, q === 72 ? .35 : -.35); }   // llegan los mensajes
for (let i = 0; i < 12; i++) sale(32.06 + i * .045, 62 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][i], .06, i * .15 - .8);   // crecen las barras
for (let i = 0; i < 24; i++) latonete(36.1 + i * .21, [90, 97, 93, 102, 97, 93][i % 6], .008 + .009 * Math.abs(Math.sin(i * .9)), Math.sin(i * 1.7) * .9); cuerdas(36, 41.25, [78, 85], .0052, 1.4, .8); [0, 1, 2, 3].forEach(i => sale(38.7 + i * .45, 78 + [0, 3, 7, 8][i], .12, i * .2 - .3)); [81, 86, 90].forEach((m, i) => latonete(40.1 + i * .06, m, .09, i * .3 - .3));
// ── todo junto, y el logo ──
corte(41.25, 1.6); cuerdas(41.25, 43.95, [45, 57, 61, 64, 69, 73, 76, 81], .013, 1.6, .15); grave(41.25, 43.95, 33, .20); piano(41.25, [33, 45, 57, 64, 69, 76], .09, 3); for (let i = 0; i < 14; i++) arco(41.25 + i * B / 4, [69, 73, 76, 81][i % 4] + (i > 7 ? 12 : 0), .12 + .02 * i, i % 2 ? .5 : -.5, .12); for (let i = 0; i < 6; i++) bombo(41.25 + i * B / 1.7, .22 + .06 * i); aire(41.8, 43.96, .75, true);
golpe(44.25, 1); bombo(44.25, .8); piano(44.25, [26, 38, 50, 57, 62, 66, 69, 74], .11, 3.7); cuerdas(44.25, 46.8, [38, 50, 57, 62, 66, 69, 74, 78], .0155, .04, 1.1); grave(44.25, 47, 38, .20); latonete(44.25, 86, .14); latonete(44.28, 93, .09, .4); [[45, 78], [45.75, 81], [46.5, 86]].forEach(([t, m]) => { piano(t, [m - 12, m], .09, 1.6); latonete(t, m, .03); });
mezcla(salida, [43.95, 44.23]);
