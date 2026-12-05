# Lurveta Shield

Infraestructura transversal de seguridad y privacidad de Lurveta. No es un producto aparte.
Fuera de alcance: Lurveta Racing / ApexGP (`games/monoplaza/`, `apps/apex-gp-android/`, `rutas/apexgp.js`,
`modulos/apexgp.js`), que esta rama no modifica.

| Documento | Contenido |
|---|---|
| [hallazgos.md](hallazgos.md) | H01–H22 revalidados contra HEAD con evidencia y estado |
| [matriz-asvs.csv](matriz-asvs.csv) | 47 controles congelados; `node scripts/shield/puntuacion.js` calcula la métrica |
| [adr-001-cripto.md](adr-001-cripto.md) | Motor criptográfico, proveedor de claves y límites |
| [runbook.md](runbook.md) | Variables, orden de activación, migración, rollback e incidente |

## Estado (2026-12-05, Fase D, rama `claude/new-session-kz37nq`)

**Cumplimiento ponderado: 37 %** (antes 32 %; identidad 42,9 · backend 37,5 · cripto 22,2 · economía 60 ·
producción 50 · frontend 0), calculado con `node scripts/shield/puntuacion.js` sobre `matriz-asvs.csv`: 47 controles
congelados, pesos fijos, UNKNOWN = no aprobado. Es una medida interna de avance con evidencia por control, **no una
certificación ni una puntuación de seguridad**. Siguen abiertos hallazgos altos (H08, H09, H23) y H01 está listo pero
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
| Sesión web en cookie HttpOnly (H01) | ✓ (bandera apagada) | ✓ (Chromium) | ✓ | — | — |
| Controles de CI (CodeQL, gitleaks, audit, SBOM) | ✓ | ✓ | ✓ | n/a | n/a |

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
- **No hecho** (con motivo): CSP sin `unsafe-inline` (H12, inventario grande), IDOR ruta por ruta (B03, 474 rutas),
  cifrado de chats (H11), respaldos cifrados (H09), webhook MP con firma obligatoria (H10) y clave de cobros (H08):
  requieren decisiones o ventanas de migración propias; ninguno se activó a medias.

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
| H01 | Adaptar Racing web o aceptar su cierre de sesión; probar en staging con api.lurveta.com y encender `SHIELD_SESION_WEB` |
| KMS | Proveedor, región, coste; luego implementar según ADR-002 |
| H23 | Si las participaciones de creador pagadas con UpCoins comprados deben ser retirables |
| Dependency graph | Activarlo en GitHub y crear la variable `DEPENDENCY_GRAPH=1` |
| H22 | Política de contraseñas (longitud mínima) |
| H08–H10 | Ventana de migración de la clave de cobros, respaldos cifrados y firma obligatoria del webhook |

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

No ejecutado: `npm run prueba:real` (navegador), pruebas de rendimiento, staging, producción.
Coste criptográfico añadido: un AES-GCM y unos HMAC por verificación 2FA (microsegundos); no medido con
carga, sin p95 comparativo todavía.
