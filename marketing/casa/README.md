# La casa: todo Lurveta en una sola toma

Un paseo sin cortes por una casa junto al agua, del amanecer a la noche. Cada sala es un servicio, con su nombre en relieve y su pantalla real funcionando a tamaño de muro: Lurveta, Academy, Biblioteca, Videos, Blogs, Chats, Business y Nexa. Al final la cámara sale por el último arco y se ve la casa entera encendida sobre el lago.

| Pieza | Formato |
|---|---|
| `lurveta-casa-vertical.mp4` | 1080×1920, 50 s, con música |
| `lurveta-casa-horizontal.mp4` | 1920×1080, 50 s, con música |

## Rehacerlo

```bash
npm ci                                                   # en la raíz, una vez
cd marketing/nexa-futuro && node capturar.js leer        # la pantalla de Nexa
cd ../casa && node capturar.js                           # las demás (o: node capturar.js chat blog)
pip install bpy numpy fonttools brotli shapely           # Blender como módulo, Python 3.13
python construir.py geo                                  # la casa → luz/casa.bin
for s in 0 1 2 3 4 5 6; do python construir.py luz $s dia 12; python construir.py luz $s noche 12; done; python construir.py luz 7 noche 12
node audio.js sonido.wav                                 # después de capturar: las teclas suenan en su cuadro
node ../creadores/render.js v casa && node ../creadores/render.js h casa
```

La luz tarda unos 2 min por sala y momento en 4 núcleos. Si cambia la geometría (`construir.py geo`), hay que volver a hornearla entera.

`PREVIEW="12,32.5" EXTRA="&n=4" node ../creadores/render.js v casa` deja cuadros sueltos en `previas/`. El recorrido de la cámara está en `KV` y `KH` de `video.html`; lo que hace cada pantalla, en `TOMA` (los tiempos se repiten en `audio.js`).

## Qué es real

Las pantallas son las del código de este repositorio, funcionando: el programa de Academy se escribe y se ejecuta de verdad. Las cuentas, publicaciones y cifras son **de ejemplo**, y el film lo dice al final. En Business se ocultan los ingresos y los botones de quitar acceso. No aparecen Live (retirado) ni Shield Cloud (futuro). La casa es una construcción 3D y la música es síntesis propia, sin muestras.
