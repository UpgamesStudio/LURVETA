# Las comprobaciones del tramo 47. Lo carga resumen.sh.
ok "una clave dibujada en una imagen no sale del celular, y Nexa lo dice" "grep -q '^con clave dibujada, imágenes enviadas: 0' '$E' && tramo '=== CUIDADOS' '--- CLAVE DIBUJADA ---' | grep -q 'la imagen trae un código o una clave; no la mando' && tramo '=== CUIDADOS' '--- CLAVE DIBUJADA ---' | grep -q 'panel: dice.*no la mandé'"
ok "una imagen sin claves sí se mira" "grep -qE '^sin clave, imágenes enviadas: [1-9]' '$E'"
ok "el teclado del bloqueo del celular lo reconoce" "grep -qE '^teclado del celular: teclas del bloqueo 10' '$E'"
ok "el teclado de una app encima del bloqueo no cuenta como el del bloqueo" "grep -q '^teclado de una app: teclas del bloqueo 0' '$E' && grep -qE '^sobre el bloqueo: [1-9]' '$E' && ! grep -q 'PINFALSO recibió' '$E'"
ok "ocupada, «nexa, cancela» para lo que hace y no toca la llamada" "grep -q '^llamada andando: mCallState=2' '$E' && grep -q '^ocupada, «nexa, cancela»: mCallState=2' '$E'"
ok "ocupada, «nexa, cuelga» corta lo que hace y cuelga" "grep -q '^ocupada, «nexa, cuelga»: mCallState=0, salió 0' '$E'"
