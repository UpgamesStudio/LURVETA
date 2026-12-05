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

## Estado (2026-12-05, rama `claude/new-session-kz37nq`)

**Cumplimiento ponderado: 32 %** (identidad 42,9 · backend 37,5 · cripto 22,2 · economía 60 ·
producción 16,7 · frontend 0). 13 UNKNOWN cuentan como no aprobados. Quedan hallazgos altos abiertos
(H01, H08, H09). Nada se ha verificado en staging ni en producción.

| Fase | Estado |
|---|---|
| 0 · Baseline, hallazgos, inventario, matriz | Hecho (este documento). Inventario: 474 rutas HTTP en `index.js` + `rutas/`, ~30 eventos Socket.IO, 100+ variables de entorno (nombres en el código) |
| 1 · Identidad | Parcial: 2FA protegido, panel admin endurecido tras banderas, reset hasheado. Falta 1b |
| 2 · Motor cripto | Núcleo hecho (`modulos/shield/cripto.js`). Falta KMS, wrap/unwrap y recifrado (2b) |
| 3–8 | Pendientes |

Separación de estados de lo entregado:

| Cambio | Implementado | Probado local | Staging | Producción |
|---|---|---|---|---|
| Motor AES-256-GCM + HMAC + llavero | ✓ | ✓ | — | — |
| 2FA: semilla cifrada, respaldo HMAC, migración | ✓ (inactivo sin claves) | ✓ | — | — |
| Panel: `ADMIN_JWT_SECRET`, HS256, MFA obligatorio, PIN 2fa/off | ✓ (banderas apagadas) | ✓ | — | — |
| Token de reset hasheado + código atómico | ✓ (activo) | ✓ | — | — |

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
