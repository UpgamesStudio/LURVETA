# «Di una palabra» · video vertical de Nexa

52 s, 1080×1920, 30 fps, una sola toma. Una bola ámbar (la voz) rebota sobre palabras de yeso, una sílaba por rebote, y cae sobre un teléfono que hace lo pedido. El día pasa del amanecer a la noche durante la caída; al final la bola recorre el aro por dentro y se vuelve el punto del logo.

- `guion.json`: los tiempos de cada sílaba, teléfono y final. Los leen la imagen y la música, así que van siempre juntas.
- `video.html`: la película (three.js de `../lanzamiento/lib`; `?t=21.5` muestra un instante).
- `audio.js`: música original sintetizada, 120 pulsos. La melodía es la bola.
- `letras.py` → `letras.json`: el contorno de las letras, sacado de la fuente de la app. Solo hace falta si cambia una palabra.
- Las pantallas son las reales de la app, grabadas por `../nexa-futuro/capturar.js`.

```
node ../nexa-futuro/capturar.js                                # primero, las pantallas
node ../creadores/render.js v nexa-palabra                     # graba lurveta-nexa-palabra-vertical.mp4 (no se sube al repo)
PREVIEW="21.5,51" node ../creadores/render.js v nexa-palabra   # solo esos instantes, en previas/
```

Solo muestra lo que la 0.5 ya hace: leer y responder mensajes, guardar una cita, decir qué hay al frente y pedir ayuda. No promete descarga.
