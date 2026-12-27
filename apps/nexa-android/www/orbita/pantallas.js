/**
 * Órbita · las pantallas. Cada función recibe sus datos y sus acciones y devuelve { nodo, aro?, entra?, sale?, … } para la escena.
 * No llaman al servidor ni al teléfono: quien las usa les pasa los datos.
 *
 * Los números son los del diseño aprobado (marco de 390 × 844): la «y» de un texto es su línea base. `columna` los convierte
 * en separaciones, así que con letra más grande o texto más largo lo de abajo baja en vez de montarse.
 */
(function (O) {
  'use strict';
  const { h, icono } = O;
  const P = O.pantallas = {};
  const nada = () => {};

  // ── Piezas de maquetación ─────────────────────────────────────────────────────────────────────
  /** Texto con línea base en y. o: c color ('gris'|'ambar'|'crema'|'fondo'), p peso, lh alto de renglón, n renglones en el diseño, tag, centro, ancho */
  function T(y, z, txt, o = {}) {
    const lh = o.lh || 1.26 * z, n = o.n || 1;
    const el = h(o.tag || 'p', { class: `ob-t ob-c-${o.c || 'crema'}${o.centro ? ' ob-centro' : ''}`, tabindex: o.titulo && -1, 'data-titulo': o.titulo }, txt);
    letra(el, z, lh); el.style.setProperty('--p', o.p || 400);
    if (o.gap != null) el.style.marginTop = o.gap + 'px';
    if (o.ancho) el.style.maxWidth = o.ancho + 'px';
    return { y: y - lh / 2 - .37 * z, alto: n * lh, el };
  }
  function letra(el, z, lh) { el.style.setProperty('--z', z); el.style.setProperty('--lh', O.r2((lh || 1.26 * z) / z)); return el; }
  const N = (y, alto, el) => ({ y, alto, el });
  /** Apila lo que recibe respetando las separaciones del diseño. `desde`: dónde empieza la columna en el marco. */
  function columna(clase, desde, items, tag = 'div') {
    const c = h(tag, { class: 'ob-col ' + (clase || '') }); let fin = desde;
    for (const i of items) { if (!i) continue; i.el.style.setProperty('--sep', O.r2(i.y - fin) + 'px'); fin = i.y + i.alto; c.append(i.el); }
    return c;
  }
  /** o: tono 'claro'|'oscuro'|'tarjeta'|'mudo', ico, z tamaño de letra */
  function boton(y, alto, txt, alTocar, o = {}) {
    const el = h('button', { type: 'button', class: `ob-boton ob-${o.tono || 'tarjeta'}`, 'data-ico': o.ico, onclick: alTocar || nada }, o.ico && icono(o.ico, 24, 2), h('span', {}, txt));
    el.style.minHeight = alto + 'px'; letra(el, o.z || 19); if (o.p) el.style.fontWeight = `calc(${o.p} + var(--peso, 0))`;
    return N(y, alto, el);
  }
  function dos(y, alto, a, b) {
    const x = boton(0, alto, a.txt, a.al, { tono: 'claro' }).el, z = boton(0, alto, b.txt, b.al, { tono: 'oscuro' }).el;
    return N(y, alto, h('div', { class: 'ob-dos' }, x, z));
  }
  const bIcono = (ico, nombre, al, o = {}) => h('button', { type: 'button', class: 'ob-bico ' + (o.clase || ''), 'aria-label': nombre, onclick: al || nada }, icono(ico, o.z || 26, o.trazo || 1.6));
  /** Aro centrado en y, con texto dentro si lo lleva. */
  function centrado(cy, r, aro, ...dentro) {
    const d = dentro.length ? h('div', { class: 'ob-dentro' }, dentro) : null, caja = h('div', { class: 'ob-centro-aro' }, aro.nodo, d);
    if (d) O.cabe(caja, d, aro.libre);
    return N(cy - r, 2 * r, caja);
  }
  /** Aro pequeño a la izquierda con uno o dos renglones al lado. */
  function junto(y, r, x, aro, textos, o = {}) { const el = h('div', { class: 'ob-junto' }, aro.nodo, h('div', {}, textos)); el.style.setProperty('--x', x - 24 + 'px'); el.style.minHeight = 2 * r + 'px'; if (o.x) aro.nodo.style.marginLeft = o.x + 'px'; return N(y, 2 * r, el); }
  const linea = (z, txt, o = {}) => T(0, z, txt, o).el;

  /** Cabecera: logo, título y, según la pantalla, avisos y menú. */
  function cabecera(titulo, ac = {}, o = {}) {
    return h('header', { class: 'ob-cab' }, O.logo(26), h('h1', { tabindex: -1, 'data-titulo': '' }, titulo),
      o.avisos === false ? null : bIcono('campana', ac.pendientes ? 'Avisos: hay algo pendiente' : 'Avisos', ac.avisos, { clase: ac.pendientes ? 'ob-punto' : '' }),
      o.menu === false ? null : bIcono('menu', 'Ajustes', ac.ajustes));
  }
  /** El campo de abajo: tocarlo abre la escritura; el micrófono, la escucha. */
  function campo(txt, ac) {
    return h('div', { class: 'ob-campo' }, h('button', { type: 'button', class: 'ob-campo-t', onclick: ac.escribir || nada }, txt), h('button', { type: 'button', class: 'ob-mic', 'aria-label': 'Hablar', onclick: ac.hablar || nada }, icono('mic', 24, 2)));
  }
  const EN_CAMPO = (txt, ac) => N(756, 60, campo(txt, ac));
  /** Arma la pantalla: fondo (aro o dial), cabecera, cuerpo y pie. El cuerpo empieza en 74 y el pie acaba en 844. */
  function pantalla(nombre, { fondo, cab, cuerpo, pie, desde }) {
    const n = h('section', { class: 'ob-pantalla', 'data-pantalla': nombre }, fondo, cab, columna('ob-cuerpo', desde == null ? (cab ? 74 : 0) : desde, cuerpo || [], 'main'));
    if (pie && pie.length) { const f = columna('ob-pie', pie[0].y, pie, 'footer'), u = pie[pie.length - 1]; f.style.setProperty('--fin', 844 - u.y - u.alto + 'px'); n.append(f); }
    return n;
  }

  /** Cabecera de las pantallas 0.6 de ajustes (1-5, 2-5, 3-4): logo, título y el menú, que aquí vuelve. */
  function cabMenu(titulo, al) {
    return h('header', { class: 'ob-cab' }, O.logo(26), h('h1', { tabindex: -1, 'data-titulo': '' }, titulo), bIcono('menu', 'Volver', al));
  }

  O.maqueta = { T, N, letra, columna, boton, dos, centrado, junto, linea, cabecera, cabMenu, pantalla };   // para recordatorios, ayuda, cámara y mensajes

  // ── Inicio ────────────────────────────────────────────────────────────────────────────────────
  P.ACCIONES = [
    { id: 'llamar', txt: 'Llamar', nota: 'a cualquier contacto', ico: 'tel' },
    { id: 'escribir', txt: 'Escribir', nota: 'por WhatsApp o SMS', ico: 'msj' },
    { id: 'buscar', txt: 'Buscar', nota: 'en Google o YouTube', ico: 'lupa' },
    { id: 'abrir', txt: 'Abrir', nota: 'una app del teléfono', ico: 'abrir' },
    { id: 'leer', txt: 'Leer', nota: 'lo que hay en pantalla', ico: 'ojo', largo: 'Leer la pantalla' },
    { id: 'traducir', txt: 'Traducir', nota: 'lo que hay en pantalla', ico: 'traducir' },
    { id: 'publicar', txt: 'Publicar', nota: 'un archivo en Lurveta', ico: 'subir' }
  ];
  P.inicio = function ({ sel = 1, acciones = P.ACCIONES }, ac = {}) {
    const dial = O.dial({ nombre: 'Qué quieres hacer', opciones: acciones, sel, alElegir: i => (ac.elegir || nada)(acciones[i]) });
    return { nodo: pantalla('inicio', { fondo: dial.nodo, cab: cabecera('Nexa', ac), cuerpo: [T(132, 17, 'Gira el dial o di «Nexa»', { c: 'gris' })], pie: [EN_CAMPO('Escribe una orden', ac)] }), aro: dial.aro, dial };
  };
  /** Inicio en lista: sin dial, con botones grandes y uno enorme para hablar. */
  P.lista = function ({ acciones = P.ACCIONES }, ac = {}) {
    const filas = acciones.map((a, i) => { const b = h('button', { type: 'button', class: 'ob-fila-g', onclick: () => (ac.elegir || nada)(a) }, icono(a.ico, 26, 1.9), h('span', {}, a.largo || a.txt)); letra(b, 23); return N(106 + i * 76, 66, b); });
    const hablar = h('button', { type: 'button', class: 'ob-hablar', onclick: ac.hablar || nada }, icono('mic', 44, 1.9), h('span', {}, 'Hablar')); letra(hablar, 30);
    return { nodo: pantalla('lista', { cab: cabecera('Nexa', ac), cuerpo: filas, pie: [N(652, 160, hablar)] }) };
  };
  /** Inicio con letra grande: una palabra y un botón. */
  P.inicioGrande = function ({ sel = 1, acciones = P.ACCIONES }, ac = {}) {
    const dial = O.dial({ tipo: 'grande', nombre: 'Qué quieres hacer', opciones: acciones.map(a => ({ txt: a.txt })), sel, alElegir: i => (ac.elegir || nada)(acciones[i]) });
    const t = h('h1', { tabindex: -1, 'data-titulo': '' }, 'Nexa'); letra(t, 30);
    const hablar = h('button', { type: 'button', class: 'ob-hablar ob-hablar-l', onclick: ac.hablar || nada }, icono('mic', 44, 2), h('span', {}, 'Hablar')); letra(hablar, 40);
    return { nodo: pantalla('inicio-grande', { fondo: dial.nodo, cab: h('header', { class: 'ob-cab ob-cab-g' }, t, bIcono('menu', 'Ajustes', ac.ajustes, { z: 38, trazo: 1.8 })), cuerpo: [], pie: [N(700, 112, hablar)] }), aro: dial.aro, dial };
  };

  // ── Conversación ──────────────────────────────────────────────────────────────────────────────
  P.PUEDO = [['tel', 'Llamar y contestar', '«Llama a Camila»'], ['msj', 'Escribir mensajes', '«Dile a Tomás que ya voy»'], ['abrir', 'Abrir y buscar', '«Abre Lurveta», «busca en Google»'], ['ojo', 'Leer y traducir la pantalla', '«¿Qué dice aquí?»'], ['ajustes', 'Ajustar el teléfono', '«Sube el brillo»'], ['subir', 'Publicar en Lurveta', '«Publica este archivo»']];
  /** turnos: [{ de: 'tu'|'nexa', txt, filas?: [icono, título, ejemplo][] }]. La línea de la izquierda es un trozo de una órbita enorme. */
  P.conversacion = function ({ turnos }, ac = {}) {
    const r = 2400, cx = -2368, curva = O.s('path', { fill: 'none', stroke: O.COLOR.carril, 'stroke-width': 2 });
    const fondo = O.s('svg', { class: 'ob-linea', 'aria-hidden': 'true' }, curva), nudos = [];
    let y = 0;
    const items = turnos.flatMap((t, i) => {
      const z = t.de === 'tu' ? 21 : 25, base = i ? y + 63 : 149, el = T(base, z, t.txt, { p: 500, lh: z * 1.3, tag: 'p' }); y = base;
      const quien = h('span', { class: 'ob-solo-voz' }, t.de === 'tu' ? 'Tú: ' : 'Nexa: '); el.el.prepend(quien);
      nudos.push({ el: el.el, tu: t.de === 'tu', z });
      const filas = (t.filas || []).map((f, j) => {
        const a = base + 50 + j * 72, n = h('button', { type: 'button', class: 'ob-fila', onclick: () => (ac.ejemplo || nada)(f) }, icono(f[0], 26, 1.7), h('span', {}, linea(18, f[1], { p: 500, tag: 'span' }), linea(16, f[2], { c: 'gris', tag: 'span' })));
        y = a + 23; return N(a - 29, 71, n);
      });
      return [el, ...filas];
    });
    const n = pantalla('conversacion', { fondo, cab: cabecera('Nexa', ac), cuerpo: items, pie: [EN_CAMPO('Escribe una orden', ac)] });
    for (const x of nudos) { x.n = x.tu ? O.s('circle', { r: 8, fill: O.COLOR.ambar }) : O.aro({ r: 9, w: 5, a: -45, h: 38, pr: 3.6, pd: 3 }); if (!x.tu) x.n.nodo.setAttribute('width', 18), x.n.nodo.setAttribute('height', 18); fondo.append(x.tu ? x.n : x.n.nodo); }
    const dibuja = () => {
      const H = n.clientHeight; if (!H) return;
      const cy = 430 / O.MARCO.alto * H, en = q => cx + Math.sqrt(Math.max(0, r * r - (q - cy) ** 2)), m = n.getBoundingClientRect(), z = 48 / O.MARCO.alto * H;
      curva.setAttribute('d', `M${O.r2(en(z + 76))} ${O.r2(z + 76)}A${r} ${r} 0 0 1 ${O.r2(en(H - 40))} ${O.r2(H - 40)}`);
      for (const x of nudos) {
        const c = x.el.getBoundingClientRect(), q = c.top - m.top + x.z * .65;
        if (x.tu) { x.n.setAttribute('cx', O.r2(en(q))); x.n.setAttribute('cy', O.r2(q)); x.n.setAttribute('opacity', q < z + 40 ? 0 : 1); }
        else { x.n.nodo.setAttribute('x', O.r2(en(q) - 9)); x.n.nodo.setAttribute('y', O.r2(q - 9)); x.n.nodo.setAttribute('opacity', q < z + 40 ? 0 : 1); }
      }
    };
    n.addEventListener('scroll', dibuja, { passive: true }); new ResizeObserver(dibuja).observe(n);
    return { nodo: n, entra: dibuja };
  };

  // ── Escuchar ──────────────────────────────────────────────────────────────────────────────────
  /** oye(texto) cambia lo que se ve; con más de 14 palabras conviene pasar a `largo`. */
  P.escuchando = function ({ renglones = [], oido = '', nivel = .7, promesa = 'te lo repito' }, ac = {}) {
    const quieto = O.quieto(), aro = O.aroQueOye({ r: 156, w: 16, h: 9, pr: 13, pd: 3, voz: nivel }), caja = h('div', { class: 'ob-oido', role: 'status' });
    let vistas = 0;
    /** Se repinta con cada palabra que llega: solo las piezas nuevas aparecen con fundido. */
    const pon = r => { const f = O.frase(r, 'ob-frase-oida' + (r.some(x => x.length > 2) ? ' ob-frase-c' : '')); f.piezas.forEach((p, i) => p.classList.toggle('ob-nueva', i >= vistas)); vistas = f.piezas.length; caja.replaceChildren(f.nodo); };
    pon(oido ? O.orden.partes(oido) : renglones);
    const promete = h => O.ayuda && O.ayuda.es(h) ? 'Con «ayuda» llamo de una' : `Cuando te calles, ${promesa}`;
    const pies = quieto
      ? [N(576, 38, barras(6)), T(646, 20, 'Te oigo bien', { p: 500, centro: true }), T(676, 17, 'El aro no gira ni ondea', { c: 'gris', centro: true })]
      : [T(652, 18, promete(oido), { c: 'gris', centro: true })];
    return {
      nodo: pantalla('escuchando', { cab: cabecera('Te escucho', ac), cuerpo: [centrado(384, 156, aro, caja), ...pies], pie: [boton(740, 68, 'Cancelar', ac.cancelar)] }), aro,
      oye: txt => { pon(O.orden.partes(txt)); if (!quieto) pies[0].el.textContent = promete(txt); }, renglones: pon, nivel: v => { if (aro.nivel) aro.nivel(v); const b = pies[0].el; if (quieto) b.pon(Math.round(v * 9)); }
    };
  };
  function barras(n) { const b = h('div', { class: 'ob-barras', 'aria-hidden': 'true' }, Array.from({ length: 9 }, () => h('i', {}))); b.pon = q => [...b.children].forEach((x, i) => x.classList.toggle('ob-si', i < q)); b.pon(n); return b; }
  /** Dictado largo: el texto manda y el aro se hace pequeño. Lo último se ve entero; lo anterior, más suave. */
  P.largo = function ({ texto, nivel = .9, titulo = 'Va largo, no hay prisa' }, ac = {}) {
    const aro = O.aroQueOye({ r: 30, w: 8, h: 16, pr: 6.5, pd: 3, voz: nivel }), cuenta = linea(17, '', { c: 'gris' }), cuerpo = h('p', { class: 'ob-t ob-largo', role: 'status' }); letra(cuerpo, 27, 38);
    let palabras = [];
    /** Los tres últimos renglones se ven enteros; los de antes, más suaves. */
    const tono = () => { const filas = [...new Set(palabras.map(p => p.offsetTop))].sort((a, b) => a - b), corte = filas[Math.max(0, filas.length - 3)]; for (const p of palabras) p.classList.toggle('ob-antes', p.offsetTop < corte); };
    const oye = t => { const l = t.trim().split(/\s+/); palabras = l.map(x => h('span', {}, x)); cuerpo.replaceChildren(...palabras.flatMap(x => [x, ' '])); cuenta.textContent = l.length + (l.length === 1 ? ' palabra' : ' palabras'); tono(); };
    oye(texto); new ResizeObserver(tono).observe(cuerpo);
    return { nodo: pantalla('largo', { cab: cabecera('Te escucho', ac), cuerpo: [junto(122, 30, 122, aro, [linea(20, titulo, { p: 500 }), cuenta], { x: 12 }), N(223, 304, cuerpo), T(672, 18, 'Haz una pausa para pensar. Lo envío cuando digas «listo».', { c: 'gris', lh: 26, n: 2 })], pie: [dos(744, 68, { txt: 'Listo', al: ac.listo }, { txt: 'Cancelar', al: ac.cancelar })] }), oye };
  };
  /** Escribir: el teclado manda, Nexa deja de escuchar y vuelve sola al enviar. */
  P.escribir = function ({ ejemplos = [], valor = '' }, ac = {}) {
    const aro = O.aro({ r: 30, w: 8, a: -45, h: 16, pr: 6.5, pd: 3, color: O.COLOR.apagado });
    const entrada = h('input', { class: 'ob-entrada', type: 'text', 'aria-label': 'Escribe una orden', placeholder: 'Escribe una orden', enterkeyhint: 'send', autocomplete: 'off', value: valor });
    const f = h('form', { class: 'ob-escribe', onsubmit: e => { e.preventDefault(); const t = entrada.value.trim(); if (t) (ac.enviar || nada)(t); } }, entrada, h('button', { type: 'submit', class: 'ob-mic', 'aria-label': 'Enviar' }, icono('flecha', 26, 2.2)));
    const chips = ejemplos.map((x, i) => { const b = h('button', { type: 'button', class: 'ob-chip', onclick: () => (ac.enviar || nada)(x) }, x); letra(b, 19); return N(264 + i * 62, 50, b); });
    const n = pantalla('escribir', { cab: cabecera('Nexa', ac), cuerpo: [junto(122, 30, 122, aro, [linea(20, 'Dejé de escuchar', { p: 500 }), linea(17, 'Vuelvo cuando envíes', { c: 'gris' })], { x: 12 }), T(246, 17, 'Prueba con', { c: 'gris' }), ...chips], pie: [N(472, 64, f)] });
    n.querySelector('.ob-pie').style.setProperty('--fin', '12px');
    return { nodo: n, entra: () => entrada.focus(), entrada };
  };

  // ── Antes de hacer ────────────────────────────────────────────────────────────────────────────
  /**
   * Antes de enviar. `salida` es la lectura con cuenta (O.orden.salida): la pantalla solo la dibuja.
   * datos: { quien, app, dice, otro?, verbo? }; `otro` es otro contacto, para el ejemplo de la ayuda, o `nota` la reemplaza. grande: letra y botones grandes.
   */
  P.enviar = function ({ quien, app, dice, otro = 'otra persona', verbo = 'Le escribo a', nota, fase = 'espera', pieza = -1, faltan = 0, avance = 0, grande = false }, ac = {}) {
    const z = grande ? 38 : 32, alto = grande ? 82 : 62, trazo = grande ? 3.4 : 2.6, piezas = [];
    const pz = (t, i) => { const p = O.pieza(t, { trazo, alTocar: () => (ac.cambiar || nada)(i) }); p.classList.add(grande ? 'ob-pieza-g' : 'ob-pieza-m'); piezas[i] = p; return p; };
    const suelta = t => { const s = h('span', { class: 'ob-suelta' }, t); s.style.fontWeight = 'calc(500 + var(--peso, 0))'; return s; };
    const fila = (...x) => { const r = h('div', { class: 'ob-orden-f' }, x); letra(r, z); return r; };
    const titulo = linea(grande ? 34 : 23, '', { p: 500 }), ayuda = linea(17, '', { c: 'gris' }), num = linea(30, '', { p: 500 }), voz = icono('voz', 26, 2);
    const aro = O.aroCuenta({ r: 38, w: 10, p: avance, pr: 8.5 }), barra = h('i', {});
    let e = { fase, pieza, faltan };
    function pon(x, q) {
      e = Object.assign(e, x);
      const c = e.fase === 'cuenta', lee = e.fase === 'lee';
      titulo.textContent = lee ? 'Te lo leo' : c ? `Sale en ${e.faltan} ${e.faltan === 1 ? 'segundo' : 'segundos'}` : e.fase === 'enviada' ? 'Enviando' : 'Espero tu sí';
      ayuda.textContent = lee ? 'Escucha si está bien' : c ? 'Di «espera» para pararlo' : e.fase === 'enviada' ? '' : 'Di «envíalo» o cambia algo';
      num.textContent = c ? e.faltan : ''; voz.classList.toggle('ob-no', !lee);
      piezas.forEach((p, i) => p.pon(lee && e.pieza === i ? 'lee' : ''));
      if (q != null) dibuja(q);
    }
    const dibuja = q => { aro.pinta(q); barra.style.setProperty('--p', O.r2(q)); };
    let n;
    if (grande) {
      n = pantalla('enviar-grande', { desde: 0, cuerpo: [N(54, 47.9, fila(suelta(verbo))), N(113, 82, fila(pz(quien, 0))), N(209, 82, fila(suelta('por'), pz(app, 1))), N(305, 82, fila(pz(dice, 2))), Object.assign(T(452, 34, titulo, { p: 500 }), {}), N(478, 16, h('div', { class: 'ob-barra', 'aria-hidden': 'true' }, barra))], pie: [boton(546, 112, 'Enviar ya', ac.ya, { tono: 'claro', z: 38, p: 600 }), boton(682, 112, 'Esperar', ac.esperar, { tono: 'oscuro', z: 38, p: 600 })] });
    } else {
      const j = junto(126, 38, 130, { nodo: h('div', { class: 'ob-cuenta' }, aro.nodo, h('div', { class: 'ob-dentro' }, num, voz)) }, [titulo, ayuda]); j.el.classList.add('ob-junto-c');
      n = pantalla('enviar', { cab: cabecera('Antes de enviar', ac), cuerpo: [j, N(254, 40.3, fila(suelta(verbo))), N(309, 62, fila(pz(quien, 0))), N(385, 62, fila(suelta('por'), pz(app, 1))), N(461, 62, fila(pz(dice, 2))), T(572, 18, nota || `Toca una pieza para cambiarla, o di «cambia ${quien.split(' ')[0]} por ${otro}».`, { c: 'gris', lh: 26, n: 2 })], pie: [boton(664, 68, 'Enviar ya', ac.ya, { tono: 'claro' }), boton(744, 68, 'Esperar', ac.esperar, { tono: 'oscuro' })] });
    }
    titulo.setAttribute('aria-live', 'off');
    pon({}, avance);
    /** Une la pantalla a una salida: mientras cuenta, el aro avanza en cada cuadro. */
    function une(sal) { O.alPaso(n, () => { if (sal.fase === 'cuenta') { dibuja(sal.avance()); if (sal.faltan !== e.faltan) pon({ faltan: sal.faltan }); } }); }
    return { nodo: n, pon, une, piezas };
  };
  P.cambiar = function ({ verbo = 'Le escribo a', nombres, sel = 0 }, ac = {}) {
    const dial = O.dial({ tipo: 'nombres', nombre: 'A quién', opciones: nombres.map(txt => ({ txt })), sel, alElegir: i => (ac.elegir || nada)(nombres[i]) });
    const falta = O.pieza('¿quién?', { estado: 'falta' }); falta.classList.add('ob-pieza-p');
    return { nodo: pantalla('cambiar', { fondo: dial.nodo, cab: cabecera('Cambiar a quién', ac), cuerpo: [N(103, 42, h('div', { class: 'ob-orden-f ob-orden-p' }, linea(24, verbo, { p: 500, tag: 'span' }), falta))], pie: [EN_CAMPO('Di un nombre', ac)] }), aro: dial.aro, dial };
  };
  /** Dos contactos con el mismo nombre. */
  P.cual = function ({ nombre, contactos }, ac = {}) {
    const aro = O.aro({ r: 30, w: 9, a: -45, h: 16, pr: 7, pd: 3 }), cuantos = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco'][contactos.length] || contactos.length;
    const j = junto(130, 30, 112, aro, [linea(30, `¿A cuál ${nombre}?`, { p: 500 }), linea(18, `Tienes ${cuantos} con ese nombre`, { c: 'gris' })], { x: 6 }); j.el.classList.add('ob-junto-q');
    const filas = contactos.map((c, i) => N(254 + i * 130, 114, h('button', { type: 'button', class: 'ob-opcion', onclick: () => (ac.elegir || nada)(i) }, letraDe(h('span', { class: 'ob-num', 'aria-hidden': 'true' }, String(i + 1)), 23), h('span', {}, linea(25, c.nombre, { p: 500, tag: 'span' }), linea(17, c.nota, { c: 'gris', tag: 'span' })))));
    const ap = (contactos[0].nombre.split(' ')[1] || contactos[0].nombre);
    return { nodo: pantalla('cual', { cab: cabecera('Necesito que elijas', ac), cuerpo: [j, ...filas, T(560 + (contactos.length - 2) * 130, 19, `Di «la primera», «${ap}» o toca una.`, { c: 'gris', lh: 27 })], pie: [boton(744, 68, contactos.length === 2 ? 'Ninguna de las dos' : 'Ninguna de estas', ac.ninguna, { tono: 'oscuro' })] }) };
  };
  const letraDe = (el, z) => letra(el, z);
  /** Apagar no lleva cuenta: espera siempre un sí, y ofrece primero lo que casi siempre se quería. */
  P.apagar = function (_, ac = {}) {
    return { nodo: pantalla('apagar', { cab: cabecera('Espero tu sí', ac), cuerpo: [centrado(250, 110, O.aroApagar({ r: 110, w: 18 })), T(438, 34, '¿Apago el teléfono?', { p: 500, centro: true }), T(478, 19, 'Se cierra todo y no podré encenderlo de nuevo.', { c: 'gris', lh: 27, n: 2, centro: true, ancho: 290 }), T(560, 19, 'Di «sí, apágalo» o «no»', { p: 500, centro: true })], pie: [boton(592, 66, 'Solo bloquear la pantalla', ac.bloquear, { tono: 'claro' }), boton(668, 66, 'Sí, apagar el teléfono', ac.apagar, { tono: 'oscuro' }), boton(744, 66, 'No hacer nada', ac.nada, { tono: 'oscuro' })] }) };
  };

  // ── Haciendo ──────────────────────────────────────────────────────────────────────────────────
  /** pasos: [{ hecho, ahora, falta, verbo }]. avanza(p) mueve el aro y la lista; p = número de pasos es «hecho». */
  P.orden = function ({ pasos, p = 0, alHecho = 'Abrir el chat' }, ac = {}) {
    const n = pasos.length, aro = O.aroPasos({ r: 130, w: 20, p, n }), verbo = linea(30, '', { p: 500, centro: true }), de = linea(18, '', { c: 'gris', centro: true });
    const filas = pasos.map((x, i) => N(484 + i * 46, 30, h('li', { class: 'ob-paso' }, h('i', { 'aria-hidden': 'true' }), h('span', {}))));
    const lista = columna('ob-pasos', 484, filas, 'ol'), cab = cabecera('Usando tu teléfono', ac), medio = h('div', { class: 'ob-dentro', role: 'status' }, verbo, de);
    const parar = boton(740, 68, 'Parar', () => (hecho ? ac.abrir || nada : ac.parar || nada)(), { tono: 'claro' }), caja = centrado(300, 130, aro);
    caja.el.append(medio); O.cabe(caja.el, medio);
    let hecho = false;
    function pinta(q) {
      hecho = q >= n; const i = Math.min(n - 1, Math.floor(q));
      cab.querySelector('h1').textContent = hecho ? 'Hecho' : 'Usando tu teléfono';
      verbo.textContent = hecho ? '' : pasos[i].verbo; de.textContent = hecho ? '' : `${i + 1} de ${n}`;
      pasos.forEach((x, j) => { const e = q >= j + 1 ? 'hecho' : j === i && !hecho ? 'ahora' : 'falta', li = filas[j].el; li.dataset.estado = e; li.lastChild.textContent = x[e]; });
      parar.el.className = `ob-boton ob-${hecho ? 'tarjeta' : 'claro'}`; parar.el.lastChild.textContent = hecho ? alHecho : 'Parar';
    }
    pinta(p);
    const nodo = pantalla('orden', { cab, cuerpo: [caja, N(484, 46 * n - 16, lista)], pie: [parar] });
    /** El punto recorre el tramo y, al llegar, la lista pasa al paso siguiente. */
    return { nodo, avanza: q => { q = Math.min(q, n); return aro.avanza(q, () => pinta(q)); }, aroPasos: aro };
  };
  P.llamada = function ({ nombre }, ac = {}) {
    const [a, ...b] = nombre.split(' '), aro = O.aroLlama({ r: 140, w: 20 });
    const quien = h('p', { class: 'ob-llama' }, h('span', {}, a), b.length ? ' ' : '', b.length ? h('span', {}, b.join(' ')) : null); letra(quien, 40, 40);
    return { nodo: pantalla('llamada', { cuerpo: [T(92, 18, 'Llamada entrante', { c: 'gris', centro: true, titulo: true, tag: 'h1' }), centrado(330, 140, aro, quien), T(592, 22, '¿Contesto? Di «sí» o «no»', { p: 500, centro: true })], pie: [boton(652, 72, 'Contestar', ac.contestar, { tono: 'claro', ico: 'tel' }), boton(740, 72, 'Rechazar', ac.rechazar, { ico: 'x' })] }), aro };
  };

  // ── Cuando algo falla ─────────────────────────────────────────────────────────────────────────
  P.noEntendi = function ({ oido, ultima = 'Repetir la última búsqueda' }, ac = {}) {
    const aro = O.aroCaido({ r: 96, w: 16, hasta: 138 });
    return { nodo: pantalla('no-entendi', { cab: cabecera('Nexa', ac), cuerpo: [centrado(250, 96, aro), T(470, 34, 'No te entendí', { p: 500, centro: true, titulo: true, tag: 'h2' }), T(508, 19, `Oí «${oido}». ¿Me lo dices de otra forma?`, { c: 'gris', lh: 27, n: 2, centro: true, ancho: 300 })], pie: [boton(598, 58, ultima, ac.ultima), boton(668, 58, 'Ver qué puedo pedirte', ac.ayuda), boton(744, 68, 'Hablar otra vez', ac.hablar, { tono: 'claro', ico: 'mic' })] }), entra: () => aro.cae(), aroCaido: aro };
  };
  P.noPude = function ({ en, de, motivo, hecho, salidas = [] }, ac = {}) {
    const m = [linea(18, 'Paré en', { c: 'gris', centro: true }), linea(26, `${en} de ${de}`, { p: 500, centro: true, gap: -3 })];
    return { nodo: pantalla('no-pude', { cab: cabecera('No pude', ac), cuerpo: [centrado(250, 96, O.aroRoto({ r: 96, w: 16, en, n: de }), ...m), T(430, 30, motivo, { p: 500, lh: 37, n: 2, tag: 'h2' }), T(520, 19, hecho, { c: 'gris', lh: 27 })], pie: [...salidas.slice(0, 2).map((x, i) => boton(560 + i * 70, 58, x.txt, x.al)), dos(744, 68, { txt: 'Reintentar', al: ac.reintentar }, { txt: 'Dejarlo así', al: ac.dejar })] }) };
  };
  /** «Si estás en peligro, el número de tu país es el 123.»: en cada pantalla que deja sin respuesta. El texto lo da el teléfono, con el número de su país. */
  const urgente = (y, txt, o) => (txt ? [T(y, 17, txt, Object.assign({ p: 500, lh: 22, n: 2 }, o))] : []);
  O.maqueta.urgente = urgente;
  P.sinRed = function ({ aviso = '', puedo = [['tel', 'Llamar a tus contactos'], ['ajustes', 'Subir el brillo o el volumen'], ['abrir', 'Abrir tus apps']] }, ac = {}) {
    return { nodo: pantalla('sin-red', { cab: cabecera('Sin internet', ac), cuerpo: [centrado(240, 96, O.aroSinSenal({ r: 96, w: 16 })), T(410, 30, 'Sin internet sigo haciendo esto', { p: 500, lh: 37, n: 2, tag: 'h2' }), ...puedo.map((f, i) => N(486 + i * 52, 26, h('div', { class: 'ob-puedo' }, icono(f[0], 26, 1.7), linea(19, f[1], { p: 500, tag: 'span' })))), T(680, 18, 'Lo demás vuelve cuando haya señal.', { c: 'gris' }), ...urgente(706, aviso)], pie: [boton(744, 68, 'Hablar', ac.hablar, { tono: 'claro', ico: 'mic' })] }) };
  };
  P.limite = function ({ lleno = null, aviso = '' }, ac = {}) {
    const aro = O.aroCuenta({ r: 96, w: 16, p: 0, pr: 13 });
    return { nodo: pantalla('limite', { cab: cabecera('Nexa', ac), cuerpo: [centrado(250, 96, aro, linea(50, '0 %', { p: 500, centro: true, lh: 52 }), linea(18, 'de tu uso', { c: 'gris', centro: true })), T(420, 30, `Se acabó tu uso de Nexa de ${lleno ? (lleno.semana ? 'esta semana' : 'estas 3 horas') : 'hoy'}`, { p: 500, lh: 37, n: 2, tag: 'h2' }), T(512, 19, 'Puedes seguir con Lurs o hacerte Premium. Llamar, abrir apps o subir el brillo no gasta tu uso.', { c: 'gris', lh: 27, n: 3 }), ...urgente(612, aviso)], pie: [boton(664, 68, 'Ver opciones en Lurveta', ac.opciones, { tono: 'claro' }), boton(744, 68, 'Ahora no', ac.no, { tono: 'oscuro' })] }) };
  };

  // ── Avisos, resultados, decisiones ────────────────────────────────────────────────────────────
  P.avisos = function ({ pregunta, hoy = [] }, ac = {}) {
    const cuerpo = [];
    let y = 132;
    if (pregunta) {
      const mini = O.aro({ r: 11, w: 6, a: -45, h: 38, pr: 4.4, pd: 3.5 });
      const si = boton(0, 48, pregunta.si, ac.si, { tono: 'claro' }).el, no = boton(0, 48, pregunta.no, ac.no, { tono: 'oscuro' }).el;
      cuerpo.push(T(132, 17, 'Ahora', { p: 500, c: 'ambar', tag: 'h2' }), N(150, 186, h('div', { class: 'ob-aviso' }, h('div', { class: 'ob-aviso-t' }, mini.nodo, linea(18, 'Espero tu respuesta', { p: 500 })), linea(18, pregunta.txt, { lh: 25 }), h('div', { class: 'ob-aviso-b' }, si, no))));
      y = 384;
    }
    cuerpo.push(T(y, 17, 'Hoy', { p: 500, c: 'ambar', tag: 'h2' }));
    hoy.forEach((a, i) => cuerpo.push(N(y + 20 + i * 76, 76, h('button', { type: 'button', class: 'ob-av' + (a.nuevo ? ' ob-nuevo' : ''), onclick: () => (ac.abrir || nada)(a) }, h('i', { 'aria-hidden': 'true' }), h('span', {}, a.nuevo ? h('span', { class: 'ob-solo-voz' }, 'Nuevo. ') : null, linea(18, a.txt, { p: 500, tag: 'span' }), linea(16, a.nota, { c: 'gris', tag: 'span' }))))));
    return { nodo: pantalla('avisos', { cab: cabecera('Avisos', ac, { avisos: false }), cuerpo, pie: [boton(756, 60, 'Léemelos en voz alta', ac.leer)] }) };
  };
  P.resultados = function ({ pedido, titulo, items, ver = 0 }, ac = {}) {
    const de = T(274, 18, '', { p: 500, c: 'ambar' }), abrir = boton(684, 56, '', () => (ac.abrir || nada)(items[ver]), { tono: 'oscuro' });
    const fila = h('div', { class: 'ob-tarjetas' }, items.map(x => h('button', { type: 'button', class: 'ob-tarj', onclick: () => (ac.abrir || nada)(x) }, h('img', { src: x.img, alt: '', loading: 'lazy' }), h('span', {}, linea(24, x.nombre, { p: 500, tag: 'span' }), linea(17, x.nota, { tag: 'span' })))));
    const marca = i => { ver = O.entre(i, 0, items.length - 1); de.el.textContent = `${ver + 1} de ${items.length}`; abrir.el.lastChild.textContent = 'Abrir ' + items[ver].nombre; };
    fila.addEventListener('scroll', () => { const paso = fila.scrollWidth / items.length, fin = fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 4; marca(fin && fila.scrollLeft > 4 ? items.length - 1 : Math.round(fila.scrollLeft / paso)); }, { passive: true });
    marca(ver);
    return { nodo: pantalla('resultados', { cab: cabecera('Nexa', ac), cuerpo: [T(142, 18, pedido, { c: 'gris' }), T(188, 29, titulo, { p: 500, lh: 36, n: 2, tag: 'h2' }), de, N(312, 280, fila), T(634, 18, 'Di «el primero» para abrirlo o «siguiente» para oír otro.', { c: 'gris', lh: 26, n: 2 })], pie: [abrir, EN_CAMPO('Escribe una orden', ac)] }), siguiente: () => { marca(ver + 1); fila.scrollTo({ left: ver * 236, behavior: O.quieto() ? 'auto' : 'smooth' }); } };
  };
  /** Decisiones del agente que esperan a la persona. */
  P.decisiones = function ({ i = 1, de, segura, titulo, motivo, autor, no = 'No, publícalo' }, ac = {}) {
    const aro = O.aroCuenta({ r: 92, w: 16, p: segura, punto: false });
    return { nodo: pantalla('decisiones', { cab: cabecera('Por decidir', ac), cuerpo: [T(132, 18, `${i} de ${de}`, { p: 500, c: 'ambar' }), centrado(262, 92, aro, linea(40, Math.round(segura * 100) + ' %', { p: 500, centro: true, lh: 44 }), linea(18, 'segura', { c: 'gris', centro: true, gap: 1 })), T(424, 29, titulo, { p: 500, lh: 36, n: 2, tag: 'h2' }), T(506, 19, motivo, { c: 'gris', lh: 27, n: 2 }), T(584, 18, 'Lo publicó @' + autor, { c: 'gris' })], pie: [boton(664, 68, 'De acuerdo', ac.si, { tono: 'claro' }), boton(744, 68, no, ac.no, { tono: 'oscuro' })] }) };
  };

  // ── Entrar, permisos, ajustes ─────────────────────────────────────────────────────────────────
  const caja = (y, id, nombre, attrs, extra) => N(y, 90, h('div', { class: 'ob-dato' }, h('label', { for: id }, nombre), h('input', Object.assign({ id, name: id }, attrs)), extra));
  P.entrar = function ({ usuario = '', error = '', aviso = '' }, ac = {}) {
    const aro = O.aro({ r: 186, w: 24, a: 135, h: 8, pr: 19, clase: 'ob-aro-entrar' });
    const clave = caja(471, 'ob-clave', 'Contraseña', { type: 'password', autocomplete: 'current-password', required: true }), ver = bIcono('ojo', 'Mostrar contraseña', () => { const c = clave.el.querySelector('input'), si = c.type === 'password'; c.type = si ? 'text' : 'password'; ver.setAttribute('aria-label', si ? 'Ocultar contraseña' : 'Mostrar contraseña'); ver.classList.toggle('ob-si', si); }, { clase: 'ob-ver' });
    clave.el.append(ver);
    const us = caja(367, 'ob-usuario', 'Usuario o correo', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, value: usuario });
    const mal = h('p', { class: 'ob-error', role: 'alert' }, error), entra = boton(602, 68, 'Entrar', nada, { tono: 'claro' }); entra.el.type = 'submit';
    const otra = h('button', { type: 'button', class: 'ob-enlace', onclick: ac.crear || nada }, 'Crear cuenta u olvidé mi contraseña'); letra(otra, 17.5);
    const f = columna('ob-form', 367, [us, clave, N(574, 0, mal), Object.assign(entra, {}), N(682, 44, otra), T(762, 16, 'Tu contraseña no se guarda en el teléfono.', { c: 'gris', centro: true, lh: 22 }), ...urgente(790, aviso, { centro: true })], 'form');
    f.addEventListener('submit', e => { e.preventDefault(); (ac.entrar || nada)({ usuario: us.el.querySelector('input').value.trim(), clave: clave.el.querySelector('input').value }); });
    const n = pantalla('entrar', { fondo: h('div', { class: 'ob-esquina' }, aro.nodo), cuerpo: [T(300, 40, 'Entra a Nexa', { p: 500, titulo: true, tag: 'h1' }), T(334, 19, 'Con tu cuenta de Lurveta', { c: 'gris' }), N(367, 400, f)] });
    // 0.7 pública: «Pedir ayuda» funciona antes de entrar (lámina 9, sin aceptar nada)
    if (ac.ayuda && O.ayudaChica) { const b = O.ayudaChica(ac.ayuda); b.classList.add('ob-tm-entrar-sos'); n.append(b); }
    return { nodo: n, aro, error: t => { mal.textContent = t; } };
  };
  P.codigo = function (_, ac = {}) {
    const cajas = Array.from({ length: 6 }, () => h('i', {})), entrada = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]*', 'aria-label': 'Código de 6 números' });
    const entra = boton(410, 66, 'Entrar', () => (ac.entrar || nada)(entrada.value), { tono: 'oscuro' });
    const pinta = () => { entrada.value = entrada.value.replace(/\D/g, '').slice(0, 6); const n = entrada.value.length; cajas.forEach((c, i) => { c.className = i < n ? 'ob-lleno' : i === n ? 'ob-aqui' : ''; }); entra.el.disabled = n < 6; entra.el.className = `ob-boton ob-${n < 6 ? 'oscuro' : 'claro'}`; };
    entrada.addEventListener('input', () => { pinta(); if (entrada.value.length === 6) (ac.entrar || nada)(entrada.value); });
    pinta();
    return { nodo: pantalla('codigo', { cab: cabecera('Entrar', ac, { avisos: false, menu: false }), cuerpo: [T(170, 32, 'Escribe el código de tu app de seguridad', { p: 500, lh: 40, n: 2, tag: 'h2', ancho: 330 }), N(262, 72, h('div', { class: 'ob-codigo' }, cajas, entrada)), T(376, 18, 'Cambia cada 30 segundos.', { c: 'gris' }), entra] }), entra: () => entrada.focus(), pon: v => { entrada.value = v; pinta(); } };
  };
  /** permisos: [{ nombre, para, estado: 'dado'|'ahora'|'falta' }] */
  P.permisos = function ({ permisos, boton: txt }, ac = {}) {
    const dados = permisos.filter(x => x.estado === 'dado').length, n = permisos.length, aro = O.aroPasos({ r: 100, w: 16, p: dados === n ? n : dados + .5, n });
    const filas = permisos.map((x, i) => N(384 + i * 72, 52, h('li', { class: 'ob-permiso', 'data-estado': x.estado }, h('i', { 'aria-hidden': 'true' }, x.estado === 'dado' ? icono('ok', 18, 3) : null), h('span', {}, linea(20, x.nombre, { p: 500, tag: 'span', c: x.estado === 'falta' ? 'gris' : 'crema' }), linea(17, x.para, { c: 'gris', tag: 'span' }), h('span', { class: 'ob-solo-voz' }, x.estado === 'dado' ? '. Ya está' : x.estado === 'ahora' ? '. Sigue este' : '. Falta')))));
    const leer = h('button', { type: 'button', class: 'ob-enlace', onclick: ac.leer || nada }, 'Léeme cómo se hace'); letra(leer, 18);
    return { nodo: pantalla('permisos', { cab: cabecera('Primeros pasos', ac, { avisos: false, menu: false }), cuerpo: [centrado(240, 100, aro, linea(34, `${Math.min(n, dados + 1)} de ${n}`, { p: 500, centro: true, lh: 38 }), linea(18, 'permisos', { c: 'gris', centro: true })), N(384, 268, columna('ob-permisos', 384, filas, 'ol'))], pie: [boton(692, 68, txt, ac.dar, { tono: 'claro' }), N(768, 44, leer)] }) };
  };
  /** grupos: [{ titulo, filas: [{ id, nombre, nota?, si }] }] */
  /** Un ajuste en su tarjeta, como en la pantalla 1-5: nombre, nota debajo y el interruptor a la derecha. */
  function ajuste(f, ac) {
    const b = h('button', { type: 'button', role: 'switch', class: 'ob-ajuste ob-aj-t', 'aria-checked': String(!!f.si), onclick: () => { f.si = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(f.si)); (ac.cambia || nada)(f.id, f.si); } },
      h('span', {}, linea(20, f.nombre, { p: 500, tag: 'span', lh: 26 }), f.nota ? linea(16, f.nota, { c: 'gris', tag: 'span', lh: 22 }) : null), h('i', { 'aria-hidden': 'true' }));
    return b;
  }

  /**
   * Pantalla 1-5 aprobada: «Voz» con sus tarjetas, el último problema del oído en un recuadro y cómo preguntar por él.
   * Lo demás (teléfono, pantalla, las otras pantallas y la sesión) sigue debajo, con las mismas tarjetas.
   */
  P.TAMANOS = ['Normal', 'Grande', 'Más grande', 'Muy grande'];
  P.ajustes = function ({ grupos, problema, pista, lectura }, ac = {}) {
    const cuerpo = []; let y = 128, ponLectura = nada;
    if (lectura) {
      // El aro de Órbita señala el tamaño elegido y viaja de una «A» a otra; la muestra de abajo cambia al instante
      const elegido = O.aro({ r: 25, w: 4.5, a: -45, h: 15, pr: 5, pd: 1 }).nodo, cual = linea(17, '', { c: 'ambar', p: 500, tag: 'span' }), clara = ajuste({ id: 'lectura', nombre: 'Lectura clara', nota: 'Más contraste, letra más firme y bordes marcados', si: lectura.si }, ac);
      // La «A» va dibujada (es la de Outfit): así cada una mide siempre lo mismo y cabe en su aro, también con la letra al máximo
      const as = P.TAMANOS.map((n, i) => { const a = O.s('svg', { class: 'ob-lee-l', viewBox: '0 -700 702 700', 'aria-hidden': 'true' }, O.s('path', { transform: 'scale(1 -1)', d: 'M24 0 312 700H392L678 0H554L330 567H372L146 0ZM166 135V235H537V135Z' })); a.style.setProperty('--z', [18, 22, 26, 31][i]); return h('button', { type: 'button', role: 'radio', class: 'ob-lee-a', 'aria-label': n, onclick: () => (ac.tamano || nada)(i) }, a); });
      ponLectura = l => {
        clara.setAttribute('aria-checked', String(!!l.si)); cual.textContent = P.TAMANOS[l.tam];
        as.forEach((b, i) => { b.setAttribute('aria-checked', String(i === l.tam)); if (i === l.tam) b.prepend(elegido); });
      };
      ponLectura(lectura);
      cuerpo.push(T(y, 26, 'Lectura', { p: 500, tag: 'h2' }), N(y + 32, 118, clara),
        N(y + 162, 236, h('div', { class: 'ob-lee' }, h('p', { class: 'ob-lee-cab' }, linea(20, 'Tamaño de letra', { p: 500, tag: 'span' }), cual),
          h('div', { class: 'ob-lee-as', role: 'radiogroup', 'aria-label': 'Tamaño de letra' }, as),
          h('div', { class: 'ob-lee-m' }, linea(20, 'Mañana a las 3', { p: 500, tag: 'span' }), linea(16, 'Entregar la tarea. Te aviso una hora antes.', { c: 'gris', tag: 'span', lh: 22 })))),
        T(y + 440, 17, 'O dímelo: «no veo bien», «ponme la letra más grande».', { c: 'gris', lh: 24, n: 2 }));
      y += 534;
    }
    grupos.forEach((g, i) => {
      if (i) y += 66;
      cuerpo.push(T(y, 26, g.titulo, { p: 500, tag: 'h2' })); y += 32;
      g.filas.forEach((f, k) => { if (k) y += 12; cuerpo.push(N(y, 118, ajuste(f, ac))); y += 118; });
      if (i === 0) {
        if (problema) {
          y += 18;
          cuerpo.push(N(y, 96, h('div', { class: 'ob-aj-problema', role: 'note' }, linea(18, problema.titulo, { p: 500, tag: 'span', lh: 23 }), linea(16, problema.nota, { c: 'gris', tag: 'span', lh: 22 }))));
          y += 96;
        }
        if (pista) { cuerpo.push(T(y + 56, 17, pista, { c: 'gris', lh: 24, n: 2 })); y += 72; }
      }
    });
    cuerpo.push(N(y + 30, 1, h('hr', {})), T(y + 58, 16, lectura ? 'El tamaño de letra se suma al de tu teléfono. Las animaciones siguen las suyas.' : 'El tamaño de letra y las animaciones siguen los de tu teléfono.', { c: 'gris', lh: 22, n: 2 })); y += 106;
    for (const [txt, al] of [...(ac.inicio ? [['Lurveta OS como inicio', ac.inicio]] : []), ...(ac.mano ? [['Realidad aumentada', ac.mano]] : []), ['Empezar conversación nueva', ac.nueva], ['Abrir Lurveta', ac.lurveta]]) { cuerpo.push(N(y - 15, 46, h('button', { type: 'button', class: 'ob-va', onclick: al || nada }, linea(19, txt, { p: 500, tag: 'span' }), icono('flecha', 24, 1.8)))); y += 46; }
    cuerpo.push(N(y - 13, 46, h('button', { type: 'button', class: 'ob-va ob-salir', onclick: ac.salir || nada }, linea(19, 'Cerrar sesión', { p: 500, tag: 'span' }))));
    return { nodo: pantalla('ajustes', { cab: cabMenu('Ajustes', ac.volver), cuerpo }), lectura: l => ponLectura(l) };
  };

  /** Pantalla 2-5 aprobada: por cuál app le escribe a cada persona, con «Cambiar», y «Listo» abajo. */
  P.apps = function ({ personas = [] }, ac = {}) {
    const cuerpo = [T(130, 17, 'Cuando les escribo o los llamo, uso esta app sin preguntarte.', { c: 'gris', lh: 24, n: 2 })];
    let y = 196;
    if (!personas.length) { cuerpo.push(T(y + 24, 19, 'Todavía no sé por cuál app le escribes a nadie. La primera vez que le escribas a alguien, te pregunto y lo recuerdo.', { lh: 26, n: 3 })); y += 84; }
    personas.forEach((q, i) => {
      if (i) y += 12;
      const av = h('span', { class: 'ob-aj-avatar', 'aria-hidden': 'true' }, linea(19, (q.nombre || '?').trim().charAt(0).toUpperCase(), { p: 500, tag: 'span' }));
      const cambiar = h('button', { type: 'button', class: 'ob-aj-link', 'aria-label': `Cambiar la app de ${q.nombre}. Ahora ${q.app}`, onclick: () => (ac.cambiar || nada)(i) }, linea(15, 'Cambiar', { p: 500, c: 'ambar', tag: 'span' })), nombre = linea(20, q.nombre, { p: 500, tag: 'span', lh: 25 });
      if (window.ResizeObserver) new ResizeObserver(() => { nombre.style.paddingRight = Math.max(76, cambiar.offsetWidth + 4) + 'px'; }).observe(cambiar);   // «Cambiar» crece con la letra
      cuerpo.push(N(y, 84, h('div', { class: 'ob-aj-persona' }, av, h('span', {}, nombre, linea(16, 'Siempre por ' + q.app, { c: 'gris', tag: 'span', lh: 20 })), cambiar)));
      y += 84;
    });
    cuerpo.push(T(y + 28 + 17 * .8 + 3.5, 17, 'Dilo por voz: «a Nati escríbele siempre por WhatsApp Business».', { c: 'gris', lh: 24, n: 2 }));
    return { nodo: pantalla('apps', { cab: cabMenu('Tu app con cada persona', ac.volver), cuerpo, pie: [boton(744, 68, 'Listo', ac.listo || ac.volver, { tono: 'tarjeta' })] }) };
  };

  /** Pantalla 3-4 aprobada: lo que aprendió, cada cosa en su tarjeta con de dónde lo sabe y «Olvida esta». */
  P.aprendi = function ({ cosas = [] }, ac = {}) {
    const cuerpo = [T(130, 17, 'Lo uso para entenderte a la primera. Nada de esto sale del teléfono.', { c: 'gris', lh: 24, n: 2 })];
    let y = 196;
    if (!cosas.length) { cuerpo.push(T(y + 24, 19, 'Todavía no he aprendido nada de ti. Cuando me digas cómo le hablas a alguien o por cuál app le escribes, lo verás aquí.', { lh: 26, n: 3 })); y += 84; }
    cosas.forEach((c, i) => {
      if (i) y += 14;
      const olvida = h('button', { type: 'button', class: 'ob-aj-link', 'aria-label': `Olvida esta: ${c.texto}`, onclick: () => (ac.olvidar || nada)(i) }, linea(15, 'Olvida esta', { p: 500, c: 'ambar', tag: 'span' }));
      cuerpo.push(N(y, 108, h('div', { class: 'ob-aj-cosa' }, linea(19, c.texto, { p: 500, tag: 'span', lh: 26 }), h('span', { class: 'ob-aj-pie' }, linea(15, c.nota, { c: 'gris', tag: 'span', lh: 19 }), olvida))));
      y += 108;
    });
    cuerpo.push(T(y + 28 + 17 * .8 + 3.5, 17, 'Dilo por voz: «olvida que a mamita le hablo de tú».', { c: 'gris', lh: 24, n: 2 }));
    return { nodo: pantalla('aprendi', { cab: cabMenu('Lo que aprendí de ti', ac.volver), cuerpo }) };
  };
})(window.Orbita);
