/**
 * Órbita · recordatorios y citas. El aro se vuelve un reloj de doce horas y el punto se pone en la hora.
 *
 * O.recordatorio no toca el DOM (se prueba con Node): horas, lo que se va oyendo separado en piezas y lo que Nexa dice en voz alta.
 * O.pantallas.rec… son las pantallas. Reciben datos y acciones: guardar, sonar, repetir y revivir tras reiniciar es de la app.
 * Datos de cada pantalla: pruebas/orbita/RECORDATORIOS.md
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita, { modulo } = O;
  const dos2 = n => String(n).padStart(2, '0');

  // ── Horas ─────────────────────────────────────────────────────────────────────────────────────
  /** Dónde queda una hora en el aro: las 12 arriba, las 3 a la derecha. */
  const angulo = (hora, minuto = 0) => -90 + (hora % 12 + minuto / 60) * 30;
  /** La vuelta de `angulo`, de cinco en cinco minutos → minutos desde las 12 (0 a 715). */
  const deAngulo = (g, paso = 5) => modulo(Math.round((g + 90) * 2 / paso) * paso, 720);
  const doce = h => h % 12 || 12;
  const momento = h => h < 5 ? 'de la madrugada' : h < 12 ? 'de la mañana' : h === 12 ? 'del mediodía' : h < 19 ? 'de la tarde' : 'de la noche';
  const reloj = (h, m = 0) => `${doce(h)}:${dos2(m)}`;
  const corta = (h, m = 0) => `${reloj(h, m)} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  /** Para leer en voz alta: «las 3 de la tarde», «la 1 y 5 de la tarde», «las 10 y 30 de la mañana». */
  const dicha = (h, m = 0, conMomento = true) => `${doce(h) === 1 ? 'la' : 'las'} ${doce(h)}${m ? ' y ' + m : ''}${conMomento ? ' ' + momento(h) : ''}`;
  /** «media hora», «1 hora», «40 min»… `larga` escribe «minutos». */
  function rato(min, larga) { min = Math.max(1, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; if (min >= 2880) return `${Math.round(min / 1440)} días`; if (!h) return `${m} ${larga ? (m === 1 ? 'minuto' : 'minutos') : 'min'}`; return `${h} ${larga || !m ? (h === 1 ? 'hora' : 'horas') : 'h'}${m ? (larga ? ` y ${m} ${m === 1 ? 'minuto' : 'minutos'}` : ` ${m} min`) : ''}`; }

  // ── Lo que se va oyendo ───────────────────────────────────────────────────────────────────────
  const DIAS = 'pasado mañana|hoy|mañana|esta (?:tarde|noche)|(?:el |este )?(?:próximo )?(?:lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)|todos los días|cada día';
  const HORA = '\\d{1,2}(?::\\d{2})?(?:\\s+(?:y\\s+(?:media|cuarto|\\d{1,2})|en punto))?(?:\\s+de\\s+la\\s+(?:mañana|tarde|noche|madrugada)|\\s*[ap]\\.?\\s?m\\b\\.?)?';
  const TROZOS = new RegExp(`(?<dia>(?<![\\p{L}])(?:para\\s+)?(?:${DIAS})(?![\\p{L}]))|(?<al>(?<![\\p{L}])a\\s+las?)\\s+(?<hora>${HORA})(?![\\p{L}\\d])|(?<union>(?<![\\p{L}])(?:recu[eé]rdamelo|recu[eé]rdame(?:\\s+que)?|av[ií]same(?:\\s+(?:que|para))?|acu[eé]rdame(?:\\s+(?:que|de))?|tengo\\s+que|debo|tengo(?=\\s+(?:una\\s+)?(?:cita|reuni[oó]n)))(?![\\p{L}]))`, 'giu');
  const ES = /recu[eé]rda|av[ií]same|acu[eé]rdame|\btengo (?:que|una cita|cita|una reuni[oó]n|reuni[oó]n)\b/i;
  /** «Dile a Tomás que tengo que salir a las 3» es un mensaje, no un recordatorio. */
  const OTRA = /^(?:escr[ií]be|m[aá]nda|env[ií]a|dile|ll[aá]ma|m[aá]rca|abre|busca|publica)/i;
  /** «mañana a las 3 tengo que entregar una tarea, recuérdamelo» → renglones con piezas. null si no es un recordatorio. */
  function partes(oido) {
    const t = String(oido || '').replace(/\s+/g, ' ').trim();
    if (!ES.test(t) || (OTRA.test(t) && !/recu[eé]rdamelo/i.test(t))) return null;
    const filas = [], cuando = []; let fin = 0, sitio = -1;
    const suelto = x => { x = x.replace(/^[\s,.;]+|[\s,;.]+$/g, '').replace(/^(?:y|es)\s+/i, ''); if (x) filas.push([{ p: x }]); };
    const enCuando = (...x) => { if (sitio < 0) { sitio = filas.length; filas.push(cuando); } cuando.push(...x); };
    for (const m of t.matchAll(TROZOS)) {
      suelto(t.slice(fin, m.index)); fin = m.index + m[0].length;
      const g = m.groups;
      if (g.dia) enCuando({ p: mayus(g.dia.replace(/^para\s+/i, '')) }); else if (g.hora) enCuando(g.al.toLowerCase(), { p: g.hora }); else filas.push([filas.length ? g.union.toLowerCase() : mayus(g.union)]);
    }
    suelto(t.slice(fin));
    return filas;
  }
  const mayus = x => x.charAt(0).toUpperCase() + x.slice(1), minus = x => x.charAt(0).toLowerCase() + x.slice(1);

  // ── Lo que Nexa dice ──────────────────────────────────────────────────────────────────────────
  const di = {
    guardado: d => d.cita
      ? `Anoté ${minus(d.texto)} ${minus(d.dia)} a ${dicha(d.hora, d.minuto)}.${d.antes ? ` Te aviso ${rato(d.antes, true).replace(/^1 hora/, 'una hora')} antes y otra vez a la hora.` : ''}`
      : `Listo. ${d.dia} a ${dicha(d.hora, d.minuto)} te recuerdo ${minus(d.texto)}.`,
    falta: d => d.pregunta || `¿A qué hora te aviso${d.dia ? ' ' + minus(d.dia) : ''}?`,
    suena: d => `${d.nombre ? d.nombre + ', son' : 'Son'} ${dicha(d.hora, d.minuto, false)}. ${d.antes ? `En ${rato(d.antes, true).replace(/^1 hora/, 'una hora')} tienes: ${minus(d.texto)}` : `Tienes que ${minus(d.texto)}`}. Di listo, o en 10 minutos.`.replace(/\bson la /i, x => x[0] === 'S' ? 'Es la ' : 'es la '),
    paso: d => `Se te pasó uno: ${minus(d.texto)}, a ${dicha(d.hora, d.minuto, false)}. ¿Ya lo hiciste?`,
    lista: d => { const l = d.dias.flatMap(x => x.items.map(i => `${x.dia} a ${dicha(i.hora, i.minuto)}, ${minus(i.texto)}`)); return !l.length ? 'No tienes nada pendiente.' : `Tienes ${l.length === 1 ? 'uno' : l.length}. ${l.join('. ')}.`; },
    borrado: d => `Borré ${minus(d.texto)}. Si fue sin querer, di deshacer.`
  };
  O.recordatorio = { angulo, deAngulo, momento, reloj, corta, dicha, rato, partes, di };
  if (!O.h || !O.pantallas) return;   // en las pruebas sin navegador no hay pantallas

  const { h, s, icono, COLOR, polar, arco, r2 } = O, P = O.pantallas, { T, N, letra, columna, boton, dos, centrado, linea, cabecera, pantalla } = O.maqueta, nada = () => {};
  const trazo = (c, w) => s('path', { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' });
  const disco = (n, x, y, r) => { n.setAttribute('cx', r2(x)); n.setAttribute('cy', r2(y)); n.setAttribute('r', r2(r)); };

  // ── El aro, de reloj ──────────────────────────────────────────────────────────────────────────
  function marcasDeHora(r, w, larga = 20) {
    let fuertes = '', suaves = '';
    for (let i = 0; i < 12; i++) { const g = i * 30 - 90, p = polar(r, r, r + w / 2 + 9, g), q = polar(r, r, r + w / 2 + (i % 3 ? 14 : larga), g), d = `M${r2(p[0])} ${r2(p[1])}L${r2(q[0])} ${r2(q[1])}`; if (i % 3) suaves += d; else fuertes += d; }
    const a = trazo(COLOR.crema, 3.2), b = trazo(COLOR.apagado, 3.2); a.setAttribute('d', fuertes); b.setAttribute('d', suaves);
    return [b, a];
  }
  /** Reloj con el punto en la hora. `antes`: minutos del aviso previo; ese tramo va en ámbar suave con un punto pequeño. */
  O.aroReloj = function ({ r, w, hora, minuto = 0, antes = 0, hueco = 9, pr = w * .8, cerrado = false }) {
    const a = O.aro({ r, w, a: angulo(hora, minuto), h: cerrado ? 0 : hueco, pr: cerrado ? 0 : pr });
    a.nodo.prepend(...marcasDeHora(r, w));
    if (antes) {
      const g = a.est.a, b = g - Math.min(300, antes / 2), tramo = trazo(COLOR.ambar, w), chico = s('circle', { fill: COLOR.ambar }), [aro, punto] = [...a.nodo.children].slice(-2);
      aro.setAttribute('d', arco(r, r, r, g + 8, b + 354)); tramo.setAttribute('d', arco(r, r, r, b + 5.5, g - 8)); tramo.setAttribute('opacity', .32);
      const p = polar(r, r, r, b); disco(chico, p[0], p[1], w * .4); a.nodo.insertBefore(tramo, punto); a.nodo.insertBefore(chico, punto);
    }
    return a;
  };
  /** Está sonando: el punto tiembla en su hora y el aro echa ondas. */
  O.aroSuena = function ({ r, w, hora, minuto }) {
    const g = angulo(hora, minuto), a = O.aro({ r, w, a: g, h: 9, pr: 16 }), ondas = [0, 1, 2].map(() => s('circle', { cx: r, cy: r, fill: 'none', stroke: COLOR.ambar, 'stroke-width': 2 }));
    a.nodo.prepend(...ondas, s('circle', { cx: r, cy: r, r, fill: COLOR.fondo }));
    const cuadro = (t, tiembla = 1) => { ondas.forEach((o, i) => { const u = (t * .5 + i / 3) % 1; o.setAttribute('r', r2(r + u * 90)); o.setAttribute('opacity', r2((1 - u) * .5)); }); a.pinta({ a: g + Math.sin(t * 22) * 3 * tiembla }); };
    cuadro(.6, 0);
    if (!O.quieto()) O.alPaso(a.nodo, t => cuadro(t));
    return a;
  };
  const lienzo = r => { const a = O.aro({ r, w: 1, a: 0, h: 0, pr: 0 }); a.nodo.replaceChildren(); return a.nodo; };
  /** Borrado: queda la huella del aro y el punto se va al centro. */
  function aroBorrado(r) {
    const n = lienzo(r); let d = '';
    for (let i = 0; i < 24; i++) { const p = polar(r, r, r, i * 15 - 90); d += `M${r2(p[0])} ${r2(p[1])}h.01`; }
    const x = trazo(COLOR.apagado, 5); x.setAttribute('d', d); n.append(x, s('circle', { cx: r, cy: r, r: 12, fill: COLOR.ambar })); return { nodo: n };
  }
  /** Se pasó: el aro sigue abierto en esa hora y el punto quedó por fuera. */
  function aroPasado(r, w, hora, minuto) {
    const n = lienzo(r), g = angulo(hora, minuto), aro = trazo(COLOR.crema, w), punto = s('circle', { fill: COLOR.ambar }), p = polar(r, r, r + 40, g + 14);
    aro.setAttribute('d', arco(r, r, r, g + 24, g + 336)); disco(punto, p[0], p[1], 13); n.append(...marcasDeHora(r, w), aro, punto); return { nodo: n };
  }

  // ── Las pantallas ─────────────────────────────────────────────────────────────────────────────
  /** Un renglón de piezas: textos sueltos y { p, al, falta }. */
  function renglon(y, z, alto, ...x) {
    const f = h('div', { class: 'ob-orden-f ob-rec-f' }, x.filter(Boolean).map(q => { if (typeof q === 'string') { const t = h('span', { class: 'ob-suelta' }, q); t.style.fontWeight = 'calc(500 + var(--peso, 0))'; return t; } const p = O.pieza(q.p, { estado: q.falta ? 'falta' : '', alTocar: q.al }); p.style.minHeight = alto + 'px'; p.style.borderRadius = alto / 2 + 'px'; p.style.padding = `4px ${r2(alto * .36)}px`; return p; }));
    return N(y - alto / 2, alto, letra(f, z));
  }
  /** El hilo de la izquierda: un trozo de una órbita enorme con un aro por fila, que sigue al desplazamiento. nudos: [{ fila, g }] */
  function hilo(n, curva, nudos, { desde = 122, dy = 24, radio = 15 } = {}) {
    const r = 2400, cx = -2356;
    const dibuja = () => {
      const H = n.clientHeight; if (!H || !nudos.length) return;
      const cy = 430 / O.MARCO.alto * H, en = q => cx + Math.sqrt(Math.max(0, r * r - (q - cy) ** 2)), m = n.getBoundingClientRect(), arriba = desde / O.MARCO.alto * H, pie = n.querySelector('.ob-pie').getBoundingClientRect().top - m.top;
      let ult = arriba;
      for (const x of nudos) { const q = x.fila.getBoundingClientRect().top - m.top + dy; x.g.nodo.setAttribute('x', r2(en(q) - radio)); x.g.nodo.setAttribute('y', r2(q - radio)); x.g.nodo.setAttribute('opacity', q < arriba - 24 || q > pie - 10 ? 0 : 1); ult = Math.max(ult, Math.min(q + 22, pie - 8)); }
      curva.setAttribute('d', `M${r2(en(arriba))} ${r2(arriba)}A${r} ${r} 0 0 1 ${r2(en(ult))} ${r2(ult)}`);
    };
    n.addEventListener('scroll', dibuja, { passive: true }); new ResizeObserver(dibuja).observe(n);
    return dibuja;
  }
  Object.assign(O.maqueta, { renglon, hilo, marcasDeHora });
  const al = (ac, cual) => () => (ac.cambiar || nada)(cual);

  /**
   * Quedó guardado. Con `antes` (minutos) es una cita con aviso previo.
   * d: { dia: 'Mañana', hora, minuto, texto, antes?, cita?, nota? } · ac: { bien, borrar, cambiar('dia'|'hora'|'texto'|'antes') }
   */
  const contraria = h => h >= 12 ? 'de la mañana' : h < 7 ? 'de la tarde' : 'de la noche';
  P.recGuardado = function (d, ac = {}) {
    if (d.piezas && d.piezas.length) return guardadoCada(d, ac);
    const { dia, hora, minuto = 0, texto, antes = 0, cita = !!antes } = d, aro = O.aroReloj({ r: 112, w: 17, hora, minuto, antes });
    const cuando = [{ p: dia, al: al(ac, 'dia') }, doce(hora) === 1 ? 'a la' : 'a las', { p: minuto ? reloj(hora, minuto) : corta(hora).replace(':00', ''), al: al(ac, 'hora') }], y = antes ? 442 : 466, paso = antes ? 66 : 68;
    const nota = d.nota || (antes ? 'El punto pequeño es el aviso y el grande, la cita. Te aviso en los dos.' : `Entendí las ${doce(hora)} ${momento(hora)}. Si era otra hora, toca la pieza o di «a las ${doce(hora)} ${contraria(hora)}».`.replace(/las 1 /g, 'la 1 '));
    return { nodo: pantalla('rec-guardado', { cab: cabecera(cita ? 'Cita guardada' : 'Te lo recuerdo', ac), cuerpo: [centrado(266, 112, aro, linea(50, reloj(hora, minuto), { p: 500, centro: true, lh: 50 }), linea(18, momento(hora), { c: 'gris', centro: true })), renglon(y, 28, 54, ...cuando), renglon(y + paso, 28, 54, { p: texto, al: al(ac, 'texto') }), antes ? renglon(574, 24, 48, 'Te aviso', { p: rato(antes, true) + ' antes', al: al(ac, 'antes') }) : null, T(antes ? 640 : 606, 18, nota, { c: 'gris', lh: 26, n: 2 })], pie: [dos(744, 68, { txt: 'Así está bien', al: ac.bien }, { txt: cita ? 'Borrarla' : 'Borrarlo', al: ac.borrar })] }), aro };
  };
  /** Las piezas de «Cada mes, el 24» que manda el teléfono: ['p' se toca | 't' texto | 'f' falta, texto] */
  const enPiezas = (l, ac) => l.map(([k, t]) => k === 't' ? t : { p: t, falta: k === 'f', al: k === 'p' ? al(ac, 'dia') : null });
  /** Lámina 10-1: lo que se repite. d: { piezas, hora, minuto, texto, pago, sinHora?, corrido?, nota?, voz? }. Con `voz` va la franja que muestra que escucha, y lo de arriba sube para que la nota se lea entera. */
  function guardadoCada(d, ac) {
    const { hora, minuto = 0, texto, voz } = d, y = voz ? [230, 428, 490, 552, 606] : [250, 460, 528, 596, 656], aro = O.aroReloj({ r: 104, w: 16, hora, minuto }), cual = `${doce(hora)}${minuto ? ':' + dos2(minuto) : ''}`;
    const nota = d.sinHora ? `No me dijiste la hora y puse las ${cual}. Toca la pieza o di «mejor a las 8».` : d.nota || (d.pago ? 'Pagas tú: yo solo te lo recuerdo. Con «ya lo pagué» vuelve la próxima vez.' : 'Con «listo» vuelve la próxima vez. Para dejarlo, di «bórralo».');
    return { nodo: pantalla('rec-guardado', { cab: cabecera('Te lo recuerdo', ac), cuerpo: [centrado(y[0], 104, aro, linea(50, reloj(hora, minuto), { p: 500, centro: true, lh: 50 }), linea(18, momento(hora), { c: 'gris', centro: true })), renglon(y[1], 27, 54, ...enPiezas(d.piezas, ac)),
      renglon(y[2], 27, 54, `${d.corrido ? 'el próximo, ' : ''}a ${doce(hora) === 1 ? 'la' : 'las'}`, { p: corta(hora, minuto).replace(':00', '').replace('12 p. m.', '12 m.'), al: al(ac, 'hora') }), renglon(y[3], 27, 54, { p: texto, al: al(ac, 'texto') }), T(y[4], 17, nota, { c: 'gris', lh: 25, n: 2 })],
      pie: [dos(744, 68, { txt: 'Así está bien', al: ac.bien }, { txt: 'Borrarlo', al: ac.borrar })] }), aro, callada: !voz };
  }
  /** Lo que se ofrece cuando falta el día de lo que se repite (lámina 10-2). Lo que va en `di` es lo que se responde. */
  P.CADA = {
    mes: { pregunta: '¿Qué día del mes?', boton: 'Decir el día', opciones: [{ txt: 'El primero', nota: 'cada mes', di: 'el primero' }, { txt: 'El 15 y el 30', nota: 'quincena', di: 'el 15 y el 30' }, { txt: 'El último día', nota: '28, 30 o 31', di: 'el último día' }] },
    semana: { pregunta: '¿Qué día es?', boton: 'Decir el día', opciones: [{ txt: 'Los lunes', nota: 'cada semana', di: 'los lunes' }, { txt: 'Los viernes', nota: 'cada semana', di: 'los viernes' }, { txt: 'De lunes a viernes', nota: 'cinco días', di: 'de lunes a viernes' }] },
    anio: { pregunta: '¿Qué día y mes?', boton: 'Decir la fecha', opciones: [] },
    '?': { pregunta: '¿Cada cuánto?', boton: 'Decir cada cuánto', opciones: [{ txt: 'Cada día', di: 'cada día' }, { txt: 'Cada semana', di: 'cada semana' }, { txt: 'Cada mes', di: 'cada mes' }] }
  };
  P.CADA.meses = Object.assign({}, P.CADA.mes, { opciones: [P.CADA.mes.opciones[0], { txt: 'El 15', nota: 'a mitad de mes', di: 'el 15' }, P.CADA.mes.opciones[2]].map(o => o.nota === 'cada mes' ? Object.assign({}, o, { nota: 'al empezar' }) : o) });
  P.HORAS = [{ txt: 'En la mañana', hora: 8 }, { txt: 'A mediodía', hora: 12 }, { txt: 'En la tarde', hora: 18 }];
  /** Falta la hora, o no se sabe si es de la mañana o de la noche: `opciones` lleva las que haya que ofrecer. ac: { elegir(opción), hablar, cambiar } */
  P.recFalta = function ({ dia, texto, pregunta = '¿A qué hora?', hueco = '¿a qué hora?', opciones = P.HORAS, piezas = null, boton: dice = 'Decir la hora', voz = false }, ac = {}) {
    if (piezas) {
      const aro = O.aroReloj({ r: 104, w: 16, hora: 0, cerrado: true }), q = linea(30, pregunta, { p: 500, centro: true, lh: 36 }); q.style.maxWidth = '150px';
      const filas = opciones.map((o, i) => { const b = h('button', { type: 'button', class: 'ob-boton ob-tarjeta ob-rec-op', onclick: () => (ac.elegir || nada)(o) }, h('span', {}, o.txt), o.nota ? linea(16, o.nota, { c: 'gris', tag: 'span' }) : null); letra(b, 18); b.style.minHeight = '52px'; return N(530 + i * 61, 52, b); });
      return { nodo: pantalla('rec-falta', { cab: cabecera('Me falta un dato', ac), cuerpo: [centrado(250, 104, aro, q), renglon(414, 24, 48, ...enPiezas(piezas, ac)), renglon(475, 24, 48, { p: texto, al: al(ac, 'texto') }), ...filas], pie: [boton(744, 68, dice, ac.hablar, { tono: 'claro', ico: 'mic' })] }), callada: !voz, di: dice.replace(/^Decir/, 'Di') };
    }
    const aro = O.aroReloj({ r: 96, w: 16, hora: 0, cerrado: true }), q = linea(32, pregunta, { p: 500, centro: true, lh: 36 }); q.style.maxWidth = '140px';
    const filas = opciones.map((o, i) => { const b = h('button', { type: 'button', class: 'ob-boton ob-tarjeta ob-rec-op', onclick: () => (ac.elegir || nada)(o) }, h('span', {}, o.txt), linea(18, o.nota || corta(o.hora, o.minuto).replace(':00', '').replace('12 p. m.', '12 m.'), { c: 'gris', tag: 'span' })); letra(b, 19); b.style.minHeight = '54px'; return N(532 + i * 62, 54, b); });
    return { nodo: pantalla('rec-falta', { cab: cabecera('Me falta un dato', ac), cuerpo: [centrado(250, 96, aro, q), renglon(414, 24, 48, dia && { p: dia, al: al(ac, 'dia') }, { p: hueco, falta: true }), renglon(476, 24, 48, { p: texto, al: al(ac, 'texto') }), ...filas], pie: [boton(744, 68, 'Decir la hora', ac.hablar, { tono: 'claro', ico: 'mic' })] }) };
  };
  /** Cambiar la hora: el punto se arrastra por el aro. Con teclado o lector de pantalla es un control deslizante. ac: { guardar(hora, minuto), cancelar } */
  P.recHora = function ({ hora, minuto = 0, texto, dia }, ac = {}) {
    const R = 150, W = 24; let min = (hora % 12) * 60 + minuto, tarde = hora >= 12;
    const aro = O.aroReloj({ r: R, w: W, hora, minuto, hueco: 10, pr: 21 }), halo = s('circle', { r: 31, fill: 'none', stroke: COLOR.ambar, 'stroke-width': 2, opacity: .5 }); aro.nodo.append(halo); aro.libre = .62;   // el centro libre, sin los números 12, 3, 6 y 9
    for (const k of [12, 3, 6, 9]) { const p = polar(R, R, 114, angulo(k)), x = s('text', { x: r2(p[0]), y: r2(p[1] + 7), 'text-anchor': 'middle', class: 'ob-rec-num' }); x.textContent = k; aro.nodo.append(x); }
    const num = linea(58, '', { p: 500, centro: true, lh: 58 }), rango = h('input', { type: 'range', min: 0, max: 715, step: 5, class: 'ob-rec-rango', 'aria-label': 'Hora' });
    const h24 = () => Math.floor(min / 60) + (tarde ? 12 : 0), caja = centrado(334, R, aro, num);
    const lados = ['a. m.', 'p. m.'].map((t, i) => h('button', { type: 'button', role: 'radio', 'aria-label': i ? 'De la tarde o la noche' : 'De la mañana', onclick: () => { tarde = !!i; pinta(); } }, t));
    function pinta() {
      const g = angulo(min / 60), p = polar(R, R, R, g); aro.pinta({ a: g }); halo.setAttribute('cx', r2(p[0])); halo.setAttribute('cy', r2(p[1]));
      num.textContent = reloj(h24(), min % 60); if (+rango.value !== min) rango.value = min;
      rango.setAttribute('aria-valuetext', dicha(h24(), min % 60)); lados.forEach((b, i) => b.setAttribute('aria-checked', String(tarde === !!i)));
    }
    rango.addEventListener('input', () => { min = +rango.value; pinta(); });
    const pone = e => { const c = aro.nodo.getBoundingClientRect(), x = e.clientX - c.left - c.width / 2, y = e.clientY - c.top - c.height / 2; if (Math.hypot(x, y) < c.width * .12) return; const n = deAngulo(Math.atan2(y, x) * 180 / Math.PI); if (n === min) return; if (Math.abs(n - min) > 360) tarde = !tarde; min = n; pinta(); if (n % 60 === 0 && O.senal) O.senal('paso', { sonido: false }); };   // al pasar por las 12 cambia de mitad del día
    let dedo = null;
    caja.el.classList.add('ob-rec-giro');
    caja.el.addEventListener('pointerdown', e => {
      if (e.button) return;
      const c = aro.nodo.getBoundingClientRect(), d = Math.hypot(e.clientX - c.left - c.width / 2, e.clientY - c.top - c.height / 2) / (c.width / 2);
      if (d < .62) return;   // el centro no gira nada: evita cambiar la hora al rozar los números
      const antes = tarde; dedo = e.pointerId; try { caja.el.setPointerCapture(dedo); } catch (_) { /* puntero sintético */ } pone(e); tarde = antes; pinta();   // tocar un punto lejano no cambia de mitad del día
    });
    caja.el.addEventListener('pointermove', e => { if (e.pointerId === dedo) pone(e); });
    for (const ev of ['pointerup', 'pointercancel']) caja.el.addEventListener(ev, e => { if (e.pointerId === dedo) dedo = null; });
    caja.el.append(rango); pinta();
    return { nodo: pantalla('rec-hora', { cab: cabecera('Cambiar la hora', ac), cuerpo: [T(132, 17, 'Arrastra el punto o di la hora', { c: 'gris' }), caja, N(554, 58, h('div', { class: 'ob-rec-lados', role: 'radiogroup', 'aria-label': 'Mitad del día' }, lados)), T(652, 18, `«${texto}», ${minus(dia)}`, { c: 'gris', centro: true })], pie: [dos(744, 68, { txt: 'Guardar', al: () => (ac.guardar || nada)(h24(), min % 60) }, { txt: 'Cancelar', al: ac.cancelar })] }), aro, get hora() { return [h24(), min % 60]; } };
  };
  /**
   * Lámina 10-4: «¿qué pagos tengo?». Cada fila: { id, dia: '24', texto, sub }. Nexa no sabe los valores ni paga.
   * d: { titulo, queda, sinDecir, pagados, otros } · ac: { pagado(fila), abrir(fila), leer, nuevo }
   */
  P.recPagos = function ({ titulo = 'Tus pagos', queda = [], sinDecir = [], pagados = [], otros = [], voz = false }, ac = {}) {
    const items = []; let y = 130;
    const grupo = (nombre, filas, clase, fin) => {
      if (!filas.length) return;
      items.push(T(y, 17, nombre, { p: 500, c: 'ambar', tag: 'h2' })); y += 18;
      for (const f of filas) {
        const datos = h('button', { type: 'button', class: 'ob-pago-b', onclick: () => (ac.abrir || nada)(f) }, linea(26, f.dia, { p: 500, centro: true, tag: 'span' }), h('i', { 'aria-hidden': 'true' }), h('span', {}, linea(20, f.texto, { p: 500, tag: 'span', lh: 24 }), linea(15, f.sub, { c: 'gris', tag: 'span', lh: 24 })));
        items.push(N(y, 78, h('div', { class: 'ob-pago' + clase }, datos, fin ? fin(f) : null))); y += 88;
      }
      y += 36;
    };
    grupo('Te queda', queda, '');
    grupo('No me has dicho si ya', sinDecir, '', f => { const b = h('button', { type: 'button', class: 'ob-pago-ya ob-c-ambar', 'aria-label': `Ya pagué ${f.texto}`, onclick: () => (ac.pagado || nada)(f) }, 'Ya lo pagué'); return letra(b, 16); });
    grupo('Pagados', pagados, ' ob-pago-si', () => h('b', { role: 'img', 'aria-label': 'Pagado' }, icono('ok', 16, 2.6)));
    grupo('También cada mes', otros, '');
    if (items.length) items.push(T(Math.max(644, y), 17, 'Los valores no los sé: solo guardo qué es y cuándo.', { c: 'gris', lh: 24, n: 2 }));
    else items.push(T(150, 30, 'No tengo pagos anotados', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(236, 19, 'Prueba con «el 24 de cada mes, la luz, acuérdame».', { c: 'gris', lh: 27, n: 2 }));
    return { nodo: pantalla('rec-pagos', { cab: cabecera(titulo, ac), cuerpo: items, pie: [items.length > 2 ? dos(744, 68, { txt: 'Léemelos', al: ac.leer }, { txt: 'Uno nuevo', al: ac.nuevo }) : boton(744, 68, 'Uno nuevo', ac.nuevo, { tono: 'claro', ico: 'mic' })] }), callada: !voz };
  };
  /** Suena: pantalla completa, también con el teléfono bloqueado. ac: { listo, luego } */
  P.recSuena = function ({ hora, minuto = 0, texto, repite = 5, luego = 10, antes = 0, pago = false }, ac = {}) {
    const aro = O.aroSuena({ r: 140, w: 20, hora, minuto }), z = texto.length <= 22 ? 38 : texto.length <= 45 ? 28 : 21;
    const que = h('p', { class: 'ob-llama ob-rec-que' }, texto); letra(que, z, z * 1.1);
    return { nodo: pantalla('rec-suena', { cuerpo: [T(92, 18, `${doce(hora) === 1 ? 'Es la' : 'Son las'} ${corta(hora, minuto)}${antes ? `, es en ${rato(antes)}` : ''}`, { c: 'gris', centro: true, titulo: true, tag: 'h1' }), centrado(318, 140, aro, que), T(566, 21, `Di «${pago ? 'ya lo pagué' : 'listo'}» o «en ${luego} minutos»`, { p: 500, centro: true }), T(596, 17, pago ? 'Pagas tú: yo solo te lo recuerdo' : `Si no respondes, te lo repito en ${repite} minutos`, { c: 'gris', centro: true })], pie: [boton(652, 72, pago ? 'Ya lo pagué' : 'Listo', ac.listo, { tono: 'claro', ico: 'ok' }), boton(740, 72, `En ${luego} minutos`, ac.luego, { tono: 'oscuro' })] }), aro };
  };
  /** Sonó con el teléfono apagado. hace: minutos. ac: { hecho, luego, cambiar } */
  P.recPaso = function ({ hora, minuto = 0, texto, hace, motivo = 'con el teléfono apagado. Te lo digo ahora que encendió.' }, ac = {}) {
    return { nodo: pantalla('rec-paso', { cab: cabecera('Se te pasó uno', ac), cuerpo: [centrado(250, 96, aroPasado(96, 16, hora, minuto), linea(18, 'Hace', { c: 'gris', centro: true }), linea(28, rato(hace), { p: 500, centro: true })), T(424, 32, texto, { p: 500, lh: 38, tag: 'h2' }), T(462, 19, `Era a ${doce(hora) === 1 ? 'la' : 'las'} ${corta(hora, minuto)}, ${motivo}`, { c: 'gris', lh: 27, n: 2 })], pie: [boton(584, 68, 'Ya lo hice', ac.hecho, { tono: 'claro' }), boton(664, 68, 'Recordármelo en una hora', ac.luego, { tono: 'oscuro' }), boton(744, 68, 'Ponerle otra hora', al(ac, 'hora'), { tono: 'oscuro' })] }) };
  };
  /** Lo que viene. dias: [{ dia: 'Hoy', items: [{ id, texto, hora, minuto, antes? }] }]. ac: { abrir(item), borrar(item), leer, nuevo } */
  P.recLista = function ({ dias = [] }, ac = {}) {
    const curva = trazo(COLOR.carril, 2), fondo = s('svg', { class: 'ob-linea', 'aria-hidden': 'true' }, curva), nudos = [], items = [];
    let y = 140, primero = null;
    for (const d of dias) {
      items.push(T(y, 17, d.dia, { p: 500, c: 'ambar', tag: 'h2' })); y += 42;
      for (const it of d.items) {
        const g = O.aro({ r: 15, w: 6, a: angulo(it.hora, it.minuto), h: 24, pr: 5.4 }); g.nodo.setAttribute('width', 30); g.nodo.setAttribute('height', 30); g.nodo.prepend(s('circle', { cx: 15, cy: 15, r: 23, fill: COLOR.fondo })); fondo.append(g.nodo);
        const aviso = it.antes ? modulo(it.hora * 60 + (it.minuto || 0) - it.antes, 1440) : 0, fila = h('div', { class: 'ob-rec-fila' }, h('button', { type: 'button', class: 'ob-rec-it', onclick: () => (ac.abrir || nada)(it) }, linea(22, it.texto, { p: 500, tag: 'span' }), linea(17, corta(it.hora, it.minuto) + (it.repite ? `, ${it.repite}` : '') + (it.antes ? `, aviso a las ${reloj(Math.floor(aviso / 60), aviso % 60)}` : ''), { c: 'gris', tag: 'span' })), h('button', { type: 'button', class: 'ob-bico ob-rec-x', 'aria-label': `Borrar «${it.texto}»`, onclick: () => (ac.borrar || nada)(it) }, icono('x', 22, 1.8)));
        items.push(N(y - 23, 60, fila)); nudos.push({ fila, g }); primero = primero || d.dia; y += 80;
      }
    }
    if (nudos.length) { const a = T(650, 18, `Di «cancela el de ${minus(primero === 'Hoy' && dias[1] ? dias[1].dia : primero)}».`, { c: 'gris' }); a.y = Math.max(a.y, y - 26); a.el.classList.add('ob-rec-ayuda'); items.push(a); }
    else items.push(T(150, 30, 'No tienes nada pendiente', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(236, 19, 'Prueba con «recuérdame llamar al taller mañana a las 9».', { c: 'gris', lh: 27, n: 2 }));
    const n = pantalla('rec-lista', { fondo: nudos.length ? fondo : null, cab: cabecera('Lo que viene', ac), cuerpo: items, pie: [nudos.length ? boton(676, 60, 'Léemelos en voz alta', ac.leer, { tono: 'oscuro' }) : null, boton(752, 60, 'Uno nuevo', ac.nuevo, { tono: 'claro', ico: 'mic' })].filter(Boolean) });
    n.classList.toggle('ob-rec-vacia', !nudos.length);
    return { nodo: n, entra: hilo(n, curva, nudos) };
  };
  /** Borrado al momento, con vuelta atrás. ac: { deshacer, lista } */
  P.recBorrado = function ({ dia, hora, minuto = 0, texto }, ac = {}) {
    return { nodo: pantalla('rec-borrado', { cab: cabecera('Borrado', ac), cuerpo: [centrado(266, 112, aroBorrado(112)), T(452, 34, 'Ya no te aviso', { p: 500, tag: 'h2' }), T(494, 19, `${dia}, ${corta(hora, minuto)}`, { c: 'gris' }), T(522, 19, texto, { c: 'gris' }), T(596, 18, 'Si fue sin querer, di «deshacer».', { c: 'gris' })], pie: [boton(664, 68, 'Deshacer', ac.deshacer, { tono: 'claro' }), boton(744, 68, 'Ver lo que viene', ac.lista, { tono: 'oscuro' })] }) };
  };
})(typeof window !== 'undefined' ? window : globalThis);
