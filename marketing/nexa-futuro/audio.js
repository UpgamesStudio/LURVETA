#!/usr/bin/env node
/**
 * Música original de «El futuro te escucha» (síntesis propia, sin muestras ni licencias). node audio.js salida.wav
 * Re menor → Fa mayor, 96 pulsos, un compás = 2,5 s. 0–7,5 las teclas son el ritmo · 7,5 el golpe · 12,5 el punto encaja y Nexa dice su primera nota
 * 14–42 la app · 25, 30, 35 giros · 36,9 la ayuda (ámbar) · 42 silencio · 45 cierre. La «voz» de Nexa es una vocal sintetizada: no dice palabras.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, DUR = 52.5, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
let sem = 2027; const ruido = () => (sem = sem * 16807 % 2147483647) / 1073741823.5 - 1, az = () => (ruido() + 1) / 2, hz = m => 440 * 2 ** ((m - 69) / 12);
const bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus();
/** Suma fn(segundo, avance 0–1) desde t, con paneo p y envío a la sala. */
const nota = (t, dur, p, env, fn) => { const i0 = Math.round(t * SR), n = Math.min(N - i0, Math.round(dur * SR)), l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4); for (let j = Math.max(0, -i0); j < n; j++) { const v = fn(j / SR, j / n), i = i0 + j; SECO[0][i] += v * l; SECO[1][i] += v * r; ENV[0][i] += v * l * env; ENV[1][i] += v * r * env; } };
// ── instrumentos ──
const colchon = (a, b, ms, g, brillo = 6, at = .8, rel = 1.2) => ms.forEach((m, q) => { const p = ms.length > 1 ? q / (ms.length - 1) * 1.4 - .7 : 0; for (const d of [-.0022, .0019]) { const f = hz(m) * (1 + d), F = []; for (let k = 1; k <= brillo && f * k < 9000; k++) F.push([TAU * f * k, 1 / k ** 1.5, az() * TAU]); nota(a, b - a + rel, p + d * 90, .8, s => { let v = 0; const mov = .75 + .25 * Math.sin(s * .9 + m); for (const [w, x, y] of F) v += Math.sin(w * s + y) * x; return v * mov * g * 1.7 * Math.min(1, s / at) * Math.min(1, Math.max(0, (b - a + rel - s) / rel)) ** 1.5; }); } });
const cristal = (t, m, g, p = 0) => { const f = hz(m); nota(t, 2.6, p, 1, s => (Math.sin(TAU * f * s + 1.6 * Math.exp(-s * 9) * Math.sin(TAU * f * 3.01 * s)) * Math.exp(-s / .55) + .25 * Math.sin(TAU * f * 2 * s) * Math.exp(-s / .25)) * Math.min(1, s / .002) * g * 1.35); };
const pulsa = (t, m, g, p = 0) => { const f = hz(m); nota(t, .5, p, .35, s => { let v = 0; for (let k = 1; k < 7; k++) v += Math.sin(TAU * f * k * s) / k * Math.exp(-s * (5 + k * 5)); return v * Math.min(1, s / .003) * g * 1.7; }); };
const sub = (a, b, m, g, at = .03) => { const f = hz(m); nota(a, b - a, 0, 0, s => Math.tanh((Math.sin(TAU * f * s) + .30 * Math.sin(TAU * 2 * f * s) + .08 * Math.sin(TAU * 3 * f * s)) * 1.2) * .72 * Math.min(1, s / at) * Math.min(1, (b - a - s) / .10) * g); };
const bombo = (t, g) => { let fa = 0; nota(t, .5, 0, .05, s => { fa += (45 + 95 * Math.exp(-s * 34)) / SR; return Math.sin(TAU * fa) * Math.exp(-s / .16) * Math.min(1, s / .0015) * g; }); };
const roce = (t, g, p) => { let l = 0; nota(t, .09, p, .3, s => { const r = ruido(); l += (r - l) * .35; return (r - l) * Math.exp(-s / .018) * g * 1.6; }); };
const palma = (t, g) => { let l = 0, h = 0; nota(t, .4, .05, .9, s => { const r = ruido(); l += (r - l) * .30; h += (l - h) * .06; return (l - h) * (Math.exp(-s / .07) + (s < .022 ? .7 * Math.exp(-(s % .011) / .003) : 0)) * g; }); };
// una tecla de verdad: toque agudo, caja grave y el regreso
const tecla = (t, g, p) => { const f = 1500 + az() * 1400, c = 190 + az() * 120, v = .055 + az() * .03; nota(t, .16, p, .28, s => ((ruido() * .55 + Math.sin(TAU * f * s) * .5) * Math.exp(-s / .0028) + Math.sin(TAU * c * s) * Math.exp(-s / .014) * .8 + (s > v ? ruido() * .30 * Math.exp(-(s - v) / .002) : 0)) * g * 1.9); };
const golpe = (t, g, cola = .9) => { let fa = 0, l = 0; nota(t, 4, 0, .45, s => { fa += (32 + 64 * Math.exp(-s * 8)) / SR; l += (ruido() - l) * (.012 + .14 * Math.exp(-s * 8)); return (Math.sin(TAU * fa) * Math.exp(-s / cola) + l * Math.exp(-s / .4) * 1.7) * Math.min(1, s / .002) * g; }); };
const aire = (a, b, g, sube = false, p = 0) => { let l = 0, h = 0; nota(a, b - a, p, .6, (s, k) => { const e = sube ? k ** 2.6 * Math.min(1, (1 - k) / .015) : Math.sin(Math.PI * k) ** 2; l += (ruido() - l) * (.015 + .26 * e); h += (l - h) * (.004 + .02 * e); return (l - h) * e * g; }); };
/** La voz de Nexa: pulso con tres formantes que van de una vocal a otra y un poco de aliento. */
const VOC = { a: [800, 1250, 2700], e: [480, 2000, 2750], o: [480, 860, 2600], u: [340, 720, 2500], i: [310, 2350, 3100] };
const voz = (t, dur, m0, m1, v0, v1, g) => { const res = [0, 1, 2].map(() => [0, 0]); let fa = 0; nota(t, dur + .12, 0, .75, s => { const k = Math.min(1, s / dur), m = m0 + (m1 - m0) * k * k * (3 - 2 * k) + .10 * Math.sin(TAU * 5.1 * s) * k, f = hz(m); fa = (fa + f / SR) % 1; const x = (fa < .42 ? Math.sin(Math.PI * fa / .42) ** 2 : 0) - .21 + ruido() * .018; let y = 0;
  for (let i = 0; i < 3; i++) { const F = VOC[v0][i] + (VOC[v1][i] - VOC[v0][i]) * k, R = Math.exp(-Math.PI * (70 + i * 50) / SR), z = res[i], o = x * (1 - R) * 2 + 2 * R * Math.cos(TAU * F / SR) * z[0] - R * R * z[1]; z[1] = z[0]; z[0] = o; y += o * [1, .75, .32][i]; } return y * g * .14 * Math.min(1, s / .05) * Math.min(1, Math.max(0, (dur + .12 - s) / .16)); }); };

// ── 0–7,5 · las teclas ──
sub(0, 7.2, 26, .14, 2); colchon(0, 6.9, [50, 57, 62], .016, 5, 2.5, .4);
for (let i = 0; i < 46; i++) { const t = .3 + i * .15625, d = Math.min(1, t / 6.5); if (t > 7.3) break; const ac = i % 4 === 0; if (ac || az() < .35 + d * .6) tecla(t, (ac ? .34 : .20) * (.55 + d * .7), Math.sin(i * 2.3) * .7); if (az() < d * .75) tecla(t + .078, .12 * (.5 + d), Math.cos(i * 1.7) * .9); if (d > .6 && az() < .7) tecla(t + .039, .10, az() * 1.8 - .9); }
[[1.25, 74], [3.75, 77], [5, 76], [6.25, 81]].forEach(([t, m]) => cristal(t, m, .07, .3)); aire(5.2, 7.46, .85, true);
// ── 7,5–14 · el golpe, el aro sube, el punto encaja ──
golpe(7.5, 1.15, 1.2); aire(7.55, 9.6, .55, false); colchon(7.5, 12.4, [46, 53, 58, 62, 65], .020, 7, 1.6, .3); sub(7.7, 12.3, 34, .20, .6);
[[8.75, 77], [9.375, 81], [10, 84], [10.625, 86], [11.25, 89], [11.5625, 93]].forEach(([t, m], i) => cristal(t, m, .075, i % 2 ? .5 : -.5)); aire(11.4, 12.48, .7, true);
golpe(12.5, .75, .6); cristal(12.5, 81, .16); cristal(12.5, 88, .10, .3); colchon(12.5, 14.8, [41, 53, 57, 60, 67], .022, 8, .05, .4); sub(12.5, 14.9, 29, .22);
voz(12.62, .34, 65, 67, 'o', 'o', .55); voz(13.02, .50, 69, 65, 'a', 'a', .6);
// ── 15–42 · la app: un acorde por compás ──
const AC = { f: [29, [53, 57, 60, 67], [77, 81, 84, 79]], dm: [26, [50, 57, 60, 65], [74, 77, 81, 84]], bb: [34, [53, 58, 62, 65], [77, 82, 86, 84]], c: [36, [52, 55, 60, 67], [76, 79, 84, 88]], am: [33, [52, 57, 60, 64], [76, 81, 84, 79]], gm: [31, [55, 58, 62, 65], [74, 79, 82, 86]] };
[['f', 15], ['dm', 17.5], ['bb', 20], ['c', 22.5], ['dm', 25], ['bb', 27.5], ['f', 30], ['c', 32.5]].forEach(([n, a], i) => { const [bajo, ac, ar] = AC[n], b = a + 2.5, fz = i < 2 ? .75 : 1; colchon(a, b, ac, .017, 6, .12, .5);
  for (const [x, y] of [[0, .9], [.9375, 1.5], [1.5625, 2.4]]) sub(a + x, a + y, bajo, .23 * fz); for (let k = 0; k < 16; k++) { const t = a + k * .15625; pulsa(t, ar[[0, 2, 1, 3, 2, 0, 3, 1][k % 8]] - (k % 5 === 4 ? 12 : 0), .05 * fz * (k % 4 ? .7 : 1), Math.sin(k * 1.7) * .75); if (i > 1) roce(t, (k % 4 === 2 ? .13 : .06), k % 2 ? .4 : -.3); }
  if (i > 1) { for (const k of [0, 1.25]) bombo(a + k, .62); bombo(a + 2.03, .30); for (const k of [.625, 1.875]) palma(a + k, .30); } else for (const k of [0, 1.25]) bombo(a + k, .38); });
// la pantalla suena: cada paso cumplido, la hora guardada, el billete y el recibo
const TOMA = { m: 13.9, r: 25, c: 30, y: 35 };
[[TOMA.m + 8.2, 77], [TOMA.m + 8.8, 79], [TOMA.m + 9.4, 81], [TOMA.m + 10.0, 84]].forEach(([t, m], i) => { cristal(t, m, .11, i / 3 - .5); if (i === 3) cristal(t + .08, 89, .13, .3); });
[[27.95, 81], [28.1, 86]].forEach(([t, m]) => cristal(t, m, .12, .3)); [[31.55, 84], [31.7, 89]].forEach(([t, m]) => cristal(t, m, .12, -.3)); cristal(33.4, 86, .11, .2);
[25, 30, 35].forEach((t, i) => { aire(t - .42, t + .5, .75, false, i % 2 ? .4 : -.4); golpe(t, .42, .35); });
// ayuda: todo calla menos un latido; con «Ubicación enviada» vuelve el calor
colchon(35, 36.85, [50, 57, 62], .018, 4, .2, .2); sub(35, 36.8, 26, .18, .2); aire(35.9, 36.85, .5, true); golpe(36.88, .85, .8);
colchon(36.9, 38.3, [46, 53, 58, 62, 69], .024, 9, .04, .4); colchon(38.4, 40.0, [48, 55, 60, 64, 67], .024, 9, .2, .4); colchon(40.0, 41.8, [53, 57, 60, 65, 72], .024, 8, .3, .35); sub(36.9, 38.3, 34, .24); sub(38.4, 39.95, 36, .24); sub(40.0, 41.85, 29, .24, .1);
for (let t = 36.9; t < 41.3; t += .625) { bombo(t, .55); bombo(t + .17, .30); } [[38.05, 81], [38.2, 84], [40.4, 84], [40.55, 89]].forEach(([t, m]) => cristal(t, m, .12, .2));
// ── 42–52,5 · oscuridad, la voz y el nombre ──
colchon(42.45, 44.9, [46, 53, 58, 65], .017, 5, .5, .3); [[42.85, .34, 65, 65, 'e', 'a'], [43.2, .28, 67, 67, 'o', 'i'], [43.55, .38, 69, 70, 'a', 'o'], [43.95, .30, 69, 67, 'u', 'o'], [44.3, .44, 65, 60, 'o', 'o']].forEach(([t, d, a, b, x, y]) => voz(t, d, a, b, x, y, .52)); aire(43.9, 44.98, .75, true);
golpe(45, 1, 1.1); colchon(45, 47.4, [41, 53, 57, 60, 67, 72], .024, 9, .03, .5); sub(45, 47.45, 29, .25); colchon(47.5, 49.9, [46, 53, 58, 62, 69, 74], .022, 9, .1, .5); sub(47.5, 49.95, 34, .23, .08); colchon(50, 51.3, [41, 53, 57, 60, 67, 72, 77], .024, 9, .06, 1.2); sub(50, 52.1, 29, .22, .05);
[[45, 81], [45.05, 88], [45.625, 84], [46.25, 89], [47.5, 86], [48.125, 82], [48.75, 89], [50, 93], [50.05, 81], [50.1, 77]].forEach(([t, m], i) => cristal(t, m, .11, Math.sin(i * 2) * .6)); for (let k = 0; k < 32; k++) pulsa(45 + k * .15625, [77, 84, 81, 79, 84, 77, 88, 81][k % 8] + (k > 15 ? [0, -2, 1, 3, -2, 0, -2, 1][k % 8] : 0), .035, Math.sin(k * 1.7) * .8);
[[46.7, .27, 65, 65, 'e', 'u'], [47.0, .40, 67, 69, 'u', 'o'], [47.45, .25, 70, 70, 'e', 'e'], [47.75, .55, 72, 70, 'u', 'a'], [48.35, .36, 69, 65, 'a', 'a']].forEach(([t, d, a, b, x, y]) => voz(t, d, a, b, x, y, .42));

// ── mezcla: sala amplia (Schroeder, sin graves) y silencio justo antes de los dos golpes ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .03; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.45), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .62 + f * .38; b[i] = e[s] + f * .86; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = t > 7.36 && t < 7.495 ? Math.max(.04, 1 - (t - 7.36) / .05) : t > 41.95 && t < 42.45 ? Math.max(.10, 1 - (t - 41.95) / .2) : 1, x = (SECO[c][s] + v * .34) * calla * Math.min(1, (DUR - t) / 1.1); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const b = Buffer.alloc(N * 8); for (let s = 0; s < N; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
