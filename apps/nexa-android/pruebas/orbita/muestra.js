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

  // La Nexa pública (0.7), con los datos de las láminas 6, 7 y 9. Aquí salen todas las funciones aunque falten por programar.
  const ENC = { titulo: 'Tres portátiles', estado: 'listo', fin: 'Terminé a las 4:12 p. m., con tu celular apagado.', cols: [0, 1, 2], filas: [['Portátil', 'Memoria', 'Precio'], ['Modelo A', '16 GB', '$2.390.000'], ['Modelo B', '16 GB', '$2.480.000'], ['Modelo C', '8 GB', '$1.980.000']] };
  const TODAS = [...['rutinas_solas', 'contesto', 'resumen_dia', 'comparar', 'conversar_mas', 'estilos'].map(id => ({ id, plan: 'premium', nombre: id })), ...['rutinas_libres', 'encargos', 'dia_armado', 'contesto_fino', 'publicar_luego', 'alertas', 'informe', 'varios_equipos', 'primero'].map(id => ({ id, plan: 'avanzado', nombre: id }))];
  const PRE = [{ id: 'pase7', dias: 7, usd: 5.99 }, { id: 'pase30', dias: 30, usd: 13.99 }, { id: 'pase365', dias: 365, usd: 99.99 }], AVA = [{ id: 'avanzado30', dias: 30, usd: 18.99 }, { id: 'avanzado365', dias: 365, usd: 139.99 }];
  // Lo que manda el servidor: las creaciones van en Premium. Y sueltas, sin juntarse, que es como más ocupan
  const LLENO = [...TODAS, ...['paginas', 'modelos_3d', 'documentos'].map(id => ({ id, plan: 'premium', nombre: id })), { id: 'uso_premium', plan: 'premium', nombre: 'El doble de uso de Nexa cada 3 horas, con límite semanal' }, { id: 'uso_avanzado', plan: 'avanzado', nombre: '6 veces el uso de Gratis cada 3 horas, con límite semanal' }], SUELTO = LLENO.map(f => ({ ...f, id: 'x_' + f.id, nombre: 'Una función con un nombre largo que ocupa dos renglones' }));
  const EN24 = new Date(new Date().getFullYear() + (new Date().getMonth() > 0 ? 1 : 0), 0, 24, 12), MEDIOS = [{ id: 'mercadopago', monto: 56000, moneda: 'COP' }, { id: 'paypal', monto: 13.99, moneda: 'USD' }];
  const NX = { cada3h: 110, semana: 700, gratis: { cada3h: 55, semana: 350 }, avanzado: { cada3h: 330, semana: 1200 } };
  const M = {
    planes: () => P.planes({ mio: 'gratis', planes: [{ id: 'gratis', nombre: 'Gratis', precio: 'US$0', nota: window.Orbita.publica.uso('gratis', NX) }, { id: 'premium', nombre: 'Premium', precio: 'desde US$5,99', nota: 'Cosas que se hacen solas y más conversación' }, { id: 'avanzado', nombre: 'Avanzado', precio: 'desde US$18,99', nota: 'Todo lo de Premium, a tu medida' }] }),
    premium: () => P.plan({ plan: 'premium', precios: PRE, sel: 1, funciones: TODAS }),
    'premium-lleno': () => P.plan({ plan: 'premium', precios: PRE, sel: 1, funciones: LLENO }), 'avanzado-lleno': () => P.plan({ plan: 'avanzado', precios: AVA, funciones: LLENO }),
    'premium-suelto': () => P.plan({ plan: 'premium', precios: PRE, sel: 1, funciones: SUELTO }), 'avanzado-suelto': () => P.plan({ plan: 'avanzado', precios: AVA, funciones: SUELTO }),
    avanzado: () => P.plan({ plan: 'avanzado', precios: AVA, funciones: TODAS }),
    'mi-plan': () => P.miPlan({ nombre: 'Premium', hasta: EN24, dias: 23, filas: [['Tu uso de Nexa', 'Te queda 76 % hasta las 3 p. m.'], ['Rutinas', '4 de 10'], ['Asistencia', 'Gratis, con o sin plan']] }),
    cupo: () => P.cupo({ aviso: 'Si estás en peligro, el número de tu país es el 123.' }),
    'cupo-nuevo': () => P.cupo({ aviso: 'Si estás en peligro, el número de tu país es el 123.', lleno: { semana: true, cuando: 'el miércoles a las 12:30 p. m' } }),
    micro: () => P.micro({ siempre: true }),
    permiso: () => P.permiso({ titulo: 'Leerte los mensajes', pide: 'Para esto necesito ver tus notificaciones', hago: ['Te digo quién escribió y te lo leo', 'Respondo solo lo que me dictes'], nohago: ['No guardo los mensajes que te leo', 'No entro a la app de tu banco'], toque: 'Te abro la pantalla de Android. Busca Nexa y enciéndelo. Yo no lo toco por ti.' }),
    datos: () => P.datos({}),
    borrar: () => P.borrar({}),
    pagar: () => P.pagarCon({ nombre: 'Premium', dias: 30, hasta: EN24, medios: MEDIOS, regalo: 140 }),
    'pago-espera': () => P.pagoEspera({ medio: 'mercadopago' }),
    'pago-listo': () => P.pagoListo({ nombre: 'Premium', hasta: EN24, regalo: 140, monto: 56000, moneda: 'COP', medio: 'mercadopago' }),
    'pago-revision': () => P.pagoRevision({ nombre: 'Premium' }),
    'pago-no': () => P.pagoNo({ motivo: 'La tarjeta no tiene fondos suficientes.' }),
    'pago-fuera': () => P.pagoFuera({}),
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
    'sin-red': () => P.sinRed({ aviso: 'Si estás en peligro, el número de tu país es el 123.' }, pendientes),
    limite: () => P.limite({ aviso: 'Si estás en peligro, el número de tu país es el 123.' }, pendientes),
    avisos: () => P.avisos({ pregunta: { txt: '¿Publico «Notas 1.2» en Lurveta con esa portada?', si: 'Publicar', no: 'Todavía no' }, hoy: [{ txt: 'Bruma Estudio comentó en Faro', nota: '10:42 p. m.', nuevo: true }, { txt: '12 personas descargaron Notas', nota: '9:15 p. m.', nuevo: true }, { txt: 'No pude abrir una app', nota: '8:03 p. m. · toca para reintentar' }, { txt: 'Tu pago de Lurs quedó confirmado', nota: '6:30 p. m.' }] }),
    resultados: () => P.resultados({ pedido: 'Recomiéndame algo sin conexión', titulo: 'Encontré tres que funcionan sin conexión', items: [{ nombre: 'Faro', nota: 'Juego de Bruma Estudio', img: FARO }, { nombre: 'Notas', nota: 'App', img: NOTAS }, { nombre: 'Radar', nota: 'App', img: RADAR }] }, pendientes),
    decisiones: () => P.decisiones({ de: 2, segura: .62, titulo: 'Dejaría en revisión «Kit de sprites»', motivo: 'La descripción no dice qué incluye la descarga.', autor: 'pixelera' }, pendientes),
    entrar: () => P.entrar({ usuario: 'tu_usuario', aviso: 'Si estás en peligro, el número de tu país es el 123.' }),
    codigo: () => { const c = P.codigo({}); c.pon('482'); return c; },
    permisos: () => P.permisos({ permisos: [{ nombre: 'Micrófono', para: 'Para oírte', estado: 'dado' }, { nombre: 'Accesibilidad', para: 'Para tocar y escribir por ti', estado: 'ahora' }, { nombre: 'Contactos y llamadas', para: 'Para llamar y contestar', estado: 'falta' }, { nombre: 'Mostrar sobre otras apps', para: 'Para la burbuja', estado: 'falta' }], boton: 'Encender accesibilidad' }),
    // 0.6: pantallas 1-5, 2-5 y 3-4 con los datos del dibujo aprobado
    ajustes: () => P.ajustes({ lectura: q.has('tam') || q.has('clara') ? { si: q.has('clara'), tam: +(q.get('tam') || 0) } : null, grupos: [{ titulo: 'Voz', filas: [{ id: 'despertar', nombre: 'Despertar con «Nexa»', nota: 'Te oigo por el reconocedor de la burbuja. El del teléfono no tiene español.', si: true }, { id: 'sonidos', nombre: 'Tonos al escuchar', nota: 'Un sonido corto al empezar y al terminar', si: true }, { id: 'leer', nombre: 'Leer en voz alta', nota: 'Respuestas y mensajes', si: true }] }, { titulo: 'Conversación', filas: [{ id: 'conversa', nombre: 'Seguir oyendo entre órdenes', nota: 'Se cierra con «gracias» o con silencio', si: true }] }], problema: { titulo: 'Último problema del oído', nota: 'Hoy 12:21 · no tiene el español (código 12)' }, pista: 'Pregúntame «¿me oyes?» y te digo cómo estoy oyendo.' }),
    apps: () => P.apps({ personas: [{ nombre: 'Mamita', app: 'WhatsApp Business' }, { nombre: 'Nati', app: 'WhatsApp' }, { nombre: 'Marta Gil', app: 'Mensaje de texto' }] }),
    aprendi: () => P.aprendi({ cosas: [{ texto: '«Mamita» es tu contacto «Mamá»', nota: 'Lo aprendí el 22 de diciembre' }, { texto: 'A Mamita le hablas de tú', nota: 'Me lo dijiste hoy' }, { texto: '«Pon mi música» es tu lista de Spotify', nota: 'Lo pediste 4 veces' }] }),
  };

  // Recordatorios y citas
  const TAREA = { dia: 'Mañana', hora: 15, minuto: 0, texto: 'Entregar una tarea' };
  Object.assign(M, {
    'rec-oye': () => P.escuchando({ renglones: O.orden.partes('mañana a las 3 tengo que entregar una tarea, recuérdamelo'), promesa: 'lo guardo' }, pendientes),
    'rec-guardado': () => P.recGuardado(TAREA, pendientes),
    'rec-cita': () => P.recGuardado({ dia: 'El viernes', hora: 10, minuto: 30, texto: 'Odontología', antes: 60 }, pendientes),
    // 0.7, lámina 10: lo que se repite
    'rec-cada': () => P.recGuardado({ piezas: [['p', 'Cada mes'], ['t', 'el'], ['p', '24']], hora: 9, texto: 'Pagar Railway', pago: true, sinHora: true }, pendientes),
    'rec-cada-dia': () => P.recFalta(Object.assign({ texto: 'Pagar la luz', piezas: [['p', 'Cada mes'], ['f', '¿qué día?']] }, P.CADA.mes), pendientes),
    'rec-cada-voz': () => P.recGuardado({ piezas: [['p', 'Cada mes'], ['t', 'el'], ['p', '24']], hora: 9, texto: 'Pagar Railway', pago: true, sinHora: true, voz: true }, pendientes),
    'rec-cada-dia-voz': () => P.recFalta(Object.assign({ texto: 'Pagar la luz', piezas: [['p', 'Cada mes'], ['f', '¿qué día?']], voz: true }, P.CADA.mes), pendientes),
    'rec-cada-largo': () => P.recGuardado({ piezas: [['p', 'Todos los lunes, miércoles y viernes']], hora: 20, minuto: 30, texto: 'Tomar la pastilla de la presión con comida' }, pendientes),
    'rec-pagos': () => P.recPagos({ titulo: 'Pagos de diciembre', queda: [{ dia: '30', texto: 'Arriendo', sub: 'Cada mes, a las 9 a. m.' }], sinDecir: [{ dia: '24', texto: 'Railway', sub: 'Era ayer' }], pagados: [{ dia: '10', texto: 'Internet', sub: 'Vuelve el 10 de enero' }, { dia: '15', texto: 'Celular', sub: 'Vuelve el 15 de enero' }] }, pendientes),
    'rec-pagos-nada': () => P.recPagos({ titulo: 'Pagos de diciembre' }, pendientes),
    // 0.7, lámina 12: lo que hace sola
    solas: () => P.solas({ solas: [{ id: '1', titulo: 'Al despertar', hace: 'Leo tu agenda y los mensajes de la noche', activa: true }, { id: '2', titulo: 'Al conectar los audífonos', hace: 'Pongo tu música', activa: true }, { id: '3', titulo: 'Al llegar a la casa', hace: 'Te recuerdo sacar la basura', activa: true }, { id: '4', titulo: 'Al dormir', hace: 'Silencio, brillo bajo y reviso la alarma', activa: false }] }, pendientes),
    'encargo-nuevo': () => P.encargoNuevo({ cab: 'Te traigo', trae: 'Tres portátiles', sean: ['De menos de $2.500.000'], como: 'Que sean', tope: 'Trabajo hasta 30 minutos y te aviso. Llevas 6 de 30 encargos este mes.' }, pendientes),
    'encargo-nuevo-varios': () => P.encargoNuevo({ cab: 'Te traigo', trae: 'Un apartamento', sean: ['En Bogotá', 'De hasta $1.200.000', 'Que tenga parqueadero'], como: 'Así lo busco', tope: 'Trabajo hasta 30 minutos y te aviso. Llevas 6 de 30 encargos este mes.' }, pendientes),
    'encargo-nuevo-largo': () => P.encargoNuevo({ cab: 'Averiguo', trae: 'Qué papeles piden para sacar el pasaporte', sean: [], tope: 'Trabajo hasta 30 minutos y te aviso.' }, pendientes),
    'encargo-voy': () => P.encargoVoy({ titulo: 'Tres portátiles', estado: 'trabajando', va: 2, pasos: [{ texto: 'Buscar los modelos', estado: 'ok' }, { texto: 'Mirar precios en seis tiendas', detalle: 'Voy por la cuarta', estado: 'va' }, { texto: 'Hacerte la tabla', estado: 'falta' }], topeTxt: 'Tope de este encargo: 30 minutos. Van 11.' }, pendientes),
    'encargo-fila': () => P.encargoVoy({ titulo: 'Cursos de inglés', estado: 'fila', va: 0, pasos: [], topeTxt: 'Tope de este encargo: 30 minutos. Van 0.' }, pendientes),
    'encargo-listo': () => P.encargos({ encargos: [ENC, { titulo: 'Cursos de inglés gratis', estado: 'trabajando', resumen: 'En fila, empieza ahora' }, { titulo: 'Ideas para mi portada', estado: 'listo', resumen: 'Terminado ayer' }] }, pendientes),
    'encargos-nada': () => P.encargos({}, pendientes),
    'encargo-todo': () => P.encargoTodo(Object.assign({}, ENC, { titulo: 'Tres portátiles', texto: 'El Modelo C es el más barato, pero tiene la mitad de memoria. El Modelo A es el que mejor te sirve.' }), pendientes),
    'encargo-plan': () => P.encargoPlan({}, pendientes),
    'solas-nada': () => P.solas({}, pendientes),
    'sola-nueva': () => P.solaNueva({ cab: 'Cuando', cuando: 'Conectes los audífonos', hago: ['Pongo tu música', 'Leo los mensajes'], nota: 'Di «mejor sin los mensajes» o toca una pieza para cambiarla.' }, pendientes),
    'sola-nueva-larga': () => P.solaNueva({ cab: 'Cuando', cuando: 'Sean las 7:30 a. m., de lunes a viernes', hago: ['Leo tu agenda', 'Leo los mensajes', 'Subo el volumen', 'Prendo la linterna', 'Abro WhatsApp Business'], nota: 'Di «y también baja el brillo» o toca una pieza para cambiarla.' }, pendientes),
    'sola-una': () => P.solaUna({ activa: true, cab: 'Cuando', cuando: 'Conectes los audífonos', hago: ['Pongo tu música'], borra: 'borra la de los audífonos' }, pendientes),
    'rec-suena-pago': () => P.recSuena({ hora: 9, texto: 'Pagar Railway', pago: true }),
    'rec-falta': () => P.recFalta({ dia: 'Mañana', texto: 'Comprar el repuesto' }, pendientes),
    'rec-hora': () => P.recHora({ ...TAREA, minuto: 30 }, pendientes),
    'rec-suena': () => P.recSuena(TAREA),
    'rec-suena-largo': () => P.recSuena({ hora: 19, minuto: 15, texto: 'Llamar al taller para preguntar si ya llegó el repuesto del reloj' }),
    'rec-paso': () => P.recPaso({ ...TAREA, hace: 40 }, pendientes),
    'rec-lista': () => P.recLista({ dias: [{ dia: 'Hoy', items: [{ id: 1, texto: 'Llamar al taller', hora: 18, minuto: 0 }] }, { dia: 'Mañana', items: [{ id: 2, ...TAREA }] }, { dia: 'Viernes', items: [{ id: 3, texto: 'Odontología', hora: 10, minuto: 30, antes: 60 }] }, { dia: 'Todos los días', items: [{ id: 4, texto: 'Sacar la basura', hora: 20, minuto: 0 }] }] }, pendientes),
    'rec-lista-vacia': () => P.recLista({}, pendientes),
    'rec-borrado': () => P.recBorrado(TAREA, pendientes)
  });

  // Emergencia, cámara y mensajes
  const GENTE = [{ nombre: 'Marta Gil', nota: 'Mi hermana, termina en 24' }, { nombre: 'Andrés Peña', nota: 'Mi vecino, termina en 80' }, { nombre: 'Lucía Mora', nota: 'Una amiga, termina en 15' }], LOS3 = GENTE.map(g => g.nombre), V = window.VISTAS;
  const CHAT = [{ txt: '¿Ya saliste?' }, { txt: 'Te dejé la comida en la nevera y las llaves con el portero.' }, { txt: 'Avísame cuando llegues.' }];
  const PRUEBAS = [{ txt: 'Te oigo con la pantalla apagada', bien: true }, { txt: 'Tres toques al volumen', bien: true }, { txt: 'Puedo llamar a tus 3 contactos', bien: true }, { txt: 'Puedo mandar mensajes de texto', bien: true }, { txt: 'Falta el permiso de ubicación', bien: false }];
  Object.assign(M, {
    'ay-contactos': () => P.ayContactos({ contactos: GENTE }, pendientes),
    'ay-contactos-vacio': () => P.ayContactos({}, pendientes),
    'ay-agregar': () => P.ayAgregar({ nombre: 'Andrés Peña' }, pendientes),
    'ay-prueba': () => P.ayPrueba({ pruebas: PRUEBAS, arreglo: { txt: 'Dar el permiso' } }, pendientes),
    'ay-prueba-bien': () => P.ayPrueba({ pruebas: PRUEBAS.map(p => ({ txt: p.bien ? p.txt : 'Sé dónde estás', bien: true })) }, pendientes),
    'ay-oye': () => P.escuchando({ oido: 'ayuda, llama a Marta' }, pendientes),
    'ay-volumen': () => P.ayVolumen({ nombre: 'Marta Gil' }),
    'ay-llama': () => P.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: LOS3, ubicacion: 'enviada' }),
    'ay-llama-busca': () => P.ayLlama({ nombre: 'Maximiliano Castañeda Rodríguez', contactos: ['Maximiliano Castañeda Rodríguez'] }),
    'ay-sigue': () => P.aySigue({ nombre: 'Marta Gil', siguiente: 'Andrés Peña' }),
    'ay-falsa': () => P.ayFalsa({ contactos: LOS3 }, pendientes),
    'ay-bien': () => P.ayBien({ contactos: LOS3 }, pendientes),
    'ay-sin-senal': () => P.aySinSenal({ intento: 4 }),
    'ay-nadie': () => P.ayNadie({}),
    'cam-mirar': () => P.camMirar({ vista: V.mesa() }, pendientes),
    'cam-frente': () => P.camFrente({ vista: V.mesa(), titulo: 'Una mesa con tres cosas', cosas: [{ txt: 'Un pocillo con tinto', hora: 10, nota: 'cerca de tu mano' }, { txt: 'Unas llaves', hora: 2 }, { txt: 'Un celular boca arriba', hora: 6, nota: 'lo más cerca' }], sigue: '¿el tinto está lleno?' }, pendientes),
    'cam-papel': () => P.camPapel({ vista: V.papel(), que: 'Es un recibo de la luz', dato: '$84.300', nota: 'Pagas antes del 5 de enero', recordar: 'Recordarme pagarlo' }, pendientes),
    'cam-papel-texto': () => P.camPapel({ vista: V.papel(), texto: 'Tomar una pastilla cada ocho horas, después de las comidas, durante siete días. No suspender el tratamiento sin avisar.' }, pendientes),
    'cam-billete': () => P.camBillete({ vista: V.billete(), valor: 50000 }, pendientes),
    'cam-billete-100': () => P.camBillete({ vista: V.billete(), valor: 100000 }, pendientes),
    'cam-duda': () => P.camDuda({ vista: V.doblado() }, pendientes),
    'ms-quien': () => P.msQuien({ chats: [{ nombre: 'Marta Gil', app: 'WhatsApp', n: 3 }, { nombre: 'Taller El Tornillo', app: 'WhatsApp Business', n: 1, audio: true }, { nombre: 'Lucía Mora', app: 'WhatsApp', n: 1 }] }, pendientes),
    'ms-vacio': () => P.msQuien({}, pendientes),
    'ms-lee': () => P.msLee({ nombre: 'Marta Gil', app: 'WhatsApp', mensajes: CHAT, i: 1, avance: .5 }, pendientes),
    'ms-lee-largo': () => P.msLee({ nombre: 'Grupo del edificio', app: 'WhatsApp', mensajes: [{ de: 'Lucía', txt: 'Vecinos, mañana de 8 a 11 cortan el agua por el arreglo del tanque. Llenen un balde esta noche y dejen cerradas las llaves, porque la vez pasada se inundó el segundo piso y nos tocó pagar entre todos.' }, { de: 'Andrés', clase: 'foto' }], i: 0 }, pendientes),
    'ms-audio': () => P.msAudio({ nombre: 'Taller El Tornillo', app: 'WhatsApp Business', dura: 24 }, pendientes),
    'ms-responde': () => P.msResponde({ quien: 'Marta Gil', app: 'WhatsApp', dice: 'Ya voy para allá', pidio: 'respóndele que ya voy', fase: 'cuenta', faltan: 3, avance: .25 }, pendientes),
    'conv-habla': () => { const p = P.msAudio({ nombre: 'Taller El Tornillo', app: 'WhatsApp Business', dura: 24 }, pendientes); p.oido.estado('habla'); return p; },
    'conv-oyo': () => { const p = P.recSuena(TAREA); p.oido.oye('en diez minutos'); return p; }
  });

  const raiz = document.getElementById('raiz'), escena = O.escena(raiz); escena.clara(q.has('clara'));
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

  /** La ayuda, de principio a fin, y un billete que primero no se ve bien. Todo con la voz: no se toca ningún botón. */
  async function ayuda() {
    const oye = P.escuchando({}, pendientes); await escena.ir(oye); await espera(400);
    const dicho = 'ayuda llama a Marta'.split(' ');
    for (let i = 1; i <= dicho.length; i++) { oye.oye(dicho.slice(0, i).join(' ')); await espera(260); }
    const ll = P.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: LOS3 }); await escena.ir(ll); await espera(1100); ll.pon({ ubicacion: 'enviada' }); await espera(1500);
    const si = P.aySigue({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', avance: 0 }); await escena.ir(si);
    for (let i = 0; i <= 20; i++) { si.pon(i / 50); if (i === 12) si.oido.oye('sí'); if (i === 15) si.oido.oye('sí, ya hablé'); await espera(100); }
    await escena.ir(P.ayBien({ contactos: LOS3 }, pendientes)); await espera(1500);
    const du = P.camDuda({ vista: V.doblado() }, pendientes); await escena.ir(du); await espera(1200); du.oido.oye('ahí'); await espera(300); du.oido.oye('ahí está ya'); await espera(600);
    await escena.ir(P.camBillete({ vista: V.billete(), valor: 50000 }, pendientes)); await espera(2000); muestra.fin = true;
  }

  async function abre(p, o) {
    if (p === 'recorrido') return recorrido();
    if (p === 'ayuda') return ayuda();
    if (p === 'recordatorio') return recordatorio();
    raiz.classList.toggle('con-teclado', p === 'escribir' && q.has('teclado'));
    muestra.pantalla = M[p](); await escena.ir(muestra.pantalla, o); return muestra.pantalla;
  }
  muestra.abre = abre;
  document.fonts.load("500 20px 'Outfit'").then(() => abre(q.get('p') || 'inicio')).then(() => { muestra.listo = true; });
})(window.Orbita);
