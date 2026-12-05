# ADR-001 — Motor criptográfico de campos y proveedor de claves

Estado: aceptado para staging; producción pendiente de decisión del propietario. Fecha: 2026-12-05.

## Contexto
Secretos sensibles se guardaban en claro (semillas TOTP, códigos de respaldo, token de reset) o con
una clave derivada de `JWT_SECRET` y sin identificador de clave (`rutas/cobros.js`). No hay KMS
contratado. El backend corre en Railway; MongoDB no está verificado (H17).

## Decisión
- `modulos/shield/cripto.js`, interno (sin endpoint). AES-256-GCM de `node:crypto`, nonce aleatorio de
  12 bytes por cifrado, tag de 16 bytes.
- Sobre de texto `sh1.<kid>.<nonce>.<ct>.<tag>` (base64url). `sh1` fija algoritmo y tamaños; una versión
  nueva será `sh2`. Se valida forma, tamaño (≤64 KiB), kid y longitudes antes de descifrar.
- AAD = JSON de `[versión, kid, entorno, propósito, colección, id de documento, campo]`. Un sobre copiado
  a otro registro, campo o entorno no se abre. El id es el `_id` estable (no el nombre de usuario, que
  cambia con `PUT /usuarios/update-username`).
- HMAC-SHA256 con claves **separadas** (`SHIELD_HMAC_KEYS`) para códigos de recuperación e índices
  ciegos; resultado `kid:hex` para poder rotar. El arranque rechaza una clave HMAC igual a una de cifrado.
- Rotación: `SHIELD_KEYS` admite varias claves; se escribe con `SHIELD_KEY_ACTIVA` y se leen todas.
  `necesitaRotar()` permite recifrar por lotes. Retirar una clave solo tras contar que nada depende de ella.
- Fallo cerrado: tag/AAD incorrecto, kid desconocido o sobre raro lanzan; nunca se devuelve el texto en
  claro ni se reescribe el campo tras un error.
- Proveedor `env` (claves en variables de Railway). **No es KMS**: quien lee las variables del servicio
  puede descifrar. En producción exige `SHIELD_ENV_EN_PRODUCCION=1`; sin esa decisión el modo protegido
  queda apagado y el código conserva el formato anterior (no se cae producción).
- Tokens de 256 bits de azar (reset) se guardan con SHA-256 sin clave (`h1:`): no son adivinables, el
  hash basta y no depende de ninguna clave.

## Alternativas descartadas por ahora
- **MongoDB CSFLE / Queryable Encryption**: exige conocer edición, versión y topología del servidor
  (no verificado, H17) y `mongodb-client-encryption`/crypt_shared. Revaluar por colección en Fase 3.
- **KMS gestionado** (AWS KMS, GCP KMS, Azure Key Vault, Vault): recomendado para envolver las DEK; tiene
  coste y requiere cuenta. El contrato actual (`encryptField/decryptField` + kid) permite añadir un
  proveedor `kms` sin cambiar el formato: el kid pasará a nombrar una DEK envuelta.
- **wrapKey/unwrapKey** y DEK por usuario/conversación: se implementan con el KMS (Fase 2b) y con los
  chats (Fase 6); hoy serían envoltura con una clave del mismo entorno, sin ganancia real.

## Límites que el propietario debe conocer
El cifrado de campos protege frente a una copia de la BD o de un respaldo. **No** protege frente a quien
controle el servidor de la aplicación o sus variables: la aplicación necesita descifrar para funcionar.
