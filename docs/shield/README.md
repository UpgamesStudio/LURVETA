# Lurveta Shield

Infraestructura transversal de seguridad y privacidad de Lurveta. No es un producto aparte.
Fuera de alcance: Lurveta Racing / ApexGP (`games/monoplaza/`, `apps/apex-gp-android/`, `rutas/apexgp.js`,
`modulos/apexgp.js`), que esta rama no modifica.

| Documento | Contenido |
|---|---|
| [hallazgos.md](hallazgos.md) | H01–H25 revalidados y D-01…D-16 (Fase D final) con evidencia, estado y riesgos residuales |
| [matriz-asvs.csv](matriz-asvs.csv) | 47 controles congelados; `node scripts/shield/puntuacion.js` calcula la métrica |
| [adr-001-cripto.md](adr-001-cripto.md) | Motor criptográfico, proveedor de claves y límites |
| [runbook.md](runbook.md) | Variables, orden de activación, migración, rollback e incidente |

## Estado (2026-12-05, Fase D, rama `claude/new-session-kz37nq`)

**Cumplimiento ponderado: 37 %** (antes 32 %; identidad 42,9 · backend 37,5 · cripto 22,2 · economía 60 ·
producción 50 · frontend 0), calculado con `node scripts/shield/puntuacion.js` sobre `matriz-asvs.csv`: 47 controles
congelados, pesos fijos, UNKNOWN = no aprobado. Es una medida interna de avance con evidencia por control, **no una
certificación ni una puntuación de seguridad**. Tras el cierre de la Fase D sigue en 37 %: H08, H09, H10 y H23 quedaron
implementados y probados pero **no activados** (la matriz solo da PASS a lo activo por defecto). H01 está listo pero
apagado. Nada se ha verificado en staging ni en producción; CI verde no equivale a producción verificada.

| Fase | Estado |
|---|---|
| 0 · Baseline, hallazgos, inventario, matriz | Hecho. Inventario: 474 rutas HTTP en `index.js` + `rutas/`, ~30 eventos Socket.IO, 100+ variables de entorno |
| 1 · Identidad | Parcial: 2FA protegido, panel endurecido tras banderas, reset y verificación de email hasheados (H19, H20). **H01 implementado tras `SHIELD_SESION_WEB`, apagado** (bloqueo: Racing web) |
| 2 · Motor cripto | Núcleo + abstracción de KMS con cifrado de sobre (ADR-002). **Bloqueado**: sin KMS contratado |
| 7 · CI | Hecho: CodeQL, gitleaks en todo el historial, npm audit de producción, firmas, SBOM. Revisión de dependencias del PR espera al Dependency graph |
| 3–6, 8 | Pendientes (ver tabla de decisiones) |

Separación de estados de lo entregado:

| Cambio | Implementado | Probado local | CI | Staging | Producción |
|---|---|---|---|---|---|
| Motor AES-256-GCM + HMAC + llavero | ✓ | ✓ | ✓ | — | — |
| KMS: DEK envueltas, proveedor de pruebas bloqueado en producción | ✓ (sin proveedor real) | ✓ | ✓ | — | — |
| 2FA: semilla cifrada, respaldo HMAC, migración | ✓ (inactivo sin claves) | ✓ | ✓ | — | — |
| Panel: `ADMIN_JWT_SECRET`, HS256, MFA obligatorio, PIN 2fa/off | ✓ (banderas apagadas) | ✓ | ✓ | — | — |
| Reset y verificación de email hasheados (H19, H20) | ✓ (activo) | ✓ | ✓ | — | — |
| Sesión web en cookie HttpOnly (H01) | ✓ (por defecto; `SHIELD_SESION_WEB=bearer` vuelve atrás; sin verificar en producción) | ✓ (Chromium) | ✓ | — | — |
| Controles de CI (CodeQL, gitleaks, audit, SBOM) | ✓ | ✓ | ✓ | n/a | n/a |
| H23: solo lo ganado por publicidad es retirable (`UC_RETIRO_SOLO_PUBLICIDAD`) | ✓ (rige desde 2027-01-15; `0` la apaga) | ✓ | ✓ | — | — |
| H08: cobros en sobre sh1, sin JWT; migración reversible | ✓ (activo solo con Shield; migración no ejecutada) | ✓ | ✓ | — | — |
| H09: respaldo cifrado y autenticado (LRVB1) | ✓ (con frase; en claro aún permitido) | ✓ | ✓ | — | — |
| H10: webhook MP sin/observar/exigir + ventana | ✓ (sin secreto: como antes) | ✓ | ✓ | — | — |

## Fase D — qué se hizo y qué no
- **H01**: cliente común `public/ug-session.js` (de #51, sin cambiar el dominio de la API ni tocar Racing/Studio),
  cargado primero en las 8 páginas con sesión; marcador no autenticante en `localStorage`; id de sesión ligado
  a la cookie; CSRF por origen (ya existente); cierre de sesión que revoca; Live por cookie en el handshake.
  La cookie lleva el mismo JWT (con `sv`), así que cambiar la contraseña la invalida igual que a un Bearer (por diseño;
  no hay prueba de navegador específica); con 2FA la cookie solo se emite al completar el segundo paso. #59/#60 tocan el login: quien los integre debe conservar el bloque de la sonda.
- **KMS**: contrato y carga de DEK envueltas; ningún KMS simulado; `SHIELD_KMS` falla cerrado.
- **Economía (lectura)**: retiros solo desde `saldo`; premios de Racing, referidos, misiones, devoluciones y
  regalos de Premium van a UpCoins no retirables. Ver **H23**: participaciones de creador pagadas con UpCoins
  comprados acaban siendo retirables (decisión del propietario; no se cambió ninguna regla económica).
- **Business**: autorización por rol y aislamiento en el servidor ya cubiertos y probados en la Fase C
  (`test/businessEquipos.test.js`, `test/businessHallazgos.test.js`); el plan o el tipo de cuenta enviados por el
  navegador nunca autorizan. Sin cambios de Shield ahí.
- **Cierre de la Fase D**: H23 ([h23-economia.md](h23-economia.md)), H08 (`rutas/cobros.js`,
  `scripts/shield/migrar-cobros.js`), H09 (`modulos/shield/respaldo.js`, `scripts/shield/respaldo-descifrar.js`),
  H10 (`modulos/mercadopago.js`, [mercadopago-webhook.md](../mercadopago-webhook.md)), H01 (borrado de publicaciones
  con cookie), H22 (propuesta), KMS (comparación y decisiones en ADR-002) e inventario de autorización
  ([inventario-autorizacion.md](inventario-autorizacion.md)). Procedimientos en el [runbook](runbook.md) §7 y §8.
- **No hecho** (con motivo): CSP sin `unsafe-inline` (H12, inventario grande), revisión IDOR de las 102 rutas
  candidatas (B03), cifrado de chats (H11), H14/H15 (claves de Academy y Cloudinary) y fijar acciones por SHA (H25).
  Ninguna bandera se activó; ninguna migración se ejecutó contra datos reales.

## Fase D — segunda ronda (2026-12-14)
H23 con fecha de vigencia, publicidad pendiente y conciliación, puente, diario de cobros, cookie HttpOnly por defecto,
limpieza D-12 y prueba D-07: evidencias, límites, configuración externa y vuelta atrás en
[fase-d-ronda2.md](fase-d-ronda2.md). Lo que sigue describe el estado anterior a esa ronda donde difiera.

## Fase D — implementación y finalización (2026-12-13, rama `claude/adoring-heisenberg-v3kl2c`)
Auditoría nueva sobre `main` = `c064427` y correcciones **activas por defecto**: D-01…D-16 en
[hallazgos.md](hallazgos.md) (destino de retiros, carreras en códigos y 2FA, fuerza bruta por cuenta, revocación de
sesiones, rol de dueño, idempotencia de Mercado Pago, fraude publicitario, saldo con retiro pendiente, secretos en la
bitácora, arranque con Shield mal configurado, `NODE_ENV`). Nuevo: registro de auditoría numerado y sellado, cifrado
en reposo del chat privado (tras `SHIELD_CHAT`), rotación de claves con inventario por kid, prueba de restauración de
respaldos en base aislada y acciones de CI fijadas por SHA. Procedimientos: [runbook](runbook.md) §10–§14.

| Comprobación (contenedor Linux, Node 22, MongoDB en memoria, sin proveedores reales) | Resultado |
|---|---|
| `npm test` en `main` c064427 | Verde, 1 min 49 s |
| `npm test` en esta rama (incluye `test/shieldFaseD.test.js`, 12 bloques) | Verde |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| `node scripts/bench-business.js --repo <main> --repo .` (14 rutas, n=400, c=16) | Mismas operaciones de MongoDB por petición; p50 entre −9 % y +13 % (una sola pasada: dentro del ruido); RSS final 283 → 288 MB; `script.js` +185 bytes gzip |

El cumplimiento ponderado sigue en **37 %**: la matriz solo da PASS a lo activo por defecto y verificado, y las
banderas (H01, H23, Shield en producción, `SHIELD_CHAT`, MFA del panel) siguen siendo decisión del propietario.
Nada se verificó en staging ni en producción. No hecho: ver «Riesgos residuales» en hallazgos.md.

## Shield Cloud — preparación (servicio cerrado)
Clasificación de controles: **Core** (dentro de la app: sesiones, 2FA, cripto de campos, autorización, economía),
**compartible** (solo como contrato, sin datos: CodeQL/gitleaks/SBOM, política de cabeceras), **Cloud** (futuro
servicio aislado: análisis de proyectos de clientes). Contrato previsto: Cloud recibe artefactos que el cliente
envía explícitamente y devuelve informes; **no** accede a MongoDB principal, a `JWT_SECRET`, a claves Shield ni a
claves privadas, y no reutiliza sesiones de Lurveta (credencial propia por espacio Business, emitida por Core con
`autorizarShieldCloud()`, que hoy devuelve `SERVICIO_NO_DISPONIBLE`). No hay endpoint, SDK ni documentación pública:
las puertas de [`cloud-amenazas.md`](../business/cloud-amenazas.md) (Core completado, infraestructura aislada aprobada, revisión independiente, legal)
siguen cerradas. No existe ni se inventó ningún «Shared Float».

## Decisiones pendientes del propietario (sin secretos)
| Tema | Decisión |
|---|---|
| H01 | Verificar la cookie en producción con el dominio real (pasos en `fase-d-ronda2.md`); si falla, `SHIELD_SESION_WEB=bearer` |
| KMS | Proveedor, región, coste; luego implementar según ADR-002 |
| H23 | Aprobar la redacción de los términos y enviar el aviso antes del 2027-01-15 (o aplazar con `UC_RETIRO_SOLO_PUBLICIDAD`) |
| Dependency graph | Activarlo en GitHub y crear la variable `DEPENDENCY_GRAPH=1` |
| H22 | Política de contraseñas (longitud mínima) |
| H08 | Activar Shield en producción (claves o KMS), ventana para `migrar-cobros.js --apply` y luego `COBROS_SIN_JWT=1` |
| H09 | Custodia de la frase y `RESPALDO_SOLO_CIFRADO=1` |
| H10 | Configurar `MERCADOPAGO_WEBHOOK_SECRET` con `observar`, luego exigir y, si procede, la ventana |

## Siguiente: Fase 1b (identidad) — plan
1. **Sesión web en cookie HttpOnly (H01/H02; matriz I10)**: `login.html` y `public/biblioteca.html`
   ya tienen el transporte opt-in en el servidor (`modulos/cookiesSesion.js`); falta un cliente común que
   envíe `credentials: 'include'` + cabecera, deje de escribir `localStorage.token` y migre las sesiones
   existentes por intercambio (Bearer válido → cookie) sin cerrar a todos. Revisar `SameSite=None;
   Partitioned`: lurveta.com y api.lurveta.com son same-site, `Lax` bastaría si la API sirve en ese
   dominio (verificar DNS/TLS antes). Los clientes nativos (Racing) siguen con Bearer sin cambios.
2. `jti` en todos los tokens y logout que revoca (I12); access corto + refresh rotatorio con detección de
   reutilización.
3. Panel: caducidad por inactividad y reautenticación reciente para respaldo, equipo, retiros (I14).
4. Política de contraseñas (I02/H22) y rehash a Argon2id: requiere decisión del propietario y benchmark.
5. `emailVerifToken` hasheado (H20), mismo patrón que H19.

Dependencias externas que solo el propietario puede resolver: generar y custodiar claves Shield,
decidir KMS (coste), confirmar topología real de lurveta.com / api.lurveta.com, acceso de solo lectura
a la configuración de Railway y MongoDB para H17.

## Informe de pruebas
Entorno: contenedor Linux, Node v22.23.5, npm 10.9.9, `npm ci` desde el lockfile, MongoDB en memoria
(`mongodb-memory-server`), sin proveedores reales ni variables de producción.

| Comando | Resultado |
|---|---|
| `npm test` en `main` (baseline, antes de editar) | Verde, 22,4 s |
| `npm test` con esta rama | Verde, 26,0 s (incluye las 3 suites nuevas) |
| `node test/shield.test.js` | 10 bloques OK: manipulación de sobres, AAD, rotación, configuración, 2FA nuevo/legado, renombre, migración dry-run/apply, CAS, fallo cerrado |
| `node test/shieldAdmin.test.js` | 5 bloques OK: sin banderas igual que antes, HS256, MFA obligatorio, PIN+2FA, PIN off |
| `node test/shieldReset.test.js` | 3 bloques OK con el servidor real (`index.js`) |
| `node test/h23Economia.test.js` | 6 bloques OK (servidor real; bandera encendida y apagada, concurrencia, reversión) |
| `node test/shieldCobros.test.js` | 10 bloques OK: compatibilidad, corrupción, clave errónea, fallo cerrado, dry-run, interrupción, conflicto, apply, rotación, rollback |
| `node test/shieldRespaldo.test.js` | 2 bloques OK: alteración, reorden, corte, frase errónea; servidor real con restauración idéntica |
| `node test/concurrenciaEconomia.test.js` | 44 pruebas OK (3 nuevas de H10: caducada, observar, desordenado) |
| `node test/real/sesion-web.js` | 19/0 (3 nuevas: borrar publicación con cookie) |

No ejecutado: `npm run prueba:real` (navegador), pruebas de rendimiento, staging, producción.
Coste criptográfico añadido: un AES-GCM y unos HMAC por verificación 2FA (microsegundos); no medido con
carga, sin p95 comparativo todavía.
