# Video · Nexa («más allá de una respuesta»)

Video de **Nexa**, la IA de Lurveta: su interfaz real contestando cuatro preguntas reales. A la izquierda el teléfono con las
pantallas de Nexa; a la derecha, lo que esa respuesta demuestra. **1920×1080 a 60 fps, 53,6 s, sin sonido.**

```bash
cd marketing/nexa
NODE_USE_ENV_PROXY=1 GROQ_API_KEY=… node respuestas.js   # 1. respuestas reales → respuestas.json (solo si se quieren otras)
node capturar.js                                          # 2. interfaz real con esas respuestas → capturas/
node render.js                                            # 3. graba lurveta-nexa.mp4 (≈ 1 min); usa ../celular/render.js
PREVIEW="4,12,22,40" node render.js                       #    instantes sueltos en previas/
```

| Tiempo | Qué se ve |
|---|---|
| 0:00 | El núcleo de Nexa. Más allá de una **respuesta.** |
| 0:05 | «Recomiéndame mods» → cinco publicaciones del catálogo, con sus tarjetas. Busca en el catálogo **de verdad.** |
| 0:16 | «Quiero aprender Python» → el curso de Academy: 60 h, 10 sesiones, 3 gratis, 650 Lurs. |
| 0:25 | «¿Cómo publico una aplicación?» → los pasos. Te explica cómo, **paso a paso.** |
| 0:34 | «¿Qué es Shield Cloud?» → «Todavía no está disponible…». Si algo aún no existe, **te lo dice.** |
| 0:42 | 10 mensajes gratis cada día · 50 cada 3 horas con Premium |
| 0:48 | Pregúntale a **Nexa.** · lurveta.com · crea tu cuenta gratis |

## De dónde sale cada cosa

- **Respuestas** (`respuestas.json`): las da el cerebro del repo (`modulos/nexus/cerebro.js`) con el modelo real del proveedor.
  Lee el catálogo (`/items`) y los cursos (`/academy/catalogo`) públicos de producción, solo con GET y sin ninguna cuenta.
  La búsqueda es un filtro por palabras sobre `/items`, no el buscador de producción.
- **Pantallas** (`capturas/`): `public/biblioteca.html` servido desde el repo, a 390 × 844, con la API atendida en local
  devolviendo esas respuestas. Es la interfaz de verdad, no una maqueta.
- **Textos de la derecha** (`ESC` en `video.html`): resumen de cada respuesta. Si se regeneran las respuestas, hay que revisarlos.
- **Cupos**: 10 gratis al día (`rutas/nexus.js`) y 50 cada 3 horas con Premium (`modulos/derechos.js`).

El modelo no contesta igual dos veces: de la pregunta de Python se descartaron respuestas que escribían el botón como texto
(`[Abrir curso]`) dentro de la burbuja.
