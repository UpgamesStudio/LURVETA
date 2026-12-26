/**
 * Órbita · lámina 9: aceptar los Términos y la Privacidad (0.7, solo la versión pública).
 * Las posiciones son las de fuente/l9.py del diseño aprobado (marco de 390 × 844). Solo dibujan y avisan qué se tocó:
 * versiones y documentos los manda el servidor. Los dos botones pesan lo mismo y nada viene marcado ni enfocado.
 */
(function (O) {
  'use strict';
  const { h, s, icono, COLOR } = O, P = O.pantallas || {};
  const { T, N, letra, boton, linea, pantalla } = O.maqueta || {};      // sin pantalla (pruebas en Node) solo queda O.terminos
  const nada = () => {};
  const span = (z, txt, o = {}) => linea(z, txt, Object.assign({ tag: 'span' }, o));
  const PREG = '¿Tienes 18 años o más y aceptas los Términos y la Privacidad?';
  const FRASE = 'Tengo 18 años o más y acepto los Términos y la Privacidad';

  /** Cabecera de la lámina 9: logo, título y, la primera vez, la cápsula «Beta». Sin avisos ni menú. */
  function cab(titulo, beta, ayuda) {
    const cap = beta ? h('span', { class: 'ob-tm-beta', 'aria-hidden': 'true' }, 'Beta') : null;
    return h('header', { class: 'ob-cab ob-tm-cab' }, O.logo(26), h('h1', { tabindex: -1, 'data-titulo': '' }, titulo, beta ? h('span', { class: 'ob-solo-voz' }, ', versión beta') : null), cap, ayuda ? botonAyuda(ayuda) : null);
  }
  /** «Pedir ayuda» chico, arriba a la derecha: funciona antes de entrar y de aceptar. */
  function botonAyuda(al) { return h('button', { type: 'button', class: 'ob-tm-sos', 'aria-label': 'Pedir ayuda', onclick: al }, icono('tel', 22, 2.2)); }
  O.ayudaChica = botonAyuda;
  /** Las dos salidas: mismo tamaño, mismo fondo, mismo borde, misma letra. Con letra grande, una debajo de la otra. */
  function par(y, ac, grande) {
    const txtA = 'Acepto', txtB = 'Ahora no';
    const a = h('button', { type: 'button', class: 'ob-boton ob-tm-par', 'aria-label': 'Acepto: tengo 18 años o más y acepto los Términos y la Privacidad', onclick: () => (ac.acepto || nada)() }, h('span', {}, txtA));
    const b = h('button', { type: 'button', class: 'ob-boton ob-tm-par', 'aria-label': 'Ahora no, no aceptar por ahora', onclick: () => (ac.no || nada)() }, h('span', {}, txtB));
    [a, b].forEach(x => { x.style.minHeight = (grande ? 80 : 68) + 'px'; letra(x, 19); });
    return Object.assign(N(y, grande ? 172 : 68, h('div', { class: 'ob-dos ob-tm-dos' + (grande ? ' ob-tm-apila' : '') }, a, b)), { a, b });
  }
  /** Una marca ✓ con su renglón (los tres puntos de arriba). */
  function marcas(y, filas, paso, z) {
    return filas.map((t, i) => N(y + i * paso - z, z * 1.3, h('div', { class: 'ob-pu-m ob-tm-m' }, h('i', { 'aria-hidden': 'true' }, icono('ok', 13, 3.6)), span(z, t))));
  }
  /** Los dos documentos: abren dentro de la app. */
  function docs(y, documentos, ac) {
    const fila = d => {
      const t = d.id === 'terminos' ? `Términos ${d.version}` : `Privacidad ${d.version}`, n = d.id === 'terminos' ? 'Leerlos completos' : 'Leerla completa';
      return h('button', { type: 'button', class: 'ob-tm-doc', 'aria-label': `${t}, ${n.toLowerCase()}`, onclick: () => (ac.doc || nada)(d.id) }, h('span', {}, span(18, t, { p: 500 }), span(15, n, { c: 'gris' })), icono('flecha', 24, 1.8));
    };
    return N(y, 132, h('div', { class: 'ob-tm-docs' }, documentos.map(fila)));
  }
  function oir(y, ac) {
    const b = (ico, txt, al) => { const x = h('button', { type: 'button', class: 'ob-boton ob-tarjeta ob-tm-oir', onclick: al || nada }, icono(ico, 22, 1.9), h('span', {}, txt)); x.style.minHeight = '50px'; letra(x, 16.5); return x; };
    return N(y, 50, h('div', { class: 'ob-dos' }, b('voz', 'Léemelo', ac.leer), b('mic', 'Decirlo', ac.decir)));
  }
  const edad = y => N(y, 46, h('p', { class: 'ob-tm-edad' }, span(17, 'Es para mayores de 18 años', { p: 500 })));
  /** El renglón de abajo: dice el volumen, y mientras se guarda o si falló, el estado (sin mover el foco; el error sí avisa). */
  function estado(y, z, txt, n) {
    const t = T(y, z, txt, { c: 'gris', lh: z * 1.36, n });
    const vivo = h('p', { class: 'ob-solo-voz', role: 'status', 'aria-live': 'polite' });
    return Object.assign(t, { vivo, pon: (msg, malo) => { t.el.textContent = msg || txt; t.el.classList.toggle('ob-tm-mal', !!malo); vivo.textContent = ''; vivo.setAttribute('role', malo ? 'alert' : 'status'); vivo.textContent = msg || ''; } });
  }
  function devuelve(nombre, piezas, abajo, p) {
    const n = pantalla(nombre, piezas); n.append(abajo.vivo);
    const quieto = si => { p.a.disabled = si; p.b.disabled = si; };
    return { nodo: n, estado: (msg, malo) => abajo.pon(msg, malo), quieto, foco: cual => (cual === 'no' ? p.b : p.a).focus() };
  }

  /** 9-1 (modo 'primera') y 9-4 (modo 'cambio'). documentos: [{ id, version }] */
  P.terminos = function ({ modo = 'primera', documentos = [], grande = false }, ac = {}) {
    if (modo === 'cambio') {
      const puntos = [['Nexa, en beta', 'Se agregan sus reglas: puede fallar y se puede cerrar.'], ['Precios nuevos de los planes', 'En dólares. No cambian tus Lurs ni tu saldo.'], ['Lo que conversas con Nexa', 'Lo procesa Groq, ya no Anthropic. Queda en tu cuenta hasta 30 días.']];
      const items = puntos.map(([a, b], i) => N(182 + i * 88, 76, h('div', { class: 'ob-tm-punto' }, h('i', { 'aria-hidden': 'true' }), h('span', {}, span(18, a, { p: 500 }), span(16, b, { c: 'gris', lh: 21 })))));
      const abajo = estado(717, 15.5, 'O con el botón de volumen, 3 segundos.', 1), p = par(744, ac, grande);
      return devuelve('terminos', { cab: cab('Términos nuevos', false, ac.ayuda), cuerpo: [T(124, 28, 'Cambiaron los Términos y la Privacidad', { p: 500, lh: 34, n: 2, tag: 'h2' }), ...items, docs(452, documentos, ac), oir(596, ac),
        T(670, 17, PREG, { p: 500, lh: 22, n: 2 }), abajo], pie: [p] }, abajo, p);
    }
    const abajo = estado(690, 15.5, 'O mantén oprimido 3 segundos el botón de subir volumen para aceptar, o el de bajar para no.', 2), p = par(744, ac, grande);
    return devuelve('terminos', { cab: cab('Antes de empezar', true, ac.ayuda), cuerpo: [T(124, 28, 'Te ayudo a usar tu celular hablando', { p: 500, lh: 34, n: 2, tag: 'h2' }),
      ...marcas(196, ['Hago solo lo que me pides', 'Te leo un mensaje antes de enviarlo', 'Es una beta: puedo fallar'], 34, 17.5),
      T(304, 16, 'Lo que conversas lo procesa Groq, una empresa de inteligencia artificial, y queda en tu cuenta hasta 30 días. No guardo tu voz.', { c: 'gris', lh: 22, n: 3 }),
      docs(366, documentos, ac), oir(510, ac), edad(572), T(643, 17, PREG, { p: 500, lh: 22, n: 2 }), abajo], pie: [p] }, abajo, p);
  };

  /** 9-2. Sin ver y sin TalkBack: Nexa lo lee sola. avance(p) mueve el aro mientras lee. */
  P.terminosLee = function ({ cambio, grande }, ac = {}) {
    const aro = O.aroCuenta({ r: 70, w: 11, p: 0, pr: 9.5 });
    const tecla = (y, a, b, sube) => N(y, 74, h('div', { class: 'ob-tm-tecla' }, h('span', {}, span(16, a, { c: 'gris' }), span(19, b, { p: 500 })), h('i', { 'aria-hidden': 'true' }, icono(sube ? 'sube' : 'baja', 20, 2.2))));
    const abajo = estado(690, 16, 'También puedes tocar los botones de abajo.', 1), p = par(744, ac, grande);
    const r = devuelve('terminos-lee', { cab: cab(cambio ? 'Términos nuevos' : 'Te lo leo'), cuerpo: [O.maqueta.centrado(196, 70, aro, icono('voz', 44, 1.6)),
      T(318, 23, '«Para aceptar, mantén oprimido el botón de subir volumen por 3 segundos.»', { p: 500, lh: 31, n: 3 }),
      tecla(424, 'Subir volumen, 3 segundos', 'Tengo 18 o más, y acepto', true), tecla(508, 'Bajar volumen, 3 segundos', 'Ahora no', false),
      T(618, 16, 'Un toque corto solo cambia el volumen. Si sueltas antes, no pasa nada.', { c: 'gris', lh: 22, n: 2 }), abajo], pie: [p] }, abajo, p);
    return Object.assign(r, { avance: q => aro.pinta(q) });
  };

  /** 9-3. Mientras se mantiene oprimida la tecla: cuenta y vibra. tecla: 'subir' | 'bajar' */
  P.terminosOprime = function ({ tecla = 'subir', documentos = [] }, ac = {}) {
    const aro = O.aroCuenta({ r: 96, w: 16, p: 0, pr: 13 }), num = linea(64, '3', { p: 500, centro: true, lh: 64 });
    const sube = tecla === 'subir', v = d => (documentos.find(x => x.id === d) || {}).version;
    const que = sube ? `Que tienes 18 años o más, y los Términos ${v('terminos') || ''} y la Privacidad ${v('privacidad') || ''}.`.replace(/ +\./g, '.').replace(/  +/g, ' ') : 'Que por ahora no aceptas. Lo de tu celular sigue funcionando.';
    const n = pantalla('terminos-oprime', { cab: cab(sube ? 'Vas a aceptar' : 'Vas a decir que no'), cuerpo: [O.maqueta.centrado(270, 96, aro, num),
      T(436, 29, sube ? 'Sigue oprimiendo para aceptar' : 'Sigue oprimiendo para decir que no', { p: 500, lh: 36, n: 2, tag: 'h2' }), T(520, 19, que, { c: 'gris', lh: 26, n: 2 }), T(592, 19, sube ? 'Suelta ahora y no aceptas nada.' : 'Suelta ahora y no pasa nada.', { c: 'gris' })],
    pie: [boton(744, 68, 'Cancelar', ac.cancelar, { tono: 'oscuro' })] });
    return { nodo: n, cuenta: (seg, p) => { num.textContent = String(Math.max(1, 3 - seg)); aro.pinta(p); } };
  };

  /** 9-5. Aceptar hablando, con el micrófono ya permitido. */
  P.terminosVoz = function ({ cambio, grande }, ac = {}) {
    const aro = O.aroQueOye({ r: 72, w: 12, pr: 10, pd: 0, h: 14 });
    const abajo = estado(652, 17, '¿Primero lo oyes otra vez? Di «léemelo».', 1), p = par(744, ac, grande);
    const r = devuelve('terminos-voz', { cab: cab(cambio ? 'Términos nuevos' : 'Antes de empezar', !cambio), cuerpo: [O.maqueta.centrado(206, 72, aro), T(352, 27, 'Para aceptar, di la frase completa', { p: 500, lh: 34, n: 2, tag: 'h2' }),
      N(408, 92, h('div', { class: 'ob-tm-frase' }, span(21, `«${FRASE}»`, { p: 500, lh: 28 }))), T(536, 18, 'Para no aceptar, di «ahora no».'),
      T(576, 17, 'Con «sí», «dale» o silencio no se acepta nada. Te lo pregunto otra vez.', { c: 'gris', lh: 24, n: 2 }), abajo], pie: [p] }, abajo, p);
    return Object.assign(r, { nivel: x => aro.nivel(x) });
  };

  /** El botón ámbar de pedir ayuda: funciona sin aceptar, sin contactos y sin internet. */
  function ayuda(y, alto, z, al) {
    const b = boton(y, alto, 'Pedir ayuda', al, { ico: 'tel', z, p: 600 }); b.el.classList.add('ob-tm-ayuda'); return b;
  }
  /** 9-6. Si no acepta. */
  P.terminosNo = function (_, ac = {}) {
    const caja = (y, t, n) => N(y, 128, h('div', { class: 'ob-pu-caja ob-tm-caja' }, span(18, t, { p: 500 }), span(16, n, { c: 'gris', lh: 22 })));
    const chico = (txt, al, alto = 48, z = 15.5) => { const b = h('button', { type: 'button', class: 'ob-boton ob-tarjeta', onclick: al || nada }, h('span', {}, txt)); b.style.minHeight = alto + 'px'; letra(b, z); return b; };
    const enlace = (txt, al) => { const b = h('button', { type: 'button', class: 'ob-enlace ob-tm-enlace', onclick: al || nada }, txt); letra(b, 15); return b; };
    return { nodo: pantalla('terminos-no', { cab: cab('Sin aceptar'), cuerpo: [T(124, 28, 'Esto sigue funcionando', { p: 500, tag: 'h2' }), ...marcas(168, ['Pedir ayuda, con tus contactos', 'Llamar y abrir tus apps', 'Recordatorios y alarmas'], 36, 17),
      caja(276, 'Esperan a que aceptes', 'Conversar, y todo lo que usa internet o tu cuenta desde Nexa.'), caja(416, 'No cambia nada de lo tuyo', 'Tu cuenta, tus Lurs, tu saldo y tu plan. Para pedir tus datos, tu saldo o el cierre, escríbenos.'),
      N(556, 48, h('div', { class: 'ob-dos' }, chico('Escribir a Lurveta', ac.escribir), chico('Ver los Términos', ac.ver)))],
    pie: [ayuda(616, 84, 26, ac.ayuda), N(708, 40, h('div', { class: 'ob-dos ob-tm-enlaces' }, enlace('Usar solo lo del teléfono', ac.solo || ac.seguir), enlace('Cerrar sesión', ac.salir))), boton(760, 68, 'Seguir así', ac.seguir, { tono: 'oscuro' })] }) };
  };

  /** 9-7. Sin internet: no se guarda ni se da por aceptado. */
  P.terminosSinRed = function (_, ac = {}) {
    const R = 80, lienzo = O.aro({ r: R, w: 1, a: 0, h: 0, pr: 0 }); lienzo.nodo.replaceChildren(
      s('circle', { cx: R, cy: R, r: R, fill: 'none', stroke: COLOR.crema, 'stroke-width': 14, 'stroke-dasharray': '0.1 31.4', 'stroke-linecap': 'round', opacity: .55 }), s('circle', { cx: R, cy: R, r: 13, fill: COLOR.ambar }));
    return { nodo: pantalla('terminos-sin-red', { cab: cab('Sin internet'), cuerpo: [O.maqueta.centrado(216, R, lienzo), T(362, 28, 'Todavía no has aceptado', { p: 500, tag: 'h2' }),
      T(398, 18, 'Sin internet no puedo guardar tu respuesta. Cuando vuelva, te lo pregunto otra vez: no acepto por ti.', { c: 'gris', lh: 25, n: 3 }), T(502, 17, 'Mientras, esto sigue', { p: 500, c: 'gris' }),
      ...marcas(538, ['Pedir ayuda', 'Llamar y abrir tus apps', 'Recordatorios y alarmas'], 34, 17.5)],
    pie: [ayuda(648, 84, 25, ac.ayuda), O.maqueta.dos(744, 68, { txt: 'Probar otra vez', al: ac.otra }, { txt: 'Seguir así', al: ac.seguir })] }) };
  };

  /** Un documento, dentro de la app: «Volver» y «Léemelo». parrafos: textos; «# » marca un título y «• » un renglón de lista. */
  P.terminosDoc = function ({ titulo, parrafos = null }, ac = {}) {
    const caja = h('div', { class: 'ob-tm-texto', tabindex: 0, 'aria-label': titulo });
    const pon = l => {
      caja.replaceChildren();
      if (!l) return caja.append(span(17, 'Lo estoy trayendo…', { c: 'gris' }));
      if (!l.length) return caja.append(span(17, 'No pude traerlo. Revisa tu internet y vuelve a intentarlo.', { c: 'gris', lh: 24 }));
      for (const t of l) caja.append(t.startsWith('# ') ? linea(19, t.slice(2), { p: 600, tag: 'h3', lh: 26 }) : linea(16, t, { tag: 'p', lh: 24, c: t.startsWith('• ') ? 'gris' : 'crema' }));
    };
    pon(parrafos);
    const n = pantalla('terminos-doc', { cab: cab(titulo), cuerpo: [N(96, 620, caja)], pie: [O.maqueta.dos(744, 68, { txt: 'Volver', al: ac.volver }, { txt: 'Léemelo', al: ac.leer })] });
    return { nodo: n, pon };
  };

  // ── Lo que Nexa dice y entiende (sin DOM: se prueba con Node) ─────────────────────────────────────────────
  const llano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** Lo que se dijo en la pantalla: 'acepto' solo con la frase entera (edad y aceptar); 'no'; 'leer'; o null (no se entendió: no acepta nada). */
  function entiende(t) {
    const l = llano(t).replace(/\bdieciocho\b/g, '18');
    if (!l) return null;
    if (/^(?:(?:no|nexa) )*(?:lee(?:me)?lo|leemelos|leelos|lee(?:me)? los terminos|otra vez|repite(?:lo)?|repitelo)(?: otra vez)?$/.test(l)) return 'leer';
    if (/\b(?:acepta(?:lo|los)?|aceptalos|toca|toques|oprime|presiona|dale)\b.*\b(?:por mi|acepto|tu|tú)\b|\bpor mi\b/.test(l) && !/^(?:(?:si|nexa|yo) )*(?:tengo 18|acepto los terminos y la privacidad y tengo 18)/.test(l)) return 'tuya';   // «Nexa, acepta por mí»: eso lo decide la persona
    if (/\b(?:no|nunca|tampoco|todavia|despues|cancela|cancelar)\b/.test(l)) return 'no';      // primero la negación: «ahora no», «no acepto»
    if (/^(?:(?:si|nexa|yo) )*(?:tengo 18 anos o mas y acepto los terminos y la privacidad|acepto los terminos y la privacidad y tengo 18 anos o mas)$/.test(l)) return 'acepto';   // los dos órdenes, nunca a medias
    return null;
  }
  const lista = l => l.map(x => x.replace(/^[#•] /, '')).join('. ').replace(/\.\./g, '.');
  O.terminos = {
    entiende, llano, FRASE, PREG,
    di: {
      primera: 'Hola, soy Nexa. Te ayudo a usar tu celular hablando. Hago solo lo que me pides, y te leo un mensaje antes de enviarlo. Esto es una beta y puedo fallar. Lo que conversas lo procesa Groq, una empresa de inteligencia artificial, y queda en tu cuenta hasta 30 días. No guardo tu voz. Es para mayores de 18 años.',
      cambio: 'Cambiaron los Términos y la Privacidad. Uno: Nexa está en beta, puede fallar y se puede cerrar. Dos: los planes tienen precios nuevos en dólares; tus Lurs y tu saldo no cambian. Tres: lo que conversas lo procesa Groq, ya no Anthropic, y queda hasta 30 días. Es para mayores de 18 años.',
      pregunta: `${PREG}`,
      tecla: 'Para decir que sí a las dos cosas, mantén oprimido el botón de subir volumen por 3 segundos. Para no aceptar, el de bajar. Si no haces nada, no aceptas nada.',
      frase: `Si es así, di la frase completa: ${FRASE.toLowerCase().replace('términos', 'Términos').replace('privacidad', 'Privacidad')}. Si no, di: ahora no.`,
      resumen: l => lista(l || []),
      documento: l => lista(l || []),
      oprime: 'Vas a decir que tienes 18 años o más, y que aceptas. Suelta para cancelar.',
      oprimeNo: 'Vas a decir que no por ahora. Suelta para cancelar.',
      listo: 'Listo, aceptaste los Términos y la Privacidad. Los encuentras en Ajustes.',
      noEntendi: 'No te entendí. No has aceptado nada.',
      tuya: 'Esto lo aceptas tú.',
      no: 'Está bien. Tu cuenta, tus Lurs y tu saldo ganado quedan iguales. Sin aceptar no puedo usar Lurveta ni la inteligencia artificial. Esto sigue funcionando: pedir ayuda, llamar y abrir tus apps, recordatorios y alarmas.',
      sinRed: 'Todavía no has aceptado. Sin internet no puedo guardar tu respuesta. Cuando vuelva, te lo pregunto otra vez: no acepto por ti. Mientras, pedir ayuda, llamar y abrir tus apps, y los recordatorios siguen.',
      guardando: 'Guardando tu respuesta',
      noGuardo: 'No pude guardarlo. No has aceptado todavía.',
      cambiaron: 'Los documentos acaban de cambiar. Te los muestro otra vez.',
      falta: 'Para eso falta que aceptes los Términos. Ábreme y te los leo.',
      volumen: 'Sube el volumen para oírme',
    },
  };
})(globalThis.Orbita);
