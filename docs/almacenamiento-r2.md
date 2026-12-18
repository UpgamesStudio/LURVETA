# Archivos en Cloudflare R2 (fase F2, en curso)

Estado: **solo el adaptador** (`modulos/almacenamiento.js`), probado en local contra el ejemplo de firma oficial de AWS. **Nunca se ha conectado a un bucket real.** No hay rutas ni interfaz de subida todavía, y las subidas están apagadas por defecto.

## Variables (Railway → servicio del backend)

| Variable | Valor |
|---|---|
| `R2_ACCOUNT_ID` | ID de la cuenta de Cloudflare |
| `R2_ACCESS_KEY_ID` | del token de API de R2 |
| `R2_SECRET_ACCESS_KEY` | del token de API de R2 |
| `R2_ENDPOINT` | `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_BUCKET_PRODUCTION` | `lurveta-files-production` |
| `R2_BUCKET_QUARANTINE` | `lurveta-files-quarantine` |
| `R2_BUCKET_STAGING` | `lurveta-files-staging` |
| `STORAGE_UPLOADS_ENABLED` | vacío (apagado). Solo `1` enciende las subidas |

Los valores se escriben **directamente en Railway**. Nunca en el chat, en el repositorio, en capturas ni en el frontend.

## Lista del propietario en Cloudflare

1. Crear los tres buckets con esos nombres. Acceso público **desactivado** en los tres (sin dominio `r2.dev`).
2. Crear un token de API de R2 con permiso *Object Read & Write* limitado a esos tres buckets. Copiar las dos claves a Railway.
3. CORS en `lurveta-files-quarantine`: origen `https://lurveta.com`, método `PUT`, cabecera `Content-Type`. Nada más.
4. Regla de ciclo de vida en cuarentena: borrar objetos a los 7 días (subidas abandonadas o rechazadas).
5. Alerta de facturación en Cloudflare para R2.
6. Avisar cuando esté hecho; no enviar las claves.

## Diseño

- Subida: el servidor genera la clave del objeto y una URL prefirmada `PUT` (15 min) hacia **cuarentena**. El nombre que manda el usuario nunca forma parte de la clave.
- Descarga: URL prefirmada `GET` (5 min) del bucket definitivo. Fuera de producción el definitivo es el de **staging**, así las pruebas no pueden tocar archivos reales.
- Las pruebas no hacen ninguna llamada de red.

## Lo que falta de F2

- Modelo `Archivo` y estados (pendiente → cuarentena → limpio / rechazado), rutas de subida/confirmación/descarga, panel de administración e interfaz.
- Copia de cuarentena al definitivo y borrado (necesitan llamadas firmadas al API, no solo URLs).
- **Análisis de malware:** no existe proveedor elegido. Sin él ningún archivo debe pasar a «limpio» automáticamente. Decisión del propietario (servicio y coste).
- Cuotas por plan (2 / 10 / 50 / 200 GB) con reserva atómica: dependen del catálogo de planes de F3; `modulos/businessPlanes.js` ya tiene el mecanismo de reserva para reutilizar.
- Subida multiparte (hoy un solo `PUT`, máx. 5 GB por archivo).
- Prueba contra el bucket de staging cuando existan las credenciales.
