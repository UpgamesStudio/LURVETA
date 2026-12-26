# Cámara con la mano

Ver el cuarto por la cámara de atrás, con tres ventanas y un juego encima. Se eligen y se mueven juntando el pulgar y el índice. Es de
Lurveta OS y va solo en la versión de prueba de Nexa.

Es un módulo aparte del inicio porque pide la cámara y trae una librería. Corre en el proceso `:camara`: si se cae, el inicio y Nexa siguen.

## Cómo unirlo a Nexa
1. `android/settings.gradle`: `include ':mano'; project(':mano').projectDir = new File(rootDir, '../../lurveta-os-mano')`. El módulo `:inicio` también.
2. `android/app/build.gradle`: `pruebaImplementation project(':mano')`.
3. Nada más: el inicio encuentra solo la acción `com.lurveta.os.MANO` y entonces muestra «Cámara con la mano» en «Tu inicio».

## Lo que ve Nexa
Pasa por el mismo puente del inicio (`PuenteInicio`).

| `op` | Dirección | Qué es |
|---|---|---|
| `mira` `foto` | a Nexa | La persona eligió la ventana de Nexa: quiere saber qué tiene al frente. `foto` es una dirección `content://…/foto` con un JPEG de 720 × 1280. Está en memoria, se lee una vez y vence en 30 segundos |
| `pensar`, `decir`, `fallar` | de Nexa | Se muestran en esa ventana. Si no contesta en 40 segundos, lo dice |

**Peso:** unos 17 MB más en un celular de 64 bits: 10,8 de la librería, 5,9 del modelo de la mano y 0,7 de código. La APK debe llevar solo `arm64-v8a`.

## Reglas
- La cámara prende al tocar «Empezar». Se apaga al salir, con otra app encima, con la pantalla apagada y por calor.
- La imagen se mira en el celular y se olvida. No hay foto si no se elige la ventana de Nexa.
- La librería (MediaPipe, de Google) mira la mano dentro del celular. Trae con qué enviar estadísticas de uso; aquí se le quita.
- «Salir» está siempre, con el dedo o con la mano. También el gesto de atrás.
- Calor: baja el ritmo en «ligero», avisa en «moderado» o desde 41 °C de batería, y apaga en «fuerte» o desde 44 °C.
- Todo lo que se toca tiene nombre para TalkBack.

## Medirla en un celular
Basta usarla 20 segundos o más y tocar «Salir». Sale «Así anduvo», con el celular, cuántas veces por segundo miró la mano, la demora, el calor
y la batería. Se manda una captura. Para que el calor y la batería digan algo: unos 5 minutos, sin cargador.

## Cambios frente a la lámina
- El juego se abre desde «Apps», en el cuarto renglón («Atrapa»). La lámina no decía por dónde se entraba.
- «Así anduvo» es una pantalla nueva.

## Lo que no hace
- No usa ARCore, que no está confirmado en el OPPO CPH2737: las ventanas quedan fijas en la pantalla, no en el cuarto.
- Las otras apps se abren a pantalla completa. Android no deja meterlas en una ventana dibujada por otra app.

## Probado y sin probar
En un emulador: el detector con fotos de manos de verdad y con un video armado con esas fotos, las ventanas, el juego, la foto, el calor y las
salidas. Solo un celular de verdad dice la velocidad, la demora, el calor y si cansa el brazo.
