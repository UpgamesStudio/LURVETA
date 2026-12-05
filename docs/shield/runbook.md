# Lurveta Shield — runbook de activación (Fase 1 / Fase 2 mínima)

Nada de esto está activado en producción. Cada paso lo ejecuta el propietario, primero en staging.
Nunca pegues claves en chats, issues, commits ni capturas.

## 1. Variables nuevas (sin valores; todas opcionales)

| Variable | Qué hace | Si falta |
|---|---|---|
| `SHIELD_KEYS` | `kid:base64(32 bytes)` separados por comas. Cifrado de campos | Modo protegido apagado: formato anterior |
| `SHIELD_KEY_ACTIVA` | kid con el que se escribe | el primero de la lista |
| `SHIELD_HMAC_KEYS` | igual formato, claves **distintas**: códigos de respaldo e índices | Modo protegido apagado |
| `SHIELD_HMAC_KEY_ACTIVA` | kid HMAC activo | el primero |
| `SHIELD_ENTORNO` | etiqueta de entorno dentro del AAD (`production`, `staging`) | `NODE_ENV` |
| `SHIELD_ENV_EN_PRODUCCION` | `1` = el propietario acepta claves en variables (no KMS) en producción | En producción el modo protegido no se activa |
| `ADMIN_JWT_SECRET` | clave propia de las sesiones del panel (≥32 caracteres) | derivada de `JWT_SECRET` (como antes) |
| `SHIELD_ADMIN_MFA` | `obligatorio` = no hay panel sin 2FA | se permite, con aviso en el log |
| `SHIELD_ADMIN_PIN` | `legado` \| `2fa` \| `off` (llave maestra) | `legado` (o `2fa` si MFA es obligatorio) |

Generar una clave (en tu equipo, no en el servidor ni en un chat):
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
Una para `SHIELD_KEYS`, **otra distinta** para `SHIELD_HMAC_KEYS`. Guarda copia fuera de Railway
(gestor de contraseñas del propietario): sin ella los datos cifrados no se recuperan, tampoco desde un respaldo.

## 2. Orden recomendado
1. **Staging**: desplegar esta rama; `npm test` verde.
2. **Respaldo** de la BD de staging y prueba de restauración (Fase 7 aún pendiente: usar la herramienta
   del proveedor; el respaldo EJSON actual va en claro, H09).
3. Configurar `SHIELD_KEYS`, `SHIELD_HMAC_KEYS` y `SHIELD_ENTORNO=staging`. Desde ese momento los 2FA
   nuevos se guardan cifrados y los antiguos se siguen leyendo.
4. `node scripts/shield/migrar-2fa.js` (dry-run): revisar el informe (solo conteos; `errores` debe ser 0).
5. `node scripts/shield/migrar-2fa.js --apply`; repetir hasta `revisados: 0`. `conflictos` se resuelven
   en la pasada siguiente.
6. Comprobar login con 2FA de una cuenta de prueba (TOTP y código de respaldo).
7. **Owner**: activar 2FA en su cuenta y guardar los códigos de respaldo **antes** del paso 8.
8. `ADMIN_JWT_SECRET` (todas las sesiones del panel se cierran una vez) → `SHIELD_ADMIN_PIN=2fa` →
   `SHIELD_ADMIN_MFA=obligatorio` cuando todo el equipo tenga 2FA (quien entra sin 2FA deja en el log
   del servidor la línea `[shield] @usuario (rol) entró al panel sin 2FA`).
9. Producción: repetir 2–8 con claves **distintas** de staging y `SHIELD_ENV_EN_PRODUCCION=1`, solo con
   aprobación explícita del propietario.

## 3. Rollback
- Quitar `SHIELD_ADMIN_MFA` / `SHIELD_ADMIN_PIN` vuelve al comportamiento anterior al instante.
- **No** quitar `SHIELD_KEYS` ni `SHIELD_HMAC_KEYS` después de migrar: los registros cifrados quedarían
  ilegibles y esos usuarios no podrían entrar con 2FA (fallo cerrado; pueden usar un código de respaldo solo
  si `SHIELD_HMAC_KEYS` sigue presente). Volver a una versión anterior a esta rama tiene el mismo efecto:
  no hacerlo tras migrar.
- Rotación: añadir la clave nueva delante (`k2:…,k1:…`), `SHIELD_KEY_ACTIVA=k2`; las lecturas con `k1`
  siguen. Retirar `k1` solo tras recifrar y contar 0 sobres con `k1` (script de recifrado: Fase 2b).

## 4. Incidente: sospecha de fuga de claves
Rotar `ADMIN_JWT_SECRET` (cierra sesiones del panel), añadir claves Shield nuevas y recifrar, rotar
`JWT_SECRET` según su propio plan (cierra todas las sesiones de usuario), revisar `adminlogs`.
