#!/usr/bin/env node
/**
 * Música original de «La casa» (síntesis propia, sin muestras ni licencias): node audio.js sonido.wav
 * Un vals a 72 pulsos por minuto en fa mayor, 50 s: dos compases por sala. Empieza un piano solo al amanecer, cada sala suma un instrumento
 * y el logo llega en el segundo 45. Lo que pasa en las pantallas suena en su cuadro (TOMA repite los tiempos de video.html).
 */
'use strict';
const path = require('path'), fs = require('fs'), CINTAS = JSON.parse(fs.readFileSync(path.join(__dirname, 'capturas/cintas.json'))), B = 60 / 72, C = B * 3;
const { az, latonete, piano, cuerdas, bombo, golpe, aire, roce, sale, arco, tecla, grave, mezcla } = require('../creadores/sintesis')(50);

// ── armonía: [bajo, voces] por compás de 2,5 s, y cuánta orquesta ──
const AC = { F: [41, [57, 60, 65, 69]], CE: [40, [55, 60, 64, 67]], Dm: [38, [57, 62, 65, 69]], Bb: [34, [58, 62, 65, 70]], C: [36, [55, 60, 64, 70]], Gm: [43, [58, 62, 67, 70]], Am: [45, [57, 60, 64, 69]], Db: [37, [56, 61, 65, 68]] };
const CAMINO = ['F', 'CE', 'Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'Dm', 'Bb', 'Db', 'C'], FUERZA = [0, .4, .9, 1.1, 1.6, 1.8, 1.9, 2.1, 2.5, 2.7, 3, 3, 2.8, 3.1, 1.6, 2, 3, 3.6];
CAMINO.forEach((a, k) => { const t = k * C, f = FUERZA[k], [b, v] = AC[a], fin = t + C - (k === 17 ? .25 : 0);
  piano(t, [b, b + 12], .10 + .012 * f, 2.6); piano(t + B, v.slice(0, 3), .042 + .006 * f, 1.3); piano(t + 2 * B, v.slice(1), .036 + .006 * f, 1.2);   // un, dos, tres
  if (f > .3) cuerdas(t, fin, v, .0030 + .0022 * f, k < 3 ? 1.6 : .9, 1.1); if (f > .8) cuerdas(t, fin, [b + 12], .005 + .0018 * f, .7, .9); if (f > 1.5) grave(t, fin, b, .020 + .018 * f);
  if (f > 1) [0, 1, 2, 3, 4, 5].forEach(i => arco(t + i * B / 2, v[[0, 2, 3, 2, 1, 2][i]] + (i % 2 ? 12 : 0), (i ? .13 : .24) * (.5 + .3 * f), i % 2 ? .5 : -.5, i ? .11 : .2));
  if (f > 2.4) cuerdas(t, fin, v.slice(1).map(m => m + 12), .0022 * f - .002, .9, .9);
  if (f > 1.8) { bombo(t, .20 + .08 * f); bombo(t + 2 * B, .06 + .03 * f); } });
// ── la melodía: [pulso, nota, fuerza]; canta el piano y desde Blogs la doblan las cuerdas ──
const TEMA = [[1, 72, .10], [2, 77, .10], [3, 76, .13], [5, 74, .08], [5.5, 72, .08], [6, 74, .12], [8, 69, .09], [9, 70, .11], [10.5, 72, .08], [11, 74, .09], [12, 72, .13], [14, 77, .10], [15, 79, .13], [17, 76, .08], [17.5, 77, .08], [18, 74, .12], [20, 70, .09], [21, 77, .12], [23, 74, .09],
  [24, 81, .14], [26, 79, .10], [27, 79, .13], [28.5, 77, .09], [29, 76, .10], [30, 76, .13], [32, 72, .09], [33, 77, .13], [35, 74, .10], [36, 82, .14], [38, 81, .10], [39, 79, .13], [41, 76, .10], [42, 77, .11], [44, 74, .08], [45, 74, .10], [47, 77, .09], [48, 80, .13], [50, 84, .12], [51, 82, .13], [52, 79, .11], [53, 84, .10]];
TEMA.forEach(([p, m, g], i) => { const t = p * B, s = (TEMA[i + 1] || [54])[0] * B; piano(t, [m], g * 1.7, 3); if (p >= 6 && p < 42) piano(t, [m - 12], g * .7, 2.4); if (p >= 24 && p !== 42) cuerdas(t, s, [m], .010, .22, .5); if (p >= 12) latonete(t, m + 12, g * .10, .3); });

// ── lo que se oye en la casa ──
const agua = (a, b, g) => { for (let t = a; t < b - 1; t += 1.7 + 1.3 * az()) roce(t, Math.min(b, t + 2.6 + az()), g * (.7 + .5 * az()), .012, .05); };
agua(0, 9, .16); agua(41, 50, .26);
for (let i = 1; i < 8; i++) aire(i * 5 - .9, i * 5 + .9, .13, false);   // al cruzar cada arco
const TOMA = { home: [.4, 0, 24], codigo: [5.6, 8, 40], ficha: [10.6, 4, 42], blog: [20.8, 0, 34], chat: [25.9, 4, 38], business: [31.1, 8, 32] }, cuando = (c, q) => TOMA[c][0] + (q - TOMA[c][1]) / TOMA[c][2];
const teclas = (c, d, h, g, p) => { let u = -9; for (const [q] of CINTAS[c]) { const t = cuando(c, q); if (q < d || q >= h || t < TOMA[c][0] || t - u < .035) continue; u = t; tecla(t, g * (.7 + .5 * az()), p + .4 * az()); } };
teclas('codigo', 9, 73, .16, -.4); tecla(cuando('codigo', 84), .3, .1); [0, 1, 2, 3, 4, 5, 6].forEach(i => sale(cuando('codigo', 86) + i * .055, 65 + [0, 4, 7, 12, 16, 19, 24][i], .10, i * .15 - .4));
tecla(cuando('ficha', 44), .24, 0); tecla(cuando('ficha', 87), .26, 0); aire(cuando('ficha', 88), cuando('ficha', 136), .14, true); sale(cuando('ficha', 137), 81, .15, 0); sale(cuando('ficha', 137) + .1, 86, .13, .2);
tecla(cuando('blog', 50), .2, .1); teclas('chat', 37, 68, .10, .1); [[21, 77, -.35], [74, 81, .35], [90, 84, -.35]].forEach(([q, m, p]) => { sale(cuando('chat', q), m, .20, p); sale(cuando('chat', q) + .07, m + 5, .13, p); });
tecla(cuando('business', 15), .24, 0); for (let i = 0; i < 12; i++) sale(cuando('business', 17) + i * .04, 65 + [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24, 29][i], .055, i * .15 - .8);
for (let i = 0; i < 20; i++) latonete(36 + i * B / 4, [84, 89, 86, 93, 89, 86][i % 6], .012 + .010 * Math.abs(Math.sin(i * .9)), Math.sin(i * 1.7) * .8); [0, 1, 2, 3].forEach(i => sale(39.2 + i * .28, 77 + [0, 3, 7, 12][i], .13, i * .2 - .3));

// ── la casa entera, y el logo ──
aire(42.2, 44.74, .6, true); for (let i = 0; i < 12; i++) arco(42.5 + i * B / 4, [67, 72, 76, 79][i % 4] + (i > 5 ? 12 : 0), .12 + .02 * i, i % 2 ? .5 : -.5, .12);
golpe(45, .9); bombo(45, .7); piano(45, [29, 41, 53, 60, 65, 69, 72, 77], .11, 4.6); cuerdas(45, 48.3, [41, 53, 60, 65, 69, 72, 77, 81], .0145, .05, 1.5); grave(45, 48.4, 41, .17); latonete(45, 89, .13); latonete(45.03, 96, .08, .4);
[[1, 81], [2, 84], [3, 89]].forEach(([p, m]) => { piano(45 + p * B, [m - 12, m], .085, 2); latonete(45 + p * B, m, .03); });
mezcla(process.argv[2] || path.join(__dirname, 'sonido.wav'), [44.74, 44.98]);
