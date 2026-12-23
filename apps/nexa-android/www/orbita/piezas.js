/**
 * Órbita · piezas. Lo que Nexa entendió se separa en cápsulas con la forma del logo: a quién, por dónde y qué dice.
 * Estados: '' (se puede tocar), 'lee' (Nexa la está leyendo en voz alta), 'falta' (aún no se sabe).
 */
(function (O) {
  'use strict';
  const { h, s, COLOR } = O;
  const vigia = typeof ResizeObserver === 'function' ? new ResizeObserver(l => l.forEach(e => e.target._dibuja && e.target._dibuja())) : null;

  /** @param {string} txt @param {{estado?: string, alTocar?: Function, nombre?: string, trazo?: number}} o */
  O.pieza = function (txt, o = {}) {
    const trazo = o.trazo || 2.6;
    const borde = s('path', { fill: 'none', 'stroke-width': trazo, 'stroke-linecap': 'round' }), punto = s('circle', {});
    const letra = h('span', { class: 'ob-pieza-t' }, txt);
    const nodo = h(o.alTocar ? 'button' : 'span', { class: 'ob-pieza', type: o.alTocar && 'button', 'aria-label': o.alTocar && (o.nombre || `${txt}. Toca para cambiar`), onclick: o.alTocar }, s('svg', { class: 'ob-pieza-b', 'aria-hidden': 'true' }, borde, punto), letra);
    let estado;
    nodo._dibuja = () => {
      const w = nodo.offsetWidth, a = nodo.offsetHeight;
      if (!w || !a) return;
      const c = O.capsula(w, a, trazo, parseFloat(getComputedStyle(nodo).borderTopLeftRadius) || 0);
      borde.setAttribute('d', c.borde); punto.setAttribute('cx', c.punto[0]); punto.setAttribute('cy', c.punto[1]); punto.setAttribute('r', c.punto[2]);
    };
    nodo.pon = (e, t) => {
      if (t != null && letra.textContent !== t) { letra.textContent = t; if (o.alTocar) nodo.setAttribute('aria-label', `${t}. Toca para cambiar`); }
      if (e === estado) return;
      estado = e; nodo.dataset.estado = e;
      borde.setAttribute('stroke', e === 'falta' ? COLOR.apagado : COLOR.crema); punto.setAttribute('fill', e === 'falta' ? COLOR.apagado : COLOR.ambar);
    };
    nodo.pon(o.estado || '');
    if (vigia) vigia.observe(nodo);
    return nodo;
  };

  /**
   * Una frase en renglones: [['Escríbele a'], [{ p: 'Camila Rojas' }], ['por', { p: 'WhatsApp' }]].
   * Las palabras sueltas son texto; { p } es una pieza. → { nodo, piezas }
   */
  O.frase = function (renglones, clase, alTocar) {
    const piezas = [];
    const nodo = h('div', { class: 'ob-frase ' + (clase || '') }, renglones.map(r => h('p', { class: 'ob-renglon' }, r.map((x, i) => {
      if (typeof x === 'string') return [h('span', { class: 'ob-suelta' }, x), i < r.length - 1 ? ' ' : ''];
      const n = piezas.length, z = O.pieza(x.p, { estado: x.estado, trazo: x.trazo, alTocar: alTocar && (() => alTocar(n)) });
      piezas.push(z); return z;
    }))));
    return { nodo, piezas };
  };
})(window.Orbita);
