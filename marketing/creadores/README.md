# Lurveta · «Un punto de luz» (film para atraer creadores)

48 s · 30 fps · H.264 + AAC · −14 LUFS · sin locución, música original. Dos masters desde el mismo código:
**horizontal 1920×1080** (web, YouTube, X, LinkedIn) y **vertical 1080×1920** (TikTok, Reels, Shorts).

## Idea

El logo «Órbita» es un aro abierto del que sale un punto ámbar. Aquí ese punto es la idea de quien crea: nace solo, se dispersa
en cinco sitios, se reúne al dibujar el aro, se convierte en el sol de cada obra, traza el 90 % y encaja en el logo.

| Tiempo | Mensaje | Imagen |
|---|---|---|
| 0:00 | Toda gran obra empieza como *un punto de luz.* | El punto se enciende |
| 0:06 | Hasta que se dispersa en *cinco sitios distintos.* | Se divide: tienda, blog, videos, comunidad, cobros |
| 0:12 | Todo lo que creas, *en un solo lugar.* | El punto dibuja el aro |
| 0:18 | Publica · Escribe · Muestra · Mejora | La app real; el punto es el sol de cada portada |
| 0:31 | *90 %* de cada apoyo de tu comunidad es para ti | El aro se llena al 90 % |
| 0:39 | Tu obra merece *un lugar propio.* → Crea tu cuenta gratis · lurveta.com | El aro se vuelve el logo y el punto encaja |

## Producirlo

```bash
cd marketing/creadores
node capturar.js                     # (opcional) rehace las capturas de la app local con datos de ejemplo
node render.js h && node render.js v # graba los dos formatos
PREVIEW="13,36" node render.js v     # instantes sueltos en previas/
SOLO_AUDIO=1 node render.js h        # rehace la música y la mezcla sobre lo ya grabado
```

Necesita Playwright (Chromium) y ffmpeg. Los `.mp4` no se suben al repositorio.

## Qué revisar si cambia el producto

Las cifras salen de los Términos v9.3 y de la portada: 90 % de los apoyos con Lurs, retiro desde US$10 por PayPal o Mercado Pago,
publicar gratis, archivo alojado en Lurveta y blog con dominio propio. Si alguna cambia, se edita en `video.html` y se vuelve a grabar.
Los proyectos y la respuesta de Nexa son ejemplos (el film lo indica); las portadas son arte propio de `public/portada/v3`.

Tipografías: Instrument Serif e Inter Tight (SIL Open Font License 1.1). Three.js: `../lanzamiento/lib` (MIT).
