#!/usr/bin/env node
/**
 * Música original de «Di una palabra» (síntesis propia, sin muestras ni licencias). node audio.js salida.wav
 * Re mayor, 120 pulsos, un compás = 2 s. La melodía la toca la bola: una nota de marimba por sílaba, en los tiempos de guion.json. De noche pasa a re menor y vuelve con el logo.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process'), G = require('./guion.json');
const SR = 48000, DUR = G.dur, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
let sem = 1912; const ruido = () => (sem = sem * 16807 % 2147483647) / 1073741823.5 - 1, az = () => (ruido() + 1) / 2, hz = m => 440 * 2 ** ((m - 69) / 12);
const bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus();
/** Suma fn(segundo, avance 0–1) desde t, con paneo p y envío a la sala. */
const nota = (t, dur, p, env, fn) => { const i0 = Math.round(t * SR), n = Math.min(N - i0, Math.round(dur * SR)), l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4); for (let j = Math.max(0, -i0); j < n; j++) { const v = fn(j / SR, j / n), i = i0 + j; SECO[0][i] += v * l; SECO[1][i] += v * r; ENV[0][i] += v * l * env; ENV[1][i] += v * r * env; } };
// ── instrumentos ──
const marimba = (t, m, g, p = 0) => { const f = hz(m), d = .16 + 60 / f; nota(t, 1.6, p, .45, s => (Math.sin(TAU * f * s) * Math.exp(-s / d) + .30 * Math.sin(TAU * f * 3.93 * s) * Math.exp(-s / (d * .22)) + .10 * Math.sin(TAU * f * 9.2 * s) * Math.exp(-s / .012) + ruido() * .22 * Math.exp(-s / .004)) * Math.min(1, s / .0012) * g); };
const latonete = (t, m, g, p = 0) => { const f = hz(m); nota(t, 2.4, p, .9, s => { let v = 0; for (const [k, a, d] of [[1, 1, .9], [2.76, .45, .45], [5.4, .22, .22], [8.93, .10, .10]]) v += Math.sin(TAU * f * k * s) * a * Math.exp(-s / d); return v * Math.min(1, s / .0015) * g; }); };
/** Cuerda pulsada (Karplus-Strong). */
const cuerda = (t, m, g, p = 0, cae = .994, dur = 1.8, env = .35) => { const n = Math.round(SR / hz(m)), b = new Float32Array(n); let u = 0; for (let i = 0; i < n; i++) { u += (ruido() - u) * .45; b[i] = u; } let i = 0, a = 0; nota(t, dur, p, env, (s, k) => { const o = b[i], v = b[(i + 1) % n]; b[i] = (o + v) / 2 * cae; i = (i + 1) % n; a += (o - a) * .6; return a * g * Math.min(1, (1 - k) * 12); }); };
const piano = (t, ms, g, dur = 3) => ms.forEach((m, q) => { const f = hz(m); nota(t + q * .012, dur, ms.length > 1 ? q / (ms.length - 1) - .5 : 0, .55, (s, k) => { let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(TAU * f * h * Math.sqrt(1 + .0004 * h * h) * s) / h ** 1.7 * Math.exp(-s * (.7 + h * .75)); return v * Math.min(1, s / .006) * Math.min(1, (1 - k) * 6) * g; }); });
const cuerdas = (a, b, ms, g, at = .8, rel = 1) => ms.forEach((m, q) => { for (const d of [-.0021, 0, .0024]) { const f = hz(m) * (1 + d), F = []; for (let h = 1; h < 9; h++) F.push([TAU * f * h, 1 / h ** 1.45, az() * TAU]); nota(a, b - a + rel, (ms.length > 1 ? q / (ms.length - 1) * 1.3 - .65 : 0) + d * 90, .7, s => { let v = 0; const w = .012 * Math.sin(s * 31 + m); for (const [x, y, z] of F) v += Math.sin(x * s + z + w * x / 900) * y; return v * g * Math.min(1, s / at) * Math.min(1, Math.max(0, (b - a + rel - s) / rel)) ** 1.4; }); } });
const bajo = (t, m, g, d = .5) => { const f = hz(m); nota(t, d + .1, 0, .04, s => Math.tanh((Math.sin(TAU * f * s) + .35 * Math.sin(TAU * 2 * f * s) * Math.exp(-s * 5)) * 1.3) * Math.min(1, s / .006) * Math.min(1, Math.max(0, d + .1 - s) / .1) * Math.exp(-s * 1.2) * g * .72); };
const bombo = (t, g) => { let fa = 0; nota(t, .4, 0, .06, s => { fa += (48 + 80 * Math.exp(-s * 38)) / SR; return Math.sin(TAU * fa) * Math.exp(-s / .13) * Math.min(1, s / .0015) * g; }); };
const madera = (t, m, g, p = 0) => { const f = hz(m); nota(t, .25, p, .5, s => (Math.sin(TAU * f * s) + .5 * Math.sin(TAU * f * 2.57 * s)) * Math.exp(-s / .03) * g + ruido() * Math.exp(-s / .003) * g * .4); };
const semilla = (t, g, p) => { let l = 0; nota(t, .09, p, .2, s => { const r = ruido(); l += (r - l) * .45; return (r - l) * Math.min(1, s / .012) * Math.exp(-s / .022) * g; }); };
const golpe = (t, g) => { let fa = 0, l = 0; nota(t, 3, 0, .4, s => { fa += (36 + 60 * Math.exp(-s * 9)) / SR; l += (ruido() - l) * (.01 + .12 * Math.exp(-s * 9)); return (Math.sin(TAU * fa) * Math.exp(-s / .7) + l * Math.exp(-s / .35) * 1.4) * Math.min(1, s / .002) * g; }); };
const aire = (a, b, g, sube) => { let l = 0, h = 0; nota(a, b - a, 0, .6, (s, k) => { const e = sube ? k ** 2.4 * Math.min(1, (1 - k) / .02) : Math.sin(Math.PI * k) ** 2; l += (ruido() - l) * (.02 + .25 * e); h += (l - h) * (.004 + .02 * e); return (l - h) * e * g; }); };
/** La bola rodando sobre latón: roce que crece con la velocidad y un tintineo al pasar cada soporte. */
const rueda = (a, b, ms, g = 1) => { let l = 0, h = 0, r = 0; nota(a, b - a, 0, .25, (s, k) => { const v = .35 + .65 * k; l += (ruido() - l) * (.05 + .10 * v); h += (l - h) * .02; r += (ruido() - r) * .002; return (l - h) * (.8 + 9 * r) * v * Math.min(1, s / .05, (b - a - s) / .03) * .34 * g; }); const n = Math.round((b - a) / .125); for (let i = 0; i < n; i++) latonete(a + i * .125, ms[i % ms.length] - 12 * (i >= n / 2 && ms.baja ? 1 : 0), .028 * g * (.6 + .6 * i / n) * (i % 2 ? .6 : 1), Math.sin(i * 1.3) * .7); };

// ── las palabras: lo que canta la bola ──
const CANTO = [[74, 78, 81, 83, 81, 86], [69, 71, 74, 74, 78, 81, 78], [74, 81, 78, 76, 74], [69, 71, 74, 76, 78, 83], [77, 74, 69]];
G.palabras.forEach((p, i) => p.golpes.forEach(([t], j) => { const m = CANTO[i][j], q = j / (p.golpes.length - 1) - .5; marimba(t, m, .29, q); marimba(t, m - 12, .13, q); if (i === 4) { latonete(t, m, .10, q); cuerdas(t, t + .4, [m - 12], .012, .1, .8); } }));
// rebotes sobre el teléfono, y la pantalla que responde
G.palabras.forEach((p, i) => { const q = p.tel; if (!q) return; [[0, 1], [.25, .45], [.375, .25]].forEach(([d, g]) => madera(q.toca + d, i === 3 ? 57 : 62, .55 * g, .15)); const a = i === 3 ? [89, 93] : [86, 90]; latonete(q.toca + .03, a[0], .08, -.2); latonete(q.toca + .13, a[1], .08, .3); madera(q.suelta + .25, 74, .16, -.5); });

// ── la caída: un arpegio de latón por cada riel ──
rueda(3, 5, [86, 81, 78, 74, 83, 78, 74, 71]); rueda(7.5, 8.25, [81, 78, 76, 74], .8); rueda(14.5, 16.5, [83, 79, 76, 74, 81, 78, 74, 69]); rueda(18.5, 19, [78, 76], .8); rueda(23.75, 25.75, [86, 83, 79, 76, 85, 81, 76, 73], 1.1); rueda(28, 28.5, [81, 78], .8); rueda(33.25, 35.5, [82, 77, 74, 70, 81, 77, 74, 69], .9); rueda(37.5, 38, [77, 74], .7); rueda(43.25, 44.85, [81, 77, 74, 69, 79, 76, 72, 67], .9);

// ── el acompañamiento: entra con la primera orden cumplida y crece en cada estación ──
const AC = { D: [38, [62, 66, 69, 74]], Bm: [35, [62, 66, 71, 74]], G: [43, [62, 67, 71, 74]], A: [33, [61, 64, 69, 73]], Em: [40, [59, 64, 67, 71]], Dm: [38, [62, 65, 69, 74]], Bb: [34, [62, 65, 70, 74]], F: [41, [60, 65, 69, 72]], C: [36, [60, 64, 67, 72]] };
const compas = (a, n, k) => { const [b, ac] = AC[n]; piano(a, ac, .050 + .012 * k, 2.4); if (k > .6) piano(a + 1.25, ac.slice(1), .030 * k, 1.4);
  bajo(a, b, .30, .7); bajo(a + .75, b, .17, .3); bajo(a + 1.25, b + 7, .20, .5); for (let i = 0; i < 8; i++) cuerda(a + i * .25, ac[[0, 2, 1, 3, 2, 1, 3, 2][i]] + (i % 4 === 3 ? 12 : 0), .20 * (.7 + .3 * k) * (i % 2 ? .75 : 1), Math.sin(i * 1.9) * .6);
  for (let i = 0; i < 16; i++) semilla(a + i * .125, .10 * k * (i % 4 === 2 ? 1.4 : i % 2 ? .5 : .8), i % 2 ? .35 : -.25); if (k > .4) { bombo(a, .42 * k); bombo(a + 1, .36 * k); } if (k > .8) { madera(a + .5, 81, .11, -.4); madera(a + 1.5, 81, .13, .4); bombo(a + 1.75, .18); } };
piano(.75, [50, 62, 66], .045, 3); cuerdas(.3, 2.8, [62, 69], .008, 1.5); piano(3, [47, 59, 62, 66], .05, 2.4); cuerdas(3, 5.3, [59, 66, 71], .010, .8); piano(5.5, [43, 59, 62, 67], .055, 2.4); piano(7.5, [45, 61, 64, 69], .05, 1.3); cuerdas(5.5, 8.4, [59, 62, 67], .010, .8);
[['D', 8.5, .7], ['Bm', 10.5, .8], ['G', 12.5, 1]].forEach(([n, a, k]) => compas(a, n, k)); for (let i = 0; i < 4; i++) latonete(13 + i * .125, [81, 86, 90, 93][i], .07, i * .25 - .2); aire(13, 15, .30, false);
[['A', 14.5, .5]].forEach(([n, a, k]) => compas(a, n, k)); cuerdas(14.5, 17, [57, 61, 64], .011, .5); piano(17, AC.Em[1], .06, 2); cuerdas(17, 19.2, AC.Em[1], .010, .4); bajo(17, 40, .28, 1.4); bajo(18.5, 45, .24, .6);
[['D', 19.25, .9], ['G', 21.25, 1]].forEach(([n, a, k]) => compas(a, n, k)); cuerdas(19.25, 23.3, [62, 66, 69, 78], .011, .8); for (let i = 0; i < 15; i++) madera(19.3 + i * .125, i % 2 ? 88 : 91, .10 + .004 * i, .3); latonete(21.25, 86, .10); latonete(21.25, 74, .10);
[['Bm', 23.5, 1]].forEach(([n, a, k]) => compas(a, n, k)); cuerdas(23.5, 26, [59, 62, 66, 74], .012, .5); piano(26.25, AC.G[1], .06, 2); bajo(26.25, 43, .28, 1.2); bajo(27.5, 45, .28, 1); cuerdas(26.25, 28.6, AC.G[1], .011, .4);
[['D', 28.75, 1], ['A', 30.75, 1]].forEach(([n, a, k]) => compas(a, n, k)); cuerdas(28.75, 32.8, [62, 66, 69, 81], .012, .7); [[29.9, 86], [30.4, 90], [30.9, 81]].forEach(([t, m], i) => latonete(t, m, .10, [-.6, .6, .3][i])); 
// ── la noche ──
cuerdas(32.8, 35.9, [58, 62, 65, 70], .013, 1, .8); bajo(33, 34, .30, 2.4); piano(33, AC.Bb[1], .055, 3); cuerdas(35.9, 38.2, [50, 57, 62], .012, .4, .3); aire(37, 38.24, .45, true); golpe(38.25, .55);
[['Dm', 38.25], ['Bb', 39.75], ['F', 41.25]].forEach(([n, a]) => { const [b, ac] = AC[n]; cuerdas(a, a + 1.5, [...ac, ac[1] + 12], .013, .25, .7); piano(a, ac, .06, 2); bajo(a, b, .34, 1.3); }); for (let t = 38.25; t < 43; t += .75) { bombo(t, .40); bombo(t + .19, .22); }
[[39.75, 82, -.6], [40.5, 86, .6], [41.25, 89, -.4]].forEach(([t, m, p]) => { latonete(t, m, .14, p); marimba(t, m - 12, .16, p); });
cuerdas(42.7, 45, [60, 64, 67, 72], .012, .6, .3); bajo(43, 36, .28, 1.8); piano(43, AC.C[1], .05, 2);
// ── el aro ── la bola sube por dentro, un instante de silencio, y encaja
{ const { entra: a, sale: b, punto: c, nexa, resto } = G.aro; madera(a, 50, .5); nota(a, b - a, 0, .8, (s, k) => { const f = 146.8 * 2 ** (2 * k * k), w = TAU * 146.8 * s; return (Math.sin(w + 3 * k * Math.sin(w * 2)) * .5 + Math.sin(TAU * f * s) * .25) * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** .6 * .16; }); for (let i = 0; i < 12; i++) latonete(a + i * .125, [62, 66, 69, 74, 78, 81, 86, 90, 93, 98, 102, 105][i], .035 + .004 * i, i / 6 - 1); aire(a, b, .5, true);
  golpe(c, .8); latonete(c, 86, .22); latonete(c, 93, .14, .3); marimba(c, 74, .4); marimba(c, 62, .3); piano(c, [38, 50, 62, 66, 69, 74], .075, 4); cuerdas(c, 48.4, [50, 57, 62, 66, 69, 78], .014, .06, .6); bajo(c, 38, .34, 1.5);
  [62, 66, 69, 74].forEach((m, i) => { madera(nexa + i * .06, m - 12, .40, i * .3 - .45); marimba(nexa + i * .06, m, .22, i * .3 - .45); }); [69, 71, 74, 78, 81].forEach((m, i) => marimba(resto + i * .125, m, .28, i * .3 - .6)); piano(resto, [43, 59, 62, 67, 74], .07, 2.4); bajo(resto, 43, .30, .9); cuerdas(resto, 49.4, [59, 62, 67, 74], .013, .15, .4); bajo(resto + 1, 45, .28, .5); cuerdas(49.5, 49.9, [57, 61, 64, 73], .012, .1, .3);
  [74, 78, 81, 83, 81, 86].forEach((m, i) => { const t = 49.5 + [0, .25, .375, .625, .75, 1][i]; marimba(t, m, .30, i * .2 - .5); if (i === 5) { latonete(t, m, .16); latonete(t, m + 7, .08, .4); } }); piano(50.5, [38, 50, 57, 62, 66, 74], .08, 1.5); bajo(50.5, 38, .32, 1.3); cuerdas(50.5, 51.2, [50, 57, 62, 66, 69, 78], .012, .08, .8); }

// ── mezcla: sala mediana (Schroeder, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .035; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.15), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .60 + f * .40; b[i] = e[s] + f * .80; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = t > 46.52 && t < 46.74 ? .25 : 1, x = (SECO[c][s] + v * .38) * calla * Math.min(1, (DUR - t) / .7); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const b = Buffer.alloc(N * 8); for (let s = 0; s < N; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
