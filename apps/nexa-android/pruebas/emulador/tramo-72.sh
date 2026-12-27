# Tramo 72 (pruebas de la pública, fila 26): lo que el 26 y el 83 no miran. Con el día ya aceptado: «mis pendientes», quitar una sola cosa,
# reiniciar el celular entero, y que el recordatorio del hueco suene con el reloj de verdad. Empieza igual que el 26.
sed '/^# 2\. /,$d' "$DIR/tramo-26.sh" > "$RUNNER_TEMP/base-26.sh"; . "$RUNNER_TEMP/base-26.sh"
P="$P|prueba: repite"
decir 'nexa ayudame a organizar mi dia que tambien tengo que lavar el carro' 1; espera_n '¿Lo dejo así?' 1 25; sleep 1; gancho "--es oido 'sí, así'" 1; espera_n 'dia: aceptado' 1 25; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
marca 'ACEPTA 72' "$P" 60
decir 'nexa mis pendientes' 1; espera_n 'fin ok' 1 20; sleep 2; foto e72-01-mis-pendientes; gancho "--es oido 'gracias'" 3; marca 'MIS PENDIENTES' "$P" 20
decir 'nexa borra el recordatorio de lavar el carro' 1; espera_n 'fin ok' 1 25; sleep 2; gancho "--es oido 'sí'" 4; gancho "--es oido 'gracias'" 2
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e72-02-sin-el-carro; gancho "--es oido 'listo'" 3; gancho "--es dia_estado 1" 1; marca 'BORRA SOLO EL CARRO' "$P" 40
touch "$RUNNER_TEMP/apagando"; $ADB shell reboot > /dev/null 2>&1 || true; sleep 25
timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 4; done' "$ADB"
rm -f "$RUNNER_TEMP/apagando"; $ADB root > /dev/null 2>&1; sleep 6; timeout 60 $ADB wait-for-device; $ADB shell input keyevent 82; sleep 15
$ADB shell cmd alarm set-timezone "$Z" > /dev/null 2>&1; $ADB shell setprop persist.sys.timezone "$Z" > /dev/null 2>&1; sleep 2      # al reiniciar, el Android de prueba vuelve a la hora UTC
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "settings put global auto_time 0; locksettings set-disabled true" > /dev/null 2>&1; $ADB shell input keyevent 3
echo "tras reiniciar: $($ADB shell date '+%H:%M %Z' | tr -d '\r')"; gancho "--es dia_estado 1" 1
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 30; sleep 3; foto e72-03-tras-reiniciar; gancho "--es oido 'listo'" 3; marca 'TRAS REINICIAR 72' "$P" 40
# suena HORA MINUTO: pone el reloj 30 s antes, en la hora de allá, y espera a que suene solo
suena() { $ADB logcat -c || true; $ADB shell "input keyevent 224; input keyevent 82; date @$(( $(ms "$1" "$2") / 1000 - 30 ))" > /dev/null 2>&1; echo "reloj en: $($ADB shell date '+%H:%M:%S' | tr -d '\r')"; espera_n "panel: dice «Recordatorio.*$3" 1 100; echo "sonó o se acabó la espera: $($ADB shell date '+%H:%M:%S' | tr -d '\r')"; sleep 3; foto "$4"; gancho "--es oido 'listo'" 3; marca "SUENA $3" "$P" 30; }
# la portada tiene el hueco que le dejó el armado: el carro a las 10 y media, la portada a las 2 y media
suena 14 0 luz e72-04-luz; suena 14 30 portada e72-05-portada
$ADB shell "content delete --uri 'content://com.android.calendar/calendars/$CAL?$AC'" > /dev/null 2>&1 || true; gancho "--es dia_borrar 1" 1
