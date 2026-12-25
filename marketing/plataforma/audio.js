#!/usr/bin/env node
/**
 * Música original del film de la plataforma (síntesis propia, sin muestras ni licencias).
 *   node audio.js sonido.wav          la del film (36 s)
 *   node audio.js bucle.wav bucle     la del encabezado (12 s, un acorde cada 4 s, sin costura)
 * 80 pulsos por minuto: un compás de 3 s por servicio. Cada giro del teléfono y cada pieza que sale de la pantalla tienen su sonido; el logo llega en el segundo 30.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const BUCLE = process.argv[3] === 'bucle', SR = 48000, DUR = BUCLE ? 24 : 36, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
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
const roce = (a, b, g, f0, f1) => { let l = 0, h = 0; nota(a, b - a, 0, .4, (s, k) => { const c = f0 + (f1 - f0) * k; l += (ruido() - l) * c; h += (l - h) * c * .35; return (l - h) * Math.sin(Math.PI * k) ** 1.3 * g; }); };

const palma = (t, g) => { let l = 0, h = 0; nota(t, .3, .05, .5, s => { const x = ruido(); l += (x - l) * .55; h += (l - h) * .16; const e = s < .024 ? Math.exp(-(s % .012) / .004) : Math.exp(-(s - .024) / .055); return (l - h) * e * g; }); };
const plato = (t, g, p = .3, d = .02) => { let l = 0; nota(t, d * 6, p, .1, s => { const x = ruido(); l += (x - l) * .7; return (x - l) * Math.exp(-s / d) * g; }); };
const sale = (t, m, g, p) => { const f = hz(m); nota(t, .5, p, .5, s => Math.sin(TAU * f * (s + .012 * Math.exp(-s / .02))) * Math.exp(-s / .07) * Math.min(1, s / .002) * g); latonete(t, m + 12, g * .16, p); };   // una pieza sale de la pantalla
const B = .75, AC = { Bm: [35, [59, 62, 66, 69]], G: [31, [59, 62, 66, 67]], D: [38, [57, 62, 64, 66]], A: [33, [57, 59, 64, 69]], Em: [40, [59, 62, 66, 67]], Fs: [42, [57, 61, 64, 69]] };
/** Un compás de 4 pulsos: n = 0 (solo aire) … 4 (todo). */
const compas = (t, ac, n, mel = [], largo = 4) => { const [b, v] = AC[ac], f = t + B * largo;
  cuerdas(t, f, v, .0070 + .0010 * n, .10, .5); cuerdas(t, f, [b + 12, b + 24], .009, .08, .3);
  for (let i = 0; i < largo * 4; i++) { const u = t + i * B / 4, ac3 = [0, 3, 6, 10, 12].includes(i % 16); if (n > 0) cuerda(u, v[[0, 2, 1, 3, 2, 0, 3, 1][i % 8]] + (i % 4 === 2 ? 12 : 0), (ac3 ? .24 : .13) + .015 * n, i % 2 ? .5 : -.5, .991, 1.2, .3);
    if (n > 1) plato(u, (i % 4 === 2 ? .085 : .04) * (1 + .12 * n), i % 2 ? .35 : -.25, i % 8 === 6 ? .05 : .016); if (n > 0 && [0, 7, 10].includes(i % 16)) { bombo(u, .50 + .05 * n); } if (n > 0 && [0, 3, 7, 10, 14].includes(i % 16)) bajo(u, b < 33 ? b + 12 : b, .20 + .02 * n, i % 16 === 0 ? .5 : .26); if (n > 1 && i % 16 === 8) palma(u, .34 + .03 * n); if (n > 3 && i % 16 === 15) palma(u, .14); }
  mel.forEach(([q, m]) => { piano(t + q * B, [m, m + 12], .075, 2); marimba(t + q * B, m, .10, .15); }); };

if (BUCLE) { const v = [50, 57, 62, 66, 69, 73]; for (let t = -4; t < 24; t += 4) { cuerdas(t, t + 4, v, .012, 1, 1); for (let i = 0; i < 16; i++) cuerda(t + i * .25, [62, 69, 66, 74, 69, 73, 78, 69][i % 8], i % 4 ? .12 : .20, i % 2 ? .5 : -.5, .993, 1.5, .5); for (let i = 0; i < 4; i++) { bombo(t + i, .34); plato(t + i + .5, .06); } [[0, 78], [1.5, 81], [2.5, 76]].forEach(([q, m]) => piano(t + q, [m], .05, 2.4)); bajo(t, 38, .24, 1.4); bajo(t + 2, 38, .18, 1.2); }
} else {
  // el teléfono sube y se enciende
  aire(0, .75, .25, false); golpe(.1, .32); compas(0, 'Bm', 0); sale(.55, 71, .22, 0); piano(.95, [47, 59, 66, 74], .10, 3); piano(1.7, [73, 78], .05, 2); [0, 1, 2, 3, 4].forEach(j => sale(1.42 + j * .085, [66, 69, 71, 74, 78][j], .20, j * .25 - .5)); for (let i = 0; i < 6; i++) plato(2.25 + i * .125, .03 + .02 * i); aire(2.1, 3, .30, true);
  // siete servicios: cada uno suma una capa
  const SERV = [['G', 2, [[0, 78], [1.5, 74], [2.5, 73]], 5], ['D', 2, [[0, 78], [1.5, 81], [3, 76]], 3], ['A', 3, [[0, 76], [1.5, 73], [2.5, 71]], 3], ['Bm', 3, [[0, 74], [1, 78], [2.5, 81]], 5], ['Em', 3, [[0, 79], [1.5, 78], [2.5, 74]], 5], ['G', 4, [[0, 83], [1.5, 81], [2.5, 78]], 4]];
  SERV.forEach(([ac, n, mel, pz], k) => { const t = 3 + k * 3; compas(t, ac, n, mel); roce(t - .42, t + .42, .55, .04, .30); golpe(t, .16); const v = AC[ac][1]; for (let j = 0; j < pz; j++) sale(t + .30 + j * (k === 3 ? .30 : .085), v[j % 4] + (j > 3 ? 24 : 12), .20, j * .3 - .6); });
  // Nexa: el ritmo se abre, la voz sube
  roce(20.58, 21.42, .55, .04, .30); golpe(21, .30); compas(21, 'Bm', 2, [[0, 85], [2, 83], [3, 78]]); compas(24, 'A', 4, [[0, 81], [1, 83], [2, 85], [3, 88]]); cuerdas(21, 27, [78, 85, 90], .0048, 1.2, .5); for (let i = 0; i < 26; i++) latonete(21.4 + i * .2, [90, 97, 93, 102, 97, 93][i % 6], .012 + .010 * Math.abs(Math.sin(i * .9)), Math.sin(i * 1.7) * .9);
  // se abre el muro
  compas(27, 'G', 4, [[0, 86], [1, 85], [2, 83]], 3.6); for (let i = 0; i < 14; i++) sale(27.3 + i * .17, [67, 71, 74, 78, 81, 83, 86][i % 7] + (i > 6 ? 12 : 0), .11, Math.sin(i * 2.1) * .9); for (let i = 0; i < 16; i++) palma(28.2 + 1.5 * (i / 16) ** .8, .05 + .012 * i); aire(27.2, 29.72, .85, true); nota(27, 2.72, 0, .6, (s, k) => { let v = 0; for (let o = 0; o < 4; o++) v += Math.sin(TAU * hz(43 + o * 12) * (s + .07 * s * s)) * .25; return v * k ** 2 * .16; });
  // el logo
  golpe(30, 1); bombo(30, .8); palma(30, .3); latonete(30, 86, .16); latonete(30.02, 93, .10, .4); piano(30, [26, 38, 50, 57, 62, 66, 69, 74], .085, 5); cuerdas(30, 33, [38, 50, 57, 62, 66, 69, 73, 78], .0145, .05, .8); bajo(30, 38, .36, 2.4);
  [[31, 78], [31.75, 81], [32.25, 85]].forEach(([t, m]) => { piano(t, [m], .08, 2.6); latonete(t, m, .025); }); piano(33, [43, 55, 59, 62, 66, 74], .065, 3); cuerdas(32.7, 34.6, [43, 55, 59, 62, 66, 74], .011, .5, .6); bajo(33, 43, .24, 1.3); piano(34.5, [38, 50, 57, 62, 66, 69, 78], .075, 1.5); bajo(34.5, 38, .26, 1); cuerdas(34.4, 35.5, [38, 50, 57, 62, 66, 69], .010, .3, .5);
  for (let i = 0; i < 18; i++) cuerda(30.75 + i * .1875, [62, 69, 66, 74, 69, 73, 78, 69][i % 8], .11, i % 2 ? .5 : -.5, .993, 1.4, .5);
}

// ── mezcla: sala mediana (Schroeder, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .035; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.15), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .60 + f * .40; b[i] = e[s] + f * .80; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = !BUCLE && t > 29.74 && t < 29.98 ? .12 : 1, x = (SECO[c][s] + v * .38) * calla * (BUCLE ? 1 : Math.min(1, (DUR - t) / .8)); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
if (BUCLE) for (const k of [0, 1]) M[k] = M[k].slice(8 * SR, 20 * SR); // ya asentado: empieza donde termina
const n = M[0].length, b = Buffer.alloc(n * 8); for (let s = 0; s < n; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${((BUCLE ? -18 : -13.6) - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
