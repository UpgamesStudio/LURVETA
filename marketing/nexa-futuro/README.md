# «El futuro te escucha» · video vertical de Nexa

52,5 s, 1080×1920, 30 fps. Un campo infinito de teclas (años aprendiendo el idioma de las máquinas) se hunde; del suelo liso sube el aro de Nexa, se convierte en el de la app y la app hace todo por voz.

- `capturar.js`: graba las pantallas reales de `apps/nexa-android` (su muestra, con datos de ejemplo) cuadro a cuadro, en `tomas/`.
- `video.html`: la película (`?t=19.5` muestra un instante). Teclas, aro, teléfono y reflejos son un solo shader; el guion está en `guion(t)`, los textos al final.
- `audio.js`: música original sintetizada, 96 pulsos, un compás = 2,5 s. La voz de Nexa es una vocal sintética, no dice palabras.
- Usa el grabador de `../creadores/`.

```
node capturar.js                                              # primero, las pantallas
node ../creadores/render.js v nexa-futuro                     # graba lurveta-nexa-futuro-vertical.mp4 (no se sube al repo)
PREVIEW="19.5,48" node ../creadores/render.js v nexa-futuro   # solo esos instantes, en previas/
```

Solo muestra lo que la 0.5 ya hace: enviar un WhatsApp, recordar, leer billetes y papeles, y pedir ayuda. No dice que se pueda descargar ni que funcione con la pantalla apagada (depende de la marca del teléfono).
