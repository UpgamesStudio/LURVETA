# Órbita: el diseño nuevo de Nexa para Android

El diseño aprobado, en archivos propios (`www/orbita/`). Todavía **no está conectado** a la app: `www/nexa.js` e
`index.html` no lo cargan. Se une cuando la 0.4 esté en `main`.

| Archivo | Qué tiene |
| --- | --- |
| `nucleo.js` | medidas y colores, geometría, iconos, creación de nodos, el reloj de las animaciones |
| `aro.js` | el aro en todos sus estados: escucha, pasos, cuenta atrás, hecho, caído, sin señal, apagar, llamada |
| `dial.js` | la rueda del inicio: dedo, teclado y lector de pantalla |
| `piezas.js` | la orden separada en cápsulas: a quién, por dónde y qué dice |
| `orden.js` | leer en voz alta, contar y enviar; qué cuenta como «espera» |
| `senales.js` | sonido y vibración de cada estado |
| `escena.js` | cambio de pantalla, con el aro que viaja |
| `pantallas.js` | las 25 pantallas del diseño base: reciben datos y acciones, no llaman al servidor ni al teléfono |
| `recordatorios.js` | recordatorios y citas: el aro de reloj, sus pantallas y lo que Nexa dice. Datos: [RECORDATORIOS.md](RECORDATORIOS.md) |
| `ayuda.js` | emergencia: contactos, prueba sin llamar y la ayuda en curso, en ámbar. Datos: [FUNCIONES-05.md](FUNCIONES-05.md) |
| `camara.js` | la cámara dentro del aro: qué hay al frente, un papel, un billete |
| `mensajes.js` | leer WhatsApp y Business y responder |
| `conversa.js` | la escucha después de cada pregunta y cómo se entiende la respuesta. Se carga de último |

## Reglas de «antes de enviar»

- La cuenta empieza cuando Nexa **termina** de leer la orden. 3 segundos; 8 con lector de pantalla.
- «Espera» se oye durante la lectura y la cuenta. Una palabra solo cuenta si suena más veces de las que Nexa la está diciendo.
- Cambiar una pieza vuelve a leer todo y cuenta desde cero.
- Si la voz falla o no avisa que terminó, no sale nada solo.
- Apagar el teléfono no tiene cuenta: espera siempre un sí.

## Pruebas

    node apps/nexa-android/pruebas/orbita/logica.cjs      # reglas y geometría, sin navegador
    node apps/nexa-android/pruebas/orbita/pantallas.cjs   # pantallas en tres tamaños (cd test/real && npm ci)

`muestra.html` abre cada pantalla con datos inventados: `?p=enviar`, `?p=recorrido`, `?quieto`.

## Para unirla a la app

- `index.html`: cargar los archivos y permitir la letra propia en la CSP (`font-src 'self'`).
- Manifiesto: permiso `VIBRATE` para las señales.
- La burbuja y la media luna sobre otras apps son nativas (`PanelNexa.java`).
