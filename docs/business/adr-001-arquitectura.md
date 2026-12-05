# ADR-001 — Experiencias Personal/Business y separación de Shield Cloud

Estado: aceptado para la Fase 1; el plano de datos de Shield Cloud queda **bloqueado** hasta cumplir las
condiciones del final. Fecha: 2026-12-05.

## Decisión
1. **Una identidad.** Personal/Business es una preferencia de interfaz en `Usuario.experiencia`. Cinco ejes
   independientes: identidad (`_id`), experiencia (`experiencia.modo`), capacidades (futuro `Entitlement`),
   suscripción (Premium actual / futuro plan de workspace) y rol admin (`adminRol`). Ninguno implica otro.
2. **Espacio Business** en colección propia `business_workspaces`, ligado a `duenoId` (ObjectId estable; el
   nombre de usuario cambia). MVP: un espacio por usuario con índice único (idempotencia). Equipos
   (`WorkspaceMembership`) no se crean hasta implementarlos: no se anuncian.
3. **El backend decide.** La bandera y la elección viven en el servidor; `html[data-experiencia]` es solo un
   gancho de estilo. Nunca se acepta `planId`/`accountType` del navegador como autorización.
4. **Shield Cloud separado de Core**: servicio/proceso propio, base o clúster propio, claves y KMS propios,
   credenciales de proyecto propias. Sin acceso a la MongoDB principal ni a `JWT_SECRET`/claves Shield Core.
   El backend principal expone a Cloud solo un contrato mínimo de entitlements con token de servicio.
5. **Sin dependencia síncrona** de Cloud en login, biblioteca, pagos ni Academy.

## Alternativas consideradas
| Alternativa | Por qué no |
|---|---|
| Dos tipos de cuenta (registro separado) | Duplica identidad, contraseñas y balances; el mandato lo prohíbe |
| `accountType` en el JWT | El token viviría 24 h–30 d con un valor viejo; la preferencia no es autorización |
| Workspace como campos dentro de `Usuario` | Bloquea equipos y facturación B2B; mezcla datos de perfil con datos de empresa |
| Cloud como rutas dentro de `index.js` | Comparte proceso, secretos y BD con Core: un fallo o abuso externo afecta a Lurveta |
| SPA nueva para Business | El mandato prohíbe un framework por capricho; se reutilizan HTML/JS y Liquid Glass existentes |

## Condiciones para exponer cualquier endpoint de Shield Cloud
- Core: H01 cerrado, KMS real elegido y contratado por el propietario, cifrado de Core activado y probado.
- Infraestructura aislada aprobada (servicio, BD, red, presupuesto) y modelo de amenazas `cloud-amenazas.md`
  convertido en pruebas de aislamiento entre dos tenants sintéticos.
- Auditoría independiente de código y configuración; términos, privacidad y DPA revisados legalmente.

## Rollback
Esquema aditivo; bandera `BUSINESS_EXPERIENCE_ENABLED`; apagar no borra ni detiene nada. Ningún servicio
externo depende aún de Business.
