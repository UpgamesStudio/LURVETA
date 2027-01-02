// Home de Lurveta (prototipo): las salas que se recorren, el campo de puntos (campo.js), los videos, crear, ganar, los controles y las preguntas. Sin librerías.
(() => {
  'use strict';
  const $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const raiz = document.documentElement; raiz.classList.add('js'); const casa = $('#casa'), barra = $('#barra'), ancho = matchMedia('(min-width:64rem)');
  const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = x => x * x * (3 - 2 * x), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── El menú que se camina: la luz va a la opción elegida ──
  function riel(nav) {
    const caja = $('.riel-in', nav), bs = todos('button', caja), bola = $('.bolita', caja); let n = 0;
    const mueve = () => { const b = bs[n]; bola.style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - bola.offsetWidth / 2}px)`; }; new ResizeObserver(mueve).observe(caja);
    return { bs, ve(i) { n = i; bs.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); mueve(); const b = bs[i]; caja.scrollTo({ left: b.offsetLeft - (caja.clientWidth - b.offsetWidth) / 2, behavior: quieto ? 'auto' : 'smooth' }); } };
  }
  const muestra = (salas, i) => salas.forEach((s, k) => { s.classList.toggle('ve', k === i); s.inert = k !== i; });
  function desliza(zona, alPasar) {   // en el celular también se pasa deslizando el dedo
    let x0 = null, y0 = 0; zona.style.touchAction = 'pan-y';
    zona.addEventListener('pointerdown', e => { x0 = e.target.closest('.riel') || e.pointerType === 'mouse' ? null : e.clientX; y0 = e.clientY; });
    zona.addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 50 && Math.abs(d) > Math.abs(e.clientY - y0) * 1.6) alPasar(d < 0 ? 1 : -1); });
  }

  // ── Lo que dibuja la pared en cada sala, alrededor de su pantalla (x, y van de -1 a 1 en el equipo; c, f son puntos) ──
  const az = n => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
  const SALAS = [
    { id: 'entrada', dibujo(x, y, c, f) { const pc = ancho.matches, R = pc ? 27 : 25, cy = pc ? 0 : 1, d = Math.hypot(c, f - cy), g = Math.atan2(f - cy, c), boca = g > -1.32 && g < -.25, p = Math.hypot(c - R * .83, f - cy + R * .83); return p < R * .2 ? 1.6 : Math.abs(d - R) < (pc ? 3.4 : 3) && !boca ? .72 : 0; } },
    { id: 'academy', letras: 'ACADEMY', dibujo(x, y, c, f) { const r = Math.floor(f / 3), sang = Math.floor(az(r) * 4) * 4, largo = 8 + az(r + 50) * 34, k = ((c + 60) % 64) - sang; return f % 3 === 0 && k > 0 && k < largo && (k % 9) < 7 ? .42 : 0; } },
    { id: 'biblioteca', letras: 'BIBLIOTECA', dibujo(x, y, c, f) { const a = ((c % 11) + 11) % 11, b = ((f % 9) + 9) % 9, n = az(Math.floor(c / 11) * 13 + Math.floor(f / 9)); return a < 9 && b < 7 ? (a === 0 || a === 8 || b === 0 || b === 6 ? .36 : n > .6 ? .3 : 0) : 0; } },
    { id: 'videos', letras: 'VIDEOS', dibujo(x, y, c, f) { const h = Math.abs(Math.sin(c * .31) * Math.sin(c * .083 + 1)) * 15 + 2; return Math.abs(f) < h && c % 2 === 0 ? .44 : 0; } },
    { id: 'blogs', letras: 'BLOGS', dibujo(x, y, c, f) { const r = ((f + 40) % 24), k = ((c + 60) % 40); return k < 34 && (r < 2 && k < 20 || r > 3 && r < 12 && (k === 0 || k === 33 || r === 4 || r === 11) || r > 13 && r % 2 === 0 && k < 30) ? .36 : 0; } },
    { id: 'chats', letras: 'CHATS', dibujo(x, y, c, f) { const r = Math.floor((f + 60) / 8), b = (f + 60) % 8, der = r % 2, l = 16 + az(r) * 16, k = der ? 32 - c : c + 32; return b < 6 && k > 0 && k < l && !((b === 0 || b === 5) && (k < 2 || k > l - 1.5)) ? .34 : 0; } },
    { id: 'business', letras: 'BUSINESS', dibujo(x, y, c, f) { const k = Math.floor((c + 60) / 4), h = 5 + az(k) * 9 + (k - 8) * .9; return (c + 60) % 4 < 3 && f < 16 && f > 16 - h * 1.5 ? .4 : 0; } },
    { id: 'ia', letras: 'NEXA', dibujo(x, y, c, f) { const d = Math.hypot(c, f); return d % 8 < 1.3 ? .62 - d * .007 : 0; } },
  ];

  // ── El campo ──
  const lienzo = $('#campo'), C = window.Campo(lienzo), S = C.S, NIT = Math.min(devicePixelRatio || 1, ancho.matches ? 1.5 : 2); let nit = NIT; const FIJO = navigator.webdriver;   // en las pruebas la nitidez no cambia
  const textos = todos('.sala', $('.salas')), equipos = todos('.eq'), hueco = $('.equipos'), rCasa = riel($('.riel', casa)), textoDe = i => textos.find(s => s.dataset.sala === SALAS[i].id), rem = () => parseFloat(getComputedStyle(raiz).fontSize);
  let act = 0, camina = null, lugar = 0;   // camina: el paso de una sala a otra
  const sitio = i => { const m = rem(), r = hueco.getBoundingClientRect(), c = casa.getBoundingClientRect(), alto = casa.clientHeight; if (C.pc) return { x: r.left + r.width / 2, y: r.top - c.top + r.height / 2, w: r.width, h: r.height, fin: 1e4, letrero: m * 5.9 }; const fin = alto - 4.4 * m - textoDe(i).offsetHeight, a = (i ? 7.2 : 4.2) * m; return { x: C.W / 2, y: (a + fin) / 2, w: C.W, h: Math.max(120, fin - a), fin, letrero: 4.5 * m }; };

  const mundos = $('#mundos'), oro = $('#oro'), cuarto = $('#cuarto'), lago = $('#lago'), cintas = { video: $('#video .pantalla'), orbita: $('#orbita .pantalla') };
  let nCrear = 0, nGanar = 0, nPase = 0, giro = .5, empuje = 0, agarre = null, z = 0, vz = 0;
  const caja = e => e.getBoundingClientRect(), centro = e => { const r = caja(e); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const talla = e => Math.min(e.clientWidth * .47, e.clientHeight * .47, 330), figura = i => { const R = C.pc ? talla(mundos) * .98 : Math.min(mundos.clientWidth * .47, (mundos.clientHeight - 70) * .56); return [() => C.F.juego(R), () => C.F.app(R * 1.12), () => C.F.historia(R * 1.05), () => C.F.video2(R)][i](); };
  const pasillo = () => { const w = Math.min(cuarto.clientWidth * .84, 620), h = Math.min(cuarto.clientHeight * .84, 560); return C.F.controles(w, h, 6, nPase + 1); };
  const HAZ = {
    casa: () => { C.pared(SALAS, sitio); const a = C.formaPared(); C.luces(a, lugar * C.cols); return a; }, video: () => C.F.video(cintas.video.clientWidth, cintas.video.clientHeight), crear: () => figura(nCrear), orbita: () => C.F.video(cintas.orbita.clientWidth, cintas.orbita.clientHeight),
    ganar: () => C.F.lurs(talla(oro), nGanar), confianza: pasillo, preguntas: () => { const w = C.W * 1.12, h = lienzo.clientHeight * 1.06; return C.pc ? C.F.pregunta(w, h, -C.W * .39, -C.H * .1, C.H * .46) : C.F.reticula(w, h); }, entrar: () => C.F.horizonte(), marca: () => C.F.marca(abierta0 && abierta0.nexa),
  }, PARTES = Object.keys(HAZ).slice(0, 8), sec = k => document.getElementById(k);
  function asegura(k) { const s = S[k] ||= { off: [0, 0], esc: 1 }; if (!s.cur || s.cur.length !== C.N * 5) { s.cur = HAZ[k](); s.va = null; s.nueva = true; } return s; }

  // ── Dónde va cada forma según lo que has bajado ──
  let paradas = [], vh = 1, medidas = 0, sucio = true;
  function plano() {
    vh = innerHeight; const nueva = C.mide(nit); if (nueva) { for (const k in S) S[k].cur = null; } const y = e => caja(e).top + scrollY, max = raiz.scrollHeight - vh;
    paradas = [[0, vh * .1], [y(cintas.video) + cintas.video.offsetHeight / 2 - vh * .5, vh * .16], [y(sec('crear')) + (sec('crear').offsetHeight - vh) / 2, vh * .16], [y(cintas.orbita) + cintas.orbita.offsetHeight / 2 - vh * .5, vh * .16], [y(sec('ganar')) + (sec('ganar').offsetHeight - vh) / 2, vh * .16], [y(sec('confianza')) + (sec('confianza').offsetHeight - vh) / 2, vh * .16], [y(sec('preguntas')) + sec('preguntas').offsetHeight / 2 - vh / 2, Math.max(0, sec('preguntas').offsetHeight - vh * .8) / 2], [Math.min(max, y(lago) + lago.offsetHeight * .5 - vh * (C.pc ? .62 : .3)), vh * .05]];
    sucio = true; pide();
  }
  const dedo = new Float32Array(18); let punta = 0, viva = 0;
  addEventListener('pointermove', e => { if (quieto) return; const u = ((punta || 1) - 1) * 3; if (!viva || Math.hypot(e.clientX - dedo[u], e.clientY - dedo[u + 1]) > 20) { const n = (punta % 6) * 3; dedo[n] = e.clientX; dedo[n + 1] = e.clientY; dedo[n + 2] = 1; punta = punta % 6 + 1; viva = 1; } if (ancho.matches && act >= 0) { hueco.style.setProperty('--px', ((e.clientX / innerWidth - .5) * 2).toFixed(3)); hueco.style.setProperty('--py', ((e.clientY / innerHeight - .5) * 2).toFixed(3)); } pide(); }, { passive: true });

  // Abrir con «Señal»: los puntos de toda la página se ordenan en el aro de Lurveta, desde el botón hacia afuera
  let abierta0 = null; const abreSenal = (x, y, nexa) => { const a = ultima; abierta0 = { nexa, t0: performance.now(), e: 0, a, sale: 0 }; if (S.marca) S.marca.cur = null; asegura('marca').off = [C.W / 2, C.H * .47]; C.ola(x, y, S.marca); pide(); }, cierraSenal = ya => { if (!abierta0) return; if (ya || quieto) { abierta0 = null; C.ola(null); sucio = true; } else if (!abierta0.sale) { abierta0.sale = performance.now(); abierta0.de = abierta0.e; } pide(); };
  let ultima = 'casa', pedido = 0, antes = 0, ultimo = 0, lento = 0, cuadros = 0, movido = 0; const pide = () => { pedido ||= requestAnimationFrame(late); };
  addEventListener('scroll', () => { movido = performance.now(); pide(); }, { passive: true }); addEventListener('resize', plano); new ResizeObserver(plano).observe($('#contenido'));
  function late(t) {
    pedido = 0; if (document.hidden) { antes = 0; return; } const activo = sucio || abierta0 || camina || viva || agarre || t - movido < 400 || Math.abs(nPase - z) > .001 || PARTES.some(k => S[k] && S[k].va);
    if (!activo && !quieto && t - ultimo < 31) return pide(); const dt = antes ? lim((t - antes) / 1000, .001, .06) : 1 / 60; if (antes && activo) { lento = lento * .9 + Math.min(60, t - antes) * .1; if (!FIJO && ++cuadros > 24 && lento > 27 && nit > 1) { nit = Math.max(1, nit * .8); cuadros = 0; lento = 0; C.mide(nit); } } antes = ultimo = t; sucio = false;
    const s = scrollY; let i = 0; while (i < paradas.length - 2 && s > paradas[i + 1][0]) i++; const a = PARTES[i], b = PARTES[i + 1], p = paradas[i], q = paradas[i + 1], m = quieto ? +(s > (p[0] + q[0]) / 2) : lim((s - p[0] - p[1]) / Math.max(1, q[0] - q[1] - p[0] - p[1])), seg = quieto ? 2 : t / 1000 % 3600;
    asegura(a); asegura(b); for (const k of [a, b]) if (S[k].va) C.avanza(k, t);
    if (camina) { const u = lim((t - camina.t0) / camina.ms); lugar = camina.de + (camina.a - camina.de) * ease(u); C.luces(S.casa.cur, lugar * C.cols); S.casa.nueva = true; if (u >= 1) camina = null; }
    { const d = nPase - z; if (quieto || Math.abs(d) < .0008 && Math.abs(vz) < .003) { z = nPase; vz = 0; } else for (let k = 0; k < 3; k++) { const h = dt / 3; vz += (26 * (nPase - z) - 10.5 * vz) * h; z += vz * h; } }
    empuje *= Math.exp(-dt * 2.2); if (!agarre) giro += empuje * dt; const vai = Math.sin(seg * .5);
    for (const k of abierta0 ? [a, b, abierta0.a] : [a, b]) { const f = S[k]; if (k === 'casa') f.off = [C.W / 2, caja(casa).top]; else if (k === 'video' || k === 'orbita') { f.off = centro(cintas[k]); f.gira = vai * .05; } else if (k === 'crear') { f.off = centro(mundos); if (!C.pc) f.off[1] -= 40; f.gira = giro + [seg * .22, .62 + vai * .16, -.3 + vai * .14, .32 + vai * .16][nCrear]; f.sube = [0, .2, .08, .06][nCrear]; } else if (k === 'ganar') { f.off = centro(oro); f.gira = vai * .28; f.sube = Math.cos(seg * .41) * .12; } else if (k === 'confianza') { f.off = centro(cuarto); f.z = z * 620; f.gira = 0; } else if (k === 'preguntas') f.off = [C.W / 2, lienzo.clientHeight / 2]; else { const r = caja(lago); f.off = [C.W / 2, r.top + r.height * .2]; f.onda = C.pc ? 62 : 44; } }
    viva = 0; for (let k = 2; k < 18; k += 3) { dedo[k] *= Math.exp(-dt * 3.4); if (dedo[k] < .02) dedo[k] = 0; else viva = 1; }
    ultima = m < .5 ? a : b;
    if (abierta0) { const o = abierta0; o.e = o.sale ? o.de * (1 - lim((t - o.sale) / 700)) : lim((t - o.t0) / 1250); if (o.sale && o.e <= 0) { abierta0 = null; C.ola(null); } else C.pinta(o.a, 'marca', o.e, seg, dedo, 0); } if (!abierta0) C.pinta(a, b, m, seg, dedo, i === 0 && !quieto ? 1 - m : 0);
    const e = lim(s / (vh * .6)); if (e !== medidas) { medidas = e; const o = lim(1.06 - e * 1.5); $('.salas').style.opacity = $('.riel', casa).style.opacity = casa.style.opacity = o; hueco.style.opacity = lim(1.1 - e * 1.3); hueco.style.transform = `translate3d(0,${(-e * 7).toFixed(2)}vh,0) scale(${(1 - e * .08).toFixed(4)})`; casa.style.pointerEvents = e > .5 ? 'none' : ''; barra.classList.toggle('fija', s > vh * .5); }
    if (!quieto || camina || PARTES.some(k => S[k] && S[k].va)) pide();
  }
  document.addEventListener('visibilitychange', pide); casa.addEventListener('focusin', () => { if (medidas > .4) scrollTo({ top: 0, behavior: 'instant' }); });   // con teclado o lector de pantalla, volver a la entrada la enciende

  // ── Pasar de sala: la pared corre, la pantalla sale por un lado y entra la siguiente ──
  const alto = e => casa.style.setProperty('--alto', e.offsetHeight + 'px'), mide = new ResizeObserver(es => { for (const e of es) if (e.target.classList.contains('ve')) alto(e.target); }); textos.forEach(x => mide.observe(x));
  function ir(i) {
    i = (i + SALAS.length) % SALAS.length; if (i === act) return; const de = act, d = i > de ? 1 : -1; act = i; rCasa.ve(i);
    hueco.style.setProperty('--dir', d); equipos.forEach((e, k) => { if (k !== i && k !== de) { e.style.transition = 'none'; e.classList.remove('ve', 'antes'); } }); equipos[i].style.transition = 'none'; equipos[i].classList.remove('ve', 'antes'); void equipos[i].offsetWidth; equipos.forEach(e => { e.style.transition = ''; });
    equipos[de].classList.add('antes'); equipos[de].classList.remove('ve'); equipos[i].classList.add('ve'); const T = textoDe(i); muestra(textos, textos.indexOf(T)); alto(T); const ms = Math.min(1900, 1150 + Math.abs(i - de) * 110); camina = { de: lugar, a: i, t0: performance.now(), ms: quieto ? 1 : ms }; movido = performance.now(); pide();
  }
  desliza(casa, d => { const n = act + d; if (n >= 0 && n < SALAS.length) ir(n); });

  // ── Crear, ganar y confianza: el mismo menú ──
  function estancia(seccion, alCambiar) {
    const r = riel($('.riel', seccion)), ss = todos('.sala', seccion), fx = todos('.fx', seccion); let n = -1;
    const pon = i => { if (i === n || i < 0 || i >= ss.length) return; const primera = n < 0; n = i; r.ve(i); muestra(ss, i); fx.forEach((f, k) => f.classList.toggle('ve', k === i)); alCambiar(i, primera); pide(); };
    r.bs.forEach((b, i) => { b.onclick = () => pon(i); }); desliza($('.texto', seccion), d => pon(n + d)); pon.n = () => n; pon(0); return pon;
  }
  const otra = (k, haz, ms) => { if (S[k] && S[k].cur) C.cambia(k, haz(), quieto ? 0 : ms, performance.now()); };
  const crear = estancia(sec('crear'), (i, p) => { nCrear = i; if (!p) { giro = 0; empuje = 0; otra('crear', () => figura(i), 1300); } }), ganar = estancia(sec('ganar'), (i, p) => { nGanar = i; if (!p) otra('ganar', () => C.F.lurs(talla(oro), i), 1200); }), puerta = estancia(sec('confianza'), (i, p) => { nPase = i; if (!p) otra('confianza', pasillo, 700); });
  desliza(cuarto, d => puerta(puerta.n() + d)); desliza(oro, d => ganar(ganar.n() + d));
  mundos.addEventListener('pointerdown', e => { agarre = { id: e.pointerId, x: e.clientX, t: e.timeStamp }; empuje = 0; mundos.setPointerCapture?.(e.pointerId); }); mundos.addEventListener('pointermove', e => { if (!agarre || e.pointerId !== agarre.id) return; const d = (e.clientX - agarre.x) * .009, dt = Math.max(8, e.timeStamp - agarre.t) / 1000; giro += d; empuje = lim(d / dt, -7, 7); agarre.x = e.clientX; agarre.t = e.timeStamp; pide(); }); for (const n of ['pointerup', 'pointercancel']) mundos.addEventListener(n, () => { agarre = null; });

  // ── Sus dos videos: andan solos y en silencio mientras están a la vista. Un toque los pausa ──
  const rollos = [];
  todos('.pantalla').forEach(marco => {
    const c = $('video', marco), fu = $('source', c), toque = $('.toque', marco), enlace = $('.enlace', marco), ui = $('.ui', marco), red = navigator.connection || {}; if (!c.canPlayType(fu.type)) { c.hidden = true; return; }
    let quiere = !quieto && !red.saveData && !/(^|-)2g$/.test(red.effectiveType || ''), roto = false, parte = 0; c.muted = true; toque.hidden = false; marco.classList.add('listo');
    const aplicar = () => { marco.classList.toggle('parado', !quiere); toque.setAttribute('aria-label', quiere ? 'Pausar el video' : 'Reproducir el video'); if (roto) return; if (quiere && !document.hidden && parte >= .12) { if (c.paused) c.play().catch(e => { if (e.name === 'NotAllowedError') { quiere = false; aplicar(); } }); } else if (!c.paused) c.pause(); };
    rollos.push(q => { quiere = !q; aplicar(); }); toque.onclick = () => { quiere = !quiere; aplicar(); }; c.addEventListener('playing', () => marco.classList.add('anda')); document.addEventListener('visibilitychange', aplicar);
    c.addEventListener('timeupdate', () => { if (c.duration) ui.style.setProperty('--va', (c.currentTime / c.duration).toFixed(3)); if (enlace) enlace.hidden = !(c.currentTime > 42.2); });
    fu.addEventListener('error', () => { roto = true; c.hidden = toque.hidden = true; marco.classList.remove('listo', 'anda', 'parado'); });
    new IntersectionObserver(e => { parte = e[e.length - 1].intersectionRatio; if (parte > 0 && quiere) c.preload = 'auto'; aplicar(); }, { threshold: [0, .05, .12, .3, .6, .9] }).observe(marco); aplicar();
  });

  // ── Preguntas: la luz baja hasta la que abres ──
  const hilo = $('.hilo'), luzP = $('.hilo .bolita'), preg = todos('details', hilo); let abierta = preg[0]; const baja = () => { const s = $('summary', abierta); luzP.style.transform = `translateY(${abierta.offsetTop + s.offsetHeight / 2 - luzP.offsetHeight / 2}px)`; }; preg.forEach(d => d.addEventListener('toggle', () => { if (d.open) { abierta = d; baja(); } })); new ResizeObserver(baja).observe(hilo);

  // ── Menú y avisos ──
  const menu = $('#menu'); $('#abre').onclick = () => menu.showModal(); $('[data-cierra]', menu).onclick = () => menu.close(); menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('a')) menu.close(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]'); if (b) { if (menu.open) menu.close(); if (!b.closest('.casa')) scrollTo({ top: 0, behavior: 'instant' }); ir(+b.dataset.ir); if (b.classList.contains('sigue')) setTimeout(() => textoDe(act).querySelector('.pri').focus({ preventScroll: true, focusVisible: false }), 900); return; }
    const p = e.target.closest('[data-pronto]'); if (p) document.getElementById(p.getAttribute('aria-describedby')).textContent = 'La app de Lurveta está en camino. Mientras tanto, todo funciona en la web.';
  });

  // ── Pausa ──
  const bq = $('#quieto'); function calma() { raiz.classList.toggle('quieto', quieto); bq.setAttribute('aria-pressed', String(quieto)); bq.textContent = quieto ? 'Encender el movimiento' : 'Pausar el movimiento'; sucio = true; pide(); } bq.onclick = () => { quieto = !quieto; rollos.forEach(r => r(quieto)); calma(); };
  rCasa.ve(0); muestra(textos, textos.indexOf(textoDe(0))); alto(textoDe(0)); calma(); plano(); document.fonts?.ready.then(() => { S.casa && (S.casa.cur = null); plano(); });
  const ocio = window.requestIdleCallback || (f => setTimeout(f, 400)); addEventListener('load', () => { const cola = PARTES.slice(1), una = () => { const k = cola.shift(); if (!k) return; asegura(k); ocio(una); }; setTimeout(() => ocio(una), 600); });
  window.__casa = { abreSenal, cierraSenal, ir, crear, ganar, puerta, campo: C, estado: () => ({ gl: C.gl, N: C.N, nit, lento: +lento.toFixed(1), z: +z.toFixed(3), act, lugar: +lugar.toFixed(3) }) };
})();
