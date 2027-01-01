# Nexa · IA de Lurveta (Rediseño 01)

El asistente se llama **Nexa** de cara al público. Es un cambio de interfaz: el backend, los modelos, los prompts, los límites y los cobros no se tocaron.

## Qué se conserva (compatibilidad)

| Elemento | Valor |
|---|---|
| Endpoints | `/nexus/chat`, `/nexus/historial`, `/nexus/cuota` (sin cambios de contrato) |
| Almacenamiento local | `nx_hist_inv` (historial de invitado), `token`, `user_admin` |
| IDs y funciones | `#nxPanel`, `#nxMsgs`, `#nxForm`, `#nxInput`, `#nxMic`, `#nxSend`, `#nxCuota`, `#nxFab`, `nxToggle()`, `nxClose()`, `nxExpand()`, `nxEnviar()`, `nexusPreguntar()` |
| Archivos | `public/js/12-nexus.js` (lógica), `public/upgames-nexus-plus.js` (barra de búsqueda y compatibilidad: sin cambios) |

No hizo falta ninguna migración.

## Dónde vive

- Marcado: `public/biblioteca.html` (`#nxPanel`).
- Lógica: `public/js/12-nexus.js` → `public/script.js` (`node scripts/unir-js.js`).
- Estilos: bloque «Nexa» de `public/lurveta-ui.css` → `public/upgames-app.css` (`node scripts/unir-css.js`). Usa los tokens de `lurveta-one.css` (`--lv-*`), así que el tema claro sale de los mismos valores.
- Arte del núcleo: `public/nexa/nucleo.{avif,webp,jpg}` (880 × 684), recortado de la referencia aprobada 797678.png, sin textos ni botones. Se pide solo al abrir la bienvenida. En tema claro se invierte por CSS.

## Comportamiento

- Bienvenida (sin mensajes): núcleo, titular y tres tarjetas. «Explorar Lurveta» y «Aprender algo nuevo» envían una pregunta real; «Resolver una duda» pone el foco en el compositor.
- Primer mensaje: la bienvenida se contrae y se desvanece (solo `transform`/`opacity`). «Nuevo chat» la restaura.
- Móvil: pantalla completa bajo la cabecera real de Lurveta (`--nx-top`) y por encima del teclado (`--nx-kb`, vía `visualViewport`). Escritorio: ventana flotante; expandida centra el contenido.
- El núcleo se pausa con el panel cerrado y no se anima con `prefers-reduced-motion`.
- Al cerrar, el foco vuelve al control que abrió el panel.
- Es modal (`aria-modal="true"`, el foco no sale del panel) en móvil y expandido; la ventana flotante de escritorio no lo es.
- Enviar y «Nuevo chat» esperan a que termine la carga del historial; «Nuevo chat» solo vacía la conversación si el servidor confirmó el borrado.

## Renombre global

Todo el texto que ve la persona (interfaz, legales, Academy, Blogs, Economía/Premium, admin, correos) y el nombre con que se presentan los prompts dicen «Nexa». No se renombró nada técnico:

- Rutas `/nexus/*`, archivos y módulos (`modulos/nexus/`, `nexusPublish.js`, `upgames-nexus-plus.js`), variables de entorno (`NEXUS_*`), claves de almacenamiento (`nx_*`, `UG_NEXUS_*`) e identificadores de código.
- Valores guardados en base de datos: `borradoPor: 'NEXUS'`, `emisor: 'NEXUS'`, `fuente: 'NEXUS'` y las fuentes de moderación `Nexus visión` / `Nexus reglas`. La interfaz los traduce a «Nexa» al mostrarlos.
- `docs/` históricos, `marketing/` y `apps/` no se tocaron.

Pendiente del propietario: la versión legal (`modulos/versionLegal.js`) no se subió, así que el cambio de nombre en los textos legales no fuerza una nueva aceptación.

## Etapa 01.1 · Estabilización

**Inteligencia.** El proveedor (Groq) retiró los modelos que Nexa tenía fijados: toda conversación gratis caía al respaldo. Ahora:

- `modulos/nexus/llm.js`: cadenas de modelos configurables sin desplegar (`NEXA_MODELOS`, `NEXA_MODELOS_RAPIDOS`, listas separadas por comas). Si los configurados dejan de existir, se pregunta al proveedor cuáles hay (`descubrir`). Los fallos se clasifican (`autenticacion`, `modelo`, `limite`, `tiempo`, `vacia`, `herramienta`, `proveedor`) y un modelo retirado o saturado se deja en reposo en vez de reintentarse en cada mensaje.
- `modulos/nexus/intencion.js`: clasifica la intención con señales ponderadas y el contexto de la conversación (no por una sola palabra).
- `modulos/nexus/conocimiento.js`: única fuente de lo que Nexa sabe de Lurveta. Precios de Premium y de Academy se leen de su configuración real; Shield Cloud consta como proyecto futuro.
- Herramienta `academy_cursos` (solo lectura, reutiliza el catálogo de Academy; progreso solo del usuario autenticado). En peticiones educativas el servidor consulta los cursos antes de llamar al modelo y añade el acceso a Academy.
- `modoBasico` responde según la intención, avisa de la disponibilidad limitada (`limitada: true` en `/nexus/chat`) y nunca convierte una pregunta general en una búsqueda.
- Plazos: 12 s por llamada, 24 s en total en el servidor, 40 s en el cliente. Máximo 3 rondas de herramientas.
- Diagnóstico sin secretos ni textos: `GET /admin/nexus/briefing` → `sistema.nexa` (respuestas, % de respaldo y motivo, p50/p95), `fallosIAPorTipo`, `modelosIANoDisponibles`.

**Interfaz.** En móvil Nexa ocupa toda la pantalla (se ocultan cabecera, barra inferior y flotantes; al cerrar se restauran junto con el desplazamiento). El diálogo de acceso (`ugPedirSesion`) usaba la clase `.ugl`, que `lurveta-legal.css` deja invisible: ahora es `.ugs-caja`, con foco atrapado, Escape y retorno del foco. Las conversaciones se aíslan por sesión (`nxAislar`): una respuesta tardía de otra cuenta se descarta.

## Corrección del PR #84 (auditoría)

- **Moderación de imágenes.** La cadena de visión vive en `modulos/nexus/llm.js` (`NEXA_MODELOS_VISION`, hoy `qwen/qwen3.8-27b`, el único del proveedor que acepta imágenes) y, si los configurados dejan de existir, se usan los que el proveedor anuncie **con entrada de imagen**. Cuando una imagen no se puede analizar (proveedor caído, sin cupo) no se da por revisada: va a `moderacion_pendientes`, se reintenta cada 5 minutos y, tras 12 intentos, queda para revisión manual (Admin → Moderación → «Pendiente de revisión»). Las políticas no cambian.
- **Sesiones.** Cada operación de Nexa en el navegador (historial, cuota, envío, borrado, perfil) queda atada a la sesión que la inició (`nxSesion`/`nxFetch`/`nxViva` en `public/js/12-nexus.js`): usa siempre el token con el que empezó y, si la cuenta cambió, la respuesta se descarta y la petición se cancela. Al cambiar de cuenta se limpian conversación, borrador, cuota y estados de carga.
- **Economía.** `modulos/nexus/conocimiento.js` lee porcentajes, paquetes, precios y límites del código que cobra y reparte (`reparto`, `live`, `extras`, `tienda`, `upcoins`). `h23()` separa lo vigente de lo anunciado: hasta el 15 de enero de 2027 Nexa dice «cambio anunciado que hoy todavía no rige»; desde ese día, «regla vigente», sin tocar código.
- **Registros.** Del proveedor solo se guarda tipo de fallo, modelo, HTTP y un código corto validado (`codigoSeguro`); nunca el cuerpo del error. Una línea por tipo y modelo cada 5 minutos como máximo.
- **Capacidad.** Cupo por modelo según las cabeceras del proveedor (reparto entre modelos, espera corta si cabe en el plazo, respaldo inmediato si no), cola por orden de llegada con `NEXA_CONCURRENCIA` (8) peticiones simultáneas, `Retry-After` respetado y sin cadenas de reintentos. Gratis y Premium esperan igual.

## Límites de seguridad en el servidor
- **Apps vetadas** (`modulos/nexus/vetadas.js`): bancos, billeteras, inversiones, cripto y gestores de claves. `/nexus/manos` no lee su pantalla
  ni propone acciones sobre ellas, `/nexus/plan` no las abre y `/nexus/pantalla` responde 403 `APP_VETADA` si la app manda `paquete`. Sin interruptor.
  Es la segunda cerradura: la primera debe vivir en la app, que no debería mandar esas pantallas.
- **Topes por cuenta** en Mongo para plan, manos, GitHub y publicar: 30 por minuto y 3.000 por día, compartidos.
- **`NEXA_GITHUB_TOKEN`** solo se usa para la cuenta del dueño, aunque `NEXA_MANOS_TODOS=1`; su caché va aparte.
- **`POST /auth/logout`** cierra en el servidor la sesión Bearer con la que se pide (las apps instaladas). Los registros tapan las claves que van en la dirección.

## Cuando la IA se queda sin cupo

Es el límite de la cuenta de Groq de Lurveta, no el de la persona (`llm.sinCupo()`, textos en `modulos/nexus/iaAgotada.js`).

- **Del minuto:** el modelo descansa lo que diga Groq, hasta 60 segundos. **Del día o corte por gasto:** 10 minutos, y se prueba
  otra vez. No se insiste en cadena, y al pasar la cuenta a un plan de pago vuelve sola, sin reiniciar ni cambiar nada.
- `/nexus/chat` contesta lo que se pueda con datos de Lurveta y, si no, lo dice claro. Suma `sinCupo: minuto | dia | pausa | tope` a
  `limitada: true`, no gasta el mensaje y el aviso no queda en la conversación.
- `/nexus/plan`, `/manos`, `/asistir` y `/pantalla` responden 429 `{ code: 'IA_SIN_CUPO', limite, error }` y devuelven los topes
  del día. `/nexus/redactar` y «Contesto por ti» siguen con lo que ya sabían hacer sin IA.
- Si la IA falla por otra cosa, el mensaje tampoco se gasta, pero no se dice que se acabó el cupo.

## Pruebas

`node test/real/nexa.js` (navegador real, API simulada; `CAPTURAS=dir` guarda capturas). Corre en `.github/workflows/pruebas-reales.yml`.
- `node test/nexa-inteligencia.test.js`: intención, las 10 preguntas de referencia en modo respaldo, fallos simulados del proveedor y conocimiento. Con `NEXA_EVAL_REAL=1` (y clave del proveedor) repite las 10 preguntas contra el modelo real, gratis y Premium; `NEXA_EVAL_PAUSA_MS` espacia las llamadas si la clave tiene poco cupo.

## La Nexa pública (0.7)

La app sale del mismo código en dos versiones: la de **prueba** (solo la cuenta del dueño, sin límites) y la **pública**. La
pública se presenta con el canal `publica` (cabecera `X-Nexa-Canal` o `?nexa_c=`). Mientras `NEXA_PUBLICA` no sea `1`, nada
cambia: todo sigue siendo solo del dueño.

- **Planes** (`modulos/nexus/planApp.js`): los de Lurveta. La lista `FUNCIONES` dice qué plan trae cada función y si ya
  `existe`; lo que no existe no se muestra ni se puede usar. Con `con`, además necesita que esté encendido lo que ahí se nombra. Cada una
  se prueba contra el servidor entero, con los tres planes y uno vencido, en `test/nexaPlanesReal.test.js`. Toda la asistencia es `gratis`. `GET /nexus/app/plan`.
- **Asistencia** (`POST /nexus/pantalla` y `POST /nexus/asistir`): no gasta los mensajes de conversar. Tope aparte contra
  abusos por cuenta y día de Colombia. `asistir` recibe el texto de la pantalla y no lo guarda (antes iba por
  `/nexus/chat` y quedaba 30 días en el historial).
- **Claves** (`modulos/nexus/secretos.js`): una clave, un PIN, un código o una tarjeta que alguien dicte se tapa antes de
  guardar el historial.
- **Borrar todo** (`DELETE /nexus/datos`): conversaciones, gustos, «Contesto por ti», rutinas compartidas, encargos, creaciones
  y reportes de fallos de la cuenta. La lista está en `modulos/nexus/cuentaNexa.js`: la usan también cerrar la cuenta y cambiar de nombre. **Una función
  nueva que guarde algo se suma ahí.**
- **Versiones** (`modulos/nexus/versionApp.js`): cada canal tiene sus APK y su mínima. `NEXA_CANAL=publica` en el script de
  publicar. `GET /nexus/publica` da la página de descarga sin sesión, y la APK pública también se baja sin cuenta (la app la pide al abrirla).
- **Beta:** `GET /nexus/publica`, `/nexus/app/version` y `/nexus/app/plan` traen `beta: true`. `NEXA_BETA=0` quita la marca.
- **Reportar un fallo** (`rutas/nexaReportes.js`): `POST /nexus/reportes` acepta solo los datos de su lista y rechaza cualquier otro;
  tapa claves y tarjetas, no guarda la IP y no usa la IA. Cinco al día por cuenta, uno por minuto y 300 al día en total. Cada quien ve
  y borra los suyos; en el panel (`/admin/nexa/reportes`), solo el dueño. Se borran solos a los 90 días, o a los 30 de resueltos.
- **Latinoamérica** (`modulos/nexus/paisApp.js`): por la zona horaria del navegador o la declaración de la persona. No es un
  candado.

- **Comprar un plan** (`modulos/compras.js`, `rutas/compras.js`): la ventana de Mercado Pago (Checkout Pro: tarjeta, PSE o
  saldo; sin efectivo) o de PayPal. El precio lo pone la tienda y el plan lo entrega la tienda, una vez por pago. Se enciende
  con el aviso del proveedor o preguntándole con nuestro token, nunca porque lo diga la app. Una compra viva por cuenta; con un
  pago en revisión no se abre otro. Las compras vivas se revisan solas cada minuto, por si el aviso no llega.
  En la web (`public/upgames-pagos.js`) los planes siguen cobrándose con tarjeta en el formulario de Mercado Pago y con el botón de
  PayPal, y suman «PSE o saldo de Mercado Pago», que abre esta misma ventana y vuelve a `biblioteca.html?compra=ID`. Antes de cobrar
  un plan por cualquier camino (`antesDePagar`) se mira si ya hay un pago de ese plan en revisión o por confirmar: con uno así, no se
  cobra otro. Los pagos con tarjeta y PayPal de la web los sigue `modulos/pagosPorConfirmar.js`: quedan anotados antes de pedirlos,
  se vuelve a preguntar por ellos hasta saber cómo terminaron y, pasado su plazo, se puede volver a pagar y salen en el panel.
  La ventana de Mercado Pago está apagada hasta poner `TIENDA_PSE=1`, en la web y en la app: mientras tanto solo la abre la cuenta del
  dueño. Lo ya empezado termina y se entrega aunque se apague.
  Antes de cobrar algo que la cuenta acaba de recibir, o un plan cuando hay otro sin resolver, el servidor pregunta (`preguntar` en
  `rutas/tienda.js`): responde 409 con `pregunta: { texto, boton, si }` y solo cobra si la misma petición se repite con ese valor en
  `si: [...]`. El sí vale para ese aviso, ese medio de pago y ese precio durante 5 minutos; después vuelve a preguntar. La web y la app muestran el texto y dos botones; `POST /tienda/ventana` también lo hace. Al quedar pagado un plan, la
  ventana que estuviera abierta para él se cierra o no se cobra. Si aun así
  entran dos pagos, se entregan los dos y Empresa lo avisa en el panel (`LiveTx.dobleDe`) con las referencias; nada se devuelve solo.

| Variable (todas opcionales) | Efecto |
|---|---|
| `NEXA_PUBLICA=1` | Abre la app pública a todas las cuentas. Quitarla la cierra |
| `NEXA_BETA=0` | Quita la marca «Beta» de las respuestas |
| `NEXA_REPORTES=0` | Cierra los reportes de fallos nuevos; los que hay se pueden seguir viendo y borrando |
| `TIENDA_PSE=1` | Ofrece PSE, saldo y tarjeta en la página de Mercado Pago, en la web y en la app. Sin ella, la app cobra solo con PayPal |
| `NEXA_ASISTENCIA_DIA` | Tope diario de asistencia con IA por cuenta (600) |
| `NEXA_MIRADAS_DIA` | De ellas, cuántas miran una imagen (200) |
| `NEXA_MANOS_DIA` | Tope diario de planes, pasos y recados por cuenta en la app pública (1000) |
| `NEXA_TOPE_DIA_USD` | Tope de gasto en IA al día, en dólares, sumando todas las cuentas (apagado). Ver abajo |
| `NEXA_GRUPOS=1` | Pausa por un día conversar, Blogs y la IA de las búsquedas en muchas cuentas nuevas de una misma persona (apagado). Ver abajo |
| `NEXA_PAIS_CABECERA` | Cabecera de país de un proxy de confianza, si algún día hay uno |
| `NEXA_CREACIONES=1` | Enciende el trabajo de páginas, modelos 3D y documentos, y lo deja usar solo al dueño en su versión de prueba. Sin ella no existe ninguna ruta |
| `NEXA_CREACIONES_PLANES=1` | Además, lo abre a Premium y Avanzado y empieza a mostrarse en los planes. También acepta solo algunas: `paginas,documentos`. Sola, sin la de arriba, no hace nada |
| `NEXA_CASA=1` | Enciende los encargos largos para el dueño, en su versión de prueba (ver `docs/casa-de-nexa.md`, también `NEXA_CASA_TOPE_DIA`) |
| `NEXA_CASA_PLANES=1` | Además, abre los encargos a Avanzado y empiezan a mostrarse. Sola, sin `NEXA_CASA=1`, no hace nada |

## Precios nuevos de los planes (PRECIOS_PLANES_DESDE)

`modulos/preciosPlanes.js`. Solo vale con fecha, hora y zona: `2027-01-10T05:00:00Z`. Con otra cosa siguen los de hoy y el registro avisa al arrancar.

- **`visto`:** el precio en dólares que mostró la pantalla. Si no es el de ahora, `409 PRECIO_CAMBIO` y no se cobra.
- **Sin `visto`** (una app o una página de antes), hasta siete días después del cambio: `409 PRECIO_NUEVO` con el precio nuevo y el anterior.
  Tocar pagar otra vez es confirmarlo. Se dice una vez al día por cuenta y plan. Lo que ya se estaba pagando no cambia.

## Tope diario de gasto entre todas las cuentas (NEXA_TOPE_DIA_USD)

`modulos/nexus/topeDia.js`. Vacía, nada cambia. Con un valor (`5`, `2,50`), suma en `limites` lo que cuesta cada respuesta del proveedor.

- **Al llegar** se pausan el chat, el tutor, las ayudas de Blogs, «Que Nexa la escriba» y la IA de las búsquedas, para todos los planes
  y también con Lurs: no se gasta cupo ni se cobra. El chat contesta lo que sabe sin IA y, si no, lo dice (`sinCupo: 'tope'`).
- **Nunca se pausan** la asistencia (pantalla, cámara, órdenes, manos, recados), «Contesto por ti» ni la moderación. Suman, así que el
  gasto real puede pasar del tope. Las creaciones y los encargos tampoco se pausan; los encargos tienen `NEXA_CASA_TOPE_DIA`.
- **Avisa** al 80 %, una vez al día, al correo de `modulos/alertas.js` (`ALERTAS_EMAIL` o `OWNER_EMAIL`), y sale en las alertas del panel.
- **Vuelve a cero** a las 12 de la noche, hora de Colombia. Los precios son `PRECIOS` de `bolsa.js`.

## Muchas cuentas nuevas de una misma persona (NEXA_GRUPOS)

`modulos/nexus/grupos.js`, con las reglas y los números arriba del archivo. Solo cuentas de menos de 7 días, sin plan y sin compras.

- **Mismo celular:** la app manda `X-Nexa-Equipo` (64 letras y números en hexadecimal: el SHA-256 de un identificador que no pida permisos).
- **Al limitar** se pausa lo mismo que con el tope diario: el chat contesta sin IA (`sinCupo: 'cuentas'`), y el tutor y Blogs responden `429`.
- **La asistencia solo se cuenta, nunca se frena:** ahí puede venir una emergencia. Para limitarla algún día hace falta en el servidor la regla de
  emergencias del teléfono (`Negacion.java`), y en la duda dejar pasar. Tampoco se frenan la respuesta de ayuda ni la versión del dueño.
- **Qué se guarda** (`nexa_grupos`, dos días): códigos que cambian cada día y el gasto. Ni la dirección ni el celular.

## «Tu uso de Nexa» (NEXA_BOLSA)

Un solo cupo por persona, contado por lo que cuesta cada respuesta (`modulos/nexus/bolsa.js`). Apagado mientras `NEXA_BOLSA` no sea `1`:
sin eso mandan los topes por mensaje de siempre. Volver atrás es vaciar la variable; no hay datos que migrar.

- **Puntos.** 100 = un mensaje típico (3.700 tokens de entrada y 350 de salida) con el modelo del plan. No son Lurs. Tipos de modelo y
  precios: `PRECIOS` en el mismo archivo; hay que revisarlos si cambia la tarifa del proveedor.
- **Topes.** Cada 3 horas y por semana, en las mismas ventanas de `Derechos.NEXA_PREMIUM`. Después siguen los créditos comprados y los Lurs.
- **Al subir de plan** cuenta lo gastado en la semana. `GET /tienda/mi-plan` y `GET /nexus/app/plan` traen `alSubir: { premium, avanzado }`, la
  frase que hay que decir antes de pagar; la web ya la muestra. Sin `alSubir` no hay nada que decir.
- **Asistencia.** Gasta la mitad y como mucho media bolsa; lo que no cabe se cuenta en dinero, hasta `NEXA_BOLSA_ASISTENCIA_USD` al día. Si la
  base falla, la ayuda sigue sin contarse. La versión de prueba del dueño conserva los topes de antes.
- **Creaciones y encargos.** Se aparta al pedir y se cobra lo gastado al terminar; lo que no salió se devuelve. Páginas, modelos
  y documentos vienen con Premium y Avanzado, sin otro tope por mes ni por día (con la bolsa apagada, 100, 30 y 100 al mes y 60 al día); los encargos, solo con Avanzado:
  30 al mes con la bolsa apagada; con ella encendida no hay ese tope (`GET /casa` ya no manda `limites.mes`) y gastan de la bolsa. Un encargo empezado no se corta si la bolsa se acaba.
- **Mano y cámara.** `POST /nexus/uso/mano { id, minutos, asistencia? }` al empezar cada tramo → `{ puede, quedan? }`.
- **Devolución.** Cada reserva guarda su ventana y su semana, y vuelve ahí una sola vez. Las que nadie cerró se devuelven solas.
- **Quien ya había pagado** conserva los topes por mensaje de antes si le convienen más, hasta donde ya tenía pagado.
- **Lo que se muestra.** Porcentajes y horas, nunca cuántos mensajes (`test/nexaUso.test.js` falla si vuelve a salir uno). `GET /nexus/cuota` trae
  `uso.primero: { id: '3h' | 'semana', queda, reinicio }`, el tope que se acaba antes, y los dos en `uso.limites[]`. `queda` va de 0 a 100, y solo es 0 si
  no queda nada. `gratisDia`, `restantesHoy` y `premiumLimites` siguen en mensajes típicos solo para la app 0.6.
- **Los planes.** Los renglones salen de `Bolsa.renglon(plan)`: van en la app (`uso_gratis`, `uso_premium`, `uso_avanzado`) y en la web (`nexaPremium.textos`).
- **«¿Cuánto me queda?»** en `/nexus/chat` lo contesta el servidor, sin IA y sin gastar, aunque ya no quede nada.
