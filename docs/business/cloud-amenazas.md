# Shield Cloud — modelo de amenazas (STRIDE resumido)

Estado: **diseño**. No existe código ni infraestructura de Shield Cloud. Nada aquí protege proyectos reales.

Activos: datos cifrados de clientes, claves de datos por proyecto, credenciales de proyecto, metadatos de
uso/facturación, la plataforma Lurveta (Core) que no debe verse afectada.

| Amenaza | Ejemplo | Control requerido antes de abrir |
|---|---|---|
| Suplantación | Credencial de proyecto robada en un repo público | Credenciales con prefijo detectable, hash en servidor, rotación y revocación inmediata, alcance por proyecto y entorno |
| Manipulación | Cambiar AAD para descifrar datos de otro proyecto | AAD incluye `tenant`, `proyecto`, `entorno`, `proposito`; prueba de cruce entre dos tenants sintéticos |
| Repudio | Cliente niega una rotación o un borrado | Registro de auditoría a prueba de manipulación, sin texto plano ni claves |
| Divulgación | Fuga de claves por logs o volcado de memoria | KMS con claves envolventes; claves de datos nunca en logs; Cloud sin acceso a la BD ni secretos de Core |
| Denegación de servicio | Un cliente satura CPU y frena Lurveta | Proceso y BD separados de Core; cuotas y límites por proyecto; Core sin llamadas síncronas a Cloud |
| Elevación | Cliente gratis usa límites de pago enviando `planId` | Entitlements solo del servidor, firmados o consultados con token de servicio |

## Puertas de salida (todas obligatorias)
1. Core: H01 cerrado, KMS operativo, cifrado de Core activo (ver `docs/shield/`).
2. Pruebas automáticas de aislamiento entre tenants y de abuso de cuotas en staging.
3. Revisión de seguridad independiente.
4. Términos, privacidad, DPA y política de retención aprobados por el propietario y asesoría legal.
5. Plan de incidentes y de pérdida de clave (¿qué pasa con los datos de un cliente si se pierde su clave?).
