/**
 * Órbita · lo que Nexa hace sola (0.7, lámina 12). Las rutinas que arrancan al pasar algo: la lista, una nueva y una guardada.
 * No tocan el teléfono: reciben lo que manda AutomaticasNexa.vista (id, titulo, hace, activa, cab, cuando, hago, nota).
 */
(function (O) {
  'use strict';
  const { h } = O, P = O.pantallas, { T, N, letra, boton, dos, centrado, linea, cabecera, pantalla, renglon } = O.maqueta, nada = () => {};

  /** 12-1. d: { solas, voz } · ac: { abrir(x), poner(x, activa), crear } */
  P.solas = function ({ solas = [], voz = false }, ac = {}) {
    const items = [T(136, 18, 'Dime cuándo y qué. Yo lo hago sin que me lo pidas.', { c: 'gris', lh: 26, n: 2 })]; let y = 196;
    for (const x of solas) {
      const caja = h('div', { class: 'ob-sola' }), int = h('button', { type: 'button', role: 'switch', class: 'ob-sola-i', 'aria-label': x.titulo, onclick: () => { const si = int.getAttribute('aria-checked') !== 'true'; pinta(si); (ac.poner || nada)(x, si); } }, h('i', { 'aria-hidden': 'true' }));
      const pinta = si => { int.setAttribute('aria-checked', String(si)); caja.classList.toggle('ob-sola-no', !si); };
      caja.append(h('button', { type: 'button', class: 'ob-sola-b', onclick: () => (ac.abrir || nada)(x) }, linea(20, x.titulo, { p: 500, tag: 'span', lh: 24 }), linea(16, x.hace, { c: 'gris', tag: 'span', lh: 22 })), int);
      pinta(x.activa !== false); items.push(N(y, 82, caja)); y += 92;
    }
    if (solas.length) items.push(T(y + 30, 16, 'Toca una para oírla, cambiarla o borrarla.', { c: 'gris', lh: 22 }));
    else items.push(T(236, 30, 'Todavía no hago nada sola', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(322, 19, 'Prueba con «cuando conecte los audífonos, pon mi música».', { c: 'gris', lh: 27, n: 2 }));
    return { nodo: pantalla('solas', { cab: cabecera('Lo que hago sola', ac), cuerpo: items, pie: [boton(744, 68, 'Crear una hablando', ac.crear, { tono: 'claro', ico: 'mic' })] }), callada: !voz };
  };

  function piezas(x, centro, nota, pie, titulo, ac, nombre, voz) {
    const aro = O.aro({ r: 104, w: 16, a: -90, h: 8, pr: 13 }), cambiar = () => (ac.pieza || nada)(), una = t => ({ p: t, al: cambiar }), hago = x.hago || [];
    // Dos cosas van en su renglón, como en la lámina; con más, las piezas se juntan
    const que = hago.length <= 2 ? hago.map((t, i) => renglon(578 + i * 62, 25, 52, una(t))) : [renglon(574, 18, 42, ...hago.map(una))];
    return { nodo: pantalla(nombre, { cab: cabecera(titulo, ac), cuerpo: [centrado(250, 104, aro, centro), T(430, 22, x.cab || 'Cuando', { p: 500, c: 'gris' }), renglon(470, 25, 52, una(x.cuando)), T(538, 22, 'Hago', { p: 500, c: 'gris' }), ...que, T(698, 16, nota, { c: 'gris', lh: 22, n: 2 })], pie }), aro, callada: !voz };
  }
  const enAro = (z, t, ancho) => { const q = linea(z, t, { p: 500, centro: true, lh: z * 1.19 }); q.style.maxWidth = ancho + 'px'; return q; };
  /** 12-2. ac: { guardar, cambiar, pieza } */
  P.solaNueva = (x, ac = {}) => piezas(x, enAro(32, '¿La guardo?', 130), x.nota, [dos(744, 68, { txt: 'Guárdala', al: ac.guardar }, { txt: 'Cambiar algo', al: ac.cambiar })], 'Una nueva', ac, 'sola-nueva', x.voz);
  /** Una guardada: con las mismas piezas. ac: { bien, borrar, pieza } */
  P.solaUna = (x, ac = {}) => piezas(x, enAro(28, x.activa === false ? 'En pausa' : 'Prendida', 160), `Toca una pieza para cambiarla, o di «${x.borra}».`, [dos(744, 68, { txt: 'Así está bien', al: ac.bien }, { txt: 'Borrarla', al: ac.borrar })], 'Lo que hago sola', ac, 'sola-una', x.voz);
})(window.Orbita);
