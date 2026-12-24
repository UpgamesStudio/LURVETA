#!/usr/bin/env node
/**
 * Música original de «Calibre» (síntesis propia, sin muestras ni licencias).
 *   node audio.js sonido.wav          la del film (36 s)
 *   node audio.js bucle.wav bucle     la del encabezado (12 s, repite cada 4 s sin costura)
 * Todo cae en el tictac del escape: cuatro golpes por segundo. Cada pieza dura 10 golpes (3+3+4) y suena a lo que hace; el logo llega en el segundo 29.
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
const tic = (t, g, p, f = 1) => { const a = (3150 + 420 * (Math.round(t * 4) % 2)) * f; let h = 0; nota(t, .09, p, .25, s => { const r = ruido(); h += (r - h) * .35; return (Math.sin(TAU * a * s) * .5 * Math.exp(-s / .006) + Math.sin(TAU * a * .37 * s) * .5 * Math.exp(-s / .011) + (r - h) * .8 * Math.exp(-s / .003)) * g; }); };
const latido = (t, g) => { bombo(t, g); bombo(t + .22, g * .55); };
const roce = (a, b, g, f0, f1) => { let l = 0, h = 0; nota(a, b - a, 0, .4, (s, k) => { const c = f0 + (f1 - f0) * k; l += (ruido() - l) * c; h += (l - h) * c * .35; return (l - h) * Math.sin(Math.PI * k) ** 1.3 * g; }); };

if (BUCLE) { // un acorde quieto, el tictac y el corazón
  for (let t = -4; t < 24; t += .25) tic(t, Math.round(t * 4) % 4 ? .10 : .16, Math.round(t * 4) % 2 ? .4 : -.4);
  for (let t = -4; t < 24; t++) latido(t, .20);
  for (let t = -4; t < 24; t += 4) { cuerdas(t, t + 4, [50, 57, 62, 66, 69], .010, 1, 1); [74, 81, 78, 86, 81, 78, 85, 81].forEach((m, i) => cuerda(t + i * .5, m, .16, i % 2 ? .5 : -.5, .996, 3, .7)); latonete(t, 86, .05); latonete(t + 2, 81, .04, .4); bajo(t, 38, .16, 2); bajo(t + 2, 43, .14, 1.9); }
} else {
  // ── el tictac no para nunca: es el pulso de todo ──
  for (let i = 1; i < 142; i++) { const t = i * .25; if (t > 28.7 && t < 29) continue; tic(t, (t < 5 ? .15 : t < 24 ? .13 : t < 28.7 ? .13 : .08) * (i % 2 ? .7 : 1), i % 2 ? .35 : -.35); }
  for (let i = 0; i < 90; i++) { const k = i / 90, t = 24 + 4.6 * (1 - (1 - k) ** 1.9) ; tic(t, .03 + .10 * k, Math.sin(i) * .8, 1 + k * .5); }
  // ── el corazón, solo ──
  for (let t = 1; t < 5; t++) latido(t, .34 + .05 * t); cuerdas(.4, 5, [35, 47, 54], .013, 2.4, .8); cuerdas(1.9, 5, [59, 62, 66], .008, 1.6, .8); piano(1.9, [47, 59, 66, 74], .06, 3.2); piano(3.4, [73, 78], .035, 2); roce(3.9, 5.2, .5, .02, .14);
  // ── siete piezas: 3 + 3 + 4 golpes; cada una suma una capa ──
  const AC = [[35, [59, 62, 66, 71]], [43, [59, 62, 67, 71]], [38, [57, 62, 66, 69]], [33, [57, 61, 64, 69]], [40, [59, 64, 67, 71]], [43, [59, 62, 67, 74]], [42, [58, 61, 66, 70]]], TEMA = [[78, 74, 73], [79, 78, 74], [81, 78, 74], [76, 73, 81], [79, 76, 83], [83, 81, 79], [85, 82, 78]];
  AC.forEach(([b, ac], k) => { const a = 5 + k * 2.5, n = k === 6 ? 16 : 10, f = a + n * .25, v = .55 + k * .075;
    cuerdas(a, f, ac, .0075 + .0008 * k, .25, .45); if (k > 2) cuerdas(a, f, [ac[1] + 12, ac[2] + 12], .005 + .0008 * k, .5, .4); cuerdas(a, f, [b, b + 12], .010 + .001 * k, .12, .3);
    piano(a, [b + 12, ...ac], .055 * v, 2.2); TEMA[k].forEach((m, i) => { const t = a + [0, .75, 1.5][i]; piano(t, [m], .10 * v, 2.2); latonete(t, m, .035, i * .4 - .4); });
    for (let i = 0; i < n; i++) { const ac3 = [0, 3, 6].includes(i % 10); cuerda(a + i * .25, ac[[0, 1, 2, 3, 2, 1, 2, 3, 1, 2][i % 10]] + (k > 3 && i % 2 ? 12 : 0), (.20 + .02 * k) * (ac3 ? 1.25 : .75), i % 2 ? .45 : -.45); if (k > 0) semilla(a + i * .25 + .125, .05 + .008 * k, .3); if (k > 1 && ac3) bombo(a + i * .25, .24 + .04 * k); }
    [0, .75, 1.5].forEach(d => bajo(a + d, b, .15 + .018 * k, d === 1.5 ? .9 : .6)); if (k) roce(a - .55, a + .45, .34, .03, .16); });
  // ── cada pieza suena a lo que es ──
  [5.6, 6.4, 7.2].forEach((t, i) => { madera(t + .2, 74 + i * 2, .26, -.2); tic(t + .2, .25, .2, .7); });                                  // el carrusel encaja una portada
  roce(7.55, 8.5, .55, .30, .05); for (let i = 0; i < 10; i++) tic(7.6 + i * .045, .10, i / 5 - 1, 1.3);                                   // el diafragma se abre
  for (let i = 0; i < 26; i++) tic(10.02 + .95 * (i / 26) ** 1.6, .11 * (1 - i / 40), Math.sin(i * 2) * .7, .8); for (let i = 0; i < 6; i++) madera(10.45 + i * .11, 69 + i * 2, .22, i * .3 - .75); // los tambores se detienen
  for (let i = 0; i < 5; i++) { const t = 12.62 + i * .5; latonete(t, i % 2 ? 88 : 81, .12, i % 2 ? .6 : -.6); }                            // los globos conversan
  for (let i = 0; i <= 24; i++) { let lo = 0, hi = 1; for (let q = 0; q < 22; q++) { const m = (lo + hi) / 2; m ** 3 * (m * (m * 6 - 15) + 10) < i / 24 ? lo = m : hi = m; } latonete(15.15 + 1.75 * lo, 73 + i * .5, .022 + .0012 * i, i / 12 - 1); } latonete(16.95, 93, .10); // la reserva se llena
  for (let i = 0; i < 40; i++) tic(17.6 + i * .0625, .035, Math.sin(i * .8) * .8, .6);                                                     // el planetario gira
  cuerdas(20.1, 24.1, [78, 85, 90], .0045, 1, .6); for (let i = 0; i < 22; i++) latonete(20.2 + i * .17, [90, 97, 94, 102, 97, 94, 90][i % 7], .018 + .012 * Math.abs(Math.sin(i * .9)), Math.sin(i * 1.7) * .9); // Nexa escucha
  // ── todo a la vez, cada vez más lejos ──
  [[24, 25.5, 35, [59, 62, 66, 71]], [25.5, 27, 43, [59, 62, 67, 74]], [27, 28.7, 45, [61, 64, 69, 76]]].forEach(([a, f, b, ac], k) => { cuerdas(a, f, [...ac, ac[1] + 12, ac[3] + 12], .011 + .002 * k, .15, .15); cuerdas(a, f, [b - 12 < 28 ? b : b - 12, b], .013 + .002 * k, .1, .12); piano(a, [b, ...ac], .07, 2); for (let i = 0; i < (f - a) * 8 - .5; i++) { cuerda(a + i * .125, ac[[0, 2, 1, 3][i % 4]] + (i % 8 > 3 ? 12 : 0), .20 + .03 * k, Math.sin(i * 1.7) * .7); if (i % 2 === 0) bombo(a + i * .125, (i % 4 ? .22 : .42) + .05 * k); semilla(a + i * .125, .07 + .02 * k, i % 2 ? .4 : -.4); } bajo(a, b, .30, .7); bajo(a + .75, b, .26, .6); });
  aire(25, 28.72, .75, true); nota(24.5, 4.22, 0, .7, (s, k) => { let v = 0; for (let o = 0; o < 4; o++) v += Math.sin(TAU * hz(47 + o * 12) * (s + .06 * s * s)) * .25; return v * k ** 2.2 * .16; });
  // ── el logo ──
  golpe(29, 1.0); bombo(29, .7); latonete(29, 86, .20); latonete(29, 93, .13, .4); latonete(29.02, 98, .08, -.4); piano(29, [26, 38, 50, 57, 62, 66, 69, 74], .085, 5); cuerdas(29, 32, [38, 50, 57, 62, 66, 69, 74, 81], .0145, .05, 1.2); bajo(29, 38, .34, 2.4);
  for (let i = 0; i < 7; i++) { const t = 29.38 + i * .09; madera(t, 62 + i * 2, .22, i * .25 - .75); latonete(t, [74, 76, 78, 81, 83, 86, 90][i], .055, i * .25 - .75); }
  cuerdas(31.6, 33.6, [43, 55, 59, 62, 67, 74, 78], .0105, .7, 1); piano(31.5, [43, 55, 62, 67], .055, 3); [[31.5, 78], [32.25, 81], [33, 83]].forEach(([t, m]) => { piano(t, [m], .075, 2.6); latonete(t, m, .03); }); bajo(31.5, 43, .24, 1.8);
  cuerdas(33.6, 35.2, [38, 50, 57, 62, 66, 69, 78], .0105, .6, .8); piano(33.75, [38, 50, 57, 62, 69, 74, 78], .075, 2.3); latonete(33.75, 90, .08); bajo(33.75, 38, .28, 1.6); for (let t = 30; t < 35; t++) latido(t, .26);
}

// ── mezcla: sala mediana (Schroeder, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .035; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.15), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .60 + f * .40; b[i] = e[s] + f * .80; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = !BUCLE && t > 28.72 && t < 28.98 ? .12 : 1, x = (SECO[c][s] + v * .38) * calla * (BUCLE ? 1 : Math.min(1, (DUR - t) / .8)); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
if (BUCLE) for (const k of [0, 1]) M[k] = M[k].slice(8 * SR, 20 * SR); // ya asentado: empieza donde termina
const n = M[0].length, b = Buffer.alloc(n * 8); for (let s = 0; s < n; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${((BUCLE ? -18 : -13.6) - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
