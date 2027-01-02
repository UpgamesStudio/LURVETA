/**
 * Órbita · la cámara. El aro es el lente: lo que ve va dentro y el punto dice dónde está cada cosa, como en un reloj.
 * Las pantallas reciben `vista`, el elemento que muestra la imagen (video, canvas o img). Abrir la cámara, enfocar y leer es de la app.
 * Un billete nunca se adivina: o lo leyó, o pide acercarlo. Datos de cada pantalla: pruebas/orbita/FUNCIONES-05.md
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;
  const plata = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  /** «50 mil», «2 mil», «1 millón»: como se dice un billete. */
  const dicho = n => n >= 1000 && n % 1000 === 0 ? `${n / 1000} mil` : String(n);
  const horas = h => h === 1 ? 'a la 1' : `a las ${h}`;
  const una = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`;
  const minus = x => x.charAt(0).toLowerCase() + x.slice(1);
  O.camara = {
    plata, dicho,
    di: {
      lista: () => 'Cámara lista. ¿Qué quieres saber?',
      frente: d => `${d.titulo}. ${d.cosas.map(c => `${c.txt}, ${horas(c.hora)}${c.nota ? ', ' + c.nota : ''}`).join('. ')}.`,
      papel: d => d.que ? `${d.que}${d.dato ? `: ${d.dato}` : ''}${d.nota ? `. ${d.nota}` : ''}. ¿Te leo el resto?` : d.texto,
      /** La primera vez aclara que lee el número y no si el billete es bueno. */
      billete: d => `Parece un billete de ${dicho(d.valor)} pesos.${d.primera ? ' Leo el número, pero no sé si es auténtico.' : ''}`,
      duda: d => `No estoy segura. ${d.guia}`
    },
    /** Qué pedir según lo que falló al leer un billete. */
    GUIAS: { doblado: 'Está doblado y no veo el número. Ábrelo y acércalo un poco.', lejos: 'Está lejos. Acércalo un poco.', oscuro: 'Está muy oscuro. Enciendo la linterna.', reverso: 'No veo el número por este lado. Voltéalo.', movido: 'Se movió. Déjalo quieto un momento.', nada: 'No veo un billete. Ponlo frente a la cámara.' },
    una, minus
  };
  if (!O.h || !O.pantallas) return;

  const { h, s, COLOR, polar, r2 } = O, P = O.pantallas, { T, N, boton, dos, linea, cabecera, pantalla, marcasDeHora } = O.maqueta, nada = () => {};
  const angulo = hora => -90 + hora % 12 * 30;

  /** El lente: la imagen recortada en círculo y el aro por encima. `r` es el radio de la imagen. */
  function lente(cy, r, aro, vista) {
    const R = aro.est.r, ojo = h('div', { class: 'ob-lente', 'aria-hidden': 'true' }, vista); ojo.style.setProperty('--d', 2 * r + 'px');
    return N(cy - R, 2 * R, h('div', { class: 'ob-centro-aro' }, ojo, aro.nodo));
  }
  P.PREGUNTAS = [{ id: 'frente', txt: '¿Qué tengo al frente?' }, { id: 'papel', txt: 'Léeme este papel' }, { id: 'billete', txt: '¿De cuánto es este billete?' }];
  /** Cámara abierta. ac: { preguntar(id), hablar } */
  P.camMirar = function ({ vista, preguntas = P.PREGUNTAS }, ac = {}) {
    const aro = O.aro({ r: 148, w: 18, a: -45, h: 9, pr: 14, pd: 3 });
    return { nodo: pantalla('cam-mirar', { cab: cabecera('Cámara', ac), cuerpo: [lente(276, 138, aro, vista), T(494, 27, 'Apunta y pregúntame', { p: 500, centro: true, tag: 'h2' }), ...preguntas.map((q, i) => boton(520 + i * 68, 58, q.txt, () => (ac.preguntar || nada)(q.id)))], pie: [boton(744, 68, 'Preguntar', ac.hablar, { tono: 'claro', ico: 'mic' })] }), aro };
  };
  /** Lo que hay al frente. cosas: [{ txt, hora (1 a 12), nota? }]. sigue: ejemplo de otra pregunta, que se lee bajo «Te escucho». ac: { otra, cerrar } */
  P.camFrente = function ({ vista, titulo, cosas, sigue }, ac = {}) {
    const R = 113, aro = O.aro({ r: R, w: 16, a: 0, h: 0, pr: 0 });
    aro.nodo.prepend(...marcasDeHora(R, 16));
    for (const c of cosas) { const p = polar(R, R, R, angulo(c.hora)); for (const [r, k] of [[17, COLOR.fondo], [12, COLOR.ambar]]) aro.nodo.append(s('circle', { cx: r2(p[0]), cy: r2(p[1]), r, fill: k })); }
    const filas = cosas.map((c, i) => { const g = O.aro({ r: 15, w: 6, a: angulo(c.hora), h: 24, pr: 5.4 }); return N(454 + i * 68, 54, h('div', { class: 'ob-cam-c' }, g.nodo, h('div', {}, linea(21, c.txt, { p: 500 }), linea(17, `${horas(c.hora)}${c.nota ? ', ' + c.nota : ''}`.replace(/^a/, 'A'), { c: 'gris' })))); });
    return { nodo: pantalla('cam-frente', { cab: cabecera('Al frente', ac), cuerpo: [lente(238, 104, aro, vista), T(424, 28, titulo, { p: 500, lh: 36, tag: 'h2' }), ...filas], pie: [dos(744, 68, { txt: 'Mirar otra vez', al: ac.otra }, { txt: 'Cerrar', al: ac.cerrar })] }), di: sigue && `Di «${sigue}»` };
  };
  /**
   * Un papel. Con lo importante entendido: { que, dato?, nota? }. Si solo se pudo leer: { texto }.
   * recordar: texto del botón que lo vuelve recordatorio. ac: { todo, recordar, otro }
   */
  P.camPapel = function ({ vista, que, dato, nota, texto, recordar }, ac = {}) {
    const aro = O.aro({ r: 95, w: 15, a: -45, h: 11, pr: 11, pd: 3 });
    const cuerpo = que ? [T(362, 29, que, { p: 500, lh: 36, tag: 'h2' }), dato ? T(430, 58, dato, { p: 500, lh: 60 }) : null, nota ? T(468, 20, nota, { c: 'gris' }) : null, T(520, 18, 'Lo importante va primero. Si quieres, te leo el resto.', { c: 'gris', lh: 26, n: 2 })]
      : [T(362, 29, 'Dice esto', { p: 500, lh: 36, tag: 'h2' }), T(406, 21, texto, { lh: 30, n: 4 })];
    const pie = [boton(recordar ? 584 : 664, 68, que ? 'Leer todo' : 'Leer otra vez', ac.todo, { tono: 'claro', ico: 'voz' }), recordar ? boton(664, 68, recordar, ac.recordar, { tono: 'oscuro' }) : null, boton(744, 68, 'Leer otro papel', ac.otro, { tono: 'oscuro' })].filter(Boolean);
    return { nodo: pantalla('cam-papel', { cab: cabecera('Un papel', ac), cuerpo: [lente(206, 86, aro, vista), ...cuerpo], pie }), aro, di: que ? '' : 'Di «repite» o «otro papel»' };
  };
  /** El valor, solo cuando dos lecturas seguidas coinciden. ac: { otro, cerrar } */
  P.camBillete = function ({ vista, valor, moneda = 'pesos' }, ac = {}) {
    const aro = O.aro({ r: 126, w: 18, a: -45, h: .01, pr: 15 }), n = T(492, 94, plata(valor), { p: 500, lh: 94, centro: true, tag: 'h2' }); n.el.classList.add('ob-cam-valor'); if (valor >= 100000) n.el.style.setProperty('--z', 80);
    // Con la letra del teléfono en grande, el número se encoge lo justo: el valor de un billete nunca se corta
    if (window.ResizeObserver) new ResizeObserver(() => { const caja = n.el.parentElement, ancho = caja && caja.clientWidth - 2 * parseFloat(getComputedStyle(caja).paddingLeft), mide = n.el.scrollWidth; if (ancho > 0 && mide > ancho + 1) n.el.style.setProperty('--z', Math.floor(parseFloat(n.el.style.getPropertyValue('--z')) * ancho / mide)); }).observe(n.el);
    return { nodo: pantalla('cam-billete', { cab: cabecera('Billete', ac), cuerpo: [lente(246, 116, aro, vista), n, T(536, 30, moneda, { p: 500, c: 'ambar', centro: true }), T(596, 19, 'Leí el número, no si es auténtico', { c: 'gris', centro: true })], pie: [boton(664, 68, 'Otro billete', ac.otro, { tono: 'claro' }), boton(744, 68, 'Cerrar la cámara', ac.cerrar, { tono: 'oscuro' })] }), aro };
  };
  /** No está segura: el punto se sale del aro. guia: qué hacer (O.camara.GUIAS). segundo: el otro botón. ac: { otra, segundo } */
  P.camDuda = function ({ vista, guia = O.camara.GUIAS.doblado, segundo = 'Encender la linterna' }, ac = {}) {
    const aro = O.aro({ r: 126, w: 18, a: 52, h: 22, pr: 15, pd: 40 });
    return { nodo: pantalla('cam-duda', { cab: cabecera('Billete', ac), cuerpo: [lente(246, 116, aro, vista), T(462, 36, 'No estoy segura', { p: 500, lh: 40, tag: 'h2' }), T(504, 20, guia, { lh: 28, n: 2 }), T(592, 18, 'Prefiero no decirte un valor equivocado.', { c: 'gris', lh: 26 })], pie: [boton(664, 68, 'Mirar otra vez', ac.otra, { tono: 'claro' }), boton(744, 68, segundo, ac.segundo, { tono: 'oscuro' })] }), aro };
  };
})(typeof window !== 'undefined' ? window : globalThis);
