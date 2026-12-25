# Lurveta OS para las gafas (0.1, prototipo)

La app que convierte un celular Android y unas gafas pantalla en las gafas de Lurveta. Por fuera es una app; puede ser también el inicio del celular. **No reemplaza a Android**: corre encima.

## Qué hace

- Dibuja en las gafas (3840 × 1080 lado a lado, o 1920 × 1080 sin 3D) a Nexa con el diseño Horizonte, la hora, la batería y los avisos.
- **Sin tapas** (así viene): se ve el mundo directo y encima solo lo de Nexa. **Con tapas**: se ve por la cámara doble USB, corregida para cada ojo.
- Con tapas, si la cámara deja de dar imagen por casi medio segundo, lo dice en voz alta y lo escribe: «Quítate las tapas».
- Con el celular bloqueado, los avisos no dicen quién ni qué hasta que se desbloquea.
- Le presta a Nexa una foto de lo que hay al frente cuando se la pide.
- Se prueba sin gafas: en la mano, o con el celular dentro de un visor.

## Qué no hace todavía

- No ancla cosas al mundo: lo que muestra Nexa acompaña a la cabeza, no se queda pegado a un objeto.
- No se ha probado con las gafas, la cámara USB ni el Samsung de verdad. Falta medir el retraso de la cámara.
- Sin la versión de Nexa que trae el puente, la vista funciona pero Nexa no aparece en ella. Las dos apps deben tener la misma firma; la de prueba de hoy no la tiene.

## Instalar

1. Pasa el APK al celular, ábrelo y permite instalar desde esa app.
2. Abre **Lurveta OS** y toca **En la mano**. Permite la cámara. Debes ver lo que hay al frente, con la hora encima.
3. Con las gafas: conéctalas por el cable, ponlas en 3D (en las RayNeo Air 4 Pro lo hacen sus botones; mira su manual) y toca **Abrir en las gafas**.
4. Con la cámara USB: conéctala al hub, acepta el permiso que sale y cambia a **Con tapas**.
5. En **Ajustar la vista**, mueve las barras hasta ver una sola imagen, derecha y cómoda.
6. Si quieres, enciende **Avisos en las gafas**. Los de bancos y claves nunca se muestran.

El celular queda negro mientras las gafas están abiertas: dos toques para hablarle a Nexa, dedo quieto para salir. No bloquees el celular, porque al bloquearlo se apaga también la imagen de las gafas.

**No camines, no bajes escaleras y no manejes mirando por la cámara (con tapas).** La imagen llega con retraso y el campo es de 46°, mucho menos de lo que ves sin nada.

## Privacidad

No guarda video ni fotos. No tiene permiso de internet, micrófono ni archivos. Quien esté al frente debe saber que hay cámaras: la cámara USB no trae luz propia, así que el frente impreso debe llevar una luz visible que prenda cuando la cámara tenga corriente.

## Probar el código

- Sin Android: `pruebas/com/lurveta/os/Comprobaciones.java` (óptica, panel, bloqueo de bancos) y `Pantallas.java` (pinta las diez pantallas).
- En Android: `.github/workflows/lurveta-os-gafas.yml` compila y corre `pruebas/emulador.sh` con unas gafas simuladas.

`Horizonte.java` es copia del de la app de Nexa (0.6.9), sin cambios en el dibujo. Si allá cambia, se copia de nuevo.

Licencias: UVCAndroid (Apache 2.0; usa libuvc BSD, libusb LGPL 2.1, libjpeg-turbo BSD/IJG) y la letra Outfit (OFL, `assets/outfit-licencia.txt`).
