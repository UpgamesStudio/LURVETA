# Video SaaS · el celular 3D

Un teléfono 3D que gira y muestra el **diseño v3 real** de Lurveta, función por función, al estilo de los videos de
celulares de exhibición. Horizontal **1920×1080 a 60 fps**, 38,5 s, con música y efectos. Sin locución: el mensaje va en texto.

## Cómo grabarlo

```bash
cd marketing/celular
node capturar.js                    # (opcional) vuelve a capturar la app en producción → capturas/
node render.js                      # graba lurveta-celular.mp4 en paralelo (≈ 6 min con 4 núcleos) y mezcla el audio
PREVIEW="6.5,13,34" node render.js  # PNG de instantes concretos en previas/
SOLO_AUDIO=1 node render.js         # rehace solo el sonido (necesita el .sin-audio.mp4)
```

Vista previa en Chrome, sirviendo la raíz del repo: `marketing/celular/video.html?play` o `?t=20.6`.
Necesita Playwright (Chromium) y ffmpeg. El `.mp4` no se sube al repositorio.

## Archivos

- `video.html` — el film. `render(t)` dibuja cada fotograma de forma exacta. Three.js (el de `games/monoplaza/lib`, con bloom) para el
  teléfono, su reflejo en el suelo y el ambiente; DOM para la tipografía. El guion está arriba, en `ESCENAS`: una línea por función
  (captura, lado, textos, desplazamiento). Cambiar un texto o el orden es editar esa tabla.
- `capturar.js` — capturas reales de https://lurveta.com (390×844 a 3×). Solo lee: nada que no sea GET llega al servidor.
- `render.js` — grabación cuadro a cuadro en paralelo y codificación H.264. El sonido lo pone el mezclador de `../saas/audio.js`
  (*If You Open Up*, Infraction, sin copyright; la caída de la música coincide con el encendido de la pantalla, 4,72 s).
- `capturas/`, `fuentes/` — las pantallas y las tipografías del diseño (Instrument Serif, Inter Tight; OFL).

## Hoja de tiempos

| Tiempo | Mensaje | Pantalla |
|---|---|---|
| 0:00 | Todo lo que se crea… | El teléfono a oscuras, de espaldas, con la marca en el lomo |
| 0:04.7 | Todo lo que se crea, **vive aquí.** | Gira y se enciende: Inicio |
| 0:09.6 | Descubre algo nuevo. | Explorar, desplazándose por el catálogo |
| 0:14.8 | Descarga gratis. | La publicación de LURVETA RACING |
| 0:19.4 | Una IA que te entiende. | La pregunta a Nexa |
| 0:23.8 | Su propia economía. | Planes y Lurs |
| 0:28.8 | Publica y gana. | Perfil |
| 0:32.6 | Todo lo que se crea, vive aquí. · Crear mi cuenta gratis · lurveta.com | Cinco teléfonos en abanico |

## Decisiones que conviene saber

- **Interfaz real, sin inventar.** Las vistas con cuenta (Planes, Perfil) se abren con una sesión de muestra de @lurveta: la interfaz es
  la real y el saldo (2.480 Lurs) es ilustrativo; el video lo indica.
- **Nexa** pide cuenta: se muestra la pregunta escrita, no una respuesta inventada.
- **Blog y Video** quedaron fuera: hoy no tienen contenido que mostrar (el destacado del Blog sale vacío y los clips aún llevan la marca anterior).
- Las publicaciones tituladas «UPGAMES…» se quitan de las capturas, LURVETA RACING usa el arte actual del juego y se oculta su aviso
  «Otros usuarios dicen que este enlace ya no funciona».
- El catálogo de Explorar es el real: incluye mods de juegos de terceros con sus portadas.
