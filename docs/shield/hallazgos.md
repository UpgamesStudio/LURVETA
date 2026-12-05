# Lurveta Shield — revalidación de hallazgos H01–H19

Revalidado contra `main` = `9cb09977017e2e63c5792084a59f514cff165819` (PR #67) el 2026-12-05, leyendo
el código. **No** es un pentest ni una verificación de producción. Estados: ABIERTO, MITIGADO (código
listo tras bandera, aún no activado), CERRADO (activo por defecto y probado), NO VERIFICADO.
Las severidades son una priorización interna, no un CVSS confirmado.

| ID | Hallazgo | Evidencia en HEAD | Sev. | Estado tras esta rama |
|---|---|---|---|---|
| H01 | JWT web en `localStorage` | `login.html:565`, `public/biblioteca.html:1998,2028,2056` | Alta | ABIERTO — siguiente incremento (ver README, Fase 1b) |
| H02 | Cookies HttpOnly solo opt-in (`x-lurveta-session: cookie`); solo el panel admin las pide | `modulos/cookiesSesion.js`; único consumidor web: `admin/index.html` | Media | ABIERTO — además emite `SameSite=None; Partitioned` aunque lurveta.com y api.lurveta.com son *same-site* (revisar) |
| H03 | Semilla TOTP Base32 en claro | `modulos/twoFactor.js` (campo `secret`) | Alta | MITIGADO — cifrada con Shield al configurar claves; migración lista (`scripts/shield/migrar-2fa.js`), no ejecutada |
| H04 | Códigos de respaldo en claro | `modulos/twoFactor.js` (`backupCodes.code`) | Alta | MITIGADO — HMAC con clave separada; migración conserva `usado` |
| H05 | PIN maestro → rol owner sin segundo factor | `rutas/adminPanel.js` (`/admin/auth/login`, rama `pin`) | Alta | MITIGADO — `SHIELD_ADMIN_PIN=2fa` exige email dueño + su 2FA; `off` lo desactiva. Por defecto `legado` |
| H06 | 2FA admin solo si ya está activo | `rutas/adminPanel.js` (login) | Alta | MITIGADO — `SHIELD_ADMIN_MFA=obligatorio`; sin bandera ahora deja aviso en log. Sesiones ya abiertas sin 2FA siguen hasta su caducidad (8 h) |
| H07 | `ADMIN_SECRET = JWT_SECRET + '_ADMIN'`; refresh derivado | `rutas/adminPanel.js`, `modulos/config.js:41` | Media | MITIGADO — `ADMIN_JWT_SECRET` propio (≥32), HS256 fijado. `index.js` ya aborta en producción si `JWT_REFRESH_SECRET` falta o coincide |
| H08 | `COBROS_CLAVE` con fallback a `JWT_SECRET:cobros`; sobre sin kid | `rutas/cobros.js:25-41` | Alta | ABIERTO — Fase 4 (lector legado + sobre sh1) |
| H09 | Respaldo completo EJSON sin cifrar | `rutas/empresa.js:538+` (`POST /admin/empresa/respaldo`, solo owner) | Alta | ABIERTO — Fase 7. Mejora parcial: 2FA y reset ya no salen en claro en el respaldo una vez migrados |
| H10 | Webhook Mercado Pago sin firma si falta el secreto | `rutas/tienda.js:114-116,454-456` | Media | ABIERTO — consulta el pago al proveedor (mitiga falsificación); Fase 4 |
| H11 | Chats en claro (texto, `replyTo.texto`, imágenes) | `index.js` (`MensajeSchema`) | Media | ABIERTO — Fase 6 (cifrado de almacenamiento, no E2EE) |
| H12 | CSP con `unsafe-inline`; Helmet sin CSP en la API | `index.html` (meta CSP), `index.js:212-213` | Media | ABIERTO — Fase 5 (inventario y Report-Only) |
| H13 | Orígenes locales y de Capacitor (Racing) en la lista de producción | `modulos/config.js:46-63` | Baja | ABIERTO — no se retiran a ciegas: Racing depende de `https://localhost` / `capacitor://localhost` |
| H14 | Firma de media de Academy con fallback a `JWT_SECRET` y a `'dev'` | `modulos/academy/media.js:36`; certificados `modulos/academy/certificados.js:24` | Media | ABIERTO — Fase 6 (exigir `ACADEMY_MEDIA_SECRET` en producción) |
| H15 | Cloudinary sube sin firma si faltan credenciales | `modulos/imagenes.js:45-55`; también en el cliente `public/upgames-blog-imagen.js:21`, `public/upgames-live.js:985` | Media | ABIERTO — Fase 6; el preset sin firma también se usa desde el navegador |
| H16 | Rotación y custodia de claves | sin llavero ni kid antes de Shield | Alta | PARCIAL — llavero con kid y rotación de lectura en `modulos/shield/cripto.js`; sin KMS |
| H17 | TLS, cifrado en disco, aislamiento Mongo | requiere acceso a Railway/Mongo | — | NO VERIFICADO |
| H18 | Repositorio público: secretos expuestos | búsqueda por patrones en el árbol de HEAD: 0 coincidencias; **historial no escaneado** | — | PARCIAL — falta escaneo de historial en CI (Fase 7) |
| H19 (nuevo) | Token de restablecimiento de contraseña guardado en claro en `usuarios.resetPasswordToken`: quien lea la BD o un respaldo puede cambiar contraseñas | `index.js` (`/auth/forgot-password`, `/auth/reset-codigo`, `/auth/reset-password`) | Alta | **CERRADO** — se guarda `h1:SHA-256`; enlaces previos valen hasta caducar (≤1 h). `test/shieldReset.test.js` |
| H20 (nuevo) | `emailVerifToken` en claro (verificación de email de cuentas existentes) | `index.js:923`, `rutas/perfil.js:311` | Baja | ABIERTO — impacto menor (solo marca el email verificado); mismo patrón que H19 |
| H21 (nuevo) | `reset-codigo` no consumía el código de forma atómica | `index.js` | Media | **CERRADO** — CAS sobre `resetCodigoHash`; prueba en paralelo |
| H22 (nuevo) | Política de contraseña: mínimo 6 caracteres en reset | `index.js` (`/auth/reset-password`) | Media | ABIERTO — cambio de UX; decidir con el propietario (Fase 1b) |
