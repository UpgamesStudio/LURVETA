# Recordatorios y citas: qué necesita cada pantalla

`www/orbita/recordatorios.js`. Diseño aprobado por Jhonatan el 23 dic 2026, para la 0.5. Las pantallas solo dibujan y avisan
qué se tocó. Guardar, programar la alarma, sonar, repetir y revivir tras reiniciar es de la app.

Un recordatorio, tal como lo piden las pantallas:

    { id, texto: 'Entregar una tarea', dia: 'Mañana', hora: 15, minuto: 0, antes: 60 }

- `texto`: en infinitivo, sin día ni hora, con mayúscula inicial. Es el `texto` del contrato `/nexus/plan`.
- `dia`: ya escrito para leerlo («Hoy», «Mañana», «El viernes», «El 4 de enero»). Lo calcula la app con el reloj del teléfono.
- `hora` 0 a 23, `minuto` 0 a 59. `antes`: minutos del aviso previo; solo en las citas (60 si no dijo otra cosa).

| Pantalla | Cuándo | Datos | Acciones |
| --- | --- | --- | --- |
| `escuchando` | mientras habla | `promesa: 'lo guardo'`; `oye(texto)` con cada palabra | `cancelar` |
| `recGuardado` | ya quedó guardado | `dia, hora, minuto, texto, antes?, cita?, nota?` | `bien`, `borrar`, `cambiar('dia'\|'hora'\|'texto'\|'antes')` |
| `recFalta` | no dijo la hora, o hay `duda` | `dia, texto, pregunta?, hueco?, opciones?: [{ txt, hora, minuto? }]` | `elegir(opción)`, `hablar`, `cambiar` |
| `recHora` | tocó la pieza de la hora | `hora, minuto, texto, dia` | `guardar(hora, minuto)`, `cancelar` |
| `recSuena` | llegó la hora | `hora, minuto, texto, repite = 5, luego = 10, antes?` | `listo`, `luego` |
| `recPaso` | la hora pasó con el teléfono apagado | `hora, minuto, texto, hace` (minutos), `motivo?` | `hecho`, `luego` (una hora), `cambiar('hora')` |
| `recLista` | «¿qué tengo pendiente?» | `dias: [{ dia, items: [recordatorio] }]`; vacío también tiene pantalla | `abrir(item)`, `borrar(item)`, `leer`, `nuevo` |
| `recBorrado` | se borró uno | `dia, hora, minuto, texto` | `deshacer`, `lista` |

## Reglas del diseño

- **Se guarda sin preguntar** y Nexa lo repite en voz alta. Corregir es tocar una pieza o decirlo.
- **Con `duda`** (dijo «a las 3» sin mañana ni tarde): de 1 a 6 se toma la tarde y se dice. De 7 a 12 se pregunta con
  `recFalta` y dos opciones, por ejemplo `[{ txt: 'De la mañana', hora: 10 }, { txt: 'De la noche', hora: 22 }]`,
  con `pregunta: '¿Mañana o noche?'` y `hueco: '¿10 a. m. o p. m.?'`.
- **Cuando suena**: enciende la pantalla, sale encima del bloqueo y escucha «listo» o «en 10 minutos». Sin respuesta, repite a los 5 minutos.
- **Citas**: suenan `antes` minutos antes y otra vez a la hora. En el aviso previo, `recSuena` lleva `antes`.
- **Borrar** es inmediato, con «deshacer» por voz o con el botón. No pregunta.
- **Si se pasó** con el teléfono apagado, lo dice al encender.

## Lo que Nexa dice

`O.recordatorio.di`: `guardado`, `falta`, `suena` (con `nombre` si se quiere saludar), `paso`, `lista`, `borrado`. Reciben los mismos datos.

## Lo que falta y es nativo

El aviso cuando la persona está en otra app (diseño `2-2-encima.png`): una tarjeta sobre la app con el aro en su hora,
el texto, «Ahora, 3:00 p. m.» y los botones «Listo» y «En 10 min». Va en `PanelNexa.java`, como la burbuja y la media luna.
