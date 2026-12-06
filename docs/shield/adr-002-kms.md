# ADR-002 — Abstracción de KMS y cifrado de sobre

Estado: implementado sin proveedor real (bloqueado por contratación). Fecha: 2026-12-05.

## Contexto
ADR-001 dejó las claves de datos (DEK) de `modulos/shield/cripto.js` en variables de entorno (`SHIELD_KEYS`):
quien lee las variables del servicio puede descifrar. Un KMS custodia una clave maestra (KEK) que nunca sale de
él y solo envuelve/desenvuelve las DEK. No hay KMS contratado ni presupuesto aprobado.

## Decisión
- `modulos/shield/kms.js` define el contrato de proveedor: `{ nombre, soloPruebas, wrapKey(dek, contexto),
  unwrapKey(blob, contexto) }`, con `contexto = { app, kid, entorno }` (contexto de cifrado / AAD del KMS):
  un blob no se abre con otro kid ni en otro entorno.
- Las DEK se guardan envueltas (`SHIELD_KEYS_ENVUELTAS`, `SHIELD_HMAC_KEYS_ENVUELTAS`, formato `kid:blob`) y
  `shield.iniciar()` las desenvuelve **una vez** al arrancar; quedan en memoria. El servidor no escucha hasta
  terminar (`index.js`) y, ante cualquier fallo, no arranca. El contrato `encryptField/decryptField`, el sobre
  `sh1` y el AAD no cambian: el kid pasa a nombrar una DEK envuelta, como anticipaba ADR-001.
- Migración gradual y reversible: claves de entorno y envueltas conviven (se leen ambas, se escribe con
  `SHIELD_KEY_ACTIVA`); `necesitaRotar()` guía el recifrado por lotes; un kid repetido entre ambas fuentes
  impide arrancar. Volver atrás = quitar las variables envueltas mientras queden datos con claves de entorno.
- En producción, claves en claro siguen exigiendo `SHIELD_ENV_EN_PRODUCCION=1`; con todas las claves
  envueltas no hace falta (la custodia ya no está en las variables).
- **Proveedor de pruebas imposible en producción por diseño**: vive en `test/soporte/kmsPrueba.js` (fuera de
  `modulos/`, nada del servidor lo carga), ninguna variable lo selecciona (`SHIELD_KMS` solo acepta `ninguno`
  hoy; cualquier otro valor falla), `kms.js` rechaza en producción todo proveedor que no declare
  `soloPruebas: false` explícitamente y el propio fichero se niega a cargarse con `NODE_ENV=production`.
  `test/shieldKms.test.js` comprueba las tres barreras (y por mutación: sin la comprobación, la prueba falla).

## Bloqueo explícito
No hay proveedor real. `SHIELD_KMS=<cualquier valor>` hace fallar el arranque con «no está implementado». No se
simula un KMS ni se activa cifrado en producción.

## Requisitos para conectar un KMS real (decisión del propietario)
1. Elegir proveedor (AWS KMS, Google Cloud KMS, Azure Key Vault o HashiCorp Vault Transit) y región; coste.
2. Una KEK por entorno (staging ≠ producción); rotación automática de la KEK activada en el KMS.
3. Identidad del servicio con permiso **solo** `Encrypt`/`Decrypt` (o `wrap/unwrap`) sobre esa KEK; sin
   permisos de administración; credenciales fuera del repositorio.
4. Registro de auditoría del KMS activo (quién desenvolvió y cuándo) y alertas por uso anómalo.
5. Implementar el proveedor en `modulos/shield/kms.js` con el SDK oficial (dependencia nueva, revisada), con
   `soloPruebas: false`, contexto de cifrado = `contexto`, tiempo de espera y reintentos acotados.
6. Probarlo en staging: generar DEK con `nuevaDek`, recifrar por lotes, simular pérdida de acceso al KMS
   (el servidor no debe arrancar) y documentar la recuperación (copia de las DEK envueltas + acceso de
   emergencia a la KEK).
7. Solo entonces, plan de activación en producción con respaldo y procedimiento de reversión aprobados.

## Comparación de proveedores (Fase D, sin contratar)
Criterio: encaje con el contrato `wrapKey/unwrapKey(dek, {app, kid, entorno})`. Los precios no se copian aquí:
cambian y dependen de región y volumen; el propietario debe consultarlos vigentes. Nada se contrató ni se probó
contra un servicio real.

| Proveedor | Contexto ligado (AAD) | Auditoría | Rotación de la KEK | Credencial del servicio en Railway | Operación |
|---|---|---|---|---|---|
| AWS KMS | `EncryptionContext` en Encrypt/Decrypt | CloudTrail | Automática (anual) o manual | Clave de acceso IAM limitada a la KEK, salvo identidad federada | Gestionado |
| Google Cloud KMS | `additionalAuthenticatedData` | Cloud Audit Logs | Programable | Cuenta de servicio (clave JSON) limitada a la KEK | Gestionado |
| Azure Key Vault | `wrapKey` sin AAD: el contexto habría que ligarlo en el sobre propio | Registros de diagnóstico | Política de rotación | Entidad de servicio | Gestionado |
| HashiCorp Vault Transit | Contexto / datos asociados (verificar en la versión elegida) | Registro de auditoría de Vault | `rotate` de la clave | Token o AppRole | Autogestionado o HCP (coste y operación propios) |

Lectura: AWS KMS y Google Cloud KMS encajan sin adaptar el contrato (AAD nativo). Si el hosting no ofrece identidad
federada, la credencial del KMS queda en una variable de entorno: la custodia mejora (la KEK nunca sale del KMS,
cada uso se audita y el acceso se revoca sin recifrar), pero no desaparece; por eso los permisos deben limitarse a
Encrypt/Decrypt sobre una sola KEK por entorno.

## Decisiones del propietario (sin secretos)
1. Proveedor y región (preferencia técnica: AWS KMS o Google Cloud KMS) y presupuesto mensual.
2. Quién administra la KEK (cuenta del propietario, no la de la aplicación) y acceso de emergencia documentado.
3. Una KEK por entorno (staging y producción) y si se activa la rotación automática.
4. Aceptar que la credencial del servicio viva en Railway con permisos mínimos, o pedir identidad federada.
5. Ventana para implementar el proveedor (dependencia nueva revisada), probar en staging y migrar las DEK.
