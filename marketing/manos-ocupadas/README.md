# «Las dos manos ocupadas» · Nexa 0.7

Corto de acción espacial, 65 s, vertical (1080×1920) y horizontal (1920×1080). Una piloto huye entre asteroides con las dos manos en los mandos; Nexa, en el teléfono del tablero, le contesta a la mamá, le dice cómo va su publicación en Lurveta, le hace un modelo 3D y se calla cuando toca esconderse. El salto al hiperespacio muestra lo demás de la 0.7.

La nave lleva el aro de Nexa de motor y el puerto de llegada es la marca de Lurveta.

## Qué es de verdad
- Las pantallas son las de la app 0.7 (rama `claude/nexa-creaciones`) y el modelo 3D lo arma su visor (rama `claude/nexa-creaciones-servidor`), con datos de ejemplo.
- Las frases de Nexa siguen las de la app. «Silencio» la calla de verdad (`Callar.java`).
- La 0.7 aún no ha salido: por eso el cierre dice «Muy pronto». Al publicarla, cambiar esa línea en `video.html`.

## Rehacerlo
```
python voces.py                                   # voces/ (pip install supertonic soundfile numpy)
APP=<carpeta de la 0.7> node capturar.js          # cuadros/app/ (cómo sacar la carpeta: arriba en el archivo)
python rodar.py v tablero,fondo,tunel,asalto,misil,llegada,atras,canon,roza,escondite,salto,cabina,pide    # cerca de 1 hora; igual con h
node ../creadores/render.js v manos-ocupadas      # monta y deja el .mp4; igual con h
```
`naves.py`: naves, rocas, fuego y cielo · `escenas.py`: las tomas · `guion.json`: tiempos y textos. Los videos no van a git.
