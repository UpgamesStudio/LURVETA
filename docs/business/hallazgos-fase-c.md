# Hallazgos de la auditoría de la Fase C — registro persistente

Auditoría sobre `3a957008` (rama `claude/new-session-kz37nq`, PR #70) frente a `main` `1180e47`. Revisión
independiente: PR #71 (`020553e`), integrado y completado en `218275b` sobre `main` `07b44b1` (ver «Revisión del PR #71»).
Regresión: `test/businessHallazgos.test.js` (parte 1: módulos sobre Mongo réplica en memoria con cortes
inyectados; parte 2: servidor real por HTTP, dos arranques: normal y con la bandera de versión obligatoria).
Cada corrección se comprobó también **por mutación**: al deshacer la línea clave, la prueba falla
(`sumar` en la transferencia, la cláusula de renovación de `vigente`, la condición del cupo diario y la
intercalación de los índices de proyectos).

Estados: **corregido y validado** · mitigado · pendiente · no reproducible · bloqueado.

| ID | Componente | Estado previo | Evidencia | Causa raíz | Solución | Archivos | Prueba | Estado | Riesgo residual | Dependencias |
|---|---|---|---|---|---|---|---|---|---|---|
| 01 | Planes: asignar / vigente / capacidades | Un plan `borrador` se podía asignar y luego `vigente` lo ignoraba: el panel mostraba un plan que no daba beneficios | Reproducido en módulo: asignar borrador → `capacidades` = base | Tres funciones con reglas de estado distintas | Una sola regla (`estadosPermitidos`): dueño → activo/retirado; Lurveta → activo/retirado y borrador solo con `prueba: true` explícita (409 `BORRADOR` si no). El panel lee `registro()` = lo que aplica el backend | `modulos/businessPlanes.js`, `rutas/business.js`, `admin/business-admin.js` | 01 | Corregido y validado | — | — |
| 02 | Historial de facturación | El movimiento se escribía después del cambio: un corte dejaba el cambio sin registro o duplicaba al reintentar | Corte inyectado entre ambas escrituras | Dos escrituras sin transacción | Bandeja de salida: el movimiento viaja en `pendientes` dentro de la misma actualización atómica; `volcar` lo inserta con clave única `evento` (idempotente) y lo retira; `volcarPendientes` en la reconciliación y antes de leer el historial | `modulos/businessPlanes.js`, `rutas/business.js` | 02 | Corregido y validado | Un movimiento puede tardar hasta la siguiente lectura o reconciliación (6 h) en aparecer en la colección; nunca se pierde | — |
| 03 | Admin: asignar / revocar | Dos admins simultáneos: el último pisaba al primero y ambos quedaban registrados | Dos peticiones en paralelo | Escritura sin control de versión | `rev` obligatorio (entero, o `null` = «espero que no haya suscripción»); cambio condicional; 409 `CONFLICTO` con el estado vigente; el panel recarga y avisa. Solo se registra lo que se aplicó | `modulos/businessPlanes.js`, `rutas/business.js`, `admin/business-admin.js` | 03 y HTTP 08/03/09 | Corregido y validado | Clientes admin antiguos sin `rev` reciben 400 `REV` (el panel se actualiza en el mismo despliegue) | — |
| 04 | Vigencia y renovación | Entre `fin` y el paso de la tarea de vencimientos (hasta 6 h) un plan gratuito con renovación perdía beneficios | `vigente` con `fin` pasado y renovación pendiente | `vigente` miraba solo `fin`; la renovación dependía de la tarea | `finEfectivo` avanza por periodos si renueva sola (activa, renovación automática, del dueño, plan activo y sin precio); el resto vence exactamente en `fin` | `modulos/businessPlanes.js` | 04 | Corregido y validado | — | Planes de pago: dependen del proveedor (bloqueado) |
| 05 | Contador de miembros al transferir | El antiguo dueño pasaba a administrador sin sumar plaza; el nuevo dueño dejaba de ocupar plaza sin restarla | Conteo real ≠ `uso.miembros` tras transferir | La transferencia no usaba la reserva atómica | Paso 1 suma con `P.sumar` (sin tope: no se puede negar la plaza al antiguo dueño); paso 3 libera con `liberar` | `modulos/businessEquipos.js`, `modulos/businessPlanes.js` | 05 | Corregido y validado | Tras transferir se puede superar el tope en 1 hasta que alguien salga (decisión: no bloquear la transferencia) | — |
| 06 | Reconciliación de contadores | `recalcularUso` solo corregía a la baja | Contador inferior al real no se corregía | Regla unidireccional | Bidireccional: lee contador, cuenta y compara exacto (CAS). Sube siempre; baja solo si `usoAt` tiene más de 5 min (no pisa reservas en curso) | `modulos/businessPlanes.js` | 06 | Corregido y validado | — | — |
| 07 | Transferencia de propiedad | Cortes o carreras (quitar, suspender, vencer, eliminar) podían dejar dos dueños efectivos o privilegios del destinatario. **PR #71**: dos aceptaciones simultáneas borraban la membresía de admin del anterior dueño | Cortes inyectados en cada paso; doble aceptación, reconciliación con datos viejos, BD caída, respuesta perdida, rechazo antiguo y dos reconciliadores (escenarios a–i) | Pasos no recuperables ni condicionados; el perdedor de la carrera borraba una membresía que el ganador necesitaba | (1) antiguo dueño como admin (sube su `rev`; nunca se borra al perder), (2) cambio condicional de `duenoId` (vigente en ese instante, mismo `rev`, sin otra limpieza) con la marca `transferenciaLimpieza {a, de, fecha}` **en el mismo update**, (3) `finalizarLimpiezaTransferencia`: asegura la membresía del anterior, borra la del nuevo, desvincula sus publicaciones y retira la marca (idempotente). La recupera la siguiente consulta del espacio (máx. 1 intento cada 15 s por espacio y proceso) o `reconciliar()`; mientras tanto se puede consultar y las escrituras, salir, quitar y otra transferencia dan 409 `TRANSFERENCIA_EN_CURSO`. `reconciliar()` borra con `rev` (no pisa una aceptación posterior a su lectura) y un espacio que falla no detiene a los demás. Rechazo ligado a la fecha de la propuesta. El dueño aparece una vez en miembros y en el selector. No se transfieren publicaciones | `modulos/businessEquipos.js`, `modulos/business.js`, `rutas/business.js`, `public/lurveta-business-panel.js` | 05/07 y «07 (rev. PR #71)»; `test/real/business.js` (aviso de recuperación) | Corregido y validado | Sin transacciones: entre pasos el contador puede diferir en 1 hasta la reconciliación bidireccional (06). Producción sin réplica verificada | — |
| 08 | Paginación de proyectos | Se devolvían todos los proyectos del espacio | Respuesta sin límite | Sin paginación | Servidor: `estado`, `q` (texto literal), `orden` (reciente/creado/nombre, estable con `_id`), `pagina`, `limite` ≤ 100, `total`, `paginas`. Sin parámetros: primera página de 100 (compatible). **Banco (hallazgo 12) detectó COLLSCAN**: la consulta usa intercalación `es` y los índices la simple; ahora los índices llevan la misma intercalación → IXSCAN, 20 documentos leídos por página | `modulos/businessEquipos.js`, `modulos/business.js`, `rutas/business.js`, `public/lurveta-business-panel.{js,css}`, `docs/business/openapi.yaml` | 08 y HTTP 08/03/09; `test/real/business.js` | Corregido y validado | `skip` recorre claves: página 100 de 20 lee 2000 claves (no documentos). Aceptable con el tope de 100 por página | — |
| 09 | Eliminación en cascada | Eliminar el espacio borraba el historial de facturación | Movimientos borrados | Cascada sin política de retención | Se conservan los movimientos con importe, **seudonimizados** (`por` y `detalle` vacíos; conservan `workspaceId`, plan, importe y fecha, que pueden enlazarse con otros registros: no es anonimización), con `purgarEn` = `BUSINESS_RETENCION_FACTURACION_DIAS` (índice TTL) o sin fecha si no está definida. Los cobros exigen ese plazo (`cobrosHabilitados`). Solo el admin con permiso `finanzas` los consulta, por POST auditado | `modulos/businessPlanes.js`, `modulos/business.js`, `rutas/business.js`, `rutas/adminPanel.js` | 09 y HTTP | Corregido y validado | **Plazo legal no definido**: no se inventa; revisión legal obligatoria antes de encender cobros | Propietario + asesoría legal |
| 10 | Límite diario de invitaciones | Contar y luego insertar: 45 invitaciones simultáneas superaban el tope de 30 | Carrera reproducida | Comprobación no atómica | Cupo en el espacio (`invitacionesDia {dia, n}`) con actualización condicional en tubería (`n < 30`, cambio de día UTC); se devuelve si la invitación falla | `modulos/businessEquipos.js`, `modulos/business.js` | 10 | Corregido y validado | Día en UTC, no en la zona del usuario | — |
| 11 | Versión Personal/Business | La versión podía bajar; una petición rechazada dejaba el espacio creado o reactivado | Peticiones con `rev` viejo | Escritura no atómica y efectos antes de validar | Versión con `$add` atómico (nunca baja); 409 temprano si `rev` viejo; `deshacerAsegurar` revierte lo creado/reactivado si nadie lo tocó después. Clientes sin `rev` siguen funcionando y se cuentan (`experienciaSinRev`); `BUSINESS_EXPERIENCIA_REV_OBLIGATORIA=1` → 428 `REV_REQUERIDA` | `rutas/business.js`, `modulos/business.js` | 11 (módulo, HTTP, bandera) | Corregido y validado | Clientes sin `rev` aún aceptados (por compatibilidad), ver retirada abajo | — |
| 12 | Rendimiento | Sin medición | — | — | Banco reproducible `scripts/bench-business.js` (ver abajo). Encontró y se corrigió el COLLSCAN del 08 | `scripts/bench-business.js` | 08 (plan de consulta) | Mitigado | Sin medición en infraestructura representativa (Atlas, Railway, red real, volumen real) | Entorno de staging |

## Hallazgo 12 — banco de rendimiento

**Repetición sobre el HEAD combinado** (`218275b` frente a `main` `07b44b1`, mismo entorno: 4 núcleos Xeon 2.3 GHz,
MongoDB 7.0.24 en memoria, n=400, concurrencia 16, 3 repeticiones):

| Ruta | main p50 ms (3 rep.) | rama p50 ms (3 rep.) | ops Mongo/pet main → rama |
|---|---|---|---|
| GET /items | 33.9 · 40.3 · 38.7 | 37.6 · 34.1 · 46.0 | 1 → 1 |
| GET /items/:id | 22.2 · 29.1 · 27.2 | 27.6 · 28.9 · 27.4 | 1.95 → 1.95 |
| GET /usuarios/perfil-publico/:u | 26.2 · 30.4 · 21.0 | 22.8 · 31.0 · 30.0 | 2.4 → 2.4 |
| GET /notificaciones/count/:u | 30.8 · 29.8 · 23.0 | 34.0 · 30.6 · 31.8 | 2.71 → 2.71 |
| GET /business/me | 36.8 · 30.9 · 33.4 | 40.0 · 38.8 · 28.7 | 4 → 6 |
| PATCH /business/me/experience | 36.8 · 44.7 · 53.9 | 64.8 · 63.3 · 50.0 | 6 → 9.07 |

Lectura: en las rutas Personal las consultas por petición no cambian y las latencias se cruzan entre repeticiones
(ruido de ±30 % en este entorno compartido): **sin regresión demostrable**, tampoco demostrada su ausencia en producción.
Business cuesta más operaciones por diseño (versión atómica del 11 y membresías): +2 y +3 operaciones. Paginación
con IXSCAN y 20 documentos leídos; reconciliación 0.57–0.73 s para 300 espacios y 2000 proyectos (≈ 1246 operaciones).
RSS final 236–239 MB (main) y 283–307 MB (rama), no comparable 1:1 (la rama ejecuta 8 rutas que en main dan 404).
En las repeticiones 2 y 3 el árbol de trabajo ya tenía cambios de H23 en rutas de economía que el banco no mide.

Reproducir:

```bash
git worktree add --detach ../main-wt origin/main && ln -s "$PWD/node_modules" ../main-wt/node_modules
node scripts/bench-business.js --repo ../main-wt --repo . --n 400 --c 16 --json bench.json
```

Condiciones (2026-12-05): Intel Xeon 2.30 GHz, 4 núcleos, 15.7 GB, Linux 6.18, Node 22.23.5, MongoDB 7.0.24 en
memoria (réplica de un nodo) en la misma máquina; servidor real `node index.js` con `NODE_ENV=development`
(sin límites de peticiones), servicios externos desactivados. Datos sintéticos deterministas: 300 usuarios,
3000 publicaciones, 2000 proyectos en un espacio. 400 peticiones por ruta, 16 concurrentes, 20 de
calentamiento. Una sola ejecución en una máquina virtual compartida: diferencias de ±20 % son ruido.

| Ruta | main `1180e47` p50 / p95 / p99 ms · CPU ms/pet · ops Mongo/pet | rama p50 / p95 / p99 ms · CPU ms/pet · ops Mongo/pet |
|---|---|---|
| GET /items | 52.1 / 93.6 / 139.0 · 3.85 · 1 | 40.8 / 62.7 / 166.1 · 3.00 · 1 |
| GET /items/:id | 29.4 / 39.4 / 42.7 · 2.25 · 1.95 | 25.5 / 31.8 / 34.6 · 1.98 · 1.95 |
| GET /usuarios/perfil-publico/:u | 31.6 / 41.0 / 44.1 · 2.17 · 2.4 | 28.3 / 35.4 / 37.7 · 1.95 · 2.4 |
| GET /notificaciones/count/:u | 27.7 / 39.7 / 43.2 · 2.50 · 2.71 | 29.8 / 41.1 / 46.4 · 2.52 · 2.71 |
| GET /business/me | 32.0 / 41.6 / 44.6 · 2.45 · 4 | 35.9 / 42.0 / 45.0 · 2.73 · 6 |
| PATCH /business/me/experience (300 altas) | 55.7 / 67.4 / 73.4 · 4.10 · 6 | 59.6 / 80.2 / 94.5 · 4.87 · 9.07 |
| GET ws/proyectos (páginas 1..80 de 20) | no existe | 51.5 / 68.1 / 77.0 · 2.92 · 5 |
| GET ws/proyectos orden=nombre | no existe | 57.8 / 77.2 / 84.0 · 3.05 · 5 |
| GET ws/proyectos q=texto | no existe | 53.3 / 69.9 / 77.6 · 2.83 · 5 |
| GET /business/me/proyectos (atajo, 100) | no existe | 58.7 / 76.7 / 83.2 · 3.83 · 6 |
| GET ws (detalle) | no existe | 31.8 / 43.7 / 45.8 · 2.23 · 5 |
| GET ws/plan | no existe | 53.0 / 63.2 / 71.9 · 3.77 · 7 |
| GET ws/miembros | no existe | 40.9 / 48.3 / 51.5 · 2.75 · 5 |
| GET ws/resumen | no existe | 47.5 / 64.9 / 77.2 · 3.17 · 7 |

- **Personal**: sin regresión medible (mismas operaciones de Mongo por petición; latencias dentro del ruido).
- **`/business/me`**: +2 operaciones de Mongo (espacio y membresías) y ≈ +4 ms p50. **Activar Business**: +3
  operaciones (crea el espacio), p95 +13 ms.
- **Paginación**: antes de la corrección `SKIP ← SORT ← COLLSCAN` sobre los 2000 proyectos; ahora
  `LIMIT ← FETCH ← SKIP ← IXSCAN(workspaceId_1_estado_1_updatedAt_-1__id_-1)`, 20 documentos leídos
  (también por nombre con su índice). Comprobado en la prueba 08.
- **Reconciliación periódica** (cada 6 h, mismo código del temporizador): 300 espacios y 2000 proyectos en
  ≈ 0.6–0.7 s, ≈ 0.7 s de CPU y ≈ 1245 operaciones de Mongo (≈ 4 por espacio), 0 cambios.
- **Memoria RSS**: arranque 129 MB en ambas; al final 235 MB (main) y 288 MB (rama). La rama ejecutó 8 rutas
  más y la reconciliación, así que no es una comparación de igual a igual.
- **Recursos**: `script.js` (Personal) +315 B (+88 B gzip); `lurveta-business.js` +4.7 KB (+1.6 KB gzip); el
  panel Business (50 KB, 13.8 KB gzip) y su CSS (11.8 KB, 2.8 KB gzip) solo se cargan en `business.html`.

**No verificado** (falta infraestructura representativa): latencia con Atlas y red real, Railway con varias
instancias, volúmenes reales, límites de peticiones de producción, coste de la reconciliación con decenas de miles
de espacios (lineal según lo medido: unas 4 operaciones por espacio; es una estimación, no una medición),
rendimiento en el navegador (LCP/INP) y uso de CPU de MongoDB.

## Retirada de la compatibilidad sin `rev` (hallazgo 11)
1. Desplegar esta versión: los clientes actuales envían `rev`; los antiguos en caché siguen funcionando.
2. Vigilar `experienciaSinRev` en `GET /admin/business/estado` (cuenta peticiones sin `rev` desde el arranque, por instancia y en memoria: revisarlo en cada instancia y
   tras un periodo sin reinicios).
3. Cuando quede en 0 durante al menos un ciclo completo de caché del cliente, encender
   `BUSINESS_EXPERIENCIA_REV_OBLIGATORIA=1` (428 `REV_REQUERIDA` con el estado vigente; el cliente reintenta).
4. Reversión: quitar la bandera. No se borra ni migra nada.

## Retención de facturación (hallazgo 09) — decisiones pendientes
- `BUSINESS_RETENCION_FACTURACION_DIAS` (1–3650) fija cuánto se conservan los movimientos con importe de espacios
  eliminados. No hay valor por defecto: el plazo legal depende del país y de la forma de cobro, y no se inventa.
- Sin ese valor, `BUSINESS_BILLING_ENABLED` no tiene efecto (los cobros siguen cerrados) y lo conservado no caduca.
- Antes de encender cobros: revisión legal del plazo, de la seudonimización (`por` y `detalle` vacíos; se conservan
  importe, moneda, plan, fecha y espacio) y de la base legal para conservar.

## Revisión del PR #71 (revisión independiente de la Fase C)

| Punto | Estado del PR #71 | Evidencia | Resultado tras `218275b` |
|---|---|---|---|
| Doble aceptación: el perdedor borraba la membresía del anterior dueño | Corregido por el PR #71 | Su prueba falla sobre `a3196ed` (`TypeError … 'rol'`) y pasa con el parche | Conservado |
| Marca `transferenciaLimpieza` en el mismo update que el cambio de dueño | Corregido por el PR #71 | — | Conservado; ahora guarda también `de` (anterior) |
| Reconciliación con datos viejos borra la membresía provisional entre el paso 1 y el cambio de dueño | **Defecto pendiente** | Escenario (a): el anterior dueño quedaba sin acceso | Corregido: la finalización asegura su membresía; `reconciliar()` borra condicionado a `rev` (escenario b, mutación) |
| La marca bloqueaba también las lecturas hasta la reconciliación (cada 6 h) | **Defecto pendiente** | `rutas/business.js` (temporizador de 6 h) y `contexto()` con 409 | Corregido: lecturas permitidas, escrituras 409, reintento en la siguiente consulta (escenario c, mutación) |
| Un fallo de la limpieza se devolvía como error aunque la propiedad ya había cambiado | Pendiente | Reintentar daba 404 | Corregido: 200 y recuperación posterior (escenarios c, d) |
| Un rechazo antiguo podía anular una propuesta posterior | Pendiente | Escenario (g) | Corregido: ligado a `transferencia.fecha` (mutación) |
| Un espacio con fallo detenía la reconciliación del resto | Pendiente | — | Corregido: `try/catch` por espacio (escenario c) |
| Miembros: el dueño podía aparecer dos veces | Pendiente (el PR #71 solo corrigió el selector) | Escenario (i) | Corregido en el servidor (`listarMiembros`) |
| CI del PR #71 | **No se ejecutó**: los workflows filtran `branches: [main]` y el PR apunta a la rama de desarrollo (0 comprobaciones en `020553e`) | `gh api …/commits/020553e…/check-runs` → 0 | Integrado por *merge* normal en el PR #70 (conserva sus commits), donde corre todo el CI sin cambiar workflows |
