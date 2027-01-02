// Los botones de la home: dibuja las tres familias y hace que la casa responda al toque. Solo el cambio de diseño (probador) es del prototipo.
(() => {
  'use strict';
  const raiz = document.documentElement, casaBt = [...document.querySelectorAll('.pri,.sec,.entrar,.abre,.sigue')], SVG = 'http://www.w3.org/2000/svg';
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, calma = () => raiz.classList.contains('quieto');
  const quien = b => b.matches('.pri') ? 'pri' : b.matches('[data-pronto]') ? 'pronto' : b.matches('.sec') ? 'nexa' : b.matches('.abre') ? 'abre' : b.matches('.sigue') ? 'sigue' : 'entrar';
  const partes = new Map();
  for (const b of casaBt) {
    b.classList.add('bt'); for (const n of [...b.childNodes]) if (n.nodeType === 3 && n.textContent.trim()) { const s = nuevo('span', 'tx'); n.replaceWith(s); s.append(n); }
    const d = nuevo('span', 'dec'); d.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 3; i++) nuevo('b', '', d);
    const s = document.createElementNS(SVG, 'svg'), linea = document.createElementNS(SVG, 'path'), pasa = document.createElementNS(SVG, 'path'); pasa.setAttribute('class', 'pasa'); for (const p of [linea, pasa]) { p.setAttribute('pathLength', 100); s.append(p); } d.append(s); b.prepend(d);
    partes.set(b, { d, linea, pasa, punto: d.children[1] });
  }

  // 2 · Aro: una cápsula abierta arriba a la derecha, como el aro del logo. Empieza y termina en el hueco del punto
  const capsula = (x, y, w, h, r) => { const k = r * Math.SQRT1_2, a = x + w - r, b = x + r; return `M${a + k} ${y + r - k}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${a} ${y + h}H${b}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${b} ${y}H${a}A${r} ${r} 0 0 1 ${a + k} ${y + r - k}`; };
  const GR = { pri: [5, 15], pronto: [2, 9], nexa: [2.2, 8], entrar: [1.6, 7], abre: [2.4, 8], sigue: [1.6, 7] };
  function aro(b) {
    const w = b.offsetWidth, h = b.offsetHeight; if (!w) return; const q = quien(b), [g, p] = GR[q], { d, linea, pasa, punto } = partes.get(b), o = g / 2 + 1, W = w - 2 * o, H = h - 2 * o, r = Math.min(H / 2, 34), c = capsula(o, o, W, H, r);
    const largo = 2 * (W - 2 * r) + 2 * (H - 2 * r) + 2 * Math.PI * r, hueco = (p / 2 + g * 1.15 + 1.5) / largo * 100;
    for (const x of [linea, pasa]) { x.setAttribute('d', c); x.style.strokeWidth = g; }
    linea.style.strokeDashoffset = -hueco; linea.style.strokeDasharray = q === 'pronto' ? `${62 - hueco} 200` : q === 'nexa' ? (([a, b]) => `${a - 2 * hueco} ${2 * hueco} ${b - 2 * hueco} ${2 * hueco} ${a - 2 * hueco} ${2 * hueco} ${b - 2 * hueco} 200`)([(Math.PI * r / 2 + H - 2 * r) / largo * 100, (Math.PI * r / 2 + W - 2 * r) / largo * 100]) : `${100 - 2 * hueco} 200`;
    d.style.setProperty('--d', p + 'px'); punto.style.offsetPath = `path('${c}')`; if (q === 'pronto') punto.style.offsetDistance = '64%';
  }
  const mide = new ResizeObserver(es => { if (raiz.dataset.b === '2') es.forEach(e => aro(e.target)); });
  casaBt.forEach(b => mide.observe(b));

  // ── La casa responde: un eco de luz mientras tocas y un paso al abrir. Nunca se espera a la animación: el enlace abre de una vez ──
  const ecos = [nuevo('div', 'eco'), nuevo('div', 'eco')]; ecos.forEach(e => e.setAttribute('aria-hidden', 'true')); document.body.prepend(ecos[0]); document.querySelector('.luz').after(ecos[0]); document.querySelector('.casa .velo').after(ecos[1]); let fin = 0; const eco = { ve: v => ecos.forEach(e => e.classList.toggle('ve', v)) };
  function toca(b) {
    clearTimeout(b._t); const r = b.getBoundingClientRect(); b._t0 = performance.now(); b.classList.add('toca');
    raiz.style.setProperty('--ex', r.left + r.width / 2 + 'px'); raiz.style.setProperty('--ey', r.top + r.height * .6 + 'px'); clearTimeout(fin); if (!calma()) eco.ve(true);
  }
  function suelta(b) { if (!b.classList.contains('toca')) return; const falta = Math.max(0, 430 - (performance.now() - b._t0)); b._t = setTimeout(() => b.classList.remove('toca'), falta); clearTimeout(fin); fin = setTimeout(() => eco.ve(false), falta); }
  for (const b of casaBt) {
    b.addEventListener('pointerdown', e => { if (e.button === 0) toca(b); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => suelta(b));
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || (e.key === ' ' && b.tagName === 'BUTTON')) toca(b); }); b.addEventListener('keyup', () => suelta(b)); b.addEventListener('blur', () => suelta(b));
    b.addEventListener('click', () => { if (calma()) return; if (b.tagName === 'A') cruza(b); else if (b.matches('.sigue') && raiz.dataset.b === '2') vuela(b); });
  }
  addEventListener('pageshow', () => { casaBt.forEach(b => b.classList.remove('toca')); document.querySelectorAll('.paso').forEach(p => p.remove()); eco.ve(false); });
  const SALE = 'cubic-bezier(.5,0,.2,1)';
  function cruza(b) {
    const n = raiz.dataset.b, vw = innerWidth, vh = innerHeight;
    if (n === '1') {   // la puerta que tocaste crece hasta que pasas por ella
      const t = b.matches('.tres *,.puertas3 *') ? partes.get(b).d : b.matches('.entrar') ? b : partes.get(b).d.children[0], r = t.getBoundingClientRect(), p = nuevo('div', 'paso umbralon' + (b.matches('.sec') ? ' noche' : ''), document.body), i = nuevo('i', '', p), R = r.width / 2;
      const marco = (a, b_, c, d, e) => `inset(${a}px ${b_}px ${c}px ${d}px round ${e}px ${e}px 0 0)`;
      p.animate([{ clipPath: marco(r.top, vw - r.right, vh - r.bottom, r.left, R) }, { clipPath: marco(-vw * .7, -vw * .3, -vh * .2, -vw * .3, vw * .8) }], { duration: 560, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' }); i.animate([{ transform: 'scale(.5)' }, { transform: 'scale(1.9)' }], { duration: 1050, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'forwards' });
      p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 760, fill: 'forwards' }).finished.then(() => p.remove(), () => {});
    } else if (n === '2') {   // el aro del botón crece hasta ser el marco de la pantalla, con su punto adelante
      const r = b.getBoundingClientRect(), s = document.createElementNS(SVG, 'svg'), l = document.createElementNS(SVG, 'path'), c = document.createElementNS(SVG, 'circle'); s.setAttribute('class', 'paso'); s.append(l, c); document.body.append(s); c.setAttribute('fill', '#F2A65A'); c.setAttribute('stroke', 'none'); l.setAttribute('pathLength', 100); l.style.strokeLinecap = 'round'; const t0 = performance.now();
      const f = t => { const p = Math.min(1, (t - t0) / 640), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, m = (x, y) => x + (y - x) * e, x = m(r.left, 7), y = m(r.top, 7), w = m(r.width, vw - 14), h = m(r.height, vh - 14), R = Math.min(w / 2, h / 2, m(r.height / 2, 44)); l.setAttribute('d', capsula(x, y, w, h, R)); l.style.strokeWidth = m(5, 8); l.style.strokeDasharray = '93 200'; l.style.strokeDashoffset = -3.5; const P = l.getPointAtLength(l.getTotalLength() * (e % 1)); c.setAttribute('cx', P.x); c.setAttribute('cy', P.y); c.setAttribute('r', m(7, 13)); if (p < 1) requestAnimationFrame(f); else s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 200, fill: 'forwards' }).finished.then(() => s.remove(), () => {}); }; requestAnimationFrame(f);
    } else {   // el sol entra y recorre la sala
      const p = nuevo('div', 'paso', document.body); Object.assign(p.style, { width: '150vw', height: '100lvh', background: 'linear-gradient(108deg,transparent 12%,#fff0d0e6 24%,#ffd394f2 55%,#f2a65a99 72%,transparent 88%)', filter: 'blur(6px)' });
      p.animate([{ transform: 'translateX(-130vw)' }, { transform: 'translateX(-12vw)' }], { duration: 560, easing: SALE, fill: 'forwards' }); p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, delay: 560, fill: 'forwards' }).finished.then(() => p.remove(), () => {});
    }
  }
  function vuela(b) {   // el punto salta del botón al menú y marca la sala a la que vas
    const de = partes.get(b).punto.getBoundingClientRect(), bola = document.querySelector('.casa .bolita'), destino = document.querySelectorAll('.casa .riel button')[+b.dataset.ir]; if (!destino) return; const a = destino.getBoundingClientRect(), x1 = a.left + a.width / 2, y1 = bola.getBoundingClientRect().top + 4, x0 = de.left + 4, y0 = de.top + 4, p = nuevo('div', 'paso', document.body);
    Object.assign(p.style, { width: '.6rem', height: '.6rem', margin: '-.3rem', borderRadius: '50%', background: 'var(--am)', boxShadow: '0 0 1.2rem .3rem #f2a65a99' }); bola.style.opacity = 0;
    p.animate([{ transform: `translate(${x0}px,${y0}px)` }, { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 70}px) scale(1.7)`, offset: .45 }, { transform: `translate(${x1}px,${y1}px)` }], { duration: 760, easing: SALE, fill: 'forwards' }).finished.then(() => { bola.style.opacity = ''; p.remove(); }, () => { bola.style.opacity = ''; });
  }

  // ── Probador: solo en el prototipo ──
  const N = [['Puertas', 'Tócalas y se abren'], ['Aro', 'El de tu logo, con su punto'], ['Sol', 'Luz que entra por la ventana']], prueba = nuevo('button', 'probador', document.body), cartel = nuevo('div', 'cartel', document.body); prueba.type = 'button'; cartel.setAttribute('role', 'status'); let tc = 0;
  function pon(i, dilo) {
    raiz.dataset.b = i + 1; try { localStorage.setItem('botones', i); } catch { /* sin guardar */ } prueba.innerHTML = `<span>Botones</span><u aria-hidden="true">${N.map((_, k) => `<s${k === i ? ' class="ve"' : ''}></s>`).join('')}</u>`; prueba.setAttribute('aria-label', `Probar otros botones. Ahora: ${N[i][0]}, ${i + 1} de 3`);
    if (i === 1) casaBt.forEach(aro); if (dilo) { cartel.innerHTML = `${i + 1} · ${N[i][0]}<small>${N[i][1]}</small>`; cartel.classList.add('ve'); clearTimeout(tc); tc = setTimeout(() => cartel.classList.remove('ve'), 1300); }
  }
  addEventListener('scroll', () => prueba.classList.toggle('lejos', scrollY > innerHeight * .4), { passive: true });
  let ini = 0; try { ini = +localStorage.getItem('botones') || 0; } catch { /* sin guardar */ } prueba.onclick = () => pon(+raiz.dataset.b % 3, true); pon(ini % 3);
  window.__botones = { pon, toca: (s, v) => { const b = [...document.querySelectorAll(s)].find(x => x.offsetWidth && getComputedStyle(x).visibility !== 'hidden'); b.classList.toggle('toca', v); if (v) toca(b); else { b.classList.remove('toca'); eco.ve(false); } }, cruza: s => cruza(document.querySelector(s)) };
})();
