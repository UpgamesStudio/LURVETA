// Home de Lurveta (prototipo): la casa que se recorre, el menú, los videos y las tres puertas. Sin librerías.
(() => {
  'use strict';
  const $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const raiz = document.documentElement, casa = $('#casa'), barra = $('#barra');
  let quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Las salas: segundo en que la cámara llega (a) y donde se queda (t), color de la pared y si es de día ──
  const SALAS = [
    { id: 'entrada', a: .8, t: 1.7, pared: '#EDB180', dia: true },
    { id: 'academy', a: 6, t: 7.2, pared: '#6B5140' },
    { id: 'biblioteca', a: 10.9, t: 12.1, pared: '#CDBAA0', dia: true },
    { id: 'videos', a: 15.9, t: 17, pared: '#240D0B' },
    { id: 'blogs', a: 21, t: 22, pared: '#77432A' },
    { id: 'chats', a: 26, t: 27.1, pared: '#8E412E' },
    { id: 'business', a: 30.6, t: 31.7, pared: '#5A412F' },
    { id: 'ia', a: 35.4, t: 41.1, pared: '#211914' },
  ];
  const vEnt = $('.v-entrada'), v = $('.v-casa'), foto = $('.foto'), ambiente = $('.ambiente'), img = $('.ventana img'), ventana = $('.ventana');
  const botones = todos('.riel-in button'), bolita = $('.bolita'), sigue = $('#sigue');
  let act = 0, reloj = 0, lista = null, dentro = true;

  const webm = v.canPlayType('video/webm; codecs="av01.0.04M.08"') === 'probably';
  const clip = n => `m/${n}.${webm ? 'webm' : 'mp4'}`;
  // El recorrido se baja solo cuando alguien va a caminar (o cuando la página ya cargó y hay buena conexión)
  const cargar = () => lista ||= new Promise(ok => { v.src = clip('casa'); v.preload = 'auto'; v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', () => { if (/webm/.test(v.src)) { v.src = 'm/casa.mp4'; v.load(); } }, { once: true }); v.load(); });

  // ── La pared sigue fuera del cuadro: se estiran los bordes del video en un lienzo diminuto ──
  const cx = ambiente.getContext('2d');
  function pintaPared(f) {
    const w = ambiente.width, h = ambiente.height, S = casa.getBoundingClientRect(), R = ventana.getBoundingClientRect();
    if (!S.width) return;
    const fw = f.videoWidth || f.naturalWidth || f.width, fh = f.videoHeight || f.naturalHeight || f.height; if (!fw) return;
    const k = Math.max(R.width / fw, R.height / fh), sw = R.width / k, sh = R.height / k, sx = (fw - sw) / 2;
    const x0 = (R.left - S.left) / S.width * w, x1 = (R.right - S.left) / S.width * w, y1 = (R.bottom - S.top) / S.height * h;
    try {
      cx.drawImage(f, sx, 0, sw, sh, x0, 0, x1 - x0, y1);
      if (x0 > 1) { const c = sw * .1; cx.drawImage(f, sx + c, 0, 4, sh, 0, 0, x0 + (x1 - x0) * .12, y1); cx.drawImage(f, sx + sw - c - 4, 0, 4, sh, x1 - (x1 - x0) * .12, 0, w, y1); }
      if (y1 < h - 1) cx.drawImage(f, sx, sh * .97 - 4, sw, 4, 0, y1 * .94, w, h);
    } catch { /* cuadro aún no listo */ }
  }
  const fuente = () => v.classList.contains('ve') ? v : vEnt.classList.contains('ve') ? vEnt : img;
  new ResizeObserver(() => { pintaPared(fuente()); moverBolita(); }).observe(casa);
  if (img.complete) pintaPared(img); else img.onload = () => pintaPared(img);

  let corre = 0, ultimo = 0;
  function paso(t) {
    corre = 0; const f = fuente();
    if (f === v && !v.paused && v.currentTime >= SALAS[act].t) v.pause();
    if (t - ultimo > 32) { ultimo = t; pintaPared(f); }
    if (f !== img && !f.paused) corre = requestAnimationFrame(paso);
  }
  const anda = () => { corre ||= requestAnimationFrame(paso); };
  for (const x of [v, vEnt]) x.addEventListener('playing', anda);
  v.addEventListener('seeked', anda);

  function moverBolita() { const b = botones[act]; bolita.style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - bolita.offsetWidth / 2}px)`; }
  function texto(i) { for (const s of todos('.sala')) { const si = s.dataset.sala === SALAS[i].id; s.classList.toggle('ve', si); s.inert = !si; } }
  function pared(i) { casa.style.setProperty('--pared', SALAS[i].pared); casa.classList.toggle('dia', !!SALAS[i].dia); tono(); }
  function congela() { const f = fuente(), c = foto.getContext('2d'); try { c.drawImage(f, 0, 0, foto.width, foto.height); foto.classList.add('ve'); } catch { /* sin cuadro */ } }

  async function ir(i) {
    i = (i + SALAS.length) % SALAS.length; if (i === act) return;
    const antes = act, S = SALAS[i]; act = i; clearTimeout(reloj);
    botones.forEach((b, n) => n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    moverBolita(); const r = $('.riel-in'), b = botones[i]; r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: quieto ? 'auto' : 'smooth' });
    const s = SALAS[(i + 1) % SALAS.length]; sigue.firstElementChild.textContent = i + 1 < SALAS.length ? 'Pasa a ' + botones[i + 1].textContent : 'Vuelve a la entrada';
    todos('.sala').forEach(x => { x.classList.remove('ve'); x.inert = true; });
    const camina = i === antes + 1 && !quieto;
    congela();
    const llega = ms => { reloj = setTimeout(() => { if (act !== i) return; pared(i); texto(i); }, ms); };
    if (i === 0) { v.pause(); v.classList.remove('ve'); vEnt.classList.add('ve'); entrada(); foto.classList.remove('ve'); llega(120); anda(); return; }
    const espera = setTimeout(() => { if (act === i) { pared(i); texto(i); } }, 1400);   // si la red va lenta, el texto no espera al video
    await cargar(); if (act !== i) return; clearTimeout(espera);
    vEnt.pause();
    if (camina) {
      if (antes === 0) { const f = vEnt.duration ? vEnt.currentTime / vEnt.duration : 0; await salta(.8 + 1.6 * (1 - Math.cos(2 * Math.PI * f)) / 2); }
      if (act !== i) return;
      v.classList.add('ve'); vEnt.classList.remove('ve'); foto.classList.remove('ve');
      const falta = S.a - v.currentTime, ritmo = Math.min(2.4, Math.max(1, falta / 2));
      v.playbackRate = ritmo; v.play().catch(() => {});
      llega(Math.max(0, falta / ritmo * 1000 - 500));
      setTimeout(() => { if (act === i) v.playbackRate = i === 7 ? 1 : .8; }, falta / ritmo * 1000);
    } else {
      await salta(quieto ? S.t : S.a); if (act !== i) return;
      v.classList.add('ve'); vEnt.classList.remove('ve'); foto.classList.remove('ve'); pared(i); texto(i);
      if (quieto) { v.pause(); pintaPared(v); } else { v.playbackRate = .8; v.play().catch(() => {}); }
    }
    anda();
  }
  const salta = t => new Promise(ok => { const fin = () => { clearTimeout(z); ok(); }, z = setTimeout(ok, 1500); v.addEventListener('seeked', fin, { once: true }); v.currentTime = t; });

  function entrada() {
    if (quieto || document.readyState !== 'complete') { vEnt.pause(); return; }
    if (!vEnt.src) { vEnt.src = clip('entrada'); vEnt.addEventListener('playing', () => { if (act === 0) vEnt.classList.add('ve'); }, { once: true }); }
    vEnt.play().catch(() => {});
  }
  addEventListener('load', () => { setTimeout(entrada); const c = navigator.connection || {}; if (!c.saveData && !/(^|-)[23]g$/.test(c.effectiveType || '')) setTimeout(cargar, 1500); });
  texto(0); pared(0);

  sigue.onclick = () => ir(act + 1);
  // En el celular también se pasa de sala deslizando el dedo
  let x0 = null, y0 = 0;
  casa.addEventListener('pointerdown', e => { x0 = e.target.closest('.riel') || e.pointerType === 'mouse' ? null : e.clientX; y0 = e.clientY; });
  casa.addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 55 && Math.abs(d) > Math.abs(e.clientY - y0) * 1.6) { const n = act + (d < 0 ? 1 : -1); if (n >= 0 && n < SALAS.length) ir(n); } });
  casa.style.touchAction = 'pan-y';

  // ── Barra: toma el tono de la pared, y fondo propio al bajar ──
  function tono() { barra.classList.toggle('dia', dentro && casa.classList.contains('dia')); barra.classList.toggle('bajo', !dentro); }
  new IntersectionObserver(e => { dentro = e[0].isIntersecting; tono(); const f = fuente(); if (f !== img) { if (!dentro) f.pause(); else if (f === vEnt) entrada(); else if (v.currentTime < SALAS[act].t && !quieto) v.play().catch(() => {}); } }, { rootMargin: '-64px 0px 0px' }).observe(casa);

  // ── Menú y cine ──
  const menu = $('#menu'), cine = $('#cine'), vc = $('video', cine);
  $('#abre').onclick = () => menu.showModal();
  for (const d of [menu, cine]) { $('[data-cierra]', d).onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  menu.addEventListener('click', e => { if (e.target.closest('a')) menu.close(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]'); if (b) { if (menu.open) menu.close(); if (!b.closest('.riel')) casa.scrollIntoView({ behavior: 'auto' }); ir(+b.dataset.ir); return; }
    const c = e.target.closest('[data-cine]'); if (c) { if (menu.open) menu.close(); const n = c.dataset.cine; $('#cine-t').textContent = n === 'orbita' ? 'Pon tu mundo en órbita' : 'Lurveta en 36 segundos'; vc.poster = `m/${n}-poster.webp`; vc.src = `m/${n}.webm`; cine.showModal(); vc.play().catch(() => {}); return; }
    const p = e.target.closest('[data-pronto]'); if (p) { const a = document.getElementById(p.getAttribute('aria-describedby')); a.textContent = 'La app de Lurveta está en camino. Mientras tanto, todo funciona en la web.'; }
  });
  cine.addEventListener('close', () => { vc.pause(); vc.removeAttribute('src'); vc.load(); });

  // ── Crear: la frase elegida trae su mundo ──
  const tipos = todos('[data-mundo]');
  const mundos = window.Mundos && Mundos($('#mundos'), { lista: ['juegos', 'apps', 'historias', 'videos'], alTocar: elegir });
  const oro = window.Mundos && Mundos($('#oro'), { lista: ['lurs'], anillo: true });
  function elegir(i) { tipos.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i))); todos('[data-ficha]').forEach((f, n) => { f.hidden = n !== i; }); mundos && mundos.elige(i); }
  tipos.forEach((b, i) => { b.onclick = () => elegir(i); });

  // ── La noche ──
  const agua = $('.agua'), va = $('video', agua), ancha = matchMedia('(min-width: 64rem)'), ia = $('img', agua);
  const cual = () => ancha.matches ? 'noche-ancha' : 'noche'; ia.src = `m/${cual()}.jpg`; ancha.onchange = () => { ia.src = `m/${cual()}.jpg`; va.src = ''; va.classList.remove('ve'); };
  let verAgua = false; va.onplaying = () => va.classList.add('ve');
  const marea = () => { if (verAgua && !quieto) { if (!va.getAttribute('src')) va.src = clip(cual()); va.play().catch(() => {}); } else va.pause(); };
  new IntersectionObserver(e => { verAgua = e[0].isIntersecting; marea(); }, { rootMargin: '120px' }).observe(agua);

  // ── Pausa ──
  const bq = $('#quieto');
  function calma() { raiz.classList.toggle('quieto', quieto); bq.setAttribute('aria-pressed', String(quieto)); bq.textContent = quieto ? 'Encender el movimiento' : 'Pausar el movimiento'; for (const m of [mundos, oro]) m && m.quieto(quieto); marea(); if (act === 0) entrada(); }
  bq.onclick = () => { quieto = !quieto; calma(); }; calma();
  window.__casa = { ir, elegir };
})();
