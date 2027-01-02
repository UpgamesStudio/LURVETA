// Los botones de la home se deslizan: una sola luz que se lleva hacia donde quieres ir. Dos vestidos para probar: 1 Hilo de luz · 2 Cristal grabado.
// Debajo siguen los enlaces de siempre: teclado y lector de pantalla abren directo. Un toque enseña el gesto y un segundo toque abre. El selector es solo del prototipo.
(() => {
  'use strict';
  const raiz = document.documentElement, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, t) => a + (b - a) * t, suave = x => x * x * (3 - 2 * x);
  const calma = () => raiz.classList.contains('quieto'), ahora = () => performance.now(), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }, modo = () => +raiz.dataset.b, caja = e => e.getBoundingClientRect();
  const casa = $('#casa'), ventana = $('.ventana'), ambiente = $('.ambiente'), velo = $('.casa .velo'), pc = matchMedia('(min-width:64rem)'), esDia = j => j.casa && casa.classList.contains('dia');
  const resorte = (x, v, meta, k, c, dt) => { const n = Math.ceil(dt / .006), h = dt / n; for (let i = 0; i < n; i++) { v += (k * (meta - x) - c * v) * h; x += v * h; } return [x, v]; };   // pasos cortos: se mueve igual a 120 que a 20 cuadros

  // ── Piezas ──
  const juegos = [], M = 34;
  function arma(el, bs) {
    el.classList.add('juego', bs.length > 1 ? 'trio' : 'uno'); const capa = (t, c, p = el) => { const e = nuevo(t, c, p); e.setAttribute('aria-hidden', 'true'); return e; };
    const j = { el, uno: bs.length === 1, casa: casa.contains(el), sala: el.closest('.sala'), zona: el.closest('.casa,.estancia,.noche'), x: 0, v: 0, dy: 0, vy: 0, on: 0, fase: 0, a: 0, apoyo: 0, pulso: 0 };
    j.ops = bs.map(b => {
      $('i', b)?.remove(); const det = $('small', b), tx = nuevo('span', 'tx'); det?.remove(); tx.textContent = b.textContent.trim(); b.textContent = ''; b.append(tx); const tipo = b.matches('[data-pronto]') ? 'pronto' : /\/nexa\//.test(b.href) ? 'nexa' : 'web', o = { b, tx, tipo };
      if (det) { det.className = 'det'; b.append(' ', det); } else if (!j.uno) capa('small', 'det', b).textContent = 'Sin instalar nada';
      o.lit = capa('span', 'lit', b); o.lit.textContent = tx.textContent; b.classList.add('bt'); b.draggable = false; b.dataset.tipo = tipo; return o;
    });
    j.pide = capa('span', 'pide'); j.vidrio = capa('span', 'vidrio'); j.vidrio.innerHTML = '<i class="foco"></i><i class="foco nexa"></i><i class="filo"><b></b></i><svg viewBox="0 0 40 20"><path class="izq" d="M9 5l-5 5 5 5"/><path class="der" d="M31 5l5 5-5 5"/></svg>'; j.foco = todos('.foco', j.vidrio); j.filo = $('.filo b', j.vidrio); j.fle = $('svg', j.vidrio); j.gota = capa('span', 'gota');
    j.lienzo = capa('canvas', 'hebra'); j.cx = j.lienzo.getContext('2d'); el._j = j; juegos.push(j); oye(j); return j;
  }
  // Las medidas se toman una vez, con la pieza quieta; nunca a mitad del gesto
  function mide(j) {
    const r = j.el, W = r.clientWidth, g = getComputedStyle(r), rem = parseFloat(getComputedStyle(raiz).fontSize), px = n => parseFloat(g.getPropertyValue(n)) * rem; if (!W) return; const A = modo() === 1; j.W = W; j.rem = rem; j.hp = px('--hp'); j.yo = A ? j.hp + px('--hl') / 2 : j.hp; j.c = j.uno ? (A ? 26 : 24) : W / 2;
    const solo = j.uno && j.ops[0].tipo; j.Ld = W - j.c - (A ? (solo === 'nexa' ? 10 : 23.5) : 18); j.Li = j.c - (A ? 10 : 18); j.L = j.Ld; j.alto = r.offsetHeight; for (const o of j.ops) { o.x0 = o.b.offsetLeft + o.tx.offsetLeft; } j.listo = modo();
  }
  const largo = j => j.x < 0 ? j.Li : j.Ld, destino = (j, x = j.x) => j.uno ? j.ops[0] : j.ops.find(o => o.tipo === (x < 0 ? 'nexa' : 'web'));

  // ── La luz y la cámara. Todo se mueve con transform y opacity: no se vuelve a pintar la página ──
  const brillos = [nuevo('div', 'brillo'), nuevo('div', 'brillo')]; brillos.forEach(b => { b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i></i><i class="nexa"></i>'; }); $('.luz').after(brillos[0]); velo.after(brillos[1]);
  const sombra = nuevo('div', 'sala-nexa'), cuadroN = nuevo('img', 'cuadro-nexa'); sombra.setAttribute('aria-hidden', 'true'); cuadroN.alt = ''; ambiente.after(sombra); ventana.append(cuadroN); const traeNexa = () => { if (!cuadroN.src || cuadroN.dataset.pc !== String(pc.matches)) { cuadroN.dataset.pc = pc.matches; cuadroN.src = `m/${pc.matches ? 'd' : 'n'}-ia.webp`; } };
  const luz = { f: 0, meta: 0, x: 0, y: 0, n: 0 }, cam = { k: 0, meta: 0, x: 0, y: 0, e: 0, t0: 0, de: 0, a: 0, j: null, nexa: false }, EN = 1150, SALE = 800, curva = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function entra(j, o) { if (calma()) return; cam.j = j; cam.nexa = o.tipo === 'nexa' && j.casa && !j.uno; if (cam.nexa) traeNexa(); cam.de = cam.e; cam.a = 1; cam.t0 = ahora(); const z = j.zona; z.classList.add('va'); raiz.classList.add('entrando'); if (!j.casa) { const e = $('.escena,.agua', z), r = caja(e); cam.el = e; cam.dx = innerWidth / 2 - r.left - r.width / 2; cam.dy2 = innerHeight * .46 - r.top - r.height / 2; } }
  function vuelve(ya) { if (!cam.j) return; cam.j.zona.classList.remove('va'); raiz.classList.remove('entrando'); cam.de = ya ? 0 : cam.e; cam.a = 0; cam.t0 = ahora(); if (ya) cam.e = 0; }
  function ambienta(dt) {
    const s = 1 - Math.exp(-dt * 13); luz.f += (luz.meta - luz.f) * s; if (Math.abs(luz.meta - luz.f) < .004) luz.f = luz.meta; cam.k += (cam.meta - cam.k) * (1 - Math.exp(-dt * 9)); if (Math.abs(cam.meta - cam.k) < .002) cam.k = cam.meta;
    for (const b of brillos) { b.style.visibility = luz.f ? 'visible' : 'hidden'; if (!luz.f) continue; b.style.transform = `translate3d(${luz.x.toFixed(1)}px,${luz.y.toFixed(1)}px,0)`; const F = luz.f * (1 - lim(cam.e * 1.6)); b.children[0].style.opacity = F * (1 - luz.n); b.children[1].style.opacity = F * luz.n; }
    let anda = luz.f !== luz.meta || cam.k !== cam.meta; if (cam.j) { const t = lim((ahora() - cam.t0) / (cam.a ? EN : SALE)); cam.e = mez(cam.de, cam.a, curva(t)); if (t < 1) anda = true; }
    const e = cam.e, j = cam.j; if (j && !j.casa) { const q = cam.el.matches('.agua') ? 1 : .7; cam.el.style.scale = e ? 1 + e * (q === 1 ? .5 : .7) : ''; cam.el.style.translate = e ? `${cam.dx * e * q}px ${cam.dy2 * e * q}px` : ''; }
    const en = j && j.casa ? e : 0, W = casa.clientWidth, H = casa.clientHeight, [fx, fy] = pc.matches ? [.71, .55] : j && (j.uno || cam.nexa) ? [.5, .33] : [.435, .27], k = (1 + .045 * cam.k) * (1 + (pc.matches ? 1.05 : 1.35) * en), X = mez(cam.x, W * fx, lim(en * 3)), Y = mez(cam.y, H * fy, lim(en * 3));
    for (const q of [ventana, ambiente]) { if (k === 1) { q.style.scale = q.style.translate = ''; continue; } const oy = q === ventana ? 0 : q.offsetHeight / 2; q.style.scale = k.toFixed(5); q.style.translate = `${((1 - k) * (X - q.offsetLeft - q.offsetWidth / 2) + (W / 2 - W * fx) * en).toFixed(2)}px ${((1 - k) * (Y - q.offsetTop - oy) + (H * .46 - H * fy) * en).toFixed(2)}px`; }
    velo.style.opacity = en ? 1 - .9 * en : ''; cuadroN.style.opacity = cam.nexa ? suave(lim(e * 2.6)) : 0; sombra.style.opacity = cam.nexa ? suave(lim(e * 2.6)) : 0;
    if (j && !cam.a && !e) { cam.j = null; cam.nexa = false; } return anda;
  }
  function acompana(j, f) { const r = caja(j.el), a = Math.abs(j.a); luz.meta = calma() ? 0 : f * (.3 + .7 * a); luz.x = r.left + j.c + j.x; luz.y = r.top + j.yo; luz.n = lim(.5 - j.a * 2.5); if (j.uno) luz.n = j.ops[0].tipo === 'nexa' ? 1 : 0; cam.meta = j.casa && !calma() ? f * a : 0; const c = caja(casa); cam.x = luz.x - c.left + j.a * innerWidth * .12; cam.y = c.height * .4; }

  // ── Abrir: el enlace sale en el mismo instante en que sueltas; la cámara entra a la casa mientras carga ──
  let pasa = false, enUso = false, ultimo = 0; try { enUso = !!localStorage.getItem('gesto-sabe'); } catch { /* sin guardar */ }
  const clic = o => { pasa = true; o.b.click(); pasa = false; };
  function abre(j, s) { const o = destino(j, s); j.abierto = ahora(); j.meta = s * (s < 0 ? j.Li : j.Ld); vibra(16); pideTexto(j, ''); entra(j, o); enUso = true; try { localStorage.setItem('gesto-sabe', 1); } catch { /* sin guardar */ } clic(o); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), calma() ? 500 : 1700); pide(); }
  function limpia(j, ya) { clearTimeout(j.fin); j.abierto = 0; j.dedo = null; j.meta = 0; j.ops.forEach(o => { o.ense = 0; }); pideTexto(j, ''); luz.meta = cam.meta = 0; if (cam.j === j) vuelve(ya); if (ya) { j.x = j.v = j.dy = j.vy = j.on = 0; luz.f = cam.k = 0; } pide(); }
  addEventListener('pageshow', e => { if (e.persisted) juegos.forEach(j => limpia(j, true)); }); document.addEventListener('visibilitychange', () => { if (document.hidden) juegos.forEach(j => j.abierto && limpia(j, true)); else pide(); });
  function pideTexto(j, t) { if (t && j.pide.textContent !== t) j.pide.textContent = t; j.el.classList.toggle('pidiendo', !!t); }

  // ── El dedo ──
  const cual = (j, x, y) => { let m = null, d = 1e9; for (const o of j.ops) { const r = caja(o.b), a = Math.max(r.left - x, 0, x - r.right), b = Math.max(r.top - y, 0, y - r.bottom), q = a * a + b * b; if (q < d) { d = q; m = o; } } return m; };
  function toque(j, o) {
    if (o.tipo === 'pronto') { if (j.uno) j.v = 150; return clic(o); } if (o.ense && ahora() - o.ense < 3400) { o.ense = 0; return abre(j, o.tipo === 'nexa' && !j.uno ? -1 : 1); }
    j.ops.forEach(q => { q.ense = 0; }); o.ense = ahora(); pideTexto(j, 'Desliza, o toca otra vez'); clearTimeout(j.diceT); j.diceT = setTimeout(() => !j.dedo && pideTexto(j, ''), 3200); if (!calma()) { j.v = (o.tipo === 'nexa' && !j.uno ? -1 : 1) * 520; j.on = 3.5; }
  }
  function oye(j) {
    const { el } = j, tope = j.uno && j.ops[0].tipo === 'pronto';
    el.addEventListener('pointerdown', e => {
      if (e.button || j.dedo || j.abierto) return; e.stopPropagation(); ultimo = ahora(); if (j.listo !== modo()) mide(j); const o = cual(j, e.clientX, e.clientY);
      j.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, lejos: 0, o, desde: j.x, quita: 0, fijo: o.tipo === 'pronto' && !j.uno, tope }; try { el.setPointerCapture(e.pointerId); } catch { /* dedo de prueba */ } if (!j.uno && j.casa) traeNexa(); pide();
    });
    el.addEventListener('pointermove', e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; const dt = Math.max(1, e.timeStamp - d.t), k = Math.min(1, dt / 36);
      if (!d.lejos) d.quita = -(e.clientX - d.x0);   // el celular retiene los primeros píxeles del gesto: se recuperan poco a poco, sin salto
      d.vx += ((e.clientX - d.x) / dt - d.vx) * k; d.x = e.clientX; d.y = e.clientY; d.t = e.timeStamp; d.lejos = Math.max(d.lejos, Math.hypot(d.x - d.x0, d.y - d.y0), .1); pide();
    });
    const fin = ok => e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; ultimo = ahora(); j.dedo = null; if (e.timeStamp - d.t > 80) d.vx = 0; luz.meta = cam.meta = 0; j.arm = false; if (ok && d.lejos < 8) { toque(j, d.o); return pide(); } pideTexto(j, ''); if (d.fijo) return pide();
      const r = d.desde + d.x - d.x0, s = Math.sign(r) || 1, p = Math.abs(r) / (r < 0 ? j.Li : j.Ld), v = d.vx * s; j.v = lim(d.vx, -2.4, 2.4) * 1000; j.on = Math.min(7, Math.abs(j.dy) * .8 + Math.abs(j.v) * .002 + 1.5);
      if (d.tope) { j.v = 0; if (ok && r > 14) { vibra(8); clic(j.ops[0]); } } else if (ok && !(j.uno && r < 0) && (p > .5 && v > -.25 || p > .16 && v > .5)) { ultimo = ahora(); return abre(j, s); } pide();
    };
    el.addEventListener('pointerup', fin(true)); el.addEventListener('pointercancel', fin(false));
    el.addEventListener('click', e => {   // el dedo ya decidió: aquí solo pasan el teclado, el lector de pantalla y lo que abre el propio gesto
      if (pasa) return; if (ahora() - ultimo < 700) { e.preventDefault(); e.stopPropagation(); return; } const o = j.ops.find(q => q.b.contains(e.target)); if (o && o.tipo !== 'pronto' && !calma() && !e.ctrlKey && !e.metaKey) { entra(j, o); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), 1700); pide(); }
    }, true);
    el.addEventListener('contextmenu', e => { if (ahora() - ultimo < 1500 && e.pointerType !== 'mouse') e.preventDefault(); }); el.addEventListener('dragstart', e => e.preventDefault());
    const mira = o => { j.sobre = o; pide(); }; el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') mira(j.ops.find(q => q.b.contains(e.target)) || null); }); el.addEventListener('pointerleave', () => mira(null)); el.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) mira(j.ops.find(q => q.b === e.target)); }); el.addEventListener('focusout', () => mira(null));
  }

  // ── Movimiento: una sola posición continua de un extremo al otro. Todo lo demás sale de ella ──
  function mueve(j, dt) {
    const d = j.dedo, q = calma();
    if (d && !d.fijo) {
      d.quita *= Math.exp(-dt * 11); let r = d.desde + d.x - d.x0 + d.quita; const L = r < 0 ? j.Li : j.Ld, s = Math.sign(r), a = Math.abs(r) / L;
      if (d.tope) r = r > 0 ? 30 * (1 - Math.exp(-r / 70)) : 0; else if (j.uno && r < 0) r = -7 * (1 - Math.exp(r / 40)); else if (a > 1) r = s * (L + 5 * (1 - Math.exp(-(a - 1) * L / 40))); else if (a > .78) r = s * L * mez(a, 1, suave(lim((a - .78) / .2)));
      j.v = (r - j.x) / Math.max(dt, .001); j.x = r; j.dy += (Math.tanh((d.y - d.y0) / 70) * (j.uno ? 8 : 12) * lim(d.lejos / 20) - j.dy) * (1 - Math.exp(-dt * 26)); j.vy = 0; j.on += (Math.min(2, Math.abs(j.v) * .0016) - j.on) * (1 - Math.exp(-dt * 10));
      const arm = !d.tope && Math.abs(j.x) >= L * .985; if (arm && !j.arm) { j.armT = ahora(); vibra(10); } j.arm = arm; if (arm && ahora() - j.armT > 420) pideTexto(j, 'Suelta para abrir'); else if (!arm && d.lejos > 8) pideTexto(j, '');
    } else {
      const m = j.abierto ? j.meta || 0 : j.sobre && j.sobre.tipo !== 'pronto' && !d ? (j.sobre.tipo === 'nexa' && !j.uno ? -7 : 7) : 0;
      if (q && !j.abierto) { j.x = m; j.v = 0; } else [j.x, j.v] = j.abierto ? resorte(j.x, j.v, m, 260, 32, dt) : resorte(j.x, j.v, m, 150, 17, dt); if (j.abierto && (j.x - m) * Math.sign(m) > 0) { j.x = m; j.v = 0; } if (j.uno && j.x < -7) { j.x = -7; j.v = Math.abs(j.v) * .2; }
      [j.dy, j.vy] = resorte(j.dy, j.vy, 0, 420, 16, dt); j.on *= Math.exp(-dt * 3.4);
    }
    let vivas = false; j.fase += dt * 62; j.a = lim(j.x / largo(j), -1, 1); const f = Math.abs(j.a), b = j.abierto ? 1 : 0; j.giro = (j.giro || 0) + (b - (j.giro || 0)) * (1 - Math.exp(-dt * 11)); for (const o of j.ops) { const mia = j.uno ? 1 : o.tipo === 'web' ? lim(.5 + j.a * 2.2) : o.tipo === 'nexa' ? lim(.5 - j.a * 2.2) : 0, otro = j.uno ? 0 : 1 - suave(mia < .5 ? mia * 2 : 1); const va = o.tipo === 'pronto' && !j.uno ? 1 - .5 * suave(lim(f * 1.5)) : 1 - otro * .58 * suave(lim(f * 1.5)); o.op = (o.op ?? 1) + (va - (o.op ?? 1)) * (1 - Math.exp(-dt * 15)); if (Math.abs(va - o.op) < .004) o.op = va; else vivas = true; o.b.style.opacity = o.op.toFixed(3); }
    if ((d && !d.fijo && !d.tope) || j.abierto) acompana(j, 1); const quieto = Math.abs(j.v) < 3 && Math.abs(j.vy) < 3 && Math.abs(j.dy) < .1 && j.on < .06 && !vivas && !d && Math.abs(j.x - (j.abierto ? j.meta : j.sobre ? j.x : 0)) < .1 && Math.abs(b - j.giro) < .01; if (quieto) { j.on = j.dy = j.v = 0; } return !quieto;
  }

  // ═══ 1 · Hilo de luz ═══
  const halo = [[242, 166, 90], [141, 152, 255], [217, 101, 27]].map(c => { const l = document.createElement('canvas'); l.width = l.height = 128; const x = l.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, .62], [.16, .4], [.4, .13], [.7, .03], [1, 0]].forEach(([p, a]) => g.addColorStop(p, `rgba(${c},${a})`)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return l; });
  function hilo(j, t) {
    const l = j.lienzo, k = Math.min(devicePixelRatio || 1, 2.5), W = j.W + 2 * M, H = 2 * (M + 14), cx = j.cx; if (l._w !== W || l._k !== k) { l._w = W; l._k = k; l.width = W * k; l.height = H * k; l.style.width = W + 'px'; l.style.height = H + 'px'; } const arriba = (j.yo - H / 2) + 'px'; if (l.style.top !== arriba) l.style.top = arriba;
    cx.setTransform(k, 0, 0, k, 0, 0); cx.clearRect(0, 0, W, H); cx.translate(M, H / 2); const dia = esDia(j), solo = j.uno && j.ops[0].tipo, a = Math.abs(j.a), nx = j.uno ? (solo === 'nexa' ? a : 0) : lim(-j.a * 1.4), base = dia ? [58, 28, 14] : [247, 241, 232], lit = (dia ? [190, 74, 18] : [255, 214, 160]).map((c, i) => mez(c, (dia ? [64, 74, 168] : [196, 203, 255])[i], nx));
    const xa = j.uno ? 0 : 19, xb = j.W - 19 - (solo === 'pronto' ? 0 : 0), dx = j.c + j.x, Lh = xb - xa, onda = x => { const s = (x - xa) / Lh; return j.on * (Math.sin(Math.PI * s) * Math.sin(j.fase) * .7 + Math.sin(2 * Math.PI * s) * Math.sin(j.fase * 1.93) * .4); }, yEn = x => { const f = x < dx ? (x - xa) / Math.max(1, dx - xa) : (xb - x) / Math.max(1, xb - dx); return j.dy * Math.pow(lim(f), 1.12) + onda(x); };
    const u = j.pulso ? (ahora() - j.pulso) / 1500 : 2, rayo = u < 1 ? Math.sin(Math.PI * u) : 0, ax = lim(a * 1.1), R0 = 30 + 120 * ax, N = Math.ceil(Lh / 5); let x1 = xa, y1 = yEn(xa); cx.lineCap = 'butt';
    for (let i = 1; i <= N; i++) {
      const x2 = xa + Lh * i / N, y2 = yEn(x2), x = (x1 + x2) / 2, d = Math.abs(x - dx), cerca = Math.exp(-(d * d) / (R0 * R0)), estela = (x - j.c) * (dx - x) > 0 ? ax * .85 : 0; let p = Math.max(cerca, estela); if (rayo) { const q1 = j.c + (xb - j.c) * u, q2 = j.c - (j.c - xa) * u, e = Math.min(Math.abs(x - q1), j.uno ? 1e9 : Math.abs(x - q2)); p = Math.max(p, rayo * .8 * Math.exp(-e * e / 700)); } p = Math.max(p, j.giro * .9);
      const fin = j.uno ? lim(x / 26) : 1; if (solo === 'pronto' && i % 2) { x1 = x2; y1 = y2; continue; } const al = mez(dia ? .42 : .34, 1, p) * fin;
      if (p > .05) { cx.strokeStyle = `rgba(${lit[0] | 0},${lit[1] | 0},${lit[2] | 0},${(p * (dia ? .12 : .17) * fin).toFixed(3)})`; cx.lineWidth = 7; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke(); }
      cx.strokeStyle = `rgba(${base.map((c, n) => mez(c, lit[n], p) | 0)},${al.toFixed(3)})`; cx.lineWidth = 1.5 + p * .9; cx.beginPath(); cx.moveTo(x1 - .25, y1); cx.lineTo(x2 + .25, y2); cx.stroke(); x1 = x2; y1 = y2;
    }
    const aro = (x, tipo, f) => {   // los destinos son los aros de Lurveta y de Nexa: el punto los completa
      const c = base.map((b, n) => mez(b, lit[n], f) | 0), R = 9 * (1 + .2 * f); if (f > .02) { const s = 78 * f; cx.globalAlpha = f * .8; cx.drawImage(halo[tipo === 'nexa' ? 1 : dia ? 2 : 0], x - s / 2, -s / 2, s, s); } cx.globalAlpha = tipo === 'pronto' ? .55 : mez(.82, 1, f); cx.strokeStyle = `rgb(${c})`;
      if (tipo === 'pronto') { cx.lineWidth = 1.6; cx.setLineDash([2, 3]); cx.beginPath(); cx.arc(x, 0, 8, 0, 6.2832); cx.stroke(); cx.setLineDash([]); } else if (tipo === 'nexa') { cx.lineWidth = 3; const g = f * 1.2; for (let i = 0; i < 4; i++) { cx.beginPath(); cx.arc(x, 0, R, g + i * 1.5708 + .2, g + (i + 1) * 1.5708 - .2); cx.stroke(); } }
      else { cx.lineWidth = 3.9; const g = Math.PI + suave(j.giro) * .75 * Math.PI; cx.beginPath(); cx.arc(x, 0, R, g + .62, g + 6.2832 - .62); cx.stroke(); } cx.globalAlpha = 1;
    };
    const cae = f => suave(lim((f - .55) / .45)); if (j.uno) aro(j.W - 10, solo, solo === 'pronto' ? 0 : cae(j.a)); else { aro(j.W - 10, 'web', cae(j.a)); aro(10, 'nexa', cae(-j.a)); }
    const lle = cae(a), pr = solo === 'pronto', r = mez(8.5, destino(j).tipo === 'nexa' ? 3.9 : 4.6, lle) * (1 + .1 * j.apoyo), s = r * 8.4; let px = dx, py = j.dy + onda(dx); if (j.giro > .01 && destino(j).tipo === 'web') { const g = Math.PI + suave(j.giro) * .75 * Math.PI, rr = mez(13.5, 9 * 1.2 * 1.5, j.giro); px = mez(dx, j.W - 10 + Math.cos(g) * rr, lim(j.giro * 2)); py += Math.sin(g) * rr * lim(j.giro * 2); }
    const fl = (1 - lim(a * 7)) * (1 - lim(j.giro * 4)); if (fl > .02) { cx.strokeStyle = `rgba(${base},${(.72 * fl).toFixed(3)})`; cx.lineWidth = 1.6; cx.lineCap = cx.lineJoin = 'round'; const q = 17 + rayo * 5; for (const z of j.uno ? [1] : [1, -1]) { const m = lim(1 - j.a * -z * 9); cx.globalAlpha = m * (pr ? .6 : 1); cx.clearRect(px + z * (q - 3) - 4, py - 3, 11, 6); cx.beginPath(); cx.moveTo(px + z * q, py - 4.6); cx.lineTo(px + z * (q + 4.6), py); cx.lineTo(px + z * q, py + 4.6); cx.stroke(); } cx.globalAlpha = 1; }
    if (!pr) { cx.drawImage(halo[dia ? 2 : 0], px - s / 2, py - s / 2, s, s); cx.fillStyle = dia ? '#D9651B' : '#F6B06A'; cx.beginPath(); cx.arc(px, py, r, 0, 6.2832); cx.fill(); } else { cx.clearRect(px - 8, py - 3, 16, 6); cx.strokeStyle = '#F2A65A'; cx.lineWidth = 2; cx.beginPath(); cx.arc(px, py, 7, 0, 6.2832); cx.stroke(); }
    return u < 1;
  }

  // ═══ 2 · Cristal grabado: la luz corre por el canto y enciende las letras por dentro ═══
  function cristal(j) {
    const x = j.c + j.x, a = Math.abs(j.a), nx = j.uno ? (j.ops[0].tipo === 'nexa' ? 1 : 0) : lim(-j.a * 1.6), u = j.pulso ? (ahora() - j.pulso) / 1500 : 2, rayo = u < 1 ? Math.sin(Math.PI * u) : 0, pr = j.uno && j.ops[0].tipo === 'pronto', f = pr ? .25 : mez(.62, 1, a) + rayo * .25;
    const tr = `translate3d(${x.toFixed(2)}px,0,0)`; j.foco[0].style.transform = j.foco[1].style.transform = `${tr} scale(${(1 + .5 * a + rayo * .25).toFixed(3)},${(1 + .22 * a).toFixed(3)})`; j.foco[0].style.opacity = f * (1 - nx); j.foco[1].style.opacity = f * nx; j.filo.style.transform = `${tr} scaleX(${(1 + 1.3 * a + rayo * .8).toFixed(3)})`; j.gota.style.transform = `${tr} scale(${(1 - .25 * suave(lim((a - .6) / .4))).toFixed(3)})`;
    const R = (62 + 150 * a + rayo * 50).toFixed(1); for (const o of j.ops) if (o.tipo !== 'pronto') { o.lit.style.setProperty('--lx', (x - o.x0).toFixed(1) + 'px'); o.lit.style.setProperty('--lr', R + 'px'); } j.fle.style.opacity = ((1 - lim(a * 7)) * .8).toFixed(3); if (!j.uno) j.fle.style.transform = tr; return u < 1;
  }

  // ── Un solo reloj: trabaja mientras algo se mueve y se apaga en reposo ──
  let pedido = 0, antes = 0; const pide = () => { pedido ||= requestAnimationFrame(late); }, visible = j => j.ve && !document.hidden && (!j.sala || j.sala.classList.contains('ve')) && (!j.casa || +casa.style.opacity !== 0);
  function late(t) {
    pedido = 0; const dt = antes ? lim((t - antes) / 1000, .001, .1) : 1 / 60; antes = t; let sigue = false;
    for (const j of juegos) { if (!visible(j) && !j.abierto) continue; if (j.listo !== modo()) mide(j); if (!j.W) continue; let n = mueve(j, dt); if (modo() === 1 ? hilo(j, t) : cristal(j)) n = true; if (n) sigue = true; }
    if (ambienta(dt)) sigue = true; if (sigue) pide(); else antes = 0;
  }
  const mira = new IntersectionObserver(es => { es.forEach(e => { e.target._j.ve = e.isIntersecting; }); pide(); }), talla = new ResizeObserver(es => { es.forEach(e => { const j = e.target._j; if (!j.dedo) j.listo = 0; }); pide(); });
  todos('.tres').forEach(t => arma(t, [$('.pri', t), ...todos('.sec', t)])); todos('.puertas3 li,.fila,.texto .sala').forEach(p => { const b = $('.pri,.sec', p); if (!b || b.closest('.juego')) return; const s = nuevo('span', 'cajon'); b.replaceWith(s); s.append(b); arma(s, [b]); });
  juegos.forEach(j => { mira.observe(j.el); talla.observe(j.el); if (j.sala) new MutationObserver(pide).observe(j.sala, { attributes: true, attributeFilter: ['class'] }); }); for (const e of [casa, raiz]) new MutationObserver(pide).observe(e, { attributes: true, attributeFilter: ['class'] }); document.fonts?.ready.then(() => { juegos.forEach(j => { j.listo = 0; }); pide(); });
  setInterval(() => { if (calma() || document.hidden) return; for (const j of juegos) if (visible(j) && !j.dedo && !j.abierto && Math.abs(j.x) < 8) { j.pulso = ahora(); pide(); } }, 5600);   // en reposo, la luz recorre la pieza de vez en cuando y dice hacia dónde va

  // ── Selector: solo en el prototipo ──
  const N = [['Hilo de luz', 'Lleva la luz a un lado'], ['Cristal', 'La luz enciende las letras']], prueba = nuevo('button', 'probador', document.body), cartel = nuevo('div', 'cartel', document.body); prueba.type = 'button'; cartel.setAttribute('role', 'status'); let tc = 0;
  function pon(i, dilo) {
    if (raiz.dataset.b) juegos.forEach(j => { limpia(j, true); j.listo = 0; }); raiz.dataset.b = i + 1; try { localStorage.setItem('gesto2', i); } catch { /* sin guardar */ } prueba.innerHTML = `<span>Botones</span><u aria-hidden="true">${N.map((_, k) => `<s${k === i ? ' class="ve"' : ''}></s>`).join('')}</u>`; prueba.setAttribute('aria-label', `Probar el otro diseño de botones. Ahora: ${N[i][0]}, ${i + 1} de ${N.length}`);
    pide(); if (dilo) { cartel.innerHTML = `${i + 1} · ${N[i][0]}<small>${N[i][1]}</small>`; cartel.classList.add('ve'); clearTimeout(tc); tc = setTimeout(() => cartel.classList.remove('ve'), 1500); }
  }
  addEventListener('scroll', () => prueba.classList.toggle('lejos', scrollY > innerHeight * .4), { passive: true });
  let ini = 0; try { ini = +localStorage.getItem('gesto2') || 0; } catch { /* sin guardar */ } prueba.onclick = () => pon(modo() % N.length, true); pon(ini % N.length); window.__gestos = { pon, juegos, cam };
})();
