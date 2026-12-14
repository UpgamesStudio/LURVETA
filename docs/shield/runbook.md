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
| `SHIELD_SESION_WEB` | `bearer` = vuelve al token Bearer en `localStorage` (vuelta atrás de H01) | Sesión web en cookie HttpOnly |
| `PUBLICIDAD_PENDIENTE` | `0` = la publicidad se abona directa a saldo (vuelta atrás) | Pendiente hasta conciliar (`modulos/publicidad.js`) |
| `SHIELD_KMS` | proveedor de KMS. Hoy solo `ninguno`: cualquier otro valor impide arrancar (no hay KMS contratado) | sin KMS |
| `SHIELD_KEYS_ENVUELTAS` / `SHIELD_HMAC_KEYS_ENVUELTAS` | DEK envueltas por el KMS (`kid:blob`), ADR-002 | — |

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

## 5. Sesión web en cookie HttpOnly (H01) — activación y reversión
**Segunda ronda: la cookie es el valor por defecto** (`SHIELD_SESION_WEB=bearer` la apaga) y Racing web ya ignora el
marcador; ver `fase-d-ronda2.md`. Lo que sigue queda como lista de verificación tras desplegar:
1. **Racing web**: `games/monoplaza/js/red.js` lee `localStorage.token`. Con la cookie encontrará un marcador y
   quedará sin sesión. Racing está fuera del alcance de Shield: el propietario decide adaptarlo (cargar
   `public/ug-session.js` y usar `UG_SESION.socket()` en `/apexgp`) o aceptar ese efecto.
2. **Staging con el dominio real**: la web usa `https://api.lurveta.com` (mismo sitio que lurveta.com). Comprobar en
   Chrome, Firefox y Safari (iOS incluido) que `/auth/cookie-probe` devuelve `disponible: true, versionWeb: 2`;
   donde el navegador rechace la cookie, la web sigue con Bearer sola (la sonda lo detecta).
3. `node test/real/sesion-web.js` verde en el CI.

Encender: `SHIELD_SESION_WEB=cookie`. Las sesiones Bearer abiertas siguen hasta caducar (24 h en la web); cada
inicio de sesión nuevo pasa a cookie. Cerrar sesión revoca la cookie en el servidor (`/auth/cookie-logout`).

Reversión: quitar la variable. Los inicios de sesión nuevos vuelven a Bearer; las sesiones de cookie abiertas siguen
funcionando hasta caducar (el servidor las acepta siempre que el cliente las pida). No se borra nada.
Clientes nativos (apps, Racing Android) no cambian: no piden cookie.

## 6. KMS
No hay KMS contratado: ver `adr-002-kms.md` (requisitos, pruebas de recuperación y activación). No configurar
`SHIELD_KMS` hasta tener el proveedor implementado y probado en staging.

## 7. Datos de cobro (H08) — migración y reversión
Variables: `COBROS_CLAVE` (opcional, clave propia del formato anterior) y `COBROS_SIN_JWT=1` (opcional: deja de usar
la clave derivada de `JWT_SECRET`; sin Shield ni `COBROS_CLAVE`, guardar un método de cobro responde 503 y el resto
de la plataforma sigue). Con Shield activo, los datos nuevos se escriben ya en `sh1`.
1. Copia de seguridad verificada. 2. Shield activo en el entorno (claves de entorno con `SHIELD_ENV_EN_PRODUCCION=1`
o KMS). 3. `node scripts/shield/migrar-cobros.js` (dry-run, solo conteos) → revisar `ilegibles` y `errores`.
4. `--apply` (reanudable; repetir hasta `aConvertir: 0`). 5. Rotar `JWT_SECRET` ya no afecta a los cobros; entonces
`COBROS_SIN_JWT=1`. Rotación de clave Shield: añadir la nueva como activa con la anterior en el llavero, `--apply`,
y retirar la anterior. Reversión: `COBROS_CLAVE` definida y `--revertir` (nunca vuelve a la clave de JWT).
No se ha ejecutado contra producción.

## 8. Respaldos cifrados (H09)
Custodia: la frase la elige y guarda el propietario (gestor de contraseñas y copia física, separada de los respaldos);
el servidor no la guarda ni la registra. Perderla = perder ese respaldo. Prueba de restauración recomendada cada mes
en staging: descargar con frase → `scripts/shield/respaldo-descifrar.js` → `mongoimport` en una base aparte →
comparar conteos. Cuando el propietario lo decida, `RESPALDO_SOLO_CIFRADO=1` prohíbe la descarga en claro
(reversión: quitar la variable). Alternativa futura sin frase en tránsito: clave pública del propietario (el
servidor solo cifra); no implementada.

## 9. Economía: solo lo ganado por publicidad es retirable (H23)
**Segunda ronda:** sin variable rige desde el 2027-01-15 (términos ya actualizados con aviso); `1` = ya, `0` = apagada,
fecha ISO = desde esa fecha. Texto anterior: variable `UC_RETIRO_SOLO_PUBLICIDAD=1`. **No adelantar** sin la aprobación del propietario y de la asesoría
legal y sin publicar antes los términos nuevos con aviso a los creadores: hoy los términos prometen lo contrario.
Antes y después: `node scripts/diagnostico-h23.js` contra una copia o staging (solo lectura, cifras agregadas).
Solo afecta a pagos posteriores. Reversión: quitar la variable (lo ya abonado como no retirable no se convierte
solo; deshacerlo es una decisión financiera aparte). Detalle: [h23-economia.md](h23-economia.md).

## 9b. Publicidad pendiente y conciliación
Panel admin → Economía → «Publicidad pendiente de conciliar»: por cada día cerrado (UTC) registrar las impresiones
que informa el proveedor (y, opcional, el ingreso y la fuente). Se libera a `saldo` en proporción
`min(1, impresiones / visualizaciones apuntadas)`; el resto se anula. Un día se concilia una sola vez; repetir la
llamada solo termina una liberación interrumpida (también se reanuda al arrancar). Queda en la auditoría
(«publicidad conciliada»). Vuelta atrás: `PUBLICIDAD_PENDIENTE=0`.

## 10. Chats privados cifrados en reposo (H11)
Variable `SHIELD_CHAT=1` (requiere Shield activo). Cifra el texto y la cita de los mensajes **nuevos** del chat privado;
el historial en claro se sigue leyendo y caduca solo (90 días). No es cifrado de extremo a extremo.
- Activar: primero en staging; enviar, citar, editar y leer desde dos cuentas; `node scripts/shield/claves-en-uso.js`
  debe mostrar `mensajes.texto` bajo la clave activa.
- Reversión: quitar `SHIELD_CHAT`. Los mensajes cifrados se siguen leyendo **mientras las claves sigan en `SHIELD_KEYS`**.
  Quitar las claves deja esos mensajes vacíos para los usuarios (no se pierden: vuelven al reponer la clave).

## 11. Registro de auditoría
Las acciones del panel y los eventos de seguridad de las cuentas («SEGURIDAD …» en Panel → Auditoría) llevan número
correlativo y, con Shield activo, sello HMAC. Retención: 180 días (índice TTL existente).
- Comprobar: `MONGODB_URI=… SHIELD_KEYS=… SHIELD_HMAC_KEYS=… node scripts/shield/auditoria-verificar.js`
  → `huecos` y `alterados` deben ser 0 (un `primero` mayor que 1 es la caducidad normal, no un hueco).
- Frases de respaldo escritas antes de la corrección D-12: `… auditoria-verificar.js --frases` (cuenta) y
  `--frases --apply` (las borra de la bitácora). **Cambia esas frases**: estuvieron en la base en claro.
- Quien tenga la base **y** la clave HMAC puede rehacer el registro. Para evidencia externa, exportarlo
  periódicamente a un almacenamiento de solo escritura (no configurado: decisión del propietario).

## 12. Rotación de claves
1. Añadir la clave nueva a `SHIELD_KEYS` (`k1:…,k2:…`) y poner `SHIELD_KEY_ACTIVA=k2`. Desplegar: lo nuevo se escribe
   con k2 y lo anterior se sigue leyendo con k1.
2. Respaldo verificado (§13). Luego `node scripts/shield/migrar-2fa.js` y `migrar-cobros.js` en dry-run; revisar los
   conteos; repetir con `--apply`.
3. `node scripts/shield/claves-en-uso.js`: k1 debe quedar en 0 en todos los campos (los mensajes con k1 caducan a los
   90 días). Solo entonces retirar k1 de `SHIELD_KEYS`.
4. Reversión en cualquier punto antes del paso 3: volver a `SHIELD_KEY_ACTIVA=k1` (ambas claves siguen presentes).
Las claves HMAC (`SHIELD_HMAC_KEYS`) no se rotan igual: los códigos de respaldo de 2FA y los sellos de auditoría son
HMAC, no se pueden «recifrar»; mantener la clave anterior en la lista hasta que caduquen o se regeneren.

## 13. Prueba de restauración de un respaldo
Un respaldo no vale hasta que se restaura. Mensualmente, y antes de cada migración:
`RESPALDO_FRASE=… node scripts/shield/respaldo-verificar.js Lurveta-respaldo.lrvb`
Abre el archivo (verificando su autenticidad), lo carga en un MongoDB en memoria aislado y compara cada colección con el
archivo (conteo y SHA-256). Código 0 e `"ok": true` = restauración idéntica. Con `--uri mongodb://…/base` usa una base
propia, que debe estar **vacía**; nunca apuntes a producción. Guarda el informe (no contiene datos).
Retención sugerida (decisión del propietario): 7 diarios, 4 semanales, 6 mensuales, fuera de Railway y cifrados.
Los respaldos automáticos y su almacenamiento externo **no están configurados**: hoy el respaldo es manual desde el panel.

## 14. Otras variables y cambios de la Fase D
- `NODE_ENV`: si falta y el servicio corre en Railway, se asume `production` (límites de peticiones activos).
- `PAYPAL_WEBHOOK_ID`: si PayPal está activo y falta, el arranque deja un error en el log (los webhooks no se verifican).
- `POST /auth/logout-all`: cierra todas las sesiones de la cuenta (botón en Ajustes).
- Retirado: `PUT /economia/actualizar-paypal` (el método de cobro se cambia solo desde Ajustes → Cobros).

