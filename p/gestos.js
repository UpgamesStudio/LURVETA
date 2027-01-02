// Los botones de la home se mueven con el dedo: 1 Deslizar · 2 Burbuja · 3 Lanzar. Un toque enseña el gesto y un segundo toque abre.
// Teclado y lector de pantalla abren directo: debajo siguen estando los enlaces de siempre. Solo el selector («Botones») es del prototipo.
(() => {
  'use strict';
  const raiz = document.documentElement, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)], SVG = 'http://www.w3.org/2000/svg';
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, t) => a + (b - a) * t, suave = x => x * x * (3 - 2 * x);
  const calma = () => raiz.classList.contains('quieto'), ahora = () => performance.now(), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }, modo = () => +raiz.dataset.b, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const casa = $('#casa'), ventana = $('.ventana'), ambiente = $('.ambiente'), esDia = j => j.casa && casa.classList.contains('dia');

  // ── Piezas: cada grupo de botones comparte una sola pieza ──
  const juegos = [], DICE = { 1: 'Desliza, o toca otra vez', 2: 'Estírala, o toca otra vez', 3: 'Lanza el punto, o toca otra vez' };
  function arma(el, bs) {
    el.classList.add('juego', bs.length > 1 ? 'trio' : 'uno'); const j = { el, uno: bs.length === 1, casa: casa.contains(el), sala: el.closest('.sala'), ve: false, x: 0, v: 0, px: 0, py: 0, vx: 0, vy: 0, M: 84 };
    j.ops = bs.map(b => {
      $('i', b)?.remove(); const tx = nuevo('span', 'tx'); tx.append(...b.childNodes); const en = nuevo('span', 'en'); en.setAttribute('aria-hidden', 'true'); b.append(tx, en); b.classList.add('bt'); b.draggable = false;
      const tipo = b.matches('[data-pronto]') ? 'pronto' : /\/nexa\//.test(b.href) ? 'nexa' : 'web'; b.dataset.tipo = tipo; return { b, tx, en, tipo, nombre: ($('span', tx) || tx).textContent.trim() };
    });
    const capa = (c, p = el) => { const e = nuevo('span', c, p); e.setAttribute('aria-hidden', 'true'); return e; };
    j.pista = capa('pista'); j.relleno = capa('relleno'); for (const o of j.ops) if (o.tipo !== 'pronto' || j.uno) { o.copia = capa('copia', j.relleno); o.copia.textContent = o.nombre; } j.suelta = capa('copia', j.relleno); j.suelta.textContent = 'Suelta para abrir';
    j.mando = capa('mando'); j.mando.innerHTML = '<svg viewBox="0 0 48 48"><path class="izq" d="M18 17l-7 7 7 7"/><path class="der" d="M30 17l7 7-7 7"/><circle cx="24" cy="24" r="2.6"/></svg>'; j.origen = capa('origen'); for (const o of j.ops) o.meta = capa('meta', o.b);
    j.lienzo = nuevo('canvas', 'lienzo'); j.lienzo.setAttribute('aria-hidden', 'true'); el.prepend(j.lienzo); j.cx = j.lienzo.getContext('2d'); el._j = j; juegos.push(j); oye(j); return j;
  }

  // ── La casa acompaña: una luz del lado al que vas y la cámara que se inclina hacia allá ──
  const ecos = [nuevo('div', 'eco'), nuevo('div', 'eco')]; ecos.forEach(e => e.setAttribute('aria-hidden', 'true')); $('.luz').after(ecos[0]); $('.casa .velo').after(ecos[1]);
  const cam = { k: 0, meta: 0, x: 0, y: 0 }, eco = { f: 0, meta: 0 };
  function luzEn(x, y, f, tipo) { eco.meta = calma() ? 0 : f; if (f) { raiz.style.setProperty('--ex', x + 'px'); raiz.style.setProperty('--ey', y + 'px'); raiz.style.setProperty('--ec', tipo === 'nexa' ? '#8d98ff80' : '#f2a65a80'); } }
  function camara(j, x, y, f) { if (!j.casa || calma()) f = 0; cam.meta = f; if (f) { cam.x += (x - cam.x) * (cam.k < .02 ? 1 : .2); cam.y += (y - cam.y) * (cam.k < .02 ? 1 : .2); } }
  function ambienta(dt) {
    const a = 1 - Math.exp(-dt * 9); cam.k += (cam.meta - cam.k) * a; eco.f += (eco.meta - eco.f) * (1 - Math.exp(-dt * 14)); if (Math.abs(cam.meta - cam.k) < .002) cam.k = cam.meta; if (Math.abs(eco.meta - eco.f) < .004) eco.f = eco.meta;
    for (const e of ecos) { e.style.opacity = eco.f; e.style.visibility = eco.f ? 'visible' : 'hidden'; }
    const k = 1 + .05 * cam.k; for (const e of [ventana, ambiente]) { if (!cam.k) { e.style.scale = e.style.translate = ''; continue; } const oy = e === ventana ? 0 : e.offsetHeight / 2; e.style.scale = k; e.style.translate = `${(1 - k) * (cam.x - e.offsetLeft - e.offsetWidth / 2)}px ${(1 - k) * (cam.y - e.offsetTop - oy)}px`; }
    return cam.k !== cam.meta || eco.f !== eco.meta;
  }

  // ── Abrir ──
  let pasa = false; const clic = o => { pasa = true; o.b.click(); pasa = false; };
  function abre(j, o, forma, ya) {
    if (j.abierto) return; j.abierto = ahora(); j.op = o; vibra(18); if (!calma()) umbral(forma, o.tipo, forma.tras || 0); enUso = true; try { localStorage.setItem('gesto-sabe', 1); } catch { /* sin guardar */ }
    if (ya === false) { j.falta = o; j.faltaT = setTimeout(() => { if (j.falta) { j.falta = null; clic(o); } }, 420); } else clic(o);
    setTimeout(() => limpia(j), 1500 + (forma.tras || 0)); luzEn(0, 0, 0); camara(j, 0, 0, 0); pide();
  }
  const LOGO = '<svg viewBox="0 0 100 100"><path pathLength="100" d="M76.4 46.8A30 30 0 1 1 53.2 23.6"/><circle cx="79" cy="21" r="10.8"/></svg>', ORBITA = `<svg viewBox="0 0 100 100">${[0, 90, 180, 270].map(a => `<path pathLength="100" transform="rotate(${a} 50 50)" d="M55 16.4A34 34 0 0 1 83.6 45"/>`).join('')}<circle cx="50" cy="50" r="11"/></svg>`;
  function umbral(f, tipo, tras = 0) {   // lo que tocaste crece hasta ser la pantalla, y adentro se cierra el logo del sitio al que vas
    todos('.paso').forEach(p => p.remove()); const p = nuevo('div', 'paso ' + tipo, document.body), m = nuevo('i', '', p), W = innerWidth, H = innerHeight; p.setAttribute('aria-hidden', 'true'); m.innerHTML = tipo === 'nexa' ? ORBITA : LOGO;
    const de = f.r !== undefined ? [`circle(${f.r}px at ${f.x}px ${f.y}px)`, `circle(${Math.hypot(Math.max(f.x, W - f.x), Math.max(f.y, H - f.y)) + 20}px at ${f.x}px ${f.y}px)`] : [`inset(${f.t}px ${W - f.d}px ${H - f.b}px ${f.i}px round ${(f.b - f.t) / 2}px)`, 'inset(0px 0px 0px 0px round 0px)'];
    p.animate([{ clipPath: de[0] }, { clipPath: de[1] }], { duration: 520, delay: tras, easing: 'cubic-bezier(.55,0,.12,1)', fill: 'both' }); p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, delay: 1080 + tras, fill: 'forwards' }).finished.then(() => p.remove(), () => {});
    todos('path', m).forEach(x => x.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 560, delay: 240 + tras, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' })); $('circle', m).animate([{ transform: 'scale(0)' }, { transform: 'scale(1.18)', offset: .7 }, { transform: 'scale(1)' }], { duration: 420, delay: 560 + tras, easing: 'ease-out', fill: 'both' });
  }
  function limpia(j) { clearTimeout(j.faltaT); j.abierto = 0; j.falta = null; j.dedo = null; j.ya = false; j.vuelo = null; j.ops.forEach(o => { o.ense = 0; o.b.classList.remove('dice'); }); G[modo()].limpia?.(j); luzEn(0, 0, 0); camara(j, 0, 0, 0); pide(); }
  addEventListener('pageshow', () => { todos('.paso').forEach(p => p.remove()); juegos.forEach(limpia); });

  // ── El dedo ──
  let enUso = false, ultimo = 0; try { enUso = !!localStorage.getItem('gesto-sabe'); } catch { /* sin guardar */ }
  const caja = e => e.getBoundingClientRect();
  function cual(j, x, y) { let m = null, d = 1e9; for (const o of j.ops) { const r = caja(o.b), a = Math.max(r.left - x, 0, x - r.right), b = Math.max(r.top - y, 0, y - r.bottom), q = a * a + b * b; if (q < d) { d = q; m = o; } } return m; }
  function toque(j, o) {
    if (o.tipo === 'pronto') { G[modo()].niega(j, o); return clic(o); }
    if (o.ense && ahora() - o.ense < 3200) { o.b.classList.remove('dice'); o.ense = 0; return G[modo()].solo(j, o); }
    j.ops.forEach(q => { q.ense = 0; q.b.classList.remove('dice'); }); o.ense = ahora(); o.en.textContent = DICE[modo()]; o.b.classList.add('dice'); clearTimeout(j.diceT); j.diceT = setTimeout(() => o.b.classList.remove('dice'), 3000); G[modo()].ensena(j, o); pide();
  }
  function oye(j) {
    const { el } = j;
    el.addEventListener('pointerdown', e => {
      if (e.button || j.dedo || j.abierto) return; e.stopPropagation(); ultimo = ahora(); const o = cual(j, e.clientX, e.clientY); j.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: ahora(), t: e.timeStamp, vx: 0, vy: 0, lejos: 0, o, raton: e.pointerType === 'mouse' }; try { el.setPointerCapture(e.pointerId); } catch { /* dedo de prueba */ } G[modo()].baja?.(j, j.dedo); pide();
    });
    el.addEventListener('pointermove', e => {
      const d = j.dedo; if (!d) { if (e.pointerType === 'mouse') { const o = cual(j, e.clientX, e.clientY); if (o !== j.sobre) { j.sobre = o; G[modo()].encima?.(j, o); pide(); } } return; } if (e.pointerId !== d.id) return;
      const dt = Math.max(1, e.timeStamp - d.t), k = Math.min(1, dt / 40); d.vx += ((e.clientX - d.x) / dt - d.vx) * k; d.vy += ((e.clientY - d.y) / dt - d.vy) * k; d.x = e.clientX; d.y = e.clientY; d.t = e.timeStamp; d.lejos = Math.max(d.lejos, Math.hypot(d.x - d.x0, d.y - d.y0)); if (d.lejos > 7) { j.ops.forEach(q => q.b.classList.remove('dice')); } G[modo()].mueve?.(j, d); pide();
    });
    el.addEventListener('pointerleave', () => { if (j.sobre) { j.sobre = null; G[modo()].encima?.(j, null); pide(); } });
    const fin = ok => e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; ultimo = ahora(); j.dedo = null; if (e.timeStamp - d.t > 70) d.vx = d.vy = 0;
      if (j.falta) { const o = j.falta; j.falta = null; clearTimeout(j.faltaT); return clic(o); } if (j.abierto) return;
      if (ok && d.lejos < 8) { G[modo()].deja?.(j, d); toque(j, d.o); } else G[modo()].sube(j, d, ok); pide();
    };
    el.addEventListener('pointerup', fin(true)); el.addEventListener('pointercancel', fin(false));
    el.addEventListener('click', e => {   // el dedo ya decidió: aquí solo pasan el teclado, el lector de pantalla y lo que abre el propio gesto
      if (pasa) return; if (ahora() - ultimo < 700) { e.preventDefault(); e.stopPropagation(); return; }
      const o = j.ops.find(q => q.b.contains(e.target)); if (o && o.tipo !== 'pronto' && !calma() && !e.ctrlKey && !e.metaKey) { const r = caja(o.b); umbral({ r: r.height / 2, x: r.left + r.width / 2, y: r.top + r.height / 2 }, o.tipo); }
    }, true);
    el.addEventListener('contextmenu', e => { if (ahora() - ultimo < 1500 && (!j.dedo || !j.dedo.raton)) e.preventDefault(); }); el.addEventListener('dragstart', e => e.preventDefault());
    el.addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; j.sobre = j.ops.find(q => q.b === e.target); G[modo()].encima?.(j, j.sobre); pide(); }); el.addEventListener('focusout', () => { j.sobre = null; G[modo()].encima?.(j, null); pide(); });
  }
  const resorte = (x, v, meta, k, c, dt) => { const n = Math.ceil(dt / .007), h = dt / n; for (let i = 0; i < n; i++) { v += (k * (meta - x) - c * v) * h; x += v * h; } return [x, v]; };   // pasos cortos: se siente igual en un celular lento

  // ═══ 1 · Deslizar ═══
  const desliza = {
    mide(j) { const p = caja(j.pista), m = caja(j.mando), W = p.width; if (!W) return; j.W = W; j.R = m.width / 2; j.b = (p.height - m.height) / 2; j.c = j.uno ? j.b + j.R : W / 2; j.L = (j.uno ? W - 2 * j.b - 2 * j.R : W / 2 - j.b - j.R);
      for (const o of j.ops) if (o.copia) { const r = caja(o.tx); o.l0 = r.left - p.left + r.width / 2; o.copia.style.left = o.l0 + 'px'; } j.suelta.style.left = (j.uno ? (W - 2 * j.R) / 2 : W / 2 - j.R) + 'px'; this.pinta(j); },
    baja(j) { this.mide(j); j.x0 = j.x; j.v = 0; j.arm = false; },
    fijo: (j, o) => o && o.tipo === 'pronto' && !j.uno,
    mueve(j, d) {
      if (this.fijo(j, d.o)) return; let r = j.x0 + d.x - d.x0; if (j.uno && j.ops[0].tipo === 'pronto') { j.x = r > 0 ? 30 * (1 - Math.exp(-r / 70)) : 0; return this.pinta(j); }
      const s = Math.sign(r), a = Math.abs(r) / j.L; if (j.uno && r < 0) r = -8 * (1 - Math.exp(r / 40)); else if (a > 1) r = s * (j.L + 7 * (1 - Math.exp(-(a - 1) * j.L / 50))); else if (a > .74) r = s * j.L * mez(a, 1, suave(lim((a - .74) / .16)));   // un imán al llegar
      j.x = r; const arm = Math.abs(j.x) >= j.L * .985; if (arm !== j.arm) { j.arm = arm; if (arm) vibra(12); } this.pinta(j); this.casa(j);
    },
    casa(j) { const p = lim(Math.abs(j.x) / j.L), r = caja(j.pista), x = r.left + j.c + j.x, o = this.op(j); if (o.tipo === 'pronto') return; luzEn(x + Math.sign(j.x) * 60, r.top, p * .9, o.tipo); const c = caja(casa); camara(j, x + Math.sign(j.x) * innerWidth * .2 - c.left, c.height * .42, p); },
    op: j => j.uno ? j.ops[0] : j.ops.find(o => o.tipo === (j.x < 0 ? 'nexa' : 'web')),
    sube(j, d, ok) {
      if (this.fijo(j, d.o)) return; j.v = d.vx * 1000; const p = j.x / j.L, v = d.vx; if (j.ops[0].tipo === 'pronto' && j.uno) { j.meta = 0; if (ok && j.x > 9) { vibra(8); clic(j.ops[0]); } return luzEn(0, 0, 0); }
      const va = ok && (Math.abs(p) > .5 && v * Math.sign(p) > -.25 || Math.abs(p) > .2 && v * Math.sign(p) > .55); if (va) this.va(j); else { j.meta = 0; j.arm = false; luzEn(0, 0, 0); camara(j, 0, 0, 0); }
    },
    va(j) { j.ya = true; j.meta = Math.sign(j.x || 1) * j.L; if (calma()) { j.x = j.meta; this.pinta(j); this.fin(j); } },
    fin(j) { j.ya = false; j.x = j.meta; j.v = 0; j.arm = true; this.pinta(j); const r = caja(j.pista); abre(j, this.op(j), { t: r.top, d: r.right, b: r.bottom, i: r.left }); },
    solo(j, o) { this.mide(j); j.x = o.tipo === 'nexa' && !j.uno ? -1 : 1; j.v = j.x * 300; this.va(j); },
    ensena(j, o) { this.mide(j); j.v = (o.tipo === 'nexa' && !j.uno ? -1 : 1) * 620; j.meta = 0; if (calma()) j.v = 0; }, niega(j) { if (j.uno) { j.v = 260; j.meta = 0; } }, encima(j, o) { if (!j.dedo && !j.abierto) j.meta = o && o.tipo !== 'pronto' ? (o.tipo === 'nexa' && !j.uno ? -9 : 9) : 0; },
    limpia(j) { j.meta = 0; j.arm = false; this.pinta(j); },
    cuadro(j, dt) {
      if (j.L === undefined) this.mide(j); if (j.dedo || j.abierto) return false; if (j.ya) { [j.x, j.v] = resorte(j.x, j.v, j.meta * 1.06, 420, 34, dt); this.casa(j); if (Math.abs(j.x) >= j.L) { this.fin(j); return false; } this.pinta(j); return true; }
      const m = j.meta || 0; if (Math.abs(j.x - m) < .15 && Math.abs(j.v) < 4) { if (j.x !== m) { j.x = m; this.pinta(j); } j.v = 0; return false; } [j.x, j.v] = resorte(j.x, j.v, m, calma() ? 900 : 300, calma() ? 60 : 21, dt); this.pinta(j); return true;
    },
    pinta(j) {
      if (!j.W) return; const a = lim(Math.abs(j.x) / j.L), s = j.x < 0 ? -1 : 1, o = this.op(j), x = j.c + j.x, e = 1 - Math.pow(1 - a, 3); j.mando.style.transform = `translate3d(${j.x}px,0,0)`; j.mando.style.setProperty('--a', a); j.mando.classList.toggle('arm', !!j.arm);
      const i = s > 0 ? mez(j.uno ? j.b : x - j.x - j.R, 0, j.uno ? a : e) : x - j.R - j.b * a, d = s > 0 ? x + j.R + j.b * a : mez(j.c + j.R, j.W, e), v = j.b * (1 - a); j.relleno.style.clipPath = `inset(${v}px ${Math.max(0, j.W - d)}px ${v}px ${Math.max(0, i)}px round 99px)`; j.relleno.style.opacity = lim((Math.abs(j.x) - 10) / 16); j.relleno.dataset.lado = o.tipo; j.mando.dataset.lado = s < 0 ? 'izq' : 'der';
      for (const q of j.ops) { if (!q.copia) continue; const mia = q === o && Math.abs(j.x) > 1, L1 = s > 0 ? (j.W - 2 * j.R - j.b) / 2 : j.W - (j.W - 2 * j.R - j.b) / 2, dx = mia ? (L1 - q.l0) * suave(lim(a * 1.05)) : 0; q.tx.style.transform = `translate3d(${dx}px,0,0)`; q.b.style.opacity = mia || j.uno ? 1 : 1 - lim(a * 3.2); q.copia.style.transform = `translate(calc(-50% + ${dx}px),-50%)`; q.copia.style.opacity = mia && !j.arm ? 1 : 0; }
      j.suelta.style.left = (s > 0 ? (j.W - 2 * j.R - j.b) / 2 : j.W - (j.W - 2 * j.R - j.b) / 2) + 'px'; j.suelta.style.opacity = j.arm ? 1 : 0;
    },
  };

  // ═══ Lienzo compartido por la burbuja y el lanzamiento ═══
  function lienzo(j) {
    const c = j.lienzo, k = Math.min(devicePixelRatio || 1, 2), w = j.el.offsetWidth + 2 * j.M, h = j.el.offsetHeight + 2 * j.M; if (c._w !== w || c._h !== h || c._k !== k) { c._w = w; c._h = h; c._k = k; c.width = w * k; c.height = h * k; c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.left = c.style.top = -j.M + 'px'; }
    j.cx.setTransform(k, 0, 0, k, 0, 0); j.cx.clearRect(0, 0, w, h); return { w, h, k, cx: j.cx };
  }
  const centro = (j, e) => { const r = caja(e), b = caja(j.el); return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height }; };   // dentro del grupo

  // ═══ 2 · Burbuja ═══
  let peli; const TONO = { web: [['#FFDCA4', '#DB8434'], ['#5B2E18', '#200F08']], nexa: [['#4B54A6', '#171B45'], ['#434B97', '#171B45']], pronto: [['#4A372C', '#1B110D'], ['#FFF3DF', '#FFE1BA']] };
  const burbuja = {
    de(o) { return o.bu ||= { D: [0, 0], vD: [0, 0], q: 0, vq: 0, eje: 0, T: 0, s: 1, vs: 0, sem: Math.random() * 6, H: 0, gotas: [], sonado: 0 }; },
    baja(j, d) { const b = this.de(d.o); b.vq += 2.4; b.vs -= 1.6; b.eje = Math.atan2(d.y - caja(d.o.b).top - caja(d.o.b).height / 2, d.x - caja(d.o.b).left - caja(d.o.b).width / 2); b.sonado = 0; },
    tope: j => j.uno ? 62 : 88,
    sube(j, d) { const b = this.de(d.o); b.suelto = ahora(); luzEn(0, 0, 0); camara(j, 0, 0, 0); if (d.o.tipo === 'pronto' && d.lejos > 24) { vibra(8); clic(d.o); } },
    ensena(j, o) { const b = this.de(o); b.T = Math.max(b.T, .34); b.vq += 5; b.vD = [520, -120]; if (calma()) { b.vq = 0; b.vD = [0, 0]; } }, niega(j, o) { this.de(o).vq += 4; }, encima(j, o) { if (o && !calma()) { this.de(o).vq += 1.5; } },
    solo(j, o) { this.de(o).auto = ahora(); if (calma()) this.revienta(j, o, 0, 0); },
    revienta(j, o, x, y) { const b = this.de(o), c = centro(j, o.b), p = caja(o.b); if (b.H) return; b.H = .01; b.h = [x, y]; b.nace = ahora(); b.auto = 0; b.D0 = [...b.D]; b.gotas = Array.from({ length: j.uno ? 30 : 38 }, () => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()), X = Math.cos(a) * c.w / 2 * r, Y = Math.sin(a) * c.h / 2 * r, dx = X - x, dy = Y - y, m = Math.hypot(dx, dy) || 1, v = 90 + Math.random() * 260; return { x: X, y: Y, vx: dx / m * v, vy: dy / m * v - 40, t0: m / 820, r: .7 + Math.random() ** 3 * 2.6, vida: .35 + Math.random() * .4 }; });
      vibra([22, 30, 8]); abre(j, o, { r: 0, x: p.left + p.width / 2 + x * .5, y: p.top + p.height / 2 + y * .5, tras: 210 }, j.dedo ? false : true); },
    limpia(j) { j.ops.forEach(o => { const b = this.de(o); if (b.H) { b.H = 0; b.s = .0; b.vs = 0; b.T = 0; b.D = [0, 0]; b.vD = [0, 0]; b.q = 0; b.vq = 1.5; } b.auto = 0; }); },
    cuadro(j, dt, t) {
      if (peli === undefined) { try { peli = window.Pelicula(); } catch (e) { peli = null; console.warn(e); } } const L = lienzo(j), dia = esDia(j) ? 1 : 0, lista = [], tope = this.tope(j), q = calma(); let vivo = !q;
      for (const o of j.ops) {
        const b = this.de(o), c = centro(j, o.b), d = j.dedo && j.dedo.o === o ? j.dedo : null, pr = o.tipo === 'pronto', r = Math.min(c.w, c.h) / 2; let tx = 0, ty = 0;
        if (b.auto) { b.T = Math.max(b.T, lim((ahora() - b.auto) / 260)); if (b.T >= 1) this.revienta(j, o, r * .3, -r * .3); }
        if (d && !b.H) {
          tx = d.x - d.x0; ty = d.y - d.y0; const m = Math.hypot(tx, ty), lleva = pr ? 46 : tope * 2, e = m ? lleva * (1 - Math.exp(-m / lleva)) / m : 0; tx *= e; ty *= e;
          const sos = d.lejos > 11 ? 0 : (ahora() - d.t0) / 1000, T = pr ? .3 * lim(m / 60) : Math.max(lim((sos - .16) / (j.uno ? .5 : .6)), lim(m / tope) ** 1.5);   // mantener el dedo quieto la infla; si ya la estiraste, solo cuenta cuánto la estiras b.T = Math.max(b.T - dt, Math.min(1, T)); const paso = b.T > .8 ? 2 : b.T > .5 ? 1 : 0; if (paso > b.sonado) { b.sonado = paso; vibra(5 + paso * 3); }
          if (!pr) { const R = caja(o.b), C = caja(casa); luzEn(R.left + c.w / 2 + tx, R.top + c.h / 2 + ty, b.T * .9, o.tipo); camara(j, R.left + c.w / 2 - C.left, R.top + c.h / 2 - C.top, b.T * .8); }
          if (T >= 1 && !pr) this.revienta(j, o, d.x - caja(o.b).left - c.w / 2, d.y - caja(o.b).top - c.h / 2); b.D[0] += (tx - b.D[0]) * (1 - Math.exp(-dt * 60)); b.D[1] += (ty - b.D[1]) * (1 - Math.exp(-dt * 60)); b.vD = [0, 0]; vivo = true;
        } else { if (!b.H) { b.T = Math.max(0, b.T - dt / 1.1); for (const i of [0, 1]) [b.D[i], b.vD[i]] = resorte(b.D[i], b.vD[i], 0, 380, q ? 40 : 11, dt); if (Math.hypot(...b.D) > .3) vivo = true; } }
        [b.q, b.vq] = resorte(b.q, b.vq, 0, 210, q ? 30 : 4.2, dt); [b.s, b.vs] = resorte(b.s, b.vs, 1 + b.T * .13, 190, q ? 30 : 13, dt); if (Math.abs(b.vq) + Math.abs(b.vs) > .03 || b.T) vivo = true;
        const flota = q ? 0 : Math.sin(t * .9 + b.sem) * (j.uno ? 1.2 : 3), tiem = q ? 0 : b.T ** 4 * 1.3, jx = Math.sin(t * 71) * tiem, jy = Math.cos(t * 83) * tiem + flota, mm = Math.hypot(...b.D) || 1, med = [c.w / 2 * b.s, c.h / 2 * b.s], rr = Math.min(...med), gx = j.uno && c.w > c.h * 1.3 ? lim(d ? d.x0 - caja(o.b).left - c.w / 2 : 0, -(med[0] - rr), med[0] - rr) : 0;
        if (b.H) { b.H = Math.max(.01, (ahora() - b.nace) / 1000 * 620); vivo = true; }
        o.tx.style.transform = o.en.style.transform = `translate3d(${(b.D[0] * .5 + jx).toFixed(2)}px,${(b.D[1] * .5 + jy).toFixed(2)}px,0) scale(${(b.H ? 1 : .9 + b.s * .1 - b.T * .03).toFixed(3)})`; { const otra = j.dedo && j.dedo.o !== o && j.dedo.lejos > 12 ? .3 : 1; b.op = (b.op ?? 1) + (otra - (b.op ?? 1)) * (1 - Math.exp(-dt * 12)); o.b.style.opacity = b.H ? lim(1 - b.H / 90) : lim(b.s * 1.6 - .5) * b.op; if (Math.abs(otra - b.op) > .02) vivo = true; }
        if (b.s > .03 && b.H < c.w * 2.2) lista.push({ z: (d || b.H || b.auto ? 2 : 0) + Math.hypot(...b.D) / 200, c: [c.x + j.M + jx, c.y + j.M + jy], med, r: rr, D: b.D, g: [gx + b.D[0] / mm * rr * .72, b.D[1] / mm * rr * .72], T: b.T, q: b.q * .12 + .13 * lim(mm / rr) + (q ? 0 : Math.sin(t * 1.3 + b.sem * 2) * (j.uno ? .004 : .012)), eje: mm > 4 ? Math.atan2(b.D[1], b.D[0]) : b.eje, H: b.H, hc: b.h || [0, 0], sem: b.sem, cuerpo: pr ? (dia ? .16 : .42) : .93, dia: dia && pr ? 1 : 0, halo: o.tipo === 'web' && !dia ? .3 : o.tipo === 'nexa' ? .12 : 0, tA: rgb(TONO[o.tipo][dia][0]), tB: rgb(TONO[o.tipo][dia][1]), tF: o.tipo === 'nexa' ? [.78, .84, 1.1] : [1.1, .86, .64] });
      }
      lista.sort((a, b) => a.z - b.z); if (peli && peli.viva()) { const [, , w, h] = peli.pinta(L.w, L.h, L.k, lista, t % 900); L.cx.drawImage(peli.lz, 0, 0, w, h, 0, 0, w / L.k, h / L.k); }
      else for (const b of lista) { if (b.H) continue; L.cx.beginPath(); L.cx.roundRect(b.c[0] - b.med[0], b.c[1] - b.med[1], 2 * b.med[0], 2 * b.med[1], b.r); const g = L.cx.createLinearGradient(0, b.c[1] - b.med[1], 0, b.c[1] + b.med[1]), f = x => `rgba(${x.map(n => n * 255 | 0)},${b.cuerpo})`; g.addColorStop(0, f(b.tA)); g.addColorStop(1, f(b.tB)); L.cx.fillStyle = g; L.cx.fill(); L.cx.strokeStyle = '#fff3df99'; L.cx.stroke(); }
      for (const o of j.ops) { const b = o.bu; if (!b.H) continue; const c = centro(j, o.b), T = (ahora() - b.nace) / 1000; for (const g of b.gotas) { const s = T - g.t0; if (s < 0 || s > g.vida) continue; const f = (1 - Math.exp(-s * 5)) / 5, x = c.x + j.M + g.x + g.vx * f, y = c.y + j.M + g.y + g.vy * f + 330 * s * s, a = 1 - s / g.vida; L.cx.globalAlpha = a; L.cx.fillStyle = o.tipo === 'nexa' ? '#B9C0FF' : dia ? '#7A431F' : '#FFD9A3'; L.cx.beginPath(); L.cx.arc(x, y, g.r, 0, 7); L.cx.fill(); L.cx.fillStyle = '#fffaf0'; L.cx.beginPath(); L.cx.arc(x - g.r * .3, y - g.r * .35, g.r * .35, 0, 7); L.cx.fill(); } L.cx.globalAlpha = 1; }
      return vivo ? (j.dedo || lista.some(b => b.H || b.T > .02 || Math.abs(b.D[0]) > 1) ? 2 : 1) : 0;
    },
  };

  // ═══ 3 · Lanzar ═══
  const lanza = {
    mide(j) { j.o = centro(j, j.origen); for (const o of j.ops) { if (!j.uno && o.tipo === 'pronto') { o.m = null; continue; } o.m = centro(j, o.meta); o.ang = Math.atan2(j.o.y - o.m.y, j.o.x - o.m.x); o.g ??= o.ang; o.f ??= 0; } },
    baja(j, d) { this.mide(j); const r = caja(j.el); j.coge = Math.hypot(d.x - r.left - j.o.x - j.px, d.y - r.top - j.o.y - j.py) < 46; if (j.coge) d.o = j.ops.find(o => o.tipo !== 'pronto') || d.o; j.vx = j.vy = 0; },
    apunta(j, x, y) {   // empujar hacia el aro, o tensar hacia atrás como una honda: los dos sirven
      const m = Math.hypot(x, y); if (m < 11) return null; let mejor = null, c = .5; for (const o of j.ops) { if (!o.m) continue; const dx = o.m.x - j.o.x, dy = o.m.y - j.o.y, n = Math.hypot(dx, dy), k = (x * dx + y * dy) / m / n, a = k > 0 ? k : -k * .6; if (a > c && (k > 0 || o.tipo !== 'pronto' && (j.uno || y > 0))) { c = a; mejor = { o, honda: k < 0 }; } } return mejor;
    },
    mueve(j, d) {
      if (!j.coge) return; let x = d.x - d.x0, y = d.y - d.y0; const A = this.apunta(j, x, y), m = Math.hypot(x, y), tope = A && A.honda ? 54 : 1e4, e = m > tope * .5 && tope < 1e4 ? (tope * .5 + tope * .5 * (1 - Math.exp(-(m - tope * .5) / (tope * .5)))) / m : 1; x *= e; y *= e;
      if (A && !A.honda) { const dx = A.o.m.x - j.o.x - x, dy = A.o.m.y - j.o.y - y, q = Math.hypot(dx, dy), i = suave(lim(1 - (q - 8) / 46)); x += dx * i * .8; y += dy * i * .8; if (i > .5 && !j.iman) { j.iman = true; vibra(10); } else if (i < .3) j.iman = false; }
      j.px = x; j.py = y; if ((A && A.o) !== (j.hacia && j.hacia.o)) { if (A && A.o.tipo !== 'pronto') vibra(6); } j.hacia = A; if (A && A.o.tipo !== 'pronto') { const f = lim(m / 60), r = caja(j.el), C = caja(casa); luzEn(r.left + A.o.m.x, r.top + A.o.m.y, f * .8, A.o.tipo); camara(j, r.left + A.o.m.x - C.left, r.top + A.o.m.y - C.top, f * .35); } else { luzEn(0, 0, 0); camara(j, 0, 0, 0); }
    },
    sube(j, d, ok) { const m = Math.hypot(d.x - d.x0, d.y - d.y0), v = Math.hypot(d.vx, d.vy), A = j.hacia; j.iman = false; if (j.coge && ok && A && (m > 30 || v > .4 && m > 12)) this.vuela(j, A.o, v); else { j.hacia = null; j.vx = d.vx * 500; j.vy = d.vy * 500; luzEn(0, 0, 0); camara(j, 0, 0, 0); } },
    curva(j, o) { const a = { x: j.o.x + j.px, y: j.o.y + j.py }, b = o.tipo === 'web' && o.g !== undefined ? { x: o.m.x + Math.cos(o.g) * o.m.w * .62, y: o.m.y + Math.sin(o.g) * o.m.w * .62 } : o.m, n = Math.hypot(b.x - a.x, b.y - a.y); return { a, b, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - n * (j.uno ? .32 : .3) }, n }; },
    en: (C, t) => { const u = 1 - t; return { x: u * u * C.a.x + 2 * u * t * C.c.x + t * t * C.b.x, y: u * u * C.a.y + 2 * u * t * C.c.y + t * t * C.b.y }; },
    vuela(j, o) { j.hacia = null; if (calma()) return o.tipo === 'pronto' ? clic(o) : this.llega(j, o); const C = this.curva(j, o); j.vuelo = { o, C, t: 0, dura: lim(.2 + C.n * .0011, .24, .46), rastro: [] }; },
    llega(j, o) { j.vuelo = null; if (o.tipo === 'pronto') { vibra(8); j.px = o.m.x - j.o.x; j.py = o.m.y - j.o.y; const n = Math.hypot(j.px, j.py); j.vx = -j.px / n * 420; j.vy = -j.py / n * 420; o.golpe = 1; return clic(o); } j.dentro = o; o.cae = ahora(); o.pulso = 1; const r = caja(j.el); abre(j, o, { r: 0, x: r.left + o.m.x, y: r.top + o.m.y, tras: 300 }); },
    solo(j, o) { this.mide(j); this.vuela(j, o); }, ensena(j, o) { this.mide(j); const dx = o.m.x - j.o.x, dy = o.m.y - j.o.y, n = Math.hypot(dx, dy); if (!calma()) { j.vx = dx / n * 560; j.vy = dy / n * 560; } o.pulso = 1; }, niega(j, o) { if (o.m) o.golpe = 1; }, encima(j, o) { j.mira = o && o.m !== null ? o : null; },
    limpia(j) { j.px = j.py = j.vx = j.vy = 0; j.hacia = j.dentro = j.vuelo = null; j.nace = ahora(); j.ops.forEach(o => { o.cae = 0; }); },
    cuadro(j, dt, t) {
      this.mide(j); const { cx } = lienzo(j), M = j.M, q = calma(), dia = esDia(j), tinta = dia ? '37,18,11' : '247,241,232', am = dia ? '#C4601A' : '#F2A65A'; let rapido = false; cx.save(); cx.translate(M, M); cx.lineCap = 'round';
      if (j.vuelo) { const V = j.vuelo, paso = V.t; V.t = Math.min(1, V.t + dt / V.dura); const e = 1 - Math.pow(1 - V.t, 1.55), p = this.en(V.C, e); j.px = p.x - j.o.x; j.py = p.y - j.o.y; V.rastro.push({ ...p }); if (V.rastro.length > 11) V.rastro.shift(); if (V.o.tipo !== 'pronto') { const r = caja(j.el), C = caja(casa); camara(j, r.left + V.o.m.x - C.left, r.top + V.o.m.y - C.top, mez(.35, 1.5, V.t)); luzEn(r.left + p.x, r.top + p.y, .9, V.o.tipo); } rapido = true; if (V.t >= 1 && paso < 1) this.llega(j, V.o); }
      else if (!j.dedo && !j.dentro) { [j.px, j.vx] = resorte(j.px, j.vx, 0, q ? 900 : 260, q ? 60 : 15, dt); [j.py, j.vy] = resorte(j.py, j.vy, 0, q ? 900 : 260, q ? 60 : 15, dt); if (Math.hypot(j.px, j.py) > .2 || Math.hypot(j.vx, j.vy) > 3) rapido = true; else j.px = j.py = 0; }
      const H = j.vuelo ? { o: j.vuelo.o } : j.hacia || (j.mira && !j.dentro ? { o: j.mira } : null);
      for (const o of j.ops) {
        if (!o.m) { o.b.style.opacity = H || j.dentro ? .4 : 1; continue; }
        const yo = H && H.o === o && o.tipo !== 'pronto' || j.dentro === o, f = o.f += ((yo ? 1 : 0) - o.f) * (q ? 1 : 1 - Math.exp(-dt * 13)); if (Math.abs((yo ? 1 : 0) - f) > .01) rapido = true; o.pulso = Math.max(0, (o.pulso || 0) - dt * 2.2); o.golpe = Math.max(0, (o.golpe || 0) - dt * 2.5); if (o.pulso || o.golpe) rapido = true;
        const caido = o.cae ? lim((ahora() - o.cae) / 300) : 0, R = o.m.w * .36 * (1 + .1 * f + .14 * Math.sin(o.pulso * Math.PI) * o.pulso), gz = o.m.w * .125 * (1 + .12 * f), x = o.m.x + Math.sin(o.golpe * 26) * o.golpe * 4, y = o.m.y, otro = (H || j.dentro) && !yo ? .38 : 1, luz = o.tipo === 'nexa' ? '141,152,255' : '242,166,90';
        const g0 = H && H.o === o && !o.cae ? Math.atan2(j.o.y + j.py - y, j.o.x + j.px - x) : o.ang; if (!o.cae && !j.vuelo) { let dg = g0 - o.g; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); o.g += dg * (1 - Math.exp(-dt * 12)); } const giro = o.cae ? mez(o.g, -Math.PI / 4 + (o.g > Math.PI * .75 ? Math.PI * 2 : 0), suave(caido)) : o.g;
        if (f > .02) { const h = cx.createRadialGradient(x, y, 0, x, y, R * 2.5); h.addColorStop(0, `rgba(${luz},${(dia ? .5 : .34) * f})`); h.addColorStop(1, `rgba(${luz},0)`); cx.fillStyle = h; cx.fillRect(x - R * 2.5, y - R * 2.5, R * 5, R * 5); }
        cx.globalAlpha = o.tipo === 'pronto' ? .7 * otro : otro; cx.strokeStyle = f > .02 && !dia ? `rgb(${[247, 241, 232].map((c, i) => mez(c, [255, 226, 188][i], f) | 0)})` : `rgb(${tinta})`;
        if (o.tipo === 'pronto') { cx.lineWidth = 2; cx.setLineDash([1, 5.4]); cx.beginPath(); cx.arc(x, y, R * .92, 0, 6.2832); cx.stroke(); cx.setLineDash([]); }
        else if (o.tipo === 'nexa') { cx.lineCap = 'butt'; cx.lineWidth = gz * .86; const a0 = (q ? 0 : t * .18) + f * .8; for (let i = 0; i < 4; i++) { cx.beginPath(); cx.arc(x, y, R, a0 + i * Math.PI / 2 + .15, a0 + (i + 1) * Math.PI / 2 - .15); cx.stroke(); } }
        else { cx.lineCap = 'butt'; cx.lineWidth = gz; cx.beginPath(); cx.arc(x, y, R, giro + .57, giro + 6.2832 - .57); cx.stroke(); }
        cx.lineCap = 'round'; cx.globalAlpha = 1; o.b.style.opacity = j.dentro && j.dentro !== o ? .3 : otro < 1 ? .5 : 1; o.giro = giro; if (o.cae && caido < 1) rapido = true;
      }
      // el camino: puntos de luz que fluyen del punto al aro
      if (!j.vuelo && !j.dentro) for (const o of j.ops) { if (o.tipo === 'pronto') continue; const C = this.curva(j, o), yo = H && H.o === o, n = Math.max(4, Math.round(C.n / 13)), fl = q ? .5 : t * (yo ? 1.5 : .55) % 1; for (let i = 0; i < n; i++) { const u = (i + fl) / n, d0 = u * C.n, p = this.en(C, u), a = suave(lim((d0 - 17) / 16)) * suave(lim((C.n - d0 - (o.tipo === 'nexa' ? o.m.w * .5 : 4)) / 14)) * (yo ? 1 : H ? .12 : .5); if (a < .02) continue; cx.globalAlpha = a; cx.fillStyle = yo ? am : `rgb(${tinta})`; cx.beginPath(); cx.arc(p.x, p.y, yo ? 2.1 : 1.35, 0, 7); cx.fill(); } } cx.globalAlpha = 1;
      // el hilo y el punto
      let px = j.o.x + j.px, py = j.o.y + j.py, r = j.o.w * .2, vx = 0, vy = 0; const est = Math.hypot(j.px, j.py);
      if (!j.dentro) { cx.strokeStyle = `rgba(${tinta},${dia ? .4 : .34})`; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(j.o.x, j.o.y, r * 1.75 + (q ? 0 : Math.sin(t * 2) * 1.2), 0, 7); cx.stroke(); if (j.dedo && j.coge && est > 8) { cx.lineWidth = Math.max(1, 3.4 - est / 46); cx.strokeStyle = am; cx.globalAlpha = .75; cx.beginPath(); cx.moveTo(j.o.x, j.o.y); cx.lineTo(px, py); cx.stroke(); cx.globalAlpha = 1; } }
      if (j.vuelo) { const ra = j.vuelo.rastro; ra.forEach((p, i) => { const u = i / ra.length; cx.globalAlpha = u * .55; cx.fillStyle = am; cx.beginPath(); cx.arc(p.x, p.y, r * (.25 + u * .7), 0, 7); cx.fill(); }); cx.globalAlpha = 1; if (ra.length > 1) { vx = px - ra[ra.length - 2].x; vy = py - ra[ra.length - 2].y; } }
      if (j.dentro) { const o = j.dentro, R = o.m.w * .36, e = suave(lim((ahora() - o.cae) / 220)); const tx = o.tipo === 'nexa' ? o.m.x : o.m.x + Math.cos(o.giro) * R * 1.46, ty = o.tipo === 'nexa' ? o.m.y : o.m.y + Math.sin(o.giro) * R * 1.46; px = mez(px, tx, e); py = mez(py, ty, e); j.px = px - j.o.x; j.py = py - j.o.y; r = mez(r, R * .36, e); rapido = rapido || e < 1; }
      const s = j.nace ? lim((ahora() - j.nace) / 420) : 1; if (s < 1) { r *= suave(s); rapido = true; } const v = Math.min(.5, Math.hypot(vx, vy) / 46);
      cx.save(); cx.translate(px, py); cx.rotate(Math.atan2(vy, vx)); cx.scale(1 + v, 1 - v * .45); const h = cx.createRadialGradient(0, 0, r * .6, 0, 0, r * 2.7); h.addColorStop(0, dia ? '#d9651b59' : '#f2a65a73'); h.addColorStop(1, '#f2a65a00'); cx.fillStyle = h; cx.fillRect(-r * 3, -r * 3, r * 6, r * 6); cx.fillStyle = dia ? '#D9651B' : '#F2A65A'; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill(); cx.restore(); cx.restore();
      return j.dedo || rapido ? 2 : q ? 0 : 1;
    },
  };
  const G = { 1: desliza, 2: burbuja, 3: lanza };

  // ── Un solo reloj: 60 cuadros mientras hay dedo o resorte, 30 en reposo, cero si no se ve ──
  let pedido = 0, antes = 0; const pide = () => { pedido ||= requestAnimationFrame(late); }, visible = j => j.ve && !document.hidden && (!j.sala || j.sala.classList.contains('ve')) && (!j.casa || +casa.style.opacity !== 0);
  function late(t) {
    pedido = 0; const dt = antes ? Math.min(.12, (t - antes) / 1000) : 1 / 60; antes = t; let sigue = ambienta(dt);
    for (const j of juegos) { if (!visible(j)) continue; j.ac = (j.ac || 0) + dt; if (j.paso1 && !j.dedo && j.ac < .029) { sigue = true; continue; } const n = G[modo()].cuadro(j, j.ac, t / 1000); j.ac = 0; j.paso1 = n === 1; if (n) sigue = true; }
    if (sigue) pide(); else antes = 0;
  }
  const mira = new IntersectionObserver(es => { es.forEach(e => { e.target._j.ve = e.isIntersecting; }); pide(); }), mide = new ResizeObserver(es => { es.forEach(e => { const j = e.target._j; if (modo() === 1) desliza.mide(j); }); pide(); });
  todos('.tres').forEach(t => arma(t, [$('.pri', t), ...todos('.sec', t)]));
  todos('.puertas3 li,.fila,.texto .sala').forEach(p => { const b = $('.pri,.sec', p); if (!b || b.closest('.juego')) return; const s = nuevo('span', 'cajon'); b.replaceWith(s); s.append(b); arma(s, [b]); });
  juegos.forEach(j => { mira.observe(j.el); mide.observe(j.el); }); new MutationObserver(pide).observe(casa, { attributes: true, attributeFilter: ['class'] }); juegos.forEach(j => j.sala && new MutationObserver(() => { if (modo() === 1) desliza.mide(j); pide(); }).observe(j.sala, { attributes: true, attributeFilter: ['class'] })); document.addEventListener('visibilitychange', pide); document.fonts?.ready.then(() => { if (modo() === 1) juegos.forEach(j => desliza.mide(j)); });
  new MutationObserver(() => { pide(); }).observe(raiz, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (modo() !== 1 || calma() || enUso || document.hidden) return; const j = juegos[0]; if (visible(j) && !j.dedo && !j.abierto && !j.ya && !j.x) { j.v = (j.lado = -(j.lado || -1)) * 330; pide(); } }, 5200);   // si aún no lo has usado, la pieza se asoma a cada lado

  // ── Selector: solo en el prototipo ──
  const N = [['Deslizar', 'Lleva el punto a un lado'], ['Burbuja', 'Estírala hasta que reviente'], ['Lanzar', 'Lanza el punto a su aro']], prueba = nuevo('button', 'probador', document.body), cartel = nuevo('div', 'cartel', document.body); prueba.type = 'button'; cartel.setAttribute('role', 'status'); let tc = 0;
  function pon(i, dilo) {
    if (raiz.dataset.b) juegos.forEach(j => { limpia(j); j.x = j.v = 0; for (const o of j.ops) { o.tx.style.cssText = o.en.style.cssText = o.b.style.cssText = ''; } });
    raiz.dataset.b = i + 1; try { localStorage.setItem('gesto', i); } catch { /* sin guardar */ } prueba.innerHTML = `<span>Botones</span><u aria-hidden="true">${N.map((_, k) => `<s${k === i ? ' class="ve"' : ''}></s>`).join('')}</u>`; prueba.setAttribute('aria-label', `Probar otros botones. Ahora: ${N[i][0]}, ${i + 1} de 3`);
    if (i === 0) juegos.forEach(j => desliza.mide(j)); pide(); if (dilo) { cartel.innerHTML = `${i + 1} · ${N[i][0]}<small>${N[i][1]}</small>`; cartel.classList.add('ve'); clearTimeout(tc); tc = setTimeout(() => cartel.classList.remove('ve'), 1500); }
  }
  addEventListener('scroll', () => prueba.classList.toggle('lejos', scrollY > innerHeight * .4), { passive: true });
  let ini = 0; try { ini = +localStorage.getItem('gesto') || 0; } catch { /* sin guardar */ } prueba.onclick = () => pon(modo() % 3, true); pon(ini % 3);
  window.__gestos = { pon, juegos, G, ms: () => pedido };
})();
