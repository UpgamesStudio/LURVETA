# Estabilización general: condiciones de integración

- Mantener main y el despliegue existente hasta que pasen las pruebas de la rama candidata. No se modifica Railway ni sus credenciales.
- Cambio de nombre: necesita MongoDB replica set o sharded cluster con soporte de transacciones. En un servidor standalone rechaza la operación sin cobrar; comprobar la topología antes de integrar.
- Academy: las generaciones publicadas se guardan de forma inmutable. Los cursos anteriores conservan lectura de sus campos p mientras no tengan publicacionId. Antes de volver a código antiguo después de publicar una nueva generación, hay que restaurar o materializar los campos p desde la generación activa (no basta con revertir el binario). No borrar las generaciones antiguas durante el despliegue.
- Certificados: las firmas históricas conservan compatibilidad; los campos que no estaban firmados antes no adquieren autenticidad retroactiva.
- Vigencias Premium históricas: se infieren a partir del producto y el importe si falta el metadato; las filas anómalas o sin información suficiente necesitan conciliación manual.
- Analítica Academy: límite explícito de cohortes y movimientos; no se entregan estadísticas parciales como si fueran totales. Para cohortes superiores, implementar agregación paginada.
- Pruebas de recuperación: reembolso Academy interrumpido, vigencias superpuestas, mensajes con fecha idéntica, privacidad del directorio, generaciones publicadas y cambio de nombre con replica set local.
- No se ejecutan compras, reembolsos ni migraciones contra producción durante la auditoría.
