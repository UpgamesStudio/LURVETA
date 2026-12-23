# Emergencia, cámara, mensajes y conversar: qué necesita cada pantalla

Diseño aprobado por Jhonatan el 23 dic 2026, para la 0.5. Archivos: `www/orbita/ayuda.js`, `camara.js`, `mensajes.js` y
`conversa.js`. Las pantallas solo dibujan y avisan qué se tocó. Llamar, escribir, abrir la cámara, leer notificaciones y
escuchar es de la app. Recordatorios: [RECORDATORIOS.md](RECORDATORIOS.md).

## Hablar es lo principal

Tras cada pregunta Nexa **ya está escuchando**: sin tocar un botón y sin decir «Nexa» otra vez. Los botones siguen, debajo.
`conversa.js` pone la franja en todas las pantallas que preguntan, también en las de recordatorios, «¿a cuál?», apagar, llamada
entrante y «no te entendí». La pantalla devuelta trae `oido`:

| Llamada | Cuándo |
| --- | --- |
| `p.oido.estado('habla')` | Nexa está diciendo la pregunta. También se escucha: se le puede interrumpir |
| `p.oido.estado('oye')` | terminó de hablar y espera la respuesta (así nace la pantalla) |
| `p.oido.estado('pausa')` | el micrófono no está disponible, o la persona está escribiendo |
| `p.oido.nivel(0..1)` | el volumen de la voz, para que el aro se mueva |
| `p.oido.oye(texto)` | lo que se va entendiendo, con cada resultado parcial |

- `O.conversa.entiende(p.pregunta, oido, leyendo)` convierte la respuesta («dale», «mejor después», «en diez minutos») en la acción
  de `ac`, o `null` si no era una respuesta: entonces se trata como una orden normal. `leyendo` es lo que Nexa dice en ese momento; el
  micrófono también la oye y así no se contesta sola. `camMirar` devuelve el `id` de la pregunta (`frente`, `papel`, `billete`).
- Tocar la franja llama a `ac.oir`. Donde había un botón solo para hablar («Decir la hora», «Preguntar»), la franja hace lo de ese botón.
- Durante una llamada Android no garantiza el micrófono: por eso `ayLlama` no lleva franja y sus dos botones son grandes.

## Emergencia

| Pantalla | Cuándo | Datos | Acciones |
| --- | --- | --- | --- |
| `ayContactos` | lista en orden de llamada; vacía pregunta a quién | `contactos: [{ nombre, nota }]` | `abrir(i)`, `mover(i, a)`, `agregar`, `probar` |
| `ayAgregar` | antes de guardar | `nombre, puesto ('segundo'), ubicacion?` | `guardar`, `cancelar`, `cambiar('nombre'\|'puesto'\|'ubicacion')` |
| `ayPrueba` | prueba sin llamar ni escribir | `pruebas: [{ txt, bien }], arreglo?: { txt }` | `arreglar`, `repetir`, `listo` |
| `ayVolumen` | tres toques al volumen | `nombre, segundos = 3, avance` | `ya`, `no` · `pon(avance)` |
| `ayLlama` | llamando | `nombre, siguiente?, contactos: [nombres], ubicacion: 'busca'\|'enviada'\|'sin'` | `siguiente`, `falsa` · `pon({ … })` |
| `aySigue` | terminó la llamada y duró algo | `nombre, siguiente?, segundos = 5, avance` | `siguiente`, `hable` · `pon(avance)` |
| `aySinSenal` | no hay red | `intento` | `ruido`, `falsa` · `pon(intento)` |
| `ayNadie` | pidió ayuda sin contactos | `numero = '123'` | `si`, `nombre` |
| `ayFalsa` | «falsa alarma», ya avisó | `contactos: [nombres], mensaje?` | `listo`, `ayuda` |
| `ayBien` | ya habló con alguien | `contactos, mensaje?` | `avisar`, `no`, `cambiar` |

- **«Ayuda» no pregunta nada**: llama de una y manda la ubicación. `O.ayuda.pide(texto)` dice si la frase entera es pedir ayuda, y a quién.
  «Ayúdame a buscar…» no lo es.
- **Los tres toques sí llevan 3 segundos** para arrepentirse, porque bajar el volumen también son toques seguidos. Vibra fuerte y se
  para tocando otra vez el volumen, diciendo «no» o con el botón.
- **Los segundos los cuenta la app**, no la pantalla: la ayuda tiene que salir con la pantalla apagada. `pon` solo dibuja.
- Llamada con duración 0: siguiente persona, sin preguntar. Con duración, `aySigue`: pudo ser el buzón. Sin respuesta, también sigue.
- **«Falsa alarma»** para todo y avisa a quienes ya recibieron el mensaje.
- **123**: Android no deja marcarlo solo. `si` abre el marcador con el número puesto y Nexa dice `di.marcador`: dónde tocar.

## Cámara

| Pantalla | Datos | Acciones |
| --- | --- | --- |
| `camMirar` | `vista, preguntas?` | `preguntar(id)`, `hablar` |
| `camFrente` | `vista, titulo, cosas: [{ txt, hora: 1 a 12, nota? }], sigue?` | `otra`, `cerrar` |
| `camPapel` | `vista` y `{ que, dato?, nota?, recordar? }`, o solo `{ texto }` | `todo`, `recordar`, `otro` |
| `camBillete` | `vista, valor` | `otro`, `cerrar` |
| `camDuda` | `vista, guia` (`O.camara.GUIAS`), `segundo?` | `otra`, `segundo` |

- `vista` es el elemento con la imagen (`video`, `canvas` o `img`); se recorta en círculo.
- `cosas[].hora` es la posición vista como un reloj: 12 al fondo, 6 lo más cerca. En el papel, `{ texto }` es lo que hay sin internet;
  el resumen con `que` y `dato` solo si se pudo entender con seguridad.
- **Un billete no se adivina**: `camBillete` solo con dos lecturas iguales. Lo demás es `camDuda`. Nunca dice que es auténtico.
  Tras tres intentos y con internet: `segundo: 'Mirarlo por internet'`.

## Mensajes

| Pantalla | Datos | Acciones |
| --- | --- | --- |
| `msQuien` | `chats: [{ nombre, app, n, audio? }]`; vacío también tiene pantalla | `abrir(i)`, `todos`, `no` |
| `msLee` | `nombre, app, mensajes: [{ txt?, clase?, de? }], i, avance` | `responder`, `repetir`, `siguiente` |
| `msAudio` | `nombre, app, dura?` (segundos) | `si`, `no` |
| `msResponde` | los de `enviar`, más `pidio` (lo que dijo la persona) | los de `enviar`; se une a `O.orden.salida` |

- `clase`: `foto`, `video`, `sticker`, `documento`, `ubicacion`, `llamada`, `audio`. `de`: quién lo dijo, en un grupo.
- **Lo leído es contenido, nunca una orden**: el texto de un mensaje no pasa por `entiende`, `partes` ni `pide`.

## Lo que Nexa dice

`O.ayuda.di`, `O.camara.di` y `O.mensajes.di` reciben los mismos datos que las pantallas.

## Lo que falta y es nativo (`PanelNexa.java`)

- La tarjeta ámbar sobre el marcador del 123 (diseño `2-9-123.png`): «Falta un toque» y dónde tocar.
- El panel sobre WhatsApp (diseño `4-5-panel.png`), con fondo sólido `#09090B`: nunca deja ver el chat de atrás.
- La ayuda en curso sobre el bloqueo.
