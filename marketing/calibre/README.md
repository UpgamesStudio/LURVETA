# «Calibre»

Presentación de Lurveta como empresa. La plataforma es un movimiento de alta relojería: sus siete servicios son siete mecanismos vistos con lente macro, y al alejarse se descubre que forman el aro del logo y que el punto ámbar es el corazón que late.

- **Film vertical** (36 s, 1080×1920): para publicar y fijar arriba del perfil.
- **Bucle horizontal** (12 s, 1920×1080): para el fondo del perfil de TikTok. Todo se repite exacto cada 4 s, así que cualquier tramo de 4 s vuelve a empezar sin corte.

```sh
node ../creadores/render.js v calibre   # film, con su música
node ../creadores/render.js h calibre   # 4 s del bucle
node audio.js bucle.wav bucle           # sonido del bucle, 12 s
ffmpeg -stream_loop 2 -i lurveta-calibre-horizontal.sin-audio.mp4 -i bucle.wav -c:v copy -c:a aac -b:a 256k -t 12 -movflags +faststart lurveta-calibre-encabezado.mp4
```

`PREVIEW="3,14,33"` delante de `render.js` saca solo esos segundos en `previas/`.

- `video.html`: escena 3D completa (three.js, ya en el repositorio). Los engranajes engranan de verdad; las portadas son las de `public/portada/v3` y la pantalla de Nexa es una toma real de la app con datos de ejemplo (`../nexa-futuro/tomas`; no está en git: se genera con `node capturar.js` en `../nexa-futuro`).
- `audio.js`: música original sintetizada, sin muestras ni licencias.

Solo aparecen servicios disponibles hoy. Si cambia alguno, se edita en `NOMBRES`, dentro de `video.html`.
