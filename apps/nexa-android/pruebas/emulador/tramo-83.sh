# Tramo 83 (pruebas independientes, fila 26): un pendiente que tomó un hueco sigue en la lista. El tramo 26 lo quita antes de aceptar, así
# que nunca mira esto. Empieza igual que el 26 (mismo calendario y pendientes) y acepta el día con «lavar el carro» adentro.
sed '/^# 2\. /,$d' "$DIR/tramo-26.sh" > "$RUNNER_TEMP/base-26.sh"; . "$RUNNER_TEMP/base-26.sh"
marca 'EMPIEZA' "$P" 40
decir 'nexa ayudame a organizar mi dia que tambien tengo que lavar el carro' 1; espera_n '¿Lo dejo así?' 1 25; sleep 2; foto e83-01-con-el-carro
gancho "--es oido 'sí, así'" 1; espera_n 'dia: aceptado' 1 25; sleep 2; gancho "--es dia_estado 1" 1; gancho "--es rec_proximos 1" 1; gancho "--es oido 'gracias'" 3; marca 'ACEPTA' "$P" 60
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e83-02-aceptado; gancho "--es oido 'listo'" 3; marca 'SIGUE EN LA LISTA' "$P" 40
# y quitarlo después de aceptado: ¿se va, y lo demás queda donde estaba?
decir 'nexa quita lavar el carro de mi dia' 1; espera_n 'fin ok' 1 25; sleep 2; gancho "--es oido 'sí'" 3; gancho "--es oido 'gracias'" 3
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e83-03-sin-el-carro; gancho "--es oido 'listo'" 3; gancho "--es dia_estado 1" 1; marca 'SE QUITA' "$P" 50
# el recordatorio suena a la hora del hueco, con el reloj
$ADB shell "content delete --uri 'content://com.android.calendar/calendars/$CAL?$AC'" > /dev/null 2>&1 || true; gancho "--es dia_borrar 1" 1
