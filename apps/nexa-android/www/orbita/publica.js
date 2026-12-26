/**
 * Órbita · las pantallas de la Nexa pública (0.7): planes (lámina 6), micrófono, permisos y datos (lámina 7) y la compra
 * (lámina 9). Solo dibujan lo que reciben y avisan qué se tocó: precios, plan y funciones los manda siempre el servidor.
 */
(function (O) {
  'use strict';
  const { h, s, icono, COLOR } = O, P = O.pantallas;
  const { T, N, letra, columna, boton, dos, centrado, linea, pantalla, cabMenu } = O.maqueta;
  const nada = () => {};
  const span = (z, txt, o = {}) => linea(z, txt, Object.assign({ tag: 'span' }, o));
  const enlace = (y, txt, al) => { const b = h('button', { type: 'button', class: 'ob-enlace ob-pu-enlace', onclick: al || nada }, txt); letra(b, 17); return N(y, 44, b); };
  /** Renglones con su marca redonda: ✓ lo que hace o trae, ✗ lo que no. y = línea base del primero. */
  function marcas(y, filas, paso, z = 18, no, alto = paso > 50 ? 46 : 24) {      // separados, cada uno tiene lugar para dos renglones
    return filas.map((t, i) => { const el = h('div', { class: 'ob-pu-m' + (no ? ' ob-no-hace' : '') }, h('i', { 'aria-hidden': 'true' }, icono(no ? 'x' : 'ok', no ? 14 : 13, no ? 3 : 3.6)), no ? h('span', { class: 'ob-solo-voz' }, 'No: ') : null, span(z, t, { lh: 23 })); el.style.minHeight = alto + 'px'; return N(y + i * paso - 18, alto, el); });
  }
  /** Un dibujo dentro del aro de 92, en las medidas de la lámina (centro en 0,0). */
  const dibujo = (d, w) => s('svg', { viewBox: '-92 -92 184 184', class: 'ob-pu-dib', 'aria-hidden': 'true' }, s('path', { d, fill: 'none', stroke: COLOR.crema, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const R = 92, W = 14, PUNTO = 12;
  const cuenta = p => O.aroCuenta({ r: R, w: W, p, pr: PUNTO });

  // ── Los planes ────────────────────────────────────────────────────────────────────────────────
  // Lo que se dice de cada función, con las palabras de la lámina y en su orden. Solo sale si el servidor dice que ya existe.
  const CREAR = [['paginas+modelos_3d+documentos', 'Páginas, modelos 3D, Word, Excel, PDF y presentaciones, pedidos hablando'], ['paginas', 'Páginas para explicar o resolver algo, pedidas hablando'], ['modelos_3d', 'Modelos 3D que se abren por piezas'], ['documentos', 'Word, Excel, PDF y presentaciones, pedidos hablando']];
  // «Tu uso de Nexa»: nunca un número de mensajes, ni en los planes, ni al acabarse, ni por voz. Cuánto da cada plan sale del servidor
  // (nexaPremium de /tienda/catalogo): `veces` el uso de Gratis cada 3 horas. Por semana la cuenta es otra, por eso siempre dice «cada 3 horas»
  const VECES = { 2: 'El doble de', 3: 'El triple de' };
  function uso(plan, nx = {}) {
    // Un servidor de antes manda cada3h en vez de veces: se saca de ahí
    const de = l => (l && l.cada3h > 0 ? l.cada3h : 0), g = nx.bolsa || de(nx.gratis), w = nx.veces && nx.veces[plan], v = w && w.ventana > 0 ? w.ventana : de(nx.gratis) ? de(plan === 'avanzado' ? nx.avanzado : nx) / de(nx.gratis) : 0;
    if (plan === 'gratis') return g ? 'Toda la asistencia y uso de Nexa cada 3 horas, con límite semanal' : 'Toda la asistencia y uso de Nexa para conversar cada día';
    if (g && !(v > 1)) return 'Más uso de Nexa cada 3 horas, con límite semanal';
    if (!(v > 1)) return plan === 'avanzado' ? 'Más uso de Nexa que en Premium' : 'Más uso de Nexa, con el modelo más potente';
    const n = Math.floor(v + .001);
    return n < 2 ? 'Más uso de Nexa cada 3 horas, con límite semanal' : plan === 'avanzado' ? `${n} veces el uso de Gratis cada 3 horas, con límite semanal` : `${VECES[n] || n + ' veces el'} uso de Nexa cada 3 horas, con límite semanal`;
  }
  /** El mismo renglón para cualquiera que sea el nombre que traiga el servidor. */
  const conUso = (funciones, nx) => funciones.map(f => (/^(?:uso_\w+|conversar_mas)$/.test(f.id) ? { ...f, nombre: uso(f.plan, nx) } : f));
  const DICHO = {
    premium: [['rutinas_solas', 'Hasta 10 rutinas que arrancan solas'], ['contesto', '«Contesto por ti» en WhatsApp Business y en Lurveta'], ['resumen_dia+comparar', 'Tu día en Lurveta resumido y tus publicaciones comparadas'], ['resumen_dia', 'Tu día en Lurveta, resumido sin pedirlo'], ['comparar', 'Tus publicaciones comparadas'],
      ['paginas+modelos_3d+documentos', 'Páginas, modelos 3D y documentos, pedidos hablando'], ['uso_premium'], ['conversar_mas'], ['estilos', 'Estilos de burbuja y temas para tu mensaje del día'], ...CREAR],
    avanzado: [['rutinas_libres', 'Rutinas sin tope, inventadas por ti'], ['encargos', 'Encargos largos: busca y compara'], ...CREAR, ['dia_armado', 'Tu día armado, con un orden propuesto'], ['contesto_fino', '«Contesto por ti» con horario y tono'], ['publicar_luego', 'Publicaciones programadas en Lurveta'], ['alertas', 'Alertas a tu medida'], ['informe', 'Informe semanal para creadores'], ['varios_equipos', 'Tus rutinas en varios celulares'], ['uso_avanzado'], ['primero', 'Las comodidades nuevas, primero']],
  };
  /** Los renglones de un plan con las funciones que el servidor da por hechas: [{ id, nombre, plan }] */
  function trae(plan, funciones) {
    const hay = new Map(funciones.filter(f => f.plan === plan).map(f => [f.id, f.nombre])), dichos = new Set(), out = [];
    for (const [ids, txt] of DICHO[plan] || []) { const l = ids.split('+'); if (l.every(i => hay.has(i) && !dichos.has(i))) { l.forEach(i => dichos.add(i)); out.push(txt || l.map(i => hay.get(i)).join('. ')); } }
    for (const [id, nombre] of hay) if (!dichos.has(id) && !/\d\s*mensajes/i.test(nombre)) out.push(nombre);     // una nueva que esta versión de la app aún no conoce
    return out;
  }
  const dolar = v => Number(v || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plata = (monto, moneda) => (moneda === 'USD' ? 'US$' + dolar(monto) : '$' + Math.round(monto).toLocaleString('es-CO').replace(/\s/g, '.'));
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dia = f => { const d = new Date(f), hoy = new Date(); return `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() !== hoy.getFullYear() && Math.abs(d - hoy) > 330 * 864e5 ? ' de ' + d.getFullYear() : ''}`; };
  const tiempo = dias => (dias >= 360 ? '1 año' : dias + ' días');

  /** 6-1. planes: [{ id, nombre, precio, nota }], el de la persona en `mio`. */
  P.planes = function ({ planes, mio = 'gratis' }, ac = {}) {
    const filas = planes.map((x, i) => N(292 + i * 130, 118, h('button', { type: 'button', class: 'ob-pu-plan' + (x.id === mio ? ' ob-si' : ''), onclick: () => (ac.elegir || nada)(x) },
      h('span', { class: 'ob-pu-f' }, span(23, x.nombre, { p: 500 }), span(16, x.id === mio ? 'Tu plan' : x.precio, { p: 500, c: x.id === mio ? 'ambar' : 'gris' })), span(16, x.nota, { c: 'gris', lh: 22, ancho: 270 }))));
    return { nodo: pantalla('planes', { cab: cabMenu('Planes', ac.volver), cuerpo: [T(136, 30, 'La asistencia es gratis, siempre', { p: 500, lh: 37, n: 2, tag: 'h2' }), T(222, 17, 'Llamar, leer, ver con la cámara y pedir ayuda no dependen de ningún plan.', { c: 'gris', lh: 24, n: 2 }), ...filas,
      T(712, 16, 'Es el mismo plan de Lurveta: uno solo sirve en la web y aquí.', { c: 'gris', lh: 22, n: 2 })], pie: [boton(756, 64, 'Comparar planes', ac.comparar)] }) };
  };
  /**
   * 6-2 y 6-3. plan: 'premium' | 'avanzado'; precios: [{ id, dias, usd }]; funciones: las del servidor.
   * Con menos renglones que en la lámina, lo de abajo se queda en su sitio.
   */
  P.plan = function ({ plan, precios, sel = 0, funciones = [], extra = [] }, ac = {}) {
    const av = plan === 'avanzado', l = [...trae(plan, funciones), ...extra], y0 = av ? 226 : 186, renglon = av ? 24 : 46, aire = av ? 24 : 18, alto = av ? 88 : 104;
    // Con más renglones que en la lámina se juntan un poco; si ni así caben, los precios bajan y la pantalla se desliza. Nunca se tapan
    const doble = t => av && t.length > 40, dobles = i => l.slice(0, i).filter(doble).length, mas = 22 * dobles(l.length);      // en Avanzado van de un renglón, menos el largo
    const yd = av ? 574 : 492, paso = Math.max(renglon + 5, Math.min(av ? 38 : 58, Math.floor((yd - aire + 18 - renglon - y0 - mas) / Math.max(1, l.length - 1)))), yp = Math.max(yd, y0 + (l.length - 1) * paso - 18 + renglon + mas + aire), baja = yp - yd;
    const fichas = precios.map((x, i) => { const b = h('button', { type: 'button', role: 'radio', class: 'ob-pu-precio', 'aria-checked': String(i === sel), 'aria-label': `${tiempo(x.dias)}, ${dolar(x.usd)} dólares`, onclick: () => { sel = i; fichas.forEach((f, k) => f.setAttribute('aria-checked', String(k === i))); } }, span(17, tiempo(x.dias), { p: 500 }), av ? span(23, 'US$' + dolar(x.usd), { p: 500 }) : span(25, dolar(x.usd), { p: 500 }), av ? null : span(13, 'US$')); return b; });
    const grupo = h('div', { class: 'ob-pu-precios', role: 'radiogroup', 'aria-label': 'Por cuánto tiempo' }, fichas); grupo.style.minHeight = alto + 'px';
    return { nodo: pantalla(plan, { cab: cabMenu(av ? 'Avanzado' : 'Premium', ac.volver), cuerpo: [av ? T(136, 30, 'Todo lo de Premium, y a tu medida', { p: 500, lh: 37, n: 2, tag: 'h2' }) : T(136, 32, 'Que se haga solo', { p: 500, lh: 38, tag: 'h2' }), ...l.flatMap((t, i) => marcas(y0 + i * paso + 22 * dobles(i), [t], paso, av ? 17 : 18, false, renglon + (doble(t) ? 22 : 0))), N(yp, alto, grupo),
      av ? null : T(632 + baja, 17, 'No se renueva solo. Al vencer, tu asistencia sigue igual.', { c: 'gris', lh: 24, n: 2 })],
      pie: [boton(692 + baja, 64, 'Elegir cómo pagar', () => (ac.pagar || nada)(precios[sel]), { tono: 'claro' }), enlace(770 + baja, av ? 'Volver a Premium' : 'Ver Avanzado', ac.otro)] }), get sel() { return sel; } };
  };
  /** 6-4. filas: [[nombre, dato]] */
  P.miPlan = function ({ nombre, hasta, dias, total = 30, filas = [] }, ac = {}) {
    const aro = cuenta(O.entre(dias / total, .03, 1));
    return { nodo: pantalla('mi-plan', { cab: cabMenu('Tu plan', ac.volver), cuerpo: [centrado(236, R, aro, linea(58, String(dias), { p: 500, centro: true, lh: 56 }), linea(18, dias === 1 ? 'día' : 'días', { c: 'gris', centro: true })), T(384, 23, `${nombre} hasta el ${dia(hasta)}`, { p: 500, centro: true, tag: 'h2' }),
      ...filas.map(([a, b], i) => N(418 + i * 72, 62, h('div', { class: 'ob-pu-dato' }, span(18, a, { p: 500 }), span(16, b, { c: 'gris' })))), T(664, 17, 'No se renueva solo. Te aviso dos días antes, una sola vez.', { c: 'gris', lh: 24, n: 2 })],
      pie: [dos(756, 64, { txt: 'Renovar', al: ac.renovar }, { txt: 'Listo', al: ac.listo || ac.volver })] }) };
  };
  /** 6-6. Se acabó el uso para conversar: lo demás sigue. Dice cuál se acabó y cuándo vuelve. */
  P.cupo = function ({ lleno = null, aviso = '' }, ac = {}) {
    return { nodo: pantalla('cupo', { cab: cabMenu('Conversar', ac.volver), cuerpo: [centrado(236, R, cuenta(0), linea(52, '0 %', { p: 500, centro: true, lh: 54 }), linea(16, 'de tu uso', { c: 'gris', centro: true })), T(392, 29, `Se acabó tu uso de Nexa de ${lleno ? (lleno.semana ? 'esta semana' : 'estas 3 horas') : 'hoy'}`, { p: 500, lh: 36, n: 2, tag: 'h2' }),
      T(482, 18, `Se renueva ${lleno ? lleno.cuando : 'mañana'}. Esto sigue funcionando:`, { c: 'gris', lh: 26, n: 2 }), ...marcas(556, ['Llamar, escribir y leerte mensajes', 'La cámara y leer la pantalla', 'Recordatorios y emergencia'], 36), ...O.maqueta.urgente(682, aviso)],
      pie: [dos(744, 68, { txt: lleno ? 'Ver Premium' : 'Seguir hoy', al: ac.seguir }, { txt: lleno ? 'Ahora no' : 'Hasta mañana', al: ac.no })] }) };
  };

  // ── Límites ───────────────────────────────────────────────────────────────────────────────────
  /** 7-1. La persona elige cuándo se abre el micrófono; ninguna viene elegida de antes si no la escogió. */
  P.micro = function ({ siempre = null }, ac = {}) {
    const mic = icono('mic', 38, 1.6);
    let v = siempre;
    const seguir = boton(744, 68, 'Seguir', () => { if (v != null) (ac.seguir || nada)(v); }, { tono: 'claro' });
    const ops = [[true, 'Cuando diga «nexa»', 'El micrófono queda encendido. Verás un aviso fijo mientras tanto.'], [false, 'Solo si toco la burbuja', 'El micrófono se abre al tocarla y se cierra al terminar.']].map(([id, t, n], i) => {
      const b = h('button', { type: 'button', role: 'radio', class: 'ob-pu-op', onclick: () => { v = id; pinta(); } }, h('span', {}, span(20, t, { p: 500 }), span(16, n, { c: 'gris', lh: 22 })), h('i', { 'aria-hidden': 'true' })); b.vale = id; return N(384 + i * 120, 108, b);
    });
    const pinta = () => { ops.forEach(o => o.el.setAttribute('aria-checked', String(o.el.vale === v))); seguir.el.disabled = v == null; };
    pinta();
    const grupo = columna('ob-pu-grupo', 384, ops); grupo.setAttribute('role', 'radiogroup'); grupo.setAttribute('aria-label', 'Cuándo te oigo');
    return { nodo: pantalla('micro', { cab: cabMenu('Tu micrófono', ac.volver), cuerpo: [centrado(190, 56, O.aro({ r: 56, w: 11, a: -45, h: 16, pr: 9 }), mic), T(308, 29, '¿Cuándo quieres que te oiga?', { p: 500, lh: 36, n: 2, tag: 'h2' }), N(384, 228, grupo),
      T(652, 17, 'No guardo tu voz. La convierte en texto el reconocedor de tu Android, que puede ser el de Google.', { c: 'gris', lh: 24, n: 3 })], pie: [seguir] }), elige: x => { v = x; pinta(); } };
  };
  /** 7-2. Antes de abrir un permiso: para qué es, qué no hace y quién da el último toque. */
  P.permiso = function ({ titulo, pide, hago, nohago, toque, abrir = 'Abrir Ajustes' }, ac = {}) {
    const y = hago.length > 2 ? 38 : 0;
    return { nodo: pantalla('permiso', { cab: cabMenu(titulo, ac.volver), cuerpo: [T(140, 29, pide, { p: 500, lh: 36, n: 2, tag: 'h2' }), T(238, 17, 'Lo que hago', { p: 500, c: 'gris', tag: 'h3' }), ...marcas(272, hago, 38), T(374 + y, 17, 'Lo que no hago', { p: 500, c: 'gris', tag: 'h3' }), ...marcas(408 + y, nohago, 38, 18, true),
      N(494 + y, 136, h('div', { class: 'ob-pu-caja ob-pu-toque' }, span(20, 'El último toque es tuyo', { p: 500 }), span(16, toque, { c: 'gris', lh: 22 })))], pie: [dos(744, 68, { txt: abrir, al: ac.abrir }, { txt: 'Ahora no', al: ac.no || ac.volver })] }) };
  };
  /** 7-5 y 7-6. */
  const DATOS = [['En este celular', 'Recordatorios, rutinas, lugares y cómo le escribes a cada persona'], ['En tu cuenta de Lurveta', 'Lo que conversamos, por 30 días, y tus gustos'], ['No guardo', 'Tu voz, lo que ve la cámara, tus claves ni los mensajes que te leo']];
  P.datos = function (_, ac = {}) {
    return { nodo: pantalla('datos', { cab: cabMenu('Tus datos', ac.volver), cuerpo: [T(136, 29, 'Lo que sé de ti, y cómo borrarlo', { p: 500, lh: 36, n: 2, tag: 'h2' }), ...DATOS.map(([t, n], i) => N(216 + i * 124, 112, h('div', { class: 'ob-pu-caja' }, span(20, t, { p: 500 }), span(16, n, { c: 'gris', lh: 22 })))),
      T(628, 16, 'De «Contesto por ti» guardo un resumen hasta decírtelo. Otra cuenta en este celular no ve lo tuyo. Los contactos de emergencia se quedan.', { c: 'gris', lh: 22, n: 3 })], pie: [dos(744, 68, { txt: 'Borrar todo', al: ac.borrar }, { txt: 'Listo', al: ac.listo || ac.volver })] }) };
  };
  P.borrar = function (_, ac = {}) {
    const hoja = columna('ob-pu-hoja', 392, [T(462, 29, '¿Borro todo lo que sé de ti?', { p: 500, lh: 36, n: 2, titulo: true, tag: 'h2' }), T(556, 18, 'Se borra de este celular y de tu cuenta de Lurveta: recordatorios, rutinas, lugares y lo que conversamos.', { c: 'gris', lh: 26, n: 3 }), T(664, 18, 'No se puede deshacer. Tu plan y tus publicaciones no cambian.', { p: 500, lh: 26, n: 2 }), dos(744, 68, { txt: 'Sí, borra todo', al: ac.si }, { txt: 'No', al: ac.no })]);
    const n = pantalla('borrar', { cab: cabMenu('Tus datos', ac.no), cuerpo: [] }); n.append(hoja);
    return { nodo: n };
  };

  // ── Comprar sin salir de Nexa ─────────────────────────────────────────────────────────────────
  const MEDIO = { mercadopago: 'Mercado Pago', paypal: 'PayPal' };
  const NOTA = { mercadopago: 'Tarjeta, PSE o tu saldo. Se cobra en pesos.', paypal: 'Tu cuenta de PayPal o una tarjeta. Se cobra en dólares.' };
  /** 9-1. medios: [{ id, monto, moneda }] los que el servidor tiene encendidos. */
  P.pagarCon = function ({ nombre, dias, hasta, medios, sel = 0, regalo = 0 }, ac = {}) {
    let pide = false;
    const paga = boton(732, 68, '', () => { if (pide) return; (ac.pagar || nada)(medios[sel]); }, { tono: 'claro' });
    const ops = medios.map((m, i) => N(258 + i * 130, 118, h('button', { type: 'button', role: 'radio', class: 'ob-pu-plan', onclick: () => { if (pide) return; sel = i; pinta(); } }, h('span', { class: 'ob-pu-f' }, span(22, MEDIO[m.id], { p: 500 }), span(20, plata(m.monto, m.moneda), { p: 500 })), span(16, NOTA[m.id], { c: 'gris', lh: 22 }))));
    const pinta = () => { ops.forEach((o, i) => { o.el.setAttribute('aria-checked', String(i === sel)); o.el.classList.toggle('ob-si', i === sel); }); paga.el.disabled = pide; paga.el.lastChild.textContent = pide ? 'Un momento' : 'Pagar ' + plata(medios[sel].monto, medios[sel].moneda); };
    pinta();
    const grupo = columna('ob-pu-grupo', 258, ops); grupo.setAttribute('role', 'radiogroup'); grupo.setAttribute('aria-label', 'Con qué pagas');
    return { nodo: pantalla('pagar', { cab: cabMenu('Pagar', ac.volver), cuerpo: [T(136, 30, `${nombre} por ${tiempo(dias)}`, { p: 500, lh: 37, tag: 'h2' }), T(176, 17, `Hasta el ${dia(hasta)}. No se renueva solo.`, { c: 'gris', lh: 24 }), T(238, 17, '¿Con qué pagas?', { p: 500, c: 'gris', tag: 'h3' }), N(258, medios.length * 130 - 12, grupo),
      N(398 + (medios.length - 1) * 130, 96, h('div', { class: 'ob-pu-nota' }, span(16, 'Se abre su ventana encima de Nexa. Ahí pagas tú: yo no veo tu tarjeta ni toco nada.', { c: 'gris', lh: 22 }))),
      T(530 + (medios.length - 1) * 130, 16, `El mismo precio y plan que en Lurveta.com${regalo ? `, con ${regalo} Lurs de regalo` : ''}.`, { c: 'gris', lh: 22, n: 2 })], pie: [paga] }), espera: si => { pide = !!si; pinta(); }, get medio() { return medios[sel]; } };
  };
  const cobro = (nombre, aro, dentro, titulo, renglones, txt, resto, pie, ac) => ({ nodo: pantalla(nombre, { cab: cabMenu('Pagar', ac.volver), cuerpo: [centrado(276, R, aro, dentro), T(440, renglones > 1 ? 30 : 32, titulo, { p: 500, lh: renglones > 1 ? 37 : 38, n: renglones, tag: 'h2' }), T(renglones > 1 ? 528 : 484, 18, txt, { c: 'gris', lh: 26, n: renglones > 1 ? 3 : 2 }), ...resto], pie }) });
  /** 9-3. El aro da vueltas mientras el proveedor contesta. */
  P.pagoEspera = function ({ medio }, ac = {}) {
    const aro = cuenta(1 / 3), p = cobro('pago-espera', aro, linea(20, 'Un momento', { p: 500, c: 'gris', centro: true }), `Confirmando con ${MEDIO[medio]}`, 2, 'El plan se enciende cuando ellos confirman el pago. Si cierras esto, sigue igual y te aviso.', [], [boton(744, 68, 'Seguir usando Nexa', ac.seguir)], ac);
    if (!O.quieto()) O.alPaso(aro.nodo, t => { aro.nodo.style.transform = `rotate(${O.r2(t * 80 % 360)}deg)`; });
    return p;
  };
  /** 9-4 */
  P.pagoListo = function ({ nombre, hasta, regalo = 0, monto, moneda, medio }, ac = {}) {
    const dato = (y, a, b) => N(y, 54, h('div', { class: 'ob-pu-dato ob-pu-bajo' }, span(16, a, { c: 'gris' }), span(17, b, { p: 500 })));
    const aro = O.aro({ r: R, w: W, a: -90, h: 0, pr: PUNTO });
    return cobro('pago-listo', aro, dibujo('M-31 2L-9 24L33 -22', 9), `Ya tienes ${nombre}`, 1, `Hasta el ${dia(hasta)}, aquí y en Lurveta.com.${regalo ? ` Te sumé ${regalo} Lurs de regalo.` : ''}`, [dato(570, 'Pagaste', plata(monto, moneda)), dato(632, 'Con', MEDIO[medio])], [boton(744, 68, 'Empezar', ac.empezar, { tono: 'claro' })], ac);
  };
  /** En estas dos lo que importa es el texto del servidor: ahí va el lector de pantalla, no al botón. */
  const alTexto = p => {
    p.nodo.querySelectorAll('[data-titulo]').forEach(t => t.removeAttribute('data-titulo'));
    const t = p.nodo.querySelector('main p.ob-t.ob-c-gris'); t.tabIndex = -1; t.setAttribute('data-titulo', ''); return p;
  };
  const oculto = el => { el.setAttribute('aria-hidden', 'true'); return el; };
  /**
   * El servidor pregunta antes de cobrar («Ya lo compraste hace 5 minutos…»). Ningún botón viene marcado, y el de comprar queda
   * arriba: donde estaba «Pagar» está el que no compra, para que un doble toque no responda por la persona.
   */
  P.pagoPregunta = function ({ texto, boton: si, que, monto, moneda }, ac = {}) {
    let pide = false; const nacio = Date.now(), toca = fn => () => { if (!pide && Date.now() - nacio > 900) (fn || nada)(); };
    const compra = boton(656, 68, si, toca(ac.si), { tono: 'oscuro' }), no = boton(736, 68, 'No, no comprar', toca(ac.no), { tono: 'oscuro' });
    const p = alTexto(cobro('pago-pregunta', cuenta(0), oculto(linea(64, '?', { p: 500, centro: true, lh: 62 })), 'Antes de pagar', 1, texto, [N(584, 54, h('div', { class: 'ob-pu-dato ob-pu-bajo' }, span(17, que, { p: 500 }), span(17, plata(monto, moneda), { p: 500 })))], [compra, no], ac));
    p.espera = v => { pide = !!v; compra.el.disabled = no.el.disabled = pide; compra.el.lastChild.textContent = pide ? 'Un momento' : si; };
    return p;
  };
  /** Un pago de antes sigue sin resolver: se dice y no se ofrece pagar otra vez. */
  P.pagoDuda = function ({ texto }, ac = {}) {
    return alTexto(cobro('pago-duda', cuenta(0), dibujo('M0 -40L0 0L27 14', 8), 'Pago por confirmar', 1, texto, [], [boton(744, 68, 'Entendido', ac.listo)], ac));
  };
  /** 9-5 */
  P.pagoRevision = function ({ nombre }, ac = {}) {
    return cobro('pago-revision', cuenta(0), dibujo('M0 -40L0 0L27 14', 8), 'Tu banco está revisando el pago', 2, `Suele tardar minutos y con PSE puede tardar más. No pagues otra vez: apenas lo aprueben enciendo ${nombre} y te aviso.`, [], [boton(744, 68, 'Entendido', ac.listo)], ac);
  };
  /** 9-6 */
  P.pagoNo = function ({ motivo }, ac = {}) {
    return cobro('pago-no', cuenta(0), dibujo('M-27 -27L27 27M27 -27L-27 27', 9), 'El pago no pasó', 1, `${motivo} No compraste nada y tu asistencia sigue igual.`, [], [dos(744, 68, { txt: 'Otro intento', al: ac.otra }, { txt: 'Otro medio', al: ac.medio })], ac);
  };
  /** 9-7 */
  P.pagoFuera = function (_, ac = {}) {
    const p = cobro('pago-fuera', cuenta(0), null, 'Saliste sin pagar', 1, 'No se cobró nada. El plan te espera aquí o en Lurveta.com, al mismo precio.', [], [dos(744, 68, { txt: 'Volver a pagar', al: ac.otra }, { txt: 'Ahora no', al: ac.no })], ac);
    const encima = O.aro({ r: R, w: W, a: -90, h: 24, pr: 11, color: COLOR.gris }); encima.nodo.classList.add('ob-pu-encima'); p.nodo.querySelector('.ob-centro-aro').append(encima.nodo);
    return p;
  };

  /** Lo que Nexa dice en voz alta en cada una: lo mismo que se lee, para quien no mira la pantalla. */
  O.publica = {
    trae, plata, dia, tiempo, MEDIO, uso, conUso,
    di: {
      planes: ({ planes, mio }) => `La asistencia es gratis, siempre. ${planes.map(x => `${x.nombre}, ${x.id === mio ? 'que es tu plan' : x.precio.replace(/US\$([\d.,]+)/, '$1 dólares')}: ${x.nota}`).join('. ')}.`,
      plan: ({ plan, precios, funciones, extra = [] }) => `${plan === 'avanzado' ? 'Avanzado trae todo lo de Premium y además' : 'Premium trae'}: ${[...trae(plan, funciones), ...extra].join('; ')}. Cuesta ${precios.map(x => `${dolar(x.usd)} dólares por ${tiempo(x.dias)}`).join(', o ')}. No se renueva solo.`,
      pagar: ({ nombre, dias, medios }) => `${nombre} por ${tiempo(dias)}. ¿Con qué pagas? ${medios.map(m => `${MEDIO[m.id]}, ${m.moneda === 'USD' ? dolar(m.monto) + ' dólares' : Math.round(m.monto).toLocaleString('es-CO') + ' pesos'}`).join(', o ')}. Se abre su ventana y ahí pagas tú: yo no veo tu tarjeta ni toco nada.`,
      micro: '¿Cuándo quieres que te oiga? Cuando diga «nexa», con el micrófono siempre encendido y un aviso fijo; o solo si tocas la burbuja. No guardo tu voz.',
      datos: DATOS.map(x => x.join(': ')).join('. ') + '. Los contactos de emergencia se quedan. Si quieres, di «borra todo lo que sabes de mí».',
      borrar: '¿Borro todo lo que sé de ti? Se borra de este celular y de tu cuenta de Lurveta. No se puede deshacer. Tu plan y tus publicaciones no cambian.',
    },
  };
})(window.Orbita);
