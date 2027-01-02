// La arena. Un solo puñado de granos para toda la página: nace de la pared de la casa, con sus mismos colores, y mientras bajas se ordena en lo que
// cuenta cada parte: las ondas alrededor de los videos, lo que vas a crear, las cien marcas de ganar, los seis arcos y la casa del final.
// WebGL sin librerías. Si el navegador no lo tiene, se dibuja quieta en 2D.
window.Campo = lienzo => {
  'use strict';
  const LEJOS = 1100, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = x => x * x * (3 - 2 * x), azar = n => { let h = Math.imul((n * 1009 + 17) | 0, 0x9E3779B1); h = Math.imul(h ^ h >>> 15, 0x85EBCA6B); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
  let W = 0, H = 0, paso = 6, cols = 0, filas = 0, N = 0, pc = false, rnd = null, turno = null;   // turno: en qué orden se dibujan, barajado, para poder usar menos granos sin que falte un pedazo

  // ── La pared de la casa: un grano por cada pedacito de pantalla. En reposo solo se ve el polvo que flota donde da la luz ──
  function formaPared() { const a = new Float32Array(N * 5); for (let f = 0, n = 0; f < filas; f++) for (let c = 0; c < cols; c++, n++) a.set([(c + .5 + (azar(n) - .5) * .8) * paso - W / 2, (f + .5 + (azar(n + .5) - .5) * .8) * paso, 0, .8, 0], n * 5); return a; }

  // ── Cualquier otra forma: se escribe de corrido en un solo arreglo, se completa con arena suelta y se ordena igual que la pared, para que los granos viajen en orden ──
  let T = new Float32Array(0), q = 0;   // T: x, y, fondo, luz y acento de cada grano; q: cuántos van
  const empieza = () => { if (T.length < N * 12) T = new Float32Array(N * 12); q = 0; }, tope = () => T.length / 5;
  const pon = (x, y, z, l, c) => { if (q >= tope()) return; const o = q++ * 5; T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = l; T[o + 4] = c; };
  const espesa = g => { const m = q, n = Math.min(6, Math.floor(N * .62 / m)); for (let c = 1; c < n; c++) for (let i = 0; i < m; i++) { const j = i + c * 7919, o = i * 5; pon(T[o] + movido(j, g), T[o + 1] + movido(j + .4, g), T[o + 2] + movido(j + .7, g), T[o + 3] * .8, T[o + 4]); } };   // cada punto del dibujo es un puñadito de arena
  function forma(op = {}) {
    if (q > N) { const m = q; let k = 0; for (let i = 0; i < m; i++) if (Math.floor(i * N / m) !== Math.floor((i - 1) * N / m)) { T.copyWithin(k * 5, i * 5, i * 5 + 5); k++; } q = Math.min(k, N); }
    const falta = N - q; if (falta > 0) { const w = W * (op.ancho || 1.2), h = H * (op.alto || 1.15), g = Math.sqrt(w * h / falta), nc = Math.max(1, Math.round(w / g)), nf = Math.ceil(falta / nc), fo = op.fondo ?? -60, te = op.tenue ?? .16; for (let i = 0; i < falta; i++) pon((i % nc + azar(i)) * w / nc - w / 2, (Math.floor(i / nc) + azar(i + .3)) * h / nf - h / 2, fo - azar(i + .7) * 160, te * (.45 + 1.1 * azar(i + .9)), 0); }
    const a = new Float32Array(N * 5), K = new Float64Array(N), B = 32768; for (let i = 0; i < N; i++) K[i] = Math.round((T[i * 5 + 1] + 20000) * 64) * B + i; K.sort();
    for (let f = 0; f < filas; f++) { const r = K.subarray(f * cols, (f + 1) * cols); for (let c = 0; c < cols; c++) { const i = r[c] % B; r[c] = Math.round((T[i * 5] + 20000) * 64) * B + i; } r.sort(); for (let c = 0; c < cols; c++) { const o = (r[c] % B) * 5, d = (f * cols + c) * 5; a[d] = T[o]; a[d + 1] = T[o + 1]; a[d + 2] = T[o + 2]; a[d + 3] = T[o + 3]; a[d + 4] = T[o + 4]; } } return a;
  }
  const marcoDe = (w, h, r, n, pon) => { const ra = Math.min(r, w / 2, h / 2), rect = [w - 2 * ra, h - 2 * ra], P = 2 * (rect[0] + rect[1]) + 2 * Math.PI * ra; for (let i = 0; i < n; i++) { let s = i / n * P, x, y; const tr = [rect[0], Math.PI * ra / 2, rect[1], Math.PI * ra / 2, rect[0], Math.PI * ra / 2, rect[1], Math.PI * ra / 2]; let k = 0; while (k < 7 && s > tr[k]) s -= tr[k++]; const lado = k >> 1, [hw, hh] = [w / 2, h / 2]; if (k % 2 === 0) { [x, y] = [[-hw + ra + s, -hh], [hw, -hh + ra + s], [hw - ra - s, hh], [-hw, hh - ra - s]][lado]; } else { const g = -Math.PI / 2 + lado * Math.PI / 2 + s / ra, c = [[hw - ra, -hh + ra], [hw - ra, hh - ra], [-hw + ra, hh - ra], [-hw + ra, -hh + ra]][lado]; x = c[0] + Math.cos(g) * ra; y = c[1] + Math.sin(g) * ra; } pon(x, y, i); } };
  const arcoDe = (w, h, n, pon) => { const r = w / 2, recto = Math.max(0, h - r), P = 2 * recto + Math.PI * r; for (let i = 0; i < n; i++) { let s = i / n * P; if (s < recto) pon(-r, h / 2 - s, i); else if ((s -= recto) < Math.PI * r) { const g = Math.PI + s / r; pon(Math.cos(g) * r, -h / 2 + r + Math.sin(g) * r, i); } else pon(r, -h / 2 + r + s - Math.PI * r, i); } };   // un arco de la casa: dos lados rectos y medio círculo
  const movido = (i, k) => (azar(i) + azar(i + .37) - 1) * k;
  const F = {
    video(w, h) { empieza(); [0, 1, 2, 3, 4, 5, 6, 7].forEach(k => { const s = 9 + k * 13 + k * k * 3.2, l = .98 * Math.pow(.68, k); marcoDe(w + s * 2, h + s * 2, 18 + s, Math.round((w + h + s * 4) * 2 / (paso * (.98 + k * .14))), (x, y, i) => pon(x + movido(i + k * 977, 1 + k * 1.7), y + movido(i + k * 977 + .5, 1 + k * 1.7), -k * 16, l, k === 0 && i % 9 === 0 ? .6 : 0)); }); return forma({ tenue: .12 }); },   // arena peinada alrededor de la pantalla
    juego(R) {   // una luna con su anillo y dos satélites: Órbita, el juego de ejemplo de la casa
      empieza(); const n = Math.round(N * .5); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), g = i * 2.399963, x = Math.cos(g) * r, z = Math.sin(g) * r, luz = lim(x * -.45 + y * -.5 + z * .62), cr = [[-.3, -.35, .32], [.36, .1, .24], [-.1, .5, .2], [.45, -.5, .16]].reduce((m, c) => { const d = Math.hypot(x - c[0], y - c[1]); return z > 0 && d < c[2] ? (d > c[2] * .78 ? 1.5 : .45) : m; }, 1); pon(x * R * .62, y * R * .62, z * R * .62, (.1 + .95 * luz) * cr, 0); }
      const m = Math.round(N * .24); for (let i = 0; i < m; i++) { const k = i % 5, r = R * (.84 + k * .045) + movido(i, 5), g = i / m * Math.PI * 2 * 5; pon(Math.cos(g) * r, Math.sin(g) * r * .2 + Math.cos(g) * r * .2 + movido(i + .2, 3), Math.sin(g) * r * .95, k === 2 ? 1 : .6, k === 2 ? 1 : .25); }
      for (const [gx, rr] of [[.5, .1], [2.9, .065]]) { const c = [Math.cos(gx) * R * .93, Math.sin(gx) * R * .19 + Math.cos(gx) * R * .19, Math.sin(gx) * R * .9], s = Math.round(N * rr * .55); for (let i = 0; i < s; i++) { const y = 1 - 2 * (i + .5) / s, r = Math.sqrt(1 - y * y), g = i * 2.399963; pon(c[0] + Math.cos(g) * r * R * rr, c[1] + y * R * rr, c[2] + Math.sin(g) * r * R * rr, 1, 1); } } return forma();
    },
    app(R) {   // una pantalla abierta en sus capas
      empieza(); const w = R * .86, h = R * 1.5, g = w / 25, capa = (z, l, dentro) => { const nf = Math.round(h / g); for (let f = 0; f <= nf; f++) for (let c = 0; c <= 25; c++) { const x = -w / 2 + c * g, y = -h / 2 + f * g, v = dentro(c, f, 25, nf); if (v) pon(x, y, z, Math.abs(v) * l, v < 0 ? 1 : 0); } }, borde = (c, f, C, Fl) => { const e = (c === 0 || c === C) && f > 1 && f < Fl - 1 || (f === 0 || f === Fl) && c > 1 && c < C - 1 || (c === 1 || c === C - 1) && (f === 1 || f === Fl - 1); return e; };
      capa(-R * .42, .85, (c, f, C, Fl) => borde(c, f, C, Fl) ? 1 : c > 1 && c < C - 1 && f > 1 && f < Fl - 1 && (c + f) % 2 === 0 ? .4 : 0);
      capa(0, .95, (c, f, C, Fl) => borde(c, f, C, Fl) ? 1 : c > 2 && c < 12 && f > 12 && f < 22 || c > 13 && c < 23 && f > 12 && f < 22 || c > 2 && c < 23 && f > 24 && f < 33 ? .8 : 0);
      capa(R * .42, 1, (c, f, C, Fl) => c > 2 && c < 15 && (f === 5 || f === 6) ? 1 : c > 2 && c < 10 && f === 9 ? .7 : c > 2 && c < 23 && f > 35 && f < 41 ? -1 : borde(c, f, C, Fl) ? .9 : 0); espesa(g * .6); return forma();
    },
    historia(R) {   // renglones de texto que fluyen: un título, párrafos y una imagen
      empieza(); const w = R * 1.5, g = w / 74; let y = -R * .78; const fila = (a, b, l, c, alto = 1) => { for (let k = 0; k < alto; k++) for (let i = a; i < b; i++) { const x = -w / 2 + i * g; pon(x, y + k * g, Math.sin(i * .075 + y * .006) * R * .17, l, c); } y += g * (alto + 1.7); };
      fila(0, 44, 1, 0, 3); fila(0, 30, 1, 0, 3); y += g * 2; fila(0, 18, .9, 1); y += g * 2; for (let b = 0; b < 2; b++) { for (let k = 0; k < 5; k++) fila(0, k === 4 ? 38 + b * 14 : 68 + Math.round(azar(k + b * 9) * 6), .78, 0); y += g * 2.4; if (!b) { const y0 = y; for (let f = 0; f < 13; f++) for (let i = 0; i < 74; i++) { const d = Math.hypot(i - 52, (f - 6) * 1.1), m = f > 8 - 2.5 * Math.sin(i * .12); pon(-w / 2 + i * g, y0 + f * g, Math.sin(i * .075 + y0 * .006) * R * .17, d < 5 ? 1 : m ? .85 : .22, d < 5 ? 1 : 0); } y += g * 16; } } espesa(g * .55); return forma();
    },
    video2(R) {   // el cuadro, el botón de reproducir y la línea de tiempo con su sonido
      empieza(); const w = R * 1.72, h = w * 9 / 16, y0 = -R * .2; for (let k = 0; k < 3; k++) marcoDe(w - k * 9, h - k * 9, 16, Math.round((w + h) * 2 / (paso * .9)), (x, y) => pon(x, y + y0, -k * 20, k ? .35 : .95, 0));
      const g = R * .034, T = 13; for (let f = -T; f <= T; f++) for (let c = 0; c <= T * 1.7; c++) if (Math.abs(f) <= T - c / 1.7) pon((c - T * .62) * g, f * g + y0, R * .16, 1, 1);
      const n = 62; for (let i = 0; i < n; i++) { const a = (.18 + .82 * Math.abs(Math.sin(i * .41) * Math.sin(i * .13 + .6))) * 9, x = -w / 2 + (i + .5) * w / n; for (let k = -Math.round(a); k <= Math.round(a); k++) pon(x, y0 + h / 2 + R * .33 + k * g * .72, 0, i < n * .42 ? 1 : .5, i < n * .42 ? 1 : 0); } espesa(g * .5); return forma();
    },
    lurs(R, modo) {   // cien marcas; noventa son tuyas
      empieza(); if (modo === 1) { for (let k = 0; k < 5; k++) for (let i = 0; i < 100; i++) { const g = -Math.PI / 2 + (i + .5) / 100 * Math.PI * 2, r0 = R * (.6 + k * .088); for (let s = 0; s < 6; s++) for (let a = -1; a < 2; a++) { const r = r0 + s * R * .011; pon(Math.cos(g + a * .009) * r, Math.sin(g + a * .009) * r, k * R * .07 - R * .14, .62 + .1 * k, 1); } } return forma({ tenue: .11 }); }
      const por = Math.floor(N * .74 / 100), an = pc ? 6 : 5, lar = Math.floor(por / an); for (let i = 0; i < 100; i++) { const g = -Math.PI / 2 + (i + .5) / 100 * Math.PI * 2, mia = i < 90, r0 = R * (modo === 2 ? .8 : mia ? .68 : .8), r1 = R * (modo === 2 ? .88 : mia ? .97 : 1.07); for (let s = 0; s < lar; s++) for (let a = 0; a < an; a++) { const j = i * 97 + s * 7 + a, r = r0 + (r1 - r0) * s / lar + movido(j, .6), t = g + (a - (an - 1) / 2) * (.0285 / (an - 1)) * (.85 / (r / R)); pon(Math.cos(t) * r, Math.sin(t) * r, 0, modo === 2 ? .55 : mia ? 1 : 1.1, mia && modo !== 2 ? 1 : 0); } } return forma({ tenue: .11 });
    },
    controles(w, h, n, hecho) {   // seis arcos de la casa, uno detrás de otro; el que pasas queda encendido
      empieza(); const z0 = -(hecho - 1) * 620, por = Math.floor(N * .145); for (let i = 0; i < n; i++) { const z = -i * 620, k = Math.floor(por / 4), c = i < hecho ? 1 : 0; for (let r = 0; r < 4; r++) arcoDe(w + r * 11, h + r * 5.5, k, (x, y, t) => pon(x + movido(t + i * 31 + r, .6 + r), y - r * 2.7 + movido(t + i * 31 + r + .4, .6 + r), z - (r === 3 ? 30 : 0), r === 0 ? 1.1 : r === 3 ? .35 : .6, c)); }
      const resto = Math.floor(N * .15); for (let i = 0; i < resto; i++) { const u = azar(i + .11), x = azar(i + .61) * 2 - 1; pon(x * w * .5, h / 2 - 2 + Math.sin(x * 9 + u * 26) * 3, z0 + 60 - u * u * 3300, .5 * (1 - u * .6) * (1 - .55 * Math.abs(x)), azar(i + .9) > .82 ? .7 : 0); } return forma({ tenue: .07 });
    },
    marca(nexa) {   // el aro de Lurveta dibujado en arena: a donde llegas al abrir
      const a = new Float32Array(N * 5), R = Math.min(W, H) * .33 / paso; for (let f = 0, n = 0; f < filas; f++) for (let c = 0; c < cols; c++, n++) { const x = c - (cols - 1) / 2 + movido(n, .9), y = f - H * .47 / paso + movido(n + .3, .9), d = Math.hypot(x, y), g = Math.atan2(y, x), boca = g > -1.3 && g < -.27, p = Math.hypot(x - R * .84, y + R * .84), aro = Math.abs(d - R) < R * .125 && !boca, pun = p < R * .22; let l = .13 + .14 * Math.exp(-Math.abs(d - R) / 9); if (nexa && d % 7 < 1.2) l += .4 * Math.exp(-Math.abs(d - R) / 24); a.set([x * paso, y * paso, 0, aro ? 1.15 : pun ? 1.4 : l, pun ? 1 : aro && nexa ? .8 : 0], n * 5); } return a;
    },
    pregunta(w, h, x0, y0, t) {   // computador: el signo de pregunta, con la letra de los títulos de Lurveta
      empieza(); const l = document.createElement('canvas'), q = 120; l.width = 100; l.height = q; const g = l.getContext('2d', { willReadFrequently: true }); g.font = `italic ${q}px Instrumento,Georgia,serif`; g.textBaseline = 'alphabetic'; g.fillText('?', 18, q * .86); const d = g.getImageData(0, 0, 100, q).data, s = t / q, den = pc ? .92 : .6; for (let f = 0, n = 0; f < q; f++) for (let c = 0; c < 100; c++, n++) if (d[n * 4 + 3] > 120 && azar(n) < den) pon(x0 + (c + azar(n + .2)) * s, y0 + (f + azar(n + .6)) * s, movido(n, 26), .55 + .55 * azar(n + .8), f > q * .7 ? 1 : 0); return forma({ ancho: w / W, alto: h / H, fondo: -120, tenue: .12 });
    },
    reticula(w, h) { empieza(); return forma({ ancho: w / W, alto: h / H, fondo: -120, tenue: .13 }); },
    arcada() {   // el final: la casa de noche, con sus arcos encendidos, hecha de arena sobre las dunas
      empieza(); const A = pc ? .62 : .8, ca = Math.cos(A), sa = Math.sin(A), x0 = pc ? -W * .36 : -W * .52, z0 = pc ? 90 : 110, an = pc ? 168 : 112, pa = pc ? 232 : 152, al = pc ? 258 : 168, M = pc ? 312 : 202, n = 11, en = (u, y) => [x0 + u * ca, y, z0 - u * sa], k = Math.floor(N * .014);
      for (let i = 0; i < n; i++) { const u0 = i * pa + pa / 2; for (let r = 0; r < 2; r++) arcoDe(an + r * 9, al + r * 4.5, r ? Math.round(k * .6) : k, (x, y, t) => { const q = en(u0 + x, y - al / 2 - r * 2.2); pon(q[0], q[1], q[2], r ? .5 : 1.12, r ? 0 : 1); }); const g = Math.round(k * 1.9); for (let j = 0; j < g; j++) { const x = azar(j + i * 71) * 2 - 1, y = azar(j + i * 71 + .5), r = an / 2, top = al - r + Math.sqrt(1 - x * x) * r, q = en(u0 + x * r * .97, -y * top); pon(q[0], q[1], q[2], .3 + .62 * (1 - y) * (1 - y), 1); } }
      const L = n * pa, m = Math.round(N * .05); for (let i = 0; i < m; i++) { const q = en(azar(i + .17) * L, -M - azar(i + .5) * 7); pon(q[0], q[1], q[2], .8, 0); } const mu = Math.round(N * .08); for (let i = 0; i < mu; i++) { const u = azar(i + .23) * L, y = azar(i + .77) * M, x = ((u % pa) - pa / 2) / (an / 2), top = Math.abs(x) < 1 ? al - an / 2 + Math.sqrt(1 - x * x) * an / 2 : 0; if (y < top + 8) continue; const q = en(u, -y); pon(q[0], q[1], q[2], .34, 0); }
      const su = Math.round(N * .42), nz = Math.round(Math.sqrt(su * .8)), nx = Math.floor(su / nz); for (let f = 0; f < nz; f++) { const t = 1 - f / nz, z = 250 - t * 2500, an2 = W * 1.3 + t * W * 3.2; for (let c = 0; c < nx; c++) { const j = f * nx + c, x = (c + .5 + movido(j, .7)) / nx * an2 - an2 / 2, u = (x - x0) * ca + (z0 - z) * sa, de = (x - x0) * sa - (z0 - z) * ca, luz = u > 0 && u < L ? Math.max(0, 1 - Math.abs((u % pa) - pa / 2) / (an * .62)) * Math.exp(-Math.abs(de) / 300) : 0; pon(x, 3 + azar(j) * 3, z + movido(j + .4, 26), .6 - t * .34 + luz * .6, lim(luz * 1.3)); } }
      for (let i = 0; i < 90; i++) { const y = azar(i + .31); pon((azar(i + .71) - .5) * W * 4.4, -500 - y * H * 2.4, -1900, .7 + .6 * azar(i), 0); } return forma({ tenue: .02, alto: .3 });
    },
  };

  // ── De qué color es la casa en cada punto: se lee de una copia diminuta de cada sala ──
  const fotos = { d: [], n: [] }; for (const l of 'dn') (window.Tonos || { d: [], n: [] })[l].forEach((t, i) => { fotos[l][i] = Uint8Array.from(atob(t), c => c.charCodeAt(0)); });
  const FW = 16, FH = 28, tono = [null, null], BT = []; let bC = [];
  function tinta(cual, i, r, pared, cur) {   // r: dónde queda la foto en la pantalla; pared: [r, g, b] del muro que sigue (computador)
    const t = fotos[pc ? 'd' : 'n'][i]; if (!t || !N) return; let o = tono[cual]; if (!o || o.length !== N * 4) o = tono[cual] = new Uint8Array(N * 4); const ex = (FW - 1) / r.w, ey = (FH - 1) / r.h, mx = (FW - 1) * .999, my = (FH - 1) * .999, L = FW * 3;
    for (let j = 0, d = 0; j < N; j++, d += 4) { const n = turno[j] * 5, x = cur[n] + W / 2, u = Math.min(mx, Math.max(0, (x - r.x) * ex)), v = Math.min(my, Math.max(0, (cur[n + 1] - r.y) * ey)), a = u | 0, b = v | 0, fx = u - a, fy = v - b, q = b * L + a * 3, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy; let m = 1; if (pared) { m = (x / W - .16) / .46; m = m < 0 ? 0 : m > 1 ? 1 : m * m * (3 - 2 * m); }
      for (let k = 0; k < 3; k++) { let c = t[q + k] * w0 + t[q + 3 + k] * w1 + t[q + L + k] * w2 + t[q + L + 3 + k] * w3; if (pared) c = pared[k] + (c - pared[k]) * m; o[d + k] = c; } } BT[cual] = true;
  }
  const estrena = () => { [tono[0], tono[1]] = [tono[1], tono[0]]; [BT[0], BT[1]] = [BT[1], BT[0]]; bC.reverse(); };   // terminó la ráfaga: el color nuevo pasa a ser el de la pared, sin volver a calcularlo

  // ── Dibujo. Cada forma vive en la tarjeta gráfica: se sube una vez, y pasar de una a otra lo hace el procesador gráfico ──
  const A = { ola: null }, S = {}; let tam = 0;
  const gl = lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); let U = null, bR = null, x2 = null;
  const VS = `precision highp float;attribute vec4 aP,aQ,aV,aR;attribute vec3 aC,aD;uniform vec2 uV,uVa;uniform vec4 uA,uB,uA2,uB2,uG;uniform float uT,uS,uK,uP,uFr,uCasa,uE,uPiso,uOr;uniform vec3 uD[6];uniform vec4 uX[6];uniform float uW[6];varying vec4 vC;varying float vG;
  float onda(vec3 p,float s){return sin(p.x*.0041+s*.5)*cos(p.z*.0052-s*.42)+.55*sin(p.x*.0093-s*.36+p.z*.0061);}
  vec3 pon(vec4 p,vec4 a,vec4 b){vec3 q=p.xyz;if(b.y>0.){q.y-=onda(q,uS)*b.y*smoothstep(uPiso,uPiso+2.,q.y);}q*=a.z;float c=cos(a.w),s=sin(a.w);q.xz=vec2(c*q.x+s*q.z,c*q.z-s*q.x);c=cos(b.x);s=sin(b.x);q.yz=vec2(c*q.y-s*q.z,s*q.y+c*q.z);q.z+=b.z;float h=${LEJOS}.-q.z,k=${LEJOS}./max(h,30.);return vec3(a.xy+q.xy*k,h<60.?0.:k);}
  vec2 luz(float w){return vec2(floor(w)*.001,fract(w)*2.);}
  void main(){float az=aR.y,ord=uOr<.5?aR.z*.85+az*.15:uOr<1.5?(1.-aR.w)*.8+az*.2:aR.x,raw=uT*1.55-ord*.55,t=clamp(raw,0.,1.);t=t*t*(3.-2.*t);vec4 P=aP,Q=aQ;vec2 lp=luz(aP.w),lq=luz(aQ.w);
  if(uVa.y>=0.){float u=clamp(uVa.x*1.55-aR.z*.35-az*.2,0.,1.);u=u*u*(3.-2.*u);vec3 w=vec3(sin(az*43.),cos(az*57.),0.)*sin(u*3.14159)*16.;vec2 lv=luz(aV.w);if(uVa.y<.5){P.xyz=mix(P.xyz,aV.xyz,u)+w;lp=mix(lp,lv,u);}else{Q.xyz=mix(Q.xyz,aV.xyz,u)+w;lq=mix(lq,lv,u);}}
  float via=sin(t*3.14159),l=mix(lp.x*uA2.w,lq.x*uB2.w,t),c=mix(lp.y,lq.y,t),casa=uCasa*(1.-smoothstep(.15,.85,t)),em=1.,mota=0.,soplo=0.;
  if(uCasa>0.&&t<=0.){float y=aP.y/uV.y;em=max(smoothstep(0.,.13,uE-.05-.52*(1.-y)-az*.06),smoothstep(0.,.04,raw));}
  vec3 a=pon(P,uA,uA2),b=pon(Q,uB,uB2),m=mix(a,b,t);
  float v2=via*(uCasa>.5?46.:16.);vec2 w0=m.xy*(900./uV.y);m.xy+=vec2(sin(w0.y*.0105+uS*.32+az*1.1)+.55*sin(w0.y*.023-w0.x*.009+uS*.2),.75*sin(w0.x*.012-uS*.27+az*1.1)+.4*sin(w0.x*.027+w0.y*.008))*v2;m.xy+=vec2(sin(az*43.),cos(az*57.))*via*6.;
  vec3 pared=aC;
  if(uCasa>0.&&t<=0.){
    if(uG.x>0.){float x=aP.x/uV.x+.5,bx=mix(-.35,1.35,uG.x);if(uG.z<0.)x=1.-x;float d=(x-bx)/.2,g=exp(-d*d)*step(1.-uG.y,fract(az*7.13));pared=mix(aC,aD,smoothstep(.1,-.1,x-bx));em=max(em,g);soplo=g;m.x+=uG.z*(g*46.*az-10.*g);m.y+=g*sin(az*40.+uS*3.)*12.;}
    if(az>.91){float k=dot(pared,vec3(.3,.5,.2)),f=uS*(.05+.1*fract(az*31.));m.xy+=vec2(sin(f*6.+az*90.),cos(f*4.+az*70.))*vec2(26.,18.)+vec2(0.,-mod(uS*(3.+9.*fract(az*53.)),40.));mota=smoothstep(.12,.5,k)*(.35+.35*sin(uS*(.5+fract(az*17.))+az*80.))*.8*(uV.x>1023.?smoothstep(.3,.62,aP.x/uV.x+.5)*.8+.2:1.);em=max(em,mota);}
  }
  l*=1.-via*.2*(1.-uCasa);l+=via*uCasa*.3;l+=via*uFr*.7;c=max(c,smoothstep(.25,.9,via)*uFr*(1.-casa));
  for(int i=0;i<6;i++){vec2 d=m.xy-uD[i].xy;float g=uD[i].z*exp(-dot(d,d)/5200.);l+=g*.5;c=max(c,min(1.,g*1.2));if(uCasa>0.&&t<=0.)em=max(em,g*step(.35,fract(az*3.7)));m.xy+=normalize(d+.01)*g*(3.+uCasa*7.*az);}
  for(int i=0;i<6;i++){vec2 d=m.xy-uX[i].xy,e=max(abs(d)-uX[i].zw,0.);float q=length(e),f=uW[i]*(1.-smoothstep(0.,58.,q+(fract(az*23.7)-.35)*52.));em*=1.-f;m.xy+=e/(q+1.)*f*18.;}   // la arena esquiva los textos: se abre a su alrededor
  if(em<.01){gl_Position=vec4(3.);gl_PointSize=1.;vC=vec4(0.);vG=0.;return;}
  float tam=uP*(.62+.5*min(l,1.3))*clamp(m.z,.25,3.4)*(.72+.56*fract(az*11.3))*(mota>=em?.8:1.);vG=smoothstep(.72,1.15,l)*.6*(1.-casa);gl_PointSize=max(1.,tam*uK*(1.+vG*2.4));gl_Position=vec4(m.x/uV.x*2.-1.,1.-m.y/uV.y*2.,0.,1.);if(m.z<=0.)gl_Position=vec4(3.);
  vec3 ten=vec3(.60,.40,.27),are=vec3(.90,.71,.52),cla=vec3(1.,.95,.87),nar=vec3(.98,.64,.31),k=mix(ten,are,smoothstep(.1,.45,l));k=mix(k,cla,smoothstep(.9,1.25,l)*.85);k=mix(k,nar,smoothstep(.35,1.,c));k*=.86+.28*fract(az*5.3);
  vec3 pol=mota>=em?mix(pared,vec3(1.,.95,.86),.72):pared*mix(1.75,1.,smoothstep(.05,.55,dot(pared,vec3(.3,.5,.2))))+vec3(.06,.04,.03)*(1.-pared.r);pol=mix(pol,vec3(1.,.95,.86),soplo*.55);k=mix(k,min(pol,1.),casa);vC=vec4(k,clamp(l*1.45,0.,1.)*em*clamp(m.z*1.1,0.,1.)*(1.-smoothstep(1.75,2.2,m.z)));}`;
  const FS = `precision mediump float;varying vec4 vC;varying float vG;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.,e=1./(1.+vG*2.4);float n=1.-smoothstep(e*.66,e,d);float h=vG*.3*pow(max(0.,1.-d),2.2);float a=vC.a*max(n,h);gl_FragColor=vec4(vC.rgb*a,a*n);}`;
  function prepara() {
    const s = (t, x) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('shader ' + gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram(); gl.attachShader(p, s(gl.VERTEX_SHADER, VS)); gl.attachShader(p, s(gl.FRAGMENT_SHADER, FS)); ['aP', 'aQ', 'aR', 'aC', 'aD', 'aV'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; gl.useProgram(p);
    U = {}; for (const n of ['uV', 'uA', 'uB', 'uA2', 'uB2', 'uG', 'uT', 'uS', 'uK', 'uP', 'uD', 'uFr', 'uCasa', 'uE', 'uPiso', 'uOr', 'uVa', 'uX', 'uW']) U[n] = gl.getUniformLocation(p, n); bR = gl.createBuffer(); bC = [gl.createBuffer(), gl.createBuffer()]; for (const k in S) { S[k].buf = S[k].buf2 = null; S[k].va = null; S[k].nueva = true; } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); tam = 0; BT[0] = BT[1] = true; return true;
  }
  let dpr = 1, dens = 1;   // S: las formas de cada parte { cur, off, esc, gira, sube, onda, z, alfa }
  function mide(nitidez) {
    const w = lienzo.clientWidth, h = lienzo.clientHeight; dpr = Math.min(devicePixelRatio || 1, nitidez); const cw = Math.round(w * dpr), ch = Math.round(h * dpr); if (lienzo.width !== cw || lienzo.height !== ch) { lienzo.width = cw; lienzo.height = ch; }
    if (w === W && Math.abs(h - H) < 130 && N) return false; W = w; H = h; pc = w >= 1024; paso = pc ? Math.max(7.8, Math.sqrt(w * h / 21000)) : Math.max(4.3, Math.min(w / 88, Math.sqrt(w * h / 15000))); cols = Math.ceil(w / paso) + 1; filas = Math.ceil(h / paso) + 1; N = cols * filas; rnd = Float32Array.from({ length: N }, (_, i) => azar(i * 1.37 + 3)); turno = Uint32Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(azar(i + .77) * (i + 1)), x = turno[i]; turno[i] = turno[j]; turno[j] = x; } return true;
  }
  const carga = (b, d) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); }; let borr = null;
  function sube(b, c) { if (!borr || borr.length !== N * 4) borr = new Float32Array(N * 4); for (let j = 0, d = 0; j < N; j++, d += 4) { const o = turno[j] * 5, ac = c[o + 4]; borr[d] = c[o]; borr[d + 1] = c[o + 1]; borr[d + 2] = c[o + 2]; borr[d + 3] = Math.round(c[o + 3] * 1000) + (ac > .98 ? .49 : ac * .5); } carga(b, borr); }   // luz y acento viajan en un solo número
  function lista(s) { if (!gl || !U || !s.cur || s.cur.length !== N * 5) return; if (s.nueva || !s.buf) { sube(s.buf ||= gl.createBuffer(), s.cur); s.nueva = false; } if (s.va && !s.va.ya) { sube(s.buf2 ||= gl.createBuffer(), s.va.a); s.va.ya = true; } }
  const nada = new Float32Array(24), nadaW = new Float32Array(6);
  function pinta(ida, idb, t, seg, dedo, casa = {}) {   // casa: { e: cuánto se ha deshecho, rafaga: [avance, cuánta, sentido], textos, pesos }
    const a = S[ida], b = S[idb]; if (!a || !b || !N) return; if (!gl) return pinta2(ida, a, b, t, casa.e || 0); if (!U || gl.isContextLost()) return;
    if (tam !== N || A.r) { tam = N; A.r = false; const r = new Float32Array(N * 4); for (let j = 0, d = 0; j < N; j++, d += 4) { const i = turno[j]; r[d] = A.ola ? A.ola[i] : 0; r[d + 1] = rnd[i]; r[d + 2] = (i % cols) / cols; r[d + 3] = Math.floor(i / cols) / filas; } carga(bR, r); }
    lista(a); lista(b); for (const k of [0, 1]) if (BT[k] && tono[k]) { carga(bC[k], tono[k]); BT[k] = false; } const enCasa = ida === 'casa' && tono[0] && tono[0].length === N * 4, conB = enCasa && tono[1] && tono[1].length === N * 4, rf = casa.rafaga, V = a.va && !(b.va && t > .5) ? a : b.va ? b : null;
    gl.viewport(0, 0, lienzo.width, lienzo.height); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.uV, W, lienzo.height / dpr); const u = (x, n, m) => { gl.uniform4f(U[n], x.off[0], x.off[1], x.esc, x.gira || 0); gl.uniform4f(U[m], x.sube || 0, x.onda || 0, x.z || 0, x.alfa ?? 1); }; u(a, 'uA', 'uA2'); u(b, 'uB', 'uB2');
    gl.uniform4f(U.uG, conB && rf ? rf[0] : 0, rf ? rf[1] : 0, rf ? rf[2] : 1, 0); gl.uniform1f(U.uT, t); gl.uniform1f(U.uS, seg); gl.uniform1f(U.uK, dpr); gl.uniform1f(U.uP, paso * (pc ? .42 : .5) * Math.pow(dens, -.3)); gl.uniform1f(U.uFr, A.ola ? 1 : 0); gl.uniform1f(U.uOr, A.ola ? 2 : ida === 'casa' ? 1 : 0); gl.uniform1f(U.uCasa, enCasa ? 1 : 0); gl.uniform1f(U.uE, casa.e || 0); gl.uniform1f(U.uPiso, 0); gl.uniform3fv(U.uD, dedo); gl.uniform4fv(U.uX, casa.textos || nada); gl.uniform1fv(U.uW, casa.textos ? casa.pesos : nadaW); gl.uniform2f(U.uVa, V ? V.va.q : 0, V ? V === a ? 0 : 1 : -1);
    const pone = (i, bu, n, ty = gl.FLOAT, nor = false, st = 0) => { if (!bu) return gl.disableVertexAttribArray(i), gl.vertexAttrib4f(i, .6, .4, .25, 0); gl.enableVertexAttribArray(i); gl.bindBuffer(gl.ARRAY_BUFFER, bu); gl.vertexAttribPointer(i, n, ty, nor, st, 0); };
    pone(0, a.buf, 4); pone(1, b.buf, 4); pone(2, bR, 4); pone(3, enCasa && bC[0], 3, gl.UNSIGNED_BYTE, true, 4); pone(4, conB && bC[1], 3, gl.UNSIGNED_BYTE, true, 4); pone(5, V && V.buf2, 4); gl.drawArrays(gl.POINTS, 0, Math.round(N * dens));
  }
  function pinta2(ida, a, b, t, e) {   // sin WebGL: la misma arena, quieta. Sobre la casa no hace falta
    x2 ||= lienzo.getContext('2d'); x2.setTransform(dpr, 0, 0, dpr, 0, 0); x2.clearRect(0, 0, W, lienzo.clientHeight); if (ida === 'casa' && t < .5 && e < .9) return; const f = t < .5 && ida !== 'casa' ? a : b, c = f.cur, g = f.gira || 0, s1 = f.sube || 0;
    for (let i = 0; i < N; i++) { const l = c[i * 5 + 3]; if (l < .04) continue; let x = c[i * 5] * f.esc, y = c[i * 5 + 1] * f.esc, z = c[i * 5 + 2] * f.esc; if (f.onda && y > 2) y -= f.onda * Math.sin(x * .004) * Math.cos(z * .005); [x, z] = [Math.cos(g) * x + Math.sin(g) * z, Math.cos(g) * z - Math.sin(g) * x];[y, z] = [Math.cos(s1) * y - Math.sin(s1) * z, Math.sin(s1) * y + Math.cos(s1) * z]; z += f.z || 0; const h = LEJOS - z; if (h < 60 || LEJOS / h > 2) continue; const k = LEJOS / h, s = paso * .42 * k * (.6 + .5 * l); x2.globalAlpha = lim(l); x2.fillStyle = c[i * 5 + 4] > .6 ? '#F8A550' : l > 1.05 ? '#FFF2DE' : l > .35 ? '#E6B585' : '#99664A'; x2.fillRect(f.off[0] + x * k - s / 2, f.off[1] + y * k - s / 2, s, s); } x2.globalAlpha = 1;
  }

  // ── Cambiar la forma de una parte sin salir de ella: los granos van de un orden al otro ──
  const curva = (v, i) => { let u = lim(v.q * 1.55 - (i % cols) / cols * .35 - rnd[i] * .2); return u * u * (3 - 2 * u); };
  function cambia(id, nueva, ms, ahora) {
    const s = S[id]; if (!s) return; if (!ms || !gl || !s.cur || s.cur.length !== nueva.length) { s.cur = nueva; s.nueva = true; s.va = null; return; }
    if (s.va) { const v = s.va, c = new Float32Array(N * 5); for (let i = 0; i < N; i++) { const u = curva(v, i), w = Math.sin(u * Math.PI) * 16, o = i * 5; for (let k = 0; k < 5; k++) c[o + k] = s.cur[o + k] + (v.a[o + k] - s.cur[o + k]) * u; c[o] += w * Math.sin(rnd[i] * 43); c[o + 1] += w * Math.cos(rnd[i] * 57); } s.cur = c; s.nueva = true; }   // si cambias otra vez a mitad de camino, sale de donde va
    s.va = { a: nueva, t0: ahora, ms, q: 0 };
  }
  function avanza(id, t) { const s = S[id], v = s && s.va; if (!v) return; v.q = lim((t - v.t0) / v.ms); if (v.q < 1) return; s.cur = v.a; s.va = null; if (v.ya) [s.buf, s.buf2] = [s.buf2, s.buf]; else s.nueva = true; }

  function ola(x, y, m) { if (x === null) A.ola = null; else { const o = A.ola = new Float32Array(N), c = m.cur, dm = Math.hypot(W, H) * .8; for (let i = 0; i < N; i++) o[i] = Math.min(1, Math.hypot(c[i * 5] + m.off[0] - x, c[i * 5 + 1] + m.off[1] - y) / dm); } A.r = true; }
  const ok = gl ? prepara() : false; if (gl) { lienzo.addEventListener('webglcontextlost', e => e.preventDefault()); lienzo.addEventListener('webglcontextrestored', prepara); }
  return { gl: ok, S, F, mide, formaPared, tinta, estrena, lista, ola, cambia, avanza, pinta, get dens() { return dens; }, set dens(d) { dens = d; }, get N() { return N; }, get cols() { return cols; }, get paso() { return paso; }, get pc() { return pc; }, get W() { return W; }, get H() { return H; } };
};
