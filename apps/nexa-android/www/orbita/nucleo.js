/**
 * Órbita · núcleo: medidas, colores, geometría del aro y las piezas, iconos, creación de nodos y reloj.
 * La geometría no toca el DOM: se prueba con Node (pruebas/orbita/logica.cjs).
 * La página de la app no admite estilos ni scripts en línea (CSP): los tamaños que dependen de datos se ponen con
 * `elemento.style` (CSSOM), nunca con el atributo style.
 */
(function (raiz) {
  'use strict';
  const COLOR = { fondo: '#09090B', crema: '#F4F1EC', gris: '#B0AAA1', ambar: '#F2A65A', carril: '#232227', tarjeta: '#151418', boton: '#26252A', apagado: '#6B6660' };
  /** El diseño se dibujó en un marco de 390 × 844. Todas las «y» de las pantallas son de ese marco. */
  const MARCO = { ancho: 390, alto: 844 };

  const r2 = x => Math.round(x * 100) / 100;
  const entre = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mezcla = (a, b, p) => a + (b - a) * p;
  const tramo = (t, a, b) => entre((t - a) / (b - a));
  const suave = x => { x = entre(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const frena = x => 1 - Math.pow(1 - entre(x), 3);
  const modulo = (i, n) => ((i % n) + n) % n;

  /** Punto a `g` grados (0 = derecha, sentido de las agujas del reloj). */
  const polar = (cx, cy, r, g) => [cx + r * Math.cos(g * Math.PI / 180), cy + r * Math.sin(g * Math.PI / 180)];

  /** Trazo de `a` a `b` grados. Un círculo completo se parte en dos porque un arco de 360° no se dibuja. */
  function arco(cx, cy, r, a, b) {
    if (b - a < .05) return '';
    if (b - a >= 359.9) return arco(cx, cy, r, a, a + 180) + arco(cx, cy, r, a + 180, a + 359.99);
    const p = polar(cx, cy, r, a), q = polar(cx, cy, r, b);
    return `M${r2(p[0])} ${r2(p[1])}A${r2(r)} ${r2(r)} 0 ${b - a > 180 ? 1 : 0} 1 ${r2(q[0])} ${r2(q[1])}`;
  }

  /** Marcas de la voz alrededor del aro: dos trazos, las que suenan y las que esperan. */
  function marcas(cx, cy, r, w, a, h, voz, t) {
    const n = r < 60 ? 30 : 72; let fuertes = '', quietas = '';
    for (let i = 0; i < n; i++) {
      const g = i * 360 / n, q = modulo(g - a, 360);
      if (q < h + 5 || q > 355 - h) continue;
      const u = (q - h) / (360 - 2 * h), e = Math.pow(Math.sin(Math.PI * u), .6);
      const v = voz * e * Math.pow(Math.abs(Math.sin(u * 17 + t * 6) * .6 + Math.sin(u * 41 - t * 9) * .4), 1.3);
      const p1 = polar(cx, cy, r + w / 2 + 9, g), p2 = polar(cx, cy, r + w / 2 + 12 + v * r * .27, g);
      const d = `M${r2(p1[0])} ${r2(p1[1])}L${r2(p2[0])} ${r2(p2[1])}`;
      if (v > .05) fuertes += d; else quietas += d;
    }
    return { fuertes, quietas };
  }

  /** Borde de una pieza de ancho w y alto h: cápsula con el hueco del logo arriba a la derecha y el punto dentro. */
  function capsula(w, h, sw, radio) {
    const m = sw / 2, r = Math.min(radio || h / 2, h / 2) - m, x0 = m, y0 = m, x1 = w - m, y1 = h - m;
    const cx = x1 - r, cy = y0 + r, a = polar(cx, cy, r, -24), b = polar(cx, cy, r, -66), d = polar(cx, cy, r + 1, -45), A = `A${r2(r)} ${r2(r)} 0 0 1 `;
    return {
      borde: `M${r2(a[0])} ${r2(a[1])}${A}${r2(x1)} ${r2(cy)}L${r2(x1)} ${r2(y1 - r)}${A}${r2(cx)} ${r2(y1)}L${r2(x0 + r)} ${r2(y1)}${A}${r2(x0)} ${r2(y1 - r)}L${r2(x0)} ${r2(y0 + r)}${A}${r2(x0 + r)} ${r2(y0)}L${r2(cx)} ${r2(y0)}${A}${r2(b[0])} ${r2(b[1])}`,
      punto: [r2(d[0]), r2(d[1]), r2(sw * 1.75)]
    };
  }

  /** Lugar de cada palabra del dial. `d` = distancia a la elegida (0 = elegida, 1 = la de abajo). */
  const DIAL = {
    normal: { cx: 14, cy: 434, r: 272, w: 24, hueco: 6.9, punto: 19, letras: 226, x: 4, paso: 15.5, abajo: 7, arriba: 5, z1: 48, z0: 23, ve: 2.6, o1: .7, o2: .55 },
    nombres: { cx: 14, cy: 434, r: 272, w: 24, hueco: 6.9, punto: 19, letras: 226, x: 2, paso: 15.5, abajo: 5, arriba: 5, z1: 33, z0: 21, ve: 2.4, o1: .7, o2: .55 },
    grande: { cx: 40, cy: 398, r: 276, w: 28, hueco: 8, punto: 23, letras: 234, x: -10, xs: 10, paso: 23.5, abajo: .7, arriba: -.9, z1: 50, z0: 36, ve: 1.4, o1: .7, o2: .7 }
  };
  /** → {x, y} desde el borde derecho y el centro del dial, tamaño de letra y opacidad; null si queda fuera. */
  function lugarDial(d, g) {
    if (Math.abs(d) > g.ve) return null;
    const th = d * g.paso + entre(d) * g.abajo - entre(-d) * g.arriba, p = polar(0, 0, g.letras, 180 - th), f = entre(1 - Math.abs(d));
    return { x: p[0] + g.x + f * (g.xs || 0), y: p[1], z: mezcla(g.z0, g.z1, f), o: mezcla(Math.abs(d) > 1.5 ? g.o2 : g.o1, 1, f), elegida: f > .5 };
  }

  /** Lo que lleva cada uno de los 4 arcos de una orden con avance p (0 a 4). */
  const PASO = { hueco: 7, largo: 76 };
  function arcosProgreso(p, n = 4) {
    const giro = 360 / n, largo = giro - 14, lista = [];
    for (let i = 0; i < n; i++) { const a = -90 + i * giro + PASO.hueco; lista.push({ a, b: a + largo, lleno: a + largo * entre(p - i) }); }
    const i = Math.min(n - 1, Math.floor(p));
    return { lista, punto: lista[i].a + largo * Math.min(1, p - i) };
  }

  const ICONOS = {
    mic: 'M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3',
    tel: 'M6 3.5h3l1.6 4.4-2 1.5a11 11 0 006 6l1.5-2 4.4 1.6v3a2 2 0 01-2.2 2A16.5 16.5 0 014 5.7a2 2 0 012-2.2z',
    msj: 'M4 5.5h16v11h-9l-4.5 3.5v-3.5H4z',
    lupa: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L20.5 20.5',
    abrir: 'M5 5h6M5 5v14h14v-6M13 4.5h6.5V11M19 5l-8 8',
    ojo: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.3a2.7 2.7 0 100 5.4 2.7 2.7 0 000-5.4z',
    ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4zM8 14.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z',
    subir: 'M12 16V4M7 8.5L12 3.5l5 5M4.5 15v5h15v-5',
    campana: 'M6.5 16V11a5.5 5.5 0 0111 0v5l1.5 2H5zM10 20.5h4',
    menu: 'M4 8h16M4 16h16', x: 'M6 6l12 12M18 6L6 18', ok: 'M5 12.5l4.5 4.5L19.5 7', flecha: 'M5 12h14M13 6l6 6-6 6',
    traducir: 'M4 6h9M8.5 4v2M11 6c-.8 3.5-3.5 6.5-7 8M6 9c1 2.3 3 4 5.5 5M12.5 20l4-9.5 4 9.5M14 17h5',
    voz: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a7.8 7.8 0 010 11',
    atras: 'M14.5 5l-7 7 7 7', sube: 'M12 19V5.5M6 11l6-6 6 6', baja: 'M12 5v13.5M6 13l6 6 6-6', play: 'M8 5.2v13.6l11-6.8z'
  };

  const O = raiz.Orbita = { COLOR, MARCO, DIAL, ICONOS, r2, entre, mezcla, tramo, suave, frena, modulo, polar, arco, marcas, capsula, lugarDial, arcosProgreso };

  // ── DOM ───────────────────────────────────────────────────────────────────────────────────────
  const NS = 'http://www.w3.org/2000/svg';
  /** h('button', { class, type, onclick, 'aria-label' }, hijos…): el texto siempre entra como texto. */
  O.h = function (tag, attrs, ...hijos) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...hijos.flat(Infinity).filter(x => x != null && x !== false));
    return n;
  };
  O.s = function (tag, attrs, ...hijos) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    n.append(...hijos);
    return n;
  };
  /**
   * Con la letra agrandada, lo que va escrito dentro de un aro se encoge lo justo para no cruzar el trazo ni cortarse
   * (--cabe, de 1 a .4). Con la letra normal todo cabe como en el diseño y no cambia nada. `radio`: parte del aro que está libre.
   */
  O.cabe = function (caja, dentro, radio = .9) {
    if (typeof ResizeObserver !== 'function') return;
    const cabe = () => {
      const c = caja.getBoundingClientRect(), R = c.width / 2 * radio, g = document.createRange(), w = document.createTreeWalker(dentro, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        if (!n.data.trim()) continue;
        g.selectNodeContents(n);
        for (const q of g.getClientRects()) if (Math.hypot(Math.max(Math.abs(q.left - c.left - c.width / 2), Math.abs(q.right - c.left - c.width / 2)), Math.abs((q.top + q.bottom) / 2 - c.top - c.height / 2) + q.height * .35) > R) return false;
      }
      for (const x of dentro.querySelectorAll('.ob-pieza')) { const q = x.getBoundingClientRect(); if (Math.hypot(q.width / 2 - q.height * .25, Math.abs((q.top + q.bottom) / 2 - c.top - c.height / 2) + q.height * .25) > R) return false; }
      return ![...dentro.querySelectorAll('.ob-rec-que')].some(x => x.scrollHeight > x.clientHeight + 2);
    };
    const v = new ResizeObserver(() => {
      if (!caja.offsetWidth) return;
      let z = 1; dentro.style.setProperty('--cabe', 1);
      while (z > .42 && !cabe()) dentro.style.setProperty('--cabe', O.r2(z -= .04));
    });
    v.observe(caja); v.observe(dentro); for (const x of dentro.children) v.observe(x);
  };
  O.icono = (nombre, z = 24, trazo = 1.8) => O.s('svg', { viewBox: '0 0 24 24', width: z, height: z, class: 'ob-ico', 'aria-hidden': 'true' },
    O.s('path', { d: ICONOS[nombre], fill: 'none', stroke: 'currentColor', 'stroke-width': trazo, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  O.logo = (z = 26) => O.s('svg', { viewBox: '10 14.5 77.5 77.5', width: z, height: z, class: 'ob-logo', 'aria-hidden': 'true' },
    O.s('path', { d: 'M74.37 49.97A29 29 0 1 1 52.03 27.63', fill: 'none', stroke: COLOR.crema, 'stroke-width': 14, 'stroke-linecap': 'round' }),
    O.s('circle', { cx: 77, cy: 25, r: 10.5, fill: COLOR.ambar }));

  // ── Reloj ─────────────────────────────────────────────────────────────────────────────────────
  /** Un solo bucle para todo lo que se mueve. Cada función vive mientras su nodo siga en la página. */
  const reloj = O.reloj = { fijo: null, vivos: new Set(), id: 0, inicio: 0 };
  function vuelta(ahora) {
    if (!reloj.inicio) reloj.inicio = ahora;
    const t = reloj.fijo != null ? reloj.fijo : (ahora - reloj.inicio) / 1000;
    for (const v of [...reloj.vivos]) {
      if (v.nodo.isConnected) { v.visto = true; if (v.fn(t, ahora) === false) reloj.vivos.delete(v); }
      else if (v.visto) reloj.vivos.delete(v);
    }
    reloj.id = reloj.vivos.size ? requestAnimationFrame(vuelta) : 0;
  }
  /** Llama a fn(t en segundos) en cada cuadro hasta que devuelva false, se llame a lo devuelto o el nodo salga de la página. */
  O.alPaso = function (nodo, fn) {
    const v = { nodo, fn, visto: false };
    reloj.vivos.add(v);
    if (!reloj.id) reloj.id = requestAnimationFrame(vuelta);
    return () => reloj.vivos.delete(v);
  };
  /** Mueve algo de 0 a 1 en `ms`. Sin animaciones (o con el reloj fijo) salta al final. → promesa */
  O.mover = function (ms, fn) {
    if (O.quieto() || reloj.fijo != null || ms <= 0) { fn(1); return Promise.resolve(); }
    return new Promise(ok => {
      let t0 = 0;
      const cuadro = ahora => { if (!t0) t0 = ahora; const p = entre((ahora - t0) / ms); fn(p); if (p < 1) requestAnimationFrame(cuadro); else ok(); };
      requestAnimationFrame(cuadro);
    });
  };
  /** ¿La persona pidió menos movimiento? `O.forzarQuieto` sirve para el ajuste propio y para las pruebas. */
  O.forzarQuieto = null;
  O.quieto = () => O.forzarQuieto != null ? O.forzarQuieto : matchMedia('(prefers-reduced-motion: reduce)').matches;

})(typeof window !== 'undefined' ? window : globalThis);
