# La ventana

Video para atraer creadores a Lurveta: 84 segundos, 3840×2160, 24 cuadros por segundo, con versión vertical propia.
La idea, el guion y lo que se afirma están en [DIRECCION.md](DIRECCION.md); los recursos de terceros, en [LICENCIAS.md](LICENCIAS.md); la revisión final, en [CALIDAD.md](CALIDAD.md).

| Archivo | Qué hace |
|---|---|
| `kit.py` | Materiales, objetos, luces y cámara |
| `escenas.py` | Los once planos en 3D |
| `rodar.sh` | Rueda todos los planos; se puede parar y seguir |
| `texturas.js` | Lo impreso en los objetos: cuaderno y carpeta |
| `textos.js` | Las frases y el logotipo, a tamaño final |
| `sonido.py` | Música, efectos y mezcla |
| `montaje.py` | Une todo, enciende las letras, da el acabado y codifica |

## Volver a hacerlo

```bash
python3.13 -m venv .venv && . .venv/bin/activate
pip install bpy==5.3.1 numpy scipy soundfile opencv-python-headless pillow
node textos.js
./rodar.sh && ./rodar.sh --alto        # unas 9 y 5 horas en 4 núcleos sin tarjeta gráfica
python sonido.py && python montaje.py && python montaje.py --alto
```

`sonido.py` busca las notas en `muestras/`, en WAV a 48 kHz: `p_<nota>v<4|8|11>.wav` (el sostenido se escribe `s`), `cello_<nota>.wav` y `violin_<nota>.wav`. Salen de los paquetes de npm que nombra LICENCIAS.md, pasados por `ffmpeg -ar 48000`.
Para cambiar una frase basta `textos.js` y `montaje.py`; las de los cuartos están en `escenas.py` y hay que rodar ese plano otra vez.
Los cuadros, las muestras y los MP4 no se versionan.
