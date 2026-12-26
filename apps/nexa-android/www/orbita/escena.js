/**
 * Órbita · la escena. Pone una pantalla en lugar de otra: lo viejo se apaga, lo nuevo se enciende y, si las dos tienen
 * un aro que viaja, es el mismo aro el que se mueve de un sitio al otro.
 */
(function (O) {
  'use strict';
  const { h, s, mezcla, suave } = O;

  O.escena = function (raiz) {
    const capa = h('div', { class: 'ob-escena' });
    raiz.append(capa);
    let actual = null, turno = 0, ancho = 0, alto = 0;

    /** --k: cuánto mide este teléfono frente al marco del diseño. El teclado encoge la escena, pero no el diseño. */
    function mide() {
      const w = capa.clientWidth, a = capa.clientHeight;
      if (!w || !a) return;
      if (w !== ancho) { ancho = w; alto = 0; }
      alto = Math.max(alto, a);
      capa.style.setProperty('--k', O.r2(O.entre(alto / O.MARCO.alto, .74, 1.1)));
    }
    new ResizeObserver(mide).observe(capa); mide();

    /** Dónde está un aro ahora mismo, en puntos de la escena. */
    function lugar(aro) {
      const c = aro.nodo.getBoundingClientRect(), m = capa.getBoundingClientRect(), e = aro.est, z = c.width / (2 * e.r);
      return { cx: c.left - m.left + c.width / 2, cy: c.top - m.top + c.height / 2, r: e.r * z, w: e.w * z, a: O.modulo(e.a, 360), h: e.h, pr: (e.pr == null ? e.w * .75 : e.pr) * z, pd: e.pd * z };
    }

    async function viaja(de, a, ms) {
      const p = lugar(de), camino = s('path', { fill: 'none', stroke: O.COLOR.crema, 'stroke-linecap': 'round' }), punto = s('circle', { fill: O.COLOR.ambar });
      const vuelo = s('svg', { class: 'ob-vuelo', 'aria-hidden': 'true' }, camino, punto);
      capa.append(vuelo); de.nodo.style.visibility = a.nodo.style.visibility = 'hidden';
      await O.mover(ms, x => {
        const q = lugar(a), u = suave(x), m = k => mezcla(p[k], q[k], u);
        // El hueco va por el camino corto
        const giro = O.modulo(q.a - p.a + 180, 360) - 180, g = p.a + giro * u, r = m('r'), cx = m('cx'), cy = m('cy');
        camino.setAttribute('stroke-width', m('w')); camino.setAttribute('d', O.arco(cx, cy, r, g + m('h'), g + 360 - m('h')));
        const c = O.polar(cx, cy, r + m('pd'), g);
        punto.setAttribute('cx', c[0]); punto.setAttribute('cy', c[1]); punto.setAttribute('r', m('pr'));
      });
      vuelo.remove(); a.nodo.style.visibility = de.nodo.style.visibility = '';
    }

    /**
     * @param {{ nodo: HTMLElement, aro?: object, entra?: Function, sale?: Function }} pantalla
     * @param {{ foco?: boolean }} o  foco: llevar el lector de pantalla al título (sí, salvo que se diga que no)
     */
    async function ir(pantalla, o = {}) {
      const yo = ++turno, vieja = actual;
      actual = pantalla;
      // Un cambio que llega a mitad de otro no se queda a medias: solo sobreviven la que sale y la que entra
      for (const n of [...capa.children]) if (!vieja || n !== vieja.nodo) n.remove();
      if (vieja && vieja.sale) vieja.sale();
      if (vieja) { vieja.nodo.inert = true; vieja.nodo.style.opacity = ''; if (vieja.aro) vieja.aro.nodo.style.visibility = ''; }
      capa.append(pantalla.nodo); mide();
      const inunda = vieja && pantalla.inunda && !O.quieto(), viajan = !inunda && vieja && vieja.aro && pantalla.aro && !O.quieto(), ms = !vieja ? 0 : inunda ? 450 : viajan ? 800 : 400;
      if (inunda) {
        // La ayuda no se funde: el color sale del aro y lo cubre todo
        const c = lugar((pantalla.aro && pantalla.aro.est ? pantalla : vieja.aro ? vieja : { aro: { nodo: capa, est: { r: 1, w: 0, a: 0, h: 0, pr: 0, pd: 0 } } }).aro), lejos = Math.hypot(Math.max(c.cx, ancho - c.cx), Math.max(c.cy, alto - c.cy));
        await O.mover(ms, x => { if (yo === turno) pantalla.nodo.style.clipPath = x >= 1 ? '' : `circle(${O.r2(lejos * O.frena(x))}px at ${O.r2(c.cx)}px ${O.r2(c.cy)}px)`; });
        if (yo !== turno) return;
        vieja.nodo.remove();
      } else
      if (vieja) {
        pantalla.nodo.style.opacity = 0;
        if (viajan) viaja(vieja.aro, pantalla.aro, ms);
        await O.mover(ms, x => {
          if (yo !== turno) return;
          const u = viajan ? suave(x) : x;
          vieja.nodo.style.opacity = u < .5 ? O.r2(1 - 2 * u) : 0; pantalla.nodo.style.opacity = u < .5 ? 0 : O.r2(2 * u - 1);
        });
        if (yo !== turno) return;
        vieja.nodo.remove(); pantalla.nodo.style.opacity = '';
      }
      if (o.foco !== false) { const t = pantalla.nodo.querySelector('[data-titulo]'); if (t) t.focus({ preventScroll: true }); }
      if (pantalla.entra) pantalla.entra();
    }

    /** Lectura clara: la misma Órbita con más contraste, letra más firme y bordes que se ven (.ob-clara). */
    const clara = si => { capa.classList.toggle('ob-clara', !!si); };

    return { nodo: capa, ir, mide, clara, get actual() { return actual; } };
  };
})(window.Orbita);
