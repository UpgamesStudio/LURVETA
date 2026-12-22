# Nexa para Android

Nexa, la IA de Lurveta, como app instalable. Es un cliente: toda la inteligencia sigue en el servidor
(`/nexus/*` en api.lurveta.com). Sigue el mismo esquema que `apps/apex-gp-android` (Capacitor + Java).

## Qué hace

- **Entrar** con la cuenta de Lurveta (usuario o correo, contraseña y código 2FA si la cuenta lo tiene).
- **Chat con Nexa**: el mismo `/nexus/chat` de la web, con el historial que Nexa recuerda, las tarjetas de
  resultados y las acciones que propone. Lo que es de la web (Planes, perfil, publicaciones) se abre en el navegador.
- **Dictado**: el micrófono de la barra escribe lo que dices. No envía solo: revisas y mandas.
- **Leer en voz alta**: botón «Escuchar» en cada respuesta y opción para leerlas todas.
- **Modo conversación**: por turnos, manos libres. Escucha → Nexa responde → lo lee → vuelve a escuchar.
  Cada turno es un mensaje normal de Nexa (misma cuota y mismo costo que escrito).
- **Avisos de Lurveta** (0.2): la campana lista los avisos de la cuenta (los de la web) y, si se encienden, la
  app revisa cada ~15 minutos y muestra lo nuevo como notificación de Android. Sin Firebase y sin cambios en el servidor.
- **Manos** (0.2, en prueba): con la accesibilidad de Android encendida y el modo teléfono activo (botón del
  teléfono junto al micrófono), lo que se escribe o se dicta es una orden para el teléfono:
  - Órdenes directas, encadenadas con comas: «abre WhatsApp, toca Buscar, escribe hola, envía», «baja», «sube»,
    «atrás», «inicio», «notificaciones», «recientes», «espera 3 segundos». Las entiende la propia app; no sale nada del teléfono.
  - Cualquier otra cosa («mándale a mamá que llego tarde») se le encarga a Nexa, que decide los pasos en el
    servidor. **Ese endpoint todavía no existe** (ver «Lo que falta en el servidor»); mientras tanto la app lo dice.

## Qué NO hace todavía

- Los avisos no llegan al instante ni con el teléfono en ahorro de batería estricto: para eso hace falta push de
  verdad (Firebase + registro de dispositivos en el servidor).
- No da órdenes al agente de Nexa de la plataforma: esa API todavía no existe en el servidor.
- Nexa no piensa los pasos sola en el teléfono hasta que exista `POST /nexus/manos`.

## Permisos

| Permiso | Para qué | Cuándo se pide |
|---|---|---|
| `INTERNET` | Hablar con api.lurveta.com | Al instalar (Android no pregunta) |
| `RECORD_AUDIO` | Dictado y modo conversación | La primera vez que tocas el micrófono |
| `POST_NOTIFICATIONS` | Avisos de Lurveta | Al encender «Avisarme en el teléfono» en la campana |
| `RECEIVE_BOOT_COMPLETED` | Que la revisión de avisos siga tras reiniciar | Al instalar (Android no pregunta) |
| `ACCESS_NETWORK_STATE` | Android lo exige para programar la revisión solo cuando hay conexión | Al instalar (Android no pregunta) |
| Accesibilidad (servicio `ManosNexa`) | Leer la pantalla y tocar, escribir y deslizar en otras apps | Se enciende a mano en Ajustes → Accesibilidad |

Sin micrófono, sin avisos y sin accesibilidad la app funciona igual como chat.

En Android 13 o más nuevo, una app instalada a mano no puede encender la accesibilidad hasta permitirle los
«ajustes restringidos»: se intenta encender, Android lo bloquea, y entonces en la ficha de la app (⋮ arriba a la
derecha) aparece «Permitir ajustes restringidos». La app guía esos dos pasos.

## Las manos: cómo funcionan y qué límites tienen

- Las arranca siempre la persona, desde la app. El servidor no puede empezar una tarea en el teléfono.
- Mientras trabajan hay una burbuja en pantalla con lo que hacen y un botón **Parar**.
- **Fase de prueba, por decisión del dueño: sin lista de apps vetadas y sin confirmación por paso.** Antes de
  publicarla para más gente hay que poner esos límites (apps de banco y contraseñas, confirmación antes de
  enviar o pagar, tope de pasos por tarea, registro de lo hecho).
- Lo que Android oculta (el contenido de los campos de contraseña) tampoco se lee.
- Cuando se le encarga una tarea a Nexa, en cada paso viajan al servidor los textos y botones de la pantalla que
  esté delante (no imágenes). Eso incluye lo que haya a la vista de otras personas (un chat abierto, por ejemplo).
  La Política de Privacidad tendrá que decirlo antes de publicarla.

### Lo que falta en el servidor (lo lleva la tarea dueña del código de Nexa)

1. **`POST /nexus/manos`** — el cerebro. Sesión Bearer como `/nexus/chat`. La app llama una vez por paso:

   ```
   → { "tarea": "mándale a mamá por WhatsApp que llego tarde",
       "paso": 0,
       "pantalla": { "paquete": "com.whatsapp", "ancho": 1080, "alto": 2400, "android": 34,
                     "nodos": [ { "i": 0, "c": "TextView", "t": "Chats", "k": 1, "r": [0,120,1080,260] }, … ] },
       "historial": [ { "accion": "abrir_app", "ok": true, "texto": "Abrí WhatsApp" }, … ],   // últimos 12
       "apps": [ { "nombre": "WhatsApp", "paquete": "com.whatsapp" }, … ] }                    // solo en el paso 0
   ← { "accion": { "tipo": "tocar", "i": 7, "nota": "Abriendo el chat de mamá" } }
   ```

   Campos de cada nodo: `i` índice, `c` clase corta, `t` texto, `d` descripción, `k` se puede tocar, `e` se puede
   escribir, `s` se puede deslizar, `m` marcado, `p` campo de contraseña (sin texto), `r` caja `[izq, arriba, der, abajo]`.
   Hasta 300 nodos por pantalla, textos de 160 caracteres como mucho.

   Acciones que la app sabe ejecutar: `abrir_app {app|paquete}`, `tocar {i | texto | x,y}`,
   `escribir {texto, i?, enviar?}`, `enviar`, `deslizar {direccion: abajo|arriba|izquierda|derecha}`, `atras`,
   `inicio`, `recientes`, `notificaciones`, `esperar {ms}`, `fin {mensaje}`, `preguntar {mensaje}`. `nota` es opcional
   y se muestra en la burbuja. La app corta a los 40 pasos.

   Errores: `401` cierra la sesión en la app; `404`, `405` o `501` se leen como «todavía no existe»; cualquier otro
   `4xx/5xx` con `{ error }` se le muestra a la persona. Decidir en el servidor: cuota o cobro por paso, y si en
   esta fase solo responde a la cuenta del dueño.
2. **Órdenes al agente de la plataforma**: una API con sesión de usuario (no de admin) para ver lo que el agente
   propone y aprobarlo o rechazarlo desde la app. Hoy las rutas del agente son `/admin/nexa/*` y siguen sin fusionar.
3. **Avisos al instante** (opcional): registro del dispositivo y envío por Firebase Cloud Messaging. Necesita un
   proyecto de Firebase creado por el dueño y su `google-services.json`.

## Seguridad y privacidad

- La sesión es el token que `/auth/login` da a las apps instaladas (30 días). Se guarda en el almacenamiento
  privado de la app (`allowBackup=false`), en la interfaz y en la parte nativa (para revisar avisos con la app
  cerrada); la contraseña no se guarda.
- La página solo carga su propio código y solo se conecta a `https://api.lurveta.com` (CSP en `www/index.html`).
  Las respuestas se pintan como texto: nada de lo que llega se ejecuta ni se abre como enlace.
- La app no graba ni guarda audio. El dictado lo hace el servicio de reconocimiento de voz del teléfono
  (normalmente el de Google), que puede procesar el audio en sus servidores según cómo esté configurado el teléfono.
- El servidor ya acepta el origen de Capacitor (`https://localhost`, `modulos/config.js`): no hizo falta tocar el backend.

## Dónde está cada cosa

- `www/` — la interfaz (HTML, CSS y JS sin dependencias). Colores, tipografía y compositor de Nexa en la web.
- `android/app/src/main/java/com/lurveta/nexa/VozNexa.java` — voz nativa (`window.NexaNativo`); `NexaVozPlugin.java` la engancha antes de que cargue la página.
- `…/TelefonoNexa.java` — avisos y manos para la interfaz (`window.NexaTelefono`). `AvisosNexa.java` y `AvisosJob.java`: la
  revisión periódica. `ManosNexa.java`: el servicio de accesibilidad. `Ajustes.java` y `Red.java`: sesión y peticiones nativas.
- `android/app/src/debug/` — solo en la versión de prueba: `PruebaOrden` (receptor no exportado, para probar con adb en
  el emulador) y permiso de http únicamente hacia `10.0.2.2` (el servidor simulado de las pruebas).
- `pruebas/interfaz.cjs` — prueba de la interfaz en un navegador con tamaño de celular (API, voz, avisos y manos simulados).
- `pruebas/servidor-prueba.cjs` — servidor simulado (avisos y un cerebro de guion) para probar en el emulador.
- `.github/workflows/apk-nexa.yml` — corre la prueba y compila el APK (artefacto «Nexa-apk»).

## Compilar

```
cd apps/nexa-android
npm install
npm run apk        # android/app/build/outputs/apk/debug/app-debug.apk
```

Hace falta el SDK de Android (plataforma 36) y Java 21. Sin los secretos `NEXA_KEYSTORE_*` sale una versión de
prueba firmada con una clave temporal: para actualizarla hay que desinstalar la anterior. Para repartirla a más
personas hace falta una clave de firma propia guardada en los secretos del repositorio.
