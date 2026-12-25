# Última vuelta

Un corto de carreras de 52 s rodado dentro de **Lurveta Racing** (`games/monoplaza/`), el juego de verdad: sus coches, su circuito, su lluvia y sus voces de radio. No enseña pantallas ni servicios: cuenta una carrera y, al final, dice dónde se juega.

**Historia.** Vas tercero y te quedas atrás. El rojo te golpea y caes al noveno. Llueve. El ingeniero te pide parar; el piloto dice que no. Sale el sol, última vuelta, siete adelantamientos en ocho segundos y la meta rueda a rueda.

| Archivo | Qué hace |
| --- | --- |
| `tomas.js` | Las 24 tomas: dónde va cada coche, la cámara y la velocidad. |
| `toma.js` | Se sirve en lugar de `tools/trailer.js` del juego (que no se toca). Prepara cada carrera y revela los cuadros: 4 imágenes por cuadro para el desenfoque y los bordes, y el color. |
| `estudio.js` | Abre el juego con el reloj y el azar bajo control: cada toma sale igual siempre. |
| `rodar.js` | Graba las tomas limpias en `tomas/<v\|h>/`. |
| `montaje.json` | Orden de las tomas, voces con sus subtítulos y puesto en carrera. |
| `video.html` | Une las tomas con los rótulos. |
| `audio.js` | Música propia, el motor sintetizado por el juego y la radio. |

```bash
export NODE_PATH=$(npm root -g)          # Playwright; hace falta ffmpeg
PRUEBA=3 node rodar.js v a1,b1           # tres cuadros por toma en previas/
node rodar.js v && node rodar.js h       # ~50 min por formato con 4 núcleos
node ../creadores/render.js v carrera    # → lurveta-carrera-vertical.mp4
node ../creadores/render.js h carrera    # → lurveta-carrera-horizontal.mp4
```

Los rivales van por raíl donde el plano lo pide y con la física del juego en el choque, así que es una escena dirigida, no una partida. No se usan las grabaciones de motores de equipos reales ni la música del tráiler que hay en `games/monoplaza/audio/`. El juego anuncia en una valla y en su logo el servicio Live, ya retirado: `estudio.js` cambia esa valla solo para el rodaje.
