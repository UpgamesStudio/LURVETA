#!/usr/bin/env node
/**
 * Música original de «Órbita» (síntesis propia, sin muestras ni licencias). node audio.js salida.wav
 * Mi menor → Sol mayor, 3/4, un compás = 1,5 s como en video.html. 9 entra la estación · 15–21 un golpe por mundo · 30,75 caen los Lurs · 37,66 el destello · 38,1 el punto da la vuelta (el sonido gira con él).
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, DUR = 45, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
let sem = 2001; const ruido = () => (sem = sem * 16807 % 2147483647) / 1073741823.5 - 1, hz = m => 440 * 2 ** ((m - 69) / 12);
const bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus();
const nota = (t, dur, p, env, fn) => { const i0 = Math.round(t * SR), n = Math.min(N - i0, Math.round(dur * SR)), pf = typeof p === 'function'; let l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4); for (let j = 0; j < n; j++) { if (pf && j % 64 === 0) { const q = p(j / SR); l = Math.cos((q + 1) * Math.PI / 4); r = Math.sin((q + 1) * Math.PI / 4); } const v = fn(j / SR, j / n) * Math.min(1, (n - j) / 480); SECO[0][i0 + j] += v * l; SECO[1][i0 + j] += v * r; ENV[0][i0 + j] += v * l * env; ENV[1][i0 + j] += v * r * env; } };
// Órgano: registros de tubos con soplo suave; g puede crecer dentro de la nota
const REG = [[.5, .35], [1, 1], [2, .55], [3, .22], [4, .26], [6, .08], [8, .10]];
const organo = (a, b, m, g, p = 0, at = .06, rel = .35, g2 = g) => { const f = hz(m), F = REG.map(([k, v], i) => [k * f * (1 + (i % 2 ? 1 : -1) * .0007), v * (k * f > 6000 ? 0 : 1), i * 1.3]); nota(a, b - a + rel, p, .75, s => { let v = 0; for (const [w, x, q] of F) v += Math.sin(TAU * w * s + q) * x; return v * Math.min(1, s / at) * Math.min(1, Math.max(0, b - a + rel - s) / rel) * mix(g, g2, Math.min(1, s / (b - a))) * (1 + .05 * Math.sin(TAU * 5.1 * s)); }); };
const mix = (a, b, k) => a + (b - a) * k;
const campana = (t, m, g, p = 0) => { const f = hz(m); nota(t, 3.2, p, 1.1, s => (Math.sin(TAU * f * s) * Math.exp(-s / .95) + .4 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s / .4) + .13 * Math.sin(TAU * f * 5.43 * s) * Math.exp(-s / .08)) * Math.min(1, s / .003) * g); };
const sub = (a, b, m, g, at = .05) => { const f = hz(m); nota(a, b - a, 0, 0, s => Math.tanh((Math.sin(TAU * f * s) + .28 * Math.sin(TAU * 2 * f * s)) * 1.2) * Math.min(1, s / at) * Math.min(1, (b - a - s) / .12) * g); };
const bombo = (t, g) => { let fa = 0; nota(t, .5, 0, .06, s => { fa += (43 + 85 * Math.exp(-s * 32)) / SR; return Math.sin(TAU * fa) * Math.exp(-s / .17) * Math.min(1, s / .002) * g; }); };
const tic = (t, g, p) => nota(t, .06, p, .35, s => (Math.sin(TAU * 3100 * s) * .5 + ruido() * .5) * Math.exp(-s / .006) * g);
const impacto = (t, g, cola = .8) => { let fa = 0, l = 0; nota(t, 4, 0, .5, s => { fa += (31 + 58 * Math.exp(-s * 8)) / SR; l += (ruido() - l) * (.015 + .12 * Math.exp(-s * 7)); return (Math.sin(TAU * fa) * Math.exp(-s / cola) + l * Math.exp(-s / .45) * 1.9) * Math.min(1, s / .003) * g; }); };
const aire = (a, b, g, forma, p = 0) => { let l = 0, l2 = 0; nota(a, b - a, p, .7, (s, k) => { const e = forma === 'sube' ? k ** 2.6 * Math.min(1, (1 - k) / .015) : Math.sin(Math.PI * k) ** 2; l += (ruido() - l) * (.015 + .26 * e); l2 += (l - l2) * (.004 + .02 * e); return (l - l2) * e * g; }); };

// 0–9 · amanecer y soledad
sub(0, 5.4, 28, .22, 1.5); [40, 47, 52, 59].forEach((m, i) => organo(0, 4.4, m, .012, i / 2 - .75, 1.8, 1.4, .045)); [[.5, 71], [1.5, 76], [2.5, 78], [3, 83]].forEach(([t, m], i) => campana(t, m, .13, i % 2 ? .4 : -.4));
aire(3.9, 7.4, .5, 'arco'); organo(5.4, 8.6, 52, .012, 0, 1, .5); [[5.5, 83], [6.5, 79], [7.5, 78], [8.25, 71]].forEach(([t, m], i) => campana(t, m, .10, i % 2 ? .6 : -.6)); aire(7.6, 9, .8, 'sube');
// 9–37,3 · el giro: arpegio de órgano en corcheas de 3/4, un acorde por compás [bajo, acorde, fuerza]
const AC = { em: [40, [64, 67, 71, 76]], c: [36, [64, 67, 72, 76]], g: [43, [62, 67, 71, 74]], d: [38, [62, 66, 69, 74]], b: [35, [63, 66, 71, 75]], am: [45, [64, 69, 72, 76]] };
const PLAN = ['em', 'c', 'g', 'd', 'c', 'd', 'em', 'g', 'c', 'd', 'em', 'c', 'g', 'am', 'c', 'd', 'em', 'c', 'b'];
PLAN.forEach((n, i) => { const a = 9 + i * 1.5, b = Math.min(a + 1.5, 37.3), [bajo, ac] = AC[n], fz = a < 12 ? .75 : a < 24 ? 1 : a < 28.5 ? .7 : a < 34.4 ? .95 : 1.2;
  organo(a, b, bajo, .05 * fz, 0, .04, .12); organo(a, b, bajo + 12, .035 * fz, -.3, .05, .12); ac.slice(0, 3).forEach((m, q) => organo(a, b, m - 12, .018 * fz, q * .5 - .5, .12, .15)); sub(a, b, bajo - 12, .24 * fz, .02);
  for (let k = 0; k < 6; k++) { const t = a + k * .25; if (t > 37.2) break; organo(t, t + .2, [...ac, ac[1] + 12, ac[2] + 12][[0, 2, 3, 4, 3, 2][k]] + (a >= 34.4 ? 12 : 0), .032 * fz * (k ? .8 : 1.1), Math.sin(k * 1.9) * .7, .012, .16); if (a >= 12) tic(t, (k % 2 ? .035 : .07) * fz, k % 2 ? .5 : -.5); }
  if (a >= 15 && (a < 24 || a >= 28.5)) { bombo(a, .55 * fz); bombo(a + 1, .28 * fz); } });
[[12, 83], [13, 79], [13.5, 81], [14.5, 78], [21, 88], [22, 86], [22.5, 83], [23.5, 81], [24, 79], [25, 83], [25.5, 81], [26.5, 78], [27, 79], [28, 76]].forEach(([t, m]) => campana(t, m, .12, .15));
impacto(9, .75); aire(9.2, 12.6, .55, 'arco', s => Math.sin(s * 1.6 - 1.2) * .8);
[15, 16.5, 18, 19.5].forEach((t, i) => { impacto(t, .5, .35); aire(t - .32, t + .02, .55, 'sube'); campana(t, [84, 86, 88, 91][i], .14, i % 2 ? .4 : -.4); }); impacto(21, .6); impacto(24, .35, .5); impacto(28.5, .45, .5); aire(20.4, 21, .5, 'sube');
[24.95, 26.05, 27.15].forEach(t => aire(t, t + .5, .16, 'arco', s => 1 - s * 4));
for (let i = 0; i < 90; i += 2) campana(31.75 + i / 90 * 1.35, [76, 79, 83, 86, 88][i % 5] + (i > 45 ? 12 : 0), .026, Math.sin(i * 2.1) * .9);   // los Lurs llegan a tu mundo
// 34,2–37,3 · la sombra avanza; un respiro y el destello
aire(34.4, 37.32, 1.0, 'sube'); [59, 66, 71].forEach((m, q) => organo(34.5, 37.2, m, .008, q * .6 - .6, .8, .06, .045));
impacto(37.66, 1); sub(37.66, 40.9, 31, .28); [43, 50, 55, 59, 62, 67, 74].forEach((m, q) => organo(37.66, 40.2, m, .05, q / 3 - 1, .015, 1.2, .018)); [79, 83, 86, 91, 95].forEach((m, i) => campana(37.68 + i * .06, m, .12, i / 2 - 1));
{ const vuelta = s => { const k = Math.min(1, s / 2.05), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; return Math.cos(e * TAU) * .9; }; aire(38.1, 40.15, .5, 'arco', vuelta); nota(38.1, 2.1, vuelta, .8, (s, k) => Math.sin(TAU * hz(74) * s + .8 * Math.sin(TAU * 3 * s)) * Math.sin(Math.PI * k) * .05); }
campana(40.15, 91, .16, .3); [[36, [52, 60, 64, 67, 74], 40.35, 41]].forEach(([b, ac, x, y]) => { sub(x, y, b - 12, .2); ac.forEach((m, q) => organo(x, y, m, .024, q / 2 - 1, .1, .15, .034)); });
impacto(41, .45, .5); sub(41, 44.4, 31, .22); [43, 50, 59, 62, 67, 71, 79].forEach((m, q) => organo(41, 43, m, .036, q / 3 - 1, .03, 2, .024)); [[41, 86], [41.5, 83], [42, 91], [43, 95]].forEach(([t, m]) => campana(t, m, .13, .2));

// ── mezcla: nave grande (Schroeder larga, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .028; e[s] -= h; }
  for (const n0 of [1687, 1801, 1949, 2083, 2221, 2389, 2539, 2677]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .66 + f * .34; b[i] = e[s] + f * .895; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, hueco = t > 37.32 && t < 37.655 ? Math.max(.05, 1 - (t - 37.32) / .12) : 1, x = (SECO[c][s] + v * .30) * hueco * Math.min(1, (DUR - t) / 1.4); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const b = Buffer.alloc(N * 8); for (let s = 0; s < N; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
