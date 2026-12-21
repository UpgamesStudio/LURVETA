# Video · Lurveta Academy («el código es el guion»)

Película tipográfica de **Lurveta Academy**, el servicio para aprender a programar. Nada de capturas ni 3D: todo el film es un
programa que se escribe solo, se ejecuta línea por línea, se equivoca, recibe una pista de Nexa y termina en un certificado.
Papel claro y tinta, con un único giro a fondo oscuro para el precio y el cierre. **1920×1080 a 60 fps, 48,5 s, sin sonido.**

```bash
cd marketing/academy
node render.js                      # graba lurveta-academy.mp4 (≈ 1 min); usa el grabador de ../celular/render.js
PREVIEW="3.4,14,26,33" node render.js
```

Vista previa en Chrome, sirviendo la raíz del repo: `marketing/academy/video.html?play` o `?t=14`.
El guion (tiempos, código, pasos de la traza, pista de Nexa) está arriba en `video.html`. Las fuentes serif y sans se toman de `../celular/fuentes`.

| Tiempo | Qué se ve |
|---|---|
| 0:00 | Se escribe `print("Hola, mundo")` y debajo aparece lo que imprime; al cambiar «mundo» por «Lurveta» en el código, cambia el resultado |
| 0:06 | Aprende a programar **de verdad.** |
| 0:11 | Paso a paso: el programa de la portada real de Academy se ejecuta en sus 4 pasos (línea activa, variables, pila, salida) |
| 0:21 | Práctica: falta el `return`, sale `None`; Nexa da una pista sin dar la solución; se corrige y pasa |
| 0:30 | Los seis turnos de una sesión, XP, racha y el certificado con su código |
| 0:37 | 3 sesiones **gratis.** · 650 Lurs, pago único, acceso permanente · incluido en Premium mensual y anual |
| 0:42 | `>>> empezar()` → lurveta.com/academy |

**Qué es real y qué es ilustrativo.** Reales: el curso (Python Professional), las 3 sesiones gratis, el precio, que Premium mensual y
anual lo incluyen, los turnos de la sesión, la ejecución paso a paso, que Nexa no da soluciones completas y el formato del código
del certificado (`LVA-XXXX-XXXX-XXXX`). Ilustrativos (el video lo indica): el ejercicio, el texto de la pista, los XP, la racha y el
código concreto del certificado. La interfaz del video es una recreación tipográfica, no la pantalla real de Academy.
