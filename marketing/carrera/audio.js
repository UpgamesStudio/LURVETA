#!/usr/bin/env node
/**
 * Sonido de «Última vuelta»: música propia a 120 pulsos (../creadores/sintesis.js), el motor del juego sintetizado con las
 * revoluciones reales de cada toma (tomas/v/<toma>/tele.json) y la radio, los golpes y el público del juego. node audio.js sonido.wav
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execFileSync, spawnSync } = require('child_process');
const SR = 48000, JUEGO = path.join(__dirname, '../../games/monoplaza'), M = JSON.parse(fs.readFileSync(path.join(__dirname, 'montaje.json')));
const TOMAS = new Function(fs.readFileSync(path.join(__dirname, 'tomas.js'), 'utf8').replace(/export const/, 'const') + '\nreturn TOMAS')();
let t = 0; const PLAN = M.orden.map(id => { const d = TOMAS.find(x => x.id === id).dur, r = { id, a: t, d, tele: JSON.parse(fs.readFileSync(path.join(__dirname, process.env.TELE || 'tomas/v', id, 'tele.json'))) }; t += d; return r; }), DUR = Math.round(t);
const { az, hz, nota, piano, cuerdas, bombo, golpe, aire, roce, arco, latonete, grave, mezcla } = require('../creadores/sintesis')(DUR);
const lee = f => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(JUEGO, 'audio', f), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const suena = (x, t, dur, g, p = 0, sala = .2, vel = 1) => nota(t, dur, p, sala, s => { const q = s * vel * SR, i = q | 0; return i + 1 < x.length ? (x[i] + (x[i + 1] - x[i]) * (q - i)) * g * Math.min(1, s / .01, (dur - s) / .03) : 0; });

// ── motores: el sintetizador del juego, bloque a bloque ──
let Motor; vm.runInNewContext(fs.readFileSync(path.join(JUEGO, 'js/motorWorklet.js'), 'utf8'), { AudioWorkletProcessor: class {}, registerProcessor: (_, c) => { Motor = c; }, sampleRate: SR, Math, Float32Array });
const ABORDO = new Set(['a2', 'a3', 'a4', 'c2', 'c4', 'd2', 'd5', 'd8']);
for (const { id, a, d, tele } of PLAN) for (const quien of ['h', 'r']) {
  const m = new Motor(), n = Math.round(d * SR), x = new Float32Array(n + 128), dist = i => tele[Math.max(0, Math.min(tele.length - 1, i))][quien][3];
  if (tele.every(q => q[quien][3] > 160)) continue;
  for (let i = -SR / 4; i < n; i += 128) {          // un cuarto de segundo de arranque para que asiente
    const f = Math.max(0, i) / SR * 30, k = Math.min(tele.length - 1, f | 0), q = tele[k][quien], v = tele[k].v, acerca = (dist(k - 2) - dist(k + 2)) / (4 / 30) / 343, b = [new Float32Array(128)];
    const cerca = ABORDO.has(id) && quien === 'h', libre = /^b|c4|f/.test(id), sg = a + f / 30 + (quien === 'r' ? .55 : 0), cambio = sg % 1.35;   // en los raíles las marchas las pone el sonido
    m.process(null, [b], { rpm: [libre ? Math.min(15000, q[0]) : 10900 + 2500 * (cambio / 1.35) ** .7], carga: [q[1]], corte: [!libre && cambio < .045 ? 1 : 0], brillo: [cerca ? .45 : .85], tono: [(v < 1 ? .30 + .7 * v : 1) * (cerca ? 1 : 1 + Math.max(-.3, Math.min(.4, acerca * 1.1)))] });
    if (i >= 0) { const g = cerca ? .8 : Math.min(1, 1.9 / (1 + q[3] / 6)); for (let j = 0; j < 128; j++) x[i + j] = b[0][j] * g; }
  }
  suena(x, a, d, (quien === 'h' ? .13 : .085) * (id[0] === 'f' ? .3 : id === 'e1' ? .5 : id[0] === 'c' ? .7 : 1), quien === 'h' ? 0 : .45, .18);
}
// aire y ruedas; la lluvia cubre todo su acto
for (const { id, a, d } of PLAN) if (!/^[fe]1?/.test(id) || id === 'e2') { let l = 0, h = 0; nota(a, d, 0, .1, (s, k) => { const r = az() * 2 - 1; l += (r - l) * .16; h += (l - h) * .02; return (l - h) * (ABORDO.has(id) ? .07 : .04) * Math.min(1, s / .05, (d - s) / .05); }); }
for (const p of [-.7, .7]) { let l = 0; nota(14.8, 13.4, p, .1, s => { const r = az() * 2 - 1; l += (r - l) * .5; return (r - l * .6) * .036 * Math.min(1, s / .5, (13.4 - s) / .5) * (1 + .3 * Math.sin(s * 1.3 + p)); }); }
for (const [x, y] of [[8.55, .5], [30.5, -.5], [32.4, .6], [33.5, -.4], [36.5, .5], [44.6, -.3]]) roce(x - .3, x + .45, .5, .06, .35, y);

// ── el golpe ──
const CHOQUE = lee('choque.mp3'); suena(lee('chirrido.mp3'), 9.75, .7, .35, .2); suena(CHOQUE, 10.33, 3, .8, 0, .3); suena(CHOQUE, 10.36, 4, .7, -.2, .5, .5); golpe(10.35, 1.1); golpe(10.4, .7); suena(CHOQUE, 13.1, 2, .35, .4, .4, 1.15);

// ── música: re menor, 120 pulsos. [bajo, voces, fuerza] por compás de dos segundos ──
const B = .5, Dm = [38, [57, 62, 65, 69]], Bb = [34, [58, 62, 65, 70]], F = [41, [57, 60, 65, 69]], C = [36, [55, 60, 64, 67]], Gm = [43, [58, 62, 67, 70]], A = [33, [57, 61, 64, 69]], D = [38, [57, 62, 66, 69]];
const pulso = (a, n, [b, v], f, sub = 4) => { for (let i = 0; i < n * sub; i++) { const q = a + i * B / sub * 1, ac = i % sub === 0; arco(q, v[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + (f > 2 ? 12 : 0), (ac ? .17 : .09) * (.5 + .28 * f), i % 2 ? .5 : -.5, .09); } };
const bajo = (a, n, [b], f) => { for (let i = 0; i < n * 2; i++) { arco(a + i * B / 2, b + (i % 4 === 3 ? 12 : 0), .22 * (.5 + .25 * f), 0, .14); } grave(a, a + n * B - .06, b, .05 + .03 * f); };
const caja = (q, g) => { let h = 0; nota(q, .22, .1, .35, s => { const r = az() * 2 - 1; h += (r - h) * .35; return ((r - h) * .8 + Math.sin(2 * Math.PI * 190 * s) * .5) * Math.exp(-s / .055) * g; }); };
// 1. persecución
[Dm, Dm, Bb, Gm, A].forEach((a, k) => { const q = k * 2; pulso(q, 4, a, 1 + k * .25); bajo(q, 4, a, 1 + k * .25); for (let i = 0; i < 4; i++) bombo(q + i * B, i % 2 ? .28 : .42); cuerdas(q, q + 2, a[1], .003 + .001 * k, .3, .4); });
aire(8.6, 10.33, .35, true);
// 2. tras el golpe, casi nada: una nota y el corazón
cuerdas(10.6, 15, [38, 45], .006, 1.2, 1); [12, 12.3, 13.4, 13.7, 14.8].forEach((q, i) => bombo(q, i % 2 ? .18 : .3)); piano(13, [62], .08, 3); piano(14, [57], .07, 3);
// 3. lluvia: piano solo que va tomando fuerza
[Dm, Bb, F, C, Dm, Bb, Gm].forEach((a, k) => { const q = 15 + k * 2 - (k === 6 ? .2 : 0), fin = Math.min(27.9, q + 2); if (k === 6) return; piano(q, [a[0], a[0] + 12], .10 + .01 * k, 2.6); a[1].slice(0, 4).forEach((m, i) => piano(q + (i + 1) * .33, [m + 12], .05 + .006 * k, 1.6)); cuerdas(q, fin, a[1], .0025 + .0011 * k, 1, 1); if (k > 2) { grave(q, fin, a[0], .03 + .015 * k); pulso(q, 4, a, k * .22, 2); } if (k > 3) for (let i = 0; i < 4; i += k > 4 ? 1 : 2) bombo(q + i * B, .16 + .04 * k); });
cuerdas(27, 28, Gm[1], .009, .3, .3); for (let i = 0; i < 8; i++) caja(27 + i * B / 4, .05 + .022 * i); aire(25.8, 28, .4, true);
// 4. sale el sol y remonta: un golpe de orquesta por adelantamiento
golpe(28, .9); const SUBE = [Dm, Bb, F, C, Dm, Gm];
SUBE.forEach((a, k) => { const q = 28 + k * 2, f = 1.7 + k * .22; pulso(q, 4, a, f); bajo(q, 4, a, f); cuerdas(q, q + 2, a[1].map(m => m + 12), .0055 + .0007 * k, .08, .3); cuerdas(q, q + 2, [a[0] + 12], .008, .1, .3); for (let i = 0; i < 4; i++) { bombo(q + i * B, .55); if (i % 2) caja(q + i * B, .22); } bombo(q + 1.75, .3); if (k) { golpe(q, .3); golpe(q + 1, .2); } });
[[28, 74], [29.5, 72], [30, 77], [31, 76], [31.5, 74], [32, 72], [33.5, 69], [34, 76], [35, 79], [35.5, 76], [36, 81], [37, 79], [37.5, 77], [38, 82], [39, 81], [39.5, 79]].forEach(([q, m], i, l) => { const s = (l[i + 1] || [40])[0]; cuerdas(q, s, [m, m - 12], .0125, .04, .2); latonete(q, m + 12, .02, .3); });
for (let i = 0; i < 8; i++) caja(39 + i * B / 4, .08 + .03 * i); aire(38.6, 39.96, .5, true);
// 5. rueda a rueda: todo se detiene, queda el corazón
golpe(40, .8); [40, 40.28, 41, 41.28, 42, 42.28, 42.8, 43].forEach((q, i) => bombo(q, i % 2 ? .3 : .5)); cuerdas(40, 43.45, [38, 50, 57, 62], .006, .3, .1); cuerdas(41.4, 43.45, [69, 74, 81], .007, 1.8, .05); aire(41.6, 43.46, .6, true); for (let i = 0; i < 14; i++) arco(42.05 + i * .1, 62 + i * 2 % 24, .05 + .013 * i, i % 2 ? .5 : -.5, .08);
// 6. ¡la meta! re mayor
golpe(43.5, 1); [[43.5, D], [45, D], [47, [43, [59, 62, 67, 71]]], [48.5, [33, [57, 61, 64, 69]]], [50, D]].forEach(([q, a], i, l) => { const s = (l[i + 1] || [51.7])[0]; cuerdas(q, s, a[1].concat(a[1].map(m => m + 12)), .0075, .06, i === 4 ? 1 : .3); cuerdas(q, s, [a[0], a[0] + 12], .012, .06, .4); grave(q, s, a[0], .11); piano(q, [a[0], a[0] + 12, ...a[1]], .09, 3); if (i) golpe(q, i === 4 ? .9 : .45); });
[[43.5, 78], [44.25, 81], [45, 86], [46.5, 85], [47, 83], [48, 81], [48.5, 85], [49.5, 88], [50, 86]].forEach(([q, m], i, l) => { cuerdas(q, (l[i + 1] || [51.6])[0], [m, m - 12], .012, .04, .4); latonete(q, m + 12, .035, .3); });
for (let q = 45; q < 50; q += B) { bombo(q, .42); if ((q / B) % 2) caja(q, .15); }
const GENTE = lee('ovacion.mp3'); suena(GENTE, 43.4, 7, .30, -.4, .4); suena(lee('publico.mp3'), 43.8, 8, .22, .4, .4);
for (let i = 0; i < 16; i++) { const q = 45.2 + i * .37 + .2 * az(), p = az() * 1.6 - .8; let l = 0; nota(q, 1.4, p, .7, s => { const r = az() * 2 - 1; l += (r - l) * .12; return (l * 1.6 * Math.exp(-s / .16) + (s > .18 && az() < .004 ? r * .5 : 0) * Math.exp(-s / .5)) * .34; }); }
suena(lee('salida_parrilla.mp3'), 0, 2.4, .10, .2, .2);
const salida = process.argv[2] || path.join(__dirname, 'sonido.wav'), cama = salida + '.cama.wav'; mezcla(cama, [43.40, 43.48]);

// ── la radio encima, agachando todo lo demás ──
const voz = new Float32Array(DUR * SR), pega = (x, t, g, a = 0, d = 9) => { const i0 = Math.round(t * SR), j0 = Math.round(a * SR), n = Math.min(x.length - j0, Math.round(d * SR)); let pico = 0; for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(x[i + j0])); for (let i = 0; i < n && i + i0 < voz.length; i++) voz[i + i0] += x[i + j0] * g / pico * Math.min(1, i / 480, (n - i) / 480); };
const CLIC = lee('radio_ini.mp3'); for (const [k, a, d, t] of M.voces) { pega(CLIC, t - .22, .18, 0, .3); pega(lee(`voz/${k}.mp3`), t, .8, a, d); }
if (voz.some(v => !Number.isFinite(v))) throw new Error('radio: muestras no válidas');
fs.writeFileSync(salida + '.voz.f32', Buffer.from(voz.buffer));
const E = ['-i', cama, '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', salida + '.voz.f32'], G = '[1:a]acompressor=threshold=.12:ratio=3:attack=5:release=120:makeup=1.7,pan=stereo|c0=c0|c1=c0,asplit[v][s];[0:a][s]sidechaincompress=threshold=.03:ratio=5:attack=25:release=260[c];[c][v]amix=inputs=2:normalize=0';
const lufs = +spawnSync('ffmpeg', ['-hide_banner', ...E, '-filter_complex', G + ',ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...E, '-filter_complex', G + `,volume=${(-13.8 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=.82:level=false:attack=4:release=90,aresample=${SR}`, '-c:a', 'pcm_s24le', salida]);
fs.rmSync(cama); fs.rmSync(salida + '.voz.f32'); console.log('Listo:', salida, lufs, 'LUFS antes de ajustar');
