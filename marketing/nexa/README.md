# Video · Nexa («pregunta como hablas»)

Video de **Nexa**, la IA de Lurveta. Idea: una constelación. Cada pregunta, escrita como habla la gente, sube como un pulso de luz
hasta la estrella de Nexa y de ahí viaja al lugar correcto de Lurveta, que se enciende. Al final la constelación está completa.
Noche violeta, lienzo 2D y tipografía. **1920×1080 a 60 fps, 44,5 s, sin sonido.**

```bash
cd marketing/nexa
node render.js                    # graba lurveta-nexa.mp4 (≈ 1 min); usa el grabador de ../celular/render.js
PREVIEW="3.6,13,22,34" node render.js
```

Vista previa en Chrome, sirviendo la raíz del repo: `marketing/nexa/video.html?play` o `?t=13`.
El guion está arriba en `video.html`: `NODOS` (los destinos), `LARGAS` y `CORTAS` (las preguntas) y `T` (los tiempos).

| Tiempo | Qué se ve |
|---|---|
| 0:00 | La estrella de Nexa se dibuja. Pregunta **como hablas.** |
| 0:05 | Nexa · La IA de **Lurveta.** |
| 0:10 | Cuatro preguntas, una a una: «recomiéndame mods» → Catálogo · «¿hay cursos de javascript?» → Academy · «¿cómo retiro mis Lurs?» → Tus Lurs · «¿cómo publico una aplicación?» → Publicar |
| 0:27 | Cuatro más, rápidas: Premium, Soporte, Programación, Cultura general |
| 0:32 | Entiende lo que quieres decir, **no solo lo que escribes.** |
| 0:38 | Pregúntale a **Nexa.** · lurveta.com · crea tu cuenta gratis |

**Sin inventar.** No se muestra ninguna respuesta de Nexa. Las preguntas y sus destinos son los de las pruebas de intención del
repo (`modulos/nexus/intencion.js`): lo que el video enseña es que Nexa entiende a qué te refieres y te lleva al lugar que toca.
La constelación es una metáfora visual, no una pantalla de la app.
