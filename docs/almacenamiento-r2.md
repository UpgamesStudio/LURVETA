# Archivos alojados en Cloudflare R2 (fase F2)

## Estado real

| Nivel | Estado |
|---|---|
| Implementado | Adaptador R2, modelo y cuotas, API del espacio, **antivirus automático con ClamAV** (F3), panel admin (seguimiento, rechazo y retirada), vista «Archivos» de Lurveta Business, entrega por `/descargas/:id` |
| Probado en local | Sí: `npm test` (adaptador sin red, pruebas de dominio con MongoDB en memoria y un doble del almacenamiento, cliente de clamd contra un clamd simulado, rutas con el servidor real) y `test/real/archivos.js` + `test/real/admin.js` en Chromium. El cliente también se probó contra **clamd 1.5.5 real** con las firmas oficiales: EICAR y ZIP con contraseña → rechazados; archivo corriente → sin detecciones (`CLAMAV_TEST_HOST=127.0.0.1 node test/antivirus.test.js`) |
| Antivirus en Railway | **No creado todavía.** Ver «Servicio ClamAV en Railway» |
| Contra un bucket real | **No. Nunca se ha conectado a Cloudflare.** El motor de subida del navegador solo se ha probado contra un almacenamiento simulado |
| Staging / producción | No desplegado. Todo apagado por defecto |

Sin las variables y los interruptores de abajo, el sitio se comporta igual que antes: las publicaciones siguen con su enlace externo y la vista «Archivos» explica que el alojamiento aún no está activo.

## Variables (Railway → servicio del backend)

Los valores se escriben **directamente en Railway**. Nunca en el chat, en el repositorio, en capturas ni en el frontend.

| Variable | Valor |
|---|---|
| `R2_ACCOUNT_ID` | ID de la cuenta de Cloudflare |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | del token de API de R2 |
| `R2_ENDPOINT` | `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` (https, sin ruta) |
| `R2_BUCKET_PRODUCTION` | `lurveta-files-production` |
| `R2_BUCKET_QUARANTINE` | `lurveta-files-quarantine` |
| `R2_BUCKET_STAGING` | `lurveta-files-staging` |
| `STORAGE_UPLOAD_ENABLED` | vacío = apagado. Solo `1` permite subir |
| `STORAGE_DOWNLOAD_ENABLED` | vacío = apagado. Solo `1` entrega archivos aprobados |
| `STORAGE_GLOBAL_LIMIT_BYTES` | tope de todo lo alojado (reservas y cuarentena incluidas). **Sin un valor > 0 no se acepta ninguna subida** |
| `STORAGE_MAX_FILE_BYTES` | máximo por archivo. Por defecto 2 000 000 000; tope 5 GiB. **Con el antivirus: `1000000000`** (lo que ClamAV analiza entero; más grande se rechazaría tras subirlo) |
| `STORAGE_SIGNED_URL_TTL_SECONDS` | vida de las URL firmadas. Por defecto 300 (30–3600) |
| `STORAGE_PART_BYTES` | tamaño de parte. Por defecto 16 MiB (mínimo 5 MiB) |
| `STORAGE_PREMIUM_GB` | GB mínimos del espacio cuyo propietario tiene Premium. Vacío = 10 (aprobado por el dueño en F3); `0` lo desactiva. No se suma al plan del espacio |
| `STORAGE_SCAN_ENABLED` | `1` enciende el antivirus. **Sin antivirus no se acepta ninguna subida** aunque `STORAGE_UPLOAD_ENABLED=1` |
| `STORAGE_SCAN_PROVIDER` | `clamav` (el único que existe) |
| `CLAMAV_HOST` | nombre privado del servicio ClamAV: `clamav.railway.internal` |
| `CLAMAV_PORT` | `3310` (por defecto) |
| `CLAMAV_TIMEOUT_MS` | espera máxima sin respuesta de clamd. Por defecto 360 000 (6 min; 5 s–10 min) |

Las siete `R2_*` son obligatorias en conjunto. Con `NODE_ENV=production` se usan cuarentena + producción; en cualquier otro entorno **todo** vive en el bucket de staging (prefijos `cuarentena/` y `archivos/`), así una prueba no puede tocar archivos reales.

## Lista del propietario en Cloudflare

1. Crear los tres buckets con esos nombres. Acceso público **desactivado** en los tres: sin dominio `r2.dev` y sin dominio propio conectado.
2. Token de API de R2 con permiso *Object Read & Write* limitado a esos tres buckets. Copiar las dos claves a Railway.
3. CORS en `lurveta-files-quarantine` y en `lurveta-files-staging`: origen `https://lurveta.com`, método `PUT`. Nada más (el navegador no lee ninguna cabecera de respuesta ni envía cabeceras propias).
4. Reglas de ciclo de vida, como red de seguridad (el servidor ya limpia por su cuenta): abortar subidas multiparte incompletas a los 2 días en cuarentena y staging; borrar objetos de cuarentena (y del prefijo `cuarentena/` de staging) a los 30 días.
5. Alerta de facturación de R2 en Cloudflare, coherente con `STORAGE_GLOBAL_LIMIT_BYTES`.
6. Avisar cuando esté hecho; **no enviar las claves**.

## Puesta en marcha (staging primero)

1. Variables `R2_*` en el servicio de staging. Los interruptores siguen vacíos.
2. `node scripts/r2-prueba.js` con esas variables cargadas: confirma que las credenciales alcanzan los buckets. No lee ni escribe objetos ni imprime secretos.
3. Definir `STORAGE_GLOBAL_LIMIT_BYTES` y `STORAGE_UPLOAD_ENABLED=1`. Subir un archivo de más de 16 MiB desde Business → Proyectos → Archivos, cortar la red a mitad, recargar y retomar.
4. Con el servicio ClamAV y sus variables: subir un archivo corriente (pasa a «Publicado» en segundos) y el archivo de prueba EICAR (rechazado con «Eicar-Test-Signature»). Comprobar en Cloudflare que el rechazado desaparece y el publicado está en `archivos/`.
5. `STORAGE_DOWNLOAD_ENABLED=1` y descargar desde la ficha de la publicación.
6. Repetir en producción solo con autorización expresa del propietario. Para volver atrás basta vaciar los dos interruptores: las publicaciones vuelven a su enlace externo y no se pierde nada.

## Cómo funciona

**Subida** (permiso `archivos.subir`: propietario, administrador, desarrollador):

1. `POST /business/ws/:ws/archivos` `{ nombre, bytes, tipo?, juegoId?, idem }` reserva la cuota del espacio y el tope global **en la misma transacción** que crea el registro, y abre una subida multiparte en cuarentena. La clave del objeto la genera el servidor (`ws/<espacio>/<archivo>/<aleatorio>`); el nombre del usuario nunca forma parte de ella. Máximo 3 subidas abiertas por espacio.
2. `POST …/archivos/:arc/partes` `{ partes: [n…] }` devuelve URL firmadas `PUT` de minutos (20 por llamada). El navegador sube directo a R2, 3 partes a la vez, reintenta con espera, vuelve a pedir la firma si caducó y espera a que vuelva la red.
3. `POST …/archivos/:arc/completar`: el servidor **pregunta a R2 qué partes tiene** (no se fía del navegador), cierra la subida y comprueba el tamaño real. Si no coincide con lo declarado, la aborta y libera la cuota.
4. `GET …/archivos/:arc` devuelve las partes ya recibidas: así se retoma tras recargar (eligiendo de nuevo el mismo archivo) hasta 24 h.

**Estados:** `subiendo → cuarentena → aprobado | rechazado` · `subiendo → expirado` (24 h) · cualquiera `→ eliminando → eliminado`.

**Antivirus automático** (F3, sin aprobación manual): al completarse la subida el backend lee el objeto de cuarentena (lectura condicionada a su ETag) y se lo pasa a ClamAV por la red privada (protocolo `INSTREAM`, `modulos/antivirus.js`).

| ClamAV responde | Resultado |
|---|---|
| sin detecciones (`OK`) | se publica: copia condicionada al ETag a una clave nueva del destino definitivo, `revision.metodo = 'antivirus'` y la versión de motor y firmas en `revision.motor`. La interfaz dice «ClamAV sin detecciones» y que ningún antivirus garantiza nada; nunca «limpio» ni «seguro» |
| detección (`FOUND`), incluidos cifrados/con contraseña y lo que supera los límites | rechazado, objetos borrados, cuota libre; el espacio ve el motivo con la firma |
| error de análisis (`ERROR`, p. ej. tamaño máximo) | rechazado igual |
| ClamAV o R2 no responden | sigue en cuarentena (no se publica) y se reintenta con espera creciente (1, 2, 4, 8, 16 min); al 6.º fallo, rechazado con «vuelve a subirlo» |

Un ciclo cada minuto retoma lo pendiente (reinicios, reintentos); un bloqueo en la base de datos impide analizar dos veces lo mismo aunque haya varias réplicas. Con el antivirus apagado nada sale de cuarentena. El panel admin (permiso «Sanciones», todo auditado) ya **no aprueba** (`409 APROBACION_AUTOMATICA`): ve la cola y el estado del antivirus, descarga una muestra de 5 minutos, rechaza un archivo en cuarentena o retira uno publicado, siempre con motivo. Rechazar o retirar borra los objetos y libera la cuota.

**Entrega:** `GET /descargas/:id` (la ruta de F1) entrega el archivo alojado cuando la publicación tiene uno aprobado y vigente, el espacio no está suspendido, su propietario es el autor de la publicación y `STORAGE_DOWNLOAD_ENABLED=1`. Redirige a una URL firmada `GET` de minutos, con `Content-Disposition: attachment` y tipo `application/octet-stream` (nunca se sirve como página). En cualquier otro caso la publicación sigue con su enlace externo. La descarga se cuenta igual que antes.

**Cuota:** límite `almacenamientoGb` del plan del espacio (plan base: 2 GB; 1 GB = 1 000 000 000 bytes), editable en panel admin → Business → Planes. Cuenta desde que se reserva hasta que el archivo se elimina, rechaza o expira. Cada 6 h un mantenimiento expira subidas abandonadas, termina borrados pendientes y concilia los contadores.

## Decisiones pendientes del propietario

- ~~**Antimalware:** elegir proveedor.~~ Decidido: ClamAV en Railway, automático y sin aprobación manual. Pendiente: crear el servicio (abajo) y su coste de Railway.
- **Términos:** la sección 03 dice que Lurveta no aloja archivos. Antes de encender las subidas en producción hay que publicar una versión que diga que los archivos de Lurveta Business se alojan y se analizan automáticamente con ClamAV, sin garantía de que estén libres de malware (decisión del propietario: cambia la versión y pide aceptarla de nuevo).
- **Cuotas por plan** (2 / 10 / 50 / 200 GB): el mecanismo está; los planes de pago y sus precios son de F3 y necesitan aprobación.
- ~~**`STORAGE_PREMIUM_GB`:** si Premium amplía el alojamiento y cuánto.~~ Decidido en F3: 10 GB para el espacio del propietario con Premium.
- **Qué pasa al bajar de plan** con más uso que la nueva cuota: hoy no se borra nada y simplemente no se puede subir más.
- **Tope global** inicial (`STORAGE_GLOBAL_LIMIT_BYTES`) y presupuesto de R2.

## Servicio ClamAV en Railway

Lo crea el propietario (es un servicio nuevo, con coste). Mismo proyecto y entorno que el backend. **Ya existe** un servicio `clamav` creado con la imagen `clamav/clamav:stable` (19-dic-2026): hay que cambiar su origen como en el paso 1, porque la configuración estándar da por buenos los ZIP con contraseña (probado con clamd 1.5.5: «OK») y no avisa de lo que supera sus límites.

1. En el servicio **`clamav`** → *Settings* → *Source*: **GitHub Repo** → este repositorio, *Root Directory* `infra/clamav` (usa `infra/clamav/Dockerfile`: imagen oficial `clamav/clamav:1.5` con los límites de arriba) y *Watch Paths* `/infra/clamav/**` para que no se redespliegue con cada cambio del backend. Así se conserva el nombre privado `clamav.railway.internal`.
   - **Autocomprobación:** antes de analizar, el backend le pasa a ClamAV un ZIP con contraseña de prueba. Si no lo detecta (imagen estándar), **no se publica nada**: lo subido espera en cuarentena y el registro lo dice («SIN la configuración de Lurveta»).
2. **Sin dominio público** (no pulsar *Generate Domain*). Solo red privada: queda en `clamav.railway.internal:3310`.
3. **Volumen** montado en `/var/lib/clamav` (1 GB basta): guarda las firmas entre reinicios. freshclam, dentro del contenedor, las actualiza solo.
4. **Memoria:** ~1 GB en uso medido en local con las firmas oficiales (clamd 1.5.5); dar margen hasta 2 GB. El primer arranque tarda unos minutos (descarga ~300 MB de firmas).
5. En el servicio del **backend**: `STORAGE_SCAN_ENABLED=1`, `STORAGE_SCAN_PROVIDER=clamav`, `CLAMAV_HOST=clamav.railway.internal`, `CLAMAV_PORT=3310`, `STORAGE_MAX_FILE_BYTES=1000000000`. Al redeplegar, el registro dice `[archivos] antivirus conectado: ClamAV 1.5.x/… · configuración verificada`; si dice «sin conexión», el backend no llega al servicio (nombre, puerto o el servicio aún cargando firmas) y nada se publica.
6. Solo entonces `STORAGE_GLOBAL_LIMIT_BYTES` y `STORAGE_UPLOAD_ENABLED=1`, y la prueba del punto 4 de «Puesta en marcha».

Para apagarlo todo basta vaciar `STORAGE_UPLOAD_ENABLED`; si cae ClamAV, las subidas esperan en cuarentena y se reintentan.

## Límites conocidos

- Máximo 5 GiB por archivo (la copia al aprobar es una sola llamada). Más requiere copia multiparte.
- No se calcula ni verifica SHA-256 del contenido; la integridad se apoya en el tamaño y el ETag de R2.
- Un archivo alojado se asocia a una publicación existente, que sigue necesitando su enlace externo. Publicaciones **solo** alojadas y el distintivo «Alojado en Lurveta» en la ficha quedan para la siguiente iteración.
- La descarga alojada es para cualquiera que abra la publicación (igual que el enlace externo); no hay archivos privados ni de pago.
