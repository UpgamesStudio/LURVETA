/**
 * Órbita · leer los mensajes de WhatsApp y WhatsApp Business y responder. Lo leído es contenido, nunca una orden.
 * Responder usa O.pantallas.enviar, la misma confirmación de siempre: nada sale sin leerlo antes.
 * Datos de cada pantalla: pruebas/orbita/FUNCIONES-05.md
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;
  const NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'], num = n => NUM[n] || String(n), un = n => n === 1 ? 'un' : num(n);
  const CLASES = { foto: 'Una foto', video: 'Un video', sticker: 'Un sticker', documento: 'Un documento', ubicacion: 'Una ubicación', llamada: 'Una llamada perdida', audio: 'Un audio' };
  const cuantos = c => c.audio ? 'Un audio' : c.n === 1 ? '1 mensaje' : `${c.n} mensajes`;
  const segundos = x => x < 60 ? `${Math.round(x)} s` : `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, '0')}`;
  O.mensajes = {
    CLASES, cuantos, segundos,
    /** Lo que se ve y se dice de un mensaje: su texto, o qué es si no trae texto. En un grupo, quién lo dijo. */
    texto: m => `${m.de ? m.de + ': ' : ''}${m.txt || CLASES[m.clase] || 'Un mensaje que no puedo leer'}`,
    di: {
      quien: d => !d.chats.length ? 'No tienes mensajes nuevos.' : `Te ${d.chats.length === 1 ? 'escribió una persona' : `escribieron ${num(d.chats.length)}`}. ${d.chats.map(c => `${c.nombre}, ${c.audio ? 'un audio' : `${un(c.n)} ${c.n === 1 ? 'mensaje' : 'mensajes'}`} por ${c.app}`).join('. ')}.`,
      lee: d => O.mensajes.texto(d.mensajes[d.i]),
      audio: () => 'El último mensaje de este chat es un audio. ¿Deseas escucharlo?',
      responde: d => [`Le respondo a ${d.quien}`, `por ${d.app}`, d.dice]
    }
  };
  if (!O.h || !O.pantallas) return;

  const { h, s, icono, COLOR } = O, P = O.pantallas, { T, N, letra, boton, centrado, junto, linea, cabecera, pantalla, hilo } = O.maqueta, nada = () => {};
  /** Quién escribió. chats: [{ nombre, app, n, audio? }]. ac: { abrir(i), todos, no } */
  P.msQuien = function ({ chats = [] }, ac = {}) {
    if (!chats.length) return { nodo: pantalla('ms-vacio', { cab: cabecera('Mensajes', ac), cuerpo: [T(142, 31, 'No tienes mensajes nuevos', { p: 500, lh: 38, n: 2, tag: 'h2' }), T(230, 19, 'Te aviso cuando llegue uno, si me lo pides.', { c: 'gris', lh: 27, n: 2 })], pie: [boton(744, 68, 'Volver', ac.no, { tono: 'oscuro' })] }), di: 'Pídeme otra cosa' };
    const curva = s('path', { fill: 'none', stroke: COLOR.carril, 'stroke-width': 2 }), fondo = s('svg', { class: 'ob-linea', 'aria-hidden': 'true' }, curva), nudos = [], n = chats.length;
    const filas = chats.map((c, i) => {
      const g = O.aro({ r: 13, w: 6, a: -45, h: 30, pr: 5, pd: 3 }); g.nodo.setAttribute('width', 26); g.nodo.setAttribute('height', 26); g.nodo.prepend(s('circle', { cx: 13, cy: 13, r: 22, fill: COLOR.fondo })); fondo.append(g.nodo);
      const fila = h('button', { type: 'button', class: 'ob-ms-c', onclick: () => (ac.abrir || nada)(i) }, linea(25, c.nombre, { p: 500, tag: 'span' }), linea(18, c.app, { c: 'gris', tag: 'span' }), linea(18, cuantos(c), { p: 500, c: 'ambar', tag: 'span' })); nudos.push({ fila, g });
      return N(197 + i * 118, 85, fila);
    });
    const ayuda = T(624 + Math.max(0, n - 3) * 118, 18, `Di «lee los de ${chats[0].nombre.split(' ')[0]}».`, { c: 'gris' }), titulo = T(142, 31, n === 1 ? 'Te escribió una persona' : `Te escribieron ${num(n)}`, { p: 500, lh: 38, tag: 'h2' }); for (const x of [ayuda, titulo]) x.el.classList.add('ob-ms-fuera');
    const nodo = pantalla('ms-quien', { fondo, cab: cabecera('Mensajes', ac), cuerpo: [titulo, ...filas, ayuda], pie: [boton(664, 68, 'Léemelos todos', ac.todos, { tono: 'claro', ico: 'voz' }), boton(744, 68, 'Ahora no', ac.no, { tono: 'oscuro' })] });
    return { nodo, entra: hilo(nodo, curva, nudos, { desde: 175, dy: 17, radio: 13 }) };
  };
  /** Leyendo un chat: el de ahora en grande, el anterior y el siguiente en gris. avance: cuánto lleva leído de este. ac: { responder, repetir, siguiente } */
  P.msLee = function ({ nombre, app, mensajes, i = 0, avance = 0 }, ac = {}) {
    const n = mensajes.length, texto = O.mensajes.texto, ahora = texto(mensajes[i]), z = ahora.length <= 90 ? 33 : ahora.length <= 220 ? 26 : 21, lh = Math.round(z * 1.27);
    const corto = t => t.length > 60 ? t.slice(0, 57).trimEnd() + '…' : t, caja = h('div', { class: 'ob-cuenta' }, O.aroTramos({ r: 38, w: 10, n, p: i + avance, hueco: 11, pr: 8.5 }).nodo, h('div', { class: 'ob-dentro' }, linea(26, String(i + 1), { p: 500 })));
    const j = junto(126, 38, 130, { nodo: caja }, [linea(25, nombre, { p: 500 }), linea(17, `${app}, ${i + 1} de ${n}`, { c: 'gris' })]); j.el.classList.add('ob-junto-c');
    const sube = i ? 0 : 46, grande = T(336 - sube, z, ahora, { p: 500, lh, n: 3 }); grande.el.setAttribute('role', 'status');
    return { nodo: pantalla('ms-lee', { cab: cabecera('Leyendo', ac), cuerpo: [j, i ? T(280, 21, corto(texto(mensajes[i - 1])), { c: 'gris' }) : null, grande, i < n - 1 ? T(484 - sube, 21, corto(texto(mensajes[i + 1])), { c: 'gris' }) : null, T(624, 18, 'Di «repite» o «respóndele».', { c: 'gris' })], pie: [boton(664, 68, 'Responder', ac.responder, { tono: 'claro', ico: 'mic' }), N(744, 68, h('div', { class: 'ob-dos' }, boton(0, 68, 'Repetir', ac.repetir, { tono: 'oscuro' }).el, boton(0, 68, i < n - 1 ? 'Siguiente' : 'Terminar', ac.siguiente, { tono: 'oscuro' }).el))] }) };
  };
  /** El último es un audio. dura: segundos, si se sabe. ac: { si, no } */
  P.msAudio = function ({ nombre, app, dura }, ac = {}) {
    const aro = O.aro({ r: 104, w: 16, a: -45, h: 10, pr: 13, pd: 3, voz: .62, t: .6 }), play = icono('play', 60, 2); play.classList.add('ob-play');
    return { nodo: pantalla('ms-audio', { cab: cabecera('Mensajes', ac), cuerpo: [centrado(262, 104, aro, play, dura ? linea(24, segundos(dura), { p: 500, centro: true }) : null), T(452, 21, nombre, { p: 500, centro: true }), T(478, 17, app, { c: 'gris', centro: true }), T(530, 26, 'El último mensaje de este chat es un audio. ¿Deseas escucharlo?', { p: 500, lh: 34, n: 3, centro: true, tag: 'h2' }), T(638, 17, 'Al abrirlo queda como leído', { c: 'gris', centro: true })], pie: [boton(664, 68, 'Sí, ponlo', ac.si, { tono: 'claro' }), boton(744, 68, 'No, sigue con el otro', ac.no, { tono: 'oscuro' })] }), aro };
  };
  /** La respuesta antes de salir: la pantalla de «Antes de enviar» con «Le respondo a». Los demás datos son los de P.enviar. */
  P.msResponde = (d, ac) => P.enviar({ verbo: 'Le respondo a', nota: d.pidio ? `Tú dijiste «${d.pidio}». Te lo leo antes de que salga.` : undefined, ...d }, ac);
})(typeof window !== 'undefined' ? window : globalThis);
