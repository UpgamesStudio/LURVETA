# Video SaaS · el celular 3D

Un teléfono 3D que muestra el **diseño v3 real** de Lurveta, función por función, con ritmo de cine: tomas lentas, fundidos a negro
y formato panorámico. Horizontal **1920×1080 a 60 fps**, 42 s, **sin sonido** (a propósito).

El teléfono solo se mueve dos veces, y distinto cada vez: **gira** una vez al encenderse y **se recuesta** en Planes. Todo lo demás
es cámara (travelling, plano detalle, acercamiento) y cambios de pantalla dentro del propio teléfono.

## Cómo grabarlo

```bash
cd marketing/celular
node capturar.js                    # (opcional) vuelve a capturar la app en producción → capturas/
node render.js                      # graba lurveta-celular.mp4 en paralelo (≈ 7 min con 4 núcleos)
PREVIEW="6.5,13,34" node render.js  # PNG de instantes concretos en previas/
```

Vista previa en Chrome, sirviendo la raíz del repo: `marketing/celular/video.html?play` o `?t=20.6`.
Necesita Playwright (Chromium) y ffmpeg. El `.mp4` no se sube al repositorio.

## Archivos

- `video.html` — el film. `render(t)` dibuja cada fotograma de forma exacta. Three.js (el de `games/monoplaza/lib`, con bloom) para el
  teléfono, su reflejo en el suelo y el ambiente; DOM para la tipografía. Arriba están `TOMAS` (tiempos y textos) y `PANTALLAS`
  (qué captura se ve y cuándo); la cámara de cada toma está en `render`.
- `capturar.js` — capturas reales de https://lurveta.com (390×844 a 3×). Solo lee: nada que no sea GET llega al servidor.
- `render.js` — grabación cuadro a cuadro en paralelo y codificación H.264.
- `capturas/`, `fuentes/` — las pantallas y las tipografías del diseño (Instrument Serif, Inter Tight; OFL).

## Hoja de tiempos

| Tiempo | Mensaje | Toma |
|---|---|---|
| 0:00 | Todo lo que se crea… | El teléfono a oscuras, de espaldas; **gira una vez** y se enciende en Inicio |
| 0:05 | Todo lo que se crea, **vive aquí.** | Inicio; la cámara se acerca despacio |
| 0:09.6 | Descubre algo nuevo. | La pantalla funde a Explorar y el catálogo se desplaza; travelling lateral |
| 0:15 | Descarga gratis. | Corte. Plano detalle de LURVETA RACING; la cámara baja por el teléfono |
| 0:20 | Una IA que te entiende. | Corte. La cámara se acerca a la barra mientras aparece la pregunta a Nexa |
| 0:25 | Su propia economía. | Corte. Planes y Lurs; el teléfono **se recuesta** y la cámara sube |
| 0:30.4 | Publica y gana. | La pantalla funde a Perfil, aún recostado |
| 0:35 | Todo lo que se crea, vive aquí. · Crear mi cuenta gratis · lurveta.com | Corte. Cinco teléfonos quietos que se encienden del centro hacia fuera |

## Decisiones que conviene saber

- **Interfaz real, sin inventar.** Las vistas con cuenta (Planes, Perfil) se abren con una sesión de muestra de @lurveta: la interfaz es
  la real y el saldo (2.480 Lurs) es ilustrativo; el video lo indica.
- **Nexa** pide cuenta: se muestra la pregunta escrita, no una respuesta inventada.
- **Blog y Video** quedaron fuera: hoy no tienen contenido que mostrar (el destacado del Blog sale vacío y los clips aún llevan la marca anterior).
- Las publicaciones tituladas «UPGAMES…» se quitan de las capturas, LURVETA RACING usa el arte actual del juego y se oculta su aviso
  «Otros usuarios dicen que este enlace ya no funciona».
- El catálogo de Explorar es el real: incluye mods de juegos de terceros con sus portadas.
