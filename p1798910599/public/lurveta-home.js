// Portada de Lurveta: la casa que se recorre por salas, una sola luz de fondo, la arena (lurveta-home-arena.js), los videos, crear, ganar, los arcos y las preguntas. Sin librerías.
(() => {
  'use strict';
  const $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const raiz = document.documentElement; raiz.classList.add('js'); const casa = $('#casa'), barra = $('#cabecera'), ancho = matchMedia('(min-width:64rem)');
  const mez = (a, b, t) => a + (b - a) * t, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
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

  // ── La arena ──
  const lienzo = $('#campo'), C = window.Campo(lienzo), S = C.S, NIT = Math.min(devicePixelRatio || 1, ancho.matches ? 1.5 : 2); const FIJO = navigator.webdriver && !/auto/.test(location.hash);   // en las pruebas la calidad no cambia sola
  let sY = scrollY;   // lo que has bajado, leído una sola vez por cuadro
  const mundos = $('#mundos'), oro = $('#oro'), cuarto = $('#cuarto'), lago = $('#lago'), cintas = { video: $('#video .pantalla'), orbita: $('#orbita .pantalla') };
  let nCrear = 0, nGanar = 0, nPase = 0, giro = .5, empuje = 0, agarre = null, z = 0, vz = 0;
  const caja = e => e.getBoundingClientRect(), centro = e => { const r = caja(e); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const talla = e => Math.min(e.clientWidth * .47, e.clientHeight * .47, 330), figura = i => { const R = C.pc ? talla(mundos) * .98 : Math.min(mundos.clientWidth * .47, (mundos.clientHeight - 70) * .56); return [() => C.F.juego(R), () => C.F.app(R * (C.pc ? 1.12 : .98)), () => C.F.historia(R * 1.05), () => C.F.video2(R)][i](); };
  const hechas = new Map(), de = (k, i, haz) => { const n = k + i; let a = hechas.get(n); if (!a) hechas.set(n, a = haz(i)); return a; };   // cada forma se calcula una sola vez, en un rato libre
  const pasillo = i => { const h = Math.min(cuarto.clientHeight * .86, 600), w = Math.min(cuarto.clientWidth * .74, h * .78, 470); return C.F.controles(w, h, 6, i + 1); };
  const HAZ = {
    casa: () => C.formaPared(), video: () => C.F.video(cintas.video.clientWidth, cintas.video.clientHeight), crear: () => de('crear', nCrear, figura), orbita: () => C.F.video(cintas.orbita.clientWidth, cintas.orbita.clientHeight),
    ganar: () => de('ganar', nGanar, i => C.F.lurs(talla(oro), i)), confianza: () => de('confianza', nPase, pasillo), preguntas: () => { const w = C.W * 1.12, h = lienzo.clientHeight * 1.06; return C.pc ? C.F.pregunta(w, h, -C.W * .39, -C.H * .1, C.H * .46) : C.F.reticula(w, h); }, entrar: () => C.F.arcada(), marca: () => { const x = +!!(abierta0 && abierta0.nexa); return de('marca', x, C.F.marca); },
  }, PARTES = Object.keys(HAZ).slice(0, 8), sec = k => document.getElementById(k);
  function asegura(k) { const s = S[k] ||= { off: [0, 0], esc: 1 }; if (!s.cur || s.cur.length !== C.N * 5) { s.cur = HAZ[k](); s.va = null; s.nueva = true; } return s; }

  // ── Dónde va cada forma según lo que has bajado ──
  let paradas = [], vh = 1, sucio = true, sitio = {}, letras = [], deSala = null;
  const tira = document.createRange(), ceñido = e => { tira.selectNodeContents(e); const r = tira.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width / 2, h: r.height / 2 } : null; };
  const LETRAS = todos('.cinta-txt,.estancia .texto,.preguntas h2,.hilo,.noche-txt h2,.noche-txt>p,.puertas3 li'), pesos = new Float32Array(6), textosA = new Float32Array(24);
  const mideSala = () => { const e = textos.find(x => x.classList.contains('ve')); deSala = e ? ceñido(e) : null; if (deSala) deSala.y -= caja(casa).top; };
  function plano() {
    sY = scrollY; vh = lienzo.clientHeight; const nueva = C.mide(nivel[0]); if (nueva) { hechas.clear(); for (const k in S) { S[k].cur = S[k].va = null; } asegura('casa'); tine(0, act); adelanta(); } const y = e => caja(e).top + sY, max = raiz.scrollHeight - vh;
    const centro = e => { const r = caja(e); return [r.left + r.width / 2, r.top + sY + r.height / 2]; }, L = caja(lago); sitio = { video: centro(cintas.video), orbita: centro(cintas.orbita), crear: centro(mundos), ganar: centro(oro), confianza: centro(cuarto), entrar: [C.W / 2, L.top + sY + L.height * (C.pc ? .68 : .74)] }; if (!C.pc) sitio.crear[1] -= 40;
    letras = LETRAS.map(e => { const r = ceñido(e); return r && { ...r, y: r.y + sY, p: e.className === 'hilo' ? .72 : .9 }; }).filter(Boolean); mideSala(); planoLuz();
    paradas = [[0, vh * .1], [sitio.video[1] - vh * .5, vh * .16], [y(sec('crear')) + (sec('crear').offsetHeight - vh) / 2, vh * .16], [sitio.orbita[1] - vh * .5, vh * .16], [y(sec('ganar')) + (sec('ganar').offsetHeight - vh) / 2, vh * .16], [y(sec('confianza')) + (sec('confianza').offsetHeight - vh) / 2, vh * .16], [y(sec('preguntas')) + sec('preguntas').offsetHeight / 2 - vh / 2, Math.max(0, sec('preguntas').offsetHeight - vh * .8) / 2], [Math.min(max, L.top + sY + lago.offsetHeight * .5 - vh * (C.pc ? .62 : .3)), vh * .05]];
    sucio = true; pide();
  }
  // Los textos que están a la vista, para que la arena se abra a su alrededor
  function esquiva(s) {
    let n = 0; pesos.fill(0); const mete = (r, y, p) => { const o = n * 4; textosA[o] = r.x; textosA[o + 1] = y; textosA[o + 2] = r.w; textosA[o + 3] = r.h; pesos[n++] = p; };
    if (deSala && sombra < .55) mete(deSala, deSala.y, .9 * lim(1.04 - sombra * 1.9) ** 2); for (const r of letras) { const y = r.y - s; if (n < 6 && y + r.h > -40 && y - r.h < vh + 40) mete(r, y, r.p); }
  }
  const dedo = new Float32Array(18); let punta = 0, viva = 0;
  addEventListener('pointermove', e => { if (quieto) return; const u = ((punta || 1) - 1) * 3; if (!viva || Math.hypot(e.clientX - dedo[u], e.clientY - dedo[u + 1]) > 20) { const n = (punta % 6) * 3; dedo[n] = e.clientX; dedo[n + 1] = e.clientY; dedo[n + 2] = 1; punta = punta % 6 + 1; viva = 1; } pide(); }, { passive: true });

  // ── Las salas: segundo donde la cámara se queda, color de la pared (computador) y encuadre (celular) ──
  const SALAS = [
    { id: 'entrada', t: 1.7, pared: '#EDB180', dia: true, m: ['4%', '-17.1%', 1.16] },
    { id: 'academy', t: 7.2, pared: '#6B5140', m: ['-3.5%', '1.7%', 1.08] },
    { id: 'biblioteca', t: 12.1, pared: '#CDBAA0', dia: true, m: ['3%', '1.7%', 1.08] },
    { id: 'videos', t: 17, pared: '#240D0B', m: ['3%', '1.7%', 1.08] },
    { id: 'blogs', t: 22.1, pared: '#77432A', m: ['-3%', '1.7%', 1.08] },
    { id: 'chats', t: 27.25, pared: '#8E412E', m: ['2%', '1.7%', 1.08] },
    { id: 'business', t: 32.7, pared: '#5A412F', m: ['-4.5%', '3.4%', 1.08] },
    { id: 'ia', t: 41.1, pared: '#211914', m: ['-3%', '1.7%', 1.08] },
  ];
  const fondo = $('#fondo'), cae = $('.cae'), vEnt = $('.v-entrada'), v = $('.v-casa'), img = $('.ventana picture img'), ventana = $('.ventana'), ambiente = $('.ambiente'), fijas = todos('.fija'), textos = todos('.salas .sala'), rCasa = riel($('.riel', casa));
  let act = 0, reloj = 0, lista = null, dentro = true, fija = null, estreno = 0;
  const webm = v.canPlayType('video/webm; codecs="av01.0.04M.08"') === 'probably', lado = () => ancho.matches ? 'd' : 'n';
  const clip = n => `public/portada/casa/${n}.${webm ? 'webm' : 'mp4'}`, rollo = () => clip(ancho.matches ? 'casa' : 'casa-n'), cuadro = i => `public/portada/casa/${lado()}-${SALAS[i].id}.webp`;
  const cargar = () => lista ||= new Promise(ok => { v.src = rollo(); v.preload = 'auto'; v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', () => { if (/webm$/.test(v.src)) { v.src = v.src.replace(/webm$/, 'mp4'); v.load(); } }, { once: true }); v.load(); });
  const salta = t => new Promise(ok => { const z = setTimeout(ok, 1500); v.addEventListener('seeked', () => { clearTimeout(z); ok(); }, { once: true }); v.currentTime = t; });

  // Computador: la pared sigue fuera del cuadro, estirando los bordes del video en un lienzo diminuto
  const cx = ambiente.getContext('2d'), mini = (a, b) => { const l = document.createElement('canvas'); l.width = a; l.height = b; return l; };
  const l1 = mini(4, 40), l2 = mini(1, 10), l3 = mini(1, 5), [c1, c2, c3] = [l1, l2, l3].map(l => l.getContext('2d'));
  function pintaPared(f, fuerza = 1) {
    if (!ancho.matches) return;
    const w = ambiente.width, h = ambiente.height, S = fondo.getBoundingClientRect(), R = ventana.getBoundingClientRect(), fw = f.videoWidth || f.naturalWidth, fh = f.videoHeight || f.naturalHeight; if (!S.width || !fw) return;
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
    if (!v.paused && v.classList.contains('ve') && v.currentTime >= S.t) { v.pause(); if (v.currentTime > S.t + .07) v.currentTime = S.t; ponFija(act); }   // llegó: se enciende la imagen nítida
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

  const alto = s => fondo.style.setProperty('--alto', s.offsetHeight + 'px');
  const mide = new ResizeObserver(es => { for (const e of es) if (e.target.classList.contains('ve')) alto(e.target); }); textos.forEach(s => mide.observe(s));
  new ResizeObserver(() => { pintaPared(fuente()); if (!fondo.classList.contains('camina')) encuadra(SALAS[act].m); }).observe(fondo);
  const textoDe = i => textos.find(s => s.dataset.sala === SALAS[i].id);
  function texto(i) { muestra(textos, textos.indexOf(textoDe(i))); alto(textoDe(i)); setTimeout(mideSala, 700); fondo.classList.remove('camina'); }
  function pared(i) { const S = SALAS[i], d = ancho.matches; fondo.style.setProperty('--pared', d ? S.pared : '#07070A'); casa.classList.toggle('dia', d && !!S.dia); tono(); }
  // La sala llena el alto de la pantalla en cualquier celular: si hace falta, se acerca un poco más
  const acerca = m => { const falta = fondo.clientHeight * (m[1][0] === '-' ? .93 : 1) / ventana.offsetHeight - parseFloat(m[1]) / 100; return ancho.matches ? m[2] : Math.min(1.5, Math.max(m[2], falta)); };
  function encuadra(m) { ['--mx', '--my', '--mk'].forEach((p, k) => ventana.style.setProperty(p, k === 2 ? acerca(m) : m[k])); }
  const marco = i => { const w = ventana.offsetWidth, h = ventana.offsetHeight, m = SALAS[i].m; if (ancho.matches) return { x: ventana.offsetLeft, y: 0, w, h }; const k = acerca(m); return { x: ventana.offsetLeft + w / 2 - w * k / 2 + parseFloat(m[0]) / 100 * w, y: parseFloat(m[1]) / 100 * h, w: w * k, h: h * k }; };
  const tine = (cual, i) => S.casa && S.casa.cur && C.tinta(cual, i, marco(i), ancho.matches ? rgb(SALAS[i].pared) : null, S.casa.cur);

    let rafaga = null; const sopla = (de, a) => { if (quieto) { tine(0, a); return; } if (rafaga) { rafaga.luego = a; rafaga.fin ??= performance.now() + 200; rafaga.de = de; return; } const sigue = a === de + 1; tine(0, de); tine(1, a); rafaga = { t0: performance.now() + (sigue ? 350 : 0), ms: sigue ? 1700 : 1150, k: sigue ? .5 : .9, d: a > de ? 1 : -1, a }; movido = performance.now(); pide(); };
  async function ir(i) {
    i = (i + SALAS.length) % SALAS.length; if (i === act) return;
    const antes = act, S = SALAS[i]; act = i; clearTimeout(reloj); sopla(antes, i); rCasa.ve(i); textos.forEach(x => { x.classList.remove('ve'); x.inert = true; });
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
    fondo.classList.add('camina'); if (!ancho.matches) fondo.style.setProperty('--alto', '.4rem'); v.classList.add('ve'); vEnt.classList.remove('ve'); quitaFija(); encuadra(['0%', '0%', 1.06]);
    const falta = S.t - v.currentTime, ritmo = lim(falta / 3.2, 1, 2.2); v.playbackRate = ritmo; v.play().catch(() => {});
    const ms = falta / ritmo * 1000; llega(Math.max(0, ms - 950)); setTimeout(() => { if (act === i) v.playbackRate = Math.min(ritmo, .9); }, Math.max(0, ms - 500)); anda();
  }

  function entrada() {
    if (quieto || document.readyState !== 'complete' || !dentro) { vEnt.pause(); return; }
    if (!vEnt.src) { vEnt.src = clip('entrada-' + lado()); vEnt.addEventListener('playing', () => { if (act === 0) vEnt.classList.add('ve'); }, { once: true }); }
    vEnt.play().catch(() => {});
  }
  addEventListener('load', () => { setTimeout(entrada); pintaPared(img); const c = navigator.connection || {}; if (!c.saveData && !/(^|-)[23]g$/.test(c.effectiveType || '')) { const t = setInterval(() => { if (!dentro || document.hidden) return; clearInterval(t); cargar(); SALAS.forEach((_, i) => i && trae(i)); }, 2500); } });   // el recorrido se trae solo si te quedas en la casa; quien baja de una vez no lo descarga
  ancho.addEventListener('change', () => { lista = null; v.removeAttribute('src'); vEnt.removeAttribute('src'); [v, vEnt].forEach(x => x.classList.remove('ve')); quitaFija(); act = 0; rCasa.ve(0); pared(0); texto(0); rafaga = null; encuadra(SALAS[0].m); setTimeout(() => { pintaPared(img); entrada(); }, 300); });
  desliza(casa, d => { const n = act + d; if (n >= 0 && n < SALAS.length) ir(n); });

  // ── Una sola luz: dos tonos de fondo y dos resplandores (x, y, radio, color, fuerza) que se mezclan según por dónde vas ──
  const L = (a, b, g, h) => ({ a: rgb(a), b: rgb(b), g: [...g.slice(0, 3), rgb(g[3]), g[4]], h: [...h.slice(0, 3), rgb(h[3]), h[4]] });
  const LUZ = {
    casa: L('#07070A', '#07070A', [.5, .3, .6, '#8a5526', 0], [.5, 1, .6, '#6b3d1a', .05]),
    aire: L('#0A0705', '#100906', [.5, .78, .6, '#9a5a28', .34], [.08, .2, .5, '#4a2a16', .22]),
    video: L('#0A0807', '#120B07', [.5, .66, .55, '#a4602a', .34], [.1, .05, .5, '#5a3216', .22]),
    crear: L('#0D0706', '#120908', [.66, .3, .6, '#8e3d24', .42], [.04, .9, .5, '#3a3f72', .24]),
    orbita: L('#090A14', '#0D0C16', [.5, .42, .6, '#3d4584', .38], [.92, .96, .5, '#a4602a', .28]),
    ganar: L('#0C0806', '#140C06', [.42, .3, .6, '#c07a2c', .36], [.95, .9, .5, '#7b3a2f', .24]),
    confianza: L('#0D0806', '#160B08', [.5, .36, .62, '#8a5f38', .36], [.5, 1.05, .5, '#6b2a1c', .26]),
    preguntas: L('#090B17', '#151C38', [.5, 1.1, .7, '#4a5c98', .42], [.95, .0, .4, '#4a2f5a', .16]),
    entrar: L('#1B2342', '#414C7C', [.5, .92, .5, '#8a6a78', .2], [.5, .2, .5, '#2c3866', .2]),
    fin: L('#323C66', '#1A2040', [.5, .2, .5, '#6a5a78', .16], [.5, 1, .5, '#10152c', .5]),
  };
  const luz = $('#luz'), cl = luz.getContext('2d', { alpha: false }), LW = luz.width, LH = luz.height, dib = cl.createImageData(LW, LH), px = dib.data, bruma = $('#bruma'), cb = bruma.getContext('2d');
  const grano = Float32Array.from({ length: LW * LH }, () => Math.random() + Math.random() - 1);   // un grano mínimo para que el degradado no haga franjas
  const ex = Float32Array.from({ length: 256 }, (_, i) => Math.exp(-i / 42)); let tramos = [], pedida = 0, alumbra = null, sombra = -1;
  const destello = mini(8, 12), cd = destello.getContext('2d'), halo = mini(2, 3), ch = halo.getContext('2d');
  let aspL = 1, altoB = 20;
  function planoLuz() { const y = e => caja(e).top + sY, t = raiz.scrollHeight; aspL = vh / luz.clientWidth; altoB = Math.max(1, Math.round(LH * (bruma.offsetHeight / vh)));
    tramos = [[0, LUZ.casa], [vh * .3, LUZ.casa], [vh * .62, LUZ.aire], ...['video', 'crear', 'orbita', 'ganar', 'confianza', 'preguntas', 'entrar'].map(k => { const e = document.getElementById(k); return [Math.min(t - vh * 1.2, y(e) + Math.min(e.offsetHeight, vh * 1.2) / 2 - vh / 2), LUZ[k]]; }), [t - vh, LUZ.fin]];
    pideLuz();
  }
  function pintaLuz() {
    pedida = 0; const s = sY; let i = 0; while (i < tramos.length - 2 && s > tramos[i + 1][0]) i++;
    if (!tramos.length) return; const [p0, A] = tramos[i], [p1, B] = tramos[i + 1], t = suave(lim((s - p0) / Math.max(1, p1 - p0))), m = (x, y) => Array.isArray(x) ? x.map((q, n) => mez(q, y[n], t)) : mez(x, y, t);
    const a = m(A.a, B.a), b = m(A.b, B.b), asp = aspL, gl = [A.g, A.h].map((g, n) => { const q = n ? B.h : B.g; return [m(g[0], q[0]), m(g[1], q[1]), m(g[2], q[2]), m(g[3], q[3]), m(g[4], q[4])]; });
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
    if (alumbra && alumbra.v.readyState > 1) { try { if (tLuz - tBrillo > 260 && tLuz - movido > 160) { tBrillo = tLuz; cd.drawImage(alumbra.v, 0, 0, 8, 12); } ch.globalAlpha = .3; ch.drawImage(destello, 0, 0, 2, 3); cl.globalCompositeOperation = 'lighter'; cl.globalAlpha = (ancho.matches ? .3 : .36) * alumbra.parte * alumbra.parte; cl.drawImage(halo, -LW * .3, -LH * .3, LW * 1.6, LH * 1.6); } catch { /* aún sin cuadro */ } cl.globalCompositeOperation = 'source-over'; cl.globalAlpha = 1; }
    cb.drawImage(luz, 0, 0, LW, altoB, 0, 0, bruma.width, bruma.height);
  }
  let tLuz = 0, tBrillo = 0; const pideLuz = () => { pedida = 1; pide(); };   // se pinta dentro del mismo cuadro que la arena
  function tono() { barra.classList.toggle('dia', sombra < .4 && casa.classList.contains('dia')); }
  function enCasa() { if (!dentro) { vEnt.pause(); v.pause(); } else if (act === 0) entrada(); else if (v.currentTime < SALAS[act].t && !fija && !quieto) v.play().catch(() => {}); }
  // La pared se deshace de abajo hacia arriba mientras la página sube: la noche cae detrás y los granos salen con el color de la casa
  function deshace(s) {
    const p = lim(s / (vh * .66)); if (p === sombra) return; sombra = p; const o = lim(1.04 - p * 1.9); bruma.style.opacity = lim((p * .9 - .25) * 1.6); $('.salas', casa).style.opacity = $('.riel', casa).style.opacity = casa.style.opacity = o; casa.style.pointerEvents = p > .5 ? 'none' : '';
    if (!C.gl || quieto) { cae.style.transform = 'translate3d(0,-82%,0)'; cae.style.opacity = suave(p); } else { cae.style.opacity = 1; cae.style.transform = `translate3d(0,${(-p * 82).toFixed(2)}%,0)`; } fondo.style.opacity = lim((1 - p) / .16); fondo.style.visibility = p >= 1 ? 'hidden' : ''; const d = p < .8; if (d !== dentro) { dentro = d; enCasa(); } tono();
  }
  casa.addEventListener('focusin', () => { if (sombra > .4) scrollTo({ top: 0, behavior: 'instant' }); });   // con teclado o lector de pantalla, volver a la casa la enciende

  // Abrir con «Señal»: los puntos de toda la página se ordenan en el aro de Lurveta, desde el botón hacia afuera
  let abierta0 = null; const abreSenal = (x, y, nexa) => { const a = ultima; abierta0 = { nexa, t0: performance.now(), e: 0, a, sale: 0 }; if (S.marca) S.marca.cur = null; asegura('marca').off = [C.W / 2, C.H * .47]; C.ola(x, y, S.marca); pide(); }, cierraSenal = ya => { if (!abierta0) return; if (ya || quieto) { abierta0 = null; C.ola(null); sucio = true; } else if (!abierta0.sale) { abierta0.sale = performance.now(); abierta0.de = abierta0.e; } pide(); };
  let ultima = 'casa', pedido = 0, antes = 0, ultC = 0, seguido = false, movido = 0; const pide = () => { pedido ||= requestAnimationFrame(late); };
  addEventListener('scroll', () => { sY = scrollY; movido = performance.now(); pedida = 1; pide(); }, { passive: true }); let anchoV = innerWidth; addEventListener('resize', () => { if (innerWidth === anchoV && lienzo.clientHeight === vh) return; anchoV = innerWidth; plano(); });   // esconder la barra del navegador no mueve nada
  let nivel = [NIT, 1]; new ResizeObserver(plano).observe($('#contenido'));
  // Si el celular se esfuerza, la arena baja su detalle poco a poco: primero nitidez, después cantidad. Si va clavado en treinta, es el ahorro de batería: bajarla no ayuda y se queda entera
  const NIVEL = [[NIT, 1], [Math.max(1, NIT * .8), 1], [Math.max(1, NIT * .65), .85], [1, .7], [1, .5]], marcas = new Float32Array(45); let nv = 0, nm = 0, firme = false;
  function calidad(i) { nv = i; nivel = NIVEL[i]; C.mide(nivel[0]); }
  function vigila(d) {
    if (FIJO || firme || d > 250 || performance.now() < 2500) return; marcas[nm++] = d; if (nm < 45) return; nm = 0; const o = marcas.slice().sort(), q = o[33]; if (q < 21) return; if (o[22] > 32 && o[22] < 35 && q - o[11] < 2.5) { firme = true; return calidad(0); } if (nv < NIVEL.length - 1) calidad(nv + 1); else firme = true;
  }
  function late(t) {
    pedido = 0; if (document.hidden) { antes = 0; return; } const activo = sucio || abierta0 || rafaga || viva || agarre || t - movido < 400 || Math.abs(nPase - z) > .001 || PARTES.some(k => S[k] && S[k].va);
    if (!activo && !quieto && t - ultC < 31) return pide(); const dt = antes ? lim((t - antes) / 1000, .001, .06) : 1 / 60; if (antes && activo && seguido) vigila(t - antes); seguido = activo; antes = ultC = t; sucio = false; if (C.dens !== nivel[1]) { const d = nivel[1] - C.dens; C.dens = Math.abs(d) < .012 ? nivel[1] : C.dens + Math.sign(d) * .012; }
    const s = sY; deshace(s); if (pedida && t - tLuz > 30) { tLuz = t; pintaLuz(); } let i = 0; while (i < paradas.length - 2 && s > paradas[i + 1][0]) i++; const a = PARTES[i], b = PARTES[i + 1], p = paradas[i], q = paradas[i + 1], m = quieto ? +(s > (p[0] + q[0]) / 2) : lim((s - p[0] - p[1]) / Math.max(1, q[0] - q[1] - p[0] - p[1])), seg = quieto ? 2 : t / 1000 % 3600;
    asegura(a); asegura(b); for (const k of [a, b]) if (S[k].va) C.avanza(k, t);
    let rf = null; if (rafaga) { const u = (t - rafaga.t0) / rafaga.ms; const r = rafaga, ap = r.fin ? lim((r.fin - t) / 200) : 1; if (u >= 1 || !ap) { if (u >= 1) C.estrena(); rafaga = null; if (r.luego !== undefined) { sopla(r.a, r.luego); r.luego = undefined; } } else if (u > 0) rf = [Math.max(.001, u * (1.6 - .6 * u)), r.k * ap, r.d]; }
    { const d = nPase - z; if (quieto || Math.abs(d) < .0008 && Math.abs(vz) < .003) { z = nPase; vz = 0; } else for (let k = 0; k < 3; k++) { const h = dt / 3; vz += (26 * (nPase - z) - 10.5 * vz) * h; z += vz * h; } }
    empuje *= Math.exp(-dt * 2.2); if (!agarre) giro += empuje * dt; const vai = Math.sin(seg * .5);
    const gir = (k, g, u) => { const f = S[k], x = suelto[k]; if (x) { const w = 1 - ease(lim((t - x.t0) / x.ms)); if (w <= 0) suelto[k] = null; else { if (x.g === undefined) { const h = (f.gira || 0) - g; x.g = Math.atan2(Math.sin(h), Math.cos(h)); x.u = (f.sube || 0) - u; } g += x.g * w; u += x.u * w; } } f.gira = g; f.sube = u; };   // al cambiar de forma, el giro también pasa de una a otra
    for (const k of abierta0 ? [a, b, abierta0.a] : [a, b]) { const f = S[k], o = sitio[k]; if (o) { f.off[0] = o[0]; f.off[1] = o[1] - s; } if (k === 'casa') f.off = [C.W / 2, 0]; else if (k === 'video' || k === 'orbita') f.gira = vai * .05; else if (k === 'crear') gir(k, giro + [seg * .22, .62 + vai * .16, -.3 + vai * .14, .32 + vai * .16][nCrear], [0, .2, .08, .06][nCrear]); else if (k === 'ganar') { f.gira = vai * .28; f.sube = Math.cos(seg * .41) * .12; } else if (k === 'confianza') { f.z = z * 620; f.gira = 0; } else if (k === 'preguntas') f.off = [C.W / 2, vh / 2]; else { f.onda = C.pc ? 20 : 13; f.sube = -.05; f.gira = vai * .035; } }
    viva = 0; for (let k = 2; k < 18; k += 3) { dedo[k] *= Math.exp(-dt * 3.4); if (dedo[k] < .02) dedo[k] = 0; else viva = 1; }
    ultima = m < .5 ? a : b; esquiva(s);
    if (abierta0) { const o = abierta0; o.e = o.sale ? o.de * (1 - lim((t - o.sale) / 700)) : lim((t - o.t0) / 1250); if (o.sale && o.e <= 0) { abierta0 = null; C.ola(null); } else C.pinta(o.a, 'marca', o.e, seg, dedo, { e: o.a === 'casa' ? sombra : 0, textos: textosA, pesos }); } if (!abierta0) C.pinta(a, b, m, seg, dedo, { e: quieto ? 0 : sombra, rafaga: rf, textos: textosA, pesos });
    if (!quieto || rafaga || pedida || PARTES.some(k => S[k] && S[k].va)) pide();
  }
  document.addEventListener('visibilitychange', pide);

  // ── Crear, ganar y confianza: el mismo menú ──
  function estancia(seccion, alCambiar) {
    const r = riel($('.riel', seccion)), ss = todos('.sala', seccion), fx = todos('.fx', seccion); let n = -1;
    const pon = i => { if (i === n || i < 0 || i >= ss.length) return; const primera = n < 0; n = i; r.ve(i); muestra(ss, i); fx.forEach((f, k) => f.classList.toggle('ve', k === i)); alCambiar(i, primera); pide(); };
    r.bs.forEach((b, i) => { b.onclick = () => pon(i); }); desliza($('.texto', seccion), d => pon(n + d)); pon.n = () => n; pon(0); return pon;
  }
  const suelto = {}, otra = (k, ms) => { if (S[k] && S[k].cur) { if (k === 'crear' && !quieto) suelto[k] = { t0: performance.now(), ms }; C.cambia(k, HAZ[k](), quieto ? 0 : ms, performance.now()); } };
  const crear = estancia(sec('crear'), (i, p) => { nCrear = i; if (!p) { giro = 0; empuje = 0; otra('crear', 1300); } }), ganar = estancia(sec('ganar'), (i, p) => { nGanar = i; if (!p) otra('ganar', 1200); }), puerta = estancia(sec('confianza'), (i, p) => { nPase = i; if (!p) otra('confianza', 700); });
  desliza(cuarto, d => puerta(puerta.n() + d)); desliza(oro, d => ganar(ganar.n() + d));
  mundos.addEventListener('pointerdown', e => { agarre = { id: e.pointerId, x: e.clientX, t: e.timeStamp }; empuje = 0; mundos.setPointerCapture?.(e.pointerId); }); mundos.addEventListener('pointermove', e => { if (!agarre || e.pointerId !== agarre.id) return; const d = (e.clientX - agarre.x) * .009, dt = Math.max(8, e.timeStamp - agarre.t) / 1000; giro += d; empuje = lim(d / dt, -7, 7); agarre.x = e.clientX; agarre.t = e.timeStamp; pide(); }); for (const n of ['pointerup', 'pointercancel']) mundos.addEventListener(n, () => { agarre = null; });

  // ── Sus dos videos: andan solos y en silencio mientras están a la vista. Un toque los pausa ──
  const rollos = [], cintasV = [];
  todos('.pantalla').forEach(marco => {
    const c = $('video', marco), fu = $('source', c), toque = $('.toque', marco), enlace = $('.enlace', marco), ui = $('.ui', marco), red = navigator.connection || {}; if (!c.canPlayType(fu.type)) { c.hidden = true; return; }
    let quiere = !quieto && !red.saveData && !/(^|-)2g$/.test(red.effectiveType || ''), roto = false, parte = 0; c.muted = true; toque.hidden = false; marco.classList.add('listo');
    const aplicar = () => { marco.classList.toggle('parado', !quiere); toque.setAttribute('aria-label', quiere ? 'Pausar el video' : 'Reproducir el video'); if (roto) return; if (quiere && !document.hidden && parte >= .12) { if (c.paused) c.play().catch(e => { if (e.name === 'NotAllowedError') { quiere = false; aplicar(); } }); } else if (!c.paused) c.pause(); };
    const yo = { v: c, get parte() { return parte; } }; cintasV.push(yo); rollos.push(q => { quiere = !q; aplicar(); }); toque.onclick = () => { quiere = !quiere; aplicar(); }; c.addEventListener('playing', () => marco.classList.add('anda')); document.addEventListener('visibilitychange', aplicar);
    c.addEventListener('timeupdate', () => { if (c.duration) ui.style.setProperty('--va', (c.currentTime / c.duration).toFixed(3)); if (enlace) enlace.hidden = !(c.currentTime > 42.2); });
    fu.addEventListener('error', () => { roto = true; c.hidden = toque.hidden = true; marco.classList.remove('listo', 'anda', 'parado'); });
    new IntersectionObserver(e => { parte = e[e.length - 1].intersectionRatio; if (parte > 0 && quiere) c.preload = 'auto'; aplicar(); }, { threshold: [0, .05, .12, .3, .6, .9] }).observe(marco); aplicar();
  });

  setInterval(() => { const m = quieto ? null : cintasV.filter(o => !o.v.paused && o.parte > .1).sort((a, b) => b.parte - a.parte)[0] || null; if (m || alumbra) { alumbra = m; pideLuz(); } }, 90);   // la pantalla ilumina el cuarto

  // ── Preguntas: la luz baja hasta la que abres ──
  const hilo = $('.hilo'), luzP = $('.hilo .bolita'), preg = todos('details', hilo); let abierta = preg[0]; const baja = () => { const s = $('summary', abierta); luzP.style.transform = `translateY(${abierta.offsetTop + s.offsetHeight / 2 - luzP.offsetHeight / 2}px)`; }; preg.forEach(d => d.addEventListener('toggle', () => { if (d.open) { abierta = d; baja(); } })); new ResizeObserver(baja).observe(hilo);

  // ── Menú y avisos ──
  const menu = $('#menu'); $('#abre').onclick = () => menu.showModal(); $('[data-cierra]', menu).onclick = () => menu.close(); menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('a')) menu.close(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]'); if (b) { if (menu.open) menu.close(); if (!b.closest('.casa')) scrollTo({ top: 0, behavior: 'instant' }); ir(+b.dataset.ir); if (b.classList.contains('sigue')) setTimeout(() => textoDe(act).querySelector('.pri').focus({ preventScroll: true, focusVisible: false }), 2600); return; }
    const p = e.target.closest('[data-pronto]'); if (p) document.getElementById(p.getAttribute('aria-describedby')).textContent = 'La app de Lurveta está en camino. Mientras tanto, todo funciona en la web.';
  });

  // ── Pausa ──
  const bq = $('#quieto'); function calma() { raiz.classList.toggle('quieto', quieto); bq.setAttribute('aria-pressed', String(quieto)); bq.textContent = quieto ? 'Encender el movimiento' : 'Pausar el movimiento'; sucio = true; sombra = -1; pide(); pideLuz(); if (act === 0) entrada(); } bq.onclick = () => { quieto = !quieto; rollos.forEach(r => r(quieto)); calma(); };
  // En los ratos libres, nunca mientras bajas: cada forma queda calculada y subida antes de que llegues a ella
  const ocio = window.requestIdleCallback || (f => setTimeout(f, 60)); let cola = [], turnoO = 0;
  function adelanta() { clearTimeout(turnoO); cola = [...PARTES.slice(1).map(k => () => C.lista(asegura(k))), ...[1, 2, 3].map(i => () => de('crear', i, figura)), ...[1, 2].map(i => () => de('ganar', i, n => C.F.lurs(talla(oro), n))), ...[1, 2, 3, 4, 5].map(i => () => de('confianza', i, pasillo)), () => de('marca', 0, C.F.marca)]; turnoO = setTimeout(sigueCola, document.readyState === 'complete' ? 300 : 900); }
  const sigueCola = () => { if (!cola.length) return; if (performance.now() - movido < 250 || rafaga) { turnoO = setTimeout(sigueCola, 250); return; } ocio(() => { if (performance.now() - movido >= 250) cola.shift()?.(); turnoO = setTimeout(sigueCola, 30); }); };
  rCasa.ve(0); texto(0); pared(0); encuadra(SALAS[0].m); calma(); plano(); document.fonts?.ready.then(() => { if (S.preguntas) S.preguntas.cur = null; plano(); adelanta(); });
  window.__casa = { abreSenal, cierraSenal, ir, crear, ganar, puerta, campo: C, calidad, estado: () => ({ gl: C.gl, N: C.N, nv, dens: +C.dens.toFixed(2), firme, cola: cola.length, z: +z.toFixed(3), act }) };
})();

// El botón Señal se desliza hacia la derecha: el enlace es el de siempre y sale en el instante de soltar.
// Su superficie son granos de luz. Su borde es el aro de Lurveta: una línea fina, separada del cuerpo, abierta en la esquina de arriba con su punto naranja.
// La línea se enciende con el dedo, se cierra al llegar y, al soltar, la arena de toda la página forma el aro.
// Un toque enseña el gesto y un segundo toque abre. Teclado y lector de pantalla abren directo.
(() => {
  'use strict';
  const raiz = document.documentElement, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const nuevo = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.append(e); return e; }, mudo = (t, c, p) => { const e = nuevo(t, c, p); e.setAttribute('aria-hidden', 'true'); return e; }, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, t) => a + (b - a) * t, suave = x => x * x * (3 - 2 * x);
  const calma = () => raiz.classList.contains('quieto'), ahora = () => performance.now(), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }, caja = e => e.getBoundingClientRect(), casa = $('#casa'), DPR = Math.min(devicePixelRatio || 1, 2);
  const resorte = (x, v, meta, k, c, dt) => { const n = Math.ceil(dt / .006), h = dt / n; for (let i = 0; i < n; i++) { v += (k * (meta - x) - c * v) * h; x += v * h; } return [x, v]; };   // pasos cortos: se mueve igual a 120 que a 20 cuadros

  // ── Piezas ──
  const juegos = [];
  function arma(b, clase) {
    const tipo = b.matches('[data-pronto]') ? 'pronto' : /\/nexa\//.test(b.href) && clase !== 'sala' ? 'nexa' : 'web', chica = clase === 'tres' && tipo !== 'web', segunda = tipo === 'nexa';
    const el = nuevo('span', `juego p-${tipo}${chica ? ' chica' : ''}${segunda ? ' segunda' : ''}${tipo === 'pronto' ? ' cerrada' : ''}`); b.replaceWith(el); let det = $('small', b); det?.remove(); const nombre = b.textContent.trim(); b.textContent = ''; b.className = b.className.replace(/\b(pri|sec)\b/, '$1 bt');
    const j = { el, b, tipo, chica, segunda, s: 1, sala: el.closest('.sala'), x: 0, v: 0, fase: 0 }; j.luces = mudo('canvas', 'luces', b);
    const letra = nuevo('span', 'letra', b), tx = nuevo('span', 'tx', letra); tx.textContent = nombre; if (!det && clase === 'tres') { det = nuevo('small'); det.textContent = 'Sin instalar nada'; } letra.append(' '); const fin = nuevo('span', 'fin', letra); if (det) { det.className = 'det'; fin.append(det); } else el.classList.add('sola'); j.pide = mudo('span', 'pide', det ? fin : letra);
    b.draggable = false; j.letra = letra; el.append(b); el._j = j; juegos.push(j); oye(j); return j;
  }
  // Las medidas se toman una vez, con el botón quieto; nunca a mitad del gesto
  const DICE = { toca: ['Desliza, o toca otra vez', 'Toca otra vez'], suelta: ['Suelta para abrir', 'Suelta'] };
  function mide(j) {
    const W = j.el.clientWidth, H = j.el.clientHeight; if (!W) return; j.W = W; j.H = H; j.yo = H / 2; j.largo = j.tipo === 'pronto' ? 30 : Math.round(lim(W * .58, 60, 250)); j.L = j.largo; j.c = Math.round(Math.min(W * .17, 64));
    { const q = x => x ? x.offsetWidth : 0; j.fin0 = j.letra.offsetLeft + Math.max(q($('.tx', j.letra)), q($('.det', j.letra))); } { const c = j.luces; c.width = W * DPR; c.height = H * DPR; j.nx = Math.round(W / (W > 420 ? 8 : 7)); j.p = W / j.nx; j.ny = Math.ceil(H / j.p); j.y0 = (H - j.ny * j.p) / 2; } j.listo = true;
  }
  const textoPide = (j, t) => { if (j.pide.textContent !== t) j.pide.textContent = t; }, pideTexto = (j, k) => { if (k) textoPide(j, DICE[k][+j.chica]); j.el.classList.toggle('pidiendo', !!k); };

  // ── La superficie y su borde ──
  const VIO = '#6A22E8', CLA = '#8F5BFF', NAR = '#FFB35C', TEN = '#4F33A6', GRI = '#5C4A3E', dia = j => j.sala && casa.classList.contains('dia') && casa.contains(j.el);
  function pintaSenal(j, x) {
    const g = j.luces.getContext('2d'), { W, H, nx, ny, p, y0 } = j, a = x / j.largo, cerrada = j.tipo === 'pronto', sw = j.segunda ? W * .42 : W * .5, tope = j.fin0, f0 = cerrada ? -W : j.segunda ? -W * .2 : Math.max(W * .6, tope + sw * .14 + 8), fx = cerrada ? f0 : mez(f0, W * 1.5, lim(a, 0, 1.05)) + Math.min(0, a) * 30, viva = lim(a * 5), d = j.dedo, px = d ? d.x - d.rx : -1e3, py = d ? d.y - d.ry : 0, cap = { [VIO]: [], [CLA]: [], [NAR]: [], [TEN]: [], [GRI]: [], '#25120B59': [] }, claro0 = dia(j);
    for (let c = 0; c < nx; c++) for (let f = 0; f < ny; f++) {
      const cx = (c + .5) * p, cy = y0 + (f + .5) * p, al = Math.abs(cy - H / 2), v = lim((fx - cx - al * .55) / sw + .5), fl = ((cx + al * 1.0 - j.fase) / p % 9 + 9) % 9, zona = cerrada ? 0 : lim((cx + al - H * .4 - Math.max(tope + 16, W - 150)) / 24) * (1 - v) * (1 - viva * .7), dd = Math.hypot(cx - px, cy - py), pun = d ? Math.exp(-dd * dd / 900) : 0;
      const TN = cerrada ? (claro0 ? '#25120B59' : GRI) : TEN; let r = .15 + .62 * suave(v) + pun * .24, k = v > .42 ? VIO : v > .1 ? CLA : TN; if (cerrada) { r = .13 + .08 * Math.sin(c * .8 + f * 1.3 + x * .9) * lim(Math.abs(x) / 3); } if (zona > .1 && v < .5 && fl < 1.6) { r += .24 * zona; k = NAR; } if (!cerrada && viva > .02 && v > .06 && v < .62) { k = NAR; r += .1 * viva * Math.sin((v - .06) / .56 * 3.14); } if (pun > .3 && !cerrada && v < .9) k = NAR; if (k === NAR && cx < tope + 14) { k = v > .42 ? VIO : CLA; } cap[k].push(cx, cy, Math.min(r, .78) * p);
    }
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H); const M = 5.5, RE = 15, RI = RE - M + .5;   // el cuerpo va dentro, separado de la línea; las dos curvas comparten centro
    g.save(); g.beginPath(); g.roundRect(M, M, W - 2 * M, H - 2 * M, RI); g.clip(); g.fillStyle = cerrada ? (claro0 ? '#25120B1f' : '#F7F1E814') : j.segunda ? '#1B1036' : '#1A0D42'; g.fillRect(0, 0, W, H); for (const k in cap) { const q = cap[k]; if (!q.length) continue; g.fillStyle = k; g.beginPath(); for (let i = 0; i < q.length; i += 3) { const r = q[i + 2]; if (r > p * .69 && k === VIO) g.rect(q[i] - p / 2 - .3, q[i + 1] - p / 2 - .3, p + .6, p + .6); else { g.moveTo(q[i] + r, q[i + 1]); g.arc(q[i], q[i + 1], r, 0, 6.2832); } } g.fill(); } g.restore(); borde(g, j, W, H, RE, a, cerrada);
  }

  // La línea: una mitad por arriba y otra por abajo, de izquierda a derecha. Se encienden juntas, a la altura del dedo. La esquina de arriba queda abierta, como el aro, hasta que llegas
  function borde(g, j, W, H, R, a, cerrada) {
    const claro = dia(j), o = .75, x1 = W - o, y1 = H - o, h = H / 2, e = lim(a * 1.02), xe = o + 2 + (W - 2 * o - 2) * e, hueco = .42, c = [W - o - R, o + R];   // hueco: lo que falta de la curva a cada lado del punto
    const linea = (m, k) => { g.beginPath(); g.moveTo(o, h); g.lineTo(o, o + R); g.arc(o + R, o + R, R, Math.PI, Math.PI * 1.5); g.lineTo(x1 - R, o); g.arc(c[0], c[1], R, -Math.PI / 2, -Math.PI / 2 + k); g.moveTo(c[0] + Math.cos(-k) * R, c[1] + Math.sin(-k) * R); g.arc(c[0], c[1], R, -k, 0); g.lineTo(x1, h); g.moveTo(o, h); g.lineTo(o, y1 - R); g.arc(o + R, y1 - R, R, Math.PI, Math.PI / 2, true); g.lineTo(x1 - R, y1); g.arc(x1 - R, y1 - R, R, Math.PI / 2, 0, true); g.lineTo(x1, h); g.lineWidth = m; g.stroke(); };
    g.lineCap = 'butt'; if (cerrada) { g.setLineDash([1.5, 5]); g.strokeStyle = claro ? '#25120Bb3' : '#C9BCAEb3'; linea(1.5, .78); g.setLineDash([]); return; }
    const k = mez(hueco * .55, .7855, suave(lim((a - .86) / .14))); g.strokeStyle = claro ? (j.segunda ? '#25120Ba6' : '#25120B') : j.segunda ? '#F7F1E88c' : '#F7F1E8d9'; linea(1.25, k); if (e > .002) { g.save(); g.beginPath(); g.rect(0, 0, xe, H); g.clip(); g.strokeStyle = claro ? '#C4560E' : NAR; linea(2, k); g.restore(); for (const y of [o, y1]) if (xe > R && xe < x1 - R) { g.fillStyle = claro ? '#E8741F' : '#FFF1DC'; g.fillRect(xe - 9, y - 1.25, 9, 2.5); } }
    const s = 3.4 + 1.5 * suave(lim((a - .8) / .2)) + .5 * Math.sin(Math.min(1, e * 6) * Math.PI); g.fillStyle = claro ? '#C4560E' : NAR; g.beginPath(); g.arc(c[0] + Math.SQRT1_2 * R, c[1] - Math.SQRT1_2 * R, s, 0, 6.2832); g.fill();
  }

  // ── Entrar. El enlace ya salió: nada lo espera ──
  const telon = mudo('div', 'telon', document.body), ent = { j: null, e: 0, a: 0, t0: 0, de: 0 }, EN = 1100, SALE = 650;
  function entra(j) { if (calma() || j.tipo === 'pronto') return; const r = caja(j.el); Object.assign(ent, { j, a: 1, t0: ahora(), de: 0, e: 0 }); raiz.classList.add('entrando', 'senal'); window.__casa?.abreSenal(r.left + r.width * .8, r.top + r.height / 2, j.tipo === 'nexa'); }
  function cierra() { raiz.classList.remove('entrando', 'senal'); ent.j = null; }
  function pintaEntrada() { const a = ent; if (!a.j) return false; if (!a.a) raiz.classList.remove('entrando'); const t = lim((ahora() - a.t0) / (a.a ? EN : SALE)); a.e = a.a ? t : a.de * (1 - t); if (!a.a && t >= 1) { cierra(); return false; } return t < 1; }

  let pasa = false, ultimo = 0; const clic = j => { pasa = true; j.b.click(); pasa = false; };
  function abre(j) { j.abierto = ahora(); vibra(16); pideTexto(j); entra(j); clic(j); clearTimeout(j.fin); j.fin = setTimeout(() => limpia(j), calma() ? 500 : 2200); pide(); }
  function limpia(j, ya) { clearTimeout(j.fin); j.dedo = null; j.ense = 0; pideTexto(j); if (ent.j === j) { window.__casa?.cierraSenal(ya); if (ya) cierra(); else { ent.de = ent.e; ent.a = 0; ent.t0 = ahora(); } } j.abierto = 0; if (ya) j.x = j.v = 0; pide(); }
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
      j.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, rx: r.left, ry: r.top, t: e.timeStamp, vx: 0, lejos: 0, desde: j.x, quita: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* dedo de prueba */ } pide();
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
      if (Math.abs(v) < 2 && Math.abs(x - m) < .15 && !ensena) { x = m; v = 0; j.x = x; j.v = 0; pintaSenal(j, x); return false; }
    }
    j.x = x; j.v = v; pintaSenal(j, x); return true;
  }

  // ── Un solo reloj: trabaja mientras algo se mueve y se apaga en reposo ──
  let pedido = 0, antes = 0; const pide = () => { pedido ||= requestAnimationFrame(late); }, visible = j => j.ve && !document.hidden && (!j.sala || j.sala.classList.contains('ve')) && (!casa.contains(j.el) || casa.style.opacity === '' || +casa.style.opacity > 0);
  function late(t) {
    pedido = 0; const dt = antes ? lim((t - antes) / 1000, .001, .1) : 1 / 60; antes = t; let sigue = pintaEntrada();
    for (const j of juegos) { if (!j.listo) { mide(j); j.pintada = false; } if (!j.W || !visible(j) && !j.abierto && j.pintada) continue; if (mueve(j, dt)) sigue = true; j.pintada = true; } if (sigue) pide(); else antes = 0;
  }
  const mira = new IntersectionObserver(es => { es.forEach(e => { e.target._j.ve = e.isIntersecting; }); pide(); }), talla = new ResizeObserver(es => { es.forEach(e => { const j = e.target._j; if (!j.dedo && !j.abierto) { j.listo = j.pintada = false; } }); pide(); });
  todos('.tres .pri,.tres .sec').forEach(b => arma(b, 'tres')); todos('.puertas3 li,.fila,.texto .sala').forEach(p => { const b = $('.pri,.sec', p); if (!b || b.closest('.juego')) return; const s = nuevo('span', 'cajon'); b.replaceWith(s); s.append(b); arma(b, p.matches('li') ? 'final' : 'sala'); });
  juegos.forEach(j => { mira.observe(j.el); talla.observe(j.el); if (j.sala) new MutationObserver(pide).observe(j.sala, { attributes: true, attributeFilter: ['class'] }); }); for (const e of [casa, raiz]) new MutationObserver(pide).observe(e, { attributes: true, attributeFilter: ['class'] }); document.fonts?.ready.then(() => { juegos.forEach(j => { j.listo = false; }); pide(); });
  setInterval(() => { if (calma() || document.hidden || ent.j) return; const q = juegos.find(j => visible(j) && j.tipo !== 'pronto' && !j.dedo && !j.abierto && !j.sobre && !j.v && Math.abs(j.x) < 1); if (q) { q.v = q.largo * 2.2; pide(); } }, 4800);   // en reposo, avanza un poco de vez en cuando

  window.__gestos = { juegos, cam: ent, pon() {} };
  pide();
})();
