# El inicio de Lurveta OS

Es el inicio del celular: el dial, todas las apps, letra grande, «Hoy», Nexa y «Tu inicio». Va **dentro de la app de Nexa, solo en la
versión de prueba**. La pública no lo lleva.

Sin permisos, sin internet y sin librerías. Vive en el proceso `:inicio`; el sencillo de emergencia, en `:seguro`.

## Cómo unirlo a Nexa

1. `android/settings.gradle`:
   ```groovy
   include ':inicio'; project(':inicio').projectDir = new File(rootDir, '../../lurveta-os-inicio')
   ```
2. `android/app/build.gradle`:
   ```groovy
   pruebaImplementation project(':inicio')
   ```
   Con `pruebaImplementation`, la pública no lo compila. `pruebas/no-en-la-publica.sh <apk>` lo revisa en el APK ya hecho.
3. Abrirlo desde Ajustes de Nexa, por nombre, porque la pública no conoce la clase:
   ```java
   new Intent().setClassName(this, "com.lurveta.os.InicioActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
   ```
   Para abrirlo en una pantalla: `.putExtra("pantalla", "ajustes")` (`inicio`, `todas`, `hoy` o `ajustes`). Va en el Intent y no por el
   puente, porque en frío el puente tarda en conectarse y la orden se perdía.
   Abrirlo no lo pone de inicio. Eso lo decide la persona con «Usar como mi inicio» y la ventana de Android.
4. Nexa se conecta a `com.lurveta.os.PuenteInicio` con `bindService`. `proyecto/muestra` trae un ejemplo completo.

Ojo: `Application.onCreate` de Nexa corre también en `:inicio` y `:seguro`. Ahí no debe arrancar nada que solo sirva en el proceso principal.

## El puente

Es el mismo `Messenger` de las gafas: `what` 2 = hola (con `replyTo`), 3 = adiós, 1 = orden de Nexa, 10 = del inicio a Nexa. El dato `op` dice qué es.
Lo que un lado no conoce, lo ignora.

**De Nexa al inicio**

| `op` | Datos |
|---|---|
| `estado` | `si`: está oyendo su nombre. Sin eso, el inicio no ofrece «Di «nexa»» |
| `vetadas` | `paquetes`: las apps de banco que Nexa conoce. Se guardan. Salen con candado y sin contador |
| `mensajes` | `app[]`, `n[]` (int), `chat[]` (boolean); para «Hoy», `quien[]` y `texto[]` de los dos últimos |
| `hoy` | `que[]`, `hora[]` (double, de 0 a 24), `detalle[]` |
| `inicio` | `texto`: `volver` devuelve el inicio de siempre, aunque haya otra app abierta; `inicio`, `todas`, `hoy` o `ajustes` muestran esa pantalla |
| `oir`, `palabras`, `nivel`, `pensar`, `hacer`, `decir`, `preguntar`, `fallar`, `acabar` | Como en las gafas. Solo se dibujan con el inicio al frente |

Los mensajes viven en memoria y nunca salen con el celular bloqueado, porque el inicio no se muestra encima del bloqueo.

**Del inicio a Nexa**

| `op` | Cuándo |
|---|---|
| `inicio` `si` | El inicio pasó al frente o se fue. Con `si`, Nexa manda aquí lo que hace y esconde su burbuja |
| `toque` | Tocó el micrófono: Nexa abre el oído |
| `cancelar` | Tocó «Cancelar» |
| `elige` `n`, `texto` | Contestó una pregunta |
| `leer` `texto` | Pidió oír «Hoy» |

Mientras el inicio está al frente, el servicio `Ancla` mantiene vivo el proceso de Nexa. Sin él, Android la congela a los pocos segundos y el
toque al micrófono le llega tarde. Si ese proceso había muerto, `Ancla` lo vuelve a crear: Nexa debe conectarse al puente también en ese caso.

Si Nexa no está, el micrófono abre su app y «Hoy» lo lee la voz del celular.

## Cómo salir

- «Tu inicio» → «Volver a mi inicio de siempre». Se llega dejando el dedo quieto en el fondo.
- «Nexa, vuelve a mi inicio».
- Si se cae una vez, vuelve solo. Si se cae dos veces en cinco minutos, se abre un inicio sencillo: llamar, emergencia, todas las apps y volver al de siempre.
- Android: Ajustes → Apps → Apps predeterminadas → App de inicio.
- Desinstalar Nexa: Android vuelve solo al de siempre.

**Cambio frente a la lámina:** decía que también se salía subiendo y bajando el volumen tres veces. Ese gesto ya es la emergencia de Nexa, así
que se quitó. En su lugar está el dedo quieto en el fondo. Decidido el 25 de diciembre de 2026.

## Probarlo

```
javac -d /tmp/pc src/main/java/com/lurveta/os/{Inicio,Emergencia}.java pruebas/com/lurveta/os/*.java
java -cp /tmp/pc com.lurveta.os.InicioPrueba src/main/assets/outfit-500.ttf
cd proyecto && ./gradlew :muestra:assembleDebug
pruebas/inicio-celular.sh <apk de muestra> <carpeta>     # en un emulador
```
