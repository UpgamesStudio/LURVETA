# Las comprobaciones del tramo 76 (fila 4: los avisos de Lurveta a su hora y tras reiniciar)
grep -E '^(aviso de|en silencio|al quitar|timbre|empieza a|ya pasó|tras once|otra cuenta|bloqueado:|al desbloquear|llegó el segundo|reinició|hora del celular|miradas|vuelve la primera|antes de actualizar|archivo de las|actualizó con)' "$E"
R0='=== AVISOS A SU HORA'
una() { [ "$(tramo "$1" "$2" | grep -c "panel: dice «.*@$3 comentó")" -eq 1 ]; }
ok "sin forzar nada, dice el aviso sola en menos de tres minutos, y una vez" "grep -qE '^aviso de @beto: lo dijo sola a los ([0-9]|[1-9][0-9]|1[0-7][0-9]) s' '$E' && una '$R0' '--- ANTES DE REINICIAR ---' beto"
ok "el celular se reinició de verdad, y Nexa volvió encendida" "[ \$(grep -c '^reinició: lleva [0-9]* s encendido, accesibilidad: .*ManosNexa' '$E') -eq 2 ]"
ok "tras reiniciar, sin abrir la app, sigue avisando" "grep -q '^aviso de @carla: lo dijo sola' '$E' && una '--- ANTES DE REINICIAR ---' '--- TRAS REINICIAR ---' carla"
ok "tras reiniciar no repite el de antes" "! tramo '--- ANTES DE REINICIAR ---' '--- TRAS REINICIAR ---' | grep 'panel: dice' | grep -q '@beto'"
ok "bloqueado: avisa que hay algo, sin decir de quién" "grep -qE '^bloqueado: avisó [1-9][0-9]*, contó de quién 0\$' '$E'"
ok "al desbloquear dice los dos que esperaban, cada uno una sola vez" "grep -qE '^al desbloquear: (dani 1, eva 1, juntos 0|dani 0, eva 0, juntos 1)' '$E'"
ok "en silencio no lo dice en voz alta" "grep -q '^en silencio, @fabio: en voz 0' '$E'"
ok "un aviso que llegó en silencio no se pierde: queda en una notificación o lo dice después" "grep -qE '^(en silencio|al quitar el silencio), @fabio: en voz [0-9]+, notificaciones [1-9]|^al quitar el silencio, @fabio: en voz [1-9]' '$E'"
ok "un aviso que espera más de diez minutos con el celular bloqueado no se pierde" "grep -qE '^tras once minutos bloqueado, @gina: en voz [1-9]' '$E' || grep -qE '^ya pasó: .*notificaciones [1-9]' '$E'"
ok "si entra otra cuenta, no oye lo de la anterior" "grep -q '^otra cuenta: oyó lo de la primera 0,' '$E'"
ok "si entra otra cuenta, los avisos en voz no vienen prendidos" "grep -q 'dijo avisos sin haberlos prendido 0,' '$E'"
ok "apagados, tras reiniciar siguen apagados" "tramo '--- OTRA CUENTA ---' '--- LOS APAGA ---' | grep -q 'ya no te digo los avisos' && grep -q '^aviso de @elena: no lo dijo' '$E' && grep -q '^miradas al servidor con los avisos apagados: 0' '$E' && ! tramo '--- LOS APAGA ---' '--- EL SERVIDOR ---' | grep -q 'panel: dice «.*@'"
ok "al volver la primera cuenta, sus avisos siguen prendidos" "grep -qE '^vuelve la primera cuenta: en voz [1-9]' '$E'"
ok "la prueba de actualizar partió bien: avisos prendidos, sesión cerrada y sin el archivo de las cuentas" "grep -q '^antes de actualizar, sesión cerrada: avisos en voz .*true' '$E' && grep -q '^archivo de las cuentas: 0' '$E'"
ok "actualizar con la sesión cerrada: quien entra encuentra los avisos apagados" "grep -q '^actualizó con la sesión cerrada: en voz 0, miradas al servidor 0,' '$E'"
