// Un solo campo de puntos de luz para toda la página. Es la pared de la entrada, el marco de los videos, lo que vas a crear,
// las cien luces de ganar, los seis controles y el horizonte del final: los mismos puntos, que cambian de orden mientras bajas.
// WebGL sin librerías. Si el navegador no lo tiene, se dibuja quieto en 2D.
window.Campo = lienzo => {
  'use strict';
  const LEJOS = 1100, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = x => x * x * (3 - 2 * x), azar = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  let W = 0, H = 0, paso = 6, cols = 0, filas = 0, N = 0, pc = false;

  // ── Letras de un letrero de luces: 5 × 7 puntos ──
  const L = { A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', G: '0e11101713110f', H: '1111111f111111', I: '0e04040404040e', L: '1010101010101f', M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', X: '11110a040a1111', Y: '11110a04040404' };
  const letrero = (t, alPunto) => { let x = 0; for (const q of t) { const g = L[q]; if (g) for (let f = 0; f < 7; f++) { const b = parseInt(g.substr(f * 2, 2), 16); for (let k = 0; k < 5; k++) if (b >> (4 - k) & 1) alPunto(x + k, f); } x += 6; } return x - 1; };
  const largoDe = t => t.length * 6 - 1;

  // ── La pared: una tira larga de luces, una pantalla por sala. Caminar es correr la tira ──
  let tira = null, SALAS = [], masc = [];   // masc: cuánto se atenúa cada luz donde va el texto
  function pared(salas, donde) {   // donde(i): en qué lugar quedan el equipo y el letrero de cada sala
    SALAS = salas; tira = new Float32Array(cols * salas.length * filas); const TC = cols * salas.length;
    salas.forEach((s, i) => {
      const sitio = donde(i); masc[i] = new Float32Array(N);
      const cx = Math.round((sitio.x - W / 2 + cols * paso / 2) / paso), cy = Math.round(sitio.y / paso), rx = sitio.w / 2 / paso, ry = sitio.h / 2 / paso, x0 = i * cols;
      for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
        const dx = (c - cx) / rx, dy = (f - cy) / ry, d = Math.hypot(dx, dy), u = Math.hypot(Math.max(0, Math.abs(dx) - .8), Math.max(0, Math.abs(dy) - .8)); let l = .12 + .24 * Math.exp(-u * u * 3);
        l += s.dibujo(dx, dy, c - cx, f - cy, d) * Math.exp(-u * u * 1.1);
        tira[f * TC + x0 + c] = l; masc[i][f * cols + c] = pc ? .2 + .8 * suave(lim((c * paso - cols * paso / 2 + W * .14) / (W * .2))) : .14 + .86 * suave(lim((sitio.fin - f * paso) / 90));
      }
      if (s.letras) { const n = largoDe(s.letras), borde = Math.floor((W + (cols * paso - W) / 2) / paso) - (pc ? 7 : 1), a = x0 + Math.max(0, Math.min(cx - (n >> 1), borde - n)), b = Math.round(sitio.letrero / paso); for (let f = b - 2; f < b + 9; f++) for (let c = a - 3; c < a + n + 3; c++) if (f >= 0) tira[f * TC + Math.min(TC - 1, c)] = .05; letrero(s.letras, (x, f) => { tira[(b + f) * TC + a + x] = 1.2; }); }
    });
  }
  function luces(a, corrido) {   // enciende cada punto de la pared según lo corrida que va la tira
    const TC = cols * SALAS.length, k = Math.floor(corrido), t = corrido - k, sa = lim(corrido / cols, 0, SALAS.length - 1), m0 = masc[Math.floor(sa)], m1 = masc[Math.ceil(sa)], sm = sa % 1;
    for (let f = 0, n = 0; f < filas; f++) for (let c = 0; c < cols; c++, n++) { const p = f * TC + Math.max(0, Math.min(TC - 1, c + k)), q = f * TC + Math.max(0, Math.min(TC - 1, c + k + 1)), l0 = tira[p] + (tira[q] - tira[p]) * t, l = l0 * (m0[n] + (m1[n] - m0[n]) * sm); a[n * 5 + 3] = l; a[n * 5 + 4] = l0 > .9 ? .5 : 0; }
  }
  function formaPared() { const a = new Float32Array(N * 5), R = W * 1.35; for (let f = 0, n = 0; f < filas; f++) for (let c = 0; c < cols; c++, n++) { const x = (c + .5) * paso - cols * paso / 2, g = x / R; a[n * 5] = pc ? Math.sin(g) * R : x; a[n * 5 + 1] = (f + .5) * paso; a[n * 5 + 2] = pc ? R * (1 - Math.cos(g)) * .9 : 0; a[n * 5 + 3] = .1; } return a; }

  // ── Cualquier otra forma: se completa con una retícula tenue y se ordena igual que la pared, para que los puntos viajen en orden ──
  function forma(pts, op = {}) {
    const q = pts.length > N ? pts.filter((_, i) => Math.floor(i * N / pts.length) !== Math.floor((i - 1) * N / pts.length)) : pts.slice(), falta = N - q.length;
    if (falta > 0) { const w = W * (op.ancho || 1.15), h = H * (op.alto || 1.1), g = Math.sqrt(w * h / falta), nc = Math.max(1, Math.round(w / g)), nf = Math.ceil(falta / nc); for (let i = 0; i < falta; i++) { const c = i % nc, f = Math.floor(i / nc), x = (c + .5) * w / nc - w / 2, y = (f + .5) * h / nf - h / 2 + (op.baja || 0); q.push([x, y, op.fondo ?? -60, op.tenue ?? .16, 0]); } }
    q.length = N; q.sort((a, b) => a[1] - b[1]); const a = new Float32Array(N * 5); for (let f = 0; f < filas; f++) { const r = q.slice(f * cols, (f + 1) * cols).sort((p, s) => p[0] - s[0]); r.forEach((p, c) => a.set(p, (f * cols + c) * 5)); } return a;
  }
  const marcoDe = (w, h, r, n, pon) => { const ra = Math.min(r, w / 2, h / 2), rect = [w - 2 * ra, h - 2 * ra], P = 2 * (rect[0] + rect[1]) + 2 * Math.PI * ra; for (let i = 0; i < n; i++) { let s = i / n * P, x, y; const tr = [rect[0], Math.PI * ra / 2, rect[1], Math.PI * ra / 2, rect[0], Math.PI * ra / 2, rect[1], Math.PI * ra / 2]; let k = 0; while (k < 7 && s > tr[k]) s -= tr[k++]; const lado = k >> 1, [hw, hh] = [w / 2, h / 2]; if (k % 2 === 0) { [x, y] = [[-hw + ra + s, -hh], [hw, -hh + ra + s], [hw - ra - s, hh], [-hw, hh - ra - s]][lado]; } else { const g = -Math.PI / 2 + lado * Math.PI / 2 + s / ra, c = [[hw - ra, -hh + ra], [hw - ra, hh - ra], [-hw + ra, hh - ra], [-hw + ra, -hh + ra]][lado]; x = c[0] + Math.cos(g) * ra; y = c[1] + Math.sin(g) * ra; } pon(x, y, i / n); } return P; };
  const F = {
    video(w, h) { const p = []; [0, 1, 2, 3, 4, 5, 6, 7].forEach(k => { const s = 9 + k * 13 + k * k * 3.2, l = .95 * Math.pow(.66, k); marcoDe(w + s * 2, h + s * 2, 18 + s, Math.round((w + h + s * 4) * 2 / (paso * (1.05 + k * .16))), (x, y, t) => p.push([x, y, -k * 16, l, 0])); }); return forma(p, { tenue: .1 }); },
    juego(R) {   // una luna con su anillo y dos satélites: el juego de ejemplo de la casa
      const p = [], n = Math.round(N * .5); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), g = i * 2.399963, x = Math.cos(g) * r, z = Math.sin(g) * r, luz = lim(x * -.45 + y * -.5 + z * .62), cr = [[-.3, -.35, .32], [.36, .1, .24], [-.1, .5, .2], [.45, -.5, .16]].reduce((m, c) => { const d = Math.hypot(x - c[0], y - c[1]); return z > 0 && d < c[2] ? (d > c[2] * .78 ? 1.5 : .45) : m; }, 1); p.push([x * R * .62, y * R * .62, z * R * .62, (.1 + .95 * luz) * cr, 0]); }
      const m = Math.round(N * .24); for (let i = 0; i < m; i++) { const k = i % 5, r = R * (.84 + k * .045), g = i / m * Math.PI * 2 * 5; p.push([Math.cos(g) * r, Math.sin(g) * r * .2 + Math.cos(g) * r * .2, Math.sin(g) * r * .95, k === 2 ? 1 : .55, k === 2 ? 1 : 0]); }
      for (const [gx, rr] of [[.5, .1], [2.9, .065]]) { const c = [Math.cos(gx) * R * .93, Math.sin(gx) * R * .19 + Math.cos(gx) * R * .19, Math.sin(gx) * R * .9], s = Math.round(N * rr * .55); for (let i = 0; i < s; i++) { const y = 1 - 2 * (i + .5) / s, r = Math.sqrt(1 - y * y), g = i * 2.399963; p.push([c[0] + Math.cos(g) * r * R * rr, c[1] + y * R * rr, c[2] + Math.sin(g) * r * R * rr, 1, 1]); } } return forma(p);
    },
    app(R) {   // una pantalla abierta en sus capas
      const p = [], w = R * .86, h = R * 1.5, g = w / 25, capa = (z, l, dentro) => { const nf = Math.round(h / g); for (let f = 0; f <= nf; f++) for (let c = 0; c <= 25; c++) { const x = -w / 2 + c * g, y = -h / 2 + f * g, v = dentro(c, f, 25, nf); if (v) p.push([x, y, z, Math.abs(v) * l, v < 0 ? 1 : 0]); } }, borde = (c, f, C, Fl) => { const e = (c === 0 || c === C) && f > 1 && f < Fl - 1 || (f === 0 || f === Fl) && c > 1 && c < C - 1 || (c === 1 || c === C - 1) && (f === 1 || f === Fl - 1); return e; };
      capa(-R * .42, .85, (c, f, C, Fl) => borde(c, f, C, Fl) ? 1 : c > 1 && c < C - 1 && f > 1 && f < Fl - 1 && (c + f) % 2 === 0 ? .4 : 0);
      capa(0, .95, (c, f, C, Fl) => borde(c, f, C, Fl) ? 1 : c > 2 && c < 12 && f > 12 && f < 22 || c > 13 && c < 23 && f > 12 && f < 22 || c > 2 && c < 23 && f > 24 && f < 33 ? .8 : 0);
      capa(R * .42, 1, (c, f, C, Fl) => c > 2 && c < 15 && (f === 5 || f === 6) ? 1 : c > 2 && c < 10 && f === 9 ? .7 : c > 2 && c < 23 && f > 35 && f < 41 ? -1 : borde(c, f, C, Fl) ? .9 : 0); return forma(p);
    },
    historia(R) {   // renglones de texto que fluyen: un título, párrafos y una imagen
      const p = [], w = R * 1.5, g = w / 74; let y = -R * .78; const fila = (a, b, l, c, alto = 1) => { for (let k = 0; k < alto; k++) for (let i = a; i < b; i++) { const x = -w / 2 + i * g; p.push([x, y + k * g, Math.sin(i * .075 + y * .006) * R * .17, l, c]); } y += g * (alto + 1.7); };
      fila(0, 44, 1, 0, 3); fila(0, 30, 1, 0, 3); y += g * 2; fila(0, 18, .9, 1); y += g * 2; for (let b = 0; b < 2; b++) { for (let k = 0; k < 5; k++) fila(0, k === 4 ? 38 + b * 14 : 68 + Math.round(azar(k + b * 9) * 6), .78, 0); y += g * 2.4; if (!b) { const y0 = y; for (let f = 0; f < 13; f++) for (let i = 0; i < 74; i++) { const d = Math.hypot(i - 52, (f - 6) * 1.1), m = f > 8 - 2.5 * Math.sin(i * .12); p.push([-w / 2 + i * g, y0 + f * g, Math.sin(i * .075 + y0 * .006) * R * .17, d < 5 ? 1 : m ? .85 : .22, d < 5 ? 1 : 0]); } y += g * 16; } } return forma(p);
    },
    video2(R) {   // el cuadro, el botón de reproducir y la línea de tiempo con su sonido
      const p = [], w = R * 1.72, h = w * 9 / 16, y0 = -R * .2; for (let k = 0; k < 3; k++) marcoDe(w - k * 9, h - k * 9, 16, Math.round((w + h) * 2 / (paso * .9)), (x, y) => p.push([x, y + y0, -k * 20, k ? .35 : .95, 0]));
      const g = R * .034, T = 13; for (let f = -T; f <= T; f++) for (let c = 0; c <= T * 1.7; c++) if (Math.abs(f) <= T - c / 1.7) p.push([(c - T * .62) * g, f * g + y0, R * .16, 1, 1]);
      const n = 62; for (let i = 0; i < n; i++) { const a = (.18 + .82 * Math.abs(Math.sin(i * .41) * Math.sin(i * .13 + .6))) * 9, x = -w / 2 + (i + .5) * w / n; for (let k = -Math.round(a); k <= Math.round(a); k++) p.push([x, y0 + h / 2 + R * .33 + k * g * .72, 0, i < n * .42 ? 1 : .5, i < n * .42 ? 1 : 0]); } return forma(p);
    },
    lurs(R, modo) {
      const p = []; if (modo === 1) { for (let k = 0; k < 5; k++) for (let i = 0; i < 100; i++) { const g = -Math.PI / 2 + (i + .5) / 100 * Math.PI * 2, r0 = R * (.6 + k * .088); for (let s = 0; s < 6; s++) for (let a = -1; a < 2; a++) { const r = r0 + s * R * .011; p.push([Math.cos(g + a * .009) * r, Math.sin(g + a * .009) * r, k * R * .07 - R * .14, .62 + .1 * k, 1]); } } return forma(p, { tenue: .09 }); }
      const por = Math.floor(N * .74 / 100), an = 4, lar = Math.floor(por / an); for (let i = 0; i < 100; i++) { const g = -Math.PI / 2 + (i + .5) / 100 * Math.PI * 2, mia = i < 90, r0 = R * (modo === 2 ? .8 : mia ? .68 : .8), r1 = R * (modo === 2 ? .88 : mia ? .97 : 1.07); for (let s = 0; s < lar; s++) for (let a = 0; a < an; a++) { const r = r0 + (r1 - r0) * s / lar, t = g + (a - (an - 1) / 2) * .0095 * (.85 / (r / R)); p.push([Math.cos(t) * r, Math.sin(t) * r, 0, modo === 2 ? .5 : 1, mia && modo !== 2 ? 1 : 0]); } } return forma(p, { tenue: .09 });
    },
    controles(w, h, n, hecho) { const z0 = -(hecho - 1) * 620; const p = [], por = Math.floor(N * .145); for (let i = 0; i < n; i++) { const z = -i * 620, k = Math.floor(por / 4), c = i < hecho ? 1 : 0; for (let r = 0; r < 4; r++) marcoDe(w + r * 9, h + r * 9, 30 + r * 4, k, (x, y, t) => p.push([x, y, z - (r === 3 ? 30 : 0), (r === 0 ? 1.1 : r === 3 ? .35 : .6) * (i < hecho ? 1 : .95), c])); } const resto = Math.floor(N * .11 / 4); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i < resto; i++) p.push([sx * (w / 2 - 6), sy * (h / 2 - 6), z0 - i / resto * (3500 + z0), .42, 0]); return forma(p, { tenue: .05 }); },
    marca(nexa) {   // la pared entera con el aro de Lurveta encendido: a donde llegas al abrir
      const a = new Float32Array(N * 5), R = Math.min(W, H) * .33 / paso; for (let f = 0, n = 0; f < filas; f++) for (let c = 0; c < cols; c++, n++) { const x = c - (cols - 1) / 2, y = f - H * .47 / paso, d = Math.hypot(x, y), g = Math.atan2(y, x), boca = g > -1.3 && g < -.27, p = Math.hypot(x - R * .84, y + R * .84), aro = Math.abs(d - R) < R * .125 && !boca, pun = p < R * .22; let l = .13 + .12 * Math.exp(-Math.abs(d - R) / 9); if (nexa && d % 7 < 1.2) l += .4 * Math.exp(-Math.abs(d - R) / 24); a.set([x * paso, (f + .5) * paso - H * .47, 0, aro ? 1.05 : pun ? 1.5 : l, pun ? 1 : aro && nexa ? .8 : 0], n * 5); } return a;
    },
    pregunta(w, h, x0, y0, t) {   // computador: un signo hecho de luces junto a la lista
      const p = [], g = ['01110', '10001', '00001', '00110', '00100', '00000', '00100'], q = 9, s = t / (7 * q); g.forEach((r, f) => [...r].forEach((b, c) => { if (+b) for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) { const d = Math.hypot(i - 4, j - 4); p.push([x0 + (c * q + j) * s, y0 + (f * q + i) * s, 0, d > 4.6 ? .3 : 1, f === 6 ? 1 : 0]); } })); return forma(p, { ancho: w / W, alto: h / H, fondo: -120, tenue: .09 });
    },
    reticula(w, h) { const p = []; const g = Math.sqrt(w * h / N), nc = Math.floor(w / g), nf = Math.ceil(N / nc); for (let f = 0; f < nf; f++) for (let c = 0; c < nc; c++) { const x = (c + .5) * w / nc - w / 2, b = Math.abs(x) / (w / 2); p.push([x, (f + .5) * h / nf - h / 2, -120, pc ? .07 + .22 * b * b : .1, 0]); } return forma(p); },
    horizonte() { const p = [], nz = Math.round(Math.sqrt(N * .42)), nx = Math.floor(N / nz); for (let z = 0; z < nz; z++) { const q = 1 - z / nz, prof = 420 - q * 3000, an = W * 1.25 + q * W * 3.4; for (let x = 0; x < nx; x++) p.push([(x + .5) / nx * an - an / 2, H * .24 + z * .001, prof, .95 - q * .62, 0]); } return forma(p); },
  };

  // ── Dibujo ──
  const gl = lienzo.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }), FONDO = [7 / 255, 6 / 255, 12 / 255]; let U = null, bA, bB, bR, x2 = null;
  const VS = `precision highp float;attribute vec4 aP,aQ;attribute vec3 aR;uniform vec2 uV;uniform vec4 uA,uB,uA2,uB2;uniform float uT,uS,uK,uP,uPul,uPaso,uFr;uniform vec3 uD[6];varying vec4 vC;varying float vG;
  float onda(vec3 p,float s){return sin(p.x*.0041+s*.5)*cos(p.z*.0052-s*.42)+.55*sin(p.x*.0093-s*.36+p.z*.0061);}
  vec4 pon(vec4 p,vec4 a,vec4 b){vec3 q=p.xyz;float w=0.;if(b.y>0.){w=onda(q,uS);q.y-=w*b.y;}q*=a.z;float c=cos(a.w),s=sin(a.w);q.xz=vec2(c*q.x+s*q.z,c*q.z-s*q.x);c=cos(b.x);s=sin(b.x);q.yz=vec2(c*q.y-s*q.z,s*q.y+c*q.z);q.z+=b.z;float h=${LEJOS}.-q.z,k=${LEJOS}./max(h,30.);return vec4(a.xy+q.xy*k,h<60.?0.:k,w);}
  void main(){float t=clamp(uT*1.55-aR.z*.55,0.,1.);t=t*t*(3.-2.*t);vec4 a=pon(aP,uA,uA2),b=pon(aQ,uB,uB2),m=mix(a,b,t);float viaje=sin(t*3.14159);m.xy+=vec2(sin(aR.z*43.),cos(aR.z*57.))*viaje*5.;
  float l=mix(aP.w*uA2.w,aQ.w*uB2.w,t),c=mix(aR.x,aR.y,t);float cr=mix(uA2.y>0.?smoothstep(.55,1.5,a.w):0.,uB2.y>0.?smoothstep(.55,1.5,b.w):0.,t);c=max(c,cr);l*=1.+cr*.5;l*=1.-viaje*.25;l+=viaje*uFr*1.1;c=max(c,smoothstep(.25,.9,viaje)*uFr);
  if(uPul>0.){float f=floor(aP.y/uPaso),h=fract(sin(f*12.9898)*43758.5453);if(h>.8){float x=fract(uS*(.05+.05*h)+h*7.)*uV.x*1.7-uV.x*.35,d=x-m.x;float g=step(0.,d)*exp(-d/70.)*uPul*smoothstep(.06,.2,aP.w);l+=g*.8;c=max(c,g);}}
  for(int i=0;i<6;i++){vec2 d=m.xy-uD[i].xy;float g=uD[i].z*exp(-dot(d,d)/5200.);l+=g*.5;c=max(c,min(1.,g*1.3));m.xy+=normalize(d+.01)*g*3.;}
  float tam=uP*(.62+.5*min(l,1.3))*clamp(m.z,.25,3.4);vG=smoothstep(.72,1.15,l)*.7;gl_PointSize=max(1.,tam*uK*(1.+vG*2.4));gl_Position=vec4(m.x/uV.x*2.-1.,1.-m.y/uV.y*2.,0.,1.);if(m.z<=0.)gl_Position=vec4(3.);
  vec3 ten=vec3(.40,.31,.74),vio=vec3(.545,.36,1.),cla=vec3(.90,.86,1.),ver=vec3(.776,.945,.176);vec3 k=mix(ten,vio,smoothstep(.1,.42,l));k=mix(k,cla,smoothstep(.95,1.25,l)*.8);k=mix(k,ver,smoothstep(.55,1.,c));if(c>.45&&c<.55)k=cla;vC=vec4(k,clamp(l*1.45,0.,1.)*clamp(m.z*1.1,0.,1.)*(1.-smoothstep(1.75,2.2,m.z)));}`;
  const FS = `precision mediump float;varying vec4 vC;varying float vG;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.,e=1./(1.+vG*2.4);float n=1.-smoothstep(e*.72,e,d);float h=vG*.34*pow(max(0.,1.-d),2.2);gl_FragColor=vec4(vC.rgb,1.)*(vC.a*max(n,h));}`;
  function prepara() {
    const s = (t, x) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('shader ' + gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram(); gl.attachShader(p, s(gl.VERTEX_SHADER, VS)); gl.attachShader(p, s(gl.FRAGMENT_SHADER, FS)); ['aP', 'aQ', 'aR'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; gl.useProgram(p);
    U = {}; for (const n of ['uV', 'uA', 'uB', 'uA2', 'uB2', 'uT', 'uS', 'uK', 'uP', 'uPul', 'uPaso', 'uD', 'uFr']) U[n] = gl.getUniformLocation(p, n); [bA, bB, bR] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]; for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(...FONDO, 1); A.sucio = true; return true;
  }
  const A = { id: null, idB: null, sucio: true }, S = {}; let mezcla = null, dpr = 1;   // S: las formas de cada parte { cur, off, esc, gira, sube, onda, z, alfa }
  function mide(nitidez) {
    const w = lienzo.clientWidth, h = lienzo.clientHeight; dpr = Math.min(devicePixelRatio || 1, nitidez); const cw = Math.round(w * dpr), ch = Math.round(h * dpr); if (lienzo.width !== cw || lienzo.height !== ch) { lienzo.width = cw; lienzo.height = ch; }
    if (w === W && Math.abs(h - H) < 130 && N) return false; W = w; H = h; pc = w >= 1024; paso = pc ? Math.max(11, Math.sqrt(w * h / 11500)) : Math.max(6, w / 65); cols = Math.ceil(w / paso) + (pc ? 24 : 1); filas = Math.ceil(h / paso) + 1; N = cols * filas; A.sucio = true; return true;
  }
  const trio = new Float32Array(3);
  function sube(b, cur, otra) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, cur, gl.DYNAMIC_DRAW); }
  let rA = null, tam = 0;
  function pinta(ida, idb, t, seg, dedo, pulso) {
    const a = S[ida], b = S[idb]; if (!a || !b || !N) return; if (!gl) return pinta2(a, b, t); if (!U || gl.isContextLost()) return;
    if (tam !== N) { tam = N; rA = new Float32Array(N * 3); A.sucio = true; }
    if (A.sucio || A.id !== ida || a.nueva) { junta(bA, a.cur); for (let i = 0; i < N; i++) { rA[i * 3] = a.cur[i * 5 + 4]; } A.r = true; }
    if (A.sucio || A.idB !== idb || b.nueva) { junta(bB, b.cur); for (let i = 0; i < N; i++) { rA[i * 3 + 1] = b.cur[i * 5 + 4]; } A.r = true; }
    if (A.sucio) for (let i = 0; i < N; i++) rA[i * 3 + 2] = (A.ola ? A.ola[i] : (i % cols) / cols * .9 + azar(i) * .1);
    if (A.r) { gl.bindBuffer(gl.ARRAY_BUFFER, bR); gl.bufferData(gl.ARRAY_BUFFER, rA, gl.DYNAMIC_DRAW); A.r = false; } A.sucio = a.nueva = b.nueva = false; A.id = ida; A.idB = idb;
    gl.viewport(0, 0, lienzo.width, lienzo.height); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.uV, W, lienzo.clientHeight); const u = (x, n, m) => { gl.uniform4f(U[n], x.off[0], x.off[1], x.esc, x.gira || 0); gl.uniform4f(U[m], x.sube || 0, x.onda || 0, x.z || 0, x.alfa ?? 1); }; u(a, 'uA', 'uA2'); u(b, 'uB', 'uB2');
    gl.uniform1f(U.uT, t); gl.uniform1f(U.uS, seg); gl.uniform1f(U.uK, dpr); gl.uniform1f(U.uP, paso * (pc ? .36 : .42)); gl.uniform1f(U.uPul, pulso); gl.uniform1f(U.uPaso, paso); gl.uniform1f(U.uFr, A.ola ? 1 : 0); gl.uniform3fv(U.uD, dedo);
    for (const [i, bu, n] of [[0, bA, 4], [1, bB, 4], [2, bR, 3]]) { gl.bindBuffer(gl.ARRAY_BUFFER, bu); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); } gl.drawArrays(gl.POINTS, 0, N);
  }
  const tres = new Map(); function junta(b, cur) { let v = tres.get(b); if (!v || v.length !== N * 4) tres.set(b, v = new Float32Array(N * 4)); for (let i = 0; i < N; i++) { v[i * 4] = cur[i * 5]; v[i * 4 + 1] = cur[i * 5 + 1]; v[i * 4 + 2] = cur[i * 5 + 2]; v[i * 4 + 3] = cur[i * 5 + 3]; } sube(b, v); }
  function pinta2(a, b, t) {   // sin WebGL: el mismo campo, quieto
    x2 ||= lienzo.getContext('2d', { alpha: false }); const f = t < .5 ? a : b, c = f.cur, g = f.gira || 0, e = f.sube || 0; x2.setTransform(dpr, 0, 0, dpr, 0, 0); x2.fillStyle = '#07060C'; x2.fillRect(0, 0, W, lienzo.clientHeight);
    for (let i = 0; i < N; i++) { const l = c[i * 5 + 3]; if (l < .04) continue; let x = c[i * 5] * f.esc, y = c[i * 5 + 1] * f.esc, z = c[i * 5 + 2] * f.esc; if (f.onda) y -= f.onda * Math.sin(x * .004) * Math.cos(z * .005); [x, z] = [Math.cos(g) * x + Math.sin(g) * z, Math.cos(g) * z - Math.sin(g) * x];[y, z] = [Math.cos(e) * y - Math.sin(e) * z, Math.sin(e) * y + Math.cos(e) * z]; z += f.z || 0; const h = LEJOS - z; if (h < 60 || LEJOS / h > 2) continue; const k = LEJOS / h, s = paso * .42 * k * (.6 + .5 * l); x2.globalAlpha = lim(l); x2.fillStyle = c[i * 5 + 4] > .6 ? '#C6F12D' : l > 1.12 ? '#E6DCFF' : l > .4 ? '#8B5CFF' : '#664FBD'; x2.fillRect(f.off[0] + x * k - s / 2, f.off[1] + y * k - s / 2, s, s); } x2.globalAlpha = 1;
  }

  // ── Cambiar la forma de una parte sin salir de ella: los puntos van de un orden al otro ──
  function cambia(id, nueva, ms, ahora) { const s = S[id]; if (!s) return; if (!ms || !s.cur || s.cur.length !== nueva.length) { s.cur = nueva; s.nueva = true; s.va = null; return; } s.va = { de: s.cur.slice(), a: nueva, t0: ahora, ms }; if (s.cur === nueva) s.cur = nueva.slice(); }
  function avanza(id, t) { const s = S[id], v = s && s.va; if (!v) return false; const q = lim((t - v.t0) / v.ms), c = s.cur === v.a || s.cur.length !== v.a.length ? (s.cur = v.de.slice()) : s.cur; for (let i = 0; i < N; i++) { const r = (i % cols) / cols * .35 + azar(i) * .2; let u = lim(q * 1.55 - r); u = u * u * (3 - 2 * u); const o = i * 5; for (let k = 0; k < 5; k++) c[o + k] = v.de[o + k] + (v.a[o + k] - v.de[o + k]) * u; } s.nueva = true; if (q >= 1) s.va = null; return true; }

  function ola(x, y, m) { if (x === null) A.ola = null; else { const o = A.ola = new Float32Array(N), c = m.cur, dm = Math.hypot(W, H) * .8; for (let i = 0; i < N; i++) o[i] = Math.min(1, Math.hypot(c[i * 5] + m.off[0] - x, c[i * 5 + 1] + m.off[1] - y) / dm); } A.sucio = true; }
  const ok = gl ? prepara() : false; if (gl) { lienzo.addEventListener('webglcontextlost', e => e.preventDefault()); lienzo.addEventListener('webglcontextrestored', prepara); }
  return { gl: ok, S, F, mide, pared, luces, formaPared, ola, cambia, avanza, pinta, get N() { return N; }, get cols() { return cols; }, get paso() { return paso; }, get pc() { return pc; }, get W() { return W; }, get H() { return H; } };
};
