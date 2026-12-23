/* Órbita · muestra: cada pantalla con los datos inventados del diseño. */
(function (O) {
  'use strict';
  const q = new URLSearchParams(location.search), P = O.pantallas;
  if (q.has('quieto')) O.forzarQuieto = true;
  if (q.has('t')) O.reloj.fijo = +q.get('t');

  const dibujo = (fondo, dentro) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 222 280"><rect width="222" height="280" fill="${fondo}"/>${dentro}</svg>`);
  const FARO = dibujo('#1E3A5C', '<circle cx="166" cy="48" r="24" fill="#F6D9A8"/><path d="M80 60h26l8 114H72z" fill="#E9E4DA"/><path d="M77 92h32l2.500 30h-37zM73.500 144h39l2 30h-42z" fill="#C2473B"/><path d="M82 38h22v22H82z" fill="#F6D9A8"/><path d="M78 38l15-16 15 16z" fill="#C2473B"/>');
  const NOTAS = dibujo('#3A2F6B', '<rect x="40" y="38" width="110" height="110" rx="18" fill="#C9BEFF"/><path d="M60 68h60M60 92h60" stroke="#3A2F6B" stroke-width="7"/>');
  const RADAR = dibujo('#12433A', '<circle cx="111" cy="96" r="54" fill="none" stroke="#8FE0C2" stroke-width="6"/><circle cx="111" cy="96" r="8" fill="#F6D9A8"/>');
  const RENGLONES = [['Escríbele a'], [{ p: 'Camila Rojas' }], ['por', { p: 'WhatsApp' }], [{ p: 'Ya voy para allá' }]];
  const PASOS = quien => [{ verbo: 'Abriendo', hecho: 'Abrí WhatsApp', ahora: 'Abro WhatsApp', falta: 'Abrir WhatsApp' }, { verbo: 'Buscando', hecho: `Abrí el chat de ${quien}`, ahora: `Busco el chat de ${quien}`, falta: `Buscar el chat de ${quien}` }, { verbo: 'Escribiendo', hecho: 'Escribí «Ya voy para allá»', ahora: 'Escribo «Ya voy para allá»', falta: 'Escribir «Ya voy para allá»' }, { verbo: 'Enviando', hecho: 'Lo envié', ahora: 'Lo envío', falta: 'Enviar' }];
  const NOMBRES = ['Tomás Rey', 'Camila Rojas', 'Camila Díaz', 'Andrés'];
  const pendientes = { pendientes: true };

  const M = {
    inicio: () => P.inicio({}, pendientes),
    lista: () => P.lista({}, pendientes),
    grande: () => P.inicioGrande({}),
    conversacion: () => P.conversacion({ turnos: [{ de: 'tu', txt: '¿Qué puedes hacer?' }, { de: 'nexa', txt: 'Manejo tu teléfono por ti.', filas: P.PUEDO }] }, pendientes),
    escuchando: () => P.escuchando({ renglones: RENGLONES }, pendientes),
    largo: () => P.largo({ texto: 'Dile a Tomás que mañana llego un poco más tarde porque primero tengo que pasar por el repuesto del reloj, que si quiere vaya abriendo él y que me guarde el cargador que dejé en la mesa' }, pendientes),
    escribir: () => P.escribir({ ejemplos: ['Abre Lurveta', 'Busca relojes en Google', '¿Qué dice esta pantalla?'], valor: 'Llama a Cam' }, pendientes),
    enviar: () => P.enviar({ otro: 'Tomás', quien: 'Camila Rojas', app: 'WhatsApp', dice: 'Ya voy para allá', fase: 'cuenta', faltan: 2, avance: .62 }, pendientes),
    'enviar-grande': () => P.enviar({ quien: 'Camila Rojas', app: 'WhatsApp', dice: 'Ya voy', fase: 'cuenta', faltan: 2, avance: .62, grande: true }),
    leyendo: () => P.enviar({ otro: 'Tomás', quien: 'Camila Rojas', app: 'WhatsApp', dice: 'Ya voy para allá', fase: 'lee', pieza: 1 }, pendientes),
    cambiar: () => P.cambiar({ nombres: NOMBRES, sel: 1 }, pendientes),
    cual: () => P.cual({ nombre: 'Camila', contactos: [{ nombre: 'Camila Rojas', nota: 'Celular terminado en 24' }, { nombre: 'Camila Díaz', nota: 'Celular terminado en 80' }] }, pendientes),
    apagar: () => P.apagar({}, pendientes),
    orden: () => P.orden({ pasos: PASOS('Camila Rojas'), p: 2.55 }, pendientes),
    hecho: () => P.orden({ pasos: PASOS('Camila Rojas'), p: 4 }, pendientes),
    llamada: () => P.llamada({ nombre: 'Camila Rojas' }),
    'no-entendi': () => P.noEntendi({ oido: 'pon lo de ayer' }, pendientes),
    'no-pude': () => P.noPude({ en: 2, de: 4, motivo: 'Laura no está en tus contactos', hecho: 'No escribí ni envié nada.', salidas: [{ txt: 'Buscar otro nombre' }, { txt: 'Dictar el número' }] }, pendientes),
    'sin-red': () => P.sinRed({}, pendientes),
    limite: () => P.limite({}, pendientes),
    avisos: () => P.avisos({ pregunta: { txt: '¿Publico «Notas 1.2» en Lurveta con esa portada?', si: 'Publicar', no: 'Todavía no' }, hoy: [{ txt: 'Bruma Estudio comentó en Faro', nota: '10:42 p. m.', nuevo: true }, { txt: '12 personas descargaron Notas', nota: '9:15 p. m.', nuevo: true }, { txt: 'No pude abrir una app', nota: '8:03 p. m. · toca para reintentar' }, { txt: 'Tu pago de Lurs quedó confirmado', nota: '6:30 p. m.' }] }),
    resultados: () => P.resultados({ pedido: 'Recomiéndame algo sin conexión', titulo: 'Encontré tres que funcionan sin conexión', items: [{ nombre: 'Faro', nota: 'Juego de Bruma Estudio', img: FARO }, { nombre: 'Notas', nota: 'App', img: NOTAS }, { nombre: 'Radar', nota: 'App', img: RADAR }] }, pendientes),
    decisiones: () => P.decisiones({ de: 2, segura: .62, titulo: 'Dejaría en revisión «Kit de sprites»', motivo: 'La descripción no dice qué incluye la descarga.', autor: 'pixelera' }, pendientes),
    entrar: () => P.entrar({ usuario: 'tu_usuario' }),
    codigo: () => { const c = P.codigo({}); c.pon('482'); return c; },
    permisos: () => P.permisos({ permisos: [{ nombre: 'Micrófono', para: 'Para oírte', estado: 'dado' }, { nombre: 'Accesibilidad', para: 'Para tocar y escribir por ti', estado: 'ahora' }, { nombre: 'Contactos y llamadas', para: 'Para llamar y contestar', estado: 'falta' }, { nombre: 'Mostrar sobre otras apps', para: 'Para la burbuja', estado: 'falta' }], boton: 'Encender accesibilidad' }),
    ajustes: () => P.ajustes({ grupos: [{ titulo: 'Voz', filas: [{ id: 'leer', nombre: 'Leer las respuestas en voz alta', si: true }, { id: 'despertar', nombre: 'Despertar con «Nexa»', nota: 'Micrófono siempre encendido', si: true }] }, { titulo: 'Teléfono', filas: [{ id: 'burbuja', nombre: 'Burbuja sobre otras apps', nota: 'La mueves con el dedo', si: true }, { id: 'contactos', nombre: 'Contactos y llamadas', si: true }, { id: 'avisos', nombre: 'Avisarme de Lurveta', nota: 'Revisa cada 15 minutos' }] }, { titulo: 'Pantalla', filas: [{ id: 'lista', nombre: 'Inicio en lista', nota: 'Sin dial, con botones grandes' }] }] })
  };

  // Recordatorios y citas
  const TAREA = { dia: 'Mañana', hora: 15, minuto: 0, texto: 'Entregar una tarea' };
  Object.assign(M, {
    'rec-oye': () => P.escuchando({ renglones: O.orden.partes('mañana a las 3 tengo que entregar una tarea, recuérdamelo'), promesa: 'lo guardo' }, pendientes),
    'rec-guardado': () => P.recGuardado(TAREA, pendientes),
    'rec-cita': () => P.recGuardado({ dia: 'El viernes', hora: 10, minuto: 30, texto: 'Odontología', antes: 60 }, pendientes),
    'rec-falta': () => P.recFalta({ dia: 'Mañana', texto: 'Comprar el repuesto' }, pendientes),
    'rec-hora': () => P.recHora({ ...TAREA, minuto: 30 }, pendientes),
    'rec-suena': () => P.recSuena(TAREA),
    'rec-suena-largo': () => P.recSuena({ hora: 19, minuto: 15, texto: 'Llamar al taller para preguntar si ya llegó el repuesto del reloj' }),
    'rec-paso': () => P.recPaso({ ...TAREA, hace: 40 }, pendientes),
    'rec-lista': () => P.recLista({ dias: [{ dia: 'Hoy', items: [{ id: 1, texto: 'Llamar al taller', hora: 18, minuto: 0 }] }, { dia: 'Mañana', items: [{ id: 2, ...TAREA }] }, { dia: 'Viernes', items: [{ id: 3, texto: 'Odontología', hora: 10, minuto: 30, antes: 60 }] }, { dia: 'Todos los días', items: [{ id: 4, texto: 'Sacar la basura', hora: 20, minuto: 0 }] }] }, pendientes),
    'rec-lista-vacia': () => P.recLista({}, pendientes),
    'rec-borrado': () => P.recBorrado(TAREA, pendientes)
  });

  const raiz = document.getElementById('raiz'), escena = O.escena(raiz);
  const espera = ms => new Promise(ok => setTimeout(ok, ms));
  const muestra = window.muestra = { M, escena, lista: Object.keys(M), hechos: [], listo: false };

  /** La animación aprobada, con las piezas de verdad: girar el dial, hablar, oír la orden, cambiar a quién, contar y enviar. */
  async function recorrido() {
    const ini = P.inicio({ sel: 0 }, pendientes); await escena.ir(ini); await espera(500);
    await ini.dial.ve(1, 650); await espera(700);
    const oye = P.escuchando({}, pendientes); await escena.ir(oye);
    const dicho = 'escríbele a Camila Rojas por WhatsApp ya voy para allá'.split(' ');
    for (let i = 1; i <= dicho.length; i++) { oye.oye(dicho.slice(0, i).join(' ')); await espera(210); }
    oye.nivel(0); await espera(500);
    let quien = 'Camila Rojas';
    const di = ms => t => new Promise(ok => setTimeout(() => ok(true), ms + t.length * 12));
    const cuenta = (antes) => new Promise(async ok => {
      const pan = P.enviar({ quien, otro: quien === NOMBRES[0] ? 'Camila' : 'Tomás', app: 'WhatsApp', dice: 'Ya voy para allá', fase: 'lee', pieza: -1 }, { ...pendientes, cambiar: () => { sal.espera(); ok('cambiar'); } });
      const sal = O.orden.salida({ textos: [`Le escribo a ${quien}`, 'por WhatsApp', 'Ya voy para allá'], hablar: di(700), callar() {}, alCambio: e => pan.pon(e, sal ? sal.avance() : 0), enviar: () => ok('enviar') });
      pan.une(sal); await escena.ir(pan); sal.lee();
      if (antes) { while (sal.fase !== 'cuenta') await espera(50); await espera(1100); pan.piezas[0].click(); }
    });
    await cuenta(true);
    const cam = P.cambiar({ nombres: NOMBRES, sel: 1 }, pendientes); await escena.ir(cam); await espera(300); await cam.dial.ve(0, 600); quien = NOMBRES[0]; await espera(400);
    await cuenta(false);
    const ord = P.orden({ pasos: PASOS(quien) }, pendientes); await escena.ir(ord);
    for (let i = 1; i <= 4; i++) { await espera(150); await ord.avanza(i); }
    await espera(1300); await escena.ir(M['no-entendi']()); await espera(2000);
    muestra.fin = true;
  }

  /** Un recordatorio de principio a fin: se dice, el punto se pone en la hora, suena y queda listo. */
  async function recordatorio() {
    const oye = P.escuchando({ promesa: 'lo guardo' }, pendientes); await escena.ir(oye); await espera(300);
    const dicho = 'mañana a las 3 tengo que entregar una tarea recuérdamelo'.split(' ');
    for (let i = 1; i <= dicho.length; i++) { oye.oye(dicho.slice(0, i).join(' ')); await espera(230); }
    oye.nivel(0); await espera(500);
    await escena.ir(M['rec-guardado']()); await espera(2200); await escena.ir(M['rec-suena']()); await espera(2600); muestra.fin = true;
  }

  async function abre(p, o) {
    if (p === 'recorrido') return recorrido();
    if (p === 'recordatorio') return recordatorio();
    raiz.classList.toggle('con-teclado', p === 'escribir' && q.has('teclado'));
    muestra.pantalla = M[p](); await escena.ir(muestra.pantalla, o); return muestra.pantalla;
  }
  muestra.abre = abre;
  document.fonts.load("500 20px 'Outfit'").then(() => abre(q.get('p') || 'inicio')).then(() => { muestra.listo = true; });
})(window.Orbita);
