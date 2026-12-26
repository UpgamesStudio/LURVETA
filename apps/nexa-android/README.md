# Nexa para Android

Nexa, la IA de Lurveta, como app instalable. Es un cliente: toda la inteligencia sigue en el servidor
(`/nexus/*` en api.lurveta.com). Sigue el mismo esquema que `apps/apex-gp-android` (Capacitor + Java).

## Qué hace

- **Entrar** con la cuenta de Lurveta (usuario o correo, contraseña y código 2FA si la cuenta lo tiene).
- **Chat con Nexa**: el mismo `/nexus/chat` de la web, con el historial que Nexa recuerda, las tarjetas de
  resultados y las acciones que propone. Lo que es de la web (Planes, perfil, publicaciones) se abre en el navegador.
- **Dictado**: el micrófono de la barra escribe lo que dices y, cuando pasan 1 o 2 segundos sin palabras, lo
  envía solo y lee la respuesta en voz alta (0.3). Si no dijiste nada, no envía nada. Ese silencio lo mide el
  reconocimiento de voz del teléfono: la app le pide 1,5 s, pero cada teléfono puede usar su propio tiempo.
- **Leer en voz alta**: botón «Escuchar» en cada respuesta y opción para leerlas todas.
- **Modo conversación**: por turnos, manos libres. Escucha → Nexa responde → lo lee → vuelve a escuchar.
  Cada turno es un mensaje normal de Nexa (misma cuota y mismo costo que escrito).
- **Avisos de Lurveta** (0.2): la campana lista los avisos de la cuenta (los de la web) y, si se encienden, la
  app revisa cada ~15 minutos y muestra lo nuevo como notificación de Android. Sin Firebase y sin cambios en el servidor.
- **Manos** (en prueba): con la accesibilidad de Android encendida, lo que se escribe o se dice es una orden
  para el teléfono. Se puede pedir dentro de la app (modo teléfono, el botón junto al micrófono), desde el
  **botón flotante de Nexa** que queda sobre las demás apps, o **diciendo «nexa»** (0.3).
  - **Órdenes directas** (0.3; las entiende la propia app en `Ordenes.java`, no sale nada del teléfono):
    - Música: «pon Soda Stereo en Spotify», «pon música», «pausa», «siguiente», «anterior».
    - WhatsApp y WhatsApp Business: «envíale a mamá por WhatsApp que ya voy». Busca el contacto, abre el chat
      con el texto y toca Enviar. Sin texto abre el chat y pregunta qué escribir; si dos contactos coinciden
      igual de bien pregunta a cuál, y la siguiente frase completa la orden.
    - Abrir un chat y nada más (0.4): «entra al chat de mamá», «abre WhatsApp Business y entra al chat de mamá»,
      «abre WhatsApp y busca a Juan». Va directo al chat por el número del contacto, sin buscar el nombre en la
      pantalla (en la pestaña Novedades ese mismo nombre es su estado), comprueba que quedó en un chat y no
      escribe ni envía nada. Si el contacto no existe o no está en WhatsApp, lo dice y no abre nada.
    - La pantalla, de oído (0.4): «describe lo que hay en mi pantalla», «lee la pantalla», «traduce lo que dice
      mi pantalla», «traduce la pantalla al inglés». Leer lo hace el teléfono solo. Describir y traducir se le
      piden a Nexa por `/nexus/chat` con el texto de la pantalla (hasta 1500 caracteres con la pregunta), marcado
      como dato y no como orden. Solo ve texto: fotos y dibujos todavía no (haría falta una captura y que el
      servidor reciba imágenes). Lo escrito en campos de contraseña no se lee ni se manda.
    - Llamadas: «llama a mamá», «llama al 3001234567», «llama a Laura por WhatsApp». Busca el contacto como
      esté guardado («mamá» encuentra «Mamita»), y con el permiso de llamadas marca sola; sin él deja el número
      en el marcador. Si varios contactos coinciden, pregunta a cuál.
    - Búsquedas: «busca arepas en Google», «… en YouTube», «… en TikTok», «… en Spotify», «… en la Play Store»,
      «… en Maps». Sin decir dónde, busca en la app que esté abierta si es una de esas, y si no en Google.
      «Busca … en Lurveta» se le pregunta a Nexa, que busca en el catálogo y lo cuenta.
    - Videos: «pon videos de gatos en TikTok», «pon el tráiler de Dune en YouTube»: abre los resultados y toca
      el primero (a ojo: esas apps no dejan pedir «reproduce esto» desde fuera). «Pon Soda Stereo», sin decir
      dónde, va a la app de música o video que esté abierta, o a la de música del teléfono.
    - El propio teléfono: «¿cuánta batería tengo?», «¿qué hora es?», «¿qué día es hoy?», «¿cuánto espacio me
      queda?», «¿tengo internet?», «¿en cuánto está el volumen?»; «bloquea el celular», «apaga el celular»,
      «reinicia el celular», «toma una captura», «sube/baja el volumen», «volumen al 50», «silencia el celular»,
      «sube/baja el brillo», «brillo al máximo», «prende la linterna», «activa/apaga
      el wifi», «activa/apaga el Bluetooth», «pon una alarma a las 7», «pon un temporizador de 10 minutos».
    - Pantalla, encadenadas con comas: «abre WhatsApp, toca Buscar, escribe hola, envía», «baja», «atrás»,
      «inicio», «notificaciones», «recientes», «espera 3 segundos».
  - **No hace falta el nombre exacto** (`Parecido.java`): «tik tok», «Tik», «wasap», «espotifai», «ajustes» o
    una letra cambiada por el dictado encuentran la app; igual con contactos y con botones en pantalla.
  - Una **pregunta** («¿qué hay nuevo en Lurveta?») va a Nexa (`/nexus/chat`) y la respuesta se muestra y se lee.
  - Cualquier otra cosa se le encarga a Nexa, que decide los pasos en el servidor (`POST /nexus/manos`, ver
    «El servidor»). Si el servidor aún no lo tiene publicado, la app lo dice.
  - **No hace algo distinto de lo pedido** (0.4, `Cuidado.java`). Cuando Nexa piensa los pasos y la orden era
    solo abrir, entrar, buscar o mirar, ningún paso puede enviar, responder, llamar, publicar, pagar ni borrar:
    no toca botones como «Enviar», «Responder», «Sticker» o «Llamar», ni figuras del panel de stickers o emojis,
    ni «escribe y envía» fuera de un cuadro de búsqueda. Si el siguiente paso era uno de esos, se detiene y lo
    dice en voz alta. No es un límite a lo que sí se pide: «mándale un sticker a mamá» sigue pudiendo enviarlo.
    Además, en WhatsApp pasa primero a la pestaña Chats, salvo que la orden hable de estados, llamadas o canales.
    Nació de un fallo real: «entra al chat de mamá» terminó respondiendo su estado con un sticker.
  - **Panel y botón flotante** (0.4): el botón se arrastra con el dedo y recuerda su sitio, también tras reiniciar
    o girar la pantalla. Al tocar el campo para escribir, Nexa deja de escuchar y de hablar hasta que se envíe o se
    cierre el teclado (con el campo vacío, la escucha vuelve sola), y el panel sube por encima del teclado. «Di
    nexa» sigue en pausa mientras el panel está abierto. Nexa ya no toma el eco de su propia voz como un pedido.
- **Decisiones del agente de Nexa** (0.3, solo la cuenta del dueño): en Opciones, lo que el agente decidió en la
  plataforma y espera revisión, con «De acuerdo», «No estoy de acuerdo» y «Deshacer» (`/nexus/agente`).

### Llamadas que entran

Con «Contactos y llamadas» encendido, cuando el teléfono suena Nexa baja el timbre, dice quién llama (el nombre
del contacto, o las últimas cifras si no está guardado) y pregunta «¿Contestas?». Con «sí», «contesta» o
«responde» contesta e intenta poner el altavoz; con «no», «rechaza» o «cuelga» la rechaza; si no entiende pregunta
una vez más y después la deja sonando. `LlamadasNexa.java`. Qué puede fallar en un teléfono real: que el
reconocimiento de voz no oiga bien con el timbre de fondo, que el botón de altavoz de esa marca tenga otro nombre,
y que con «No molestar» Android no deje bajar el timbre.

### Publicar un archivo del teléfono en Lurveta

«Publica en Lurveta musica.apk, ponle Musicor y saca la descripción del último PR de ana/musicor». La app busca el
archivo por su nombre (Descargas, Documentos y el resto del almacenamiento; si hay varios parecidos pregunta
cuál), le pide a Nexa el borrador (`POST /nexus/publicar/preparar`, PR #140 del servidor: nunca publica solo), lo
lee en voz alta y pregunta «¿Lo publico?». Con el «sí» sube el archivo por partes al espacio de la persona
(`/business/ws/:ws/archivos`) y lo publica con `POST /items/add`, así que pasa por el antivirus y la moderación de
siempre. Si es un juego, antes pregunta aparte por la declaración de derechos, que solo la persona puede dar.
Va sin portada (se le pone después desde la web). `Publicar.java`.

### Usarla solo de oído

El panel flotante está pensado para alguien que no ve la pantalla: dice en voz alta el resultado y también
cuando no escuchó, no entendió o algo falló; cuando Nexa pregunta algo vuelve a escuchar sola; y una orden
dictada se completa sin tocar nada (el WhatsApp se envía, la búsqueda se abre). Con TalkBack encendido el panel
no usa su propia voz: el texto es una región viva y lo lee TalkBack, para que no se pisen. Los botones del
panel y el botón flotante tienen etiqueta para TalkBack.

### «Di nexa» (experimental)

`EscuchaNexa` es un servicio en primer plano con el micrófono que deja al reconocimiento de voz del teléfono
escuchando en bucle y, cuando lo que oye contiene «nexa», abre el panel o ejecuta lo que venga después
(«nexa, pon música»). Es una decisión del dueño para su versión de prueba; hay que saber que:

- El micrófono queda abierto todo el tiempo, con una notificación fija, y gasta batería.
- Usa el reconocimiento de voz del teléfono (el de Google en la mayoría): si no trabaja sin conexión, el audio
  pasa por sus servidores. No es un detector de palabra clave hecho para esto, así que puede tardar, no oír, o
  activarse con palabras parecidas. Algunos teléfonos hacen sonar un pitido cada vez que vuelve a escuchar.
- Android no deja arrancar un servicio con micrófono al reiniciar el teléfono: vuelve a escuchar cuando se abre la app.
- Se probó un modelo sin conexión (Vosk, español pequeño): «nexa» no está en su vocabulario y con palabras
  parecidas daba demasiados falsos positivos. Un motor de palabra clave de verdad necesita una cuenta del dueño.

Desde la 0.6 (`OidoClave`, `Clave`), porque en el teléfono del dueño el micrófono aparecía en uso y Nexa no respondía
a su nombre, y no hay forma de saber la causa desde fuera:

- **No se queda reintentando en silencio.** Pide el español de varias formas (el del teléfono, `es-US`, `es-MX`…); si
  el reconocimiento dentro del teléfono da error o no nota ninguna voz habiendo sonido, pasa al reconocedor de voz del
  sistema, que es el de la burbuja (ahí el audio puede pasar por los servidores de Google); si desde el servicio de
  escucha solo llega silencio, escucha desde el servicio de accesibilidad; y si de ninguna forma oye, lo dice en voz
  alta una vez («Ahora no te oigo cuando dices mi nombre…») y avisa cuando vuelve.
- **Comprueba que el micrófono entrega sonido de verdad**: al arrancar y tras varias escuchas sin voz graba menos de un
  segundo, sin guardarlo ni enviarlo, solo para distinguir ceros exactos (Android silenciando a la app), un cuarto
  callado y sonido fuerte que el reconocedor no está notando.
- **«nexa» no es una palabra que el reconocedor conozca.** Se miran todas las versiones que entrega (hasta 5), se le
  dice qué palabra se espera donde Android lo permite, y una palabra que suena casi igual («next», «nexo», «anexa»,
  «alexa»…) despierta solo si la frase EMPIEZA con ella, y con cuidado: lo que envíe o llame pide un «sí».
- **Se puede saber qué pasa en un teléfono concreto**: la fila «Despertar con Nexa» de las opciones y la pregunta
  «nexa, ¿me oyes?» dicen por dónde oye, la última falla (su código) y cuántas escuchas hubo, cuántas con voz y
  cuántas con «nexa». De lo oído solo se recuerda, en memoria, la palabra suelta que más se pareció a «nexa».
- Lo que el Android de prueba no puede mostrar: sonido real. Sus escenas simulan cada caso; el micrófono de verdad
  solo se comprueba en el teléfono.

### «Avísame si llega alguna notificación» (0.6)

`Avisos` (reglas puras) y `MensajesNexa` (el acceso a notificaciones, el mismo que usan los mensajes y las llamadas de
WhatsApp). «Avísame si llega algo», «avísame si escribe mamita», «avísame lo de Instagram», «solo lo urgente», «por una
hora», «ya no me avises». Al llegar algo que entra en lo pedido, Nexa dice de qué app es y de quién; las que llegan
seguidas se dicen juntas, un grupo se nombra una vez, y si es un mensaje pregunta «¿Te lo leo?».

- Calla en una llamada, mientras trabaja o conversa (lo dice después) y con el teléfono en no molestar (no lo dice).
- Con el celular bloqueado dice solo la app y pide desbloquear para el resto.
- Un aviso nunca dice códigos ni claves, ni cualquier cosa de una app de banco o de dinero. Los códigos tienen su propia lectura (abajo).
- No guarda nada de lo que llega: «¿cuál fue mi última notificación?», «¿qué me llegó de Instagram?» y «¿cuántas tengo?»
  se leen del sistema en el momento. El texto de una notificación nunca es una orden y no va al servidor.

### Dentro de Lurveta (0.7)

`EnLurveta.java` entiende (`pruebas/EnLurvetaPrueba.java`) y `LurvetaNexa.java` consulta `/nexus/lurveta/*` con la sesión de la persona.

- «¿Cómo va mi última publicación?», «¿y frente a la anterior?», «¿qué me comentaron?», «respóndele al segundo que…», «¿quién me
  escribió en Lurveta?», «busca juegos ligeros en Lurveta», «ábreme la segunda», «¿cómo me fue hoy?», «avísame si me comentan».
- Después de una respuesta, lo que sigue habla de eso (cinco minutos), sin repetir de qué.
- Lo que escriben otros se lee y no se obedece, y no queda en el registro. Si no reconoce a quién o cuál, pregunta; no adivina.
- Una respuesta se lee y sale a los tres segundos, con «espera» para pararla; en la versión pública, un comentario espera el «sí».
- «Ayúdame a publicar»: archivo, título, qué es, descripción y portada (la última foto o captura, reducida y
  sin la ubicación), una pregunta a la vez; lee todo y publica solo con el «sí». Si es un juego, la declaración de derechos la hace la persona.
- Los avisos se miran cada dos minutos, solo si la persona los encendió.

### «Te cuido»: códigos y estafas (0.7)

`Codigos.java` y `Estafas.java` (reglas, `pruebas/CuidoPrueba.java`) y `CuidoNexa.java` (el teléfono).

- Un código que llega por mensaje o correo se dice número por número, con quién lo manda y si es para un pago. «¿Qué código me
  llegó?», «repítelo». En la versión de prueba se dice solo; en la pública viene apagado y se enciende por voz o en los ajustes.
- Solo con el celular desbloqueado y nunca en una llamada: ahí dice que llegó y lo lee al desbloquear o al colgar.
- El código no se guarda, no va al registro ni al servidor. Lo que llega de una app de banco sigue cerrado.
- Android 15 les tapa los códigos a las apps que ven notificaciones: Nexa ofrece bajar las notificaciones y leerlo de ahí.
- De un mensaje raro dice las señales («dice que cambió de número y pide plata») y qué hacer. Nunca asegura que sea estafa ni que
  sea seguro; no abre el enlace, no responde y no bloquea. Todo se mira dentro del teléfono.

### Entender como habla la gente (0.4)

Tres niveles, en este orden:

1. **Reglas en el teléfono** (`Ordenes.java`): lo simple y claro, al instante y sin internet. Aceptan muletillas
   («oye», «porfa»), cortesías («¿me puedes abrir…?», «quiero que busques…»), nombres mal dictados («yutub»,
   «espotifai», «briyo»), varias acciones en una frase y «no, mejor…». Brillo y volumen salen siempre por aquí
   («bájale», «no veo nada», «más duro», «silencio»), igual que «apaga la pantalla» (que solo bloquea).
2. **Plan del servidor** (`POST /nexus/plan`, contrato abajo): lo que las reglas no entienden. El modelo lee la frase
   entera y devuelve un plan corto hecho solo con acciones que la app ya ejecuta directo. `Plan.java` valida ese plan
   antes de ejecutarlo: tipos conocidos, datos en rango y nada que envíe, llame o publique si la frase no lo pidió.
3. **Tocar la pantalla paso a paso** (`POST /nexus/manos`): último recurso. Nexa no se mira ni se toca a sí misma, se
   detiene si repite sin avanzar, no abre Ajustes para lo que cambia directo, no apaga el celular sin confirmación y,
   cuando no sabe por dónde se llega a algo, consulta una vez la ruta de menús de ese modelo de teléfono.

`pruebas/habla.txt` (frases que deben salir todas) y `pruebas/habla-nuevas.txt` (frases escritas después de ajustar
las reglas, para medir sin trampa) miden el nivel 1: de las 40 nuevas, la 0.3 entendía 16 y la 0.4 entiende 31.

- «Pon el primero», «ese», «ponlo», «el segundo» abren lo que **ya está en pantalla**: esperan a que carguen los
  resultados, saltan anuncios, no tocan botones que instalan o compran y comprueban si empezó a sonar.
- «¿Qué puedes hacer?» sale de `Capacidades.java`, la única lista de capacidades: dice solo lo que está activo según
  los permisos, y la ayuda de la app sale de la misma lista.
- La pantalla se pregunta como habla la gente: «¿qué estoy viendo?», «¿qué dice ahí?», «tradúceme esto», «¿quién me
  escribió?», «¿qué puedo tocar aquí?». Dice primero lo importante; el detalle, con «sigue».
- Para describir, Nexa **mira** la pantalla: manda una captura a `POST /nexus/pantalla` (JPEG, lado mayor de 1280 px; no
  se guarda en el teléfono y Nexa no sale en ella) y dice lo que el servidor responde, así que también ve fotos y
  videos. Leer, traducir y las preguntas usan el texto de la pantalla, que es exacto; la imagen solo cuando casi no hay
  texto. Si el servidor aún no tiene esa pieza (404) o no hay captura (Android 10 o una pantalla protegida), sigue con
  el texto. Cada captura gasta un mensaje del cupo de Nexa.
- Solo se dice el resultado, nunca la bitácora de pasos, y nunca «Hecho» delante de un fallo.

### Pantalla apagada o bloqueada (0.4)

- «Nexa, prende el celular y abre TikTok»: enciende la pantalla, quita el bloqueo si no tiene PIN y sigue con la orden.
- Con PIN: Nexa lo pide en voz alta y lo marca en el teclado del bloqueo. El PIN se oye **solo** con el reconocimiento
  de voz del propio teléfono (Android 12 o más nuevo); si el teléfono no lo tiene, no se pide y lo marca la persona.
  No se guarda, no se muestra (el panel enseña «••••»), no se repite, no se registra y no sale del teléfono. Tras un
  PIN que no entra hay un solo intento más. Patrón, huella y contraseña los pone la persona.
- Si el bloqueo lo quita la persona, lo que había pedido se hace apenas desbloquea (hasta tres minutos después).
- Sin desbloquear responde: hora, batería y conexión, volumen, brillo, música (pausa, siguiente), linterna, wifi,
  bloquear y contestar llamadas. Lo que muestra mensajes, contactos o apps espera al desbloqueo.
- Riesgo que el dueño conoce: quien esté cerca oye el PIN.

### Conversación, emergencia, mensajes, cámara, recordatorios, ubicación y rutinas (0.5)

- **Conversar sin botones.** Tras un «nexa», Nexa sigue oyendo unos segundos entre órdenes y escucha sola cuando
  pregunta algo. Se cierra con «gracias» o con silencio. Con la conversación abierta, lo que envía algo pide confirmación
  si no se dijo «nexa». Los botones siguen ahí.
- **Emergencia.** «Nexa, ayuda» (o tres toques seguidos a un botón de volumen, con 3 segundos para cancelar) llama a los
  contactos de emergencia en orden y les manda un SMS con la ubicación. Los contactos se eligen en la app. Sin contactos,
  ofrece abrir el marcador con la línea de emergencias: Nexa nunca marca sola a esa línea. Si la persona nombra la
  policía, la ambulancia, los bomberos o ese número («ayuda, llame a la policía»), la línea se ofrece primero y a los contactos se
  les escribe al mismo tiempo; se les llama solo si nadie contesta la pregunta (`…/Socorro.java`). «Falsa alarma» lo detiene y avisa.
  Hay una prueba que no llama ni envía.
- **Mensajes.** Lee en voz alta los mensajes de WhatsApp y WhatsApp Business desde sus notificaciones, sin abrir el chat
  (no marca «visto»). Si el último es un audio, pregunta antes de abrir el chat para reproducirlo. Responde por la misma
  notificación: dice a quién, por dónde y qué, y espera 3 segundos por si se dice «espera». El texto de los mensajes no
  va al servidor, no se escribe en el registro del teléfono y nunca se toma como una orden.
- **Cámara.** «¿De cuánto es este billete?» toma dos fotos y solo dice el valor si las dos lecturas coinciden; nunca dice
  que un billete es auténtico. «Léeme este papel» lee letras de imprenta. Las dos cosas se hacen dentro del teléfono (lector
  de texto incluido en la app): la foto no sale de ahí y no gasta mensajes. «¿Qué tengo al frente?» sí manda una foto a
  Nexa en el servidor (`POST /nexus/pantalla`, con `origen: "camara"`) y gasta un mensaje. Ninguna foto se guarda. La cámara
  de Nexa se abre también con el teléfono bloqueado.
- **Recordatorios y citas.** «Mañana a las 3 pm tengo que entregar una tarea, recuérdamelo» se guarda de una vez y Nexa
  repite el día y la hora que entendió; solo pregunta lo que falte (qué, cuándo, o «¿de la mañana o de la noche?»). Se
  guardan en el teléfono y los despierta una alarma del sistema, así que suenan con la app cerrada y tras reiniciar. Al
  sonar, Nexa lo dice y escucha «listo» o «en 10 minutos»; sin respuesta repite a los 5 minutos, hasta tres veces, y deja
  la notificación. Las citas avisan una hora antes y a la hora, y con el permiso de calendario quedan también ahí.
  «¿Qué tengo mañana?», «borra lo de la tarea» y «deshacer». El texto de un recordatorio no va al registro del teléfono.
  La alarma del reloj («pon una alarma a las 6») y el temporizador siguen yendo a la app de reloj.
- **Ubicación.** «¿Dónde estoy?» dice la dirección del sitio («Estás en la carrera 7 número 12-40, La Candelaria,
  Bogotá»); la averigua el servicio de direcciones del propio teléfono y no pasa por el servidor de Lurveta. Sin internet
  dice las coordenadas. «Mi casa es aquí» o «mi trabajo queda en la calle 72…» guardan un lugar en el teléfono; si ya
  había uno con ese nombre, pregunta antes de cambiarlo. «Llévame a la casa» abre la navegación de Google Maps, que guía
  en voz alta; la primera vez pregunta si va caminando, en carro o en bus y lo recuerda. «Llévame a la terminal» sirve con
  cualquier sitio. Ni el sitio ni el destino se escriben en el registro del teléfono. Desde la 0.5, «¿dónde estoy?» es el
  lugar; la pantalla se pregunta con «¿qué estoy viendo?» o «¿en qué app estoy?».
- **Rutinas.** Una rutina es un nombre y una lista de pasos de los que Nexa ya sabe hacer; se guardan en el teléfono.
  Vienen dos: «buenas noches» (brillo al 5 %, música en silencio, linterna apagada y bloquear) y «buenos días» (volumen y
  brillo al 60 %, lo que hay para hoy y quién escribió). La primera vez que se pide una, Nexa cuenta lo que va a hacer y
  pregunta. Se crean por voz: «cuando diga modo clase, silencia y baja el brillo»; Nexa repite los pasos y espera el «sí».
  «¿Qué rutinas tengo?», «¿qué hace buenas noches?», «agrégale a buenas noches una alarma a las 6», «borra la rutina…» y
  «restaura las rutinas de fábrica». Una rutina no envía mensajes, no llama, no publica, no apaga el celular y no toca ni
  escribe en otras apps; tampoco llama a otra rutina. Al terminar dice en una frase lo que hizo. «Silencio» aquí es el de
  la música y los videos: el timbre de las llamadas no se toca.
- **Su propia voz.** Al abrir el micrófono, Nexa descarta una vez lo que sea igual al final de lo que acaba de decir
  (su eco); si la persona lo repite, vale. Un «no», «espera» o «cancela» nunca se descartan.
- **Sobre otras apps: la burbuja, el dial y las tarjetas.** La burbuja es el aro de Órbita y con su forma dice qué
  pasa (lista, te oye, trabaja, hecho, falló). Tocarla abre el **dial de media luna** del diseño, pegado al borde
  donde esté la burbuja: «Escribir», «Leer», «Traducir» y, girando, «Describir». Las opciones giran con el dedo, el
  punto ámbar marca la elegida y tocarla la hace; lo que resulta sale en una tarjeta negra debajo. Debajo del dial
  sigue el panel de siempre, que ya escucha: se puede hablar, escribir o decir el nombre de una opción. Con TalkBack
  cada opción es un botón con nombre. Un toque fuera lo cierra. Las preguntas de Nexa (el recordatorio que suena, el
  mensaje leído, la llamada que entra, la emergencia) salen en tarjetas con botones que valen lo mismo que decirlos.
- **Recién instalada sirve de oído.** «Leer las respuestas en voz alta» viene encendido, y «Despertar con Nexa» se
  enciende sola al dar el micrófono (mientras la persona no la haya apagado antes).

## Qué NO hace todavía

- Los avisos no llegan al instante ni con el teléfono en ahorro de batería estricto: para eso hace falta push de
  verdad (Firebase + registro de dispositivos en el servidor).
- Apagar del todo depende de cómo dibuje cada marca su menú de apagado: la app lo abre y toca «Apagar» (dos
  veces si pide confirmar); si el teléfono pide deslizar, ese gesto queda en la persona.
- Que «nexa» siga escuchando con la pantalla apagada depende de cada marca (ahorro de batería): solo se comprueba en el teléfono real.
- Llamadas de WhatsApp que entran: no las anuncia ni las contesta (no pasan por el teléfono de Android).
- Colgar por voz durante una llamada: mientras hay llamada el micrófono es de la llamada, así que Nexa no oye «cuelga».
- SMS: solo envía el de emergencia, a los contactos de emergencia.
- Billetes: lee el valor impreso; no revisa marcas de seguridad. Letra a mano: no la lee dentro del teléfono.

## Permisos

| Permiso | Para qué | Cuándo se pide |
|---|---|---|
| `INTERNET` | Hablar con api.lurveta.com | Al instalar (Android no pregunta) |
| `RECORD_AUDIO` | Dictado, modo conversación, panel flotante y «di nexa» | La primera vez que tocas el micrófono |
| `POST_NOTIFICATIONS` | Avisos de Lurveta | Al encender «Avisarme en el teléfono» en la campana |
| `RECEIVE_BOOT_COMPLETED` | Que la revisión de avisos siga tras reiniciar | Al instalar (Android no pregunta) |
| `ACCESS_NETWORK_STATE` | Android lo exige para programar la revisión solo cuando hay conexión | Al instalar (Android no pregunta) |
| `READ_CONTACTS` | Encontrar el número de un contacto para escribirle por WhatsApp o llamarlo | Al encender «Contactos y llamadas» en el modo teléfono |
| `CALL_PHONE` | Que «llama a mamá» marque sola (sin él, deja el número en el marcador) | Junto con el de contactos |
| `READ_PHONE_STATE`, `READ_CALL_LOG`, `ANSWER_PHONE_CALLS` | Saber que el teléfono suena y qué número entra, y contestar o rechazar por voz | Junto con el de contactos |
| `MANAGE_EXTERNAL_STORAGE` | Encontrar por su nombre el archivo que se va a publicar en Lurveta | Permiso especial: la primera vez que se pide publicar, Nexa abre su pantalla en Ajustes y lo enciende |
| `FOREGROUND_SERVICE` y `FOREGROUND_SERVICE_MICROPHONE` | El servicio de «di nexa» | Al instalar (Android no pregunta) |
| `WRITE_SETTINGS` | Cambiar el brillo | Permiso especial: la primera vez que se pide el brillo, Nexa abre su pantalla en Ajustes y lo enciende |
| `SET_ALARM` | Alarmas y temporizadores en la app de reloj | Al instalar (Android no pregunta) |
| `SEND_SMS` | El SMS de emergencia a los contactos de emergencia | Al preparar la emergencia en la app |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION` | La ubicación que va en el SMS de emergencia, «¿dónde estoy?», guardar lugares y abrir rutas | Al preparar la emergencia o al encender «Saber dónde estoy»; «todo el tiempo» se pide aparte y solo lo usa la emergencia |
| `CAMERA` | Billetes, papeles y «¿qué tengo al frente?» | Al encender «Ver con la cámara», o la primera vez que se pide |
| `USE_EXACT_ALARM` (y `SCHEDULE_EXACT_ALARM` hasta Android 12), `RECEIVE_BOOT_COMPLETED` | Que un recordatorio suene a su hora exacta y siga programado tras reiniciar | Al instalar (Android no pregunta) |
| `READ_CALENDAR`, `WRITE_CALENDAR` | Dejar las citas también en el calendario del teléfono | Solo si se enciende «Citas en mi calendario»; sin él los recordatorios funcionan igual |
| Acceso a notificaciones (servicio `MensajesNexa`) | Leer los mensajes de WhatsApp y WhatsApp Business, y responderlos | Se enciende a mano en Ajustes → Acceso a notificaciones; Nexa solo mira las de WhatsApp |
| Accesibilidad (servicio `ManosNexa`) | Leer la pantalla y tocar, escribir y deslizar en otras apps | Se enciende a mano en Ajustes → Accesibilidad |

Sin micrófono, sin avisos y sin accesibilidad la app funciona igual como chat.

En Android 13 o más nuevo, una app instalada a mano no puede encender la accesibilidad hasta permitirle los
«ajustes restringidos»: se intenta encender, Android lo bloquea, y entonces en la ficha de la app (⋮ arriba a la
derecha) aparece «Permitir ajustes restringidos». La app guía esos dos pasos.

## Las manos: cómo funcionan y qué límites tienen

- Las arranca siempre la persona: desde la app, el botón flotante o diciendo «nexa». El servidor no puede empezar una tarea en el teléfono.
- Leer contactos, encender el botón flotante y «di nexa» se activan en el modo teléfono (Opciones → «Que Nexa use mi teléfono»).
- En teléfonos Xiaomi, Redmi y POCO (MIUI/HyperOS) hace falta además, en la ficha de la app: «Inicio automático»,
  «Mostrar ventanas emergentes mientras se ejecuta en segundo plano» y batería «Sin restricciones»; si no, el
  sistema puede cerrar el servicio o impedirle abrir otras apps desde el panel.
- Mientras trabajan hay una burbuja en pantalla con lo que hacen y un botón **Parar**.
- **Fase de prueba, por decisión del dueño: sin lista de apps vetadas y sin confirmación por paso.** Antes de
  publicarla para más gente hay que poner esos límites (apps de banco y contraseñas, confirmación antes de
  enviar o pagar, tope de pasos por tarea, registro de lo hecho).
- Lo que Android oculta (el contenido de los campos de contraseña) tampoco se lee.
- Cuando se le encarga una tarea a Nexa, en cada paso viajan al servidor los textos y botones de la pantalla que
  esté delante (no imágenes). Eso incluye lo que haya a la vista de otras personas (un chat abierto, por ejemplo).
  La Política de Privacidad tendrá que decirlo antes de publicarla.

### El servidor (lo lleva la tarea dueña del código de Nexa)

**`POST /nexus/plan`** (pedido en la 0.4): recibe `{ frase, contexto: { paquete, sitio, equipo, anterior? }, acciones }` y
responde una de cuatro cosas: `pasos` (1 a 6 acciones de `Plan.ACCIONES` con sus datos), `pregunta` (una sola, corta),
`charla: true` (va a `/nexus/chat`) o `improvisar: true` (va a `/nexus/manos`). Mientras el servidor responda 404, la
app sigue como antes. `pruebas/servidor-prueba.cjs` lo simula para las pruebas del emulador. No gasta del cupo del chat.

Desde la 0.6 la app manda además `version` (`Plan.VERSION`, «0.6.0»): solo así el servidor devuelve en un paso
`whatsapp` los campos nuevos `modo` (`pregunta`, `saludo`), `destino` (`aqui`, `app`) y `literal` (`si`). Un servidor
que no los conozca sigue sirviendo: la app arma la pregunta o el recado con sus reglas (`Redaccion`).

**`POST /nexus/redactar`** (0.6): `{ dicho, trato: tu|usted, tipo: recado|pregunta }` → `{ ok, texto }`. Solo se llama
cuando las reglas del teléfono dejan dudoso un mensaje, y solo viaja lo que la persona dictó. Lo que vuelve se revisa
en el teléfono (`Redaccion.pulidoVale`: una línea, sin enlaces ni cifras nuevas, con su «?» si era pregunta) y se dice
en voz alta antes de enviar. Con 404, `NO_REDACTADO` o cualquier fallo, sale el texto del teléfono.

**`POST /nexus/pantalla`** (0.4): `{ imagen: "data:image/jpeg;base64,…", modo: describir|traducir|preguntar, pregunta?, idioma? }`
→ `{ ok, texto }`. 413 = imagen muy pesada (la app reintenta una vez, más pequeña); 429 y 402 se dicen tal cual.

**`POST /nexus/manos`** recibe además `acciones` (lo que la app hace directo) y puede responder con una de ellas
(`buscar`, `musica`, `brillo`, `volumen`…) en vez de tocar la pantalla.

Los puntos 1 y 2 están hechos en la PR #137 (`rutas/nexusManos.js`); mientras no esté publicada, la app responde
«todavía no puedo pensar los pasos» y no muestra las decisiones del agente.

1. **`POST /nexus/manos`** — el cerebro. Sesión Bearer como `/nexus/chat`. La app llama una vez por paso:

   ```
   → { "tarea": "mándale a mamá por WhatsApp que llego tarde",
       "paso": 0,
       "pantalla": { "paquete": "com.whatsapp", "ancho": 1080, "alto": 2400, "android": 34,
                     "nodos": [ { "i": 0, "c": "TextView", "t": "Chats", "k": 1, "r": [0,120,1080,260] }, … ] },
       "historial": [ { "accion": "abrir_app", "ok": true, "texto": "Abrí WhatsApp" }, … ],   // últimos 12
       "apps": [ { "nombre": "WhatsApp", "paquete": "com.whatsapp" }, … ] }                    // solo en el paso 0
   ← { "accion": { "tipo": "tocar", "i": 7, "nota": "Abriendo el chat de mamá" } }
   ```

   Campos de cada nodo: `i` índice, `c` clase corta, `t` texto, `d` descripción, `k` se puede tocar, `e` se puede
   escribir, `s` se puede deslizar, `m` marcado, `p` campo de contraseña (sin texto), `r` caja `[izq, arriba, der, abajo]`.
   Hasta 300 nodos por pantalla, textos de 160 caracteres como mucho.

   Acciones que la app sabe ejecutar: `abrir_app {app|paquete}`, `tocar {i | texto | x,y}`,
   `escribir {texto, i?, enviar?}`, `enviar`, `deslizar {direccion: abajo|arriba|izquierda|derecha}`, `atras`,
   `inicio`, `recientes`, `notificaciones`, `esperar {ms}`, `fin {mensaje}`, `preguntar {mensaje}`. `nota` es opcional
   y se muestra en la burbuja. La app corta a los 40 pasos.

   Desde la 0.3 la app también ejecuta, si el cerebro las pide: `musica {texto?, app?}`,
   `whatsapp {contacto, texto?, app?}`, `buscar {texto, donde?: google|youtube|maps}`, `media {tecla: pausa|siguiente|anterior|play}`,
   `volumen {direccion: subir|bajar}`, `bloquear`, `captura`, `ajustes_rapidos`, `apagar {modo: apagar|reiniciar|menu}`,
   `info {que: bateria|hora|fecha|almacenamiento|volumen|red}`, `linterna {estado}`, `ajuste {cual: wifi|bluetooth, estado}`,
   `alarma {hora, minuto}`, `temporizador {segundos}`, `llamar {contacto, app?}`, `brillo {direccion | nivel}`,
   `volumen {nivel}`, `video {texto, app?: youtube|tiktok}`; `buscar` acepta además `donde: tiktok|spotify|play store`
   (`estado` es `encender` o `apagar`; `nivel` va de 0 a 100).

   Errores: `401` cierra la sesión en la app; `404`, `405` o `501` se leen como «todavía no existe»; cualquier otro
   `4xx/5xx` con `{ error }` se le muestra a la persona. Decidir en el servidor: cuota o cobro por paso, y si en
   esta fase solo responde a la cuenta del dueño.
2. **Órdenes al agente de la plataforma**: `GET /nexus/agente` (estado y decisiones que esperan revisión),
   `POST /nexus/agente/decisiones/:id/revisar { acuerdo }` y `POST /nexus/agente/decisiones/:id/deshacer`. Solo
   responden a la cuenta del dueño; la app las usa en «Decisiones de Nexa en Lurveta».
3. **Avisos al instante** (opcional): registro del dispositivo y envío por Firebase Cloud Messaging. Necesita un
   proyecto de Firebase creado por el dueño y su `google-services.json`.
4. **Publicar desde el teléfono**. El servidor está en la PR #140: `POST /nexus/publicar/preparar { orden, archivo: { nombre, bytes, tipo } }`
   devuelve `{ borrador: { title, category, description, tags, guiaInstalacion }, fuente, avisos, requiereDeclaracion }` y
   nunca publica solo. La app ya hace su parte (`Publicar.java`): `GET /business/me` (o `POST /business/me/almacenamiento`),
   `POST /business/ws/:ws/archivos`, `…/partes` y `PUT` a cada dirección firmada (sin la sesión), `…/completar` y
   `POST /items/add { ...borrador, archivoId, declaraDerechos? }`. Mientras la #140 no esté publicada la app lo dice.

## Seguridad y privacidad

- La sesión es el token que `/auth/login` da a las apps instaladas (30 días). Se guarda en el almacenamiento
  privado de la app (`allowBackup=false`), en la interfaz y en la parte nativa (para revisar avisos con la app
  cerrada); la contraseña no se guarda.
- La página solo carga su propio código y solo se conecta a `https://api.lurveta.com` (CSP en `www/index.html`).
  Las respuestas se pintan como texto: nada de lo que llega se ejecuta ni se abre como enlace.
- La app no graba ni guarda audio. El dictado lo hace el servicio de reconocimiento de voz del teléfono
  (normalmente el de Google), que puede procesar el audio en sus servidores según cómo esté configurado el teléfono.
- El servidor ya acepta el origen de Capacitor (`https://localhost`, `modulos/config.js`): no hizo falta tocar el backend.

## Dónde está cada cosa

- `www/` — la interfaz, sin dependencias. `www/orbita/` es el diseño Órbita (el aro, el dial, las pantallas y sus
  reglas: cada pantalla recibe datos y acciones y no sabe nada del teléfono). `www/nexa.js` es la unión: pone esas
  pantallas con datos de verdad, habla con el servidor y con el teléfono, y lleva la conversación (decir, escuchar sola
  tras una pregunta, «antes de enviar» con su lectura y sus 3 segundos). La letra Outfit va dentro de la app: no se
  baja nada de fuera.
- `android/app/src/main/java/com/lurveta/nexa/VozNexa.java` — voz nativa (`window.NexaNativo`); `NexaVozPlugin.java` la engancha antes de que cargue la página.
- `…/TelefonoNexa.java` — avisos y manos para la interfaz (`window.NexaTelefono`). `AvisosNexa.java` y `AvisosJob.java`: la
  revisión periódica. `ManosNexa.java`: el servicio de accesibilidad. `Ajustes.java` y `Red.java`: sesión y peticiones nativas.
- `android/app/src/debug/` — solo en la versión de prueba: `PruebaOrden` (receptor no exportado, para probar con adb en
  el emulador) y permiso de http únicamente hacia `10.0.2.2` (el servidor simulado de las pruebas).
- `…/Ordenes.java` — las órdenes directas (Java puro) y `…/Parecido.java` — nombres parecidos; se prueban sin Android con
  `pruebas/OrdenesPrueba.java` y `pruebas/ParecidoPrueba.java`. Antes de reconocer nada, `…/Negacion.java` mira lo que se pide que
  no y lo que se retira («no suba el volumen», «…, mejor no»), y `…/Varias.java` las frases con dos órdenes; `…/PlanNo.java` usa el
  mismo criterio para frenar un plan del servidor que haga lo contrario (`pruebas/NegacionPrueba.java` y `PlanNoPrueba.java`).
  `PanelNexa.java`: botón flotante y panel. `EscuchaNexa.java`: «di nexa».
- `…/Capacidades.java` — la lista única de lo que sabe hacer; `…/Plan.java` — valida el plan del servidor; `…/Cuidado.java` — el
  freno a lo que nadie pidió. Pruebas sin Android: `pruebas/CapacidadesPrueba.java`, `PlanPrueba.java`, `CuidadoPrueba.java` y
  `HablaPrueba.java` (frases de habla real en `habla.txt` y `habla-nuevas.txt`).
- `…/EmergenciaNexa.java` — contactos de emergencia, llamadas y SMS. `…/MensajesNexa.java` — lee las notificaciones de WhatsApp;
  `…/Mensajes.java` (Java puro) decide cómo se dicen. `…/CamaraNexa.java` — la pantalla que toma la foto; `…/Lector.java` — lee letras
  dentro del teléfono; `…/Billetes.java` (Java puro) — de cuánto es un billete. Pruebas sin Android: `MensajesPrueba.java` y `BilletesPrueba.java`.
- `…/Recordatorios.java` (Java puro) — entiende el pedido, calcula el día y la hora y arma lo que se dice; `…/RecordatoriosNexa.java` —
  los guarda, programa la alarma y los hace sonar; `…/RecordatorioAviso.java` — recibe la alarma, el arranque del teléfono y los
  botones del aviso. Prueba sin Android: `RecordatoriosPrueba.java`, con el reloj fijo.
- `…/Lugares.java` (Java puro) — entiende «¿dónde estoy?», «mi casa es aquí» y «llévame a…», lee una dirección en voz alta y arma la
  ruta; `…/UbicacionNexa.java` — la posición, la dirección, los lugares guardados y abrir el mapa. Prueba sin Android: `LugaresPrueba.java`.
- `…/Rutinas.java` (Java puro) — qué es una rutina, cómo se pide, cómo se crea por voz y qué cabe en ella; `…/RutinasNexa.java` — las
  guarda en el teléfono. Prueba sin Android: `RutinasPrueba.java`.
- `pruebas/emulador/` — la prueba en un Android de prueba (`.github/workflows/nexa-android-emulador.yml`): tramo 04 (las 61 de la 0.4)
  y tramo 05 (lo nuevo). `Imagenes.java` dibuja las «fotos» de la cámara: letras sobre un fondo liso, no fotos de billetes.
- `pruebas/interfaz.cjs` — la interfaz en un navegador con tamaño de celular (API, voz y teléfono simulados): recorre la
  app pantalla por pantalla y, con `CAPTURAS=carpeta`, guarda una captura de cada una a 390 × 844, el marco del diseño
  aprobado, para compararlas una a una. `pruebas/orbita/` prueba el diseño solo, sin la unión.
- `pruebas/servidor-prueba.cjs` — servidor simulado (avisos y un cerebro de guion) para probar en el emulador.
- `.github/workflows/apk-nexa.yml` — corre la prueba y compila el APK (artefacto «Nexa-apk»).

## Compilar

```
cd apps/nexa-android
npm install
npm run apk        # android/app/build/outputs/apk/prueba/debug/app-prueba-debug.apk
```

Hace falta el SDK de Android (plataforma 36) y Java 21. Sin los secretos `NEXA_KEYSTORE_*` sale una versión de
prueba firmada con una clave temporal: para actualizarla hay que desinstalar la anterior. Para repartirla a más
personas hace falta una clave de firma propia guardada en los secretos del repositorio.

### Lo que hace sola (0.7)

`Automaticas.java` entiende cuándo y qué, en cualquier orden («pon mi música cuando conecte los audífonos», «avísale a mamá
cuando llegue a casa»); `AutomaticasNexa.java` recibe las señales de Android y las cumple.

| Señal | De dónde sale |
|---|---|
| despertar | el primer desbloqueo de la mañana, después del mensaje del día |
| dormir | «buenas noches», «me voy a dormir», o de noche al ponerlo a cargar |
| audífonos, carro | Android avisa al conectarlos; el carro se reconoce por el bluetooth que la persona confirmó, o por el modo carro |
| cargador | Android avisa |
| llegar, salir | la ubicación aproximada, solo si hay alguna guardada; entra a 150 m y sale a 300 m |
| una hora | alarma exacta, y sigue tras reiniciar |

- Antes de hacerla la dice y espera unos segundos: «espera» la frena. En una llamada, en una emergencia o con un banco delante no arranca.
- Escribir o llamar pregunta siempre. Pagar, borrar, publicar y apagar el celular no se pueden guardar.
- Lo que abre una pantalla o lee lo privado espera a que se desbloquee. Todo queda en el teléfono; el lugar no va al registro.
- En la pública vienen con Premium (hasta 10) y Avanzado (sin tope): lo dice el servidor. Los recordatorios, también los que se repiten, son gratis.
- Pruebas: `AutomaticasPrueba.java` (unas 250 frases) y el tramo 19 del emulador.
