#!/usr/bin/env node
/**
 * Música original de «Mundos» (síntesis propia, sin muestras ni licencias). node audio.js salida.wav
 * 100 BPM, La menor → Do mayor. Cada mundo trae su timbre; 14,4 todo calla ante la puerta; 18 se abre en Do mayor; 28,8 rebobina; 31,8 el logo.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, DUR = 38.4, N = Math.round(DUR * SR), TAU = Math.PI * 2, P = .6, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
let sem = 4242; const ruido = () => (sem = sem * 16807 % 2147483647) / 1073741823.5 - 1, hz = m => 440 * 2 ** ((m - 69) / 12);
const bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus(), COLCHON = bus();
const nota = (t, dur, p, env, fn, b = SECO) => { const i0 = Math.round(t * SR), l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4), n = Math.min(N - i0, Math.round(dur * SR)); for (let j = Math.max(0, -i0); j < n; j++) { const v = fn(j / SR, j / n) * Math.min(1, (n - j) / 240); b[0][i0 + j] += v * l; b[1][i0 + j] += v * r; ENV[0][i0 + j] += v * l * env; ENV[1][i0 + j] += v * r * env; } };
const marimba = (t, m, g, p = 0) => { const f = hz(m); nota(t, 1.1, p, .45, s => (Math.sin(TAU * f * s) * Math.exp(-s / .28) + .32 * Math.sin(TAU * f * 3.93 * s) * Math.exp(-s / .06) + .1 * Math.sin(TAU * f * 9.2 * s) * Math.exp(-s / .02)) * Math.min(1, s / .002) * g); };
const caja = (t, m, g, p = 0) => { const f = hz(m); nota(t, 2.4, p, .9, s => (Math.sin(TAU * f * s) * Math.exp(-s / .75) + .4 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s / .35) + .16 * Math.sin(TAU * f * 5.4 * s) * Math.exp(-s / .07)) * Math.min(1, s / .003) * g); };
const pulsada = (t, m, g, p = 0) => { const f = hz(m); nota(t, .5, p, .4, s => { let v = 0; for (let h = 1; h <= 9 && h * f < 9000; h++) v += Math.sin(TAU * f * h * (1 + (h % 2 ? .0008 : -.0008)) * s) / h * Math.exp(-s * (5 + h * 5)); return v * Math.min(1, s / .003) * g; }); };
const bajo = (t, m, d, g) => { const f = hz(m); nota(t, d, 0, 0, s => { const x = Math.sin(TAU * f * s) + .45 * Math.sin(TAU * 2 * f * s) * Math.exp(-s * 5) + .2 * Math.sin(TAU * 3 * f * s) * Math.exp(-s * 9); return Math.tanh(x * 1.3) * Math.min(1, s / .006) * Math.min(1, (d - s) / .04) * g; }); };
const colchon = (a, b, ms, g, at = .25, rel = .5) => ms.forEach((m, q) => [-.004, .0037].forEach((dt, z) => { const f = hz(m) * (1 + dt); let fa = q * .37 + z * .5; nota(a, b - a + rel, (q / Math.max(1, ms.length - 1) - .5) * 1.1 + (z - .5) * .4, .4, s => { fa += f / SR; let v = 0; for (let h = 1; h <= 7; h++) v += Math.sin(TAU * fa * h) / h * Math.exp(-(h - 1) * .4); return v * Math.min(1, s / at) * Math.min(1, Math.max(0, b - a + rel - s) / rel) * g; }, COLCHON); }));
const bombos = []; const bombo = (t, g) => { bombos.push(t); let fa = 0; nota(t, .42, 0, .03, s => { fa += (46 + 120 * Math.exp(-s * 38)) / SR; return Math.sin(TAU * fa) * Math.exp(-s / .15) * Math.min(1, s / .0015) * g; }); };
const palma = (t, g) => { let l = 0, h = 0; nota(t, .3, .05, .5, s => { const x = ruido(); l += (x - l) * .22; h += (l - h) * .06; const e = s < .028 ? Math.exp(-(s % .0095) / .004) : Math.exp(-(s - .028) / .07); return (l - h) * e * g; }); };
const plato = (t, g, p, d = .025) => { let l = 0; nota(t, d * 6, p, .08, s => { const x = ruido(); l += (x - l) * .6; return (x - l) * Math.exp(-s / d) * g; }); };
const impacto = (t, g) => { let fa = 0, l = 0; bombos.push(t); nota(t, 2.6, 0, .35, s => { fa += (34 + 60 * Math.exp(-s * 11)) / SR; l += (ruido() - l) * .09; return (Math.sin(TAU * fa) * Math.exp(-s / .55) + l * Math.exp(-s / .22) * 1.3) * Math.min(1, s / .003) * g; }); };
// viaje de cámara: aire que se acelera hasta la llegada
const viaje = (a, b, g) => { let l = 0, l2 = 0; nota(a, b - a, 0, .5, (s, k) => { const e = k ** 2.8 * Math.min(1, (1 - k) / .03); l += (ruido() - l) * (.02 + .35 * e); l2 += (l - l2) * (.004 + .03 * e); return (l - l2) * e * g; }); };

// ── 0–3,6 el ojo: latido y tres notas ──
[.15, .39, 1.2, 1.44, 2.4, 2.64].forEach((t, i) => bombo(t, i % 2 ? .22 : .34)); colchon(0, 3.5, [45, 52, 57], .03, 1.2, .2);
[[.6, 76], [.9, 81], [1.2, 88], [1.8, 83], [2.4, 81]].forEach(([t, m], i) => caja(t, m, .15, i % 2 ? .5 : -.4));
// ── batería por tramos y arpegios ──
const kit = (a, b, o) => { for (let i = 0, t = a; t < b - .01; i++, t = a + i * P / 4) { const q = i % 4, pulso = i / 4 | 0; if (q === 0 && o.bombo) bombo(t, o.bombo); if (q === 0 && pulso % 2 && o.palma) palma(t, o.palma); if (q === 2 && o.abierto) plato(t, o.abierto, .25, .05); if (o.shaker) plato(t, o.shaker * [1, .45, .8, .5][q], q % 2 ? .5 : -.5); } };
const arp = (fn, a, b, ac, g, patron, paso = P / 4) => { for (let i = 0, t = a; t < b - .01; i++, t = a + i * paso) { const x = patron[i % patron.length]; if (x == null) continue; fn(t, ac[x % ac.length] + 12 * (x / ac.length | 0), g * (i % 4 ? .7 : 1), Math.sin(i * 1.7) * .6); } };
const linea = (a, b, m, g) => { for (let i = 0, t = a; t < b - .01; i++, t = a + i * P / 4) { const x = [0, null, null, 0, null, null, 12, null, 0, null, null, 7, null, 0, 12, null][i % 16]; if (x != null) bajo(t, m + x, P / 4 * 1.7, g); } };
// 3,6 el juego (La menor, tambores) · 7,2 la historia (Fa, caja de música) · 10,8 la app (Re menor, sintetizador)
kit(3.6, 6.9, { bombo: .5, shaker: .1 }); [3.6, 5.4, 6.3, 6.6].forEach((t, i) => nota(t, .4, [-.4, .4, -.2, .3][i], .4, s => Math.sin(TAU * (92 + i * 14 + 60 * Math.exp(-s * 25)) * s) * Math.exp(-s / .13) * .38));
colchon(3.6, 7.1, [57, 60, 64, 71], .03); arp(marimba, 3.6, 7, [69, 72, 76, 79], .26, [0, 2, 4, 1, 3, 5, 2, 4]); linea(3.6, 7, 33, .26);
kit(7.2, 10.5, { bombo: .3, shaker: .05 }); colchon(7.2, 10.7, [53, 57, 60, 64], .034); arp(caja, 7.2, 10.5, [65, 69, 72, 76], .13, [4, 2, 5, 3, 6, 4], P / 2); [[7.2, 41], [9, 36]].forEach(([t, m]) => bajo(t, m, 1.7, .24));
kit(10.8, 14.1, { bombo: .55, palma: .5, abierto: .14, shaker: .09 }); colchon(10.8, 12.5, [50, 57, 60, 65], .034, .05, .1); colchon(12.6, 14.3, [55, 59, 62, 65], .034, .05, .1); arp(pulsada, 10.8, 12.55, [62, 65, 69, 72], .2, [0, 4, 2, 5, 3, 6, 4, 7]); arp(pulsada, 12.6, 14.2, [62, 65, 67, 71], .2, [0, 4, 2, 5, 3, 6, 4, 7]); linea(10.8, 12.55, 38, .28); linea(12.6, 14.2, 31, .28);
// ── 14,4 oscuridad: una nota grave, tres golpes a la puerta, y se abre ──
colchon(14.4, 17.8, [33, 40, 45], .045, .5, .2); [[14.7, 76], [15.6, 74]].forEach(([t, m]) => caja(t, m, .13, 0)); [15.6, 15.9, 16.2].forEach(t => nota(t, .25, 0, .8, s => (Math.sin(TAU * 118 * s) + .5 * Math.sin(TAU * 261 * s)) * Math.exp(-s / .035) * .5));
colchon(16.35, 17.85, [60, 67, 72, 76], .04, 1.4, .08); for (let i = 0; i < 12; i++) caja(16.4 + i * .12, [72, 76, 79, 84][i % 4] + 12 * (i / 4 | 0), .025 + i * .005, Math.sin(i) * .7);
// ── 18–28,8 Lurveta, Do mayor ──
kit(18, 28.8, { bombo: .62, palma: .58, abierto: .17, shaker: .1 });
[[18, 20.4, 36, [60, 64, 67, 71]], [20.4, 22.8, 33, [57, 60, 64, 67]], [22.8, 24, 31, [59, 62, 67, 69]], [24, 26.4, 29, [57, 60, 65, 67]], [26.4, 28.8, 31, [59, 62, 67, 69]]].forEach(([a, b, m, ac]) => { colchon(a, b, [...ac, ac[1] + 12], .034, .04, .12); linea(a, b, m, .3); arp(marimba, a, b, ac.map(x => x + 12), .2, [0, 2, 4, 1, 3, 5, 2, 4]); arp(pulsada, a, b, ac, .13, [null, null, 5, null, null, 4, null, 6]); });
[[18, 79], [18.45, 76], [18.9, 79], [19.2, 84], [20.4, 83], [20.85, 79], [21.3, 76], [21.6, 79], [22.8, 81], [23.25, 79], [24, 81], [24.45, 79], [24.9, 81], [26.4, 83], [26.85, 81], [27.3, 83], [27.6, 86], [28.2, 88]].forEach(([t, m]) => caja(t, m, .15, .1));
for (let i = 0; i < 18; i++) marimba(25.2 + i * .0475, [60, 62, 64, 67, 69][i % 5] + 12 * (i / 5 | 0) + 12, .1, i / 9 - 1);   // los 90 puntos se encienden
[20.4, 21.6, 22.6].forEach(t => viaje(t - .3, t + .05, .3));
// ── 28,8 hacia atrás por todos los mundos: sube, acelera y silencio en el parpadeo ──
viaje(28.8, 31.4, 1.1); colchon(28.8, 31.35, [57, 60, 64, 69], .04, 1.8, .05); for (let t = 28.8, i = 0; t < 31.3; i++) { marimba(t, [93, 88, 84, 81, 76, 72, 69][i % 7], .09 + (t - 28.8) * .05, Math.sin(i) * .8); t += .15 - (t - 28.8) * .035; }
{ let fa = 0; nota(28.8, 2.55, 0, .3, (s, k) => { fa += hz(45 + 24 * k * k) / SR; return (Math.sin(TAU * fa) + .3 * Math.sin(TAU * 2 * fa)) * k * k * .16; }); }
// ── 31,8 el logo ──
colchon(31.8, 36.2, [48, 55, 60, 64, 67, 74], .034, .03, 2.1); bajo(31.8, 36, 2.3, .34); kit(34.2, 36.6, { bombo: .4, shaker: .06 }); [[31.8, 72], [31.86, 76], [31.92, 79], [31.98, 84], [32.04, 88], [33, 79], [33.3, 84], [33.75, 86], [34.05, 88], [34.8, 91], [35.4, 88], [36, 84], [36.6, 96]].forEach(([t, m], i) => { caja(t, m, .16, i % 2 ? .4 : -.4); if (i < 5) marimba(t, m, .2, 0); });
bajo(34.2, 29, 1.7, .22); bajo(36, 36, 1.8, .26);
[3.6, 7.2, 10.8, 14.4, 18, 24].forEach(T => viaje(T - 1.35, T, .8)); [[3.6, .5], [7.2, .3], [10.8, .45], [14.4, .6], [18, .8], [24, .55], [31.8, .85]].forEach(([t, g]) => impacto(t, g));

// ── mezcla: el colchón respira con el bombo; sala Schroeder ──
const duck = new Float32Array(N).fill(1); for (const t of bombos) { const i0 = Math.round(t * SR); for (let j = 0; j < .28 * SR && i0 + j < N; j++) duck[i0 + j] = Math.min(duck[i0 + j], .42 + .58 * (j / SR / .28) ** 1.4); }
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .03; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = n0 + c * 23, b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .7 + f * .3; b[i] = e[s] + f * .82; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n of [556, 441, 341, 225]) { const b = new Float32Array(n + c * 23); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === b.length) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, corte = t > 31.38 && t < 31.79 ? Math.max(.04, 1 - (t - 31.38) / .07) : t > 17.88 && t < 18 ? Math.max(.1, 1 - (t - 17.88) / .04) : 1, x = (SECO[c][s] + COLCHON[c][s] * duck[s] + v * .32) * corte * Math.min(1, (DUR - t) / 1.2); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const b = Buffer.alloc(N * 8); for (let s = 0; s < N; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
