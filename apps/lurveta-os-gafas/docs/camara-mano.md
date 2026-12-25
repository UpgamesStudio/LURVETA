# La cámara con la mano (prueba técnica)

Ver el cuarto por la cámara de atrás, con ventanas encima que se eligen y se mueven juntando el pulgar y el índice.
Es Lurveta OS, el mismo de las gafas: lo que manda la mano no sabe si la imagen viene del celular o de las cámaras de las gafas.

| Pieza | Qué hace | Depende de Android |
|---|---|---|
| `Mano` | 21 puntos → cursor, elegir, agarrar, mover, soltar | no |
| `Ventanas`, `Puntos`, `Calor` | ventanas, juego, cuándo bajar el ritmo o apagar | no |
| `OjoMano` | encuentra la mano (MediaPipe Hand Landmarker) | sí |
| `CamaraManoActivity` | cámara, dibujo provisional y medidas | sí |

- **Sin ARCore.** No está confirmado en el OPPO CPH2737. Las ventanas quedan fijas en la pantalla, no en el cuarto.
- **Las otras apps** se abren a pantalla completa: Android no deja meterlas dentro de una ventana dibujada por otra app.
- **La imagen** se mira en el celular y se olvida. La app no tiene permiso de internet ni guarda archivos.
- **Calor.** Baja el ritmo en «ligero», avisa en «moderado» o desde 41 °C de batería, y apaga en «fuerte» o desde 44 °C.
- **Cámara apagada** al salir, con otra app encima y con la pantalla apagada.
- **El modelo** (7,8 MB, Apache 2.0) se baja al compilar y se revisa su SHA-256.

## Lo que falta saber, y solo lo dice un celular de verdad
Miradas por segundo, demora entre la mano y el cursor, calor y batería tras varios minutos, y si se aguanta el brazo levantado.
En el emulador no hay tarjeta gráfica ni manos delante. El detector sí se prueba ahí con cinco fotos de manos de verdad; ninguna es un pellizco.

## Estado
El dibujo es provisional y ninguna parte de la app abre esta pantalla. El definitivo es el de las láminas, cuando se aprueben.
