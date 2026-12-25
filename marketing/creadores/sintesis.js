'use strict';
/**
 * Instrumentos y mezcla de la música de los videos (síntesis propia, sin muestras ni licencias).
 * const { piano, cuerdas, …, mezcla } = require('../creadores/sintesis')(segundos); …; mezcla('sonido.wav', [inicio, fin] del silencio antes del logo)
 */
const fs = require('fs'), { execFileSync, spawnSync } = require('child_process'), SR = 48000, TAU = Math.PI * 2;
module.exports = DUR => {
const N = DUR * SR;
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
const mezcla = (salida, silencio) => {
// ── mezcla: sala mediana (Schroeder, sin graves) ──
const M = [0, 1].map(c => { const e = ENV[c], y = new Float32Array(N); let h = 0; for (let s = 0; s < N; s++) { h += (e[s] - h) * .035; e[s] -= h; }
  for (const n0 of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) { const n = Math.round((n0 + c * 23) * 1.45), b = new Float32Array(n); let i = 0, f = 0; for (let s = 0; s < N; s++) { const o = b[i]; f = o * .60 + f * .40; b[i] = e[s] + f * .84; y[s] += o * .1; if (++i === n) i = 0; } }
  for (const n0 of [605, 480, 371, 245]) { const n = n0 + c * 29, b = new Float32Array(n); let i = 0; for (let s = 0; s < N; s++) { const o = b[i], v = o - .5 * y[s]; b[i] = y[s] + .5 * v; y[s] = v; if (++i === n) i = 0; } }
  let dc = 0; return y.map((v, s) => { const t = s / SR, calla = t > silencio[0] && t < silencio[1] ? .10 : 1, x = (SECO[c][s] + v * .46) * calla * Math.min(1, (DUR - t) / .8); dc += (x - dc) * .002; return x - dc; }); });
if (M.some(c => c.some(v => !Number.isFinite(v)))) throw new Error('audio: muestras no válidas');
const n = M[0].length, b = Buffer.alloc(n * 8); for (let s = 0; s < n; s++) { b.writeFloatLE(M[0][s], s * 8); b.writeFloatLE(M[1][s], s * 8 + 4); }
const crudo = salida + '.f32', E = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', crudo]; fs.writeFileSync(crudo, b);
// Ganancia fija hasta −14 LUFS y limitador, como en ../creadores/audio.js
const med = spawnSync('ffmpeg', ['-hide_banner', ...E, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lufs = +med.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-af', `volume=${(-13.6 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]); fs.unlinkSync(crudo);
console.log('Sonido listo:', salida, `(medido ${lufs} LUFS)`);
};
return { az, hz, nota, latonete, piano, cuerdas, bombo, golpe, aire, roce, sale, arco, tecla, grave, corte, mezcla };
};
