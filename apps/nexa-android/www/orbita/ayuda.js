/**
 * Órbita · emergencia. Cada persona es un punto del aro, en el orden en que Nexa llama; con la ayuda en curso, toda la pantalla va en ámbar.
 *
 * O.ayuda no toca el DOM (se prueba con Node): qué frases piden ayuda y lo que Nexa dice en voz alta.
 * O.pantallas.ay… son las pantallas. Solo dibujan y avisan qué se tocó: llamar, medir la llamada, contar los segundos y mandar los mensajes es de la app.
 * Datos de cada pantalla: pruebas/orbita/FUNCIONES-05.md
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;

  // ── Qué es pedir ayuda ────────────────────────────────────────────────────────────────────────
  const PIDE = /^(ayuda|auxilio|socorro|emergencia)(?:[\s,;.!]+(?:ll[aá]ma(?:le|r)?|m[aá]rca(?:le)?)(?:\s+(?:a|al)(?=\s|$))?(?:\s+(.+))?)?$/i;
  /** «ayuda» o «ayuda, llama a Marta» → { palabra, quien }. «Ayúdame a buscar…» o «necesito ayuda con la tarea» → null: son órdenes normales. */
  function pide(oido) {
    const t = String(oido || '').replace(/[¡!¿?]+/g, ' ').replace(/\s+/g, ' ').replace(/^\s*(?:oye\s+)?(?:nexa[,\s]*)?/i, '').replace(/[\s,;.]+$/, ''), m = PIDE.exec(t);
    return m ? { palabra: m[1], quien: m[2] || '', llama: /[\s,;.!](?:ll|m)/i.test(t.slice(m[1].length)) } : null;
  }
  const mayus = x => x.charAt(0).toUpperCase() + x.slice(1);
  function partes(oido) {
    const a = pide(oido); if (!a) return null;
    return [[{ p: mayus(a.palabra.toLowerCase()) }], ...(a.llama ? [['llama a']] : []), ...(a.quien ? [[{ p: mayus(a.quien) }]] : [])];
  }
  /** «Marta, Andrés y Lucía»: solo el primer nombre, salvo que se repita. */
  function juntos(nombres) {
    const pila = nombres.map(n => n.split(' ')[0]), l = nombres.map((n, i) => pila.filter(x => x === pila[i]).length > 1 ? n : pila[i]);
    return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${/^h?i(?![aeo])/i.test(l[l.length - 1]) ? 'e' : 'y'} ${l[l.length - 1]}`;
  }
  const PUESTOS = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto'];
  const di = {
    contactos: d => !d.contactos.length ? 'Todavía no guardas a nadie. Dime a quién llamo si pides ayuda.' : d.contactos.length === 1 ? `Tienes uno: ${d.contactos[0].nombre}.` : `Tienes ${d.contactos.length}. Primero ${d.contactos[0].nombre}, luego ${juntos(d.contactos.slice(1).map(c => c.nombre))}.`,
    agregar: d => `Si pides ayuda, llamo a ${d.nombre} de ${d.puesto} y le mando tu ubicación. ¿Queda así?`,
    prueba: d => { const mal = d.pruebas.filter(p => !p.bien), n = d.pruebas.length; return `Prueba terminada: ${n - mal.length} de ${n}. No llamé ni escribí a nadie. ${mal.length ? mal.map(p => p.txt).join('. ') : 'Todo está listo'}.`; },
    volumen: d => `Tres toques al volumen. Pido ayuda en ${d.segundos || 3}. Si fue sin querer, toca otra vez el volumen.`,
    llama: d => `Llamo a ${d.nombre}.${d.ubicacion === 'enviada' ? ' Ya mandé tu ubicación.' : d.ubicacion === 'sin' ? ' Les avisé, pero no encuentro tu ubicación.' : ''}`,
    sigue: d => `¿Pudiste hablar con ${d.nombre.split(' ')[0]}? ${d.siguiente ? `Si no me dices nada, llamo a ${d.siguiente}.` : 'Si no me dices nada, vuelvo a llamar.'}`,
    falsa: d => `Paré. Ya le${d.contactos.length > 1 ? 's' : ''} avisé a ${juntos(d.contactos)} que fue una falsa alarma.`,
    bien: d => `¿Le${d.contactos.length > 1 ? 's' : ''} aviso a ${juntos(d.contactos)} que estás bien?`,
    sinSenal: () => 'No hay señal. Sigo intentando. Di «haz ruido» si hay alguien cerca.',
    nadie: d => `No guardas a nadie. Di sí y te abro el marcador con el ${d.numero || '123'}, o dime un nombre.`,
    marcador: d => `Ya puse el ${d.numero || '123'}. Falta un toque tuyo: ${d.donde || 'el botón de llamar, abajo en el centro'}.`
  };
  O.ayuda = { pide, es: t => !!pide(t), partes, juntos, PUESTOS, di };
  if (!O.h || !O.pantallas) return;   // en las pruebas sin navegador no hay pantallas

  const { h, s, icono, COLOR, polar, arco, r2, frena } = O, P = O.pantallas, { T, N, letra, columna, boton, dos, centrado, junto, linea, cabecera, pantalla, renglon } = O.maqueta, nada = () => {};
  const AMBAR2 = '#DB9049';
  const trazo = (c, w, d) => s('path', { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', d });
  const disco = (x, y, r, c) => s('circle', { cx: r2(x), cy: r2(y), r: r2(r), fill: c });
  const lienzo = r => { const a = O.aro({ r, w: 1, a: 0, h: 0, pr: 0 }); a.nodo.replaceChildren(); return a.nodo; };

  // ── Aros ──────────────────────────────────────────────────────────────────────────────────────
  /** Tramos sueltos, uno por cosa: `p` van llenos y el punto queda donde sigue. Con más de ocho se vuelve un solo carril. */
  O.aroTramos = function ({ r, w, n, p, hueco, pr = w * .85 }) {
    if (n > 8) { p /= n; n = 1; hueco = .01; }
    const nodo = lienzo(r), giro = 360 / n, largo = giro - 2 * hueco;
    for (let i = 0; i < n; i++) { const a = -90 + i * giro + hueco, f = O.entre(p - i); nodo.append(trazo(COLOR.carril, w, arco(r, r, r, a, a + largo))); if (f) nodo.append(trazo(COLOR.crema, w, arco(r, r, r, a, a + largo * f))); }
    if (p < n) { const i = Math.floor(p), q = polar(r, r, r, -90 + i * giro + hueco + largo * (p - i)); nodo.append(disco(q[0], q[1], pr, COLOR.ambar)); }
    return { nodo };
  };
  /** Terminó: aro cerrado con el visto en el centro. */
  O.aroListo = function ({ r, w }) {
    const nodo = lienzo(r), c = disco(r, r, 34, COLOR.ambar), ok = s('path', { d: O.ICONOS.ok, fill: 'none', stroke: COLOR.fondo, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: `translate(${r - 22} ${r - 22}) scale(${44 / 24})` });
    nodo.append(trazo(COLOR.crema, w, arco(r, r, r, 0, 360)), c, ok);
    return { nodo, entra: () => O.mover(420, x => { c.setAttribute('r', r2(34 * frena(x))); ok.setAttribute('opacity', r2(O.entre(x * 2 - .8))); }) };
  };
  /** La cuenta atrás sobre ámbar. */
  function aroCuentaAmbar(p) { const a = O.aroCuenta({ r: 104, w: 20, p, pr: 15 }), [carril, lleno, punto] = a.nodo.children; carril.setAttribute('stroke', AMBAR2); lleno.setAttribute('stroke', COLOR.fondo); punto.setAttribute('fill', COLOR.crema); return a; }
  /** El aro del logo en negro sobre ámbar, con ondas si está llamando. */
  function aroAmbar({ r, w, pr, ondas }) {
    const a = O.aro({ r, w, a: -45, h: 11, pr, pd: 4, color: COLOR.fondo }), punto = a.nodo.lastChild; punto.setAttribute('fill', COLOR.crema);
    if (!ondas) return a;
    const o = [0, 1, 2].map(() => s('circle', { cx: r, cy: r, fill: 'none', stroke: COLOR.fondo, 'stroke-width': 2.5 })); a.nodo.prepend(...o);
    const cuadro = t => { o.forEach((x, i) => { const u = (t * .5 + i / 3) % 1; x.setAttribute('r', r2(r + w / 2 + u * 53)); x.setAttribute('opacity', r2((1 - u) * .45)); }); a.pinta({ a: -45 + Math.sin(t * 5) * 5 }); };
    cuadro(0); if (!O.quieto()) O.alPaso(a.nodo, cuadro);
    return a;
  }
  /** Sin señal: puntos sueltos y uno que da vueltas buscando. */
  function aroBusca(r, w) {
    const nodo = lienzo(r), p = disco(0, 0, 15, COLOR.crema), cuadro = t => { const q = polar(r, r, r, t * 200); p.setAttribute('cx', r2(q[0])); p.setAttribute('cy', r2(q[1])); };
    nodo.append(s('circle', { cx: r, cy: r, r, fill: 'none', stroke: COLOR.fondo, 'stroke-width': w, 'stroke-dasharray': '2 34.3', 'stroke-linecap': 'round' }), p);
    cuadro(.6); if (!O.quieto()) O.alPaso(nodo, cuadro);
    return { nodo };
  }

  // ── Preparar ──────────────────────────────────────────────────────────────────────────────────
  /** contactos: [{ nombre, nota }] en el orden en que se llama. ac: { abrir(i), mover(i, a), agregar, probar } */
  P.ayContactos = function ({ contactos = [] }, ac = {}) {
    const n = contactos.length, R = 68, aro = { nodo: lienzo(R) };
    aro.nodo.append(trazo(n ? COLOR.crema : COLOR.carril, 14, arco(R, R, R, 0, 360)));
    contactos.forEach((_, i) => { const p = polar(R, R, R, -90 + i * 360 / n), t = s('text', { x: r2(p[0]), y: r2(p[1] + 6.5), 'text-anchor': 'middle', class: 'ob-ay-n' }); t.textContent = i + 1; aro.nodo.append(disco(p[0], p[1], 21, COLOR.fondo), disco(p[0], p[1], 16, i ? COLOR.crema : COLOR.ambar), t); });
    const filas = contactos.map((c, i) => {
      const a = i ? i - 1 : 1, num = h('span', { class: 'ob-num ob-ay-num', 'aria-hidden': 'true' }, String(i + 1)); letra(num, 20);
      return N(318 + i * 88, 78, h('div', { class: 'ob-ay-c' + (i ? '' : ' ob-si') }, h('button', { type: 'button', class: 'ob-ay-quien', 'aria-label': `${i + 1}. ${c.nombre}. ${c.nota || ''}`, onclick: () => (ac.abrir || nada)(i) }, num, h('span', {}, linea(21, c.nombre, { p: 500, tag: 'span' }), linea(16, c.nota || '', { c: 'gris', tag: 'span' }))),
        n > 1 ? h('button', { type: 'button', class: 'ob-bico ob-ay-m', 'aria-label': i ? `Subir a ${c.nombre}` : `Bajar a ${c.nombre}`, onclick: () => (ac.mover || nada)(i, a) }, icono(i ? 'sube' : 'baja', 22, 2)) : null));
    });
    const y = 318 + Math.max(0, n - 3) * 88, otro = contactos[1];
    const cuerpo = n ? [centrado(206, R, aro, linea(44, String(n), { p: 500, centro: true, lh: 44 })), ...filas, T(614 + y - 318, 17, `${otro ? `Di «pon a ${otro.nombre.split(' ')[0]} de primero». ` : ''}Sin voz, toca tres veces el volumen.`, { c: 'gris', lh: 25, n: 2 })]
      : [centrado(206, R, aro, linea(44, '0', { p: 500, centro: true, lh: 44 })), T(352, 30, '¿A quién llamo si pides ayuda?', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(446, 19, 'Guarda al menos a una persona. Le llamo de una y le mando tu ubicación.', { c: 'gris', lh: 27, n: 3 })];
    return { nodo: pantalla('ay-contactos', { cab: cabecera('Contactos de emergencia', ac), cuerpo, pie: [boton(n ? 664 : 744, 68, 'Agregar a alguien', ac.agregar, { tono: 'claro' }), n ? boton(744, 68, 'Probar sin llamar', ac.probar, { tono: 'oscuro' }) : null].filter(Boolean) }), callada: !!n };
  };
  /** ac: { guardar, cancelar, cambiar('nombre'|'puesto'|'ubicacion') }. ubicacion: si también se le manda. */
  P.ayAgregar = function ({ nombre, puesto = 'segundo', ubicacion = true }, ac = {}) {
    const aro = O.aro({ r: 30, w: 9, a: -45, h: 16, pr: 7, pd: 3 }), j = junto(130, 30, 112, aro, [linea(30, '¿Queda así?', { p: 500 }), linea(17, 'Toca una pieza para cambiarla', { c: 'gris' })], { x: 6 }), al = c => () => (ac.cambiar || nada)(c); j.el.classList.add('ob-junto-q');
    return { nodo: pantalla('ay-agregar', { cab: cabecera('Agregar a alguien', ac), cuerpo: [j, T(270, 26, 'Si pides ayuda, llamo a', { p: 500 }), renglon(326, 30, 58, { p: nombre, al: al('nombre') }), renglon(398, 30, 58, 'de', { p: puesto, al: al('puesto') }), T(480, 26, 'y le mando', { p: 500 }), renglon(532, 30, 58, { p: ubicacion ? 'mi ubicación' : 'solo un aviso', al: al('ubicacion') }), T(602, 18, 'Va por mensaje de texto, así llega aunque no haya internet.', { c: 'gris', lh: 26, n: 2 })], pie: [dos(744, 68, { txt: 'Guardar', al: ac.guardar }, { txt: 'Cancelar', al: ac.cancelar })] }), aro };
  };
  /** pruebas: [{ txt, bien }]. arreglo: { txt } del primer fallo. ac: { arreglar, repetir, listo } */
  P.ayPrueba = function ({ pruebas, arreglo }, ac = {}) {
    const l = [...pruebas.filter(p => p.bien), ...pruebas.filter(p => !p.bien)], n = l.length, bien = pruebas.filter(p => p.bien).length, todo = bien === n;
    const filas = l.map((p, i) => N(386 + i * 46, 30, h('div', { class: 'ob-ay-p' + (p.bien ? '' : ' ob-mal') }, h('i', { 'aria-hidden': 'true' }, p.bien ? icono('ok', 16, 3.2) : '!'), linea(19, p.txt, { p: p.bien ? 400 : 500, tag: 'span' }))));
    return { nodo: pantalla('ay-prueba', { cab: cabecera('Prueba', ac), cuerpo: [centrado(206, 88, O.aroTramos({ r: 88, w: 16, n, p: bien, hueco: 8, pr: 12.8 }), linea(34, `${bien} de ${n}`, { p: 500, centro: true, lh: 34 }), linea(18, 'listas', { c: 'gris', centro: true })), T(358, 27, 'No llamé ni escribí a nadie', { p: 500, lh: 34, tag: 'h2' }), ...filas], pie: [todo ? boton(664, 68, 'Listo', ac.listo, { tono: 'claro' }) : boton(664, 68, (arreglo && arreglo.txt) || 'Arreglarlo', ac.arreglar, { tono: 'claro' }), boton(744, 68, 'Repetir la prueba', ac.repetir, { tono: 'oscuro' })] }) };
  };

  // ── Ayuda en curso: en ámbar ──────────────────────────────────────────────────────────────────
  function ambar(nombre, titulo, cuerpo, ...pie) { const n = pantalla(nombre, { cuerpo: [T(74, 19, titulo, { p: 500, centro: true, titulo: true, tag: 'h1' }), ...cuerpo], pie: [boton(652, 72, pie[0].txt, pie[0].al, { tono: 'claro', ico: pie[0].ico }), boton(740, 72, pie[1].txt, pie[1].al, { tono: 'oscuro' })] }); n.classList.add('ob-amb'); return n; }
  const grande = t => T(430, 34, t, { p: 500, lh: 41, n: 2, tag: 'h2' }), chico = (y, t, n = 2) => T(y, 20, t, { p: 500, c: 'gris', lh: 28, n, ancho: 342 });
  /** Dibuja una cuenta; los segundos los lleva la app, que es la que llama aunque la pantalla esté apagada. */
  function conCuenta(segundos, avance) {
    const aro = aroCuentaAmbar(avance), num = linea(84, '', { p: 500, centro: true, lh: 84 });
    const pon = q => { aro.pinta(q); const t = String(Math.max(1, Math.ceil(segundos * (1 - q)))); if (num.textContent !== t) num.textContent = t; };
    pon(avance); return { aro, num, pon, caja: centrado(250, 104, aro, num) };
  }
  /** Tres toques al volumen. Lleva cuenta porque también se tocan sin querer. ac: { ya, no } */
  P.ayVolumen = function ({ nombre, segundos = 3, avance = .2 }, ac = {}) {
    const c = conCuenta(segundos, avance);
    return { nodo: ambar('ay-volumen', 'Tres toques al volumen', [c.caja, grande(`Pido ayuda en ${segundos} segundos`), chico(530, '¿Fue sin querer? Toca otra vez el volumen o di «no».')], { txt: `Llamar ya a ${nombre.split(' ')[0]}`, al: ac.ya, ico: 'tel' }, { txt: 'No era ayuda', al: ac.no }), pon: c.pon, inunda: true };
  };
  /**
   * Llamando. ubicacion: 'busca' | 'enviada' | 'sin' (salió el aviso sin ella). siguiente: a quién le toca después, si hay.
   * ac: { siguiente, falsa } · pon({ nombre, ubicacion, siguiente }) cambia lo que haga falta sin rehacer la pantalla.
   */
  P.ayLlama = function (d, ac = {}) {
    d = { ubicacion: 'busca', contactos: [], siguiente: '', ...d };
    const aro = aroAmbar({ r: 130, w: 22, pr: 16, ondas: true }), quien = h('p', { class: 'ob-llama ob-ay-llama' }), donde = linea(21, '', { p: 500 }), ic = h('i', { 'aria-hidden': 'true' }), luego = linea(21, '', { p: 500 });
    const fila = (y, alto, i, ...t) => N(y, alto, h('div', { class: 'ob-ay-e' }, i, h('div', {}, t))), sig = fila(574, 28, h('i', { 'aria-hidden': 'true' }, icono('flecha', 18, 2.6)), luego);
    const n = ambar('ay-llama', 'Ayuda en curso', [centrado(290, 130, aro, linea(18, 'Llamando a', { p: 500, c: 'gris', centro: true }), quien), fila(498, 50, ic, donde, linea(17, d.contactos.length ? `A ${juntos(d.contactos)}` : '', { p: 500, c: 'gris' })), sig], { txt: ' ', al: ac.siguiente, ico: 'tel' }, { txt: 'Falsa alarma, estoy bien', al: ac.falsa });
    n.querySelector('.ob-ay-e').setAttribute('role', 'status');
    const b = n.querySelector('.ob-pie .ob-claro span');
    function pon(x) {
      Object.assign(d, x); const [a, ...r] = d.nombre.split(' '), pila = d.siguiente.split(' ')[0];
      const z = Math.max(a.length, r.join(' ').length) > 9 ? 32 : 44; quien.replaceChildren(h('span', {}, a), ...(r.length ? [' ', h('span', {}, r.join(' '))] : [])); letra(quien, z, z);
      const t = { busca: 'Mando tu ubicación', enviada: 'Ubicación enviada', sin: 'Avisé, sin ubicación' }[d.ubicacion]; if (donde.textContent !== t) donde.textContent = t;
      ic.classList.toggle('ob-busca', d.ubicacion === 'busca'); ic.replaceChildren(...(d.ubicacion === 'busca' ? [] : [icono('ok', 18, 3)]));
      luego.textContent = pila ? `Después sigue ${pila}` : 'Si no contesta, vuelvo a llamar'; b.textContent = pila ? `Llamar a ${pila} ya` : 'Volver a llamar ya';
    }
    pon({}); return { nodo: n, aro, pon, inunda: true };
  };
  /** La llamada terminó y duró algo: puede haber sido el buzón. ac: { siguiente, hable } */
  P.aySigue = function ({ nombre, siguiente = '', segundos = 5, avance = .4 }, ac = {}) {
    const c = conCuenta(segundos, avance), pila = siguiente.split(' ')[0];
    return { nodo: ambar('ay-sigue', 'Ayuda en curso', [c.caja, grande(`¿Pudiste hablar con ${nombre.split(' ')[0]}?`), chico(530, siguiente ? `Si no me dices nada, llamo a ${siguiente}.` : 'Si no me dices nada, vuelvo a llamar.')], { txt: pila ? `Llamar a ${pila} ya` : 'Volver a llamar ya', al: ac.siguiente, ico: 'tel' }, { txt: 'Sí, ya hablé', al: ac.hable }), pon: c.pon };
  };
  /** Sin señal. pon(intento) cambia el número. ac: { ruido, falsa } */
  P.aySinSenal = function ({ intento = 1 }, ac = {}) {
    const num = linea(52, String(intento), { p: 500, centro: true, lh: 46 });
    return { nodo: ambar('ay-sin-senal', 'Ayuda en curso', [centrado(250, 104, aroBusca(104, 18), linea(20, 'Intento', { p: 500, c: 'gris', centro: true }), num), grande('No hay señal. Sigo intentando.'), chico(530, 'El mensaje con tu ubicación sale apenas haya red.')], { txt: 'Hacer ruido fuerte', al: ac.ruido, ico: 'voz' }, { txt: 'Falsa alarma, estoy bien', al: ac.falsa }), pon: i => { num.textContent = i; } };
  };
  /** Pidió ayuda y no hay a quién llamar. Android no deja marcar solo a emergencias: `si` abre el marcador con el número puesto. ac: { si, nombre } */
  P.ayNadie = function ({ numero = '123' }, ac = {}) {
    const aro = aroAmbar({ r: 112, w: 20, pr: 15 });
    return { nodo: ambar('ay-nadie', 'Ayuda', [centrado(256, 112, aro, linea(76, numero, { p: 500, centro: true, lh: 76 })), T(442, 34, '¿Llamo a emergencias?', { p: 500, lh: 41, n: 2, tag: 'h2' }), chico(532, `No guardas a nadie. Di «sí» y te abro el marcador con el ${numero}: solo falta que toques llamar.`, 3)], { txt: `Llamar al ${numero}`, al: ac.si, ico: 'tel' }, { txt: 'Decir un nombre', al: ac.nombre }), aro, inunda: true };
  };

  // ── Después ───────────────────────────────────────────────────────────────────────────────────
  /** Falsa alarma: se paró todo y el mensaje ya salió. ac: { listo, ayuda } */
  P.ayFalsa = function ({ contactos, mensaje = 'Falsa alarma, estoy bien' }, ac = {}) {
    const a = O.aroListo({ r: 92, w: 16 }), v = contactos.length > 1;
    return { nodo: pantalla('ay-falsa', { cab: cabecera('Falsa alarma', ac), cuerpo: [centrado(228, 92, a), T(394, 32, v ? 'Ya les avisé' : 'Ya le avisé', { p: 500, lh: 39, tag: 'h2' }), T(432, 19, `A ${juntos(contactos)}`, { c: 'gris' }), renglon(490, 26, 54, { p: mensaje }), T(562, 18, `Paré la llamada y ${v ? 'les' : 'le'} mandé este mensaje.`, { c: 'gris', lh: 26, holgado: true })], pie: [boton(664, 68, 'Listo', ac.listo, { tono: 'claro' }), boton(744, 68, 'Sí necesito ayuda', ac.ayuda, { tono: 'oscuro' })] }), entra: a.entra };
  };
  /** Ya habló con alguien. ac: { avisar, no, cambiar } */
  P.ayBien = function ({ contactos, mensaje = 'Estoy bien, ya pasó' }, ac = {}) {
    const a = O.aroListo({ r: 92, w: 16 }), v = contactos.length > 1;
    return { nodo: pantalla('ay-bien', { cab: cabecera('Ayuda terminada', ac), cuerpo: [centrado(228, 92, a), T(394, 32, `¿${v ? 'Les' : 'Le'} aviso que estás bien?`, { p: 500, lh: 39, n: 2, tag: 'h2' }), T(488, 19, `A ${juntos(contactos)}`, { c: 'gris' }), renglon(542, 27, 54, { p: mensaje, al: ac.cambiar || nada }), T(614, 18, v ? 'Ya tienen tu ubicación.' : 'Ya tiene tu ubicación.', { c: 'gris' })], pie: [boton(664, 68, v ? 'Sí, avísales' : 'Sí, avísale', ac.avisar, { tono: 'claro' }), boton(744, 68, 'No hace falta', ac.no, { tono: 'oscuro' })] }), entra: a.entra };
  };
})(typeof window !== 'undefined' ? window : globalThis);
