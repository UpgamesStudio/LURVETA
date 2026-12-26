# Las comprobaciones del tramo 72 (fila 26, con el día aceptado: pendientes, reinicio y hora real)
ok "con el día aceptado, «mis pendientes» nombra el carro y la portada" "tramo '--- ACEPTA 72 ---' '--- MIS PENDIENTES ---' | grep 'panel: dice' | grep 'lavar el carro' | grep -q 'entregar la portada'"
ok "«borra el recordatorio de lavar el carro» quita solo ese" "tramo '--- MIS PENDIENTES ---' '--- BORRA SOLO EL CARRO ---' | grep 'panel: dice «Hoy tienes' | tail -1 | grep 'entregar la portada' | grep -vq 'lavar el carro'"
ok "tras reiniciar el celular, el día armado sigue" "tramo '--- BORRA SOLO EL CARRO ---' '--- TRAS REINICIAR 72 ---' | grep 'panel: dice «Hoy tienes' | grep -q 'A las 2 y media de la tarde, entregar la portada'"
ok "a su hora de verdad suena el recordatorio que ya era suyo" "tramo '--- TRAS REINICIAR 72 ---' '--- SUENA luz ---' | grep -q 'panel: dice «Recordatorio.*luz'"
ok "a su hora de verdad suena el pendiente que tomó el hueco" "tramo '--- SUENA luz ---' '--- SUENA portada ---' | grep -q 'panel: dice «Recordatorio.*portada'"
