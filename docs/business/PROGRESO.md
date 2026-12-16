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
  así que la activación de las operaciones sensibles queda condicionada a verificar soporte de transacciones.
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
### Panel admin
- API: `GET /admin/business/estado`, `GET /admin/business/espacios`, `GET …/espacios/:ws`, `POST …/:ws/suspender|reactivar`,
  `POST|DELETE …/:ws/plan`, `GET|POST /admin/business/planes`, `PATCH …/planes/:plan`.
  Permisos en `permisoRequerido`: ver = usuarios/sanciones/estadísticas/finanzas; suspender = sanciones;
  planes y asignaciones = finanzas. Auditoría automática de `verificarAdmin` y aviso al dueño.
- Interfaz (Fase C): sección «Business» en `admin/index.html` (`admin/business-admin.js`): cifras, búsqueda y filtro de
  espacios, ficha con miembros/uso/plan, suspender/reactivar, asignar/revocar plan, catálogo de planes con `rev`.
  Las herramientas existentes del panel no cambian (solo se añade una entrada al menú y una vista).

### Fase C — Servicios empresariales (rama `claude/new-session-kz37nq`, PR #70)
**Correcciones obligatorias**
- Límite de proyectos atómico: contadores `uso.{proyectos,miembros,equipos}` en el espacio; reserva con `$inc`
  condicional (`uso.x <= límite − 1` y espacio activo) y liberación si falla el alta. `recalcularUso` corrige en
  ambos sentidos: sube siempre y baja solo si el contador lleva 5 min sin cambiar (no pisa altas en curso).
  Espacios antiguos: inicialización perezosa con el conteo real.
- Reconciliación paginada por `_id` (espacios, membresías e invitaciones); proyectos huérfanos por agregación
  (`$lookup` al espacio) en lugar de recorrer todos.
- Espacio pausado = solo lectura para todos (409 `ESPACIO_INACTIVO` al escribir); suspendido = 403 `SUSPENDIDO`.
- Activar, pausar, eliminar y suspender simultáneos: transiciones condicionales (`marcarEliminacion` solo desde
  activo/desactivado); gana una y la otra recibe 409/403/404. Eliminar borra en cascada miembros, equipos,
  suscripción, actividad y proyectos; los movimientos con importe se conservan seudonimizados (hallazgo 09).
- Cambio Personal/Business versionado (`experiencia.rev`, incremento atómico que nunca baja): con `rev` distinto,
  409 `CONFLICTO_MODO` con el estado vigente; sin `rev` (clientes en caché) sigue funcionando y se cuenta;
  `BUSINESS_EXPERIENCIA_REV_OBLIGATORIA=1` lo exige (428). Pedir el modo actual es idempotente.
- Interfaz admin de Business completada (ver arriba).

**Equipos y roles** (`modulos/businessEquipos.js`)
- Una sola identidad: se invita a cuentas existentes de Lurveta por nombre de usuario; respeta los bloqueos del
  invitado; vence en 7 días; máx. 30 invitaciones/día UTC por espacio, cupo atómico (429 `DEMASIADAS`).
- Aceptar, rechazar, cancelar; quitar miembro y salir (efecto en la siguiente petición; sale de sus equipos).
- Roles: Propietario, Administrador, Desarrollador, Colaborador, Analista, Solo lectura. Matriz `PERMISOS` en el
  servidor, separada de los permisos internos del panel admin. Jerarquía: solo se gestiona por debajo del rol
  propio; nadie cambia su propio rol.
- Aislamiento: quien no es miembro recibe 404 en todo el espacio. Desarrollador y colaborador ven los proyectos de
  sus equipos y los que crearon; el resto de roles, todos.
- Equipos: crear, editar (con `rev`), eliminar; miembros (ids `mbr_`) y proyectos del mismo espacio, lo ajeno da 400.
- Transferencia de propiedad en dos pasos (confirmación por nombre → el destinatario acepta en 7 días); el anterior
  propietario queda como administrador; el índice único impide ser dueño de dos espacios.
- Historial de actividad (TTL 365 días) y avisos con el modelo `Notificacion` existente (push categoría «cuenta»).

**Entitlements y planes** (`modulos/businessPlanes.js`)
- `capacidades(w)` es la única fuente de límites y funciones; la experiencia Personal/Business no autoriza nada.
- Catálogo configurable (`business_planes`): plan `base` sembrado sin precio (proyectos 100, miembros 10, equipos 10,
  analítica 90 días; topes técnicos anti-abuso, no comerciales). Funciones: analítica avanzada, herramientas pro,
  Shield Cloud (siempre «no disponible»).
- Suscripción por espacio: suscribir (planes sin precio; los de pago, con Mercado Pago), cancelar renovación, reanudar, vencimientos
  (`procesarVencimientos`), asignación/revocación por Lurveta, historial de movimientos.
- **Cobros con Mercado Pago** (mismo motor que Premium y UpCoins, `rutas/tienda.js`): producto
  `business:<espacio>:<plan>`. Solo el propietario (`plan.gestionar`) paga; el precio sale del plan activo en USD
  configurado en el panel admin (`P.cotizar`, `GET /tienda/cotizar`) y viaja fijado en la referencia del pago. La
  aprobación (respuesta directa o webhook firmado) aplica el pago una sola vez (`LiveTx` tipo `business` + `pagos.ref`
  en la suscripción, en transacción con el cerco): alta, renovación (suma un periodo) o cambio de plan (el tiempo que
  quedaba se convierte según lo pagado). Prepago sin renovación automática: vence en `fin`. Reembolso o contracargo:
  retira el tiempo de ese pago (`P.revertirPago`, movimiento `reembolso` con importe negativo) y, si falla a medias,
  `recuperarPlanes` lo termina. Requiere `BUSINESS_BILLING_ENABLED=1` y `BUSINESS_RETENCION_FACTURACION_DIAS`
  (decisión jurídica, hallazgo 09); sin ellos, 409 `COBROS_DESACTIVADOS`. `plan/suscribir` con un plan de pago da
  402 `PAGO_REQUERIDO` (se activa solo pagando). Pruebas: `test/businessPagos.test.js`.

**Shield Cloud (preparación)**: `autorizarShieldCloud()` resuelve espacio, rol (`shield.gestionar`) y capacidad;
no tiene ruta y devuelve `SERVICIO_NO_DISPONIBLE` mientras `SHIELD_CLOUD_OPERATIVO` sea `false`. No accede a
secretos ni duplica Shield Core.

**Auditoría de la Fase C: 12 hallazgos** — tabla persistente con causa, solución, pruebas, estado y riesgo en
[`hallazgos-fase-c.md`](hallazgos-fase-c.md). 11 corregidos y validados (regresión `test/businessHallazgos.test.js`,
comprobada por mutación); el 12 (rendimiento) mitigado con un banco reproducible (`scripts/bench-business.js`),
que además encontró y permitió corregir un recorrido completo de colección en la paginación de proyectos.

**Revisión independiente (PR #71)** integrada por *merge* y completada (`218275b`): conservaba la membresía del
anterior dueño ante una doble aceptación, pero dejaba tres defectos reproducibles (reconciliación con datos viejos
que dejaba al anterior dueño sin acceso, lecturas bloqueadas hasta 6 h tras un error transitorio, rechazos antiguos
que anulaban propuestas nuevas). Corregidos, con nueve escenarios de intercalación y fallo comprobados por mutación.

**Estado de la Fase C: funcionalmente cerrada en desarrollo.** Los 12 hallazgos tienen evidencia trazable (11
corregidos y validados; el 12 mitigado). Pruebas del HEAD combinado: `npm test` verde, `test/real/business.js` 54/0.
**No** equivale a aprobación comercial ni a despliegue: cobros y lanzamiento siguen bloqueados por las decisiones de
precio, proveedor y plazo legal de retención; el rendimiento real y la topología de MongoDB de producción no están
verificados (no hay staging representativo). Navegadores probados: Chromium (móvil y escritorio, claro y oscuro);
Firefox y Safari no probados.

**Interfaz** (`public/business.html`; navegación rediseñada en la Fase D1, abajo): selector de espacio, vistas según permisos, bandeja de invitaciones y transferencias, consumo real, matriz de
roles. Liquid Glass claro/oscuro, móvil y escritorio. Notificaciones Business en la campana de la biblioteca.

## Fase D1 — Rediseño de Business y corrección del login (2026-12-15, rama `claude/busy-cerf-0cpqar`)
Interfaz; en el servidor solo cambian dos respuestas de lectura (ver «Correcciones de auditoría»): ningún modelo, permiso ni ruta nueva. No inicia la Fase E (Shield Cloud sigue sin motor).

**Navegación** (`public/business.html`, `lurveta-business-panel.{js,css}`): cinco destinos a un toque —
Inicio · Servicios · Proyectos · Planes · Ajustes— en un único `<nav id="lvp-tabs">`: barra lateral desde 900 px y barra
inferior fija en móvil (se oculta con el teclado abierto). Antes: una tira de 8 pestañas con desplazamiento horizontal.

| Vista (`#hash`) | Destino | Antes |
|---|---|---|
| `resumen` | Inicio | pestaña Resumen |
| `servicios`, `servicio-<id>`, `seguridad` (Shield Cloud) | Servicios | no existía; «Seguridad» era una pestaña con un párrafo |
| `proyectos`, `equipo`, `analitica` | Proyectos (pestañas de contexto) | tres pestañas sueltas |
| `plan` | Planes | pestaña Plan |
| `espacio`, `actividad` (Historial) | Ajustes (pestañas de contexto) | dos pestañas sueltas |

Los `#hash` anteriores siguen funcionando (notificaciones y enlaces guardados). Cada cambio de vista deja huella en el
historial: Atrás vuelve a la vista anterior. Una vista que tu rol no puede ver vuelve a Inicio.

**Inicio**: acciones pendientes reales (enlaces caídos, reportes, plan por vencer, consumo ≥ 90 %), siguientes pasos para
cuentas nuevas, cuatro cifras con su explicación, accesos rápidos, Shield Cloud destacado, proyectos activos, actividad
reciente, plan con lo que se paga y estado de los servicios. Sale de las rutas existentes (`resumen`, `analitica`, `plan`,
`proyectos?limite=4`, `actividad`), en paralelo.

**Servicios**: catálogo `SERVICIOS` en el panel (Proyectos, Equipo y roles, Analítica, Publicación y ganancias, Academy
para equipos) con ficha por servicio: qué es, problema, para quién, qué incluye, beneficios, planes (límites reales del
plan) y cómo empezar. **Shield Cloud**: página comercial con las nueve funciones previstas marcadas «En desarrollo»,
diferencia Core/Cloud, requisitos de apertura y «aún no hay precios». Nada se presenta como disponible si no lo está.

**Planes**: plan actual con precio y vigencia, consumo, comparación de planes (misma lista en el mismo orden, precios del
catálogo del servidor), checkout existente (Mercado Pago, sin cambios), historial de pagos y forma de pago.

**Entrada**: botón «Panel Business» en el perfil profesional de la biblioteca (un toque; antes Ajustes › Panel profesional,
que se conserva).

**Login** (`public/lurveta-login.css`): el doble borde venía de la regla global de `lurveta-one.css`
(`:is(button,a,input…):focus-visible{outline…!important}`), que anulaba el `outline:0` del campo y pintaba un rectángulo
dentro del contenedor redondeado, que ya muestra su anillo con `:focus-within`. Se anula solo en `.lg-campo input`;
enlaces y botones conservan su contorno. Además: anillo con contraste en tema claro y autocompletado sin fondo rectangular.

**Limpieza**: CSS del panel reescrito (móvil primero, sin el bloque de parches duplicados), `.lvb-perfil` sin uso eliminado,
un solo oyente de navegación (`[data-sec]`), formateadores compartidos entre Inicio, Planes e Historial.

**Pendiente / no verificado**: Safari iOS y Firefox (solo Chromium, también con emulación móvil); teclado virtual real de
Android; las funciones de plan «Analítica avanzada» y «Herramientas profesionales» siguen siendo banderas sin efecto en el
servidor (se muestran con su nombre, sin prometer nada): requieren decisión de producto. Capturas: `docs/business/d1/`.


### Correcciones de auditoría del PR #81 (2026-12-16)
| # | Hallazgo | Causa raíz | Corrección |
|---|---|---|---|
| 1 | Inicio decía «Sin cobros» aunque Planes dejara pagar | `B.resumen()` devolvía un estado fijo | La ruta `/resumen` toma `P.estadoCobros()` (misma `cobrosHabilitados()` que `/plan` y `/facturacion`) |
| 2 | Un fallo de red se pintaba como «no hay» (proyectos, plan, publicaciones, invitaciones, miembros, historial de pagos) | `r.ok ? datos : []` | Cada fuente tiene cuatro estados (cargando · error con «Reintentar» · vacío · datos); un fallo nunca produce ceros, listas vacías ni recomendaciones |
| 3 | «Analítica avanzada» y «Herramientas profesionales» aparecían como incluidas sin hacer nada | Ningún módulo consulta esas banderas | `FUNCIONES_SIN_EFECTO`: fuera del panel admin nunca figuran como incluidas; `/plan` las devuelve en `proximas` y el panel las muestra como «Próximamente». Academy (real) se mantiene |
| 4 | «Saltar al contenido» llevaba a Inicio | `hashchange` trataba `#lvp-main` como vista desconocida | El enlace mueve el foco sin tocar el hash; `hashchange` solo navega a vistas existentes y restaura la URL en otro caso |
| 5 | Inicio esperaba 5 peticiones antes de pintar | `Promise.all` | Carga progresiva por zonas; `/plan` se comparte (caché de 60 s por espacio, descartada con cualquier escritura o cambio de espacio); el historial de pagos carga aparte del plan |
| 6 | El acceso directo al panel se ocultaba bajo 360 px | Parche del desbordamiento | «Publicar» cede ancho (`min-width:0`) y bajo 360 px la fila se compacta (iconos de 44 px); el acceso se conserva en todos los anchos |

Rendimiento del Inicio (Chromium, servidor local, mediana; ms hasta ver cifras reales): normal 89 (main, 2 peticiones) → 146 (D1 inicial, 5) → 135 (ahora, 5; cabecera a los 92).
Con `/actividad` 3 s lenta: 93 → 3112 → 131. Con `/plan` 3 s lento: 96 → 3110 → 132. Con `/actividad` caída: 114 → 2618 → 132.
Capturas: `docs/business/d1/10…14-*.jpg`. Pruebas: `test/real/business.js` (hallazgos 1–6), `test/real/checkout-business.js` (1 y 3 con cobros activos), `test/business.test.js`, `test/businessPagos.test.js`.

## Pruebas (evidencia)
- `test/business.test.js` (servidor real, Mongo réplica en memoria): sesión, validación, concurrencia, economía
  intacta, rename, edición con `rev`, proyectos y aislamiento, resumen, pausar/reactivar, eliminar, admin
  (listado, suspensión con auditoría, borrado de cuenta), reconciliación de huérfanos y cortes a mitad.
- `test/real/business.js` (Chromium): onboarding, Ajustes, panel completo, dos pestañas sincronizadas, conflicto
  entre dispositivos, móvil sin desbordamiento y objetivos de 44 px, bandera apagada; Fase C: equipo, invitación
  aceptada desde móvil oscuro, plan y consumo, actividad, aviso de transferencia en recuperación (54 comprobaciones).
- `test/businessEquipos.test.js` (Fase C, servidor real): roles, invitaciones, jerarquía, aislamiento, alcance por
  equipos, revocación, límites atómicos con altas simultáneas, planes y cobros bloqueados, economía intacta,
  transferencia, actividad, pausa/eliminación/suspensión simultáneas, admin, Shield Cloud cerrado, reconciliación.
- `test/adminPanel.test.js`: permisos de las nuevas rutas admin.
- `test/businessHallazgos.test.js`: los 11 hallazgos de integridad con cortes inyectados, carreras y HTTP real,
  incluido el plan de consulta de la paginación (IXSCAN, 20 documentos por página), y la revisión del PR #71
  (doble aceptación, reconciliación vieja, BD caída, respuesta perdida, rechazo antiguo, dos reconciliadores).

## Pendiente (con el requisito exacto que lo bloquea)
| Tema | Bloqueo |
|---|---|
| Selector en el registro (`login.html`) | Rebase de #51/#59/#60 (los tres tocan el login) |
| Precios y cobro de planes Business | Decisión del propietario: precios, moneda (dinero/UpCoins), por espacio o por persona; después, conectar proveedor y encender `BUSINESS_BILLING_ENABLED` |
| Límites del plan base (10 miembros, 10 equipos, 100 proyectos) | Confirmación del propietario (hoy son topes técnicos; editables desde el panel admin) |
| Invitar por correo a personas sin cuenta | No se hizo a propósito: una sola identidad Lurveta; requiere decisión de producto |
| Shield Core: H01 (sesión web en `localStorage`) | Cookie HttpOnly por defecto (`SHIELD_SESION_WEB=bearer` vuelve atrás). Falta verificarla en producción (`docs/shield/fase-d-ronda2.md`) |
| Shield Core: KMS | Abstracción hecha (ADR-002, con comparación de proveedores y decisiones); falta elegir y contratar proveedor (presupuesto del propietario) |
| Shield Core: H23 (solo lo ganado por publicidad es retirable) | Programado: rige desde 2027-01-15; términos con aviso. Falta aprobar redacción y enviar el aviso (`docs/shield/fase-d-ronda2.md`) |
| Shield Core: H08, H09, H10 | Implementados y probados, sin activar: Shield en producción + migración de cobros; `RESPALDO_SOLO_CIFRADO`; secreto del webhook MP en modo observar (`docs/shield/runbook.md` §7-8, `docs/mercadopago-webhook.md`) |
| Shield Cloud, SDK, Update Center, Intelligence | Puertas de `cloud-amenazas.md` (Core + infraestructura aislada + revisión independiente + legal) |
| Rendimiento en infraestructura real (Atlas, Railway, red, volumen) | Staging representativo. Hoy: banco local reproducible, 3 repeticiones contra `main` en `hallazgos-fase-c.md` |
| Topología de MongoDB de producción (réplica/transacciones) | Verificación en la infraestructura del propietario. Las altas de proyectos/miembros/equipos y la preparación/limpieza de transferencias usan transacciones; si Mongo no las soporta, esas escrituras Business responden 503 |
| Navegadores Firefox y Safari | No disponibles en este entorno; probado solo Chromium |
| Plazo de retención de facturación (`BUSINESS_RETENCION_FACTURACION_DIAS`) | Revisión legal; sin él los cobros no se pueden encender |

## Activación y reversión
- Activar: `BUSINESS_EXPERIENCE_ENABLED=1` (primero staging). Apagar: quitarla; no se borra nada.
- Esquema aditivo: `usuarios.experiencia` (+ `rev`), colecciones `business_workspaces`, `business_proyectos`,
  `business_miembros`, `business_equipos`, `business_actividad`, `business_planes`, `business_suscripciones`,
  `business_facturacion`. Campos nuevos con valores por defecto; sin migraciones destructivas.
- Cobros: `BUSINESS_BILLING_ENABLED` permanece apagada hasta aprobar condiciones comerciales.
  Volver a una versión anterior es seguro; las colecciones quedan sin uso.

## Validación adicional PR #72

Se protegen las transferencias con un cerco de versión y transacciones de MongoDB, y las altas de recursos reservan y consumen cupo en una misma transacción. Las pruebas de navegador Business usan una réplica de MongoDB en memoria. La topología de producción no ha sido verificada; no activar Business hasta verificarla. Pruebas de regresión añadidas; consultar CI del commit integrado antes de aprobar el cierre.
