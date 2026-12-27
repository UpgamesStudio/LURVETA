// El movimiento de lurveta.com/nexa: el aro que escucha, el punto que baja por los rieles, las escenas y el cine.
// Sin librerías. Todo se detiene fuera de la vista, con la pestaña oculta, con el botón de pausa y con «reducir movimiento».
(() => {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  const raiz = document.documentElement, $ = id => document.getElementById(id), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const menos = matchMedia('(prefers-reduced-motion: reduce)'), red = navigator.connection || {};
  const ahorra = red.saveData || /(^|-)2g$/.test(red.effectiveType || '');

  // ── Pausa: quien pide menos movimiento en su celular empieza en pausa y puede encenderlo ──
  const boton = $('quieto');
  let quieto = menos.matches;
  try { const g = sessionStorage.getItem('nexa_quieto'); if (g) quieto = g === '1'; } catch { /* sin memoria */ }
  function pintarPausa() {
    raiz.classList.toggle('quieto', quieto); raiz.classList.toggle('mueve', !quieto);
    boton.setAttribute('aria-pressed', String(quieto));
  }
  pintarPausa(); raiz.classList.add('js');
  boton.onclick = () => { quieto = !quieto; try { sessionStorage.setItem('nexa_quieto', quieto ? '1' : '0'); } catch { /* sin memoria */ } pintarPausa(); escenas.forEach(aplicar); aros.forEach(a => a.anda()); mover(); };

  // ── Barra: el botón de descarga aparece cuando el grande sale de la vista ──
  new IntersectionObserver(e => $('barra').classList.toggle('lejos', !e[0].isIntersecting), { rootMargin: '-90px 0px 0px' }).observe(document.querySelector('.hero .acciones'));

  // ── Lo que entra al bajar ──
  const entra = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('ve'); entra.unobserve(e.target); } }, { rootMargin: '0px 0px -12%', threshold: .12 });
  for (const h of todos('main h2')) {   // palabra por palabra, sin partir el texto para el lector de pantalla
    let n = 0; h.classList.add('pals');
    const partir = nodo => { for (const c of [...nodo.childNodes]) {
      if (c.nodeType !== 3) { partir(c); continue; }
      const f = document.createDocumentFragment();
      for (const t of c.data.split(/(\s+)/)) { if (!t.trim()) { f.append(t); continue; } const a = document.createElement('span'), b = document.createElement('span'); a.className = 'pal'; b.textContent = t; b.style.setProperty('--n', n++); a.append(b); f.append(a); }
      c.replaceWith(f); } };
    if (!h.closest('.pared')) partir(h); else h.classList.replace('pals', 'rv');
    entra.observe(h);
  }
  for (const g of todos('.entrada,.ritmo li,.pared-cab p,.pared-cab .ver,.dicho h3,.dicho p,.todo li,.nunca li,.tres article,.pasos li,.aviso,.casa-txt p,.casa-txt .ver,.cartel,.preguntas details,.final .pri')) {
    g.classList.add('rv'); const i = [...g.parentNode.children].filter(x => x.tagName === g.tagName).indexOf(g); g.style.setProperty('--n', Math.min(i, 3)); entra.observe(g);
  }
  const final = document.querySelector('.final .orbe');
  const alFinal = new IntersectionObserver(e => { if (e[0].isIntersecting) { final.classList.add('ve'); alFinal.disconnect(); } }, { threshold: .6 }); alFinal.observe(final);

  // ── El aro que escucha: rayitas alrededor que suben y bajan como una voz ──
  const aros = todos('.orbe').map(caja => {
    const c = caja.querySelector('canvas'), x = c.getContext('2d'), N = 96; let cerca = false, id = 0, antes = 0, lado = 0;
    const medir = () => { const d = Math.min(devicePixelRatio || 1, 2); lado = c.clientWidth; c.width = c.height = Math.round(lado * d); x.setTransform(d, 0, 0, d, 0, 0); };
    const pinta = t => {
      const u = lado / 3.2, s = t / 1000; x.clearRect(0, 0, lado, lado); x.lineCap = 'round'; x.strokeStyle = '#F4F1EC'; x.lineWidth = Math.max(1.3, u * .017);
      // frases: la voz sube, respira y vuelve
      const voz = .3 + .7 * Math.pow(Math.max(0, Math.sin(s * .9) * .6 + Math.sin(s * 2.3 + 1) * .4), .8);
      for (let i = 0; i < N; i++) {
        const g = i / N * 360; if (g > 2 && g < 86) continue;   // el hueco donde vive el punto
        const a = g * Math.PI / 180, borde = Math.min(1, Math.min(Math.abs(g - 86), Math.abs(362 - g)) / 26);
        const f = Math.abs(Math.sin(a * 3 + s * 2.1) * .5 + Math.sin(a * 7 - s * 3.3) * .3 + Math.sin(a * 13 + s * 5.2) * .2);
        const r0 = 1.31 * u, l = (.018 + .15 * f * voz * borde) * u, k = Math.cos(a), y = -Math.sin(a), m = lado / 2;
        x.globalAlpha = (.3 + .7 * f) * (.25 + .75 * borde); x.beginPath(); x.moveTo(m + k * r0, m + y * r0); x.lineTo(m + k * (r0 + l), m + y * (r0 + l)); x.stroke();
      }
    };
    const paso = t => { id = 0; if (!cerca || quieto || document.hidden) return; if (t - antes > 30) { antes = t; pinta(t); } id = requestAnimationFrame(paso); };
    const yo = { anda() { if (!id && cerca && !quieto) id = requestAnimationFrame(paso); } };
    new ResizeObserver(() => { medir(); pinta(1400); }).observe(c);
    new IntersectionObserver(e => { cerca = e[0].isIntersecting; yo.anda(); }).observe(caja);
    return yo;
  });

  // ── Escenas: videos cortos sin sonido; se piden al acercarse y andan solo a la vista ──
  const av1 = (() => { const r = document.createElement('video').canPlayType('video/webm; codecs="av01.0.04M.08"'); return r === 'probably' || r === 'maybe'; })();
  const fuente = n => 'm/' + n + (av1 ? '.webm' : '.mp4');
  const escenas = todos('.escena').map(caja => {
    const v = document.createElement('video'); v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.preload = 'none'; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true; v.disableRemotePlayback = true;
    caja.append(v); const e = { caja, v, cerca: false, ve: false };
    v.addEventListener('playing', () => caja.classList.add('anda'));
    v.addEventListener('error', () => { if (/\.webm$/.test(v.src)) { v.src = v.src.replace(/\.webm$/, '.mp4'); aplicar(e); } });
    new IntersectionObserver(x => { e.cerca = x[0].isIntersecting; aplicar(e); }, { rootMargin: '150px 0px' }).observe(caja);
    new IntersectionObserver(x => { e.ve = x[0].isIntersecting; aplicar(e); }, { threshold: .3 }).observe(caja);
    return e;
  });
  function aplicar(e) {
    if (quieto || ahorra) { e.v.pause(); return; }
    if (e.cerca && !e.v.src) { e.v.src = fuente(e.caja.dataset.clip); e.v.preload = 'auto'; }
    if (e.ve && !document.hidden && !$('cine').open) { const p = e.v.play(); if (p) p.catch(() => {}); } else e.v.pause();
  }
  document.addEventListener('visibilitychange', () => { escenas.forEach(aplicar); aros.forEach(a => a.anda()); });

  // «Cómo funciona»: cada frase se enciende con su parte del video
  const ritmo = todos('#ritmo li'), hace = escenas.find(e => e.caja.dataset.clip === 'hace'), CORTES = [0, 2.85, 5.5, 9.5];
  const compas = () => {
    const t = hace.v.currentTime, vivo = !hace.v.paused && hace.caja.classList.contains('anda');
    ritmo.forEach((li, i) => { const p = Math.min(1, Math.max(0, (t - CORTES[i]) / (CORTES[i + 1] - CORTES[i]))); li.querySelector('i').style.transform = 'scaleX(' + (vivo ? p : 0) + ')'; });
    if (vivo) requestAnimationFrame(compas);
  };
  hace.v.addEventListener('playing', () => requestAnimationFrame(compas)); hace.v.addEventListener('pause', compas);

  // ── Los rieles: se dibujan a la medida de cada pantalla y el punto baja por ellos con el dedo ──
  const NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
  const rieles = todos('.riel').map((caja, i) => {
    const bola = document.createElement('i'); bola.className = 'bola'; caja.append(bola);
    const r = { caja, bola, puntos: [], alto: 0, p: -1, va: 0, cerca: false };
    const trazar = () => {
      const w = caja.clientWidth, h = caja.clientHeight, ancho = w > 990, m = ancho ? w * .14 : 46, c = ancho ? 90 : 40; if (!w || !h) return;
      const esc = caja.parentNode.querySelector('.escena').getBoundingClientRect(), yo = caja.getBoundingClientRect(), fin = esc.left - yo.left + esc.width * .52;
      const espejo = i % 2, X = v => (espejo ? w - v : v), F = espejo ? w - fin : fin, y = f => (h * f).toFixed(1);
      const d = `M${X(-40)} ${y(.04)} L${X(w - m)} ${y(.26)} C${X(w - m + c)} ${y(.31)} ${X(w - m + c)} ${y(.45)} ${X(w - m)} ${y(.47)} L${X(m)} ${y(.66)} C${X(m - c)} ${y(.7)} ${X(m - c)} ${y(.84)} ${X(m)} ${y(.85)} L${X(Math.max(m + 30, F - 14))} ${y(.95)}`;
      caja.querySelector('svg')?.remove();
      const s = el('svg', { 'aria-hidden': 'true' }), g = 'oro' + i, oro = el('linearGradient', { id: g, x1: 0, y1: 0, x2: 0, y2: h, gradientUnits: 'userSpaceOnUse' });
      for (const [o, k] of [[0, '#F0C978'], [.5, '#D9A552'], [1, '#C48F3E']]) oro.append(el('stop', { offset: o, 'stop-color': k }));
      const defs = el('defs', {}); defs.append(oro); s.append(defs);
      const via = (dx, dy, a) => { const n = el('path', { d, transform: `translate(${dx} ${dy})`, ...a }); s.append(n); return n; };
      via(16, 30, { stroke: '#1d0a05', 'stroke-opacity': .3 }); via(16, 38, { stroke: '#1d0a05', 'stroke-opacity': .3 });
      const guia = via(0, 12, { stroke: `url(#${g})` }), L = guia.getTotalLength(), postes = el('g', { stroke: '#8a5f28' });
      for (let q = 60; q < L - 20; q += ancho ? 130 : 84) { const p = guia.getPointAtLength(q); postes.append(el('path', { d: `M${p.x} ${p.y + 14}l6 13` }), el('circle', { cx: p.x + 7, cy: p.y + 30, r: 3.6, fill: '#C48F3E', stroke: 'none' })); }
      s.append(postes); via(0, 20, { stroke: `url(#${g})` });
      caja.prepend(s);
      r.puntos = []; r.alto = h; for (let q = 0; q <= 160; q++) { const p = guia.getPointAtLength(L * q / 160); r.puntos.push([p.x, p.y - 2]); }
      const u = r.puntos[160], cae = ancho ? 70 : 46; for (let q = 1; q <= 14; q++) r.puntos.push([u[0] + (espejo ? -1 : 1) * q * 1.6, u[1] + cae * (q / 14) ** 2]);   // y del riel, al celular
      r.p = -1; mover();
    };
    new ResizeObserver(trazar).observe(caja);
    new IntersectionObserver(e => { r.cerca = e[0].isIntersecting; mover(); }, { rootMargin: '30% 0px' }).observe(caja);
    return r;
  });
  let cuadro = 0;
  function mover() { if (!cuadro) cuadro = requestAnimationFrame(rodar); }
  function rodar() {
    cuadro = 0; let sigue = false; const vh = innerHeight;
    for (const r of rieles) {
      if (!r.cerca || !r.puntos.length) continue;
      const b = r.caja.getBoundingClientRect(), meta = Math.min(1, Math.max(0, (vh * .74 - b.top) / (r.alto * 1.18)));
      if (quieto) r.va = .34; else { r.va = r.p < 0 ? meta : r.va + (meta - r.va) * .16; if (Math.abs(meta - r.va) > .0006) sigue = true; else r.va = meta; }
      if (r.va === r.p) continue; r.p = r.va;
      const k = r.va * (r.puntos.length - 1), i = Math.floor(k), f = k - i, a = r.puntos[i], c = r.puntos[Math.min(i + 1, r.puntos.length - 1)];
      r.bola.style.transform = `translate3d(${a[0] + (c[0] - a[0]) * f}px,${a[1] + (c[1] - a[1]) * f}px,0)`;
      r.bola.style.opacity = r.va < .97 ? 1 : Math.max(0, (1 - r.va) / .03);
    }
    if (sigue) mover();
  }
  const alBajar = () => { $('barra').classList.toggle('bajo', scrollY > 24); mover(); };
  addEventListener('scroll', alBajar, { passive: true }); alBajar();

  // ── El cine: los tres videos completos, con su sonido, solo cuando alguien los pide ──
  const VIDEOS = {
    futuro: ['El futuro te escucha', 'Un punto de luz cruza un teclado enorme: «Durante años aprendimos el idioma de las máquinas. Hoy, una máquina aprendió el tuyo». El punto cae sobre un aro blanco y forma el logo de Nexa. En la pantalla de un celular se ve cómo alguien pide «Escríbele a Camila por WhatsApp: ya voy para allá», Nexa se lo repite y lo envía. Después guarda un recordatorio para las tres de la tarde, dice que un billete es de 50.000 pesos, lee un recibo de la luz y, al oír «ayuda», llama a Marta y manda la ubicación. Termina con: «Todo, sin tocar un botón. Nexa. El futuro te escucha». Pantallas reales de la app con datos de ejemplo.'],
    palabra: ['Di una palabra', 'Una bola naranja baja rodando por rieles dorados en una pared de color tierra y pasa por varias frases en relieve. En «léeme los mensajes», un celular muestra que escribieron tres personas y envía la respuesta. En «recuérdamelo», guarda una cita de odontología para el viernes a las 10:30. En «¿qué tengo al frente?», reconoce un pocillo, unas llaves y un celular. En «ayuda» cae la noche, el celular llama a Marta y se van encendiendo las ventanas. Al final, la bola completa el aro: «Nexa hace el resto. Para Android, de Lurveta». Pantallas reales de la app con datos de ejemplo.'],
    recorrido: ['Un recorrido por Lurveta', 'La cámara camina por una casa de arcos y paredes de color tierra. En cada sala hay una pantalla de Lurveta: Academy, Biblioteca con juegos, mods, apps y software, Videos, Blogs, Chats, Business y Nexa. Sale a un patio con agua, de noche, y termina con: «Lurveta. Tu casa para crear». Pantallas reales de la plataforma, con datos de ejemplo.'],
  };
  const cine = $('cine'), cv = cine.querySelector('video'); let volver = null;
  if (typeof cine.showModal !== 'function') return;
  for (const b of todos('[data-cine]')) b.addEventListener('click', () => {
    const n = b.dataset.cine, [t, d] = VIDEOS[n]; volver = b;
    $('cine-t').textContent = t; $('cine-d').textContent = d; cine.querySelector('details').open = false;
    if (cv.dataset.de !== n) { cv.dataset.de = n; cv.poster = 'm/' + n + '.webp'; cv.src = fuente(n); }
    raiz.classList.add('cine'); cine.showModal(); $('cine-t').focus(); escenas.forEach(aplicar);
    cv.currentTime = 0; const p = cv.play(); if (p) p.catch(() => {});
  });
  cv.addEventListener('error', () => { if (/\.webm$/.test(cv.src)) { cv.src = cv.src.replace(/\.webm$/, '.mp4'); cv.play().catch(() => {}); } });
  $('cine-x').onclick = () => cine.close();
  cine.addEventListener('click', e => { if (e.target === cine) cine.close(); });
  cine.addEventListener('close', () => { cv.pause(); raiz.classList.remove('cine'); if (volver) volver.focus(); escenas.forEach(aplicar); });
})();
