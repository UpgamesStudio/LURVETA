/**
 * Órbita · los encargos largos (0.7, lámina 14): los hace Nexa en su casa, con el celular apagado. Uno nuevo, el que va, lo que trajo
 * y uno abierto completo. No llaman al servidor: reciben lo que manda EncargosNexa.vista.
 */
(function (O) {
  'use strict';
  const { h } = O, P = O.pantallas, { T, N, letra, boton, dos, centrado, linea, cabecera, pantalla, renglon } = O.maqueta, nada = () => {};
  const enAro = (z, t, ancho) => { const q = linea(z, t, { p: 500, centro: true, lh: z * 1.19 }); q.style.maxWidth = ancho + 'px'; return q; };
  const es = (e, x) => !!e && x.split('|').includes(e.estado);

  /** 14-1. x: { cab, trae, sean, como, tope } · ac: { empezar, cambiar } */
  P.encargoNuevo = (x, ac = {}) => {
    const aro = O.aro({ r: 92, w: 15, a: -90, h: 9, pr: 12 }), cambiar = () => (ac.cambiar || nada)(), una = t => ({ p: t, al: cambiar }), sean = x.sean || [], larga = x.trae.length > 26 && !sean.length;
    const como = !sean.length ? [] : [T(500, 22, x.como || 'Que sean', { p: 500, c: 'gris' }), sean.length === 1 ? renglon(540, 25, 52, una(sean[0])) : renglon(536, 18, 42, ...sean.map(una))];
    return { nodo: pantalla('encargo-nuevo', { cab: cabecera('Un encargo', ac), cuerpo: [centrado(232, 92, aro, enAro(30, '¿Lo empiezo?', 158)), T(392, 22, x.cab || 'Te traigo', { p: 500, c: 'gris' }),
      larga ? T(430, 23, x.trae, { p: 500, lh: 30, n: 2 }) : renglon(432, 25, 52, una(x.trae)), ...como, T(618, 20, 'Puedes apagar el celular.', { p: 500 }), T(646, 16, x.tope, { c: 'gris', lh: 23, n: 2 })],
      pie: [dos(744, 68, { txt: 'Sí, empieza', al: ac.empezar }, { txt: 'Cambiar algo', al: ac.cambiar })] }), callada: !x.voz };
  };

  /** Un renglón con su marca. estado: ok | va | fallo | falta */
  function paso(estado, txt, sub, al) {
    const marca = estado === 'va' ? O.aro({ r: 11, w: 4, a: -45, h: 16, pr: 3.8 }).nodo : null;
    const n = h(al ? 'button' : 'li', { class: 'ob-enc-p', 'data-e': estado, type: al && 'button', onclick: al }, h('i', { 'aria-hidden': 'true' }, estado === 'ok' ? O.icono('ok', 17, 2.6) : estado === 'fallo' ? '!' : marca),
      h('span', {}, linea(19, txt, { p: estado === 'falta' ? 400 : 500, c: estado === 'falta' ? 'gris' : 'crema', tag: 'span', lh: 24 }), sub ? linea(15.5, sub, { c: 'gris', tag: 'span', lh: 21 }) : null));
    n.append(h('span', { class: 'ob-solo-voz' }, { ok: 'Hecho', va: 'En esto voy', fallo: 'No se pudo', falta: 'Falta' }[estado])); return n;
  }

  /** 14-2. e: uno vivo · ac: { pausar, seguir, cancelar } */
  P.encargoVoy = (e, ac = {}) => {
    const n = e.pasos.length, va = e.va || 0, pausa = es(e, 'pausa'), fila = es(e, 'fila'), total = Math.max(1, n, va + (n > va ? 0 : 1));
    const aro = O.aroPasos({ r: 96, w: 15, p: va ? va - 1 + .585 : 0, n: total }), centro = enAro(34, !va ? (pausa ? 'En pausa' : fila ? 'En fila' : 'Ya voy') : n > va ? `${va} de ${n}` : `Paso ${va}`, 150);
    let y = 482; const de = n <= 3 || va <= 2 ? 0 : Math.min(va - 2, n - 3), filas = e.pasos.slice(de, de + 3).map(p => { const s = p.estado === 'va' ? p.detalle : '', q = N(y, s ? 46 : 24, paso(p.estado, p.texto, s)); y += s ? 68 : 48; return q; });
    return { nodo: pantalla('encargo-voy', { cab: cabecera('Tus encargos', ac), cuerpo: [T(134, 28, pausa ? 'Tu encargo está en pausa' : fila ? 'Tu encargo está en fila' : 'Sigo con tu encargo', { p: 500, tag: 'h2' }), T(162, 17, pausa ? e.motivo : 'Puedes apagar el celular.', { c: 'gris' }), centrado(296, 96, aro, centro), T(454, 21, e.titulo, { p: 500 }),
      ...(filas.length ? filas : [T(500, 18, fila ? 'Empiezo apenas pueda. No tienes que hacer nada.' : 'Estoy armando los pasos.', { c: 'gris', lh: 26, n: 2 })]), T(676, 16, e.topeTxt, { p: 500, c: 'ambar' })],
      pie: [dos(744, 68, pausa ? { txt: 'Seguir', al: ac.seguir } : { txt: 'Pausar', al: ac.pausar }, { txt: 'Cancelarlo', al: ac.cancelar })] }), callada: !e.voz };
  };

  /** Una tabla. cols: qué columnas, en orden; la última va a la derecha. */
  function tabla(filas, cols, hasta) {
    const f = filas.slice(1, hasta + 1), celda = (t, j, tag) => h(tag, { role: tag === 'th' ? 'columnheader' : 'cell' }, linea(tag === 'th' ? 15.5 : 18, t || '', { c: tag === 'th' ? 'gris' : 'crema', p: tag === 'td' && (j === 0 || j === cols.length - 1) ? 500 : 400, tag: 'span' }));
    return h('table', { class: 'ob-enc-t', role: 'table', 'data-n': cols.length }, h('thead', {}, h('tr', { role: 'row' }, cols.map((k, j) => celda(filas[0][k], j, 'th')))), h('tbody', {}, f.map(r => h('tr', { role: 'row' }, cols.map((k, j) => celda(r[k], j, 'td'))))));
  }
  const cabeza = e => (es(e, 'fallo') ? 'No lo logré esta vez' : e.filas ? 'Tu tabla está lista' : 'Tu encargo está listo');

  /** 14-3. d: { encargos, voz } · ac: { abrir(e), leer(e), otro } */
  P.encargos = ({ encargos = [], voz = false }, ac = {}) => {
    const e = encargos.find(x => es(x, 'listo|fallo')), otros = encargos.filter(x => x !== e), pie = [boton(744, 68, e || otros.length ? 'Encárgame otro' : 'Encárgame algo', ac.otro, { tono: 'claro', ico: 'mic' })], abrir = x => () => (ac.abrir || nada)(x);
    const fila = (x, y) => N(y - 20, 48, paso(es(x, 'trabajando|fila|espera_si') ? 'va' : es(x, 'listo') ? 'ok' : es(x, 'fallo') ? 'fallo' : 'falta', x.titulo, x.resumen, abrir(x))), items = [];
    if (e) {
      items.push(T(134, 28, cabeza(e), { p: 500, tag: 'h2' }), T(162, 16, e.fin || '', { c: 'gris' }), N(188, 214, h('div', { class: 'ob-enc-c' }, e.filas ? tabla(e.filas, e.cols, 3) : linea(18, e.texto || e.motivo, { lh: 27 }))), dos(420, 62, { txt: 'Abrir', al: abrir(e) }, { txt: 'Léemela', al: () => (ac.leer || nada)(e) }));
      if (otros.length) items.push(T(528, 17, 'Los demás', { p: 500, c: 'ambar' }), ...otros.map((x, i) => fila(x, 568 + i * 66))); else items.push(T(528, 19, e.titulo, { p: 500 }));
    } else if (otros.length) items.push(T(134, 28, otros.length === 1 ? 'Tengo uno andando' : `Tengo ${otros.length} andando`, { p: 500, tag: 'h2' }), ...otros.map((x, i) => fila(x, 208 + i * 66)));
    else items.push(T(236, 30, 'Todavía no me has encargado nada', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(322, 19, 'Prueba con «búscame tres portátiles baratos y me avisas».', { c: 'gris', lh: 27, n: 2 }));
    if (encargos.length) items.push(T(Math.max(706, 568 + otros.length * 66 + 6), 16, 'Los guardo 30 días. También puedes borrarlos.', { c: 'gris' }));
    return { nodo: pantalla('encargos', { cab: cabecera('Tus encargos', ac), cuerpo: items, pie }), callada: !voz };
  };

  /** «Abrir»: todo lo que trajo, con todas sus filas. ac: { leer, borrar } */
  P.encargoTodo = (e, ac = {}) => {
    const items = [T(134, 28, e.titulo, { p: 500, tag: 'h2', lh: 34 }), T(162, 16, e.fin || e.resumen || '', { c: 'gris' })]; let y = 190;
    if (e.texto || e.motivo) { items.push(N(y, 80, linea(18, e.texto || e.motivo, { lh: 27 }))); y += 100; }
    // Una ficha por fila: así caben todas las columnas sin mover la pantalla a los lados
    if (e.filas) for (const f of e.filas.slice(1)) { const c = h('dl', { class: 'ob-enc-f' }, linea(20, f[0], { p: 500, tag: 'dt' }), ...e.filas[0].slice(1).flatMap((k, i) => (f[i + 1] ? [h('dd', {}, linea(16, k, { c: 'gris', tag: 'span' }), linea(17, f[i + 1], { tag: 'span' }))] : []))); items.push(N(y, 120, c)); y += 132; }
    return { nodo: pantalla('encargo-todo', { cab: cabecera('Tus encargos', ac), cuerpo: items, pie: [dos(744, 68, { txt: 'Léemelo', al: ac.leer }, { txt: 'Borrarlo', al: ac.borrar })] }), callada: true };
  };

  /** 14-5, dentro de la app. ac: { ahora, ver } */
  P.encargoPlan = (d, ac = {}) => ({ nodo: pantalla('encargo-plan', { cab: cabecera('Un encargo largo', ac), cuerpo: [centrado(232, 92, O.aro({ r: 92, w: 15, a: -45, h: 16, pr: 12 })), T(430, 28, 'Seguir con el celular apagado viene con Avanzado.', { p: 500, lh: 36, n: 2, tag: 'h2' }), T(530, 18, 'Ahora mismo te puedo buscar uno y leértelo, sin plan y sin esperar.', { c: 'gris', lh: 26, n: 2 })], pie: [boton(664, 68, 'Búscalo ahora', ac.ahora, { tono: 'claro' }), boton(744, 68, 'Ver Avanzado', ac.ver, { tono: 'oscuro' })] }), callada: !(d && d.voz) });
})(window.Orbita);
