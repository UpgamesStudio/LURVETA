# Lurveta Business + Shield Cloud

Segunda etapa de la iniciativa Shield. **Shield Core** protege la plataforma; **Shield Cloud** será la oferta
comercial para terceros. Personal y Business son dos experiencias de una misma cuenta. Fuera de alcance:
Lurveta Racing / ApexGP (no modificado).

| Documento | Contenido |
|---|---|
| [adr-001-arquitectura.md](adr-001-arquitectura.md) | Modelo de cuenta, planos de control/datos, alternativas, rollback |
| [catalogo-y-costes.md](catalogo-y-costes.md) | Catálogo vigente, propuesta Business (borrador, sin precios aprobados) y modelo de costes |
| [cloud-amenazas.md](cloud-amenazas.md) | Modelo de amenazas de Shield Cloud y requisitos previos a cualquier endpoint externo |
| [openapi-fase1.yaml](openapi-fase1.yaml) | Contrato de los dos endpoints implementados |

## Fase 0 · Estado real (2026-12-05)

**Shield Core** (`docs/shield/`): PR #68 fusionado en `main` (`53324ac`), desplegado y comprobado con
`/salud`. Motor `modulos/shield/cripto.js` estable en su contrato (`encryptField`, `decryptField`,
`lookupIndex`, sobre `sh1`), pero **sin KMS**, cifrado de 2FA **no activado** en producción, cumplimiento
**32 %** y hallazgos altos abiertos (H01 sesión web en `localStorage`, H08, H09). Conclusión: Core **no**
cumple los requisitos para basar en él un servicio externo. Shield Cloud se queda en documentos y contratos.
La Fase 1 de Business no depende del motor criptográfico y sí se implementa.

**Trabajo concurrente que toca las mismas zonas** (abiertos, sin actividad desde el 28–30 nov):
#51 sesiones HttpOnly (`index.js`, `login.html`, `biblioteca.html`, `rutas/auth.js`, `rutas/perfil.js`),
#59 aceptación legal, #60 recuperación de contraseña (choca con el hash de token de reset ya fusionado),
#55 consistencia (`lurveta-nav.js`, `biblioteca.html`). Para no pisarlos, esta rama añade a esos archivos
solo una línea (`biblioteca.html`) y tres (`index.js`) y no toca `login.html`.

**Inventario relevante**
- Identidad: `Usuario` en `index.js` (ID `_id`, `usuario` renombrable con cascada en `rutas/perfil.js`),
  sesión JWT Bearer web 24 h / nativo 30 d, cookies HttpOnly solo opt-in (panel admin).
- Roles: admin por `adminRol`/`adminPermisos` (`rutas/adminPanel.js`), dueño por `OWNER_EMAIL`.
  Verificación (`verificadoNivel`), Premium (`planHasta`, `modulos/vigenciasPremium.js`), UpCoins
  compradas/ganadas (`modulos/upcoins.js`) y retirable por publicidad son ejes **independientes** y así
  siguen: la experiencia no se cruza con ninguno.
- Herramientas de creador hoy, sin restricción por tipo de cuenta: publicar, Live, Blog, estadísticas,
  retiros (menú «+» del perfil en `public/biblioteca.html`). Nadie las pierde.
- API: 474 rutas HTTP en `index.js` y `rutas/`, ~30 eventos Socket.IO (ver `docs/shield/README.md`).
- Planes vigentes: `rutas/tienda.js` (`PLANES`), conmutados por `ACADEMY_PRECIOS` → ver catálogo.

**Baseline**: `npm test` verde en `53324ac` (≈26 s). No medí p50/p95 de login, biblioteca ni perfil:
pendiente de un entorno con carga representativa (no hay staging accesible desde esta sesión).

## Fase 1 · Implementado en esta rama
| Pieza | Dónde |
|---|---|
| Preferencia `experiencia { modo, version, actualizado }` (ausente = Personal) | `index.js` (esquema `Usuario`) |
| `GET /business/me`, `PATCH /business/me/experience` | `rutas/business.js` |
| `BusinessWorkspace` (`business_workspaces`): id opaco `ws_…`, uno por usuario, ligado a `_id`, idempotente con índice único | `rutas/business.js` |
| Selector en Ajustes («Tipo de cuenta») y pregunta única a quien nunca eligió («Ahora no» = Personal) | `public/lurveta-business.js`, `.css`; 1 línea en `public/biblioteca.html` |
| Bandera `BUSINESS_EXPERIENCE_ENABLED` en el servidor: apagada en todos los entornos salvo `1`; apagada → 404 y no se muestra nada | `rutas/business.js` |

Garantías probadas (`test/business.test.js`, `test/real/business.js`): exige sesión; solo `personal|business`;
ignora `planId`, `adminRol`, `saldo`, `duenoId` del cuerpo; no cambia saldo, UpCoins, plan, rol, verificación,
seguidores ni sesión; un solo espacio con 4 peticiones simultáneas; Personal conserva el espacio; cada cuenta
ve solo el suyo; sobrevive al cambio de nombre de usuario; con la bandera apagada no aparece nada.
Navegador: móvil 390 px y escritorio 1280 px, oscuro y claro, foco dentro del diálogo, Escape, centrado.

**No incluido aún** (sin inventar funciones): selector en el formulario de registro (`login.html`, esperando
#51/#59/#60; hoy se pregunta tras el primer acceso), layout Personal/Business y dashboard (Fase 2), catálogo y
entitlements (Fase 3), Shield Cloud (Fases 4–5), borrado del espacio al eliminar la cuenta (pendiente: hoy queda
huérfano, sin datos personales salvo el nombre elegido).

## Activación y rollback
1. Staging: `BUSINESS_EXPERIENCE_ENABLED=1`; probar con cuentas de prueba.
2. Producción solo con aprobación: misma variable. Para apagar: quitarla. No se borra nada: los espacios y
   elecciones quedan guardados y la interfaz vuelve a la actual.
3. El esquema es aditivo (un subdocumento y una colección nueva): volver a una versión anterior es seguro.

## Siguiente: Fase 2 (propuesta)
Layout por experiencia sobre `html[data-experiencia]` ya publicado por el selector: Business con «Mis
creaciones», analítica y monetización reutilizando rutas existentes; Personal con navegación simplificada y
acceso visible a herramientas de creador. Requiere coordinar con #55 (navegación) y medir baseline antes.
