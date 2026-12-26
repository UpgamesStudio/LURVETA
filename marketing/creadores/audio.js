#!/usr/bin/env node
/**
 * Música original del film para creadores (síntesis propia: sin muestras ni licencias). node audio.js salida.wav
 * 80 BPM. 0–6 una nota de piano por el punto de luz · 6–12 las notas se dispersan → silencio · 12 nace el anillo (Fa mayor)
 * 18–31,5 pulso y arpegio, un acorde por capítulo · 31,5–39 crece con el 90 % · 42 el punto encaja: Fa mayor pleno y cola.
 */
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, DUR = 48, N = DUR * SR, TAU = Math.PI * 2, salida = process.argv[2] || path.join(__dirname, 'sonido.wav');
let sem = 8080; const rnd = () => (sem = sem * 16807 % 2147483647) / 2147483647, ruido = () => rnd() * 2 - 1;
const hz = m => 440 * 2 ** ((m - 69) / 12), bus = () => [new Float32Array(N), new Float32Array(N)], SECO = bus(), ENV = bus(), CUERDA = bus();
const pon = (b, i, v, p, g = 1) => { if (i >= 0 && i < N) { b[0][i] += v * g * Math.cos((p + 1) * Math.PI / 4); b[1][i] += v * g * Math.sin((p + 1) * Math.PI / 4); } };

// Piano de fieltro: parciales algo inarmónicos, los agudos se apagan antes, y el roce del martillo
function piano(t, m, g, p = 0, dur = 5) {
  const f = hz(m), i0 = Math.round(t * SR), n = Math.min(N - i0, dur * SR), P = [];
  for (let k = 1; k <= 9 && f * k < 9000; k++) P.push([f * k * Math.sqrt(1 + .00035 * k * k), Math.exp(-(k - 1) * .85) * (k === 2 ? 1.25 : 1), .55 + k * .55 + f / 900, rnd() * TAU]);
  let lp = 0; for (let j = 0; j < n; j++) { const s = j / SR, a = Math.min(1, s / .007), fin = Math.min(1, (n - j) / 2400); let v = 0; for (const [w, amp, d, fi] of P) v += Math.sin(TAU * w * s + fi) * amp * Math.exp(-s * d);
    lp += (ruido() - lp) * .06; v = (v * a + lp * Math.exp(-s / .018) * .9) * g * .3 * fin; pon(SECO, i0 + j, v, p, .8); pon(ENV, i0 + j, v, p, .55); }
}
// Cuerdas: tres sierras suaves por nota (suma de armónicos), vibrato lento, entrada y salida largas
function cuerdas(t0, t1, notas, g, brillo = 1, at = 1.6, rel = 1.8) {
  notas.forEach((m, q) => { const f = hz(m), i0 = Math.round(t0 * SR), n = Math.min(N - i0, Math.round((t1 - t0 + rel) * SR)), p0 = notas.length > 1 ? q / (notas.length - 1) * 1.4 - .7 : 0;
    [-.0032, 0, .0035].forEach((des, z) => { let fase = rnd(); const H = Math.min(12, Math.floor(5000 / f)); for (let j = 0; j < n; j++) { const s = j / SR, e = Math.min(1, s / at) ** 1.5 * Math.min(1, Math.max(0, (n - j) / SR / rel)) ** 1.5;
      fase += f * (1 + des + .0016 * Math.sin(TAU * 4.6 * s + q + z)) / SR; let v = 0; const b = brillo * (.75 + .25 * e); for (let h = 1; h <= H; h++) v += Math.sin(TAU * fase * h) / h * Math.exp(-(h - 1) * .42 / b); pon(CUERDA, i0 + j, v * e * g, p0 + (z - 1) * .25); } }); });
}
function sub(t0, t1, m, g) { const f = hz(m), i0 = Math.round(t0 * SR), n = Math.min(N - i0, Math.round((t1 - t0) * SR)); for (let j = 0; j < n; j++) { const s = j / SR, e = Math.min(1, s / .08) * Math.min(1, (n - j) / SR / .25); pon(SECO, i0 + j, (Math.sin(TAU * f * s) + .3 * Math.sin(TAU * 2 * f * s) + .1 * Math.sin(TAU * 3 * f * s)) * e * g, 0); } }
function latido(t, g) { let fa = 0; const i0 = Math.round(t * SR); for (let j = 0; j < .4 * SR; j++) { const s = j / SR; fa += (44 + 58 * Math.exp(-s * 30)) / SR; pon(SECO, i0 + j, Math.sin(TAU * fa) * Math.exp(-s / .13) * Math.min(1, s / .002) * g, 0); } }
function roce(t, g, p) { let l = 0; const i0 = Math.round(t * SR); for (let j = 0; j < .09 * SR; j++) { const s = j / SR, r = ruido(); l += (r - l) * .5; pon(SECO, i0 + j, (r - l) * Math.min(1, s / .012) * Math.exp(-s / .022) * g, p); } }
function golpe(t, g) { let fa = 0, l = 0; const i0 = Math.round(t * SR); for (let j = 0; j < 3.5 * SR; j++) { const s = j / SR; fa += (36 + 46 * Math.exp(-s * 9)) / SR; l += (ruido() - l) * .035; const v = (Math.sin(TAU * fa) * Math.exp(-s / .75) + l * Math.exp(-s / .3) * 1.6) * Math.min(1, s / .004) * g; pon(SECO, i0 + j, v, 0); pon(ENV, i0 + j, v, 0, .3); } }
// Aire que sube y se corta en tFin; soplo corto para los viajes del punto
function aire(t0, tFin, g, forma) { let l = 0, l2 = 0; const i0 = Math.round(t0 * SR), n = Math.round((tFin - t0) * SR); for (let j = 0; j < n; j++) { const k = j / n, e = forma === 'sube' ? k ** 2.6 * Math.min(1, (n - j) / 400) : Math.sin(Math.PI * k) ** 2; l += (ruido() - l) * (.03 + .22 * e); l2 += (l - l2) * .012; const v = (l - l2) * e * g; pon(SECO, i0 + j, v, k * 1.2 - .6); pon(ENV, i0 + j, v, .6 - k * 1.2, .7); } }
function cristal(t, m, g, p) { const f = hz(m), i0 = Math.round(t * SR); for (let j = 0; j < 2.8 * SR; j++) { const s = j / SR, v = (Math.sin(TAU * f * s) * Math.exp(-s / .7) + .35 * Math.sin(TAU * f * 2.76 * s) * Math.exp(-s / .18)) * Math.min(1, s / .003) * g; pon(SECO, i0 + j, v, p, .5); pon(ENV, i0 + j, v, p, 1); } }

// ── 0–12: el punto y la dispersión ──
cuerdas(0, 6, [38, 50, 57], .035, .5, 2.5); cuerdas(6, 11.1, [34, 46, 53, 60], .04, .6, 1.2, .5);
[[.15, 81, .5], [1.5, 77, .34], [2.25, 76, .36], [3, 74, .42], [4.5, 69, .4], [4.5, 57, .3], [5.25, 72, .3]].forEach(([t, m, g]) => piano(t, m, g, (m - 74) / 20));
[[6, 70, 0], [6.15, 74, -.7], [6.24, 77, .7], [6.33, 81, .8], [6.42, 65, -.6], [6.51, 84, .1], [7.5, 77, .5], [8.25, 76, -.5], [9, 72, .6], [9.75, 74, -.7], [10.5, 69, 0]].forEach(([t, m, p]) => piano(t, m, .32, p, 4));
aire(9.6, 11.86, .9, 'sube');
// ── 12: nace el anillo ──
golpe(12, .75); [[41, .55], [53, .5], [60, .42], [64, .36], [67, .36], [72, .42], [81, .34]].forEach(([m, g], i) => piano(12 + i * .012, m, g, (i - 3) / 5, 6));
[89, 93, 96].forEach((m, i) => cristal(12.1 + i * .11, m, .05, (i - 1) * .6));
cuerdas(12, 15, [41, 53, 57, 60, 67], .05, .9, .5); cuerdas(15, 18, [40, 52, 55, 60, 67], .05, 1, .7);
[[13.5, 79], [14.25, 77], [15, 76], [16.5, 72], [17.25, 74]].forEach(([t, m]) => piano(t, m, .4, .1)); piano(15, 52, .4, -.3);
sub(12, 15, 29, .13); sub(15, 18, 28, .13); aire(16.6, 18, .5, 'sube');
// ── 18–39: un acorde por capítulo [inicio, fin, bajo, acorde] ──
const AC = [[18, 20.25, 38, [62, 65, 69, 76]], [20.25, 22.5, 36, [60, 65, 69, 74]], [22.5, 25.5, 34, [58, 62, 65, 69]], [25.5, 28.5, 41, [57, 60, 65, 67]], [28.5, 31.5, 36, [60, 62, 67, 71]], [31.5, 34.5, 38, [62, 65, 69, 76]], [34.5, 37.5, 34, [58, 65, 69, 74]], [37.5, 40.5, 43, [58, 62, 65, 70]], [40.5, 41.6, 36, [60, 65, 67, 70]]];
for (const [a, b, bajo, ac] of AC) { const z = a >= 31.5 ? 1.25 : 1; cuerdas(a, b, [bajo + 12, ...ac.slice(0, 3), ...(a >= 31.5 ? [ac[1] + 12] : [])], .034 * z, 1.05 * z, .45, a > 40 ? .25 : 1); sub(a, b, bajo - (bajo > 36 ? 12 : 0), .15);
  piano(a, bajo + 12, .5, -.35, 3.5); piano(a + .01, ac[3], .42, .2, 3.5);
  for (let t = a, k = 0; t < b - .01 && t < 39; t += .1875, k++) { const m = [...ac, ac[1] + 12, ac[2] + 12][[0, 2, 1, 3, 4, 2, 5, 3][k % 8]] + 12; piano(t, m, (k % 4 ? .1 : .17) * (t < 20 ? .5 + (t - 18) / 4 : 1), Math.sin(k * 1.3) * .75, 1.3); } }
for (let t = 18, k = 0; t < 39; t += .375, k++) { const c = t % .75 < .01; if (c) latido(t, (k % 4 ? .3 : .42)); if (t >= 22.5) roce(t + .1875 * 2 % .375, c ? .05 : .1, k % 2 ? .4 : -.4); }
[[23.25, 77], [24, 74], [24.75, 72], [26.25, 76], [27, 79], [27.75, 77], [29.25, 74], [30, 79], [30.75, 83], [32.25, 81], [33, 84], [33.75, 81], [35.25, 86], [36, 84], [36.75, 81], [38.25, 82], [39, 81], [39.75, 79], [40.5, 77]].forEach(([t, m]) => piano(t, m, .36, .15, 3));
// viajes del punto (mismos instantes que tramo() en video.html) y toques
[[16.7, 18.4], [20.05, 20.9], [22.2, 23.15], [25.2, 26.15], [28.2, 29.15], [30.95, 31.6], [39.1, 40.6]].forEach(([a, b]) => aire(a, b, .55));
cristal(19.95, 93, .06, .3); [23.15, 26.15, 29.15].forEach((t, i) => cristal(t, [89, 93, 91][i], .035, .35)); [96, 100, 103].forEach((m, i) => cristal(33.5 + i * .09, m - 7, .035, (i - 1) * .5));
aire(39.6, 41.88, 1, 'sube');
// ── 42: el punto encaja ──
golpe(42, .85); sub(42, 46.5, 29, .15); cuerdas(42, 45.6, [41, 53, 57, 60, 65, 69, 72], .046, 1.15, .35, 2.3);
[[29, .4], [41, .5], [53, .45], [57, .36], [60, .36], [65, .4], [69, .36], [77, .42], [84, .36]].forEach(([m, g], i) => piano(42 + i * .014, m, g, (i - 4) / 6, 6));
[89, 93, 96, 101].forEach((m, i) => cristal(42.08 + i * .1, m, .05, (i - 1.5) * .5));
[[43.5, 81], [44.25, 79], [45, 77]].forEach(([t, m]) => piano(t, m, .4, 0, 3));

// ── mezcla: las cuerdas también van a la sala; reverb Schroeder con pre-retardo ──
function sala(x, y, d) { const pre = Math.round(.022 * SR); for (const n0 of [1687, 1801, 1949, 2083, 2221, 2389, 2539, 2677]) { const n = n0 + d, b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .68 + f * .32; b[i] = (s >= pre ? x[s - pre] : 0) + f * .885; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n of [605 + d, 480 + d, 371 + d, 245 + d]) { const b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } } }
const nivel = t => t < 12 ? .7 : t < 31.5 ? .8 : t < 42 ? .85 + (t - 31.5) / 21 : 1.35;   // crescendo de las cuerdas
const M = [0, 1].map(c => { const e = new Float32Array(N), y = new Float32Array(N); for (let s = 0; s < N; s++) e[s] = ENV[c][s] + CUERDA[c][s] * .45; let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .024; e[s] -= h; } sala(e, y, c * 29);   // la sala no recibe graves (<180 Hz)
  let dc = 0; return y.map((v, s) => { const t = s / SR, hueco = t > 11.8 && t < 12 ? Math.max(.12, 1 - (t - 11.8) / .06) : t > 41.84 && t < 42 ? Math.max(.12, 1 - (t - 41.84) / .05) : 1, fin = t > 45.5 ? Math.max(0, (47.9 - t) / 2.4) ** 1.4 : 1;
    const x = (v * .2 + SECO[c][s] + CUERDA[c][s] * .62 * nivel(t)) * hueco * fin; dc += (x - dc) * .002; return x - dc; }); });
const b = Buffer.alloc(N * 8); for (let s = 0; s < N; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador (sin loudnorm dinámico, que aplanaría el crescendo)
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.8 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
