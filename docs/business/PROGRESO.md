# Progreso — Lurveta Business + Shield (documento vivo)

Para retomar en otra sesión: leer este archivo, luego `README.md`, `adr-001-arquitectura.md` y `openapi.yaml`.
Fuera de alcance siempre: Lurveta Racing/ApexGP, Studio 3D, UpStar.

## Línea base (2026-12-05)
- `main` = `1180e47` (PR #69 + corrección de puerto). CI verde en ese commit.
- **Producción API sigue en `53324ac`**: el despliegue de `e992bea` se saltó porque falló la CI, y `1180e47` solo
  tocó pruebas (el workflow `deploy-railway.yml` filtra por rutas). Desplegar requiere `workflow_dispatch` o el
  próximo push con código de servidor; el frontend (GitHub Pages) ya publicó el selector, que sin API responde
  404 y no muestra nada.
- `npm test` y todas las pruebas reales de la CI en verde antes de esta rama.
- `npm audit --omit=dev`: 0 vulnerabilidades conocidas (2026-12-05).
- «Shared Float»: no existe en el repositorio (código, docs ni HTML). No se implementó nada con ese nombre.

## PR concurrentes (sin actividad desde el 28–30 nov)
| PR | Conflicto con `main` | Relación con Business |
|---|---|---|
| #51 sesiones HttpOnly | historias no relacionadas (709 commits propios, 135 de main que le faltan) | El cliente Business ya admite la cookie (`x-lurveta-session: cookie` + `credentials: include`) cuando no hay Bearer |
| #55 consistencia | 10 archivos (`biblioteca.html`, `login.html`, `service-worker.js`…) | Navegación; no tocamos su barra inferior |
| #59 aceptación legal | `biblioteca.html`, `service-worker.js` | Ninguna directa |
| #60 recuperación de contraseña | `index.js`, `modulos/correo.js`, `service-worker.js` | Ninguna directa |
Necesitan rebase por parte de su autor; esta rama no los modifica.

## Hecho
### Fase A — Estabilización
- Ciclo de vida de cuentas (`modulos/business.js`): el borrado desde el panel admin y la purga de inactivos (JOB 8)
  borran espacio y proyectos; `reconciliar()` (al arrancar +90 s y cada 6 h) termina borrados interrumpidos
  (`estado: eliminando`) y elimina espacios cuyo dueño ya no existe. Idempotente. No hay borrado de cuenta por el
  propio usuario en la plataforma; cuando exista, debe llamar a `alEliminarCuentas`.
- Sesiones: Business usa `verificarToken` (Bearer o cookie HttpOnly opt-in); no tiene autenticación propia.
  Cerrar sesión en otra pestaña borra el estado Business de esta; entrar lo relee.
- Sincronización: el servidor es la fuente de verdad; `BroadcastChannel` reparte la respuesta a las demás
  pestañas; al volver a una pestaña tras 30 s se relee. Ediciones con `rev`: 409 con el estado vigente.
- Recuperación: GET con 3 intentos y 12 s de límite; escrituras con un solo intento y, si se pierde la respuesta,
  se relee del servidor antes de dar error. Si Business no responde, la biblioteca sigue igual.
- Consistencia: orden recuperable (espacio → modo al activar; modo → estado al pausar/eliminar); índice único
  por dueño; actualizaciones condicionales atómicas. MongoDB de producción: topología no verificada desde aquí,
  así que no se depende de transacciones.
- Pruebas estables: `test/puerto.js` pide un puerto libre al sistema y descarta los que `fetch` bloquea (sustituye
  a los rangos aleatorios en 5 pruebas). Fallo intermitente de la página puente: ionicons 7.1 pide cada SVG a
  unpkg con `fetch` sin `.catch`; `test/real/navegacion.js` ahora sirve esos SVG en local.
### Fase B — Experiencia Business (detrás de la bandera)
- Panel `public/business.html` (+ `lurveta-business-panel.{js,css}`), Liquid Glass claro/oscuro, móvil y escritorio,
  cargado solo al abrirlo (cero coste para Personal). Entrada: Ajustes → «Panel Business» (solo en Business).
- Resumen con datos reales: proyectos, publicaciones por estado, descargas verificadas, me gusta, vistas e
  ingresos de 30 días (`/economia/mis-estadisticas`, reutilizado), alertas de enlaces caídos/en revisión y
  reportes. Equipos, facturación y Shield Cloud se muestran «No disponible».
- Proyectos: crear, editar, archivar/restaurar, agrupar publicaciones propias, cifras del periodo por proyecto.
- Analítica: 7/30/90 días, descargas por día y tabla por publicación (datos reales).
- Espacio: nombre, actividad, descripción, sitio web (solo https), pausar, eliminar con confirmación por nombre.
- Seguridad: estado real de Shield Cloud (no disponible) y sus requisitos; sin puntuaciones.
### Panel admin (API)
- `GET /admin/business/estado`, `GET /admin/business/espacios`, `POST …/:ws/suspender|reactivar`.
  Permisos en `permisoRequerido` (ver: usuarios/sanciones/estadísticas; cambiar: sanciones), auditoría automática
  de `verificarAdmin` y aviso al dueño. Interfaz del panel admin: **pendiente** (choca con #48/#55 en `admin/index.html`).

## Pruebas (evidencia)
- `test/business.test.js` (servidor real, Mongo réplica en memoria): sesión, validación, concurrencia, economía
  intacta, rename, edición con `rev`, proyectos y aislamiento, resumen, pausar/reactivar, eliminar, admin
  (listado, suspensión con auditoría, borrado de cuenta), reconciliación de huérfanos y cortes a mitad.
- `test/real/business.js` (Chromium): onboarding, Ajustes, panel completo, dos pestañas sincronizadas, conflicto
  entre dispositivos, móvil sin desbordamiento y objetivos de 44 px, bandera apagada.

## Pendiente (con el requisito exacto que lo bloquea)
| Tema | Bloqueo |
|---|---|
| Selector en el registro (`login.html`) | Rebase de #51/#59/#60 (los tres tocan el login) |
| Equipos y permisos de espacio (Fase C) | Ninguno técnico; siguiente incremento. Modelo `WorkspaceMembership` con roles dueño/admin/colaborador |
| Planes, límites y facturación Business | Decisión del propietario: precios, moneda (dinero/UpCoins), por espacio o por persona |
| Shield Core: H01 (sesión web en `localStorage`) | Fusionar/rehacer #51 |
| Shield Core: KMS | Elegir y contratar proveedor (presupuesto del propietario) |
| Shield Cloud, SDK, Update Center, Intelligence | Puertas de `cloud-amenazas.md` (Core + infraestructura aislada + revisión independiente + legal) |
| Interfaz admin de Business | Coordinar con #48/#55 |
| Medición de rendimiento p50/p95 | Entorno con carga representativa (no hay staging accesible) |

## Activación y reversión
- Activar: `BUSINESS_EXPERIENCE_ENABLED=1` (primero staging). Apagar: quitarla; no se borra nada.
- Esquema aditivo: `usuarios.experiencia`, colecciones `business_workspaces` y `business_proyectos`.
  Volver a una versión anterior es seguro; las colecciones quedan sin uso.
