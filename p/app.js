// Home de Lurveta (prototipo, versión 2): la casa que se recorre, la luz que cambia, los videos, los mundos y las puertas. Sin librerías.
(() => {
  'use strict';
  const $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const raiz = document.documentElement, casa = $('#casa'), barra = $('#barra'), ancho = matchMedia('(min-width:64rem)');
  const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = x => x * x * (3 - 2 * x), mez = (a, b, t) => a + (b - a) * t;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  let quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── El menú que se camina: la bolita va a la opción elegida ──
  function riel(nav) {
    const caja = $('.riel-in', nav), bs = todos('button', caja), bola = $('.bolita', caja); let n = 0;
    const mueve = () => { const b = bs[n]; bola.style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - bola.offsetWidth / 2}px)`; };
    new ResizeObserver(mueve).observe(caja);
    return { bs, ve(i) { n = i; bs.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); mueve(); const b = bs[i]; caja.scrollTo({ left: b.offsetLeft - (caja.clientWidth - b.offsetWidth) / 2, behavior: quieto ? 'auto' : 'smooth' }); } };
  }
  const muestra = (salas, i) => salas.forEach((s, k) => { s.classList.toggle('ve', k === i); s.inert = k !== i; });
  function desliza(zona, alPasar) {   // en el celular también se pasa deslizando el dedo
    let x0 = null, y0 = 0; zona.style.touchAction = 'pan-y';
    zona.addEventListener('pointerdown', e => { x0 = e.target.closest('.riel') || e.pointerType === 'mouse' ? null : e.clientX; y0 = e.clientY; });
    zona.addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 50 && Math.abs(d) > Math.abs(e.clientY - y0) * 1.6) alPasar(d < 0 ? 1 : -1); });
  }

  // ── Las salas: segundo donde la cámara se queda, color de la pared (computador) y encuadre (celular) ──
  const SALAS = [
    { id: 'entrada', t: 1.7, pared: '#EDB180', dia: true, m: ['4%', '-21.6%', 1.16] },
    { id: 'academy', t: 7.2, pared: '#6B5140', m: ['-3.5%', '2.2%', 1.08] },
    { id: 'biblioteca', t: 12.1, pared: '#CDBAA0', dia: true, m: ['3%', '2.2%', 1.08] },
    { id: 'videos', t: 17, pared: '#240D0B', m: ['3%', '2.2%', 1.08] },
    { id: 'blogs', t: 22.1, pared: '#77432A', m: ['-3%', '2.2%', 1.08] },
    { id: 'chats', t: 27.25, pared: '#8E412E', m: ['2%', '2.2%', 1.08] },
    { id: 'business', t: 31.7, pared: '#5A412F', m: ['-1%', '1%', 1.1] },
    { id: 'ia', t: 41.1, pared: '#211914', m: ['-3%', '2.2%', 1.08] },
  ];
  const vEnt = $('.v-entrada'), v = $('.v-casa'), img = $('.ventana picture img'), ventana = $('.ventana'), ambiente = $('.ambiente'), fijas = todos('.fija'), textos = todos('.salas .sala'), rCasa = riel($('.riel', casa));
  let act = 0, reloj = 0, lista = null, dentro = true, fija = null, estreno = 0;
  const webm = v.canPlayType('video/webm; codecs="av01.0.04M.08"') === 'probably', lado = () => ancho.matches ? 'd' : 'n';
  const clip = n => `m/${n}.${webm ? 'webm' : 'mp4'}`, rollo = () => clip(ancho.matches ? 'casa' : 'casa-n'), cuadro = i => `m/${lado()}-${SALAS[i].id}.webp`;
  const cargar = () => lista ||= new Promise(ok => { v.src = rollo(); v.preload = 'auto'; v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', () => { if (/webm$/.test(v.src)) { v.src = v.src.replace(/webm$/, 'mp4'); v.load(); } }, { once: true }); v.load(); });
  const salta = t => new Promise(ok => { const z = setTimeout(ok, 1500); v.addEventListener('seeked', () => { clearTimeout(z); ok(); }, { once: true }); v.currentTime = t; });

  // Computador: la pared sigue fuera del cuadro, estirando los bordes del video en un lienzo diminuto
  const cx = ambiente.getContext('2d'), mini = (a, b) => { const l = document.createElement('canvas'); l.width = a; l.height = b; return l; };
  const l1 = mini(4, 40), l2 = mini(1, 10), l3 = mini(1, 5), [c1, c2, c3] = [l1, l2, l3].map(l => l.getContext('2d'));
  function pintaPared(f, fuerza = 1) {
    if (!ancho.matches) return;
    const w = ambiente.width, h = ambiente.height, S = casa.getBoundingClientRect(), R = ventana.getBoundingClientRect(), fw = f.videoWidth || f.naturalWidth, fh = f.videoHeight || f.naturalHeight; if (!S.width || !fw) return;
    const k = Math.max(R.width / fw, R.height / fh), sw = R.width / k, sh = R.height / k, sx = (fw - sw) / 2, e = fw / 624;
    const x0 = (R.left - S.left) / S.width * w, x1 = (R.right - S.left) / S.width * w, y0 = (R.top - S.top) / S.height * h, y1 = (R.bottom - S.top) / S.height * h;
    try {
      cx.globalAlpha = fuerza;
      const tira = (ox, dx, dw) => { c1.drawImage(f, ox, 0, 10 * e, sh, 0, 0, 4, 40); c2.drawImage(l1, 0, 0, 4, 40, 0, 0, 1, 10); c3.drawImage(l2, 0, 0, 1, 10, 0, 0, 1, 5); cx.drawImage(l3, 0, 0, 1, 5, dx, y0, dw, y1 - y0); };
      cx.drawImage(f, sx, 0, sw, sh, x0, y0, x1 - x0, y1 - y0);
      if (x0 > 1) { tira(sx + sw * .03, 0, x0 + (x1 - x0) * .14); tira(sx + sw * .95, x1 - (x1 - x0) * .14, w); }
    } catch { /* cuadro aún no listo */ }
  }
  const fuente = () => fija || (v.classList.contains('ve') ? v : vEnt.classList.contains('ve') ? vEnt : img);
  let corre = 0, ultimo = 0, funde = 0;
  function paso(t) {
    corre = 0; const S = SALAS[act];
    if (!v.paused && v.classList.contains('ve') && v.currentTime >= S.t) { v.pause(); if (v.currentTime > S.t + .25) v.currentTime = S.t; ponFija(act); }   // llegó: se enciende la imagen nítida
    if (t - ultimo > 32) { ultimo = t; const f = fuente(); if (funde > 0) { funde--; pintaPared(f, .16); } else pintaPared(f); }
    if (!v.paused || (!vEnt.paused && act === 0) || funde > 0) corre = requestAnimationFrame(paso);
  }
  const anda = () => { corre ||= requestAnimationFrame(paso); };
  for (const x of [v, vEnt]) x.addEventListener('playing', anda);
  const traida = {}, trae = i => traida[lado() + i] ||= (() => { const m = new Image(); m.src = cuadro(i); return m.decode().catch(() => {}); })();
  async function ponFija(i) {
    await trae(i); if (act !== i) return;
    const n = fijas[estreno ^= 1], o = fijas[estreno ^ 1]; n.src = cuadro(i); await n.decode().catch(() => {}); if (act !== i) return;
    n.style.zIndex = 2; o.style.zIndex = 1; n.classList.add('ve'); fija = n; funde = 30; anda(); setTimeout(() => { if (fija === n) o.classList.remove('ve'); }, 750);
  }
  const quitaFija = () => { fijas.forEach(f => f.classList.remove('ve')); fija = null; };

  const alto = s => casa.style.setProperty('--alto', s.offsetHeight + 'px');
  const mide = new ResizeObserver(es => { for (const e of es) if (e.target.classList.contains('ve')) alto(e.target); }); textos.forEach(s => mide.observe(s));
  new ResizeObserver(() => { pintaPared(fuente()); }).observe(casa);
  const textoDe = i => textos.find(s => s.dataset.sala === SALAS[i].id);
  function texto(i) { muestra(textos, textos.indexOf(textoDe(i))); alto(textoDe(i)); casa.classList.remove('camina'); }
  function pared(i) { const S = SALAS[i], d = ancho.matches; casa.style.setProperty('--pared', d ? S.pared : '#07070A'); casa.classList.toggle('dia', d && !!S.dia); tono(); }
  function encuadra(m) { ['--mx', '--my', '--mk'].forEach((p, k) => ventana.style.setProperty(p, m[k])); }

  async function ir(i) {
    i = (i + SALAS.length) % SALAS.length; if (i === act) return;
    const antes = act, S = SALAS[i]; act = i; clearTimeout(reloj); rCasa.ve(i); textos.forEach(x => { x.classList.remove('ve'); x.inert = true; });
    const camina = i === antes + 1 && !quieto;
    const llega = ms => { reloj = setTimeout(() => { if (act === i) { pared(i); texto(i); encuadra(S.m); } }, ms); };
    if (i === 0) { v.pause(); llega(150); entrada(); vEnt.classList.add('ve'); v.classList.remove('ve'); quitaFija(); funde = 30; anda(); return; }
    if (!camina) {   // salto: una sala se funde en la otra, y la cámara queda puesta detrás
      llega(200); await ponFija(i); if (act !== i) return; vEnt.pause(); vEnt.classList.remove('ve'); v.classList.add('ve'); v.pause();
      await cargar(); if (act === i) await salta(S.t); return;
    }
    const espera = setTimeout(() => { if (act === i) { pared(i); texto(i); encuadra(S.m); ponFija(i); } }, 1400);   // si la red va lenta, no se espera al video
    await cargar(); if (act !== i) return clearTimeout(espera);
    if (antes === 0) { const f = vEnt.duration ? vEnt.currentTime / vEnt.duration : 0; vEnt.pause(); await salta(1.15 + 1.1 * (1 - Math.cos(2 * Math.PI * f)) / 2); } else if (Math.abs(v.currentTime - SALAS[antes].t) > .3) await salta(SALAS[antes].t);
    if (act !== i) return clearTimeout(espera); if (fija && fija.src.endsWith(cuadro(i))) return; clearTimeout(espera);
    casa.classList.add('camina'); if (!ancho.matches) casa.style.setProperty('--alto', '.4rem'); v.classList.add('ve'); vEnt.classList.remove('ve'); quitaFija(); encuadra(['0%', '0%', 1.32]);
    const falta = S.t - v.currentTime, ritmo = lim(falta / 3.2, 1, 2.2); v.playbackRate = ritmo; v.play().catch(() => {});
    const ms = falta / ritmo * 1000; llega(Math.max(0, ms - 950)); setTimeout(() => { if (act === i) v.playbackRate = Math.min(ritmo, .9); }, Math.max(0, ms - 500)); anda();
  }

  function entrada() {
    if (quieto || document.readyState !== 'complete' || !dentro) { vEnt.pause(); return; }
    if (!vEnt.src) { vEnt.src = clip('entrada-' + lado()); vEnt.addEventListener('playing', () => { if (act === 0) vEnt.classList.add('ve'); }, { once: true }); }
    vEnt.play().catch(() => {});
  }
  addEventListener('load', () => { setTimeout(entrada); pintaPared(img); const c = navigator.connection || {}; if (!c.saveData && !/(^|-)[23]g$/.test(c.effectiveType || '')) setTimeout(() => { cargar(); SALAS.forEach((_, i) => i && trae(i)); }, 1500); });
  ancho.addEventListener('change', () => { lista = null; v.removeAttribute('src'); vEnt.removeAttribute('src'); [v, vEnt].forEach(x => x.classList.remove('ve')); quitaFija(); act = 0; rCasa.ve(0); pared(0); texto(0); encuadra(SALAS[0].m); setTimeout(() => { pintaPared(img); entrada(); }, 300); });
  desliza(casa, d => { const n = act + d; if (n >= 0 && n < SALAS.length) ir(n); });

  // ── Crear, ganar y confianza: el mismo paseo ──
  function estancia(sec, alCambiar) {
    const r = riel($('.riel', sec)), ss = todos('.sala', sec); let n = -1;
    const pon = i => { if (i === n || i < 0 || i >= ss.length) return; n = i; r.ve(i); muestra(ss, i); alCambiar(i); };
    r.bs.forEach((b, i) => { b.onclick = () => pon(i); }); desliza($('.texto', sec), d => pon(n + d)); pon.n = () => n; pon(0); return pon;
  }
  const mundos = window.Mundos && Mundos($('#mundos'), { lista: ['juegos', 'apps', 'historias', 'videos'], alTocar: i => crear(i) });
  const oro = window.Mundos && Mundos($('#oro'), { lista: ['lurs'], anillo: true });
  const crear = estancia($('#crear'), i => mundos && mundos.elige(i)), ganar = estancia($('#ganar'), i => oro && oro.modo(i));

  // Las puertas: cada imagen tiene el arco recortado y detrás se ve la siguiente. Avanzar es acercarse hasta cruzarlo.
  const ARCOS = [[.4159, .2648, .4096], [.4631, .4171, .3174], [.4556, .4261, .3642], [.4193, .2471, .4081], [.4558, .4254, .3635]];   // escala y lugar de cada arco
  const PAREDES = ['#8a5f38', '#8d7a58', '#5a1c18', '#8a4a22', '#96452F', '#33457c'].map(rgb), hojas = todos('.puertas img'); let z = 0, zid = 0;
  hojas.forEach((h, i) => { h.style.zIndex = 9 - i; });
  function cruza(x) {
    z = x; const i = Math.min(5, Math.floor(z + 1e-6)), u = Math.max(0, z - i); let k = 1, a = 0, b = 0;
    if (i < 5 && u) { const [s, bx, by] = ARCOS[i], fx = bx / (1 - s), fy = by / (1 - s); k = Math.pow(s, -u); a = fx * (1 - k); b = fy * (1 - k); }
    hojas.forEach((h, j) => {
      if (j < i || j > i + 4) { h.style.visibility = 'hidden'; return; }
      h.style.visibility = 'visible'; h.style.transform = `translate(${a * 100}%,${b * 100}%) scale(${k})`; h.style.opacity = j === i && u > .74 ? 1 - (u - .74) / .26 : 1;
      if (j < 5) { const [s, bx, by] = ARCOS[j]; a += k * bx; b += k * by; k *= s; }
    });
    const c0 = PAREDES[i], c1_ = PAREDES[Math.min(5, i + 1)]; LUZ.confianza.g[3] = c0.map((c, n) => mez(c, c1_[n], suave(u))); pideLuz();
  }
  function camina(hasta) {
    cancelAnimationFrame(zid); if (quieto) return cruza(hasta);
    const de = z, n = Math.abs(hasta - de), dura = 1150 + 420 * n, t0 = performance.now();
    const f = t => { const p = lim((t - t0) / dura), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; cruza(mez(de, hasta, e)); if (p < 1) zid = requestAnimationFrame(f); }; zid = requestAnimationFrame(f);
  }

  // ── Una sola luz: dos tonos de fondo y dos resplandores (x, y, radio, color, fuerza) que se mezclan según por dónde vas ──
  const L = (a, b, g, h) => ({ a: rgb(a), b: rgb(b), g: [...g.slice(0, 3), rgb(g[3]), g[4]], h: [...h.slice(0, 3), rgb(h[3]), h[4]] });
  const LUZ = {
    casa: L('#07070A', '#07070A', [.5, .3, .6, '#8a5526', 0], [.5, 1, .6, '#6b3d1a', .05]),
    video: L('#0A0807', '#120B07', [.5, .66, .55, '#a4602a', .34], [.1, .05, .5, '#5a3216', .22]),
    crear: L('#0B0912', '#0E0A16', [.66, .28, .55, '#5b3aa6', .4], [.06, .86, .5, '#8a4436', .26]),
    orbita: L('#0B0910', '#100A10', [.5, .42, .6, '#5a41a8', .3], [.92, .96, .5, '#a4602a', .28]),
    ganar: L('#0C0806', '#140C06', [.42, .3, .6, '#c07a2c', .36], [.95, .9, .5, '#7b3a2f', .24]),
    confianza: L('#0D0806', '#160B08', [.5, .36, .62, '#8a5f38', .36], [.5, 1.05, .5, '#6b2a1c', .26]),
    preguntas: L('#090B17', '#151C38', [.5, 1.1, .7, '#4a5c98', .42], [.95, .0, .4, '#4a2f5a', .16]),
    entrar: L('#1B2342', '#414C7C', [.5, .92, .5, '#8a6a78', .2], [.5, .2, .5, '#2c3866', .2]),
    fin: L('#323C66', '#1A2040', [.5, .2, .5, '#6a5a78', .16], [.5, 1, .5, '#10152c', .5]),
  };
  const luz = $('#luz'), cl = luz.getContext('2d', { alpha: false }), LW = luz.width, LH = luz.height, dib = cl.createImageData(LW, LH), px = dib.data, bruma = $('#bruma'), cb = bruma.getContext('2d');
  const grano = Float32Array.from({ length: LW * LH }, () => Math.random() + Math.random() - 1);   // un grano mínimo para que el degradado no haga franjas
  const ex = Float32Array.from({ length: 256 }, (_, i) => Math.exp(-i / 42)); let paradas = [], vh = 1, pedida = 0, alumbra = null, sombra = -1;
  const destello = mini(8, 12), cd = destello.getContext('2d'), halo = mini(2, 3), ch = halo.getContext('2d');
  function plano() {
    vh = innerHeight; const y = e => e.getBoundingClientRect().top + scrollY, t = raiz.scrollHeight;
    paradas = [[0, LUZ.casa], [vh * .35, LUZ.casa], ...['video', 'crear', 'orbita', 'ganar', 'confianza', 'preguntas', 'entrar'].map(k => { const e = document.getElementById(k); return [Math.min(t - vh * 1.2, y(e) + Math.min(e.offsetHeight, vh * 1.2) / 2 - vh / 2), LUZ[k]]; }), [t - vh, LUZ.fin]];
    pideLuz();
  }
  function pintaLuz() {
    pedida = 0; const s = scrollY; let i = 0; while (i < paradas.length - 2 && s > paradas[i + 1][0]) i++;
    if (!paradas.length) return; const [p0, A] = paradas[i], [p1, B] = paradas[i + 1], t = suave(lim((s - p0) / Math.max(1, p1 - p0))), m = (x, y) => Array.isArray(x) ? x.map((q, n) => mez(q, y[n], t)) : mez(x, y, t);
    const a = m(A.a, B.a), b = m(A.b, B.b), asp = luz.clientHeight / luz.clientWidth, gl = [A.g, A.h].map((g, n) => { const q = n ? B.h : B.g; return [m(g[0], q[0]), m(g[1], q[1]), m(g[2], q[2]), m(g[3], q[3]), m(g[4], q[4])]; });
    const kx = Math.min(1, 1.5 / asp) < 1 ? 1 / asp : 1, ky = asp < 1 ? asp : 1;   // manchas redondas en celular y en computador
    for (let y = 0, o = 0, n = 0; y < LH; y++) {
      const fy = (y + .5) / LH, r0 = mez(a[0], b[0], fy), g0 = mez(a[1], b[1], fy), b0 = mez(a[2], b[2], fy);
      for (let x = 0; x < LW; x++, n++, o += 4) {
        const fx = (x + .5) / LW; let r = r0, g = g0, c = b0;
        for (const q of gl) { const dx = (fx - q[0]) * (kx < 1 ? kx * 1.5 : 1), dy = (fy - q[1]) * ky, d = (dx * dx + dy * dy) / (q[2] * q[2]) * 110 | 0; if (d < 255) { const e = ex[d] * q[4]; r += (q[3][0] - r) * e; g += (q[3][1] - g) * e; c += (q[3][2] - c) * e; } }
        const w = grano[n] * .9; px[o] = r + w + .5; px[o + 1] = g + w + .5; px[o + 2] = c + w + .5; px[o + 3] = 255;
      }
    }
    cl.putImageData(dib, 0, 0);
    if (alumbra && alumbra.v.readyState > 1) { try { cd.drawImage(alumbra.v, 0, 0, 8, 12); ch.drawImage(destello, 0, 0, 2, 3); cl.globalCompositeOperation = 'lighter'; cl.globalAlpha = (ancho.matches ? .5 : .36) * alumbra.parte; cl.drawImage(halo, -LW * .3, -LH * .3, LW * 1.6, LH * 1.6); } catch { /* aún sin cuadro */ } cl.globalCompositeOperation = 'source-over'; cl.globalAlpha = 1; }
    const fb = Math.max(1, Math.round(LH * (bruma.offsetHeight / luz.clientHeight))); cb.drawImage(luz, 0, 0, LW, fb, 0, 0, bruma.width, bruma.height);
    // Anochece en la casa mientras la página sube por delante
    const p = lim(s / (vh * .78)); if (p !== sombra) { sombra = p; casa.style.opacity = 1 - suave(p); $('.salas', casa).style.opacity = $('.riel', casa).style.opacity = lim(1 - p * 3.2); casa.style.pointerEvents = p > .5 ? 'none' : ''; bruma.style.opacity = lim((p - .25) * 1.6); const d = p < .55; if (d !== dentro) { dentro = d; enCasa(); } tono(); }
  }
  const pideLuz = () => { pedida ||= requestAnimationFrame(pintaLuz); };
  addEventListener('scroll', pideLuz, { passive: true }); addEventListener('resize', plano); new ResizeObserver(plano).observe($('#contenido'));
  function tono() { barra.classList.toggle('dia', sombra < .4 && casa.classList.contains('dia')); }
  function enCasa() { if (!dentro) { vEnt.pause(); v.pause(); } else if (act === 0) entrada(); else if (v.currentTime < SALAS[act].t && !fija && !quieto) v.play().catch(() => {}); }
  casa.addEventListener('focusin', () => { if (sombra > .3) scrollTo({ top: 0, behavior: 'instant' }); });   // con teclado o lector de pantalla, volver a la casa la enciende
  rCasa.ve(0); texto(0); pared(0); encuadra(SALAS[0].m);
  const puerta = estancia($('#confianza'), camina); desliza($('#confianza .escena'), d => puerta(puerta.n() + d)); cruza(0);

  // ── Sus dos videos, como en la home de hoy: suenan solo a la vista, nunca los dos, y silenciar uno silencia ambos ──
  const cintas = []; let silenciado = false, puede = true;
  todos('.pantalla').forEach(caja => {
    const c = $('video', caja), fu = $('source', c), toque = $('.toque', caja), enlace = $('.enlace', caja), pista = $('.pista', caja.parentNode), red = navigator.connection || {};
    if (!c.canPlayType(fu.type)) { c.hidden = true; pista.hidden = true; return; }
    const yo = { v: c, parte: 0 }; cintas.push(yo); let quiere = !quieto && !red.saveData && !/(^|-)2g$/.test(red.effectiveType || ''), probando = false, paso = 0, roto = false, solo = quiere;
    c.muted = true; toque.hidden = false; caja.classList.add('listo'); c.volume = 0; const conVol = c.volume === 0; if (!conVol) c.volume = 1;
    const seVe = () => quiere && !roto && !document.hidden && yo.parte >= .15, seOye = () => seVe() && !silenciado && yo.parte >= .45 && !cintas.some(o => o !== yo && o.parte > yo.parte);
    const pintar = () => { caja.classList.toggle('parado', !quiere); const calla = c.muted || silenciado; toque.setAttribute('aria-label', !quiere ? 'Reproducir el video con sonido' : !solo ? 'Pausar el video' : calla ? 'Activar el sonido del video' : 'Silenciar el video'); pista.textContent = !quiere ? 'Toca el video para verlo' : !solo ? 'Toca el video para pausarlo' : calla ? 'Toca el video para oírlo' : 'Toca el video para silenciarlo'; };
    const rampa = (meta, fin) => { cancelAnimationFrame(paso); if (!conVol) { c.muted = !meta; fin && fin(); return pintar(); } let t0 = performance.now(); const s = t => { const d = Math.max(0, t - t0) / 700; t0 = t; c.volume = meta > c.volume ? Math.min(meta, c.volume + d) : Math.max(meta, c.volume - d); if (c.volume !== meta) paso = requestAnimationFrame(s); else fin && fin(); }; paso = requestAnimationFrame(s); };
    const corre = () => { const mudo = c.muted, r = c.play(); r && r.catch(e => { if (mudo && !probando && e.name === 'NotAllowedError') { quiere = false; pintar(); } }); };
    const sonar = () => {
      if (probando) return; cintas.forEach(o => { if (o !== yo && !o.v.muted) o.v.muted = true; }); if (!c.muted) return rampa(1); if (!puede || c.paused || c.readyState < 3) return;
      probando = true; if (conVol) c.volume = 0; c.muted = false; const fin = bien => { probando = false; if (!bien) { puede = false; c.muted = true; } yo.aplicar(); };
      Promise.resolve(c.play()).then(() => fin(!c.paused && (!c.muted || !seOye())), () => fin(false));
    };
    yo.aplicar = () => { if (probando || roto) return; pintar(); if (seVe()) { if (c.paused) corre(); if (seOye()) sonar(); else if (!c.muted) rampa(0); return; } if (document.hidden || c.muted || c.paused || !c.volume) { cancelAnimationFrame(paso); if (conVol) c.volume = 0; if (!c.paused) c.pause(); } else rampa(0, () => { if (!seVe()) c.pause(); }); };
    yo.calma = q => { solo = !q; quiere = !q; todos_(); };
    const todos_ = () => cintas.forEach(o => o.aplicar());
    toque.onclick = () => { puede = true; if (!quiere) { quiere = true; silenciado = false; } else if (!solo) quiere = false; else silenciado = !silenciado && !c.muted; todos_(); };
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(t => addEventListener(t, e => { if (e.target === toque || !c.muted || (navigator.userActivation && !navigator.userActivation.isActive)) return; puede = true; yo.aplicar(); }, { capture: true, passive: true }));
    c.addEventListener('playing', () => { caja.classList.add('anda'); yo.aplicar(); });
    c.addEventListener('pause', () => { if (seVe() && !probando && !c.muted) { puede = false; cancelAnimationFrame(paso); c.muted = true; yo.aplicar(); } });
    if (enlace) c.addEventListener('timeupdate', () => { enlace.hidden = !(c.currentTime > 42.2); });
    fu.addEventListener('error', () => { roto = true; c.hidden = true; toque.hidden = true; pista.hidden = true; caja.classList.remove('listo', 'anda', 'parado'); });
    document.addEventListener('visibilitychange', yo.aplicar);
    new IntersectionObserver(e => { yo.parte = e[e.length - 1].intersectionRatio; if (yo.parte > 0 && solo) c.preload = 'auto'; todos_(); }, { threshold: [0, .01, .15, .3, .45, .6, .75, .9, 1] }).observe(caja); pintar();
  });
  setInterval(() => { const m = cintas.filter(o => !o.v.paused && o.parte > .1).sort((a, b) => b.parte - a.parte)[0] || null; if (m || alumbra) { alumbra = m; pideLuz(); } }, 90);   // la pantalla ilumina el cuarto

  // ── Preguntas: la luz baja hasta la que abres ──
  const hilo = $('.hilo'), luzP = $('.hilo .bolita'), preg = todos('details', hilo); let abierta = preg[0];
  const baja = () => { const s = $('summary', abierta); luzP.style.transform = `translateY(${abierta.offsetTop + s.offsetHeight / 2 - luzP.offsetHeight / 2}px)`; };
  preg.forEach(d => d.addEventListener('toggle', () => { if (d.open) { abierta = d; baja(); } })); new ResizeObserver(baja).observe(hilo);

  // ── El cielo de afuera y la casa encendida ──
  const cielo = $('#estrellas'), ce = cielo.getContext('2d');
  new ResizeObserver(() => {
    const k = Math.min(devicePixelRatio || 1, 2), w = cielo.clientWidth, h = cielo.clientHeight; cielo.width = w * k; cielo.height = h * k; ce.scale(k, k); let s = 41; const az = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0, n = Math.round(w * h / 5200); i < n; i++) { const x = az() * w, y = az() * h, q = az(), f = suave(lim(y / (h * .3))) * lim((h * .82 - y) / (h * .25)) * .8, r = .5 + q * q * q * 1.3; ce.globalAlpha = f * (.25 + q * .65); if (w < 700 && q > .8) continue; ce.fillStyle = q > .85 ? '#ffe2bd' : '#eef0ff'; ce.beginPath(); ce.arc(x, y, r, 0, 7); ce.fill(); }
  }).observe(cielo);
  const agua = $('.agua'), va = $('video', agua), ia = $('img', agua), cual = () => ancho.matches ? 'noche-ancha' : 'noche'; ia.src = `m/${cual()}.jpg`; ancho.addEventListener('change', () => { ia.src = `m/${cual()}.jpg`; va.removeAttribute('src'); va.classList.remove('ve'); });
  let verAgua = false; va.onplaying = () => va.classList.add('ve');
  const marea = () => { if (verAgua && !quieto) { if (!va.getAttribute('src')) va.src = clip(cual()); va.play().catch(() => {}); } else va.pause(); };
  new IntersectionObserver(e => { verAgua = e[0].isIntersecting; marea(); }, { rootMargin: '120px' }).observe(agua);

  // ── Menú y botones ──
  const menu = $('#menu'); $('#abre').onclick = () => menu.showModal(); $('[data-cierra]', menu).onclick = () => menu.close();
  menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('a')) menu.close(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]'); if (b) { if (menu.open) menu.close(); if (!b.closest('.casa')) scrollTo({ top: 0, behavior: 'instant' }); ir(+b.dataset.ir); if (b.classList.contains('sigue')) setTimeout(() => textoDe(act).querySelector('.pri').focus({ preventScroll: true, focusVisible: false }), 2600); return; }
    const p = e.target.closest('[data-pronto]'); if (p) document.getElementById(p.getAttribute('aria-describedby')).textContent = 'La app de Lurveta está en camino. Mientras tanto, todo funciona en la web.';
  });

  // ── Pausa ──
  const bq = $('#quieto');
  function calma() { raiz.classList.toggle('quieto', quieto); bq.setAttribute('aria-pressed', String(quieto)); bq.textContent = quieto ? 'Encender el movimiento' : 'Pausar el movimiento'; for (const m of [mundos, oro]) m && m.quieto(quieto); marea(); if (act === 0) entrada(); }
  bq.onclick = () => { quieto = !quieto; cintas.forEach(c => c.calma(quieto)); calma(); }; calma(); plano();
  window.__casa = { ir, crear, ganar, puerta, luz: pintaLuz };
})();
