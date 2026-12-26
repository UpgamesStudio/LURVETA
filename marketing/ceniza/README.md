# Ceniza: de la idea al mundo

La historia de un juego hecho en Lurveta, contada como cine de producto: se aprende a programarlo, se publica, se descubre, se muestra, se cuenta, se conversa, se dirige y se anuncia con Nexa. Un portátil y cinco teléfonos sobre una mesa pulida, con pantallas grabadas en movimiento que iluminan el set.

| Pieza | Formato |
|---|---|
| `lurveta-ceniza-vertical.mp4` | 1080×1920, 48 s, con música |
| `lurveta-ceniza-horizontal.mp4` | 1920×1080 (imagen 2,39:1), 48 s, con música |

## Rehacerlo

```bash
npm ci                                              # en la raíz, una vez
cd marketing/nexa-futuro && node capturar.js ceniza # la orden a Nexa
cd ../ceniza && node capturar.js                    # las demás pantallas (o: node capturar.js chat blog)
node audio.js sonido.wav                            # después de capturar: las teclas suenan en su cuadro
node ../creadores/render.js v ceniza                # unos 40 min por formato en 4 núcleos
node ../creadores/render.js h ceniza
```

Un cuadro suelto: `PREVIEW="4.8,24.5" node ../creadores/render.js v ceniza` lo deja en `previas/`. Los planos (cámara, foco, pantalla) están en la lista `PLANOS` de `video.html`.

## Qué es real

Las pantallas son las del código de este repositorio, funcionando: el programa de Academy se escribe y se ejecuta de verdad. Las cuentas, publicaciones y cifras son **de ejemplo**, y el film lo dice al final. En Business se ocultan los ingresos y los botones de quitar acceso. No aparecen Live (retirado) ni Shield Cloud (futuro). La música es síntesis propia, sin muestras.
