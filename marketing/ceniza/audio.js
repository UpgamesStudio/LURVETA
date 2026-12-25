#!/usr/bin/env node
/**
 * Música original de «Ceniza» (síntesis propia, sin muestras ni licencias): node audio.js sonido.wav
 * 80 pulsos por minuto, 48 s, en re mayor. Piano y cuerdas que crecen plano a plano; las teclas, los mensajes y los avisos suenan
 * en el cuadro exacto en que ocurren en pantalla (capturas/cintas.json). El logo llega en el segundo 44,25.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, DUR = 48, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav'), CINTAS = JSON.parse(fs.readFileSync(path.join(__dirname, 'capturas/cintas.json')));
let sem = 4127; const ruido = () => (sem = sem * 16807 % 2147483647) / 1073741823.5 - 1, az = () => (ruido() + 1) / 2, hz = m => 440 * 2 ** ((m - 69) / 12);
const bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus();
/** Suma fn(segundo, avance 0–1) desde t, con paneo p y envío a la sala. */
const nota = (t, dur, p, env, fn) => { const i0 = Math.round(t * SR), n = Math.min(N - i0, Math.round(dur * SR)), l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4); for (let j = Math.max(0, -i0); j < n; j++) { const v = fn(j / SR, j / n), i = i0 + j; SECO[0][i] += v * l; SECO[1][i] += v * r; ENV[0][i] += v * l * env; ENV[1][i] += v * r * env; } };
const latonete = (t, m, g, p = 0) => { const f = hz(m); nota(t, 2.4, p, .9, s => { let v = 0; for (const [k, a, d] of [[1, 1, .9], [2.76, .45, .45], [5.4, .22, .22], [8.93, .10, .10]]) v += Math.sin(TAU * f * k * s) * a * Math.exp(-s / d); return v * Math.min(1, s / .0015) * g; }); };
const piano = (t, ms, g, dur = 3) => ms.forEach((m, q) => { const f = hz(m); nota(t + q * .012, dur, ms.length > 1 ? q / (ms.length - 1) - .5 : 0, .55, (s, k) => { let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(TAU * f * h * Math.sqrt(1 + .0004 * h * h) * s) / h ** 1.7 * Math.exp(-s * (.7 + h * .75)); return v * Math.min(1, s / .006) * Math.min(1, (1 - k) * 6) * g; }); });
const cuerdas = (a, b, ms, g, at = .8, rel = 1) => ms.forEach((m, q) => { for (const d of [-.0021, 0, .0024]) { const f = hz(m) * (1 + d), F = []; for (let h = 1; h < 9; h++) F.push([TAU * f * h, 1 / h ** 1.45, az() * TAU]); nota(a, b - a + rel, (ms.length > 1 ? q / (ms.length - 1) * 1.3 - .65 : 0) + d * 90, .7, s => { let v = 0; const w = .012 * Math.sin(s * 31 + m); for (const [x, y, z] of F) v += Math.sin(x * s + z + w * x / 900) * y; return v * g * Math.min(1, s / at) * Math.min(1, Math.max(0, (b - a + rel - s) / rel)) ** 1.4; }); } });
const bombo = (t, g) => { let fa = 0; nota(t, .4, 0, .06, s => { fa += (48 + 80 * Math.exp(-s * 38)) / SR; return Math.sin(TAU * fa) * Math.exp(-s / .13) * Math.min(1, s / .0015) * g; }); };
const golpe = (t, g) => { let fa = 0, l = 0; nota(t, 3, 0, .4, s => { fa += (36 + 60 * Math.exp(-s * 9)) / SR; l += (ruido() - l) * (.01 + .12 * Math.exp(-s * 9)); return (Math.sin(TAU * fa) * Math.exp(-s / .7) + l * Math.exp(-s / .35) * 1.4) * Math.min(1, s / .002) * g; }); };
const aire = (a, b, g, sube) => { let l = 0, h = 0; nota(a, b - a, 0, .6, (s, k) => { const e = sube ? k ** 2.4 * Math.min(1, (1 - k) / .02) : Math.sin(Math.PI * k) ** 2; l += (ruido() - l) * (.02 + .25 * e); h += (l - h) * (.004 + .02 * e); return (l - h) * e * g; }); };
const roce = (a, b, g, f0, f1) => { let l = 0, h = 0; nota(a, b - a, 0, .4, (s, k) => { const c = f0 + (f1 - f0) * k; l += (ruido() - l) * c; h += (l - h) * c * .35; return (l - h) * Math.sin(Math.PI * k) ** 1.3 * g; }); };
const sale = (t, m, g, p) => { const f = hz(m); nota(t, .5, p, .5, s => Math.sin(TAU * f * (s + .012 * Math.exp(-s / .02))) * Math.exp(-s / .07) * Math.min(1, s / .002) * g); latonete(t, m + 12, g * .16, p); };   // una pieza sale de la pantalla
/** Arco corto (spiccato): sierra filtrada con ataque de cerda. */
const arco = (t, m, g, p = 0, d = .16) => { for (const x of [-.003, .003]) { const f = hz(m) * (1 + x); let l = 0, q = az(), r = 0; nota(t, d * 2.2, p + x * 60, .75, s => { q = (q + f / SR) % 1; const c = .05 + .22 * Math.exp(-s / (d * .5)); l += (q * 2 - 1 + ruido() * .5 * Math.exp(-s / .012) - l) * c; r += (l - r) * c * 1.6; return r * Math.min(1, s / .008) * Math.exp(-s / d) * g; }); } };
const tecla = (t, g, p) => { const f = 1500 + 900 * az(), gr = 170 + 60 * az(); let l = 0; nota(t, .09, p, .22, s => { const r = ruido(); l += (r - l) * .5; return (l * Math.exp(-s / .0035) + .5 * (r - l) * Math.exp(-Math.abs(s - .045) / .003) * .4 + .35 * Math.sin(TAU * f * s) * Math.exp(-s / .006) + .8 * Math.sin(TAU * gr * s) * Math.exp(-s / .016)) * Math.min(1, s / .0006) * g; }); };
const grave = (a, b, m, g) => { const f = hz(m); nota(a, b - a + .4, 0, .05, s => Math.tanh(1.4 * (Math.sin(TAU * f * s) + .25 * Math.sin(TAU * 2 * f * s))) * Math.min(1, s / .25) * Math.min(1, Math.max(0, b - a + .4 - s) / .4) * g); };
const corte = (t, g) => { roce(t - .38, t + .30, .34 * g, .03, .22); golpe(t, .22 * g); };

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

// ── mezcla: sala mediana (Schroeder, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .035; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.45), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .60 + f * .40; b[i] = e[s] + f * .84; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = t > 43.95 && t < 44.23 ? .10 : 1, x = (SECO[c][s] + v * .46) * calla * Math.min(1, (DUR - t) / .8); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const n = M[0].length, b = Buffer.alloc(n * 8); for (let s = 0; s < n; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
