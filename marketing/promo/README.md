# Video promocional · «Todo lo que creas, en un solo lugar»

Pieza SaaS de 69 s que explica Lurveta de punta a punta: descubrir, publicar, Nexus, Blogs, Live y comunidad.
**3840×2160 · 24 fps · H.264 · AAC 48 kHz · −14 LUFS · español latinoamericano.** Música y efectos originales
por síntesis (sin licencias), locución provisional con voz neuronal local y subtítulos sincronizados.

## Cómo producirlo

```bash
cd marketing/promo
python3 locucion.py --voces <carpeta>     # voz.wav, subtitulos.srt y tiempos.json (Piper: pip install piper-tts)
node render.js                            # ≈ 25 min con 4 núcleos → lurveta-promo-4k.mp4 y sus versiones
PREVIEW="4.6,12.9,26,35.3" ESCALA=1 node render.js   # solo esos instantes como PNG en previas/
SOLO_AUDIO=1 node render.js               # rehace el sonido sobre el video ya grabado (.sin-audio.mp4)
```

La voz es `es_MX-claude-high` de [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) (`.onnx` y
`.onnx.json` en la carpeta de voces). Vista previa en el navegador, servida desde la raíz del repo:
`marketing/promo/video.html?t=26` (un instante) o `?play` (tiempo real). Necesita Node, Playwright (Chromium), ffmpeg
con libx264 y libass, y Python 3.

**Salidas** (no se suben al repositorio):

| Archivo | Para qué |
|---|---|
| `lurveta-promo-4k.mp4` | Máster 4K con voz, música y subtítulos como pista (se activan en el reproductor) |
| `lurveta-promo-1080p-subtitulado.mp4` | Redes: 1080p con los subtítulos quemados, abajo y fuera de la interfaz |
| `lurveta-promo-4k-sin-voz.mp4` | Música y efectos sin locución, para grabar encima una voz humana |
| `subtitulos.srt` | Subtítulos en español sincronizados con la locución (sí está en el repo) |

## Archivos

| Archivo | Qué es |
|---|---|
| `video.html` | El video: `render(t)` dibuja cada fotograma de forma exacta. Constantes de marca arriba (`DOMINIO`, `TAGLINE`, `LEMA`). |
| `guion.json` | Las 8 frases de la locución, el segundo en que empieza cada una y cómo se parten los subtítulos. |
| `locucion.py` | Sintetiza cada frase con Piper, la coloca en su segundo y escribe `voz.wav`, `subtitulos.srt` y `tiempos.json`. |
| `audio.js` | Música (Re mayor, 120 BPM), efectos sincronizados con la imagen y mezcla: la música cede ~10 dB cuando se habla. Instrumentos del film de lanzamiento. |
| `render.js` | Grabación cuadro a cuadro en paralelo, codificación y las tres versiones. |
| `fuentes/` | Space Grotesk (OFL) para los títulos; Inter se toma de `../lanzamiento/fuentes`. |

Reutiliza, sin copiarlos: las capturas reales de `../lanzamiento/capturas`, las portadas propias de demostración de
`../ecosistema/portadas` y el logotipo oficial `public/icons/logo-lurveta.svg` (intacto: colores y trazos del archivo).

## Hoja de tiempos

| Tiempo | Locución | Qué se ve | Rótulo |
|---|---|---|---|
| 0:00 | Una idea puede empezar en cualquier parte. | Portada, captura, entrada de blog, chat en vivo y perfil flotan separados; hilos menta los conectan | Una idea. Muchas posibilidades. |
| 0:07 | En Lurveta, jugadores descubren proyectos independientes hechos por la comunidad. | Biblioteca de escritorio: categorías (Juegos, Mods, Apps), filas que se desplazan, PC y Android; una persona abre Neon Drift sin iniciar sesión: ficha con capturas y una reseña | Juegos · Mods · Apps / Explora sin cuenta |
| 0:14 | Y quienes crean pueden presentar sus juegos, mods o aplicaciones y encontrar a su próxima comunidad. | La ficha se vuelve la mesa del creador: Tipo → Contenido (título, portada, capturas) → Enlace → Publicar → «En revisión» → «Aprobado»; la ficha pública recibe un guardado, una reseña y seguidores | Publica tu proyecto / Reseñas · Seguidores |
| 0:22 | Con Nexus, puedes buscar con tus propias palabras y orientarte sobre la compatibilidad con tu dispositivo. | **Capturas reales**: se escribe «juegos de carreras para android», Nexus entiende la frase (Juegos · Android · carreras…) y encuentra LURVETA RACING; «¿Funciona en mi celular?» da una estimación prudente | Pregunta como buscas. / ✦ Nexus AI |
| 0:31 | También puedes crear un blog o sitio propio, publicar sobre lo que te apasiona y conectarlo con tu dominio. | Editor por bloques (texto, imagen, video) de una guía de viaje; tema Neón → Lienzo; se publica; dirección gratis `…/b/cuaderno-de-mar` → `tudominio.com`; al lado, un blog de recetas y uno de guías | Lurveta Blogs / Tu contenido. Tu estilo. Tu espacio. |
| 0:41 | Haz directos, conversa en tiempo real y construye relaciones alrededor de lo que haces. | Directo de LURVETA RACING con chat, reacciones y «Enviar regalo»; después el perfil del creador: «Siguiendo» y comentarios | Lurveta Live / En vivo con tu comunidad |
| 0:51 | Descubrir, crear y conectar: todo se encuentra en un mismo ecosistema. | Una órbita menta une Biblioteca, Publicar, Nexus, Blogs y Live alrededor de personas que crean, buscan y conversan | Para jugadores. Para creadores. Para comunidades. |
| 0:59 | Lurveta. Todo lo que creas, en un solo lugar. Descubre. Crea. Ve más allá. | Logo oficial con un barrido de luz menta; lema; «Explora lurveta.com» (más de 4 s en pantalla) | — |

## Decisiones que conviene saber

- **Qué es real y qué es demostración.** La escena de Nexus usa capturas reales de producción (búsqueda y resultado
  verdaderos). El resto recrea la interfaz con sus textos reales (pasos «Tipo · Contenido · Enlace · Publicar», estados
  «revisión → aprobado», «Escribe un mensaje…», «Enviar regalo», la advertencia de Nexus) y contenido de demostración:
  portadas hechas con código, nombres inventados, sin juegos ni marcas comerciales. Una etiqueta discreta
  «Contenido de demostración» lo indica mientras se ve la interfaz.
- **Sin cifras.** No hay descargas, ventas, saldos, montos de regalos ni contadores de seguidores.
- **Nexus prudente.** La consulta es la que se probó de verdad en producción («juegos de carreras para android»; el brief
  proponía una más larga que no se verificó). La compatibilidad muestra «Probablemente funcione · Estimación orientativa»
  y la advertencia real del producto («puede variar según el emulador y los ajustes»), sin datos técnicos inventados.
  En la captura real el texto de la consulta se monta sobre el botón «Nexus AI»; en el video la barra limpia de la
  captura anterior lo tapa (mismo encuadre).
- **Directorio, no alojamiento.** El paso «Enlace» y la ficha dicen que Lurveta enlaza el archivo del creador y no lo almacena.
- **Dirección gratis de los blogs.** Se muestra como `…/b/cuaderno-de-mar`: el host público de los blogs depende de
  `BLOGS_DOMINIO` en el servidor y `lurveta.com/b/…` hoy responde 404, así que no se inventa. El dominio propio es el
  genérico `tudominio.com`.
- **Locución provisional.** Es una voz sintética (Piper) para fijar ritmo y tiempos. Para la versión final conviene una
  voz humana: se graba sobre `lurveta-promo-4k-sin-voz.mp4` siguiendo `guion.json`/`tiempos.json`, se guarda como
  `voz.wav` (48 kHz) y `SOLO_AUDIO=1 node render.js` rehace la mezcla. «Lurveta» se pronuncia *lur-VÉ-ta*.
- **Formatos verticales.** El video es 16:9; las piezas clave (frase inicial, paneles de interfaz, logo) quedan centradas,
  pero las versiones 9:16 y 1:1 no están hechas y necesitarían reacomodar los rótulos y los paneles laterales.
