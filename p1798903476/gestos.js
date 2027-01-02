// Los botones se deslizan hacia la derecha: el enlace es el de siempre y sale en el instante de soltar. Dos diseños para probar.
// 1 Señal: una superficie de puntos de luz. Su borde es el aro de Lurveta: una línea fina, separada del cuerpo, abierta en la esquina de arriba con su punto de luz.
//   La línea se enciende con el dedo, se cierra al llegar y, al soltar, los puntos de toda la página forman el aro.
// 2 Pantalla: un tramo de la interfaz plegado, sin contorno: paneles sueltos entre dos rieles finos. Cada panel gira al pasar el dedo y, al soltar, crece hasta ser la plataforma.
// Un toque enseña el gesto y un segundo toque abre. Teclado y lector de pantalla abren directo. El selector es solo del prototipo.
(() => {
  'use strict';
  const raiz = document.documentElement, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, mudo = (t, c, p) => { const e = nuevo(t, c, p); e.setAttribute('aria-hidden', 'true'); return e; }, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, t) => a + (b - a) * t, suave = x => x * x * (3 - 2 * x), curva = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const calma = () => raiz.classList.contains('quieto'), ahora = () => performance.now(), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }, caja = e => e.getBoundingClientRect(), casa = $('#casa'), DPR = Math.min(devicePixelRatio || 1, 2);
  const resorte = (x, v, meta, k, c, dt) => { const n = Math.ceil(dt / .006), h = dt / n; for (let i = 0; i < n; i++) { v += (k * (meta - x) - c * v) * h; x += v * h; } return [x, v]; };   // pasos cortos: se mueve igual a 120 que a 20 cuadros
  let D = 0;   // 0 Señal, 1 Pantalla

  // ── Qué parte de Lurveta hay detrás de cada botón ──
  const arte = (...n) => n.map(x => `<span class="arte a-${x[0]}"><b>${x[1]}</b></span>`).join(''), CARTAS = [['orbita', 'Órbita'], ['ceniza', 'Ceniza'], ['nudo', 'Nudo'], ['faro', 'Faro'], ['marea', 'Marea']];
  const TIRAS = {
    biblio: () => arte(...CARTAS), nexa: () => '<span class="anillo"></span><span class="bar"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>', academy: () => '<code><s>for</s> m <s>in</s> range(<q>1</q>, <q>5</q>):\n  print(<q>"★ "</q> * m)</code>', chats: () => '<span class="bu">¿Empezamos ya?</span><span class="bu yo">¡Sí!</span>',
    business: () => '<svg viewBox="0 0 300 80" preserveAspectRatio="none"><path d="M0 66C30 62 40 40 70 46S120 60 150 42 200 14 230 26 270 30 300 8"/></svg>', blogs: () => '<span class="ren"><i></i><i></i><i></i></span>' + arte(['ceniza', 'Mi blog']), videos: () => arte(['cielo', 'Mi cielo']) + '<span class="ren lin2"><i></i></span>',
  };
  const clave = h => /\/nexa\//.test(h) ? 'nexa' : /academy/.test(h) ? 'academy' : /chats/.test(h) ? 'chats' : /business/.test(h) ? 'business' : /blog/.test(h) ? 'blogs' : /v3=video/.test(h) ? 'videos' : 'biblio', EQ = { nexa: '.e-nexa .gran', academy: '.e-academy .cu', chats: '.e-chats .cu', business: '.e-business .cu', blogs: '.e-blogs .cu', videos: '.e-videos .cu', biblio: '.e-biblio .cu' };

  // ── Piezas ──
  const juegos = [];
  function arma(b, clase) {
    const tipo = b.matches('[data-pronto]') ? 'pronto' : /\/nexa\//.test(b.href) && clase !== 'sala' ? 'nexa' : 'web', chica = clase === 'tres' && tipo !== 'web', segunda = tipo === 'nexa';
    const el = nuevo('span', `juego p-${tipo}${chica ? ' chica' : ''}${segunda ? ' segunda' : ''}${tipo === 'pronto' ? ' cerrada' : ''}`); b.replaceWith(el); let det = $('small', b); det?.remove(); const nombre = b.textContent.trim(); b.textContent = ''; b.className = b.className.replace(/\b(pri|sec)\b/, '$1 bt');
    const j = { el, b, tipo, chica, segunda, s: 1, sala: el.closest('.sala'), x: 0, v: 0, fase: 0, clave: clave(b.href || '') }; j.luces = mudo('canvas', 'luces', b); j.hojas = mudo('span', 'hojas', b);
    const letra = nuevo('span', 'letra', b), tx = nuevo('span', 'tx', letra); tx.textContent = nombre; if (!det && clase === 'tres') { det = nuevo('small'); det.textContent = 'Sin instalar nada'; } letra.append(' '); const fin = nuevo('span', 'fin', letra); if (det) { det.className = 'det'; fin.append(det); } else el.classList.add('sola'); j.pide = mudo('span', 'pide', det ? fin : letra);
    b.draggable = false; j.letra = letra; el.append(b); el._j = j; juegos.push(j); oye(j); return j;
  }
  // Las medidas se toman una vez, con el botón quieto; nunca a mitad del gesto
  const DICE = { toca: ['Desliza, o toca otra vez', 'Toca otra vez'], suelta: ['Suelta para abrir', 'Suelta'] };
  function mide(j) {
    const W = j.el.clientWidth, H = j.el.clientHeight; if (!W) return; j.W = W; j.H = H; j.yo = H / 2; j.largo = j.tipo === 'pronto' ? 30 : Math.round(lim(W * .58, 60, 250)); j.L = j.largo; j.c = Math.round(Math.min(W * .17, 64));
    if (D) { j.n = Math.round(lim(W / 58, 3, 9)); j.w = W / j.n; j.el.style.setProperty('--w', j.w + 'px'); }
    { const q = x => x ? x.offsetWidth : 0; j.fin0 = j.letra.offsetLeft + Math.max(q($('.tx', j.letra)), q($('.det', j.letra))); } if (D) pliega(j); else { const c = j.luces; c.width = W * DPR; c.height = H * DPR; j.nx = Math.round(W / (W > 420 ? 8 : 7)); j.p = W / j.nx; j.ny = Math.ceil(H / j.p); j.y0 = (H - j.ny * j.p) / 2; } j.listo = true; j.hecha = D;
  }
  const textoPide = (j, t) => { for (const e of j.pides || [j.pide]) if (e.textContent !== t) e.textContent = t; }, pideTexto = (j, k) => { if (k) textoPide(j, DICE[k][+j.chica]); j.el.classList.toggle('pidiendo', !!k); };

  // ── Diseño 1 · Señal ──
  const VIO = '#6A22E8', CLA = '#8F5BFF', VER = '#C6F12D', TEN = '#4A2F9C';
  function pintaSenal(j, x) {
    const g = j.luces.getContext('2d'), { W, H, nx, ny, p, y0 } = j, a = x / j.largo, cerrada = j.tipo === 'pronto', sw = j.segunda ? W * .42 : W * .5, tope = j.fin0, f0 = cerrada ? -W : j.segunda ? -W * .2 : Math.max(W * .6, tope + sw * .14 + 8), fx = cerrada ? f0 : mez(f0, W * 1.5, lim(a, 0, 1.05)) + Math.min(0, a) * 30, viva = lim(a * 5), d = j.dedo, px = d ? d.x - d.rx : -1e3, py = d ? d.y - d.ry : 0, cap = { [VIO]: [], [CLA]: [], [VER]: [], [TEN]: [] };
    for (let c = 0; c < nx; c++) for (let f = 0; f < ny; f++) {
      const cx = (c + .5) * p, cy = y0 + (f + .5) * p, al = Math.abs(cy - H / 2), v = lim((fx - cx - al * .55) / sw + .5), fl = ((cx + al * 1.0 - j.fase) / p % 9 + 9) % 9, zona = cerrada ? 0 : lim((cx - Math.max(tope + 14, W - 130)) / 40) * (1 - v) * (1 - viva * .7), dd = Math.hypot(cx - px, cy - py), pun = d ? Math.exp(-dd * dd / 900) : 0;
      let r = .15 + .62 * suave(v) + pun * .24, k = v > .42 ? VIO : v > .1 ? CLA : TEN; if (cerrada) { r = .13 + .08 * Math.sin(c * .8 + f * 1.3 + x * .9) * lim(Math.abs(x) / 3); } if (zona > .1 && v < .5 && fl < 1.6) { r += .24 * zona; k = VER; } if (!cerrada && viva > .02 && v > .06 && v < .62) { k = VER; r += .1 * viva * Math.sin((v - .06) / .56 * 3.14); } if (pun > .3 && !cerrada && v < .9) k = VER; if (k === VER && cx < tope + 9) { k = v > .42 ? VIO : CLA; } cap[k].push(cx, cy, Math.min(r, .78) * p);
    }
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H); const M = 5.5, RE = 15, RI = RE - M + .5;   // el cuerpo va dentro, separado de la línea; las dos curvas comparten centro
    g.save(); g.beginPath(); g.roundRect(M, M, W - 2 * M, H - 2 * M, RI); g.clip(); g.fillStyle = cerrada ? '#0E0B18' : j.segunda ? '#120C26' : '#150B36'; g.fillRect(0, 0, W, H); for (const k in cap) { const q = cap[k]; if (!q.length) continue; g.fillStyle = k; g.beginPath(); for (let i = 0; i < q.length; i += 3) { const r = q[i + 2]; if (r > p * .69 && k === VIO) g.rect(q[i] - p / 2 - .3, q[i + 1] - p / 2 - .3, p + .6, p + .6); else { g.moveTo(q[i] + r, q[i + 1]); g.arc(q[i], q[i + 1], r, 0, 6.2832); } } g.fill(); } g.restore(); borde(g, j, W, H, RE, a, cerrada);
  }

  // La línea: una mitad por arriba y otra por abajo, de izquierda a derecha. Se encienden juntas, a la altura del dedo. La esquina de arriba queda abierta, como el aro, hasta que llegas
  function borde(g, j, W, H, R, a, cerrada) {
    const o = .75, x1 = W - o, y1 = H - o, h = H / 2, e = lim(a * 1.02), xe = o + 2 + (W - 2 * o - 2) * e, hueco = .42, c = [W - o - R, o + R];   // hueco: lo que falta de la curva a cada lado del punto
    const linea = (m, k) => { g.beginPath(); g.moveTo(o, h); g.lineTo(o, o + R); g.arc(o + R, o + R, R, Math.PI, Math.PI * 1.5); g.lineTo(x1 - R, o); g.arc(c[0], c[1], R, -Math.PI / 2, -Math.PI / 2 + k); g.moveTo(c[0] + Math.cos(-k) * R, c[1] + Math.sin(-k) * R); g.arc(c[0], c[1], R, -k, 0); g.lineTo(x1, h); g.moveTo(o, h); g.lineTo(o, y1 - R); g.arc(o + R, y1 - R, R, Math.PI, Math.PI / 2, true); g.lineTo(x1 - R, y1); g.arc(x1 - R, y1 - R, R, Math.PI / 2, 0, true); g.lineTo(x1, h); g.lineWidth = m; g.stroke(); };
    g.lineCap = 'butt'; if (cerrada) { g.setLineDash([1.5, 5]); g.strokeStyle = '#8D86A8'; linea(1.5, .78); g.setLineDash([]); return; }
    const k = mez(hueco * .55, .7855, suave(lim((a - .86) / .14))); g.strokeStyle = j.segunda ? '#7A63C4' : '#A98BFF'; linea(1.25, k); if (e > .002) { g.save(); g.beginPath(); g.rect(0, 0, xe, H); g.clip(); g.strokeStyle = VER; linea(2, k); g.restore(); for (const y of [o, y1]) if (xe > R && xe < x1 - R) { g.fillStyle = '#F6FFD0'; g.fillRect(xe - 9, y - 1.25, 9, 2.5); } }
    const s = 3.4 + 1.5 * suave(lim((a - .8) / .2)) + .5 * Math.sin(Math.min(1, e * 6) * Math.PI); g.fillStyle = VER; g.beginPath(); g.arc(c[0] + Math.SQRT1_2 * R, c[1] - Math.SQRT1_2 * R, s, 0, 6.2832); g.fill();
  }

  // ── Diseño 2 · Pantalla ──
  function pliega(j) {   // parte el botón en paneles iguales: por un lado el botón, por el otro un tramo de la interfaz
    const { W, n, w } = j; j.hojas.textContent = ''; j.pides = [j.pide]; j.giran = []; for (const q of ['alto', 'bajo']) { nuevo('span', 'via ' + q, j.hojas); } const junta = i => i <= 0 || i >= n ? 0 : i === 1 && !j.chica || i * w > j.fin0 + (D ? 4 : 0) ? 1.5 : 0;
    for (let i = 0; i < n; i++) { const h = nuevo('span', 'hoja', j.hojas), cara = nuevo('span', 'cara', h), dorso = nuevo('span', 'dorso', h); const ji = junta(i), jd = junta(i + 1); h.style.left = i * w + 'px'; h.style.width = w + 'px'; cara.style.inset = `0 ${jd || (i < n - 1 ? -.4 : 0)}px 0 ${ji}px`; dorso.style.inset = `0 ${jd}px 0 ${ji}px`; cara.classList.toggle('jd', !!jd || i === n - 1); cara.classList.toggle('ji', !!ji || i === 0); const t = j.letra.cloneNode(true); t.style.left = `calc(var(--tx) - ${i * w + ji}px)`; t.style.width = `calc(${W}px - var(--tx))`; cara.append(t); j.pides.push($('.pide', t)); const fl = nuevo('span', 'fl', cara); fl.style.left = W - i * w - ji - w / 2 - 18 + 'px'; fl.innerHTML = '<i></i><i></i><i></i>'; const u = nuevo('span', 'tira t-' + j.clave, dorso); u.style.width = W + 'px'; u.style.left = -i * w - ji + 'px'; u.innerHTML = j.tipo === 'pronto' ? '' : TIRAS[j.clave](); j.giran.push(h); }
  }
  function pintaPantalla(j, x, dt) {   // cada panel persigue su ángulo con un tope de velocidad: aunque el dedo vaya muy rápido, se ve girar
    if (!j.giran) return false; let falta = false; const { w, W } = j, a = x / j.largo; if (j.tipo !== 'pronto') j.hojas.style.setProperty('--e', lim(a * 1.02).toFixed(4)); const F0 = j.chica ? 0 : w, F = F0 + lim(a, -.03, 1.02) * (W - F0 + w * 1.5), cerrada = j.tipo === 'pronto';
    j.giran.forEach((h, i) => { const t = cerrada ? .5 * lim(x / 30 - i * .08, 0, .22) : i === 0 && !j.chica ? 1 - lim(-a * 2, 0, .2) : suave(lim((F - i * w) / (w * 1.45))), meta = t * 180, de = h._g ?? meta, tope = 900 * dt, dif = (meta - de) * (1 - Math.exp(-dt * 26)); let g = de + lim(dif, -tope, tope); if (calma() || Math.abs(meta - g) < .2) g = meta; else falta = true; if (h._g === g) return; h._g = g; const u = g / 180; h.style.transform = `translate3d(0,0,${(Math.sin(u * Math.PI) * w * .42).toFixed(2)}px) rotateY(${(-g).toFixed(2)}deg)`; h.style.setProperty('--s', (Math.sin(u * Math.PI) * .55).toFixed(3)); }); return falta;
  }

  // ── Entrar. El enlace ya salió: nada lo espera ──
  const telon = mudo('div', 'telon', document.body), paso = mudo('div', 'paso', document.body), contra = nuevo('div', '', paso), pag = nuevo('div', 'pag', contra), ent = { j: null, e: 0, a: 0, t0: 0, de: 0 }, EN = 1100, SALE = 650;
  function pagina(k) { if (pag.dataset.k === k) return; pag.dataset.k = k; pag.innerHTML = '<div class="pb"></div><div class="pc"><div class="eq ve pq"></div><div class="pm"></div></div>'; $('.pb', pag).append($('.marca svg').cloneNode(true)); const t = $(EQ[k]); if (t) $('.pq', pag).append(t.cloneNode(true)); $('.pm', pag).innerHTML = arte(...CARTAS, ['eco', 'Eco'], ['cielo', 'Cielo'], ['orbita', 'Órbita 2'], ['ceniza', 'Ceniza 2']); }
  function entra(j) {
    if (calma() || j.tipo === 'pronto') return; const r = caja(j.el); Object.assign(ent, { j, a: 1, t0: ahora(), de: 0, e: 0, r, W: paso.offsetWidth, H: paso.offsetHeight, d: D, x0: j.x }); raiz.classList.add('entrando');
    if (D) { pagina(j.clave); pag.style.width = ent.W + 'px'; pag.style.height = ent.H + 'px'; } else { raiz.classList.add('senal'); window.__casa?.abreSenal(r.left + r.width * .8, r.top + r.height / 2, j.clave === 'nexa'); }
  }
  const cubre = (e, x0, y0, x1, y1, a) => { const sx = (x1 - x0) / a.W, sy = (y1 - y0) / a.H; e.style.transform = `translate3d(${x0.toFixed(2)}px,${y0.toFixed(2)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})`; return [sx, sy]; };   // solo se mueven capas: la caja crece y lo de adentro se corrige
  function cierra() { paso.style.visibility = 'hidden'; raiz.classList.remove('entrando', 'senal'); ent.j = null; }
  function pintaEntrada() {
    const a = ent; if (!a.j) return false; if (!a.a) raiz.classList.remove('entrando'); const t = lim((ahora() - a.t0) / (a.a ? EN : SALE)); a.e = a.a ? t : a.de * (1 - t); if (!a.a && t >= 1) { cierra(); return false; } if (!a.d) return t < 1;
    const r = a.r, g = curva(lim((a.e - .1) / .9)), x0 = mez(r.left, 0, g), x1 = mez(r.right, a.W, g), y0 = mez(r.top, 0, g), y1 = mez(r.bottom, a.H, g), [sx, sy] = cubre(paso, x0, y0, x1, y1, a), rd = 10 * (1 - g), k0 = r.width / a.W, s = mez(k0, 1, g), cy = mez(r.top + r.height / 2, a.H * .3, g); paso.style.visibility = 'visible'; paso.style.opacity = suave(lim(a.e / .16)).toFixed(3); paso.style.borderRadius = `${(rd / sx).toFixed(1)}px / ${(rd / sy).toFixed(1)}px`;
    contra.style.transform = `scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})`; pag.style.transform = `translate3d(0,${(cy - a.H * .3 * s - y0).toFixed(2)}px,0) scale(${s.toFixed(5)})`; return t < 1;
  }

  let pasa = false, ultimo = 0; const clic = j => { pasa = true; j.b.click(); pasa = false; };
  function abre(j) { j.abierto = ahora(); vibra(16); pideTexto(j); entra(j); clic(j); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), calma() ? 500 : 2200); pide(); }
  function limpia(j, ya) { clearTimeout(j.fin); j.dedo = null; j.ense = 0; pideTexto(j); if (ent.j === j) { if (!ent.d) window.__casa?.cierraSenal(ya); if (ya) cierra(); else { ent.de = ent.e; ent.a = 0; ent.t0 = ahora(); } } j.abierto = 0; if (ya) j.x = j.v = 0; pide(); }
  addEventListener('pageshow', e => { if (e.persisted) juegos.forEach(j => limpia(j, true)); }); document.addEventListener('visibilitychange', () => { if (document.hidden) juegos.forEach(j => j.abierto && limpia(j, true)); else pide(); });

  // ── El dedo ──
  function toque(j) {
    if (j.tipo === 'pronto') { j.v = 190; return clic(j); } if (j.ense && ahora() - j.ense < 3400) { j.ense = 0; return abre(j); }
    juegos.forEach(q => { q.ense = 0; }); j.ense = ahora(); pideTexto(j, 'toca'); clearTimeout(j.diceT); j.diceT = setTimeout(() => !j.dedo && pideTexto(j), 3200); if (!calma()) j.v = j.largo * 1.6;
  }
  function oye(j) {
    const { el } = j, tope = j.tipo === 'pronto';
    el.addEventListener('pointerdown', e => {
      if (e.button || j.dedo || j.abierto) return; e.stopPropagation(); ultimo = ahora(); if (!j.listo) mide(j); const r = caja(el);
      j.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, rx: r.left, ry: r.top, t: e.timeStamp, vx: 0, lejos: 0, desde: j.x, quita: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* dedo de prueba */ } if (D && j.tipo !== 'pronto') pagina(j.clave); pide();
    });
    el.addEventListener('pointermove', e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; const dt = Math.max(1, e.timeStamp - d.t), k = Math.min(1, dt / 36);
      if (!d.lejos) d.quita = -(e.clientX - d.x0);   // el celular retiene los primeros píxeles del gesto: se recuperan poco a poco, sin salto
      d.vx += ((e.clientX - d.x) / dt - d.vx) * k; d.x = e.clientX; d.y = e.clientY; d.t = e.timeStamp; d.lejos = Math.max(d.lejos, Math.hypot(d.x - d.x0, d.y - d.y0), .1); pide();
    });
    const fin = ok => e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; ultimo = ahora(); j.dedo = null; j.arm = false; if (e.timeStamp - d.t > 80) d.vx = 0; if (ok && d.lejos < 8) { toque(j); return pide(); } pideTexto(j);
      const r = d.desde + d.x - d.x0, p = r / j.largo; j.v = lim(d.vx, -2.4, 2.4) * 1000; if (tope) { j.v = 0; if (ok && Math.abs(r) > 14) { vibra(8); clic(j); } } else if (ok && (p > .62 && d.vx > -.25 || p > .22 && d.vx > .5)) abre(j); pide();
    };
    el.addEventListener('pointerup', fin(true)); el.addEventListener('pointercancel', fin(false));
    el.addEventListener('click', e => {   // el dedo ya decidió: aquí solo pasan el teclado, el lector de pantalla y lo que abre el propio gesto
      if (pasa) return; if (ahora() - ultimo < 700) { e.preventDefault(); e.stopPropagation(); return; } if (!tope && !calma() && !e.ctrlKey && !e.metaKey) { if (!j.listo) mide(j); j.abierto = ahora(); entra(j); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), 2200); pide(); }
    }, true);
    el.addEventListener('contextmenu', e => { if (ahora() - ultimo < 1500 && e.pointerType !== 'mouse') e.preventDefault(); }); el.addEventListener('dragstart', e => e.preventDefault());
    const mira = o => { j.sobre = o; pide(); }; el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') mira(true); }); el.addEventListener('pointerleave', () => mira(false)); el.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) mira(true); }); el.addEventListener('focusout', () => mira(false));
  }

  // ── Movimiento: sigue el dedo exacto, se asienta al final y vuelve solo si te arrepientes ──
  function mueve(j, dt) {
    const d = j.dedo, L = j.largo; let { x, v } = j; j.fase += dt * 26;
    if (d) {
      d.quita *= Math.exp(-dt * 11); let r = d.desde + d.x - d.x0 + d.quita; if (d.lejos < .1) r = x; const a = r / L; if (j.tipo === 'pronto') r = 9 * Math.tanh(r / 60); else if (r < 0) r = -8 * (1 - Math.exp(r / 20)); else if (a > 1) r = L + 6 * (1 - Math.exp(-(a - 1) * L / 40)); else if (a > .8) r = L * mez(a, 1, suave(lim((a - .8) / .2)));
      v = (r - x) / Math.max(dt, .001); x = r; const arm = j.tipo !== 'pronto' && x >= L * .985; if (arm && !j.arm) { j.armT = ahora(); vibra(10); } j.arm = arm; if (arm && ahora() - j.armT > 380) pideTexto(j, 'suelta'); else if (!arm && d.lejos > 8) pideTexto(j);
    } else if (j.abierto) { x += (L * 1.05 - x) * (1 - Math.exp(-dt * 14)); v = 0; }
    else {
      const m = j.sobre && j.tipo !== 'pronto' ? L * .1 : 0, ensena = j.ense && ahora() - j.ense < 460; if (calma()) { x = m; v = 0; } else if (ensena) [x, v] = resorte(x, v, L * .42, 110, 19, dt); else [x, v] = resorte(x, v, m, 120, 20, dt); if (x > L * 1.02 && v > 0) { x = L * 1.02; v = 0; }
      if (Math.abs(v) < 2 && Math.abs(x - m) < .15 && !ensena) { x = m; v = 0; j.x = x; j.v = 0; return !!pinta(j, x, dt); }
    }
    j.x = x; j.v = v; pinta(j, x, dt); return true;
  }
  const pinta = (j, x, dt) => D ? pintaPantalla(j, x, dt) : pintaSenal(j, x);

  // ── Un solo reloj: trabaja mientras algo se mueve y se apaga en reposo ──
  let pedido = 0, antes = 0; const pide = () => { pedido ||= requestAnimationFrame(late); }, visible = j => j.ve && !document.hidden && (!j.sala || j.sala.classList.contains('ve')) && (!casa.contains(j.el) || casa.style.opacity === '' || +casa.style.opacity > 0);
  function late(t) {
    pedido = 0; const dt = antes ? lim((t - antes) / 1000, .001, .1) : 1 / 60; antes = t; let sigue = pintaEntrada();
    for (const j of juegos) { if (!j.listo || j.hecha !== D) { j.listo = false; mide(j); j.pintada = false; } if (!j.W || !visible(j) && !j.abierto && j.pintada) continue; if (mueve(j, dt)) sigue = true; j.pintada = true; } if (sigue) pide(); else antes = 0;
  }
  const mira = new IntersectionObserver(es => { es.forEach(e => { e.target._j.ve = e.isIntersecting; }); pide(); }), talla = new ResizeObserver(es => { es.forEach(e => { const j = e.target._j; if (!j.dedo && !j.abierto) { j.listo = j.pintada = false; } }); pide(); });
  todos('.tres .pri,.tres .sec').forEach(b => arma(b, 'tres')); todos('.puertas3 li,.fila,.texto .sala').forEach(p => { const b = $('.pri,.sec', p); if (!b || b.closest('.juego')) return; const s = nuevo('span', 'cajon'); b.replaceWith(s); s.append(b); arma(b, p.matches('li') ? 'final' : 'sala'); });
  juegos.forEach(j => { mira.observe(j.el); talla.observe(j.el); if (j.sala) new MutationObserver(pide).observe(j.sala, { attributes: true, attributeFilter: ['class'] }); }); for (const e of [casa, raiz]) new MutationObserver(pide).observe(e, { attributes: true, attributeFilter: ['class'] }); document.fonts?.ready.then(() => { juegos.forEach(j => { j.listo = false; }); pide(); });
  setInterval(() => { if (calma() || document.hidden || ent.j) return; const q = juegos.find(j => visible(j) && j.tipo !== 'pronto' && !j.dedo && !j.abierto && !j.sobre && !j.v && Math.abs(j.x) < 1); if (q) { q.v = q.largo * 2.2; pide(); } }, 4800);   // en reposo, avanza un poco de vez en cuando

  // ── Selector: solo en el prototipo ──
  const N = ['Señal', 'Pantalla'], prueba = nuevo('button', 'probador', document.body), cartel = nuevo('div', 'cartel', document.body); prueba.type = 'button'; cartel.setAttribute('role', 'status'); let tc = 0;
  function pon(i, dilo) {
    if (raiz.dataset.b) juegos.forEach(j => limpia(j, true)); D = i; raiz.dataset.b = i + 1; try { localStorage.setItem('boton', i); } catch { /* sin guardar */ } prueba.innerHTML = `<span>Botón ${i + 1}</span><u aria-hidden="true">${N.map((_, k) => `<s${k === i ? ' class="ve"' : ''}></s>`).join('')}</u>`; prueba.setAttribute('aria-label', `Botón ${i + 1}, ${N[i]}. Tocar para probar el otro diseño`);
    pide(); if (dilo) { cartel.textContent = `${i + 1}. ${N[i]}`; cartel.classList.add('ve'); clearTimeout(tc); tc = setTimeout(() => cartel.classList.remove('ve'), 1200); }
  }
  addEventListener('scroll', () => prueba.classList.toggle('lejos', scrollY > innerHeight * .4), { passive: true });
  let ini = 0; try { ini = +localStorage.getItem('boton') || 0; } catch { /* sin guardar */ } prueba.onclick = () => pon((D + 1) % N.length, true); pon(ini % N.length); window.__gestos = { pon, juegos, cam: ent };
})();
