# Servicio «clamav» de Railway: antivirus de los archivos subidos a R2 (modulos/antivirus.js, docs/almacenamiento-r2.md).
# Solo red privada (sin dominio público). El backend le habla por TCP 3310 con CLAMAV_HOST=clamav.railway.internal.
# freshclam (dentro de la imagen) actualiza las firmas solo; montar un volumen en /var/lib/clamav evita bajarlas en cada arranque.
FROM clamav/clamav:1.5

# Límites alineados con STORAGE_MAX_FILE_BYTES (1 GB recomendado). Lo que no se puede analizar entero se marca como
# detección (AlertExceedsMax) o falla con ERROR: en los dos casos el backend lo rechaza, nunca lo publica.
# Tiempo: 5 min por archivo (MaxScanTime); el backend espera hasta CLAMAV_TIMEOUT_MS (6 min por defecto).
# Cifrados: un ZIP/PDF con contraseña no se puede analizar → detección → rechazado.
RUN sed -i -E '/^[[:space:]]*(StreamMaxLength|MaxFileSize|MaxScanTime|MaxScanSize|MaxRecursion|MaxFiles|AlertExceedsMax|AlertEncrypted|AlertEncryptedArchive|AlertEncryptedDoc|ConcurrentDatabaseReload|TCPAddr)[[:space:]]/d' /etc/clamav/clamd.conf \
 && printf '%s\n' \
    'StreamMaxLength 1000M' \
    'MaxFileSize 1000M' \
    'MaxScanSize 4000M' \
    'MaxRecursion 17' \
    'MaxFiles 10000' \
    'AlertExceedsMax yes' \
    'AlertEncrypted yes' \
    'AlertEncryptedArchive yes' \
    'AlertEncryptedDoc yes' \
    'MaxScanTime 300000' \
    'ConcurrentDatabaseReload no' \
    >> /etc/clamav/clamd.conf
