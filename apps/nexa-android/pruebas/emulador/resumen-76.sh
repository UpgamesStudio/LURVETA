# Las comprobaciones del tramo 76 (fila 4: los avisos de Lurveta a su hora y tras reiniciar)
grep -E '^(aviso de|bloqueado:|reinició|hora del celular|miradas)' "$E"
R0='=== AVISOS A SU HORA'
una() { [ "$(tramo "$1" "$2" | grep -c "panel: dice «.*@$3 comentó")" -eq 1 ]; }
ok "sin forzar nada, dice el aviso sola en menos de tres minutos, y una vez" "grep -qE '^aviso de @beto: lo dijo sola a los ([0-9]|[1-9][0-9]|1[0-7][0-9]) s' '$E' && una '$R0' '--- ANTES DE REINICIAR ---' beto"
ok "el celular se reinició de verdad, y Nexa volvió encendida" "[ \$(grep -c '^reinició: lleva [0-9]* s encendido, accesibilidad: .*ManosNexa' '$E') -eq 2 ]"
ok "tras reiniciar, sin abrir la app, sigue avisando" "grep -q '^aviso de @carla: lo dijo sola' '$E' && una '--- ANTES DE REINICIAR ---' '--- TRAS REINICIAR ---' carla"
ok "tras reiniciar no repite el de antes" "! tramo '--- ANTES DE REINICIAR ---' '--- TRAS REINICIAR ---' | grep 'panel: dice' | grep -q '@beto'"
ok "bloqueado: avisa que hay algo, sin decir de quién" "grep -qE '^bloqueado: avisó [1-9][0-9]*, contó de quién 0\$' '$E'"
ok "al desbloquear lo dice" "grep -q '^aviso de @dani: lo dijo sola' '$E'"
ok "apagados, tras reiniciar siguen apagados" "tramo '--- BLOQUEADO ---' '--- LOS APAGA ---' | grep -q 'ya no te digo los avisos' && grep -q '^aviso de @elena: no lo dijo' '$E' && ! tramo '--- LOS APAGA ---' '--- EL SERVIDOR ---' | grep -q 'panel: dice «.*@'"
