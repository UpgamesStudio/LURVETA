// Los botones de la home son puertas corredizas: la hoja es el enlace de siempre, detrás está la casa encendida.
// Se corre con el dedo o el ratón; un toque la entreabre y enseña, un segundo toque abre. Teclado y lector de pantalla abren directo. El selector es solo del prototipo.
(() => {
  'use strict';
  const raiz = document.documentElement, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, t) => a + (b - a) * t, suave = x => x * x * (3 - 2 * x), curva = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const calma = () => raiz.classList.contains('quieto'), ahora = () => performance.now(), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }, caja = e => e.getBoundingClientRect(), casa = $('#casa');
  const resorte = (x, v, meta, k, c, dt) => { const n = Math.ceil(dt / .006), h = dt / n; for (let i = 0; i < n; i++) { v += (k * (meta - x) - c * v) * h; x += v * h; } return [x, v]; };   // pasos cortos: se mueve igual a 120 que a 20 cuadros
  const AJAR = 11, ASP = 4;   // entreabierta en reposo, y proporción de las imágenes
  const DENTRO = { web: { src: 'm/dentro-dia.webp', fx: .245, fy: .48, z: 1.35 }, nexa: { src: 'm/dentro-noche.webp', fx: .715, fy: .52, z: 2.1 } };

  // ── Piezas ──
  const juegos = [];
  function arma(b, clase) {
    const tipo = b.matches('[data-pronto]') ? 'pronto' : /\/nexa\//.test(b.href) ? 'nexa' : 'web', chica = clase === 'tres' && tipo !== 'web', izq = tipo === 'nexa';
    const el = nuevo('span', `puerta juego p-${tipo}${chica ? ' chica' : ''}${izq ? ' izq' : ''}${tipo === 'pronto' ? ' cerrada' : ''}${chica && tipo === 'nexa' ? ' segunda' : ''}`); b.replaceWith(el); const capa = (t, c, p) => { const e = nuevo(t, c, p); e.setAttribute('aria-hidden', 'true'); return e; };
    $('i', b)?.remove(); let det = $('small', b); det?.remove(); const nombre = b.textContent.trim(), tx = nuevo('span', 'tx'), letra = nuevo('span', 'letra'); b.textContent = ''; if (chica) { const [a, ...r] = nombre.split(' '); nuevo('small', '', tx).textContent = a; tx.append(' ' + r.join(' ')); } else tx.textContent = nombre;
    const j = { el, b, tipo, s: izq ? -1 : 1, chica, sala: el.closest('.sala'), zona: null, x: 0, v: 0, dentro: DENTRO[tipo === 'nexa' ? 'nexa' : 'web'] };
    b.append(letra); letra.append(tx); if (!det && clase === 'tres') { det = capa('small'); det.textContent = 'Sin instalar nada'; } if (det) { det.className = 'det'; const fin = nuevo('span', 'fin'); letra.append(' ', fin); fin.append(det); j.pide = capa('span', 'pide', fin); } else { el.classList.add('sola'); j.pide = capa('span', 'pide', letra); }
    j.marco = nuevo('span', 'marco', el); if (tipo !== 'pronto') { j.vano = capa('img', 'vano', j.marco); j.vano.alt = ''; j.vano.decoding = 'async'; j.vano.loading = 'lazy'; j.vano.src = j.dentro.src; } if (j.vano) j.brasa = capa('span', 'brasa', j.marco); j.marco.append(b); j.piso = capa('span', 'luzpiso', el);
    j.sombra = capa('span', 'sombra', b); capa('span', 'canto', b); if (tipo !== 'pronto') { j.tira = capa('span', 'tirador', b); b.insertAdjacentHTML('beforeend', '<svg class="flecha" viewBox="0 0 34 20" aria-hidden="true"><path d="M1 10h31M24 2l8 8-8 8"/></svg>'); j.flecha = $('.flecha', b); }
    b.classList.add('bt'); b.draggable = false; j.letra = letra; j.tx = tx; el._j = j; juegos.push(j); oye(j); return j;
  }
  // Las medidas se toman una vez, con la puerta quieta; nunca a mitad del gesto. El recorrido termina antes de que la primera letra toque el borde
  const DICE = { toca: ['Desliza, o toca otra vez', 'Toca otra vez'], suelta: ['Suelta para abrir', 'Suelta'] };
  function mide(j) {
    const W = j.el.clientWidth, H = j.el.clientHeight; if (!W) return; j.W = W; j.H = H; j.yo = H / 2; const t = j.pide.textContent; j.pide.textContent = DICE.toca[+j.chica]; const l = j.letra, libre = j.s > 0 ? W - l.offsetLeft - l.offsetWidth : l.offsetLeft; j.pide.textContent = t; j.ajar = j.tipo === 'pronto' ? 0 : AJAR;
    j.largo = j.tipo === 'pronto' ? 30 : Math.round(lim(libre - j.ajar - 13, 42, W * .4)); j.L = j.largo * j.s; j.c = j.s > 0 ? j.ajar + 21 : W - j.ajar - 21; if (j.flecha) j.flecha.style.display = libre > (j.chica ? 50 : 62) ? '' : 'none';
    if (j.vano) { const d = j.dentro; j.ih = H * d.z; j.iw = j.ih * ASP; const o = j.ajar + j.largo; j.ix = (j.s > 0 ? o / 2 : W - o / 2) - j.iw * d.fx; j.iy = H * .52 - j.ih * d.fy; j.vano.style.width = j.iw + 'px'; j.vano.style.height = j.ih + 'px'; } j.listo = true;
  }
  const corre = j => -j.s * 9 * (1 - lim(j.x * j.s / j.largo, 0, 1));   // la casa de atrás se mueve un poco menos que la puerta: da profundidad
  const pideTexto = (j, k) => { if (k) { const t = DICE[k][+j.chica]; if (j.pide.textContent !== t) j.pide.textContent = t; } j.el.classList.toggle('pidiendo', !!k); };

  // ── Entrar: el vano crece desde donde está la puerta hasta ser toda la pantalla. El enlace ya salió: nada lo espera ──
  const jamba = nuevo('div', 'jamba', document.body), paso = nuevo('div', 'paso', document.body), contra = nuevo('div', '', paso), foto = nuevo('img', '', contra); foto.alt = ''; for (const e of [jamba, paso]) e.setAttribute('aria-hidden', 'true'); const ent = { j: null, e: 0, a: 0, t0: 0, de: 0 }, EN = 1150, SALE = 720;
  function alista(j) { if (!j.vano || calma()) return; if (foto.getAttribute('src') !== j.dentro.src) { foto.src = j.dentro.src; foto.decode?.().catch(() => { /* se verá al cargar */ }); } }
  function entra(j) {
    if (calma() || !j.vano) return; alista(j); const r = caja(j.el), W = paso.offsetWidth, H = paso.offsetHeight, d = j.dentro; Object.assign(ent, { j, a: 1, t0: ahora(), de: 0, e: 0, r, W, H, p0: j.ajar + j.x * j.s, ab: undefined, h0: j.ih, X0: r.left + j.ix + j.iw * d.fx, Y0: r.top + j.iy + j.ih * d.fy }); foto.style.height = H + 'px'; foto.style.width = H * ASP + 'px'; jamba.classList.toggle('nexa', j.el.classList.contains('segunda')); j.el.classList.add('abierta'); raiz.classList.add('entrando');
  }
  // Solo se mueven capas (transform): la caja crece, y la imagen de adentro se corrige para no estirarse
  const cubre = (e, x0, y0, x1, y1, a) => { const sx = (x1 - x0) / a.W, sy = (y1 - y0) / a.H; e.style.transform = `translate3d(${x0.toFixed(2)}px,${y0.toFixed(2)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})`; return [sx, sy]; };
  function pintaEntrada() {
    const a = ent, j = a.j; if (!j) return false; if (!a.a) raiz.classList.remove('entrando'); const t = lim((ahora() - a.t0) / (a.a ? EN : SALE)); a.e = a.a ? t : a.de * (1 - t); if (!a.a && t >= 1) { j.el.classList.remove('abierta'); paso.style.visibility = jamba.style.visibility = 'hidden'; a.j = null; return false; }
    const e = a.e, r = a.r, d = j.dentro, g = curva(lim((e - .06) / .94)), q = suave(lim((e - .05) / .36)), ab = mez(a.p0, j.W, q); a.ab = ab;
    const x0 = mez(j.s > 0 ? r.left : r.right - ab, 0, g), x1 = mez(j.s > 0 ? r.left + ab : r.right, a.W, g), y0 = mez(r.top, 0, g), y1 = mez(r.bottom, a.H, g), k = Math.min(1, e * 9) * (3 + 27 * g) * (1 - g * .2);
    cubre(jamba, x0 - k, y0 - k, x1 + k, y1 + k, a); const [sx, sy] = cubre(paso, x0, y0, x1, y1, a), rd = 6 * (1 - g); paso.style.borderRadius = `${(rd / sx).toFixed(1)}px / ${(rd / sy).toFixed(1)}px`; jamba.style.borderRadius = `${((rd + k * .3) / sx).toFixed(1)}px / ${((rd + k * .3) / sy).toFixed(1)}px`; paso.style.visibility = jamba.style.visibility = 'visible';
    const X = mez(a.X0, a.W / 2, g), Y = mez(a.Y0, a.H * .48, g), h = Math.max(a.h0, (Y - y0) / d.fy, (y1 - Y) / (1 - d.fy), (X - x0) / ASP / d.fx, (x1 - X) / ASP / (1 - d.fx)) * (1 + .3 * g * g);   // siempre cubre el vano y se acerca un poco más que él
    contra.style.transform = `scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})`; foto.style.transform = `translate3d(${(X - x0 - h * ASP * d.fx).toFixed(2)}px,${(Y - y0 - h * d.fy).toFixed(2)}px,0) scale(${(h / a.H).toFixed(5)})`; return t < 1;
  }

  let pasa = false, ultimo = 0; const clic = j => { pasa = true; j.b.click(); pasa = false; };
  function abre(j) { j.abierto = ahora(); vibra(16); pideTexto(j); entra(j); clic(j); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), calma() ? 500 : 2100); pide(); }
  function limpia(j, ya) { clearTimeout(j.fin); j.dedo = null; j.ense = 0; pideTexto(j); if (ent.j === j) { if (ya) { ent.a = 0; ent.e = ent.de = 0; ent.t0 = -1e4; } else { ent.de = ent.e; ent.a = 0; ent.t0 = ahora(); } } j.abierto = 0; if (ya) j.x = j.v = 0; else if (!calma()) { j.x = j.s * j.largo; j.v = 0; } pide(); }
  addEventListener('pageshow', e => { if (e.persisted) juegos.forEach(j => limpia(j, true)); }); document.addEventListener('visibilitychange', () => { if (document.hidden) juegos.forEach(j => j.abierto && limpia(j, true)); else pide(); });

  // ── El dedo ──
  function toque(j) {
    if (j.tipo === 'pronto') { j.v = 120; return clic(j); } if (j.ense && ahora() - j.ense < 3400) { j.ense = 0; return abre(j); }
    juegos.forEach(q => { q.ense = 0; }); j.ense = ahora(); pideTexto(j, 'toca'); clearTimeout(j.diceT); j.diceT = setTimeout(() => !j.dedo && pideTexto(j), 3200); if (!calma()) j.v = j.s * j.largo * 2.5;
  }
  function oye(j) {
    const { el } = j, tope = j.tipo === 'pronto';
    el.addEventListener('pointerdown', e => {
      if (e.button || j.dedo || j.abierto) return; e.stopPropagation(); ultimo = ahora(); if (!j.listo) mide(j); alista(j);
      j.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, lejos: 0, desde: j.x, quita: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* dedo de prueba */ } pide();
    });
    el.addEventListener('pointermove', e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; const dt = Math.max(1, e.timeStamp - d.t), k = Math.min(1, dt / 36);
      if (!d.lejos) d.quita = -(e.clientX - d.x0);   // el celular retiene los primeros píxeles del gesto: se recuperan poco a poco, sin salto
      d.vx += ((e.clientX - d.x) / dt - d.vx) * k; d.x = e.clientX; d.y = e.clientY; d.t = e.timeStamp; d.lejos = Math.max(d.lejos, Math.hypot(d.x - d.x0, d.y - d.y0), .1); pide();
    });
    const fin = ok => e => {
      const d = j.dedo; if (!d || e.pointerId !== d.id) return; ultimo = ahora(); j.dedo = null; j.arm = false; if (e.timeStamp - d.t > 80) d.vx = 0; if (ok && d.lejos < 8) { toque(j); return pide(); } pideTexto(j);
      const r = (d.desde + d.x - d.x0) * j.s, p = r / j.largo, v = d.vx * j.s; j.v = lim(d.vx, -2.4, 2.4) * 1000;
      if (tope) { j.v = 0; if (ok && Math.abs(r) > 14) { vibra(8); clic(j); } } else if (ok && (p > .62 && v > -.25 || p > .22 && v > .5)) { abre(j); } pide();
    };
    el.addEventListener('pointerup', fin(true)); el.addEventListener('pointercancel', fin(false));
    el.addEventListener('click', e => {   // el dedo ya decidió: aquí solo pasan el teclado, el lector de pantalla y lo que abre el propio gesto
      if (pasa) return; if (ahora() - ultimo < 700) { e.preventDefault(); e.stopPropagation(); return; } if (j.tipo !== 'pronto' && !calma() && !e.ctrlKey && !e.metaKey) { if (!j.listo) mide(j); j.abierto = ahora(); entra(j); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), 2100); pide(); }
    }, true);
    el.addEventListener('contextmenu', e => { if (ahora() - ultimo < 1500 && e.pointerType !== 'mouse') e.preventDefault(); }); el.addEventListener('dragstart', e => e.preventDefault());
    const mira = o => { j.sobre = o; pide(); }; el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') mira(true); }); el.addEventListener('pointerleave', () => mira(false)); el.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) mira(true); }); el.addEventListener('focusout', () => mira(false));
  }

  // ── Movimiento: la puerta pesa. Sigue el dedo exacto, se asienta al final y vuelve sola si te arrepientes ──
  function mueve(j, dt) {
    const d = j.dedo, L = j.largo, cierra = j.ajar; let x = j.x * j.s, v = j.v * j.s;
    if (d) {
      d.quita *= Math.exp(-dt * 11); let r = (d.desde + d.x - d.x0 + d.quita) * j.s; if (d.lejos < .1) r = x; const a = r / L;
      if (j.tipo === 'pronto') r = 9 * Math.tanh(r / 60); else if (r < 0) r = -cierra * (1 - Math.exp(r / 14)); else if (a > 1) r = L + 6 * (1 - Math.exp(-(a - 1) * L / 40)); else if (a > .8) r = L * mez(a, 1, suave(lim((a - .8) / .2)));
      v = (r - x) / Math.max(dt, .001); x = r; const arm = j.tipo !== 'pronto' && x >= L * .985; if (arm && !j.arm) { j.armT = ahora(); vibra(10); } j.arm = arm; if (arm && ahora() - j.armT > 380) pideTexto(j, 'suelta'); else if (!arm && d.lejos > 8) pideTexto(j);
    } else if (j.abierto) { if (ent.j === j) { x = ent.ab === undefined ? x : ent.ab - cierra; } else x = L; v = 0; }
    else {
      const m = j.sobre && j.tipo !== 'pronto' ? 12 : 0; if (calma()) { x = m; v = 0; } else if (j.ense && ahora() - j.ense < 420) [x, v] = resorte(x, v, L * .55, 120, 20, dt); else [x, v] = resorte(x, v, m, 130, 19, dt);
      if (j.tipo !== 'pronto' && x < -cierra) { x = -cierra; v = -v * .22; } if (x > L * 1.02 && v > 0) { x = L * 1.02; v = 0; }
      if (Math.abs(v) < 2 && Math.abs(x - m) < .15 && !(j.ense && ahora() - j.ense < 420)) { x = m; v = 0; j.x = x * j.s; j.v = 0; return pinta(j, x), false; }
    }
    j.x = x * j.s; j.v = v * j.s; pinta(j, x); return true;
  }
  function pinta(j, x) {
    const a = lim(x / j.largo, 0, 1); j.b.style.transform = `translate3d(${(j.s * (j.ajar + x)).toFixed(2)}px,0,0)`; if (!j.vano) return;
    j.vano.style.transform = `translate3d(${(j.ix + (j.abierto ? 0 : corre(j))).toFixed(2)}px,${j.iy.toFixed(2)}px,0)`; j.brasa.style.opacity = j.abierto ? 0 : (.9 * (1 - suave(lim(x / 26)))).toFixed(3); j.sombra.style.opacity = (.35 + .65 * lim(x / 30)).toFixed(2); j.piso.style.opacity = (.16 + .84 * a).toFixed(3); j.piso.style.transform = `translate3d(${(j.s * x * .5).toFixed(1)}px,0,0) scaleX(${(.55 + .6 * a).toFixed(3)})`; j.tira.style.setProperty('--lleno', suave(lim((a - .8) / .2)).toFixed(2)); if (!j.abierto) j.flecha.style.opacity = (1 - suave(lim(a * 2.6))).toFixed(2); else j.flecha.style.opacity = '';
  }

  // ── Un solo reloj: trabaja mientras algo se mueve y se apaga en reposo ──
  let pedido = 0, antes = 0; const pide = () => { pedido ||= requestAnimationFrame(late); }, visible = j => j.ve && !document.hidden && (!j.sala || j.sala.classList.contains('ve')) && (!casa.contains(j.el) || +casa.style.opacity !== 0);
  function late(t) {
    pedido = 0; const dt = antes ? lim((t - antes) / 1000, .001, .1) : 1 / 60; antes = t; let sigue = pintaEntrada();
    for (const j of juegos) { if (!j.listo) mide(j); if (!j.W || !visible(j) && !j.abierto && j.pintada) continue; if (mueve(j, dt)) sigue = true; j.pintada = true; } if (sigue) pide(); else antes = 0;
  }
  const mira = new IntersectionObserver(es => { es.forEach(e => { e.target._j.ve = e.isIntersecting; }); pide(); }), talla = new ResizeObserver(es => { es.forEach(e => { const j = e.target._j; if (!j.dedo && !j.abierto) { j.listo = j.pintada = false; } }); pide(); });
  todos('.tres .pri,.tres .sec').forEach(b => arma(b, 'tres')); todos('.puertas3 li,.fila,.texto .sala').forEach(p => { const b = $('.pri,.sec', p); if (!b || b.closest('.puerta')) return; const s = nuevo('span', 'cajon'); b.replaceWith(s); s.append(b); arma(b, p.matches('li') ? 'final' : 'sala'); });
  juegos.forEach(j => { mira.observe(j.el); talla.observe(j.el); if (j.sala) new MutationObserver(pide).observe(j.sala, { attributes: true, attributeFilter: ['class'] }); }); for (const e of [casa, raiz]) new MutationObserver(pide).observe(e, { attributes: true, attributeFilter: ['class'] }); document.fonts?.ready.then(() => { juegos.forEach(j => { j.listo = false; }); pide(); });
  setInterval(() => { if (calma() || document.hidden || ent.j) return; const q = juegos.find(j => visible(j) && j.tipo !== 'pronto' && !j.dedo && !j.abierto && !j.sobre && !j.v && Math.abs(j.x) < 1); if (q) { q.v = q.s * 250; pide(); } }, 4800);   // en reposo, la puerta se entreabre de vez en cuando

  // ── Selector: solo en el prototipo ──
  const N = ['Cobalto', 'Violeta', 'Lima'], prueba = nuevo('button', 'probador', document.body), cartel = nuevo('div', 'cartel', document.body); prueba.type = 'button'; cartel.setAttribute('role', 'status'); let tc = 0;
  function pon(i, dilo) {
    if (raiz.dataset.b) juegos.forEach(j => limpia(j, true)); raiz.dataset.b = i + 1; try { localStorage.setItem('puerta', i); } catch { /* sin guardar */ } prueba.innerHTML = `<span>Color</span><u aria-hidden="true">${N.map((_, k) => `<s${k === i ? ' class="ve"' : ''}></s>`).join('')}</u>`; prueba.setAttribute('aria-label', `Probar otro color de botones. Ahora: ${N[i]}, ${i + 1} de ${N.length}`);
    pide(); if (dilo) { cartel.textContent = N[i]; cartel.classList.add('ve'); clearTimeout(tc); tc = setTimeout(() => cartel.classList.remove('ve'), 1100); }
  }
  addEventListener('scroll', () => prueba.classList.toggle('lejos', scrollY > innerHeight * .4), { passive: true });
  let ini = 0; try { ini = +localStorage.getItem('puerta') || 0; } catch { /* sin guardar */ } prueba.onclick = () => pon((+raiz.dataset.b) % N.length, true); pon(ini % N.length); window.__gestos = { pon, juegos, cam: ent };
})();
