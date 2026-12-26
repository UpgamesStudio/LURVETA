# «Órbita» · video vertical espacial para atraer creadores

45 s, 1080×1920, 30 fps. Tu mundo flota solo, entra en órbita de una estación que es el icono de Lurveta, conoce otros mundos (juegos, historias, apps, videos) y acaba eclipsando al sol: el «anillo de diamante» del eclipse se convierte en el logo.

- `video.html`: la película (`?t=14.3` muestra un instante, `?play` la reproduce). Todo el 3D es un shader; el guion está en `guion(t)`, los textos al final.
- `audio.js`: música original sintetizada, 3/4, un compás = 1,5 s.
- Usa el grabador, las fuentes y las capturas de `../creadores/`.

```
node ../creadores/render.js v orbita                        # graba lurveta-orbita-vertical.mp4 (no se sube al repo)
PREVIEW="14.3,37.5" node ../creadores/render.js v orbita    # solo esos instantes, en previas/
```

Datos que afirma: 90 de cada 100 Lurs de apoyo para el creador, retiro desde US$10 y cuenta gratis. Si cambian los Términos, cambia el texto.
