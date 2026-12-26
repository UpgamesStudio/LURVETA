# Todo en un lugar

La plataforma contada con sus pantallas reales. Un teléfono gira de servicio en servicio (Biblioteca, Videos, Blogs, Chats, Academy, Business y Nexa) y las tarjetas, los mensajes y los botones salen de la pantalla. Reemplaza a «Calibre».

| Pieza | Formato | Uso |
|---|---|---|
| `lurveta-plataforma-vertical.mp4` | 1080×1920, 36 s, con música | publicación de presentación |
| `lurveta-plataforma-horizontal.mp4` | 1920×1080, 36 s, con música | el mismo film para YouTube, web y presentaciones |
| `lurveta-plataforma-encabezado.mp4` | 1920×1080, 12 s (tres vueltas de un bucle de 4 s) | video de fondo del perfil |

## Rehacerlo

```bash
npm ci                                              # en la raíz, una vez
cd marketing/nexa-futuro && node capturar.js        # tomas de la app de Nexa
cd ../creadores && node capturar.js                 # si faltan capturas/nexa.webp o publicar.webp
cd ../plataforma && node capturar.js                # pantallas y piezas (o: node capturar.js blog)
node audio.js sonido.wav & node audio.js bucle.wav bucle & wait
node ../creadores/render.js v plataforma            # film vertical
node ../creadores/render.js h plataforma            # film horizontal
node ../creadores/render.js b plataforma            # bucle de 4 s
ffmpeg -stream_loop 2 -i lurveta-plataforma-bucle.sin-audio.mp4 -i bucle.wav -c:v copy -c:a aac -b:a 256k -t 12 -movflags +faststart lurveta-plataforma-encabezado.mp4
```

Un cuadro suelto: `PREVIEW="4.8,24.5" node ../creadores/render.js v plataforma` lo deja en `previas/`.

## Qué es real

Las pantallas son las del código de este repositorio, con cuentas, publicaciones y cifras **de ejemplo**; el film lo dice al final. No aparecen Live (retirado) ni Shield Cloud (futuro). La música es síntesis propia, sin muestras.
