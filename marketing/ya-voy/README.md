# «Ya voy» · corto de Nexa con muñecos de plastilina

Elena, una abuela que ya no alcanza a leer su teléfono, le habla a Nexa: escucha el mensaje de su nieta, contesta que va, pregunta de cuánto es un billete y llega al cumpleaños. 46 s, vertical 1080×1920 y horizontal 1920×1080, 24 fps (los muñecos se mueven a 12, como en la animación cuadro a cuadro).

Todo es propio: muñecos y decorados modelados por código en Blender, música sintetizada y voces sintéticas que no imitan a nadie. Lo que dice y muestra Nexa es lo que hace la app: las pantallas son capturas de `apps/nexa-android`.

| Archivo | Qué hace |
|---|---|
| `guion.json` | orden y duración de las escenas, cuándo habla cada quien y los subtítulos |
| `taller.py` | materiales de plastilina, piezas, personajes y cámara |
| `escenas.py` | los decorados y la actuación de cada escena |
| `rodar.py` | rueda las escenas → `cuadros/` (≈1 h por formato en 4 núcleos; se puede cortar y seguir) |
| `voces.py` | los diálogos → `voces/` |
| `billete.js` | el billete de muestra → `papel/` |
| `audio.js`, `video.html` | sonido y montaje, los graba `../creadores/render.js` |

```sh
pip install bpy supertonic soundfile numpy
node ../nexa-futuro/capturar.js abuela && node ../nexa-futuro/capturar.js mirar && node ../nexa-futuro/capturar.js leer
node billete.js && python voces.py
python rodar.py v lee,borroso,pide,oye,claro,calle,paga,cincuenta,lleva,puerta,abrazo,fiesta
node ../creadores/render.js v ya-voy      # y h para el horizontal
```

Si cambia una voz, hay que actualizar su duración en `largo` (guion.json) y volver a rodar esa escena: la boca sigue al audio.
