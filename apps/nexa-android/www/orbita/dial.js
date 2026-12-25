/**
 * Órbita · el dial. Una rueda que asoma por la derecha: se gira con el dedo y la palabra grande es la elegida.
 * Para quien usa lector de pantalla o teclado es un control deslizante de verdad (input range) con el valor en palabras;
 * al tocar dos veces se elige.
 */
(function (O) {
  'use strict';
  const { h, entre, modulo } = O;

  /**
   * @param {{opciones: {txt: string, nota?: string}[], sel?: number, tipo?: string, nombre: string, alElegir: Function, alCambiar?: Function}} o
   */
  O.dial = function (o) {
    const g = O.DIAL[o.tipo || 'normal'], N = o.opciones.length;
    let pos = o.sel || 0, turno = 0, medidas = { k: 1, cy: g.cy };
    const aro = O.aro({ r: g.r, w: g.w, a: 180, h: g.hueco, pr: g.punto });
    // Con pocas opciones la rueda las repite para que siempre se vean dos por lado
    const copias = Math.max(1, Math.ceil(5 / N));
    const palabras = []; for (let c = 0; c < copias; c++) o.opciones.forEach((x, i) => palabras.push({ i: i + c * N, n: h('span', { class: 'ob-dial-p' }, x.txt) }));
    const nota = h('span', { class: 'ob-dial-nota' }), sonda = h('span', { class: 'ob-dial-nota ob-dial-sonda', 'aria-hidden': 'true' }, 'M');
    const rango = h('input', { type: 'range', min: 0, max: N - 1, step: 1, class: 'ob-dial-rango', 'aria-label': o.nombre });
    const nodo = h('div', { class: 'ob-dial', 'data-tipo': o.tipo || 'normal' }, aro.nodo, h('div', { class: 'ob-dial-pal', 'aria-hidden': 'true' }, palabras.map(p => p.n), nota, sonda), rango);
    let cabe = 1, zoom = 1;   // con la letra agrandada: cuánto se encogen las palabras para no salirse, y cuánto creció la letra

    const elegida = () => modulo(Math.round(pos), N);
    function pinta() {
      const T = N * copias, { k, cy } = medidas;
      for (const p of palabras) {
        let d = modulo(p.i - pos, T); if (d > T / 2) d -= T;
        const l = O.lugarDial(d, g);
        p.n.hidden = !l;
        if (!l) continue;
        const st = p.n.style;
        st.transform = `translate(${O.r2(l.x * k + g.cx)}px, ${O.r2(cy + l.y * k)}px) translateY(-50%)`;
        st.setProperty('--z', O.r2(l.z * cabe)); st.setProperty('--o', O.r2(l.o)); st.setProperty('--p', l.elegida ? 500 : 400);
      }
      const e = elegida(), txt = o.opciones[e].nota || '';
      if (nota.textContent !== txt) nota.textContent = txt;
      nota.style.opacity = O.r2(entre(1 - 3 * Math.abs(pos - Math.round(pos))));
      nota.style.transform = `translate(${O.r2(-222 * k + g.cx + 4)}px, ${O.r2(cy + 26 * Math.max(1, zoom * cabe))}px)`;
      if (+rango.value !== e) rango.value = e;
      const voz = `${o.opciones[e].txt}${txt ? ' ' + txt : ''}, ${e + 1} de ${N}`;
      if (rango.getAttribute('aria-valuetext') !== voz) rango.setAttribute('aria-valuetext', voz);
    }
    function mide() {
      const alto = nodo.clientHeight || O.MARCO.alto, k = parseFloat(getComputedStyle(nodo).getPropertyValue('--k')) || 1;
      medidas = { k, cy: g.cy / O.MARCO.alto * alto };
      nodo.style.setProperty('--cy', medidas.cy + 'px');
      nodo.style.setProperty('--cx', g.cx + 'px');
      // La palabra elegida cabe siempre entera entre el aro y el borde, y las vecinas no se montan
      zoom = sonda.offsetHeight / 20.16 || 1; cabe = Math.min(1, (o.tipo === 'grande' ? 1.5 : 1.25) / zoom);
      if (zoom > 1.02) {
        const libre = -(O.lugarDial(0, g).x * k + g.cx) - 10;
        for (const p of palabras) { p.n.hidden = false; p.n.style.setProperty('--z', g.z1); p.n.style.setProperty('--p', 500); if (p.n.offsetWidth) cabe = Math.min(cabe, libre / p.n.offsetWidth); }
        nota.style.setProperty('--cabe', O.r2(Math.min(1, 1.25 / zoom)));
      }
      pinta();
    }
    { const v = new ResizeObserver(mide); v.observe(nodo); v.observe(sonda); }

    async function ve(a, ms = 260) {
      const yo = ++turno, desde = pos;
      await O.mover(ms, p => { if (yo === turno) { pos = O.mezcla(desde, a, O.frena(p)); pinta(); } });
      if (yo === turno) { pos = modulo(Math.round(a), N); pinta(); if (o.alCambiar) o.alCambiar(pos); }
    }

    // Dedo: arrastrar gira; soltar lo lleva a la palabra más cercana con el impulso que traía; tocar elige
    let dedo = null, movido = false, vel = 0;
    nodo.addEventListener('pointerdown', e => {
      if (e.button) return;
      turno++; movido = false; vel = 0; dedo = { id: e.pointerId, y: e.clientY, pos, y0: e.clientY, t: e.timeStamp };
      try { nodo.setPointerCapture(e.pointerId); } catch (_) { /* puntero sintético */ }
    });
    nodo.addEventListener('pointermove', e => {
      if (!dedo || e.pointerId !== dedo.id) return;
      if (Math.abs(e.clientY - dedo.y0) > 8) movido = true;
      if (!movido) return;
      const paso = 74 * medidas.k, dt = Math.max(1, e.timeStamp - dedo.t);
      vel = .7 * vel + .3 * ((dedo.y - e.clientY) / paso / dt);
      dedo.y = e.clientY; dedo.t = e.timeStamp;
      pos = dedo.pos - (e.clientY - dedo.y0) / paso; pinta();
    });
    const suelta = e => {
      if (!dedo || e.pointerId !== dedo.id) return;
      const quieta = dedo; dedo = null;
      if (movido) ve(Math.round(pos + (e.timeStamp - quieta.t > 60 ? 0 : entre(vel * 160, -2, 2))));
    };
    nodo.addEventListener('pointerup', suelta);
    nodo.addEventListener('pointercancel', suelta);
    nodo.addEventListener('click', e => {
      if (movido) { movido = false; return; }
      // Tocar una palabra de los lados la trae al centro; tocar la grande (o el lector de pantalla) la elige
      if (e.detail !== 0 && e.clientY) {
        const y = e.clientY - nodo.getBoundingClientRect().top - medidas.cy, pasos = Math.round(y / (80 * medidas.k));
        if (pasos) return ve(Math.round(pos) + entre(pasos, -2, 2));
      }
      o.alElegir(elegida());
    });
    rango.addEventListener('input', () => ve(+rango.value));
    rango.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.alElegir(elegida()); } });
    pinta();
    return { nodo, aro, ve, get sel() { return elegida(); } };
  };
})(window.Orbita);
