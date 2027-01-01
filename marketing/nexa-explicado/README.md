# Nexa · Cómo funciona

Video que explica Nexa, la asistente de voz de Lurveta. Lo narra ella misma, así que también se entiende sin ver la pantalla.
**1920×1080 · 60 fps · H.264 · AAC 48 kHz · −14 LUFS**, con subtítulos en español dentro del archivo.

La idea: el anillo de Nexa se parte en cuatro y cada arco es un paso. **Me llamas → Te entiendo → Te confirmo → Lo hago.**

## Cómo volver a producirlo

```bash
cd marketing/nexa-explicado
node render.js                          # graba los cuadros, compone el sonido y mezcla → nexa-explicado.mp4
PREVIEW="5.5,24,64" node render.js      # solo esos instantes como PNG en previas/
SOLO_AUDIO=1 node render.js             # rehace solo el sonido sobre el video ya grabado
python3 narracion.py tomas && python3 narracion.py elige   # solo si cambia el guion (≈ 1 h en CPU)
```

Necesita Node, Playwright (Chromium), ffmpeg y Python con numpy y scipy. La locución pide además `qwen-tts`, `librosa` y `faster-whisper`,
que revisa lo que se entiende y en qué momento se dice cada palabra. En el navegador: `video.html?play`, servido desde la raíz del repositorio.

## Archivos

| Archivo | Qué es |
|---|---|
| `guion.json` | Las frases, en orden, con sus pausas. De aquí sale todo lo demás. |
| `narracion.py`, `narracion.flac`, `tiempos.json` | La locución y el instante de cada palabra: las animaciones se enganchan a las palabras, no a segundos escritos a mano. |
| `voces/` | Las dos voces, inventadas con Qwen3-TTS (Apache 2.0). No imitan a nadie. |
| `video.html`, `video.js` | El film: `render(t)` dibuja cada cuadro. Las pantallas usan el anillo y los estilos reales de la app (`apps/nexa-android/www/orbita`). |
| `sonido.py` | Música original, efectos, mezcla y subtítulos. Sin muestras ni licencias. |
| `render.js` | Graba en paralelo y une todo. |

## Qué se afirma y de dónde sale

- «Lurveta no recibe el audio»: el teléfono lo convierte en texto. El reconocedor es el del Android de cada quien y puede usar internet; el video lo aclara al pie.
- Lo sencillo se resuelve en el teléfono; lo difícil pide un plan al servidor, y `Plan.java` lo revisa antes de empezar.
- Cuenta de tres segundos antes de enviar, nunca bancos, y permiso antes de pagar, borrar o publicar: así está en la app.
- Los nombres, mensajes y citas son de ejemplo, y las secuencias están abreviadas.
