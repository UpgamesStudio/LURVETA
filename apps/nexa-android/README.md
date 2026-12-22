# Nexa para Android

Nexa, la IA de Lurveta, como app instalable. Es un cliente: toda la inteligencia sigue en el servidor
(`/nexus/*` en api.lurveta.com). Sigue el mismo esquema que `apps/apex-gp-android` (Capacitor + Java).

## Qué hace esta primera versión

- **Entrar** con la cuenta de Lurveta (usuario o correo, contraseña y código 2FA si la cuenta lo tiene).
- **Chat con Nexa**: el mismo `/nexus/chat` de la web, con el historial que Nexa recuerda, las tarjetas de
  resultados y las acciones que propone. Lo que es de la web (Planes, perfil, publicaciones) se abre en el navegador.
- **Dictado**: el micrófono de la barra escribe lo que dices. No envía solo: revisas y mandas.
- **Leer en voz alta**: botón «Escuchar» en cada respuesta y opción para leerlas todas.
- **Modo conversación**: por turnos, manos libres. Escucha → Nexa responde → lo lee → vuelve a escuchar.
  Cada turno es un mensaje normal de Nexa (misma cuota y mismo costo que escrito).

## Qué NO hace

- No controla el teléfono ni otras apps (no pide accesibilidad, ni notificaciones, ni contactos, ni archivos).
- No recibe avisos con la app cerrada (haría falta Firebase y un registro de dispositivos en el servidor).
- No da órdenes al agente de Nexa: esa API todavía no existe en el servidor.

## Permisos

| Permiso | Para qué | Cuándo se pide |
|---|---|---|
| `INTERNET` | Hablar con api.lurveta.com | Al instalar (Android no pregunta) |
| `RECORD_AUDIO` | Dictado y modo conversación | La primera vez que tocas el micrófono |

Sin el micrófono la app funciona igual escribiendo.

## Seguridad y privacidad

- La sesión es el token que `/auth/login` da a las apps instaladas (30 días). Se guarda en el almacenamiento
  privado de la app (`allowBackup=false`); la contraseña no se guarda.
- La página solo carga su propio código y solo se conecta a `https://api.lurveta.com` (CSP en `www/index.html`).
  Las respuestas se pintan como texto: nada de lo que llega se ejecuta ni se abre como enlace.
- La app no graba ni guarda audio. El dictado lo hace el servicio de reconocimiento de voz del teléfono
  (normalmente el de Google), que puede procesar el audio en sus servidores según cómo esté configurado el teléfono.
- El servidor ya acepta el origen de Capacitor (`https://localhost`, `modulos/config.js`): no hizo falta tocar el backend.

## Dónde está cada cosa

- `www/` — la interfaz (HTML, CSS y JS sin dependencias). Colores, tipografía y compositor de Nexa en la web.
- `android/app/src/main/java/com/lurveta/nexa/VozNexa.java` — voz nativa (`window.NexaNativo`); `NexaVozPlugin.java` la engancha antes de que cargue la página.
- `pruebas/interfaz.cjs` — prueba de la interfaz en un navegador con tamaño de celular (API y voz simuladas).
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
