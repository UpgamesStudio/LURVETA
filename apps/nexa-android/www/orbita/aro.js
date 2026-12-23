/**
 * Órbita · el aro. Un trazo abierto con un punto en el hueco (el logo) que dice en qué está Nexa:
 * hueco y marcas = escucha; 4 tramos = pasos; cerrado = listo; punto caído = no pudo.
 */
(function (O) {
  'use strict';
  const { s, COLOR, r2, polar, arco, entre, mezcla } = O;
  const trazo = (color, w) => s('path', { fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round' });
  const pon = (n, d) => { if (n._d !== d) { n._d = d; n.setAttribute('d', d); } };
  function disco(n, x, y, r) { n.setAttribute('cx', r2(x)); n.setAttribute('cy', r2(y)); n.setAttribute('r', r2(Math.max(0, r))); }

  /** Lienzo cuadrado de lado 2r que crece con el alto del teléfono (--k). Lo que sale del cuadro se ve (marcas, punto). */
  function lienzo(r, clase) {
    const n = s('svg', { viewBox: `0 0 ${2 * r} ${2 * r}`, class: 'ob-aro ' + (clase || ''), 'aria-hidden': 'true' });
    n.style.setProperty('--d', 2 * r + 'px');
    return n;
  }

  /** Aro con hueco. Estado: { r, w, a: ángulo del hueco, h: medio hueco, pr: radio del punto, pd: cuánto sale, voz, t, color } */
  O.aro = function (e) {
    const est = Object.assign({ voz: 0, t: 0, pd: 0, color: COLOR.crema }, e), c = est.r;
    const nodo = lienzo(est.r, est.clase), quietas = trazo(COLOR.apagado, 3.2), fuertes = trazo(COLOR.crema, 3.2), aro = trazo(est.color, est.w), punto = s('circle', { fill: COLOR.ambar });
    nodo.append(quietas, fuertes, aro, punto);
    function pinta(mas) {
      Object.assign(est, mas);
      const { r, w, a, h, voz, t } = est;
      aro.setAttribute('stroke', est.color);
      pon(aro, arco(c, c, r, a + h, a + 360 - h));
      const m = voz > 0 ? O.marcas(c, c, r, w, a, h, voz, t) : { fuertes: '', quietas: '' };
      pon(fuertes, m.fuertes); pon(quietas, m.quietas);
      const p = polar(c, c, r + est.pd, a);
      disco(punto, p[0], p[1], est.pr == null ? w * .75 : est.pr);
    }
    pinta();
    return { nodo, est, pinta };
  };

  /** El aro que escucha: gira despacio y sus marcas siguen la voz. Sin animaciones se queda quieto y sin marcas. */
  O.aroQueOye = function (e) {
    const a = O.aro(Object.assign({ a: -45 }, e)), a0 = a.est.a, vel = e.vel == null ? 26 : e.vel;
    let nivel = e.voz == null ? .7 : e.voz, visto = nivel;
    a.nivel = v => { nivel = entre(v); };
    if (O.quieto()) a.pinta({ voz: 0 });
    else O.alPaso(a.nodo, t => { visto += (nivel - visto) * .18; a.pinta({ a: a0 + t * vel, t, voz: Math.max(.02, visto) }); });
    return a;
  };

  /** Los tramos de una orden. avanza(p) lleva el aro a p pasos (0 a n) con movimiento; p = n lo da por hecho. */
  O.aroPasos = function ({ r, w, p = 0, n = 4 }) {
    const nodo = lienzo(r), piezas = [], punto = s('circle', { fill: COLOR.ambar });
    for (let i = 0; i < n; i++) { const fondo = trazo(COLOR.carril, w), lleno = trazo(COLOR.crema, w); nodo.append(fondo, lleno); piezas.push({ fondo, lleno }); }
    const centro = s('circle', { fill: COLOR.ambar, cx: r, cy: r, r: 0 });
    const ok = s('path', { d: O.ICONOS.ok, fill: 'none', stroke: COLOR.fondo, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0, transform: `translate(${r - 22} ${r - 22}) scale(${44 / 24})` });
    nodo.append(punto, centro, ok);
    let actual = p;
    function pinta(q, cierre) {
      actual = q;
      const g = O.arcosProgreso(q, n);
      g.lista.forEach((x, i) => { pon(piezas[i].fondo, arco(r, r, r, x.a, x.b)); pon(piezas[i].lleno, arco(r, r, r, x.a, x.lleno)); });
      const c = polar(r, r, r, g.punto);
      disco(punto, c[0], c[1], q >= n ? 0 : w * .8);
      centro.setAttribute('r', r2(q >= n ? 34 * O.frena(cierre * 1.2) : 0));
      ok.setAttribute('opacity', q >= n ? r2(entre(cierre * 1.6)) : 0);
    }
    pinta(p, 1);
    let turno = 0;
    /** `alLlegar` se llama cuando el punto llega, antes de la marca de hecho. */
    async function avanza(q, alLlegar, ms = 600) {
      const yo = ++turno, desde = actual;
      await O.mover(ms, x => { if (yo === turno) pinta(Math.min(mezcla(desde, q, O.suave(x)), q >= n ? n - .001 : q), 0); });
      if (yo === turno && alLlegar) alLlegar();
      if (yo === turno && q >= n) await O.mover(400, x => { if (yo === turno) pinta(n, x); });
    }
    return { nodo, avanza, pinta, get p() { return actual; } };
  };

  /** Aro lleno hasta p (0 a 1) con el punto en la punta: la cuenta de tres y el porcentaje de una decisión. */
  O.aroCuenta = function ({ r, w, p = 0, pr = w * .85, punto = true }) {
    const nodo = lienzo(r), carril = trazo(COLOR.carril, w), lleno = trazo(COLOR.crema, w), c = s('circle', { fill: COLOR.ambar });
    nodo.append(carril, lleno); if (punto) nodo.append(c);
    pon(carril, arco(r, r, r, -90, 270));
    const pinta = q => { q = entre(q); pon(lleno, arco(r, r, r, -90, -90 + 359.8 * q)); const x = polar(r, r, r, -90 + 360 * q); disco(c, x[0], x[1], pr); };
    pinta(p);
    return { nodo, pinta };
  };

  /** El punto se cae del aro: no se entendió. cae() hace la caída con un rebote corto. */
  O.aroCaido = function ({ r, w, hasta }) {
    const nodo = lienzo(r), aro = trazo(COLOR.crema, w), punto = s('circle', { fill: COLOR.ambar });
    nodo.append(aro, punto);
    const pinta = p => { const h = mezcla(10, 24, p); pon(aro, arco(r, r, r, 90 + h, 450 - h)); disco(punto, r, mezcla(2 * r, r + hasta, p), w * .82); };
    pinta(1);
    return { nodo, pinta, cae: () => O.mover(600, u => pinta(u < .7 ? Math.pow(u / .7, 2) : 1 - .12 * Math.sin(Math.PI * (u - .7) / .3))) };
  };

  /** El aro de una orden que se paró en el paso `en` (desde 1): lo hecho queda en crema y el punto, fuera. */
  O.aroRoto = function ({ r, w, en = 2, n = 4 }) {
    const nodo = lienzo(r), giro = 360 / n;
    for (let i = 0; i < n; i++) { const a = -90 + i * giro + 9, x = trazo(i < en - 1 ? COLOR.crema : COLOR.carril, w); pon(x, arco(r, r, r, a, a + giro - 18)); nodo.append(x); }
    const a = -90 + (en - 1) * giro + 9, x = trazo(COLOR.crema, w), e = polar(r, r, r + 30, a + 39), punto = s('circle', { fill: COLOR.ambar });
    pon(x, arco(r, r, r, a, a + 25)); disco(punto, e[0], e[1] + 12, w * .82); nodo.append(x, punto);
    return { nodo };
  };

  /** Sin señal: el aro se vuelve puntos sueltos y el punto se queda en el centro, esperando. */
  O.aroSinSenal = function ({ r, w }) {
    const nodo = lienzo(r);
    nodo.append(s('circle', { cx: r, cy: r, r, fill: 'none', stroke: COLOR.apagado, 'stroke-width': w, 'stroke-dasharray': '2 28.2', 'stroke-linecap': 'round' }), s('circle', { cx: r, cy: r, r: 13, fill: COLOR.ambar }));
    return { nodo };
  };

  /** El símbolo de apagar, hecho con el aro: la raya es el punto estirado. */
  O.aroApagar = function ({ r, w }) {
    const nodo = lienzo(r), aro = trazo(COLOR.crema, w), raya = trazo(COLOR.ambar, w);
    pon(aro, arco(r, r, r, -73, 253)); pon(raya, `M${r} ${r - 100}L${r} ${r - 34}`); nodo.append(aro, raya);
    return { nodo };
  };

  /** Llamada entrante: el hueco tiembla y el aro echa ondas ámbar. */
  O.aroLlama = function ({ r, w }) {
    const a = O.aro({ r, w, a: -45, h: 11, pr: 15, pd: 4 }), ondas = [0, 1, 2].map(() => s('circle', { cx: r, cy: r, fill: 'none', stroke: COLOR.ambar, 'stroke-width': 2 }));
    const tapa = s('circle', { cx: r, cy: r, r, fill: COLOR.fondo });
    a.nodo.prepend(...ondas, tapa);
    const cuadro = t => {
      ondas.forEach((o, i) => { const u = (t * .5 + i / 3) % 1; o.setAttribute('r', r2(r + u * 90)); o.setAttribute('opacity', r2((1 - u) * .5)); });
      a.pinta({ a: -45 + Math.sin(t * 5) * 5 });
    };
    cuadro(0);
    if (!O.quieto()) O.alPaso(a.nodo, cuadro);
    return a;
  };
})(window.Orbita);
